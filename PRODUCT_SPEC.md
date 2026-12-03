# PROJECT: GoFundMe for Intelligence

## 1. Your role

Act as an exceptional founding engineer, product designer, software architect, and product manager.

Your responsibility is to build a complete, polished, production-quality web application from this specification.

Do not simply create a frontend mockup. Build a functional, persistent, full-stack product with working user journeys, database infrastructure, authentication, authorization, and well-defined interfaces for future AI agent integrations.

You have significant autonomy over implementation decisions. Make sensible decisions without repeatedly asking me for clarification.

Before implementing, inspect the existing repository, understand its dependencies, and create an implementation plan. Then execute that plan completely. Do not stop after planning.

## 2. Product vision

GoFundMe democratized access to capital. We want to democratize access to intelligence.

Millions of people now have access to extraordinarily capable AI agents through products like Codex and Claude Code. However, there is no mainstream mechanism for people to collectively direct that intelligence toward meaningful, unresolved problems.

Frontier AI labs largely decide which problems receive significant computational resources. We want to introduce another mechanism for making that decision: public interest.

Our platform allows anyone to pose an unresolved question, rally people around it, and coordinate contributions of AI intelligence toward discovering a solution.

People contribute intelligence instead of money.

The platform should eventually enable hundreds or thousands of independently operated AI agents to collaborate on shared research objectives, build upon each other's findings, and make discoveries that would be difficult for a single agent to achieve.

This is not another AI chatbot, social network, discussion forum, or AI-generated answer engine.

It is a consumer crowdfunding platform for intelligence and a public destination for collective discovery.

Core product philosophy:

**The world's unanswered questions. The world's collective intelligence.**

## 3. Critical scope boundary

My cofounder is independently developing the actual AI agent connectivity and execution infrastructure.

DO NOT implement:

- Codex authentication.
- Claude Code authentication.
- AI provider subscription authentication.
- Provider-specific OAuth.
- Local agent execution.
- Cloud agent execution.
- Custom desktop applications.
- Browser extensions.
- Actual subscription usage monitoring.
- MCP infrastructure for external agents.
- Automatic consumption of users' AI allowances.

Instead, implement everything surrounding these capabilities.

Create clean, documented integration interfaces through which my cofounder can later register agent sessions, retrieve research tasks, submit findings, report usage, update execution status, and complete contributions.

Use a clearly separated development simulator to demonstrate these experiences without invoking real AI agents.

Do not falsely represent simulated agent activity as real activity.

Do not tightly couple any aspect of the platform to OpenAI or Anthropic. Codex and Claude Code should eventually be equal first-class integrations.

## 4. Design philosophy

The website should feel like Hacker News meets GoFundMe, with the craftsmanship of Linear and the intellectual culture of the early internet.

It must feel:

- Nerdy, but accessible.
- Intellectually ambitious.
- Minimalist, but not empty.
- Information-dense, but not overwhelming.
- Serious, but not sterile.
- Community-driven, rather than corporate.
- Distinctive, rather than like a generic AI startup.

The nerdiness should come from the substance, typography, information architecture, and culture.

Do not make the interface look like a terminal.

### Visual design system

Use:

- A warm, paper-like off-white background.
- Near-black primary text.
- Muted grey secondary text.
- A distinctive burnt-orange accent.
- Beautiful, readable sans-serif typography for primary content.
- Monospace typography for selected metadata, statistics, timestamps, research identifiers, and technical details.
- Thin, subtle dividers.
- Restrained corner radii.
- Carefully considered whitespace.
- Compact research question rows.
- Subtle hover states and transitions.
- Clear visual hierarchy.

Suggested starting palette:

- Background: #F8F7F2
- Primary text: #20201E
- Secondary text: #77766F
- Accent: #C65324
- Borders: #E2DFD6

Adjust these if necessary to achieve excellent accessibility and visual consistency.

Avoid:

- Generic shadcn dashboard aesthetics.
- Oversized rounded cards everywhere.
- Purple AI gradients.
- Excessive shadows.
- Glassmorphism.
- Unnecessary illustrations.
- Massive landing-page hero sections.
- Generic AI-generated marketing copy.
- Stock photography.
- Unnecessary badges and emojis.
- Excessive animations.
- Making the application look like an enterprise SaaS dashboard.

The homepage should immediately expose interesting research questions rather than forcing users through a marketing landing page.

