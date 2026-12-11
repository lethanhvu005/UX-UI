import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, ScrollView, StyleSheet, TextInput, View } from '../primitives';
import { C, z, shadow } from '../theme';
import { Btn, CloseX, Icon, Img, Overlay, Press, Screen, Scroll, Txt, WhiteHeader } from '../ui';
import { useNav, useStore } from '../nav';
import { appendGameResult, bestGameResult, boardResult, computerMove, createGreenRound, DUCK_LEVELS, duckOpponentDistance, formatGameTime, gradeGreenRound, greenScore, GREEN_LEVELS, localDay, parseSchedule, WASTE_BINS } from '../services/gameLogic';
import { normalizeText } from '../services/recycleKnowledge';
import { cancelReminder, scheduleReminder } from '../services/notifications';

const GAME_LIST = [
  { id: 'green', title: 'Sứ mệnh xanh', img: 'gm_beach', route: 'gameLoading', detail: '3 cấp độ · 16 loại vật phẩm', icon: 'leaf-outline' },
  { id: 'xo', title: 'XO', img: 'gm_xo', route: 'gameXO', detail: '3 mức máy · 2 người cùng chơi', icon: 'grid-outline' },
  { id: 'duck', title: 'Đua vịt', img: 'gm_duck', route: 'gameDuck', detail: '3 đường đua · Chạm để chèo', icon: 'water-outline' },
];
const XO_LEVELS = [{ id:'easy',label:'Dễ' },{ id:'normal',label:'Vừa' },{ id:'hard',label:'Khó' }];
const uniqueId = prefix => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
const levelName = (id, game) => id === 'friends' ? 'Cùng bạn' : (game === 'green' ? GREEN_LEVELS : game === 'duck' ? DUCK_LEVELS : XO_LEVELS).find(level => level.id === id)?.label || '';

function useGameFinish(game) {
  const store = useStore(); const currentStore = useRef(store); currentStore.current = store;
  const round = useRef(uniqueId(game)); const done = useRef(false); const mounted = useRef(true);
  const [result,setResult] = useState(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const finish = useCallback(async ({ won,score=0,label,...details }) => {
    if(done.current)return;
    done.current=true;
    const roundId=round.current, session=currentStore.current;
    let award={ok:false};
    try {
      if(won)award=await session.claimPoints({id:`game:${game}:${localDay()}`,points:3,label:`Trò chơi “${label}”`});
      const item={id:roundId,game,won,score,label,...details,createdAt:new Date().toISOString(),points:award.ok?3:0};
      const saved=await session.update(s=>({gameResults:appendGameResult(s.gameResults,item)}));
      const message=saved?.ok===false||award.persisted===false
        ? 'Kết quả chưa được lưu bền. Giữ app mở và dùng nút Thử lưu lại trên thông báo.'
        : won ? award.ok ? 'Đã cộng 3 điểm xanh vào tài khoản.' : award.duplicate ? 'Bạn đã nhận thưởng trò này hôm nay. Kỷ lục mới vẫn được lưu.' : award.message||award.reason||'Chưa ghi nhận được phần thưởng.'
        : 'Đã lưu kết quả. Chơi lại để tiến bộ hơn nhé!';
      if(mounted.current&&round.current===roundId)setResult({...item,message});
    } catch {
      if(mounted.current&&round.current===roundId)setResult({won,score,label,...details,points:0,message:'Chưa lưu được kết quả. Kiểm tra thông báo lưu dữ liệu ở đầu màn hình.'});
    }
  },[game]);
  const reset=()=>{round.current=uniqueId(game);done.current=false;setResult(null);};
  return {finish,result,reset};
}

// Count only active play. Pausing, reading round feedback and app backgrounding
// do not consume time. getMs also protects against delayed interval callbacks.
function usePlayClock(running) {
  const accumulated=useRef(0), started=useRef(null); const [elapsed,setElapsed]=useState(0);
  const getMs=useCallback(()=>accumulated.current+(started.current==null?0:Date.now()-started.current),[]);
  useEffect(()=>{
    if(!running)return;
    started.current=Date.now();
    const timer=setInterval(()=>setElapsed(getMs()/1000),100);
    return()=>{clearInterval(timer);if(started.current!=null)accumulated.current+=Date.now()-started.current;started.current=null;};
  },[running,getMs]);
  const reset=()=>{accumulated.current=0;started.current=running?Date.now():null;setElapsed(0);};
  return {elapsed,getMs,reset};
}
function useCountdown(active,onStart) {
  const [count,setCount]=useState(3);const next=useRef(onStart);next.current=onStart;
  useEffect(()=>{
    if(!active)return;
    setCount(3);let value=3;
    const timer=setInterval(()=>{value-=1;if(value<=0){clearInterval(timer);next.current();}else setCount(value);},750);
    return()=>clearInterval(timer);
  },[active]);
  return count;
}
function usePauseOnLeave(active,pause) {
  const handler=useRef(pause);handler.current=pause;
  useEffect(()=>{
    if(!active)return;
    const app=AppState.addEventListener('change',state=>{if(state!=='active')handler.current();});
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{handler.current();return true;});
    return()=>{app.remove();back.remove();};
  },[active]);
}
function Countdown({visible,count,onPause}) {
  return <Overlay visible={visible} onClose={onPause}><View style={st.dialog}><Txt s={18} center w="700">Chuẩn bị nhé!</Txt><Txt s={84} center w="800" c={C.greenDeep} style={{marginVertical:z(18)}}>{count}</Txt><Txt s={13} center c={C.grey}>Ván chơi sẽ bắt đầu ngay</Txt><Press label="Tạm dừng đếm ngược" onPress={onPause} style={{padding:z(15),marginTop:z(10)}}><Txt s={13} center c={C.greenDeep}>Tạm dừng</Txt></Press></View></Overlay>;
}
function PausePanel({visible,onResume,onRestart,onSettings,onQuit}) {
  return <Overlay visible={visible} onClose={onResume}><View style={st.dialog}><Icon name="pause-circle-outline" size={54} color={C.green}/><Txt s={24} w="700" style={{marginTop:z(12)}}>Đã tạm dừng</Txt><Txt s={14} c={C.grey} style={{marginTop:z(8),lineHeight:z(21)}}>Thời gian và lượt chơi được giữ nguyên.</Txt><Btn title="Tiếp tục chơi" onPress={onResume} style={{marginTop:z(22)}}/><Btn title="Chơi lại từ đầu" onPress={onRestart} bg="#e7f2e1" color={C.greenDeep} style={{marginTop:z(10)}}/>{onSettings&&<Btn title="Đổi chế độ" onPress={onSettings} bg="#e7f2e1" color={C.greenDeep} style={{marginTop:z(10)}}/>}<Press label="Rời ván chơi" onPress={onQuit} style={{padding:z(16)}}><Txt s={14} center c={C.grey}>Rời ván chơi</Txt></Press></View></Overlay>;
}
function ResultCard({result,onAgain,onSettings}) {
  const nav=useNav();
  return <Overlay visible={!!result} onClose={onSettings}><View style={st.dialog}>
    <View style={{alignItems:'center'}}><View style={[st.resultBadge,{backgroundColor:result?.won?'#e4f3d7':'#f9eedb'}]}><Icon name={result?.outcome==='draw'?'remove-outline':result?.won?'trophy-outline':'fitness-outline'} size={40} color={result?.won?C.greenDeep:'#ae7729'}/></View><Txt s={24} w="800" center style={{marginTop:z(14)}}>{result?.heading||(result?.won?'Hoàn thành xuất sắc!':'Thử sức lần nữa!')}</Txt><Txt s={14} center c={C.grey} style={{marginTop:z(8),lineHeight:z(20)}}>{result?.summary}</Txt></View>
    <View style={st.statsRow}><Stat value={result?.score??0} label="Điểm ván"/><Stat value={result?.durationMs?`${(result.durationMs/1000).toFixed(1)}s`:'—'} label="Thời gian"/><Stat value={result?.points?`+${result.points}`:'0'} label="Điểm xanh"/></View>
    <Txt s={13} center c={C.greenDeep} style={{marginTop:z(16),lineHeight:z(20)}}>{result?.message}</Txt>
    <Btn title="Chơi lại" onPress={onAgain} style={{marginTop:z(20)}}/><Btn title="Đổi chế độ" onPress={onSettings} bg="#e7f2e1" color={C.greenDeep} style={{marginTop:z(10)}}/><Press label="Về khu trò chơi" onPress={()=>nav.reset('games')} style={{padding:z(14)}}><Txt s={14} center c={C.grey}>Về khu trò chơi</Txt></Press>
  </View></Overlay>;
}
function Stat({value,label}) {return <View style={st.stat}><Txt s={23} w="800" c={C.greenDeep}>{value}</Txt><Txt s={10} center c={C.grey} style={{marginTop:z(5)}}>{label}</Txt></View>;}
function ChoiceRow({options,value,onChange,disabled=false}) {return <View style={st.choiceRow}>{options.map(option=><Press key={option.id} label={option.label} disabled={disabled} onPress={()=>onChange(option.id)} style={[st.choice,value===option.id&&st.choiceActive]}><Txt s={13} w="700" c={value===option.id?C.white:C.greenDeep}>{option.label}</Txt></Press>)}</View>;}
function LevelCards({levels,value,onChange,bestResults,game}) {return <View style={{gap:z(10)}}>{levels.map(level=>{const best=bestGameResult(bestResults,game,level.id);return <Press key={level.id} label={`Mức ${level.label}`} onPress={()=>onChange(level.id)} style={[st.levelCard,value===level.id&&{borderColor:C.green,backgroundColor:'#edf8e8'}]}><Icon name={value===level.id?'radio-button-on':'radio-button-off'} color={C.green} size={24}/><View style={{flex:1,marginLeft:z(12)}}><Txt s={16} w="700">{level.label}</Txt><Txt s={12} c={C.grey} style={{marginTop:z(5),lineHeight:z(18)}}>{level.detail}</Txt>{best&&<Txt s={11} c={C.greenDeep} style={{marginTop:z(5)}}>Kỷ lục: {game==='duck'&&best.durationMs?`${(best.durationMs/1000).toFixed(1)} giây`:`${best.score} điểm`}</Txt>}</View></Press>;})}</View>;}

