import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import * as gateway from '../src/services/gemini.js';
import * as social from '../src/services/social.js';

let authSource = await readFile(new URL('../src/services/auth.js', import.meta.url), 'utf8');
authSource = authSource.replace("import * as Crypto from 'expo-crypto';", 'const Crypto = globalThis.__googleTestCrypto;');
for (const module of ['@noble/hashes/pbkdf2.js', '@noble/hashes/sha2.js', '@noble/hashes/utils.js']) authSource = authSource.replace(`'${module}'`, JSON.stringify(import.meta.resolve(module)));
globalThis.__googleTestCrypto = { getRandomBytesAsync: async n => webcrypto.getRandomValues(new Uint8Array(n)) };
const auth = await import(`data:text/javascript;base64,${Buffer.from(authSource).toString('base64')}`);
globalThis.__googleTestModules = { auth, gateway, social };
let clientSource = await readFile(new URL('../src/services/googleSignIn.js', import.meta.url), 'utf8');
clientSource = clientSource
  .replace("import Constants from 'expo-constants';", "const Constants = {executionEnvironment:'storeClient', appOwnership:'expo'};")
  .replace("import { Platform } from 'react-native';", "const Platform = {OS:'ios'};")
  .replace("import googleConfig from '../config/google.json';", "const googleConfig = {};")
  .replace("import { resolveGatewayUrl } from './gemini';", 'const { resolveGatewayUrl } = globalThis.__googleTestModules.gateway;')
  .replace("import { normalizeSocialAuth } from './social.js';", 'const { normalizeSocialAuth } = globalThis.__googleTestModules.social;')
  .replace("import { normalizeGoogleIdentity } from './auth';", 'const { normalizeGoogleIdentity } = globalThis.__googleTestModules.auth;');
// Importing the actual helper in an Expo-Go-shaped runtime must not initialize
// its dynamic native SDK dependency. No test calls Google or uses real tokens.
const client = await import(`data:text/javascript;base64,${Buffer.from(clientSource).toString('base64')}`);
const runtime = { platform:'ios', executionEnvironment:'standalone', appOwnership:null, iosClientId:'123-ios.apps.googleusercontent.com', webClientId:'123-web.apps.googleusercontent.com', bundleIdentifier:'com.greenlife.coursework', expectedBundleIdentifier:'com.greenlife.coursework' };
const verified = { provider:'google', sub:'subject-a', email:'same@example.com', emailVerified:true, name:'Tên đã xác minh', picture:'https://lh3.googleusercontent.com/demo-photo' };
const token = 'testHeader.testPayload.testSignature';
const baseUrl = 'https://api.example.com';
const ok = user => ({ok:true,status:200,json:async()=>({user})});
const sdk = extra => ({ GoogleSignin: { configure(){}, signIn:async()=>({type:'success',data:{idToken:token,user:{id:'untrusted-sdk-id',name:'SDK raw name'}}}), ...extra }, statusCodes:{SIGN_IN_CANCELLED:'CANCEL',IN_PROGRESS:'BUSY'} });
const deferred = () => { let resolve,reject; const promise=new Promise((a,b)=>{resolve=a;reject=b}); return {promise,resolve,reject}; };

test('Expo Go, web, unconfigured Android and mismatched configuration do not load the native SDK', async () => {
  assert.equal(client.googleSignInAvailability().code,'EXPO_GO');
  const blocked = [
    [{...runtime,executionEnvironment:'storeClient'},'EXPO_GO'],
    [{...runtime,platform:'web'},'WEB_UNSUPPORTED'],
    [{...runtime,platform:'android'},'ANDROID_CONFIG_REQUIRED'],
    [{...runtime,webClientId:''},'CONFIGURATION'],
    [{...runtime,webClientId:'999-web.apps.googleusercontent.com'},'CONFIGURATION'],
    [{...runtime,bundleIdentifier:'com.other.app'},'CONFIGURATION'],
  ];
  let loads=0,requests=0;
  for (const [value,code] of blocked) await assert.rejects(client.signInWithGoogle({runtime:value,loadSDK:async()=>{loads++;return sdk()},fetchImpl:async()=>{requests++;return ok(verified)}}),e=>e.code===code);
  assert.equal(loads,0);assert.equal(requests,0);
  await assert.rejects(client.signInWithGoogle(),e=>e.code==='EXPO_GO');
});

