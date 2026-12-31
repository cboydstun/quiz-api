# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project

pnpm monorepo for a Part 107 drone-license quiz app. One deployable: the
Next.js 16 app in `apps/web`, which serves both the UI **and** the GraphQL API
from the same origin.

```
apps/web          Next.js 16 App Router UI + the GraphQL route handler
packages/db       Drizzle schema, migrations, database client
packages/graphql  SDL, resolvers, auth — everything the API does
scripts/          one-off MongoDB -> Postgres import
```

This replaces two older repos: the standalone `quiz-frontend`, and the
Apollo Server 3 + Express + Mongoose backend that lived on this repo's `main`
before the rewrite. That backend is preserved on the **`legacy-apollo3`**
branch and is the reference for any business rule that looks unexplained here.

## Commands

Package manager is **pnpm**; task runner is **Turborepo**.

```bash
pnpm install
pnpm dev            # turbo run dev -> next dev on :3000
pnpm build          # turbo run build
pnpm lint           # all packages
pnpm test           # all packages
pnpm typecheck      # all packages

pnpm db:generate    # drizzle-kit generate after a schema change
pnpm db:migrate     # apply migrations to whatever DATABASE_URL points at
pnpm migrate:mongo  # one-off Mongo import
pnpm correct:questions scripts/bank-changes.json   # applies recorded changes to live questions; reports only without --apply
pnpm check:bank     # compares the live bank with the reviewed files; only reads

pnpm --filter @quiz/graphql codegen   # regenerate resolver types after an SDL change
pnpm --filter @quiz/graphql test      # backend tests only
```

Next.js 16 removed `next lint`, and `next build` no longer lints. Turbopack is
the default bundler for `dev` and `build`.

**CI is local; there is no GitHub Actions.** `pnpm ci:local` (`scripts/ci.sh`)
runs install with the frozen lockfile, the GraphQL codegen and drizzle drift checks,
typecheck + lint + test, and the build. `.githooks/pre-push` runs it on every push
to `main`; `pnpm install` wires the hook through `prepare`. Branch pushes only make
Vercel previews and are not gated. Ship to `main` through sluicy
(`sluicy submit --branch <b> --ride`; settings in `.sluicy.toml`), which is also
the production deploy. **Never merge a pull request on GitHub**, Dependabot's
included: the hook only sees a `git push` from a clone where `pnpm install` has
run, so a merge button ships with nothing checked but Vercel's build. Never add
a `.github/workflows` file.

## The frontend/backend contract

The frontend's GraphQL operations were written first and are treated as
fixed. `packages/graphql/src/typeDefs.ts` mirrors them field-for-field. When
changing an operation, update the SDL, the resolver, and the hand-written
TypeScript interface next to the `gql` tag in `apps/web` in the same commit —
there is no client-side codegen.

**Error messages are part of that contract**, which is unusual enough to spell
out. `apps/web/src/components/ApolloWrapper.tsx` clears the stored token and
hard-redirects to `/login` whenever an error message contains "unauthorized" or
"unauthenticated"; `apps/web/src/app/quiz/page.tsx` matches the literal string
"Authorization header must be provided". So:

- Authentication failures **must** carry one of those markers, or a user with a
  dead token gets stuck.
- Authorization (permission) failures **must not** — they say "Forbidden".
  An EDITOR denied an ADMIN action is still logged in; saying "Unauthorized"
  would log them out.

`packages/graphql/src/errors.ts` is the only place that constructs these, and
`src/__tests__/auth-contract.test.ts` is the executable version of the rules
above, including the negative assertion. Do not weaken it.

Two more client-imposed constraints:

- Errors come back as **HTTP 200 with a GraphQL `errors` array**. Never set
  `extensions.http.status` — Apollo runs `errorPolicy: "all"` and expects to
  parse `data` and `errors` together.
- The client sends `authorization: ""` (an empty header, not an absent one)
  when logged out, so empty must be treated as missing.

## Backend

### Where the API lives

`apps/web/src/app/v1/graphql/route.ts` is three lines: it re-exports the Yoga
handler for GET, POST, and OPTIONS. Everything else is in `packages/graphql`,
which never imports Next. OPTIONS must stay exported or Next answers preflights
itself and the request never reaches Yoga.

