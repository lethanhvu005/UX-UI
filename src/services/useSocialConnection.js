import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { createSocialClient, isSocialExpiredError, isSocialOfflineError, normalizeSocialAccount, SocialClientError } from './social.js';
import { prepareSocialMedia, socialGatewayUrl, socialMediaUri, socialSessionVault } from './socialRuntime.js';

export function useSocialConnection({ ready, sessionKind, locked, account, epochRef }) {
  let baseUrl = null; try { baseUrl = socialGatewayUrl(); } catch {}
  const binding = account?.server;
  const accountId = binding?.account?.id || null;
  const scopeKey = baseUrl && accountId ? `${baseUrl}|${accountId}` : '';
  const connectionKey = `${sessionKind || ''}|${account?.id || ''}|${scopeKey}|${binding?.session?.key || ''}|${locked ? 'locked' : ''}`;
  const live = useRef(null); live.current = { connectionKey, epoch: epochRef.current, locked };
  const active = useRef(null);
  const version = useRef(0);
  const [retryVersion,setRetryVersion]=useState(0);
  const [state, setState] = useState({ key: '', status: 'guest', message: '', user: null });
  const publish = useCallback((key, next) => { if (live.current?.connectionKey === key) setState({ ...next, key }); }, []);

  useEffect(() => {
    const turn = ++version.current, key = connectionKey, boundEpoch = epochRef.current;
    active.current?.client.dispose(); active.current = null;
    const current = () => turn === version.current && live.current?.connectionKey === key && epochRef.current === boundEpoch && !live.current?.locked;
    if (!ready || sessionKind !== 'account') { publish(key, { status: 'guest', user: null, message: 'Đăng nhập để trò chuyện với các tài khoản GreenSteps.' }); return; }
    if (locked) { publish(key, { status: 'needs-login', user: null, message: 'Mở khóa ứng dụng để tiếp tục trò chuyện.' }); return; }
    if (!baseUrl) { publish(key, { status: 'offline', user: null, message: 'Chưa xác định được máy chủ trò chuyện. Kiểm tra kết nối của ứng dụng.' }); return; }
    if (!binding?.session || binding.baseUrl !== baseUrl || !accountId) { publish(key, { status: 'needs-login', user: binding?.account || null, message: 'Đăng nhập lại một lần để kết nối tài khoản này với máy chủ trò chuyện.' }); return; }
    publish(key, { status: 'connecting', user: binding.account, message: 'Đang kết nối trò chuyện…' });
    (async () => {
      const token = await socialSessionVault.load(binding.session);
      if (!current()) return;
      if (!token) { publish(key, { status: 'expired', user: binding.account, message: 'Phiên trò chuyện đã hết hạn. Đăng nhập lại để tiếp tục.' }); return; }
      const client = createSocialClient({ baseUrl, session: token,
        assertCurrent: () => { if (!current()) throw new SocialClientError('CANCELLED'); },
        onError: error => {
          if (!current()) return;
          if (isSocialExpiredError(error)) publish(key, { status: 'expired', user: binding.account, message: error.message });
          else if (isSocialOfflineError(error) || error.code === 'BAD_RESPONSE') publish(key, { status: 'offline', user: binding.account, message: error.message });
        },
      });
      active.current = { client, key, user: binding.account };
      try {
        const value = await client.me();
        const user = normalizeSocialAccount(value.account);
        if (user.id !== accountId) throw new SocialClientError('BAD_RESPONSE');
        if (current()) { active.current.user = user; publish(key, { status: 'ready', user, message: '' }); }
      } catch (error) { if (current() && error.code !== 'CANCELLED') publish(key, { status: isSocialExpiredError(error) ? 'expired' : 'offline', user: binding.account, message: error.message }); }
    })().catch(() => { if (current()) publish(key, { status: 'offline', user: binding.account, message: 'Chưa kết nối được máy chủ trò chuyện. Hãy thử lại.' }); });
    return () => { version.current++; if (active.current?.key === key) { active.current.client.dispose(); active.current = null; } };
  }, [ready, connectionKey, retryVersion, publish]);

  // Online means an authenticated device has pinged within 65 seconds.
  useEffect(()=>{
    if(state.key!==connectionKey||state.status!=='ready')return;
    let enabled=AppState.currentState==='active';
    const ping=()=>{if(enabled)active.current?.client.heartbeat().catch(()=>{});};
    const subscription=AppState.addEventListener('change',next=>{enabled=next==='active';if(enabled)ping();});
    ping();const timer=setInterval(ping,25000);
    return ()=>{clearInterval(timer);subscription.remove();};
  },[connectionKey,state.key,state.status]);

  const methods = useMemo(() => {
    const get = () => {
      const connection = active.current;
      if (live.current?.connectionKey !== connectionKey || !connection || connection.key !== connectionKey) throw new SocialClientError('AUTH_REQUIRED');
      connection.client.assertActive(); return connection;
    };
    const run = async (method, ...args) => {
      const connection = get(); const result = await connection.client[method](...args); get();
      return result;
    };
    return {
      async refresh() { const connection = get(); const value = await connection.client.me(); const user = normalizeSocialAccount(value.account); if (user.id !== accountId) throw new SocialClientError('BAD_RESPONSE'); get(); connection.user = user; publish(connectionKey, { status: 'ready', user, message: '' }); return user; },
      adminSetupStatus: () => run('admin','setup-status'),
      async bootstrapAdmin(setupToken) {
        const connection=get();
        const result=await connection.client.admin('bootstrap',{setupToken});
        get();
        const user=normalizeSocialAccount(result.account);
        if(user.id!==accountId||user.role!=='admin')throw new SocialClientError('BAD_RESPONSE');
        connection.user=user;
        publish(connectionKey,{status:'ready',user,message:''});
        return result;
      },
      searchUsers: (...args) => run('searchUsers', ...args),
      admin: (...args) => run('admin', ...args),
      listFriends: (...args) => run('listFriends', ...args),
      friendAction: (...args) => run('friendAction', ...args),
      heartbeat: (...args) => run('heartbeat', ...args),
      listThreads: (...args) => run('listThreads', ...args),
      listMessages: (...args) => run('listMessages', ...args),
      sendMessage: (...args) => run('sendMessage', ...args),
      markRead: (...args) => run('markRead', ...args),
      async uploadMedia(input, options = {}) {
        const { client } = get();
        return client.runScoped(async signal => { const body = await prepareSocialMedia(input, { signal }); return client.uploadMedia(body, { signal }); }, options);
      },
      async loadMedia(mediaId, options = {}) {
        const { client } = get();
        return client.runScoped(async signal => { const value = await client.loadMedia(mediaId, { signal }); return socialMediaUri(value, { signal, cacheKey: binding.session.key }); }, options);
      },
      // All community actions are scoped to the signed-in account. A logout
      // cancels in-flight requests and prevents responses leaking to the next user.
      listPosts: (...args) => run('listPosts', ...args),
      createPost: (...args) => run('createPost', ...args),
      editPost: (...args) => run('editPost', ...args),
      deletePost: (...args) => run('deletePost', ...args),
      listComments: (...args) => run('listComments', ...args),
      createComment: (...args) => run('createComment', ...args),
      editComment: (...args) => run('editComment', ...args),
      deleteComment: (...args) => run('deleteComment', ...args),
      likeComment: (...args) => run('likeComment', ...args),
      setLike: (...args) => run('setLike', ...args),
      async uploadPostImage(input, options = {}) {
        const { client } = get();
        return client.runScoped(async signal => {
          const body = await prepareSocialMedia({ kind: 'image', uri: input.uri, clientId: input.clientId }, { signal });
          return client.uploadPostImage(body, { signal });
        }, options);
      },
      async loadPostImage(id, options = {}) {
        const { client } = get();
        return client.runScoped(async signal => {
          const value = await client.loadPostImage(id, { signal });
          return socialMediaUri(value, { signal, cacheKey: binding.session.key });
        }, options);
      },
    };
  }, [connectionKey, accountId, publish]);
  // An account/server change may render before the previous effect cleans up.
  // Never expose the previous account's ready state or identity in that frame.
  const visible = state.key === connectionKey ? state : { status: sessionKind === 'account' ? 'connecting' : 'guest', user: binding?.account || null, message: '' };
  return { status: visible.status, message: visible.message, user: visible.user, scopeKey, accountId, reconnect: () => setRetryVersion(value => value + 1), ...methods };
}
