"use client";
import { Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { roomChannel } from "@/lib/rt";
import { byId } from "@/lib/games";
import { hue } from "@/lib/fx";
import type { Player, S, Teams } from "@/lib/types";
import { TEAM_COLORS } from "@/lib/util";
import { shrinkImage } from "@/lib/img";

type View = { game: string | null; intro: string | null; players: Player[]; s: S | null; teams: Teams | null };

function TeamPicker({ view, id, lobby }: { view: View; id: string; lobby: (type: string, v: unknown) => void }) {
  const t = view.teams!;
  const mine = t.of[id];
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <>
      <h1>{mine === undefined ? "Pick your team" : "Your team"}</h1>
      {t.names.map((n, i) => {
        const count = view.players.filter((p) => t.of[p.id] === i).length;
        return (
          <button
            key={i}
            className="vote"
            onClick={() => lobby("joinTeam", i)}
            style={{ background: TEAM_COLORS[i], color: "#140a2b", boxShadow: mine === i ? "0 0 0 4px #fff, 0 0 30px " + TEAM_COLORS[i] : "0 6px 0 #0006" }}
          >
            {mine === i ? "✔ " : ""}{n} · {count} {count === 1 ? "player" : "players"}{t.photo?.[i] ? " 📸" : ""}
          </button>
        );
      })}
      {mine !== undefined && (
        <div className="card" style={{ padding: 16 }}>
          <p className="muted" style={{ marginTop: 0 }}>Make it yours</p>
          <div className="row" style={{ margin: "8px 0" }}>
            <input value={name} maxLength={24} placeholder="New team name" onChange={(e) => setName(e.target.value)} style={{ flex: 1 }} />
            <button disabled={!name.trim()} onClick={() => { lobby("teamName", { t: mine, name }); setName(""); }}>Rename</button>
          </div>
          <label className="vote" style={{ display: "block", background: "linear-gradient(180deg,#4fe3f7,#0ea5c6)", borderRadius: 14, padding: 16, cursor: "pointer", textAlign: "center", fontFamily: "var(--display)" }}>
            📸 {t.photo?.[mine] ? "Change team photo" : "Add team photo"}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setMsg("Processing…");
                try {
                  lobby("teamPhoto", { t: mine, url: await shrinkImage(f, 360, 0.7) });
                  setMsg("Sent to the big screen ✔");
                } catch {
                  setMsg("Couldn't read that photo, try another");
                }
              }}
            />
          </label>
          {msg && <p className="muted">{msg}</p>}
        </div>
      )}
    </>
  );
}

