import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createGateway } from '../server/index.mjs';
import { createSocialService } from '../server/social.mjs';
import { createCommunityService } from '../server/community.mjs';
import { createCollectionPointService } from '../server/collectionPoints.mjs';
import { createContentService } from '../server/content.mjs';

const SETUP='4c7a8f2d1e6b9a03d5c8e1f4b7a9d2c6';
const pass='GreenSteps123456';
async function start(t){
  const dir=await mkdtemp(path.join(tmpdir(),'greensteps-admin-'));
  const social=createSocialService({dbPath:path.join(dir,'social.sqlite')});
  const community=createCommunityService({dbPath:path.join(dir,'community.sqlite')});
  const points=createCollectionPointService({dbPath:path.join(dir,'points.sqlite')});
  const content=createContentService({dbPath:path.join(dir,'content.sqlite')});
  const server=createGateway({social,community,collectionPoints:points,content,adminBootstrapToken:SETUP,socialLimitPerMinute:1000,socialAuthLimitPerMinute:1000});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{server.closeAllConnections();await new Promise(done=>server.close(done));social.close();community.close();points.close();content.close();await rm(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+server.address().port;
  const request=async(route,{method='GET',body,token}={})=>{
    const response=await fetch(base+route,{method,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:await response.json()};
  };
  const ok=async(route,options)=>{const r=await request(route,options);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;};
  const register=id=>ok('/api/social/register',{method:'POST',body:{name:id,email:id+'@example.test',password:pass}});
  return {request,ok,register,content};
}
test('admin permissions, bootstrap, moderation, points, catalog and blocked accounts',async t=>{
  const {request,ok,register,content}=await start(t);
  const user=await register('normal');
  const root=await register('root');
  const rootToken=root.session.token,userToken=user.session.token;
  const initial=await ok('/api/admin/setup-status',{token:userToken});
  assert.equal(initial.account.role,'user');
  assert.equal(initial.initialized,false);
  const forbidden=await request('/api/admin/dashboard',{token:userToken});
  assert.equal(forbidden.status,403);
  assert.equal((await request('/api/admin/bootstrap',{method:'POST',token:rootToken,body:{setupToken:'wrong'}})).status,403);
  const promoted=await ok('/api/admin/bootstrap',{method:'POST',token:rootToken,body:{setupToken:SETUP}});
  assert.equal(promoted.account.role,'admin');
  const current=await ok('/api/admin/setup-status',{token:rootToken});
  assert.equal(current.account.role,'admin');
  assert.equal(current.initialized,true);
  const normalStatus=await ok('/api/admin/setup-status',{token:userToken});
  assert.equal(normalStatus.account.role,'user');
  assert.equal(normalStatus.initialized,true);

  assert.equal((await request('/api/admin/bootstrap',{method:'POST',token:userToken,body:{setupToken:SETUP}})).status,409);
  assert.equal((await ok('/api/admin/users',{token:rootToken})).users.length,2);
  assert.equal((await request('/api/admin/points',{method:'POST',token:userToken,body:{action:'create',point:{}}})).status,403);
  assert.equal((await request('/api/admin/user',{method:'POST',token:rootToken,body:{id:root.account.id,role:'user'}})).status,409);

  const p={name:'Địa điểm kiểm chứng',addr:'Đà Nẵng',latitude:16,longitude:108.2,kind:'collection_point',materialIds:['organic'],verified:false,sample:false,note:'',hours:''};
  const created=await ok('/api/admin/points',{method:'POST',token:rootToken,body:{action:'create',point:p}});
  assert.equal(created.point.name,p.name);
  assert.equal((await ok('/api/collection-points')).points.some(x=>x.id===created.point.id),true);
  await ok('/api/admin/points',{method:'POST',token:rootToken,body:{action:'update',id:created.point.id,point:{...p,name:'Điểm đã xác minh',verified:true}}});
  assert.equal((await ok('/api/admin/points',{token:rootToken})).points.find(x=>x.id===created.point.id).verified,true);
  await ok('/api/admin/points',{method:'POST',token:rootToken,body:{action:'delete',id:created.point.id}});

  const post=await ok('/api/social/posts',{method:'POST',token:userToken,body:{clientId:'post-one',text:'Nội dung vi phạm',privacy:'public',images:[]}});
  const listing=await ok('/api/admin/posts',{token:rootToken});
  assert.ok(listing.items.find(x=>x.id===post.post.id));
  await ok('/api/admin/moderate',{method:'POST',token:rootToken,body:{kind:'posts',id:post.post.id}});
  assert.equal((await ok('/api/admin/posts',{token:rootToken})).items.length,0);

  const old=await ok('/api/catalog');assert.ok(old.news.length>0&&old.knowledge.length>0);
  const newItem={kind:'news',title:'Tin từ Admin',description:'Nội dung đã kiểm chứng',image:'news_hero_1',category:'recycle',cost:0,published:true};
  const createdNews=await ok('/api/admin/content',{method:'POST',token:rootToken,body:{action:'create',item:newItem}});
  assert.ok((await ok('/api/catalog')).news.some(x=>x.id===createdNews.item.id));
  await ok('/api/admin/content',{method:'POST',token:rootToken,body:{action:'update',id:createdNews.item.id,item:{...newItem,published:false}}});
  assert.ok(!(await ok('/api/catalog')).news.some(x=>x.id===createdNews.item.id));
  await ok('/api/admin/content',{method:'POST',token:rootToken,body:{action:'delete',id:createdNews.item.id}});
  assert.ok(!(await ok('/api/admin/content',{token:rootToken})).items.some(x=>x.id===createdNews.item.id));

  const stats=await ok('/api/admin/dashboard',{token:rootToken});
  assert.equal(stats.users,2);assert.ok(stats.collectionPoints>=40);assert.ok(stats.content>0);
  assert.equal(stats.scans,0);
  content.recordScan();assert.equal((await ok('/api/admin/dashboard',{token:rootToken})).scans,1);

  await ok('/api/admin/user',{method:'POST',token:rootToken,body:{id:user.account.id,blocked:true}});
  assert.equal((await request('/api/social/me',{token:userToken})).status,401);
  assert.equal((await request('/api/social/login',{method:'POST',body:{email:'normal@example.test',password:pass}})).status,403);
  await ok('/api/admin/user',{method:'POST',token:rootToken,body:{id:user.account.id,blocked:false}});
  assert.equal((await request('/api/social/me',{token:userToken})).status,401);
  const relogin=await ok('/api/social/login',{method:'POST',body:{email:'normal@example.test',password:pass}});
  assert.equal(relogin.account.role,'user');
});
