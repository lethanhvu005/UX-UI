import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from '../primitives';
import Svg, { Circle } from 'react-native-svg';
import { C, z } from '../theme';
import { Btn, GreenHeader, Icon, Overlay, Press, Screen, Scroll, Txt } from '../ui';
import { useNav, useStore } from '../nav';
import { scanSummary } from '../services/progress';
const TYPES = [['recycle','Tái chế','#58b05c'],['organic','Hữu cơ','#f0ba4c'],['hazardous','Nguy hại','#e57073'],['reuse','Tái sử dụng','#729bd9']];
export function Stats() {
  const store = useStore(); const nav = useNav();
  const data = scanSummary(store.scans ?? []);
  const [editing,setEditing]=useState(false); const [goal,setGoal]=useState(String(store.weeklyGoal || 7)); const [error,setError]=useState('');
  const target=store.weeklyGoal || 7; const progress=Math.min(1,data.weekCount/target);
  const radius=56,circumference=2*Math.PI*radius; let offset=0;
  const saveGoal=()=>{ const value=Number(goal); if(!Number.isInteger(value)||value<1||value>100) {setError('Mục tiêu cần từ 1 đến 100 lượt mỗi tuần.');return;} store.update(()=>({weeklyGoal:value}));setError('');setEditing(false); };
  return <Screen bg="#edf8e8" topBg={C.green} light active="home">
    <GreenHeader title="Thống kê" right={<Press label="Lịch sử phân loại" onPress={()=>nav.go('scan')}><Icon name="time-outline" size={24} color="white"/></Press>}/>
    <Scroll contentStyle={{padding:z(16)}}>
      <Txt s={14} c="#56705b" style={{marginBottom:z(16)}}>Hành trình sống xanh của {store.user.name}</Txt>
      <View style={st.panel}>
        <Txt s={21} w="700" c="white" style={{marginBottom:z(16)}}>Thống kê loại rác</Txt>
        <View style={{flexDirection:'row',gap:z(12)}}>
          <View style={st.card}>
            <Txt s={14} w="600" center>Phân loại đã lưu</Txt>
            <View style={{width:z(152),height:z(152),alignItems:'center',justifyContent:'center'}}>
              <Svg width={z(152)} height={z(152)} viewBox="0 0 152 152" accessibilityLabel={`${data.count} lượt phân loại`}>
                <Circle cx="76" cy="76" r={radius} fill="none" stroke="#dceadc" strokeWidth="20"/>
                {TYPES.map(([key,,color])=>{const length=data.count ? circumference*data.totals[key]/data.count : 0; const start=offset;offset+=length;return length>0?<Circle key={key} cx="76" cy="76" r={radius} fill="none" stroke={color} strokeWidth="20" strokeDasharray={`${length} ${circumference-length}`} strokeDashoffset={-start} rotation="-90" origin="76,76"/>:null;})}
              </Svg>
              <View style={{position:'absolute',alignItems:'center'}}><Txt s={27} w="800">{data.count}</Txt><Txt s={11} c="#78917b">lượt</Txt></View>
            </View>
            <Txt s={16} w="700">{data.weight.toLocaleString('vi-VN',{maximumFractionDigits:2})} kg</Txt>
            <Txt s={10} c="#78917b" center>Khối lượng bạn nhập · {data.weighed} lượt</Txt>
          </View>
          <View style={st.card}>
            <Txt s={14} w="600" center>Phân loại tuần này</Txt>
            <View style={{flexDirection:'row',alignItems:'flex-end',height:z(152),gap:z(5),paddingTop:z(24)}}>
              {data.daily.map(day=><View key={day.day} style={{flex:1,alignItems:'center'}}><Txt s={9} c="#526952">{day.count}</Txt><View style={{width:'100%',height:z(Math.max(3,day.count/Math.max(1,...data.daily.map(d=>d.count))*95)),backgroundColor:C.green,borderRadius:z(4),marginTop:z(4)}}/><Txt s={9} style={{marginTop:z(6)}}>{day.label}</Txt></View>)}
            </View>
            <Txt s={16} w="700" style={{marginTop:z(8)}}>{data.weekCount} lượt / tuần</Txt><Txt s={10} c="#78917b">Từ thứ Hai đến Chủ nhật</Txt>
          </View>
        </View>
      </View>
      {!data.count && <View style={[st.surface,{marginTop:z(18),alignItems:'center'}]}><Icon name="leaf-outline" color={C.green} size={40}/><Txt s={16} w="700" center style={{marginTop:z(10)}}>Bắt đầu bằng một hành động nhỏ</Txt><Txt s={13} c="#617365" center style={{marginVertical:z(12)}}>Lưu lượt phân loại đầu tiên. Biểu đồ sẽ cập nhật từ dữ liệu của bạn.</Txt><Btn title="Phân loại ngay" onPress={()=>nav.go('scan')}/></View>}
      <View style={[st.surface,{marginTop:z(20)}]}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Txt s={18} w="700">Mục tiêu tuần này</Txt><Press label="Sửa mục tiêu" onPress={()=>{setGoal(String(target));setEditing(true);}}><Icon name="create-outline" color={C.green} size={23}/></Press></View>
        <Txt s={14} style={{marginTop:z(14)}}>{data.weekCount} / {target} lượt phân loại</Txt><View style={st.track}><View style={{height:'100%',width:`${progress*100}%`,backgroundColor:C.green,borderRadius:z(6)}}/></View>
        <Txt s={13} c={C.greenDeep}>{progress===1?'Bạn đã hoàn thành mục tiêu tuần này!':`Còn ${target-data.weekCount} lượt để hoàn thành mục tiêu.`}</Txt>
        <Btn title="Khám phá hoạt động xanh" onPress={()=>nav.go('activities')} outline={C.green} bg="white" color={C.greenDeep} style={{marginTop:z(16)}}/>
      </View>
      <View style={[st.surface,{marginTop:z(20)}]}>
        <Txt s={18} w="700" style={{marginBottom:z(12)}}>Thống kê chi tiết</Txt>
        <View style={st.row}><Txt s={12} w="700" style={{flex:1}}>Phân loại</Txt><Txt s={12} w="700" style={st.cell}>Số lượt</Txt><Txt s={12} w="700" style={st.cell}>Tỷ lệ</Txt></View>
        {TYPES.map(([key,label,color])=><View key={key} style={st.row}><View style={{width:z(9),height:z(9),backgroundColor:color,borderRadius:z(5),marginRight:z(8)}}/><Txt s={13} style={{flex:1}}>{label}</Txt><Txt s={13} style={st.cell}>{data.totals[key]}</Txt><Txt s={13} style={st.cell}>{data.count ? Math.round(data.totals[key]/data.count*100):0}%</Txt></View>)}
      </View>
    </Scroll>
    <Overlay visible={editing} onClose={()=>setEditing(false)}><View style={[st.surface,{width:'100%',maxWidth:380}]}><Txt s={20} w="700">Mục tiêu của bạn</Txt><Txt s={13} c="#617365" style={{marginVertical:z(12)}}>Số lượt phân loại muốn hoàn thành mỗi tuần</Txt><TextInput accessibilityLabel="Số lượt mỗi tuần" value={goal} onChangeText={setGoal} keyboardType="number-pad" maxLength={3} style={{borderWidth:1,borderColor:'#ccdccc',borderRadius:12,padding:14,fontSize:20}}/>{!!error&&<Txt s={13} c={C.red} style={{marginTop:10}}>{error}</Txt>}<Btn title="Lưu mục tiêu" onPress={saveGoal} style={{marginTop:z(18)}}/><Btn title="Hủy" bg="#edf8e8" color={C.greenDeep} onPress={()=>setEditing(false)} style={{marginTop:z(8)}}/></View></Overlay>
  </Screen>;
}
const st=StyleSheet.create({panel:{padding:z(14),backgroundColor:C.green,borderRadius:z(24)},card:{flex:1,padding:z(10),backgroundColor:'white',borderRadius:z(20),alignItems:'center'},surface:{backgroundColor:'white',borderRadius:z(20),padding:z(20)},track:{height:z(12),backgroundColor:'#dceadc',borderRadius:z(6),marginVertical:z(12),overflow:'hidden'},row:{flexDirection:'row',alignItems:'center',paddingVertical:z(14),borderBottomWidth:1,borderColor:'#edf2ed'},cell:{width:z(65),textAlign:'right'}});
