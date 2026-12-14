import React,{useEffect,useMemo,useState} from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from '../primitives';
import { Btn, Icon, Press, Screen, Txt } from '../ui';
import { C } from '../theme';
import { useNav, useStore } from '../nav';

const SECTIONS=[
  ['dashboard','Tổng quan','stats-chart-outline'],
  ['users','Tài khoản','people-outline'],
  ['moderation','Cộng đồng','chatbubbles-outline'],
  ['points','Điểm thu gom','map-outline'],
  ['content','Nội dung','newspaper-outline'],
  ['roles','Phân quyền','shield-checkmark-outline'],
];
const KINDS=[['litter_bin','Thùng rác'],['recycling_container','Thùng tái chế'],['recycling_centre','Điểm tái chế'],['waste_disposal','Điểm tập kết'],['collection_point','Điểm thu gom']];
const MATERIALS=['paper','plastic','glass','metal','organic','batteries','electronics','textiles','general'];
const CATEGORIES=[['recycle','Tái chế'],['voucher','Voucher'],['fun','Giải trí'],['other','Khác']];
const EMPTY_POINT={name:'',addr:'',latitude:'',longitude:'',kind:'collection_point',materials:'organic',note:'',hours:'',verified:false};
const EMPTY_CONTENT={kind:'news',title:'',description:'',image:'',cost:'80',category:'recycle',published:true};
const Field=({label,value,onChangeText,placeholder,multiline=false,numeric=false,secure=false})=><View style={{gap:5,marginBottom:10}}>
  <Txt s={12} w="600" c={C.greenDeep}>{label}</Txt>
  <TextInput accessibilityLabel={label} value={String(value??'')} onChangeText={onChangeText} placeholder={placeholder||label} multiline={multiline} secureTextEntry={secure} keyboardType={numeric?'decimal-pad':'default'} style={[styles.input,multiline&&{minHeight:80,textAlignVertical:'top'}]}/>
</View>;
const SectionTitle=({children})=><Txt s={17} w="700" c="#1d4327" style={{marginTop:10,marginBottom:9}}>{children}</Txt>;
const Action=({label,onPress,danger=false,disabled=false})=><Press label={label} onPress={onPress} disabled={disabled} style={[styles.action,danger&&{backgroundColor:'#fff0ee'},disabled&&{opacity:.5}]}><Txt s={12} w="700" c={danger?'#b23a32':C.greenDeep}>{label}</Txt></Press>;

