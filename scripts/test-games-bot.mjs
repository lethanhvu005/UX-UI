import assert from 'node:assert/strict';
import { appendGameResult, bestGameResult, bestMove, boardResult, computerMove, createGreenRound, DUCK_LEVELS, duckOpponentDistance, formatGameTime, gradeGreenRound, greenScore, GREEN_LEVELS, localDay, parseSchedule, seededRandom, shuffleItems, WASTE_BINS, WASTE_ITEMS } from '../src/services/gameLogic.js';
import { answerWasteQuestion, normalizeText } from '../src/services/recycleKnowledge.js';

assert.equal(boardResult(['X','X','X',null,'O',null,null,null,'O']).winner,'X');
assert.equal(boardResult(['X','O','X','O','X','O','O','X','O']).winner,'draw');
assert.equal(boardResult(Array(9).fill(null)),null);
assert.equal(bestMove(['O','O',null,'X','X',null,null,null,null]),2,'Computer takes a winning move');
assert.equal(bestMove(['X','X',null,null,'O',null,null,null,null]),2,'Computer blocks immediate loss');
let terminal=0;
function humanChoices(board) {
  const outcome=boardResult(board);
  if(outcome){assert.notEqual(outcome.winner,'X','Computer must never lose with perfect defence');terminal++;return;}
  board.forEach((cell,index)=>{
    if(cell)return;
    const next=board.map((v,i)=>i===index?'X':v);
    const result=boardResult(next);
    if(result){assert.notEqual(result.winner,'X');terminal++;return;}
    const move=bestMove(next);
    assert.ok(move>=0&&!next[move]);next[move]='O';humanChoices(next);
  });
}
humanChoices(Array(9).fill(null));
assert.equal(bestMove(['X','X','X','O','O',null,null,null,null]),-1,'Finished board cannot accept a move');
assert.equal(localDay(new Date(2026,0,1,0,0)),'2026-01-01');
assert.ok(parseSchedule('31/02/2027','20:00',0).error,'Reject invalid calendar day');
assert.ok(parseSchedule('29/02/2027','20:00',0).error,'Reject non-leap day');
assert.ok(parseSchedule('29/02/2028','20:00',0).date,'Accept leap day');
assert.ok(parseSchedule('01/01/2027','24:00',0).error,'Reject overflow hours');
assert.ok(parseSchedule('01/01/2020','20:00',Date.now()).error,'Reject past reminders');
assert.equal(appendGameResult([{id:'a',score:1}],{id:'a',score:2}).length,1,'Duplicate game record replaces prior one');
assert.equal(appendGameResult(Array.from({length:150},(_,i)=>({id:String(i)})),{id:'new'}).length,100);
assert.equal(normalizeText('  Đồ Nhựa  '),'do nhua');
assert.equal(answerWasteQuestion('PHAN LOAI NHUA').materialId,'plastic');
assert.equal(answerWasteQuestion('pin cũ').materialId,'battery');
assert.equal(answerWasteQuestion('thủy tinh').materialId,'glass');
assert.equal(answerWasteQuestion('hộp carton').materialId,'carton');
assert.equal(answerWasteQuestion('giày dép cũ').materialId,'clothes');
assert.equal(answerWasteQuestion('Mẹo tái sử dụng', 'paper').materialId,'paper','Follow-up uses last material');
assert.equal(answerWasteQuestion('Điểm thu gom gần đây').route,'map');
assert.ok(answerWasteQuestion('Bao nhiêu tấn rác trên thế giới?').text.includes('chưa có số liệu'));
assert.ok(answerWasteQuestion('kim tiêm y tế').text.includes('thu gom riêng'));
assert.ok(!answerWasteQuestion('abcxyz').materialId,'Unknown queries must not fabricate a classification');
for(let seed=1;seed<=100;seed++){
  for(let round=0;round<3;round++){
    const items=createGreenRound(round,seed);
    assert.equal(items.length,8);assert.equal(new Set(items.map(item=>item.id)).size,8,'Round items must be unique');
    for(const bin of WASTE_BINS)assert.ok(items.some(item=>item.group===bin.id),'Every round teaches all four groups');
    assert.deepEqual(items,createGreenRound(round,seed),'Seeded rounds must be reproducible');
    const correct=Object.fromEntries(items.map(item=>[item.id,item.group]));
    assert.deepEqual(gradeGreenRound(items,correct),{correct:8,wrong:[],complete:true});
    delete correct[items[0].id];assert.equal(gradeGreenRound(items,correct).complete,false);
    correct[items[0].id]='wrong';assert.equal(gradeGreenRound(items,correct).wrong[0].id,items[0].id);
  }
}
assert.equal(new Set(WASTE_ITEMS.map(item=>item.id)).size,WASTE_ITEMS.length);
assert.equal(GREEN_LEVELS.length,3);
assert.equal(greenScore(8,0,0),80);assert.equal(greenScore(8,2,25),81);assert.equal(greenScore(0,10,-1),0);
const original=[1,2,3,4];shuffleItems(original,seededRandom(20));assert.deepEqual(original,[1,2,3,4],'Shuffle does not mutate the source');
assert.equal(computerMove(['X','X',null,'O','O',null,null,null,null],{difficulty:'normal',computer:'X',human:'O'}),2,'Medium AI takes an immediate win as X');
assert.equal(computerMove(['O','O',null,'X',null,null,null,null,null],{difficulty:'normal',computer:'X',human:'O'}),2,'Medium AI blocks a loss as X');
assert.equal(computerMove(['X',null,null,null,null,null,null,null,null],{difficulty:'easy',random:()=>0}),1);
for(const difficulty of ['easy','normal','hard'])assert.equal(computerMove(['X','X','X',null,'O',null,null,null,'O'],{difficulty}),-1);
let humanOEndings=0;
function defendAsX(board){
  const out=boardResult(board);if(out){assert.notEqual(out.winner,'O');humanOEndings++;return;}
  board.forEach((cell,index)=>{
    if(cell)return;
    const next=board.map((v,i)=>i===index?'O':v);const end=boardResult(next);
    if(end){assert.notEqual(end.winner,'O');humanOEndings++;return;}
    const move=computerMove(next,{difficulty:'hard',computer:'X',human:'O'});assert.ok(move>=0&&!next[move]);next[move]='X';defendAsX(next);
  });
}
const first=Array(9).fill(null);first[computerMove(first,{difficulty:'hard',computer:'X',human:'O'})]='X';defendAsX(first);
for(const level of DUCK_LEVELS){
  let previous=0;
  for(let i=0;i<=1000;i++){const distance=duckOpponentDistance(level.botSeconds*i/1000,level);assert.ok(distance>=previous-1e-9&&distance<=level.target);previous=distance;}
  assert.equal(duckOpponentDistance(-20,level),0);assert.equal(duckOpponentDistance(level.botSeconds+20,level),level.target);
}
assert.equal(formatGameTime(125.9),'2:05');assert.equal(formatGameTime(-1),'0:00');assert.ok(parseSchedule(null,null).error);
assert.equal(bestGameResult([{id:'a',game:'duck',won:true,difficulty:'easy',durationMs:2500},{id:'b',game:'duck',won:true,difficulty:'easy',durationMs:2000},{id:'c',game:'duck',won:false,difficulty:'easy',durationMs:10}],'duck','easy').id,'b');
assert.equal(bestGameResult([{id:'a',game:'green',won:true,score:80},{id:'b',game:'green',won:true,score:100}],'green').id,'b');
console.log(`GAMES_BOT_TEST_SUCCESS: ${terminal+humanOEndings} perfect-defence XO endings for both sides; 300 balanced green rounds; grading, scoring, 3 duck paces, time/personal bests, dates, dedupe and handbook lookup.`);
