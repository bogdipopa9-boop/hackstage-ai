# 07 · Capture and upload

## Camera UI (`/f/:slug/capture`)

- Use `navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: true })` with a full-screen `<video>` preview.
- **Video mode:** record with `MediaRecorder` (prefer `video/mp4` where supported, else `video/webm`). Tap shutter to start/stop. Show a timer; stop automatically at the max duration.
- **Photo mode:** draw the current frame to a `<canvas>` and export as JPEG (quality 0.9).
- Flip camera button (`user` / `environment`), video/photo toggle.
- **"Add videos" button:** hidden `<input type="file" accept="video/*,image/*" multiple>` that opens the gallery.
- If camera permission is denied or unsupported, hide the camera and show only "Add videos" plus a short explanation.
- Every captured or added item goes to the selection tray as a `File`/`Blob` with a local preview URL. Read duration, width and height from a hidden `<video>`/`<img>` element before upload.

## Limits

| Rule | Value |
| --- | --- |
| Accepted video types | mp4, mov (quicktime), webm |
| Accepted image types | jpeg, png, heic, webp |
| Max video length | 60 s. GUESS |
| Max file size | 200 MB video, 20 MB image. GUESS |
| Max files per submission | 20 |

Validate in the browser and again in `POST /api/submissions/:id/media`.

## Profile for credits

Before the first submission the attendee must have:

- `display_name` (1–40 chars). Shown in the end credits of the video.
- An avatar photo (camera or gallery), uploaded to bucket `avatars` via `POST /api/me/avatar-upload`, then saved with `PUT /api/me`.

The attendee is signed in anonymously on first visit to a festival page (Supabase `signInAnonymously`), so the profile sticks to the device.

## Consent

A required checkbox on the submit screen. Wording (GUESS, keep it in one constant so it can be changed):

> I filmed this myself. I let {festival name} and this app use my clips in videos they publish, and I agree my name and profile picture appear in the credits.

The exact text shown is saved in `submissions.consent_text` with `consent_at`.

## Upload sequence

1. `POST /api/festivals/:id/submissions` with consent → `submission_id`.
2. `POST /api/submissions/:id/media` with file metadata → signed upload URL per file.
3. Browser uploads each file with `supabase.storage.from('media').uploadToSignedUrl(path, token, file)`, 3 in parallel, with a progress bar per file. Retry a failed file twice.
4. `POST /api/submissions/:id/complete` with the media ids that finished.
5. Redirect to `/f/:slug/done`. If some files failed, say how many and offer "Retry".

Files go straight from the phone to Supabase Storage; never send file bytes through Next.js route handlers.