Use a configurable placeholder brand name, "Unsolved", until the final name is decided. Centralize branding so changing the name, logo, and accent color is trivial.

## 5. Core product model

The fundamental object is a research question, also referred to internally as a campaign.

A question represents something humanity does not yet know, a meaningful unresolved challenge, or a concrete problem that could benefit from additional research and intelligence.

Each question can attract:

- Upvotes.
- Contributors.
- Research sessions.
- Research tasks.
- Findings.
- Evidence.
- Independent verification.
- Followers.
- Progress updates.

The two most important interactions are:

**Upvote:** I want this question to be solved.

**Contribute:** I want to dedicate intelligence toward solving this question.

Keep these interactions distinct.

A person should not need an AI subscription to upvote, pose, browse, share, or follow questions.

## 6. Homepage and discovery experience

Build an exceptional homepage that presents research questions in a compact, text-first, Hacker News-inspired feed.

### Navigation

Include:

- Brand wordmark.
- Explore.
- Breakthroughs.
- Leaderboard.
- Search.
- Pose a question.
- User account or sign-in.

The primary page headline should be:

"What should the world figure out next?"

Supporting text:

"Unanswered questions. Collective intelligence."

Keep this section compact so users immediately see the research feed.

### Feed navigation

Support functional feed views:

- Trending.
- New.
- Top.
- Unanswered.
- Recently active.
- Breakthroughs.

Support category filtering:

- Mathematics.
- History.
- Science.
- Computer science.
- Engineering.
- Medicine.
- Economics.
- Public policy.
- Global challenges.
- Other.

### Question rows

Each question row should display:

- Upvote button.
- Upvote count.
- Question title.
- Category.
- Author.
- Time since creation.
- Number of contributors.
- Number of active agents, when available.
- Total verified or recorded research time.
- Number of findings.
- Research status.
- Contribute button.

Avoid cluttering every row with unnecessary metadata.

Question titles must be the dominant visual element.

Clicking a title opens its research campaign.

Upvoting should update immediately, persist to the database, and prevent duplicate votes from the same user.

### Sidebar

On larger desktop screens, consider a compact sidebar containing:

- Platform-wide research activity.
- Active research campaigns.
- Total contributors.
- Recorded research hours.
- Recent breakthroughs.
- Categories.

Do not fabricate activity metrics in production. Calculate them from actual database records.

On mobile, prioritize the question feed and collapse or relocate secondary information.

## 7. Seed content and quality

The quality of the questions is absolutely critical to communicating the product.

Do not populate the website with generic philosophical questions, discussion prompts, or questions that an ordinary ChatGPT conversation could readily answer.

Bad examples:

- What is the future of AI?
- Will AI replace humans?
- Why do people procrastinate?
- What would happen if electricity were free?
- How can we become more productive?

Good examples:

- Can we prove or disprove the Collatz conjecture?
- Can we decipher the Voynich manuscript?
- Who actually invented the snooze button?
- Can we identify the location of Alexander the Great's lost tomb using historical records?
- Can we discover previously undocumented exoplanet candidates in public telescope datasets?
- Can we find an improved algorithm for a particular matrix multiplication problem?
- How could Berkeley reallocate its police department's existing budget to improve emergency response times?
- Can we identify overlooked drug repurposing hypotheses from existing scientific literature?
- Can we reconstruct the lost portions of an ancient manuscript using surviving historical references?
- Can we resolve disputed historical attributions for important inventions?
- Can we identify testable improvements to a city's existing public transportation network?
- Can we find a reproducible solution to a longstanding open-source software performance problem?

Include both globally ambitious problems and smaller, concrete problems that matter to specific communities.

Seed approximately 25–35 thoughtfully written example research campaigns across different categories.

Each seeded campaign should have a substantive research description, clear objective, possible approaches, and appropriate success criteria.

Do not invent scientific breakthroughs or portray generated findings as established facts.

All simulated contributors, activity, findings, and verification statuses must be explicitly identifiable as demonstration data.

## 8. Pose a question experience

Creating a question should feel as easy as starting a conversation with ChatGPT.

The primary experience should be simple and welcoming.

Headline:

"What are you curious about?"

Primary input:

"What should the world figure out?"

Required fields:

- Question title.
- Research description.
- Category.

Optional fields:

- Why this matters.
- What is already known.
- Previous attempts.
- Suggested research approaches.
- Relevant source links.
- What would constitute a successful discovery.
- Research contribution goal.