function Play() {
  const code = (useSearchParams().get("code") ?? "").toUpperCase();
  const [name, setName] = useState("");
  const [adult, setAdult] = useState(false);
  const [face, setFace] = useState("");
  const [faceMsg, setFaceMsg] = useState("");
  const [id, setId] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [mine, setMine] = useState<any>(null);
  const ch = useRef<ReturnType<typeof roomChannel> | null>(null);
  const lastGame = useRef<string | null>(null);

  useEffect(() => {
    setName(sessionStorage.getItem("pname") ?? "");
    setFace(sessionStorage.getItem("pface") ?? "");
    setAdult(localStorage.getItem("adult") === "1");
  }, []);

  useEffect(() => {
    if (!id) return;
    const c = roomChannel(code, id);
    ch.current = c;
    c.on("broadcast", { event: "state" }, ({ payload }) => {
      if (payload.game !== lastGame.current) {
        lastGame.current = payload.game;
        setMine(null);
      }
      setView(payload);
    })
      .on("broadcast", { event: "mine" }, ({ payload }) => {
        if (payload.to === id) setMine(payload.v);
      })
      .subscribe((st) => {
        if (st === "SUBSCRIBED") {
          c.track({ name });
          c.send({ type: "broadcast", event: "hello", payload: { id } });
          const f = sessionStorage.getItem("pface");
          if (f) c.send({ type: "broadcast", event: "lobby", payload: { id, type: "avatar", v: f } });
        }
      });
    return () => {
      c.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const send = (type: string, v?: unknown) => ch.current?.send({ type: "broadcast", event: "act", payload: { id, type, v } });
  const lobby = (type: string, v: unknown) => ch.current?.send({ type: "broadcast", event: "lobby", payload: { id, type, v } });

  const pickFace = async (file?: File) => {
    if (!file) return;
    setFaceMsg("Processing…");
    try {
      const url = await shrinkImage(file, 160, 0.7);
      setFace(url);
      try { sessionStorage.setItem("pface", url); } catch {}
      lobby("avatar", url);
      setFaceMsg("");
    } catch {
      setFaceMsg("Couldn't read that photo, try another");
    }
  };
  const facePicker = (size: number) => (
    <label style={{ cursor: "pointer", display: "inline-block" }}>
      <span className="av">
        <i style={{ "--h": hue(name || "?"), width: size, height: size, fontSize: size / 2.6, ...(face ? { backgroundImage: `url(${face})`, backgroundSize: "cover", backgroundPosition: "center", color: "transparent" } : {}) } as CSSProperties}>
          {face ? "" : size > 60 ? "📸" : (name || "?").slice(0, 1).toUpperCase()}
        </i>
      </span>
      <input type="file" accept="image/*" hidden onChange={(e) => pickFace(e.target.files?.[0])} />
    </label>
  );

  const join = () => {
    let pid = sessionStorage.getItem("pid");
    if (!pid) {
      pid = Math.random().toString(36).slice(2, 8);
      sessionStorage.setItem("pid", pid);
    }
    sessionStorage.setItem("pname", name.trim());
    localStorage.setItem("adult", "1");
    setId(pid);
  };

  if (!id)
    return (
      <main className="stage">
        <div className="hero" style={{ paddingTop: "4vh" }}>
          <div className="logo huge" style={{ fontSize: "3rem" }}>PARTY<span>NIGHT</span></div>
        </div>
        <p className="muted">Joining room</p>
        <div className="code" style={{ fontSize: "4rem", animation: "none" }}>{code}</div>
        <div className="card" style={{ maxWidth: 420 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 14 }}>
            {facePicker(110)}
            <p className="muted" style={{ margin: "8px 0 0", fontSize: ".9rem" }}>{faceMsg || (face ? "Looking good 😎 Tap to retake" : "Tap to add your photo (optional)")}</p>
          </div>
          <input style={{ width: "100%" }} value={name} maxLength={12} placeholder="Your name" onChange={(e) => setName(e.target.value)} />
          <label className={"toggle" + (adult ? " on" : "")} style={{ margin: "14px 0", width: "100%", justifyContent: "center" }}>
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} style={{ width: 22, height: 22, padding: 0 }} />
            I am 18 or older <span className="badge18">18+</span>
          </label>
          <button style={{ width: "100%" }} disabled={!name.trim() || !adult} onClick={join}>Join the show</button>
        </div>
      </main>
    );

  const g = view?.game ? byId(view.game) : null;
  const intro = view?.intro ? byId(view.intro) : null;
  const stageKey = g && view?.s ? `${view.game}:${view.s.phase}:${view.s.round ?? view.s.i ?? view.s.turn ?? view.s.idx ?? ""}` : intro ? "intro" : "lobby";
  return (
    <>
      <div className="ptop">
        {facePicker(34)}
        <span className="logo">PARTY<span>NIGHT</span></span>
        <b>{code}</b>
      </div>
      {view?.teams && view.teams.of[id] !== undefined && (
        <div className="teambanner" style={{ "--c": TEAM_COLORS[view.teams.of[id]] } as CSSProperties}>
          You&apos;re on {view.teams.names[view.teams.of[id]]}
        </div>
      )}
      <main className="stage" key={stageKey}>
        {g && view?.s ? (
          <g.Phone s={view.s} me={id} mine={mine} send={send} />
        ) : intro ? (
          <>
            <div className="big">{intro.emoji}<br />{intro.title}</div>
            <p className="mid">Up next! Watch the big screen to learn how to play 👀</p>
          </>
        ) : view?.teams ? (
          <TeamPicker view={view} id={id} lobby={lobby} />
        ) : (
          <>
            {facePicker(120)}
            <div className="big">You&apos;re in, {name} 🎉</div>
            {!face && <p className="muted">Tap the circle to add your photo 📸</p>}
            <p className="mid muted">Waiting for the host to pick a game…</p>
          </>
        )}
      </main>
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Play />
    </Suspense>
  );
}
