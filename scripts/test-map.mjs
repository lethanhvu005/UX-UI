import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCoordinate,unprojectCoordinate,shiftCenter,visibleTiles,screenPosition,fitCoordinates} from '../src/services/mapMath.js';
import {parseRecyclingPlaces,recyclingQuery,discoverRecycling,getDiscoveryStatus,drivingRouteUrl,transportRouteUrl,fetchDrivingRoute,fetchTransportRoute,parseDrivingRoute,parseAddressResults,searchMapAddress,fetchMapJson,durationLabel} from '../src/services/mapNetwork.js';
import {mapsDirectionsUrl,validatePlace,filterPlaces} from '../src/services/places.js';
import {BIN_KINDS,BIN_MATERIALS,getPlaceKind,getPlaceMaterialIds,getBinVisual,filterBinPlaces} from '../src/services/binCatalog.js';
const a={latitude:16.0544,longitude:108.2022},b={latitude:16.0644,longitude:108.2122};
test('Mercator round trip, pan, antimeridian, clipping and fit',()=>{
 for(const point of [a,{latitude:-40,longitude:-179},{latitude:82,longitude:30}]){const result=unprojectCoordinate(projectCoordinate(point,15),15);assert.ok(Math.abs(result.latitude-point.latitude)<1e-8);assert.ok(Math.abs(result.longitude-point.longitude)<1e-8);}
 const moved=shiftCenter(a,13,120,70);const pos=screenPosition(a,moved,13,390,300);assert.ok(Math.abs(pos.x-315)<1e-6);assert.ok(Math.abs(pos.y-220)<1e-6);
 const wrapped=unprojectCoordinate({x:-1,y:256},3);assert.ok(wrapped.longitude>179);
 const tiles=visibleTiles(a,13,390,300);assert.ok(tiles.length<=12);assert.ok(tiles.every(t=>t.x>=0&&t.y>=0));
 const fit=fitCoordinates([a,b]);assert.ok(fit.zoom>=3&&fit.zoom<=19);
});
test('OSM parsing uses real tagged materials, excludes invalid/private/disused entries',()=>{
 const places=parseRecyclingPlaces({elements:[
  {type:'node',id:1,lat:a.latitude,lon:a.longitude,tags:{amenity:'recycling',name:'Điểm pin', 'recycling:batteries':'yes','recycling:plastic':'no'}},
  {type:'way',id:2,center:{lat:16,lon:108},tags:{amenity:'recycling',name:'Chưa rõ vật liệu'}},
  {type:'node',id:3,lat:16,lon:108,tags:{amenity:'recycling',access:'private'}},
  {type:'node',id:4,lat:16,lon:108,tags:{amenity:'recycling',disused:'yes'}},
  {type:'node',id:5,lat:300,lon:108,tags:{amenity:'recycling'}},
  {type:'node',id:1,lat:16,lon:108,tags:{amenity:'recycling'}},
 ]});assert.throws(()=>parseRecyclingPlaces({error:'denied'}),/từ chối/);assert.equal(places.length,2);assert.deepEqual(places[0].categories,['hazardous']);assert.deepEqual(places[0].acceptedMaterials,['Pin']);assert.deepEqual(places[1].categories,[]);assert.match(places[0].sourceUrl,/openstreetmap.org\/node\/1$/);
});
test('Discovery bounds queries to 5 km, caches and filters coordinates',async()=>{
 assert.match(recyclingQuery(a,999999),/around:5000,/);assert.throws(()=>recyclingQuery({latitude:100,longitude:0}),/hợp lệ/);
 assert.match(recyclingQuery(a),/waste_basket\|recycling\|waste_disposal/);assert.match(recyclingQuery(a),/out center tags 100/);
 assert.match(recyclingQuery(a),/\[timeout:7\]/);
 let calls=0;const fetcher=async()=>{calls++;return new Response(JSON.stringify({elements:[{type:'node',id:77,lat:a.latitude,lon:a.longitude,tags:{amenity:'recycling','recycling:paper':'yes'}}]}));};
 const first=await discoverRecycling(a,3000,{fetcher});const second=await discoverRecycling(a,3000,{fetcher});assert.equal(first.places.length,1);assert.equal(second.cached,true);assert.equal(calls,1);
});
test('Driving requests use longitude latitude, preserve stop order, validate route data',()=>{
 const c={latitude:16.0600,longitude:108.2070};const url=drivingRouteUrl(a,b,[{coords:c}]);assert.match(url,/driving\/108.202200,16.054400;108.207000,16.060000;108.212200,16.064400/);
 assert.throws(()=>drivingRouteUrl(null,b),/tọa độ/);
 const result=parseDrivingRoute({code:'Ok',routes:[{distance:1234,duration:300,geometry:{coordinates:[[108.2022,16.0544],[108.2122,16.0644]]},legs:[{steps:[{name:'Nguyễn Văn Linh',distance:100,maneuver:{type:'turn',modifier:'left'}},{distance:0,maneuver:{type:'arrive'}}]}]}]});
 assert.equal(result.distance,1234);assert.match(result.steps[0].text,/Rẽ trái/);assert.equal(result.mode,'driving');assert.equal(durationLabel(result.duration),'5 phút');assert.throws(()=>parseDrivingRoute({code:'NoRoute'}),/Không tìm thấy/);
});
test('Address results do not become collection points automatically',()=>{
 const results=parseAddressResults({features:[{geometry:{type:'Point',coordinates:[108,16]},properties:{name:'Đà Nẵng',city:'Đà Nẵng',country:'Việt Nam'}},{geometry:{type:'Point',coordinates:[500,999]},properties:{}}]});
 assert.equal(results.length,1);assert.equal(results[0].source,'photon');assert.equal(results[0].categories,undefined);
});
test('Network errors, invalid JSON, oversized responses and cancellations are explicit',async()=>{
 await assert.rejects(fetchMapJson('https://example.test',{fetcher:async()=>new Response('',{status:429})}),/giới hạn/);
 await assert.rejects(fetchMapJson('https://example.test',{fetcher:async()=>new Response('not-json')}),/không hợp lệ/);
 await assert.rejects(fetchMapJson('https://example.test',{fetcher:async()=>new Response('{}',{headers:{'Content-Length':'4000000'}})}),/quá nhiều/);
 const controller=new AbortController();controller.abort();await assert.rejects(fetchMapJson('https://example.test',{signal:controller.signal,fetcher:async(_,o)=>{if(o.signal.aborted)throw new DOMException('Abort','AbortError');return new Response('{}');}}),error=>error.name==='AbortError');
});
test('Shareable Google Maps routes keep destination and stops without origin',()=>{
 const url=mapsDirectionsUrl({place:{id:'b',coords:b},stops:[{id:'a',coords:a}],mode:'driving'});assert.match(url,/waypoints=/);assert.doesNotMatch(url,/origin=/);
});

