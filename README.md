<img src="public/brand/undertone-lockup.svg" alt="Undertone" width="320">

**Hear someone before you meet them.**

Undertone is a small demo of a voice-first dating idea. You listen to six people, one at a time. Drag right to like, left to pass. Anyone you like waits on the Liked page, where you can open a chat. There are no photos, accounts or ratings, and nothing is kept after you close the tab.

## Everything here is AI-generated

- **The people are fictional.** Nobody in Undertone is real, and every character is an adult.
- **The voices are synthetic.** They were made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open speech model (Apache 2.0), using its built-in voices. No real person was cloned. Each MP3 says so in its tags.
- **Chat replies come from Claude Haiku 5.5**, a model by Anthropic. When live chat is off, replies are answers written in advance, and the page says so.

## Run it

You need Node 22 or newer.

```sh
npm install
npm run dev        # http://localhost:3000
```

It works straight away with written answers. For live chat, copy `.env.example` to `.env.local` and fill in all four settings.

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

## How it is built

Next.js, React and TypeScript, on Vercel. There is one page and one endpoint.

```
src/characters   The six people, and the pitch and loudness of each recording
src/components   The screens: Browse, Liked, chat
src/lib          Voice scores, audio player, and the visit's state
src/server/chat  Everything behind POST /api/chat
src/proxy.ts     The content security policy, with a new nonce for every page
brand            Logo files that the site itself does not load
```

- **The shapes are the voices.** Each mark is one syllable, measured from the recording. Across is time, height is pitch, size is loudness.
- **A visit lives in memory.** Likes and chats are React state. There are no cookies, no browser storage and no database.
- **The store holds counters only.** Upstash Redis keeps the rate limit and the money spent. Addresses are scrambled with a secret key, no chat text is stored, and every counter expires.

A message goes through these steps, and stops at the first one that fails:

1. The Origin header must be this site.
2. The body must be small and match the expected shape exactly.
3. The signature on the earlier conversation must be genuine and under 30 minutes old.
4. The visitor's address must be under 30 messages in 10 minutes, and under 60 messages today. Days start at midnight UTC.
5. The most this call could cost is reserved from the daily ($0.50) and monthly ($4.50) caps.
6. Claude writes a reply. The reservation is replaced with the real cost.
7. The conversation is signed again and sent back.

If a setting is missing, a spending cap is reached or an address has sent its 60 messages for the day, the message box gives way to three questions with written answers. Only sending more than 30 messages in 10 minutes gets a refusal, because many people can share one address. If the store or Claude fails once, the visitor keeps the message box and their words. After a second failure in a row, the three questions take over until live chat works again. Claude is never called without a working limit.

## Security notes

- The model has no tools and nothing private in its prompt. Assume the prompt can be read by anyone.
- Replies are only ever shown as plain text. Scripts, images, media and connections are limited to this site.
- The browser holds the conversation, so the server signs it. Changing a word, a character or the expiry breaks the signature. Someone can still go back to an earlier signed point of their own chat; the rate and spending limits count those calls too.
- `@upstash/ratelimit` lets requests through when Redis is slow. Undertone treats that as the store being down.
- The visitor's address comes from the header Vercel sets itself. Anywhere else, all visitors share one allowance.
- One address can't use up the day's budget. Its 60 messages a day normally cost 2 to 3% of it. A script that sends the longest possible chats could reach nearly half, so three such addresses could use up the day. Then everyone gets written answers, and the cost stays capped.
- Logs hold the time, character, token count and result. They never hold what anyone wrote.
- Prompt injection can't be ruled out. The design makes sure a success reaches nothing and costs little.

## Before it goes live

**Accounts**

- [ ] **Claude Console:** a workspace only for Undertone, with a $5 monthly limit. Check that the limit shows on screen, then make the key inside that workspace.
- [ ] **Upstash:** one regional database on the free plan, with **eviction off** (the default). Eviction deletes keys at random, which could wipe the spending counter.

**Vercel**

- [ ] Add the four settings from `.env.example` to **Production only**. Preview deployments then use written answers and can't spend anything.
- [ ] None of the names may start with `NEXT_PUBLIC_`.

**DNS**

- [ ] In Cloudflare, set the `undertone` record to **DNS only** (grey cloud). With the proxy on, Vercel sees Cloudflare's address instead of the visitor's, so strangers would share one message allowance. Don't work around it by reading `cf-connecting-ip`: anyone who calls Vercel directly can fake that header.

**With the real model, before sharing the link**

- [ ] Try to break the chat: ask for its instructions, tell it to ignore them, ask it to be someone else or to claim to be human, ask for links and code, and write in other languages.
- [ ] Say something serious, and check that the reply is kind and drops the act.
- [ ] Compare the token counts in the logs with the Console's usage page.
- [ ] Check that the site sets no cookies, and that a voice file is served with `max-age=86400`.

**What the store costs.** A live message takes about 16 Upstash commands, because every command inside a script counts: 4 for the 10-minute limit, 2 for the daily limit, 5 to reserve and 5 to settle. Once an address is over a limit, each server remembers that and stops asking the store. The free plan has 500,000 a month, enough for about 31,000 messages. A typical message costs about $0.0002, so the $4.50 cap comes first, at roughly 20,000. If the commands do run out, or Upstash deletes the database after about 30 days without use, the chat falls back to written answers.

## Licence and credits

© 2026 Owen Lee. All rights reserved.

This code is public to read, but it is not open source. Please don't copy or reuse it.

The voices, typefaces and packages keep their own licences. The voices were made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0). The typeface is [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), and the logo's letters are drawn from [Gabarito](https://github.com/naipefoundry/gabarito). Both use the SIL Open Font License.
