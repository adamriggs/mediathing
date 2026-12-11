/** BridgeThing brightness is persistent, unlike Nocturne's transient sleep RPC. */
export type Brightness = { mode: "auto" | "manual"; level: number };
type Hardware = {
  stateGet(): Promise<{ok:true; response:{state:{brightness:Brightness}}} | {ok:false}>;
  displaySetMode(value:{mode:Brightness["mode"]}): Promise<void>;
  displaySetLevel(value:{level:number}): Promise<void>;
};
type Store = {getItem(key:string):string|null;setItem(key:string,value:string):void;removeItem(key:string):void};
export const RECOVERY_KEY = "mediathing.bridgeBacklight.restore.v1";
// Deliberately nonzero for the first hardware trial: persistent black would
// make a launcher/reboot recovery difficult. Firmware dim-to-zero is separate.
export const SLEEP_LEVEL = 0.03;
const close = (a:number,b:number) => Math.abs(a-b)<0.001;
function valid(value:unknown): value is Brightness {
  if (!value || typeof value !== "object") return false;
  const b=value as Brightness;
  return (b.mode === "auto" || b.mode === "manual") && Number.isFinite(b.level) && b.level>=0 && b.level<=1;
}
export function createBridgeBacklight(hardware:Hardware, storage:Store) {
  async function read():Promise<Brightness> {
    const result=await hardware.stateGet();
    if (!result.ok || !valid(result.response.state.brightness)) throw Error("BridgeThing brightness unavailable");
    const {mode,level}=result.response.state.brightness;
    return {mode,level};
  }
  function saved():Brightness|null {
    const raw=storage.getItem(RECOVERY_KEY);
    if (!raw) return null;
    const value:unknown=JSON.parse(raw);
    if (!valid(value)) throw Error("Invalid saved brightness recovery state");
    return value;
  }
  async function confirm(expected:Brightness):Promise<Brightness> {
    const current=await read();
    if (current.mode!==expected.mode || !close(current.level,expected.level)) throw Error("BridgeThing brightness not confirmed");
    return current;
  }
  async function wake():Promise<Brightness> {
    const previous=saved();
    if (!previous) return read();
    // Restore saved manual level even in auto mode so the firmware's manual
    // preference is unchanged. Never remove the recovery record on failure.
    const current=await read();
    if (current.mode!==previous.mode || !close(current.level,previous.level)) {
      if (current.mode!=="manual") await hardware.displaySetMode({mode:"manual"});
      await hardware.displaySetLevel({level:previous.level});
      if (previous.mode==="auto") await hardware.displaySetMode({mode:"auto"});
    }
    const restored=await confirm(previous);
    storage.removeItem(RECOVERY_KEY);
    return restored;
  }
  async function sleep():Promise<Brightness> {
    // Do not overwrite the original state when recovering a previous sleep.
    const current=await read();
    if (!saved()) storage.setItem(RECOVERY_KEY, JSON.stringify(current));
    // Do not increase a user's already-low manual brightness.
    const level=current.mode==="manual" ? Math.min(current.level,SLEEP_LEVEL) : SLEEP_LEVEL;
    try {
      if (current.mode!=="manual") await hardware.displaySetMode({mode:"manual"});
      await hardware.displaySetLevel({level});
      return await confirm({mode:"manual",level});
    } catch(error) {
      try { await wake(); } catch { /* preserve recovery record */ }
      throw error;
    }
  }
  return {read,wake,sleep,hasRecovery:()=>storage.getItem(RECOVERY_KEY)!==null};
}