const binNode=(id,tags,coords=a)=>({type:'node',id,lat:coords.latitude,lon:coords.longitude,tags});
const binFixtures=()=>parseRecyclingPlaces({elements:[
 binNode(101,{amenity:'waste_basket',name:'Thùng công cộng A',material:'plastic','addr:street':'Trần Phú','addr:city':'Đà Nẵng'}),
 binNode(102,{amenity:'waste_basket',name:'Thùng gần cửa hàng Pin',waste:'trash'},b),
 binNode(103,{amenity:'recycling',recycling_type:'container',name:'Thu gom chai nhựa','recycling:plastic_bottles':'yes','recycling:batteries':'no','addr:street':'Trần Phú'}),
 binNode(104,{amenity:'recycling',recycling_type:'container',name:'Điểm pin',access:'public','recycling:batteries':'yes','addr:city':'Hải Châu'},b),
 binNode(105,{amenity:'recycling',recycling_type:'centre',name:'Trung tâm chưa rõ vật liệu'}),
 binNode(106,{amenity:'waste_disposal',name:'Điểm tập kết',waste:'household;food_waste'}),
 binNode(107,{amenity:'waste_basket',name:'Thùng Chợ Lớn',waste:'trash','addr:city':'Thành phố Hồ Chí Minh'}),
]});

