# AGENTS.md

## Project overview

pnpm monorepo — a Reddit-style social platform (MEVN stack).
Three packages: `packages/backend` (Express 5 + TypeScript + MongoDB/Mongoose, sessions and rate limits in Redis), `packages/frontend` (Vue 3 + Vite + Pinia) and `packages/mongodb-migrator` (the MongoDB migration runner the backend uses, see Migrations below).

## Common commands

```bash
pnpm install                # install all workspace deps
pnpm dev                    # runs backend + frontend concurrently
pnpm build                  # builds the migrator, backend, then frontend

# Linting (the pre-commit hook only lints staged files, this is the whole repo)
pnpm lint                   # all three passes below, in order
pnpm lint:spell             # cspell spellcheck (root)
pnpm lint:code              # oxlint on backend + oxlint, eslint (templates) and stylelint on frontend
pnpm lint:types             # tsc --noEmit on both packages

# Testing
pnpm test                   # migrator vitest + backend jest + frontend playwright e2e + frontend vitest
pnpm test:prepush           # migrator vitest + backend jest + frontend vitest unit (what pre-push runs)

# Seed data (writes to DB_URL; refuses a non-empty database without --reset)
pnpm db:seed                # 64 users, 150 posts, comments, votes; sign in as demo@example.com / password
pnpm db:seed --reset        # wipe users, posts, comments and rates (and those users' uploads) first

# Migrations (against DB_URL; run by hand with the backend stopped)
pnpm db:migrate status      # applied / baselined / pending / unknown
pnpm db:migrate up          # apply the pending ones; asks first, --yes skips that
pnpm db:migrate down        # revert the newest one; asks first
pnpm db:migrate:create rename user bio  # new migrations/<UTC timestamp>-rename-user-bio.ts

# Benchmarks (needs k6 installed and a backend already running — see Benchmarks below)
pnpm bench:stores           # what the session and rate limiter stores cost per request
```

## Backend (`packages/backend`)

- **Entry**: `index.ts` (cluster mode) → `src/app.ts`
- **Dev server**: `pnpm --filter backend dev` (ts-node)
- **Build**: `tsc && tsc-alias` — output goes to `dist/`
- **Linting**: Oxlint only (`.oxlintrc.json`), **type-aware** through `oxlint-tsgolint`, and `eslint-plugin-security` loaded as an Oxlint JS plugin. tsgolint runs the TypeScript 7 (Go) compiler against `tsconfig.json`, so that file must stay valid for TS 7 — no `baseUrl` (`paths` resolve relative to the tsconfig) and nothing TS 6 deprecated — even though the package itself still builds with TypeScript 5.
- **Tests**: Jest integration tests using `mongodb-memory-server` (no external DB needed). Requires `NODE_OPTIONS="--experimental-vm-modules"`.
  - Test files: `tests/**/*.spec.ts`
  - Global setup spins up an in-memory MongoDB on port 27018; sets `DB_URL` automatically.
  - Run single test: `pnpm --filter backend test -- tests/integration/some-file.spec.ts`
- **Path aliases** (tsconfig + ts-node): `@config/*`, `@routes/*`, `@controllers/*`, `@middlewares/*`, `@libs/*`, `@models/*`, `@utils/*`, `@validators/*`, `@constants/*`, `@type/*`, `@errors`, `@test-utils/*`, `@test-data-generators`. Jest's `moduleNameMapper` is derived from the tsconfig paths, so a new alias only has to be added there.
- **Redis** holds the sessions (`connect-redis`) and the rate limiter counters (`rate-limit-redis`).
  `src/libs/redis.ts` owns the one client each worker gets; `getRedisClient()` connects on the first
  call and hands the same promise to everyone after that. Two consequences worth knowing:
  - `startApp` awaits it, so a worker whose Redis is unreachable dies at boot instead of serving
    traffic with no rate limiting: `rate-limit-redis` loads its Lua scripts when the middleware is
    _created_ (at import), and a failure there leaves the limiter passing every request for the life
    of the worker. Once connected, the client reconnects for as long as the worker lives.
  - A limiter that cannot reach Redis lets the request through (`passOnStoreError`) and logs
    `rate_limit_store_error`. A session that cannot be read is a 500 for the request that carries the
    cookie — anonymous traffic is unaffected.
  - Every limiter gets its own key prefix (`rate-limit:<name>:`), which is not decoration: with one
    shared namespace the five limiters increment the same counter for a client, and the first window
    to be created decides when it expires.
