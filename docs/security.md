# Security notes

- The model has no tools and nothing private in its prompt. Assume the prompt can be read by anyone.
- Replies are only ever shown as plain text. Scripts, images, media and connections are limited to this site.
- The browser holds the conversation, so the server signs it. Changing a word, a character or the expiry breaks the signature. Someone can still go back to an earlier signed point of their own chat; the rate and spending limits count those calls too.
- `@upstash/ratelimit` lets requests through when Redis is slow. Undertone treats that as the store being down.
- The visitor's address comes from the header Vercel sets itself. Anywhere else, all visitors share one allowance.
- One address can't use up the day's budget. Its 60 messages a day normally cost 2 to 3% of it. A script that sends the longest possible chats could reach nearly half, so three such addresses could use up the day. Then everyone gets written answers, and the cost stays capped.
- Logs hold the time, character, token count and result. They never hold what anyone wrote.
- Prompt injection can't be ruled out. The design makes sure a success reaches nothing and costs little.