test('Bin discovery separates physical kinds from evidence of accepted materials',()=>{
 const bins=binFixtures();assert.equal(bins.length,7);
 assert.equal(bins[0].kind,'litter_bin');assert.deepEqual(bins[0].materialIds,[]);assert.deepEqual(bins[0].acceptedMaterials,[]);assert.equal(bins[0].acceptanceKnown,false);assert.equal(bins[0].access,null);
 assert.deepEqual(bins[1].materialIds,['general']);assert.equal(bins[2].kind,'recycling_container');assert.deepEqual(bins[2].materialIds,['plastic']);assert.deepEqual(bins[2].acceptedMaterials,['Chai nhựa']);
 assert.equal(bins[3].access,'public');assert.equal(bins[4].kind,'recycling_centre');assert.deepEqual(bins[4].materialIds,[]);
 assert.equal(bins[5].kind,'waste_disposal');assert.deepEqual(bins[5].materialIds,['general','organic']);
 assert.ok(bins.every(place=>place.status===undefined&&place.fullness===undefined&&place.rating===undefined));
 const special=parseRecyclingPlaces({elements:[binNode(200,{amenity:'recycling','recycling:small_electrical_appliances':'yes','recycling:waste_oil':'yes'}),binNode(201,{amenity:'waste_basket',waste:'cigarettes'})]});
 assert.deepEqual(special[0].materialIds,['electronics']);assert.deepEqual(special[0].acceptedMaterials,['Thiết bị điện nhỏ','Dầu thải']);assert.deepEqual(special[1].materialIds,[]);assert.deepEqual(special[1].acceptedMaterials,['Đầu lọc thuốc lá']);
 const disposal=parseRecyclingPlaces({elements:[binNode(202,{amenity:'waste_disposal',waste:'glass'})]});
 assert.deepEqual(disposal[0].materialIds,['glass']);assert.deepEqual(disposal[0].categories,[]);assert.equal(filterBinPlaces(disposal,{query:'tai che'}).length,0);
});

test('Public suggestions exclude restricted, inactive and malformed OSM entries',()=>{
 const excluded=[...['private','no','customers','permit','members','delivery','destination'].map((access,i)=>binNode(300+i,{amenity:'waste_disposal',access})),
  ...['disused','abandoned','demolished','removed','construction','proposed'].map((tag,i)=>binNode(400+i,{amenity:'waste_basket',[tag]:'yes'})),
  binNode(450,{amenity:'waste_basket','disused:amenity':'waste_basket'}),binNode(-1,{amenity:'waste_basket'}),binNode(452,{amenity:'bench'}),null];
 assert.deepEqual(parseRecyclingPlaces({elements:excluded}),[]);
 const allowed=parseRecyclingPlaces({elements:[binNode(460,{amenity:'waste_basket',disused:'no',access:'yes'}),binNode(461,{amenity:'waste_disposal',access:'permissive'}),{type:'way',id:462,center:{lat:16,lon:108},tags:{amenity:'recycling',recycling_type:'centre'}}]});
 assert.equal(allowed.length,3);assert.equal(allowed[2].kind,'recycling_centre');
});

test('Bin search understands Vietnamese aliases without inventing hazardous acceptance',()=>{
 const bins=binFixtures();
 assert.deepEqual(filterBinPlaces(bins,{query:'pin'}).map(p=>p.id),['osm-node-104']);
 assert.deepEqual(filterBinPlaces(bins,{query:'THÙNG RÁC THU GOM PIN GẦN TÔI',origin:a}).map(p=>p.id),['osm-node-104']);
 assert.deepEqual(filterBinPlaces(bins,{query:'chai nhua'}).map(p=>p.id),['osm-node-103']);
 assert.equal(filterBinPlaces(bins,{query:'thung rac gan toi'}).length,7);
 assert.equal(filterBinPlaces(bins,{query:'Tran Phu'}).length,2);
 assert.deepEqual(filterBinPlaces(bins,{query:'pin Hai Chau'}).map(p=>p.id),['osm-node-104']);
 assert.deepEqual(filterBinPlaces(bins,{query:'Chợ Lớn'}).map(p=>p.id),['osm-node-107']);
 assert.deepEqual(filterBinPlaces(bins,{query:'trung tam tai che'}).map(p=>p.id),['osm-node-105']);
 assert.deepEqual(filterBinPlaces(bins,{material:'general'}).map(p=>p.id).sort(),['osm-node-102','osm-node-106','osm-node-107']);
 assert.deepEqual(filterBinPlaces(bins,{kind:'recycling_container',material:'batteries'}).map(p=>p.id),['osm-node-104']);
});

