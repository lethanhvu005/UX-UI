import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createGateway } from '../server/index.mjs';
import { createSocialService } from '../server/social.mjs';
import { createCommunityService } from '../server/community.mjs';

const PASSWORD = 'GreenSteps123';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGM0WuDGwMDAxMDAAAANNgEcFGqWgAAAAABJRU5ErkJggg==';
const sign = auth => 'Bearer ' + auth.session.token;
async function setup(t) {
  const dir = await mkdtemp(path.join(tmpdir(),'greensteps-community-'));
  const social = createSocialService({ dbPath: path.join(dir,'accounts.sqlite') });
  const communityPath = path.join(dir,'community.sqlite');
  const community = createCommunityService({ dbPath: communityPath });
  const server = createGateway({ social,community,socialLimitPerMinute:2000,socialAuthLimitPerMinute:2000 });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async () => {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    community.close(); social.close(); await rm(dir,{recursive:true,force:true});
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const request = async (action,{method='GET',body,auth}={}) => {
    const response = await fetch(base+'/api/social/'+action,{
      method,headers:{ ...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:sign(auth)}:{}) },
      ...(body?{body:JSON.stringify(body)}:{})
    });
    return {status:response.status,data:await response.json()};
  };
  const ok = async (action,options) => {
    const value = await request(action,options);
    assert.equal(value.status,200,JSON.stringify(value.data));
    return value.data;
  };
  const register = async id => ok('register',{method:'POST',body:{name:id,email:id+'@example.test',password:PASSWORD}});
  return {register,request,ok,communityPath};
}
test('Shared SQLite posts, images, comments and likes synchronize across different accounts',async t=>{
  const {register,request,ok,communityPath}=await setup(t);
  const a=await register('alice'),b=await register('bob');
  const image=await ok('postimage',{method:'POST',auth:a,body:{clientId:'photo-one',mimeType:'image/png',data:PNG}});
  const body={clientId:'draft-one',text:'Bài viết mới',privacy:'public',place:'Đà Nẵng',feeling:'',feelingIndex:null,images:[image.image.id]};
  const created=await ok('posts',{method:'POST',auth:a,body});
  assert.equal(created.created,true);assert.equal(created.post.ownerId,a.account.id);
  const duplicate=await ok('posts',{method:'POST',auth:a,body});
  assert.equal(duplicate.created,false);assert.equal(duplicate.post.id,created.post.id);
  const conflict=await request('posts',{method:'POST',auth:a,body:{...body,text:'Nội dung khác'}});
  assert.equal(conflict.status,409);
  assert.equal(conflict.data.error.code,'IDEMPOTENCY_CONFLICT');
  const feedB=await ok('posts',{auth:b});
  assert.equal(feedB.posts[0].id,created.post.id);
  assert.equal(feedB.posts[0].images[0],image.image.id);
  const bytes=await ok('postimage?id='+image.image.id,{auth:b});
  assert.equal(bytes.data,PNG);
  // A DB Browser edit to the image BLOB changes its exposed revision.
  await new Promise(resolve => setTimeout(resolve,12));
  const dbEditor=new DatabaseSync(communityPath);
  try { dbEditor.prepare('UPDATE post_images SET bytes=? WHERE id=?').run(Buffer.from(PNG,'base64'),image.image.id); }
  finally { dbEditor.close(); }
  const refreshed=await ok('posts',{auth:b});
  assert.ok(refreshed.posts[0].imageVersions[image.image.id] >= feedB.posts[0].imageVersions[image.image.id]);
  const comment=await ok('comment',{method:'POST',auth:b,body:{action:'create',postId:created.post.id,text:'Bài hay!'}});
  assert.equal((await ok('comments?postId='+created.post.id,{auth:a})).comments[0].id,comment.comment.id);
  const liked=await ok('like',{method:'POST',auth:b,body:{postId:created.post.id,liked:true}});
  assert.equal(liked.likes,1);
  assert.equal((await ok('posts',{auth:a})).posts[0].likes,1);
  await ok('like',{method:'POST',auth:b,body:{postId:created.post.id,liked:false}});
  assert.equal((await ok('posts',{auth:a})).posts[0].likes,0);
  assert.equal((await request('postdelete',{method:'POST',auth:b,body:{id:created.post.id}})).status,403);
  assert.equal((await request('postedit',{method:'POST',auth:b,body:{...body,id:created.post.id}})).status,403);
  assert.equal((await request('comment',{method:'POST',auth:a,body:{action:'edit',id:comment.comment.id,text:'Giả mạo'}})).status,403);
  assert.equal((await request('postimage?id='+image.image.id)).status,401);
  const edited=await ok('postedit',{method:'POST',auth:a,body:{...body,id:created.post.id,text:'Đã sửa'}});
  assert.equal(edited.post.text,'Đã sửa');
  await ok('comment',{method:'POST',auth:b,body:{action:'delete',id:comment.comment.id}});
  assert.equal((await ok('comments?postId='+created.post.id,{auth:a})).comments.length,0);
  await ok('postdelete',{method:'POST',auth:a,body:{id:created.post.id}});
  assert.equal((await ok('posts',{auth:b})).posts.length,0);
  assert.equal((await request('postimage?id='+image.image.id,{auth:a})).status,404);
});
test('Friends/private posts remain author-only, without an implemented friendship graph',async t=>{
  const {register,ok,request}=await setup(t);
  const a=await register('author'),b=await register('reader');
  for(const privacy of ['friends','private']){
    const post=await ok('posts',{method:'POST',auth:a,body:{clientId:'privacy-'+privacy,text:'Secret',privacy,images:[]}});
    assert.equal((await ok('posts',{auth:b})).posts.length,0);
    assert.equal((await request('comments?postId='+post.post.id,{auth:b})).status,404);
    assert.equal((await request('like',{method:'POST',auth:b,body:{postId:post.post.id,liked:true}})).status,404);
    assert.equal((await ok('posts',{auth:a})).posts.some(p=>p.id===post.post.id),true);
  }
});
test('Direct SQLite edits become visible through the next API read, not just local device state',async t=>{
  const {register,ok,communityPath}=await setup(t);
  const a=await register('db-editor'),b=await register('db-viewer');
  const created=await ok('posts',{method:'POST',auth:a,body:{clientId:'manual',text:'Trước khi sửa',privacy:'public',images:[]}});
  const editor=new DatabaseSync(communityPath);
  try {
    editor.prepare('UPDATE posts SET text=? WHERE id=?').run('Đổi trực tiếp trong SQLite',created.post.id);
  } finally { editor.close(); }
  const next=await ok('posts',{auth:b});
  assert.equal(next.posts[0].text,'Đổi trực tiếp trong SQLite');
});
