'use client';
import {useEffect,useRef,useState,useMemo,FormEvent} from 'react';
import {Play,Pause,Star,MessageCircle,RefreshCw,LogOut,X,GripVertical,ChevronUp,ChevronDown,Video as VideoIcon,Plus,FileAudio} from 'lucide-react';
import {sections,boardDisplayOrder,sectionNames,normalizeBoard,moveTrack,sectionOf,type Board,type Section} from '../lib/board';
import VideoPlayer from './video-player';
import AudioUpload from './audio-upload';
import {audioUrl,type AudioTrack} from '../lib/audio';
import type {Video} from '../lib/videos';
import {readTracks,refreshTrack,soundTitle,type Playlist,type Track} from '../lib/track-metadata';
type StarRow={track:string,name:string,member:string};
type CommentRow={id:string,track:string,name:string,member:string,body:string,created:number};
type Room={name:string,member:string,playlists:Playlist[],videos:Video[],audio:AudioTrack[],uploadPasswordRequired:boolean,stars:StarRow[],comments:CommentRow[],placements:{track:string,panel:string}[],shortlist:string[],curator:boolean,board:Board|null,boardRevision:number};
type Widget={bind:(event:string,callback:(data:any)=>void)=>void,unbind:(event:string)=>void,getSounds:(cb:(tracks:any[])=>void)=>void,skip:(i:number)=>void,play:()=>void,pause:()=>void,getCurrentSoundIndex:(cb:(i:number)=>void)=>void,getCurrentSound:(cb:(sound:any)=>void)=>void};
declare global {interface Window{SC?:{Widget:((iframe:HTMLIFrameElement)=>Widget)&{Events:Record<string,string>}}}}
const time=(ms:number)=>ms>0?Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0'):'';
const api=async(body?:object)=>{const res=await fetch('/api/room',body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const data=await res.json() as any;if(!res.ok)throw Error(data.error||'Unable to connect.');return data;};
function Player({playlists,onTracks,active,onActive,onState,onError,widgets}:{
 playlists:Playlist[],onTracks:(id:string,list:Track[])=>void,active:Track|null,onActive:(id:string,index:number)=>void,onState:(playing:boolean)=>void,onError:(id:string)=>void,widgets:React.MutableRefObject<Record<string,Widget>>
}){
 const frames=useRef<Record<string,HTMLIFrameElement|null>>({});
 const callbacks=useRef({onTracks,onActive,onState,onError});callbacks.current={onTracks,onActive,onState,onError};
 const key=playlists.map(p=>p.url).join('|');
 useEffect(()=>{
  let dead=false;const bound:Widget[]=[];const timers:ReturnType<typeof setTimeout>[]=[];
  const attach=()=>{if(dead||!window.SC)return;
   for(const p of playlists){
    const frame=frames.current[p.id];if(!frame)continue;
    const sc=window.SC;const w=sc.Widget(frame);widgets.current[p.id]=w;bound.push(w);
    let current:Track[]=[];let attempts=0;
    const publish=(list:Track[])=>{if(dead)return;current=list;callbacks.current.onTracks(p.id,list);};
    const read=()=>w.getSounds(sounds=>{
     if(dead)return;
     if(sounds?.length)publish(readTracks(p,sounds,current));
     const incomplete=!sounds?.length||sounds.some(s=>!soundTitle(s));
     if(incomplete&&attempts<4)timers.push(setTimeout(read,[700,1800,4000,8000][attempts++]));
     else if(!sounds?.length&&!current.length)callbacks.current.onError(p.id);
    });
    w.bind(sc.Widget.Events.READY,read);
    w.bind(sc.Widget.Events.PLAY,()=>{callbacks.current.onState(true);w.getCurrentSoundIndex(i=>{
     callbacks.current.onActive(p.id,i);
     w.getCurrentSound(sound=>{if(!dead&&sound&&current.some(t=>t.index===i))publish(refreshTrack(current,i,sound));});
    });});
    w.bind(sc.Widget.Events.PAUSE,()=>callbacks.current.onState(false));
    w.bind(sc.Widget.Events.FINISH,()=>callbacks.current.onState(false));
    w.bind(sc.Widget.Events.ERROR,()=>callbacks.current.onError(p.id));
   }
  };
  if(window.SC)attach();else{let script=document.querySelector<HTMLScriptElement>('script[data-soundcloud]');if(!script){script=document.createElement('script');script.src='https://w.soundcloud.com/player/api.js';script.dataset.soundcloud='true';document.head.appendChild(script);}script.addEventListener('load',attach,{once:true});script.addEventListener('error',()=>playlists.forEach(p=>callbacks.current.onError(p.id)),{once:true});}
  return()=>{dead=true;timers.forEach(clearTimeout);for(const w of bound)if(window.SC)for(const e of ['READY','PLAY','PAUSE','FINISH','ERROR'])w.unbind(window.SC.Widget.Events[e]);widgets.current={}};
 },[key]);
 return <div className="widgets">{(!active||active.video)&&<div className="placeholder">{active?.video?'Video player open':'Choose a track to listen.'}</div>}{playlists.map(p=><iframe key={p.id} ref={el=>{frames.current[p.id]=el}} className={'widget '+(active?.source===p.id?'':'hidden')} title={p.title+' SoundCloud player'} allow="autoplay" scrolling="no" src={'https://w.soundcloud.com/player/?url='+encodeURIComponent(p.url)+'&auto_play=false&show_artwork=false&show_user=false&show_comments=false&show_reposts=false&sharing=false&buying=false&download=false&color=%232859a0'}/>)}</div>;
}
export default function Home(){
 const [room,setRoom]=useState<Room|null>(null),[checking,setChecking]=useState(true),[name,setName]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[lists,setLists]=useState<Record<string,Track[]>>({}),[fail,setFail]=useState<string[]>([]),[query,setQuery]=useState(''),[onlyMine,setOnlyMine]=useState(false),[active,setActive]=useState<Track|null>(null),[playing,setPlaying]=useState(false),[detail,setDetail]=useState<Track|null>(null),[draft,setDraft]=useState('');
 const widgets=useRef<Record<string,Widget>>({});const listsRef=useRef(lists);listsRef.current=lists;
 const pending=useRef(false);
 const [audioForm,setAudioForm]=useState(false);const audioRef=useRef<HTMLAudioElement|null>(null);
 const [videoForm,setVideoForm]=useState(false),[videoUrl,setVideoUrl]=useState(''),[videoTitle,setVideoTitle]=useState(''),[rename,setRename]=useState(false);
 const activeRef=useRef<Track|null>(null);activeRef.current=active;
 const [dragTrack,setDragTrack]=useState<string|null>(null);
 useEffect(()=>{setName(localStorage.getItem('iwn-member')||'');api().then(setRoom).catch(()=>{}).finally(()=>setChecking(false));},[]);
 useEffect(()=>{if(!room)return;const t=setInterval(()=>{if(!pending.current)api().then(setRoom).catch(()=>{});},15000);return()=>clearInterval(t);},[room?.member]);
 useEffect(()=>{if(!room)return;const t=setTimeout(()=>{setFail(prev=>Array.from(new Set([...prev,...room.playlists.filter(p=>!listsRef.current[p.id]).map(p=>p.id)])));},18000);return()=>clearTimeout(t);},[room?.member]);
 async function login(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{await api({action:'login',name,password});const data=await api();localStorage.setItem('iwn-member',data.name);setRoom(data);setPassword('');}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function logout(){try{Object.values(widgets.current).forEach(w=>w.pause());await api({action:'logout'});setRoom(null);setLists({});setFail([]);setActive(null);setDetail(null);setVideoForm(false);setAudioForm(false);}catch(e){setError((e as Error).message)}}
 async function change(body:object){if(pending.current)return false;setError('');pending.current=true;setBusy(true);try{setRoom(await api(body));return true;}catch(e){setError((e as Error).message);return false;}finally{pending.current=false;setBusy(false)}}
 const all=useMemo(()=>{const seen=new Set<string>();return [...['album','demos','singles'].flatMap(src=>lists[src]||[]),...(room?.videos||[]).map((video,index):Track=>({id:video.id,title:video.title,source:'video',ms:0,index,video})),...(room?.audio||[]).map((audio,index):Track=>({id:audio.id,title:audio.title,source:'audio',ms:0,index,audio,section:audio.section}))].filter(t=>{if(seen.has(t.id))return false;seen.add(t.id);return true;});},[lists,room?.videos,room?.audio]);
 const stars=(t:Track)=>room?.stars.filter(s=>s.track===t.id)||[];
 const comments=(t:Track)=>room?.comments.filter(c=>c.track===t.id)||[];
 const mine=(t:Track)=>stars(t).some(s=>s.member===room?.member);
 const curator=room?.curator===true;
 const board=normalizeBoard(all,room?.board??null,room?.shortlist,room?.placements);
 const byId=new Map(all.map(t=>[t.id,t]));
 const saveMove=(id:string,to:Section,index?:number)=>{
  if(!curator||busy||!room)return;
  const next=moveTrack(board,id,to,index);
  if(!next){setError('The shortlist is full. Move a track out first.');return}
  void change({action:'board',layout:next,revision:room.boardRevision});
 };
 const moveControl=(id:string,label:string,from:Section)=><select className="move-select" aria-label={'Move '+label+' to section'} title={'Move '+label+' to section'} value="" disabled={busy} onChange={e=>{const target=e.target.value as Section;if(sections.includes(target)&&target!==from)saveMove(id,target)}}><option value="" disabled>Move…</option>{sections.filter(k=>k!==from).map(k=><option key={k} value={k} disabled={k==='short'&&board.short.length>=10}>{sectionNames[k]}{k==='short'&&board.short.length>=10?' (full)':''}</option>)}</select>;
 const reorder=(id:string,k:Section,offset:number)=>{const index=board[k].indexOf(id)+offset;if(index>=0&&index<board[k].length)saveMove(id,k,index)};
 const filtered=(tracks:Track[])=>tracks.filter(t=>(!query||t.title.toLowerCase().includes(query.toLowerCase()))&&(!onlyMine||mine(t)));
 const play=(t:Track)=>{
  if(t.audio){if(active?.id===t.id&&audioRef.current){if(audioRef.current.paused)void audioRef.current.play().catch(()=>{});else audioRef.current.pause();return;}audioRef.current?.pause();activeRef.current=t;Object.values(widgets.current).forEach(w=>w.pause());setPlaying(false);setActive(t);return;}
  if(t.video){if(active?.id===t.id)return;audioRef.current?.pause();activeRef.current=t;Object.values(widgets.current).forEach(w=>w.pause());setPlaying(false);setActive(t);return;}
  const w=widgets.current[t.source];if(!w)return;audioRef.current?.pause();if(active?.id===t.id&&playing){w.pause();return;}
  activeRef.current=t;Object.entries(widgets.current).forEach(([id,widget])=>{if(id!==t.source)widget.pause()});setActive(t);w.skip(t.index);w.play();
 };
 const closeVideo=()=>{activeRef.current=null;setActive(null);setPlaying(false);};
 const activeVideo=active?.video?(room?.videos||[]).find(v=>v.id===active.id)||active.video:null;
 const open=(t:Track)=>{setDetail(t);setDraft('');setRename(false);};
 const panel=(k:Section)=>{
  const ids=board[k], title=sectionNames[k];
  const visible=ids.filter(id=>{const t=byId.get(id);return t?filtered([t]).length>0:!query&&!onlyMine});
  return <section className={'panel '+k}>
   <div className="panelhead"><h2>{title}</h2><span>{k==='short'?ids.length+' / 10':ids.length+' tracks'}</span></div>
   <div className="list">
    {visible.map(id=>{
     const t=byId.get(id), label=t?.title||'Track not loaded', index=ids.indexOf(id);
     const canDrop=curator&&dragTrack&&dragTrack!==id&&sectionOf(board,dragTrack)===k;
     return <div key={id} className={'track '+(curator?'curating ':'')+(active?.id===id?'active ':'')+(dragTrack===id?'dragging':'')}
      onDragOver={e=>{if(canDrop){e.preventDefault();e.dataTransfer.dropEffect='move'}}}
      onDrop={e=>{if(canDrop&&dragTrack){e.preventDefault();saveMove(dragTrack,k,index);setDragTrack(null)}}}>
      {curator&&<span className="drag-grip" draggable={!busy} title="Drag to reorder" onDragStart={e=>{setDragTrack(id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id)}} onDragEnd={()=>setDragTrack(null)}><GripVertical size={17}/></span>}
      {t?<><button className="track-button" title={!t?.video&&active?.id===id&&playing?'Pause':'Play'} aria-label={(!t?.video&&active?.id===id&&playing?'Pause ':'Play ')+label} onClick={()=>play(t)}>{!t?.video&&active?.id===id&&playing?<Pause size={17} fill="currentColor"/>:<Play size={17} fill="currentColor"/>}</button>
       <button className="track-title" title={label} onClick={()=>play(t)}>{t.audio&&<FileAudio size={15} className="video-icon" aria-label="Uploaded audio"/>}{t.video&&<VideoIcon size={15} className="video-icon" aria-label={t.video.provider==='youtube'?'YouTube video':'Instagram video'}/>} {label}</button><span className="duration">{time(t.ms)}</span>
       <button className={'track-button star '+(stars(t).length?'on':'')} aria-pressed={mine(t)} aria-label={(mine(t)?'Remove your star from ':'Star ')+label} title={stars(t).length?stars(t).map(s=>s.name).join(', ')+(mine(t)?' (click to remove yours)':' (click to add yours)'):'Star this track'} onClick={()=>change({action:'star',track:id,on:!mine(t)})} disabled={busy}><Star size={19} fill={mine(t)?'currentColor':'none'}/>{stars(t).length>1&&<em>{stars(t).length}</em>}{stars(t).length===1&&!mine(t)&&<span className="sr-only">1 star</span>}</button>
       <button className="track-button" title="Comments and track details" aria-label={'Comments on '+label} onClick={()=>open(t)}><MessageCircle size={18}/>{comments(t).length>0&&<em>{comments(t).length}</em>}</button></>:<span className="track-title muted">{label}</span>}
      {curator&&<div className="curator-controls">{moveControl(id,label,k)}<div className="order-buttons"><button className="track-button" title="Move up" aria-label={'Move '+label+' up'} disabled={busy||index===0} onClick={()=>reorder(id,k,-1)}><ChevronUp size={13}/></button><button className="track-button" title="Move down" aria-label={'Move '+label+' down'} disabled={busy||index===ids.length-1} onClick={()=>reorder(id,k,1)}><ChevronDown size={13}/></button></div></div>}
     </div>
    })}
    {visible.length===0&&<div className="empty">{query||onlyMine?'No matching tracks.':k==='short'?(curator?'Choose Shortlist from a track’s Move menu.':'Ben hasn’t shortlisted any tracks yet.'):Object.keys(lists).length<room!.playlists.length&&!fail.length?'Loading tracks…':'No tracks in this section.'}</div>}
   </div>
  </section>;
 };
 if(!room)return <main className="gate"><form className="gatecard" onSubmit={login}><h1>I was<br/>Novelty</h1><p className="subtitle">Band listening room</p><div className="stripe"><i/><i/></div>{checking?<p>Opening the room…</p>:<><label htmlFor="name">Your name</label><input id="name" value={name} onChange={e=>setName(e.target.value)} autoComplete="nickname" required maxLength={60}/><label htmlFor="pass">Band password</label><input id="pass" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/>{error&&<p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?'Opening…':'Enter the room'}</button><p className="note">No SoundCloud or ChatGPT account needed. Use the same name each time.</p></>}</form></main>;
 return <><main className="shell"><header className="header"><div><h1 className="brand">I was Novelty</h1><p className="subtitle">Listening room</p></div><div className="header-actions"><span className="member">Listening as <b>{room.name}</b>{curator&&<span className="curator-label"> · Curator</span>}</span><button className="plain" onClick={logout}><LogOut size={15} style={{verticalAlign:'middle'}}/> Switch name</button></div></header><div className="toolbar"><input className="search" aria-label="Search tracks" placeholder="Search tracks…" value={query} onChange={e=>setQuery(e.target.value)}/><button className="filter" aria-pressed={onlyMine} onClick={()=>setOnlyMine(!onlyMine)}>{onlyMine?'★ My stars':'☆ My stars'}</button><button className="plain" title="Refresh feedback" onClick={()=>api().then(setRoom).catch(e=>setError(e.message))}><RefreshCw size={17} style={{verticalAlign:'middle'}}/></button>{curator&&<button className="plain add-video" onClick={()=>setAudioForm(true)}><Plus size={16}/> Audio</button>}{curator&&<button className="plain add-video" onClick={()=>{setVideoForm(true);setVideoUrl('');setVideoTitle('');setError('')}}><Plus size={16}/> Video</button>}<span className="status">{all.length} tracks · {room.stars.length} stars</span></div>{error&&<p className="error" role="alert">{error}</p>}{fail.length>0&&<p className="note">Some SoundCloud playlists could not be loaded. {room.playlists.filter(p=>fail.includes(p.id)).map(p=><a key={p.id} href={p.url} target="_blank" rel="noreferrer" style={{marginRight:12}}>{p.title} on SoundCloud</a>)}<button className="plain" onClick={()=>location.reload()}>Retry</button></p>}<div className="board">{boardDisplayOrder.map(k=><div key={k} className="panel-slot">{panel(k)}</div>)}</div></main><footer className="player"><div className="now"><small>Now listening</small><strong>{activeVideo?.title||active?.title||'Nothing selected'}</strong></div><div className={'soundcloud-slot '+(active?.audio?'audio-hidden':'')}><Player playlists={room.playlists} widgets={widgets} active={active} onTracks={(id,list)=>{setLists(p=>({...p,[id]:list}));setActive(t=>t?.source===id?list.find(x=>x.id===t.id)||t:t);setDetail(t=>t?.source===id?list.find(x=>x.id===t.id)||t:t);setFail(p=>p.filter(x=>x!==id))}} onActive={(id,index)=>{if(activeRef.current?.video||activeRef.current?.audio)return;const t=listsRef.current[id]?.find(t=>t.index===index);if(t)setActive(t)}} onState={value=>{if(!activeRef.current?.video&&!activeRef.current?.audio)setPlaying(value)}} onError={id=>setFail(p=>Array.from(new Set([...p,id])))}/></div>{active?.audio&&<audio key={active.id} className="native-audio" ref={audioRef} src={audioUrl(active.id)} controls autoPlay preload="metadata" onPlay={()=>{if(activeRef.current?.audio)setPlaying(true)}} onPause={()=>{if(activeRef.current?.audio)setPlaying(false)}} onEnded={()=>setPlaying(false)} onError={()=>setError('Could not play this MP3. Refresh and try again.')}/>}</footer>{activeVideo&&<VideoPlayer key={activeVideo.id} video={activeVideo} onClose={closeVideo}/>}
 {audioForm&&curator&&<AudioUpload passwordRequired={room.uploadPasswordRequired} onUploaded={async()=>{setRoom(await api())}} onClose={()=>setAudioForm(false)}/>}{videoForm&&curator&&<div className="modalback" onClick={()=>setVideoForm(false)}><section role="dialog" aria-modal="true" aria-labelledby="video-add-title" className="modal" onClick={e=>e.stopPropagation()}><div className="modalbar"><h2 id="video-add-title">Add video</h2><button className="track-button" aria-label="Close add video" onClick={()=>setVideoForm(false)}><X/></button></div><form className="video-form" onSubmit={async e=>{e.preventDefault();if(await change({action:'addVideo',url:videoUrl,title:videoTitle}))setVideoForm(false)}}><label>Video URL<input type="url" required placeholder="YouTube or Instagram link" value={videoUrl} onChange={e=>setVideoUrl(e.target.value)}/></label><label>Title (optional for YouTube)<input maxLength={200} required={videoUrl.includes('instagram.com')} placeholder="Video title" value={videoTitle} onChange={e=>setVideoTitle(e.target.value)}/></label><p className="note">New videos appear in {sectionNames.orange}. Move them to any section afterwards.</p>{error&&<p className="error">{error}</p>}<button className="primary" disabled={busy}>Add video</button></form></section></div>}
 {detail&&<div className="modalback" onClick={()=>setDetail(null)}><section role="dialog" aria-modal="true" aria-labelledby="detail-title" className="modal" onClick={e=>e.stopPropagation()}><div className="modalbar"><span className="muted">Track feedback</span><button className="track-button" aria-label="Close comments" onClick={()=>setDetail(null)}><X/></button></div><h2 id="detail-title">{byId.get(detail.id)?.title||detail.title}</h2>{curator&&detail.video&&<div className="video-form">{rename?<form onSubmit={async e=>{e.preventDefault();if(await change({action:'renameVideo',track:detail.id,title:videoTitle}))setRename(false)}}><label>Video title<input required maxLength={200} value={videoTitle} onChange={e=>setVideoTitle(e.target.value)}/></label><button className="plain" disabled={busy}>Save title</button></form>:<button className="plain" onClick={()=>{setVideoTitle(byId.get(detail.id)?.title||detail.title);setRename(true)}}>Rename video</button>}{error&&<p className="error">{error}</p>}</div>}<div className="feedback"><button className="plain" onClick={()=>{play(byId.get(detail.id)||detail);if(detail.video)setDetail(null)}}><Play size={14}/> {detail.video?'Watch':'Listen'}</button><button className="plain" onClick={()=>change({action:'star',track:detail.id,on:!mine(detail)})}>{mine(detail)?'★ Starred':'☆ Star'} · {stars(detail).length}</button>{curator&&sectionOf(board,detail.id)&&moveControl(detail.id,detail.title,sectionOf(board,detail.id)!) }</div>{stars(detail).length>0&&<p className="note">Starred by {stars(detail).map(s=>s.name).join(', ')}</p>}<h3>Comments ({comments(detail).length})</h3>{comments(detail).map(c=><article className="comment" key={c.id}><b>{c.name}</b> <small>{new Date(c.created).toLocaleString()}</small>{c.member===room.member&&<button className="track-button" aria-label="Delete your comment" style={{float:'right'}} onClick={()=>change({action:'deleteComment',track:detail.id,id:c.id})}><X size={15}/></button>}<p>{c.body}</p></article>)}<form onSubmit={async e=>{e.preventDefault();if(await change({action:'comment',track:detail.id,body:draft}))setDraft('')}}><textarea aria-label="Write a comment" placeholder="Write a comment…" maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)} required/><button className="primary" disabled={busy||!draft.trim()}>Post comment</button></form></section></div>}</>;
}