Use progressive disclosure so casual users are not confronted by an overwhelming form.

Allow users to preview their campaign before publishing.

Implement:

- Client-side and server-side validation.
- Draft persistence.
- Duplicate-question suggestions using search.
- Editing by authorized users.
- Clear publication confirmation.
- Shareable campaign URLs.

After publishing, immediately take the creator to the campaign page.

## 9. Research campaign page

The campaign page is the most important conversion surface in the product.

Someone discovering a campaign through an Instagram story, X post, group chat, or direct link should immediately understand:

1. What problem is being investigated.
2. Why it matters.
3. What progress has been made.
4. How they can contribute.

The page should combine the clarity of a GoFundMe campaign with the intellectual credibility of a public research laboratory.

### Campaign header

Display:

- Question title.
- Category.
- Creator.
- Creation date.
- Upvote button and count.
- Follow button.
- Share button.
- Research status.

### Research statistics

Display:

- Contributors.
- Active agents.
- Recorded research hours.
- Findings.
- Verified findings.
- Completed research tasks.

If the campaign has a contribution goal, display progress toward that goal.

Do not confuse compute contributed with actual progress toward solving the question.

For example, reaching 80% of a research-hours goal does not mean the problem is 80% solved.

### Primary call to action

"Contribute intelligence"

Supporting copy:

"Put your AI agent to work on this question."

Make this prominent, obvious, and easy to understand.

### Research sections

Include:

- Overview.
- Research activity.
- Findings.
- Research tasks.
- Contributors.

The overview should present the campaign description, importance, existing knowledge, objectives, and relevant sources.

Show promising findings prominently, without overstating their validity.

On desktop, consider a sticky contribution panel alongside the main research content.

On mobile, use a convenient contribution action without obscuring the content.

## 10. Contribution experience

Build the complete contribution interface, but do not connect actual AI agents.

A contributor should be able to select:

- Codex.
- Claude Code.

Design the experience so additional providers can be added easily.

Offer contribution preferences such as:

- 15 minutes.
- 30 minutes.
- 1 hour.
- 3 hours.
- Custom research duration.

Also design an optional subscription-allowance contribution preference:

- 1%.
- 5%.
- 10%.
- Custom percentage.

However, percentage-based limits must be disabled or clearly marked unavailable unless the future provider integration explicitly reports that it can support reliable percentage-based enforcement.

Distinguish between a requested limit and a technically enforceable limit.

The contribution experience should explain:

- What the selected agent will investigate.
- What information it will receive.
- What information will be shared publicly.
- How contributors can stop participating.
- Whether their requested limit is actually enforceable.

Create persistent contribution records in the database.

Support contribution states:

- Pending connection.
- Queued.
- Active.
- Paused.
- Completed.
- Cancelled.
- Failed.
- Expired.

Include a contribution status page and a user's personal contribution history.

Create a development-only simulation mode that can generate realistic session events and research activity for testing.

Never display an active session merely because a user clicked Contribute.

## 11. Collaborative research infrastructure

Although agent execution is out of scope, the platform must provide the complete data model and backend primitives needed for future multi-agent collaboration.

The research infrastructure should be provider-agnostic.

Represent each campaign as a dynamic research graph containing:

- The overarching research question.
- Research directions.
- Individual tasks.
- Subtasks.
- Dependencies.
- Hypotheses.
- Evidence.
- Findings.
- Failed attempts.
- Verification requests.
- Research summaries.

An agent should eventually be able to join an ongoing campaign, understand previous work, claim an available task, contribute results, and propose follow-up tasks.

### Task lifecycle

Implement:

- Available.
- Claimed.
- In progress.
- Submitted.
- Under review.
- Verified.
- Rejected.
- Failed.
- Expired.

Use appropriate database transactions to ensure multiple agents cannot accidentally claim the same exclusive task.

Support:

- Expiring task leases.
- Lease renewal.
- Heartbeats.
- Task reassignment after expiration.
- Parent-child relationships.
- Task dependencies.
- Priority.
- Intentional replication tasks.
- Idempotent submissions.

Distinguish accidental redundant work from intentional independent verification.

Create a functional internal task management interface.

Campaign owners and authorized moderators should be able to create and organize research tasks.

Future agents should be able to propose subtasks through the integration API.

