// A deliberately narrow LAN image proxy: no client-selected upstream URLs or arbitrary Plex API paths.
export const MAX_ARTWORK_BYTES = 192 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
export function isPlexArtworkPath(path: string): boolean {
  return /^\/library\/metadata\/\d{1,20}\/(?:thumb|art)(?:\/\d{1,20})?$(?![\s\S])/.test(path);
}
export async function fetchLanArtwork(baseUrl: string, token: string, path: string, request: typeof fetch = fetch) {
  if (!isPlexArtworkPath(path)) throw new Error("Unsupported Plex artwork path");
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/photo/:/transcode`);
  url.search = new URLSearchParams({url: path, width: "320", height: "180", minSize: "0", upscale: "0"}).toString();
  const upstream = await request(url, {
    headers: {"X-Plex-Token": token, Accept: "image/jpeg,image/png,image/webp"},
    redirect: "error", signal: AbortSignal.timeout(12000)
  });
  const contentType = upstream.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!upstream.ok || !upstream.body || !imageTypes.has(contentType) || Number(upstream.headers.get("content-length")) > MAX_ARTWORK_BYTES) {
    await upstream.body?.cancel().catch(() => {});
    throw new Error("Plex thumbnail unavailable or too large");
  }
  const reader = upstream.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_ARTWORK_BYTES) throw new Error("Plex thumbnail exceeds wireless size limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (!total) throw new Error("Empty Plex thumbnail");
  return {contentType, bytes: Buffer.concat(chunks, total)};
}
