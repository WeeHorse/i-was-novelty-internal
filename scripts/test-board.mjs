import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare} from 'miniflare';

const helpers=await build({entryPoints:['lib/board.ts'],bundle:true,format:'esm',write:false});
const {normalizeBoard,moveTrack,validBoard,sectionOf}=await import('data:text/javascript;base64,'+Buffer.from(helpers.outputFiles[0].text).toString('base64'));
const catalog=[{id:'a',source:'album'},{id:'b',source:'album'},{id:'c',source:'demos'},{id:'d',source:'demos'}];
const legacy=normalizeBoard(catalog,null,['a'],[{track:'c',panel:'orange'}]);
assert.deepEqual(legacy,{short:['a'],album:['b'],blue:[],orange:['c','d']});
assert.equal(sectionOf(legacy,'a'),'short');
const moved=moveTrack(legacy,'a','blue');
assert.deepEqual(moved,{short:[],album:['b'],blue:['a'],orange:['c','d']});
const reordered=moveTrack(moved,'d','orange',0);
assert.deepEqual(reordered.orange,['d','c']);
assert.deepEqual(normalizeBoard([...catalog,{id:'e',source:'album'}],reordered).album,['b','e']);
assert.deepEqual(normalizeBoard(catalog.slice(1),reordered).blue,['a']);
assert.equal(moveTrack({...moved,short:Array.from({length:10},(_,i)=>'s'+i)},'a','short'),null);
assert.equal(validBoard({...moved,short:['a']}),false);
assert.equal(validBoard(reordered),true);
console.log('PASS: initial layout, old shortlist/placements, moving, ordering, new/unavailable tracks, unique membership and capacity');

const worker=await build({stdin:{contents:"import {GET,POST} from './app/api/room/route';export default {fetch:r=>r.method==='POST'?POST(r):GET(r)};",resolveDir:process.cwd()},bundle:true,write:false,platform:'neutral',format:'esm',external:['cloudflare:workers']});
const mf=new Miniflare({modules:true,script:worker.outputFiles[0].text,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{BAND_PASSWORD:'test-only-password',DEMOS_PLAYLIST:'https://example.test/demos'},d1Databases:{DB:'test-db'}});
try{
 const db=await mf.getD1Database('DB');
 for(const file of (await fs.readdir('drizzle')).filter(f=>f.endsWith('.sql')).sort())for(const stmt of (await fs.readFile('drizzle/'+file,'utf8')).split('--> statement-breakpoint'))if(stmt.trim())await db.prepare(stmt.trim()).run();
 await db.prepare("insert into shortlist(id,tracks) values ('shared','[\"a\"]')").run();
 await db.prepare("insert into placements(track,panel) values ('c','orange')").run();
 const base='http://room.test/api/room';
 async function call(body,cookie){
  const res=await mf.dispatchFetch(base,{method:body?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json','origin':'http://room.test'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 assert.equal((await call()).status,401);
 const ben=await call({action:'login',name:'Ben',password:'test-only-password'}), member=await call({action:'login',name:'Member',password:'test-only-password'});
 assert.equal(ben.status,200);assert.equal(member.status,200);
 const snapshot=await call(undefined,ben.cookie);assert.deepEqual(snapshot.data.shortlist,['a']);assert.equal(snapshot.data.board,null);
 assert.equal(snapshot.data.videos[0].id,'youtube:hELsyo1XXJs');
 const video={action:'addVideo',url:'https://youtu.be/ABCDEFGHIJK',title:'Test video'};
 assert.equal((await call(video,member.cookie)).status,403);
 assert.equal((await call({...video,url:'https://youtube.com.evil.example/watch?v=ABCDEFGHIJK'},ben.cookie)).status,400);
 assert.equal((await call(video,ben.cookie)).status,200);
 assert.equal((await call({...video,url:'https://www.youtube.com/watch?v=ABCDEFGHIJK'},ben.cookie)).status,409);
 assert.equal((await call({action:'renameVideo',track:'youtube:ABCDEFGHIJK',title:'Renamed'},ben.cookie)).status,200);
 assert.equal((await call({action:'addVideo',url:'https://www.instagram.com/reel/Abc_123/',title:'Reel'},ben.cookie)).status,200);
 const catalogWithVideo=[...catalog,{id:'youtube:ABCDEFGHIJK',source:'video'}];
 assert.deepEqual(normalizeBoard(catalogWithVideo,null).blue,normalizeBoard(catalog,null).blue);
 assert.equal(sectionOf(normalizeBoard(catalogWithVideo,null),'youtube:ABCDEFGHIJK'),'orange');
 assert.equal((await call({action:'star',track:'youtube:ABCDEFGHIJK',on:true},member.cookie)).status,200);
 assert.equal((await call({action:'star',track:'youtube:ABCDEFGHIJK',on:false},member.cookie)).status,200);
 const videos=(await call(undefined,member.cookie)).data.videos;
 assert.equal(videos.find(v=>v.id==='youtube:ABCDEFGHIJK').title,'Renamed');
 assert.equal(videos.find(v=>v.id==='instagram:Abc_123').provider,'instagram');
 console.log('PASS: seeded video, curator-only adding and renaming, deduplication, safe URL validation, shared visibility and star support');
 assert.equal((await call({action:'board',layout:moved,revision:0},member.cookie)).status,403);
 assert.equal((await call({action:'board',layout:{...moved,short:['a']},revision:0},ben.cookie)).status,400);
 assert.equal((await call({action:'board',layout:{...moved,short:Array.from({length:11},(_,i)=>'s'+i)},revision:0},ben.cookie)).status,400);
 assert.equal((await call({action:'star',track:'a',on:true},member.cookie)).data.stars.length,1);
 assert.equal((await call({action:'comment',track:'a',body:'test'},member.cookie)).data.comments.length,1);
 const first=await call({action:'board',layout:moved,revision:0},ben.cookie);assert.equal(first.status,200);assert.equal(first.data.boardRevision,1);assert.deepEqual(first.data.board,moved);
 assert.equal((await call({action:'board',layout:reordered,revision:0},ben.cookie)).status,409);
 const next=await call({action:'board',layout:reordered,revision:1},ben.cookie);assert.equal(next.status,200);assert.equal(next.data.boardRevision,2);
 const shared=await call(undefined,member.cookie);assert.deepEqual(shared.data.board,reordered);assert.equal(shared.data.stars[0].track,'a');assert.equal(shared.data.comments[0].track,'a');
 console.log('PASS: D1 migrations, legacy state, authorization, duplicate/capacity validation, revision conflicts, shared order, preserved stars and comments');
}finally{await mf.dispose()}
