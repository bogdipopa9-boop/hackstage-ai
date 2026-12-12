export const VIDEO_MIME_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/heic", "image/webp"] as const;

export const MAX_VIDEO_SECONDS = 60;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_FILES_PER_SUBMISSION = 20;

export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 40;

/** Exact consent wording; saved in submissions.consent_text. */
export function consentText(festivalName: string): string {
  return `I filmed this myself. I let ${festivalName} and this app use my clips in videos they publish, and I agree my name and profile picture appear in the credits.`;
}