export function Games() {
  const nav=useNav(),store=useStore();const [q,setQ]=useState('');const [playedOnly,setPlayedOnly]=useState(false);const [showAllHistory,setShowAllHistory]=useState(false);
  const results=store.gameResults||[];
  const games=GAME_LIST.filter(game=>normalizeText(game.title).includes(normalizeText(q))&&(!playedOnly||results.some(item=>item.game===game.id)));
  const today=localDay();const rewarded=GAME_LIST.filter(game=>store.claimedRewards?.[`game:${game.id}:${today}`]).length;
  return <Screen nav={false}><WhiteHeader title="Khu trò chơi" size={28}/><Scroll pad={35}>
    <View style={st.hubHero}><View style={{flex:1}}><Txt s={26} w="800" c={C.greenDeep}>Chơi vui,{ '\n' }sống xanh hơn</Txt><Txt s={13} c={C.grey} style={{marginTop:z(10),lineHeight:z(20)}}>Thử thách kỹ năng, giữ kỷ lục và nhận điểm xanh mỗi ngày.</Txt></View><Img name="mascot_earth" mode="contain" style={{width:z(105),height:z(118)}}/></View>
    <View style={{paddingHorizontal:z(20)}}><View style={st.rewardStrip}><Icon name="gift-outline" color={C.greenDeep} size={22}/><Txt s={12} c={C.greenDeep} style={{flex:1,marginLeft:z(9)}}>Hôm nay: đã nhận thưởng {rewarded}/3 trò · Tối đa 9 điểm</Txt></View><View style={st.statsRow}><Stat value={results.length} label="Ván đã chơi"/><Stat value={results.filter(item=>item.won).length} label="Ván đạt mục tiêu"/><Stat value={results.reduce((n,item)=>n+(item.points||0),0)} label="Điểm đã nhận"/></View></View>
    <View style={{flexDirection:'row',gap:z(10),padding:z(20)}}><Btn title="Chơi cùng bạn" onPress={()=>nav.go('gameXO',{mode:'friends'})} h={42} s={13} style={{flex:1}} icon={<Icon name="people-outline" color={C.white} size={18}/>}/><Btn title="Lịch chơi" onPress={()=>nav.go('gameSchedule')} h={42} s={13} bg="#e7f2e1" color={C.greenDeep} style={{flex:1}} icon={<Icon name="calendar-outline" color={C.greenDeep} size={18}/>}/></View>
    <View style={{paddingHorizontal:z(20),flexDirection:'row',gap:z(10),alignItems:'center'}}><View style={[st.searchBox,{flex:1}]}><Icon name="search-outline" size={19} color={C.grey}/><TextInput value={q} onChangeText={setQ} placeholder="Tìm trò chơi" accessibilityLabel="Tìm trò chơi" style={{flex:1,fontSize:z(14),marginLeft:z(8),paddingVertical:z(10),color:C.text}}/></View><Press label={playedOnly?'Hiện tất cả trò chơi':'Chỉ hiện trò đã chơi'} onPress={()=>setPlayedOnly(v=>!v)} style={[st.filter,playedOnly&&{backgroundColor:C.green}]}><Icon name="options-outline" size={22} color={playedOnly?C.white:C.greenDeep}/></Press></View>
    <View style={{padding:z(20),gap:z(15)}}>{games.map(game=><Press key={game.id} label={game.title} onPress={()=>nav.go(game.route)} style={st.gameCard}><Img name={game.img} style={{width:z(112),height:z(120),borderRadius:z(15)}}/><View style={{flex:1,marginLeft:z(16)}}><Txt s={20} w="800">{game.title}</Txt><Txt s={12} c={C.grey} style={{marginTop:z(7),lineHeight:z(19)}}>{game.detail}</Txt><View style={{flexDirection:'row',alignItems:'center',gap:z(6),marginTop:z(13)}}><Txt s={13} w="700" c={C.greenDeep}>Bắt đầu chơi</Txt><Icon name="arrow-forward" size={17} color={C.greenDeep}/></View></View></Press>)}{!games.length&&<Txt s={14} center c={C.grey} style={{padding:z(20)}}>Không có trò chơi phù hợp.</Txt>}</View>
    <View style={{paddingHorizontal:z(20)}}><View style={st.rowBetween}><Txt s={19} w="700">Lịch sử ván chơi</Txt>{results.length>5&&<Press label={showAllHistory?'Thu gọn lịch sử':'Xem tất cả lịch sử'} onPress={()=>setShowAllHistory(v=>!v)}><Txt s={12} c={C.greenDeep}>{showAllHistory?'Thu gọn':'Xem tất cả'}</Txt></Press>}</View>{!results.length&&<View style={st.empty}><Icon name="game-controller-outline" size={35} color={C.green}/><Txt s={14} center c={C.grey} style={{marginTop:z(10)}}>Kỷ lục đầu tiên đang chờ bạn.</Txt></View>}{results.slice(0,showAllHistory?100:5).map(item=><View key={item.id} style={st.historyRow}><Icon name={item.won?'checkmark-circle':'refresh-circle-outline'} color={item.won?C.green:C.grey} size={25}/><View style={{flex:1,marginHorizontal:z(10)}}><Txt s={14} w="700">{item.label} {item.difficulty?`· ${levelName(item.difficulty,item.game)}`:''}</Txt><Txt s={11} c={C.grey} style={{marginTop:z(4)}}>{new Date(item.createdAt).toLocaleString('vi-VN')}</Txt>{item.summary&&<Txt s={11} c={C.grey} numberOfLines={2} style={{marginTop:z(4)}}>{item.summary}</Txt>}</View><View style={{alignItems:'flex-end'}}><Txt s={13} w="700" c={C.greenDeep}>{item.score} đ</Txt><Txt s={10} c={C.grey} style={{marginTop:z(5)}}>{item.points?`+${item.points} điểm xanh`:'Đã lưu'}</Txt></View></View>)}</View>
    <Txt s={11} center c={C.grey} style={{margin:z(20),lineHeight:z(18)}}>Chơi với máy hoặc cùng bạn trên một thiết bị. Kết quả được lưu vào hồ sơ đang đăng nhập.</Txt>
  </Scroll></Screen>;
}
// Keep the existing navigation route without a simulated loading progress bar.
export function GameLoading(){return <GameLobby/>;}
export function GameLobby() {
  const nav=useNav(),store=useStore();const [difficulty,setDifficulty]=useState('practice');
  return <Screen nav={false} bg="#f2f8ee"><WhiteHeader title="Sứ mệnh xanh" size={27}/><Scroll pad={35}><View style={st.greenBanner}><Img name="gm_beach" style={StyleSheet.absoluteFill}/><View style={st.bannerLabel}><Txt s={24} w="800" c={C.white}>Dọn sạch bãi biển</Txt><Txt s={13} c={C.white} style={{marginTop:z(7)}}>4 nhóm rác · 16 vật phẩm khác nhau</Txt></View></View><View style={{padding:z(20)}}><Txt s={20} w="700" style={{marginBottom:z(14)}}>Chọn thử thách của bạn</Txt><LevelCards levels={GREEN_LEVELS} value={difficulty} onChange={setDifficulty} bestResults={store.gameResults} game="green"/><View style={st.tip}><Icon name="bulb-outline" color={C.greenDeep} size={25}/><Txt s={13} c={C.greenDeep} style={{flex:1,marginLeft:z(10),lineHeight:z(20)}}>Chọn vật phẩm rồi chọn nhóm. Có thể đổi nhóm trước khi kiểm tra. Mỗi vòng gồm 8 món; nhóm nguy hại được thu gom riêng.</Txt></View><Btn title="Bắt đầu Sứ mệnh xanh" onPress={()=>nav.replace('gamePlay',{difficulty})} h={54} s={16}/><Txt s={11} c={C.grey} center style={{marginTop:z(12)}}>Hoàn thành thử thách để nhận 3 điểm xanh/ngày.</Txt></View></Scroll></Screen>;
}
function WastePicture({item,size=48}){return item.img?<Img name={item.img} mode="contain" style={{width:z(size),height:z(size)}}/>:<Txt s={size*.7}>{item.emoji}</Txt>;}
export function GamePlay() {
  const nav=useNav();const level=GREEN_LEVELS.find(item=>item.id===nav.route.params?.difficulty)||GREEN_LEVELS[0];
  const [status,setStatus]=useState('countdown'),[roundIndex,setRoundIndex]=useState(0),[seed,setSeed]=useState(Date.now()),[items,setItems]=useState(()=>createGreenRound(0,Date.now()));
  const [placed,setPlaced]=useState({}),[selected,setSelected]=useState(null),[feedback,setFeedback]=useState(null),[help,setHelp]=useState(false),[mistakes,setMistakes]=useState(0),[correctTotal,setCorrectTotal]=useState(0);
  const stageBeforePause=useRef('playing');const ending=useRef(false);const checking=useRef(false);
  const {finish,result,reset}=useGameFinish('green');const clock=usePlayClock(status==='playing');
  const grade=gradeGreenRound(items,placed);const secondsLeft=level.timeLimit?Math.max(0,level.timeLimit-clock.elapsed):0;
  const end=useCallback(({won,correct,mistakeCount,reason})=>{
    if(ending.current)return;ending.current=true;setStatus('finished');
    const durationMs=clock.getMs(),remaining=level.timeLimit?Math.max(0,level.timeLimit-durationMs/1000):0;
    finish({won,score:greenScore(correct,mistakeCount,won?remaining:0),label:'Sứ mệnh xanh',difficulty:level.id,durationMs,correct,total:level.rounds*8,mistakes:mistakeCount,heading:won?'Bãi biển đã sạch hơn!':reason,summary:`Đúng ${correct}/${level.rounds*8} món · ${mistakeCount} lượt xếp sai`});
  },[clock.getMs,finish,level]);
  useEffect(()=>{if(status==='playing'&&level.timeLimit&&clock.elapsed>=level.timeLimit)end({won:false,correct:correctTotal+grade.correct,mistakeCount:mistakes,reason:'Hết thời gian rồi!'});},[status,clock.elapsed,level.timeLimit,correctTotal,grade.correct,mistakes,end]);
  const pause=()=>{if(['playing','countdown','review'].includes(status)){stageBeforePause.current=status;setStatus('paused');}};
  usePauseOnLeave(['playing','countdown'].includes(status),pause);
  const count=useCountdown(status==='countdown',()=>setStatus('playing'));
  const start=()=>{const nextSeed=Date.now();reset();ending.current=false;checking.current=false;clock.reset();setSeed(nextSeed);setRoundIndex(0);setItems(createGreenRound(0,nextSeed));setPlaced({});setSelected(null);setFeedback(null);setMistakes(0);setCorrectTotal(0);setStatus('countdown');};
  const check=()=>{
    if(status!=='playing'||!grade.complete||checking.current)return;
    checking.current=true;setSelected(null);
    if(!grade.wrong.length){
      const nextCorrect=correctTotal+items.length;setCorrectTotal(nextCorrect);
      if(roundIndex===level.rounds-1){end({won:true,correct:nextCorrect,mistakeCount:mistakes});return;}
      setFeedback({success:true,wrong:[]});setStatus('review');
    }else{
      const nextMistakes=mistakes+grade.wrong.length;setMistakes(nextMistakes);
      if(level.lives&&nextMistakes>=level.lives){end({won:false,correct:correctTotal+grade.correct,mistakeCount:nextMistakes,reason:'Hết lượt thử của thử thách'});return;}
      setFeedback({success:false,wrong:grade.wrong});setStatus('review');
    }
  };
  const continueRound=()=>{
    if(feedback?.success){const next=roundIndex+1;setRoundIndex(next);setItems(createGreenRound(next,seed));setPlaced({});}
    else setPlaced(current=>Object.fromEntries(Object.entries(current).filter(([id])=>!feedback.wrong.some(item=>item.id===id))));
    checking.current=false;setFeedback(null);setStatus('playing');
  };
  const quit=()=>nav.reset('games');const change=()=>nav.replace('gameLobby');
  return <Screen nav={false} bg="#eef8e8"><WhiteHeader title="Sứ mệnh xanh" size={25} onBack={()=>status==='finished'?quit():pause()} right={<Press label="Tạm dừng Sứ mệnh xanh" disabled={status==='finished'} onPress={pause} style={{padding:z(8)}}><Icon name="pause-circle-outline" size={27} color={C.greenDeep}/></Press>}/><Scroll pad={30}>
    <View style={{paddingHorizontal:z(18)}}><View style={st.rowBetween}><Txt s={13} w="700" c={C.greenDeep}>{level.label} · Vòng {roundIndex+1}/{level.rounds}</Txt><Press label="Hướng dẫn phân loại" onPress={()=>{pause();setHelp(true);}}><Icon name="help-circle-outline" size={24} color={C.green}/></Press></View><View style={st.statsRow}><Stat value={`${Object.keys(placed).length}/8`} label="Đã xếp nhóm"/><Stat value={level.timeLimit?formatGameTime(secondsLeft):formatGameTime(clock.elapsed)} label={level.timeLimit?'Còn lại':'Thời gian'}/><Stat value={level.lives?Math.max(0,level.lives-mistakes):'∞'} label="Lượt sai còn lại"/></View><View style={st.progress}><View style={{height:'100%',width:`${(correctTotal+Object.keys(placed).length)/(level.rounds*8)*100}%`,backgroundColor:C.green}}/></View></View>
    <View style={st.playScene}><Img name="gm_beach2" style={[StyleSheet.absoluteFill,{opacity:.14}]}/><View style={st.itemGrid}>{items.map(item=><Press key={item.id} label={`${item.name}${placed[item.id]?', đã chọn nhóm':''}`} disabled={status!=='playing'} onPress={()=>{setSelected(value=>value===item.id?null:item.id);}} style={[st.item,selected===item.id&&st.selectedItem,placed[item.id]&&{backgroundColor:'#edf5e8'}]}><WastePicture item={item}/><Txt s={10} center w="600" style={{marginTop:z(6)}}>{item.name}</Txt>{placed[item.id]&&<View style={{marginTop:z(4)}}><Txt s={9} c={C.greenDeep}>{WASTE_BINS.find(bin=>bin.id===placed[item.id])?.label}</Txt></View>}</Press>)}</View></View>
    <Txt s={13} w="600" center c={C.greenDeep} style={{minHeight:z(40),paddingHorizontal:z(18)}}>{selected?`Xếp “${items.find(item=>item.id===selected)?.name}” vào nhóm nào?`:'Chọn vật phẩm, rồi chạm nhóm phù hợp'}</Txt>
    <View style={st.binGrid}>{WASTE_BINS.map(bin=><Press key={bin.id} label={`Nhóm ${bin.label}`} disabled={!selected||status!=='playing'} onPress={()=>{setPlaced(current=>({...current,[selected]:bin.id}));setSelected(null);}} style={[st.bin,{borderColor:bin.color},selected&&{borderWidth:2}]}><Icon name={bin.icon} size={25} color={bin.color}/><Txt s={14} w="800" c={bin.color} style={{marginTop:z(7)}}>{bin.label}</Txt><Txt s={11} c={C.grey} style={{marginTop:z(6)}}>{Object.values(placed).filter(id=>id===bin.id).length} món</Txt></Press>)}</View>
    <View style={{margin:z(18)}}><Btn title={status==='finished'?'Đang lưu kết quả…':grade.complete?'Kiểm tra phân loại':`Còn ${8-Object.keys(placed).length} món chưa xếp`} disabled={!grade.complete||status!=='playing'} onPress={check}/><Txt s={11} c={C.grey} center style={{marginTop:z(12),lineHeight:z(17)}}>Có thể chạm lại vật phẩm để đổi nhóm trước khi kiểm tra.</Txt></View>
  </Scroll>
  <Countdown visible={status==='countdown'} count={count} onPause={pause}/>
  <PausePanel visible={status==='paused'&&!help} onResume={()=>setStatus(stageBeforePause.current)} onRestart={start} onSettings={change} onQuit={quit}/>
  <Overlay visible={status==='review'} onClose={continueRound}><View style={st.dialog}><Icon name={feedback?.success?'checkmark-circle':'bulb-outline'} size={44} color={C.green}/><Txt s={23} w="800" style={{marginTop:z(14)}}>{feedback?.success?'Qua vòng rồi!':'Cùng xem lại nhé'}</Txt><ScrollView style={{maxHeight:z(280)}} contentContainerStyle={{paddingVertical:z(15)}}>{feedback?.success?<Txt s={14} style={{lineHeight:z(22)}}>Bạn đã phân loại đúng cả 8 món. Vòng tiếp theo có bộ vật phẩm mới.</Txt>:feedback?.wrong.map(item=><View key={item.id} style={{marginBottom:z(14)}}><Txt s={14} w="700">{item.name} → {WASTE_BINS.find(bin=>bin.id===item.group)?.label}</Txt><Txt s={12} c={C.grey} style={{marginTop:z(5),lineHeight:z(19)}}>{item.why}</Txt></View>)}</ScrollView><Btn title={feedback?.success?'Sang vòng tiếp theo':'Sửa các món chưa đúng'} onPress={continueRound}/></View></Overlay>
  <Overlay visible={help} onClose={()=>setHelp(false)}><View style={st.dialog}><Txt s={23} w="700">Cách chơi</Txt><Txt s={14} style={{marginVertical:z(18),lineHeight:z(23)}}>{'1. Chạm vật phẩm rồi chạm nhóm.\n2. Chạm lại vật phẩm để đổi lựa chọn.\n3. Xếp đủ 8 món và nhấn Kiểm tra.\n4. Hoàn thành tất cả vòng để nhận thưởng.\n\nMỗi món xếp sai khi kiểm tra dùng một lượt sai. Khi thu gom thực tế, xem quy định của điểm tiếp nhận.'}</Txt><Btn title="Đã hiểu" onPress={()=>setHelp(false)}/></View></Overlay>
  <ResultCard result={result} onAgain={start} onSettings={change}/></Screen>;
}