test('Bin search combines saved/radius filters with stable order and unknown distances',()=>{
 const bins=[...binFixtures(),{id:'unknown',name:'A thiếu tọa độ',categories:[],kind:'collection_point'}];
 const nearby=filterBinPlaces(bins,{origin:a,maxDistance:200});
 assert.ok(nearby.every(place=>place.distance!==null&&place.distance<=200));assert.equal(nearby.some(place=>place.id==='unknown'),false);
 assert.deepEqual(filterBinPlaces(bins,{origin:a,maxDistance:200,material:'batteries'}),[]);
 assert.deepEqual(filterBinPlaces(bins,{savedOnly:true,savedIds:['osm-node-104'],material:'batteries'}).map(p=>p.id),['osm-node-104']);
 assert.equal(filterBinPlaces(bins,{origin:a}).at(-1).id,'unknown');
 assert.equal(filterBinPlaces(bins,{maxDistance:200,sort:'name'})[0].id,'unknown');
 const tied=[{id:'b',name:'Cùng tên',coords:a},{id:'a',name:'Cùng tên',coords:a}];
 assert.deepEqual(filterBinPlaces(tied,{origin:a}).map(p=>p.id),['a','b']);
 assert.deepEqual(filterBinPlaces(tied.toReversed(),{origin:a}).map(p=>p.id),['a','b']);
 assert.deepEqual(filterPlaces(tied,{origin:a}).map(p=>p.id),['a','b']);
});

test('Legacy places retain uncertainty and new kind-only places can be added',()=>{
 assert.equal(getPlaceKind({source:'custom',categories:['recycle']}),'collection_point');
 assert.equal(getPlaceKind({amenity:'waste_basket'}),'litter_bin');
 assert.deepEqual(getPlaceMaterialIds({categories:['hazardous','recycle']}),[]);
 assert.deepEqual(getPlaceMaterialIds({categories:['organic']}),['organic']);
 assert.deepEqual(getPlaceMaterialIds({acceptedMaterials:['Pin','Giày dép']}),['batteries','textiles']);
 assert.deepEqual(getPlaceMaterialIds({materialIds:[],categories:['organic']}),[]);
 assert.equal(filterBinPlaces([{id:'old',name:'Điểm pin cũ',categories:['hazardous']}],{query:'pin'}).length,0);
 assert.equal(filterBinPlaces([{id:'old',name:'Điểm cũ',categories:['recycle']}],{query:'tai che'}).length,1);
 assert.equal(validatePlace({name:'Thùng vừa ghi nhận',addr:'Trần Phú',categories:[],kind:'litter_bin'}),null);
 assert.match(validatePlace({name:'Điểm cũ',addr:'Trần Phú',categories:[]}),/vật liệu/);
 assert.match(validatePlace({name:'Điểm sai',addr:'Trần Phú',categories:[],kind:'invented'}),/vật liệu/);
 assert.equal(BIN_KINDS.length,5);assert.equal(BIN_MATERIALS.length,9);
 assert.equal(getBinVisual({kind:'litter_bin'}).icon,'trash-outline');assert.equal(getBinVisual({kind:'recycling_container',materialIds:['batteries']}).icon,'battery-charging-outline');
});

test('Private observations are explicit filters and never change discovery facts',()=>{
 const bins=binFixtures(),observations={'osm-node-101':{status:'full',note:'Tôi thấy sáng nay',observedAt:'2026-12-11T01:00:00.000Z'},'osm-node-102':{status:'invented'}};
 const all=filterBinPlaces(bins,{observations});assert.equal(all.length,bins.length);assert.equal(bins[0].observation,undefined);assert.equal(bins[0].status,undefined);
 const full=filterBinPlaces(bins,{observations,observedStatus:'full'});assert.equal(full.length,1);assert.equal(full[0].observation.status,'full');assert.notEqual(full[0].observation,observations['osm-node-101']);
 assert.equal(filterBinPlaces(bins,{observations,observedStatus:'unknown'}).length,bins.length-1);
});

