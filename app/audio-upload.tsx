'use client';
import {useState,useRef} from 'react';
import {X,Upload} from 'lucide-react';
import {sections,sectionNames,type Section} from '../lib/board';
import {MAX_AUDIO_BYTES} from '../lib/audio';
type Item={key:number;file:File;title:string;done:boolean};
export default function AudioUpload({passwordRequired,onUploaded,onClose}:{passwordRequired:boolean;onUploaded:()=>Promise<void>;onClose:()=>void}){
 const [items,setItems]=useState<Item[]>([]),[section,setSection]=useState<Section>('purple'),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState('');
 const next=useRef(0);
 const add=(files:File[])=>{const accepted=files.filter(f=>/\.mp3$/i.test(f.name)&&f.size>0&&f.size<=MAX_AUDIO_BYTES);setError(accepted.length!==files.length?'Only MP3 files up to 25 MiB are accepted.':'');setItems(old=>[...old,...accepted.map(file=>({key:next.current++,file,title:file.name.replace(/\.mp3$/i,'').slice(0,200),done:false}))]);};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setError('');let saved=0;
  try{
   const pending=items.filter(i=>!i.done);
   for(const [index,item] of pending.entries()){
    setProgress('Uploading '+(index+1)+' of '+pending.length+'…');
    const res=await fetch('/api/audio?'+new URLSearchParams({title:item.title,section}),{method:'POST',headers:{'content-type':'audio/mpeg',...(passwordRequired?{'x-upload-password':password}:{})},body:item.file});
    const result=await res.json().catch(()=>({error:'Upload failed.'})) as {error?:string};if(!res.ok)throw Error(result.error||'Upload failed.');
    setItems(old=>old.map(i=>i.key===item.key?{...i,done:true}:i));saved++;
   }
   await onUploaded();onClose();
  }catch(e){setError((e as Error).message);if(saved)await onUploaded().catch(()=>{});}
  finally{setBusy(false);setProgress('');}
 };
 return <div className="modalback" onClick={()=>{if(!busy)onClose()}}><section role="dialog" aria-modal="true" aria-labelledby="upload-title" className="modal" onClick={e=>e.stopPropagation()}><div className="modalbar"><h2 id="upload-title">Add audio</h2><button className="track-button" disabled={busy} aria-label="Close upload" onClick={onClose}><X/></button></div>
 <form className="video-form" onSubmit={submit}>
 <label className="upload-zone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)add(Array.from(e.dataTransfer.files))}}><Upload size={23}/><b>Select or drop MP3 files</b><span>Up to 25 MiB per file</span><input type="file" accept=".mp3,audio/mpeg" multiple disabled={busy} onChange={e=>{add(Array.from(e.target.files||[]));e.target.value=''}}/></label>
 {items.map(item=><div className="upload-item" key={item.key}><label>Track title<input maxLength={200} required disabled={busy||item.done} value={item.title} onChange={e=>setItems(old=>old.map(i=>i.key===item.key?{...i,title:e.target.value}:i))}/><small>{item.file.name} · {(item.file.size/1024/1024).toFixed(1)} MiB{item.done?' · Uploaded':''}</small></label><button type="button" className="track-button" disabled={busy||item.done} aria-label={'Remove '+item.title} onClick={()=>setItems(old=>old.filter(i=>i.key!==item.key))}><X size={16}/></button></div>)}
 <label>Section<select value={section} disabled={busy} onChange={e=>setSection(e.target.value as Section)}>{sections.filter(s=>s!=='short').map(s=><option key={s} value={s}>{sectionNames[s]}</option>)}</select></label>
 {passwordRequired&&<label>Upload password<input required type="password" autoComplete="off" disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
 {error&&<p role="alert" className="error">{error}</p>}{progress&&<p role="status">{progress}</p>}
 <button type="submit" className="primary" disabled={busy||!items.some(i=>!i.done)}>{busy?'Uploading…':'Upload and add to room'}</button>
 </form></section></div>;
}
