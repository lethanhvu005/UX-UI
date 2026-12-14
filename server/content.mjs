import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { NEWS, HANDBOOK, GIFTS } from '../src/data/content.js';
import { ApiError } from './gemini.mjs';

const fail=(status,code,message)=>{throw new ApiError(status,code,message);};
const kinds=['news','knowledge','reward'];
const groups=['recycle','voucher','fun','other'];
const clean=(value,max=2000,required=false)=>{
  if(typeof value!=='string'||value.length>max)fail(400,'INVALID_REQUEST','Nội dung không hợp lệ.');
  const s=value.trim();if(required&&!s)fail(400,'INVALID_REQUEST','Nội dung không được trống.');
  return s;
};
const safeId=id=>{if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,90}$/.test(id))fail(400,'INVALID_REQUEST','ID không hợp lệ.');return id;};
const itemView=row=>({id:row.id,kind:row.kind,title:row.title,description:row.description,image:row.image,cost:row.cost,category:row.category,published:!!row.published,updatedAt:row.updated_at,original:JSON.parse(row.original)});
export function createContentService({dbPath=':memory:'}={}){
  if(dbPath!==':memory:')mkdirSync(path.dirname(path.resolve(dbPath)),{recursive:true});
  const db=new DatabaseSync(dbPath);
  try{
    db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS managed_content (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('news','knowledge','reward')),
 title TEXT NOT NULL, description TEXT NOT NULL, image TEXT NOT NULL DEFAULT '',
 cost INTEGER NOT NULL DEFAULT 0, category TEXT NOT NULL DEFAULT 'recycle',
 published INTEGER NOT NULL DEFAULT 1, original TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS content_meta (key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS scan_events (id INTEGER PRIMARY KEY AUTOINCREMENT,created_at INTEGER NOT NULL);`);
    // Seed once, preserving edits and deletions on subsequent starts.
    if(!db.prepare("SELECT 1 FROM content_meta WHERE key='initial_content'").get()){
      db.exec('BEGIN IMMEDIATE');
      try{
        const insert=db.prepare('INSERT OR IGNORE INTO managed_content(id,kind,title,description,image,cost,category,published,original,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)');
        const time=Date.now();
        for(const x of NEWS)insert.run(x.id,'news',x.title,x.lead?.join('')||'',x.thumb||'',0,'recycle',1,JSON.stringify(x),time);
        for(const x of HANDBOOK)insert.run(x.id,'knowledge',x.name,x.desc||'',x.icon||'',0,'recycle',1,JSON.stringify(x),time);
        for(const [category,rows] of Object.entries(GIFTS))for(const x of rows)insert.run(x.id,'reward',x.name,x.desc||'',x.img||'',x.cost||0,category,1,JSON.stringify(x),time);
        db.prepare("INSERT INTO content_meta(key,value) VALUES('initial_content','1')").run();
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error;}
    }
  }catch(error){db.close();throw error;}
  const one=(sql,...params)=>db.prepare(sql).get(...params),all=(sql,...params)=>db.prepare(sql).all(...params);
  const rows=(publishedOnly=false)=>all('SELECT * FROM managed_content '+(publishedOnly?'WHERE published=1 ':'')+'ORDER BY updated_at DESC,id').map(itemView);
  function toPublic(){
    const result={news:[],knowledge:[],rewards:{recycle:[],voucher:[],fun:[],other:[]}};
    for(const row of rows(true)){
      const raw=row.original;
      if(row.kind==='news'){
        result.news.push({...raw,id:row.id,title:row.title,card:row.title===raw.title?raw.card:row.title,thumb:row.image||raw.thumb||'news_hero_1',hero:row.image||raw.hero||'news_hero_1',lead:['',row.description],leadMore:row.description===(raw.lead?.join('')||'')?raw.leadMore||'':'',managed:row.id.startsWith('managed_')||row.title!==raw.title||row.description!==(raw.lead?.join('')||'')||row.image!==(raw.thumb||'')});
      }else if(row.kind==='knowledge'){
        result.knowledge.push({...raw,id:row.id,name:row.title,title:row.title,icon:row.image||raw.icon||'hb_carton',img:row.image||raw.img||'hb_carton',desc:row.description,rules:raw.rules?.length?raw.rules:[row.description],donts:raw.donts?.length?raw.donts:[row.description],managed:row.id.startsWith('managed_')||row.title!==raw.name||row.description!==(raw.desc||'')});
      }else{
        result.rewards[row.category]?.push({...raw,id:row.id,name:row.title,desc:row.description,img:row.image||raw.img||'gift_pot',cost:row.cost,managed:row.id.startsWith('managed_')||row.title!==raw.name||row.cost!==raw.cost});
      }
    }
    return result;
  }
  function stats(){return {content:one('SELECT COUNT(*) n FROM managed_content').n,publishedContent:one('SELECT COUNT(*) n FROM managed_content WHERE published=1').n,scans:one('SELECT COUNT(*) n FROM scan_events').n};}
  function recordScan(){db.prepare('INSERT INTO scan_events(created_at) VALUES (?)').run(Date.now());}
  function normalize(input,kind){
    if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'INVALID_REQUEST','Nội dung không hợp lệ.');
    const title=clean(input.title,200,true),description=clean(input.description,5000,true),image=clean(input.image||'',300);
    if(image&&!/^[a-zA-Z][a-zA-Z0-9_]{0,79}$/.test(image)&&!/^https:\/\/[^\s]{1,280}$/.test(image))fail(400,'INVALID_REQUEST','Ảnh không hợp lệ.');
    const category=kind==='reward'?clean(input.category||'recycle',20):'recycle';
    if(kind==='reward'&&!groups.includes(category))fail(400,'INVALID_REQUEST','Nhóm quà không hợp lệ.');
    const cost=kind==='reward'?Number(input.cost):0;
    if(!Number.isSafeInteger(cost)||cost<0||cost>100000)fail(400,'INVALID_REQUEST','Số điểm không hợp lệ.');
    if(kind==='reward'&&cost<1)fail(400,'INVALID_REQUEST','Quà phải có giá điểm lớn hơn 0.');
    if(typeof input.published!=='boolean')fail(400,'INVALID_REQUEST','Trạng thái xuất bản không hợp lệ.');
    return {title,description,image,cost,category,published:input.published};
  }
  function create(input){
    if(!kinds.includes(input?.kind))fail(400,'INVALID_REQUEST','Loại nội dung không hợp lệ.');
    const data=normalize(input,input.kind),id='managed_'+randomBytes(12).toString('hex'),raw=input.kind==='news'?{id,tabs:['latest'],time:'3 phút đọc',views:'0',shares:'0',s1:[],s3:[],s4:[]}:
      input.kind==='knowledge'?{id,rules:[],donts:[],tips:[]}: {id};
    db.prepare('INSERT INTO managed_content VALUES (?,?,?,?,?,?,?,?,?,?)').run(id,input.kind,data.title,data.description,data.image,data.cost,data.category,Number(data.published),JSON.stringify(raw),Date.now());
    return {item:itemView(one('SELECT * FROM managed_content WHERE id=?',id))};
  }
  function update(id,input){
    id=safeId(id);
    const previous=one('SELECT * FROM managed_content WHERE id=?',id);
    if(!previous)fail(404,'NOT_FOUND','Không tìm thấy nội dung.');
    const data=normalize(input,previous.kind);
    db.prepare('UPDATE managed_content SET title=?,description=?,image=?,cost=?,category=?,published=?,updated_at=? WHERE id=?').run(data.title,data.description,data.image,data.cost,data.category,Number(data.published),Date.now(),id);
    return {item:itemView(one('SELECT * FROM managed_content WHERE id=?',id))};
  }
  function remove(id){id=safeId(id);if(!db.prepare('DELETE FROM managed_content WHERE id=?').run(id).changes)fail(404,'NOT_FOUND','Không tìm thấy nội dung.');return {ok:true};}
  return {list:()=>({items:rows()}),publicCatalog:toPublic,create,update,remove,stats,recordScan,close:()=>db.close()};
}
