import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, PanResponder, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { Icon, Press, Txt } from '../ui';
import { useTheme } from '../theme';
import { DEFAULT_VIEW, clampZoom, screenPosition } from '../services/mapMath';
import { validCoordinates } from '../services/places';
import { getBinVisual } from '../services/binCatalog';
import { clusterMapMarkers, focusMarkerCluster, separateSelectedMarkers } from '../services/markerClusters';
import { beginMapGesture, coordinateAtPoint, moveMapGesture, normalizeMapCamera, tileSnapshotLayout, touchGeometry, visibleTileSnapshot } from '../services/mapInteraction';
import { BinIcon, binObservationLabel } from './BinIcon';
import { TILE_TIMEOUT_MS, reconcileMapTiles, summarizeTileRequests, retryFailedMapTiles, pruneTileResults } from '../services/mapTiles';

const TILE_TEMPLATE = process.env.EXPO_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const tileUri = tile => TILE_TEMPLATE.replace('{z}',tile.z).replace('{x}',tile.x).replace('{y}',tile.y);
const sameCamera = (a,b) => a.latitude===b.latitude&&a.longitude===b.longitude&&a.zoom===b.zoom;
const webTouchStyle = Platform.OS==='web'?{touchAction:'none',userSelect:'none'}:null;
function eventPoints(event,bounds,released=false) {
  const native=event.nativeEvent??event;
  const touches=native.touches?.length?Array.from(native.touches):released&&native.changedTouches?.length?Array.from(native.changedTouches):native.touches?[]:[native];
  return touches.map(touch=>({
    x:bounds&&Number.isFinite(touch.pageX)?touch.pageX-bounds.x:touch.locationX??native.locationX,
    y:bounds&&Number.isFinite(touch.pageY)?touch.pageY-bounds.y:touch.locationY??native.locationY,
  })).filter(point=>Number.isFinite(point.x)&&Number.isFinite(point.y));
}
const MapTile=React.memo(function MapTile({tile,onResult}) {
  // Native iOS Image may remain pending on a stalled connection. A watchdog
  // enables targeted retry without cache-busting or downloading other tiles.
  const source=useMemo(()=>Platform.OS==='web'?{uri:tile.uri}:{uri:tile.uri,headers:{'User-Agent':'GreenSteps/1.5.0 (+https://github.com/lethanhvu005/UX-UI)'},cache:'default'},[tile.uri]);
  const finished=useRef(false), timer=useRef(null);
  useEffect(()=>{
    if(!finished.current)timer.current=setTimeout(()=>{
      timer.current=null;
      onResult(tile.requestId,'failed');
    },TILE_TIMEOUT_MS);
    return()=>clearTimeout(timer.current);
  },[tile.requestId,onResult]);
  const complete=status=>{
    finished.current=true;
    clearTimeout(timer.current);
    // A late successful response can still recover a timed-out tile.
    onResult(tile.requestId,status);
  };
  return <Image pointerEvents="none" source={source} resizeMode="stretch" fadeDuration={0} style={{position:'absolute',left:tile.left,top:tile.top,width:256.5,height:256.5}} onLoad={()=>complete('loaded')} onError={()=>complete('failed')}/>;
});
export function RecyclingMap({ viewport = DEFAULT_VIEW, onViewportChange, onCameraMove, markers = [], selectedId, onSelect, origin, route, observations = {}, showLabels = false, pickMode = false, onPick, onLongPress, onClusterPickerChange, style }) {
  const { dark } = useTheme();
  const [size,setSize] = useState({width:390,height:320});
  const [camera,setCamera] = useState(()=>normalizeMapCamera(viewport));
  const [tileFrame,setTileFrame] = useState(null);
  const [tileStats,setTileStats] = useState({pending:0,failed:0});
  const [expandedIds,setExpandedIds] = useState(null);
  const pickerChange=useRef(onClusterPickerChange);
  pickerChange.current=onClusterPickerChange;
  const latest=useRef({onViewportChange,onCameraMove,pickMode,onPick,onLongPress});
  latest.current={onViewportChange,onCameraMove,pickMode,onPick,onLongPress};
  const cameraRef=useRef(camera), sizeRef=useRef(size), gesture=useRef(null);
  const surfaceRef=useRef(null), surfaceBounds=useRef(null), hasLayout=useRef(false);
  const settleTimer=useRef(null), holdTimer=useRef(null), mounted=useRef(true), lastRetry=useRef(0);
  const frameRef=useRef(null), tileResults=useRef(new Map()), tileSerial=useRef(0);
  const nextTileId=()=>++tileSerial.current;
  const refreshTileStats=()=>{
    if(!mounted.current)return;
    const {pending,failed}=summarizeTileRequests(frameRef.current?.tiles??[],tileResults.current);
    setTileStats(previous=>previous.pending===pending&&previous.failed===failed?previous:{pending,failed});
  };
  const tileResult=useMemo(()=>(requestId,status)=>{
    if(!mounted.current||!frameRef.current?.tiles.some(tile=>tile.requestId===requestId))return;
    // Ignore callbacks belonging to an image removed by a retry or pan.
    if(tileResults.current.get(requestId)==='loaded'&&status==='failed')return;
    tileResults.current.set(requestId,status);
    refreshTileStats();
  },[]);
  const commitTiles=()=>{
    const currentSize=sizeRef.current;
    const frame=visibleTileSnapshot(cameraRef.current,currentSize.width,currentSize.height);
    frame.tiles=reconcileMapTiles(frame.tiles,frameRef.current?.tiles,tileUri,nextTileId);
    pruneTileResults(frame.tiles,tileResults.current);
    frameRef.current=frame;setTileFrame(frame);refreshTileStats();
  };
  const queueTiles=(delay=120)=>{
    clearTimeout(settleTimer.current);
    if(!hasLayout.current||!mounted.current)return;
    // First layout loads immediately; a gesture cannot cancel the initial frame.
    if(!frameRef.current){commitTiles();return;}
    settleTimer.current=setTimeout(()=>{
      if(!mounted.current||gesture.current)return;
      commitTiles();
    },delay);
  };
  const moveCamera=next=>{
    const value=normalizeMapCamera(next);
    if(!sameCamera(cameraRef.current,value)){cameraRef.current=value;setCamera(value);latest.current.onCameraMove?.(value);}
    return value;
  };
  const update=next=>{setExpandedIds(null);const value=moveCamera(next);latest.current.onViewportChange?.(value);queueTiles();};
  const measureSurface=()=>surfaceRef.current?.measureInWindow?.((x,y)=>{if(Number.isFinite(x)&&Number.isFinite(y))surfaceBounds.current={x,y};});
  const handleLayout=event=>{
    const {width,height}=event.nativeEvent.layout;if(width<=0||height<=0)return;
    const next={width,height};sizeRef.current=next;hasLayout.current=true;
    setSize(previous=>previous.width===width&&previous.height===height?previous:next);
    measureSurface();queueTiles(0);
  };
  useEffect(()=>{
    if(!validCoordinates(viewport)||gesture.current)return;
    const next=normalizeMapCamera(viewport);
    if(!sameCamera(cameraRef.current,next)){cameraRef.current=next;setCamera(next);queueTiles();}
  },[viewport.latitude,viewport.longitude,viewport.zoom]);
  useEffect(()=>{mounted.current=true;if(hasLayout.current)queueTiles(0);return()=>{mounted.current=false;clearTimeout(settleTimer.current);clearTimeout(holdTimer.current);};},[]);
  const rebaseTouches=event=>{
    const active=gesture.current;if(!active)return;
    const points=eventPoints(event,active.bounds),dimensions=sizeRef.current;
    if(points.length&&points.length!==active.basis?.geometry.count){
      active.basis=beginMapGesture(cameraRef.current,points,dimensions.width,dimensions.height);
      active.moved=true;clearTimeout(holdTimer.current);
    }
  };
  const finishGesture=(event,terminated=false)=>{
    const active=gesture.current;if(!active)return;
    clearTimeout(holdTimer.current);
    const dimensions=sizeRef.current,points=eventPoints(event,active.bounds,true);
    if(active.moved&&!terminated){const last=moveMapGesture(active.basis,points,dimensions.width,dimensions.height);if(last)moveCamera(last);}
    gesture.current=null;
    if(!terminated&&!active.moved&&!active.held&&latest.current.pickMode&&points.length===1){
      const coordinate=coordinateAtPoint(cameraRef.current,points[0],dimensions.width,dimensions.height);
      const value=moveCamera({...coordinate,zoom:cameraRef.current.zoom});
      latest.current.onViewportChange?.(value);latest.current.onPick?.(coordinate);
    }else if(active.moved)latest.current.onViewportChange?.(cameraRef.current);
    queueTiles();
  };
  const responder=useMemo(()=>PanResponder.create({
    // Bubble at touch-start gives marker Pressables priority, but immediately
    // owns blank-map touches before a parent Modal/ScrollView can steal a drag.
    onStartShouldSetPanResponder:()=>true,
    onStartShouldSetPanResponderCapture:event=>{measureSurface();return (event.nativeEvent.touches?.length??0)>1;},
    onMoveShouldSetPanResponder:(event,g)=>Math.abs(g.dx)+Math.abs(g.dy)>4||(event.nativeEvent.touches?.length??0)>1,
    onMoveShouldSetPanResponderCapture:(event,g)=>Math.abs(g.dx)+Math.abs(g.dy)>4||(event.nativeEvent.touches?.length??0)>1,
    onPanResponderGrant:event=>{
      clearTimeout(settleTimer.current);clearTimeout(holdTimer.current);setExpandedIds(null);
      const native=event.nativeEvent;
      // In pick mode the empty map is the touch target, so this also handles a
      // modal moving after keyboard dismissal before measureInWindow returns.
      const bounds=latest.current.pickMode&&[native.pageX,native.pageY,native.locationX,native.locationY].every(Number.isFinite)
        ?{x:native.pageX-native.locationX,y:native.pageY-native.locationY}:surfaceBounds.current;
      const points=eventPoints(event,bounds),dimensions=sizeRef.current;
      const basis=beginMapGesture(cameraRef.current,points,dimensions.width,dimensions.height);
      gesture.current={basis,bounds,moved:points.length>1,held:false};
      if(!latest.current.pickMode&&latest.current.onLongPress&&points.length===1){
        const coordinate=coordinateAtPoint(cameraRef.current,points[0],dimensions.width,dimensions.height);
        holdTimer.current=setTimeout(()=>{const active=gesture.current;if(active&&!active.moved){active.held=true;latest.current.onLongPress?.(coordinate);}},550);
      }
    },
    onPanResponderStart:rebaseTouches,
    onPanResponderEnd:rebaseTouches,
    onPanResponderMove:event=>{
      const active=gesture.current;if(!active?.basis)return;
      const points=eventPoints(event,active.bounds),geometry=touchGeometry(points),dimensions=sizeRef.current;
      if(!geometry)return;
      if(geometry.count!==active.basis.geometry.count){rebaseTouches(event);return;}
      if(!active.moved&&Math.hypot(geometry.x-active.basis.geometry.x,geometry.y-active.basis.geometry.y)<=4)return;
      active.moved=true;clearTimeout(holdTimer.current);
      const next=moveMapGesture(active.basis,points,dimensions.width,dimensions.height);if(next)moveCamera(next);
    },
    onPanResponderRelease:event=>finishGesture(event),
    onPanResponderTerminate:event=>finishGesture(event,true),
    onPanResponderTerminationRequest:()=>false,
    onShouldBlockNativeResponder:()=>true,
  }),[]);
  const tileLayout=tileSnapshotLayout(tileFrame,camera,size.width,size.height);
  const project=coord=>screenPosition(coord,camera,camera.zoom,size.width,size.height);
  const points=route?.coordinates?.map(project).map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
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
  const retryTiles=()=>{
    if(Date.now()-lastRetry.current<1500)return;
    lastRetry.current=Date.now();
    const previous=frameRef.current;
    if(!previous)return;
    const tiles=retryFailedMapTiles(previous.tiles,tileResults.current,nextTileId);
    if(tiles.every((tile,index)=>tile===previous.tiles[index]))return;
    const next={...previous,tiles};
    pruneTileResults(tiles,tileResults.current);
    frameRef.current=next;setTileFrame(next);refreshTileStats();
  };
  const ownPosition=validCoordinates(origin)?project(origin):null;
  return <View style={[styles.frame,style]} onLayout={handleLayout}>
    <View ref={surfaceRef} collapsable={false} onLayout={measureSurface} style={[StyleSheet.absoluteFill,webTouchStyle]} {...responder.panHandlers} testID="recycling-map-surface" accessibilityLabel={pickMode?'Bản đồ tương tác: kéo hoặc chạm để chọn vị trí, dùng hai ngón tay để thu phóng':'Bản đồ tương tác: kéo để di chuyển, dùng hai ngón tay hoặc nút cộng trừ để thu phóng'}>
      {tileFrame&&tileLayout&&<View pointerEvents="none" style={{position:'absolute',left:tileLayout.left,top:tileLayout.top,width:tileFrame.width,height:tileFrame.height,transform:[{scale:tileLayout.scale}]}}>{tileFrame.tiles.map(tile=><MapTile key={`${tile.key}:${tile.requestId}`} tile={tile} onResult={tileResult}/>)}</View>}
      {dark&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(12,28,17,0.12)'}]}/>}
      {points&&<Svg pointerEvents="none" width={size.width} height={size.height} style={StyleSheet.absoluteFill}><Polyline points={points} stroke="#fff" strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" fill="none"/><Polyline points={points} stroke="#287f49" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" fill="none"/></Svg>}
      {ownPosition&&<View pointerEvents="none" style={[styles.location,{left:ownPosition.x-10,top:ownPosition.y-10}]}/>}
      {!pickMode&&markerViews.some(group=>group.displaced)&&<Svg pointerEvents="none" width={size.width} height={size.height} style={StyleSheet.absoluteFill}>{markerViews.filter(group=>group.displaced).map(group=><Line key={group.id} x1={group.x} y1={group.y} x2={group.displayX} y2={group.displayY} stroke={dark?'#c8dccb':'#456c51'} strokeWidth={2} strokeDasharray="3 3"/>)}</Svg>}
      {!pickMode&&markerViews.map(group=>{
        if(group.type==='cluster')return <Press key={group.id} label={camera.zoom>=19?`Xem ${group.count} địa điểm trùng vị trí`:`Phóng to cụm ${group.count} địa điểm`} onPress={()=>openCluster(group)} style={[styles.cluster,{left:group.displayX-26,top:group.displayY-26}]}><View style={styles.clusterInner}><Txt s={16} w="800" c="#fff">{group.count}</Txt><Txt s={8} w="600" c="#fff">điểm</Txt></View></Press>;
        const place=group.places[0], visual=getBinVisual(place), observation=observations[place.id], observed=binObservationLabel(observation);
        const markerSize=group.selected?42:38;
        const completePin=visual.icon==='trash-outline';
        return <Press key={group.id} label={`Vị trí ${place.name} · ${visual.label}${observed?` · ${observed}`:''}`} onPress={()=>selectPlace(place)} style={[styles.marker,{left:group.displayX-(markerSize+4)/2,top:group.displayY-markerSize-(completePin?0:5),width:markerSize+4,height:markerSize+8},group.selected&&styles.selectedMarker]}>
          {group.selected&&<View pointerEvents="none" style={[styles.halo,{width:markerSize+16,height:markerSize+16,borderRadius:(markerSize+16)/2,left:-6,top:-7}]}/>}
          <BinIcon place={place} size={markerSize} selected={group.selected} observation={observation}/>
          {!completePin&&<View pointerEvents="none" style={[styles.markerTail,{borderTopColor:visual.color}]}/>}
        </Press>;
      })}
      {!pickMode&&showLabels&&camera.zoom>=18&&markerViews.length<=8&&markerViews.filter(group=>group.type==='marker'&&!group.selected).map(group=><View key={`label:${group.id}`} pointerEvents="none" style={[styles.smallLabel,{left:Math.max(6,Math.min(size.width-124,group.displayX-58)),top:Math.max(6,group.displayY-66),backgroundColor:dark?'#20362a':'rgba(255,255,255,0.96)'}]}><Txt s={10} w="600" c="#234b2e" numberOfLines={1}>{group.places[0].name}</Txt></View>)}
      {!pickMode&&selectedPlace&&<View pointerEvents="none" style={[styles.selectedLabel,{width:labelWidth,left:Math.max(12,Math.min(size.width-labelWidth-12,selectedMarker.displayX-labelWidth/2)),top:Math.max(10,Math.min(size.height-74,selectedMarker.displayY-98)),backgroundColor:dark?'#1d3024':'#fff'}]}><Txt s={11} w="700" c="#203a29" numberOfLines={2}>{selectedPlace.name}</Txt><Txt s={9} c="#4c7054" numberOfLines={1}>{getBinVisual(selectedPlace).label}</Txt></View>}
    </View>
    <View style={styles.zoom}>
      <Press label="Phóng to bản đồ" onPress={()=>update({...cameraRef.current,zoom:clampZoom(cameraRef.current.zoom+1)})} disabled={camera.zoom>=19} style={styles.zoomButton}><Icon name="add" size={23} color="#254c2b"/></Press>
      <View style={{height:1,backgroundColor:'#e0e9df'}}/>
      <Press label="Thu nhỏ bản đồ" onPress={()=>update({...cameraRef.current,zoom:clampZoom(cameraRef.current.zoom-1)})} disabled={camera.zoom<=3} style={styles.zoomButton}><Icon name="remove" size={23} color="#254c2b"/></Press>
    </View>
    {pickMode&&<View pointerEvents="none" style={styles.crosshair}><Icon name="add-circle-outline" size={38} color="#d93232"/></View>}
    <View pointerEvents="none" style={styles.scale}><Txt s={9} c="#304c36">Z{camera.zoom} · {camera.latitude.toFixed(4)}, {camera.longitude.toFixed(4)}</Txt></View>
    <Press label="Bản quyền OpenStreetMap" onPress={()=>Linking.openURL('https://www.openstreetmap.org/copyright').catch(()=>{})} style={styles.attribution}><Txt s={9} c="#274b30">© OpenStreetMap contributors</Txt></Press>
    {tileStats.failed>0&&<Press label="Tải lại nền bản đồ" onPress={retryTiles} style={styles.network}><Icon name="refresh-outline" size={19} color="#2e7d32"/><Txt s={10} c="#274b30">Tải lại</Txt></Press>}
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
  network:{position:'absolute',right:66,top:12,backgroundColor:'#ffffff',borderRadius:14,paddingHorizontal:10,height:36,flexDirection:'row',gap:5,alignItems:'center',justifyContent:'center'},
});