test('Discovery radius is strict and result-limit responses are marked partial',async()=>{
 const center={latitude:15.9,longitude:108};
 const fetcher=async()=>new Response(JSON.stringify({elements:[binNode(700,{amenity:'waste_basket'},center),binNode(701,{amenity:'waste_basket'},{latitude:15.91,longitude:108})]}));
 const results=await discoverRecycling(center,1000,{fetcher});assert.deepEqual(results.places.map(p=>p.id),['osm-node-700']);
 const many=Array.from({length:100},(_,i)=>binNode(800+i,{amenity:'waste_basket'},center));
 const limited=await discoverRecycling(center,1500,{fetcher:async()=>new Response(JSON.stringify({elements:many}))});assert.equal(limited.partial,true);assert.equal(limited.places.length,100);
});

const responseWithBins=(center=a,id=1001)=>new Response(JSON.stringify({elements:[binNode(id,{amenity:'waste_basket',waste:'trash'},center)]}));
const never=()=>new Promise(()=>{});

test('Hard deadlines end hung fetch, stream reads and text reads even when AbortSignal is ignored',{timeout:1500},async()=>{
 const started=Date.now();let transportSignal,streamCancelled=0;
 await assert.rejects(fetchMapJson('https://fixture.invalid',{service:'discovery',timeout:20,fetcher:(_,options)=>{transportSignal=options.signal;return never();}}),error=>error.name==='TimeoutError'&&error.service==='discovery'&&error.code==='timeout');
 assert.equal(transportSignal.aborted,true);
 await assert.rejects(fetchMapJson('https://fixture.invalid',{timeout:20,fetcher:async()=>({ok:true,status:200,headers:new Headers(),body:{getReader:()=>({read:never,cancel:()=>{streamCancelled++;return never();},releaseLock(){}})}})}),error=>error.name==='TimeoutError');
 assert.equal(streamCancelled,1);
 await assert.rejects(fetchMapJson('https://fixture.invalid',{timeout:20,fetcher:async()=>({ok:true,status:200,headers:new Headers(),text:never})}),error=>error.name==='TimeoutError');
 assert.ok(Date.now()-started<1000);
});

test('Caller cancellation settles promptly and an already cancelled request never calls transport',{timeout:1500},async()=>{
 let calls=0;const controller=new AbortController();controller.abort();
 await assert.rejects(fetchMapJson('https://fixture.invalid',{signal:controller.signal,fetcher:()=>{calls++;return never();}}),error=>error.name==='AbortError');assert.equal(calls,0);
 const active=new AbortController();const request=fetchMapJson('https://fixture.invalid',{service:'address',signal:active.signal,timeout:1000,fetcher:never});
 const rejected=assert.rejects(request,error=>error.name==='AbortError'&&error.code==='aborted'&&error.service==='address');
 active.abort();await rejected;
});

test('HTTP errors identify their service and parse Retry-After seconds or HTTP dates',async()=>{
 const now=Date.parse('2026-12-11T10:00:00Z');
 for(const header of ['120','Fri, 11 Dec 2026 10:02:00 GMT']){
  await assert.rejects(fetchMapJson('https://fixture.invalid',{service:'discovery',now:()=>now,fetcher:async()=>new Response('',{status:429,headers:{'Retry-After':header}})}),error=>error.code==='rate_limit'&&error.status===429&&error.retryAfterMs===120000&&error.retryAt===now+120000&&/Nguồn điểm thu gom OSM/.test(error.message));
 }
 await assert.rejects(fetchMapJson('https://fixture.invalid',{service:'route',fetcher:async()=>new Response('',{status:403})}),error=>error.code==='denied'&&error.service==='route'&&error.status===403&&/vẽ đường/.test(error.message));
 await assert.rejects(fetchMapJson('https://fixture.invalid',{service:'address',fetcher:async()=>{throw new TypeError('Failed to fetch');}}),error=>error.code==='network'&&error.service==='address'&&/tìm địa chỉ/.test(error.message));
});

