# 04 · API

Next.js route handlers under `app/api`. JSON in, JSON out. Every body is validated with zod; on failure return `400 { "error": "validation", "details": [...] }`. Auth comes from the Supabase session cookie. Errors use `{ "error": "<code>", "message": "<text>" }` with 401, 403, 404, 409 or 500.

Auth levels: **public** (no session), **attendee** (any session, anonymous allowed), **owner** (festival account that owns the festival in the path), **engine** (signed request from the video engine, file 08).

Since 12 Dec, sign-in is email + password for fans and festival accounts (no email confirmation): anonymous sign-in is removed, so **attendee** means any signed-in account, and the magic link is parked.

## Festivals

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/festivals` | public | Published festivals for the landing list: `[{ id, slug, name, cover_url, city, starts_on, ends_on, lat, lng }]`, festivals not yet ended, sorted by `starts_on`. The client picks the closest one (see file 05). |
| `GET /api/festivals/:slug` | public | One published festival: `{ id, slug, name, website_url, cover_url, theme }` |
| `POST /api/festivals` | festival account | Create. Body `{ name, website_url, cover_path?, logo_path?, city, starts_on, ends_on, lat?, lng? }`. Generates a unique slug, inserts, then starts theme generation (fire and forget). Returns the festival. |
| `PATCH /api/festivals/:id` | owner | Update `name`, `website_url`, `cover_path`, `logo_path`, `city`, `starts_on`, `ends_on`, `lat`, `lng`, `is_published` |
| `DELETE /api/festivals/:id` | owner | Added on 12 Dec 2026 by Razvan's request (Settings → Delete festival). Deletes the festival with its clips, videos and their files, and its cover + logo (unless another of the owner's festivals uses the same file). Returns `{ deleted: true, clips, videos }` (counts removed). 409 `demo_mode` in demo mode. |
| `POST /api/festivals/:id/artists/extract` | owner | Added on 12 Dec 2026 by Razvan's request. Reads the line-up from `website_url` (file 06), merges new names into the saved `artists` (existing ids stay) and returns `{ artists, found }`. A site without a line-up is not an error: `found: 0`, the list is left as it was. `maxDuration` 60. |
| `GET /api/org/festivals` | festival account | The caller's own festivals, published or not |
| `POST /api/org/cover-upload` | festival account | Body `{ kind: 'cover' \| 'logo', mime_type }`. Returns a signed upload URL for bucket `covers`: `{ path, signed_url, token }` |

Artists (added on 12 Dec 2026 by Razvan's request): `GET /api/festivals/:slug` also returns `artists: [{ id, name, image_url }]` (`[]` when there are none). `PATCH /api/festivals/:id` accepts `artists: [{ name, image_url? }]` (max 200, https photos only) and replaces the line-up; the server trims names, removes case-insensitive duplicates and builds the ids. `POST /api/festivals` reads the line-up next to the theme (both in `after()`, one failing doesn't stop the other).

## Theme

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/festivals/:id/theme/generate` | owner | (Re)generate from `website_url`, falling back to the uploaded cover + logo. Sets `theme_status = generating`, runs the pipeline in file 06, stores result. Returns `{ theme_status, theme }`. Optional body `{ hint?: string }`, e.g. "more neon", passed to the model. |
| `PUT /api/festivals/:id/theme` | owner | Save a manually edited Theme. Body = Theme object, validated with the same zod schema. |

