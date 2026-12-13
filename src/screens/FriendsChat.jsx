import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Keyboard, Platform, ScrollView, StyleSheet, TextInput, View } from '../primitives';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { Btn, Icon, Img, Overlay, Press, Screen, Txt, WhiteHeader } from '../ui';
import { C, z } from '../theme';
import { useNav, useStore } from '../nav';
import { persistMedia } from '../services/media';
import { ChatKeyboardFrame } from '../components/ChatKeyboardFrame';
import { ChatComposerInput } from '../components/ChatComposerInput';
import { ChatAudio, chatDuration } from '../components/ChatAudio';
import { createMessageCursor, mergeChatMessages, mergeFetchedMessages, pollMessagePages, readableSequence } from '../components/ChatPolling';

const localId = () => `message-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
const avatarFor = peer => peer?.avatar || 'av_nonla_big';
const messagePreview = message => !message ? 'Bắt đầu cuộc trò chuyện' : message.type === 'image' ? 'Ảnh đính kèm' : message.type === 'audio' ? 'Tin nhắn thoại' : message.type === 'post' ? 'Bài viết được chia sẻ' : message.text;
const timeLabel = value => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
};
const cleanError = error => error?.name === 'SocialClientError' && typeof error.message === 'string' ? error.message : 'Chưa kết nối được hội thoại. Hãy thử lại.';
const isCancelled = error => ['CANCELLED', 'ABORTED', 'SESSION_CHANGED'].includes(error?.code) || error?.name === 'AbortError';
const matchName = (value, query) => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().includes(query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase());

function useForeground() {
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => { const sub = AppState.addEventListener('change', next => setActive(next === 'active')); return () => sub.remove(); }, []);
  return active;
}

function ConnectionNotice({ social, onRetry }) {
  const nav = useNav();
  // Do not display a passive connectivity banner while initial loading runs.
  // Show this panel only for states that require user action.
  if (social.status === 'ready' || social.status === 'connecting') return null;
  const signing = ['guest', 'needs-login', 'expired'].includes(social.status);
  return <View style={st.notice}>
    {social.status === 'connecting' && <ActivityIndicator size="small" color={C.green} />}
    <Txt s={12} c="#687866" style={{ flex: 1, lineHeight: z(18) }}>{social.message || (signing ? 'Đăng nhập để gửi tin nhắn tới các tài khoản đã đăng ký.' : 'Chưa kết nối máy chủ tin nhắn.')}</Txt>
    <Press label={signing ? 'Đăng nhập để nhắn tin' : 'Kết nối lại tin nhắn'} onPress={signing ? () => nav.reset('login') : onRetry} disabled={social.status === 'connecting'} style={{ padding: z(7) }}><Txt s={12} w="700" c={C.greenDeep}>{signing ? 'Đăng nhập' : 'Thử lại'}</Txt></Press>
  </View>;
}

export function RegisteredMessages() {
  const nav=useNav(), store=useStore(), social=store.social||{status:'needs-login'};
  const api=useRef(social);api.current=social;
  const active=useForeground();
  const [query,setQuery]=useState(''),[results,setResults]=useState([]),[friends,setFriends]=useState([]),[incoming,setIncoming]=useState([]),[outgoing,setOutgoing]=useState([]),[threads,setThreads]=useState([]);
  const [loading,setLoading]=useState(false),[working,setWorking]=useState(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  const reload=()=>setRefresh(n=>n+1);
  useEffect(()=>{
    if(!active||social.status!=='ready')return;
    let live=true,timer;const controller=new AbortController();
    const poll=async()=>{
      try{
        const [data,chats]=await Promise.all([api.current.listFriends({signal:controller.signal}),api.current.listThreads({signal:controller.signal})]);
        if(live){setFriends(data.friends||[]);setIncoming(data.incoming||[]);setOutgoing(data.outgoing||[]);setThreads(chats.threads||[]);setError('');}
      }catch(e){if(live&&!isCancelled(e))setError(cleanError(e));}
      finally{if(live)timer=setTimeout(poll,6000);}
    };
    poll();return()=>{live=false;clearTimeout(timer);controller.abort();};
  },[active,social.status,social.scopeKey,refresh]);
  useEffect(()=>{
    if(!active||social.status!=='ready'){setResults([]);return;}
    let live=true;const controller=new AbortController();
    if(!query.trim()){setResults([]);setLoading(false);return;}
    setLoading(true);
    const timer=setTimeout(async()=>{
      try{
        const data=await api.current.searchUsers(query.trim(),{limit:30,signal:controller.signal});
        if(live)setResults((data.users||[]).filter(p=>p.id!==social.accountId));
      }catch(e){if(live&&!isCancelled(e))setError(cleanError(e));}
      finally{if(live)setLoading(false);}
    },300);
    return()=>{live=false;clearTimeout(timer);controller.abort();};
  },[query,active,social.status,social.scopeKey,refresh]);
  const act=async(id,action)=>{
    if(working)return;setWorking(id);setError('');
    try{await api.current.friendAction(id,action);reload();}
    catch(e){setError(cleanError(e));}
    finally{setWorking(null);}
  };
  const open=peer=>nav.go('chat',{channel:'online',recipientId:peer.id,name:peer.name,avatar:peer.avatar});
  const accepted=new Set(friends.map(p=>p.id));
  const requestIds=new Set([...incoming,...outgoing].map(p=>p.id));
  const searchable=results.filter(p=>!accepted.has(p.id)&&!requestIds.has(p.id));
  const filteredFriends=friends.filter(p=>matchName(p.name,query));
  const friendThreads=threads.filter(t=>accepted.has(t.peer.id));
  const threadByPeer=new Map(friendThreads.map(t=>[t.peer.id,t]));
  const row=(p,action,label,disabled=false)=> <View key={p.id} style={{flexDirection:'row',alignItems:'center',paddingHorizontal:z(18),paddingVertical:z(10),gap:z(8)}}>
    <View style={{position:'relative'}}><Img name={avatarFor(p)} style={st.avatar}/>{p.online&&<View accessibilityLabel="Đang hoạt động" style={{position:'absolute',right:0,bottom:0,width:z(13),height:z(13),borderRadius:z(7),backgroundColor:'#20b65a',borderWidth:2,borderColor:'#fff'}}/>}</View>
    <View style={{flex:1}}><Txt s={14} w="600">{p.name}</Txt><Txt s={11} c="#718174">{p.online?'Đang hoạt động':'Ngoại tuyến'}</Txt></View>
    <Press label={label+' '+p.name} disabled={!!working||disabled} onPress={()=>act(p.id,action)} style={{backgroundColor:'#e5f2df',paddingHorizontal:z(12),paddingVertical:z(9),borderRadius:z(12)}}><Txt s={12} w="700" c={C.greenDeep}>{working===p.id?'…':label}</Txt></Press>
  </View>;
  return <Screen nav={false}>
    <WhiteHeader title="Bạn bè" size={28}/>
    <View style={st.search}><Icon name="search-outline" size={20} color={C.green}/><TextInput accessibilityLabel="Tìm người dùng theo tên" value={query} onChangeText={setQuery} placeholder="Tìm người dùng theo tên…" placeholderTextColor="#879787" style={st.searchInput} autoCapitalize="none"/>{!!query&&<Press label="Xóa tìm kiếm" onPress={()=>setQuery('')}><Icon name="close-circle" size={20} color="#7c8d7c"/></Press>}</View>
    <ConnectionNotice social={social} onRetry={reload}/>
    {!!error&&<Txt s={12} c="#b02b36" style={{marginHorizontal:z(18),marginVertical:z(9)}}>{error}</Txt>}
    <ScrollView style={{flex:1,minHeight:0}} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:z(40)}}>
      {incoming.length>0&&<><View style={st.sectionHead}><Txt s={16} w="700">Lời mời kết bạn ({incoming.length})</Txt></View>{incoming.map(p=><View key={p.id}>{row(p,'accept','Đồng ý')}<Press label={'Từ chối '+p.name} onPress={()=>act(p.id,'decline')} disabled={!!working} style={{alignSelf:'flex-end',marginRight:z(20),marginBottom:z(8)}}><Txt s={12} c="#9b3d30">Từ chối</Txt></Press></View>)}</>}
      {outgoing.length>0&&<><View style={st.sectionHead}><Txt s={16} w="700">Đang chờ đồng ý</Txt></View>{outgoing.map(p=>row(p,'cancel','Hủy lời mời'))}</>}
      <View style={st.sectionHead}><Txt s={16} w="700">Bạn bè ({friends.length})</Txt><Press label="Làm mới" onPress={reload}><Icon name="refresh" size={20} color={C.green}/></Press></View>
      {filteredFriends.map(p=><PeerRow key={p.id} peer={p} preview={threadByPeer.get(p.id)?messagePreview(threadByPeer.get(p.id).lastMessage):'Nhấn để trò chuyện'} unread={threadByPeer.get(p.id)?.unreadCount||0} onPress={()=>open(p)}/>)}
      {filteredFriends.length===0&&<Txt s={12} c="#7b8b7b" style={st.empty}>Chưa có bạn bè phù hợp. Tìm tên để gửi lời mời kết bạn.</Txt>}
      {!!query.trim()&&<><View style={st.sectionHead}><Txt s={16} w="700">Kết quả tìm kiếm</Txt>{loading&&<ActivityIndicator size="small" color={C.green}/>}</View>{searchable.map(p=>p.friendStatus==='received'?row(p,'accept','Đồng ý'):p.friendStatus==='sent'?row(p,'cancel','Hủy lời mời'):row(p,'send','Kết bạn'))}{!loading&&searchable.length===0&&<Txt s={12} c="#7b8b7b" style={st.empty}>Không có kết quả mới.</Txt>}</>}
    </ScrollView>
  </Screen>;
}

function PeerRow({peer,preview,unread=0,onPress}) {
  return <Press label={`Nhắn tin với ${peer.name}`} onPress={onPress} style={st.peer}>
    <View style={{position:'relative'}}><Img name={avatarFor(peer)} style={st.avatar}/>{peer.online&&<View accessibilityLabel="Đang hoạt động" style={{position:'absolute',right:0,bottom:0,width:z(13),height:z(13),borderRadius:z(7),backgroundColor:'#20b65a',borderWidth:2,borderColor:'#fff'}}/>}</View>
    <View style={{flex:1,marginLeft:z(13)}}><Txt s={15} w="600">{peer.name}</Txt><Txt s={12} c="#778776" style={{marginTop:z(6)}}>{peer.online?'Đang hoạt động · ':''}{preview}</Txt></View>
    {unread>0?<View style={st.unread}><Txt s={11} w="700" c="#fff">{unread>99?'99+':unread}</Txt></View>:<Icon name="chevron-forward" size={18} color="#879787"/>}
  </Press>;
}

export function RegisteredChat() {
  const nav = useNav(); const store = useStore(); const social = store.social || { status: 'needs-login' };
  const api = useRef(social); api.current = social;
  const storeRef = useRef(store); storeRef.current = store;
  const peerId = nav.route.params?.recipientId;
  const scope = social.scopeKey || ''; const localAccount = store.account?.id;
  const cached = scope ? store.socialChats?.[scope]?.[peerId] : null;
  const [peer, setPeer] = useState(cached?.peer || { id: peerId, name: nav.route.params?.name || 'Bạn bè', avatar: nav.route.params?.avatar });
  const [messages, setMessages] = useState(Array.isArray(cached?.messages) ? cached.messages : []);
  const [outbox, setOutbox] = useState(Array.isArray(cached?.outbox) ? cached.outbox.map(message => ({ ...message, status: 'failed', error: 'Tin nhắn chưa gửi xong. Bấm thử lại.' })) : []);
  const [draft, setDraft] = useState(cached?.draft || '');
  const draftRef = useRef(draft); draftRef.current = draft;
  const [error, setError] = useState(''); const [cacheError, setCacheError] = useState('');
  const [refresh, setRefresh] = useState(0); const [loading, setLoading] = useState(false); const [older, setOlder] = useState(false); const [loadingOlder, setLoadingOlder] = useState(false);
  const [peerReadSeq, setPeerReadSeq] = useState(Number(cached?.peerReadSeq) || 0); const [newMessages, setNewMessages] = useState(false);
  const [imagePreview, setImagePreview] = useState(null); const [picking, setPicking] = useState(false);
  const active = useForeground();
  const alive = useRef(true), requests = useRef(new Set()), sending = useRef(new Set()), transcript = useRef(null), atBottom = useRef(true);
  const contentHeight = useRef(0), scrollY = useRef(0), prependHeight = useRef(null), readSent = useRef(0);
  const pollCursor = useRef(createMessageCursor());
  const messagesRef = useRef(messages); messagesRef.current = messages;
  const snapshot = useRef(null); snapshot.current = { peer, messages: messages.slice(-200), outbox: outbox.slice(-20), draft, peerReadSeq };
  const persistSnapshot = value => {
    if (!scope || !peerId || storeRef.current.account?.id !== localAccount || storeRef.current.social?.scopeKey !== scope) return Promise.resolve();
    return storeRef.current.update(state => ({ socialChats: { ...(state.socialChats || {}), [scope]: { ...(state.socialChats?.[scope] || {}), [peerId]: value } } })).then(result => {
      if (alive.current) setCacheError(result?.ok === false ? 'Chưa lưu được bản nháp trên thiết bị. Giữ màn hình này mở và thử lại.' : '');
    }).catch(() => { if (alive.current) setCacheError('Chưa lưu được bản nháp trên thiết bị.'); });
  };
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; for (const controller of requests.current) controller.abort(); void persistSnapshot(snapshot.current); };
  }, []);
  useEffect(() => { const timer = setTimeout(() => { void persistSnapshot(snapshot.current); }, 200); return () => clearTimeout(timer); }, [messages, outbox, draft, peer, peerReadSeq]);
  const withRequest = async callback => {
    const controller = new AbortController(); requests.current.add(controller);
    try { return await callback(controller.signal); }
    finally { requests.current.delete(controller); }
  };
  const markSeen = async throughSeq => {
    throughSeq = readableSequence(pollCursor.current, throughSeq);
    if (!throughSeq || throughSeq <= readSent.current || !active || !atBottom.current || api.current.status !== 'ready') return;
    const previous = readSent.current; readSent.current = throughSeq;
    try { await withRequest(signal => api.current.markRead(peerId, throughSeq, { signal })); }
    catch { if (readSent.current === throughSeq) readSent.current = previous; }
  };
  const applyPage = (response, { initial = false, throughSeq = 0 } = {}) => {
    if (!alive.current) return;
    if (response.peer) setPeer(previous => JSON.stringify(previous) === JSON.stringify(response.peer) ? previous : response.peer);
    setMessages(previous => mergeFetchedMessages(previous, response, initial));
    const delivered = new Set((response.messages || []).filter(message => message.senderId === api.current.accountId).map(message => message.clientId));
    setOutbox(previous => previous.some(message => delivered.has(message.clientId)) ? previous.filter(message => !delivered.has(message.clientId)) : previous);
    setPeerReadSeq(Number(response.peerReadSeq) || 0);
    if (initial) setOlder(!!response.hasMore);
    const known = new Set(messagesRef.current.map(message => message.id));
    if (!atBottom.current && (response.messages || []).some(message => message.senderId !== api.current.accountId && !known.has(message.id))) setNewMessages(true);
    void markSeen(throughSeq);
  };
  useEffect(() => {
    if (!active || social.status !== 'ready' || !peerId || peerId === social.accountId) return undefined;
    const controller = new AbortController(); requests.current.add(controller); let running = true, timer;
    const cursor = createMessageCursor(); pollCursor.current = cursor;
    const poll = async () => {
      if (!cursor.initialized) setLoading(true);
      try {
        await pollMessagePages({ cursor,
          request: bounds => api.current.listMessages(peerId, { ...bounds, limit: 50, signal: controller.signal }),
          onPage: applyPage,
          isActive: () => running && alive.current && !controller.signal.aborted,
        });
        if (running) setError('');
      } catch (cause) { if (running && !isCancelled(cause)) setError(cleanError(cause)); }
      finally { if (running) { setLoading(false); timer = setTimeout(poll, 2000); } }
    };
    poll();
    return () => { running = false; clearTimeout(timer); controller.abort(); requests.current.delete(controller); };
  }, [active, social.status, scope, peerId, refresh]);
  const reconnect = async () => { try { await api.current.refresh?.(); if (alive.current) setRefresh(value => value + 1); } catch (cause) { if (alive.current) setError(cleanError(cause)); } };
  const loadOlder = async () => {
    if (loadingOlder || !older || !messages[0]?.seq || api.current.status !== 'ready') return;
    const historyCursor = pollCursor.current;
    setLoadingOlder(true);
    try {
      const response = await withRequest(signal => api.current.listMessages(peerId, { before: messages[0].seq, limit: 50, signal }));
      if (!alive.current || historyCursor !== pollCursor.current) return;
      prependHeight.current = contentHeight.current;
      setMessages(previous => mergeChatMessages(previous, response.messages)); setOlder(!!response.hasMore); setError('');
    } catch (cause) { if (alive.current && !isCancelled(cause)) setError(cleanError(cause)); }
    finally { if (alive.current) setLoadingOlder(false); }
  };
  const updatePending = (clientId, patch) => setOutbox(previous => previous.map(message => message.clientId === clientId ? { ...message, ...patch } : message));
  const deliver = async pending => {
    if (sending.current.has(pending.clientId) || api.current.status !== 'ready' || !active) return;
    sending.current.add(pending.clientId); updatePending(pending.clientId, { status: 'sending', error: '' });
    try {
      await withRequest(async signal => {
        let mediaId = pending.mediaId;
        if (pending.upload && !mediaId) {
          const uploaded = await api.current.uploadMedia({ ...pending.upload, clientId: pending.clientId }, { signal });
          if (!alive.current || signal.aborted) return;
          mediaId = uploaded.media.id; updatePending(pending.clientId, { mediaId, media: uploaded.media });
        }
        const payload = { clientId: pending.clientId, type: pending.type, ...(pending.text ? { text: pending.text } : {}), ...(mediaId ? { mediaId } : {}), ...(pending.post ? { post: pending.post } : {}) };
        const response = await api.current.sendMessage(peerId, payload, { signal });
        if (!alive.current || signal.aborted) return;
        setMessages(previous => mergeChatMessages(previous, [response.message]));
        setOutbox(previous => previous.filter(message => message.clientId !== pending.clientId)); setError('');
      });
    } catch (cause) { if (alive.current) updatePending(pending.clientId, { status: 'failed', ...(cause?.code === 'NOT_FOUND' && pending.upload ? { mediaId: null, media: null } : {}), error: isCancelled(cause) ? 'Tin nhắn chưa gửi xong. Bấm thử lại.' : cleanError(cause) }); }
    finally { sending.current.delete(pending.clientId); }
  };
  const enqueue = (type, data) => {
    if (api.current.status !== 'ready' || !active || outbox.length >= 20) { setError(outbox.length >= 20 ? 'Bạn có nhiều tin chưa gửi. Hãy thử gửi lại các tin đó trước.' : 'Kết nối lại để gửi tin nhắn.'); return false; }
    const pending = { clientId: localId(), type, ...data, createdAt: new Date().toISOString(), senderId: api.current.accountId, recipientId: peerId, status: 'sending' };
    atBottom.current = true; setOutbox(previous => [...previous, pending]); void deliver(pending); return true;
  };
  const changeDraft = value => { draftRef.current = value; setDraft(value); };
  const sendText = () => { if (draftRef.current.trim() && enqueue('text', { text: draftRef.current.trim() })) changeDraft(''); };
  const attach = async source => {
    if (picking || api.current.status !== 'ready') return;
    setPicking(true); setError(''); Keyboard.dismiss();
    try {
      const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { if (alive.current) setError('Cho phép truy cập camera hoặc ảnh trong Cài đặt để gửi ảnh.'); return; }
      const options = { mediaTypes: ['images'], quality: 0.8, selectionLimit: 1 };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.[0]?.uri || !alive.current) return;
      const uri = await persistMedia(result.assets[0].uri);
      if (alive.current) enqueue('image', { upload: { uri, kind: 'image', mimeType: result.assets[0].mimeType } });
    } catch { if (alive.current) setError('Không thêm được ảnh. Bạn có thể chọn lại ảnh và thử gửi.'); }
    finally { if (alive.current) setPicking(false); }
  };
  const [voiceOpen, setVoiceOpen] = useState(false);
  const displayed = [...messages, ...outbox.map(message => ({ ...message, id: message.clientId }))];
  const jumpToEnd = () => { atBottom.current = true; setNewMessages(false); transcript.current?.scrollToEnd({ animated: true }); void markSeen(messagesRef.current.at(-1)?.seq); };
  const onScroll = event => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    scrollY.current = contentOffset.y; atBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 60;
    if (atBottom.current) { setNewMessages(false); void markSeen(messagesRef.current.at(-1)?.seq); }
  };
  const onContentSize = (_width, height) => {
    if (prependHeight.current != null) { transcript.current?.scrollTo({ y: scrollY.current + Math.max(0, height - prependHeight.current), animated: false }); prependHeight.current = null; }
    else if (atBottom.current) transcript.current?.scrollToEnd({ animated: false });
    contentHeight.current = height;
  };
  if (!peerId || peerId === social.accountId) return <Screen nav={false}><WhiteHeader title="Tin nhắn" /><Txt s={14} center style={st.empty}>Chọn một tài khoản khác trong danh sách Bạn bè.</Txt><Btn title="Mở bạn bè" onPress={() => nav.replace('messages')} style={{ margin: z(24) }} /></Screen>;
  return <Screen nav={false}>
    <ChatKeyboardFrame>
      <View style={st.chatHeader}><Press label="Quay lại" onPress={nav.back} style={{ padding: z(8) }}><Icon name="chevron-back" size={24} /></Press><Img name={avatarFor(peer)} style={{ width: z(42), height: z(42), borderRadius: z(21) }} /><View style={{ flex: 1, marginLeft: z(12) }}><Txt s={16} w="700" numberOfLines={1}>{peer.name}</Txt><Txt s={11} c="#7d8a7a" style={{ marginTop: z(3) }}>Tin nhắn riêng</Txt></View><Press label="Tải lại hội thoại" onPress={reconnect} style={{ padding: z(10) }}><Icon name="refresh" size={20} color={C.greenDeep} /></Press></View>
      <ConnectionNotice social={social} onRetry={reconnect} />
      {!!(error || cacheError) && <View style={st.notice}><Txt s={12} c="#9b3d30" accessibilityRole="alert" style={{ flex: 1 }}>{error || cacheError}</Txt></View>}
      <ScrollView ref={transcript} testID="friend-chat-transcript" style={{ flex: 1, minHeight: 0 }} onScroll={onScroll} scrollEventThrottle={100} onContentSizeChange={onContentSize} onLayout={() => { if (atBottom.current) transcript.current?.scrollToEnd({ animated: false }); }} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} contentContainerStyle={{ paddingHorizontal: z(16), paddingBottom: z(14) }}>
        {older && <Press label="Xem tin nhắn cũ hơn" onPress={loadOlder} disabled={loadingOlder} style={{ padding: z(16), alignSelf: 'center' }}>{loadingOlder ? <ActivityIndicator color={C.green} /> : <Txt s={12} w="600" c={C.greenDeep}>Xem tin nhắn cũ hơn</Txt>}</Press>}
        {loading && messages.length === 0 && <ActivityIndicator color={C.green} style={{ marginTop: z(30) }} />}
        {!loading && displayed.length === 0 && <View style={st.welcome}><Img name={avatarFor(peer)} style={{ width: z(80), height: z(80), borderRadius: z(40) }} /><Txt s={17} w="700" style={{ marginTop: z(14) }}>{peer.name}</Txt><Txt s={12} c="#7b8b7a" style={{ marginTop: z(8) }}>Gửi lời chào đầu tiên 🌱</Txt></View>}
        {displayed.map((message, index) => {
          const mine = message.senderId === social.accountId;
          const pending = !!message.status;
          const status = pending ? message.status === 'failed' ? 'Chưa xác nhận' : 'Đang gửi…' : mine ? message.seq <= peerReadSeq || message.readAt ? 'Đã đọc' : 'Đã gửi' : '';
          const date = new Date(message.createdAt).toLocaleDateString('vi-VN');
          const showDate = index === 0 || date !== new Date(displayed[index - 1].createdAt).toLocaleDateString('vi-VN');
          return <View key={message.id}>
          {showDate && <Txt s={10} center c="#8a9686" style={{ marginTop: z(20), marginBottom: z(4) }}>{date}</Txt>}
          <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: z(12) }}>
            <View style={{ maxWidth: '86%' }}>
              {message.type === 'text' ? <View style={[st.bubble, mine ? st.myBubble : st.theirBubble]}><Txt s={14} selectable c={mine ? '#fff' : C.black} style={{ lineHeight: z(20) }}>{message.text}</Txt></View>
                : message.type === 'post' ? <View style={[st.bubble, st.theirBubble]}><Txt s={13} w="700">{message.post?.title || 'Bài viết'}</Txt><Txt s={13} style={{ marginTop: z(7), lineHeight: z(19) }}>{message.post?.text}</Txt></View>
                : <ChatMedia key={`${scope}:${message.id}`} message={message} api={social} onImage={setImagePreview} />}
            </View>
            <Txt s={9} c="#879585" style={{ marginHorizontal: z(5), marginTop: z(4) }}>{timeLabel(message.createdAt)}{status ? ` · ${status}` : ''}</Txt>
            {message.status === 'failed' && <View style={{ alignItems: 'flex-end', maxWidth: '85%', marginTop: z(5) }}><Txt s={11} c="#9b3d30">{message.error}</Txt><View style={{ flexDirection: 'row' }}><Press label={`Bỏ bản chờ ${message.clientId}`} onPress={() => setOutbox(previous => previous.filter(row => row.clientId !== message.clientId))} style={{ padding: z(9) }}><Txt s={12} c="#788675">Bỏ bản chờ</Txt></Press><Press label={`Thử lại tin nhắn ${message.clientId}`} onPress={() => deliver(message)} disabled={social.status !== 'ready'} style={{ padding: z(9) }}><Txt s={12} w="700" c={C.greenDeep}>Thử lại</Txt></Press></View></View>}
          </View></View>;
        })}
      </ScrollView>
      {newMessages && <Press label="Xem tin nhắn mới" onPress={jumpToEnd} style={{ alignSelf: 'center', backgroundColor: '#e1f1da', paddingHorizontal: z(17), paddingVertical: z(7), borderRadius: z(18) }}><Txt s={12} c={C.greenDeep}>Tin nhắn mới ↓</Txt></Press>}
      <View testID="friend-chat-composer" style={st.composer}>
        <Press label="Chụp ảnh gửi trong hội thoại" onPress={() => attach('camera')} disabled={picking || social.status !== 'ready'} style={st.round}>{picking ? <ActivityIndicator color="#fff" /> : <Icon name="camera" size={21} color="#fff" />}</Press>
        <ChatComposerInput accessibilityLabel="Tin nhắn" value={draft} onChangeText={changeDraft} maxLength={4000} placeholder="Nhắn tin…" placeholderTextColor="#889787" style={st.composerInput} onFocus={() => { atBottom.current = true; transcript.current?.scrollToEnd({ animated: true }); }} />
        {draft.trim() ? <Press label="Gửi tin nhắn" onPress={sendText} disabled={social.status !== 'ready'} style={st.composerAction}><Icon name="send" size={24} color={C.green} /></Press> : <>
          <Press label="Chọn ảnh gửi trong hội thoại" onPress={() => attach('gallery')} disabled={picking || social.status !== 'ready'} style={st.composerAction}><Icon name="images-outline" size={22} color={C.greenDeep} /></Press>
          <Press label="Ghi tin nhắn thoại" onPress={() => { Keyboard.dismiss(); setVoiceOpen(true); }} disabled={picking || social.status !== 'ready'} style={st.composerAction}><Icon name="mic-outline" size={23} color={C.greenDeep} /></Press>
        </>}
      </View>
    </ChatKeyboardFrame>
    {voiceOpen && <VoiceComposer onClose={() => setVoiceOpen(false)} onSend={recording => { if (enqueue('audio', { upload: { ...recording, kind: 'audio' } })) setVoiceOpen(false); }} />}
    <Overlay visible={!!imagePreview} onClose={() => setImagePreview(null)}><View style={{ width: '100%', maxHeight: '88%', alignItems: 'center' }}><Img name={imagePreview} mode="contain" style={{ width: '100%', height: z(430), maxHeight: '85%' }} /><Btn title="Đóng ảnh" onPress={() => setImagePreview(null)} h={42} s={14} style={{ marginTop: z(12), width: '70%' }} /></View></Overlay>
  </Screen>;
}

function ChatMedia({ message, api, onImage }) {
  const local = message.upload?.uri;
  const [uri, setUri] = useState(local || null); const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [attempt, setAttempt] = useState(0);
  const isImage = message.type === 'image';
  useEffect(() => {
    if (local || !message.media?.id || (message.type === 'audio' && attempt === 0)) return undefined;
    const controller = new AbortController(); let active = true; setLoading(true); setError('');
    api.loadMedia(message.media.id, { signal: controller.signal }).then(value => { if (active) setUri(value); }).catch(cause => { if (active && !isCancelled(cause)) setError(cleanError(cause)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [message.media?.id, local, attempt, api.scopeKey]);
  if (uri) return isImage ? <Press label="Mở ảnh trong tin nhắn" onPress={() => onImage(uri)}><Img name={uri} style={{ width: z(220), height: z(220), borderRadius: z(16) }} /></Press> : <ChatAudio uri={uri} duration={message.media?.duration || message.upload?.duration} />;
  return <View style={st.media}><Icon name={isImage ? 'image-outline' : 'mic-outline'} size={30} color={C.green} />{loading ? <ActivityIndicator color={C.green} style={{ marginTop: z(10) }} /> : <Press label={isImage ? 'Tải lại ảnh tin nhắn' : 'Tải tin nhắn thoại'} onPress={() => setAttempt(value => value + 1)} disabled={!message.media?.id} style={{ padding: z(12) }}><Txt s={12} w="600" c={C.greenDeep}>{isImage ? 'Tải ảnh' : `Nghe bản ghi ${chatDuration(message.media?.duration)}`}</Txt></Press>}{!!error && <Txt s={11} c="#9b3d30">{error}</Txt>}</View>;
}

function VoiceComposer({ onClose, onSend }) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, directory: 'document' });
  const recording = useAudioRecorderState(recorder, 250);
  const [draft, setDraft] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const alive = useRef(true), stopping = useRef(false);
  const stop = async () => {
    if (stopping.current) return; stopping.current = true; setBusy(true);
    try {
      const duration = Math.min(120, Math.round(recording.durationMillis / 1000));
      await recorder.stop(); await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri || !duration) throw new Error('short');
      const uri = await persistMedia(recorder.uri);
      if (alive.current) setDraft({ uri, duration });
    } catch { if (alive.current) setError('Bản ghi quá ngắn hoặc chưa lưu được. Hãy ghi âm lại.'); }
    finally { stopping.current = false; if (alive.current) setBusy(false); }
  };
  useEffect(() => { if (recording.isRecording && recording.durationMillis >= 120000) void stop(); }, [recording.durationMillis, recording.isRecording]);
  useEffect(() => {
    alive.current = true;
    const sub = AppState.addEventListener('change', next => { if (next === 'background' || (next !== 'active' && recorder.isRecording)) onClose(); });
    return () => { alive.current = false; sub.remove(); if (recorder.isRecording) recorder.stop().catch(() => {}); setAudioModeAsync({ allowsRecording: false }).catch(() => {}); };
  }, [recorder]);
  const start = async () => {
    if (busy) return; setBusy(true); setError('');
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) { if (alive.current) setError('Cho phép micro trong Cài đặt để ghi tin nhắn thoại.'); return; }
      if (!alive.current) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false });
      if (!alive.current) { await setAudioModeAsync({ allowsRecording: false }); return; }
      await recorder.prepareToRecordAsync(); if (!alive.current) return;
      recorder.record(); setDraft(null);
    } catch { if (alive.current) setError('Không bắt đầu được bản ghi. Hãy kiểm tra quyền micro.'); }
    finally { if (alive.current) setBusy(false); }
  };
  return <Overlay visible onClose={onClose}><View style={st.voiceSheet}><Txt s={20} w="700">Tin nhắn thoại</Txt><Txt s={12} c="#7b8b78" style={{ marginTop: z(10) }}>Ghi tối đa 2 phút, nghe lại rồi gửi.</Txt><View style={{ alignItems: 'center', paddingVertical: z(24) }}><Icon name={recording.isRecording ? 'radio-button-on' : 'mic-outline'} size={44} color={recording.isRecording ? '#c73d44' : C.green} /><Txt s={25} w="600" style={{ marginTop: z(10) }}>{chatDuration(recording.durationMillis / 1000)}</Txt></View>{draft && <ChatAudio uri={draft.uri} duration={draft.duration} />}{!!error && <Txt s={12} c="#9b3d30" accessibilityRole="alert" style={{ marginTop: z(12) }}>{error}</Txt>}<Btn title={busy ? 'Đang xử lý…' : recording.isRecording ? 'Dừng ghi âm' : draft ? 'Ghi âm lại' : 'Bắt đầu ghi âm'} onPress={recording.isRecording ? stop : start} disabled={busy} h={46} s={14} style={{ marginTop: z(18) }} />{draft && !recording.isRecording && <Btn title="Gửi tin nhắn thoại" onPress={() => onSend(draft)} disabled={busy} h={44} s={14} style={{ marginTop: z(10) }} />}<Press label="Hủy bản ghi" onPress={onClose} style={{ alignSelf: 'center', padding: z(14) }}><Txt s={14}>Hủy</Txt></Press></View></Overlay>;
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: z(9), marginHorizontal: z(18), marginBottom: z(8), borderRadius: z(24), backgroundColor: '#eff5eb', paddingHorizontal: z(15), minHeight: z(48) },
  searchInput: { flex: 1, minHeight: z(46), fontSize: z(14), color: C.black },
  notice: { flexDirection: 'row', alignItems: 'center', gap: z(9), paddingHorizontal: z(16), paddingVertical: z(9), backgroundColor: '#f6f4e8' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: z(23), marginTop: z(20), marginBottom: z(4) },
  peer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(22), paddingVertical: z(13), minHeight: z(83) },
  avatar: { width: z(55), height: z(55), borderRadius: z(28) },
  unread: { minWidth: z(22), height: z(22), borderRadius: z(12), paddingHorizontal: z(5), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  empty: { paddingHorizontal: z(24), paddingVertical: z(15), lineHeight: z(19) },
  legacy: { flexDirection: 'row', alignItems: 'center', gap: z(10), marginHorizontal: z(22), marginTop: z(24), paddingVertical: z(16), borderTopWidth: 1, borderTopColor: '#e6ede3' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', minHeight: z(65), paddingHorizontal: z(7), borderBottomWidth: 1, borderBottomColor: '#e9eee5' },
  welcome: { alignItems: 'center', paddingVertical: z(32) },
  bubble: { paddingHorizontal: z(14), paddingVertical: z(11), borderRadius: z(17), minWidth: z(40) },
  myBubble: { backgroundColor: C.green }, theirBubble: { backgroundColor: '#edf3e8' },
  composer: { flexDirection: 'row', alignItems: 'center', minHeight: z(56), marginHorizontal: z(10), marginTop: z(5), marginBottom: z(7), paddingVertical: z(5), paddingHorizontal: z(7), borderRadius: z(18), backgroundColor: '#f0f4ed', flexShrink: 0 },
  composerInput: { flex: 1, minHeight: z(42), maxHeight: z(108), paddingVertical: z(10), paddingHorizontal: z(9), fontSize: z(14), color: C.black, textAlignVertical: 'center' },
  composerAction: { minWidth: z(35), minHeight: z(42), alignItems: 'center', justifyContent: 'center' },
  round: { width: z(38), height: z(38), borderRadius: z(20), backgroundColor: C.greenDeep, alignItems: 'center', justifyContent: 'center' },
  media: { width: z(220), minHeight: z(100), backgroundColor: '#edf3e8', borderRadius: z(16), padding: z(15), alignItems: 'center', justifyContent: 'center' },
  voiceSheet: { width: '100%', maxWidth: z(340), maxHeight: '90%', borderRadius: z(22), backgroundColor: C.white, padding: z(22) },
});
