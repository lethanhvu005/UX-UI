import test from 'node:test';
import assert from 'node:assert/strict';
import { readAdminPayload,adminDashboardStats } from '../src/services/adminData.js';
test('Admin tabs reject stale payloads and dashboard never renders account objects',()=>{
  const account={id:'usr_01',name:'Test',email:'test@example.test',provider:'local',role:'admin',blocked:false,createdAt:'2026-01-01'};
  const response={key:'session|users?q=|1',tab:'users',payload:{users:[account]}};
  assert.equal(readAdminPayload(response,'session|dashboard|1','dashboard'),null);
  assert.equal(readAdminPayload(response,'session|users?q=|1','dashboard'),null);
  assert.deepEqual(readAdminPayload(response,'session|users?q=|1','users').users,[account]);
  assert.deepEqual(adminDashboardStats({users:[account],admins:{id:1},posts:null}).slice(0,3),[['Người dùng','—'],['Admin','—'],['Bài viết','—']]);
  assert.deepEqual(adminDashboardStats({users:2,admins:1,posts:0}).slice(0,3),[['Người dùng',2],['Admin',1],['Bài viết',0]]);
});
