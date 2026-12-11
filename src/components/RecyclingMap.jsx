import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, PanResponder, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { Icon, Press, Txt } from '../ui';
import { useTheme } from '../theme';
import { DEFAULT_VIEW, clampZoom, screenPosition, shiftCenter, visibleTiles } from '../services/mapMath';
import { validCoordinates } from '../services/places';
import { getBinVisual } from '../services/binCatalog';
import { clusterMapMarkers, focusMarkerCluster, separateSelectedMarkers } from '../services/markerClusters';
import { BinIcon, binObservationLabel } from './BinIcon';

const TILE_TEMPLATE = process.env.EXPO_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const tileUri = tile => TILE_TEMPLATE.replace('{z}',tile.z).replace('{x}',tile.x).replace('{y}',tile.y);
const span = touches => touches.length < 2 ? 0 : Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
export function RecyclingMap({ viewport = DEFAULT_VIEW, onViewportChange, markers = [], selectedId, onSelect, origin, route, observations = {}, showLabels = false, pickMode = false, onPick, onClusterPickerChange, style }) {
  const { dark } = useTheme();
  const [size,setSize] = useState({width:390,height:320});
  const [camera,setCamera] = useState(viewport);
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  const [expandedIds,setExpandedIds] = useState(null);
  const pickerChange=useRef(onClusterPickerChange);
  pickerChange.current=onClusterPickerChange;
  const latest=useRef({camera,viewport,onViewportChange,size,pickMode,onPick});
  latest.current={camera,viewport,onViewportChange,size,pickMode,onPick};
  const gesture=useRef(null);
  useEffect(()=>{if(validCoordinates(viewport))setCamera({...viewport,zoom:clampZoom(viewport.zoom)});},[viewport.latitude,viewport.longitude,viewport.zoom]);
  const update = next => {setExpandedIds(null);setCamera(next); latest.current.onViewportChange?.(next);};
  const responder=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>false,
    onMoveShouldSetPanResponder:(event,g)=>Math.abs(g.dx)+Math.abs(g.dy)>5||event.nativeEvent.touches.length>1,
    onPanResponderGrant:event=>{setExpandedIds(null);gesture.current={camera:{...latest.current.camera},distance:span(event.nativeEvent.touches)};},
    onPanResponderMove:(event,g)=>{
      const initial=gesture.current; if(!initial)return;
      const distance=span(event.nativeEvent.touches);
      if(distance&&!initial.distance) initial.distance=distance;
      const delta=distance&&initial.distance ? Math.round(Math.log2(distance/initial.distance)) : 0;
      const zoom=clampZoom(initial.camera.zoom+delta);
      const next={...shiftCenter(initial.camera,zoom,g.dx,g.dy),zoom};
      latest.current.camera=next; setCamera(next);
    },
    onPanResponderRelease:()=>{if(gesture.current)latest.current.onViewportChange?.(latest.current.camera);gesture.current=null;},
    onPanResponderTerminate:()=>{if(gesture.current)latest.current.onViewportChange?.(latest.current.camera);gesture.current=null;},
    onPanResponderTerminationRequest:()=>false,
  }),[]);
  const tiles=visibleTiles(camera,camera.zoom,size.width,size.height);
  const project=coord=>screenPosition(coord,camera,camera.zoom,size.width,size.height);
  const points=route?.coordinates?.map(project).map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const sourceFor=tile=>Platform.OS==='web'?{uri:tileUri(tile)}:{uri:tileUri(tile),headers:{'User-Agent':'GreenSteps/1.3 (bin finder)'},cache:'default'};
  const markerViews=useMemo(()=>separateSelectedMarkers(clusterMapMarkers(markers,{viewport:camera,width:size.width,height:size.height,selectedId}),size.width,size.height),[markers,camera.latitude,camera.longitude,camera.zoom,size.width,size.height,selectedId]);
  const selectedMarker=markerViews.find(group=>group.selected);
  const selectedPlace=selectedMarker?.places[0];
  const labelWidth=Math.min(210,Math.max(120,size.width-24));
  const clusterPickerHeight=Math.min(200,Math.max(0,size.height-38));
  const expandedPlaces=expandedIds?.map(id=>markers.find(place=>String(place.id)===id)).filter(Boolean)??[];
  const pickerVisible=!pickMode&&expandedPlaces.length>0;
  useEffect(()=>{pickerChange.current?.(pickerVisible);},[pickerVisible]);
  useEffect(()=>()=>pickerChange.current?.(false),[]);
  const openCluster=group=>{
    if(camera.zoom>=19){setExpandedIds(group.places.map(place=>String(place.id)));return;}
    update(focusMarkerCluster(group,camera,size.width,size.height));
  };
  const selectPlace=place=>{setExpandedIds(null);onSelect?.(place);};
  const ownPosition=validCoordinates(origin)?project(origin):null;
  return <View style={[styles.frame,style]} onLayout={e=>setSize({width:e.nativeEvent.layout.width,height:e.nativeEvent.layout.height})}>
    <View style={StyleSheet.absoluteFill} {...responder.panHandlers} accessibilityLabel="Bản đồ tương tác: kéo để di chuyển, dùng nút cộng trừ để thu phóng">
      {tiles.map(tile=><Image key={`${retry}-${tile.key}`} pointerEvents="none" source={sourceFor(tile)} resizeMode="stretch" style={{position:'absolute',left:tile.left,top:tile.top,width:256.5,height:256.5}} onError={()=>setFailed(true)} />)}
      {dark&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(12,28,17,0.12)'}]}/>}
      {points&&<Svg pointerEvents="none" width={size.width} height={size.height} style={StyleSheet.absoluteFill}><Polyline points={points} stroke="#fff" strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" fill="none"/><Polyline points={points} stroke="#287f49" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" fill="none"/></Svg>}
      {ownPosition&&<View pointerEvents="none" style={[styles.location,{left:ownPosition.x-10,top:ownPosition.y-10}]}/>}
      {!pickMode&&markerViews.some(group=>group.displaced)&&<Svg pointerEvents="none" width={size.width} height={size.height} style={StyleSheet.absoluteFill}>{markerViews.filter(group=>group.displaced).map(group=><Line key={group.id} x1={group.x} y1={group.y} x2={group.displayX} y2={group.displayY} stroke={dark?'#c8dccb':'#456c51'} strokeWidth={2} strokeDasharray="3 3"/>)}</Svg>}
      {!pickMode&&markerViews.map(group=>{
        if(group.type==='cluster')return <Press key={group.id} label={camera.zoom>=19?`Xem ${group.count} địa điểm trùng vị trí`:`Phóng to cụm ${group.count} địa điểm`} onPress={()=>openCluster(group)} style={[styles.cluster,{left:group.displayX-26,top:group.displayY-26}]}><View style={styles.clusterInner}><Txt s={16} w="800" c="#fff">{group.count}</Txt><Txt s={8} w="600" c="#fff">điểm</Txt></View></Press>;
        const place=group.places[0], visual=getBinVisual(place), observation=observations[place.id], observed=binObservationLabel(observation);
        const markerSize=group.selected?42:38;
        return <Press key={group.id} label={`Vị trí ${place.name} · ${visual.label}${observed?` · ${observed}`:''}`} onPress={()=>selectPlace(place)} style={[styles.marker,{left:group.displayX-(markerSize+4)/2,top:group.displayY-markerSize-5,width:markerSize+4,height:markerSize+8},group.selected&&styles.selectedMarker]}>
          {group.selected&&<View pointerEvents="none" style={[styles.halo,{width:markerSize+16,height:markerSize+16,borderRadius:(markerSize+16)/2,left:-6,top:-7}]}/>}
          <BinIcon place={place} size={markerSize} selected={group.selected} observation={observation}/>
          <View pointerEvents="none" style={[styles.markerTail,{borderTopColor:visual.color}]}/>
        </Press>;
      })}
      {!pickMode&&showLabels&&camera.zoom>=18&&markerViews.length<=8&&markerViews.filter(group=>group.type==='marker'&&!group.selected).map(group=><View key={`label:${group.id}`} pointerEvents="none" style={[styles.smallLabel,{left:Math.max(6,Math.min(size.width-124,group.displayX-58)),top:Math.max(6,group.displayY-66),backgroundColor:dark?'#20362a':'rgba(255,255,255,0.96)'}]}><Txt s={10} w="600" c="#234b2e" numberOfLines={1}>{group.places[0].name}</Txt></View>)}
      {!pickMode&&selectedPlace&&<View pointerEvents="none" style={[styles.selectedLabel,{width:labelWidth,left:Math.max(12,Math.min(size.width-labelWidth-12,selectedMarker.displayX-labelWidth/2)),top:Math.max(10,Math.min(size.height-74,selectedMarker.displayY-98)),backgroundColor:dark?'#1d3024':'#fff'}]}><Txt s={11} w="700" c="#203a29" numberOfLines={2}>{selectedPlace.name}</Txt><Txt s={9} c="#4c7054" numberOfLines={1}>{getBinVisual(selectedPlace).label}</Txt></View>}
    </View>
    <View style={styles.zoom}>
      <Press label="Phóng to bản đồ" onPress={()=>update({...camera,zoom:clampZoom(camera.zoom+1)})} disabled={camera.zoom>=19} style={styles.zoomButton}><Icon name="add" size={23} color="#254c2b"/></Press>
      <View style={{height:1,backgroundColor:'#e0e9df'}}/>
      <Press label="Thu nhỏ bản đồ" onPress={()=>update({...camera,zoom:clampZoom(camera.zoom-1)})} disabled={camera.zoom<=3} style={styles.zoomButton}><Icon name="remove" size={23} color="#254c2b"/></Press>
    </View>
    {pickMode&&<View pointerEvents="none" style={styles.crosshair}><Icon name="add-circle-outline" size={38} color="#d93232"/></View>}
    <View style={styles.scale}><Txt s={9} c="#304c36">Z{camera.zoom} · {camera.latitude.toFixed(4)}, {camera.longitude.toFixed(4)}</Txt></View>
    <Press label="Bản quyền OpenStreetMap" onPress={()=>Linking.openURL('https://www.openstreetmap.org/copyright').catch(()=>{})} style={styles.attribution}><Txt s={9} c="#274b30">© OpenStreetMap contributors</Txt></Press>
    {failed&&<View style={styles.network}><Txt s={10} c="#704b20" style={{flex:1}}>Một phần nền bản đồ chưa tải được.</Txt><Press label="Tải lại nền bản đồ" onPress={()=>{setFailed(false);setRetry(n=>n+1);}} style={{padding:6}}><Txt s={10} w="700" c="#2e7d32">Thử lại</Txt></Press></View>}
    {pickerVisible&&<View style={[styles.clusterPicker,{maxHeight:clusterPickerHeight,backgroundColor:dark?'#1d3024':'#fff'}]}>
      <View style={styles.clusterPickerHeader}><Txt s={12} w="700" style={{flex:1}}>Chọn địa điểm trong cụm</Txt><Press label="Đóng danh sách cụm" onPress={()=>setExpandedIds(null)} style={{padding:6}}><Icon name="close" size={19}/></Press></View>
      <ScrollView style={{maxHeight:Math.max(0,clusterPickerHeight-60)}} nestedScrollEnabled keyboardShouldPersistTaps="handled">{expandedPlaces.map(place=><Press key={place.id} label={`Chọn địa điểm ${place.name}`} onPress={()=>selectPlace(place)} style={styles.clusterPickerRow}><BinIcon place={place} size={30} observation={observations[place.id]}/><View style={{flex:1}}><Txt s={12} w="600" numberOfLines={2}>{place.name}</Txt><Txt s={10} c="#647d6b" numberOfLines={1}>{getBinVisual(place).label}</Txt></View><Icon name="chevron-forward" size={16} color="#4b6d52"/></Press>)}</ScrollView>
    </View>}
  </View>;
}
const styles=StyleSheet.create({
  frame:{overflow:'hidden',backgroundColor:'#e6eee3',minHeight:230},
  marker:{position:'absolute',alignItems:'center',zIndex:3},
  markerTail:{width:0,height:0,borderLeftWidth:6,borderRightWidth:6,borderTopWidth:7,borderLeftColor:'transparent',borderRightColor:'transparent',marginTop:-2},
  selectedMarker:{zIndex:7,elevation:5},
  halo:{position:'absolute',backgroundColor:'rgba(41,131,67,0.22)',borderWidth:1,borderColor:'rgba(255,255,255,0.8)'},
  cluster:{position:'absolute',width:52,height:52,borderRadius:26,backgroundColor:'rgba(51,131,75,0.22)',alignItems:'center',justifyContent:'center',zIndex:4},
  clusterInner:{width:40,height:40,borderRadius:20,borderWidth:2,borderColor:'#fff',backgroundColor:'#2b7650',alignItems:'center',justifyContent:'center',elevation:3},
  selectedLabel:{position:'absolute',borderWidth:1,borderColor:'#6c9d79',borderRadius:10,paddingHorizontal:10,paddingVertical:6,zIndex:8,elevation:6},
  smallLabel:{position:'absolute',width:118,paddingVertical:3,paddingHorizontal:5,borderRadius:5,zIndex:2},
  clusterPicker:{position:'absolute',left:12,right:12,bottom:26,borderRadius:14,borderWidth:1,borderColor:'#bfd4c3',padding:10,zIndex:20,elevation:8},
  clusterPickerHeader:{flexDirection:'row',alignItems:'center',paddingBottom:4},
  clusterPickerRow:{flexDirection:'row',alignItems:'center',gap:9,minHeight:48,paddingVertical:7,borderTopWidth:1,borderTopColor:'#dce9df'},
  location:{position:'absolute',width:20,height:20,borderRadius:10,backgroundColor:'#2a75df',borderWidth:3,borderColor:'#fff',elevation:3},
  zoom:{position:'absolute',right:12,top:12,borderRadius:12,overflow:'hidden',backgroundColor:'#fff',elevation:3},
  zoomButton:{width:40,height:39,alignItems:'center',justifyContent:'center'},
  attribution:{position:'absolute',right:0,bottom:0,backgroundColor:'rgba(255,255,255,0.94)',paddingHorizontal:6,paddingVertical:4},
  scale:{position:'absolute',left:0,bottom:0,backgroundColor:'rgba(255,255,255,0.94)',paddingHorizontal:5,paddingVertical:4},
  crosshair:{position:'absolute',left:'50%',top:'50%',marginLeft:-19,marginTop:-19},
  network:{position:'absolute',left:12,right:62,top:12,backgroundColor:'#fff5dd',borderRadius:8,paddingLeft:8,flexDirection:'row',alignItems:'center'},
});
