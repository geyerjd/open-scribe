# TODO

## Status for Ben (2026-10-27)

**Works** (updated 2026-11-02, desktop build)

- The desktop app moved to every-app/every-app (`apps/desktop`, Every App for Mac); this line and the next describe it as of 2026-11-02. Talk desktop (Electron): built-in UI, sign-in (Every App + token paste), recording through the Swift helper, live notepad + transcript, folders, templates, sharing, search, settings, offline/re-sign-in, logs. Local "Talk Dev" builds verified twice by Codex computer use.
- Talk helper (Swift): mic + system-audio capture, two-stream Realtime transcription with fallback, echo dedupe, call detection. `mac/scripts/build-helper.sh`. The SwiftUI menu-bar app is retired.
- Scribe web (`web/`, app id `scribe`; this branch is a clean install with no legacy id): D1, the full `/api/v1` (folders, templates, jottings, search, update feed), web UI, public links.
- Sign in with Every App: #855 is merged on private-every-app and published in 0.3.0-rc.10; Scribe is on 0.3.0-rc.14.

**Not verified**

- Real audio capture, permission prompts, notifications and OpenRouter-backed transcription: no hardware interaction in this repository.
- Google Calendar: no Google client configured on any Gateway.
- The browser Access login (one-time PIN) inside sign-in.