test('Only gateway-verified allowlisted identity reaches the store; tokens go only in the verifier POST', async () => {
  let configured,request;
  const user=await client.signInWithGoogle({runtime,baseUrl,loadSDK:async()=>sdk({configure:options=>configured=options}),fetchImpl:async(url,options)=>{request={url,options};return ok({...verified,idToken:'must-not-escape',accessToken:'must-not-escape'})}});
  assert.deepEqual(configured,{iosClientId:runtime.iosClientId,webClientId:runtime.webClientId,offlineAccess:false});
  assert.equal(request.url,baseUrl+'/api/auth/google');assert.deepEqual(JSON.parse(request.options.body),{idToken:token});
  assert.equal(request.options.credentials,'omit');assert.equal(request.options.redirect,'error');
  assert.deepEqual(user,verified);assert.equal(JSON.stringify(user).includes('must-not-escape'),false);assert.equal(user.sub,'subject-a');
});

test('Configured Android native build reaches the same verified gateway, never the untrusted SDK profile', async () => {
  const android = { ...runtime, platform:'android', androidPackage:'com.greenlife.coursework',
    expectedAndroidPackage:'com.greenlife.coursework', androidClientId:'123-android.apps.googleusercontent.com' };
  assert.equal(client.googleSignInAvailability(android).available,true);
  assert.equal(client.googleSignInAvailability({ ...android, androidClientId:'999-android.apps.googleusercontent.com' }).code,'ANDROID_CONFIG_REQUIRED');
  assert.equal(client.googleSignInAvailability({ ...android, androidPackage:'com.other' }).code,'ANDROID_CONFIG_REQUIRED');
  let config, request;
  const user = await client.signInWithGoogle({runtime:android,baseUrl,loadSDK:async()=>sdk({configure:options=>config=options}),
    fetchImpl:async(url,options)=>{request={url,options};return ok(verified)}});
  assert.deepEqual(config,{webClientId:android.webClientId,offlineAccess:false});
  assert.equal(request.url,baseUrl+'/api/auth/google');
  assert.deepEqual(JSON.parse(request.options.body),{idToken:token});
  assert.deepEqual(user,verified);
  let signedOut=false;
  await client.signOutGoogle({runtime:android,loadSDK:async()=>sdk({signOut:async()=>{signedOut=true;}})});
  assert.equal(signedOut,true);
});

test('Provider identity separates same-email accounts; local password/recovery/PIN cannot modify Google accounts', async () => {
  const local={id:'account_local',name:'Local user',email:verified.email,password:{},recovery:{},loginHistory:[]};
  const google=auth.createGoogleAccount({...verified,idToken:token,accessToken:'private'},null,{at:'2026-12-11T00:00:00Z'});
  const other=auth.createGoogleAccount({...verified,sub:'subject-b'});
  assert.notEqual(google.id,other.id);assert.notEqual(google.id,local.id);
  assert.equal(auth.findLocalAccount({[google.id]:google,[local.id]:local},verified.email),local);
  assert.equal(auth.findLocalAccount({[google.id]:google},verified.email),undefined);
  assert.equal(auth.accountProvider(local),'local');assert.equal(auth.publicAccount(google).provider,'google');assert.equal(auth.publicAccount(google).hasLocalPassword,false);
  const returning=auth.createGoogleAccount({...verified,name:'Tên khác từ Google',email:'new@example.com'},{...google,name:'Tên tự sửa',idToken:token,password:{hash:'invalid'},recovery:{hash:'invalid'}},{at:'2026-12-12T00:00:00Z'});
  assert.equal(returning.id,google.id);assert.equal(returning.name,'Tên tự sửa');assert.equal(returning.email,'new@example.com');assert.equal(returning.createdAt,google.createdAt);assert.equal(returning.loginHistory.length,2);
  for(const key of ['password','recovery','passcode','idToken','accessToken','refreshToken'])assert.equal(key in returning,false);
  assert.equal(await auth.verifyPassword(google,'NeverWorks9!'),false);
  await assert.rejects(auth.changeAccountPassword(google,'x','NewPassword9!'),/Google/);
  await assert.rejects(auth.recoverAccount(google,'x','NewPassword9!'),/Google/);
  await assert.rejects(auth.setAccountPasscode(google,'x','123456'),/mật mã/);
  assert.throws(()=>auth.createGoogleAccount(verified,local),/ghép/);
});

