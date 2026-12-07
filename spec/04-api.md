# 04 · API

Next.js route handlers under `app/api`. JSON in, JSON out. Every body is validated with zod; on failure return `400 { "error": "validation", "details": [...] }`. Auth comes from the Supabase session cookie. Errors use `{ "error": "<code>", "message": "<text>" }` with 401, 403, 404, 409 or 500.

Auth levels: **public** (no session), **attendee** (any session, anonymous allowed), **owner** (festival account that owns the festival in the path), **engine** (signed request from the video engine, file 08).

## Festivals

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/festivals` | public | Published festivals for the landing list: `[{ id, slug, name, cover_url }]`, sorted by name |
| `GET /api/festivals/:slug` | public | One published festival: `{ id, slug, name, website_url, cover_url, theme }` |
| `POST /api/festivals` | festival account | Create. Body `{ name, website_url, cover_path?, logo_path? }`. Generates a unique slug, inserts, then starts theme generation (fire and forget). Returns the festival. |
| `PATCH /api/festivals/:id` | owner | Update `name`, `website_url`, `cover_path`, `logo_path`, `is_published` |
| `GET /api/org/festivals` | festival account | The caller's own festivals, published or not |
| `POST /api/org/cover-upload` | festival account | Body `{ kind: 'cover' \| 'logo', mime_type }`. Returns a signed upload URL for bucket `covers`: `{ path, signed_url, token }` |

## Theme

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/festivals/:id/theme/generate` | owner | (Re)generate from `website_url`, falling back to the uploaded cover + logo. Sets `theme_status = generating`, runs the pipeline in file 06, stores result. Returns `{ theme_status, theme }`. Optional body `{ hint?: string }`, e.g. "more neon", passed to the model. |
| `PUT /api/festivals/:id/theme` | owner | Save a manually edited Theme. Body = Theme object, validated with the same zod schema. |

## Profile (attendee identity for credits)

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/me` | attendee | `{ id, kind, display_name, avatar_url }` |
| `PUT /api/me` | attendee | Body `{ display_name, avatar_path }`. `display_name` 1–40 chars. |
| `POST /api/me/avatar-upload` | attendee | Returns a signed upload URL for bucket `avatars`: `{ path, signed_url, token }` |

## Submissions and media

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/festivals/:id/submissions` | attendee | Start a submission. Body `{ consent: true, consent_text }`. Rejects if `consent` is not `true` or profile has no `display_name`. Returns `{ submission_id }`. |
| `POST /api/submissions/:id/media` | attendee (own submission) | Register files before upload. Body `{ files: [{ type, mime_type, size_bytes, duration_s?, width?, height? }] }`, max 20 files. Validates limits (file 07). Inserts `media` rows as `pending_upload` and returns `[{ media_id, path, signed_url, token }]` for direct upload. |
| `POST /api/submissions/:id/complete` | attendee (own submission) | Body `{ uploaded_media_ids: [...] }`. Checks each object exists in Storage, sets those to `uploaded`, deletes rows still `pending_upload`, sets `submitted_at`. Returns `{ submission_id, media_count }`. |
| `GET /api/festivals/:id/media` | owner | Query `?status=uploaded&type=video&cursor=`. Returns `[{ id, type, thumb_url?, url (signed, 1h), duration_s, contributor: { id, display_name, avatar_url }, created_at, status }]` |
| `PATCH /api/media/:id` | owner | Body `{ status: 'uploaded' \| 'hidden' }` |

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