export function GameXO() {
  const nav=useNav();const [mode,setMode]=useState(nav.route.params?.mode==='friends'?'friends':'computer');const [difficulty,setDifficulty]=useState('normal');const [human,setHuman]=useState('X');
  const [status,setStatus]=useState('ready'),[board,setBoard]=useState(Array(9).fill(null)),[turn,setTurn]=useState('X'),[thinking,setThinking]=useState(false);const boardRef=useRef(board),turnRef=useRef(turn),statusRef=useRef(status);boardRef.current=board;turnRef.current=turn;statusRef.current=status;
  const stageBeforePause=useRef('playing');const {finish,result,reset}=useGameFinish('xo');const clock=usePlayClock(status==='playing');const outcome=boardResult(board);const computer=human==='X'?'O':'X';
  const start=()=>{reset();clock.reset();const empty=Array(9).fill(null);boardRef.current=empty;turnRef.current='X';statusRef.current='countdown';setBoard(empty);setTurn('X');setThinking(false);setStatus('countdown');};
  const settings=()=>{reset();setStatus('ready');setThinking(false);clock.reset();};
  const pause=()=>{if(['playing','countdown'].includes(statusRef.current)){stageBeforePause.current=statusRef.current;statusRef.current='paused';setStatus('paused');setThinking(false);}};
  usePauseOnLeave(['playing','countdown'].includes(status),pause);
  const count=useCountdown(status==='countdown',()=>{statusRef.current='playing';setStatus('playing');});
  const place=(index,symbol)=>{
    if(statusRef.current!=='playing'||boardRef.current[index]||boardResult(boardRef.current)||turnRef.current!==symbol)return;
    const next=boardRef.current.map((cell,i)=>i===index?symbol:cell);boardRef.current=next;turnRef.current=symbol==='X'?'O':'X';setBoard(next);setTurn(turnRef.current);setThinking(false);
  };
  useEffect(()=>{
    if(status!=='playing')return;
    if(outcome){
      const draw=outcome.winner==='draw',won=draw||mode==='friends'||outcome.winner===human;setStatus('finished');statusRef.current='finished';setThinking(false);
      finish({won,score:draw?1:won?3:0,label:'XO',difficulty:mode==='friends'?'friends':difficulty,durationMs:clock.getMs(),outcome:outcome.winner,heading:draw?'Một ván hòa đẹp!':mode==='friends'?`${outcome.winner} đã thắng!`:won?'Bạn đã thắng máy!':'Máy thắng ván này',summary:draw?'Không còn ô trống. Cả hai đã giữ thế trận đến cuối.':`${outcome.winner} ghép được 3 ô liên tiếp. ${mode==='computer'?`Bạn chơi ${human}.`:'Hai người cùng một thiết bị.'}`});return;
    }
    if(mode!=='computer'||turn!==computer)return;
    setThinking(true);
    const timer=setTimeout(()=>{if(statusRef.current!=='playing'||turnRef.current!==computer)return;const move=computerMove(boardRef.current,{difficulty,computer,human});if(move>=0)place(move,computer);},difficulty==='hard'?500:350);
    return()=>clearTimeout(timer);
  },[board,turn,status,mode,difficulty,human,computer,finish]);
  const title=thinking?'Máy đang suy nghĩ…':`Lượt của ${turn}${mode==='computer'?(turn===human?' · Bạn':' · Máy'):''}`;
  return <Screen nav={false} bg="#eef8e8"><WhiteHeader title="XO" onBack={()=>['playing','countdown'].includes(status)?pause():nav.back()} right={status==='playing'?<Press label="Tạm dừng XO" onPress={pause} style={{padding:z(8)}}><Icon name="pause-circle-outline" size={27} color={C.greenDeep}/></Press>:null}/><Scroll pad={35}>
    {status==='ready'?<View style={{padding:z(22)}}><Img name="gm_xo" mode="contain" style={{width:z(150),height:z(120),alignSelf:'center'}}/><Txt s={25} w="800" center style={{marginVertical:z(18)}}>Ba ô để chiến thắng</Txt><Txt s={15} w="700">Chế độ chơi</Txt><ChoiceRow options={[{id:'computer',label:'Đấu với máy'},{id:'friends',label:'2 người cùng máy'}]} value={mode} onChange={setMode}/>{mode==='computer'&&<><Txt s={15} w="700" style={{marginTop:z(22)}}>Độ khó của máy</Txt><ChoiceRow options={XO_LEVELS} value={difficulty} onChange={setDifficulty}/><Txt s={12} c={C.grey} style={{marginTop:z(8),lineHeight:z(19)}}>{difficulty==='easy'?'Máy chọn ô ngẫu nhiên, phù hợp để làm quen.':difficulty==='normal'?'Máy biết tấn công và chặn nước thắng.':'Máy luôn chọn nước tối ưu. Bạn có thể giữ hòa không?'}</Txt><Txt s={15} w="700" style={{marginTop:z(22)}}>Bạn chọn quân</Txt><ChoiceRow options={[{id:'X',label:'X · Đi trước'},{id:'O',label:'O · Đi sau'}]} value={human} onChange={setHuman}/></>}<View style={st.tip}><Icon name="information-circle-outline" size={23} color={C.greenDeep}/><Txt s={13} style={{flex:1,marginLeft:z(10),lineHeight:z(21)}}>Ghép 3 ô theo hàng, cột hoặc đường chéo. Thắng hoặc hòa được tính hoàn thành; mỗi ngày nhận thưởng một lần.</Txt></View><Btn title="Vào ván XO" onPress={start} h={54}/></View>:<View><View style={{paddingHorizontal:z(24),paddingTop:z(10)}}><View style={st.rowBetween}><Txt s={13} w="700" c={C.greenDeep}>{mode==='friends'?'2 người cùng máy':`Máy ${XO_LEVELS.find(level=>level.id===difficulty)?.label} · Bạn ${human}`}</Txt><Txt s={13} c={C.grey}>{formatGameTime(clock.elapsed)}</Txt></View><View style={st.xoPlayers}>{['X','O'].map(symbol=><View key={symbol} style={[st.xoPlayer,turn===symbol&&status==='playing'&&{borderColor:C.green,backgroundColor:'#e4f2db'}]}><Txt s={30} w="800" c={symbol==='X'?C.greenDeep:'#b47a2f'}>{symbol}</Txt><Txt s={12} c={C.grey}>{mode==='friends'?`Người chơi ${symbol}`:symbol===human?'Bạn':'Máy'}</Txt></View>)}</View></View><Txt s={21} w="700" center c={C.greenDeep} style={{marginVertical:z(20)}}>{status==='finished'?'Đang lưu kết quả…':title}</Txt><View style={st.board}>{board.map((cell,i)=><Press key={i} label={`Ô ${i+1}${cell?`, ${cell}`:''}`} disabled={!!cell||status!=='playing'||!!outcome||(mode==='computer'&&turn!==human)} onPress={()=>place(i,turnRef.current)} style={[st.cell,outcome?.line.includes(i)&&{backgroundColor:'#cdebbd',borderColor:C.green,borderWidth:2}]}><Txt s={54} w="800" c={cell==='X'?C.greenDeep:'#ba843e'}>{cell}</Txt></Press>)}</View><Txt s={12} center c={C.grey} style={{margin:z(22),lineHeight:z(20)}}>Chạm một ô trống. Tạm dừng để giữ bàn cờ hoặc bắt đầu ván khác.</Txt></View>}
  </Scroll><Countdown visible={status==='countdown'} count={count} onPause={pause}/><PausePanel visible={status==='paused'} onResume={()=>{statusRef.current=stageBeforePause.current;setStatus(stageBeforePause.current);}} onRestart={start} onSettings={settings} onQuit={()=>nav.reset('games')}/><ResultCard result={result} onAgain={start} onSettings={settings}/></Screen>;
}
function DuckLane({label,progress,target,player}) {
  const position=useRef(new Animated.Value(0)).current;const [width,setWidth]=useState(220);
  useEffect(()=>{const animation=Animated.timing(position,{toValue:Math.min(1,Math.max(0,progress/target))*Math.max(0,width-z(52)),duration:120,useNativeDriver:true});animation.start();return()=>animation.stop();},[progress,target,width]);
  return <View style={st.raceCard}><View style={st.rowBetween}><Txt s={14} w="700">{label}</Txt><Txt s={12} c={C.grey}>{Math.min(100,Math.floor(progress/target*100))}%</Txt></View><View style={st.water} onLayout={event=>setWidth(event.nativeEvent.layout.width)}><View style={st.waterStripe}/><Animated.View style={[st.duckPosition,{transform:[{translateX:position}]}]}><Txt s={36}>{player?'🦆':'🐥'}</Txt></Animated.View><View style={st.finishLine}><Txt s={23}>🏁</Txt></View></View><View style={st.progress}><View style={{height:'100%',width:`${Math.min(100,progress/target*100)}%`,backgroundColor:player?C.green:'#e4b541'}}/></View></View>;
}
export function GameDuck() {
  const nav=useNav(),store=useStore();const [difficulty,setDifficulty]=useState('easy'),[status,setStatus]=useState('ready'),[progress,setProgress]=useState([0,0]),[taps,setTaps]=useState(0);
  const level=DUCK_LEVELS.find(item=>item.id===difficulty)||DUCK_LEVELS[0];const ending=useRef(false),player=useRef(0),stageBeforePause=useRef('playing');const statusRef=useRef(status);statusRef.current=status;
  const {finish,result,reset}=useGameFinish('duck');const clock=usePlayClock(status==='playing');
  const start=()=>{reset();ending.current=false;player.current=0;clock.reset();setProgress([0,0]);setTaps(0);setStatus('countdown');statusRef.current='countdown';};
  const settings=()=>{reset();setStatus('ready');clock.reset();};
  const end=useCallback(won=>{if(ending.current)return;ending.current=true;setStatus('finished');statusRef.current='finished';const durationMs=clock.getMs();finish({won,score:won?Math.round(level.target*10+Math.max(0,level.botSeconds-durationMs/1000)*20):Math.round(player.current*5),label:'Đua vịt',difficulty:level.id,durationMs,heading:won?'Bạn đã về đích trước!':'Máy về đích trước',summary:`${Math.floor(player.current)}/${level.target} nhịp chèo · Đường đua ${level.label.toLowerCase()}`});},[clock.getMs,finish,level]);
  useEffect(()=>{if(status!=='playing')return;const distance=duckOpponentDistance(clock.elapsed,level);setProgress([player.current,distance]);if(distance>=level.target)end(false);},[clock.elapsed,status,level,end]);
  const paddle=()=>{if(statusRef.current!=='playing'||ending.current)return;if(clock.getMs()/1000>=level.botSeconds){setProgress([player.current,level.target]);end(false);return;}player.current=Math.min(level.target,player.current+1);setTaps(player.current);setProgress([player.current,duckOpponentDistance(clock.getMs()/1000,level)]);if(player.current>=level.target)end(true);};
  const pause=()=>{if(['playing','countdown'].includes(statusRef.current)){stageBeforePause.current=statusRef.current;statusRef.current='paused';setStatus('paused');}};
  usePauseOnLeave(['playing','countdown'].includes(status),pause);const count=useCountdown(status==='countdown',()=>{statusRef.current='playing';setStatus('playing');});
  return <Screen nav={false} bg="#eaf6fb"><WhiteHeader title="Đua vịt" onBack={()=>['playing','countdown'].includes(status)?pause():nav.back()} right={status==='playing'?<Press label="Tạm dừng Đua vịt" onPress={pause} style={{padding:z(8)}}><Icon name="pause-circle-outline" size={27} color={C.greenDeep}/></Press>:null}/><Scroll pad={30}>
    {status==='ready'?<View style={{padding:z(22)}}><Img name="gm_duck" mode="contain" style={{width:z(170),height:z(135),alignSelf:'center'}}/><Txt s={26} w="800" center style={{marginTop:z(15)}}>Chèo đều, về đích nhanh!</Txt><Txt s={13} center c={C.grey} style={{marginVertical:z(14),lineHeight:z(21)}}>Mỗi lần chạm là một nhịp chèo. Chọn đường đua rồi vượt chiếc vịt máy.</Txt><LevelCards levels={DUCK_LEVELS} value={difficulty} onChange={setDifficulty} bestResults={store.gameResults} game="duck"/><Btn title="Bắt đầu đua" onPress={start} h={54} style={{marginTop:z(22)}}/><Txt s={11} center c={C.grey} style={{marginTop:z(12)}}>Máy chạy trên thiết bị · Không cần kết nối mạng</Txt></View>:<View style={{paddingHorizontal:z(20)}}><View style={st.rowBetween}><Txt s={14} w="700" c={C.greenDeep}>{level.label}</Txt><Txt s={13} c={C.grey}>{level.target} nhịp về đích</Txt></View><View style={st.statsRow}><Stat value={`${clock.elapsed.toFixed(1)}s`} label="Thời gian"/><Stat value={taps} label="Nhịp chèo"/><Stat value={clock.elapsed?`${(taps/Math.max(.1,clock.elapsed)).toFixed(1)}/s`:'0/s'} label="Tốc độ"/></View><DuckLane label="Bạn · Vịt xanh" progress={progress[0]} target={level.target} player/><DuckLane label="Máy · Vịt vàng" progress={progress[1]} target={level.target}/><View style={{marginTop:z(24)}}><Press label="Chèo thật nhanh" onPress={paddle} disabled={status!=='playing'} style={st.paddle}><Icon name="hand-left-outline" size={28} color={C.white}/><Txt s={25} w="800" c={C.white}>CHÈO!</Txt><Txt s={12} c={C.white}>{Math.max(0,level.target-taps)} nhịp nữa về đích</Txt></Press><Txt s={12} center c={C.grey} style={{marginTop:z(14),lineHeight:z(19)}}>{status==='finished'?'Đang lưu kết quả…':'Chạm liên tục nhưng thoải mái. Có thể tạm dừng bất cứ lúc nào.'}</Txt></View></View>}
  </Scroll><Countdown visible={status==='countdown'} count={count} onPause={pause}/><PausePanel visible={status==='paused'} onResume={()=>{statusRef.current=stageBeforePause.current;setStatus(stageBeforePause.current);}} onRestart={start} onSettings={settings} onQuit={()=>nav.reset('games')}/><ResultCard result={result} onAgain={start} onSettings={settings}/></Screen>;
}