test('Malformed or timed-out source payloads never become a successful empty search',()=>{
 for(const payload of [null,[],{}, {elements:null}])assert.throws(()=>parseRecyclingPlaces(payload),error=>error.code==='invalid_response'&&error.service==='discovery');
 assert.throws(()=>parseRecyclingPlaces({elements:[],remark:'runtime error: Query timed out'}),error=>error.code==='timeout');
 assert.throws(()=>parseRecyclingPlaces({elements:[],remark:'runtime error: out of memory'}),error=>error.code==='upstream');
 assert.throws(()=>parseRecyclingPlaces({elements:[binNode(1100,{amenity:'waste_basket'})],remark:'IP banned'}),error=>error.code==='denied');
 assert.deepEqual(parseRecyclingPlaces({elements:[]}),[]);
 assert.throws(()=>parseAddressResults({}),error=>error.code==='invalid_response'&&error.service==='address');assert.deepEqual(parseAddressResults({features:[]}),[]);
 assert.throws(()=>parseDrivingRoute(null),error=>error.code==='invalid_response'&&error.service==='route');
});

test('Denied discovery enters cooldown and manual refresh cannot bypass it',async()=>{
 let clock=1900000000000,calls=0;const urls=[];
 const fetcher=async url=>{urls.push(url);calls++;return calls===1?new Response('',{status:403}):responseWithBins(a);};
 const options={fetcher,now:()=>clock};
 await assert.rejects(discoverRecycling(a,1000,options),error=>error.code==='denied'&&error.retryAfterMs===300000&&error.retryAt===clock+300000);
 assert.equal(getDiscoveryStatus(options).blocked,true);assert.equal(getDiscoveryStatus(options).code,'denied');
 await assert.rejects(discoverRecycling(b,1000,{...options,forceRefresh:true}),error=>error.code==='cooldown'&&error.reason==='denied');assert.equal(calls,1);
 clock+=300001;const result=await discoverRecycling(a,1000,options);assert.equal(result.places.length,1);assert.equal(calls,2);
 assert.equal(new URL(urls[0]).origin,new URL(urls[1]).origin);
 clock+=3001;assert.equal(getDiscoveryStatus(options).blocked,false);
});

test('Rate-limit cooldown respects Retry-After and no retry runs automatically',async()=>{
 let clock=1900001000000,calls=0;const fetcher=async()=>{calls++;return calls===1?new Response('',{status:429,headers:{'Retry-After':'90'}}):responseWithBins(a);};
 const options={fetcher,now:()=>clock};
 await assert.rejects(discoverRecycling(a,1000,options),error=>error.code==='rate_limit'&&error.retryAt===clock+90000);
 clock+=89000;await assert.rejects(discoverRecycling(a,1000,{...options,forceRefresh:true}),error=>error.code==='cooldown');assert.equal(calls,1);
 clock+=1001;assert.equal(getDiscoveryStatus(options).blocked,false);assert.equal(calls,1);
 await discoverRecycling(a,1000,options);assert.equal(calls,2);
});

test('Nearby cache reuse preserves fetched time and reports the actual covered radius',async()=>{
 let clock=1900002000000,calls=0;const fetcher=async()=>{calls++;return responseWithBins(a);};const options={fetcher,now:()=>clock};
 const first=await discoverRecycling(a,1000,options);const moved={latitude:a.latitude+0.0008,longitude:a.longitude};clock+=500;
 const nearby=await discoverRecycling(moved,1000,options);
 assert.equal(calls,1);assert.equal(nearby.cached,true);assert.equal(nearby.cacheReason,'nearby');assert.equal(nearby.partial,true);assert.equal(nearby.coverage.complete,false);
 assert.ok(nearby.coverage.radius>850&&nearby.coverage.radius<1000);assert.equal(nearby.fetchedAt,first.fetchedAt);assert.deepEqual(nearby.center,moved);assert.match(nearby.notice,/chưa được tải đầy đủ/);
 const inside=await discoverRecycling(moved,500,options);assert.equal(inside.cacheReason,'covered');assert.equal(inside.coverage.complete,true);assert.equal(inside.partial,false);assert.equal(calls,1);
 await assert.rejects(discoverRecycling(moved,1000,{...options,forceRefresh:true}),error=>error.code==='cooldown');assert.equal(calls,1);
 clock+=3001;const fresh=await discoverRecycling(moved,1000,{...options,forceRefresh:true});assert.equal(fresh.cached,false);assert.equal(fresh.coverage.complete,true);assert.equal(calls,2);
 clock+=300001;await discoverRecycling(moved,1000,options);assert.equal(calls,3);
});