test('A shared Google session is accepted only from the verified gateway with a matching Google identity', async () => {
  const session = { token: 'synthetic_test_social_session_1234567890', expiresAt: new Date(Date.now() + 60000).toISOString() };
  const account = { id: 'usr_google', provider: 'google', name: verified.name, email: verified.email, avatar: 'av_nonla_big' };
  const result = await client.verifyGoogleIdToken(token, { baseUrl, fetchImpl: async () => ({ ok: true, json: async () => ({ user: verified, social: { account, session } }) }) });
  assert.equal(result.social.account.id, account.id); assert.equal(result.social.session.baseUrl, baseUrl); assert.equal('idToken' in result, false);
  for (const wrong of [{ ...account, provider: 'local' }, { ...account, email: 'other@example.com' }]) {
    await assert.rejects(client.verifyGoogleIdToken(token, { baseUrl, fetchImpl: async () => ({ ok: true, json: async () => ({ user: verified, social: { account: wrong, session } }) }) }), e => e.code === 'VERIFICATION_FAILED');
  }
});

test('Cancellation, missing token and native import/config errors cannot produce an identity', async () => {
  let requests=0;const fetchImpl=async()=>{requests++;return ok(verified)};
  await assert.rejects(client.signInWithGoogle({runtime,baseUrl,fetchImpl,loadSDK:async()=>sdk({signIn:async()=>({type:'cancelled',data:null})})}),e=>e.code==='CANCELLED');
  await assert.rejects(client.signInWithGoogle({runtime,baseUrl,fetchImpl,loadSDK:async()=>sdk({signIn:async()=>{throw {code:'CANCEL'}}})}),e=>e.code==='CANCELLED');
  await assert.rejects(client.signInWithGoogle({runtime,baseUrl,fetchImpl,loadSDK:async()=>sdk({signIn:async()=>({type:'success',data:{idToken:null}})})}),e=>e.code==='TOKEN_MISSING');
  await assert.rejects(client.signInWithGoogle({runtime,baseUrl,fetchImpl,loadSDK:async()=>sdk({configure(){throw new Error('native config failure')}})}),e=>e.code==='NATIVE_FAILED');
  await assert.rejects(client.signInWithGoogle({runtime,baseUrl,fetchImpl,loadSDK:async()=>{throw new Error('binding unavailable')}}),e=>e.code==='NATIVE_MODULE_MISSING');
  assert.equal(requests,0);
});

