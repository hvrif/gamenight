// Server-side only: the Gemini key never reaches the browser.
const MODEL = "gemini-flash-lite-latest";
const hits = new Map<string, number[]>();

const clean = (x: unknown, max = 60) => String(x ?? "").replace(/[\r\n"{}<>]/g, " ").trim().slice(0, max);

async function gemini(prompt: string, json: boolean, image?: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("no key");
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: image ? [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: image } }] : [{ text: prompt }] }],
      generationConfig: json ? { responseMimeType: "application/json", temperature: 1 } : { temperature: 1, maxOutputTokens: 120 },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const d = await r.json();
  return d.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

// hard line the small model doesn't always respect: drop anything about kids
const KIDS = /\b(child|children|childhood|kid|kids|orphan|orphans|orphanage|toddler|toddlers|baby|babies|infant|infants|minor|minors|schoolkid|schoolchildren|newborn|pupil|pupils|gcse|gcses|school|schoolgirl|schoolboy|teen|teens|teenage|teenager|teenagers|underage|fetus|foetus|paedo|pedo|paedophile|pedophile)\b/i;
const ok = (x: string) => !!x && !KIDS.test(x);
// text generation with one retry if the output crosses the line
async function safeText(prompt: string, image?: string): Promise<string> {
  for (let i = 0; i < 2; i++) {
    const t = clean(await gemini(prompt, false, image), 220);
    if (ok(t)) return t;
  }
  throw new Error("filtered");
}

