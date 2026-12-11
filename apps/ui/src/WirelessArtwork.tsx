import {useEffect, useState} from "react";
import {gatewayFetch} from "./gatewayTransport";

const MAX_CACHE = 24;
const cache = new Map<string, {blob: Blob; expires: number}>();
const pending = new Map<string, Promise<Blob>>();
let queue: Promise<unknown> = Promise.resolve();

function artwork(path: string): Promise<Blob> {
  const cached = cache.get(path);
  if (cached && cached.expires > Date.now()) {
    cache.delete(path); cache.set(path, cached);
    return Promise.resolve(cached.blob);
  }
  cache.delete(path);
  const existing = pending.get(path);
  if (existing) return existing;
  // At most one artwork transfer at a time; remote commands do not wait on this queue.
  const job = queue.then(async () => {
    const response = await gatewayFetch(path);
    if (!response.ok) throw new Error(`Artwork HTTP ${response.status}`);
    const blob = await response.blob();
    if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || blob.size === 0 || blob.size > 192*1024) throw new Error("Invalid artwork response");
    cache.set(path, {blob, expires: Date.now() + 300_000});
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
    return blob;
  }).finally(() => pending.delete(path));
  pending.set(path, job);
  queue = job.catch(() => {});
  return job;
}
export function WirelessArtwork({path, placeholder}: {path: string; placeholder?: string}) {
  const [source, setSource] = useState<{path: string; url: string} | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    void artwork(path).then(blob => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setSource({path, url: objectUrl});
    }).catch(() => {if (active) setSource(null);});
    return () => {active = false; if (objectUrl) URL.revokeObjectURL(objectUrl);};
  }, [path]);
  if (source?.path === path) return <img src={source.url} alt="" decoding="async" onError={() => setSource(null)} />;
  return placeholder ? <div className="art-placeholder"><span>{placeholder}</span></div> : null;
}
