"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";

export const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export function Avatar({ name, done, ring, photo }: { name: string; done?: boolean; ring?: string; photo?: string }) {
  return (
    <span className={"av" + (done ? " done" : "")}>
      <i style={{ "--h": hue(name), ...(photo ? { backgroundImage: `url(${photo})`, backgroundSize: "cover", backgroundPosition: "center", color: "transparent" } : {}), ...(ring ? { outline: `3px solid ${ring}`, outlineOffset: 3 } : {}) } as CSSProperties}>{name.slice(0, 1).toUpperCase()}</i>
      {name}
    </span>
  );
}

// Browser text-to-speech for the AI host. Needs one tap on the page first (iOS rule).
export function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, ""));
    u.rate = 1.05;
    u.pitch = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {}
}

export function HostBubble({ text }: { text: string }) {
  return (
    <div className="mc">
      <div className="mic">🎤</div>
      <div className="bubble"><small>MC CHAOS</small>{text}</div>
    </div>
  );
}

export function Confetti() {
  const bits = useMemo(
    () => Array.from({ length: 70 }, (_, i) => ({
      left: `${(i * 37) % 100}%`,
      background: ["#ff2e88", "#ffd84d", "#22d3ee", "#a3e635", "#ff9f1c", "#7c3aed"][i % 6],
      animationDuration: `${2.5 + ((i * 13) % 30) / 10}s`,
      animationDelay: `${-((i * 7) % 40) / 10}s`,
    })),
    []
  );
  return <div className="confetti">{bits.map((st, i) => <i key={i} style={st} />)}</div>;
}

export type Step = { icon: string; text: string };
const STEP_MS = 5200;

// Self-playing, narrated "how to play" video.
export function Tutorial({ steps, voice }: { steps: Step[]; voice: boolean }) {
  const [i, setI] = useState(0);
  const [run, setRun] = useState(0); // bump to replay
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    if (voice) speak(steps[i].text);
    const t = setTimeout(() => (i + 1 < steps.length ? setI(i + 1) : setPlaying(false)), STEP_MS);
    return () => clearTimeout(t);
  }, [i, playing, run, voice, steps]);
  const go = (n: number) => { setI(n); setPlaying(true); setRun((r) => r + 1); };
  return (
    <div className="tut">
      <div className="tut-screen">
        <div className="tut-live">HOW TO PLAY</div>
        <div className="tut-count">{i + 1} / {steps.length}</div>
        <div className="tut-step" key={`${i}-${run}`}>
          <div className="tut-icon">{steps[i].icon}</div>
          <div className="tut-text">{steps[i].text}</div>
        </div>
      </div>
      <div className="tut-bars">
        {steps.map((_, k) => (
          <span key={k} className={k < i ? "done" : k === i ? (playing ? "now" : "done") : ""} onClick={() => go(k)}>
            <i key={`${k}-${i}-${run}`} style={k === i && playing ? { animationDuration: `${STEP_MS}ms` } : undefined} />
          </span>
        ))}
      </div>
      <div className="row">
        <button className="ghost" style={{ marginTop: 0 }} onClick={() => go(Math.max(0, i - 1))}>◀ Prev</button>
        <button className="ghost" style={{ marginTop: 0 }} onClick={() => go(0)}>↺ Replay</button>
        <button className="ghost" style={{ marginTop: 0 }} onClick={() => go(Math.min(steps.length - 1, i + 1))}>Next ▶</button>
      </div>
    </div>
  );
}
