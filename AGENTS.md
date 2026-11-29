# AGENTS.md

## Commands

- `pnpm run dev` - Start the dev server
- `pnpm run build` - Build the app for production
- `pnpm run preview` - Preview the production build locally
- `pnpm test` - Run unit tests (vitest)
- `pnpm run typecheck` - Type-check with tsc
- `pnpm run lint` - Lint with Biome (formatter disabled)

CI (`.github/workflows/ci.yml`) runs typecheck, lint, test and build, and deploys `main` to GitHub Pages.

## Docs

- Rsbuild: https://rsbuild.rs/llms.txt
- Rspack: https://rspack.rs/llms.txt
