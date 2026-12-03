import { useState } from "react";
import type { Dispatch, Game, S } from "../types";
import { add, allIn, nameOf, pick, shuffle } from "../util";
import { Big, PickPlayer, Progress, Rank } from "../ui";
import { aiPhoto, aiPrompts } from "../ai";

const PROMPTS = [
  "Upload the most cursed photo in your camera roll",
  "Upload your worst ever selfie",
  "Upload a photo that would get you cancelled out of context",
  "Upload the last photo you took, no cheating",
  "Upload a photo from your most questionable night out",
  "Upload the ugliest thing you own",
];

const setPhoto = (s: S, idx: number): S => ({ ...s, phase: "guess", done: [], idx, owner: "", right: [], roastText: "", hidden: { ...s.hidden, votes: {} } });
const toGuess = (s: S): S => {
  const order = shuffle(Object.keys(s.hidden.photos));
  return setPhoto({ ...s, total: order.length, hidden: { ...s.hidden, order } }, 0);
};
const reveal = (s: S): S => {
  const owner = s.hidden.order[s.idx] as string;
  const votes = s.hidden.votes as Record<string, string>;
  const voters = Object.keys(votes).filter((id) => id !== owner);
  const right = voters.filter((id) => votes[id] === owner);
  let totals = add(s.totals, owner, 50 * (voters.length - right.length));
  right.forEach((id) => (totals = add(totals, id, 100)));
  return { ...s, phase: "reveal", done: [], owner, right, totals, votes };
};

function Upload({ send }: { send: Dispatch }) {
  const [state, setState] = useState("");
  const onFile = async (f?: File) => {
    if (!f) return;
    setState("Processing…");
    try {
      const bmp = await createImageBitmap(f);
      const scale = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      let url = c.toDataURL("image/jpeg", 0.7);
      if (url.length > 150000) url = c.toDataURL("image/jpeg", 0.45);
      send("photo", url);
      setState("Sent! Waiting for the big screen to confirm… (tap again if it doesn't)");
    } catch {
      setState("Could not read that image, try another one");
    }
  };
  return (
    <>
      <label className="vote" style={{ background: "#6c5ce7", borderRadius: 14, padding: 18, cursor: "pointer" }}>
        📷 Choose a photo
        <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {state && <p className="muted">{state}</p>}
    </>
  );
}

export const photo: Game = {
  id: "photo",
  title: "Whose Photo?",
  emoji: "📸",
  blurb: "Everyone secretly uploads a photo. Guess who uploaded each one. AI roasts every photo.",
  min: 3,
  solo: true,
  prepare: (_p, theme) => aiPrompts("photo", theme, 3),
  recap: () => null,
  effect(s) {
    if (s.phase !== "reveal" || s.roastText) return null;
    const img = s.hidden.photos[s.owner] as string;
    return { key: "p" + s.idx, run: async () => { const t = await aiPhoto(img, s.prompt); return t ? { type: "photoRoast", v: t } : null; } };
  },
  start(players, extra) {
    const prompt = (extra as string[] | null)?.[0] ?? pick(PROMPTS);
    return { players, phase: "upload", done: [], prompt, totals: {}, idx: 0, total: 0, hidden: { photos: {}, order: [], votes: {} } };
  },
  reduce(s, who, type, v) {
    if (s.phase === "upload") {
      if (type === "photo" && who !== "host" && typeof v === "string" && v.startsWith("data:image/jpeg") && v.length < 300000) {
        const photos = { ...s.hidden.photos, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, photos }, done: Object.keys(photos) };
        return allIn(s.players.map((p) => p.id), n.done) ? toGuess(n) : n;
      }
      if (type === "force" && Object.keys(s.hidden.photos).length >= 2) return toGuess(s);
    }
    if (s.phase === "guess") {
      if (type === "vote" && who !== "host" && v !== who) {
        const votes = { ...s.hidden.votes, [who]: v };
        const n = { ...s, hidden: { ...s.hidden, votes }, done: Object.keys(votes) };
        return allIn(s.players.map((p) => p.id), n.done) ? reveal(n) : n;
      }
      if (type === "force") return reveal(s);
    }
    if (s.phase === "reveal") {
      if (type === "photoRoast" && who === "host") return { ...s, roastText: String(v) };
      if (type === "next") return s.idx + 1 >= s.total ? { ...s, phase: "end" } : setPhoto(s, s.idx + 1);
    }
    return s;
  },
  Host({ s, dispatch }) {
    if (s.phase === "upload")
      return (
        <>
          <Big>{s.prompt}</Big>
          <p className="muted">Upload it on your phone. Nobody will know it is yours… yet.</p>
          <Progress s={s} />
          <button className="ghost" onClick={() => dispatch("force")}>Start with the photos we have</button>
        </>
      );
    if (s.phase === "end")
      return (
        <>
          <Big>Final scores</Big>
          <Rank scores={s.totals} s={s} />
        </>
      );
    const img = s.hidden?.photos?.[s.hidden.order[s.idx]];
    const rev = s.phase === "reveal";
    return (
      <>
        <p className="muted">Photo {s.idx + 1}/{s.total} · {s.prompt}</p>
        {img && <img src={img} alt="" style={{ maxWidth: "100%", maxHeight: "50vh", borderRadius: 16 }} />}
        {!rev && (
          <>
            <div className="mid">Whose photo is this?</div>
            <Progress s={s} />
            <button className="ghost" onClick={() => dispatch("force")}>Reveal now</button>
          </>
        )}
        {rev && (
          <>
            <Big>It was {nameOf(s, s.owner)}!</Big>
            <p className="mid">✅ {s.right.map((id: string) => nameOf(s, id)).join(", ") || "Nobody guessed it 😈"}</p>
            {s.roastText ? <div className="card">🔥 {s.roastText}</div> : <p className="muted">🤖 AI is cooking a roast…</p>}
            <Rank scores={s.totals} s={s} />
            <button onClick={() => dispatch("next")}>{s.idx + 1 >= s.total ? "Final results" : "Next photo"}</button>
          </>
        )}
      </>
    );
  },
  Phone({ s, me, send }) {
    if (s.phase === "upload")
      return (
        <>
          <h1>{s.prompt}</h1>
          {s.done.includes(me) ? <Big>Uploaded ✔ act natural 🤫</Big> : <Upload send={send} />}
        </>
      );
    if (s.phase === "guess")
      return (
        <>
          <h1>Whose photo is on the screen?</h1>
          <p className="muted">If it is yours, vote for someone else and act natural</p>
          <PickPlayer s={s} me={me} send={send} />
        </>
      );
    return <Big>Look at the big screen 👀</Big>;
  },
};