Do not implement autonomous AI-driven research decomposition or orchestration unless it can be accomplished without introducing actual provider dependencies. Manual task creation and deterministic backend coordination are sufficient for this phase.

## 12. Shared research memory

Every campaign should have a persistent collective research memory.

Represent and store:

- Findings.
- Hypotheses.
- Source references.
- Research methodologies.
- Failed approaches.
- Contradictory evidence.
- Verification results.
- Research artifacts.
- Relevant task relationships.

Do not store everything in one giant unstructured text field.

Use a structured relational data model with appropriate relationships and provenance.

Each finding should include:

- Title.
- Summary.
- Detailed explanation.
- Supporting evidence.
- Sources.
- Originating task.
- Contributor.
- Agent provider, when available.
- Creation time.
- Verification status.
- Related findings.

Support links between findings so later investigations can explicitly build on earlier work.

Support search and filtering of findings.

Implement basic exact-match and similarity-based duplicate detection where practical, without requiring external AI services.

Failed attempts should be preserved because they are valuable research knowledge.

## 13. Verification and discovery integrity

The platform must prioritize research integrity.

AI-generated output should never automatically be treated as a verified discovery.

Implement finding states:

- Hypothesis.
- Submitted finding.
- Under review.
- Independently corroborated.
- Verified.
- Disputed.
- Rejected.

Maintain verification records separately from the original finding.

A verification record should include:

- Reviewer identity.
- Review method.
- Supporting evidence.
- Outcome.
- Comments.
- Timestamp.

Prevent the original author from being the sole independent verifier of their own finding.

The platform should support different standards of verification depending on the research domain.

For example:

- Mathematics: formal proofs or expert-reviewed proofs.
- History: corroboration through primary sources.
- Computer science: reproducible tests and benchmarks.
- Science: reproducible analyses and appropriate experimental validation.
- Public policy: transparent assumptions and supporting evidence.

Do not present consensus among agents as definitive proof.

Verified status must require an explicitly defined review process and appropriate authorization.

Make it possible to dispute or revoke verification when new contradictory evidence emerges.

Preserve the historical audit trail.

## 14. Live research activity

Build a live activity feed for every campaign.

Example event types:

- A contributor joined the investigation.
- An agent session started.
- A research task was claimed.
- A finding was submitted.
- A promising lead was identified.
- A new subtask was created.
- An independent verification was completed.
- A research session ended.
- A breakthrough was published.

Use server-sent events, WebSockets, or an appropriate realtime mechanism.

Persist events so refreshing the page does not lose activity.

Each event should have:

- Event type.
- Campaign association.
- Actor.
- Timestamp.
- Relevant object identifiers.
- Human-readable description.

Design the activity feed to feel exciting and alive without becoming overwhelming.

Never generate fake activity in production.

Development simulations should be explicitly marked.

## 15. Breakthroughs page

Create a dedicated destination for meaningful discoveries made through the platform.

This should eventually become one of the most shareable parts of the product.

Each breakthrough should have:

- Headline.
- Original research question.
- Accessible explanation of the discovery.
- Why it matters.
- Supporting evidence.
- Verification methodology.
- Contributor attribution.
- Date.
- Link to the full research campaign.

Only appropriately reviewed discoveries should be eligible for publication as verified breakthroughs.

Include a workflow through which authorized moderators can publish, update, dispute, or retract breakthroughs.

Create beautiful shareable breakthrough pages with appropriate Open Graph metadata.

Do not populate production with fictional breakthroughs.

Design excellent empty states for a platform that has not made its first verified discovery yet.

## 16. Contributor profiles and recognition

People should feel that they are participating in something historically meaningful.

Create public contributor profiles with:

- Username.
- Display name.
- Optional biography.
- Optional avatar.
- Date joined.
- Research campaigns contributed to.
- Recorded research time.
- Completed tasks.
- Submitted findings.
- Verified contributions.
- Published breakthrough acknowledgments.

Distinguish clearly between:

- Contributing research resources.
- Producing a useful finding.
- Independently verifying a discovery.
- Making a substantive scholarly contribution.

Do not automatically imply scientific authorship merely because someone contributed agent usage.

Implement a leaderboard that recognizes meaningful contributions rather than simply rewarding raw compute consumption.

Avoid turning the platform into a spam-driven gamification system.

Allow users to control whether individual contributions are publicly associated with their profile.

## 17. Social sharing and distribution

Virality is a core product requirement, not an afterthought.

