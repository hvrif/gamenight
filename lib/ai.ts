// Client helper: every call falls back to null so games use their built-in content.
export async function call(body: object): Promise<any | null> {
  try {
    const r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export const aiPrompts = async (game: string, theme: string, n: number): Promise<string[] | null> => {
  const d = await call({ task: "prompts", game, theme, n });
  return d?.items?.length >= Math.min(n, 3) ? d.items : null;
};
export const aiPairs = async (n: number, theme: string): Promise<[string, string][] | null> => {
  const d = await call({ task: "pairs", n, theme });
  return Array.isArray(d?.items) && d.items.length >= 3 ? d.items : null;
};
export const aiFakes = async (qs: { q: string; a: string }[]): Promise<string[][] | null> => {
  const d = await call({ task: "fakes", qs });
  return Array.isArray(d?.items) ? d.items : null;
};
export const aiList = async (task: string, theme: string, n: number): Promise<any[] | null> => {
  const d = await call({ task, theme, n });
  return Array.isArray(d?.items) && d.items.length >= 3 ? d.items : null;
};
export const aiJudge = async (category: string, letter: string, answers: string[]): Promise<boolean[] | null> => {
  const d = await call({ task: "judge", category, letter, answers });
  return Array.isArray(d?.items) && d.items.length === answers.length ? d.items.map(Boolean) : null;
};
export const aiPhoto = async (image: string, prompt: string): Promise<string | null> => (await call({ task: "photo", image, prompt }))?.text || null;
export const aiRoast = async (facts: string): Promise<string | null> => (await call({ task: "roast", facts }))?.text || null;