function dateFields(date){return {day:`${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')}/${date.getFullYear()}`,time:`${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`};}
export function GameSchedule() {
  const nav=useNav(),store=useStore();const initial=dateFields(new Date(Date.now()+3600000));
  const [game,setGame]=useState('green'),[day,setDay]=useState(initial.day),[time,setTime]=useState(initial.time),[notify,setNotify]=useState(true),[editing,setEditing]=useState(null),[deleting,setDeleting]=useState(null),[showPast,setShowPast]=useState(false);
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);const busy=useRef(false);const scroll=useRef(null);
  const clear=()=>{setEditing(null);setMessage('');setError('');const fields=dateFields(new Date(Date.now()+3600000));setDay(fields.day);setTime(fields.time);setNotify(true);};
  const edit=item=>{setEditing(item.id);setGame(item.game);const fields=dateFields(new Date(item.date));setDay(fields.day);setTime(fields.time);setNotify(item.notify??!!item.notificationId);setError('');setMessage('');scroll.current?.scrollTo({y:0,animated:true});};
  const save=async()=>{
    if(busy.current)return;const parsed=parseSchedule(day,time);if(parsed.error){setError(parsed.error);return;}
    if((store.gameSchedules||[]).some(item=>item.id!==editing&&item.game===game&&item.date===parsed.date.toISOString())){setError('Bạn đã có lịch cho trò này vào thời gian đã chọn.');return;}
    busy.current=true;setSaving(true);setError('');setMessage('');const selected=GAME_LIST.find(item=>item.id===game),old=(store.gameSchedules||[]).find(item=>item.id===editing);const id=editing||uniqueId('schedule');let reminder={ok:false};
    try{
      if(notify)reminder=await scheduleReminder({id:`${id}-${Date.now()}`,title:'Đến giờ chơi xanh 🌱',body:`Cùng chơi ${selected.title}!`,date:parsed.date,route:selected.route,params:{}});
      if(old?.notificationId){const canceled=await cancelReminder(old.notificationId);if(canceled?.ok===false){if(reminder.notificationId)await cancelReminder(reminder.notificationId);setError(canceled.message||'Chưa hủy được thông báo cũ.');return;}}
      const item={id,game,title:selected.title,route:selected.route,date:parsed.date.toISOString(),notify,notificationId:reminder.ok?reminder.notificationId:null};
      const saved=await store.update(s=>({gameSchedules:[...(s.gameSchedules||[]).filter(schedule=>schedule.id!==id),item].sort((a,b)=>new Date(a.date)-new Date(b.date))}));
      if(saved?.ok===false){setError(saved.message||'Chưa lưu được lịch vào thiết bị.');return;}
      setEditing(null);setMessage(reminder.ok?'Đã lưu lịch và đặt thông báo trên thiết bị.':notify?`Đã lưu lịch. ${reminder.message||'Chưa bật được thông báo trên thiết bị.'}`:'Đã lưu lịch chơi.');
    }catch{if(reminder.notificationId)await cancelReminder(reminder.notificationId).catch(()=>{});setError('Chưa lưu được lịch. Hãy thử lại.');}finally{busy.current=false;setSaving(false);}
  };
  const remove=async()=>{if(busy.current||!deleting)return;busy.current=true;setSaving(true);setError('');try{if(deleting.notificationId){const canceled=await cancelReminder(deleting.notificationId);if(canceled?.ok===false){setError(canceled.message||'Chưa hủy được thông báo.');return;}}const saved=await store.update(s=>({gameSchedules:(s.gameSchedules||[]).filter(item=>item.id!==deleting.id)}));if(saved?.ok===false){setError(saved.message);return;}if(editing===deleting.id)clear();setMessage('Đã xóa lịch chơi và hủy nhắc lịch liên quan.');setDeleting(null);}catch{setError('Chưa xóa được lịch.');}finally{busy.current=false;setSaving(false);}};
  const schedules=(store.gameSchedules||[]).filter(item=>showPast?new Date(item.date)<=new Date():new Date(item.date)>new Date());
  return <Screen nav={false} bg="#f2f8ee"><WhiteHeader title="Lịch chơi"/><ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:z(40)}}><View style={st.scheduleCard}><View style={st.rowBetween}><Txt s={21} w="800">{editing?'Chỉnh sửa lịch chơi':'Hẹn một giờ sống xanh'}</Txt>{editing&&<Press label="Hủy chỉnh sửa lịch" onPress={clear}><Icon name="close-circle-outline" size={25} color={C.grey}/></Press>}</View><Txt s={13} c={C.grey} style={{marginTop:z(9),lineHeight:z(19)}}>Chọn trò chơi và thời gian trên thiết bị.</Txt><View style={{gap:z(8),marginTop:z(18)}}>{GAME_LIST.map(item=><Press key={item.id} label={`Lịch ${item.title}`} disabled={saving} onPress={()=>setGame(item.id)} style={[st.gameChoice,game===item.id&&{borderColor:C.green,backgroundColor:'#edf8e8'}]}><Img name={item.img} style={{width:z(40),height:z(40),borderRadius:z(8)}}/><Txt s={14} w="700" style={{flex:1,marginLeft:z(12)}}>{item.title}</Txt><Icon name={game===item.id?'radio-button-on':'radio-button-off'} size={22} color={C.green}/></Press>)}</View><View style={{flexDirection:'row',gap:z(12),marginTop:z(20)}}><View style={{flex:1.3}}><Txt s={13} w="600">Ngày</Txt><TextInput value={day} onChangeText={setDay} editable={!saving} placeholder="DD/MM/YYYY" accessibilityLabel="Ngày chơi" keyboardType="numbers-and-punctuation" maxLength={10} style={[st.input,{marginTop:z(7)}]}/></View><View style={{flex:1}}><Txt s={13} w="600">Giờ</Txt><TextInput value={time} onChangeText={setTime} editable={!saving} placeholder="HH:MM" accessibilityLabel="Giờ chơi" keyboardType="numbers-and-punctuation" maxLength={5} style={[st.input,{marginTop:z(7)}]}/></View></View><Press label={notify?'Tắt nhắc bằng thông báo':'Bật nhắc bằng thông báo'} disabled={saving} onPress={()=>setNotify(v=>!v)} style={{flexDirection:'row',alignItems:'center',gap:z(10),paddingVertical:z(18)}}><Icon name={notify?'checkbox':'square-outline'} size={24} color={C.green}/><Txt s={13}>Nhắc bằng thông báo trên thiết bị</Txt></Press>{error?<Txt s={12} c={C.red} accessibilityLiveRegion="polite" style={{marginBottom:z(12),lineHeight:z(19)}}>{error}</Txt>:null}{message?<Txt s={12} c={C.greenDeep} accessibilityLiveRegion="polite" style={{marginBottom:z(12),lineHeight:z(19)}}>{message}</Txt>:null}<Btn title={saving?'Đang lưu…':editing?'Lưu thay đổi lịch':'Lưu lịch chơi'} onPress={save} disabled={saving}/></View><View style={{paddingHorizontal:z(20)}}><ChoiceRow options={[{id:'upcoming',label:'Sắp tới'},{id:'past',label:'Đã qua'}]} value={showPast?'past':'upcoming'} onChange={value=>setShowPast(value==='past')}/>{!schedules.length&&<View style={st.empty}><Icon name="calendar-outline" size={34} color={C.green}/><Txt s={14} c={C.grey} center style={{marginTop:z(10)}}>{showPast?'Chưa có lịch đã qua.':'Chưa có lịch sắp tới.'}</Txt></View>}{schedules.map(item=><View key={item.id} style={st.scheduleItem}><View style={st.rowBetween}><Txt s={16} w="700">{item.title}</Txt><Icon name={item.notificationId?'notifications-outline':'calendar-outline'} size={21} color={C.green}/></View><Txt s={13} c={C.grey} style={{marginTop:z(8)}}>{new Date(item.date).toLocaleString('vi-VN')}</Txt><Txt s={11} c={C.greenDeep} style={{marginTop:z(6)}}>{item.notificationId?'Đã đặt thông báo':'Đã lưu trong lịch trên thiết bị'}</Txt><View style={{flexDirection:'row',gap:z(10),marginTop:z(16)}}><Btn title="Chơi ngay" onPress={()=>nav.go(item.route)} s={12} h={36} style={{flex:1}}/><Press label={`Sửa lịch ${item.title}`} disabled={saving} onPress={()=>edit(item)} style={st.smallAction}><Icon name="create-outline" size={21} color={C.greenDeep}/></Press><Press label={`Xóa lịch ${item.title}`} disabled={saving} onPress={()=>{setError('');setDeleting(item);}} style={st.smallAction}><Icon name="trash-outline" size={21} color={C.red}/></Press></View></View>)}</View></ScrollView><Overlay visible={!!deleting} onClose={()=>!saving&&setDeleting(null)}><View style={st.dialog}><Txt s={23} w="700">Xóa lịch chơi?</Txt><Txt s={14} c={C.grey} style={{marginVertical:z(16),lineHeight:z(21)}}>{deleting?.title} · {deleting&&new Date(deleting.date).toLocaleString('vi-VN')}{'\n'}Thông báo nhắc lịch liên quan sẽ được hủy.</Txt>{error?<Txt s={12} c={C.red} style={{marginBottom:z(14),lineHeight:z(19)}}>{error}</Txt>:null}<Btn title={saving?'Đang xóa…':'Xác nhận xóa lịch'} disabled={saving} onPress={remove} bg={C.red}/><Btn title="Giữ lại lịch" disabled={saving} onPress={()=>setDeleting(null)} bg="#e7f2e1" color={C.greenDeep} style={{marginTop:z(10)}}/></View></Overlay></Screen>;
}