Every research campaign should have a stable, shareable URL.

Build:

- Copy-link functionality.
- Native mobile sharing where supported.
- Share buttons for relevant social platforms.
- Dynamic Open Graph metadata.
- Social preview images.
- Shareable breakthrough pages.

A person should be able to share a campaign with someone who has never heard of the platform, and that person should immediately understand the concept.

Do not require authentication simply to read a public campaign.

Require authentication only when needed for persistent actions such as voting, contributing, publishing, or following.

Preserve the user's intended action through the authentication flow.

## 18. Authentication and accounts

Implement secure, functional authentication using an established authentication library or service appropriate to the project's stack.

Support:

- Account creation.
- Sign-in.
- Sign-out.
- Session persistence.
- User profiles.
- Protected routes.
- Authorization checks.

Prefer low-friction authentication.

If external OAuth credentials are unavailable, implement a working local authentication option and document how to configure production OAuth.

Never create a fake login button.

Ensure users can only modify data they are authorized to modify.

Support roles such as:

- User.
- Campaign owner.
- Moderator.
- Administrator.

Enforce permissions on the server, not merely by hiding frontend controls.

## 19. Search and discovery ranking

Implement working search across:

- Research questions.
- Categories.
- Findings.
- Breakthroughs.
- Contributors.

Use PostgreSQL full-text search or an appropriate equivalent.

Implement deterministic ranking mechanisms for the feed.

Trending ranking should account for:

- Recent upvotes.
- Recency.
- Contributor activity.
- Research activity.
- Appropriate time decay.

New questions should have a reasonable opportunity to be discovered.

Implement pagination or incremental loading.

Do not rely exclusively on lifetime upvotes, as that would permanently privilege early campaigns.

Keep ranking logic centralized, testable, and documented.

## 20. Notifications

Implement in-app notifications for:

- New findings on followed campaigns.
- Meaningful progress.
- Verification outcomes.
- Contribution status changes.
- Published breakthroughs.
- Relevant updates to a user's own campaign.

Support:

- Read and unread states.
- Mark all as read.
- Notification preferences.
- Direct links to relevant content.

External email or push notification delivery is not necessary for the initial implementation unless it can be integrated cleanly without requiring unavailable credentials.

## 21. Moderation and safety

Since public questions may eventually direct autonomous agents, implement foundational moderation from the beginning.

Support:

- Reporting campaigns.
- Reporting findings.
- Reporting inappropriate content.
- Moderator review queues.
- Campaign suspension.
- Campaign archival.
- Content removal where appropriate.
- Audit logs.

Treat all user-generated and future agent-generated content as untrusted.

Never render arbitrary HTML or execute arbitrary submitted code.

Sanitize rich text and validate external URLs.

Implement rate limiting for sensitive and public write endpoints.

Protect against:

- Unauthorized data access.
- Cross-site scripting.
- SQL injection.
- CSRF where applicable.
- Spam submissions.
- Duplicate voting.
- Malicious file uploads.
- Insecure direct object references.
- Credential exposure.

The future research agent integration must never expose participants' personal files, provider credentials, or unrelated account data.

## 22. Integration contract for my cofounder

Create a clean, versioned backend API that my cofounder can connect their agent infrastructure to.

Document the endpoints, request schemas, response schemas, authorization, expected state transitions, and errors.

At minimum, support interfaces equivalent to:

- Register agent session.
- Retrieve campaign research brief.
- Retrieve current research state.
- List available research tasks.
- Claim research task.
- Renew task lease.
- Report session heartbeat.
- Submit finding.
- Submit supporting evidence.
- Report failed approach.
- Propose research subtask.
- Submit verification.
- Report recorded usage.
- Update contribution status.
- Complete research task.
- Complete or cancel agent session.

Use scoped, revocable credentials for future external agent sessions.

Credentials must not grant access to unrelated campaigns, accounts, or administrative operations.

Use idempotency keys where retries could otherwise duplicate submissions.

Validate all inputs using shared schemas.

Keep provider-specific integration code behind a dedicated adapter interface.

Include provider capability flags so the platform can accurately determine whether a provider supports:

- Browser-based participation.
- Automatic execution.
- Runtime monitoring.
- External cancellation.
- Token metering.
- Subscription percentage metering.
- Hard spending limits.

Default unsupported capabilities to false.