Deliberately **no `runtime` or `dynamic` export**: nodejs is the default and
`edge` is deprecated in Next 16, POST route handlers are never cached, and
`dynamic` is removed once Cache Components is enabled.

### Database

Drizzle over Neon Postgres via `@neondatabase/serverless`. `getDb()` in
`packages/db/src/client.ts` is a lazy singleton — lazy because Next evaluates
module top-level code at build time and `neon()` throws without `DATABASE_URL`.
It is a plain function, **not** a `Proxy`; Proxy wrappers break libraries that
introspect the db object.

`neon-http` has **no transactions**. Anything that must be atomic has to be a
single SQL statement — see `submitAnswer` in `packages/graphql/src/resolvers/responses.ts`,
which is one CTE precisely because several can run at once for one user and
read-modify-write counters would lose writes. A quiz run is one `saveRun`, sent
with an id made once per run, so a second press or a retry records nothing twice.
Keep it that way: `submitAnswer` always inserts. A flash-card review is stored
with an empty `selected_answer`, which is what keeps it off the windowed boards.

`questions.domain` is nullable and nothing backfilled it — the bank predates
the column and no value is guessed for the rows that came over from MongoDB.
An unclassified question is left out of `User.domainAccuracy` entirely rather
than bucketed as "Uncategorized"; a topic is part of a question and changes the same way (see below).
Two things about that breakdown are deliberate and easy to misread as bugs:
`answered` counts submissions rather than distinct questions (there is no
unique constraint on `(user_id, question_id)` and `submitAnswer` always
inserts), and every pre-cutover user starts empty because the Mongo import
skipped `user_responses`.

**The question bank is locked to its cited sources.** Every question was checked
against its source, and `scripts/bank-lock.json` holds a hash of each. The cited
source decides, not memory, style or another reading of the rule.

- Reopen a question only when its source has changed, or when words quoted from
  that source contradict it. Otherwise leave it alone and do not report it.
- Check a suspicion against the seed files in `scripts/`, never against the
  translation files or an old commit.
- A change edits the seed file and adds an entry to `scripts/bank-changes.json`
  with `source`, `quote`, `reason`, `before` and `after`. `scripts/bank.ts` checks
  that undoing the entries leads back to the lock. Never regenerate the lock.
- Nothing else writes questions: the API has no mutation for them, and Control only
  shows them. `correct:questions` applies the entries and `seed:questions` inserts
  an added question.
- Nothing here notices when the FAA changes a rule.

Migrations are `drizzle-kit generate` (never `push` — the test suite replays
the generated SQL, and `push` produces no files, so the two would silently
diverge). They are applied by an explicit `pnpm db:migrate`, never from the
Vercel build, so a bad migration cannot take a deploy down. Note that
drizzle-kit does not read `.env.local`; the scripts go through `dotenv-cli`.

### Resolvers and authorization

One module per domain under `packages/graphql/src/resolvers/`. Authorization
goes through `packages/graphql/src/auth/guards.ts` (`requireAuth`,
`requireRole`, `requireSelfOrAdmin`) — no resolver hand-rolls a role check.
**All three are async and must be awaited**; a bare `requireRole()` checks
nothing, and `no-floating-promises` is on to catch it. They load the account
once per request and judge the caller by that row, never by the token, so a
demotion, a deletion or a revoked token takes effect at once.

A streak is counted in the visitor's own days: the client sends `x-time-zone`, and
`src/streak.ts` is the only place that decides where a day begins. The stored
number never ends by itself, so read it through `User.consecutiveLoginDays`.
`/trail` is on UTC days on purpose: everyone flies the same route.

`SUPER_ADMIN` is granted only in the database: `changeUserRole` and `register`
both refuse it.

Rate limits (`src/rate-limit.ts`) are keyed on the caller's account, except
sign-in and registration, which pass `by: "address"` — they hand out accounts,
so a per-account allowance could be minted. Without the `UPSTASH_*` variables
the counters are per server instance. The alias and depth limits in `server.ts`
must stay above what the app sends (no aliases, depth 4).

