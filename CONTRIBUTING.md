# Contributing to Stemmagraph

Thanks for your interest in contributing! 🎉 Stemmagraph is community-driven — every PR, issue, and discussion helps.
🔗 **Live demo:** <https://ltmoerdani.github.io/stemmagraph/>   **Have a question?** Start a [Discussion](https://github.com/ltmoerdani/stemmagraph/discussions) before opening an issue.

## 🚀 Getting Started

You have two paths:

### Path A — Frontend-only (fastest, no DB)

Best for UI/UX work, bug fixes in components, docs, and exploring the codebase.

```bash
git clone https://github.com/<your-username>/stemmagraph.git
cd stemmagraph
npm install
cp .env.github-pages .env   # mock adapter — no backend needed
npm run dev
```

### Path B — Full stack (with backend + database)

Required when working on the API, Prisma schema, or auth.

1. **Fork** the repository
2. **Clone** your fork: `git clone https://github.com/<your-username>/stemmagraph.git`
3. **Install** dependencies: `npm install`
4. **Set up** the database: `npm run db:migrate && npm run db:seed`
5. **Start** dev server: `npm run dev:full`

## 🛠️ Development Workflow

### Branch Naming

- `feat/<short-description>` — new features
- `fix/<short-description>` — bug fixes
- `docs/<short-description>` — documentation changes
- `refactor/<short-description>` — code refactoring

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add member photo upload
fix: prevent duplicate edges in canvas
docs: update README installation steps
refactor: extract edge rendering logic
chore: upgrade dependencies
```

### Before Submitting a PR

- [ ] Run `npm run lint` — must pass with 0 errors
- [ ] Run `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.node.json --noEmit` — both must pass with 0 errors
- [ ] Run `npm run build` — must succeed (it runs the pure-core guard first)
- [ ] Run `npm test` — the Vitest suite must pass (the PWA audit tests read
      `dist/`, so build first)
- [ ] Test your changes in the browser
- [ ] Update documentation if needed

### Pull Request Process

1. Create a branch from `main`
2. Make your changes with clear, atomic commits
3. Ensure all checks pass (lint, tsc, build)
4. Open a PR with a clear description of what changed and why
5. Link any related issues

## 🏗️ Code Style

- **TypeScript** strict mode — no `any` types (use proper types)
- **React** functional components with hooks
- **Tailwind CSS v4** for styling — prefer utility classes over custom CSS
- **Imports** — use `import type` for type-only imports
- **File naming** — PascalCase for components (`MemberCard.tsx`), camelCase for utilities (`tierLayoutManager.ts`)

## 🧪 Testing

Every change runs through the same gates that [CI](.github/workflows/ci.yml) runs:

```bash
npm run lint                                   # ESLint, 0 errors
npx tsc -p tsconfig.app.json --noEmit          # app and test code
npx tsc -p tsconfig.node.json --noEmit         # server, scripts, config
npm test                                       # Vitest suite
npm run verify                                 # 7 verification harnesses
npm run build                                  # builds, and runs the pure-core guard first
```

- `npm test` runs Vitest over `src/**/*.test.ts` and `src/**/*.test.tsx`. The PWA audit tests (`src/lib/pwa-*.test.ts`) read built artifacts (`dist/sw.js`, `dist/manifest.webmanifest`), so run `npm run build` before `npm test` on a clean checkout.
- `npm run verify` runs seven standalone harnesses: GEDCOM 7.0, GEDZIP 7.0, privacy export, canvas scale, poster PDF, S14 repro, and S14 roundtrip. It needs neither a database nor a browser.
- `npm run build` triggers `prebuild`, which runs `npm run guard:pure-core`. The guard fails the build if commercial patterns (`isPremium`, `paywall`, `billing`, `subscription`) appear in `src/` or `server/` ([ADR 0016](docs/decisions/0016-pure-core-architecture.md)).
- Browser performance tests are separate: `npm run test:perf:setup` once, then `npm run test:perf:browser` (Playwright).

New behaviour should come with a test. Unit tests live next to the module they cover (`foo.ts` → `foo.test.ts`); API tests follow the same rule (`src/server/*-api.ts` → `src/server/*-api.test.ts`). If you are unsure how to scope a test, ask in [Discussions](https://github.com/ltmoerdani/stemmagraph/discussions).

## 📁 Project Structure

See the [README](README.md) for the architecture overview and [docs/README.md](docs/README.md) for the documentation index.

## ❓ Questions?

- Quick question → [Discussions](https://github.com/ltmoerdani/stemmagraph/discussions)
- Bug report → [open an issue](https://github.com/ltmoerdani/stemmagraph/issues/new?labels=bug) with the `bug` label
- Feature idea → [open an issue](https://github.com/ltmoerdani/stemmagraph/issues/new?labels=enhancement) with the `enhancement` label

## 📄 License & CLA

By contributing, you agree that your contributions will be licensed under the
[GNU AGPL v3 License](LICENSE).

You must also agree to the [Contributor License Agreement](CLA.md) before your
first PR can be merged. This allows us to offer Stemmagraph under both the
open-source (AGPL) and commercial licenses.

---

Thanks for helping Stemmagraph grow! 🌳
