// The seeded demo organizer's profile fields (scripts/seed.mjs): a finished festival account that has
// already answered "How are you using CrowdCut?" (kind_chosen_at, 0007), so it never sees the chooser.
// Its own module so the tests can check it without running the seed.

/** @param {string} [now] ISO timestamp for onboarded_at and kind_chosen_at. */
export function organizerProfilePatch(now = new Date().toISOString()) {
  return {
    kind: "festival",
    display_name: "Demo organizer",
    role: "organizer",
    onboarded_at: now,
    kind_chosen_at: now,
  };
}