test('Empty cache needs complete area coverage; failed refresh leaves real cached points intact',async()=>{
 let clock=1900003000000,calls=0;const moved={latitude:a.latitude+0.0008,longitude:a.longitude};
 const fetcher=async()=>{calls++;if(calls===1)return new Response('{"elements":[]}');if(calls===2)return responseWithBins(moved,1200);return new Response('',{status:503});};
 const options={fetcher,now:()=>clock};await discoverRecycling(a,1000,options);clock+=3001;
 const found=await discoverRecycling(moved,1000,options);assert.equal(found.cached,false);assert.equal(found.places.length,1);assert.equal(calls,2);
 clock+=3001;await assert.rejects(discoverRecycling(moved,1000,{...options,forceRefresh:true}),error=>error.code==='upstream');
 const retained=await discoverRecycling(moved,1000,options);assert.equal(retained.cached,true);assert.deepEqual(retained.places.map(p=>p.id),['osm-node-1200']);assert.equal(retained.fetchedAt,found.fetchedAt);assert.equal(calls,3);
});

test('Partial data stays partial after cache reuse and a truncated empty subset throws',async()=>{
 let clock=1900004000000;const many=Array.from({length:100},(_,i)=>binNode(1300+i,{amenity:'waste_basket'},a));
 const fetcher=async()=>new Response(JSON.stringify({elements:many}));const options={fetcher,now:()=>clock};
 const first=await discoverRecycling(a,1000,options);assert.equal(first.partial,true);assert.equal(first.coverage.complete,true);
 const cached=await discoverRecycling(a,500,options);assert.equal(cached.cached,true);assert.equal(cached.partial,true);assert.match(cached.notice,/một phần/);
 const privateRows=many.map(row=>({...row,tags:{...row.tags,access:'private'}}));
 await assert.rejects(discoverRecycling(a,1000,{fetcher:async()=>new Response(JSON.stringify({elements:privateRows}))}),error=>error.code==='upstream');
 await assert.rejects(discoverRecycling(a,1000,{fetcher:async()=>new Response('{"elements":[],"remark":"runtime error: Query timed out"}')}),error=>error.code==='timeout');
});

test('Identical in-flight discovery is shared and cancelling one subscriber keeps the other alive',{timeout:1500},async()=>{
 let calls=0,resolveResponse,upstreamSignal;
 const fetcher=(_,options)=>{calls++;upstreamSignal=options.signal;return new Promise(resolve=>{resolveResponse=resolve;});};
 const firstController=new AbortController(),secondController=new AbortController();
 const first=discoverRecycling(a,1000,{fetcher,signal:firstController.signal});
 const second=discoverRecycling(a,1000,{fetcher,signal:secondController.signal});
 const cancelled=assert.rejects(first,error=>error.name==='AbortError');await Promise.resolve();assert.equal(calls,1);
 firstController.abort();await cancelled;assert.equal(upstreamSignal.aborted,false);
 resolveResponse(responseWithBins(a));const result=await second;assert.equal(result.places.length,1);assert.equal(result.deduplicated,true);assert.equal(calls,1);
});

test('Cancelling every subscriber releases a hung request without imposing source-error cooldown',{timeout:1500},async()=>{
 let clock=1900005000000,calls=0,upstreamSignal;const fetcher=(_,options)=>{calls++;upstreamSignal=options.signal;return calls===1?never():Promise.resolve(responseWithBins(a));};
 const controller=new AbortController(),options={fetcher,now:()=>clock};
 const request=discoverRecycling(a,1000,{...options,signal:controller.signal});const cancelled=assert.rejects(request,error=>error.name==='AbortError');
 await Promise.resolve();controller.abort();await cancelled;assert.equal(upstreamSignal.aborted,true);
 await new Promise(resolve=>setImmediate(resolve));clock+=3001;assert.equal(getDiscoveryStatus(options).blocked,false);
 const result=await discoverRecycling(a,1000,options);assert.equal(result.places.length,1);assert.equal(calls,2);
});