const strings = (t: string, n: number): string[] => {
  const a = JSON.parse(t);
  return (Array.isArray(a) ? a : []).map((x) => clean(typeof x === "string" ? x : Object.values(x ?? {})[0], 170)).filter(ok).slice(0, n);
};

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60000);
  if (recent.length >= 20) return Response.json({ error: "slow down" }, { status: 429 });
  hits.set(ip, [...recent, now]);

  try {
    const b = await req.json();
    const theme = clean(b.theme, 40) || "general";
    const rules =
      "Tone: dark, unhinged, morbid black humor like edgy British panel shows and Cards Against Humanity. Shocking, savage, absurd, about death, disasters, crime, terrible decisions and cringe. Be genuinely funny, never lame or family friendly. Adult 18+ audience: swearing, drinking, crude sex jokes and dirty innuendo between consenting adults are all fine. Keep it funny rather than graphic porn. Never sexual violence or non-consent. Nothing involving harm to children. No slurs and nothing hateful toward groups of people. Do not target real private individuals.";

    if (b.task === "prompts") {
      const n = Math.min(Math.max(Number(b.n) || 6, 1), 24);
      const what: Record<string, string> = {
        mostlikely: `short endings for "Who is most likely to ___?" (e.g. "get lost in their own city"), lowercase, no question mark`,
        fivesec: `"Name 3 ___" challenges for the 5 second rule game (e.g. "Name 3 red fruits"), each starting with "Name 3"`,
        imposter: `single secret words or short places/things (1-3 words) for the party game Imposter`,
        fillin: `fill-in-the-blank prompts for a dark comedy party game like Cards Against Humanity, each containing exactly one "___" (e.g. "The worst thing to hear from your surgeon: ___")`,
        categories: `short dark or adult categories for the game Categories/Scattergories that have many possible answers (e.g. "Things you'd find at a crime scene", "Excuses for being late to work hungover")`,
        photo: `photo upload challenges for a party game, each starting with "Upload " (e.g. "Upload the most cursed photo in your camera roll")`,
        pictionary: `things to draw in Pictionary (1-3 words each), clearly drawable objects, places or actions; dark and adult humour welcome`,
        flags: `dating or friendship traits for a "Red Flag or Green Flag" party game that people will genuinely argue about (e.g. "Still follows all their exes on Instagram", "Texts back instantly every time"), max 12 words, no question marks`,
        whoami: `names of famous people or fictional characters that almost everyone in the UK/US would instantly recognise (just the name, 1-3 words, e.g. "Darth Vader", "Gordon Ramsay", "Shrek"); mix of villains, celebrities and cartoon characters`,
        qgame: `topics for the Question Game: each one starts with "How" and describes a reaction or amount a player can answer at an intensity from 1 to 10 (e.g. "How you'd react if your ex texted 'u up?'", "How drunk you'd get at your own wedding"), max 12 words`,
        passphone: `endings for "Pass the phone to someone ___" WITHOUT repeating that phrase (e.g. "who would survive prison", "with the worst search history"), lowercase, savage, max 10 words`,
        forfeits: `quick party forfeits doable in the room in under a minute (e.g. "Read your last text out loud", "Finish your drink"), max 12 words each; embarrassing is good, but nothing dangerous, illegal, sexual, or that posts online`,
        teams: `darkly funny, savage team names for a party game, 2-4 words each (e.g. "The Shallow Graves", "Tax Evaders")`,
        snitch: `one-sentence scenarios of a crime or scandal a group of friends got caught doing together so police now question them separately (e.g. "You all got caught burying a body in the park.")`,
      };
      if (!what[b.game]) return Response.json({ error: "bad game" }, { status: 400 });
      const playable =
        "PLAYABILITY FIRST: every item must be clear, short and instantly usable in the game, exactly in the requested format. Cheeky adult humour, swearing and innuendo are welcome on top, but never at the cost of clarity, and no shock-for-shock's-sake gore. Never sexual violence, nothing about real crimes or abuse by real people, nothing involving children.";
      const strict = ["flags", "whoami", "qgame", "forfeits", "passphone", "categories", "pictionary", "teams"].includes(b.game);
      const t = await gemini(`Theme: ${theme}. Give ${n} different ${what[b.game]}. ${strict ? playable : rules} Return ONLY a JSON array of ${n} strings.`, true);
      const maxLen: Record<string, number> = { imposter: 24, whoami: 30, passphone: 70, forfeits: 80, teams: 40, pictionary: 30 };
      const items = strings(t, n)
        .map((x) => (b.game === "passphone" ? x.replace(/^pass (the phone|it) to (someone )?/i, "") : x))
        .filter((x) => !maxLen[b.game] || x.length <= maxLen[b.game])
        .filter((x) => b.game !== "whoami" || !/'s\b/.test(x));
      return Response.json({ items });
    }

    if (b.task === "songs") {
      const titles = (Array.isArray(b.titles) ? b.titles : []).slice(0, 12).map((x: unknown) => clean(x, 80));
      const t = await gemini(
        `Guess-the-song party game. For EACH song below, write one clue (max 30 words) that genuinely describes that exact song in your own crude, funny words: what the song is about, the artist, or its famous music video, so a fan could recognise it. NEVER quote lyrics and NEVER use any word from the song title. Cheeky adult humour, innuendo and swearing are fine. Return ONLY a JSON array of ${titles.length} strings, one clue per song, in order.\n` +
          titles.map((x: string, i: number) => `${i + 1}. ${x}`).join("\n"),
        true
      );
      const a = JSON.parse(t);
      return Response.json({ items: (Array.isArray(a) ? a : []).slice(0, titles.length).map((x: unknown) => clean(x, 220)).map((x: string) => (ok(x) ? x : "")) });
    }

    if (b.task === "quiz" || b.task === "beat") {
      const n = Math.min(Math.max(Number(b.n) || 10, 1), 40);
      const ask: Record<string, string> = {
        quiz: `Write ${n} multiple-choice pub quiz questions on well-known, verifiable facts only (skip anything you are not sure of). Return ONLY a JSON array of {"q": string, "options": [4 strings], "answer": index 0-3 of the correct option}.`,
        songs: `Write ${n} "guess the song" clues for famous, globally popular songs (mostly 2000-2024 hits). Each clue describes the song in your own crude, funny words or with emojis. NEVER quote any lyrics and NEVER use words from the title. Return ONLY a JSON array of {"clue": string, "answer": "Title - Artist", "wrong": [3 other real famous songs as "Title - Artist"]}.`,
        beat: `Write ${n} quick-fire quiz questions with very short answers (1-3 words), easy to medium, well-known facts only. Return ONLY a JSON array of {"q": string, "a": string}.`,
      };
      const facts =
        "ACCURACY COMES FIRST: every question must be real, verifiable trivia with exactly one objectively correct answer that you are certain of; every song clue must genuinely describe that exact song (its story, artist or famous video) so a fan could recognise it. Cheeky adult flavour (pubs, drinking, crime history, swearing, innuendo) is allowed in the wording only. Never invent facts.";
      const t = await gemini(`Theme: ${theme}. ${ask[b.task]} ${facts}`, true);
      const a = JSON.parse(t);
      const arr = Array.isArray(a) ? a : [];
      let items: unknown[] = [];
      if (b.task === "quiz")
        items = arr
          .filter((x) => x && typeof x.q === "string" && Array.isArray(x.options) && x.options.length === 4 && Number.isInteger(x.answer) && x.answer >= 0 && x.answer < 4)
          .map((x) => ({ q: clean(x.q, 200), options: x.options.map((o: unknown) => clean(o, 80)), answer: x.answer }));
      if (b.task === "songs")
        items = arr
          .filter((x) => x && typeof x.clue === "string" && typeof x.answer === "string" && Array.isArray(x.wrong) && x.wrong.length >= 3)
          .map((x) => ({ clue: clean(x.clue, 200), answer: clean(x.answer, 80), wrong: x.wrong.slice(0, 3).map((o: unknown) => clean(o, 80)) }));
      if (b.task === "beat")
        items = arr.filter((x) => x && typeof x.q === "string" && x.a).map((x) => ({ q: clean(x.q, 160), a: clean(x.a, 60) }));
      return Response.json({ items: items.filter((x) => ok(JSON.stringify(x))).slice(0, n) });
    }

    if (b.task === "taboo") {
      const n = Math.min(Math.max(Number(b.n) || 30, 1), 40);
      const t = await gemini(
        `Theme: ${theme}. Write ${n} cards for the party game Taboo / Articulate. Each card has a common, guessable word or short phrase (1-2 words) and the 3 most obvious words people would use to describe it, which become banned. Adult, dark and dirty topics are welcome. Return ONLY a JSON array of {"word": string, "taboo": [3 strings]}.`,
        true
      );
      const a = JSON.parse(t);
      const items = (Array.isArray(a) ? a : [])
        .filter((x) => x && typeof x.word === "string" && Array.isArray(x.taboo) && x.taboo.length >= 3)
        .map((x) => ({ word: clean(x.word, 40), taboo: x.taboo.slice(0, 3).map((w: unknown) => clean(w, 30)) }))
        .filter((x) => ok(JSON.stringify(x)));
      return Response.json({ items: items.slice(0, n) });
    }

    if (b.task === "judge") {
      const answers = (Array.isArray(b.answers) ? b.answers : []).slice(0, 20).map((x: unknown) => clean(x, 60));
      const letter = clean(b.letter, 1).toUpperCase();
      const t = await gemini(
        `Game of Categories. Category: "${clean(b.category, 120)}". Letter: ${letter}. For each answer below, decide if it is a real, reasonable answer that fits the category AND starts with the letter ${letter} (ignore a leading "the" or "a"; be lenient with spelling and jokes that still fit). Return ONLY a JSON array of ${answers.length} booleans, in order.\n` +
          answers.map((x: string, i: number) => `${i + 1}. ${x}`).join("\n"),
        true
      );
      const a = JSON.parse(t);
      return Response.json({ items: Array.isArray(a) ? a.slice(0, answers.length).map(Boolean) : [] });
    }

    if (b.task === "photo") {
      const img = String(b.image ?? "");
      if (!img.startsWith("data:image/jpeg;base64,") || img.length > 400000) return Response.json({ error: "bad image" }, { status: 400 });
      const t = await safeText(
        `You are a savage, darkly funny party-game host. A player uploaded this photo for the challenge "${clean(b.prompt, 120)}". Roast the photo in ONE sentence (max 25 words). ${rules} If people are in it, roast the vibe, setting and choices, never their body, race or looks in a hateful way, and never make sexual comments about anyone in the photo. Do not guess who uploaded it. No quotes.`,
        img.slice("data:image/jpeg;base64,".length)
      );
      return Response.json({ text: t });
    }

    if (b.task === "whoknows") {
      const n = Math.min(Math.max(Number(b.n) || 8, 1), 12);
      const t = await gemini(`Theme: ${theme}. Write ${n} questions for a "Who Knows Who Best" party game. A player answers each about THEMSELVES, so write it in first person (e.g. "What's my worst habit?", "Who would I call from prison?"), with 4 short possible answers (max 6 words each) that could fit anyone in a group of adult friends. Cheeky adult humour welcome, clarity first. Never anything involving children, sexual violence or real crimes. Return ONLY a JSON array of {"q": string, "options": [4 strings]}.`, true);
      const a = JSON.parse(t);
      const out = (Array.isArray(a) ? a : [])
        .filter((x) => x && typeof x.q === "string" && Array.isArray(x.options) && x.options.length === 4)
        .map((x) => ({ q: clean(x.q, 120), options: x.options.map((o: unknown) => clean(o, 50)) }))
        .filter((x) => ok(JSON.stringify(x)))
        .slice(0, n);
      return Response.json({ items: out });
    }

    if (b.task === "blindrank") {
      const t = await gemini(`Theme: ${theme}. Create 1 category for the game Blind Ranking with exactly 10 items to rank from best to worst (e.g. category "Worst ways to get dumped", items like "By text"). The items must be well known, 1-5 words each, and fun to argue about. Cheeky adult humour welcome, clarity first. Never anything involving children, sexual violence or real crimes. Return ONLY a JSON array with one object {"category": string, "items": [10 strings]}.`, true);
      const a = JSON.parse(t);
      const out = (Array.isArray(a) ? a : [a])
        .filter((x) => x && typeof x.category === "string" && Array.isArray(x.items) && x.items.length === 10)
        .map((x) => ({ category: clean(x.category, 60), items: x.items.map((o: unknown) => clean(o, 40)) }))
        .filter((x) => ok(JSON.stringify(x)))
        .slice(0, 1);
      return Response.json({ items: out });
    }

    if (b.task === "scales") {
      const n = Math.min(Math.max(Number(b.n) || 8, 1), 12);
      const t = await gemini(`Theme: ${theme}. Write ${n} spectrums for the party game Wavelength: two opposite ends of a scale, 1-4 words each (e.g. ["Harmless", "Unforgivable"], ["Red flag", "Green flag"]). Both ends must be genuine opposites on ONE dimension so any clue can be placed between them. Make them fun to argue about; cheeky adult themes welcome, but clarity first. Return ONLY a JSON array of ${n} arrays of 2 strings.`, true);
      const a = JSON.parse(t);
      const out = (Array.isArray(a) ? a : []).filter((r) => Array.isArray(r) && r.length >= 2).map((r) => [clean(r[0], 40), clean(r[1], 40)]).filter((r) => ok(r[0]) && ok(r[1])).slice(0, n);
      return Response.json({ items: out });
    }

    if (b.task === "pairs") {
      const n = Math.min(Math.max(Number(b.n) || 6, 1), 12);
      const t = await gemini(`Theme: ${theme}. Write ${n} "Would you rather" dilemmas where BOTH options are awful in different ways, so choosing is genuinely hard and funny. ${rules} Each option under 14 words. Return ONLY a JSON array of ${n} arrays, each with exactly 2 strings.`, true);
      const a = JSON.parse(t);
      const out = (Array.isArray(a) ? a : []).filter((r) => Array.isArray(r) && r.length >= 2).map((r) => [clean(r[0], 100), clean(r[1], 100)]).filter((r) => ok(r[0]) && ok(r[1])).slice(0, n);
      return Response.json({ items: out });
    }

    if (b.task === "fakes") {
      // b.qs: [{q, a}] -> array of arrays of fake answers
      const qs = (Array.isArray(b.qs) ? b.qs : []).slice(0, 8).map((x: any) => ({ q: clean(x.q, 160), a: clean(x.a, 60) }));
      const t = await gemini(
        `For each trivia question below, write 2 believable but WRONG answers in the same style and length as the true answer, so players could be fooled. ` +
          `Never write the true answer. Return ONLY a JSON array with one array of 2 strings per question, in order.\n` +
          qs.map((x: { q: string; a: string }, i: number) => `${i + 1}. ${x.q} (true answer: ${x.a})`).join("\n"),
        true
      );
      const a = JSON.parse(t);
      const out = (Array.isArray(a) ? a : []).map((r) => (Array.isArray(r) ? r.map((x) => clean(x, 40)).filter(ok).slice(0, 2) : []));
      return Response.json({ items: out });
    }

    if (b.task === "roast") {
      const t = await safeText(
        `You are a savage, darkly funny party-game host. In ONE short sentence (max 25 words), roast or comment on what just happened with morbid black humor. ` +
          `${rules} Use the players' names. You don't know anyone's gender, so never use he/she/him/her: use their name or they/them. No quotes, no emojis other than at most one.\nWhat happened: ${clean(b.facts, 400)}`
      );
      return Response.json({ text: t });
    }
    return Response.json({ error: "bad task" }, { status: 400 });
  } catch {
    return Response.json({ error: "ai failed" }, { status: 502 });
  }
}
