export const sections = ['short','album','blue','orange','purple','notes'] as const;
export type Section = typeof sections[number];
// Presentation order only; the persisted section keys are unchanged.
export const boardDisplayOrder: readonly Section[] = ['short','notes','blue','orange','purple','album'];
export type Board = Record<Section,string[]>;
export const sectionNames: Record<Section,string> = {short:'Shortlist',album:'2025',blue:'Blue',orange:'Divina comedia',purple:'Dead internet',notes:'Notes'};
export const emptyBoard = ():Board => ({short:[],album:[],blue:[],orange:[],purple:[],notes:[]});
export function validBoard(value:unknown):value is Board {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const board=value as Board;
 if(Object.keys(board).length!==sections.length||!sections.every(k=>Array.isArray(board[k])))return false;
 const ids=sections.flatMap(k=>board[k]);
 return board.short.length<=10&&ids.length<=500&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&/^[a-zA-Z0-9:_-]{1,120}$/.test(id));
}
export function normalizeBoard(tracks:{id:string,source:string,section?:string}[],saved:Board|null,legacyShort:string[]=[],legacyPlaces:{track:string,panel:string}[]=[]):Board {
 const board=emptyBoard();
 const seen=new Set<string>();
 const add=(id:string,section:Section)=>{if(!seen.has(id)){board[section].push(id);seen.add(id)}};
 if(saved){for(const k of sections)for(const id of saved[k]||[])add(id,k)}
 else for(const id of legacyShort.slice(0,10))add(id,'short');
 const other=tracks.filter(t=>t.source!=='album'&&t.source!=='video'&&t.source!=='audio');
 const defaultSection=(t:{id:string,source:string,section?:string}):Section=>{
  if(t.source==='album')return 'album';
  if(t.source==='video')return 'orange';
  if(t.source==='audio')return sections.includes(t.section as Section)&&t.section!=='short'?t.section as Section:'purple';
  const legacy=legacyPlaces.find(p=>p.track===t.id)?.panel;
  if(legacy==='blue'||legacy==='orange')return legacy;
  return other.findIndex(x=>x.id===t.id)<Math.ceil(other.length/2)?'blue':'orange';
 };
 for(const t of tracks)add(t.id,defaultSection(t));
 // Preserve old placements for tracks whose playlist has not loaded yet.
 if(!saved)for(const p of legacyPlaces)if(p.panel==='blue'||p.panel==='orange')add(p.track,p.panel);
 return board;
}
export function sectionOf(board:Board,id:string):Section|undefined{return sections.find(k=>board[k].includes(id))}
export function moveTrack(board:Board,id:string,target:Section,index?:number):Board|null {
 const source=sectionOf(board,id);
 if(!source || (target==='short'&&source!==target&&board.short.length>=10))return null;
 const next=emptyBoard();
 for(const k of sections)next[k]=board[k].filter(t=>t!==id);
 const position=index===undefined?next[target].length:Math.max(0,Math.min(index,next[target].length));
 next[target].splice(position,0,id);
 return next;
}
