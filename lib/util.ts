import type { S, Teams } from "./types";

export const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
export const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export const nameOf = (s: S, id: string) => s.players.find((p) => p.id === id)?.name ?? "?";
export const allIn = (ids: string[], done: string[]) => ids.length > 0 && ids.every((i) => done.includes(i));
export const add = (m: Record<string, number>, id: string, n: number) => ({ ...m, [id]: (m[id] ?? 0) + n });
export const tallyOf = (votes: Record<string, string>) => {
  const t: Record<string, number> = {};
  Object.values(votes).forEach((v) => (t[v] = (t[v] || 0) + 1));
  return t;
};
export const secsLeft = (deadline: number | undefined, now: number) =>
  deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;

export const TEAM_COLORS = ["#ff2e88", "#22d3ee", "#ffd84d", "#a3e635"];
export const teamOf = (s: S, id: string): number | undefined => s.teams?.of?.[id];
export const sameTeam = (s: S, a: string, b: string) => !!s.teams && teamOf(s, a) !== undefined && teamOf(s, a) === teamOf(s, b);
// order players so consecutive turns alternate between teams
export const interleave = (ids: string[], teams?: Teams | null): string[] => {
  if (!teams) return shuffle(ids);
  const groups = teams.names.map((_, t) => shuffle(ids.filter((id) => teams.of[id] === t)));
  const out: string[] = [];
  const max = Math.max(0, ...groups.map((g) => g.length));
  for (let i = 0; i < max; i++) for (const g of groups) if (g[i]) out.push(g[i]);
  return [...out, ...shuffle(ids.filter((id) => teams.of[id] === undefined))];
};
// team score = average per player, so uneven teams are fair
export const teamScores = (s: S, scores: Record<string, number> = s.totals ?? {}) =>
  (s.teams as Teams).names.map((name, t) => {
    const m = s.players.filter((p) => s.teams.of[p.id] === t);
    const sum = m.reduce((a, p) => a + (scores[p.id] ?? 0), 0);
    return { t, name, size: m.length, avg: m.length ? Math.round(sum / m.length) : 0 };
  });
