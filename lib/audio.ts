export const MAX_AUDIO_BYTES=25*1024*1024;
export const MAX_AUDIO_TOTAL_BYTES=500*1024*1024;
export type AudioTrack={id:string;title:string;bytes:number;section:string};
export function audioRange(header:string|null,size:number):{offset:number;length:number}|null|undefined{
 if(!header)return undefined;
 const match=/^bytes=(\d*)-(\d*)$/.exec(header.trim());
 if(!match||(!match[1]&&!match[2])||size<=0)return null;
 const a=match[1]?Number(match[1]):null,b=match[2]?Number(match[2]):null;
 if((a!==null&&!Number.isSafeInteger(a))||(b!==null&&!Number.isSafeInteger(b)))return null;
 if(a===null){if(!b)return null;const length=Math.min(size,b);return {offset:size-length,length};}
 if(a>=size||(b!==null&&b<a))return null;
 return {offset:a,length:Math.min(size-1,b??size-1)-a+1};
}
export function looksLikeMp3(bytes:Uint8Array):boolean{
 return bytes.length>=4&&((bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33)||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0));
}
export function audioUrl(id:string){return '/api/audio?id='+encodeURIComponent(id)}