`getLeaderboard` is intentionally public: `/leaderboard` has no route guard on
the client, so requiring a token there would bounce every anonymous visitor to
`/login` through the error link.

`Question.createdBy` is a `QuestionAuthor` (id and username), not a `User`: any
signed-in user can read a question, and must not get the author's email with it.

`questions { createdBy { … } }` is resolved with a join in the list and single
queries rather than per row. Over `neon-http` every query is its own HTTPS
round trip, so an N+1 there is measured in seconds. The `Question.createdBy`
fallback exists only for callers that did not join.

### Auth

JWT (HS256, 30 days) in `Authorization: Bearer`, verified with an explicit
algorithm allow-list. The claim is `_id`, not `sub`, inherited from the old
backend — keep it, and keep `JWT_SECRET`, so tokens issued before the cutover
stay valid. Passwords are bcrypt at cost 10, matching the hashes imported from
MongoDB.

Google sign-in matches on the Google id first and the email second. Linking to
an existing account clears its password and sets `users.tokens_valid_from`,
which refuses every older token: registration never verifies an email, so the
password may belong to someone who claimed the address first. A linked account
signs in with Google only, and password reset will not give it a password.

The way back from Google is `/login?code=`, and only the tab that left may use it:
`src/lib/google-state.ts` in the web app adds a one-time `state` and checks it.

`updatePassword` also ends every older session, and returns a new token that the
caller must store (`replaceToken`) or be signed out by its own change.

Password reset (`src/auth/reset.ts`) stores nothing: the link is signed with a key
that includes the current password hash, so changing the password kills it. It is
off, and `/login` hides it, until `RESEND_API_KEY` and `EMAIL_FROM` are set. The
reply never says whether an address has an account. The token travels in the URL
fragment, and `/reset-password` removes it before analytics loads.

`register` honours an explicit `role` only when an existing ADMIN/SUPER_ADMIN
is the caller. The old backend trusted `input.role` from anonymous callers,
which let anyone self-register as an admin.

### Tests

vitest against **PGlite** — a real in-memory Postgres with the real migrations
applied, so constraints and defaults are genuinely exercised. Tests drive
`yoga.fetch()` rather than calling resolvers, so status codes, content
negotiation, and the auth context are all covered.

`packages/graphql/vitest.config.ts` inlines and dedupes the Yoga stack. This is
load-bearing: Yoga decides whether to mask an error with
`instanceof GraphQLError`, and with two copies of `graphql` in the module graph
that check fails and every deliberate message becomes "Unexpected error." The
root `pnpm.overrides` pin on `graphql@^16` exists for the same reason (Yoga 5
also rejects graphql 17, which is now npm `latest`).

## Frontend

### Mostly client components

Pages and components that use Apollo hooks or `AuthContext` are `"use client"`.
The exceptions are what a crawler has to be able to read: the landing page,
`/blog`, `/practice`, `/practice/[domain]`, study materials, the legal pages, the layouts that carry
metadata, and `sitemap.ts` / `robots.ts`. Those that need the database read it
directly through `src/lib/server/`, not through `/v1/graphql`.

**A failed read there rejects; it never resolves to an empty result.** Treating
a timeout as "no domains" served 404s for pages that exist. Use `orNull` where
a page can render without the value. `/practice/[domain]` is ISR at ten minutes,
so a question edit shows only after that and one more visit.

`/share/[card]` is a score carried entirely by its URL (`src/lib/share.ts`);
nothing is stored, so anyone can edit the numbers. It may hold only bounded
integers and known words, never free text or a username. The page is `noindex`
but deliberately **not** disallowed in `robots.ts`: that would also turn away
the crawlers that fetch the preview card.

Affiliate offers live in `src/lib/offers.ts` and render only through
`src/components/Offers.tsx`, which carries the disclosure. An offer whose `url`
is null renders nowhere, and `/gear` is a 404 until one is live. Never show one
during a question, and keep them hidden from Google Classroom visits
(`src/lib/classroom.ts`): those are students, possibly minors.

A run finished signed out waits in `sessionStorage` (`src/lib/pending-run.ts`)
and `SavePendingRun`, in the layout, sends it to `saveRun` once someone signs in.
Keep it per tab: on a shared computer `localStorage` would give one student's run
to the next. `saveRun` is one statement and safe to repeat, because response ids
are derived from the run, the account and the question.

