# TitiLinks — Working Rules

## Editing discipline
- File contents on disk always win over memory/index/observations. Never edit from recall — always read the target region immediately before editing.
- Stay inside the files the task names; when it names none, touch only the files the change needs. When a brief gives an exact FIND/REPLACE and its anchor doesn't match or is ambiguous, re-read the file to find the intended target; if it is still unclear, stop and flag it rather than guess — a wrong guess lands an edit the architect never specified.
- Never refactor, rename, or "improve" code outside the requested change.
- Architect the right home for a feature up front. Don't drop a control into a convenient-but-wrong surface meaning to relocate it later — that breeds duplicates and rework. Decide where it belongs and build it there once.
- Reuse what already exists. Before adding any UI, find the component, pattern, and sizing the app already uses for that thing and match it. Don't reinvent a control that already ships.

## Working through a task
- Finish the whole task. Do not stop to ask whether to continue while work remains that does not need Joey's answer. Work through ordinary errors; stop only for a real blocker or before a risky or destructive action.
- Stop when the requested work is done and checked. Do not add unrequested features, tests, docs or refactors; mention useful extras at the end instead.
- On long runs, give a one-line status update every few tool calls.
- Before reporting done, run a real check (tests, typecheck, build, or the changed command). Say plainly what you could not verify.

## Layout & fit — verify BEFORE handing off any UI change
This is the #1 source of rework. Editors and menus in this app render in TWO widths:
- **Slide-in panel** (`panelMode`) — roughly phone width, the narrow one. This is the surface the user actually edits in. **Design to this width by default.**
- **Wide popup `Dialog`** — the fallback, much wider.

Rules:
- Before exposing or editing any menu/editor UI, confirm which surface it renders in and verify the layout fits the NARROW panel.
- In the panel: single-column fields, full-width inputs, `truncate` on anything long (URLs, labels). No multi-column grids in the panel — they overflow off-screen.
- A component shared between panel and dialog is constrained by the panel. Make it fit there; the dialog has room to spare.
- Mentally render the change at panel width before writing it. If the right edge would clip, it's wrong — fix it first, don't ship it for the user to discover.

## Checks
- Run on every task that changes code, tests, scripts or config: `npm run guard && npx tsc -p tsconfig.app.json --noEmit`
  (bare `tsc --noEmit` is a false pass — the root config checks zero files). A docs-only task may skip it; say so in the report.
- End every task with that check + `git diff --stat`. The user reviews the diff and commits, unless the task says to commit (see Git).

## Git
- NEVER `git add -A` or `git add .` — untracked screenshots/docs must stay untracked. Use `git add -u` plus explicitly named new files.
- Never commit, merge, push, or touch main unless the task explicitly says to.
- Never force-push.

## Protected — do not modify without an explicit task naming them
- Hero / crop / SmoothImage / getCroppedCanvas system in EditableProfileView.tsx
- src/hooks/useAuth.tsx

