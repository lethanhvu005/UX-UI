import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { resolveGatewayUrl } from './gemini.js';
import { validCoordinates } from './places.js';
import { fetchMapJson } from './mapNetwork.js';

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
  // Unlike aborting fetch alone, fetchMapJson also bounds a stalled response
  // body. Native iOS transports need not honor AbortSignal immediately.
  const data=await fetchMapJson(baseUrl+'/api/collection-points',{fetcher,signal,timeout:10000,service:'map'});
  if(!Array.isArray(data?.points)||data.points.length>5000)throw new Error('Invalid collection points response');
  return data.points.filter(p=>p&&typeof p.id==='string'&&/^[\w-]{1,90}$/.test(p.id)&&typeof p.name==='string'&&typeof p.addr==='string'&&validCoordinates(p.coords)&&Array.isArray(p.materialIds)).map(p=>({...p,source:'server',sample:p.sample===true,verified:p.verified===true,acceptanceKnown:p.verified===true}));
}