A quiz in progress is in `sessionStorage` too (`src/lib/quiz-session.ts`), with its
run id, and `/quiz` offers to resume it. It is cleared once graded: grading sends
the right answers. Flash-card decks are kept the same way, one a topic
(`src/lib/deck-session.ts`). `/flash-cards` needs no account, but
only records reviews for one; `?domain=` opens it on a topic.

`/exam` is a full-length practice exam. Its length, clock, pass mark and topic
mix come from the FAA test provider's bulletin and live in
`packages/graphql/src/exam.ts`; the older percentages in the FAA's Airman
Certification Standards are out of date. An exam in progress is in
`sessionStorage` (`src/lib/exam-session.ts`). `practiceExam` serves no prompt,
because most prompts recite the rule being asked about. `examEstimate`
(`exam-estimate.ts`) skips an answer given within a day of seeing the question, so a
retry never raises it.

`sampleQuestions` and `practiceExam` deal somebody signed in the questions they have
not seen first, then those seen longest ago (`dealOrder`). They stay public, so they
use `claimedUserId`, which trusts the token unchecked: fine for an order, never for access.
An exam question left blank is not recorded, so it still counts as not answered although its
answer was shown.

`/practice-test` is one exam as a page to read or print, for search engines and
teachers. `practiceTest` (`src/lib/server/bank.ts`) deals the same questions every
time, so a printed copy agrees with it. The page titles are each aimed at a different
search (`titles.test.ts`): `pageTitle()` leaves the site's name off a long one.

Never serve `questions.answers` in stored order to someone answering: half the
bank is stored with the right answer first. `dealAnswers`
(`packages/graphql/src/answer-order.ts`) shuffles them.

`/blog` posts live in `blog_posts`, and only a SUPER_ADMIN can write them
(/management, Blog tab). `publish_at` is the whole workflow: null is a draft, the
future is queued, the past is live. The weekly drip is only a date: queueing gives
a post the first Tuesday no post holds, and no job has to run. Bodies are Markdown, rendered
by `src/components/Markdown.tsx`, which must never allow raw HTML.

A post's Spanish is on the same row (`title_es`, `description_es`, `body_es`: all or
none), so it comes out with the English at the same address under `/es`. Without it
the post is left out of `/es/blog` and its `/es` address redirects to the English.
Links in either text are written as English addresses. Editing the English does not
touch the Spanish; Control says so when they may have drifted apart.

`/trail` is a daily run, one attempt per user per UTC day. The route is seeded
by the date, and the unique index on `trail_runs` is what enforces the rule. A run
in progress is kept in `sessionStorage` (`src/lib/trail-session.ts`), because each
answer is recorded as it is given.

### Spanish and Chinese

`/es` and `/zh` (Simplified), with the quiz, exam, trail, shared scores, practice, practice test, study, flash cards, standings, sign-in, registration and profile pages under
them, are the same components as the English pages; the address is the only thing that says which language it is
(`src/lib/i18n/`). Pages every language renders from the server are in `src/views/`. The blog is in English and
Spanish only: Chinese pages link to the English posts.

- `LOCALES` in `i18n/locale.ts` describes each language. Its key is for addresses;
  `lang` and `hreflang` take its `lang` (`zh-Hans`).
- Interface text goes through `t()`, whose keys are the English strings in
  `i18n/es.ts`. `i18n/zh.ts` must have the same keys, so text missing from either
  does not compile.
- The bank is translated in `src/content/bank.es.json` and `bank.zh.json`, keyed by
  exact English text. **Editing a question in English makes it show in English on
  `/es` and `/zh`** until both files have the new wording. They hold no old wording:
  list it in `ROLLING_OUT` (`i18n.test.ts`) only until a correction is live.
- The trail's story is in `src/content/trail.es.json` and `trail.zh.json`, keyed the
  same way by the lines in `packages/graphql/src/trail/narrative.ts`. The terrain name
  is also a drawing key, so it is translated only where it is printed.
