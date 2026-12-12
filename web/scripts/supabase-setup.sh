#!/bin/sh
# One-command Supabase setup for CROWDCUT. Run from web/:  npm run supabase:setup
# Needs a one-time `supabase login`. Safe to re-run. Never prints keys or the DB password.
set -eu

cd "$(dirname "$0")/.."
# Node lives in ~/.local/node on some machines and is not always on PATH.
[ -d "$HOME/.local/node/bin" ] && PATH="$HOME/.local/node/bin:$PATH"
export PATH

PROJECT_NAME="crowdcut-demo"
REGION="eu-central-1"
ENV_FILE=".env.local"
if [ -x "$HOME/.local/bin/supabase" ]; then SB="$HOME/.local/bin/supabase"; else SB="npx -y supabase@2"; fi
LOGIN_CMD="$SB login"

command -v node >/dev/null 2>&1 || { echo "node is required (not found on PATH)." >&2; exit 1; }
command -v openssl >/dev/null 2>&1 || { echo "openssl is required." >&2; exit 1; }

# JSON helper: jget '<js expression on d>' reads JSON from stdin.
jget() { node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{let d;try{d=JSON.parse(s)}catch{process.exit(0)};const v=(function(d){return eval(process.argv[1])})(d);if(v!=null)console.log(v)})' "$1"; }

# Read VAR from .env.local (empty if missing)
env_get() { [ -f "$ENV_FILE" ] && sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 || true; }

# Set VAR=value in .env.local in place; value comes from the environment variable named by $2.
env_set() {
  ENV_NAME="$1" ENV_FROM="$2" ENV_PATH="$ENV_FILE" node -e '
    const fs=require("fs");const p=process.env.ENV_PATH,k=process.env.ENV_NAME,v=process.env[process.env.ENV_FROM]||"";
    if(!fs.existsSync(p))fs.writeFileSync(p,"",{mode:0o600});
    fs.chmodSync(p,0o600);
    let lines=fs.existsSync(p)?fs.readFileSync(p,"utf8").split("\n"):[];
    if(lines.length&&lines[lines.length-1]==="")lines.pop();
    const i=lines.findIndex(l=>l.startsWith(k+"="));
    if(i>=0)lines[i]=k+"="+v;else lines.push(k+"="+v);
    fs.writeFileSync(p,lines.join("\n")+"\n",{mode:0o600});fs.chmodSync(p,0o600);'
}

echo "Checking Supabase login..."
if ! $SB projects list -o json >/dev/null 2>&1; then
  echo "Not logged in to Supabase (or the CLI is unavailable). Run this once, then re-run npm run supabase:setup:" >&2
  echo "  $LOGIN_CMD" >&2
  exit 1
fi

REF="$(env_get SUPABASE_PROJECT_REF)"
DBPW="$(env_get SUPABASE_DB_PASSWORD)"

# An existing .env.local may already point at a project: derive the ref from its URL.
if [ -z "$REF" ]; then
  REF="$(env_get NEXT_PUBLIC_SUPABASE_URL | sed -n 's|^https://\([a-z0-9]*\)\.supabase\.co.*|\1|p')"
fi
# Otherwise reuse a project with our name if there is one.
if [ -z "$REF" ]; then
  REF="$($SB projects list -o json | jget 'd.find(p=>p.name==="'"$PROJECT_NAME"'")?.id||d.find(p=>p.name==="'"$PROJECT_NAME"'")?.ref')"
fi

if [ -z "$REF" ]; then
  echo "Picking organization..."
  ORG="$($SB orgs list -o json | jget 'd[0]?.id')"
  if [ -z "$ORG" ]; then
    echo "No organization found, creating 'crowdcut'..."
    ORG="$($SB orgs create crowdcut -o json | jget 'd.id')"
  fi
  [ -n "$ORG" ] || { echo "Could not determine an organization." >&2; exit 1; }
  # Save the password BEFORE creating the project so an interrupted run never loses it.
  if [ -z "$DBPW" ]; then
    DBPW="$(openssl rand -hex 24)"
    export DBPW
    env_set SUPABASE_DB_PASSWORD DBPW
  fi
  echo "Creating project $PROJECT_NAME in $REGION..."
  # The CLI has no documented env var for this flag, so the password is briefly visible in argv (local only).
  REF="$($SB projects create "$PROJECT_NAME" --org-id "$ORG" --region "$REGION" --db-password "$DBPW" -o json | jget 'd.id||d.ref')"
  [ -n "$REF" ] || { echo "Project creation failed (no project ref returned). Check the dashboard before re-running." >&2; exit 1; }
  export REF
  env_set SUPABASE_PROJECT_REF REF
else
  echo "Reusing project $REF."
  export REF
  env_set SUPABASE_PROJECT_REF REF
  if [ -z "$DBPW" ]; then
    echo "SUPABASE_DB_PASSWORD is missing from $ENV_FILE. Reset the database password in the dashboard (Project Settings > Database), paste it into $ENV_FILE as SUPABASE_DB_PASSWORD=..., then re-run." >&2
    exit 1
  fi
fi

echo "Waiting for the project to be ready (up to 10 minutes)..."
i=0
while :; do
  STATUS="$($SB projects list -o json | jget 'd.find(p=>(p.id||p.ref)===process.env.REF)?.status' )"
  [ "$STATUS" = "ACTIVE_HEALTHY" ] && break
  i=$((i+1))
  [ "$i" -le 60 ] || { echo "Timed out waiting for the project (last status: ${STATUS:-unknown}). Re-run later." >&2; exit 1; }
  sleep 10
done

echo "Fetching API keys..."
KEYS="$($SB projects api-keys --project-ref "$REF" --reveal -o json)"
ANON="$(printf '%s' "$KEYS" | jget 'd.find(k=>k.name==="anon")?.api_key||d.find(k=>k.type==="publishable")?.api_key')"
SERVICE="$(printf '%s' "$KEYS" | jget 'd.find(k=>k.name==="service_role")?.api_key||d.find(k=>k.type==="secret")?.api_key')"
[ -n "$ANON" ] && [ -n "$SERVICE" ] || { echo "Could not read the anon/service_role (or publishable/secret) keys." >&2; exit 1; }
URL="https://$REF.supabase.co"
export URL ANON SERVICE
env_set NEXT_PUBLIC_SUPABASE_URL URL
env_set NEXT_PUBLIC_SUPABASE_ANON_KEY ANON
env_set SUPABASE_SERVICE_ROLE_KEY SERVICE
echo "Wrote Supabase URL and keys to web/$ENV_FILE."

export SUPABASE_DB_PASSWORD="$DBPW"
echo "Linking project..."
$SB link --project-ref "$REF" >/dev/null
echo "Applying migrations..."
$SB db push --yes
echo "Applying auth settings from supabase/config.toml..."
$SB config push --project-ref "$REF" --yes

echo "Seeding demo data..."
# SEED_ORGANIZER_EMAIL / SEED_ORGANIZER_PASSWORD pass through from the caller's environment when set.
npm run seed

echo
echo "Supabase is ready."
echo "  Project URL: $URL"
echo "  Dashboard:   https://supabase.com/dashboard/project/$REF"
echo "Restart npm run dev."
