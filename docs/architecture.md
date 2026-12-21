# Architecture

Next.js, React and TypeScript, made to run on Vercel. There is one page and one endpoint.

- **The shapes are the voices.** Each mark is about one syllable, measured from the recording. Across is time, height is pitch, size is loudness.
- **A visit lives in memory.** Likes and chats are React state. There are no cookies, no browser storage and no database.
- **The store holds counters only.** Upstash Redis keeps the rate limit and the money spent. Addresses are scrambled with a secret key, no chat text is stored, and every counter expires.

## What happens to a message

A message goes through these steps, and stops at the first one that fails:

1. The Origin header must be this site.
2. The body must be small and match the expected shape exactly.
3. The signature on the earlier conversation must be genuine and under 30 minutes old.
4. The visitor's address must be under 30 messages in 10 minutes, and under 60 messages today. Days start at midnight UTC.
5. The most this call could cost is reserved from the daily ($0.50) and monthly ($4.50) caps.
6. Claude writes a reply. The reservation is replaced with the real cost.
7. The conversation is signed again and sent back.

If a setting is missing, a spending cap is reached or an address has sent its 60 messages for the day, the message box gives way to three questions with written answers. Only sending more than 30 messages in 10 minutes gets a refusal, because many people can share one address. If the store or Claude fails once, the visitor keeps the message box and their words. After a second failure in a row, the three questions take over until live chat works again. Claude is never called without a working limit.

## Where to look

| Part | File |
|---|---|
| Drawing a voice as marks | [`src/lib/score.ts`](../src/lib/score.ts), from the measurements in [`voices.json`](../src/characters/voices.json) |
| Dragging, passing and liking | [`src/components/Browse.tsx`](../src/components/Browse.tsx) |
| Everything a visit remembers | [`src/lib/session.ts`](../src/lib/session.ts) |
| The order of the checks | [`src/server/chat/handler.ts`](../src/server/chat/handler.ts) |
| The amounts and limits | [`src/server/chat/config.ts`](../src/server/chat/config.ts) |
| The content security policy, with a new nonce for every page | [`src/proxy.ts`](../src/proxy.ts) and [`src/server/security-headers.ts`](../src/server/security-headers.ts) |
