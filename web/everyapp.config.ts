import { defineEveryApp } from "@every-app/sdk";

// defineEveryApp types the manifest; the Worker reads it back as
// env.EVERYAPP_MANIFEST.
export default defineEveryApp({
  // This installation is new. The upstream migration-only `previousIds:
  // ["talk"]` is intentionally absent so a Gateway with no legacy Talk app
  // can create Scribe cleanly.
  id: "scribe",
  name: "Scribe",
  description:
    "AI meeting notes: records meetings from your Mac, transcribes them live and writes the notes.",
  // Launcher tile (public/everyapp-icon.svg), same icon set as the other
  // Every App apps. The launcher loads it as a signed-in member, so it needs
  // no publicAssets entry.
  icon: "/everyapp-icon.svg",
  // Every member of the workspace can open it; notes are private by default.
  access: "everyone",
  resources: {
    d1: ["DB"],
    // The desktop app's private update feed: electron-builder's
    // latest-mac.yml, zips, dmgs and blockmaps under mac/, served to members
    // by /api/v1/updates/mac/:file (src/server/updates.ts). Lowercase on
    // purpose: in everyapp 0.3.0-rc.14 a production build names the bucket
    // "every-hosted--sentinel--<binding>" until deploy rewrites it, and
    // Cloudflare refuses capitals in a bucket name. The real bucket is
    // every-scribe--updates (resources are named after the new Worker).
    r2: ["updates"],
  },
  // A shared meeting page: anyone with the unguessable link reads it. The
  // route checks the token itself (src/server/meetings.ts, getSharedMeeting).
  //
  // The desktop app's API is a bearer route: Cloudflare Access lets it
  // through, the Gateway demands the desktop app's token on every method and
  // refuses a session cookie there (the web UI uses server functions, which
  // stay outside), and it is never served anonymously.
  public: [{ path: "/s/:token" }, { path: "/api/v1/**", bearer: true }],
  // The built CSS and JavaScript (and icons) that page loads; without them an outsider
  // gets it unstyled and it never hydrates. Only static files: the Gateway
  // forwards these with no identity and the Worker answers nothing else.
  publicAssets: [
    "/assets/**",
    "/favicon.svg",
    "/favicon.ico",
    "/apple-touch-icon.png",
  ],
  providers: [
    {
      id: "openrouter",
      why: "Runs OpenAI audio transcription and note writing through OpenRouter.",
    },
  ],
  ai: {
    // First the notes model, then the audio model used for near-live chunks.
    // Both are OpenAI models addressed through OpenRouter's model catalog.
    models: ["openai/gpt-6-luna", "openai/gpt-audio-mini"],
  },
  capabilities: {
    members: { access: "read", why: "Shows who can see team notes." },
    "google-workspace": {
      scopes: ["calendar.readonly"],
      why: "Reads your calendar so the Mac app can remind you before a meeting starts.",
    },
  },
  // A capability at the top level is required (the app stays closed until
  // it's set up); in an optional feature it isn't. Scribe opens without
  // Google; only the calendar reminders need it.
  features: {
    calendar: {
      name: "Google Calendar",
      why: "Reminds you before a meeting starts and offers to record it.",
      capabilities: ["google-workspace"],
      // Nothing of its own to set. Listed only because the SDK's
      // EveryAppWorkerManifest (cloudflare.config.ts) types a feature as
      // { secrets?, settings? }, which TypeScript refuses to match with an
      // object that has neither (rc.14).
      secrets: [],
    },
  },
});
