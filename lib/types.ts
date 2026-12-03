import type { FC } from "react";

export type Player = { id: string; name: string };
export type Teams = { names: string[]; of: Record<string, number>; photo?: boolean[] };

// Game state. Everything except `hidden` and `priv` is broadcast to all phones.
// hidden = host-only secrets; priv = per-player secrets sent only to that phone.
export type S = {
  players: Player[];
  phase: string;
  done: string[]; // who has acted this phase (shown as green chips)
  deadline?: number;
  hidden?: any;
  priv?: Record<string, any>;
  [k: string]: any;
};

export type Dispatch = (type: string, v?: any) => void;

export type Game = {
  id: string;
  title: string;
  emoji: string;
  blurb: string;
  min: number;
  solo?: boolean; // ignores teams
  // optional async step (e.g. AI content) run before start(); result is passed as `extra`
  prepare?: (players: Player[], theme: string) => Promise<any | null>;
  start: (players: Player[], extra?: any, teams?: Teams | null) => S;
  // facts for an AI one-liner roast when the game is in a result phase
  recap?: (s: S) => { key: string; facts: string } | null;
  // async step the host runs once per key (e.g. AI judging); its result is applied as a host action
  effect?: (s: S) => { key: string; run: () => Promise<{ type: string; v?: any } | null> } | null;
  // who = player id, or "host". Return the same object to signal "no change".
  reduce: (s: S, who: string, type: string, v: any) => S;
  tick?: (s: S, now: number) => S;
  Host: FC<{ s: S; now: number; dispatch: Dispatch }>;
  Phone: FC<{ s: S; me: string; mine: any; send: Dispatch }>;
};
