# Vitest Integration Analysis

**Date:** 2026-11-24
**Analyzed Library:** [Vitest](https://vitest.dev) 5.1.1
**License:** MIT
**For:** Frontend unit tests. The frontend had no test runner (TODO "No frontend tests").

---

## Executive Summary

**Recommendation:** YES - use Vitest for unit tests of the frontend's plain logic. Added on 2026-11-24 with 19 tests.

Vitest is the test runner made for Vite projects: it reads the existing `vite.config.ts`, so the `@/` alias and TypeScript work in tests with no second configuration. It is a development dependency only; nothing is added to the built site.

The one cost: Vitest 5 needs Node 22.12 or newer, and the frontend image was built on Node 20. The image moved to `node:22-alpine`. Node 20 reached end of life in April 2026, so the move was due anyway.

Only code that needs no browser is tested so far. Components and the map module are not (see section 7).

---

## 1. Library Overview

### What is Vitest?

A test runner: it finds files named `*.test.ts`, runs them, and reports which checks passed.

### Key Features

- **Shares the Vite configuration**: aliases, plugins and TypeScript handling come from `vite.config.ts`.
- **Familiar test API**: `describe`, `it`, `expect`.
- **Single run or watch**: `vitest run` runs once; watch mode is the default only in an interactive terminal, never in CI or a non-interactive shell.
- **Node environment by default**: a browser-like environment (jsdom, happy-dom) is opt-in and is a separate package.

**For this project:** `vitest run`, Node environment, no coverage tool, no browser environment.

---

## 2. Technical Compatibility

| Requirement | Vitest 5.1.1 needs | We have | Status |
|-------------|--------------------|---------|--------|
| Vite | 6.4.0 or newer | 6.4.5 (`^6.0.0`) | OK |
| Node | 22.12.0 or newer | 22 in `frontend/Dockerfile` (was 20) | OK after the image change |
| `@types/node` | 22 or 24+ | `^22.0.0` | OK |
| TypeScript | any | 5.6 | OK |

---

## 3. Installation & Setup

### Step 1: Install Package

```bash
npm install --save-dev vitest
```

### Step 2: Configure

In `frontend/vite.config.ts`:

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'

export default defineConfig({
  // ...
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
```

The `test` block goes in the existing Vite configuration. A separate `vitest.config.ts` would replace the Vite configuration, and the `@/` alias would have to be repeated there.

### Step 3: Run

```bash
make test-frontend            # in Docker, no local Node needed
cd frontend && npm test       # with a local Node 22
```

`make test-frontend` builds the `test` stage of `frontend/Dockerfile` (`docker build --target test frontend`), which runs `npm test` in the same Node image the site is built with. The stage is not part of the served image. Docker caches the stage: when no frontend file has changed, the tests are not run again and no test output is printed.

---

## 4. Data Structure Requirements

None. A test file sits next to the file it tests and has the same name with `.test` before the extension:

```
frontend/src/features/timemap/records.ts
frontend/src/features/timemap/records.test.ts
```

---

## 5. Integration with Existing Stack

- **TypeScript**: test files are inside `src`, so `tsc -b` (part of `npm run build` and `make check`) type-checks them too.
- **Build**: Vite bundles only what `main.tsx` imports; test files are not in the built site.
- **Docker**: `frontend/Dockerfile` has the stages `deps` (install), `test`, `build`, and the nginx image. `docker compose build` builds the nginx image and skips `test`.
- **Backend tests** are unchanged: pytest, `make test`.

---

## 6. Requirements Coverage

| Requirement | Coverage | Notes |
|-------------|----------|-------|
| Test plain logic (sentences, colors, distances, data split) | Full | `records.test.ts` (17 tests), `data.test.ts` (2 tests) |
| Test React components | Not yet | Needs a browser-like environment: `jsdom` or `happy-dom`, usually with `@testing-library/react` |
| Test the map (`flatMap.js`) | Not yet | Needs WebGL; a real browser (Playwright) is the usual tool |
| Run without local Node | Full | `make test-frontend` |

---

## 7. Pros and Cons

### Pros

1. **No second configuration**: uses `vite.config.ts`.
2. **Fast**: the 19 tests run in about 0.25 s.
3. **Development only**: nothing reaches the visitor.

### Cons

1. **Node 22 required**
   - **Mitigation**: the frontend image is on `node:22-alpine`. Anyone running `npm` locally needs Node 22.12 or newer.
2. **Components and the map are not covered**
   - **Mitigation**: logged in `docs/TODO.md`; each needs one more development package and a decision.

---

## 8. Alternative Libraries Comparison

| Library | License | Pros | Cons |
|---------|---------|------|------|
| **Vitest** | MIT | Shares the Vite configuration; fast | Needs Node 22 |
| Jest | MIT | Widely known | Needs its own TypeScript and module setup next to Vite's |
| Node's built-in test runner | (Node) | No dependency | No TypeScript or alias handling without extra tooling |
| Vitest 3.2 | MIT | Runs on Node 20 | An old major version, and Node 20 is past end of life |

---

## 9. Development Effort Estimate

Done: configuration, Docker stage, make target and first tests, about half a day.

---

## 10. Packages to Install

### Frontend (development only)

```bash
npm install --save-dev vitest
```

---

## 11. Integration Approach

1. Add Vitest and the `test` block. Done.
2. Test the plain logic (`records.ts`, `data.ts`). Done.
3. Later, if wanted: a browser-like environment for component tests; Playwright for the map.

---

## 12. Will It Make Our Lives Easier?

### YES

The sentence builders and the data split can now be changed with a check that says whether they still give the same results. Before, the only check was looking at the page.

---

## 13. Recommendation

### **Adopt Vitest for unit tests**

Write a test next to any new plain-logic function in the frontend. Decide separately whether to add component tests.

---

## 14. Additional Resources

- [Getting Started](https://vitest.dev/guide/) - requirements (Vite 6.4+, Node 22.12+), `vitest run`, file naming (read 2026-11-24)
- [Configuring Vitest](https://vitest.dev/config/) - the `test` property in `vite.config.ts`, default environment and file patterns (read 2026-11-24)
- npm registry, `vitest@5.1.1` - version, peer dependencies, Node engines, license (read 2026-11-24)

---

## 15. Conclusion

Vitest fits because the project already uses Vite. It is in place with 19 passing tests for the plain logic, at the cost of moving the frontend build to Node 22.

---

*Compiled by: Claude (AI assistant)*
*Date: 2026-11-24*
*Confidence Level: High - requirements are from the official pages and the npm registry; the tests were run in the Docker image and the site was rebuilt on Node 22*