- Only display is translated. Answers are chosen, stored and graded in English,
  so never pass a `bankText()` result anywhere but the screen.
- Links go through `path()`, which leaves pages with no version in this language alone.
- The server answers in English. `errorText()` translates the reasons listed in
  `es.ts` word for word and shows the page's own fallback for any other.
- Chinese has no web font. `[lang|="zh"]` in `global.css` names system fonts and
  enlarges the smallest type; the bank's Chinese has not been read by a pilot who
  speaks it.

### Provider chain

`layout.tsx` → `ApolloWrapper` → `ApolloProvider` → `AuthProvider` →
`Navbar` / `main` / `Footer`.

`ApolloWrapper.tsx` holds the client. Link chain is `[errorLink, authLink, httpLink]`:

- `authLink` reads the stored token (`readToken()`) per request.
- `errorLink` does the message matching described above.
- The endpoint is **relative** (`/v1/graphql`), same-origin. `NEXT_PUBLIC_API_URL`
  only exists to point at some other backend.
- Defaults are `network-only` for queries with `errorPolicy: "all"`, so `data`
  and `error` can both be populated — check both.

### Apollo Client 4 conventions

The root `@apollo/client` export is core only. Hooks and `ApolloProvider` come
from `@apollo/client/react`; `MockedProvider` from `@apollo/client/testing/react`.

- There is no `ApolloError`. Narrow with `CombinedGraphQLErrors.is(err)` and
  read `.errors`.
- Do not pass generics to the hooks. Type the document instead:
  `const OP: TypedDocumentNode<Result, Vars> = gql\`...\``.
- `useQuery` has no `onError` / `onCompleted`. React to `error` in an effect.
- `defaultOptions` is only accepted because `src/types/apollo.d.ts` declares it.
  Any new `ApolloClient` must pass matching `defaultOptions`.

### Auth, routes, roles

`src/contexts/AuthContext.tsx` is the single source of user state; the JWT lives
only in browser storage, so there is no cookie and no server-side auth. Reach it through
`src/lib/token.ts` alone: it is in `localStorage`, or in `sessionStorage` when
"Remember this device" was unticked. The page reloads only when
another tab signs somebody _else_ in or presses Sign Out: a reload loses a quiz in
progress, so a session that ran out elsewhere keeps its unfinished runs, which carry
their owner's id. A refused request drops only the token it was sent with (`dropToken`). The `me`
query is skipped until the token is read in a mount effect, so `loading` is
briefly false with `user === null` — always gate on `loading`. `error` with no
user means the request failed, not that nobody is signed in: show
`AccountUnavailable`, do not redirect.

A form that is in the served HTML can be sent before the page's code runs, and the
browser then puts its fields, a password included, in the address. So public forms
say `method="post"`, keep submit disabled until `useHydrated()`, and read their
fields from the form: controlled inputs wipe what was typed while loading.

There is no middleware and no guard component: **each protected page guards
itself** with an effect that pushes to `/login` when `!loading && !user && !error`.
Replicate that on new protected pages.

Roles are `USER | EDITOR | ADMIN | SUPER_ADMIN`. Client-side role checks are
cosmetic; the backend is the authority.

## Styling

Tailwind v4, no CSS modules. No `tailwind.config.ts` — everything lives in
`apps/web/src/app/styles/global.css`. Note the v4 spellings: `shadow-sm`/`shadow-xs`,
`outline-hidden`, `bg-linear-to-*`, and slash opacity (`bg-white/20`).

### The design system

The visual language is the **Drone Pilot Quiz design system**, imported from
<https://claude.ai/design/p/2c9a5234-4f17-46fb-ab75-691f0017c175>. Read its
`readme.md` before designing anything new. The short version: near-black
housing, hairline structure, `border-radius: 0` everywhere, mono uppercase
micro-labels, one orange signal accent, **no gradients, no drop shadows, and
nothing that scales or lifts on hover**. Copy is flat and technical — a quiz is
a _run_, a user an _operator_, the admin area _Control_.

