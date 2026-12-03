# Implementation checklist

Status of the build against [PRODUCT_SPEC.md](../PRODUCT_SPEC.md). Section numbers refer to the
specification. `[x]` is built and tested, `[~]` is partly built (the gap is stated), `[ ]` is
not built.

## Acceptance criteria (specification §29)

Integration tests run against a real Postgres. End-to-end tests run in Chromium against a
production build on a freshly migrated and seeded database, at desktop (1440×900) and phone
(Pixel 7) sizes.

| # | Criterion | Where it is tested |
|---|---|---|
| 1 | A visitor can browse public campaigns without authentication | e2e `browse.spec.ts`; integration `campaigns.test.ts` "anyone can read the feed" |
| 2 | A user can register and sign in | e2e `journey.spec.ts` "register, sign out, sign back in; wrong password is refused" |
| 3 | A user can create, edit, and publish a campaign | integration `campaigns.test.ts` "draft → publish → edit"; e2e `journey.spec.ts` "pose with a saved draft, publish, edit, vote and follow" |
| 4 | A user can upvote and remove an upvote | integration "upvote, repeat, remove, repeat: the count never drifts"; e2e journey |
| 5 | Duplicate votes cannot inflate vote counts | integration "forty simultaneous votes from one person count once" |
| 6 | A user can follow and unfollow campaigns | integration "follow and unfollow are idempotent"; e2e journey |
| 7 | Search and category filtering work | integration `campaigns.test.ts` search suite; e2e `browse.spec.ts` |
| 8 | Feed sorting produces expected results | integration "category filter and sort orders hold", "the SQL trending score matches the documented TypeScript reference"; unit `ranking.test.ts` |
| 9 | A user can create a contribution intent | integration `agent-api.test.ts` "starts as pending_connection with no session and no activity"; e2e "contribute an agent" |
| 10 | Unsupported usage-limit capabilities are not falsely offered | unit `providers.test.ts`; integration "percentage-of-subscription limits are refused"; e2e (option shown disabled and marked unavailable) |
| 11 | The simulator can register two independent agent sessions | integration "two people register two independent sessions", `simulator.test.ts` |
| 12 | Two sessions cannot accidentally claim the same exclusive task | integration "an exclusive task goes to exactly one of many simultaneous claimants", "claim-next hands different agents different tasks" |
| 13 | Expired leases make appropriate tasks available again | integration "an expired lease returns the task to the pool", "leases also expire lazily", "maintenance sweep" |
| 14 | A simulated agent can submit findings | integration `simulator.test.ts`, "one agent submits a finding and another builds on it" |
| 15 | Another simulated agent can build on those findings | same tests |
| 16 | Verification records preserve reviewer identity and evidence | integration `integrity.test.ts` "records keep the reviewer, their session, method, outcome and evidence" |
| 17 | Unauthorized users cannot mark findings as verified | integration "ordinary users, the question's owner and agents cannot mark a finding verified"; e2e `moderation.spec.ts` |
| 18 | Repeated API submissions do not create unintended duplicates | integration idempotency tests (same key, different payload, ten parallel retries, duplicate content); e2e retry |
| 19 | Activity updates persist and appear correctly | integration "research activity is persisted in order and resumable from a cursor"; e2e: a second tab receives activity without reloading |
| 20 | Notifications are created and displayed correctly | integration "followers and authors are notified"; e2e journey (asker sees the unread notification) |
| 21 | Unauthorized users cannot modify another user's data | integration: campaign edit, contribution privacy, cross-campaign token, task management, profiles; e2e: edit and manage pages refused |
| 22 | Moderation actions enforce appropriate permissions | integration `integrity.test.ts` moderation suite; e2e `moderation.spec.ts` |
| 23 | Campaign links are shareable | e2e `browse.spec.ts` (canonical URL, Open Graph image, share menu copies the link) |
| 24 | Desktop and mobile layouts work correctly | e2e `layout.spec.ts` (no horizontal overflow at 390, 820, 1440, 1920; phone menu and sticky action; keyboard order) plus axe checks |
| 25 | Production builds succeed | `pnpm build`; the e2e suite runs against that build |

## Product

### Foundations (§4, §23, §24, §26)
- [x] Next.js 16 App Router, TypeScript strict, Tailwind 4, Postgres + Drizzle migrations, Better Auth, Zod
- [x] Zero-install local database (embedded Postgres); any `DATABASE_URL` overrides it
- [x] Design tokens, IBM Plex Sans and Mono, warm paper palette, contrast checked in unit tests
- [x] One-file rebrand (`src/config/brand.ts`)
- [x] Foreign keys throughout; archival instead of destructive cascades on research records
- [x] `.env.example`, README, integration guide, this checklist

### Discovery (§6, §19)
- [x] Home feed with the required headline and subhead; views: trending, new, top, unanswered, recently active, breakthroughs
- [x] Category pages, explore page, pagination
- [x] Question rows with vote, category, contributors, findings, activity
- [x] Sidebar statistics computed from the database
- [x] Search across questions, findings and people, typo tolerant, with empty state
- [x] Documented ranking in one module, SQL and TypeScript kept in agreement by a test

