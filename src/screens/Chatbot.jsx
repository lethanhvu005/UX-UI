import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, TextInput, View } from '../primitives';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import * as Speech from 'expo-speech';
import { C, z, shadow, useTheme } from '../theme';
import { Btn, Icon, Img, Overlay, Press, Txt } from '../ui';
import { useNav, useStore } from '../nav';
import { answerWasteQuestion } from '../services/recycleKnowledge';
import { checkGeminiGateway, GEMINI_LABEL, GeminiClientError, geminiErrorMessage, requestGeminiReply, resolveGatewayUrl } from '../services/gemini';

const GREETING = { id: 'hello-gemini', role: 'bot', provider: 'system', text: 'Chào bạn! Mình là RecycleBot 🌱\nHỏi mình về phân loại rác, tái sử dụng và cách sống xanh. Chọn Trò chuyện để hỏi đáp, hoặc Sổ tay khi cần tra cứu ngoại tuyến.' };
const SUGGEST = ['Phân loại nhựa', 'Xử lý pin cũ', 'Rác hữu cơ'];
const makeId = () => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
function toMessage(item, i) {
  if (Array.isArray(item)) return { id: `old-${i}`, role: item[0] === 'me' ? 'me' : 'bot', provider: 'offline', text: String(item[1] || '') };
  if (!item || typeof item.text !== 'string') return null;
  // Refresh only the app's own saved greeting; conversation text is untouched.
  if (item.id === GREETING.id && item.role === 'bot' && item.provider === 'system') return { ...item, text: GREETING.text };
  return { ...item, id: String(item.id || `old-${i}`), role: item.role === 'me' || item.role === 'user' ? 'me' : 'bot', provider: item.provider || (item.id === 'hello' ? 'system' : 'offline') };
}
const cleanMessages = items => (Array.isArray(items) ? items : []).map(toMessage).filter(Boolean);
const greetingIfEmpty = items => items.length ? items : [GREETING];
const plainSpeech = text => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*#`_]/g, '');

function gatewayConfiguration() {
  try {
    const location = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location : null;
    return { url: resolveGatewayUrl({
      configuredUrl: process.env.EXPO_PUBLIC_API_URL,
      apiPort: process.env.EXPO_PUBLIC_API_PORT,
      platform: Platform.OS,
      hostUri: Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoClient?.hostUri,
      debuggerHost: Constants.manifest?.debuggerHost,
      webHostname: location?.hostname,
      webOrigin: location?.origin,
      webProtocol: location?.protocol,
    }), error: null };
  } catch (error) { return { url: null, error }; }
}

