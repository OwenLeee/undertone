<p align="center"><img src="docs/readme/banner.png" width="100%" alt="Undertone, a voice-first dating demo: hear someone before you meet them. Tess, a piano tuner, 29, is playing at 0:09 of 0:14, and her voice is drawn as 64 red dots on pink. Every person is fictional and every voice is AI-generated."></p>

<p align="center">
  <a href="https://undertone.owenlee.dev">Live demo</a> · <a href="docs/architecture.md">Architecture</a> · <a href="docs/security.md">Security notes</a> · <a href="docs/limits.md">Limits</a> · <a href="#run-it-locally">Run it locally</a>
</p>
<p align="center"><a href="https://github.com/OwenLeee/undertone/actions/workflows/ci.yml"><img src="https://github.com/OwenLeee/undertone/actions/workflows/ci.yml/badge.svg" alt="CI status"></a></p>

# Undertone

Undertone is a small demo of a dating idea where you hear people before anything else. You listen to six people, one at a time, and drag right to like or left to pass. There are no photos, accounts or ratings: each voice is drawn from its own recording, so you can see how someone speaks. All six are fictional AI characters, and your likes and chats are gone when you close the tab.

<p align="center"><img src="docs/readme/overview.gif" width="100%" alt="A 12-second loop: Tess starts to speak and her dots light up, a drag to the right curls them into a ring that says You liked Tess, and a chat opens where she answers the question What does an out-of-tune piano feel like?"></p>

## The problem

<p align="center"><img src="docs/readme/problem.png" width="100%" alt="Three cards. The photo decides: a profile usually opens with a picture, so people choose before they know how someone sounds. A bio has no voice: written lines lose the pace, the warmth and the pause before a joke. Recordings look alike: a play button and a grey bar look the same for everyone, so there is nothing to remember a voice by."></p>

## How it works

### 1. You press play, and a voice draws itself

Tess talks about tuning pianos for 0:14. Her voice is 64 dots, about one per syllable: across is time, height is pitch, and size is loudness. The dots light up as she speaks, and you can move to any point. Her words are written on the page too. The voice is synthetic, and the page says so.

<p align="center"><img src="docs/readme/step-1-listen.png" width="100%" alt="Tess, piano tuner, 29, playing at 0:09 of 0:14. The dots already spoken are solid red and the rest are pale. Her words are at the top right, and Pass, Pause and Like are below."></p>

### 2. You drag left to pass or right to like

Drag left and her voice falls flat while the next person, Juno, shows underneath. Drag right and the 64 dots curl into a ring. The buttons and the arrow keys do the same. Tess is an AI character, so the answer is always yes, and the screen tells you that.

<p align="center"><img src="docs/readme/step-2-choose.png" width="100%" alt="Three phone screens. Dragging left: Tess slides away, her dots flat, and Juno's triangles show on yellow. Dragging right: the dots curl into a ring. After letting go: You liked Tess, with Liked at 1 and buttons for Chat with Tess and Next voice."></p>

### 3. Everyone you liked waits on one page

Here Juno was passed, and Tess, Imogen and Caleb were liked. You can play each voice again, open a chat, or remove someone and undo it. The list lives in this tab only, and a reload clears it.

<p align="center"><img src="docs/readme/step-3-liked.png" width="100%" alt="The Liked page with 3 people: Tess, piano tuner, 29; Imogen, map restorer, 34; and Caleb, night-shift baker, 33. Each row has its own colour, voice marks, and a Chat button."></p>

### 4. You open a chat, and the page says where the answers come from

On the live site you can write anything, and Claude Haiku 5.5, an AI model by Anthropic, replies as Tess. Without live chat, as in this picture and when you run it locally without keys, the page says she is "off the clock" and offers three questions with answers written in advance. The same three questions take over when the small daily or monthly budget for live replies runs out, when one address has sent 60 messages that day, or when live chat fails twice in a row.

<p align="center"><img src="docs/readme/step-4-chat.png" width="100%" alt="A chat with Tess, marked AI character, not a real person. Asked what an out-of-tune piano feels like, she answers: Like a sentence with one word misspelled. You can still read it, but it nags. Below, a note says live chat isn't running and three written questions are offered."></p>

