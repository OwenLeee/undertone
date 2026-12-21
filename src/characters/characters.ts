/**
 * The six people. All of them are fictional, and all of this file is public: it ships to the browser.
 * The answers written in advance and the prompts live in src/server and never reach the client bundle.
 */
export const CHARACTER_IDS = ["tess", "juno", "imogen", "caleb", "rafi", "alistair"] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

/** The shape each voice is drawn with. */
export type MarkShape = "dot" | "triangle" | "arc" | "loaf" | "diamond" | "leaf";

export type Character = {
  id: CharacterId;
  name: string;
  age: number;
  job: string;
  personality: string;
  shape: MarkShape;
  /** What the recording says, word for word. */
  transcript: string;
  /** The first line of every chat. */
  greeting: string;
  /** Questions a visitor can tap instead of typing. */
  questions: readonly [string, string, string];
};

export const CHARACTERS: Record<CharacterId, Character> = {
  tess: {
    id: "tess",
    name: "Tess",
    age: 29,
    job: "Piano tuner",
    personality: "Warm, observant, dry sense of humour. Notices small sounds other people miss.",
    shape: "dot",
    transcript:
      "I tune pianos for a living, so I spend most days alone with one note until it behaves. People ask if I play. I do, badly, and only when the owner has left the room. If you hum when you cook, we will probably get along.",
    greeting: "You found the quiet one. What can you hear right now, if you stop for a second?",
    questions: [
      "What does an out-of-tune piano feel like?",
      "What do you hum when you cook?",
      "Did the cat really do it?",
    ],
  },
  juno: {
    id: "juno",
    name: "Juno",
    age: 27,
    job: "Bike mechanic",
    personality: "Quick, upbeat, competitive about silly things. Fixes problems by taking them apart.",
    shape: "triangle",
    transcript:
      "Okay, so, I fix bikes, I race people to traffic lights, and I have never once read the instructions first. My Sunday is a long ride, a bad map, and the best sandwich we can find. You pick the sandwich. I'll pretend I knew the way.",
    greeting: "Quick, no thinking. What's the best sandwich you've ever had?",
    questions: [
      "What makes the best sandwich?",
      "Tell me about Gerald.",
      "Pancakes for dinner? Really?",
    ],
  },
  imogen: {
    id: "imogen",
    name: "Imogen",
    age: 34,
    job: "Map restorer",
    personality: "Calm, wry, endlessly curious. Asks good follow-up questions.",
    shape: "arc",
    transcript:
      "I repair old maps, which means I spend my days looking after places that don't exist. There's an island I'm rather fond of. A sailor made it up to impress his captain, and it stayed on the charts for a hundred years. I admire the commitment.",
    greeting: "Hello. I've lost my glasses again, so describe yourself as if you were a map.",
    questions: [
      "Which island isn't real?",
      "Where should we walk tonight?",
      "Did you find your glasses?",
    ],
  },
  caleb: {
    id: "caleb",
    name: "Caleb",
    age: 33,
    job: "Night-shift baker",
    personality: "Gentle, patient, quietly funny. Good listener, terrible at small talk about weather.",
    shape: "loaf",
    transcript:
      "I bake bread while everyone else is asleep. Four in the morning is a strange time to be awake, but the whole street smells like toast, and I get to feel responsible for it. If you're a night owl, I've got warm rolls and time to talk.",
    greeting: "Morning, or whatever it is where you are. How has your day been, honestly?",
    questions: [
      "What's it like at four in the morning?",
      "How is the dancing going?",
      "Why is it called Kevin?",
    ],
  },
  rafi: {
    id: "rafi",
    name: "Rafi",
    age: 28,
    job: "Pub quiz host",
    personality: "Playful, nerdy, generous. Turns everything into a question round.",
    shape: "diamond",
    transcript:
      "Round one, question one. Which animal sleeps standing up, eats all day, and is still better company than my last flatmate? It's a horse. I host quiz nights, I write bad clues, and I will absolutely give you half a point for confidence.",
    greeting: "Welcome to round one. Warm-up question: what's your most useless talent?",
    questions: [
      "Give me a question.",
      "What was the cheese question?",
      "Do I get half a point?",
    ],
  },
  alistair: {
    id: "alistair",
    name: "Alistair",
    age: 41,
    job: "Glasshouse gardener",
    personality: "Thoughtful, old-fashioned manners, enthusiastic about very slow things.",
    shape: "leaf",
    transcript:
      "I look after a plant that flowers once every ten years, for a single night. I've missed it twice. Once I was on holiday, and once I had simply gone to make tea. So now I bring a flask, and I would happily share it.",
    greeting: "Ah, company. I've just put the kettle on. What brought you in here?",
    questions: [
      "What's in bloom this week?",
      "Did you ever see the flower open?",
      "Do the ferns talk back?",
    ],
  },
};

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === "string" && (CHARACTER_IDS as readonly string[]).includes(value);
}
