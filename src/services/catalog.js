import { useEffect, useState } from 'react';
import { NEWS, HANDBOOK, GIFTS } from '../data/content';
import { socialGatewayUrl } from './socialRuntime';

let latest=null;
const defaults={news:NEWS,knowledge:HANDBOOK,rewards:GIFTS};
export const getCatalogGift=id=>Object.values(latest?.rewards||GIFTS).flat().find(item=>item.id===id);
export async function fetchCatalog({signal}={}){
  const res=await fetch(socialGatewayUrl()+'/api/catalog',{headers:{Accept:'application/json'},signal});
  if(!res.ok)throw new Error('Không tải được danh mục từ máy chủ.');
  const data=await res.json();
  if(!Array.isArray(data?.news)||!Array.isArray(data?.knowledge)||!data?.rewards||typeof data.rewards!=='object')throw new Error('Danh mục không hợp lệ.');
  latest=data;return data;
}
export function useCatalog(){
  const [catalog,setCatalog]=useState(latest||defaults);
  useEffect(()=>{
    let live=true;const controller=new AbortController();
    const update=()=>fetchCatalog({signal:controller.signal}).then(data=>{if(live)setCatalog(data);}).catch(()=>{});
    update();const timer=setInterval(update,30000);
    return()=>{live=false;clearInterval(timer);controller.abort();};
  },[]);
  return catalog;
}
