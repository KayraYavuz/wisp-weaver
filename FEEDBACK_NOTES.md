# Devvit developer feedback log

Running notes for Reddit's developer feedback survey. Each entry: what happened, short repro, impact.

## 2026-12-07

1. **Node version mismatch in the React template.** `reddit/devvit-template-react` README says "Make sure you have Node 22", `AGENTS.md` says "Node.js v22 serverless environment", but `package.json` has `"engines": { "node": ">=24.0.0" }`.
   Repro: clone template, read README.md and package.json. Impact: unclear which Node to install.
2. **AGENTS.md describes tRPC that the template doesn't use.** It says the backend uses "tRPC v11" and points to `src/server/trpc.ts`, but the template ships Hono routes (`src/server/routes/*.ts`) and no `trpc.ts`.
   Impact: AI agents and humans following AGENTS.md look for files that don't exist.
3. **README lists a script that doesn't exist.** README and AGENTS.md mention `npm run type-check` and `npm run test`; package.json only defines `test:types` and `test:unit`.
4. **Docs site not fetchable by automated tools.** developers.reddit.com/docs pages couldn't be fetched by our AI tooling (host-level refusal), even though `AGENTS.md` points agents at `https://developers.reddit.com/docs/llms.txt`. Had to read the template source on GitHub instead.
5. **Quickstart says Express, template uses Hono.** The Quickstart ("For this example we chose to use express.JS") and the Template Library ("preinstalled libraries for Devvit, Vite, React, Express…") both say Express, but `devvit-template-react` (0.15.4) ships Hono + `@hono/node-server`. Impact: Express snippets from docs don't drop in.
6. **Three different Node requirements.** Quickstart: "Node.JS (version 24.18.0+)"; template package.json: `>=24.0.0`; template README: "Node 22". Pick one.
7. **`devvit playtest` blocks on developer-account setup with an interactive-only prompt.** After a successful `devvit login`, playtest prints "Please finish setting up your developer account" with an arrow-key menu. It can't be answered in non-interactive runs (CI, agents), and after the user reported finishing setup in the browser, a fresh `devvit playtest` still showed the same prompt with no reason given (wrong account? incomplete step?). `devvit login` itself didn't mention that a developer account was missing.
8. **Cloning a template from GitHub (as the Template Library page suggests: "You can clone the repos just like you did in the quickstart") doesn't produce a playtestable app.** `devvit playtest` then fails with "Your app doesn't exist yet - you'll need to run 'npx devvit init'", and `init` sends you back to the web wizard. The docs never mention that a cloned template must be registered with `devvit init`, and playtest could offer to register the name from `devvit.json` itself.
9. **`init` and `playtest` disagree on whether the app exists.** With a cloned template, `devvit playtest` says "Your app doesn't exist yet - run 'npx devvit init'", but `devvit init` says "Your app was already initialized… run `npx devvit init --force`" (only because `devvit.json` exists locally). The way through was `devvit upload`, which opens the web wizard (`developers.reddit.com/new?...skip_template=true`) to register the app. Neither error message points there.

## 2026-12-08

10. **`@devvit/start/vite` plugin blocks `vite preview`** ("This plugin only supports vite build. For development, run: npm run dev"). There's no supported way to look at the built client locally, e.g. for fast UI iteration or automated screenshot tests, without a round-trip upload through playtest. We had to write a separate plugin-free preview config.
11. **No local server emulation.** Every server/Redis/Reddit API change needs a playtest upload (~10–30 s) to test. A local mock of `context`, `redis` and `reddit` (even in-memory) would make iteration much faster. The client has test helpers (`mockDevvit` etc. in `@devvit/client`), but they're undocumented.
12. **Playtest log is noisy.** Spinner frames are written as separate lines when output isn't a TTY (thousands of "Finishing upload... ⣾" lines), which makes the log hard to read in CI or agent tooling.
13. **Typed `context` fields are hard to find.** `postData` and the other context fields aren't discoverable from `@devvit/web/server` types (they're defined deep in shared-types/protos), so we gave up on per-post data.
14. **No CLI way to trigger a menu action or create a post.** When the browser route wasn't available, the only way to open a new post without the UI was to add an `onAppUpgrade` trigger and reinstall. A `devvit run-menu-action` or `devvit post create` command would help with testing and automation.
