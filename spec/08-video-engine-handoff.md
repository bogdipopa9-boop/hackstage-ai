# 08 · Video engine handoff

The video engine (editing, aftermovie and reel generation, credits end card) is a **separate service built by Razvan**. This app does not edit video. It only:

1. sends the engine a job with the clips and the contributors to credit, and
2. receives status updates and the finished video.

Everything below is a **proposed contract**. OPEN: confirm every field with Razvan before building. Until then, build against it and use the mock engine described at the end.

## 1. App → engine: create job

`POST {VIDEO_ENGINE_URL}/jobs`

Headers: `Content-Type: application/json`, `X-Signature: sha256=<hex HMAC-SHA256 of the raw body with VIDEO_ENGINE_SECRET>`

```json
{
  "job_id": "uuid (video_jobs.id)",
  "kind": "aftermovie | reel",
  "festival": {
    "id": "uuid",
    "name": "Festival name",
    "theme": { "...": "Theme object from 06-theme-generation.md" },
    "logo_url": "https://... or null"
  },
  "media": [
    {
      "media_id": "uuid",
      "type": "video | image",
      "url": "signed Supabase URL, valid 24 h",
      "mime_type": "video/mp4",
      "duration_s": 12.4,
      "width": 1080,
      "height": 1920,
      "contributor_id": "uuid"
    }
  ],
  "contributors": [
    {
      "contributor_id": "uuid",
      "display_name": "Ana",
      "avatar_url": "public URL of the profile picture"
    }
  ],
  "callback_url": "{APP_URL}/api/engine/callback"
}
```

Added on 12 Dec 2026 by Razvan's request: every `media` item also has `"artist": { "id": "dj-snake", "name": "DJ Snake" }` or `null` (the fan chose "Not sure", or the festival has no line-up). It is who the fan says the clip shows, so the engine can cut reels per artist; `id` is stable within the festival, `name` is for titles and captions.

Expected response: `202 { "engine_job_id": "string" }`. The app stores `engine_job_id` and sets the job to `sent`. Any non-2xx → job `failed` with the response text in `error`.

## 2. Engine → app: callback

`POST {APP_URL}/api/engine/callback`, same `X-Signature` scheme. The app rejects requests whose signature does not match (401).

Progress update (optional, any number of times):

```json
{ "job_id": "uuid", "status": "processing", "progress": 40 }
```

Finished:

```json
{
  "job_id": "uuid",
  "status": "done",
  "outputs": [
    {
      "kind": "aftermovie",
      "video_url": "https://... downloadable MP4",
      "thumbnail_url": "https://... or null",
      "duration_s": 62.0,
      "used_media_ids": ["uuid", "..."],
      "credited_contributor_ids": ["uuid", "..."]
    }
  ]
}
```

Failed:

```json
{ "job_id": "uuid", "status": "failed", "error": "message" }
```

On `done` the app downloads each `video_url` (and thumbnail) into bucket `outputs`, inserts `video_outputs` rows with `credited_ids = credited_contributor_ids`, and sets the job to `done`. The callback must be idempotent: a repeated `done` for the same `job_id` does nothing.

## Who renders the credits

The engine renders the end card with names and profile pictures, using `contributors` from the job. The app only stores who was credited.

Since 12 Dec a fan can turn off "Show my name" / "Show my photo" in `/me/settings`: the app then sends `display_name: "a fan"` and/or `avatar_url: null` for them (draw the initial on a plain circle when there is no picture). Nothing changes in the request shape.

## Mock engine

Build a mock so the app works end to end without Razvan's service:

- If `VIDEO_ENGINE_URL` is unset, `lib/engine/client.ts` uses an in-app mock: it responds `202`, then after 5 s calls the callback with `processing 50`, and after 10 s with `done`, returning the first uploaded video of the job as the output and all job contributors as credited.
- The mock lives only in `lib/engine/mock.ts` and must be easy to delete.
