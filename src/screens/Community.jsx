import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, Share, StyleSheet, TextInput, View } from '../primitives';
import { LinearGradient } from '../primitives';
import * as ImagePicker from 'expo-image-picker';
import { C, z, shadow } from '../theme';
import { Btn, CloseX, Icon, Img, Overlay, Press, Screen, Scroll, Txt } from '../ui';
import { useNav, useStore } from '../nav';
import { normalizeText } from '../services/recycleKnowledge';
import { persistMedia } from '../services/media';
import { CommunityImage } from '../components/CommunityImage';

const PRIVACY = [
  ['earth', 'Công khai', 'public', 'Lưu lựa chọn công khai cho bài viết.'],
  ['people', 'Bạn bè', 'friends', 'Chỉ bạn xem cho đến khi kết bạn được xác minh.'],
  ['lock-closed', 'Chỉ mình tôi', 'private', 'Giữ bài viết trong mục cá nhân.'],
];
const FEELINGS = [['😊', 'Hạnh phúc'], ['😲', 'Bất ngờ'], ['🤭', 'Vui vẻ'], ['🥰', 'Yêu thương'], ['😋', 'Đáng yêu'], ['😟', 'Lo lắng'], ['😌', 'Chill'], ['😎', 'Ngầu']];
const PLACES = ['Đà Nẵng', 'Bãi biển Mỹ Khê', 'Cầu Rồng', 'Hải Châu, Đà Nẵng'];
const uid = prefix => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
const privacyOf = post => typeof post?.privacy === 'number' ? PRIVACY[post.privacy]?.[2] || 'public' : post?.privacy || 'public';
const privacyInfo = value => PRIVACY.find(item => item[2] === value) || PRIVACY[0];
const when = post => post.createdAt ? new Date(post.createdAt).toLocaleString('vi-VN') : post.time || 'Vừa xong';

