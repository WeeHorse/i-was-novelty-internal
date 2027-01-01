import {env} from 'cloudflare:workers';
const encoder = new TextEncoder();
export const json = (body: unknown,status=200,extra: Record<string,string>={}) => Response.json(body,{status,headers:{'cache-control':'no-store',...extra}});
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,'0')).join('');
export async function sign(value:string) {
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.BAND_PASSWORD!),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',key,encoder.encode(value)));
}
export function safeEqual(a:string,b:string) {
 if(a.length!==b.length)return false;
 let delta=0; for(let i=0;i<a.length;i++)delta|=a.charCodeAt(i)^b.charCodeAt(i); return delta===0;
}
export async function member(req:Request) {
 if(!env.BAND_PASSWORD)return null;
 const cookie=req.headers.get('cookie')?.match(/(?:^|;\s*)room_session=([^;]+)/)?.[1];
 if(!cookie)return null;
 const split=cookie.lastIndexOf('.');
 const payload=cookie.slice(0,split),signature=cookie.slice(split+1);
 if(!payload||!signature||!safeEqual(await sign(payload),signature))return null;
 try{
  const {name,exp}=JSON.parse(decodeURIComponent(payload));
  if(typeof name!=='string'||exp<Date.now())return null;
  return {name,key:name.trim().toLocaleLowerCase('en')};
 }catch{return null;}
}
