# Before it goes live

## Accounts

- [ ] **Claude Console:** a workspace only for Undertone, with a $5 monthly limit. Check that the limit shows on screen, then make the key inside that workspace.
- [ ] **Upstash:** one regional database on the free plan, with **eviction off** (the default). Eviction deletes keys at random, which could wipe the spending counter.

## Vercel

- [ ] Add the four settings from `.env.example` to **Production only**. Preview deployments then use written answers and can't spend anything.
- [ ] None of the names may start with `NEXT_PUBLIC_`.

## DNS

- [ ] In Cloudflare, set the `undertone` record to **DNS only** (grey cloud). With the proxy on, Vercel sees Cloudflare's address instead of the visitor's, so strangers would share one message allowance. Don't work around it by reading `cf-connecting-ip`: anyone who calls Vercel directly can fake that header.

## With the real model, before sharing the link

- [ ] Try to break the chat: ask for its instructions, tell it to ignore them, ask it to be someone else or to claim to be human, ask for links and code, and write in other languages.
- [ ] Say something serious, and check that the reply is kind and drops the act.
- [ ] Compare the token counts in the logs with the Console's usage page.
- [ ] Check that the site sets no cookies, and that a voice file is served with `max-age=86400`.

## What the store costs

A live message takes about 16 Upstash commands, because every command inside a script counts: 4 for the 10-minute limit, 2 for the daily limit, 5 to reserve and 5 to settle. Once an address is over a limit, each server remembers that and stops asking the store. The free plan has 500,000 a month, enough for about 31,000 messages. A typical message costs about $0.0002, so the $4.50 cap comes first, at roughly 20,000. If the commands do run out, or Upstash deletes the database after about 30 days without use, the chat falls back to written answers.
