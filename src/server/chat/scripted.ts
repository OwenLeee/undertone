import "server-only";
import { CHARACTERS, type CharacterId } from "@/characters/characters";

/** Answers written in advance, in the same order as each character's questions. */
const ANSWERS: Record<CharacterId, readonly [string, string, string]> = {
  tess: [
    "Like a sentence with one word misspelled. You can still read it, but it nags. What's the small thing that nags you?",
    "Whatever the fridge is humming, usually. It's a B flat, if you're curious. Do you cook with music or in silence?",
    "Forty years of pencils, one very smug cat. I've drawn my own conclusions. With a pencil, obviously.",
  ],
  juno: [
    "Structural integrity. If it falls apart before mile ten, it was a salad. What's in yours?",
    "Steel frame, one working bell, zero respect for hills. He's basically family. Have you ever named an object?",
    "Really. Lemon and sugar, no debate. Okay, a small debate. Go on, what's your topping?",
  ],
  imogen: [
    "The one I'm working on now. Someone drew it in, everyone copied it, and nobody checked for a century. Where would you put an imaginary island?",
    "Left at every turn until we smell chips. It's a proven method. Do you like getting a bit lost?",
    "On my head. We needn't discuss it. What do you always lose?",
  ],
  caleb: [
    "Quiet enough to hear the bread crackle when it cools. That's my favourite sound at work. Are you a night person?",
    "Better. I only counted out loud twice this week. What are you learning at the moment?",
    "It seemed like a Kevin. Slow to start, very reliable after that. What would you have named it?",
  ],
  rafi: [
    "Which planet would float in a bathtub, if you found a big enough bathtub? Half a point for style.",
    "How many holes make a Swiss cheese Swiss. There was shouting. I had to call a recess. What would you argue about for forty minutes?",
    "For confidence, yes. For accuracy, we'll need to see your working. Ready for the next one?",
  ],
  alistair: [
    "The winter jasmine, which is showing off, frankly. Do you grow anything, even one brave houseplant?",
    "Once. Nobody spoke for about ten minutes. I still think of it. What have you waited a long time for?",
    "Not so far, though they do lean in. I find that encouraging. Who do you talk to when you're thinking?",
  ],
};

/**
 * Used when live chat is off or a cap is used up, and the visitor typed something we have no written answer for.
 * It must not pretend to have read the message: it could be about anything, including something serious.
 */
export const CANNOT_ANSWER = "I can't answer that one just now. Pick a question below and I'm all yours.";

/** The answer to one of the character's own questions, or null for anything else. */
export function writtenAnswer(character: CharacterId, message: string): string | null {
  return ANSWERS[character][CHARACTERS[character].questions.indexOf(message)] ?? null;
}
