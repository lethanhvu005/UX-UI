import { socialBaseUrl } from './social.js';
const cache=new Map(), pending=new Map();
export async function loadSharedAvatar(id,baseUrl,fetchImpl=fetch) {
  if(!/^avatar_[a-f0-9]{24}$/.test(id))throw new Error('Invalid avatar id');
  const base=socialBaseUrl(baseUrl),key=base+'/'+id;
  if(cache.has(key))return cache.get(key);
  if(pending.has(key))return pending.get(key);
  const promise=(async()=>{
    const response=await fetchImpl(base+'/api/social/avatar?id='+encodeURIComponent(id),{headers:{Accept:'application/json'}});
    if(!response.ok)throw new Error('Avatar unavailable');
    const data=await response.json();
    if(!['image/jpeg','image/png','image/webp'].includes(data?.mimeType)||typeof data.data!=='string'||data.data.length>4*1024*1024+16||!/^[A-Za-z0-9+/]*={0,2}$/.test(data.data))throw new Error('Bad avatar');
    const uri='data:'+data.mimeType+';base64,'+data.data;
    if(cache.size>=150)cache.delete(cache.keys().next().value);
    cache.set(key,uri);return uri;
  })();
  pending.set(key,promise);
  try{return await promise;}finally{pending.delete(key);}
}
