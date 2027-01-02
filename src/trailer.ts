// Spielt Steams Trailer (DASH mit AV1 und AAC) stückweise in ein <video>.
interface Track {
  type: string;
  height: number;
  init: string;
  segments: string[];
}
interface Manifest {
  duration: number;
  length: number;
  tracks: Track[];
}

const AHEAD_S = 20;

function parseManifest(xml: string, url: string, maxHeight: number): Manifest {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const [, h, m, s] = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(doc.documentElement.getAttribute("mediaPresentationDuration") ?? "") ?? [];
  const duration = Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
  let length = 0;
  const read = (kind: string): Track[] =>
    [...doc.querySelectorAll(`AdaptationSet[contentType="${kind}"] > Representation`)].map((r) => {
      const t = r.querySelector("SegmentTemplate")!;
      const at = (name: string) => t.getAttribute(name) ?? "";
      length = Number(at("duration")) / Number(at("timescale") || 1);
      const address = (template: string, n = 0) =>
        new URL(
          template.replace(/\$RepresentationID\$/g, r.id).replace(/\$Number(?:%0(\d+)d)?\$/g, (_, w) => String(n).padStart(Number(w ?? 1), "0")),
          url,
        ).href;
      return {
        type: `${r.getAttribute("mimeType")}; codecs="${r.getAttribute("codecs")}"`,
        height: Number(r.getAttribute("height") ?? 0),
        init: address(at("initialization")),
        segments: Array.from({ length: Math.ceil(duration / length - 0.001) }, (_, i) => address(at("media"), Number(at("startNumber") || 1) + i)),
      };
    });
  const videos = read("video").sort((a, b) => b.height - a.height);
  const video = videos.find((v) => v.height <= maxHeight) ?? videos[videos.length - 1];
  if (!video || !(duration > 0) || !(length > 0)) throw new Error("Trailer ohne Bild");
  return { duration, length, tracks: [video, ...read("audio").slice(0, 1)] };
}

async function load(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

/** Lädt und spielt, bis `signal` abbricht. */
export async function playTrailer(video: HTMLVideoElement, url: string, signal: AbortSignal) {
  // Das Fenster, in dem das Video steht, ist nicht das, in dem dieser Code läuft.
  const win = video.ownerDocument.defaultView as any;
  const manifest = parseManifest(await (await load(url, signal)).text(), url, Math.max(720, win.innerHeight * win.devicePixelRatio));
  const source: MediaSource = new win.MediaSource();
  const address: string = win.URL.createObjectURL(source);
  signal.addEventListener(
    "abort",
    () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
      win.URL.revokeObjectURL(address);
    },
    { once: true },
  );
  const opened = new Promise((r) => source.addEventListener("sourceopen", r, { once: true }));
  video.src = address;
  await opened;
  if (signal.aborted) return;
  source.duration = manifest.duration;

  const buffers = manifest.tracks.map((t) => source.addSourceBuffer(t.type));
  const next = manifest.tracks.map(() => 0);
  const append = (i: number, data: ArrayBuffer) =>
    new Promise<void>((resolve, reject) => {
      buffers[i].addEventListener("updateend", () => resolve(), { once: true });
      buffers[i].addEventListener("error", () => reject(new Error("Trailer nicht abspielbar")), { once: true });
      buffers[i].appendBuffer(data);
    });
  await Promise.all(manifest.tracks.map(async (t, i) => append(i, await (await load(t.init, signal)).arrayBuffer())));

  const fill = async (i: number) => {
    const t = manifest.tracks[i];
    while (!signal.aborted && next[i] < t.segments.length) {
      if (next[i] * manifest.length > video.currentTime + AHEAD_S) {
        await new Promise((r) => window.setTimeout(r, 500));
        continue;
      }
      await append(i, await (await load(t.segments[next[i]], signal)).arrayBuffer());
      next[i] += 1;
    }
  };
  const filled = Promise.all(manifest.tracks.map((_, i) => fill(i)));
  filled.then(() => !signal.aborted && source.readyState === "open" && source.endOfStream()).catch(() => {});
  try {
    await video.play();
  } catch (e) {
    if (signal.aborted) return;
    video.muted = true;
    await video.play();
  }
  await filled;
}
