# Devvit developer feedback log

Running notes for Reddit's developer feedback survey. Each entry: what happened, short repro, impact.

## 2026-12-07

1. **Node version mismatch in the React template.** `reddit/devvit-template-react` README says "Make sure you have Node 22", `AGENTS.md` says "Node.js v22 serverless environment", but `package.json` has `"engines": { "node": ">=24.0.0" }`.
   Repro: clone template, read README.md and package.json. Impact: unclear which Node to install.
2. **AGENTS.md describes tRPC that the template doesn't use.** It says the backend uses "tRPC v11" and points to `src/server/trpc.ts`, but the template ships Hono routes (`src/server/routes/*.ts`) and no `trpc.ts`.
   Impact: AI agents and humans following AGENTS.md look for files that don't exist.
3. **README lists a script that doesn't exist.** README and AGENTS.md mention `npm run type-check` and `npm run test`; package.json only defines `test:types` and `test:unit`.
4. **Docs site not fetchable by automated tools.** developers.reddit.com/docs pages couldn't be fetched by our AI tooling (host-level refusal), even though `AGENTS.md` points agents at `https://developers.reddit.com/docs/llms.txt`. Had to read the template source on GitHub instead.
