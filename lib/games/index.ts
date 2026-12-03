import type { Game } from "../types";
import { imposter } from "./imposter";
import { mostlikely } from "./mostlikely";
import { fake } from "./fake";
import { highlow } from "./highlow";
import { fivesec } from "./fivesec";
import { fillin } from "./fillin";
import { wyr } from "./wyr";
import { snitch } from "./snitch";
import { beat } from "./beat";
import { photo } from "./photo";
import { megamind } from "./megamind";
import { categories } from "./categories";
import { pictionary } from "./pictionary";
import { taboo } from "./taboo";
import { wavelength } from "./wavelength";
import { whoami } from "./whoami";
import { qgame } from "./qgame";
import { bomb } from "./bomb";
import { flags } from "./flags";
import { whoknows } from "./whoknows";
import { price } from "./price";
import { blindrank } from "./blindrank";

export const GAMES: Game[] = [
  imposter, wavelength, flags, whoknows, price, blindrank, whoami, bomb, qgame, pictionary, taboo, fivesec, beat, photo, megamind, categories,
  fillin, snitch, wyr, mostlikely, fake, highlow,
];
export const byId = (id: string) => GAMES.find((g) => g.id === id)!;
