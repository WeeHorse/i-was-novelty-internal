import {env} from 'cloudflare:workers';
import {validBoard} from '../../../lib/board';
import {initialVideo,parseVideoLink,type VideoLink} from '../../../lib/videos';
export const dynamic = 'force-dynamic';
const encoder = new TextEncoder();
const json = (body: unknown,status=200,extra: Record<string,string>={}) => Response.json(body,{status,headers:{'cache-control':'no-store',...extra}});
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,'0')).join('');
async function sign(value:string) {
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.BAND_PASSWORD!),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',key,encoder.encode(value)));
}
function safeEqual(a:string,b:string) {
 if(a.length!==b.length)return false;
 let delta=0; for(let i=0;i<a.length;i++)delta|=a.charCodeAt(i)^b.charCodeAt(i); return delta===0;
}
async function member(req:Request) {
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
async function videoTitle(link:VideoLink):Promise<string>{
 if(link.provider==='youtube'){
  try{
   const res=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(link.url),{signal:AbortSignal.timeout(2500)});
   if(res.ok){const data=await res.json() as {title?:unknown};if(typeof data.title==='string'&&data.title.trim())return data.title.trim().slice(0,200);}
  }catch{}
 }
 return (link.provider==='youtube'?'YouTube video':'Instagram video')+' · '+link.id.split(':')[1];
}
async function seedInitialVideo(){
 const db=env.DB!;
 const existing=await db.prepare('select id from videos where id=?').bind(initialVideo.id).first();
 if(!existing){
  const title=await videoTitle(initialVideo);
  await db.prepare('insert into videos(id,provider,url,title,created) values(?,?,?,?,?) on conflict(id) do nothing').bind(initialVideo.id,initialVideo.provider,initialVideo.url,title,0).run();
 }
}
async function snapshot(m:{name:string,key:string}){
 const db=env.DB!;
 await seedInitialVideo();
 const [stars,comments,placements,shortlist,board,videos]=await db.batch([
  db.prepare('select track,name,member,created from stars order by created'),
  db.prepare('select id,track,name,member,body,created from comments order by created'),
  db.prepare('select track,panel from placements'),
  db.prepare("select tracks from shortlist where id='shared'"),
  db.prepare("select layout,revision from board_layout where id='shared'"),
  db.prepare("select id,provider,url,title from videos order by created,id")
 ]);
 const layoutRow=board.results[0] as {layout:string,revision:number}|undefined;
 return {name:m.name,member:m.key,board:layoutRow?JSON.parse(layoutRow.layout):null,boardRevision:layoutRow?.revision??0,playlists:[
   {id:'album',title:'2025',url:'https://soundcloud.com/i-was-novelty/sets/2025-the-album'},
   {id:'demos',title:'Demos 2026',url:env.DEMOS_PLAYLIST},
   {id:'singles',title:'Singles',url:'https://soundcloud.com/i-was-novelty/sets/singles'}
 ],videos:videos.results,stars:stars.results,comments:comments.results,placements:placements.results,shortlist:JSON.parse(String((shortlist.results[0] as {tracks?:string}|undefined)?.tracks ?? '[]')),curator:m.key==='ben'};
}
export async function GET(req:Request) {
 const m=await member(req);if(!m)return json({error:'Enter your name and band password.'},401);
 return json(await snapshot(m));
}
export async function POST(req:Request) {
 if(!env.BAND_PASSWORD||!env.DB||!env.DEMOS_PLAYLIST)return json({error:'Room is not configured.'},503);
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return json({error:'Invalid origin.'},403);
 let body: Record<string, any>;try{body=await req.json() as Record<string,any>;if(!body||typeof body!=='object')throw Error('Invalid')}catch{return json({error:'Invalid request.'},400)}
 if(body.action==='login'){
  const name=typeof body.name==='string'?body.name.trim().replace(/\s+/g,' '):'';
  if(!name||name.length>60)return json({error:'Please enter your name (max. 60 characters).'},400);
  const pass=typeof body.password==='string'?body.password:'';
  if(!safeEqual(await sign(pass),await sign(env.BAND_PASSWORD)))return json({error:'Incorrect band password.'},401);
  const payload=encodeURIComponent(JSON.stringify({name,exp:Date.now()+30*86400000}));
  return json({ok:true},200,{'set-cookie':'room_session='+payload+'.'+await sign(payload)+'; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict'});
 }
 if(body.action==='logout')return json({ok:true},200,{'set-cookie':'room_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict'});
 const m=await member(req);if(!m)return json({error:'Please enter the room again.'},401);
 if(body.action==='addVideo'||body.action==='renameVideo'){
  if(m.key!=='ben')return json({error:'Only Ben can manage videos.'},403);
  const title=typeof body.title==='string'?body.title.trim():'';
  if(title.length>200)return json({error:'Use a title of up to 200 characters.'},400);
  if(body.action==='addVideo'){
   const video=parseVideoLink(body.url);
   if(!video)return json({error:'Enter a valid YouTube or Instagram video URL.'},400);
   const count=await env.DB.prepare('select count(*) as count from videos').first<{count:number}>();
   if((count?.count??0)>=120)return json({error:'The video list is full.'},400);
   const result=await env.DB.prepare('insert into videos(id,provider,url,title,created) values(?,?,?,?,?) on conflict(id) do nothing').bind(video.id,video.provider,video.url,title||await videoTitle(video),Date.now()).run();
   if(result.meta.changes!==1)return json({error:'This video is already in the room.'},409);
  }else{
   if(!title)return json({error:'Enter a title.'},400);
   const result=await env.DB.prepare('update videos set title=? where id=?').bind(title,String(body.track)).run();
   if(result.meta.changes!==1)return json({error:'Video not found.'},404);
  }
  return json(await snapshot(m));
 }
 if(body.action==='board'){
  if(m.key!=='ben')return json({error:'Only Ben can edit the board.'},403);
  const layout=body.layout,revision=body.revision;
  if(!validBoard(layout)||!Number.isSafeInteger(revision)||revision<0)return json({error:'Invalid board. Tracks must be unique and the shortlist can contain at most 10.'},400);
  const serialized=JSON.stringify(layout);
  const update=revision===0
    ?await env.DB.prepare("insert into board_layout (id,layout,revision) values ('shared',?,1) on conflict(id) do nothing").bind(serialized).run()
    :await env.DB.prepare("update board_layout set layout=?,revision=revision+1 where id='shared' and revision=?").bind(serialized,revision).run();
  if(update.meta.changes!==1)return json({error:'The board changed in another session. Refresh and try again.'},409);
  return json(await snapshot(m));
 }
 if(body.action==='shortlist'||body.action==='place')return json({error:'Refresh to use the new board controls.'},409);
 const track=typeof body.track==='string'?body.track:'';
 if(!/^[a-zA-Z0-9:_-]{1,120}$/.test(track))return json({error:'Invalid track.'},400);
 const db=env.DB;
 if(body.action==='star'){
  if(body.on===true)await db.prepare('insert into stars (track,member,name,created) values (?, ?, ?, ?) on conflict(track,member) do nothing').bind(track,m.key,m.name,Date.now()).run();
  else if(body.on===false)await db.prepare('delete from stars where track=? and member=?').bind(track,m.key).run();
  else return json({error:'Invalid star.'},400);
 }else if(body.action==='comment'){
  const comment=typeof body.body==='string'?body.body.trim():'';
  if(!comment||comment.length>2000)return json({error:'Write a comment of up to 2,000 characters.'},400);
  await db.prepare('insert into comments (id,track,member,name,body,created) values (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(),track,m.key,m.name,comment,Date.now()).run();
 }else if(body.action==='deleteComment'){
  await db.prepare('delete from comments where id=? and track=? and member=?').bind(String(body.id),track,m.key).run();
 }else return json({error:'Unknown action.'},400);
 return json(await snapshot(m));
}
