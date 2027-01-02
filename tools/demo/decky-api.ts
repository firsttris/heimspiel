// Nachbau von @decky/api: Was sonst Python beantwortet, kommt hier aus den Demo-Daten (backend.ts).
import { backend, shopFetch } from "./backend";

export const callable =
  <A extends unknown[], R>(name: string) =>
  async (...args: A): Promise<R> => {
    const answer = backend[name];
    if (!answer) console.warn("[demo] unbekannter Aufruf", name);
    return structuredClone(await answer?.(...(args as any[]))) as R;
  };
export const definePlugin = <T>(plugin: () => T) => plugin;
export const toaster = { toast: (t: { title: string; body?: string }) => console.info("[demo]", t.title, t.body ?? "") };
export const fetchNoCors = (url: string) => shopFetch(url);
export const addEventListener = (_name: string, _listener: unknown) => undefined;
export const removeEventListener = (_name: string, _listener: unknown) => undefined;

export const patches = new Map<string, (props: any) => any>();
export const routes = new Map<string, () => any>();
export const routerHook = {
  addPatch: (path: string, patch: (props: any) => any) => void patches.set(path, patch),
  removePatch: (path: string) => void patches.delete(path),
  addRoute: (path: string, page: () => any) => void routes.set(path, page),
  removeRoute: (path: string) => void routes.delete(path),
};
