export type ProfileKind = "attendee" | "festival";
export type MediaType = "video" | "image";
export type MediaStatus = "pending_upload" | "uploaded" | "approved" | "hidden";
export type ThemeStatus = "none" | "generating" | "ready" | "failed";
export type JobStatus = "queued" | "sent" | "processing" | "done" | "failed";
export type OutputKind = "aftermovie" | "reel";

export type Profile = {
  id: string;
  kind: ProfileKind;
  display_name: string | null;
  avatar_path: string | null;
  notify_email: string | null;
  role: string | null;
  onboarded_at: string | null;
  /** Set once the person picked attendee or festival after sign-in (0007_kind_chosen.sql). */
  kind_chosen_at: string | null;
  /** Fan settings toggles (0008_fan_settings.sql). Missing when that migration is not applied yet. */
  notify_festival_start?: boolean;
  notify_nearby?: boolean;
  credit_name?: boolean;
  credit_photo?: boolean;
  created_at: string;
};

export type Festival = {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  website_url: string;
  cover_path: string | null;
  logo_path: string | null;
  city: string;
  starts_on: string;
  ends_on: string;
  lat: number | null;
  lng: number | null;
  theme: unknown | null;
  theme_status: ThemeStatus;
  theme_source: unknown | null;
  /** Line-up (0005): Artist[] as jsonb (lib/artists.ts); null = never extracted, [] = none found / removed. */
  artists: unknown | null;
  is_published: boolean;
  created_at: string;
};

export type Submission = {
  id: string;
  festival_id: string;
  contributor_id: string;
  consent_at: string;
  consent_text: string;
  submitted_at: string | null;
  created_at: string;
};

export type Media = {
  id: string;
  submission_id: string;
  festival_id: string;
  contributor_id: string;
  type: MediaType;
  storage_path: string;
  mime_type: string;
  size_bytes: number | null;
  duration_s: number | null;
  width: number | null;
  height: number | null;
  /** Trim as metadata (0003): kept part of a video in seconds, null when untrimmed. */
  trim_start_s: number | null;
  trim_end_s: number | null;
  /** Who the clip shows (0005), from the festival's artists; the name is copied at upload. Null = not sure. */
  artist_id: string | null;
  artist_name: string | null;
  status: MediaStatus;
  created_at: string;
};

export type VideoJob = {
  id: string;
  festival_id: string;
  requested_by: string;
  kind: OutputKind;
  media_ids: string[];
  options: Record<string, unknown> | null;
  status: JobStatus;
  engine_job_id: string | null;
  progress: number | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type VideoOutput = {
  id: string;
  job_id: string;
  festival_id: string;
  kind: OutputKind;
  storage_path: string;
  thumbnail_path: string | null;
  duration_s: number | null;
  credited_ids: string[];
  is_public: boolean;
  created_at: string;
};
