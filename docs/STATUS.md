# Production build verification

Verified locally on Windows from feat/standalone-nextjs at 01a5762. Use Node.js 24.22.3 and pnpm 10.34.9. The original dependency ranges resolved from npm, including Next.js 16.4.6, React 19.3.1 and Motion 14.14.0. The new lockfile records the resolved graph.

| Check | Result |
| --- | --- |
| Installation | Installed dependencies and generated pnpm-lock.yaml. A second install with --offline --frozen-lockfile succeeded. |
| pnpm typecheck | Passed with the existing strict TypeScript configuration. |
| pnpm lint | Passed with zero errors or warnings after fixing two synchronous state updates in the header. |
| pnpm test | 15 passed, 0 failed, 0 skipped. |
| pnpm build | Passed. Next.js reported 14/14 static generation steps and wrote out/, including the home page, the three mentor profile directories and 404.html. |
| Local Chrome | Served out/ over HTTP. Verified Arabic RTL, theme switching and persistence after reload, navigation to the majlis, all three character selections and the continuation notice at desktop and mobile widths with reduced motion enabled. |

The build is ready for static hosting. Render deployment and visual comparison against the original design remain unverified. The educational scope and placeholder routes are documented in PRODUCT.md.
## Historical import checks (before the branch was uploaded)
- Original motion, icons, education, learning, debate, features and both test files: identical bytes (8 files).
- Domain tests: 15/15 passed using Node 22.16.0 and global TypeScript 5.8.3; not the pinned dependency environment.
- Domain-only strict TypeScript check passed; all 25 TS/TSX source files parsed without syntax errors. These checks do not replace full Next.js typechecking.
- Restored WebP decodes as 1000 × 1000 RGBA; no Git LFS pointers in candidate.
- npm registry lookup failed with EAI_AGAIN. Dependency installation, full typecheck, lint, production build, visual comparison and deployment NOT RUN.
- GitHub main stayed at 621bebd244585d9e8397d7ce22863c62fc6510e5 with README.md only after 403 responses. Candidate not uploaded.