export function Chatbot() {
  const nav = useNav();
  const store = useStore();
  const { dark } = useTheme();
  const messages = greetingIfEmpty(cleanMessages(store.botMessages));
  const gateway = useMemo(gatewayConfiguration, []);
  const [mode, setMode] = useState('gemini');
  const [text, setText] = useState('');
  const [voiceHelp, setVoiceHelp] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [playing, setPlaying] = useState(null);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(null);
  const [connection, setConnection] = useState({ status: 'checking', message: '' });
  const request = useRef(null);
  const health = useRef(null);
  const playback = useRef(0);
  const mounted = useRef(true);
  const scroll = useRef(null);
  const input = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const sessionKey = `${store.sessionKind}:${store.user.id || 'guest'}`;

  const refreshConnection = async () => {
    health.current?.abort();
    const controller = new AbortController(); health.current = controller;
    setConnection({ status: 'checking', message: '' });
    try {
      if (gateway.error) throw gateway.error;
      await checkGeminiGateway({ baseUrl: gateway.url, signal: controller.signal });
      if (mounted.current && health.current === controller) setConnection({ status: 'ready', message: '' });
    } catch (error) {
      if (mounted.current && health.current === controller && !controller.signal.aborted) setConnection({ status: 'error', message: geminiErrorMessage(error) });
    }
  };

  const interrupt = (status = 'cancelled') => {
    const active = request.current;
    if (!active) return;
    request.current = null;
    active.controller.abort();
    active.update(s => ({ botMessages: cleanMessages(s.botMessages).map(message => message.id === active.question.id ? { ...message, status, error: status === 'cancelled' ? 'Đã dừng trả lời. Bạn có thể gửi lại.' : 'Lượt trả lời bị gián đoạn. Bạn có thể gửi lại.' } : message) }));
    if (mounted.current) setPending(null);
  };

  useEffect(() => {
    mounted.current = true;
    setText(''); setPending(null); setNotice('');
    refreshConnection();
    return () => {
      mounted.current = false;
      health.current?.abort();
      interrupt('interrupted');
      playback.current++;
      Speech.stop().catch(() => {});
    };
  }, [sessionKey]);

  const runGemini = async (question, isRetry = false) => {
    if (request.current) return;
    const controller = new AbortController();
    const active = { controller, question, update: store.update };
    request.current = active;
    setPending(question.requestId); setNotice('');
    const snapshot = messagesRef.current;
    const index = snapshot.findIndex(message => message.id === question.id);
    const preceding = isRetry && index >= 0 ? snapshot.slice(0, index) : snapshot;
    const answered = new Set(preceding.filter(message => message.role === 'bot' && message.provider === 'gemini').map(message => message.requestId));
    const context = preceding.filter(message => message.provider === 'gemini' && (message.role === 'bot' || answered.has(message.requestId))).map(message => ({ role: message.role === 'me' ? 'user' : 'model', text: message.text }));
    context.push({ role: 'user', text: question.text });
    try {
      const saved = await active.update(s => {
        const current = greetingIfEmpty(cleanMessages(s.botMessages));
        return { botMessages: (isRetry ? current.map(message => message.id === question.id ? { ...message, status: 'pending', error: null, errorCode: null } : message) : [...current, { ...question, status: 'pending' }]).slice(-100) };
      });
      if (!mounted.current || request.current !== active) return;
      if (!saved.ok) { const error = new Error(saved.message || 'Chưa lưu được câu hỏi. Thử lưu lại dữ liệu rồi gửi tiếp.'); error.code = 'LOCAL_STORAGE'; throw error; }
      if (gateway.error) throw gateway.error;
      const result = await requestGeminiReply({ baseUrl: gateway.url, messages: context, requestId: question.requestId, signal: controller.signal });
      if (!mounted.current || request.current !== active) return;
      const stored = await active.update(s => {
        const current = cleanMessages(s.botMessages);
        const at = current.findIndex(message => message.id === question.id);
        if (at < 0) return {};
        const reply = { id: `${question.requestId}-answer`, requestId: question.requestId, role: 'bot', provider: 'gemini', text: result.text, model: result.model, truncated: !!result.truncated, createdAt: new Date().toISOString() };
        const next = current.filter(message => message.id !== reply.id).map(message => message.id === question.id ? { ...message, status: 'sent', error: null, errorCode: null } : message);
        next.splice(next.findIndex(message => message.id === question.id) + 1, 0, reply);
        return { botMessages: next.slice(-100) };
      });
      if (!mounted.current || request.current !== active) return;
      setConnection({ status: 'ready', message: '' });
      if (!stored.ok) setNotice(stored.message);
    } catch (error) {
      if (!mounted.current || request.current !== active) return;
      const message = error.code === 'LOCAL_STORAGE' ? error.message : geminiErrorMessage(error);
      await active.update(s => ({ botMessages: cleanMessages(s.botMessages).map(item => item.id === question.id ? { ...item, status: ['ABORTED', 'CANCELLED'].includes(error.code) ? 'cancelled' : 'failed', error: message, errorCode: error.code || 'UPSTREAM_UNAVAILABLE', retryAfter: error.retryAfter || 0 } : item) }));
      if (!mounted.current || request.current !== active) return;
      if (['KEY_MISSING', 'AUTH_FAILED', 'NETWORK', 'CONFIGURATION'].includes(error.code)) setConnection({ status: 'error', message });
    } finally {
      if (mounted.current && request.current === active) { request.current = null; setPending(null); }
    }
  };

  const send = async value => {
    const questionText = String(value ?? text).trim();
    if (!questionText || request.current) return;
    setText(''); setNotice('');
    const id = makeId();
    const question = { id: `${id}-question`, requestId: id, role: 'me', provider: mode, text: questionText, createdAt: new Date().toISOString() };
    if (mode === 'gemini') { runGemini(question); return; }
    const material = [...messagesRef.current].reverse().find(message => message.provider === 'offline' && message.materialId)?.materialId;
    const answer = answerWasteQuestion(questionText, material);
    const result = await store.update(s => ({ botMessages: [...greetingIfEmpty(cleanMessages(s.botMessages)), question, { id: `${id}-answer`, requestId: id, role: 'bot', provider: 'offline', ...answer, createdAt: new Date().toISOString() }].slice(-100) }));
    if (mounted.current && !result.ok) setNotice(result.message);
  };

  const speak = async message => {
    const turn = ++playback.current;
    try {
      await Speech.stop();
      if (turn !== playback.current) return;
      if (playing === message.id) { setPlaying(null); return; }
      setNotice(''); setPlaying(message.id);
      Speech.speak(plainSpeech(message.text), { language: 'vi-VN', rate: 0.92,
        onDone: () => { if (mounted.current && turn === playback.current) setPlaying(null); },
        onStopped: () => { if (mounted.current && turn === playback.current) setPlaying(null); },
        onError: () => { if (!mounted.current || turn !== playback.current) return; setPlaying(null); setNotice('Không phát được giọng đọc. Kiểm tra âm lượng và giọng tiếng Việt của thiết bị.'); },
      });
    } catch { if (mounted.current) { setPlaying(null); setNotice('Thiết bị chưa hỗ trợ giọng đọc này.'); } }
  };

  const share = async message => {
    try { await Share.share({ message: `${message.text}\n\n— RecycleBot · ${message.provider === 'gemini' ? GEMINI_LABEL : 'Sổ tay GreenSteps'}` }); }
    catch { if (mounted.current) setNotice('Chưa mở được bảng chia sẻ trên thiết bị này.'); }
  };

  const clearConversation = async () => {
    interrupt(); playback.current++; setPlaying(null); Speech.stop().catch(() => {});
    const result = await store.update(() => ({ botMessages: [GREETING] }));
    if (mounted.current) { setClearing(false); setNotice(result.ok ? '' : result.message); }
  };

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Img name="chat_bg" style={StyleSheet.absoluteFill} />
      {dark && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,20,12,0.74)' }]} />}
      <SafeAreaView edges={['top']} style={[st.header, dark && { backgroundColor: '#263e2b' }]}>
        <View style={st.headerRow}>
          <View style={st.botRing}><Img name="bot_avatar" style={{ width: z(44), height: z(44), borderRadius: z(22) }} /></View>
          <View style={{ flex: 1, marginLeft: z(10) }}><Txt s={20} w="700">RecycleBot</Txt><Txt s={10} c="#385d35">{mode === 'gemini' ? GEMINI_LABEL : 'Sổ tay · Ngoại tuyến'}</Txt></View>
          <Press label="Xóa hội thoại RecycleBot" onPress={() => setClearing(true)} style={{ padding: z(9) }}><Icon name="trash-outline" size={20} /></Press>
          <Press label="Đóng" onPress={nav.back} style={st.close}><Icon name="close" size={20} /></Press>
        </View>
        <View style={st.modeRow}>
          {[['gemini', 'sparkles-outline', 'Trò chuyện'], ['offline', 'book-outline', 'Sổ tay ngoại tuyến']].map(([id, icon, label]) => <Press key={id} label={label} accessibilityState={{ selected: mode === id }} disabled={!!pending} onPress={() => { setMode(id); setNotice(''); }} style={[st.modeChip, mode === id && st.modeActive]}><Icon name={icon} size={15} color={mode === id ? '#fff' : '#315c33'} /><Txt s={12} w="600" c={mode === id ? '#fff' : '#315c33'}>{label}</Txt></Press>)}
        </View>
        {mode === 'gemini' && <View style={st.connectionRow}>
          {connection.status === 'checking' ? <ActivityIndicator size="small" color={C.greenDeep} /> : <View style={[st.statusDot, { backgroundColor: connection.status === 'ready' ? '#329353' : '#b17b23' }]} />}
          <Txt s={10} c="#385d35" style={{ flex: 1 }}>{connection.status === 'ready' ? 'Đã kết nối' : connection.status === 'checking' ? 'Đang kiểm tra kết nối…' : 'Chưa kết nối'}</Txt>
          <Press label="Kiểm tra kết nối" disabled={connection.status === 'checking'} onPress={refreshConnection} style={{ padding: z(5) }}><Txt s={10} w="700" c={C.greenDeep}>Kết nối lại</Txt></Press>
        </View>}
      </SafeAreaView>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} contentContainerStyle={{ padding: z(16), gap: z(16), paddingBottom: z(24) }}>
          {mode === 'gemini' && connection.status === 'error' && <View style={st.connectionError}><Icon name="information-circle-outline" size={20} color="#82601d" /><Txt s={12} c="#6b531f" style={{ flex: 1, lineHeight: z(18) }}>{connection.message}</Txt></View>}
          {messages.map(message => {
            const busy = message.role === 'me' && pending === message.requestId;
            const unanswered = message.role === 'me' && message.provider === 'gemini' && !messages.some(item => item.role === 'bot' && item.requestId === message.requestId);
            const failureText = message.errorCode && message.errorCode !== 'LOCAL_STORAGE' ? geminiErrorMessage(new GeminiClientError(message.errorCode)) : message.error;
            return <View key={message.id} style={[st.bubble, message.role === 'bot' ? st.bot : st.me]}>
              {message.role === 'bot' && message.provider !== 'system' && <Txt s={9} w="700" c="#3e6642" style={{ marginBottom: z(5) }}>{message.provider === 'gemini' ? GEMINI_LABEL : 'Sổ tay ngoại tuyến'}</Txt>}
              <Txt s={15} c="#162c20" selectable style={{ lineHeight: z(22) }}>{message.text}</Txt>
              {message.truncated && <Txt s={11} c="#64745f" style={{ marginTop: z(7) }}>Câu trả lời đã chạm giới hạn độ dài. Bạn có thể hỏi “tiếp tục” để xem thêm.</Txt>}
              {busy && <View style={st.pendingRow} accessibilityLiveRegion="polite"><ActivityIndicator size="small" color={C.greenDeep} /><Txt s={11} c="#315c33">Đang trả lời…</Txt><Press label="Dừng trả lời" onPress={() => interrupt()} style={{ marginLeft: 'auto', padding: z(5) }}><Txt s={11} w="700" c={C.red}>Dừng</Txt></Press></View>}
              {unanswered && !busy && <View style={st.failedRow}>
                <Txt s={11} c="#8c402a" style={{ lineHeight: z(16) }} accessibilityLiveRegion="polite">{failureText || 'Lượt trả lời chưa hoàn tất. Bạn có thể gửi lại.'}{message.retryAfter ? ` Thử lại sau khoảng ${Math.ceil(message.retryAfter)} giây.` : ''}</Txt>
                <Press label="Thử lại câu hỏi" disabled={!!pending} onPress={() => runGemini(message, true)} style={st.retry}><Icon name="refresh" size={14} color="#315c33" /><Txt s={12} w="700" c="#315c33">Thử lại</Txt></Press>
              </View>}
              {message.role === 'bot' && <View style={st.answerActions}>
                {message.route && <Press label={message.action} onPress={() => nav.go(message.route, message.params ?? {})} style={st.link}><Txt s={11} w="600" c="#235b2b">{message.action}</Txt><Icon name="arrow-forward" size={14} color="#235b2b" /></Press>}
                {message.provider !== 'system' && <Press label="Chia sẻ câu trả lời" onPress={() => share(message)} style={{ padding: z(5), marginLeft: 'auto' }}><Icon name="share-outline" size={18} color="#315c33" /></Press>}
                <Press label={playing === message.id ? 'Dừng đọc' : 'Đọc câu trả lời'} onPress={() => speak(message)} style={{ padding: z(5), ...(message.provider === 'system' ? { marginLeft: 'auto' } : {}) }}><Icon name={playing === message.id ? 'stop-circle-outline' : 'volume-high-outline'} size={20} color="#315c33" /></Press>
              </View>}
            </View>;
          })}
        </ScrollView>
        <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: z(14), paddingBottom: z(10) }}>
          {notice ? <Txt s={12} c={C.red} accessibilityLiveRegion="polite" style={{ marginBottom: z(8) }}>{notice}</Txt> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: z(8), marginBottom: z(10) }}>
            {SUGGEST.map(suggestion => <Press key={suggestion} label={suggestion} disabled={!!pending} onPress={() => send(suggestion)} style={st.chip}><Txt s={12} c="#315c33">{suggestion}</Txt></Press>)}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: z(7) }}>
            <View style={st.input}><TextInput ref={input} value={text} onChangeText={setText} onSubmitEditing={() => send()} multiline maxLength={3000} returnKeyType="send" blurOnSubmit={false} placeholder={mode === 'gemini' ? 'Hỏi RecycleBot về sống xanh…' : 'Tra cứu sổ tay rác…'} accessibilityLabel="Câu hỏi cho RecycleBot" placeholderTextColor="#6b776c" style={{ fontSize: z(14), color: '#111', minHeight: z(42), maxHeight: z(110), paddingVertical: z(10) }} /></View>
            <Press label="Hướng dẫn nhập bằng giọng nói" onPress={() => setVoiceHelp(true)} style={[st.round, { backgroundColor: '#e4f0df' }]}><Icon name="mic-outline" size={21} color="#315c33" /></Press>
            <Press label="Gửi câu hỏi" disabled={!text.trim() || !!pending} onPress={() => send()} style={st.round}><Icon name="paper-plane-outline" size={21} color={C.white} /></Press>
          </View>
          <Txt s={9} center c="#64745f" style={{ marginTop: z(6) }}>{mode === 'gemini' ? 'Cần Internet · Kiểm tra lại hướng dẫn trước khi áp dụng' : 'Tra cứu trên thiết bị · Không gửi câu hỏi ra ngoài'}</Txt>
        </SafeAreaView>
      </KeyboardAvoidingView>
      <Listening visible={voiceHelp} onClose={() => setVoiceHelp(false)} onStop={() => { setVoiceHelp(false); input.current?.focus(); }} />
      <Overlay visible={clearing} onClose={() => setClearing(false)}>
        <View style={st.dialog}><Txt s={20} w="700">Bắt đầu hội thoại mới?</Txt><Txt s={14} style={{ marginTop: z(12), lineHeight: z(21) }}>{pending ? 'Lượt trả lời đang chạy sẽ dừng. ' : ''}Các câu hỏi và câu trả lời đang lưu trên thiết bị sẽ được xóa.</Txt>
          <Btn title="Xóa hội thoại" bg={C.red} onPress={clearConversation} style={{ marginTop: z(20) }} />
          <Btn title="Giữ lại" bg="#e8f5e9" color={C.greenDeep} onPress={() => setClearing(false)} style={{ marginTop: z(8) }} />
        </View>
      </Overlay>
    </View>
  );
}

