# Development

You need Node 22 or newer. The app works without any settings, with written answers. For live chat, copy `.env.example` to `.env.local` and fill in all four settings.

## Checks

| Command | What it does |
|---|---|
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm test` | Unit and security tests |
| `npm run test:store` | Rate limit and spending tests against a real Redis |
| `npm run build && npm run test:e2e` | Browser tests in Chromium, Firefox and WebKit, at desktop and phone size |
| `npm run check:bundle` | Looks for private values in the files browsers download |

The store tests need a throwaway Redis:

```sh
docker run --rm -d --name undertone-redis -p 127.0.0.1:6399:6379 redis:8-alpine
REDIS_URL=redis://127.0.0.1:6399 npm run test:store
```

The browser tests need their browsers once: `npx playwright install`. They use local stand-ins for Claude and the store, so no test ever costs money.
