// Seeds a Supabase project with the demo festivals (lib/demo/festivals.json) and a demo organizer
// account that owns them. Safe to run again: festivals are matched by slug and updated.
//
//   npm run seed            (reads .env.local; needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
//   SEED_ORGANIZER_EMAIL=you@festival.com SEED_ORGANIZER_PASSWORD=... npm run seed
//   (sign in at /org/login with that email and password; the password is set on every run when given)

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { organizerProfilePatch } from "./seed-organizer.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in web/.env.local first.");
  process.exit(1);
}
const email = process.env.SEED_ORGANIZER_EMAIL || "organizer@crowdcut.demo";
// Email + password sign-in since 12 Dec. No default: a known password on a real project is a risk.
const password = process.env.SEED_ORGANIZER_PASSWORD || "";
if (password && password.length < 8) {
  console.error("SEED_ORGANIZER_PASSWORD needs at least 8 characters.");
  process.exit(1);
}

const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { festivals } = JSON.parse(await readFile(new URL("../lib/demo/festivals.json", import.meta.url), "utf8"));

async function findUser(address) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === address.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function organizer() {
  let user = await findUser(email);
  if (!user) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      ...(password ? { password } : {}),
      user_metadata: { kind: "festival" },
    });
    if (error) throw error;
    user = data.user;
    console.log(`created organizer ${email}`);
  } else {
    console.log(`organizer ${email} exists`);
    if (password) {
      const { error } = await db.auth.admin.updateUserById(user.id, { password });
      if (error) throw error;
    }
  }
  // The auth trigger made the profile; make sure it is a finished festival account that already
  // answered "How are you using CrowdCut?" (kind_chosen_at, 0007), so it never sees the chooser.
  const { error } = await db.from("profiles").update(organizerProfilePatch()).eq("id", user.id);
  if (error) throw error;
  return user.id;
}

/** Copies a public image into the covers bucket; null if it can't be fetched. */
async function copyCover(festivalId, src) {
  if (!src) return null;
  try {
    const res = await fetch(src, { headers: { "user-agent": "Mozilla/5.0 (CROWDCUT seed)" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
    const ext = { "image/png": "png", "image/webp": "webp", "image/svg+xml": "svg" }[type] || "jpg";
    const path = `${festivalId}/cover.${ext}`;
    const body = Buffer.from(await res.arrayBuffer());
    const { error } = await db.storage.from("covers").upload(path, body, { contentType: type, upsert: true });
    if (error) throw error;
    return path;
  } catch (err) {
    console.warn(`  cover not copied (${src}): ${err.message}`);
    return null;
  }
}

const ownerId = await organizer();

for (const f of festivals) {
  const row = {
    owner_id: ownerId,
    slug: f.slug,
    name: f.name,
    website_url: f.website_url,
    city: f.city,
    starts_on: f.starts_on,
    ends_on: f.ends_on,
    lat: f.lat,
    lng: f.lng,
    theme: f.theme,
    theme_status: "ready",
    // Line-up (migration 0005, added 12 Dec 2026): only artists the festival's own site announces.
    artists: f.artists ?? [],
    is_published: true,
  };
  const { data: existing, error: findErr } = await db.from("festivals").select("id").eq("slug", f.slug).maybeSingle();
  if (findErr) throw findErr;
  let id = existing?.id;
  if (id) {
    const { error } = await db.from("festivals").update(row).eq("id", id);
    if (error) throw error;
    console.log(`updated ${f.name} (/f/${f.slug})`);
  } else {
    const { data, error } = await db.from("festivals").insert(row).select("id").single();
    if (error) throw error;
    id = data.id;
    console.log(`created ${f.name} (/f/${f.slug})`);
  }
  const cover = await copyCover(id, f.cover_url);
  if (cover) {
    const { error } = await db.from("festivals").update({ cover_path: cover }).eq("id", id);
    if (error) throw error;
  }
}

console.log(
  password
    ? `done. Organizer login: ${email} at /org/login`
    : `done. No password set: run again with SEED_ORGANIZER_PASSWORD=... to sign in as ${email} at /org/login`,
);
