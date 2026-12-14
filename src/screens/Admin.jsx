import React,{useEffect,useState} from 'react';
import { readAdminPayload, adminDashboardStats } from '../services/adminData';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, TextInput, View } from '../primitives';
import { Btn, Icon, Press, Screen, Txt } from '../ui';
import { C } from '../theme';
import { useNav, useStore } from '../nav';
import { MapPointPicker } from '../components/MapPointPicker';
import { RecyclingMap } from '../components/RecyclingMap';
import { DEFAULT_VIEW } from '../services/mapMath';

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
const Action=({label,onPress,danger=false,disabled=false,primary=false})=><Press label={label} onPress={onPress} disabled={disabled} style={[styles.action,primary&&styles.actionPrimary,danger&&styles.actionDanger]}><Txt s={12} w="700" c={primary?'#fff':danger?'#b43d3a':C.greenDeep}>{label}</Txt></Press>;
const METRICS={
  'Người dùng':['people-outline','#e7f3e8','#247b43'],
  'Admin':['shield-checkmark-outline','#e8efff','#4168a4'],
  'Bài viết':['document-text-outline','#fff0dc','#ae7832'],
  'Bình luận':['chatbubble-ellipses-outline','#f0eaff','#795cad'],
  'Điểm thu gom':['location-outline','#e6f5f0','#2d8c75'],
  'Đã xác minh':['checkmark-circle-outline','#e2f4e6','#329251'],
  'Lượt nhận diện':['scan-outline','#e9efff','#536fb0'],
  'Nội dung':['library-outline','#fff0ea','#b56a4c'],
};
const PANEL_DESCRIPTIONS={
  users:'Tra cứu và quản lý trạng thái tài khoản.',
  roles:'Cấp hoặc thu hồi quyền quản trị trên máy chủ.',
  moderation:'Duyệt bài đăng và bình luận trong cộng đồng.',
  points:'Cập nhật địa điểm và tình trạng xác minh.',
  content:'Quản lý tin tức, kiến thức và phần thưởng.',
};
const StatusPill=({label,tone='green'})=><View style={[styles.statusPill,tone==='red'?styles.statusRed:tone==='amber'?styles.statusAmber:styles.statusGreen]}><Txt s={10} w="700" c={tone==='red'?'#a33e39':tone==='amber'?'#946626':'#216d3a'}>{label}</Txt></View>;
const PanelHeading=({title,description})=><View style={styles.panelHeading}><Txt s={19} w="800" c="#183f29">{title}</Txt>{!!description&&<Txt s={12} c="#718274" style={{lineHeight:18,marginTop:4}}>{description}</Txt>}</View>;
const EmptyPanel=({message})=><View style={styles.emptyPanel}><View style={styles.emptyIcon}><Icon name="file-tray-outline" size={24} color="#6b9975"/></View><Txt s={13} w="600" c="#55715b" center>{message}</Txt></View>;

