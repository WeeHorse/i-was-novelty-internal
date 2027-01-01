import {env} from 'cloudflare:workers';
import {member,json,sign,safeEqual} from '../../../lib/room-auth';
import {sections,type Section} from '../../../lib/board';
import {audioRange,looksLikeMp3,MAX_AUDIO_BYTES,MAX_AUDIO_TOTAL_BYTES} from '../../../lib/audio';
export const dynamic='force-dynamic';
const key=(id:string)=>'audio/'+id+'.mp3';
const validId=(id:string)=>/^audio:[0-9a-f-]{36}$/.test(id);
async function serve(req:Request,head=false){
 if(!await member(req))return json({error:'Enter the room first.'},401);
 if(!env.DB||!env.BUCKET)return json({error:'Audio storage is unavailable.'},503);
 const id=new URL(req.url).searchParams.get('id')||'';
 if(!validId(id))return json({error:'Track not found.'},404);
 const row=await env.DB.prepare('select bytes from audio_tracks where id=?').bind(id).first<{bytes:number}>();
 if(!row)return json({error:'Track not found.'},404);
 const range=audioRange(req.headers.get('range'),row.bytes);
 const headers=new Headers({'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
 if(range===null){headers.set('Content-Range','bytes */'+row.bytes);return new Response(null,{status:416,headers});}
 headers.set('Content-Length',String(range?.length??row.bytes));
 if(range)headers.set('Content-Range',`bytes ${range.offset}-${range.offset+range.length-1}/${row.bytes}`);
 if(head)return new Response(null,{status:range?206:200,headers});
 const object=await env.BUCKET.get(key(id),range?{range}:undefined);
 if(!object)return json({error:'Audio file not found.'},404);
 return new Response(object.body,{status:range?206:200,headers});
}
export async function GET(req:Request){return serve(req)}
export async function HEAD(req:Request){return serve(req,true)}
export async function POST(req:Request){
 const m=await member(req);
 if(!m)return json({error:'Enter the room first.'},401);
 if(m.key!=='ben')return json({error:'Only Ben can upload audio.'},403);
 if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Invalid origin.'},403);
 if(!env.DB||!env.BUCKET)return json({error:'Audio storage is unavailable.'},503);
 if(!env.UPLOAD_PASSWORD)return json({error:'Upload password is not configured.'},503);
 if(!safeEqual(await sign(req.headers.get('x-upload-password')||''),await sign(env.UPLOAD_PASSWORD)))return json({error:'Incorrect upload password.'},403);
 const url=new URL(req.url);
 const title=(url.searchParams.get('title')||'').trim();
 const section=(url.searchParams.get('section')||'purple') as Section;
 if(!title||title.length>200||!sections.includes(section)||section==='short')return json({error:'Enter a title and select a section (move into Shortlist afterwards).'},400);
 const length=Number(req.headers.get('content-length'));
 if(length>MAX_AUDIO_BYTES)return json({error:'MP3 files may be at most 25 MiB.'},413);
 if(!['audio/mpeg','audio/mp3','application/octet-stream'].includes((req.headers.get('content-type')||'').split(';')[0]))return json({error:'Upload an MP3 file.'},415);
 const total=await env.DB.prepare('select coalesce(sum(bytes),0) as bytes,count(*) as count from audio_tracks').first<{bytes:number;count:number}>();
 if((total?.count??0)>=120||(total?.bytes??0)+Math.max(0,length)>MAX_AUDIO_TOTAL_BYTES)return json({error:'Audio storage quota reached.'},413);
 if(!req.body)return json({error:'Select an MP3 file.'},400);
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_AUDIO_BYTES||(total?.bytes??0)+size>MAX_AUDIO_TOTAL_BYTES){await reader.cancel();return json({error:'Audio file or storage quota exceeded.'},413);}chunks.push(value);}}catch{return json({error:'Upload interrupted. Try again.'},400);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 if(!looksLikeMp3(bytes))return json({error:'This file does not look like an MP3.'},415);
 const id='audio:'+crypto.randomUUID();
 try{
  await env.BUCKET.put(key(id),bytes,{httpMetadata:{contentType:'audio/mpeg',cacheControl:'private, no-store'}});
  // Enforce the total limit atomically even if several uploads race.
  const result=await env.DB.prepare('insert into audio_tracks(id,title,bytes,section,created) select ?,?,?,?,? where (select coalesce(sum(bytes),0) from audio_tracks)+?<=? and (select count(*) from audio_tracks)<120').bind(id,title,size,section,Date.now(),size,MAX_AUDIO_TOTAL_BYTES).run();
  if(result.meta.changes!==1){await env.BUCKET.delete(key(id));return json({error:'Audio storage quota reached.'},413);}
 }catch{try{await env.BUCKET.delete(key(id))}catch{}return json({error:'Could not save audio. Try again.'},500);}
 return json({id,title,bytes:size,section},201);
}