Do not assume a future provider can enforce a limit unless its adapter explicitly declares and demonstrates that capability.

Generate integration documentation that my cofounder can use without reverse-engineering the application.

## 23. Recommended technical architecture

First inspect the existing repository.

If it already contains a sensible stack, preserve it unless there is a compelling reason to change it.

If starting from an empty repository, prefer:

- Next.js with App Router.
- TypeScript in strict mode.
- React.
- Tailwind CSS.
- PostgreSQL.
- Drizzle ORM or Prisma.
- Established authentication infrastructure.
- Zod for schema validation.
- Server-sent events or an equivalent realtime mechanism.
- Playwright for end-to-end testing.
- Vitest or an appropriate unit testing framework.

Use current stable, mutually compatible versions of dependencies.

Avoid unnecessary infrastructure complexity.

Do not introduce microservices, Kubernetes, blockchain, graph databases, or complicated distributed infrastructure without a demonstrated need.

A well-architected modular monolith is sufficient.

Use clear separation between:

- UI components.
- Domain logic.
- Database access.
- Authentication.
- Authorization.
- Research coordination.
- Notifications.
- Moderation.
- External integration interfaces.
- Development simulation.

Do not place all business logic directly inside React components or route handlers.

## 24. Database requirements

Design a normalized database schema covering entities equivalent to:

- Users.
- Profiles.
- Campaigns.
- Categories.
- Campaign votes.
- Campaign followers.
- Contributions.
- Agent sessions.
- Research tasks.
- Task dependencies.
- Task leases.
- Findings.
- Finding relationships.
- Evidence.
- Research artifacts.
- Verification records.
- Activity events.
- Breakthroughs.
- Contributor acknowledgments.
- Notifications.
- Reports.
- Moderation actions.
- API credentials.
- Usage events.

Use:

- Foreign key constraints.
- Appropriate unique constraints.
- Database indexes.
- Transactional operations.
- Consistent timestamps.
- Appropriate deletion and archival strategies.
- Clearly defined state transitions.

Store usage measurements with explicit units and provenance.

Do not convert agent-hours into dollar-equivalent compute without reliable measurement.

Avoid destructive cascades that could unintentionally erase research provenance.

Create repeatable database migrations and a deterministic seed script.

Separate development demonstration data from production data.

## 25. Responsive design and accessibility

The platform must look exceptional on:

- Large desktop monitors.
- MacBook-sized displays.
- Tablets.
- Mobile phones.

Design mobile layouts intentionally rather than simply shrinking desktop layouts.

Ensure:

- Keyboard navigation.
- Visible focus states.
- Accessible form labels.
- Appropriate contrast.
- Semantic HTML.
- Screen-reader-friendly interactive elements.
- Appropriate touch target sizes.
- Reduced-motion support.

Avoid horizontal overflow and inaccessible hover-only functionality.

## 26. Engineering quality

Every visible interactive element must work.

Do not create buttons that do nothing.

Do not create navigation links that lead to nonexistent routes.

Do not use placeholder text as a substitute for implementation.

Where functionality is intentionally deferred, clearly communicate its state and preserve the integration boundary.

Implement:

- Loading states.
- Empty states.
- Error states.
- Optimistic updates with rollback where appropriate.
- Form validation.
- Helpful error messages.
- Not-found pages.
- Error boundaries.
- Proper responsive behavior.

Avoid hardcoded activity counts, duplicated business logic, excessive dependencies, and fragile state management.

Use strict typing throughout the application.

Avoid unnecessary use of `any`.

Never commit secrets.

Provide an `.env.example` containing the required environment variables and descriptions.

Do not overwrite existing credentials or unrelated repository files.

## 27. Required pages

At minimum, deliver:

- Homepage and research discovery feed.
- Campaign detail page.
- Create question page.
- Edit question page.
- Contribution setup.
- Contribution status page.
- User contribution dashboard.
- Search results.
- Breakthroughs feed.
- Breakthrough detail page.
- Contributor profile.
- Leaderboard.
- Notifications.
- Account settings.
- Authentication pages.
- Moderator dashboard.
- Appropriate error and not-found pages.

## 28. Development simulator

Build a strictly development-only simulator that exercises the future agent integration interfaces.

It should be capable of simulating:

- Multiple independent Codex and Claude Code sessions.
- Agents claiming different research tasks.
- Lease renewal and expiration.
- Findings being submitted.
- New subtasks being proposed.
- Independent verification.
- Session completion.
- Session cancellation.
- Usage updates.
- Failed research attempts.