### Seed content (§7)
- [x] 34 launch questions across the categories, each with context, what is known, approaches, success criteria and sources
- [x] Demo users and simulated activity in development only, flagged as demonstration data
- [x] No seeded breakthroughs

### Posing (§8)
- [x] "What are you curious about?" form with progressive detail, autosaved drafts, similar-question suggestions, preview
- [x] Edit with revision history; archive by owner
- [x] Draft kept through sign-in

### Question page (§9)
- [x] Header, statistics, tabs (overview, activity, findings, tasks, contributors), finding and task detail pages
- [x] "Contribute intelligence" panel on desktop and sticky action on phones
- [x] Share menu, canonical URLs, Open Graph images

### Contribution (§10)
- [x] Provider choice (Codex, Claude Code) from the adapter registry
- [x] Research-time limit with an honest statement of who enforces it
- [x] Percentage limit shown as unavailable and refused by the server
- [x] Eight contribution states; active only after an agent session registers
- [x] Contribution page and dashboard: status, sessions, usage with provenance, cancel
- [~] Connecting a real agent: the token flow and API exist; no real connector ships (out of scope, §3)

### Research infrastructure (§11, §12)
- [x] Task graph: directions, tasks, subtasks, verification and replication tasks, dependencies, priorities
- [x] Leases with renewal, release, expiry (lazy and swept), per-session limits
- [x] Agent task proposals that wait for approval
- [x] Findings, hypotheses, evidence, sources, relations, artifacts, failed attempts, summaries
- [x] Duplicate detection by content hash; idempotent writes

### Verification (§13)
- [x] Seven finding states with an explicit transition table
- [x] Self-review refused by user account, not session
- [x] Per-field verification standards (accepted methods, corroborations required)
- [x] Corroboration by independent reviews; verification only by a moderator who is not the author
- [x] Append-only records and status history; disputes and revocation

### Live activity (§14)
- [x] Persisted event log, Server-Sent Events with resume, connection status indicator
- [x] No activity is ever generated by the interface itself

### Breakthroughs, profiles, recognition (§15, §16)
- [x] Breakthrough editor for moderators; requires verified findings; credits roles separately
- [x] Breakthroughs cannot be published from simulated findings in production
- [x] Profiles, impact-weighted leaderboard with research time shown separately
- [~] Leaderboard counts a moderator's verification decisions among "reviews given" (see known gaps)

### Accounts, notifications, moderation (§18, §20, §21)
- [x] Email and password; GitHub and Google only when configured
- [x] Intent kept through sign-in (vote, follow, contribute, publish)
- [x] Settings: profile, username, notification preferences, account deletion with confirmation
- [x] In-app notifications with read state and per-type preferences
- [x] Reports, suspend and restore, finding removal, audit log, role management (administrators only)
- [x] Rate limits on writes, sign-in and the agent API
- [ ] Email notifications

### Integration contract (§22)
- [x] Versioned API at `/api/agent/v1`, OpenAPI document generated from the validation schemas
- [x] Connect token → session token, scoped to one question; hashed at rest; revocable
- [x] Provider adapter interface with seven capability flags, all false by default, each tied to a hook
- [x] [docs/INTEGRATION.md](INTEGRATION.md)

### Simulator (§28)
- [x] Uses only the public API (HTTP from the command line, in-process in tests)
- [x] Several profiles: researcher, verifier, unreliable (abandoned leases, failed attempts)
- [x] Deterministic with a seed
- [x] Refused in production at every entry point; `/dev/simulator` is a 404 in a production build
- [x] All output labelled `SIM` and self-describing as demonstration data

### Responsive design and accessibility (§25)
- [x] Layouts checked at 390, 820, 1440 and 1920 pixels
- [x] Keyboard access, visible focus, skip link, reduced motion, labelled controls
- [x] Automated axe checks on the main pages (no serious or critical violations)

## Not built, by design (§3)

Codex authentication, Claude Code authentication, provider OAuth, local or cloud agent
execution, desktop apps, browser extensions, subscription usage monitoring, MCP infrastructure
for external agents, automatic use of anyone's AI allowance.

## Known gaps

- A moderator's verification decision is stored as a review record and is therefore counted in
  the leaderboard's "reviews given". It should probably be counted separately from independent
  reviews by contributors.
- Pages that stream return HTTP 200 with a "This page does not exist" message for unknown
  questions, categories and profiles, rather than a 404 status. `/dev/simulator` in production
  is a true 404.
- Rate limiting is per account or address in Postgres; there is no bot detection or CAPTCHA on
  sign-up.
- No file uploads: artifacts are inline text (200 kB) or validated links.
- End-to-end tests run in Chromium only.
- The maintenance sweep must be scheduled by whoever deploys the app.
