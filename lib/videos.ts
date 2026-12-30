export type VideoProvider='youtube'|'instagram';
export type Video={id:string;provider:VideoProvider;url:string;title:string};
export type VideoLink=Omit<Video,'title'>;
export function parseVideoLink(input:unknown):VideoLink|null{
 if(typeof input!=='string'||input.length>2048)return null;
 try{
  const u=new URL(input.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const host=u.hostname.toLowerCase(),parts=u.pathname.split('/').filter(Boolean);
  if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(host)){
   const id=host==='youtu.be'?parts[0]:parts[0]==='watch'?u.searchParams.get('v'):['shorts','embed','live'].includes(parts[0])?parts[1]:null;
   if(!id||!/^[-_a-zA-Z0-9]{11}$/.test(id))return null;
   return {id:'youtube:'+id,provider:'youtube',url:'https://www.youtube.com/watch?v='+id};
  }
  if(['instagram.com','www.instagram.com'].includes(host)&&['p','reel','reels','tv'].includes(parts[0])&&/^[-_a-zA-Z0-9]{1,60}$/.test(parts[1]||'')){
   const code=parts[1],kind=parts[0]==='reels'?'reel':parts[0];
   return {id:'instagram:'+code,provider:'instagram',url:'https://www.instagram.com/'+kind+'/'+code+'/'};
  }
 }catch{}
 return null;
}
export function embedUrl(video:VideoLink):string{
 const parsed=parseVideoLink(video.url);
 if(!parsed||parsed.id!==video.id)return '';
 return parsed.provider==='youtube'?'https://www.youtube-nocookie.com/embed/'+parsed.id.slice(8)+'?autoplay=1&playsinline=1&rel=0':parsed.url+'embed/';
}
export const initialVideo:Video={...parseVideoLink('https://www.youtube.com/watch?v=hELsyo1XXJs')!,title:'YouTube video · hELsyo1XXJs'};