export function AdminScreen(){
  const nav=useNav(),store=useStore(),social=store.social;
  const role=social?.status==='ready'?social.user?.role:null;
  const [tab,setTab]=useState('dashboard'),[loading,setLoading]=useState(false),[refresh,setRefresh]=useState(0),[data,setData]=useState(null);
  const [error,setError]=useState(''),[success,setSuccess]=useState(''),[busy,setBusy]=useState(false);
  const [search,setSearch]=useState(''),[subTab,setSubTab]=useState('posts'),[confirm,setConfirm]=useState('');
  const [setupToken,setSetupToken]=useState('');
  const [setupStatus,setSetupStatus]=useState(null),[setupChecking,setSetupChecking]=useState(false),[setupError,setSetupError]=useState('');
  const [editingPoint,setEditingPoint]=useState(null),[pointForm,setPointForm]=useState(EMPTY_POINT);
  const [editingContent,setEditingContent]=useState(null),[contentForm,setContentForm]=useState(EMPTY_CONTENT);
  const reload=()=>setRefresh(v=>v+1);
  const act=async(method,payload,then)=>{
    if(busy)return;
    setBusy(true);setError('');setSuccess('');
    try {const reply=await social.admin(method,payload);if(then)await then(reply);setSuccess('Đã lưu thay đổi trên máy chủ.');reload();}
    catch(e){setError(e?.message||'Không thực hiện được yêu cầu.');}
    finally{setBusy(false);setConfirm('');}
  };
  useEffect(()=>{
    if(social.status!=='ready'||role==='admin')return;
    let active=true;
    setSetupChecking(true);setSetupError('');
    social.adminSetupStatus().then(result=>{if(active)setSetupStatus(result);}).catch(e=>{if(active)setSetupError(e?.message||'Không đọc được trạng thái Admin.');}).finally(()=>{if(active)setSetupChecking(false);});
    return()=>{active=false;};
  },[social.status,role,social.scopeKey,refresh]);
  useEffect(()=>{
    if(role!=='admin')return;
    let alive=true;setLoading(true);setData(null);setError('');
    const command=tab==='moderation'?subTab:tab==='roles'?'users':tab;
    social.admin(command==='points'?'points':command==='content'?'content':command==='users'?'users?q='+encodeURIComponent(search):command)
      .then(value=>{if(alive)setData(value);}).catch(e=>{if(alive)setError(e?.message||'Không tải được dữ liệu quản trị.');}).finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;};
  },[role,tab,subTab,search,refresh,social.scopeKey]);

  // Responses differ by endpoint: dashboard.users is a number, users.users is an array.
  // A tab switch can render once with the previous tab's response before its effect clears it.
  const accounts=(tab==='users'||tab==='roles')&&Array.isArray(data?.users)?data.users:[];
  const posts=tab==='moderation'&&Array.isArray(data?.items)?data.items:[];
  const points=tab==='points'&&Array.isArray(data?.points)?data.points:[];
  const content=tab==='content'&&Array.isArray(data?.items)?data.items:[];
  const openPoint=p=>{setEditingPoint(p?.id||'new');setPointForm(p?{name:p.name,addr:p.addr,latitude:String(p.coords.latitude),longitude:String(p.coords.longitude),kind:p.kind,materials:(p.materialIds||[]).join(','),note:p.note||'',hours:p.hours||'',verified:!!p.verified}:EMPTY_POINT);};
  const savePoint=()=>{const payload={name:pointForm.name,addr:pointForm.addr,latitude:Number(pointForm.latitude),longitude:Number(pointForm.longitude),kind:pointForm.kind,materialIds:pointForm.materials.split(',').map(x=>x.trim()).filter(Boolean),note:pointForm.note,hours:pointForm.hours,verified:pointForm.verified,sample:false};act('points',{action:editingPoint==='new'?'create':'update',...(editingPoint==='new'?{}:{id:editingPoint}),point:payload},()=>setEditingPoint(null));};
  const openContent=item=>{setEditingContent(item?.id||'new');setContentForm(item?{kind:item.kind,title:item.title,description:item.description,image:item.image||'',cost:String(item.cost||80),category:item.category,published:item.published}:EMPTY_CONTENT);};
  const saveContent=()=>act('content',{action:editingContent==='new'?'create':'update',...(editingContent==='new'?{}:{id:editingContent}),item:{...contentForm,cost:Number(contentForm.cost)}},()=>setEditingContent(null));
  const confirmAction=(key,text,run)=>confirm===key
    ? <View style={styles.confirm}><Txt s={12} c="#a1322e">{text}</Txt><View style={styles.actions}><Action label="Hủy" onPress={()=>setConfirm('')}/><Action label="Xác nhận" danger disabled={busy} onPress={run}/></View></View>
    : null;
  return <Screen nav={false} bg="#f5f9f3" topBg="#f5f9f3">
    <View style={styles.header}>
      <Press label="Quay lại" onPress={nav.back} style={{padding:6}}><Icon name="arrow-back" size={22} color={C.greenDeep}/></Press>
      <View style={{flex:1}}><Txt s={21} w="800" c={C.greenDeep}>Quản trị GreenSteps</Txt><Txt s={11} c="#6d8271">Quản lý dữ liệu và quyền người dùng</Txt></View>
      <Icon name="shield-checkmark-outline" size={24} color={C.greenDeep}/>
    </View>
    {social.status!=='ready'?<View style={styles.center}>
      <Icon name="cloud-offline-outline" size={37} color={C.greenDeep}/>
      <Txt s={17} w="700" c={C.greenDeep}>Chưa kết nối được máy chủ tài khoản</Txt>
      <Txt s={13} c="#617463">{social.message||'Kiểm tra kết nối máy chủ GreenSteps để tiếp tục quản trị.'}</Txt>
      {['connecting'].includes(social.status)?<ActivityIndicator color={C.greenDeep}/>:<Btn title="Thử kết nối lại" onPress={()=>social.reconnect()}/>}
      {['expired','needs-login'].includes(social.status)&&<Btn title="Đăng nhập lại tài khoản" onPress={()=>nav.reset('login')}/>}
      <Btn title="Quay lại Cài đặt" onPress={nav.back}/>
    </View>
      :role!=='admin'?<ScrollView contentContainerStyle={{padding:20,gap:12}}>
        <Icon name="lock-closed-outline" size={42} color={C.greenDeep}/>
        <SectionTitle>Quyền quản trị tài khoản</SectionTitle>
        <View style={styles.card}>
          <Txt s={12} c="#687b67">Tài khoản đang đăng nhập</Txt>
          <Txt s={16} w="700" c={C.greenDeep}>{social.user?.name||'Tài khoản GreenSteps'}</Txt>
          {!!social.user?.email&&<Txt s={12} c="#536852">{social.user.email}</Txt>}
          <Txt s={12}>Vai trò hiện tại: <Txt w="700">User</Txt></Txt>
        </View>
        {setupChecking&&<ActivityIndicator color={C.greenDeep}/>}
        {!!setupError&&<Txt s={12} c="#b12c2c">{setupError}</Txt>}
        {setupStatus?.initialized?<>
          <Txt s={15} w="700" c="#6b4c21">Máy chủ đã có Admin</Txt>
          <Txt s={13} c="#526656" style={{lineHeight:21}}>Tài khoản này đang có quyền User. Khóa khởi tạo chỉ được dùng một lần và hiện không còn hiệu lực. Hãy đăng nhập tài khoản được cấp Admin trước đó, hoặc nhờ Admin vào mục Phân quyền để cấp quyền cho tài khoản này.</Txt>
          <Btn title="Kiểm tra lại quyền tài khoản" onPress={async()=>{try{await social.refresh();reload();}catch(e){setSetupError(e?.message||'Không cập nhật được quyền.');}}}/>
        </>:setupStatus?.initialized===false?<>
          <SectionTitle>Thiết lập Admin đầu tiên</SectionTitle>
          <Txt s={13} c="#526656">Chỉ cần nhập khóa ADMIN_BOOTSTRAP_TOKEN khi máy chủ chưa có Admin. Khóa phải được cấu hình trên máy chủ và dài ít nhất 32 ký tự.</Txt>
          <Field secure label="Khóa khởi tạo từ máy chủ" value={setupToken} onChangeText={setSetupToken} placeholder="Nhập khóa cấu hình .env.local"/>
          <Btn title={busy?'Đang xác thực…':'Kích hoạt tài khoản Admin'} disabled={busy||!setupToken.trim()} onPress={async()=>{if(busy)return;setBusy(true);setError('');setSuccess('');try{await social.bootstrapAdmin(setupToken);setSetupToken('');setSuccess('Đã kích hoạt Admin.');reload();}catch(e){setError(e?.message||'Không kích hoạt được Admin.');reload();}finally{setBusy(false);}}}/>
          {!!error&&<Txt s={12} c="#b12c2c">{error}</Txt>}
        </>:!setupChecking&&<Btn title="Kiểm tra trạng thái máy chủ" onPress={reload}/>}
        <Btn title="Quay lại" onPress={nav.back} bg="#e1edd7" color={C.greenDeep}/>
      </ScrollView>
      :<>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{maxHeight:54,flexGrow:0}} contentContainerStyle={{gap:7,paddingHorizontal:12,paddingVertical:8}}>
          {SECTIONS.map(([key,label,icon])=><Press key={key} label={label} onPress={()=>{setTab(key);setConfirm('');setEditingPoint(null);setEditingContent(null);}} style={[styles.tab,tab===key&&styles.tabActive]}><Icon name={icon} size={15} color={tab===key?'#fff':C.greenDeep}/><Txt s={11} w="700" c={tab===key?'#fff':C.greenDeep}>{label}</Txt></Press>)}
        </ScrollView>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,paddingBottom:75}}>
          {!!error&&<View style={styles.warning}><Txt s={12} c="#ab2c2c">{error}</Txt></View>}
          {!!success&&<Txt s={12} c={C.greenDeep} style={{marginBottom:8}}>{success}</Txt>}
          {loading&&<ActivityIndicator size="small" color={C.greenDeep}/>}
          {tab==='dashboard'&&!loading&&data&&<>
            <SectionTitle>Tổng quan hệ thống</SectionTitle>
            <View style={styles.statGrid}>
              {[['Người dùng',data.users],['Admin',data.admins],['Bài viết',data.posts],['Bình luận',data.comments],['Điểm thu gom',data.collectionPoints],['Đã xác minh',data.verifiedPoints],['Lượt nhận diện',data.scans],['Nội dung',data.content]].map(([label,value])=><View key={label} style={styles.statCard}><Txt s={22} w="800" c={C.greenDeep}>{value??'—'}</Txt><Txt s={11} c="#6d826d">{label}</Txt></View>)}
            </View>
            <Txt s={11} c="#768472" style={{marginTop:12,lineHeight:18}}>{data.scansNote}</Txt>
          </>}
          {(tab==='users'||tab==='roles')&&!loading&&<>
            <SectionTitle>{tab==='users'?'Quản lý tài khoản':'Phân quyền Admin / User'}</SectionTitle>
            <Field label="Tìm theo tên hoặc email" value={search} onChangeText={setSearch} placeholder="Nhập tên hoặc email"/>
            <Txt s={11} c="#7d8d78" style={{marginBottom:8}}>Tối đa 300 kết quả · phân quyền do máy chủ kiểm tra.</Txt>
            {accounts.map(user=><View key={user.id} style={styles.card}>
              <View style={styles.row}><View style={{flex:1}}><Txt s={14} w="700">{user.name}</Txt><Txt s={11} c="#73816e">{user.email}</Txt></View><Txt s={11} c={user.blocked?'#ad3d34':C.greenDeep}>{user.blocked?'Đã khóa':user.role==='admin'?'Admin':'User'}</Txt></View>
              <View style={styles.actions}>
                <Action label={user.blocked?'Mở khóa':'Khóa'} danger={!user.blocked} disabled={busy||user.id===social.user.id} onPress={()=>setConfirm('block:'+user.id)}/>
                <Action label={user.role==='admin'?'Hạ quyền User':'Cấp quyền Admin'} disabled={busy||user.id===social.user.id} onPress={()=>setConfirm('role:'+user.id)}/>
              </View>
              {confirmAction('block:'+user.id,(user.blocked?'Mở khóa':'Khóa')+' tài khoản này?',()=>act('user',{id:user.id,blocked:!user.blocked}))}
              {confirmAction('role:'+user.id,'Thay đổi quyền của '+user.name+'?',()=>act('user',{id:user.id,role:user.role==='admin'?'user':'admin'}))}
            </View>)}
          </>}
          {tab==='moderation'&&<>
            <SectionTitle>Kiểm duyệt Cộng đồng</SectionTitle>
            <View style={styles.actions}>{[['posts','Bài viết'],['comments','Bình luận']].map(([k,label])=><Action key={k} label={label} onPress={()=>setSubTab(k)}/>)}</View>
            {!loading&&posts.map(item=><View key={item.id} style={styles.card}>
              <Txt s={13} w="700">{item.name} <Txt s={10} c="#839283">({item.privacy||'Bình luận'})</Txt></Txt>
              <Txt s={12} style={{marginVertical:8}}>{item.text}</Txt>
              <Action label="Xóa nội dung vi phạm" danger onPress={()=>setConfirm('mod:'+item.id)}/>
              {confirmAction('mod:'+item.id,'Xóa vĩnh viễn nội dung này và các dữ liệu liên quan?',()=>act('moderate',{kind:subTab,id:item.id}))}
            </View>)}
          </>}
          {tab==='points'&&<>
            <SectionTitle>Quản lý điểm thu gom ({points.length})</SectionTitle>
            <Action label="Thêm điểm thu gom" onPress={()=>openPoint(null)}/>
            {editingPoint&&<View style={styles.editor}>
              <Txt s={15} w="700">{editingPoint==='new'?'Thêm điểm':'Sửa điểm'}</Txt>
              {[['Tên','name'],['Địa chỉ','addr'],['Vĩ độ','latitude'],['Kinh độ','longitude'],['Ghi chú','note'],['Giờ hoạt động','hours']].map(([label,key])=><Field key={key} label={label} value={pointForm[key]} numeric={key==='latitude'||key==='longitude'} onChangeText={value=>setPointForm(x=>({...x,[key]:value}))}/>)}
              <Txt s={12} w="700">Loại địa điểm</Txt><View style={styles.actions}>{KINDS.map(([id,label])=><Action key={id} label={(pointForm.kind===id?'✓ ':'')+label} onPress={()=>setPointForm(x=>({...x,kind:id}))}/>)}</View>
              <Field label="Loại rác (phân cách bằng dấu phẩy)" value={pointForm.materials} onChangeText={value=>setPointForm(x=>({...x,materials:value}))} placeholder={MATERIALS.join(', ')}/>
              <Action label={pointForm.verified?'✓ Đã xác minh':'Chưa xác minh'} onPress={()=>setPointForm(x=>({...x,verified:!x.verified}))}/>
              <View style={styles.actions}><Action label="Hủy" onPress={()=>setEditingPoint(null)}/><Action label={busy?'Đang lưu…':'Lưu điểm'} disabled={busy} onPress={savePoint}/></View>
            </View>}
            {!loading&&points.slice(0,200).map(point=><View key={point.id} style={styles.card}>
              <View style={styles.row}><View style={{flex:1}}><Txt s={13} w="700">{point.name}</Txt><Txt s={11} c="#798579">{point.addr}</Txt></View><Txt s={10} c={point.verified?C.greenDeep:'#aa7636'}>{point.verified?'Đã xác minh':'Chưa xác minh'}</Txt></View>
              <View style={styles.actions}><Action label="Sửa" onPress={()=>openPoint(point)}/><Action label="Xóa" danger onPress={()=>setConfirm('point:'+point.id)}/></View>
              {confirmAction('point:'+point.id,'Xóa điểm thu gom khỏi dữ liệu chung?',()=>act('points',{action:'delete',id:point.id}))}
            </View>)}
          </>}
          {tab==='content'&&<>
            <SectionTitle>Quản lý tin tức, kiến thức và quà tặng</SectionTitle>
            <Action label="Thêm nội dung" onPress={()=>openContent(null)}/>
            {editingContent&&<View style={styles.editor}>
              <Txt s={15} w="700">{editingContent==='new'?'Tạo nội dung':'Chỉnh sửa nội dung'}</Txt>
              {editingContent==='new'&&<View style={styles.actions}>{[['news','Tin tức'],['knowledge','Sổ tay'],['reward','Phần thưởng']].map(([id,label])=><Action key={id} label={(contentForm.kind===id?'✓ ':'')+label} onPress={()=>setContentForm(f=>({...f,kind:id}))}/>)}</View>}
              <Field label="Tiêu đề" value={contentForm.title} onChangeText={value=>setContentForm(f=>({...f,title:value}))}/>
              <Field label="Nội dung / mô tả" value={contentForm.description} multiline onChangeText={value=>setContentForm(f=>({...f,description:value}))}/>
              <Field label="Tên ảnh trong thư viện hoặc URL HTTPS" value={contentForm.image} onChangeText={value=>setContentForm(f=>({...f,image:value}))}/>
              {contentForm.kind==='reward'&&<><Field label="Số điểm đổi quà" numeric value={contentForm.cost} onChangeText={value=>setContentForm(f=>({...f,cost:value}))}/><View style={styles.actions}>{CATEGORIES.map(([id,label])=><Action key={id} label={(contentForm.category===id?'✓ ':'')+label} onPress={()=>setContentForm(f=>({...f,category:id}))}/>)}</View></>}
              <Action label={contentForm.published?'✓ Đang xuất bản':'Chưa xuất bản'} onPress={()=>setContentForm(f=>({...f,published:!f.published}))}/>
              <View style={styles.actions}><Action label="Hủy" onPress={()=>setEditingContent(null)}/><Action label="Lưu nội dung" disabled={busy} onPress={saveContent}/></View>
            </View>}
            {!loading&&content.map(item=><View key={item.id} style={styles.card}>
              <View style={styles.row}><View style={{flex:1}}><Txt s={13} w="700">{item.title}</Txt><Txt s={11} c="#768574">{item.kind==='news'?'Tin tức':item.kind==='knowledge'?'Sổ tay':`Quà tặng · ${item.cost} điểm`}</Txt></View><Txt s={10} c={item.published?C.greenDeep:'#a16a23'}>{item.published?'Đã đăng':'Đang ẩn'}</Txt></View>
              <View style={styles.actions}><Action label="Sửa" onPress={()=>openContent(item)}/><Action label="Xóa" danger onPress={()=>setConfirm('content:'+item.id)}/></View>
              {confirmAction('content:'+item.id,'Xóa vĩnh viễn mục nội dung này?',()=>act('content',{action:'delete',id:item.id}))}
            </View>)}
          </>}
          {!loading&&data&&['users','roles','moderation','points','content'].includes(tab)&&!(accounts.length||posts.length||points.length||content.length)&&<Txt s={12} c="#738276">Chưa có dữ liệu.</Txt>}
          <View style={{alignItems:'flex-end',marginTop:16}}><Action label="Làm mới dữ liệu" onPress={reload}/></View>
        </ScrollView>
      </>}
  </Screen>;
}
const styles=StyleSheet.create({
  header:{flexDirection:'row',alignItems:'center',gap:10,padding:14,backgroundColor:'#eff7ec',borderBottomWidth:1,borderBottomColor:'#e1eddb'},
  center:{padding:24,gap:14},
  tab:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#e7f2e2',paddingHorizontal:12,paddingVertical:8,borderRadius:18},
  tabActive:{backgroundColor:C.greenDeep},
  card:{borderRadius:15,borderWidth:1,borderColor:'#e0ebda',backgroundColor:'#fff',padding:13,marginBottom:10,gap:6},
  editor:{borderRadius:15,backgroundColor:'#fff',padding:14,marginVertical:12,borderWidth:1,borderColor:'#c9e2bd',gap:7},
  input:{borderWidth:1,borderColor:'#d9e6d2',borderRadius:10,paddingHorizontal:12,paddingVertical:10,fontSize:13,color:'#18391f',backgroundColor:'#fff'},
  row:{flexDirection:'row',alignItems:'center',gap:10},actions:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:7},
  action:{paddingHorizontal:11,paddingVertical:8,borderRadius:10,backgroundColor:'#e4f2dc'},
  statGrid:{flexDirection:'row',flexWrap:'wrap',gap:9},
  statCard:{width:'47%',padding:15,borderRadius:13,backgroundColor:'#fff',borderWidth:1,borderColor:'#e3efdc',gap:4},
  confirm:{padding:10,borderRadius:9,backgroundColor:'#fff5f3',gap:6},
  warning:{backgroundColor:'#fff0ee',padding:12,borderRadius:10,marginBottom:10},
});
