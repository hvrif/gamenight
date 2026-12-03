import type { Step } from "../fx";

export const HOWTO: Record<string, Step[]> = {
  imposter: [
    { icon: "📱", text: "Everyone gets the same secret word on their phone… except one player, who just sees IMPOSTER." },
    { icon: "🗣️", text: "Take turns saying ONE word linked to the secret. Too obvious and the imposter catches on. Too vague and you look guilty." },
    { icon: "🗳️", text: "When the timer runs out, vote on your phone for who you think the imposter is." },
    { icon: "😈", text: "Catch them and the group wins. Let them slip away and the imposter wins." },
  ],
  pictionary: [
    { icon: "🎨", text: "One player is the artist. They secretly pick a word on their phone." },
    { icon: "✏️", text: "The artist draws it with their finger. The drawing appears live on the big screen. No letters or numbers!" },
    { icon: "⌨️", text: "Everyone else types guesses on their phone, as many as they want. Wrong guesses show up on screen." },
    { icon: "🏆", text: "Faster correct guesses score more, and the artist earns 50 for everyone who gets it." },
  ],
  taboo: [
    { icon: "🗣️", text: "One player describes. A secret word appears on their phone, with 3 banned words underneath." },
    { icon: "🚫", text: "Describe the word without saying it, the banned words, rhymes or 'sounds like'. Everyone shouts guesses." },
    { icon: "🚨", text: "A player from another team sees the card too and smashes BUZZ if a banned word slips out. That's minus 1." },
    { icon: "🎲", text: "Tell Me Without Telling Me: every turn rolls a rule, like silent, one-syllable words only, or sing every clue." },
    { icon: "🏆", text: "Tap Got it for +1 or Skip to move on. 60 seconds each. Most points wins." },
  ],
  wavelength: [
    { icon: "🔮", text: "One player is the psychic. Their phone shows a scale, like 'Harmless' to 'Unforgivable', with a secret target on it." },
    { icon: "💬", text: "The psychic types ONE clue that belongs at that spot. Something halfway between harmless and unforgivable?" },
    { icon: "🎚️", text: "Everyone else drags a slider on their phone to where they think the target is." },
    { icon: "🎯", text: "Bullseye scores 400, close scores 300, 200 or 100. The psychic gets half the average." },
  ],
  whoami: [
    { icon: "🤔", text: "Everyone gets a secret identity. Your phone shows everyone else's, but never your own." },
    { icon: "🗣️", text: "Take turns asking yes/no questions about yourself. 'Am I a villain?' 'Am I real?'" },
    { icon: "✅", text: "Think you know? Say it out loud. If you're right, someone taps 'They got it' on their phone." },
    { icon: "🏆", text: "First to work it out scores most. You have 4 minutes. Stuck? You can give up." },
  ],
  bomb: [
    { icon: "💣", text: "The bomb starts on someone's phone. Nobody passes a real phone: it jumps between screens." },
    { icon: "❓", text: "Holding the bomb? Answer the quick question on your phone. Wrong = locked out for 3 seconds and a new question." },
    { icon: "🎲", text: "Get it right and the bomb instantly jumps to a random player. Pray it isn't you." },
    { icon: "💥", text: "The fuse is secret. Whoever holds it when it explodes gets a forfeit and loses a point." },
  ],
  qgame: [
    { icon: "🕵️", text: "One player is the detective. Everyone else gets a secret number from 1 to 10 on their phone." },
    { icon: "🎯", text: "A topic appears, like 'How you'd react if your ex texted u up?'. 1 = barely bothered, 10 = absolutely feral." },
    { icon: "❓", text: "The detective grills each person with questions. Answer in character with your number." },
    { icon: "🏆", text: "The detective guesses everyone's number: exact = 300, one off = 100. Everyone gets a turn." },
  ],
  fivesec: [
    { icon: "🔥", text: "One player is in the hot seat. Tap GO on your phone when you're ready." },
    { icon: "⏱️", text: "A 'Name 3…' challenge hits the screen. You have 5 seconds to shout out 3 answers." },
    { icon: "⚖️", text: "Everyone else votes on their phone: did they actually get it?" },
    { icon: "🏆", text: "Majority yes = 1 point. Everyone gets 2 turns." },
  ],
  beat: [
    { icon: "🔥", text: "One player takes the hot seat. The next player becomes the judge." },
    { icon: "⏰", text: "45 seconds on the clock. Questions flash up on the screen. Answer out loud, fast." },
    { icon: "🧑‍⚖️", text: "The judge secretly sees the answers on their phone and taps Correct or Pass." },
    { icon: "🏆", text: "Every correct answer is a point. Most points after everyone's turn wins." },
  ],
  photo: [
    { icon: "📸", text: "A photo challenge appears, like 'the most cursed photo in your camera roll'." },
    { icon: "🤫", text: "Everyone secretly uploads a photo from their phone. Nobody knows whose is whose." },
    { icon: "🕵️", text: "Each photo hits the big screen. Vote for whose you think it is. If it's yours, act natural." },
    { icon: "🔥", text: "Guess right for 100. Fool people for 50 each. MC Chaos roasts every single photo." },
  ],
  megamind: [
    { icon: "🧠", text: "10 rapid-fire quiz questions appear on the big screen." },
    { icon: "📱", text: "Tap A, B, C or D on your phone. You have 15 seconds." },
    { icon: "⚡", text: "Right answers score 100, plus up to 100 bonus for speed." },
    { icon: "🏆", text: "Highest score after 10 questions is crowned the Megamind." },
  ],
  categories: [
    { icon: "🔤", text: "A category and a letter appear, like 'Things in a serial killer's van' and the letter B." },
    { icon: "⏱️", text: "You have 30 seconds to type one answer starting with that letter." },
    { icon: "🤖", text: "The AI judges every answer. Bullshit gets rejected." },
    { icon: "💎", text: "A unique answer scores 100. If someone wrote the same thing, you both get 50." },
  ],
  fillin: [
    { icon: "💀", text: "A twisted sentence with a blank appears on the screen." },
    { icon: "✍️", text: "Fill in the blank on your phone. Be as sick as possible." },
    { icon: "🗳️", text: "All answers show up anonymously. Vote for the best one. Not your own." },
    { icon: "🏆", text: "100 points per vote. The sickest mind wins." },
  ],
  snitch: [
    { icon: "🚔", text: "You've all been caught doing something terrible. The cops split you up." },
    { icon: "🤐", text: "Secretly choose on your phone: stay silent, or snitch." },
    { icon: "🐀", text: "All silent: +2 each. Some snitch: snitches +3, the silent ones −2. Everyone snitches: −1 each." },
    { icon: "😬", text: "The screen exposes exactly who snitched. Trust nobody." },
  ],
  wyr: [
    { icon: "😈", text: "Two awful options appear. You have to pick one." },
    { icon: "📱", text: "Vote A or B on your phone. No take-backs." },
    { icon: "👀", text: "The screen shows who picked what. The minority gets exposed and has to defend themselves." },
    { icon: "🏆", text: "Whoever lands in the minority most is crowned Most Unhinged." },
  ],
  mostlikely: [
    { icon: "🗳️", text: "A question appears: 'Who is most likely to…?'" },
    { icon: "📱", text: "Vote for a player on your phone. Not yourself." },
    { icon: "📊", text: "The screen reveals the votes. Defend yourself." },
    { icon: "🏆", text: "After 6 rounds, find out who the group really thinks is the worst." },
  ],
  fake: [
    { icon: "🤥", text: "A weird but true trivia question appears." },
    { icon: "✍️", text: "Write a fake answer convincing enough to fool everyone." },
    { icon: "🔍", text: "Every answer shows up, plus the real one and some AI decoys. Pick the one you think is true." },
    { icon: "💰", text: "Find the truth for 1000. Earn 500 for every person who falls for your lie." },
  ],
  highlow: [
    { icon: "📈", text: "Something appears with its number, like a country's population." },
    { icon: "❓", text: "Is the next thing higher or lower? Vote on your phone." },
    { icon: "❌", text: "Get it wrong and you're out." },
    { icon: "🏆", text: "Last one standing wins." },
  ],
};