`global.css` holds three things: an `@theme` block with the tokens (colours,
type ramp, tracking, containers, the two `glow` shadows), a plain `:root` block
for values Tailwind has no namespace for (`--scrim`, `--grid-overlay`, the
durations), and five `@utility` definitions — `label-mono`, `transition-fast`,
`grid-overlay`, `panel-bracket`, `focus-signal`. The design's `--black` and
`--gray-*` are renamed `ink-950` and `mute-*` so they do not clobber Tailwind's
own `black` and `gray-*`. The type
ramp deliberately overrides Tailwind's defaults (`text-base` is 15px).

The **19 components live in `apps/web/src/components/ds/`** and are re-exported
from `@/components/ds`. Reach for them before writing new markup. They are
Tailwind rewrites of the design's JSX: hover is a `hover:` variant, never
`useState`, so most of them are server-safe — only `Modal`, `FlipCard`, `Navbar`
and `AdminSidebar` carry `"use client"`. `ds/Navbar`, `ds/Footer` and
`ds/AdminSidebar` are presentational; the app-coupled wrappers that feed them
context stay at `src/components/Navbar.tsx`, `src/components/Footer.tsx` and
`src/app/management/Sidebar.tsx`. Never nest a `Button` inside a `next/link` —
use the exported `buttonClass()` on the link itself.

The logo is a quadcopter from above, drawn once as `MARK_PATH` in
`src/lib/brand.ts`; render it through `ds/Logo`. That file also holds
`BRAND_COLORS`, hex copies of the `global.css` tokens for what cannot read CSS
(share cards, manifest, icons), and `brand.test.ts` fails if the two disagree.
After changing either, run `pnpm --filter @quiz/web brand:assets` and commit the
icon files it writes. `/trail` keeps its own side-view aircraft on purpose.

Fonts are Archivo + JetBrains Mono via `next/font/google` in `layout.tsx`, both
variable so no `weight` is passed. Nothing in the system is heavier than 600.

### Layout

`<main>` in `layout.tsx` is `grow` and nothing else — **each page supplies its
own `max-w-*` container and padding**, because the nav is a full-bleed sticky
64px bar and the landing hero runs edge to edge on the survey grid. (This is the
opposite of the pre-redesign rule.) Container widths are `max-w-shell` 1400,
`max-w-wide` 1120, `max-w-mid` 880, `max-w-narrow` 680, `max-w-form` 400.

The theme is dark by default. Light is a choice made in the navbar
(`src/lib/theme.ts`), kept in `localStorage`, and does nothing but swap the
colour tokens under `[data-theme="light"]` in `global.css`. So never write a
literal colour or a `dark:` variant: `ink-*` is the surface ramp and `bone`/`mute`
the type in both. Panels butt together on a 1px hairline (`gap-px` over a
`bg-line-hairline` grid); the seam is the gutter, not whitespace.

Every route is on the design system. Nothing in `apps/web/src` should match
`rounded-*`, `shadow-{sm,md,lg,xl}`, `bg-linear-to-*`, or `scale-*` outside a
test — that grep is the standing regression check for the old language.

Two pieces are **extrapolations, not in the source design**, and are marked as
such in their own files:

- `ds/Select` — the design ships no Select on the grounds the product has none,
  but it does (role dropdowns, the role filter). It is a native `<select>`
  styled in the language; keep it native so `option` roles survive.
- `DataTable` sorting — optional `sortKey` / `sortDir` / `onSort`, header cells
  become buttons carrying `aria-sort`. The direction arrow must stay its own
  element: Testing Library matches an element's _direct_ text children, so
  nesting it keeps `getByText("Points")` working on the header.

One more trap worth knowing: `TextField` and `Select` render the required
asterisk **outside** the `<label>`. Putting it inside makes the label's text
`"Username *"`, which breaks every `getByLabelText("Username")` and makes a
screen reader announce the asterisk. The input's own `required` carries the
meaning.

## Environment

See `.env.example`. `DATABASE_URL`, `JWT_SECRET`, and the three `GOOGLE_*`
variables are required at runtime; `MONGO_URI` is only for the one-off import.
`NEXT_PUBLIC_*` variables are inlined at build time and readable client-side.

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may
all differ from your training data. Read the relevant guide in
`node_modules/next/dist/docs/` (resolved from `apps/web`, not the repo root)
before writing any code. Heed deprecation notices.
