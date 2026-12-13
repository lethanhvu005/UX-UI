import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Linking, Platform, ScrollView, Share, StyleSheet, TextInput, View, useWindowDimensions } from '../primitives';
import * as Location from 'expo-location';
import { C, z } from '../theme';
import { Btn, Icon, Overlay, Press, Screen, Txt, useBottomNavPadding } from '../ui';
import { useNav, useStore } from '../nav';
import { RecyclingMap } from '../components/RecyclingMap';
import { MapPointPicker } from '../components/MapPointPicker';
import { DA_NANG_SAMPLE_BINS, MAP_SAMPLE_REGIONS, refreshSampleBinName } from '../data/sampleBins';
import { BinIcon } from '../components/BinIcon';
import { BinChoice, BinFilters, BinLegend, BinObservationEditor, ObservationBadge, materialSummary } from '../components/BinExplorerTools';
import { BIN_KINDS, BIN_MATERIALS, filterBinPlaces, getPlaceKind, getPlaceMaterialIds } from '../services/binCatalog';
import { DEFAULT_VIEW, fitCoordinates } from '../services/mapMath';
import { fetchCollectionPoints } from '../services/collectionPoints';
import { discoverRecycling, getDiscoveryStatus, durationLabel, fetchTransportRoute, routeDistanceLabel, searchMapAddress } from '../services/mapNetwork';
import { distanceLabel, distanceMeters, mapsDirectionsUrl, mapsSearchUrl, PLACE_CATEGORIES, SAMPLE_PLACES, TRAVEL_MODES, validCoordinates, validatePlace } from '../services/places';

