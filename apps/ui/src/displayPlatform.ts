import { displayRequest as nocturneRequest, isNocturneLocation, type DisplayState } from "./nocturneDisplay";
import { getBridgeClient, isBridgeThing } from "./gatewayTransport";
import { createBridgeBacklight, RECOVERY_KEY } from "./bridgeBacklight";
export const displayPlatform = isBridgeThing ? "BridgeThing" : isNocturneLocation(window.location) ? "Nocturne" : null;
export function hasPendingBridgeSleep():boolean {
  try { return isBridgeThing && localStorage.getItem(RECOVERY_KEY)!==null; }
  catch { return false; }
}
export async function displayRequest(action:"get"|"sleep"|"wake"):Promise<DisplayState> {
  if (!isBridgeThing) return nocturneRequest(action);
  const client=await getBridgeClient();
  const display=createBridgeBacklight(client.hardware,localStorage);
  const state=await (action==="get" ? display.read() : display[action]());
  return {auto:state.mode==="auto",brightness:state.level,sleeping:action==="sleep" || display.hasRecovery()};
}
