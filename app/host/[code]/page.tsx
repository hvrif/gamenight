"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import { roomChannel } from "@/lib/rt";
import { aiPrompts, aiRoast } from "@/lib/ai";
import { GAMES, byId } from "@/lib/games";
import { HOWTO } from "@/lib/games/howto";
import { Avatar, Confetti, HostBubble, Tutorial, speak } from "@/lib/fx";
import type { Player, S, Teams } from "@/lib/types";
import { TEAM_COLORS, shuffle, teamScores } from "@/lib/util";
import { PlayerPhotos, TeamPhotos } from "@/lib/teamctx";

const TEAM_NAMES = [
  "The Shallow Graves", "Tax Evaders", "The Bad Influences", "Crime Scene Cleaners",
  "Last Brain Cells", "The Unforgivables", "Emotional Damage", "The Getaway Drivers",
];

type View = { game: string | null; intro: string | null; s: S | null; players: Player[]; teams: Teams | null; night: number[] };
// what phones get: no hidden/priv
const strip = (v: View) => ({
  game: v.game,
  intro: v.intro,
  teams: v.teams,
  night: v.night,
  players: v.players,
  s: v.s ? { ...v.s, hidden: undefined, priv: undefined } : null,
});

export default function Host() {
  const code = String(useParams().code);
  const [view, setView] = useState<View>({ game: null, intro: null, s: null, players: [], teams: null, night: [] });
  const [now, setNow] = useState(0);
  const [site, setSite] = useState("");
  const [theme, setTheme] = useState("");
  const [useAI, setUseAI] = useState(true);
  const [voice, setVoice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [photos, setPhotos] = useState<Record<number, string>>({});
  const [faces, setFaces] = useState<Record<string, string>>({});
  const ref = useRef(view);
  const ch = useRef<ReturnType<typeof roomChannel> | null>(null);
  const sent = useRef<Record<string, string>>({});
  const lastRoast = useRef("");
  const lastEff = useRef("");
  const lastSaid = useRef("");
  const lastEnd = useRef("");

  const sendMine = (v: View, only?: string) => {
    const priv = v.s?.priv;
    if (!priv) return;
    for (const p of v.players) {
      if (only && p.id !== only) continue;
      const j = JSON.stringify(priv[p.id] ?? null);
      if (sent.current[p.id] === j) continue;
      sent.current[p.id] = j;
      ch.current?.send({ type: "broadcast", event: "mine", payload: { to: p.id, v: priv[p.id] ?? null } });
    }
  };
  const commit = (v: View) => {
    ref.current = v;
    setView(v);
    ch.current?.send({ type: "broadcast", event: "state", payload: strip(v) }); // state first, then private bits
    sendMine(v);
  };
  const apply = (who: string, type: string, val?: unknown) => {
    const { game, s } = ref.current;
    if (!game || !s) return;
    const n = byId(game).reduce(s, who, type, val);
    if (n !== s) commit({ ...ref.current, s: n });
  };
  const startGame = async (id: string) => {
    const g = byId(id);
    setLoading(true);
    const extra = useAI && g.prepare ? await g.prepare(ref.current.players, theme.trim()).catch(() => null) : null;
    setLoading(false);
    lastRoast.current = "";
    lastEff.current = "";
    sent.current = {};
    let teams = ref.current.teams;
    if (teams && !g.solo) {
      const of = { ...teams.of };
      for (const p of ref.current.players)
        if (of[p.id] === undefined) {
          const sizes = teams.names.map((_, t) => ref.current.players.filter((q) => of[q.id] === t).length);
          of[p.id] = sizes.indexOf(Math.min(...sizes));
        }
      teams = { ...teams, of };
      commit({ ...ref.current, teams });
    }
    if (g.solo) teams = null;
    const s0 = g.start(ref.current.players, extra, teams);
    commit({ ...ref.current, intro: null, game: id, s: { ...s0, teams, runId: Date.now() } });
  };
  const shuffleTeams = () => {
    const cur = ref.current;
    if (!cur.teams) return;
    const of: Record<string, number> = {};
    shuffle(cur.players.map((p) => p.id)).forEach((id, i) => (of[id] = i % cur.teams!.names.length));
    commit({ ...cur, teams: { ...cur.teams, of } });
  };
  // a player picks a team, renames it or sets its photo from their phone
  const lobbyAct = (id: string, type: string, v: any) => {
    // a player's own photo: allowed any time (may arrive just before presence syncs)
    if (type === "avatar" && typeof id === "string" && id.length <= 12 && typeof v === "string" && v.startsWith("data:image/jpeg") && v.length < 60000)
      return setFaces((f) => ({ ...f, [id]: v }));
    const cur = ref.current;
    if (!cur.teams || cur.game || !cur.players.some((p) => p.id === id)) return;
    const n = cur.teams.names.length;
    if (type === "joinTeam" && Number.isInteger(v) && v >= 0 && v < n) commit({ ...cur, teams: { ...cur.teams, of: { ...cur.teams.of, [id]: v } } });
    const t = cur.teams.of[id];
    if (t === undefined || v?.t !== t) return;
    if (type === "teamName" && typeof v.name === "string" && v.name.trim()) {
      const names = [...cur.teams.names];
      names[t] = v.name.trim().slice(0, 24);
      commit({ ...cur, teams: { ...cur.teams, names } });
    }
    if (type === "teamPhoto" && typeof v.url === "string" && v.url.startsWith("data:image/jpeg") && v.url.length < 160000) {
      setPhotos((p) => ({ ...p, [t]: v.url }));
      const photo = cur.teams.names.map((_, i) => i === t || !!cur.teams!.photo?.[i]);
      commit({ ...cur, teams: { ...cur.teams, photo } });
    }
  };
  const makeTeams = (count: number) => {
    setPhotos({});
    if (!count) return commit({ ...ref.current, teams: null, night: [] });
    const of: Record<string, number> = {};
    const names = shuffle(TEAM_NAMES).slice(0, count);
    commit({ ...ref.current, teams: { names, of, photo: Array(count).fill(false) }, night: Array(count).fill(0) });
    if (useAI)
      aiPrompts("teams", theme.trim(), count).then((n) => {
        const cur = ref.current;
        if (n && n.length >= count && cur.teams?.names === names) commit({ ...cur, teams: { ...cur.teams, names: n.slice(0, count) } });
      });
  };
  const moveTeam = (id: string) => {
    const cur = ref.current;
    if (!cur.teams) return;
    const n = cur.teams.names.length;
    commit({ ...cur, teams: { ...cur.teams, of: { ...cur.teams.of, [id]: ((cur.teams.of[id] ?? -1) + 1) % n } } });
  };
  const menu = () => {
    sent.current = {};
    commit({ ...ref.current, intro: null, game: null, s: null });
  };

  useEffect(() => {
    setSite(window.location.host);
    const c = roomChannel(code, "host");
    ch.current = c;
    c.on("presence", { event: "sync" }, () => {
      const st = c.presenceState() as Record<string, { name: string }[]>;
      const players = Object.entries(st)
        .filter(([k]) => k !== "host")
        .map(([id, v]) => ({ id, name: v[0].name }));
      const cur = ref.current;
      commit({ ...cur, players, s: cur.s ? { ...cur.s, players } : null });
    })
      .on("broadcast", { event: "hello" }, ({ payload }) => {
        delete sent.current[payload.id];
        c.send({ type: "broadcast", event: "state", payload: strip(ref.current) });
        sendMine(ref.current, payload.id);
      })
      .on("broadcast", { event: "lobby" }, ({ payload }) => lobbyAct(payload.id, payload.type, payload.v))
      .on("broadcast", { event: "act" }, ({ payload }) => {
        if (ref.current.players.some((p) => p.id === payload.id)) apply(payload.id, payload.type, payload.v);
      })
      .subscribe((st) => {
        if (st === "SUBSCRIBED") c.track({ name: "host" });
      });
    setNow(Date.now());
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      const { game, s } = ref.current;
      const g = game ? byId(game) : null;
      if (g?.tick && s) {
        const r = g.tick(s, n);
        if (r !== s) commit({ ...ref.current, s: r });
      }
    }, 500);
    return () => {
      clearInterval(t);
      c.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const g = view.game ? byId(view.game) : null;
  const s = view.s;

  // MC Chaos one-liners after results
  const rc = useAI && g && s && g.recap ? g.recap(s) : null;
  const rcKey = rc ? `${view.game}:${rc.key}` : "";
  useEffect(() => {
    if (!rc || lastRoast.current === rcKey) return;
    lastRoast.current = rcKey;
    aiRoast(rc.facts).then((text) => {
      const cur = ref.current;
      const k = cur.game && cur.s ? byId(cur.game).recap?.(cur.s) : null;
      if (text && cur.s && k && `${cur.game}:${k.key}` === rcKey) commit({ ...cur, s: { ...cur.s, roast: { key: k.key, text } } });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rcKey]);

  // async game steps (AI judging, photo roasts)
  const eff = g && s && g.effect ? g.effect(s) : null;
  const effKey = eff ? `${view.game}:${eff.key}` : "";
  useEffect(() => {
    if (!eff || lastEff.current === effKey) return;
    lastEff.current = effKey;
    eff.run().then((r) => {
      const cur = ref.current;
      const k = cur.game && cur.s ? byId(cur.game).effect?.(cur.s)?.key : null;
      if (r && `${cur.game}:${k}` === effKey) apply("host", r.type, r.v);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effKey]);

  // MC Chaos says it out loud
  const roastText = rc && s?.roast?.key === rc.key ? (s.roast.text as string) : "";
  useEffect(() => {
    if (voice && roastText && lastSaid.current !== roastText) {
      lastSaid.current = roastText;
      speak(roastText);
    }
  }, [voice, roastText]);
  const photoRoast = (s?.roastText as string) || "";
  useEffect(() => {
    if (voice && photoRoast && lastSaid.current !== photoRoast) {
      lastSaid.current = photoRoast;
      speak(photoRoast);
    }
  }, [voice, photoRoast]);

  const endKey = g && s && s.phase === "end" && s.teams ? `${view.game}:${s.runId}` : "";
  useEffect(() => {
    if (!endKey || lastEnd.current === endKey) return;
    lastEnd.current = endKey;
    const cur = ref.current;
    if (!cur.s?.teams || !cur.teams || cur.s.teams.names.length !== cur.night.length) return;
    const ts = teamScores(cur.s).sort((a, b) => b.avg - a.avg);
    const night = [...cur.night];
    let place = 0;
    ts.forEach((r, i) => {
      if (i > 0 && r.avg < ts[i - 1].avg) place = i;
      night[r.t] += [3, 2, 1, 0][place] ?? 0;
    });
    commit({ ...cur, night });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endKey]);

  const intro = view.intro ? byId(view.intro) : null;
  const stageKey = g && s ? `${view.game}:${s.phase}:${s.round ?? s.i ?? s.turn ?? s.idx ?? ""}` : intro ? "intro" : "lobby";

  return (
    <>
      <header className="topbar">
        <div className="logo">PARTY<span>NIGHT</span></div>
        <div className="marquee">
          <small>JOIN AT<br />{site || "…"}</small>
          <b>{code}</b>
        </div>
        <div className="avatars">
          {view.players.map((p) => <Avatar key={p.id} name={p.name} photo={faces[p.id]} done={s?.done.includes(p.id)} ring={view.teams ? TEAM_COLORS[view.teams.of[p.id]] : undefined} />)}
          {view.players.length === 0 && <span className="muted">Waiting for players…</span>}
        </div>
      </header>

      <PlayerPhotos.Provider value={faces}>
      <TeamPhotos.Provider value={photos}>
      <div className="stage" key={stageKey}>
        {loading && (
          <div className="big"><span className="spin">🎲</span> MC Chaos is cooking…</div>
        )}

        {!g && !intro && !loading && (
          <>
            <div className="big">Pick your poison</div>
            <div className="row">
              <input value={theme} maxLength={40} placeholder="Theme (optional): football, uni, exes…" onChange={(e) => setTheme(e.target.value)} />
              <span className={"toggle" + (useAI ? " on" : "")} onClick={() => setUseAI(!useAI)}>🤖 AI {useAI ? "ON" : "OFF"}</span>
              <span className={"toggle" + (voice ? " on" : "")} onClick={() => { setVoice(!voice); if (!voice) speak("MC Chaos in the building."); }}>🔊 Host voice {voice ? "ON" : "OFF"}</span>
            </div>
            <div className="card" style={{ maxWidth: 1000 }}>
              <div className="row" style={{ margin: 0 }}>
                <b style={{ fontFamily: "var(--display)", fontWeight: 400 }}>👥 Teams</b>
                {[0, 2, 3, 4].map((n) => (
                  <span key={n} className={"toggle" + ((view.teams?.names.length ?? 0) === n ? " on" : "")} onClick={() => makeTeams(n)}>
                    {n ? `${n} teams` : "Off"}
                  </span>
                ))}
                {view.teams && (
                  <button className="alt" style={{ padding: "10px 16px", fontSize: ".9rem" }} onClick={shuffleTeams}>🔀 Shuffle for us</button>
                )}
              </div>
              {view.teams && (
                <>
                  <div className="teamgrid">
                    {view.teams.names.map((name, t) => (
                      <div key={t} className="team" style={{ "--c": TEAM_COLORS[t] } as CSSProperties}>
                        {photos[t] ? (
                          <img src={photos[t]} alt="" style={{ width: "100%", aspectRatio: "16 / 10", objectFit: "cover", borderRadius: 12, marginBottom: 8 }} />
                        ) : (
                          <div style={{ aspectRatio: "16 / 10", borderRadius: 12, marginBottom: 8, display: "grid", placeItems: "center", background: "#ffffff0a", border: "2px dashed #ffffff22", fontSize: ".85rem", opacity: 0.7 }}>📸 No team photo yet</div>
                        )}
                        <div className="tname">{name}</div>
                        <div className="tnight">{view.night[t] ?? 0} pts tonight</div>
                        <div className="row">
                          {view.players.filter((p) => view.teams!.of[p.id] === t).map((p) => (
                            <span key={p.id} style={{ cursor: "pointer" }} onClick={() => moveTeam(p.id)}><Avatar name={p.name} photo={faces[p.id]} /></span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {view.players.some((p) => view.teams!.of[p.id] === undefined) && (
                    <div className="row">
                      <span className="muted">Still choosing:</span>
                      {view.players.filter((p) => view.teams!.of[p.id] === undefined).map((p) => (
                        <span key={p.id} style={{ cursor: "pointer" }} onClick={() => moveTeam(p.id)}><Avatar name={p.name} photo={faces[p.id]} /></span>
                      ))}
                    </div>
                  )}
                  <p className="muted" style={{ fontSize: ".85rem" }}>Pick your team, rename it and add a team photo on your phone. Host can tap a player to move them. Each team game awards 3 / 2 / 1 points to tonight&apos;s standings.</p>
                </>
              )}
            </div>
            <div className="games">
              {GAMES.map((x, i) => (
                <button key={x.id} className="gamecard" style={{ "--h": (i * 47 + 300) % 360, "--i": i } as CSSProperties} onClick={() => commit({ ...ref.current, intro: x.id })}>
                  <span className="em">{x.emoji}</span>
                  <b>{x.title}</b>
                  <small>{x.blurb}</small>
                  <span className="pp">{x.min}+ players · {x.solo ? "solo" : "👥 teams"} · ▶ how to play</span>
                </button>
              ))}
            </div>
          </>
        )}

        {intro && !loading && (
          <>
            <div className="big">{intro.emoji} {intro.title}</div>
            {view.teams && intro.solo && <p className="mid muted">Solo game: it&apos;s every player for themselves this time.</p>}
            {view.teams && !intro.solo && <p className="mid muted">Team game: points go to your team.</p>}
            <Tutorial steps={HOWTO[intro.id] ?? [{ icon: intro.emoji, text: intro.blurb }]} voice={voice} />
            <div className="row">
              <button className="ghost" style={{ marginTop: 0 }} onClick={() => commit({ ...ref.current, intro: null })}>◀ Back</button>
              <button disabled={view.players.length < intro.min} onClick={() => startGame(intro.id)}>
                {view.players.length < intro.min ? `Need ${intro.min}+ players` : "Let's go 🔥"}
              </button>
            </div>
          </>
        )}

        {g && s && (
          <>
            <g.Host s={s} now={now} dispatch={(t, v) => apply("host", t, v)} />
            {roastText && <HostBubble text={roastText} />}
            <button className="ghost" onClick={menu}>☰ Back to menu</button>
          </>
        )}
      </div>
      </TeamPhotos.Provider>
      </PlayerPhotos.Provider>
      {s?.phase === "end" && <Confetti />}
    </>
  );
}