## What is inside

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/readme/inside-score.png" width="100%" alt="A close view of Tess's dots at different heights and sizes on five lines"><br><b>The shapes are the voice</b><br>The marks are measured from the recording, not decoration. Each person has their own shape and colours, so two voices never look the same. <a href="src/lib/score.ts">How a voice is drawn</a></td>
    <td width="50%" valign="top"><img src="docs/readme/inside-signature.png" width="100%" alt="Two real requests. The conversation as signed gets status 200 and a reply. With nags changed to sings it gets status 409 and the error chat_expired."><br><b>The browser holds the chat, the server signs it</b><br>No chat is stored on the server. Once its secret is set, every reply comes back with a signature over the whole conversation, and changing one word is refused. <a href="src/server/chat/signature.ts">How a chat is signed</a></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/readme/inside-budget.png" width="100%" alt="Set aside for the first question to Tess: $0.00033. Most in one day: $0.50. Most in one month: $4.50."><br><b>Money is set aside before Claude is called</b><br>The server reserves the most a reply could cost, then replaces it with the real cost. Requests sent together cannot pass the cap, because checking and reserving are one step. <a href="src/server/chat/limits.ts">How spending is limited</a></td>
    <td width="50%" valign="top"><img src="docs/readme/inside-log.png" width="100%" alt="Two real log lines. Each has the time, the status, the character tess and a result, not_set_up or chat_expired, and no chat text."><br><b>The log has no place for your words</b><br>A log line has the time, status, character, result and token counts. There is no field for chat text, and the cause of an unexpected error is left out because it could quote the chat. <a href="src/server/chat/handler.ts">What is logged</a></td>
  </tr>
</table>

## Architecture

One page runs in the browser and one endpoint answers the chat. The numbers match the steps above. The two outside services are used only when live chat is set up, as it is on the live site.

<p align="center"><img src="docs/readme/architecture.png" width="100%" alt="Three layers. In the browser: 1 voice score, 2 drag, 3 Liked, 4 chat room. It sends the conversation and its signature to the server, which checks, limits, replies and signs again. When live chat is set up, the server uses Upstash Redis for counters only, and Claude Haiku 5.5 for replies."></p>

More detail is in [docs/architecture.md](docs/architecture.md).

## Repository layout

```
undertone/
├── src/app/         the page and the chat endpoint
├── src/characters/  the six people, and the measurements of each recording
├── src/components/  the screens: browse, Liked, chat
├── src/lib/         voice drawing, audio player, and what a visit remembers
├── src/server/      chat checks, limits, prompts, signing and security headers
├── public/voices/   the six recordings
├── tests/           unit, store and browser tests
├── brand/           logo files that the site itself does not load
└── docs/            architecture, security, development, limits and the go-live checklist
```

## Run it locally

Needs Node 22 or newer. It works without keys, using the written answers.

```sh
git clone https://github.com/OwenLeee/undertone.git
cd undertone
npm install
npm run dev
```

Open `http://localhost:3000`. Live chat needs four secret settings and spends real money: see [Development](docs/development.md).

## Docs

- [Architecture](docs/architecture.md): the parts, and what happens to a message from start to end.
- [Security notes](docs/security.md): what is protected, what is stored, and what a determined visitor could still do.
- [Development](docs/development.md): settings for live chat, and how to run each kind of test.
- [Go-live checklist](docs/go-live.md): what was checked on the live site, what is still open, and what the store costs.
- [Limits](docs/limits.md): what is not built, what is not checked yet, and what the tests do not prove.

## Licence and credits

© 2026 Owen Lee. All rights reserved.

This code is public to read, but it is not open source. Please don't copy or reuse it.

The voices, typefaces and packages keep their own licences. The voices were made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open speech model (Apache 2.0), using its built-in voices. No real person was cloned, every character is an adult, and each MP3 says in its tags that it is AI-generated. The typeface is [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), and the logo's letters are drawn from [Gabarito](https://github.com/naipefoundry/gabarito). Both use the SIL Open Font License. Live replies are written by Claude, a model by Anthropic.
