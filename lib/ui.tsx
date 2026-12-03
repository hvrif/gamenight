import type { Dispatch, S } from "./types";
import { useContext } from "react";
import { TEAM_COLORS, teamScores } from "./util";
import { PlayerPhotos, TeamPhotos } from "./teamctx";

export function Rank({ scores, s, title }: { scores: Record<string, number>; s: S; title?: string }) {
  const photos = useContext(TeamPhotos);
  const faces = useContext(PlayerPhotos);
  const rows = s.players.map((p) => ({ id: p.id, n: p.name, v: scores[p.id] ?? 0 })).sort((a, b) => b.v - a.v);
  if (s.teams) {
    const ts = teamScores(s, scores).sort((a, b) => b.avg - a.avg);
    return (
      <div className="card">
        {title && <p className="muted">{title}</p>}
        {ts.map((r, i) => (
          <div key={r.t} className="rank" style={{ borderLeft: `6px solid ${TEAM_COLORS[r.t]}` }}>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>{i === 0 && r.avg > 0 ? "🏆" : `${i + 1}.`}{photos[r.t] && <img src={photos[r.t]} alt="" style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", border: `3px solid ${TEAM_COLORS[r.t]}` }} />}{r.name} <small className="muted">({r.size})</small></span>
            <b>{r.avg}</b>
          </div>
        ))}
        {rows[0]?.v > 0 && <p className="muted">⭐ MVP: {rows[0].n} ({rows[0].v})</p>}
        {ts.some((x) => x.size !== ts[0].size) && <p className="muted" style={{ fontSize: ".85rem" }}>Uneven teams: score = average per player</p>}
      </div>
    );
  }
  return (
    <div className="card">
      {title && <p className="muted">{title}</p>}
      {rows.map((r, i) => (
        <div key={r.id} className="rank">
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>{i === 0 && r.v > 0 ? "🏆" : `${i + 1}.`}{faces[r.id] && <img src={faces[r.id]} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover" }} />}{r.n}</span>
          <b>{r.v}</b>
        </div>
      ))}
    </div>
  );
}

export const Big = ({ children }: { children: React.ReactNode }) => <div className="big">{children}</div>;

export function Progress({ s }: { s: S }) {
  return <p className="muted">{s.done.length}/{s.players.length} done</p>;
}

// Phone: tap another player's name. Locks after one vote.
export function PickPlayer({ s, me, send, type = "vote" }: { s: S; me: string; send: Dispatch; type?: string }) {
  const locked = s.done.includes(me);
  return (
    <>
      {s.players.filter((p) => p.id !== me).map((p) => (
        <button key={p.id} className="vote" disabled={locked} onClick={() => send(type, p.id)}>{p.name}</button>
      ))}
      {locked && <p className="muted">Locked in ✔ waiting for others…</p>}
    </>
  );
}
