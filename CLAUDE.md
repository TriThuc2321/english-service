# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm install              # install deps (pnpm workspace)
docker compose up -d      # local Postgres 16 (user/pass `postgres`, db `myenglish`, port 5432)
pnpm start:dev            # dev server with watch
pnpm build                # nest build
pnpm typecheck            # tsc --noEmit
pnpm lint                 # oxlint src/ test/
pnpm lint:fix             # oxlint --fix
pnpm format               # oxfmt . (writes)
pnpm format:check         # oxfmt --check .
pnpm openapi:generate     # build + write openapi.json (FE contract, commit it)

pnpm migration:generate src/migrations/AddFoo  # build + diff entities vs DB → new migration
pnpm migration:create src/migrations/AddFoo    # empty migration (data fixes, hand-written SQL)
pnpm migration:run        # apply pending migrations from dist/ (build first)
pnpm migration:revert     # undo the last one
pnpm migration:show       # list applied/pending

pnpm test                 # vitest run (unit, src/**/*.spec.ts)
pnpm test:watch           # vitest watch mode
pnpm test:cov             # vitest run --coverage
pnpm test:e2e             # vitest run --config ./vitest.config.e2e.ts (test/**/*.e2e-spec.ts, needs Docker)

# run a single test file
pnpm vitest run path/to/file.spec.ts
# run a single test by name
pnpm vitest run -t "test name"
```

Pre-commit runs `lint-staged` (oxfmt + oxlint --fix on staged files) then `tsc --noEmit` via husky. Commit messages are enforced by commitlint (`@commitlint/config-conventional`) — use conventional commit format (`feat:`, `fix:`, etc).

CI (`.github/workflows/ci.yml`, on PRs/pushes to `dev`/`main`) runs `format:check` → `lint` → `typecheck` → `test` → `test:e2e` → `build` → OpenAPI diff (regenerates `openapi.json` and fails if it differs from the committed one). `api-changelog.yml` diffs the PR's `openapi.json` against the base branch with `oasdiff`, keeps the result as a sticky PR comment (that's what the FE reads — they don't codegen), and fails on breaking changes unless the PR has the `api-breaking` label. PRs to `dev`/`main` also get an automated Claude code review (`claude-code-review.yml`).

Lint/format are handled by **oxlint** and **oxfmt**, not ESLint/Prettier — there are no `.eslintrc`/`.prettierrc` files, config lives in `.oxlintrc.json` / `.oxfmtrc.json`.

### Tests

- Unit specs sit next to the code (`src/**/*.spec.ts`) and need no DB. Vite 8's transform honours `emitDecoratorMetadata` from `tsconfig.json`, so Nest DI works in specs with no swc plugin.
- E2E specs live in `test/`. `test/global-setup.ts` starts one `postgres:16-alpine` Testcontainer per run; `test/setup-env.ts` creates a fresh database per test file (migrated on boot) and sets every required env var (so a local `.env` is never used). Files run sequentially.
- `createTestApp()` (`test/utils/app.ts`) boots the real `AppModule` with `configureApp` (`src/app.setup.ts`, shared with `main.ts`), replaces `StorageService` with `vi.fn()` fakes, and feeds TypeORM the entity and migration classes imported through Vite — TypeORM's own `.ts` glob uses native `import()` and can't load them.
- `test/utils/fixtures.ts`: `createUser` (system role via `roleCode`, or a CMS role holding exactly `permissions`), `loginBo`/`loginWeb`, `sessionsOf`. The refresh cookie is `secure`, so pass it back with `.set('Cookie', cookie)` — supertest won't replay it over http.
- Auth routes are throttled to 10/min per handler and the throttler state lives per app instance — keep each file under 10 calls per auth route, or split the file.

Copy `.env.example` to `.env`; required vars are validated at boot (see below).

### Migrations

The schema is owned by TypeORM migrations in `src/migrations/` — `synchronize` is never on, in any environment. Every entity change needs a migration in the same PR: `pnpm migration:generate src/migrations/<Name>` diffs the entities against the DB in `.env`, so run it against a DB that is migrated up to `main`. Review the generated SQL — a column rename comes out as drop + add (data loss); rewrite it as `RENAME COLUMN`. The generator also emits `CREATE TYPE`/`DROP TYPE` once per column for enum types shared across tables (`status_enum`, `exam_type_enum`, `skill_enum`) — keep only the first create and the last drop. Don't set `enumName` to TypeORM's default `<table>_<column>_enum`: it reports a phantom diff on every check.

The CLI runs on the compiled `dist/data-source.js` (decorators can't run through Node's type stripping) and reads `.env` via `--env-file-if-exists`; real env vars win over it. Vercel doesn't run migrations: run `pnpm migration:run` against the target env's DB before merging into `dev`/`main`. E2E apps run all migrations on boot (`migrationsRun`), and `test/migrations.e2e-spec.ts` fails if the migrated schema differs from the entities or doesn't revert cleanly — that's what catches a forgotten migration in CI.

Deployment (Vercel, `dev`/`main` environments) is described in `docs/deployment.md`.

## Architecture

NestJS (v12) API using ESM (`"type": "module"`, `nodenext` module resolution — all relative imports use explicit `.js` extensions even in `.ts` source). PostgreSQL via TypeORM.

### Module layout

- `src/configs/` — one file per config namespace, each registered via `@nestjs/config`'s `registerAs` (database, jwt, google oauth, cors, swagger, https/common). `env.validation.ts` defines required env vars with `class-validator` and is wired into `ConfigModule.forRoot({ validate })` in `app.module.ts` — required env vars fail fast at boot (`JWT_SECRET`/`JWT_SECRET_REFRESH` must be ≥32 chars).
- `src/entities/` — TypeORM entities, loaded via glob path in `database.config.ts` (`entities/*.entity.{js,ts}`), not per-module registration. Every entity composes `AuditMetadata` (`createdAt/createdById/updatedAt/updatedById`) via `@Column(() => AuditMetadata)`. Soft-delete is via a `status` enum (`Status.DELETED`), not TypeORM's `@DeleteDateColumn` — unique indexes are conditioned on `status != 'DELETED'` (see `user.entity.ts`, `role.entity.ts`, `permission.entity.ts`).
- `src/modules/` — one directory per feature module (`auth`, `users`), each with its own `controller`/`service`/`module`, plus nested `dto/`, `guards/`, `decorators/`, `strategies/` as needed.
- `src/modules/student-tests/` — student-facing (`@Clients(AuthClient.WEB)`) read-only test catalogue and test content under `/student/tests`; only `PUBLISHED` tests, and it must never select `questions.answer/explanation/evidence` or `media.transcript` (the e2e spec scans the response for those keys). Kept apart from the CMS `tests` module so CMS shapes can't leak through shared code.
- `src/modules/student-attempts/` — student-facing (`@Clients(AuthClient.WEB)`) attempt lifecycle under `/student/attempts` (start, autosave, submit section/attempt, history, `/result`). Expiry is lazy (no scheduler): every write and `GET /:id` runs in a transaction that takes `FOR UPDATE` on the attempt row and reconciles the timers first, so autosave, submit and expiry serialize and an attempt is graded once. `AttemptTreeService` caches the structure of locked tests per process (no answers); answers are loaded only at grade/result time. Default score scales are upserted on boot from `score-scales.constant.ts` (code is the source of truth; TOEIC values are approximate). With `grading` it is the only module allowed to select `questions.answer/explanation/evidence` and `media.transcript`; they are _returned_ to students only by `/result`, which opens once the attempt leaves `IN_PROGRESS` (`SUBMITTED`, `GRADED` or `EXPIRED`) and is owned by the caller (scoring also reads `q.answer` internally). IELTS Writing sections are not auto-graded: they get `gradingStatus = PENDING` at finish, the attempt stays `SUBMITTED` until a teacher grades them, and `/result` returns the latest `assessments` and ignores `score`/`maxScore` for them. Speaking answers are recordings, not `PUT /answers` payloads (it refuses Speaking questions): `AttemptAudioService` serves `POST /:id/audio/upload-url` (presigned PUT, `MediaScope.ATTEMPT`, `ownerId` = attempt id) and `POST /:id/audio` (confirms the upload outside the attempt transaction, stores `{ mediaId }` as the answer and hard-deletes the replaced media; on a failed section check it deletes the new media). `AttemptMediaPolicy` (`privateRead = true`, prefix `attempts`) is registered here. Speaking sections get `SPEAKING_GRACE_MS` (2 min) instead of `GRACE_MS` (30 s) so an upload that started before the deadline can finish. `/:id/content` serves the test content of an owned attempt (its sections only) through `StudentTestsService.findContent`, ignoring the test status so history survives an unpublish or soft-delete.
- `src/modules/grading/` — backoffice (`@Clients(AuthClient.BO)`) teacher grading under `/grading`, permissions `READ`/`CREATE` on `PermissionSubject.ASSESSMENT`. `GET /grading/queue` lists sections waiting for or finished with grading, and first closes up to 50 overdue attempts (oldest first, cutoff `GRACE_MS`, `reconcile` still decides each one; a failure on one is logged and doesn't block the queue), so expiry is no longer triggered only by the student. `GET /grading/sections/:id` is the grading screen (404 unless the section is `PENDING` or `GRADED`), `GET /grading/sections/:id/assessments` lists every revision, and `POST /grading/sections/:id/assessments` grades or corrects. `assessments` rows are append-only revisions (the client sends `expectedRevision`, 0 for the first grade: `409 ASSESSMENT_REVISION_CONFLICT` when stale; `409 SECTION_NOT_GRADABLE`). Each entry carries criteria scores (Writing Task 1 `TA/CC/LR/GRA`, Task 2 `TR/CC/LR/GRA`); the entry band is the criteria mean and the Writing band weights Task 2 twice (`shared/scoring/ielts-band.ts`). Another user's attempt is 404 `ATTEMPT_NOT_FOUND`; student code never returns grader identity or earlier revisions. Audio is linked through `MediaService.getUrl`. IELTS Writing and Speaking are graded here (Speaking: one entry with `partId: null`, criteria `FC/LR/GRA/P`). A `FULL` attempt opens all four IELTS skills in order, and the IELTS `overallScore` is set once the last teacher-graded section is graded; TOEIC_SW attempts are still refused at start. The module also serves `/attempts` (same `READ` on `ASSESSMENT`): every student's attempts (`GET /attempts`, filters `userId/testId/status/examType/search`, sweeps overdue attempts first like the queue), and `GET /attempts/:id/result` / `:id/content`, which resolve the owner and call the student `AttemptResultService` with it, so staff see exactly what the student sees plus a `student` block. The list query is shared with the student list through `student-attempts/attempt-list.query.ts`.
- `src/modules/campus/` — backoffice CRUD under `/campuses` (`PermissionSubject.CAMPUS`). Uuid ids, `Status` soft-delete; `code` is unique among non-deleted campuses (409 on conflict).
- `src/shared/scoring/` — pure IELTS band maths (`ielts-band.ts`: half-band rounding, Writing/overall band) and `latest-assessments.ts` (latest revision per section), shared by `student-attempts` and `grading`.
- `src/modules/test-import/` — `POST /tests/import` creates a DRAFT test with its whole tree (sections → parts → new passages → groups → questions) in one transaction from one JSON document (`ITestImport`; `TEST_IMPORT_JSON_SCHEMA` is the same shape for LLM extraction). `validateTestImport` collects every issue at once, reusing the `questions/` format rules plus import-only checks (numbering 1..n per section, `{{n}}` ↔ questions, answers/evidence quotes found in the passage); errors → 400 with one `path: message` per issue, warnings come back in the 201 body. Evidence references a paragraph by its 1-based position and is mapped to `paragraphId` on insert. Requires CREATE on both TEST and PASSAGE.
- `src/shared/casl/` — CASL-based ability factory shared across modules (not scoped to `auth`).
- `src/shared/mail/` — `MailService` (Resend) and plain-function templates; see "Email and password accounts" below.
- `src/shared/storage/` — `StorageService` wrapping Cloudflare R2 through the S3 API (`STORAGE_*` env). Uploads are private: the BO gets a presigned PUT from `POST /media/upload-url`, uploads directly to R2, then `POST /media` confirms it (`HeadObject` checks real size/type) and creates the `media` row. `modules/media` is a generic, owner-agnostic file module: every media belongs to a polymorphic owner `(scope, ownerId)` with no DB FK, and the rules for each `MediaScope` (key prefix, allowed kinds + max size, owner check) come from an `IMediaOwnerPolicy` that the **owning** module provides and registers in `MediaPolicyRegistry` on `onModuleInit` (`TestMediaPolicy` in `tests` → test id, must be unlocked; `AvatarMediaPolicy` in `users` → user uuid). Media imports none of its owners; to add a new kind of file, add a `MediaScope` value and a policy in the feature module (plus a `MediaKind` + MIME entries in `media.constant.ts` if it's a new file type). Keys are `<prefix>/<ownerId>/<kind>/<uuid>.<ext>` — kept flat below the owner because keys are immutable while parts/groups can be moved. To attach media to content, use `MediaValidator.assertRefs(refs, scope)` (bulk audio/image id check) or `MediaService.findOwned(id, { scope, ownerId, kind })`. Avatars: BO uploads with `scope=AVATAR, ownerId=<userId>` then `PATCH /users/:id { avatarMediaId }`; users self-serve via `/me/avatar` (any client). `users.avatar` stores the display URL (Google picture or the media's public URL — denormalised because audit joins select it raw, so changing `STORAGE_PUBLIC_URL` needs a one-off UPDATE); replacing an avatar hard-deletes the previous media. Reads go through the bucket's public custom domain (`STORAGE_PUBLIC_URL`, Cloudflare CDN-cached) — the DB stores only `storageKey`, URLs are built at response time. Keys are never overwritten, so deleted objects may linger in the CDN cache until purged. `IMediaOwnerPolicy.privateRead` marks scopes whose objects are never served from the public domain: `MediaService.getUrl` then returns a presigned GET (`StorageService.getDownloadUrl`, TTL `STORAGE_DOWNLOAD_URL_TTL`, default 3600 s) and uploads get a private `Cache-Control`. Only `ATTEMPT` (student recordings, prefix `attempts`) uses it; the Cloudflare custom domain must block `/attempts/*`. The bucket needs a CORS rule allowing `PUT` from the BO and student origins.
- `src/types/` — shared enums/interfaces (`PermissionAction`, `PermissionSubject`, token payloads, `Status`).

### Auth & permissions (read before touching any endpoint)

Sequence diagrams for the backoffice (`bo`) and student BFF (`web`) flows live in `docs/auth-flow.md` — keep them in sync when changing auth.

Global guard chain, applied in `app.module.ts` via `APP_GUARD` in this order: `ThrottleGuard` → `JwtAuthGuard` → `PermissionGuard`. `ThrottleGuard` (`shared/throttle/`) is in-house instead of `@nestjs/throttler`: that package is CommonJS and `require()`s the ESM-only `@nestjs/common`, which Vercel's function loader can't do — don't add CommonJS deps that `require()` Nest packages.

- **`JwtAuthGuard`** (`modules/auth/guards/jwt.guard.ts`): passport `jwt` strategy (Bearer header, `JWT_SECRET`); bypassed only by `@Public()`.
- **`PermissionGuard`** (`modules/auth/guards/permission.guard.ts`): reads `@CheckPermissions(...)` metadata and checks it against a CASL `AppAbility` built from the JWT's embedded `permissions` array (`CaslAbilityFactory.createForUser`). **Default-deny**: if a handler has neither `@Public()` nor `@CheckPermissions()`, `canActivate` returns `false` — every new endpoint must be explicitly annotated with one or the other, or it is unreachable.
- Permissions are `(PermissionAction, PermissionSubject)` pairs (see `types/auth.type.ts`) baked into the JWT payload at token-issue time (`AuthService.toTokenPayload`), sourced from the user's `role.permissions` — they are not re-queried from the DB per-request, so a role/permission change only takes effect on the next refresh/login (access tokens default to 5m).
- `@CheckPermissions()` called with **no arguments** still requires the decorator to be present (it sets metadata to `[]`), and `[].every(...)` is vacuously true — this is how routes like `GET /auth/profile` are made "authenticated but unrestricted" without being `@Public()`.
- Default data: `PermissionsService`/`RolesService` seed every permission and the system roles (`SUPER_ADMIN`, `ADMIN`, `TEACHER`, `USER`) in `onModuleInit`; `DefaultDataSeeder` (`modules/roles/`, `onApplicationBootstrap`, so after both) gives each system role its `DEFAULT_ROLE_PERMISSIONS` only while it has none (CMS edits are kept), and creates the `DEFAULT_USERS` accounts (superadmin/admin are `systemUser`) only when `SEED_USER_PASSWORD` is set and the email is free.
- Login (`auth.service.ts`) always runs `bcrypt.compare` against a precomputed `DUMMY_PASSWORD_HASH` when no user/password is found, to keep timing constant and avoid user enumeration — preserve this pattern in any similar auth flow.

#### Refresh tokens

- Two clients (`AuthClient`): `bo` (backoffice SPA) and `web` (student Next.js BFF). Every auth request carries `client`.
  - `bo`: access token in the JSON body (kept in memory by the SPA, sent as Bearer); refresh token **only** as an `httpOnly` cookie `refresh_token_bo` (helpers in `modules/auth/auth.cookie.ts`), path `/api/auth`, `sameSite: 'lax'`, `secure` — works because api/backoffice/student share the registrable domain. CORS uses `credentials: true`.
  - `web` (`isServerClient`): both tokens in the JSON body; the BFF stores them in its own cookies and sends the refresh token back in the body. Google login redirects with a 60s single-use `code` (a short-lived refresh token) that the BFF exchanges via `/auth/refresh`.
- Access tokens embed `client`. `@Clients(AuthClient.BO)` (class-level on CMS controllers) makes `PermissionGuard` reject tokens issued to other clients — add it to any new CMS controller.
- Google OAuth `state` is `client.nonce[.clientNonce]` (`modules/auth/oauth-state.ts`); `nonce` is bound to the `oauth_state` cookie and checked in the callback. `clientNonce` (optional `?nonce=` on `/auth/google`) is echoed back as `state` on the `web` redirect so the BFF can bind the `code` to its own cookie.
- Refresh JWTs are signed with a separate `JWT_SECRET_REFRESH` and carry `{ sub, sid, jti, client }`. Each login creates **one** row in `auth_sessions` (`auth-session.entity.ts`) keyed by `sid`, holding the `currentJti` + sha256 `tokenHash` of the only valid refresh token, `previousJti`/`rotatedAt`, `expiresAt` (sliding) and `revokedAt`. The table grows with sessions, not with refreshes — the BO refreshes on every page load since its access token lives in memory.
- `POST /auth/refresh` **rotates in place**: a single `UPDATE ... WHERE id = sid AND currentJti = jti AND tokenHash AND revokedAt IS NULL AND expiresAt > now` swaps in the new `jti`/hash and slides `expiresAt`. If nothing matched but the session is alive: `jti == previousJti` within 30s → `REFRESH_TOKEN_ROTATED` (concurrent refresh, not punished); any other superseded token → replay-after-theft, **all** sessions for that user are revoked. Any failure clears the cookie.
- `POST /auth/logout` is `@Public()` and identified by the refresh token (cookie for `bo`, body for `web`), so it works after the access token expired; it revokes that session (`sid`), or every session for the user when `allDevices: true`. Invalid tokens are a no-op.
- Expired sessions, and sessions revoked more than a day ago, are deleted opportunistically on each login (fire-and-forget) — there is no scheduler.

#### Email and password accounts

- `POST /auth/register` (`web` only) creates a LOCAL `USER`-role account with `emailVerified = false` and mails a 6-digit code; `POST /auth/verify-email` consumes it and logs in. `POST /auth/forgot-password` + `/auth/reset-password` work for any ACTIVE account (Google-only ones can set a first password), set `emailVerified = true` and revoke every session without logging in.
- No enumeration: register/resend/forgot always answer the same `201 { message }` (a taken verified/Google email gets an "already registered" mail instead), register hashes the password on every path, and mails are sent without awaiting. Every bad code is `400 INVALID_CODE`.
- One account per email across providers: Google login links to an existing LOCAL account by email. When Google verifies a still-unverified account it also clears `password` — that password was never proven to belong to the email owner (pre-registration squatting); they can set one via forgot-password.
- Codes live in `email_codes` (`EmailCodeService`): one row per `(userId, purpose)`, sha256-hashed, 10 min TTL, 5 attempts, re-sent at most once per 60 s. `issue` is one `INSERT … ON CONFLICT DO UPDATE … WHERE` (cooldown), `consume` claims an attempt with a conditional `UPDATE … RETURNING` before comparing, so concurrent guesses can't exceed the cap.
- Mail goes through `MailService` (`shared/mail/`, Resend, `RESEND_API_KEY`/`MAIL_FROM`); it logs and never throws. E2E apps replace it with a `vi.fn()` fake (`testApp.mail`, `lastCode`/`mailsTo` in fixtures).
- `/auth/login`, `/auth/refresh` and `/auth/logout` have a tighter `@Throttle` (10/min) than the global throttler (300/min). The student BFF calls the API from one server, so set `TRUST_PROXY` to cover it (and any LB) — the throttler then keys on the forwarded client IP.

### Conventions

- Import ordering/grouping is enforced by oxfmt (`sortImports` in `.oxfmtrc.json`): type imports, then external, then internal types, internal values, then relative imports (parent/sibling/index) — run `pnpm format` rather than hand-ordering imports.
- DTOs use `class-validator`/`class-transformer`; the global `ValidationPipe` in `main.ts` has `transform: true`.
- `openapi.json` (repo root) is the API contract the FEs generate their clients from. `src/openapi.ts` boots `AppModule` in Nest `preview` mode (no DB, placeholder env) and writes it via `createOpenApiDocument` (`configs/swagger.config.ts`, shared with `/docs`). Every endpoint should declare its response with `@ApiOkResponse`/`@ApiCreatedResponse({ type })` or `@ApiPaginatedResponse(Dto)` (`shared/decorators`), using response DTOs (`dto/*-response.dto.ts`) rather than entities; errors use `ErrorResponseDto` (400/429 are added globally). Name enums with `enumName` so codegen emits one shared type. Fields that are always present but can be `null` are `@ApiProperty({ nullable: true })`, not optional. Run `pnpm openapi:generate` and commit the diff whenever DTOs/decorators change.
- API is served under the `/api` prefix (`app.setGlobalPrefix('api')`); Swagger docs are at `/docs` (`SWAGGER_PATH`), which gets a relaxed CSP via a second `helmet()` instance scoped to that path in `main.ts`.
- HTTPS is optional locally: set `HTTPS_KEY_PATH`/`HTTPS_CERT_PATH` (see `certs/`) or the server falls back to HTTP.
- Do not add redundant comments — no comments that restate what the code already says (e.g. `// get user by id` above `getUserById`). Only comment non-obvious WHY (a workaround, a hidden constraint, a subtle invariant).
