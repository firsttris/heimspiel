// Die Logos der Streaming-Seiten: im Steam-Menü und beim Start.
import type { ReactNode } from "react";
import { FaYoutube } from "react-icons/fa";
import { SiNetflix } from "react-icons/si";

import { NETFLIX, PRIME, YOUTUBE } from "./steam";

export type Brand = "youtube" | "netflix" | "prime";
export const BRANDS: Record<Brand, { color: string; logo: ReactNode }> = {
  youtube: { color: "#ff0033", logo: <FaYoutube /> },
  netflix: { color: "#e50914", logo: <SiNetflix /> },
  prime: { color: "#1a98ff", logo: <b>prime video</b> },
};
export const brandOf = (name: string): Brand | undefined => (YOUTUBE.test(name) ? "youtube" : NETFLIX.test(name) ? "netflix" : PRIME.test(name) ? "prime" : undefined);
