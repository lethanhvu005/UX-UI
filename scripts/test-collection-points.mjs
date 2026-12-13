import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createCollectionPointService } from '../server/collectionPoints.mjs';

const ADMIN='unit-test-admin-only-token';
const auth='Bearer '+ADMIN;
const point={name:'Điểm thu gom hữu cơ',addr:'Đà Nẵng',latitude:16.01,longitude:108.24,kind:'collection_point',materialIds:['organic'],note:'Kiểm tra thực tế',hours:'',verified:false,sample:false};
const request=(service,method,pathname='/api/collection-points',body,authorization)=>service.handle({method,pathname,body,authorization});

test('collection points seed once, sync after direct SQLite changes and preserve deletions',t=>{
  const folder=mkdtempSync(path.join(tmpdir(),'greensteps-collection-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const dbPath=path.join(folder,'collection.sqlite');
  let service=createCollectionPointService({dbPath,adminToken:ADMIN});
  t.after(()=>service?.close());
  const original=request(service,'GET').points;
  assert.equal(original.length,40);
  assert.ok(original.every(p=>p.sample && !p.verified && p.source==='server'));
  assert.ok(original.some(p=>p.materialIds.includes('organic')));
  service.close();service=null;
  const db=new DatabaseSync(dbPath);
  db.prepare('UPDATE collection_points SET name=? WHERE id=?').run('Thùng rác chỉnh từ SQLite','demo-bin-vku-01');
  db.prepare('DELETE FROM collection_points WHERE id=?').run('demo-bin-vku-02');
  db.close();
  service=createCollectionPointService({dbPath,adminToken:ADMIN});
  const refreshed=request(service,'GET').points;
  assert.equal(refreshed.length,39);
  assert.equal(refreshed.find(p=>p.id==='demo-bin-vku-01').name,'Thùng rác chỉnh từ SQLite');
  assert.ok(!refreshed.some(p=>p.id==='demo-bin-vku-02'));
});

test('collection points write API requires admin token and validates input',t=>{
  const service=createCollectionPointService({adminToken:ADMIN});
  t.after(()=>service.close());
  assert.throws(()=>request(service,'POST','/api/collection-points',point),e=>e.status===403);
  assert.throws(()=>request(service,'POST','/api/collection-points',point,'Bearer wrong'),e=>e.status===403);
  assert.throws(()=>request(service,'POST','/api/collection-points',{...point,latitude:100},auth),e=>e.status===400);
  const created=request(service,'POST','/api/collection-points',point,auth).point;
  assert.match(created.id,/^point_[a-f0-9]{24}$/);
  assert.deepEqual(created.materialIds,['organic']);
  assert.equal(created.verified,false);
  const updated=request(service,'PUT','/api/collection-points/'+created.id,{...point,name:'Đã kiểm tra',verified:true},auth).point;
  assert.equal(updated.name,'Đã kiểm tra');
  assert.equal(updated.verified,true);
  assert.equal(request(service,'DELETE','/api/collection-points/'+created.id,undefined,auth).ok,true);
  assert.ok(!request(service,'GET').points.some(p=>p.id===created.id));
});

test('admin token absent means read only even for clients submitting a token',t=>{
  const service=createCollectionPointService({adminToken:''});
  t.after(()=>service.close());
  assert.equal(request(service,'GET').points.length,40);
  assert.throws(()=>request(service,'POST','/api/collection-points',point,auth),e=>e.status===403);
});