export function Listening({ visible, onClose, onStop }) {
  return <Overlay visible={visible} onClose={onClose}><View style={st.dialog}>
    <View style={st.mic}><Icon name="mic-outline" size={54} color={C.white} /></View>
    <Txt s={22} w="700" center style={{ marginTop: z(18) }}>Nhập bằng giọng nói</Txt>
    <Txt s={14} center style={{ marginTop: z(14), lineHeight: z(21) }}>Mở bàn phím rồi chọn micro của bàn phím để chuyển giọng nói thành chữ. RecycleBot sẽ trả lời sau khi bạn kiểm tra và gửi câu hỏi.</Txt>
    <Btn title="Mở bàn phím" onPress={onStop} style={{ marginTop: z(22) }} />
    <Press label="Đóng hướng dẫn" onPress={onClose} style={{ padding: z(14) }}><Txt s={14} center c={C.grey}>Để sau</Txt></Press>
  </View></Overlay>;
}

const st = StyleSheet.create({
  header: { backgroundColor: 'rgba(222,240,216,0.95)' }, headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(15), minHeight: z(69) },
  botRing: { width: z(48), height: z(48), borderRadius: z(24), backgroundColor: '#cbe7b4', alignItems: 'center', justifyContent: 'center' },
  close: { width: z(34), height: z(34), borderRadius: z(17), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  modeRow: { flexDirection: 'row', paddingHorizontal: z(16), gap: z(8), paddingBottom: z(5) },
  modeChip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(6), minHeight: z(31), borderRadius: z(18), paddingHorizontal: z(13), backgroundColor: '#cde6c3' }, modeActive: { backgroundColor: '#326d38' },
  connectionRow: { paddingHorizontal: z(18), minHeight: z(29), flexDirection: 'row', alignItems: 'center', gap: z(7), paddingBottom: z(3) },
  statusDot: { width: z(7), height: z(7), borderRadius: z(4) },
  connectionError: { flexDirection: 'row', alignItems: 'flex-start', gap: z(8), padding: z(12), backgroundColor: '#fff3d7', borderRadius: z(12) },
  bubble: { maxWidth: '91%', borderRadius: z(20), paddingHorizontal: z(15), paddingVertical: z(12) }, bot: { alignSelf: 'flex-start', backgroundColor: '#d8eccb' }, me: { alignSelf: 'flex-end', backgroundColor: '#aac9ec' },
  pendingRow: { marginTop: z(10), gap: z(7), flexDirection: 'row', alignItems: 'center' },
  failedRow: { borderTopWidth: 0.5, borderTopColor: '#899eaf', marginTop: z(10), paddingTop: z(9) },
  retry: { marginTop: z(6), flexDirection: 'row', alignItems: 'center', gap: z(5), paddingVertical: z(5), alignSelf: 'flex-start' },
  answerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: z(7), marginTop: z(7) },
  link: { flexDirection: 'row', alignItems: 'center', gap: z(5), paddingVertical: z(5) }, chip: { minHeight: z(32), borderRadius: z(20), backgroundColor: '#cbe7b4', paddingHorizontal: z(12), justifyContent: 'center' },
  input: { flex: 1, minHeight: z(43), borderRadius: z(20), backgroundColor: C.white, borderWidth: 0.5, borderColor: '#7f7f7f', paddingHorizontal: z(12), justifyContent: 'center' },
  round: { width: z(42), height: z(42), borderRadius: z(21), backgroundColor: '#2f7a33', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: z(376), borderRadius: z(22), padding: z(24), backgroundColor: C.white, ...shadow(4, 10, 0.2) }, mic: { width: z(100), height: z(100), borderRadius: z(50), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
