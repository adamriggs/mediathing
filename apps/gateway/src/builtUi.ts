import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", svg: "image/svg+xml", png: "image/png",
  jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", ico: "image/x-icon",
  woff: "font/woff", woff2: "font/woff2"
};
export const defaultUiDirectory = fileURLToPath(new URL("../../ui/dist/", import.meta.url));

// Explicitly serve only Vite's generated index and flat assets, never arbitrary
// repository files or an API fallback. Resolve symlinks before reading.
export async function createBuiltUi(directory = defaultUiDirectory) {
  const root = await realpath(directory);
  async function safeFile(relative: string): Promise<string | undefined> {
    try {
      const file = await realpath(join(root, relative));
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) return;
      return file;
    } catch (error) {
      if (["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return;
      throw error;
    }
  }
  if (!(await safeFile("index.html"))) throw new Error("Built UI missing: run npm run build first.");
  return async (request: IncomingMessage, response: ServerResponse, url: URL): Promise<boolean> => {
    if (request.method !== "GET" && request.method !== "HEAD") return false;
    let relative: string;
    if (url.pathname === "/" || url.pathname === "/index.html") relative = "index.html";
    else if (/^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*\.[A-Za-z0-9]+$/.test(url.pathname)) relative = url.pathname.slice(1);
    else return false;
    const extension = relative.split(".").pop()!.toLowerCase();
    if (!Object.hasOwn(MIME, extension)) return false;
    const file = await safeFile(relative);
    if (!file) return false;
    const bytes = await readFile(file);
    response.writeHead(200, {
      "Content-Type": MIME[extension], "Content-Length": bytes.length,
      "Cache-Control": relative === "index.html" ? "no-store" : "private, max-age=3600",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(request.method === "HEAD" ? undefined : bytes);
    return true;
  };
}
