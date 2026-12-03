"use client";
import { Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { roomChannel } from "@/lib/rt";
import { byId } from "@/lib/games";
import { hue } from "@/lib/fx";
import type { Player, S, Teams } from "@/lib/types";
import { TEAM_COLORS } from "@/lib/util";

type View = { game: string | null; intro: string | null; players: Player[]; s: S | null; teams: Teams | null };

function Play() {
  const code = (useSearchParams().get("code") ?? "").toUpperCase();
  const [name, setName] = useState("");
  const [adult, setAdult] = useState(false);
  const [id, setId] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [mine, setMine] = useState<any>(null);
  const ch = useRef<ReturnType<typeof roomChannel> | null>(null);
  const lastGame = useRef<string | null>(null);

  useEffect(() => {
    setName(sessionStorage.getItem("pname") ?? "");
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
        }
      });
    return () => {
      c.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const send = (type: string, v?: unknown) => ch.current?.send({ type: "broadcast", event: "act", payload: { id, type, v } });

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
        <span className="av"><i style={{ "--h": hue(name), width: 34, height: 34, fontSize: ".95rem" } as CSSProperties}>{name.slice(0, 1).toUpperCase()}</i></span>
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
        ) : (
          <>
            <div className="big">You&apos;re in, {name} 🎉</div>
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