test('Verifier failures and unverified/bad identities are rejected without forwarding raw server messages', async () => {
  for(const value of [null,{...verified,provider:'other'},{...verified,sub:''},{...verified,emailVerified:false},{...verified,email:'invalid'}])await assert.rejects(client.verifyGoogleIdToken(token,{baseUrl,fetchImpl:async()=>ok(value)}),e=>e.code==='VERIFICATION_FAILED');
  const codes=[['GOOGLE_CONFIG_REQUIRED','SERVER_NOT_CONFIGURED'],['GOOGLE_INVALID_TOKEN','VERIFICATION_FAILED'],['GOOGLE_EMAIL_UNVERIFIED','EMAIL_UNVERIFIED'],['GOOGLE_TIMEOUT','TIMEOUT'],['GOOGLE_CANCELLED','CANCELLED'],['GOOGLE_UNAVAILABLE','NETWORK']];
  for(const [server,expected] of codes)await assert.rejects(client.verifyGoogleIdToken(token,{baseUrl,fetchImpl:async()=>({ok:false,status:401,json:async()=>({error:{code:server,message:'private diagnostic'}})})}),e=>e.code===expected&&!e.message.includes('private diagnostic'));
  await assert.rejects(client.verifyGoogleIdToken(token,{baseUrl:'http://public.example.com',fetchImpl:async()=>ok(verified)}),e=>e.code==='CONFIGURATION');
  await assert.rejects(client.verifyGoogleIdToken('not a token',{baseUrl,fetchImpl:async()=>ok(verified)}),e=>e.code==='TOKEN_MISSING');
  const unsafe=auth.normalizeGoogleIdentity({...verified,picture:'http://untrusted.example.com/a',accessToken:'private'});assert.equal(unsafe.picture,'');assert.equal('accessToken' in unsafe,false);
});

test('Aborted flows and gateway timeout return no identity and never verify a cancelled SDK response', async () => {
  let requests=0;const flow=deferred(),controller=new AbortController();
  const pending=client.signInWithGoogle({runtime,baseUrl,signal:controller.signal,loadSDK:async()=>sdk({signIn:()=>flow.promise}),fetchImpl:async()=>{requests++;return ok(verified)}});
  await Promise.resolve();await Promise.resolve();controller.abort();flow.resolve({type:'success',data:{idToken:token}});
  await assert.rejects(pending,e=>e.code==='CANCELLED');assert.equal(requests,0);
  await assert.rejects(client.verifyGoogleIdToken(token,{baseUrl,timeoutMs:5,fetchImpl:async(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}))}),e=>e.code==='TIMEOUT');
});

test('Hard deadline and cancellation settle even when fetch or JSON ignores AbortSignal', {timeout:2000}, async () => {
  const never=()=>new Promise(()=>{});
  await assert.rejects(client.verifyGoogleIdToken(token,{baseUrl,timeoutMs:5,fetchImpl:never}),e=>e.code==='TIMEOUT');
  await assert.rejects(client.verifyGoogleIdToken(token,{baseUrl,timeoutMs:5,fetchImpl:async()=>({ok:true,status:200,json:never})}),e=>e.code==='TIMEOUT');
  for(const fetchImpl of [never,async()=>({ok:true,status:200,json:never})]){
    const controller=new AbortController();
    const pending=client.verifyGoogleIdToken(token,{baseUrl,timeoutMs:1000,signal:controller.signal,fetchImpl});
    await Promise.resolve();controller.abort();await assert.rejects(pending,e=>e.code==='CANCELLED');
  }
});

test('Native logout cleanup finishes before another Google sign-in and skips an obsolete session', async () => {
  const loaded=deferred(),finished=deferred(),order=[];
  const out=client.signOutGoogle({runtime,loadSDK:()=>loaded.promise});
  const next=client.signInWithGoogle({runtime,baseUrl,loadSDK:async()=>sdk({configure(){order.push('configure')},signIn:async()=>{order.push('signIn');return {type:'success',data:{idToken:token}}}}),fetchImpl:async()=>ok(verified)});
  await Promise.resolve();assert.deepEqual(order,[]);
  loaded.resolve(sdk({signOut:async()=>{order.push('signOut');await finished.promise;order.push('signedOut')}}));
  await Promise.resolve();await Promise.resolve();assert.deepEqual(order,['signOut']);
  finished.resolve();await out;await next;assert.deepEqual(order,['signOut','signedOut','configure','signIn']);
  let current=true,calls=0;const staleModule=deferred();const stale=client.signOutGoogle({runtime,isCurrent:()=>current,loadSDK:()=>staleModule.promise});
  await Promise.resolve();current=false;staleModule.resolve(sdk({signOut:async()=>calls++}));await stale;assert.equal(calls,0);
  await client.signOutGoogle({runtime:{...runtime,executionEnvironment:'storeClient'},loadSDK:async()=>{throw new Error('must not import')}});
});
