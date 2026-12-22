# Limits

## Not built, or not done yet

- **Some checks on the live site are still open.** The $5 limit in the Claude Console, the comparison of token counts with the Console's usage page, and a visit from a real phone have not been checked. The list is in the [Go-live checklist](go-live.md).
- **The tests do not use the real model.** The browser tests use a local stand-in for Claude and for the store, so they prove how the page and the server behave, not what the model says. The real model was checked by hand on the live site on 21 December 2026: 17 replies, all passed. That check does not run again when the code or the prompts change.
- **There are six people and they are fixed.** Visitors cannot record a voice or add a person.
- **Liking always works.** The people are AI characters, so there is no second person to say no.
- **Nothing is kept.** A reload clears likes and chats, and there are no accounts to bring them back.

## Limits in a chat

- 20 messages in one chat, and 300 characters in one message.
- A signed conversation is good for 30 minutes after the last reply. After that the visitor starts a new chat.
- When live chat is off, only the three questions for each person get an answer. That happens without keys (for example, when you run it locally), when the daily or monthly budget is spent, when one address has sent 60 messages that day, or after live chat fails twice in a row.

## What the design does not prevent

- Someone can go back to an earlier signed point of their own chat. The rate and spending limits count those calls too.
- Prompt injection can't be ruled out. The model has no tools and nothing private in its prompt.
- Away from Vercel, all visitors share one message allowance.

The reasons are in [Security notes](security.md).
