// Verified against the public SoundCloud widgets, 2026-12-29.
// These are display-title fallbacks only; SoundCloud IDs and playback indices
// remain the source of truth. Never apply a snapshot to a different playlist.
const snapshots:Record<string,{path:string,titles:string[]}>={
 album:{path:'/i-was-novelty/sets/2025-the-album',titles:['55 Project 2025','86 Flat Earth','49 Dance','78 The sum of you','42 The Accident','84 Poets','80 The Object','73 The Wolf','43 Marketing','90 Disbelief']},
 demos:{path:'/i-was-novelty/sets/demos-2026',titles:['24 - Demo','36 Complex - Demo','41 Appreciation - Demo','64 Consciousness - Demo','66 - Demo','72 Got to go - Demo','75 The things we haven’t got - Demo','79 Soldier - Demo','81 Aftermath - Demo','82 - Demo','85 Hush - Demo','89 Triggered Bigots - Demo','91 Solace - Demo','92 Informatic - Demo','93 Spirit Machine - Demo','94 Dead internet - Demo','96 Endlessly - Demo','97 Stolen Factoids - Demo','98 Goodbye cruel web - Demo','03 Nerve','04 What’s left','05 Fiber','07 At rainbows end','34 Stay away','11 Got no one to be','59 Theatre','74','14 Sorrow','08 1133 Chasing ghosts','76 Leap demo']},
 singles:{path:'/i-was-novelty/sets/singles',titles:['70 Economy','43 Marketing','84 Poets']},
};
import type {Video} from './videos';
import type {AudioTrack} from './audio';
export type Track={id:string,title:string,ms:number,index:number,source:string,video?:Video;audio?:AudioTrack;section?:string};
export type Playlist={id:string,title:string,url:string};
type Sound={id?:string|number;urn?:string;title?:string;duration?:number;track?:{title?:string;duration?:number}};
export const soundTitle=(s:Sound|undefined):string=>[s?.title,s?.track?.title].find(t=>typeof t==='string'&&t.trim()&&!/^Track\s+\d+$/i.test(t.trim()))?.trim()||'';
function snapshotFor(p:Playlist,sounds:Sound[]):string[]|undefined{
 const snap=snapshots[p.id];if(!snap||snap.titles.length!==sounds.length)return;
 try{const u=new URL(p.url);if(u.hostname!=='soundcloud.com'||u.pathname.replace(/\/$/,'')!==snap.path)return;}catch{return;}
 const anchors=sounds.map(soundTitle);
 // If SoundCloud reports any changed title or order, trust the live data
 // and wait for hydration instead of guessing the missing titles.
 if(!anchors.some(Boolean)||anchors.some((t,i)=>t&&t!==snap.titles[i]))return;
 return snap.titles;
}
export function readTracks(p:Playlist,sounds:Sound[],previous:Track[]=[]):Track[]{
 const snapshot=snapshotFor(p,sounds);
 return sounds.map((s,i)=>{
  const rawId=String(s?.id||s?.urn||p.id+'-'+i).replace(/[^a-zA-Z0-9:_-]/g,'-');
  const old=previous.find(t=>t.id===rawId);
  return {id:rawId,title:soundTitle(s)||snapshot?.[i]||(old&&!/^Track\s+\d+$/i.test(old.title)?old.title:'Track '+(i+1)),ms:Number(s?.duration||s?.track?.duration)||old?.ms||0,index:i,source:p.id};
 });
}
export function refreshTrack(tracks:Track[],index:number,sound:Sound):Track[]{
 const title=soundTitle(sound);const ms=Number(sound?.duration||sound?.track?.duration)||0;
 return tracks.map(t=>t.index===index?{...t,title:title||t.title,ms:ms||t.ms}:t);
}