const st=StyleSheet.create({
  rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:z(10)},hubHero:{margin:z(20),padding:z(20),borderRadius:z(24),backgroundColor:'#edf8e8',flexDirection:'row',alignItems:'center'},rewardStrip:{flexDirection:'row',alignItems:'center',padding:z(12),backgroundColor:'#e7f3dc',borderRadius:z(14)},statsRow:{flexDirection:'row',gap:z(8),marginTop:z(14)},stat:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#e9f3e2',paddingHorizontal:z(5),paddingVertical:z(13),borderRadius:z(14)},gameCard:{flexDirection:'row',alignItems:'center',padding:z(13),borderRadius:z(22),backgroundColor:C.white,borderWidth:1,borderColor:'#e0eada',...shadow(3,5,.12)},filter:{width:z(44),height:z(44),borderRadius:z(12),backgroundColor:'#e1edda',alignItems:'center',justifyContent:'center'},searchBox:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:'#d8e4d2',borderRadius:z(13),paddingHorizontal:z(12),backgroundColor:C.white,minHeight:z(44)},historyRow:{flexDirection:'row',alignItems:'center',paddingVertical:z(16),borderBottomWidth:1,borderBottomColor:'#e1eadd'},empty:{alignItems:'center',padding:z(28)},
  choiceRow:{flexDirection:'row',gap:z(8),marginTop:z(12)},choice:{flex:1,minHeight:z(44),borderRadius:z(13),backgroundColor:'#e1edda',alignItems:'center',justifyContent:'center',padding:z(8)},choiceActive:{backgroundColor:C.green},levelCard:{flexDirection:'row',alignItems:'center',borderWidth:1.5,borderColor:'#d8e5cf',borderRadius:z(16),padding:z(14),backgroundColor:C.white},tip:{flexDirection:'row',alignItems:'flex-start',backgroundColor:'#e5f2dd',borderRadius:z(16),padding:z(16),marginVertical:z(20)},greenBanner:{height:z(190),marginHorizontal:z(20),marginTop:z(8),borderRadius:z(22),overflow:'hidden'},bannerLabel:{position:'absolute',bottom:0,left:0,right:0,padding:z(18),backgroundColor:'rgba(20,70,30,0.76)'},
  progress:{height:z(7),borderRadius:z(5),backgroundColor:'#d8e8cf',overflow:'hidden',marginTop:z(12)},playScene:{margin:z(16),borderRadius:z(20),overflow:'hidden',backgroundColor:C.white},itemGrid:{flexDirection:'row',flexWrap:'wrap',gap:z(6),padding:z(10)},item:{width:'23.5%',minHeight:z(108),borderWidth:1,borderColor:'#e1eadd',borderRadius:z(12),backgroundColor:'rgba(255,255,255,0.95)',alignItems:'center',justifyContent:'center',padding:z(4)},selectedItem:{borderColor:C.green,borderWidth:2,backgroundColor:'#d9efcb'},binGrid:{flexDirection:'row',flexWrap:'wrap',gap:z(10),marginHorizontal:z(18)},bin:{width:'48%',minHeight:z(106),borderRadius:z(16),borderWidth:1,backgroundColor:C.white,alignItems:'center',justifyContent:'center',padding:z(11)},dialog:{width:'100%',maxWidth:z(366),borderRadius:z(25),backgroundColor:C.white,padding:z(24),...shadow(4,12,.2)},resultBadge:{width:z(80),height:z(80),borderRadius:z(40),alignItems:'center',justifyContent:'center'},
  xoPlayers:{flexDirection:'row',gap:z(14),marginTop:z(20)},xoPlayer:{flex:1,alignItems:'center',padding:z(14),borderRadius:z(16),borderWidth:1.5,borderColor:'#d5e4cc',backgroundColor:C.white},board:{width:z(324),height:z(324),alignSelf:'center',flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignContent:'space-between'},cell:{width:'31.5%',aspectRatio:1,borderRadius:z(15),backgroundColor:C.white,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#d7e7cc',...shadow(2,3,.08)},
  raceCard:{padding:z(15),borderRadius:z(18),backgroundColor:C.white,marginTop:z(15)},water:{height:z(70),borderRadius:z(12),backgroundColor:'#d5edf6',marginTop:z(12),overflow:'hidden'},waterStripe:{position:'absolute',left:0,right:0,top:z(41),height:z(2),backgroundColor:'#b6e1ec'},duckPosition:{position:'absolute',left:0,top:z(9),width:z(46),height:z(48),justifyContent:'center',alignItems:'center'},finishLine:{position:'absolute',right:z(4),top:z(18)},paddle:{minHeight:z(108),borderRadius:z(25),backgroundColor:C.green,alignItems:'center',justifyContent:'center',gap:z(5),padding:z(14),...shadow(4,7,.2)},
  input:{height:z(46),borderRadius:z(12),borderWidth:1,borderColor:'#cddac7',backgroundColor:C.white,paddingHorizontal:z(12),fontSize:z(14),color:C.text},scheduleCard:{margin:z(20),padding:z(20),borderRadius:z(21),backgroundColor:C.white},gameChoice:{flexDirection:'row',alignItems:'center',padding:z(9),borderRadius:z(12),borderWidth:1,borderColor:'#dfe9d9'},scheduleItem:{backgroundColor:C.white,borderRadius:z(18),padding:z(17),marginTop:z(14)},smallAction:{minWidth:z(39),minHeight:z(38),alignItems:'center',justifyContent:'center',borderRadius:z(10),backgroundColor:'#edf4e8'},
});
