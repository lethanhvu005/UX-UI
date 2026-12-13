import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { resolveGatewayUrl } from './gemini.js';
import { validCoordinates } from './places.js';

export function collectionPointsUrl() {
  return resolveGatewayUrl({
    configuredUrl:process.env.EXPO_PUBLIC_API_URL,
    apiPort:process.env.EXPO_PUBLIC_API_PORT,
    platform:Platform.OS,
    hostUri:Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoClient?.hostUri,
    debuggerHost:Constants.manifest?.debuggerHost,
    webHostname:typeof window!=='undefined'?window.location?.hostname:undefined,
    webOrigin:typeof window!=='undefined'?window.location?.origin:undefined,
    webProtocol:typeof window!=='undefined'?window.location?.protocol:undefined,
  });
}
export async function fetchCollectionPoints({fetcher=fetch,baseUrl=collectionPointsUrl(),signal}={}) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,10000);
  try{
    const response=await fetcher(baseUrl+'/api/collection-points',{headers:{Accept:'application/json'},signal:controller.signal});
    if(!response.ok)throw new Error('Collection points API unavailable');
    const data=await response.json();
    if(!Array.isArray(data?.points)||data.points.length>5000)throw new Error('Invalid collection points response');
    return data.points.filter(p=>p&&typeof p.id==='string'&&/^[\w-]{1,90}$/.test(p.id)&&typeof p.name==='string'&&typeof p.addr==='string'&&validCoordinates(p.coords)&&Array.isArray(p.materialIds)).map(p=>({...p,source:'server',sample:p.sample===true,verified:p.verified===true,acceptanceKnown:p.verified===true}));
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
