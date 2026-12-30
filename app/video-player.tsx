'use client';
import {useState} from 'react';
import {Minimize2,Maximize2,X,Video as VideoIcon} from 'lucide-react';
import {embedUrl,type Video} from '../lib/videos';
export default function VideoPlayer({video,onClose}:{video:Video,onClose:()=>void}){
 const [compact,setCompact]=useState(false);
 const url=embedUrl(video);
 return <aside className={'video-player '+(compact?'compact ':'')+(video.provider==='instagram'?'instagram':'youtube')} aria-label="Video player">
  <header className="video-head"><VideoIcon size={17}/><strong title={video.title}>{video.title}</strong><button className="track-button" title={compact?'Expand video':'Minimize video'} aria-label={compact?'Expand video':'Minimize video'} onClick={()=>setCompact(!compact)}>{compact?<Maximize2 size={17}/>:<Minimize2 size={17}/>}</button><button className="track-button" title="Close video" aria-label="Close video" onClick={onClose}><X size={19}/></button></header>
  {url&&<iframe className="video-frame" src={url} title={video.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>}
  <div className="video-foot"><a href={video.url} target="_blank" rel="noreferrer">Open on {video.provider==='youtube'?'YouTube':'Instagram'}</a></div>
 </aside>;
}