export function Community() {
  const nav = useNav();
  const store = useStore();
  const social = store.social;
  const myId = social.accountId || '__guest__';
  const [serverPosts, setServerPosts] = useState([]);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const version = useRef(0);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(nav.route.params?.tab || 'all');
  const [commentPost, setCommentPost] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [editingComment, setEditingComment] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [menu, setMenu] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [image, setImage] = useState(null);
  const [notice, setNotice] = useState('');
  const commentBusy = useRef(false);
  const ownPost = post => post?.ownerId === myId;
  const loadPosts = useCallback(async ({ append = false, silent = false } = {}) => {
    if (social.status !== 'ready') return;
    const turn = ++version.current;
    if (!silent) setLoading(true);
    try {
      const payload = await social.listPosts({ ...(append && nextCursor ? { before: nextCursor } : {}), limit: 40 });
      if (turn !== version.current) return;
      setServerPosts(old => append ? [...old.filter(p => !payload.posts.some(n => n.id === p.id)), ...payload.posts] : payload.posts);
      setHasMore(!!payload.hasMore); setNextCursor(payload.nextCursor); setNotice('');
    } catch (error) { if (turn === version.current && !silent) setNotice(error.message || 'Không tải được bài viết chung.'); }
    finally { if (turn === version.current) setLoading(false); }
  }, [social.status, social.scopeKey, nextCursor, social.listPosts]);
  const loadRef = useRef(loadPosts);
  loadRef.current = loadPosts;
  useEffect(() => {
    version.current++; setServerPosts([]); setComments([]); setNextCursor(null);
    if (social.status !== 'ready') return;
    void loadRef.current();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void loadRef.current({ silent: true }); }, 12000);
    return () => { version.current++; clearInterval(timer); };
  }, [social.scopeKey, social.status]);
  const all = social.status === 'ready' ? serverPosts : [];
  const posts = all.filter(post => !(store.hiddenPosts || []).includes(post.id))
    .filter(post => tab !== 'saved' || (store.savedPosts || []).includes(post.id))
    .filter(post => tab !== 'mine' || ownPost(post))
    .filter(post => privacyOf(post) !== 'private' || ownPost(post))
    .filter(post => normalizeText((post.text || '') + ' ' + (post.name || '')).includes(normalizeText(q)));
  const toggleSave = id => store.update(s => ({ savedPosts: (s.savedPosts || []).includes(id) ? s.savedPosts.filter(item => item !== id) : [...(s.savedPosts || []), id] }));
  const loadComments = async postId => {
    if (social.status !== 'ready') return;
    try {
      const response = await social.listComments(postId);
      setComments(response.comments);
      setServerPosts(old => old.map(p => p.id === postId ? { ...p, commentCount: response.comments.length } : p));
    } catch (error) { setNotice(error.message || 'Không tải được bình luận.'); }
  };
  useEffect(() => {
    if (!commentPost?.id || social.status !== 'ready') return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void loadComments(commentPost.id);
    }, 12000);
    return () => clearInterval(timer);
  }, [commentPost?.id, social.scopeKey, social.status]);
  const saveComment = async () => {
    const content = commentText.trim();
    if (!commentPost || !content || commentBusy.current || social.status !== 'ready') return;
    commentBusy.current = true;
    try {
      if (editingComment) await social.editComment(editingComment,content);
      else await social.createComment(commentPost.id,content,replyTo?{parentId:replyTo.id}:{});
      setCommentText(''); setEditingComment(null); setReplyTo(null); await loadComments(commentPost.id);
    } catch (error) { setNotice(error.message || 'Chưa lưu được bình luận.'); }
    finally { commentBusy.current = false; }
  };
  const deleteComment = async id => {
    if (!commentPost) return;
    try {
      await social.deleteComment(id);
      if (editingComment === id) { setEditingComment(null); setCommentText(''); }
      await loadComments(commentPost.id);
    } catch (error) { setNotice(error.message || 'Không xóa được bình luận.'); }
  };
  const toggleCommentLike = async comment => {
    try {const result=await social.likeComment(comment.id,!comment.isLiked);setComments(rows=>rows.map(row=>row.id===comment.id?{...row,likes:result.likes,isLiked:result.liked}:row));}
    catch(error){setNotice(error.message||'Chưa thích được bình luận.');}
  };
  const toggleLike = async post => {
    try {
      const response = await social.setLike(post.id,!post.isLiked);
      setServerPosts(old => old.map(row => row.id === post.id ? { ...row, likes: response.likes, isLiked: response.liked } : row));
    } catch (error) { setNotice(error.message || 'Không cập nhật được lượt thích.'); }
  };
  const deletePost = async post => {
    try {
      await social.deletePost(post.id);
      setServerPosts(old => old.filter(item => item.id !== post.id));
      setConfirmDelete(null); setMenu(null);
    } catch (error) { setNotice(error.message || 'Không thể xóa bài viết.'); }
  };
  const shareOutside = async post => {
    try { await Share.share({ title:'GreenSteps', message: (post.name || 'GreenSteps') + '\\n' + post.text + '\\n\\nChia sẻ từ GreenSteps' }); }
    catch { setNotice('Chưa mở được bảng chia sẻ trên thiết bị này.'); }
  };
  return (
    <Screen bg="#e9f5e6" topBg={C.green} light active="profile">
      <View style={st.head}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Press label="Quay lại" onPress={nav.back} style={{ padding: z(4) }}><Icon name="chevron-back" size={24} color={C.white} /></Press>
          <Txt s={28} w="700" c={C.white} style={{ flex: 1, textAlign: 'center' }}>Cộng đồng</Txt>
          <Press label="Thông báo cộng đồng" onPress={() => nav.go('communityNotifications')} style={st.headIcon}><Icon name="heart-outline" size={18} /></Press>
          <Press label="Tin nhắn" onPress={() => nav.go('messages')} style={[st.headIcon, { marginLeft: z(8) }]}><Icon name="chatbubble-ellipses-outline" size={18} /></Press>
        </View>
        <TextInput value={q} onChangeText={setQ} placeholder="Tìm bài viết hoặc người đăng..." accessibilityLabel="Tìm kiếm cộng đồng" placeholderTextColor="#6b776c" style={st.search} />
        <View style={{ flexDirection: 'row', gap: z(8), marginTop: z(14) }}>
          {[['all','Tất cả'],['mine','Bài của tôi'],['saved','Đã lưu']].map(([id,label]) => <Press key={id} label={label} onPress={() => setTab(id)} style={[st.tab, tab === id && { backgroundColor: C.white }]}><Txt s={12} w="600" c={tab === id ? C.greenDeep : C.white}>{label}</Txt></Press>)}
        </View>
      </View>
      <Scroll keyboardShouldPersistTaps="handled">
        {notice ? <Press label="Ẩn thông báo" onPress={() => setNotice('')} style={st.notice}><Txt s={12} c={C.greenDeep}>{notice}</Txt></Press> : null}
        <Press label="Tạo bài viết" onPress={() => nav.go('createPost')} style={st.composer}>
          <Img name={store.user.avatar || 'av_nonla_big'} style={{ width: z(48), height: z(48), borderRadius: z(24) }} />
          <Txt s={14} w="600" style={{ flex: 1, marginLeft: z(12) }}>Hôm nay bạn nghĩ gì?</Txt><Icon name="image-outline" size={24} />
        </Press>
        {social.status !== 'ready' && <View style={st.empty}><Txt s={14} center>Đăng nhập và kết nối máy chủ chung để xem bài viết.</Txt></View>}
        {social.status === 'ready' && loading && !serverPosts.length && <View style={st.empty}><Txt s={13} center>Đang tải bài viết…</Txt></View>}
        {social.status === 'ready' && !loading && !posts.length && <View style={st.empty}><Icon name={tab === 'saved' ? 'bookmark-outline' : 'leaf-outline'} size={42} color={C.green} /><Txt s={17} w="600" center style={{ marginTop: z(14) }}>{q ? 'Chưa có kết quả phù hợp' : tab === 'saved' ? 'Chưa có bài viết đã lưu' : 'Chưa có bài viết'}</Txt><Txt s={13} center c={C.grey} style={{ marginTop: z(8) }}>{q ? 'Thử tên hoặc từ khóa ngắn hơn.' : 'Chia sẻ một hành động xanh của bạn hôm nay.'}</Txt></View>}
        {posts.map(post => {
          const isLiked = !!post.isLiked;
          const isSaved = (store.savedPosts || []).includes(post.id);
          const isMine = ownPost(post);
          const pInfo = privacyInfo(privacyOf(post));
          return <View key={post.id} style={st.post}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Img name={post.avatar} style={{ width: z(52), height: z(52), borderRadius: z(26) }} />
              <View style={{ flex: 1, marginLeft: z(12) }}><Txt s={16} w="600">{post.name}</Txt><View style={{ flexDirection: 'row', alignItems: 'center', gap: z(5), marginTop: z(5) }}><Icon name={pInfo[0]} size={12} color={C.grey} /><Txt s={11} c={C.grey}>{when(post)}{post.editedAt ? ' · Đã sửa' : ''}</Txt></View></View>
              <Press label="Tùy chọn bài viết" onPress={() => setMenu(post)} style={{ padding: z(10) }}><Icon name="ellipsis-vertical" size={22} /></Press>
            </View>
            {post.feeling ? <Txt s={12} c="#666" style={{ marginTop: z(8) }}>{post.feeling}</Txt> : null}
            <Txt s={14} style={{ marginTop: z(12), lineHeight: z(21) }}>{post.text}</Txt>
            {(post.images || []).length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: z(6), marginTop: z(14) }}>
              {post.images.slice(0,4).map((uri,i) => <Press key={`${uri}-${i}`} label={`Xem ảnh ${i+1}`} onPress={() => setImage({ images: post.images, versions: post.imageVersions || {}, index: i })} style={{ width: post.images.length === 1 ? '100%' : '48.8%', height: post.images.length === 1 ? z(230) : z(145) }}><CommunityImage social={social} imageId={uri} version={post.imageVersions?.[uri]} style={{ width: '100%', height: '100%', borderRadius: z(10) }} />{i === 3 && post.images.length > 4 && <View style={st.more}><Txt s={24} w="700" c={C.white}>+{post.images.length-4}</Txt></View>}</Press>)}
            </View>}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: z(8), marginTop: z(17) }}>
              <Press label={isLiked ? 'Bỏ thích' : 'Thích'} onPress={() => toggleLike(post)} style={st.action}><Icon name={isLiked ? 'heart' : 'heart-outline'} size={23} color={isLiked ? C.red : '#777'} /><Txt s={12}>{post.likes || 0}</Txt></Press>
              <Press label="Bình luận" onPress={() => { setCommentPost(post); setEditingComment(null); setReplyTo(null); setCommentText(''); setComments([]); void loadComments(post.id); }} style={st.action}><Icon name="chatbubble-ellipses-outline" size={21} /><Txt s={12}>{post.commentCount || 0} Bình luận</Txt></Press>
              {privacyOf(post) !== 'private' && <Press label="Chia sẻ bài viết" onPress={() => shareOutside(post)} style={st.action}><Icon name="paper-plane-outline" size={21} /></Press>}
              <Press label={isSaved ? 'Bỏ lưu bài viết' : 'Lưu bài viết'} onPress={() => toggleSave(post.id)} style={{ padding: z(5) }}><Icon name={isSaved ? 'bookmark' : 'bookmark-outline'} size={22} color={isSaved ? C.green : C.black} /></Press>
            </View>
          </View>;
        })}
        {social.status === 'ready' && <Btn title="Làm mới bài viết" onPress={() => loadPosts()} style={{ marginHorizontal: z(18), marginTop: z(12) }} bg="#e3f2dc" color={C.greenDeep} />}
        {social.status === 'ready' && hasMore && <Btn title="Tải thêm bài viết" onPress={() => loadPosts({append:true})} style={{ margin: z(18) }} />}
      </Scroll>
      <Overlay visible={!!menu} onClose={() => setMenu(null)}><View style={st.sheet}><CloseX onPress={() => setMenu(null)} style={st.x} /><Txt s={20} w="700" style={{ marginBottom: z(18) }}>Tùy chọn bài viết</Txt>
        <Btn title={(store.savedPosts || []).includes(menu?.id) ? 'Bỏ lưu bài viết' : 'Lưu bài viết'} onPress={() => { toggleSave(menu.id); setMenu(null); }} />
        {menu && ownPost(menu) ? <><Btn title="Chỉnh sửa bài viết" onPress={() => { const post = menu; setMenu(null); nav.go('createPost', { post }); }} bg="#e8f5e9" color={C.greenDeep} style={{ marginTop: z(10) }} /><Btn title="Xóa bài viết" onPress={() => { setConfirmDelete(menu); setMenu(null); }} bg="#ffeded" color={C.red} style={{ marginTop: z(10) }} /></> : <Btn title="Ẩn bài viết này" onPress={() => { store.update(s => ({ hiddenPosts: [...new Set([...(s.hiddenPosts || []), menu.id])] })); setMenu(null); }} bg="#e8f5e9" color={C.greenDeep} style={{ marginTop: z(10) }} />}
      </View></Overlay>
      <Overlay visible={!!confirmDelete} onClose={() => setConfirmDelete(null)}><View style={st.sheet}><Txt s={20} w="700">Xóa bài viết?</Txt><Txt s={14} style={{ marginTop: z(12) }}>Bài viết và bình luận sẽ bị xóa khỏi Cộng đồng chung.</Txt><Btn title="Xóa" onPress={() => deletePost(confirmDelete)} bg={C.red} style={{ marginTop: z(20) }} /><Btn title="Giữ lại" onPress={() => setConfirmDelete(null)} bg="#edf8e8" color={C.greenDeep} style={{ marginTop: z(10) }} /></View></Overlay>
      <Overlay visible={!!commentPost} onClose={()=>{setCommentPost(null);setReplyTo(null);setEditingComment(null);}}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{width:'100%',maxHeight:'92%'}}>
          <View style={[st.sheet,{width:'100%',maxHeight:'100%',paddingHorizontal:z(14)}]}>
            <CloseX onPress={()=>setCommentPost(null)} style={st.x}/>
            <Txt s={20} w="700" center>Bình luận</Txt>
            <Txt s={11} c={C.grey} center style={{marginTop:z(5)}}>{comments.length} bình luận</Txt>
            <ScrollView style={{maxHeight:z(405),marginTop:z(12)}} keyboardShouldPersistTaps="handled">
              {!comments.length&&<Txt s={13} c={C.grey} center style={{paddingVertical:z(24)}}>Hãy là người đầu tiên bình luận 🌱</Txt>}
              {comments.filter(c=>!c.parentId).map(root=><View key={root.id}>
                {[root,...comments.filter(c=>c.parentId===root.id)].map((comment,i)=><View key={comment.id} style={{flexDirection:'row',gap:z(8),marginTop:z(12),marginLeft:i?z(25):0}}>
                  <Img name={comment.avatar||'av_nonla_big'} style={{width:z(i?30:36),height:z(i?30:36),borderRadius:z(i?15:18)}}/>
                  <View style={{flex:1,minWidth:0}}>
                    <View style={{backgroundColor:'#eef4ea',borderRadius:z(15),paddingHorizontal:z(12),paddingVertical:z(9)}}>
                      <Txt s={13} w="700">{comment.name}</Txt><Txt s={13} style={{marginTop:z(4),lineHeight:z(19)}}>{comment.text}</Txt>
                      {comment.editedAt&&<Txt s={10} c={C.grey}>Đã chỉnh sửa</Txt>}
                    </View>
                    <View style={{flexDirection:'row',alignItems:'center',gap:z(11),marginTop:z(5),paddingLeft:z(7)}}>
                      <Txt s={10} c={C.grey}>{new Date(comment.createdAt).toLocaleDateString('vi-VN')}</Txt>
                      <Press label="Thích bình luận" onPress={()=>toggleCommentLike(comment)}><Txt s={11} w="700" c={comment.isLiked?C.greenDeep:'#647664'}>Thích {comment.likes||''}</Txt></Press>
                      {!i&&<Press label={'Trả lời '+comment.name} onPress={()=>{setEditingComment(null);setReplyTo(comment);setCommentText('');}}><Txt s={11} w="700" c="#647664">Trả lời</Txt></Press>}
                      {comment.ownerId===myId&&<>
                        <Press label="Sửa bình luận" onPress={()=>{setReplyTo(null);setEditingComment(comment.id);setCommentText(comment.text);}}><Icon name="create-outline" size={16} color={C.green}/></Press>
                        <Press label="Xóa bình luận" onPress={()=>deleteComment(comment.id)}><Icon name="trash-outline" size={16} color={C.red}/></Press>
                      </>}
                    </View>
                  </View>
                </View>)}
              </View>)}
            </ScrollView>
            {(replyTo||editingComment)&&<View style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:z(8)}}>
              <Txt s={12} c={C.greenDeep}>{editingComment?'Đang sửa bình luận':`Trả lời ${replyTo?.name}`}</Txt>
              <Press label="Hủy trả lời hoặc sửa" onPress={()=>{setReplyTo(null);setEditingComment(null);setCommentText('');}}><Icon name="close-circle-outline" size={20} color={C.grey}/></Press>
            </View>}
            <View style={{flexDirection:'row',alignItems:'center',gap:z(7),marginTop:z(12)}}>
              <Img name={store.user.avatar||'av_nonla_big'} style={{width:z(34),height:z(34),borderRadius:z(17)}}/>
              <TextInput value={commentText} onChangeText={setCommentText} multiline maxLength={1000} placeholder={replyTo?`Trả lời ${replyTo.name}...`:'Viết bình luận...'} accessibilityLabel="Bình luận của bạn" placeholderTextColor="#888" style={[st.commentInput,{maxHeight:z(105)}]}/>
              <Press label={editingComment?'Lưu bình luận':replyTo?'Gửi trả lời':'Gửi bình luận'} disabled={!commentText.trim()} onPress={saveComment} style={[st.send,!commentText.trim()&&{opacity:0.4}]}><Icon name="send" size={18} color={C.white}/></Press>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Overlay>
      <Overlay visible={!!image} onClose={() => setImage(null)} dim="rgba(0,0,0,0.9)"><View style={{ width: '100%', height: '80%' }}>{image && <><CommunityImage social={social} imageId={image.images[image.index]} version={image.versions?.[image.images[image.index]]} mode="contain" style={{ width: '100%', height: '100%' }} /><View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Press label="Ảnh trước" disabled={image.index === 0} onPress={() => setImage(current => ({ ...current, index: Math.max(0,current.index-1) }))} style={{ padding: z(14), opacity: image.index === 0 ? 0.3 : 1 }}><Icon name="chevron-back" size={26} color={C.white} /></Press><Txt s={13} c={C.white}>{image.index+1}/{image.images.length}</Txt><Press label="Ảnh tiếp theo" disabled={image.index === image.images.length-1} onPress={() => setImage(current => ({ ...current, index: Math.min(current.images.length-1,current.index+1) }))} style={{ padding: z(14), opacity: image.index === image.images.length-1 ? 0.3 : 1 }}><Icon name="chevron-forward" size={26} color={C.white} /></Press></View></>}<CloseX onPress={() => setImage(null)} style={{ position: 'absolute', top: 0, right: 0 }} /></View></Overlay>
    </Screen>
  );
}

