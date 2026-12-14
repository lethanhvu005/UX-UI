import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import babel from '@babel/core';
import * as state from '../src/data/state.js';
import * as progress from '../src/services/progress.js';
import * as social from '../src/services/social.js';
import { GIFTS } from '../src/data/content.js';

let authSource=await readFile(new URL('../src/services/auth.js',import.meta.url),'utf8');
authSource=authSource.replace("import * as Crypto from 'expo-crypto';",'const Crypto=globalThis.__googleStoreCrypto;');
for(const module of ['@noble/hashes/pbkdf2.js','@noble/hashes/sha2.js','@noble/hashes/utils.js'])authSource=authSource.replace(`'${module}'`,JSON.stringify(import.meta.resolve(module)));
globalThis.__googleStoreCrypto={getRandomBytesAsync:async n=>webcrypto.getRandomValues(new Uint8Array(n))};
const auth=await import(`data:text/javascript;base64,${Buffer.from(authSource).toString('base64')}`);
const source=await readFile(new URL('../src/nav.jsx',import.meta.url),'utf8');
const compiled=babel.transformSync(source,{filename:'nav.jsx',configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
const clone=value=>JSON.parse(JSON.stringify(value));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const verified={provider:'google',sub:'stable-subject',email:'same@example.com',emailVerified:true,name:'Tên Google ban đầu',picture:'https://lh3.googleusercontent.com/first'};

// Executes the real StoreProvider callbacks with a deterministic hook scheduler.
// Only React rendering, storage I/O and Google SDK/gateway I/O are adapters.
function harness({saved=state.migrateEnvelope(null),signIn=async()=>verified,saveHook}={}){
 const slots=[],effects=[];let cursor=0,dirty=false,disk=clone(saved),latest,signInImpl=signIn,cleanupCalls=0;
 const react={
  createContext:()=>({Provider:()=>null}),
  createElement:(type,props,...children)=>({type,props:{...props,children}}),
  useState(initial){const index=cursor++;if(!(index in slots))slots[index]=typeof initial==='function'?initial():initial;return[slots[index],next=>{slots[index]=typeof next==='function'?next(slots[index]):next;dirty=true}]},
  useRef(value){const index=cursor++;if(!(index in slots))slots[index]={current:value};return slots[index]},
  useCallback(callback,deps){const index=cursor++,previous=slots[index];if(!previous||!deps||deps.some((v,i)=>v!==previous.deps?.[i]))slots[index]={deps,value:callback};return slots[index].value},
  useMemo(callback,deps){const index=cursor++,previous=slots[index];if(!previous||!deps||deps.some((v,i)=>v!==previous.deps?.[i]))slots[index]={deps,value:callback()};return slots[index].value},
  useContext:()=>null,
  useEffect(callback,deps){const index=cursor++,previous=slots[index];if(!previous||!deps||deps.some((v,i)=>v!==previous.deps?.[i])){slots[index]={deps};effects.push(()=>{previous?.cleanup?.();slots[index].cleanup=callback()})}},
 };
 const database={loadAppState:async()=>clone(disk),saveAppState:async next=>{if(saveHook)await saveHook(next);disk=clone(next)}};
 const sdk={signInWithGoogle:options=>signInImpl(options),signOutGoogle:async options=>{if(options.isCurrent())cleanupCalls++}};
 const exports={};const dependencies={
  react:{__esModule:true,default:react,...react},
  'react-native':{Platform:{OS:'ios'},AppState:{addEventListener:()=>({remove(){}})},BackHandler:{addEventListener:()=>({remove(){}})}},
  './database':database,'./data/state':state,'./data/content':{GIFTS},'./services/catalog':{getCatalogGift:id=>Object.values(GIFTS).flat().find(gift=>gift.id===id)},'./services/progress':progress,'./services/auth':auth,'./services/googleSignIn':sdk,
  './services/social':social,'./services/socialRuntime':{socialGatewayUrl:()=> 'http://localhost:3001',socialSessionVault:{load:async()=>null,clear:async()=>{}},socialAuthRequest:async()=>{throw new Error('Unexpected social request in legacy Google test')}},
  './services/useSocialConnection':{useSocialConnection:()=>({status:'needs-login',scopeKey:'',accountId:null})},
 };
 vm.runInNewContext(compiled,{exports,require:id=>{if(!(id in dependencies))throw new Error('Unexpected dependency '+id);return dependencies[id]},console,Date,Promise},{filename:'nav-google-store-test.js'});
 const render=()=>{cursor=0;dirty=false;const tree=exports.StoreProvider({children:null});if(tree?.props?.value)latest=tree.props.value;for(const effect of effects.splice(0))effect();return latest};
 const flush=async()=>{for(let i=0;i<15;i++){render();await new Promise(resolve=>setImmediate(resolve));if(!dirty&&!effects.length)return latest}throw new Error('Store did not settle')};
 return{flush,get store(){return latest},get disk(){return disk},setSignIn(fn){signInImpl=fn},get cleanupCalls(){return cleanupCalls}};
}

test('Google sign-in creates a separate private profile and preserves returning edits and history',async()=>{
 const local={id:'account-local',name:'Người dùng email',email:verified.email,password:{hash:'keep'},recovery:{hash:'keep'},createdAt:'2026-01-01',loginHistory:[]};
 const envelope=state.migrateEnvelope(null);envelope.accounts[local.id]=local;envelope.profiles[local.id]={...state.createProfile(local),points:87,total:120,history:[['11/12/2026','Lịch sử tài khoản email',7]]};
 const h=harness({saved:envelope});await h.flush();const stale=h.store;
 assert.equal((await h.store.loginGoogle({remember:true})).ok,true);await h.flush();
 const id=auth.googleAccountId(verified.sub);assert.equal(h.store.account.id,id);assert.equal(h.store.account.provider,'google');assert.equal(h.store.points,0);assert.equal(h.store.user.avatar,verified.picture);assert.equal(h.store.user.country,'');assert.equal(h.disk.profiles[local.id].points,87);
 assert.equal((await stale.update(()=>({points:9999}))).ok,false,'old screen callback must not cross identities');
 await h.store.updateProfile({...h.store.user,name:'Tên tôi tự sửa',avatar:'file:///custom-photo.jpg'});await h.flush();
 await h.store.update(()=>({points:32,total:97,history:[['11/12/2026','Tự ghi nhận',12]],conversations:{'demo-ka-bun':[['me','Tin của tài khoản Google']]}}));await h.flush();
 assert.equal((await h.store.changePassword({currentPassword:'x',password:'NewPassword9!'})).ok,false);
 assert.equal((await h.store.setPasscode({currentPassword:'x',passcode:'123456'})).ok,false);
 await h.store.logout();await h.flush();assert.equal(h.cleanupCalls,1);assert.equal(h.store.sessionKind,null);
 h.setSignIn(async()=>({...verified,name:'Tên Google đã đổi',email:'changed@example.com',picture:'https://lh3.googleusercontent.com/second'}));
 assert.equal((await h.store.loginGoogle()).ok,true);await h.flush();
 assert.equal(h.store.user.name,'Tên tôi tự sửa');assert.equal(h.store.user.avatar,'file:///custom-photo.jpg');assert.equal(h.store.user.email,'changed@example.com');assert.equal(h.store.points,32);assert.equal(h.store.total,97);assert.equal(h.store.history[0][1],'Tự ghi nhận');assert.equal(h.store.conversations['demo-ka-bun'][0][1],'Tin của tài khoản Google');
 assert.equal(h.disk.accounts[local.id].email,verified.email);assert.equal(h.disk.accounts[local.id].password.hash,'keep');assert.equal(h.disk.profiles[local.id].points,87);assert.equal(h.store.account.loginHistory.length,2);
 for(const key of ['password','recovery','idToken','accessToken','refreshToken'])assert.equal(key in h.disk.accounts[id],false);
});

test('Cancellation and leaving the auth session before verification do not activate or create Google accounts',async()=>{
 const h=harness({signIn:async()=>{const error=new Error('cancelled');error.code='CANCELLED';throw error}});await h.flush();
 const cancelled=await h.store.loginGoogle();assert.equal(cancelled.cancelled,true);await h.flush();assert.equal(Object.keys(h.disk.accounts).length,0);assert.equal(h.store.sessionKind,null);
 const pending=deferred();h.setSignIn(()=>pending.promise);const signing=h.store.loginGoogle();await Promise.resolve();await h.store.enterDemo();pending.resolve(verified);const result=await signing;await h.flush();
 assert.equal(result.cancelled,true);assert.equal(h.store.sessionKind,'demo');assert.equal(Object.keys(h.disk.accounts).length,0);assert.equal(h.disk.activeAccountId,null);
});

test('Logout during a durable Google write wins and a failed write never publishes credentials',async()=>{
 const storageStarted=deferred(),release=deferred();let block=true;
 const h=harness({saveHook:async next=>{if(block&&next.activeAccountId?.startsWith('google_')){storageStarted.resolve();await release.promise}}});await h.flush();
 const signing=h.store.loginGoogle();await storageStarted.promise;const logout=h.store.logout();block=false;release.resolve();
 const result=await signing;await logout;await h.flush();assert.equal(result.cancelled,true);assert.equal(h.store.sessionKind,null);assert.equal(h.disk.activeAccountId,null);assert.equal(Object.keys(h.disk.accounts).length,0);
 let failing=true;const failed=harness({saveHook:async next=>{if(failing&&next.activeAccountId?.startsWith('google_'))throw new Error('storage offline')}});await failed.flush();
 assert.equal((await failed.store.loginGoogle()).ok,false);await failed.flush();assert.equal(failed.store.sessionKind,null);assert.equal(Object.keys(failed.disk.accounts).length,0);
 failing=false;assert.equal((await failed.store.loginGoogle()).ok,true);await failed.flush();assert.equal(failed.store.account.provider,'google');
});

test('Aborting during the actual write restores storage even without a logout or newer write',async()=>{
 const started=deferred(),release=deferred();const snapshots=[];
 const h=harness({saveHook:async next=>{snapshots.push(clone(next));if(next.activeAccountId?.startsWith('google_')){started.resolve();await release.promise}}});await h.flush();
 const controller=new AbortController(),signing=h.store.loginGoogle({signal:controller.signal});await started.promise;
 controller.abort();release.resolve();const result=await signing;await h.flush();
 assert.equal(result.cancelled,true);assert.equal(h.store.sessionKind,null);assert.equal(h.disk.activeAccountId,null);assert.equal(h.disk.rememberSession,false);assert.equal(Object.keys(h.disk.accounts).length,0);
 assert.equal(snapshots.length,2);assert.ok(snapshots[0].activeAccountId.startsWith('google_'));assert.equal(snapshots[1].activeAccountId,null,'the cancellation performs a durable compensating write');
 assert.equal(h.store.storageError,'','ordinary cancellation is not reported as a storage failure');
});

test('Guard executes inside the write queue; newer queued updates win over cancellation rollback',async()=>{
 const pendingWrite=deferred(),releasePending=deferred();let blockPending=true,googleWrites=0;
 const queued=harness({saveHook:async next=>{if(next.activeAccountId?.startsWith('google_'))googleWrites++;if(blockPending&&next.guest.moodNote==='queued'){pendingWrite.resolve();await releasePending.promise}}});await queued.flush();
 const updating=queued.store.update(()=>({moodNote:'queued'}));await pendingWrite.promise;
 const controller=new AbortController(),signing=queued.store.loginGoogle({signal:controller.signal});await Promise.resolve();controller.abort();blockPending=false;releasePending.resolve();
 await updating;assert.equal((await signing).cancelled,true);await queued.flush();assert.equal(googleWrites,0);assert.equal(queued.disk.guest.moodNote,'queued');

 const firstStarted=deferred(),releaseFirst=deferred(),rollbackStarted=deferred(),releaseRollback=deferred();let saves=0;
 const h=harness({saveHook:async()=>{saves++;if(saves===1){firstStarted.resolve();await releaseFirst.promise}else if(saves===2){rollbackStarted.resolve();await releaseRollback.promise}}});await h.flush();
 const aborted=new AbortController(),pending=h.store.loginGoogle({signal:aborted.signal});await firstStarted.promise;aborted.abort();releaseFirst.resolve();await rollbackStarted.promise;
 const demo=h.store.enterDemo();releaseRollback.resolve();assert.equal((await pending).cancelled,true);await demo;await h.flush();
 assert.equal(h.store.sessionKind,'demo');assert.equal(h.disk.hasOnboarded,true);assert.equal(h.disk.activeAccountId,null);assert.equal(Object.keys(h.disk.accounts).length,0);assert.equal(saves,3);
});
