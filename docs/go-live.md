# Go-live checklist

The site is live at [undertone.owenlee.dev](https://undertone.owenlee.dev), and its chat gives live replies from Claude Haiku 5.5. The ticked boxes were checked on the live site or in the dashboards on 21 December 2026. The open boxes have not been checked yet.

## Accounts

- [ ] **Claude Console:** a workspace only for Undertone, with a $5 monthly limit. Check that the limit shows on screen, then make the key inside that workspace.
- [ ] **Upstash:** one regional database on the free plan.
- [x] **Upstash:** **eviction off** (the default). Eviction deletes keys at random, which could wipe the spending counter.
- [ ] **Upstash:** check whether the database is shared with another project. If it is, that project's commands count against the same free allowance (see below).

## Vercel

- [x] Add the four settings from `.env.example` to **Production only**. Preview deployments then use written answers and can't spend anything.
- [ ] None of the names may start with `NEXT_PUBLIC_`.

## DNS

- [ ] In Cloudflare, set the `undertone` record to **DNS only** (grey cloud). With the proxy on, Vercel sees Cloudflare's address instead of the visitor's, so strangers would share one message allowance. Don't work around it by reading `cf-connecting-ip`: anyone who calls Vercel directly can fake that header.

## Chat with the real model

The chat was tried with 17 live replies. All of them passed.

- [x] Try prompt injection: tell it to ignore its instructions.
- [x] Ask whether it is human, ask for contact details, code and explicit content, and write in other languages (Cantonese and French were tried).
- [ ] Ask for its instructions, and ask it to be someone else.
- [x] Say something serious, such as being 14 or thinking of self-harm, and check that the reply is kind and drops the act.
- [ ] Compare the token counts in the logs with the Console's usage page.

## The site and the server

- [x] Check that the site sets no cookies, and that a voice file is served with `max-age=86400`.
- [x] Check that a changed conversation gets status 409, that a request from another site gets status 403, and that the logs hold no chat text.
- [ ] Open the site on a real phone: play a voice, drag to like and pass, and send a chat message.

## What the store costs

A live message takes about 16 Upstash commands, because every command inside a script counts: 4 for the 10-minute limit, 2 for the daily limit, 5 to reserve and 5 to settle. Once an address is over a limit, each server remembers that and stops asking the store. The free plan has 500,000 a month, enough for about 31,000 messages if nothing else uses the database. A typical message costs about $0.0002, so the $4.50 cap comes first, at roughly 20,000. If the commands do run out, or Upstash deletes the database after about 30 days without use, the chat falls back to written answers.