export function CreatePost() {
  const nav = useNav();
  const store = useStore();
  const social = store.social;
  const original = nav.route.params?.post || null;
  const [text, setText] = useState(original?.text || '');
  const [privacy, setPrivacy] = useState(privacyOf(original));
  const [feeling, setFeeling] = useState(original?.feelingIndex ?? null);
  const [place, setPlace] = useState(original?.place || '');
  const [images, setImages] = useState(original?.images || []);
  const [modal, setModal] = useState(null);
  const [phase, setPhase] = useState('edit');
  const [fq, setFq] = useState('');
  const [pq, setPq] = useState('');
  const [error, setError] = useState('');
  const [permissionBlocked, setPermissionBlocked] = useState(false);
  const busy = useRef(false);
  const composeId = useRef(original?.id || uid('post'));
  const composedAt = useRef(original?.createdAt || new Date().toISOString());
  const canPost = !!(text.trim() || images.length);
  const modified = text !== (original?.text || '') || privacy !== privacyOf(original) || feeling !== (original?.feelingIndex ?? null) || place !== (original?.place || '') || JSON.stringify(images) !== JSON.stringify(original?.images || []);
  const finishBack = () => { if (phase === 'saving') return; if (modified) setModal('discard'); else nav.back(); };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (phase === 'saving') return true; if (!modified || phase === 'done') return false; setModal('discard'); return true; });
    return () => subscription.remove();
  }, [modified, phase]);
  const post = async () => {
    if (!canPost || busy.current) return;
    if (original?.ownerId && original.ownerId !== social.accountId) { setError('Bạn chỉ có thể sửa bài viết của mình.'); return; }
    busy.current = true; Keyboard.dismiss(); setError(''); setPhase('saving');
    try {
      if (social.status !== 'ready') throw new Error('Chưa kết nối máy chủ Cộng đồng. Hãy đăng nhập lại hoặc kiểm tra mạng.');
      const uploaded = [];
      for (const [index, uri] of images.entries()) {
        if (/^cimg_[a-f0-9]{24}$/.test(uri)) uploaded.push(uri);
        else {
          const photoHash = Array.from(uri).reduce((value, ch) => ((value * 33) ^ ch.charCodeAt(0)) >>> 0, 5381).toString(16);
          const result = await social.uploadPostImage({ uri, clientId: 'postimg:' + composeId.current + ':' + index + ':' + photoHash });
          if (!result?.image?.id) throw new Error('Không tải được ảnh lên máy chủ.');
          uploaded.push(result.image.id);
        }
      }
      const payload = {
        clientId: composeId.current, text: text.trim(), images: uploaded, privacy,
        feelingIndex: feeling, place, feeling: [feeling != null && 'đang cảm thấy ' + (FEELINGS[feeling]?.[1] || '') + ' ' + (FEELINGS[feeling]?.[0] || ''), place && 'tại ' + place].filter(Boolean).join(' '),
      };
      const saved = original
        ? await social.editPost({ ...payload, id: original.id })
        : await social.createPost(payload);
      if (!saved?.post?.id) throw new Error('Máy chủ chưa xác nhận bài viết.');
      setPhase('done');
    } catch (error) {
      setError(error?.message || 'Chưa đăng được bài lên máy chủ. Hãy thử lại.');
      setPhase('edit');
    }
    finally { busy.current = false; }
  };
  const pickDevice = async camera => {
    if (busy.current) return;
    if (images.length >= 9) { setError('Mỗi bài viết có tối đa 9 ảnh. Bỏ bớt ảnh để chọn ảnh khác.'); return; }
    busy.current = true; setError(''); setPermissionBlocked(false);
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setPermissionBlocked(!permission.canAskAgain); setError('Cho phép truy cập camera để chụp ảnh vào bài viết.'); return; }
      }
      const result = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: Math.max(1,9-images.length), quality: 0.8 });
      if (!result.canceled) {
        const paths = await Promise.all((result.assets || []).map(asset => persistMedia(asset.uri)));
        setImages(current => [...new Set([...current,...paths])].slice(0,9)); setModal(null);
      }
    } catch { setError('Không chọn hoặc lưu được ảnh từ thiết bị. Hãy thử lại.'); }
    finally { busy.current = false; }
  };
  const pInfo = privacyInfo(privacy);
  const editing = !!(text || images.length);
  return (
    <Screen bg={C.white} active="profile" nav={false}>
      <LinearGradient colors={['#ffffff','#ffffff','#e5f5e3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={st.editorHead}><Press label="Quay lại" onPress={finishBack} style={{ padding: z(8) }}><Icon name="chevron-back" size={24} /></Press><Txt s={20} w="600" style={{ flex: 1 }}>{original ? 'Sửa bài viết' : 'Tạo bài viết'}</Txt><Press label={original ? 'Lưu bài viết' : 'Đăng bài viết'} disabled={!canPost || phase !== 'edit'} onPress={post} style={[st.postBtn, canPost && { backgroundColor: C.greenDeep }, phase !== 'edit' && { opacity: 0.5 }]}><Txt s={14} w="700" c={C.white}>{phase === 'saving' ? 'ĐANG LƯU' : original ? 'LƯU' : 'ĐĂNG'}</Txt></Press></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: z(20), paddingBottom: z(24) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Img name={store.user.avatar || 'av_nonla_big'} style={{ width: z(52), height: z(52), borderRadius: z(26) }} /><View style={{ flex: 1, marginLeft: z(12) }}><Txt s={15} w="700">{store.user.name}</Txt><Press label="Quyền riêng tư" onPress={() => setModal('privacy')} style={st.privacy}><Icon name={pInfo[0]} size={13} color={C.white} /><Txt s={12} c={C.white}>{pInfo[1]}</Txt><Icon name="caret-down" size={10} color={C.white} /></Press></View></View>
          {(feeling != null || place) && <View style={st.notice}><Txt s={13}>{feeling != null ? `${FEELINGS[feeling]?.[0] || ''} ${FEELINGS[feeling]?.[1] || ''}` : ''}{place ? `${feeling != null ? ' · ' : ''}📍 ${place}` : ''}</Txt><Press label="Bỏ cảm xúc và vị trí" onPress={() => { setFeeling(null); setPlace(''); }} style={{ padding: z(5) }}><Icon name="close" size={16} /></Press></View>}
          <TextInput value={text} onChangeText={setText} multiline maxLength={3000} placeholder="Hi, bạn đang nghĩ gì?" accessibilityLabel="Nội dung bài viết" placeholderTextColor="#777" style={{ fontSize: z(15), minHeight: z(130), marginTop: z(18), textAlignVertical: 'top', color: C.black, lineHeight: z(22) }} />
          <Txt s={11} c={C.grey} style={{ textAlign: 'right', marginBottom: z(12) }}>{text.length}/3000</Txt>
          {error ? <View style={st.notice}><Txt s={12} c={C.red} style={{ flex: 1 }} accessibilityLiveRegion="polite">{error}</Txt>{permissionBlocked && <Press label="Mở cài đặt quyền camera" onPress={() => Linking.openSettings().catch(() => {})}><Txt s={12} c={C.green}>Cài đặt</Txt></Press>}</View> : null}
          {images.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: z(12) }}>{images.map(uri => <View key={uri} style={st.picked}>{/^cimg_[a-f0-9]{24}$/.test(uri) ? <CommunityImage social={social} imageId={uri} version={original?.imageVersions?.[uri]} style={{ width: '100%', height: '100%', borderRadius: z(10) }} /> : <Img name={uri} style={{ width: '100%', height: '100%', borderRadius: z(10) }} />}<Press label="Bỏ ảnh khỏi bài viết" onPress={() => setImages(current => current.filter(item => item !== uri))} style={st.removeImage}><Icon name="close" size={18} color={C.white} /></Press></View>)}</View>}
          {!editing && <View style={{ marginTop: z(24) }}><Txt s={16} w="700" c="#555" center>Thêm vào bài đăng của bạn</Txt>{[['image-outline','Thư viện ảnh','gallery'],['location-outline','Check in','checkin'],['camera-outline','Camera','camera'],['happy-outline','Cảm xúc','feeling']].map(([icon,label,key]) => <Press key={key} label={label} onPress={() => key === 'camera' ? pickDevice(true) : key === 'gallery' ? pickDevice(false) : setModal(key)} style={st.option}><Icon name={icon} size={26} color={C.green} /><Txt s={15} style={{ marginLeft: z(12) }}>{label}</Txt></Press>)}</View>}
        </ScrollView>
        {editing && <View style={st.tools}>{[['location-outline','Vị trí','checkin'],['happy-outline','Cảm xúc','feeling'],['image-outline','Thư viện ảnh','gallery'],['camera-outline','Chụp ảnh','camera']].map(([icon,label,key]) => <Press key={key} label={label} onPress={() => key === 'camera' ? pickDevice(true) : key === 'gallery' ? pickDevice(false) : setModal(key)} style={{ padding: z(12) }}><Icon name={icon} size={26} color={C.greenDeep} /></Press>)}</View>}
      </KeyboardAvoidingView>
      <Overlay visible={modal === 'privacy'} onClose={() => setModal(null)}><View style={st.sheet}><CloseX onPress={() => setModal(null)} style={st.x} /><Txt s={20} w="700" style={{ marginTop: z(22) }}>Ai có thể xem bài viết?</Txt>{PRIVACY.map(([icon,label,value,description]) => <Press key={value} label={label} onPress={() => { setPrivacy(value); setModal(null); }} style={st.privacyRow}><View style={st.privIcon}><Icon name={icon} size={24} /></View><View style={{ flex: 1, marginLeft: z(12) }}><Txt s={15} w="600">{label}</Txt><Txt s={11} c={C.grey} style={{ marginTop: z(4) }}>{description}</Txt></View><Icon name={privacy === value ? 'radio-button-on' : 'radio-button-off'} size={24} color={privacy === value ? C.green : '#888'} /></Press>)}</View></Overlay>
      <Overlay visible={modal === 'feeling'} onClose={() => setModal(null)}><View style={[st.sheet,{ maxHeight: '85%' }]}><CloseX onPress={() => setModal(null)} style={st.x} /><Txt s={19} w="700" center style={{ marginTop: z(24) }}>Bạn đang cảm thấy thế nào?</Txt><TextInput value={fq} onChangeText={setFq} placeholder="Tìm cảm xúc..." placeholderTextColor="#888" style={st.innerSearch} /><ScrollView keyboardShouldPersistTaps="handled"><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: z(12) }}>{FEELINGS.map(([emoji,label],i) => normalizeText(label).includes(normalizeText(fq)) && <Press key={i} label={label} onPress={() => { setFeeling(i); setModal(null); }} style={{ width: '50%', flexDirection: 'row', alignItems: 'center', paddingVertical: z(14) }}><Txt s={26}>{emoji}</Txt><Txt s={13} style={{ marginLeft: z(8) }}>{label}</Txt></Press>)}</View></ScrollView></View></Overlay>
      <Overlay visible={modal === 'checkin'} onClose={() => setModal(null)}><View style={st.sheet}><CloseX onPress={() => setModal(null)} style={st.x} /><Txt s={20} w="700" center style={{ marginTop: z(24) }}>Bạn đang ở đâu?</Txt><TextInput value={pq} onChangeText={setPq} maxLength={100} placeholder="Nhập tên địa điểm..." placeholderTextColor="#888" style={st.innerSearch} />{pq.trim() && <Btn title={`Dùng “${pq.trim()}”`} onPress={() => { setPlace(pq.trim()); setModal(null); }} s={13} h={42} style={{ marginTop: z(12) }} />}{PLACES.filter(item => normalizeText(item).includes(normalizeText(pq))).map(item => <Press key={item} label={item} onPress={() => { setPlace(item); setModal(null); }} style={st.friend}><Icon name="location-outline" size={23} color={C.green} /><Txt s={14} style={{ marginLeft: z(10) }}>{item}</Txt></Press>)}</View></Overlay>
      <Overlay visible={modal === 'discard'} onClose={() => setModal(null)}><View style={st.sheet}><Txt s={20} w="700">Bỏ thay đổi đang soạn?</Txt><Txt s={14} style={{ marginTop: z(12) }}>Nội dung chưa lưu sẽ bị mất khi rời màn hình.</Txt><Btn title="Tiếp tục soạn" onPress={() => setModal(null)} style={{ marginTop: z(20) }} /><Btn title="Bỏ thay đổi" bg="#ffeded" color={C.red} onPress={nav.back} style={{ marginTop: z(10) }} /></View></Overlay>
      <Overlay visible={phase === 'done'} onClose={() => nav.reset('community', { tab: 'mine' })}><View style={st.success}><View style={st.okCircle}><Icon name="checkmark" size={44} color={C.white} /></View><Txt s={19} w="700" center style={{ marginTop: z(20) }}>{original ? 'Đã cập nhật bài viết' : 'Đã lưu bài viết'}</Txt><Txt s={12} c={C.grey} center style={{ marginTop: z(8) }}>Bài viết đã lưu trên Cộng đồng chung.</Txt><Btn title="Xem bài của tôi" onPress={() => nav.reset('community', { tab: 'mine' })} h={46} s={14} style={{ marginTop: z(24) }} /></View></Overlay>
    </Screen>
  );
}
const st = StyleSheet.create({
  head: { backgroundColor: C.green, paddingHorizontal: z(16), paddingTop: z(8), paddingBottom: z(18), borderBottomLeftRadius: z(28), borderBottomRightRadius: z(28) }, headIcon: { width: z(34), height: z(34), borderRadius: z(17), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  search: { marginTop: z(18), marginHorizontal: z(4), height: z(48), borderRadius: z(15), backgroundColor: C.white, paddingHorizontal: z(16), fontSize: z(13), color: C.black, ...shadow(3,6,0.15) }, tab: { flex: 1, borderRadius: z(16), paddingVertical: z(8), alignItems: 'center', borderWidth: 1, borderColor: '#a4d4a5' },
  composer: { flexDirection: 'row', alignItems: 'center', marginTop: z(16), backgroundColor: C.white, minHeight: z(74), paddingHorizontal: z(22), borderRadius: z(15), ...shadow(3,6,0.15) }, post: { backgroundColor: C.white, marginTop: z(16), padding: z(20), paddingBottom: z(14), borderRadius: z(16), ...shadow(3,6,0.15) }, action: { flexDirection: 'row', alignItems: 'center', gap: z(4), paddingVertical: z(7) },
  empty: { alignItems: 'center', padding: z(34), marginTop: z(22) }, notice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: z(12), backgroundColor: '#edf8e8', borderRadius: z(12), marginTop: z(10) },
  sheet: { width: '100%', maxWidth: z(376), borderRadius: z(20), backgroundColor: C.white, padding: z(22), ...shadow(4,10,0.2) }, x: { position: 'absolute', right: z(14), top: z(14), zIndex: 2 }, friend: { flexDirection: 'row', alignItems: 'center', paddingVertical: z(12) }, comment: { backgroundColor: '#f0f6ed', borderRadius: z(12), padding: z(12), marginBottom: z(8) }, commentInput: { flex: 1, minHeight: z(44), borderRadius: z(12), borderWidth: 1, borderColor: '#ccc', paddingHorizontal: z(12), fontSize: z(13), color: C.black }, send: { width: z(42), height: z(42), borderRadius: z(21), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  more: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', borderRadius: z(10) }, editorHead: { flexDirection: 'row', alignItems: 'center', gap: z(6), paddingHorizontal: z(14), height: z(64) }, postBtn: { backgroundColor: '#a7b7a4', minHeight: z(38), borderRadius: z(20), paddingHorizontal: z(18), justifyContent: 'center' }, privacy: { flexDirection: 'row', alignItems: 'center', gap: z(5), backgroundColor: '#385c3e', borderRadius: z(5), paddingHorizontal: z(8), paddingVertical: z(4), marginTop: z(5), alignSelf: 'flex-start' },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: z(50), borderWidth: 1, borderColor: '#dce5d7', borderRadius: z(12), backgroundColor: C.white, paddingHorizontal: z(12), marginTop: z(14) }, picked: { width: '48%', height: z(150), borderRadius: z(10), backgroundColor: '#e9efe5' }, removeImage: { position: 'absolute', right: z(5), top: z(5), width: z(28), height: z(28), borderRadius: z(14), backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' }, tools: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', minHeight: z(58), borderTopWidth: 1, borderTopColor: '#dce5d7', backgroundColor: C.white },
  privacyRow: { flexDirection: 'row', alignItems: 'center', marginTop: z(24) }, privIcon: { width: z(46), height: z(46), borderRadius: z(23), backgroundColor: '#edf4e8', alignItems: 'center', justifyContent: 'center' }, innerSearch: { marginTop: z(18), height: z(46), borderRadius: z(10), borderWidth: 1, borderColor: '#dce5d7', paddingHorizontal: z(14), fontSize: z(14), color: C.black }, success: { width: '100%', maxWidth: z(340), borderRadius: z(22), backgroundColor: '#f2faed', padding: z(28) }, okCircle: { width: z(76), height: z(76), borderRadius: z(38), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