## Profile (attendee identity for credits)

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/me` | any signed-in | `{ id, kind, display_name, avatar_url, notify_email, role, onboarded }`. **Since 12 Dec** also `kind_chosen` and the settings toggles `notify_festival_start`, `notify_nearby`, `credit_name`, `credit_photo` (booleans; defaults true, false, true, true until saved or before migration 0008). |
| `PUT /api/me` | any signed-in | Body: any of `{ display_name, avatar_path, notify_email, role }`, plus `onboarded: true`. Choosing "festival" in the role step also sets `onboarded_at` when it is null. `display_name` 1–40 chars. **Since 12 Dec** also any of the booleans `notify_festival_start`, `notify_nearby`, `credit_name`, `credit_photo` (`/me/settings`). |
| `POST /api/me/role` | any signed-in | Body `{ kind: 'attendee' \| 'festival' }`, the answer to "How are you using CrowdCut?" after sign-in. Sets `kind` and `kind_chosen_at`, once: the same answer again is a no-op, a different one is 409 `already_chosen`; `attendee` for an account that owns a festival is 409 `owns_festivals`. |
| `GET /api/me/submissions` | attendee | Own clips grouped by festival, plus videos they are credited in. For the profile screen. |
| `DELETE /api/me/media` | attendee | Removes all own media (storage + rows). Already rendered videos keep them. |
| `DELETE /api/me` | any signed-in | Deletes the account and its media. |
| `POST /api/me/avatar-upload` | attendee | Returns a signed upload URL for bucket `avatars`: `{ path, signed_url, token }` |

## Submissions and media

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/festivals/:id/submissions` | attendee | Start a submission. Body `{ consent: true, consent_text }`. Rejects if `consent` is not `true` or profile has no `display_name`. Returns `{ submission_id }`. |
| `POST /api/submissions/:id/media` | attendee (own submission) | Register files before upload. Body `{ files: [{ type, mime_type, size_bytes, duration_s?, width?, height? }] }`, max 20 files. Validates limits (file 07). Inserts `media` rows as `pending_upload` and returns `[{ media_id, path, signed_url, token }]` for direct upload. |
| `POST /api/submissions/:id/complete` | attendee (own submission) | Body `{ uploaded_media_ids: [...] }`. Checks each object exists in Storage, sets those to `uploaded`, deletes rows still `pending_upload`, sets `submitted_at`. Returns `{ submission_id, media_count }`. |
| `GET /api/festivals/:id/media` | owner | Query `?status=uploaded&type=video&cursor=`. Returns `[{ id, type, thumb_url?, url (signed, 1h), duration_s, contributor: { id, display_name, avatar_url }, created_at, status }]` |
| `POST /api/festivals/:id/members` | owner | GUESS (teammates): body `{ email, role }`, sends a magic-link invite. |
| `POST /api/videos/:id/retry` | owner | Re-sends a `failed` video job to the engine with the same request. |
| `PATCH /api/media/:id` | owner | Body `{ status: 'uploaded' \| 'hidden' }` |

Added on 12 Dec 2026 by Razvan's request: each file in `POST /api/submissions/:id/media` may carry `artist_id` (a line-up id, or null for "not sure"). An id that is not on the festival's line-up is `400 validation`. The row stores `artist_id` and a copy of the name. `GET /api/festivals/:id/media` items include `artist: { id, name } | null`.

## Video jobs

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/festivals/:id/video-jobs` | owner | Body `{ kind: 'aftermovie' \| 'reel', media_ids?: uuid[] }` (default: all `uploaded` media). Creates `video_jobs` row, sends the job to the engine (file 08), sets status `sent`. Returns the job. |
| `GET /api/festivals/:id/video-jobs` | owner | Jobs with status, progress, error, and outputs |
| `GET /api/video-jobs/:id` | owner | One job (dashboard polls this every 3 s while not `done`/`failed`) |
| `POST /api/engine/callback` | engine | Status updates and results from the engine. Contract in file 08. |

## Outputs

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/festivals/:id/outputs` | owner | `[{ id, kind, url (signed), thumbnail_url, duration_s, credited: [{ display_name, avatar_url }], is_public }]` |
| `PATCH /api/outputs/:id` | owner | Body `{ is_public }` |
| `GET /api/festivals/:slug/public-outputs` | public | Outputs with `is_public = true` for the themed festival page, so attendees can watch finished videos there. |