## Supabase
- Production project ref: ohmvlypcbrfkuudcuqub. supabase/config.toml line 1 points at an ORPHAN project — never `supabase db push` or `supabase link`.
- Edge function deploys require `--project-ref ohmvlypcbrfkuudcuqub`.
- TL.EDGE.1 post-deploy probes (after deploying `unfurl` + `youtube-feed` and `supabase functions delete qr`), each with `apikey: <anon key>` AND `Authorization: Bearer <anon key>` (what a visitor's browser sends with no session — a bare `apikey` never reaches the function, the gateway answers 401 `UNAUTHORIZED_NO_AUTH_HEADER`), against `https://ohmvlypcbrfkuudcuqub.supabase.co/functions/v1/`:
  - `POST unfurl` body `{"url":"https://example.com"}` → **401** (`Sign in to fetch link previews.`)
  - `POST youtube-feed` body `{"channel_id":"UCBR8-60-B28hp2BmDPdntcQ","limit":3}` → **403** (`This feed is not configured on any page.`); body `{"input":"https://www.youtube.com/@youtube"}` → **403** (`Sign in to resolve a new feed.`)
  - `GET qr?url=https://example.com` → **404** (function deleted)
  - `tests/58-edge1-function-gates.spec.ts` automates these plus the signed-in / configured-source 200 paths; it hits the LIVE functions, so it is only green after the deploy.
- All SQL is run by the USER in the Supabase web SQL editor — never run DB/SQL from the CLI or MCP.

## Account roster (prod, ohmvlypcbrfkuudcuqub)
Five accounts exist in `auth.users`. Know which one you are touching before any write.
- **joeyc** — Joey's PERSONAL page (`3eb457d7-…`). Never a test target. The Aug 18-19 2026 incident minted 32 duplicate blocks here while specs shared it; `tests/auth.setup.ts` refuses this id by name.
- **joey2019pwtestbattery** — the PRO battery (`d3f1cfce-…`, TL.ISO.1). Comped to `'infinity'` (TL.COMP.4). Every spec that is not free-tier specific runs as this account. Reseed with `node scripts/reset-test-account.mjs` (prints SQL; Joey runs it).
- **joey2019pwtestfree** — the FREE account (`87d14c9b-…`, TL.HARNESS.FREE.1). Signed up through the real onboarding on 2026-09-07: plan `free`, `comped_until` null, one page, left exactly as onboarding built it. It exists to prove the CLOSED side of plan gates the battery can only prove open. **Never comp it, never seed it, never reset it** — `scripts/reset-test-account.mjs` refuses its handle, and a spec may only write to it under an explicit `allowWrites()` that restores what it changed.
- **joey2019pwtestonb** — Joey's MANUAL test account (`c46470a0-…`, TL.DOC.ROSTER.1). Signed up through the real onboarding on 2026-09-09 to check onboarding by hand. NOT in `.env.test`; no spec, fixture, or storageState may reach it; the agent never reseeds, comps, or edits it — only Joey touches it, from the browser.
- **mecivietnam** — a REAL customer. Never a test target, never an example, never touched.

Specs reach the battery through the project-level storageState (`tests/.auth/user.json`) and the free account through `withFreeUser(browser, fn)` from `tests/fixtures.ts` — one door, two keys. Opening `tests/.auth/free.json` any other way skips the write guard and fails the PW-ONE-DOOR invariant.

## Dev server
- Dev runs on **8085** (`strictPort`). Check 8085 before starting anything — if a server is already up, reuse it rather than starting a second one.
- `npm run dev` sweeps 8085 first (`predev`). A listener that answers HTTP is healthy and is never killed: predev prints `port 8085 is already serving (PID n) — reuse it. Not killed.` and exits 1. That is NOT a failure — point your work at the server that is already running.
- Only a listener that does not answer is stale, and only those get killed.
- `node scripts/kill-stale-dev.mjs 8085 --force` restores the old kill-anything behaviour. Never use `--force` without Joey's word.

## Battery
- The full Playwright battery runs as short sequential parts, desktop then mobile, via `scripts/battery.ps1`: A = specs `0*`–`3*`, B = 40–99, C = 100–109, D = 110–113, E = 114–116, F = 117–118, G = 119 onward (`desktop-A` … `mobile-G`). Each part is its own `playwright test` run, so each re-runs `setup` and starts with a fresh 60-min Supabase token; each is cut to finish in about 35 minutes.
- A spec falls into a part by its number — a new spec needs no script edit. The summary log warns when a part ran longer than 45 minutes: cut that part in two in `$partRanges`. A part that outlives its token fails wholesale ("This page couldn't be loaded" / the sign-in page), as on 2026-12-31.
- Hard stop: specs 112–120 freeze the browser clock, so in parts D–G nothing renews the sign-in. Every part's run is stopped at 54 minutes (`--global-timeout`; change with `-LimitMinutes`). A part that hits it writes `[part] DID NOT FINISH: stopped at the N-minute limit. Cut this part in two in scripts\battery.ps1.` to the summary log, with Playwright's `interrupted` and `did not run` counts.
- Launch it OUTSIDE Claude Code, Chrome closed, dev server already up on 8085, with this one line:
  `Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File scripts\battery.ps1' -WorkingDirectory 'C:\dev\titilinks' -WindowStyle Hidden`
- Logs: `battery-<date>-<project>-<part>.log`; the count lines and each part's minutes land in `battery-<date>-summary.log`, rewritten after every part. Chosen parts only: `-File scripts\battery.ps1 -Parts mobile-A,mobile-G` (`-Quarters` still works as the old name).

## Environment
- Windows + PowerShell semantics for any commands suggested to the user; the agent shell is bash.

## Final reply — REPORT format (Joey pastes this into the architect chat)
Every task ends with a REPORT and nothing after it. Under ~60 lines. No file contents or diffs unless the task asked for specific files by name.
1. One line: task/brick ID, what was done, and whether anything is committed or pushed.
2. Departures from the spec, most important first, each with its reason — or "None".
3. Verification table: check → result (lint/typecheck/guard, each test run with pass/fail counts, any live probes).
4. `git status --short`; after a push, `git log -1 --oneline` and HEAD vs `origin/main`.
5. "Worth knowing": at most three short notes (risks, follow-ups, what to check after deploy).
Long explanations, walkthroughs of the code, and full diffs stay in the terminal — they are not part of the reply.
