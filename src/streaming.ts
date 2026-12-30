// Streaming-Dienste (YouTube via VacuumTube, sonst Kiosk-Browser) als Direktstart-Kacheln.
import { callable } from "@decky/api";
import { useEffect, useState } from "react";

import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import { type Job, startJob } from "./start";
import type { App, Sort } from "./steam";

export interface StreamingService {
  id: string;
  name: string;
  color: string;
  note: string;
  runner: string;
  native: boolean;
  ready: boolean;
  last: number;
}

export interface StreamingConfig {
  services: string[];
  available: { id: string; name: string; note: string }[];
}

const api = {
  list: callable<[], { result?: { services: StreamingService[]; browser: string | null }; error?: string }>("streaming_list"),
  launch: callable<[id: string], Job>("streaming_launch"),
  setup: callable<[services: string[] | null], { result?: StreamingConfig; error?: string }>("streaming_setup"),
};

let services: StreamingService[] = [];
let error: string | undefined;
let waiting = true;
let loading = false;
let version = 0;
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export function useStreaming() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { version, count: services.length, error, waiting: waiting && !services.length };
}

export async function loadStreaming() {
  if (loading) return;
  loading = true;
  try {
    const { result, error: problem } = await api.list();
    error = problem;
    if (result) services = result.services;
    waiting = false;
    changed();
  } catch (e) {
    console.error("[heimspiel] Streaming", e);
    waiting = false;
    changed();
  } finally {
    loading = false;
  }
}

export async function setupStreaming(ids: string[] | null): Promise<StreamingConfig> {
  const { result, error: problem } = await api.setup(ids);
  if (!result) throw new Error(problem);
  if (ids !== null) void loadStreaming();
  return result;
}

export async function openStreaming(svc: { id: string; name: string }) {
  await startJob("streaming", `streaming:${svc.id}`, svc.name, () => api.launch(svc.id));
}

const EMPTY: Info = { text: "", about: [], tags: [], developer: "", publisher: "", release: "", languages: "", shots: [], trailers: [], features: [], notes: [], devices: [], minimum: [], recommended: [] };

function streamingApp(svc: StreamingService, mixed = false): App {
  const open = () => void openStreaming(svc);
  const mode = svc.native ? `${svc.runner} (nativ)` : svc.ready ? `${svc.runner} (Kiosk)` : "Kein Browser installiert";
  const own: Own = {
    covers: [],
    heroes: [],
    logos: [],
    status: `${svc.note}  ·  ${mode}`,
    action: "Öffnen",
    badge: mixed ? "Streaming" : svc.runner,
    color: svc.color,
    direct: true,
    note: mode,
    info: async () => ({ ...EMPTY, text: `${svc.name}\n\n${svc.note} — startet über ${mode}.`, tags: [svc.runner, svc.native ? "Nativ" : "Kiosk-Browser"] }),
    open,
    play: open,
  };
  const app = pseudo(`streaming:${svc.id}`, svc.name, own);
  app.rt_last_time_played = svc.last;
  return app;
}

const byName = (a: StreamingService, b: StreamingService) => a.name.localeCompare(b.name, "de", { sensitivity: "base" });

export function streamingApps(sort: Sort): App[] {
  const ordered = sort === "name" ? [...services].sort(byName) : [...services];
  return ordered.map((s) => streamingApp(s));
}

export const searchableStreaming = (): App[] => services.map((s) => streamingApp(s, true));