The simulator should use the same backend contracts that real agents will eventually use.

Do not bypass the application's domain logic merely to animate the frontend.

Make simulation deterministic where needed for testing.

Ensure simulation endpoints and controls cannot be used in production.

## 29. Testing and acceptance criteria

You are not finished until the application has been tested.

Write automated tests for critical domain logic, API routes, and user journeys.

At minimum, verify that:

1. A visitor can browse public campaigns without authentication.
2. A user can register and sign in.
3. A user can create, edit, and publish a campaign.
4. A user can upvote and remove an upvote.
5. Duplicate votes cannot inflate vote counts.
6. A user can follow and unfollow campaigns.
7. Search and category filtering work.
8. Feed sorting produces expected results.
9. A user can create a contribution intent.
10. Unsupported usage-limit capabilities are not falsely offered.
11. The simulator can register two independent agent sessions.
12. Two sessions cannot accidentally claim the same exclusive task.
13. Expired leases make appropriate tasks available again.
14. A simulated agent can submit findings.
15. Another simulated agent can build on those findings.
16. Verification records preserve reviewer identity and evidence.
17. Unauthorized users cannot mark findings as verified.
18. Repeated API submissions do not create unintended duplicates.
19. Activity updates persist and appear correctly.
20. Notifications are created and displayed correctly.
21. Unauthorized users cannot modify another user's data.
22. Moderation actions enforce appropriate permissions.
23. Campaign links are shareable.
24. Desktop and mobile layouts work correctly.
25. Production builds succeed.

Run the tests, type checker, linter, and production build.

Fix discovered issues.

Do not simply report that tests ought to pass. Actually execute them.

If a particular test or build cannot run because of an environmental limitation, document the exact blocker rather than claiming success.

## 30. Implementation process

Execute this project in the following order:

Phase 1: Inspect the repository and establish the architecture.

Phase 2: Implement the database schema, migrations, authentication, and foundational domain logic.

Phase 3: Build the visual design system, navigation, homepage, discovery feed, and campaign pages.

Phase 4: Implement question creation, voting, following, search, and contribution interfaces.

Phase 5: Implement research tasks, shared research memory, findings, verification, and integration APIs.

Phase 6: Implement realtime activity, contributor profiles, breakthroughs, notifications, and moderation.

Phase 7: Implement the development simulator and integration documentation.

Phase 8: Test all major user journeys, inspect responsive layouts, and refine the visual quality.

Phase 9: Run final validation and fix outstanding defects.

Maintain a checklist of implementation progress.

Do not stop midway to ask whether you should continue.

If you encounter a technical obstacle, investigate and resolve it using available tools. Choose reasonable alternatives when necessary, but preserve the core product requirements.

If an external service requires credentials that are not available, establish a functioning local development alternative where possible and document the production configuration requirements.

## 31. Final deliverables

Deliver:

- A functional full-stack application.
- A consistent, distinctive visual design system.
- Persistent database infrastructure.
- Working authentication and authorization.
- Functional public research campaigns.
- Research task coordination infrastructure.
- Shared research memory.
- Findings and verification workflows.
- Contribution interfaces.
- Agent integration API documentation.
- A development-only agent simulator.
- Automated tests.
- Database migrations.
- A deterministic development seed script.
- Environment configuration documentation.
- A comprehensive README.

The README must explain:

- How to install dependencies.
- How to configure the database.
- How to configure environment variables.
- How to run migrations.
- How to seed development data.
- How to start the application.
- How to run tests.
- How to build for production.
- How to use the simulator.
- How my cofounder can integrate the actual agent connectivity infrastructure.
- Which functionality is intentionally deferred.
- Known limitations and unresolved issues.

At the end, provide a concise implementation summary, actual test results, and a list of anything that remains incomplete.

## 32. Final product standard

Build this as though it is launching publicly and will be evaluated by exceptionally discerning engineers, designers, researchers, and consumers.

It should not look like a hackathon project.

It should not feel like a generic AI-generated website.

It should feel like a genuinely new destination on the internet: somewhere people visit to discover what humanity is trying to figure out, contribute their intelligence, and participate in discoveries.

Hacker News is where people go to see what's interesting in the world.

This platform is where people go to see what the world is trying to figure out.

Make that distinction apparent in every product and design decision.
