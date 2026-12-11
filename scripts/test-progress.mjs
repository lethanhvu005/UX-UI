import test from 'node:test';
import assert from 'node:assert/strict';
import { claimReward, checkIn, nextCheckin, redeem, saveScan, filterHistory, scanSummary, localDay } from '../src/services/progress.js';
import { createProfile, migrateEnvelope, mergeProfile } from '../src/data/state.js';
const profile=()=>createProfile({id:'test',name:'Test',email:'test@example.com'});
test('Rewards are idempotent and original state remains unchanged',()=>{
 const state=profile();const first=claimReward(state,{id:'game:day',points:3,label:'Chơi'});assert.equal(first.state.points,3);assert.equal(state.points,0);
 assert.equal(claimReward(first.state,{id:'game:day',points:3,label:'Chơi'}).ok,false);
 assert.equal(claimReward(state,{id:'bad',points:-2,label:'bad'}).ok,false);
});
test('Check-in once per local day; streak crosses month/year and resets after a missed day',()=>{
 let state=checkIn(profile(),new Date(2026,11,31,23,59)).state;
 assert.equal(state.points,2);assert.equal(checkIn(state,new Date(2026,11,31)).ok,false);
 state=checkIn(state,new Date(2027,0,1,0,1)).state;assert.equal(state.checkinStreak,2);
 state=checkIn(state,new Date(2027,0,3)).state;assert.equal(state.checkinStreak,1);
 assert.equal(checkIn(state,new Date(2027,0,2)).ok,false);
});
test('A 7-day cycle awards the right day and progresses to day 1',()=>{
 let state=profile();for(let i=1;i<=7;i++)state=checkIn(state,new Date(2026,10,i)).state;
 assert.equal(state.points,30);assert.equal(nextCheckin(state,new Date(2026,10,7)).index,6);
 assert.equal(nextCheckin(state,new Date(2026,10,8)).index,0);
});
test('Gift redemption has nonnegative balance, real ledger and retry protection',()=>{
 const state={...profile(),points:100,total:100};const gift={id:'gift',name:'Chậu',cost:80,img:'gift_pot'};
 const first=redeem(state,gift,'receipt-1');assert.equal(first.state.points,20);assert.equal(first.state.total,100);assert.equal(first.state.history[0][2],-80);
 assert.equal(redeem(first.state,gift,'receipt-1').duplicate,true);assert.equal(redeem(first.state,gift,'receipt-2').ok,false);
});
test('Date filters use calendar boundaries, exclude future dates and do not slice rows',()=>{
 const rows=[['01/11/2026','old',5],['01/12/2026','month',5],['06/12/2026','lastWeek',5],['07/12/2026','monday',5],['11/12/2026','today',5],['12/12/2026','future',5],['31/02/2026','invalid',5]];
 assert.deepEqual(filterHistory(rows,'week',new Date(2026,11,11)).map(x=>x[1]),['monday','today']);
 assert.equal(filterHistory(rows,'month',new Date(2026,11,11)).length,4);
});
test('Only confirmed known scans count and measurements are optional',()=>{
 const first=saveScan(profile(),{id:'photo1',materialId:'battery',category:'organic',label:'Pin',weightKg:null},new Date(2026,11,7));
 assert.equal(first.state.scans[0].category,'hazardous');assert.equal(first.points,5);
 assert.equal(saveScan(first.state,{id:'photo1',materialId:'battery'}).duplicate,true);
 assert.equal(saveScan(first.state,{id:'x',materialId:'unknown'}).ok,false);
 assert.equal(saveScan(first.state,{id:'x',materialId:'plastic',weightKg:-1}).ok,false);
 const second=saveScan(first.state,{id:'photo2',materialId:'plastic',weightKg:1.25},new Date(2026,11,8));
 const stats=scanSummary(second.state.scans,new Date(2026,11,11));assert.equal(stats.weight,1.25);assert.equal(stats.weighed,1);assert.equal(stats.weekCount,2);assert.equal(stats.totals.hazardous,1);
});
test('Legacy data migrates without dropping user points, and profiles do not share arrays',()=>{
 const old={points:195,total:360,user:{name:'Cũ',pass:'old plaintext'},history:[['11/12/2026','test',5]]};
 const env=migrateEnvelope(old);assert.equal(env.guest.points,195);assert.equal(env.guest.user.name,'Cũ');assert.equal(env.guest.user.pass,undefined);assert.equal(env.activeAccountId,null);
 const a=profile(),b=profile();a.posts.push({id:'a'});assert.equal(b.posts.length,0);assert.equal(a.notifications.length,0);
 assert.equal(mergeProfile({points:-10,total:-20},null).points,0);
});
