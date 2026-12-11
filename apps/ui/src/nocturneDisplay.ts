/** Native Nocturne display RPCs. Do not probe the desktop's localhost. */
export type DisplayState = { auto: boolean; brightness: number; sleeping: boolean };
export function isNocturneLocation(location: Pick<Location, "hostname" | "port">): boolean {
  return location.hostname === "127.0.0.1" && location.port === "15173";
}
export function displayRequest(action: "get" | "sleep" | "wake"): Promise<DisplayState> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket("ws://127.0.0.1:5000");
    const id = `mediathing-display-${Date.now()}-${Math.random()}`;
    let done = false;
    const timer = window.setTimeout(() => finish(new Error(`Display ${action} timed out`)), 3000);
    function finish(error?: Error, value?: DisplayState) {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      socket.close();
      if (error) reject(error);
      else resolve(value!);
    }
    socket.onopen = () => {
      socket.send(JSON.stringify({type: "request", id, method: `device.display.${action}`, params: null}));
    };
    socket.onerror = () => finish(new Error("Nocturne display service unavailable"));
    socket.onclose = () => finish(new Error("Nocturne display service disconnected"));
    socket.onmessage = event => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.id !== id) return;
        if (msg.type === "error") { finish(new Error(String(msg.error))); return; }
        const value = msg.result;
        if (msg.type !== "response" || typeof value?.sleeping !== "boolean" || typeof value.auto !== "boolean" || typeof value.brightness !== "number") {
          finish(new Error("Invalid Nocturne display response")); return;
        }
        if (action !== "get" && value.sleeping !== (action === "sleep")) {
          finish(new Error(`Nocturne did not confirm ${action}`)); return;
        }
        finish(undefined, value);
      } catch (error) { finish(error instanceof Error ? error : new Error(String(error))); }
    };
  });
}
