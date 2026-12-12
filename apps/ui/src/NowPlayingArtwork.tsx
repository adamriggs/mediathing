import {useEffect,useState} from "react";
import {gatewayFetch} from "./gatewayTransport";

export function NowPlayingArtwork({host,id}:{host:string;id:string}) {
  const path=`/api/companion/artwork?host=${encodeURIComponent(host)}&id=${encodeURIComponent(id)}`;
  const [source,setSource]=useState<{path:string;url:string}|null>(null);

  useEffect(()=>{
    let live=true, url:string|undefined, timer:number|undefined;
    async function load() {
      try {
        const r=await gatewayFetch(path);
        if(!r.ok) throw Error("Artwork unavailable");
        const blob=await r.blob();
        if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||blob.size===0||blob.size>192*1024) throw Error("Invalid artwork");
        if(live){url=URL.createObjectURL(blob);setSource({path,url});}
      } catch {if(live) timer=window.setTimeout(()=>void load(),15000);}
    }
    void load();
    return ()=>{live=false;if(timer!==undefined)window.clearTimeout(timer);if(url)URL.revokeObjectURL(url);};
  },[path]);
  return source?.path===path ? <img className="now-playing-artwork" src={source.url} alt="" decoding="async" onError={()=>setSource(null)}/> : null;
}
