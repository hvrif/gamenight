import { createContext } from "react";

// Team photos live only on the host screen (never broadcast to phones).
export const TeamPhotos = createContext<Record<number, string>>({});
// Player selfies, keyed by player id (host screen only).
export const PlayerPhotos = createContext<Record<string, string>>({});
