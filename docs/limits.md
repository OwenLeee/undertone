# Limits

## Not built, or not done yet

- **The site is not online.** What is left to do is in [Before it goes live](go-live.md).
- **Live chat with the real model still needs its own check.** The browser tests use a local stand-in for Claude and for the store, so they prove how the page and the server behave, not what the model says.
- **There are six people and they are fixed.** Visitors cannot record a voice or add a person.
- **Liking always works.** The people are AI characters, so there is no second person to say no.
- **Nothing is kept.** A reload clears likes and chats, and there are no accounts to bring them back.

## Limits in a chat

- 20 messages in one chat, and 300 characters in one message.
- A signed conversation is good for 30 minutes after the last reply. After that the visitor starts a new chat.
- Without live chat, only the three questions for each person get an answer.

## What the design does not prevent

- Someone can go back to an earlier signed point of their own chat. The rate and spending limits count those calls too.
- Prompt injection can't be ruled out. The model has no tools and nothing private in its prompt.
- Away from Vercel, all visitors share one message allowance.

The reasons are in [Security notes](security.md).