export function AdminScreen(){
  const nav=useNav(),store=useStore(),social=store.social;
  const role=social?.status==='ready'?social.user?.role:null;
  const [tab,setTab]=useState('dashboard'),[loading,setLoading]=useState(false),[refresh,setRefresh]=useState(0),[response,setResponse]=useState(null);
  const [error,setError]=useState(''),[success,setSuccess]=useState(''),[busy,setBusy]=useState(false);
  const [search,setSearch]=useState(''),[searchQuery,setSearchQuery]=useState(''),[subTab,setSubTab]=useState('posts'),[confirm,setConfirm]=useState('');
  const [menuOpen,setMenuOpen]=useState(false),[pointFilter,setPointFilter]=useState('all'),[contentFilter,setContentFilter]=useState('all');
  const [setupToken,setSetupToken]=useState('');
  const [setupStatus,setSetupStatus]=useState(null),[setupChecking,setSetupChecking]=useState(false),[setupError,setSetupError]=useState('');
  const [editingPoint,setEditingPoint]=useState(null),[pointForm,setPointForm]=useState(EMPTY_POINT);
  const [pickingPoint,setPickingPoint]=useState(false),[pointCamera,setPointCamera]=useState(DEFAULT_VIEW);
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
  useEffect(()=>{const timer=setTimeout(()=>setSearchQuery(search),320);return()=>clearTimeout(timer);},[search]);
  const command=tab==='moderation'?subTab:tab==='roles'?'users':tab;
  const endpoint=command==='users'?'users?q='+encodeURIComponent(searchQuery):command;
  const responseKey=String(social.scopeKey||'')+'|'+endpoint+'|'+refresh;
  const data=readAdminPayload(response,responseKey,tab);
  useEffect(()=>{
    if(role!=='admin')return;
    let alive=true;setLoading(true);setResponse(null);setError('');
    social.admin(endpoint).then(value=>{
      if(alive)setResponse({key:responseKey,tab,payload:value});
    }).catch(e=>{if(alive)setError(e?.message||'Không tải được dữ liệu quản trị.');})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;};
  },[role,endpoint,responseKey]);
  const accounts=(tab==='users'||tab==='roles')&&Array.isArray(data?.users)?data.users:[];
  const posts=tab==='moderation'&&Array.isArray(data?.items)?data.items:[];
  const points=tab==='points'&&Array.isArray(data?.points)?data.points:[];
  const content=tab==='content'&&Array.isArray(data?.items)?data.items:[];
  const visiblePoints=points.filter(point=>pointFilter==='all'||(pointFilter==='verified'?!!point.verified:!point.verified));
  const visibleContent=content.filter(item=>contentFilter==='all'||(contentFilter==='published'?!!item.published:contentFilter==='hidden'?!item.published:item.kind===contentFilter));
  const stats=tab==='dashboard'?adminDashboardStats(data):[];
  const openPoint=p=>{
    setError('');setPickingPoint(false);setEditingPoint(p?.id||'new');
    setPointForm(p?{name:p.name,addr:p.addr,latitude:String(p.coords.latitude),longitude:String(p.coords.longitude),kind:p.kind,materials:(p.materialIds||[]).join(','),note:p.note||'',hours:p.hours||'',verified:!!p.verified}:EMPTY_POINT);
    setPointCamera(p?.coords?{...p.coords,zoom:16}:DEFAULT_VIEW);
  };
  const openMapPicker=()=>{
    const lat=Number(String(pointForm.latitude).replace(',','.')),lng=Number(String(pointForm.longitude).replace(',','.'));
    const entered=pointForm.latitude.trim()&&pointForm.longitude.trim()&&Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180;
    setPointCamera(entered?{latitude:lat,longitude:lng,zoom:16}:DEFAULT_VIEW);
    setError('');setPickingPoint(true);
  };
  const confirmPickedPoint=coords=>{
    setPointForm(previous=>({...previous,latitude:String(coords.latitude),longitude:String(coords.longitude)}));
    setPointCamera({...coords,zoom:16});setPickingPoint(false);setError('');
  };
  const savePoint=()=>{if(!pointForm.name.trim()||!pointForm.addr.trim()||!pointForm.latitude.trim()||!pointForm.longitude.trim()){setError('Vui lòng điền tên, địa chỉ và tọa độ điểm thu gom.');return;}const lat=Number(pointForm.latitude),lng=Number(pointForm.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180){setError('Tọa độ không hợp lệ. Vĩ độ từ -90 đến 90, kinh độ từ -180 đến 180.');return;}const payload={name:pointForm.name,addr:pointForm.addr,latitude:Number(pointForm.latitude),longitude:Number(pointForm.longitude),kind:pointForm.kind,materialIds:pointForm.materials.split(',').map(x=>x.trim()).filter(Boolean),note:pointForm.note,hours:pointForm.hours,verified:pointForm.verified,sample:false};act('points',{action:editingPoint==='new'?'create':'update',...(editingPoint==='new'?{}:{id:editingPoint}),point:payload},()=>setEditingPoint(null));};
  const openContent=item=>{setError('');setEditingContent(item?.id||'new');setContentForm(item?{kind:item.kind,title:item.title,description:item.description,image:item.image||'',cost:String(item.cost||80),category:item.category,published:item.published}:EMPTY_CONTENT);};
  const saveContent=()=>{if(!contentForm.title.trim()||!contentForm.description.trim()){setError('Vui lòng nhập tiêu đề và nội dung.');return;}return act('content',{action:editingContent==='new'?'create':'update',...(editingContent==='new'?{}:{id:editingContent}),item:{...contentForm,cost:Number(contentForm.cost)}},()=>setEditingContent(null));};
  const confirmAction=(key,text,run)=>confirm===key
    ? <View style={styles.confirm}><Txt s={12} c="#a1322e">{text}</Txt><View style={styles.actions}><Action label="Hủy" onPress={()=>setConfirm('')}/><Action label="Xác nhận" danger disabled={busy} onPress={run}/></View></View>
    : null;
  const goTab=key=>{setTab(key);setMenuOpen(false);setConfirm('');setEditingPoint(null);setPickingPoint(false);setEditingContent(null);setError('');};
  const selectedSection=SECTIONS.find(([key])=>key===tab)||SECTIONS[0];
  return <Screen nav={false} bg="#f7faf6" topBg="#f7faf6">
    <View style={styles.header}>
      <Press label="Quay lại" onPress={nav.back} style={styles.backButton}><Icon name="arrow-back" size={21} color="#244d31"/></Press>
      <View style={{flex:1}}>
        <Txt s={11} w="700" c="#63876d">GREENSTEPS / QUẢN TRỊ</Txt>
        <Txt s={21} w="800" c="#173e27" numberOfLines={1}>Trung tâm quản trị</Txt>
      </View>
      <Press label="Làm mới dữ liệu" onPress={reload} style={styles.refreshButton}><Icon name="refresh-outline" size={20} color="#286a3d"/></Press>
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
        <View style={styles.navArea}>
          <Press label="Chọn chức năng quản trị" accessibilityState={{expanded:menuOpen}} onPress={()=>setMenuOpen(value=>!value)} style={styles.sectionPicker}>
            <View style={styles.pickerIcon}><Icon name={selectedSection[2]} size={19} color="#31774c"/></View>
            <View style={{flex:1}}><Txt s={10} w="700" c="#8b9b8e">CHỨC NĂNG ĐANG XEM</Txt><Txt s={15} w="800" c="#224b32">{selectedSection[1]}</Txt></View>
            <Txt s={12} c="#738f7a">{menuOpen?'Đóng':'Đổi mục'}</Txt>
            <Icon name={menuOpen?'chevron-up':'chevron-down'} size={17} color="#477852"/>
          </Press>
          {menuOpen&&<View style={styles.menuGrid}>{SECTIONS.map(([key,label,icon])=><Press key={key} label={'Chuyển đến '+label} accessibilityState={{selected:tab===key}} onPress={()=>goTab(key)} style={[styles.menuItem,tab===key&&styles.menuItemActive]}><Icon name={icon} size={21} color={tab===key?'#fff':'#3a8155'}/><Txt s={12} w="700" c={tab===key?'#fff':'#355f43'}>{label}</Txt></Press>)}</View>}
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {!!error&&<View style={styles.warning}><Icon name="alert-circle-outline" size={18} color="#b43d3a"/><Txt s={12} c="#ab2c2c" style={{flex:1}}>{error}</Txt></View>}
          {!!success&&<View style={styles.success}><Icon name="checkmark-circle-outline" size={18} color="#287541"/><Txt s={12} c="#287541" style={{flex:1}}>{success}</Txt></View>}
          {loading&&<View style={styles.loading}><ActivityIndicator size="small" color={C.greenDeep}/><Txt s={12} c="#647f6b">Đang tải dữ liệu…</Txt></View>}
          {tab==='dashboard'&&!loading&&data&&<>
            <View style={styles.hero}>
              <View style={{flex:1,gap:7}}>
                <Txt s={11} w="700" c="#c8e9cf">TỔNG QUAN HỆ THỐNG</Txt>
                <Txt s={23} w="800" c="#fff">Chào, quản trị viên!</Txt>
                <Txt s={12} c="#dbefe0">Theo dõi hoạt động GreenSteps và quản lý mọi thứ tại một nơi.</Txt>
              </View>
              <View style={styles.heroSymbol}><Icon name="leaf-outline" size={30} color="#fff"/></View>
            </View>
            <View style={styles.sectionLabel}><Txt s={16} w="800" c="#1c452b">Chỉ số hoạt động</Txt><StatusPill label="Dữ liệu máy chủ"/></View>
            <View style={styles.statGrid}>
              {stats.map(([label,value])=>{
                const [icon,bg,tint]=METRICS[label]||['stats-chart-outline','#e8f3e8','#287541'];
                return <View key={label} style={styles.statCard}>
                  <View style={[styles.metricIcon,{backgroundColor:bg}]}><Icon name={icon} size={19} color={tint}/></View>
                  <Txt s={24} w="800" c="#20482e">{value??'—'}</Txt>
                  <Txt s={12} w="600" c="#718173">{label}</Txt>
                </View>;
              })}
            </View>
            <View style={styles.sectionLabel}><Txt s={16} w="800" c="#1c452b">Quản lý nhanh</Txt></View>
            <View style={styles.shortcutGrid}>
              {SECTIONS.filter(([key])=>key!=='dashboard').map(([key,label,icon])=><Press key={key} label={'Mở '+label} onPress={()=>goTab(key)} style={styles.shortcut}>
                <View style={styles.shortcutIcon}><Icon name={icon} size={20} color="#287541"/></View>
                <Txt s={12} w="700" c="#275139" style={{flex:1}}>{label}</Txt><Icon name="chevron-forward" size={15} color="#93ac98"/>
              </Press>)}
            </View>
            {!!data.scansNote&&<View style={styles.note}><Icon name="information-circle-outline" size={20} color="#698875"/><Txt s={11} c="#627b68" style={{flex:1,lineHeight:17}}>{String(data.scansNote)}</Txt></View>}
          </>}
          {(tab==='users'||tab==='roles')&&!loading&&<>
            <PanelHeading title={tab==='users'?'Quản lý tài khoản':'Phân quyền tài khoản'} description={PANEL_DESCRIPTIONS[tab]}/>
            <Field label="Tìm theo tên hoặc email" value={search} onChangeText={setSearch} placeholder="Nhập tên hoặc email"/>
            <Txt s={11} c="#819285" style={{marginBottom:12}}>Tối đa 300 kết quả · quyền được kiểm tra trên máy chủ.</Txt>
            {accounts.map(user=><View key={user.id} style={styles.card}>
              <View style={styles.row}><View style={styles.avatarCircle}><Txt s={17} w="800" c="#38774a">{typeof user.name==='string'?user.name.trim().charAt(0).toUpperCase():'?'}</Txt></View><View style={{flex:1}}><Txt s={14} w="700" c="#214a30" numberOfLines={1}>{user.name}</Txt><Txt s={11} c="#73816e" numberOfLines={1}>{user.email}</Txt></View><StatusPill tone={user.blocked?'red':user.role==='admin'?'green':'amber'} label={user.blocked?'Đã khóa':user.role==='admin'?'Admin':'User'}/></View>
              <View style={styles.actions}>
                <Action label={user.blocked?'Mở khóa':'Khóa'} danger={!user.blocked} disabled={busy||user.id===social.user.id} onPress={()=>setConfirm('block:'+user.id)}/>
                <Action label={user.role==='admin'?'Hạ quyền User':'Cấp quyền Admin'} disabled={busy||user.id===social.user.id} onPress={()=>setConfirm('role:'+user.id)}/>
              </View>
              {confirmAction('block:'+user.id,(user.blocked?'Mở khóa':'Khóa')+' tài khoản này?',()=>act('user',{id:user.id,blocked:!user.blocked}))}
              {confirmAction('role:'+user.id,'Thay đổi quyền của '+user.name+'?',()=>act('user',{id:user.id,role:user.role==='admin'?'user':'admin'}))}
            </View>)}
          </>}
          {tab==='moderation'&&<>
            <PanelHeading title="Kiểm duyệt Cộng đồng" description={PANEL_DESCRIPTIONS.moderation}/>
            <View style={styles.segmented}>{[['posts','Bài viết'],['comments','Bình luận']].map(([k,label])=><Press key={k} label={label} onPress={()=>setSubTab(k)} accessibilityState={{selected:subTab===k}} style={[styles.segment,subTab===k&&styles.segmentActive]}><Txt s={12} w="700" c={subTab===k?'#fff':'#52715a'}>{label}</Txt></Press>)}</View>
            {!loading&&posts.map(item=><View key={item.id} style={styles.card}>
              <Txt s={13} w="700">{item.name} <Txt s={10} c="#839283">({item.privacy||'Bình luận'})</Txt></Txt>
              <Txt s={12} style={{marginVertical:8}}>{item.text}</Txt>
              <Action label="Xóa nội dung vi phạm" danger onPress={()=>setConfirm('mod:'+item.id)}/>
              {confirmAction('mod:'+item.id,'Xóa vĩnh viễn nội dung này và các dữ liệu liên quan?',()=>act('moderate',{kind:subTab,id:item.id}))}
            </View>)}
          </>}
          {tab==='points'&&<>
            <PanelHeading title="Điểm thu gom" description={PANEL_DESCRIPTIONS.points}/>
            <View style={styles.sectionLabel}><StatusPill label={points.length+' địa điểm'}/><Action primary label="+ Thêm địa điểm" onPress={()=>openPoint(null)}/></View>
            <View style={styles.filterRow}>{[['all','Tất cả'],['verified','Đã xác minh'],['unverified','Chưa xác minh']].map(([key,label])=><Press key={key} label={'Lọc '+label} accessibilityState={{selected:pointFilter===key}} onPress={()=>setPointFilter(key)} style={[styles.filterChip,pointFilter===key&&styles.filterChipActive]}><Txt s={11} w="700" c={pointFilter===key?'#fff':'#52745d'}>{label}</Txt></Press>)}</View>
            {!loading&&visiblePoints.slice(0,200).map(point=><View key={point.id} style={styles.card}>
              <View style={styles.row}><View style={styles.listIcon}><Icon name="location-outline" size={19} color="#377c4b"/></View><View style={{flex:1}}><Txt s={13} w="700" c="#254a32">{point.name}</Txt><Txt s={11} c="#798579">{point.addr}</Txt></View></View><View style={{alignItems:'flex-start'}}><StatusPill tone={point.verified?'green':'amber'} label={point.verified?'Đã xác minh':'Chưa xác minh'}/></View>
              <View style={styles.actions}><Action label="Sửa" onPress={()=>openPoint(point)}/><Action label="Xóa" danger onPress={()=>setConfirm('point:'+point.id)}/></View>
              {confirmAction('point:'+point.id,'Xóa điểm thu gom khỏi dữ liệu chung?',()=>act('points',{action:'delete',id:point.id}))}
            </View>)}
          </>}
          {tab==='content'&&<>
            <PanelHeading title="Quản lý nội dung" description={PANEL_DESCRIPTIONS.content}/>
            <View style={styles.sectionLabel}><StatusPill label={content.length+' mục nội dung'}/><Action primary label="+ Thêm nội dung" onPress={()=>openContent(null)}/></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterRow}>{[['all','Tất cả'],['news','Tin tức'],['knowledge','Sổ tay'],['reward','Quà tặng'],['published','Đã đăng'],['hidden','Đang ẩn']].map(([key,label])=><Press key={key} label={'Lọc '+label} accessibilityState={{selected:contentFilter===key}} onPress={()=>setContentFilter(key)} style={[styles.filterChip,contentFilter===key&&styles.filterChipActive]}><Txt s={11} w="700" c={contentFilter===key?'#fff':'#52745d'}>{label}</Txt></Press>)}</ScrollView>
            {!loading&&visibleContent.map(item=><View key={item.id} style={styles.card}>
              <View style={styles.row}><View style={styles.listIcon}><Icon name={item.kind==='news'?'newspaper-outline':item.kind==='knowledge'?'book-outline':'gift-outline'} size={19} color="#377c4b"/></View><View style={{flex:1}}><Txt s={13} w="700" c="#254a32">{item.title}</Txt><Txt s={11} c="#768574">{item.kind==='news'?'Tin tức':item.kind==='knowledge'?'Sổ tay':`Quà tặng · ${item.cost} điểm`}</Txt></View><StatusPill tone={item.published?'green':'amber'} label={item.published?'Đã đăng':'Đang ẩn'}/></View>
              <View style={styles.actions}><Action label="Sửa" onPress={()=>openContent(item)}/><Action label="Xóa" danger onPress={()=>setConfirm('content:'+item.id)}/></View>
              {confirmAction('content:'+item.id,'Xóa vĩnh viễn mục nội dung này?',()=>act('content',{action:'delete',id:item.id}))}
            </View>)}
          </>}
          {!loading&&data&&['users','roles','moderation','points','content'].includes(tab)&&!(accounts.length||posts.length||points.length||content.length)&&<EmptyPanel message="Chưa có dữ liệu để hiển thị."/>}
          {!loading&&data&&((tab==='points'&&points.length>0&&!visiblePoints.length)||(tab==='content'&&content.length>0&&!visibleContent.length))&&<EmptyPanel message="Không có kết quả phù hợp với bộ lọc."/>}
          <Press label="Làm mới dữ liệu" onPress={reload} style={styles.refreshFooter}><Icon name="refresh-outline" size={15} color="#467353"/><Txt s={12} w="600" c="#467353">Làm mới dữ liệu</Txt></Press>
        </ScrollView>
      </>}
      <Modal visible={!!editingPoint&&tab==='points'&&role==='admin'} animationType="slide" transparent onRequestClose={()=>setEditingPoint(null)}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {pickingPoint?
              <View style={styles.mapPickerWrap}>
                <MapPointPicker title="Chọn điểm thu gom trên bản đồ" viewport={pointCamera} onClose={()=>setPickingPoint(false)} onConfirm={confirmPickedPoint} confirmTitle="Xác nhận vị trí này"/>
              </View>
            :<>
            <View style={styles.modalHeader}>
              <View style={{flex:1}}><Txt s={11} w="700" c="#8a9b8a">ĐIỂM THU GOM</Txt><Txt s={19} w="800" c="#1e472d">{editingPoint==='new'?'Thêm địa điểm':'Chỉnh sửa địa điểm'}</Txt></View>
              <Press label="Đóng biểu mẫu" onPress={()=>setEditingPoint(null)} style={styles.modalClose}><Icon name="close" size={22} color="#54705b"/></Press>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalBody}>
              {!!error&&<View style={styles.warning}><Txt s={12} c="#ab2c2c">{error}</Txt></View>}
              <View style={styles.mapSelectBlock}>
                <View style={styles.mapSelectHeader}><Icon name="map-outline" size={19} color="#2d7643"/><View style={{flex:1}}><Txt s={14} w="800" c="#254b33">Vị trí trên bản đồ</Txt><Txt s={11} c="#697e6e">Xem trước điểm đã chọn. Nhấn nút bên dưới để chọn trên bản đồ.</Txt></View></View>
                <View pointerEvents="none"><RecyclingMap key={editingPoint||'new'} viewport={pointCamera} style={styles.mapPreview}/></View>
                <View style={styles.locationRow}><Icon name="location" color="#2d7643" size={17}/><Txt s={12} c="#365e40" style={{flex:1}}>{pointForm.latitude.trim()&&pointForm.longitude.trim()?pointForm.latitude+', '+pointForm.longitude:'Chưa chọn tọa độ'}</Txt></View>
                <Action primary label="Chọn vị trí trên bản đồ" onPress={openMapPicker}/>
              </View>
              <Field label="Tên địa điểm" value={pointForm.name} onChangeText={value=>setPointForm(x=>({...x,name:value}))}/>
              <Field label="Địa chỉ" value={pointForm.addr} onChangeText={value=>setPointForm(x=>({...x,addr:value}))}/>
              <View style={styles.coordinateRow}><View style={{flex:1}}><Field label="Vĩ độ" value={pointForm.latitude} onChangeText={value=>setPointForm(x=>({...x,latitude:value}))} numeric/></View><View style={{flex:1}}><Field label="Kinh độ" value={pointForm.longitude} onChangeText={value=>setPointForm(x=>({...x,longitude:value}))} numeric/></View></View>
              <Field label="Ghi chú" value={pointForm.note} onChangeText={value=>setPointForm(x=>({...x,note:value}))}/>
              <Field label="Giờ hoạt động" value={pointForm.hours} onChangeText={value=>setPointForm(x=>({...x,hours:value}))}/>
              <Txt s={12} w="700" c="#2d623b">Loại địa điểm</Txt><View style={styles.filterRow}>{KINDS.map(([id,label])=><Press key={id} label={label} onPress={()=>setPointForm(x=>({...x,kind:id}))} style={[styles.filterChip,pointForm.kind===id&&styles.filterChipActive]}><Txt s={11} c={pointForm.kind===id?'#fff':'#52745d'}>{label}</Txt></Press>)}</View>
              <Field label="Loại rác (phân cách bằng dấu phẩy)" value={pointForm.materials} onChangeText={value=>setPointForm(x=>({...x,materials:value}))} placeholder={MATERIALS.join(', ')}/>
              <Press label="Đổi trạng thái xác minh" onPress={()=>setPointForm(x=>({...x,verified:!x.verified}))} style={styles.toggleCard}><Icon name={pointForm.verified?'checkbox':'square-outline'} size={24} color="#287541"/><View style={{flex:1}}><Txt s={13} w="700" c="#275139">Đã xác minh địa điểm</Txt><Txt s={11} c="#708475">Chỉ bật khi thông tin đã được kiểm chứng thực tế.</Txt></View></Press>
            </ScrollView>
            <View style={styles.modalFooter}><Action label="Hủy" onPress={()=>setEditingPoint(null)}/><Action primary label={busy?'Đang lưu…':'Lưu địa điểm'} disabled={busy} onPress={savePoint}/></View>
            </>}
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={!!editingContent&&tab==='content'&&role==='admin'} animationType="slide" transparent onRequestClose={()=>setEditingContent(null)}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{flex:1}}><Txt s={11} w="700" c="#8a9b8a">DANH MỤC NỘI DUNG</Txt><Txt s={19} w="800" c="#1e472d">{editingContent==='new'?'Tạo nội dung':'Chỉnh sửa nội dung'}</Txt></View>
              <Press label="Đóng biểu mẫu" onPress={()=>setEditingContent(null)} style={styles.modalClose}><Icon name="close" size={22} color="#54705b"/></Press>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalBody}>
              {!!error&&<View style={styles.warning}><Txt s={12} c="#ab2c2c">{error}</Txt></View>}
              {editingContent==='new'&&<><Txt s={12} w="700" c="#2d623b">Loại nội dung</Txt><View style={styles.filterRow}>{[['news','Tin tức'],['knowledge','Sổ tay'],['reward','Phần thưởng']].map(([id,label])=><Press key={id} label={label} onPress={()=>setContentForm(f=>({...f,kind:id}))} style={[styles.filterChip,contentForm.kind===id&&styles.filterChipActive]}><Txt s={11} c={contentForm.kind===id?'#fff':'#52745d'}>{label}</Txt></Press>)}</View></>}
              <Field label="Tiêu đề" value={contentForm.title} onChangeText={value=>setContentForm(f=>({...f,title:value}))}/>
              <Field label="Nội dung / mô tả" value={contentForm.description} multiline onChangeText={value=>setContentForm(f=>({...f,description:value}))}/>
              <Field label="Tên ảnh trong thư viện hoặc URL HTTPS" value={contentForm.image} onChangeText={value=>setContentForm(f=>({...f,image:value}))}/>
              {contentForm.kind==='reward'&&<><Field label="Số điểm đổi quà" numeric value={contentForm.cost} onChangeText={value=>setContentForm(f=>({...f,cost:value}))}/><Txt s={12} w="700" c="#2d623b">Danh mục phần thưởng</Txt><View style={styles.filterRow}>{CATEGORIES.map(([id,label])=><Press key={id} label={label} onPress={()=>setContentForm(f=>({...f,category:id}))} style={[styles.filterChip,contentForm.category===id&&styles.filterChipActive]}><Txt s={11} c={contentForm.category===id?'#fff':'#52745d'}>{label}</Txt></Press>)}</View></>}
              <Press label="Đổi trạng thái xuất bản" onPress={()=>setContentForm(f=>({...f,published:!f.published}))} style={styles.toggleCard}><Icon name={contentForm.published?'checkbox':'square-outline'} size={24} color="#287541"/><View style={{flex:1}}><Txt s={13} w="700" c="#275139">Xuất bản nội dung</Txt><Txt s={11} c="#708475">{contentForm.published?'Hiển thị với người dùng.':'Chỉ hiển thị trong quản trị.'}</Txt></View></Press>
            </ScrollView>
            <View style={styles.modalFooter}><Action label="Hủy" onPress={()=>setEditingContent(null)}/><Action primary label={busy?'Đang lưu…':'Lưu nội dung'} disabled={busy} onPress={saveContent}/></View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
  </Screen>;
}
const styles=StyleSheet.create({
  mapPickerWrap:{paddingHorizontal:10,paddingVertical:14,alignItems:'center'},
  mapSelectBlock:{backgroundColor:'#f3f8f1',borderColor:'#dce9d9',borderWidth:1,padding:12,borderRadius:16,gap:10,marginBottom:15},
  mapSelectHeader:{flexDirection:'row',alignItems:'center',gap:9},
  mapPreview:{height:175,borderRadius:12,overflow:'hidden'},
  locationRow:{flexDirection:'row',gap:7,alignItems:'center',paddingVertical:4},
  coordinateRow:{flexDirection:'row',gap:10},
  navArea:{backgroundColor:'#fff',borderBottomWidth:1,borderBottomColor:'#e7efe7',paddingHorizontal:16,paddingVertical:11},
  sectionPicker:{minHeight:56,flexDirection:'row',alignItems:'center',gap:11,paddingHorizontal:12,borderWidth:1,borderColor:'#e0eadd',borderRadius:15,backgroundColor:'#f7faf6'},
  pickerIcon:{width:38,height:38,borderRadius:12,backgroundColor:'#e5f1e6',alignItems:'center',justifyContent:'center'},
  menuGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:9,marginTop:12},
  menuItem:{width:'31.3%',minHeight:77,backgroundColor:'#f5f9f4',borderRadius:13,borderWidth:1,borderColor:'#e6eee3',alignItems:'center',justifyContent:'center',gap:7,padding:7},
  menuItemActive:{backgroundColor:'#2c7b43',borderColor:'#2c7b43'},
  filterScroll:{flexGrow:0,marginBottom:11},
  filterRow:{flexDirection:'row',flexWrap:'wrap',gap:7,marginBottom:12,alignItems:'center'},
  filterChip:{paddingHorizontal:12,paddingVertical:9,backgroundColor:'#edf5eb',borderRadius:12,minHeight:34,alignItems:'center',justifyContent:'center'},
  filterChipActive:{backgroundColor:'#2c7b43'},
  modalBackdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(15,35,22,0.48)'},
  modalSheet:{backgroundColor:'#fdfefd',borderTopLeftRadius:25,borderTopRightRadius:25,maxHeight:'91%',minHeight:320,overflow:'hidden'},
  modalHeader:{padding:19,borderBottomWidth:1,borderBottomColor:'#edf1eb',flexDirection:'row',gap:12,alignItems:'center'},
  modalClose:{width:38,height:38,backgroundColor:'#edf4eb',borderRadius:12,alignItems:'center',justifyContent:'center'},
  modalBody:{padding:20,paddingBottom:35},
  modalFooter:{borderTopWidth:1,borderTopColor:'#edf1eb',padding:16,flexDirection:'row',justifyContent:'flex-end',gap:10,backgroundColor:'#fff'},
  toggleCard:{padding:14,backgroundColor:'#eff7ee',borderRadius:14,flexDirection:'row',gap:12,alignItems:'center',marginTop:9,marginBottom:12},
  header:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:17,paddingTop:15,paddingBottom:16,backgroundColor:'#ffffff',borderBottomWidth:1,borderBottomColor:'#e9efe8'},
  backButton:{width:39,height:39,borderRadius:13,backgroundColor:'#eff6ee',alignItems:'center',justifyContent:'center'},
  refreshButton:{width:39,height:39,borderRadius:13,backgroundColor:'#eff6ee',alignItems:'center',justifyContent:'center'},
  center:{padding:24,gap:14},
  tabsScroll:{maxHeight:65,flexGrow:0,backgroundColor:'#fff',borderBottomColor:'#e7eee6',borderBottomWidth:1},
  tabsContent:{gap:8,paddingHorizontal:16,paddingTop:8,paddingBottom:12,alignItems:'center'},
  tab:{flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'#f2f6f1',paddingHorizontal:14,height:38,borderRadius:13,borderWidth:1,borderColor:'#eaf1e8'},
  tabActive:{backgroundColor:'#2c7b43',borderColor:'#2c7b43'},
  content:{paddingHorizontal:17,paddingTop:18,paddingBottom:85},
  hero:{backgroundColor:'#287b45',borderRadius:22,padding:21,flexDirection:'row',alignItems:'center',marginBottom:22,minHeight:144,overflow:'hidden'},
  heroSymbol:{width:58,height:58,borderRadius:20,backgroundColor:'rgba(255,255,255,0.16)',alignItems:'center',justifyContent:'center',marginLeft:12},
  sectionLabel:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:13,marginTop:7,gap:10,flexWrap:'wrap'},
  statGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},
  statCard:{width:'48%',minHeight:139,padding:15,borderRadius:17,backgroundColor:'#fff',borderWidth:1,borderColor:'#e5ede5',gap:7},
  metricIcon:{width:36,height:36,borderRadius:11,alignItems:'center',justifyContent:'center',marginBottom:3},
  shortcutGrid:{flexDirection:'row',flexWrap:'wrap',gap:9,justifyContent:'space-between',marginBottom:16},
  shortcut:{width:'48%',minHeight:67,flexDirection:'row',alignItems:'center',gap:8,padding:10,borderRadius:14,backgroundColor:'#fff',borderWidth:1,borderColor:'#e7efe7'},
  shortcutIcon:{width:33,height:33,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#ebf6ed'},
  note:{flexDirection:'row',gap:9,padding:13,borderRadius:12,backgroundColor:'#edf6ef',alignItems:'flex-start',marginTop:4},
  panelHeading:{marginBottom:16,gap:3},
  card:{borderRadius:16,borderWidth:1,borderColor:'#e4ede4',backgroundColor:'#fff',padding:14,marginBottom:11,gap:10},
  editor:{borderRadius:17,backgroundColor:'#fff',padding:16,marginVertical:13,borderWidth:1,borderColor:'#bcdcc5',gap:8},
  input:{borderWidth:1,borderColor:'#dce9db',borderRadius:13,paddingHorizontal:13,paddingVertical:12,fontSize:14,color:'#18391f',backgroundColor:'#fbfdfb',minHeight:44},
  row:{flexDirection:'row',alignItems:'center',gap:10},
  avatarCircle:{width:44,height:44,borderRadius:14,backgroundColor:'#e5f2e7',alignItems:'center',justifyContent:'center'},
  listIcon:{width:39,height:39,borderRadius:12,backgroundColor:'#edf5ec',alignItems:'center',justifyContent:'center'},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:7},
  action:{paddingHorizontal:13,minHeight:37,paddingVertical:9,borderRadius:11,backgroundColor:'#edf5ec',justifyContent:'center',alignItems:'center'},
  actionPrimary:{backgroundColor:'#2c7b43'},
  actionDanger:{backgroundColor:'#fff0ee',borderWidth:1,borderColor:'#f8e3df'},
  statusPill:{borderRadius:20,paddingVertical:5,paddingHorizontal:10,alignSelf:'flex-start'},
  statusGreen:{backgroundColor:'#e6f5e7'},
  statusRed:{backgroundColor:'#fff0ed'},
  statusAmber:{backgroundColor:'#fff3e1'},
  segmented:{flexDirection:'row',backgroundColor:'#eaf1e8',padding:4,borderRadius:14,gap:5,marginBottom:15},
  segment:{flex:1,paddingVertical:11,alignItems:'center',borderRadius:11},
  segmentActive:{backgroundColor:'#2c7b43'},
  confirm:{padding:12,borderRadius:12,backgroundColor:'#fff5f3',gap:7},
  warning:{flexDirection:'row',gap:9,padding:13,borderRadius:12,backgroundColor:'#fff0ee',marginBottom:12},
  success:{flexDirection:'row',gap:9,padding:13,borderRadius:12,backgroundColor:'#e8f6eb',marginBottom:12},
  emptyPanel:{minHeight:160,justifyContent:'center',alignItems:'center',gap:12,backgroundColor:'#fff',borderWidth:1,borderColor:'#e5eee4',borderRadius:18,padding:18},
  emptyIcon:{width:54,height:54,borderRadius:17,alignItems:'center',justifyContent:'center',backgroundColor:'#eff6ee'},
  loading:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12,padding:14},
  refreshFooter:{marginTop:18,alignSelf:'center',padding:10,flexDirection:'row',gap:7,alignItems:'center'},
});