test('Discovery, address and route calls use bounded cancellable deadlines and distinct errors',{timeout:1500},async()=>{
 await assert.rejects(discoverRecycling(a,1000,{fetcher:never,timeout:15}),error=>error.name==='TimeoutError'&&error.service==='discovery'&&error.retryAfterMs>=20000);
 await assert.rejects(searchMapAddress('Đường thử deadline',{fetcher:never,timeout:15}),error=>error.name==='TimeoutError'&&error.service==='address');
 await assert.rejects(fetchDrivingRoute(a,b,[],{fetcher:never,timeout:15}),error=>error.name==='TimeoutError'&&error.service==='route');
});

test('Pedestrian routes use the separate walking profile and preserve route metadata',async()=>{
 const modes=[
  ['walking','routed-foot'],
 ];
 const fake={code:'Ok',routes:[{distance:850,duration:660,geometry:{coordinates:[[a.longitude,a.latitude],[b.longitude,b.latitude]]},legs:[{steps:[{distance:850,duration:660,name:'Vỉa hè',maneuver:{type:'depart'}}]}]}]};
 for(const [mode,profile] of modes){
  const url=transportRouteUrl(a,b,[],mode);
  assert.match(url,new RegExp(profile+'\\/route\\/v1\\/driving'));
  let called='';
  const route=await fetchTransportRoute(a,b,[],mode,{fetcher:async url=>{called=url;return new Response(JSON.stringify(fake));}});
  assert.equal(called,url);
  assert.equal(route.mode,mode);
  assert.equal(route.distance,850);
  assert.equal(route.steps.length,1);
  assert.equal(route.coordinates.length,2);
 }
 const driving=transportRouteUrl(a,b,[],'driving');
 assert.equal(driving,drivingRouteUrl(a,b));
 assert.doesNotMatch(driving,/routed-(bike|foot)/);
 assert.throws(()=>transportRouteUrl(a,b,[],'transit'),/chưa hỗ trợ/);
 assert.throws(()=>transportRouteUrl(null,b,[],'walking'),/tọa độ/);
});

test('Motorcycle uses its own routing profile instead of bicycle or car', async()=>{
 const {TRAVEL_MODES,normalizeTravelMode}=await import('../src/services/places.js');
 assert.equal(TRAVEL_MODES.find(x=>x.id==='motorcycle')?.label,'Xe máy');
 assert.equal(TRAVEL_MODES.find(x=>x.id==='bicycling'),undefined);
 assert.equal(normalizeTravelMode('bicycling'),'motorcycle');
 assert.equal(new URL(mapsDirectionsUrl({place:{id:'b',coords:b},origin:a,mode:'motorcycle'})).searchParams.get('travelmode'),'two-wheeler');
 const stop={coords:{latitude:16.0600,longitude:108.2070}};
 const fake={code:'Ok',routes:[{distance:1250,duration:240,geometry:{coordinates:[[a.longitude,a.latitude],[b.longitude,b.latitude]]},legs:[{steps:[{distance:1250,duration:240,maneuver:{type:'depart'}}]}]}]};
 let requests=0;
 const route=await fetchTransportRoute(a,b,[stop],'motorcycle',{fetcher:async (url,options)=>{
   requests++;
   assert.match(url,/\/route$/);
   assert.doesNotMatch(url,/routed-bike|\/route\/v1\/driving/);
   assert.equal(options.method,'POST');
   assert.equal(options.headers['X-Client-Id'],'github.com/lethanhvu005/UX-UI');
   const body=JSON.parse(options.body);
   assert.equal(body.costing,'motorcycle');
   assert.equal(body.format,'osrm');
   assert.equal(body.shape_format,'geojson');
   assert.deepEqual(body.locations.map(({lat,lon})=>[lat,lon]),[[a.latitude,a.longitude],[stop.coords.latitude,stop.coords.longitude],[b.latitude,b.longitude]]);
   return new Response(JSON.stringify(fake));
 }});
 assert.equal(requests,1);
 assert.equal(route.mode,'motorcycle');
 assert.equal(route.source,'Valhalla / OpenStreetMap');
 assert.equal(route.coordinates.length,2);
 assert.equal(route.duration,240);
 assert.throws(()=>transportRouteUrl(a,b,[],'bicycling'),/chưa hỗ trợ/);
 await assert.rejects(fetchTransportRoute(a,b,[],'motorcycle',{fetcher:async()=>new Response('Unavailable',{status:503})}),error=>error.service==='route');
});