**Ben decides** (details below and in #855's TODO.md)

1. Should the platform support native sign-in at all? Recommended: yes.
2. A Developer ID for the Mac app (needed so updates keep the sign-in).
3. Set OPENROUTER_API_KEY on the Gateway; set up Google (setup/google.md).

## Desktop app (2026-11-02)

Plan: `apps/desktop/docs/desktop-plan.md` in every-app/every-app, where the desktop app lives now. Decided with Ben: Electron + Swift helper, private alpha on macOS, Every App backend, cloud transcription, built-in UI, notepad + AI notes, calendar + call detection, Granola-calm look, Ben's personal Developer ID, direct download, web overhaul PR first, orchestrator merges.

**After the move to every-app/every-app**

- The web app's New note / Take notes buttons open `everyapp://scribe/record…` (`web/src/client/lib/mac-app-link.ts`), what the desktop app answers. Dev builds answer only `everyapp-dev://`, so the web buttons open the installed app, not a dev build.
- The update route (`src/server/updates.ts`) serves only `Talk-*` files; desktop releases are now `EveryApp-<version>-universal-mac.zip` / `.dmg`. Allow those before a release goes out on this feed, or move the feed (private-every-app's `apps/desktop/docs/release.md`, "Update feed").

**Known limits (alpha)**

- After a Realtime outage, replayed `me` audio goes through /audio-chunk, which stores text directly, so it isn't echo-checked. Fix later with a non-storing transcribe mode on that route.
- Search needs all words in one field ("acme pricing" won't match the title "Pricing" plus notes that say "Acme").
- `wrangler d1 export` can't export the FTS table: drop it and rebuild with 0004's backfill.

**Ben still decides**

- **Signing credentials:** Ben adds his Developer ID Application certificate to this Mac's keychain and creates a notarization App Store Connect API key (or an app-specific password). Agents ask through the secret prompt. This blocks the alpha build, not development.
- **Update feed hosting:** where electron-updater reads from. Recommended: a private R2 bucket behind the Gateway, or GitHub Releases on private-open-scribe (but each client would need a token). Nothing is uploaded until Ben OKs it.
- **Native sign-in on the platform:** resolved. #855 is merged on private-every-app main, and published 0.3.0-rc.10 has the native sign-in; since rc.13 a bearer route is a `public` entry with `bearer: true` (Scribe: `/api/v1/**`). Local `everyapp dev` mirror mode forwards only cookies or `epat_` tokens, not native OAuth tokens, so local tests use stub mode or an epat\_. The real native flow is tested on a deployed Gateway when Ben says go.
- **Platform asks (later, not blocking):** letting apps read workspace groups. Built on private-every-app `birds/feature`: groups #915 (`capabilities.groups`, `listGroups({ env, for, member? })` → `{ groups: [{ id, name, description, memberIds }] }`). Scribe can adopt it after Ben releases an SDK that has it.
- **Bundle id:** keep `com.everyapp.talk` for the Electron app. That means the SwiftUI app's TCC grants and Keychain items don't carry over, which is fine for an alpha.

## Decided for Ben

- **Lanes run in parallel in one local checkout.** web/ and mac/ have separate owners. main is pushed to github.com/every-app/private-open-scribe (private; it was private-talk until 2026-11-07), and from there to the public github.com/every-app/open-scribe.
- **Mac sign-in has two providers.** It ships the interim PAT paste (works with today's platform) and "Sign in with Every App" (OAuth, PKCE, loopback), which needs the private-every-app feature branch.
- **The product is renamed to Scribe / OpenScribe** (2026-11-07; it was Talk from 2026-11-01, OpenZen before), on macOS 15+. **OpenScribe** is the open-source project: README, repo, package names, docs, anything for SEO or GitHub. **Scribe** is the name inside the product UI (app title, headings, copy, emails, the manifest `name`); never "OpenScribe" in the UI. Repo: github.com/every-app/private-open-scribe. Still `talk` on purpose: the hosted app id (and its D1 database, `every-talk--updates` bucket and talk.<domain> URL) until the Every App gateway can rename an app, then `scribe`; and the `@talk/ui` package name.

- **Cloudflare Access is on.** Setup forces it and everyapp.team uses it, so Sign in with Every App must work behind Access. PAT sign-in stays as the fallback.
- **Transcription uses short chunks through OpenRouter.** The current Mac app first calls the compatibility token route, receives `ai_route_not_allowed`, and uses its existing 20–30 second WAV chunk path. The Worker sends each chunk to `openai/gpt-audio-mini` through OpenRouter's Responses API.
- **Two transcription streams**, mic = `me` and system audio = `them`, which gives speaker labels at twice the cost.
- **Reminders** go out 1 min before events that have attendees or a conference link, offering Join & Take Notes and Take Notes; a second one asks again once a meeting has started without notes.
- **The web app is the main window** (2026-11-01): sidebar, coming up, folders, notes, templates, built with the OpenCRM/OpenSEO component library. The Mac app stays the recorder; web buttons open it through `everyapp://scribe/record` (`talk://record` until 2026-11-09).
- **Kept minimal on purpose:** no chat over notes, no typed-notes-plus-AI editor, no integrations beyond Google Calendar, no invites or avatars. Templates stay (per meeting, per folder, per person).
- **Folders:** private or team; a meeting can be in several; filing in a team folder shares the meeting, and anyone on the team can manage team folders.
- **Team means the whole workspace.** Apps can't read groups yet.
- **A public link shows both the notes and the transcript.**
- **Google Calendar isn't configured on any Gateway yet.** Ben follows setup/google.md with the `google-workspace` client and the `calendar.readonly` scope (rc.14 lists Google's own scope names). Scribe opens without it: Google is an optional feature (`features.calendar`).

- **Sign in with Every App is built on private-every-app's `feature/native-sign-in`**, which is never merged. Draft PR #855; design in docs/design/native-sign-in.md; Ben's platform questions are in that branch's TODO.md.
- **Mac app build:** native SwiftPM (no Xcode project), Swift 5 language mode, Swift Testing. It's signed with `TALK_SIGN_ID`, else "Talk Dev", else Scrawl's "Scrawl Dev" cert (used today so TCC grants survive rebuilds), else ad hoc.
- **Mac transcription:** one ephemeral key per channel, two per meeting. Scrawl's session.update shape. Its own windowed-sinc resampler (testable). No voice processing on the mic (the Settings toggle was removed; only `--selftest --echo-cancellation` reaches it).
- **Mac reminders:** for events with a conference link or any attendee who isn't you. An event already inside the 2-minute window gets one immediate reminder. Ad hoc meetings are titled "Meeting at 3:04 PM".
- **Mac fallback:** each detected turn (≤30 s) goes as an in-memory WAV to the Worker, which drops it after transcription.
- **The end-to-end sign-in test ran once on the onboarding loop's test account (loop-1); any rerun needs Ben to ask for it**, with the Gateway deployed from `feature/native-sign-in`. Local `everyapp dev` can't verify the new token (mirror mode is deferred in the design).
- **Fallback chunks are ≥20 s, cut at a turn end, max 30 s**, not a fixed 30 s, so words aren't split mid-sentence.
- **The Mac app treats a Cloudflare Access redirect or login page as "needs Sign in with Every App"**, never as a sign-out.
- **The Mac mic follows the system default input,** including hot-plug (e.g. AirPods mid-meeting); system audio follows the default output. A Launch at login toggle exists (reminders only arrive while Talk runs).
- **Scribe requires OpenRouter to open.** The operator sets `OPENROUTER_API_KEY` once on the Gateway. Scribe does not require an OpenAI key or an extra-route setting.

## Questions for Ben

- **Which notes model?** The manifest keeps GPT-6 Luna, addressed as `openai/gpt-6-luna` through OpenRouter.
- **Should the platform support native sign-in at all?** (See private-every-app #855 and its TODO section for the full list.) Recommended: yes. It reuses the existing OAuth server with a per-app audience, so there's no new credential or store.
- **Should apps be able to read workspace groups?** Without it, Scribe's "team" is the whole workspace. Recommended: later, as a platform item; not needed for v1.
- **Echo on laptop speakers:** without headphones, the mic also hears the other side, so `me` transcribes `them`. Text-level echo dedupe (on) drops `me` lines that repeat `them`. AVAudioEngine voice processing was never hardware-tested, so its Settings toggle is gone; `talk-helper --selftest --echo-cancellation` keeps it reachable for that test.
- **A Developer ID (Team ID) is required to release the Mac app.** With a self-signed cert, the Keychain partition is the binary's cdhash, so every update signs the user out (found in the e2e run; TCC grants survive, Keychain items don't). Recommended: yes, get a Developer ID before any release; dev rebuilds keep re-signing in with `talk-smoke signin`.
- **Should Record on a reminder also open the conference link?** Recommended: no for v1; the menu has "Join Call".
- **A mic picker in the Mac app?** Recommended: no for v1. Following the system default is what people expect from a call app.
- **Let `ai.routes` be optional in the platform**, with the same need fields as providers? Then an app like Scribe opens without AI set up and falls back gracefully. Recommended: yes, as a small platform change after launch, kept out of the sign-in branch.
- **Gateway "Apps on your devices" table: hidden until a native app has signed in?** Recommended: yes (it's on the feature branch).
- **Gateway local dev in ~/.t3 worktrees:** Vite won't serve files under a hidden folder. Recommended: add the repo root to the gateway's Vite allowed paths (a dev-only fix on main).
- **Managed OAuth and bearer routes:** bearer routes stay bypassed with Access Managed OAuth on, but native sign-in needs Managed OAuth off. Recommended: document it, don't enforce it.
- **"Apps on your devices" keeps a signed-out device listed for up to ~5 min** (a grant grace period plus KV list lag). Recommended: accept for now; filter revoked grants in the list later.
