# 07 · Capture and upload

## Adding media (decided 7 Dec)

The festival page has **one** themed "Upload your clips" button. It triggers a hidden native file input:

```html
<input type="file" accept="image/*,video/*" multiple hidden>
```

- On iOS this opens Apple's own menu (Photo Library / Take Photo or Video / Choose File), then the system multi-select photo picker. Android shows its own equivalent. No custom sheet, no gallery access code: a web app cannot read the photo library itself.
- The chosen `File`s go to client state (React context or zustand) with local preview URLs, and the app navigates to `/f/:slug/submit`. Read duration, width and height from a hidden `<video>`/`<img>` before upload.
- `/f/:slug/submit` (themed): thumbnails of the selected items (remove ×, video duration badge), an "Add more" tile that opens the same input again, the credit row (avatar + display name, editable), the consent checkbox and one "Submit N clips" button.

### Stretch: themed in-app camera (`/f/:slug/capture`)

Only if time allows. Full-screen `getUserMedia({ video: { facingMode }, audio: true })` preview, themed record button (theme primary color as the ring), photo/video toggle, flip camera, timer, library thumbnail that opens the file input, and a counter that goes to submit. Video via `MediaRecorder` (prefer `video/mp4`, else `video/webm`), stop at the max length; photo via `<canvas>` → JPEG 0.9. If camera permission is denied, hide it and keep the file input.

## Limits

| Rule | Value |
| --- | --- |
| Accepted video types | mp4, mov (quicktime), webm |
| Accepted image types | jpeg, png, heic, webp |
| Max video length | 60 s |
| Max file size | 200 MB video, 20 MB image |
| Max files per submission | 20 |

Validate in the browser and again in `POST /api/submissions/:id/media`.

## Profile for credits

Before the first submission the attendee must have:

- `display_name` (1–40 chars). Shown in the end credits of the video.
- An avatar photo (camera or gallery), uploaded to bucket `avatars` via `POST /api/me/avatar-upload`, then saved with `PUT /api/me`.

The attendee is signed in anonymously on first visit to a festival page (Supabase `signInAnonymously`), so the profile sticks to the device.

## Consent

A required checkbox on the submit screen. Wording (keep it in one constant so it can be changed):

> I filmed this myself. I let {festival name} and this app use my clips in videos they publish, and I agree my name and profile picture appear in the credits.

The exact text shown is saved in `submissions.consent_text` with `consent_at`.

## Upload sequence

1. `POST /api/festivals/:id/submissions` with consent → `submission_id`.
2. `POST /api/submissions/:id/media` with file metadata → signed upload URL per file.
3. Browser uploads each file with `supabase.storage.from('media').uploadToSignedUrl(path, token, file)`, 3 in parallel, with a progress bar per file. Retry a failed file twice.
4. `POST /api/submissions/:id/complete` with the media ids that finished.
5. Redirect to `/f/:slug/done`. If some files failed, say how many and offer "Retry".

Files go straight from the phone to Supabase Storage; never send file bytes through Next.js route handlers.