const sourceLabel = place => place.sample ? 'Chưa xác minh' : place.source === 'osm' ? 'OpenStreetMap' : place.source === 'server' ? (place.verified ? 'Dữ liệu máy chủ · đã xác minh' : 'Dữ liệu máy chủ · chưa xác minh') : 'Địa điểm của bạn';
const unique = values => [...new Map(values.filter(Boolean).map(value=>[value.id,value])).values()];
export function MapScreen() {
  const nav=useNav(), store=useStore(), preferences=store.mapPreferences??{};
  const {height}=useWindowDimensions();
  const compactMap=height<740;
  const bottomPadding=useBottomNavPadding();
  const [viewport,setViewport]=useState(validCoordinates(preferences.viewport)?preferences.viewport:MAP_SAMPLE_REGIONS[0].viewport);
  const [mode,setMode]=useState('map');
  const [query,setQuery]=useState('');
  const [searchMode,setSearchMode]=useState('bins');
  const [category,setCategory]=useState(nav.route.params?.category??'all');
  const [kind,setKind]=useState('all');
  const [material,setMaterial]=useState('all');
  const [maxDistance,setMaxDistance]=useState(null);
  const [sort,setSort]=useState('distance');
  const [observedStatus,setObservedStatus]=useState('all');
  const [savedOnly,setSavedOnly]=useState(false);
  const [discovery,setDiscovery]=useState(preferences.discovery??null);
  const [serverPoints,setServerPoints]=useState(null);
  const [radius,setRadius]=useState(1000);
  const [showSamples,setShowSamples]=useState(preferences.showSampleBins!==false);
  const [toolsOpen,setToolsOpen]=useState(false);
  const [areaOpen,setAreaOpen]=useState(false);
  const [selectedArea,setSelectedArea]=useState(null);
  const [discoveryStatus,setDiscoveryStatus]=useState(()=>getDiscoveryStatus());
  const [initialPoint,setInitialPoint]=useState(null);
  const [loading,setLoading]=useState(false);
  const [addresses,setAddresses]=useState([]);
  const [searching,setSearching]=useState(false);
  const [selected,setSelected]=useState(null);
  const [clusterPickerOpen,setClusterPickerOpen]=useState(false);
  const [origin,setOrigin]=useState(null);
  const [originSource,setOriginSource]=useState(null);
  const [locating,setLocating]=useState(false);
  const [blocked,setBlocked]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [modal,setModal]=useState(null);
  const [editing,setEditing]=useState(null);
  const [route,setRoute]=useState(null);
  const [routing,setRouting]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const mounted=useRef(true), active=useRef({discover:null,search:null,route:null}), locatingRef=useRef(false), opening=useRef(false), nearbyRequest=useRef(0), draftPlace=useRef(null);
  const savedIds=preferences.savedPlaceIds??[];
  const travelMode=TRAVEL_MODES.some(m=>m.id===preferences.mode)?preferences.mode:'driving';
  const legacy=SAMPLE_PLACES.filter(p=>savedIds.includes(p.id)||(preferences.stops??[]).includes(p.id));
  const allPlaces=unique([...(serverPoints === null ? DA_NANG_SAMPLE_BINS : []),...(preferences.stopPlaces??[]),...(store.customPlaces??[]),...(preferences.savedPlaces??[]),...(discovery?.places??[]),...legacy,...(serverPoints ?? [])]).map(refreshSampleBinName);
  const observations=store.binObservations??{};
  const distanceBasis=origin?(originSource==='gps'?'Vị trí của bạn':'Điểm xuất phát'):'Tâm bản đồ';
  const selectedPlace=allPlaces.find(p=>p.id===selected?.id)??selected;
  const stops=(preferences.stops??[]).map(id=>allPlaces.find(p=>p.id===id)).filter(p=>p&&p.id!==selectedPlace?.id).slice(0,3);
  const visiblePlaces=allPlaces.filter(place=>!place.sample||showSamples||(savedOnly&&savedIds.includes(place.id)));
  const places=filterBinPlaces(category==='all'?visiblePlaces:visiblePlaces.filter(place=>place.categories?.includes(category)),{query:searchMode==='bins'?query:'',kind,material,savedOnly,savedIds,origin:origin??viewport,maxDistance,sort,observations,observedStatus});
  const filteredSelected=places.find(place=>place.id===selectedPlace?.id);
  const activeFilterCount=[kind!=='all',material!=='all',maxDistance!==null,sort!=='distance',observedStatus!=='all',category!=='all',savedOnly].filter(Boolean).length;
  const changeQuery=value=>{active.current.search?.abort();setSearching(false);setQuery(value);setAddresses([]);setSelected(null);};
  const clearFilters=()=>{setKind('all');setMaterial('all');setMaxDistance(null);setSort('distance');setObservedStatus('all');setCategory('all');setSavedOnly(false);changeQuery('');};
  const applyFilters=next=>{setKind(next.kind);setMaterial(next.material);setMaxDistance(next.maxDistance);setSort(next.sort);setObservedStatus(next.observedStatus);setCategory(next.category);setSavedOnly(next.savedOnly);setSelected(null);setModal(null);};
  const updatePreferences=patch=>store.update(s=>({mapPreferences:{...(s.mapPreferences??{}),...patch}}));
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;Object.values(active.current).forEach(c=>c?.abort());};},[]);
  useEffect(()=>{
    let live=true;
    const controller=new AbortController();
    async function refresh(){
      try{const points=await fetchCollectionPoints({signal:controller.signal});if(live)setServerPoints(points);}
      catch{/* Retain last successful server snapshot, or offline demo points. */}
    }
    refresh();
    const timer=setInterval(refresh,15000);
    return()=>{live=false;controller.abort();clearInterval(timer);};
  },[]);
  useEffect(()=>{
    if(discoveryStatus.retryAt<=Date.now())return;
    const timer=setInterval(()=>{const status=getDiscoveryStatus();setDiscoveryStatus(status);if(!status.blocked)clearInterval(timer);},1000);
    return()=>clearInterval(timer);
  },[discoveryStatus.retryAt]);
  const cooldownSeconds=Math.max(0,Math.ceil((discoveryStatus.retryAt-Date.now())/1000));
  const cancelRoute=()=>{active.current.route?.abort();setRouting(false);setRoute(null);};
  const back=()=>{
    nearbyRequest.current+=1;
    if(modal){setModal(null);return;}
    if(mode==='detail'||mode==='route'){cancelRoute();setMode('map');setExpanded(false);return;}
    if(addresses.length){setAddresses([]);return;}
    nav.back();
  };
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(modal||mode==='detail'||mode==='route'||addresses.length){back();return true;}return false;});return()=>sub.remove();},[modal,mode,addresses.length]);
  const moveCamera=next=>{nearbyRequest.current+=1;setViewport(next);};
  const saveCamera=next=>{nearbyRequest.current+=1;setViewport(next);updatePreferences({viewport:next});};
  const locate=async()=>{
    if(locatingRef.current)return null;
    locatingRef.current=true;setLocating(true);setError('');let timeout;
    try{
      const permission=await Location.requestForegroundPermissionsAsync();
      if(!permission.granted){setBlocked(!permission.canAskAgain);throw new Error('Chưa được cấp quyền vị trí. Bạn có thể chọn điểm xuất phát trên bản đồ.');}
      if(!await Location.hasServicesEnabledAsync())throw new Error('Hãy bật Dịch vụ định vị trên thiết bị.');
      const position=await Promise.race([Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Chưa lấy được vị trí. Hãy thử lại hoặc chọn trên bản đồ.')),15000);})]);
      const next={latitude:position.coords.latitude,longitude:position.coords.longitude};
      if(mounted.current)setBlocked(false);
      return next;
    }catch(cause){if(mounted.current)setError(cause.message||'Không lấy được vị trí.');return null;}
    finally{clearTimeout(timeout);locatingRef.current=false;if(mounted.current)setLocating(false);}
  };
  const discover=async(position,options={})=>{
    active.current.discover?.abort();const controller=new AbortController();active.current.discover=controller;
    setLoading(true);setError('');setNotice('');const point=validCoordinates(position)?position:viewport;const center={latitude:point.latitude,longitude:point.longitude};
    try{
      const result=await discoverRecycling(center,radius,{signal:controller.signal,forceRefresh:!!options.forceRefresh});
      if(!mounted.current||controller.signal.aborted)return;
      setDiscovery(result);setAddresses([]);updatePreferences({discovery:result});
      setNotice(result.notice||(result.places.length?`OpenStreetMap: ${result.places.length} thùng rác / điểm thu gom${result.partial?' · dữ liệu một phần':''}. Bộ lọc của bạn vẫn được giữ.`:'OpenStreetMap chưa ghi nhận thùng rác trong khu vực này. Bạn có thể xem các vị trí hiện có hoặc thêm địa điểm mình biết.'));
    }catch(cause){
      // A temporary Overpass outage must not cover an already populated map
      // with a large warning. Keep existing points and show an actionable
      // error only when there are no places available.
      if(mounted.current&&cause.name!=='AbortError'&&visiblePlaces.length===0)setError(cause.message);
    }
    finally{if(mounted.current&&active.current.discover===controller){setLoading(false);setDiscoveryStatus(getDiscoveryStatus());}}
  };
  const cancelDiscovery=()=>{active.current.discover?.abort();setLoading(false);setNotice('Đã dừng tìm địa điểm. Bạn vẫn có thể chọn điểm hoặc xem dữ liệu đã có.');};
  const toggleSamples=()=>{const next=!showSamples;setShowSamples(next);updatePreferences({showSampleBins:next});setSelected(null);setNotice('');};
  const focusSampleRegion=region=>{setSelectedArea(region.id);setAreaOpen(false);clearFilters();cancelRoute();setSelected(null);setMode('map');setSearchMode('bins');setShowSamples(true);setViewport(region.viewport);updatePreferences({viewport:region.viewport,showSampleBins:true});setError('');setNotice('');};
  const findNearby=async()=>{const request=++nearbyRequest.current;const coords=await locate();if(coords&&mounted.current&&request===nearbyRequest.current){setOrigin(coords);setOriginSource('gps');setViewport({...coords,zoom:16});updatePreferences({viewport:{...coords,zoom:16}});cancelRoute();await discover(coords);}};
  const searchAddress=async()=>{
    if(searching)return;active.current.search?.abort();const controller=new AbortController();active.current.search=controller;
    setSearching(true);setError('');
    try{const results=await searchMapAddress(query,{signal:controller.signal});if(mounted.current&&!controller.signal.aborted){setAddresses(results);setNotice(results.length?'Chọn địa chỉ để di chuyển bản đồ.':'Không tìm thấy địa chỉ. Thử thêm tên tỉnh hoặc thành phố.');}}
    catch(cause){if(mounted.current&&cause.name!=='AbortError')setError(cause.message);}
    finally{if(mounted.current&&active.current.search===controller)setSearching(false);}
  };
  const openUrl=async url=>{if(opening.current)return;opening.current=true;try{await Linking.openURL(url);}catch{setError('Không mở được liên kết bản đồ. Hãy thử lại.');}finally{opening.current=false;}};
  const submitSearch=()=>{if(searchMode==='address')searchAddress();else{setAddresses([]);setSelected(null);setNotice(`${places.length} địa điểm khớp tìm kiếm trong dữ liệu đã tải. Bạn có thể tìm thêm quanh bản đồ.`);}};
  const searchExternal=()=>openUrl(mapsSearchUrl(query.trim()||'thùng rác điểm thu gom tái chế',viewport));
  const choosePlace=(place,next='map')=>{nearbyRequest.current+=1;setSelected(place);setMode(next);setError('');setNotice('');cancelRoute();setExpanded(false);if(validCoordinates(place.coords))setViewport({...place.coords,zoom:16});};
  const toggleSaved=place=>store.update(s=>{
    const prefs=s.mapPreferences??{}, ids=prefs.savedPlaceIds??[], wasSaved=ids.includes(place.id);
    return{mapPreferences:{...prefs,savedPlaceIds:wasSaved?ids.filter(id=>id!==place.id):[...ids,place.id],savedPlaces:wasSaved?(prefs.savedPlaces??[]).filter(p=>p.id!==place.id):unique([place,...(prefs.savedPlaces??[])])}};
  });
  const savePlace=async form=>{
    if(!editing&&!draftPlace.current)draftPlace.current={id:`place-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,createdAt:new Date().toISOString()};
    const item={...form,id:editing?.id??draftPlace.current.id,source:'custom',sample:false,createdAt:editing?.createdAt??draftPlace.current?.createdAt??new Date().toISOString()};
    const result=await store.update(s=>{const existing=s.customPlaces??[];return{customPlaces:existing.some(p=>p.id===item.id)?existing.map(p=>p.id===item.id?item:p):[item,...existing],mapPreferences:{...(s.mapPreferences??{}),savedPlaces:(s.mapPreferences?.savedPlaces??[]).map(p=>p.id===item.id?item:p),stopPlaces:(s.mapPreferences?.stopPlaces??[]).map(p=>p.id===item.id?item:p)}};});
    if(!result?.ok)return result?.message||'Chưa lưu được địa điểm. Hãy thử lại.';
    if(mounted.current){setSelected(item);setViewport({...item.coords,zoom:16});setModal(null);setMode('detail');setEditing(null);setError('');setBlocked(false);setNotice('Đã lưu địa điểm trên thiết bị.');}
    return null;
  };
  const deletePlace=async()=>{
    const id=selectedPlace.id;const result=await store.update(s=>{const nextObservations={...(s.binObservations??{})};delete nextObservations[id];return{customPlaces:(s.customPlaces??[]).filter(p=>p.id!==id),placeNotes:{...(s.placeNotes??{}),[id]:[]},binObservations:nextObservations,mapPreferences:{...(s.mapPreferences??{}),savedPlaces:(s.mapPreferences?.savedPlaces??[]).filter(p=>p.id!==id),savedPlaceIds:(s.mapPreferences?.savedPlaceIds??[]).filter(value=>value!==id),stops:(s.mapPreferences?.stops??[]).filter(value=>value!==id),stopPlaces:(s.mapPreferences?.stopPlaces??[]).filter(p=>p.id!==id)}};});
    if(!result?.ok){setError(result?.message||'Chưa xóa được địa điểm.');return;}setSelected(null);setModal(null);setMode('map');
  };
  const saveObservation=async(place,observation)=>{const result=await store.update(s=>{const next={...(s.binObservations??{})};if(observation)next[place.id]=observation;else delete next[place.id];return{binObservations:next};});return result?.ok?null:result?.message||'Chưa lưu được ghi nhận. Hãy thử lại.';};
  const drawRoute=async()=>{
    if(travelMode==='transit'){directions();return;}
    if(travelMode==='driving'&&(preferences.avoid??[]).length){setError('Tùy chọn tránh đường chỉ được áp dụng khi mở Google Maps. Bỏ bộ lọc tránh đường để vẽ tuyến trong app.');return;}
    if(!origin){setModal('origin');return;}
    active.current.route?.abort();const controller=new AbortController();active.current.route=controller;setRouting(true);setRoute(null);setError('');
    try{const result=await fetchTransportRoute(origin,selectedPlace.coords,stops,travelMode,{signal:controller.signal});if(mounted.current&&!controller.signal.aborted){setRoute(result);setViewport(fitCoordinates(result.coordinates,390,330));setNotice('');}}
    catch(cause){if(mounted.current&&cause.name!=='AbortError')setError(cause.message);}
    finally{if(mounted.current&&active.current.route===controller)setRouting(false);}
  };
  const directions=()=>openUrl(mapsDirectionsUrl({place:selectedPlace,origin,mode:travelMode,stops,avoid:preferences.avoid??[]}));
  const shareRoute=async()=>{try{await Share.share({title:`Lộ trình tới ${selectedPlace.name}`,message:`${selectedPlace.name}\n${selectedPlace.addr}\n${mapsDirectionsUrl({place:selectedPlace,mode:travelMode,stops,avoid:preferences.avoid??[]})}`});}catch{setError('Chưa chia sẻ được lộ trình.');}};
  const toggleStop=id=>{const list=preferences.stops??[];const next=list.includes(id)?list.filter(p=>p!==id):[...stops.map(p=>p.id),id].slice(0,3);updatePreferences({stops:next,stopPlaces:next.map(value=>allPlaces.find(p=>p.id===value)).filter(Boolean)});cancelRoute();};
  const newPlace=()=>{nearbyRequest.current+=1;draftPlace.current=null;setEditing(null);setInitialPoint(null);setError('');setNotice('');setModal('pick-new');};
  const addAtPoint=coords=>{nearbyRequest.current+=1;draftPlace.current=null;setEditing(null);setInitialPoint(coords);setError('');setNotice('');setModal('add');};
  return <Screen active="map" bg="#f3f8f0" topBg="#f3f8f0">
    <View style={st.header}>
      <Press label="Quay lại" onPress={back} style={st.headerButton}><Icon name="chevron-back" size={23}/></Press>
      <View style={{flex:1}}><Txt s={22} w="700">{mode==='route'?'Lộ trình xanh':mode==='detail'?'Chi tiết địa điểm':'Tìm thùng rác'}</Txt><Txt s={10} c="#6a7d65" style={compactMap?{display:'none'}:undefined}>{mode==='route'?'Chọn phương tiện và điểm xuất phát':'Bỏ rác đúng chỗ · Tìm nơi tiếp nhận phù hợp'}</Txt></View>
      <Press label="Ký hiệu thùng rác trên bản đồ" onPress={()=>setModal('legend')} style={{padding:5}}><Icon name="information-circle-outline" size={22} color={C.greenDeep}/></Press>
      <Press label="Thêm điểm thu gom" onPress={newPlace} style={st.addButton}><Icon name="add" size={19} color={C.greenDeep}/><Txt s={11} w="700" c={C.greenDeep}>Thêm</Txt></Press>
    </View>
    {(mode==='map'||mode==='list')&&<>
      <View style={st.searchModes}><Txt s={11} c="#73876a">Tìm theo</Txt>{[['bins','Thùng rác'],['address','Địa chỉ']].map(([id,label])=><Press key={id} label={label} accessibilityState={{selected:searchMode===id}} onPress={()=>{active.current.search?.abort();setSearching(false);setSearchMode(id);setAddresses([]);setQuery('');setSelected(null);setNotice('');}} style={[st.searchMode,searchMode===id&&{backgroundColor:'#dcecd3'}]}><Txt s={11} w={searchMode===id?'700':'500'} c={C.greenDeep}>{label}</Txt></Press>)}</View>
      <View style={st.searchBox}><Icon name="search-outline" size={20} color={C.greenDeep}/><TextInput value={query} onChangeText={changeQuery} onSubmitEditing={submitSearch} placeholder={searchMode==='bins'?'Ví dụ: chai nhựa, pin, tên đường…':'Nhập đường, phường hoặc thành phố…'} accessibilityLabel="Tìm thùng rác, vật liệu hoặc địa chỉ" returnKeyType="search" style={st.searchInput}/>{!!query&&<Press label="Xóa tìm kiếm" onPress={()=>changeQuery('')} style={{padding:5}}><Icon name="close" size={18}/></Press>}<Press label={searchMode==='address'?'Tìm địa chỉ trên bản đồ':'Tìm thùng rác theo từ khóa'} onPress={submitSearch} disabled={searching||(searchMode==='address'?query.trim().length<3:!query.trim())} style={st.searchGo}>{searching?<ActivityIndicator size="small" color="#fff"/>:<Icon name="arrow-forward" size={18} color="#fff"/>}</Press></View>
      <View style={st.toolsHeader}>
        <Press label={toolsOpen?'Thu gọn tùy chọn bản đồ':'Mở tùy chọn bản đồ'} accessibilityState={{expanded:toolsOpen}} onPress={()=>setToolsOpen(value=>!value)} style={st.toolsTrigger}>
          <Icon name="options-outline" size={18} color={C.greenDeep}/>
          <Txt s={12} w="700" c={C.greenDeep} style={{flex:1}}>Tùy chọn bản đồ</Txt>
          {activeFilterCount>0&&<View style={st.toolsCount}><Txt s={10} w="700" c="#fff">{activeFilterCount}</Txt></View>}
          <Icon name={toolsOpen?'chevron-up':'chevron-down'} size={19} color={C.greenDeep}/>
        </Press>
      </View>
      {addresses.length>0&&<ScrollView style={st.addressPanel} keyboardShouldPersistTaps="handled"><Txt s={11} c="#69805e" style={{padding:8}}>Kết quả địa chỉ · Photon / OpenStreetMap</Txt>{addresses.map(item=><Press key={item.id} label={`Đến ${item.name}`} onPress={()=>{nearbyRequest.current+=1;setViewport({...item.coords,zoom:15});setSelected(null);setMode('map');setAddresses([]);setQuery('');setSearchMode('bins');setNotice('Đã đến khu vực. Bấm Tìm quanh đây để tìm thùng rác.');}} style={st.addressRow}><Icon name="location-outline" size={19} color={C.green}/><View style={{flex:1}}><Txt s={13} w="600">{item.name}</Txt><Txt s={10} c="#7a8971" numberOfLines={2}>{item.addr}</Txt></View></Press>)}</ScrollView>}
      {toolsOpen&&<View style={st.toolsPanel}>
      {(!compactMap||!filteredSelected||mode==='list')&&<ScrollView horizontal style={{height:39,flexGrow:0,flexShrink:0}} showsHorizontalScrollIndicator={false} contentContainerStyle={st.filters}>
        <BinChoice label="Mọi vật liệu" active={material==='all'&&category==='all'} onPress={()=>{setMaterial('all');setCategory('all');setSelected(null);}}/>
        {BIN_MATERIALS.map(item=><BinChoice key={item.id} {...item} active={material===item.id} onPress={()=>{setMaterial(material===item.id?'all':item.id);setCategory('all');setSelected(null);}} accessibilityLabel={`Lọc vật liệu ${item.label}`}/>)}
        <BinChoice label="Đã lưu" icon="heart-outline" active={savedOnly} onPress={()=>{setSavedOnly(v=>!v);setSelected(null);}} accessibilityLabel="Chỉ địa điểm đã lưu"/>
      </ScrollView>}
      <View style={st.toolbar}>
        <View style={st.viewSwitcher}>
          {[['map','Bản đồ','map-outline'],['list','Danh sách','list-outline']].map(([id,label,icon])=><Press key={id} label={'Xem '+label.toLowerCase()} accessibilityState={{selected:mode===id}} onPress={()=>setMode(id)} style={[st.viewSwitchItem,mode===id&&st.viewSwitchActive]}><Icon name={icon} size={15} color={mode===id?'#fff':C.greenDeep}/><Txt s={11} w={mode===id?'700':'600'} c={mode===id?'#fff':'#52724d'}>{label}</Txt></Press>)}
        </View>
        <View style={st.toolbarActions}>
          <Press label="Bộ lọc thùng rác" onPress={()=>setModal('filters')} style={[st.filterButton,activeFilterCount>0&&st.filterButtonActive]}><Icon name="options-outline" size={18} color={C.greenDeep}/>{activeFilterCount>0&&<Txt s={10} w="700" c={C.greenDeep}>{activeFilterCount}</Txt>}</Press>
          <Press label="Quanh tôi" onPress={findNearby} disabled={locating||loading} style={[st.locate,(locating||loading)&&{opacity:0.55}]}>{locating?<ActivityIndicator size="small" color={C.greenDeep}/>:<Icon name="locate-outline" size={17} color={C.greenDeep}/>}<Txt s={11} w="700" c={C.greenDeep}>Quanh tôi</Txt></Press>
        </View>
      </View>
      {(!compactMap||!filteredSelected||mode==='list')&&<View style={st.areaWrapper}>
        <Press label="Chọn khu vực trên bản đồ" accessibilityState={{expanded:areaOpen}} onPress={()=>setAreaOpen(open=>!open)} style={[st.areaDropdown,areaOpen&&st.areaDropdownOpen]}>
          <Icon name="location-outline" size={16} color={C.greenDeep}/>
          <Txt s={12} w="700" c={C.greenDeep} style={{flex:1}} numberOfLines={1}>{selectedArea?MAP_SAMPLE_REGIONS.find(region=>region.id===selectedArea)?.label||'Khu vực gần đây':'Khu vực gần đây'}</Txt>
          <Icon name={areaOpen?'chevron-up':'chevron-down'} size={18} color={C.greenDeep}/>
        </Press>
        {areaOpen&&<View style={st.areaMenu}>
          {MAP_SAMPLE_REGIONS.map(region=><Press key={region.id} label={'Chọn '+region.label} onPress={()=>focusSampleRegion(region)} style={[st.areaOption,selectedArea===region.id&&st.areaOptionSelected]}>
            <Icon name="location-outline" size={15} color={C.greenDeep}/>
            <Txt s={12} w={selectedArea===region.id?'700':'500'} c={C.greenDeep} style={{flex:1}}>{region.label}</Txt>
            {selectedArea===region.id&&<Icon name="checkmark" size={17} color={C.greenDeep}/>}
          </Press>)}
          <View style={st.areaDivider}/>
          <Press label="Hiển thị các vị trí chưa xác minh" accessibilityRole="checkbox" accessibilityState={{checked:showSamples}} onPress={toggleSamples} style={st.areaOption}>
            <Icon name={showSamples?'checkbox':'square-outline'} size={17} color={C.greenDeep}/>
            <Txt s={11} c="#61785b">Hiển thị vị trí chưa xác minh</Txt>
          </Press>
        </View>}
      </View>}
      </View>}
      <View style={st.resultsLine}><Txt s={10} c="#6e8064" style={{flex:1}} accessibilityLiveRegion="polite" numberOfLines={1}>{places.length} điểm · {distanceBasis} · đường chim bay{category!=='all'?` · ${PLACE_CATEGORIES.find(row=>row[0]===category)?.[1]??category}`:''}</Txt>{(activeFilterCount>0||(searchMode==='bins'&&!!query))&&<Press label="Xóa bộ lọc" onPress={clearFilters} style={{paddingVertical:4}}><Txt s={10} w="700" c={C.greenDeep}>Xóa lọc</Txt></Press>}</View>
      {mode==='map'&&<View style={{flex:1,minHeight:compactMap?150:210}}><RecyclingMap viewport={viewport} onViewportChange={saveCamera} onLongPress={addAtPoint} markers={places} selectedId={filteredSelected?.id} onSelect={p=>choosePlace(p)} origin={origin} observations={observations} onClusterPickerChange={setClusterPickerOpen} style={{flex:1,minHeight:150}}/>{!clusterPickerOpen&&<View style={st.discoveryDock}><Press label="Đổi bán kính tìm kiếm" onPress={()=>setRadius(r=>r===3000?5000:r===5000?1000:3000)} style={st.radius}><Txt s={11} w="700" c={C.greenDeep}>{radius/1000} km</Txt></Press><Press label={loading?'Hủy tìm địa điểm':'Tìm thùng rác quanh khu vực này'} onPress={loading?cancelDiscovery:()=>discover()} style={st.discoverButton}>{loading?<Icon name="stop-circle-outline" size={17} color="#fff"/>:<Icon name="search-outline" size={17} color="#fff"/>}<Txt s={12} w="700" c="#fff">{loading?'Dừng tìm':'Tìm quanh đây'}</Txt></Press>{!!discovery&&<Press label="Tải mới khu vực này" onPress={()=>discover(null,{forceRefresh:true})} disabled={loading||cooldownSeconds>0} style={st.refreshButton}><Icon name="refresh" size={16} color={C.greenDeep}/>{cooldownSeconds>0&&<Txt s={9} c={C.greenDeep}>{cooldownSeconds}s</Txt>}</Press>}</View>}</View>}
      {mode==='list'?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,paddingBottom:bottomPadding+15,gap:10}}>
        <View style={st.listTitle}><Txt s={16} w="700">{savedOnly?'Địa điểm đã lưu':'Thùng rác và điểm thu gom'}</Txt><Txt s={11} c="#74856b">{places.length} điểm</Txt></View>
        {places.map(p=><PlaceCard key={p.id} place={p} distanceBasis={distanceBasis} saved={savedIds.includes(p.id)} onSaved={()=>toggleSaved(p)} onDetail={()=>choosePlace(p,'detail')} onRoute={()=>choosePlace(p,'route')}/>)}
        {places.length===0&&<EmptyPlaces searched={!!discovery} filtered={activeFilterCount>0||!!query} onReset={clearFilters} onSearch={discover} loading={loading} onAdd={newPlace} onExternal={searchExternal}/>}
      </ScrollView>:<View style={[st.bottomCards,{paddingBottom:bottomPadding}]}>
        {filteredSelected?<View style={{paddingHorizontal:14}}><PlaceCard place={filteredSelected} distanceBasis={distanceBasis} compact saved={savedIds.includes(filteredSelected.id)} onSaved={()=>toggleSaved(filteredSelected)} onDetail={()=>setMode('detail')} onRoute={()=>{cancelRoute();setMode('route');}}/></View>:places.length>0&&compactMap?<View style={{paddingHorizontal:16,paddingVertical:4}}><Txt s={11} c="#526e48">Chạm thùng để xem · Nhấn giữ bản đồ để thêm điểm.</Txt>{showSamples&&<Txt s={10} c="#8b6a37" style={{marginTop:3}}>Một số vị trí chưa được xác minh thực tế.</Txt>}</View>:places.length>0?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingHorizontal:14}}>{places.slice(0,30).map(p=><View key={p.id} style={{width:292}}><PlaceCard place={p} distanceBasis={distanceBasis} compact saved={savedIds.includes(p.id)} onSaved={()=>toggleSaved(p)} onDetail={()=>choosePlace(p,'detail')} onRoute={()=>choosePlace(p,'route')}/></View>)}</ScrollView>:<View style={{paddingHorizontal:18,paddingVertical:8}}><Txt s={14} w="700">{discovery?'Chưa có địa điểm khớp bộ lọc':'Tìm nơi bỏ rác đúng chỗ'}</Txt><Txt s={11} c="#6f8065" style={{marginTop:4,lineHeight:16}}>Bấm “Quanh tôi” để dùng GPS, hoặc kéo bản đồ rồi chọn “Tìm quanh đây”. Bạn cũng có thể thêm thùng rác mình biết.</Txt></View>}
      </View>}
    </>}
    {mode==='detail'&&selectedPlace&&<PlaceDetail key={selectedPlace.id} place={selectedPlace} observation={observations[selectedPlace.id]} onObservation={value=>saveObservation(selectedPlace,value)} saved={savedIds.includes(selectedPlace.id)} onSaved={()=>toggleSaved(selectedPlace)} onRoute={()=>{setMode('route');cancelRoute();}} onEdit={()=>{setInitialPoint(null);setEditing(selectedPlace);setModal('add');}} onDelete={()=>setModal('delete')} onSource={()=>openUrl(selectedPlace.sourceUrl||mapsSearchUrl(selectedPlace.addr))} distance={distanceMeters(origin??viewport,selectedPlace.coords)} distanceBasis={distanceBasis} bottomPadding={bottomPadding}/>}
    {mode==='route'&&selectedPlace&&<>
      {!expanded&&<View style={{flex:1,minHeight:compactMap?170:230}}><RecyclingMap viewport={viewport} onViewportChange={moveCamera} markers={[...stops,selectedPlace]} selectedId={selectedPlace.id} origin={origin} route={route} observations={observations} style={{flex:1,minHeight:compactMap?170:230}}/></View>}
      <View style={[st.routeSheet,{paddingBottom:bottomPadding},expanded&&{flex:1}]}>
        <View style={st.listTitle}><Txt s={16} w="700" style={{flex:1}} numberOfLines={1}>{selectedPlace.name}</Txt><Press label={expanded?'Thu gọn lộ trình':'Xem các bước chỉ đường'} onPress={()=>setExpanded(v=>!v)} style={{padding:6}}><Icon name={expanded?'chevron-down':'chevron-up'} size={21} color={C.greenDeep}/></Press></View>
        <ScrollView contentContainerStyle={{paddingBottom:8}} style={expanded?{flex:1}:{maxHeight:z(180)}}>
          <Press label="Chọn điểm xuất phát" onPress={()=>setModal('origin')} style={st.startRow}><Icon name="radio-button-on" size={17} color="#2d73d8"/><Txt s={12} style={{flex:1}}>{origin?`Xuất phát: ${origin.latitude.toFixed(4)}, ${origin.longitude.toFixed(4)}`:'Chọn điểm xuất phát trên bản đồ hoặc GPS'}</Txt><Icon name="create-outline" size={17} color={C.greenDeep}/></Press>
          <View style={st.travelModes}>{TRAVEL_MODES.map(item=><Press key={item.id} label={item.label} onPress={()=>{updatePreferences({mode:item.id});cancelRoute();}} style={[st.travelButton,travelMode===item.id&&st.travelActive]}><Icon name={item.icon} size={20} color={C.greenDeep}/><Txt s={10} c={C.greenDeep}>{item.label}</Txt></Press>)}</View>
          {route&&route.mode===travelMode?<View style={st.routeResult}><Txt s={21} w="800" c={C.greenDeep}>{durationLabel(route.duration)} · {routeDistanceLabel(route.distance)}</Txt><Txt s={10} c="#75836c">{TRAVEL_MODES.find(item=>item.id===route.mode)?.label||'Lộ trình'} · OpenStreetMap · Thời gian ước tính</Txt></View>:<Txt s={11} c="#7b876f" style={{marginTop:9,lineHeight:16}}>{travelMode==='transit'?'Tuyến xe buýt cần lịch chạy và trạm thực tế. Mở Google Maps để xem tuyến xe buýt phù hợp.':'Bấm “Vẽ đường” để xem tuyến, thời gian dự kiến và các bước đi ngay trên bản đồ.'}</Txt>}
          {expanded&&<>
            <Txt s={14} w="700" style={{marginTop:16}}>Điểm dừng ({stops.length}/3)</Txt>{stops.map((p,i)=><View key={p.id} style={st.stopRow}><Txt s={12} w="700" c={C.green}>{i+1}</Txt><Txt s={12} style={{flex:1}}>{p.name}</Txt><Press label={`Bỏ điểm dừng ${p.name}`} onPress={()=>toggleStop(p.id)} style={{padding:7}}><Icon name="close-circle-outline" size={20}/></Press></View>)}<Btn title="Chọn điểm dừng" onPress={()=>setModal('stops')} bg="#e7f2df" color={C.greenDeep} s={12} h={35} style={{marginTop:8}}/>
            {travelMode==='driving'&&<><Txt s={13} w="700" style={{marginTop:16}}>Tùy chọn khi mở Google Maps</Txt><View style={{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:7}}>{[['tolls','Tránh trạm thu phí'],['highways','Tránh cao tốc'],['ferries','Tránh phà']].map(([id,label])=><Chip key={id} label={label} active={(preferences.avoid??[]).includes(id)} onPress={()=>{updatePreferences({avoid:(preferences.avoid??[]).includes(id)?preferences.avoid.filter(v=>v!==id):[...(preferences.avoid??[]),id]});cancelRoute();}}/>)}</View></>}
            {route?.mode===travelMode&&route?.steps?.length>0&&<><Txt s={15} w="700" style={{marginTop:18}}>Các bước đi</Txt>{route.steps.map((item,i)=><View key={i} style={st.stopRow}><Txt s={11} c={C.green} style={{width:22}}>{i+1}</Txt><Txt s={12} style={{flex:1,lineHeight:18}}>{item.text}</Txt><Txt s={10} c="#7d8b71">{routeDistanceLabel(item.distance||0)}</Txt></View>)}</>}
          </>}
        </ScrollView>
        <View style={{flexDirection:'row',gap:8,marginTop:9}}>{travelMode!=='transit'&&<Btn title={routing?'Đang vẽ…':`Vẽ đường ${TRAVEL_MODES.find(item=>item.id===travelMode)?.label.toLowerCase()||''}`} onPress={drawRoute} disabled={routing} s={12} h={42} style={{flex:1}}/>}<Btn title={travelMode==='transit'?'Xem tuyến xe buýt':'Mở Google Maps'} onPress={directions} bg={travelMode==='transit'?C.green:'#e4f1dc'} color={travelMode==='transit'?'#fff':C.greenDeep} s={12} h={42} style={{flex:1}}/><Press label="Chia sẻ địa điểm và điểm dừng" onPress={shareRoute} style={st.shareButton}><Icon name="share-social-outline" size={20} color={C.greenDeep}/></Press></View>
      </View>
    </>}
    {error&&<View style={[st.banner,{bottom:bottomPadding+1,backgroundColor:'#fff1dd',borderColor:'#ebd0a8'}]}><View style={{flex:1}}><Txt s={11} c="#7b4420" style={{lineHeight:16}}>{error}</Txt>{error&&<Press label="Tìm điểm thu gom trên Google Maps" onPress={searchExternal} style={{paddingTop:7}}><Txt s={11} w="700" c={C.greenDeep}>Tìm trên Google Maps ↗</Txt></Press>}{blocked&&error&&<Press label="Mở cài đặt quyền vị trí" onPress={()=>Linking.openSettings().catch(()=>{})} style={{paddingTop:7}}><Txt s={11} w="700" c={C.greenDeep}>Mở cài đặt quyền vị trí</Txt></Press>}</View><Press label="Đóng thông báo bản đồ" onPress={()=>{setError('');setNotice('');}} style={{padding:6}}><Icon name="close" size={17}/></Press></View>}
    <Overlay visible={modal==='filters'} onClose={()=>setModal(null)}>{modal==='filters'&&<BinFilters filters={{kind,material,maxDistance,sort,observedStatus,category,savedOnly}} distanceBasis={distanceBasis} searchRadius={radius} onClose={()=>setModal(null)} onApply={applyFilters}/>}</Overlay>
    <Overlay visible={modal==='legend'} onClose={()=>setModal(null)}>{modal==='legend'&&<BinLegend onClose={()=>setModal(null)}/>}</Overlay>
    <Overlay visible={modal==='pick-new'} onClose={()=>setModal(null)}>{modal==='pick-new'&&<MapPointPicker title="Chọn vị trí thùng rác" viewport={viewport} onClose={()=>setModal(null)} onConfirm={addAtPoint} onManual={()=>{setInitialPoint(null);setModal('add');}} locate={locate} locating={locating}/>}</Overlay>
    <Overlay visible={modal==='add'} onClose={()=>setModal(null)}>{modal==='add'&&<AddPlaceForm key={editing?.id??'new'} place={editing} initialCoords={initialPoint} viewport={viewport} onClose={()=>setModal(null)} onSave={savePlace} locate={locate} locating={locating}/>}</Overlay>
    <Overlay visible={modal==='origin'} onClose={()=>setModal(null)}>{modal==='origin'&&<MapPointPicker title="Điểm xuất phát" viewport={origin?{...origin,zoom:16}:viewport} onClose={()=>setModal(null)} onConfirm={position=>{nearbyRequest.current+=1;setOrigin(position);setOriginSource('picked');setViewport({...position,zoom:15});cancelRoute();setError('');setNotice('');setBlocked(false);setModal(null);}} locate={locate} locating={locating}/>}</Overlay>
    <Overlay visible={modal==='stops'} onClose={()=>setModal(null)}><View style={st.modal}><ModalTitle title="Chọn tối đa 3 điểm dừng" onClose={()=>setModal(null)}/><ScrollView style={{maxHeight:340,marginTop:12}}>{allPlaces.filter(p=>p.id!==selectedPlace?.id).map(p=><Press key={p.id} label={`Điểm dừng ${p.name}`} onPress={()=>toggleStop(p.id)} disabled={!stops.some(s=>s.id===p.id)&&stops.length>=3} style={st.stopRow}><Icon name={stops.some(s=>s.id===p.id)?'checkbox':'square-outline'} size={22} color={C.green}/><View style={{flex:1}}><Txt s={13}>{p.name}</Txt><Txt s={10} c="#7a8a6e">{validCoordinates(p.coords)?p.addr:'Chưa có tọa độ, dùng trong Google Maps'}</Txt></View></Press>)}{allPlaces.filter(p=>p.id!==selectedPlace?.id).length===0&&<Txt s={13} center style={{padding:20}}>Tìm hoặc thêm địa điểm khác để dùng làm điểm dừng.</Txt>}</ScrollView><Btn title="Xong" onPress={()=>setModal(null)} style={{marginTop:16}}/></View></Overlay>
    <Overlay visible={modal==='delete'} onClose={()=>setModal(null)}><View style={st.modal}><ModalTitle title="Xóa địa điểm?" onClose={()=>setModal(null)}/><Txt s={14} style={{marginVertical:18}}>Xóa “{selectedPlace?.name}” và ghi chú của địa điểm này khỏi thiết bị?</Txt><Btn title="Xóa địa điểm" bg="#c54439" onPress={deletePlace}/><Btn title="Giữ lại" bg="#e7f2df" color={C.greenDeep} onPress={()=>setModal(null)} style={{marginTop:8}}/></View></Overlay>
  </Screen>;
}

function Chip({label,active,onPress,accessibilityLabel}){return <Press label={accessibilityLabel??label} onPress={onPress} style={[st.chip,active&&{backgroundColor:C.greenDeep}]}><Txt s={11} w={active?'700':'500'} c={active?'#fff':C.greenDeep}>{label}</Txt></Press>;}
function PlaceCard({place,saved,onSaved,onDetail,onRoute,compact,distanceBasis}){
  return <View style={[st.placeCard,compact&&{padding:11}]}>
    <View style={{flexDirection:'row',alignItems:'flex-start',gap:8}}>
      <Press label={`Chi tiết ${place.name}`} onPress={onDetail} style={{flex:1,flexDirection:'row',gap:8}}><BinIcon place={place} size={34}/><View style={{flex:1}}><Txt s={13} w="700" numberOfLines={compact?1:2}>{place.name}</Txt><Txt s={10} c="#5e8d52" style={{marginTop:3}}>{BIN_KINDS.find(item=>item.id===getPlaceKind(place))?.label} · {sourceLabel(place)}</Txt></View></Press>
      <Press label={saved?'Bỏ lưu điểm thu gom':'Lưu điểm thu gom'} onPress={onSaved} style={{padding:5}}><Icon name={saved?'heart':'heart-outline'} size={20} color={C.greenDeep}/></Press>
    </View>
    <Txt s={11} c="#75856c" numberOfLines={compact?1:2} style={{marginTop:7}}>{place.addr}</Txt>
    <Txt s={10} c="#476C3E" numberOfLines={1} style={{marginTop:4}}>{materialSummary(place)}</Txt>
    <ObservationBadge observation={place.observation} compact/>
    <View style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:8}}><Txt s={10} c="#7d8f70" style={{flex:1,lineHeight:14}}>{distanceLabel(place.distance)}{Number.isFinite(place.distance)?` · từ ${(distanceBasis||'Tâm bản đồ').toLocaleLowerCase('vi-VN')}`:''}</Txt><Press label={`Chỉ đường tới ${place.name}`} onPress={onRoute} style={st.smallButton}><Icon name="navigate-outline" size={13} color="#fff"/><Txt s={11} w="600" c="#fff">Chỉ đường</Txt></Press></View>
  </View>;
}
function EmptyPlaces({searched,filtered,onReset,onSearch,loading,onAdd,onExternal}){return <View style={st.empty}><Icon name="trash-outline" size={38} color={C.green}/><Txt s={16} w="700" center>{searched?'Chưa có địa điểm phù hợp':'Chưa tìm thùng rác trong khu vực'}</Txt><Txt s={12} c="#73866a" center style={{lineHeight:18}}>Dữ liệu OpenStreetMap tùy thuộc cộng đồng địa phương. Bạn có thể tìm quanh tâm bản đồ hoặc thêm địa điểm mình biết.</Txt>{filtered&&<Btn title="Xóa bộ lọc và từ khóa" onPress={onReset} bg="#e5f1dd" color={C.greenDeep} s={13} style={{alignSelf:'stretch'}}/>}<Btn title={loading?'Đang tìm…':'Tìm quanh tâm bản đồ'} disabled={loading} onPress={onSearch} s={13} style={{alignSelf:'stretch'}}/><Btn title="Tìm trên Google Maps" onPress={onExternal} bg="#e5f1dd" color={C.greenDeep} s={13} style={{alignSelf:'stretch'}}/><Btn title="Thêm địa điểm của tôi" onPress={onAdd} bg="#e5f1dd" color={C.greenDeep} s={13} style={{alignSelf:'stretch'}}/></View>;}
function ModalTitle({title,onClose}){return <View style={{flexDirection:'row',alignItems:'center',gap:10}}><Txt s={19} w="700" style={{flex:1}}>{title}</Txt><Press label="Đóng" onPress={onClose} style={{padding:6}}><Icon name="close" size={23}/></Press></View>;}
function AddPlaceForm({place,initialCoords,viewport,onClose,onSave,locate,locating}){
  const initial=place?.coords??initialCoords;
  const {height}=useWindowDimensions();
  const [name,setName]=useState(place?.name??''),[addr,setAddr]=useState(place?.addr??''),[hours,setHours]=useState(place?.hours??''),[note,setNote]=useState(place?.note??'');
  const [kind,setKind]=useState(place?getPlaceKind(place):'litter_bin');
  const [materialIds,setMaterialIds]=useState(place?getPlaceMaterialIds(place):[]);
  const [picking,setPicking]=useState(false),[camera,setCamera]=useState(initial?{...initial,zoom:16}:viewport);
  const [latitude,setLatitude]=useState(initial?String(initial.latitude):''),[longitude,setLongitude]=useState(initial?String(initial.longitude):'');
  const [error,setError]=useState(''),[saving,setSaving]=useState(false);
  const setCoordinate=point=>{setLatitude(String(point.latitude));setLongitude(String(point.longitude));setCamera({...point,zoom:16});};
  const save=async()=>{
    if(saving)return;const position=latitude.trim()&&longitude.trim()?{latitude:Number(latitude.replace(',','.')),longitude:Number(longitude.replace(',','.'))}:null;
    const categoryFor={paper:'recycle',plastic:'recycle',glass:'recycle',metal:'recycle',organic:'organic',batteries:'hazardous',electronics:'hazardous',textiles:'reuse',general:'general'};
    const categories=[...new Set(materialIds.map(id=>categoryFor[id]).filter(Boolean))];
    const form={name:name.trim(),addr:addr.trim(),hours:hours.trim(),note:note.trim(),kind,materialIds,categories,acceptanceKnown:materialIds.length>0,acceptedMaterials:materialIds.map(id=>BIN_MATERIALS.find(item=>item.id===id)?.label).filter(Boolean),coords:position};
    const invalid=validatePlace(form);if(invalid){setError(invalid);return;}
    if(!validCoordinates(position)){setError('Chọn vị trí trên bản đồ hoặc nhập tọa độ hợp lệ.');return;}
    setSaving(true);try{const failure=await onSave(form);if(failure)setError(failure);}catch{setError('Chưa lưu được địa điểm. Hãy thử lại.');}finally{setSaving(false);}
  };
  if(picking)return <MapPointPicker title="Chọn vị trí thùng rác" viewport={camera} onClose={()=>setPicking(false)} onConfirm={point=>{setCoordinate(point);setPicking(false);setError('');}} confirmTitle="Xác nhận vị trí trên bản đồ" locate={locate} locating={locating}/>;
  return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{width:'100%',maxWidth:430,maxHeight:'94%'}}><View style={st.modal}><ModalTitle title={place?'Sửa địa điểm':'Thêm thùng rác / địa điểm'} onClose={onClose}/>
    <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:Math.min(z(460),height-230)}} contentContainerStyle={{paddingTop:8}}><Txt s={11} c="#728469" style={{lineHeight:17}}>Địa điểm được lưu riêng trên thiết bị. Chọn đúng loại thùng và chỉ đánh dấu vật liệu bạn biết nơi đó tiếp nhận.</Txt>
      {[['Tên điểm thu gom *',name,setName,'Tên điểm thu gom',100],['Địa chỉ *',addr,setAddr,'Đường, phường, thành phố',250],['Giờ tiếp nhận',hours,setHours,'Ví dụ: Thứ Bảy 8:00–11:00',100],['Ghi chú',note,setNote,'Điều cần lưu ý trước khi đến',500]].map(([label,value,setter,placeholder,maxLength])=><View key={label} style={{marginTop:12}}><Txt s={12} w="600">{label}</Txt><TextInput accessibilityLabel={label} value={value} onChangeText={value=>{setter(value);setError('');}} placeholder={placeholder} maxLength={maxLength} style={st.formInput}/></View>)}
      <Txt s={12} w="600" style={{marginTop:14}}>Loại địa điểm *</Txt><View style={{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:8}}>{BIN_KINDS.map(item=><BinChoice key={item.id} {...item} active={kind===item.id} onPress={()=>setKind(item.id)} accessibilityLabel={`Loại ${item.label}`}/>)}</View>
      <Txt s={12} w="600" style={{marginTop:14}}>Vật liệu tiếp nhận</Txt><Txt s={11} c="#718367" style={{marginTop:5,lineHeight:17}}>Chọn nhiều loại nếu có nhãn rõ ràng. Để “Chưa rõ” nếu bạn chưa biết.</Txt><View style={{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:8}}><BinChoice label="Chưa rõ" active={materialIds.length===0} onPress={()=>setMaterialIds([])}/>{BIN_MATERIALS.map(item=><BinChoice key={item.id} {...item} active={materialIds.includes(item.id)} onPress={()=>setMaterialIds(values=>values.includes(item.id)?values.filter(id=>id!==item.id):[...values,item.id])} accessibilityLabel={`Vật liệu ${item.label}`}/>)}</View>
      <Txt s={12} w="600" style={{marginTop:15}}>Vị trí trên bản đồ *</Txt><View style={{flexDirection:'row',gap:8,marginTop:8}}><Btn title="Chọn trên bản đồ" onPress={()=>{const point={latitude:Number(latitude.replace(',','.')),longitude:Number(longitude.replace(',','.'))};if(latitude.trim()&&longitude.trim()&&validCoordinates(point))setCamera({...point,zoom:camera.zoom??16});setPicking(true);}} bg="#e4f1da" color={C.greenDeep} s={11} h={38} style={{flex:1}}/><Btn title={locating?'Đang lấy…':'GPS tại đây'} onPress={async()=>{const point=await locate();if(point){setCoordinate(point);setError('');}else setError('Chưa lấy được vị trí. Hãy kiểm tra quyền định vị hoặc chọn trên bản đồ.');}} disabled={locating} bg="#e4f1da" color={C.greenDeep} s={11} h={38} style={{flex:1}}/></View><View style={{flexDirection:'row',gap:8}}><TextInput value={latitude} onChangeText={setLatitude} placeholder="Vĩ độ" accessibilityLabel="Vĩ độ địa điểm" keyboardType="numbers-and-punctuation" style={[st.formInput,{flex:1}]}/><TextInput value={longitude} onChangeText={setLongitude} placeholder="Kinh độ" accessibilityLabel="Kinh độ địa điểm" keyboardType="numbers-and-punctuation" style={[st.formInput,{flex:1}]}/></View>
      {error&&<Txt s={12} c="#b24335" accessibilityRole="alert" style={{marginTop:10}}>{error}</Txt>}
    </ScrollView><Btn title={saving?'Đang lưu…':'Lưu địa điểm'} onPress={save} disabled={saving} s={14} style={{marginTop:14}}/>
  </View></KeyboardAvoidingView>;
}
function PlaceDetail({place,saved,onSaved,onRoute,onEdit,onDelete,onSource,distance,distanceBasis,observation,onObservation,bottomPadding=115}){
  const store=useStore();const [tab,setTab]=useState('overview'),[note,setNote]=useState(''),[stars,setStars]=useState(5),[message,setMessage]=useState('');
  const notes=store.placeNotes?.[place.id]??[];
  const saveNote=async()=>{if(!note.trim())return;const result=await store.update(s=>({placeNotes:{...(s.placeNotes??{}),[place.id]:[{id:`note-${Date.now()}`,text:note.trim(),stars,date:new Date().toISOString()},...(s.placeNotes?.[place.id]??[])]}}));if(result?.ok){setNote('');setMessage('Đã lưu ghi chú.');}else setMessage(result?.message||'Chưa lưu được ghi chú.');};
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,paddingBottom:bottomPadding+15}}>
    {validCoordinates(place.coords)&&<RecyclingMap viewport={{...place.coords,zoom:16}} markers={[place]} selectedId={place.id} observations={{[place.id]:observation}} style={{height:230,borderRadius:16}}/>}
    <View style={{flexDirection:'row',gap:10,alignItems:'flex-start',marginTop:16}}><BinIcon place={place} size={42}/><View style={{flex:1}}><Txt s={22} w="700">{place.name}</Txt><Txt s={11} c="#638956" style={{marginTop:5}}>{BIN_KINDS.find(item=>item.id===getPlaceKind(place))?.label} · {sourceLabel(place)}</Txt></View><Press label={saved?'Bỏ lưu địa điểm':'Lưu địa điểm'} onPress={onSaved} style={{padding:8}}><Icon name={saved?'heart':'heart-outline'} size={25} color={C.greenDeep}/></Press></View>
    <Txt s={13} c="#718469" style={{marginTop:12,lineHeight:19}}>{place.addr}</Txt><Txt s={11} c="#829075" style={{marginTop:7}}>{distanceLabel(distance)}{Number.isFinite(distance)?` · từ ${(distanceBasis||'Tâm bản đồ').toLocaleLowerCase('vi-VN')} · đường chim bay`:''}</Txt>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:12}}>{getPlaceMaterialIds(place).map(id=>{const item=BIN_MATERIALS.find(row=>row.id===id);return <View key={id} style={[st.chip,{flexDirection:'row',gap:5,alignItems:'center'}]}><Icon name={item.icon} size={14} color={item.color}/><Txt s={11} c={C.greenDeep}>{item.label}</Txt></View>;})}{!getPlaceMaterialIds(place).length&&<Txt s={12} c="#718367">Chưa rõ vật liệu tiếp nhận</Txt>}</View>
    {place.source==='osm'&&<View style={st.infoNotice}><Txt s={11} c="#697d5e" style={{lineHeight:17}}>Nguồn dữ liệu cộng đồng, chưa xác nhận giờ hoạt động. {place.acceptedMaterials?.length?`Vật liệu được gắn nhãn: ${place.acceptedMaterials.join(', ')}.`:'Chưa có nhãn loại vật liệu tiếp nhận. Liên hệ nơi tiếp nhận trước khi đến.'}</Txt></View>}
    {place.sample&&<View style={st.infoNotice}><Txt s={11} c="#8b6a37">Chưa xác minh vị trí, loại thùng và vật liệu tiếp nhận. Không sử dụng làm địa chỉ bỏ rác trước khi kiểm tra thực tế.</Txt></View>}
    <Btn title="Lập lộ trình" onPress={onRoute} style={{marginTop:16}}/>
    <BinObservationEditor observation={observation} onSave={onObservation}/>
    <View style={{flexDirection:'row',gap:8,marginTop:18}}><Chip label="Tổng quan" active={tab==='overview'} onPress={()=>setTab('overview')}/><Chip label="Ghi chú của tôi" active={tab==='notes'} onPress={()=>setTab('notes')}/></View>
    {tab==='overview'?<View style={st.detailInfo}><Txt s={13} w="600">Giờ tiếp nhận</Txt><Txt s={12} c="#708467" style={{marginTop:5,lineHeight:18}}>{place.hours||'Chưa có thông tin giờ tiếp nhận.'}</Txt><Txt s={13} w="600" style={{marginTop:15}}>Lưu ý</Txt><Txt s={12} c="#708467" style={{marginTop:5,lineHeight:18}}>{place.note||'Đóng gói gọn, kiểm tra loại vật liệu điểm thu gom tiếp nhận.'}</Txt><Press label={place.source==='osm'?'Xem nguồn OpenStreetMap':'Xem địa chỉ trên Google Maps'} onPress={onSource} style={st.sourceLink}><Icon name="open-outline" size={18} color={C.greenDeep}/><Txt s={12} c={C.greenDeep}>{place.source==='osm'?'Xem nguồn OpenStreetMap':'Xem địa chỉ trên Google Maps'}</Txt></Press>{!place.sample&&place.source!=='osm'&&<View style={{flexDirection:'row',gap:8,marginTop:12}}><Btn title="Sửa địa điểm" onPress={onEdit} bg="#e4f1db" color={C.greenDeep} s={12} style={{flex:1}}/><Btn title="Xóa địa điểm" onPress={onDelete} bg="#fff0ec" color="#b84b3e" s={12} style={{flex:1}}/></View>}</View>:<View style={{marginTop:15}}><Txt s={11} c="#7a8a70">Ghi chú riêng của bạn, không phải đánh giá công khai.</Txt><View style={{flexDirection:'row',marginTop:10}}>{[1,2,3,4,5].map(value=><Press key={value} label={`${value} sao`} onPress={()=>setStars(value)} style={{padding:8}}><Icon name={value<=stars?'star':'star-outline'} size={25} color="#e6b73e"/></Press>)}</View><TextInput value={note} onChangeText={value=>{setNote(value);setMessage('');}} multiline maxLength={1000} accessibilityLabel="Nội dung ghi chú địa điểm" placeholder="Điều cần lưu ý khi đến…" style={[st.formInput,{minHeight:90,textAlignVertical:'top'}]}/><Btn title="Lưu ghi chú" onPress={saveNote} disabled={!note.trim()} s={13} style={{marginTop:9}}/>{message&&<Txt s={11} c={C.greenDeep} style={{marginTop:8}}>{message}</Txt>}{notes.map(item=><View key={item.id} style={st.detailInfo}><View style={{flexDirection:'row',alignItems:'center'}}><Txt s={12} c="#bd982b" style={{flex:1}}>{'★'.repeat(Math.max(0,Math.min(5,Number(item.stars)||0)))}</Txt><Txt s={10} c="#829275">{new Date(item.date).toLocaleDateString('vi-VN')}</Txt><Press label="Xóa ghi chú" onPress={()=>store.update(s=>({placeNotes:{...(s.placeNotes??{}),[place.id]:(s.placeNotes?.[place.id]??[]).filter(n=>n.id!==item.id)}}))} style={{padding:8}}><Icon name="trash-outline" size={17}/></Press></View><Txt s={12} style={{lineHeight:18}}>{item.text}</Txt></View>)}</View>}
  </ScrollView>;
}
const st=StyleSheet.create({
  header:{flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:12,paddingVertical:11,backgroundColor:'#f3f8f0'},headerButton:{padding:6},addButton:{backgroundColor:'#dfefd6',padding:8,borderRadius:22,flexDirection:'row',alignItems:'center',gap:2},
  searchModes:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:14,paddingBottom:5},searchMode:{paddingHorizontal:10,paddingVertical:5,borderRadius:14},filterButton:{minHeight:34,minWidth:36,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:9,borderRadius:11,backgroundColor:'#f0f6ed',borderWidth:1,borderColor:'#e0eadb'},filterButtonActive:{backgroundColor:'#dfedd6',borderColor:'#b8d6b0'},resultsLine:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:15,paddingBottom:7},
  searchBox:{marginHorizontal:14,marginBottom:6,paddingLeft:11,paddingRight:4,borderRadius:16,backgroundColor:'#fff',borderWidth:1,borderColor:'#dbe7d6',flexDirection:'row',alignItems:'center',gap:6},searchInput:{flex:1,minHeight:40,fontSize:12,color:'#20311d'},searchGo:{width:32,height:32,borderRadius:12,backgroundColor:C.green,alignItems:'center',justifyContent:'center'},
  toolsHeader:{paddingHorizontal:14,marginTop:2,marginBottom:5},
  toolsTrigger:{minHeight:39,backgroundColor:'#e6f2e1',borderWidth:1,borderColor:'#cfdfc7',borderRadius:13,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:9},
  toolsCount:{minWidth:19,height:19,borderRadius:10,backgroundColor:C.greenDeep,alignItems:'center',justifyContent:'center',paddingHorizontal:4},
  toolsPanel:{backgroundColor:'#f6faf3',borderRadius:14,marginHorizontal:10,marginBottom:7,paddingTop:9,paddingBottom:4,borderWidth:1,borderColor:'#e1eddb'},
  filters:{paddingHorizontal:14,gap:6,paddingBottom:5,alignItems:'center'},chip:{borderRadius:18,paddingHorizontal:11,paddingVertical:6,backgroundColor:'#e4f1da'},toolbar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginHorizontal:12,marginBottom:7,padding:5,minHeight:46,backgroundColor:'#fff',borderWidth:1,borderColor:'#e2eddd',borderRadius:16},viewSwitcher:{flexDirection:'row',alignItems:'center',gap:2,backgroundColor:'#eff5eb',borderRadius:12,padding:3,flexShrink:1},viewSwitchItem:{minHeight:32,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:10,borderRadius:10},viewSwitchActive:{backgroundColor:C.greenDeep},toolbarActions:{flexDirection:'row',alignItems:'center',gap:6,flexShrink:0},locate:{minHeight:34,flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:9,backgroundColor:'#e8f3e3',borderRadius:11},
  areaWrapper:{paddingHorizontal:14,paddingBottom:5},areaDropdown:{minHeight:34,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,backgroundColor:'#edf5e9',borderWidth:1,borderColor:'#dce9d5',borderRadius:12},areaDropdownOpen:{backgroundColor:'#e5f1df',borderBottomLeftRadius:7,borderBottomRightRadius:7},areaMenu:{marginTop:4,padding:4,backgroundColor:'#fff',borderWidth:1,borderColor:'#dce9d5',borderRadius:13},areaOption:{minHeight:36,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:10,borderRadius:9},areaOptionSelected:{backgroundColor:'#eaf5e5'},areaDivider:{height:1,backgroundColor:'#e7eee2',marginVertical:4,marginHorizontal:8},refreshButton:{backgroundColor:'#fff',borderRadius:16,minWidth:32,paddingHorizontal:7,alignItems:'center',justifyContent:'center'},
  discoveryDock:{position:'absolute',bottom:30,left:12,flexDirection:'row',gap:6},radius:{backgroundColor:'#fff',borderRadius:17,paddingHorizontal:11,justifyContent:'center'},discoverButton:{backgroundColor:C.greenDeep,borderRadius:18,paddingHorizontal:12,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:7},
  bottomCards:{paddingTop:9,paddingBottom:100,backgroundColor:'#f3f8f0'},placeCard:{padding:14,backgroundColor:'#fff',borderRadius:15,borderWidth:1,borderColor:'#dfead7'},smallButton:{backgroundColor:C.green,borderRadius:16,paddingHorizontal:11,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:4},listTitle:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10},empty:{padding:22,alignItems:'center',gap:14,backgroundColor:'#fff',borderRadius:18},
  addressPanel:{marginHorizontal:14,backgroundColor:'#fff',borderWidth:1,borderColor:'#dce7d5',borderRadius:12,maxHeight:250},addressRow:{padding:10,flexDirection:'row',gap:8,alignItems:'center',borderTopWidth:1,borderTopColor:'#ecf1e7'},
  banner:{position:'absolute',left:14,right:14,bottom:101,borderWidth:1,borderColor:'#cee2c2',backgroundColor:'#edf8e6',borderRadius:12,padding:11,flexDirection:'row',alignItems:'center',gap:6},
  routeSheet:{backgroundColor:'#fff',borderTopLeftRadius:20,borderTopRightRadius:20,padding:15,paddingBottom:100},startRow:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:10},travelModes:{flexDirection:'row',gap:7},travelButton:{flex:1,backgroundColor:'#f1f7ec',paddingVertical:8,borderRadius:11,alignItems:'center',gap:4,borderWidth:1,borderColor:'transparent'},travelActive:{borderColor:C.green,backgroundColor:'#dfeeda'},routeResult:{marginTop:12,gap:5},shareButton:{width:39,alignItems:'center',justifyContent:'center',backgroundColor:'#f0f6eb',borderRadius:13},stopRow:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#eaf0e4'},
  modal:{width:'100%',maxWidth:430,maxHeight:'96%',backgroundColor:'#fff',borderRadius:22,padding:18},formInput:{backgroundColor:'#f6faf2',color:'#172515',borderWidth:1,borderColor:'#d8e5cf',borderRadius:10,paddingHorizontal:11,paddingVertical:11,minHeight:43,fontSize:13,marginTop:6},detailInfo:{padding:15,backgroundColor:'#fff',borderRadius:14,marginTop:14,borderWidth:1,borderColor:'#e0ead8'},infoNotice:{padding:11,backgroundColor:'#eaf3e0',borderRadius:11,marginTop:12},sourceLink:{flexDirection:'row',alignItems:'center',gap:7,paddingTop:16},
});