- **Seed script**: `scripts/seed/` (`pnpm db:seed`). Builds everything in memory with a seeded
  generator, then `insertMany`s it - `insertMany` keeps the backdated `createdAt`, `create` would not -
  so ratings, `commentCount` and `followersAmount` must be kept consistent by hand
  when a model gains a counter. Pictures are drawn with sharp from SVG (no `<text>`, slim containers
  have no fonts). Content pools live in `content.ts`.
- Jest runs **without Redis**: the rate limiter is skipped and the session store falls back to
  express-session's in-memory one, so `tests/` still needs nothing but the in-memory MongoDB.
- `.env` file required at repo root (copy from `.env.example`). Backend reads it via dotenv.
- **Environment variables** are declared once, in `src/config/env.ts`, as a [zod](https://github.com/colinhacks/zod)
  schema that `src/config/index.ts` parses at boot. A bad or missing variable prints every problem at
  once and exits 1 instead of surfacing later as a `NaN` rate limit or an `undefined` in a connection
  string. Read a new variable by adding it to that schema — never `process.env` at the point of use —
  and add it to `.env.example` in the same change. The schema cannot use the logger (the logger reads
  its level from the config), so failures go to `console.error`.
- **Request validation and the API docs are one declaration.** Every endpoint is registered through
  `createApiRouter` (`src/libs/api-router.ts`) with its zod schemas for `params`, `query` and
  `body`: the router mounts the validating middleware _and_ records the same schemas for the
  OpenAPI document, so the two cannot drift. Schemas live in `src/validators/<resource>.ts`, and
  `apiSchema('Name', schema)` gives one a name under `components/schemas`.
  - The middleware (`src/middlewares/validate.ts`) replaces `req.params`, `req.query` and
    `req.body` with the parsed values, so a controller reads typed data (`z.infer` of the same
    schema) and does no shape checking of its own. A failure is a 422 carrying the first issue's
    message, plus a `details` array naming every field that failed. Since the first issue is what
    the UI shows, declare the fields of a body in the order the form fills them in.
  - A schema covers shape, format and limits. Checks that need the session or the database — does
    this uploaded picture belong to you, does this post exist — stay in the controller; see
    `assertOwnUploadedPictures`.
  - An empty query parameter (`?limit=`) is treated as absent, so schemas do not repeat that.
  - `401`, `403`, `422`, `429` and `500` are added to the document from how the route is wired, so
    a route declares only its success response and the failures peculiar to it.
  - The 200 schema holds the controller to it too. A controller types its response as
    `res: ApiResponse<typeof postSchema>` (never a bare `Response` or a hand-written interface), and
    the router types `res` from the route's 200 schema, so a controller whose schema differs from
    the documented one does not compile. `ApiResponse` accepts a `Date` or an `ObjectId` wherever
    the schema has a string, since that is what they serialize to. Under Jest every 200 body is also
    parsed against its schema (`src/middlewares/check-response.ts`) and a mismatch is a 500, which
    catches what the types cannot see: casts and the `any`s Mongoose hands back.
- Swagger UI at `/api-docs/`, and the document itself at `/api-docs/openapi.json` (**OpenAPI
  3.1**, generated from the registered routes at boot). Both are off in production and under Jest.

## Frontend (`packages/frontend`)

- **Dev server**: `pnpm --filter frontend dev` (Vite, port 8080)
- **Build**: `vite build`
- **Unit tests**: Vitest with jsdom — files matching `src/**/*.spec.ts` or `src/**/*.test.ts`
  - Run single: `pnpm --filter frontend test:unit:ci -- src/path/to/test.spec.ts`
- **E2E tests**: Playwright against the built app (`vite preview` on port 4173). Files in `tests/integration/`.
  - Run: `pnpm --filter frontend test:e2e:ci`
- **Path aliases**: `@/*`, `@components/*`, `@common/*`, `@icons/*`, `@utils/*`
- **Linting**: three passes. Oxlint (`.oxlintrc.json`) lints all JS/TS, including every `.vue` `<script>`. ESLint (`eslint.config.mjs`) lints **only Vue templates**, because Oxlint cannot parse them. Stylelint handles `.css/.vue` styles.
  - Put script rules in `.oxlintrc.json` and template rules in `eslint.config.mjs`. `eslint-plugin-oxlint` turns off in ESLint every rule the Oxlint config already enables, so the two never report the same thing.
  - Inside a `.vue` `<script>`, suppress with `// oxlint-disable-next-line`. ESLint 10 errors on an `eslint-disable` comment naming a rule it does not load (e.g. `@typescript-eslint/*`).
  - `eslint-plugin-oxlint` pins the Oxlint minor (`~1.82.0`), so bump the two together.
- **Styles**: plain CSS through PostCSS (`postcss.config.mjs`) — there is no Sass. `postcss-nested` gives Sass-style nesting including `&__element` BEM concatenation, which the CSS spec's own nesting cannot do. Breakpoints are `@custom-media` in `src/styles/media.css`, injected into every file by `@csstools/postcss-global-data`, so a component writes `@media (--phone-only)` with no import. Add a breakpoint there, not inline. Responsive differences belong in CSS; reach for the `useMediaQuery('phone-only')` composable only when the DOM itself has to differ (an attribute, or a subtree that would otherwise be duplicated). It parses the same `media.css`, so there is one definition per breakpoint for both languages.
- Vue component style: PascalCase component names in templates; blank lines between `<template>`/`<script>`/`<style>` blocks.
- `vuedraggable@4.1.0` is patched — see `patches/` directory.

## Migrations (`packages/mongodb-migrator`)

A workspace package with no Smiler code in it: a service gives it a connected driver `Db`, its
`migrations/` folder and its logger. `packages/mongodb-migrator/README.md` is the guide — running
locally and on Docker Compose, backups, rollback, writing one. The points that bite:

- **Nothing runs a migration automatically.** They are run by hand with the backend stopped. At
  boot the cluster primary only calls `migrator.check()` before forking: on a database with no
  migration records and no documents in any collection it records every migration as
  `baselined` (the current code wrote that data, so it is already in the newest shape), and
  otherwise it logs `migrations_pending` for anything not run yet. `pnpm db:seed` baselines the
  same way before it inserts.
- **A pending `critical: true` migration keeps the backend down**: the primary logs
  `migrations_critical_pending` and exits 1 without forking. So does a check that fails, since
  then nothing says whether one is pending. Non-critical pending ones are only a warning.
- **Records** live in the `migrations` collection as `{ _id, startedAt, finishedAt, stats }`, the
  shape the old `mongosh` scripts wrote, so databases that ran those see them as applied.
- **A migration** is `packages/backend/migrations/<YYYYMMDDHHmmss>-<kebab-slug>.ts` (UTC; the
  first three carry only the date), made with `pnpm db:migrate:create`, exporting
  `defineMigration({ critical, up, down })`. `critical` is required: `true` when the code that
  ships with it breaks or damages data on the old shape, with a comment saying why. It uses the
  plain driver, never the models or app code, must be
  safe to run twice (no transactions on a standalone MongoDB; a failed one is re-run from the
  start), returns its stats, and names the collections it touches in its header. `down` is a
  function or `irreversible('why')`, and must also work on a database where `up` was only
  baselined. Test it from the old shape through `up` and `down` in
  `tests/integration/migrations/`.
- Migrations are compiled into `dist/migrations` and shipped in the image with
  `dist/scripts/migrate.js`, so production runs them with the backend's compiled scripts:
  `docker compose run --rm smiler-backend pnpm migrate:status` (also `migrate:up`,
  `migrate:down`, and `pnpm migrate <command>` for the rest). The image has pnpm baked in through
  `corepack install`, so these do not download it on every run. Locally, `migrate:dev` and
  `migrate:create` run the sources through ts-node.
- The backend imports the package's **compiled** `dist`. `pnpm install` builds it through
  `prepare`, and the Docker build through `pnpm -r build`. After changing the migrator's own
  code, run `pnpm --filter mongodb-migrator build`, or the backend keeps the old one.
- Its CLI is [commander](https://github.com/tj/commander.js) with an
  [`@inquirer/confirm`](https://github.com/SBoudrias/Inquirer.js) prompt. Both are ESM only and
  are loaded through Node's `require(esm)` from the package's CommonJS build.
- Its tests are Vitest against one in-memory MongoDB, a database per test.

## Benchmarks

`scripts/benchmarks/` holds the [k6](https://github.com/grafana/k6) load scripts. They are deliberately
outside `pnpm test`: they need a backend that is already running, and they measure the machine as much
as the code, so they are for comparing two revisions on one box — never a pass/fail gate in CI. Add a
new script as `scripts/benchmarks/<subject>.js` with a `bench:<subject>` root script next to it.

`stores.js` measures what the session store and the rate limiter add to a request. It drives
`GET /api/auth/current`, the cheapest rate limited endpoint there is, in two scenarios: `anonymous`,
which answers without touching the database and so is almost entirely the rate limiter's store, and
`authenticated`, which reads the session and one user document on top. The endpoint is the same in both
revisions, so the difference between two runs is the difference between two store backends.

Start the backend with every `RATE_LIMIT_*_MAX` raised (a few million) first, or the limits are what
gets measured — the script stops with that as its message if it sees a 429. Knobs, all optional:
`BASE_URL` (default `http://localhost:3000`), `ORIGIN` (the allowed browser origin sign-up is sent
with), `VUS` (50), `DURATION` (`30s`, per scenario) and `SCENARIO` to run only one of the two.

## Code comments

Most of the code explains itself through its names, so comment sparingly. A comment is for what the
code cannot say: a reason that isn't obvious (a browser quirk, an order that matters, a constraint
from elsewhere such as a contrast ratio or a backend rule), or a workaround that looks wrong until
you know why. Don't narrate what the next line does, restate a name, or repeat a type in prose — a
clearer name usually beats the comment. Before committing, reread the comments in the diff and cut
the ones a reader wouldn't miss.

## Git hooks

Managed by [husky](https://github.com/typicode/husky) in `.husky/`; every hook delegates to a root `package.json` script:

- **`pre-commit`** → `pnpm precommit` → `lint-staged` (see `lint-staged.config.cjs`): Prettier, Oxlint/ESLint/Stylelint `--fix` and cspell over the _staged_ files, plus a full-package `lint:types` for any package with staged code.
- **`commit-msg`** → `pnpm commitmsg` → `scripts/lint-commit-msg.sh`: `commitlint --edit` against `commitlint.config.cjs`, then cspell over the message text. Git's own comment block and the diff `git commit -v` appends are stripped before spellchecking, so only what the author wrote is checked.
- **`pre-push`** → `pnpm prepush` → `pnpm test:prepush` (migrator Vitest + backend Jest + frontend Vitest).

The split is deliberate: **linting at commit time, tests at push time**. Commits stay fast and mechanical, while every push carries a green suite. Do **not** move the test suites into `pre-commit` — they take minutes and are memory-heavy, and they would run on every WIP commit. Nor should the repo-wide lint passes go back into `pre-push`: `lint-staged` already covers those files at commit time, so re-running them on push only added waiting. Run `pnpm lint` by hand (or in CI) when a whole-repo sweep is wanted.

`--no-verify` skips the hooks; use it only for local scratch commits that get rewritten before pushing.

## CI and releases

- **`.github/workflows/ci.yml`** runs on every pull request to `master`: `pnpm lint`, and the
  migrator, backend, frontend unit and Playwright suites as parallel jobs. It is what catches
  changes merged on GitHub (dependency bumps), which never pass through the hooks.
- The e2e tests mock the API, so CI starts no backend. Anything a page loads from it besides the
  API (`/uploads` pictures) is answered by the `Api` fixture in
  `tests/integration/page-objects/index.ts`. Left unanswered, `localhost:3000` is refused at
  once on GitHub but hangs on WSL, so a test can pass locally and fail in CI; a server on :3000
  answering 404 to everything reproduces CI's behavior.
- **`.github/workflows/release.yml`** runs when a GitHub Release is published. Releases are named
  `v<date>` (`v2026.10.25`, `.2` for a second one that day). It builds both Dockerfile targets
  for `linux/amd64`, pushes them to Docker Hub as `:<7-character commit hash>` and `:latest`, and
  adds the image tag to the release notes. Started by hand, it only builds unless `push` is
  ticked. Pushing needs the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository secrets.
- Try a workflow change with [act](https://github.com/nektos/act) from a clean
  `git worktree add --detach`: act copies the working tree as it is, untracked files included.

## Branches and pull requests

`master` is protected: nothing is pushed to it directly. Every change, a one-line fix included,
reaches it through a pull request that the CI workflow above has to pass. So before the first
commit of a change, branch off an up-to-date `master`:

- Name the branch `<type>/<kebab-slug>` with a commit type from below, as the history does
  (`feat/migration-runner`, `refactor/redis-stores`, `ci/release-workflow`).
- Push it with `git push -u origin <branch>` (the `pre-push` hook runs the test suites) and open
  the pull request against `master`. Pull requests have been merged with a merge commit, so the
  hashes on the branch are the ones `master` ends up with.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (the Angular convention), enforced by [commitlint](https://github.com/conventional-changelog/commitlint) with `@commitlint/config-conventional` in the `commit-msg` hook.

```
<type>(<scope>)<!>: <description>

[optional body]

[optional footer]
```

- **type** — one of `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`. Lowercase.
  - `feat` / `fix` describe user-facing behavior; `refactor` keeps behavior identical; `perf` makes it faster.
  - `build` covers the toolchain and deps, `chore(deps)` a plain dependency bump, `style` formatting-only churn.
- **scope** — optional, and limited to `backend`, `frontend`, `mongodb-migrator` or `deps` by the `scope-enum` rule in `commitlint.config.cjs`. Omit it entirely for repo-wide changes (tooling, docs, Docker, root config). Add new scopes to that rule, not ad hoc.
- **description** — imperative mood, lowercase, no trailing period. The header (type + scope + description) is capped at 100 characters.
- **spelling** — the whole message goes through cspell with the project dictionary. Add project terms to the `words` list in `cspell.json` instead of rewording around them.
- **breaking changes** — `!` before the colon and/or a `BREAKING CHANGE: <what broke>` footer.
- Body and footers are separated by blank lines and wrapped at 100 characters.

Examples:

```
feat(backend): enforce unique email and login constraints with separate indexes
fix(frontend): keep the tiptap toolbar open when a drag starts on the section
perf(backend): search post titles through a text index instead of a regex scan
refactor(backend): extract a shared post list responder for category, feed and search
build: add commitlint and validate messages in the commit-msg hook
chore(deps): align eslint and prettier versions across packages
docs: document the conventional commit format
```

History before Aug 2026 uses the old `<scope> <imperative verb> <description>` format (`backend fix user login lookup`). It is kept as-is — don't imitate it in new commits.

## Project timeline

`README.md` has a **Project Timeline** section (a collapsed `<details>` block) listing the project's milestones by month.

Any **major** change must be added there as part of the change itself: stack or framework migrations, major dependency majors (Node, MongoDB, Vue, Express, Mongoose), new features users can see, large refactors, security hardening pushes, new tooling (test runners, linters, build tools), and infrastructure moves.

Do **not** add: routine dependency bumps, bug fixes, small style tweaks, or single-endpoint changes.

How to add one:

- Append to the newest year heading (add a new `### <year> — <theme>` heading if the year isn't there yet).
- Use the existing bullet format: `- **<Mon Year>** — <what changed and why it mattered>`, with key technologies in bold.
- If a month already has a bullet on a different theme, give both a theme label instead of repeating the bare month: `- **<Mon Year> — <theme>** — ...`.
- If a bullet for that month already exists and the change belongs with it, extend that bullet instead of adding a near-duplicate.
- Keep a bullet to one or two sentences. The timeline is a highlight reel, not a changelog: group a month's related work under one themed bullet rather than giving every feature its own, and leave the details to the code.
- Link the first mention of a named library or tool to its GitHub repository, e.g. `**[Vitest](https://github.com/vitest-dev/vitest)**`. Link it once per timeline, not on every repeat. Databases, platforms, and specs (MongoDB, Docker, OpenAPI) are not linked.

## Gotchas

- **Node version**: >=v26.0.0. `.nvmrc` says `v26.13.0`.
  - The `pre-push` hook runs under whatever `node` the shell already has, which is **not**
    necessarily `.nvmrc`'s. Under Node 24 the hook's backend Jest step dies in `globalSetup` with
    “Node v26 or newer is required”, yet the push still completes, so a green push proves nothing
    about the backend suite. Run `nvm use && pnpm test:prepush` yourself before pushing (the
    migrator vitest and frontend vitest steps pass on either version, so only this one hides).
- **pnpm version**: >=8.6.0.
- Backend uses `module: "NodeNext"` / `moduleResolution: "nodenext"` — use proper file extensions in imports where required.
- Backend Jest config uses `module.exports` in a `.ts` file — this is intentional. It also carries a
  `@jest-config-loader ts-node` docblock: without it, Node's native type stripping makes Jest load
  `jest.config.ts` as ESM, which rejects both the `tsconfig.json` import and `module.exports`.
- Frontend `tsconfig.json` has `verbatimModuleSyntax: true` — use `import type` for type-only imports.
- `packages/backend/uploads/` is generated at runtime, gitignored.
- **Post pictures are stored whole**, never cropped: `saveUserImage` resizes with `fit: 'inside'`
  to `POST_MAX_IMAGE_WIDTH`/`HEIGHT` (720×1280). `cover` fills the box and discards the rest, which
  once cut every 4:3 upload down to a 360×640 portrait at upload time — unrecoverable. Only the
  avatar path passes `fit: 'cover'`, because an avatar is a square whatever was uploaded.
- **Logging**: one Winston logger (`src/libs/logger.ts`) writing to stdout only — no log files. The app
  runs several cluster workers and Winston's file rotation counts bytes per process, so pointing them
  all at one file loses lines; collection and rotation belong to Docker (see the `logging:` block in
  `docker-compose.yml`). `LOG_LEVEL` and `LOG_FORMAT` (`json` / `pretty`) override the `NODE_ENV`
  defaults. Log a **constant event name** as the message (`db_connected`, `http_request`) and put every
  variable in the metadata object — never interpolate values into the message, or the lines cannot be
  grouped. Errors go in the metadata as real `Error` objects; the logger serializes them (a plain
  `JSON.stringify` on an Error yields `{}`).
- `cspell.json` has a project-specific dictionary — add project terms there, don't disable spellcheck.
