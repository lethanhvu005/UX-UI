import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { ApiError } from './gemini.mjs';
import { SAMPLE_COLLECTION_POINTS } from './collectionSeed.mjs';

const kinds = new Set(['litter_bin','recycling_container','recycling_centre','waste_disposal','collection_point']);
const materials = new Set(['paper','plastic','glass','metal','organic','batteries','electronics','textiles','general']);
const fail = (status, code, message) => { throw new ApiError(status, code, message); };
const text = (input, size, required = false) => {
  if (typeof input !== 'string' || input.length > size) fail(400,'INVALID_REQUEST','Dữ liệu địa điểm không hợp lệ.');
  const value = input.trim();
  if (required && !value) fail(400,'INVALID_REQUEST','Cần nhập tên và địa chỉ.');
  return value;
};
const safeId = id => {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,90}$/.test(id)) fail(400,'INVALID_REQUEST','Mã điểm không hợp lệ.');
  return id;
};
function normalize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400,'INVALID_REQUEST','Địa điểm không hợp lệ.');
  const name = text(input.name,120,true), addr = text(input.addr,300,true);
  const latitude = Number(input.latitude ?? input.coords?.latitude), longitude = Number(input.longitude ?? input.coords?.longitude);
  if (!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180) fail(400,'INVALID_REQUEST','Tọa độ không hợp lệ.');
  if (!kinds.has(input.kind)) fail(400,'INVALID_REQUEST','Loại điểm không hợp lệ.');
  if (!Array.isArray(input.materialIds)||input.materialIds.length>9||!input.materialIds.every(id=>materials.has(id))) fail(400,'INVALID_REQUEST','Loại rác không hợp lệ.');
  return {name,addr,latitude,longitude,kind:input.kind,materialIds:[...new Set(input.materialIds)],note:text(input.note ?? '',500),hours:text(input.hours ?? '',150),verified:input.verified === true,sample:input.sample === true};
}
const categories = {paper:'recycle',plastic:'recycle',glass:'recycle',metal:'recycle',organic:'organic',batteries:'hazardous',electronics:'hazardous',textiles:'reuse',general:'general'};
export function createCollectionPointService({dbPath=':memory:',adminToken=process.env.COLLECTION_POINTS_ADMIN_TOKEN || ''}={}) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(path.resolve(dbPath)),{recursive:true});
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS collection_points (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, addr TEXT NOT NULL,
 latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', hours TEXT NOT NULL DEFAULT '',
 verified INTEGER NOT NULL DEFAULT 0, sample INTEGER NOT NULL DEFAULT 0,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS waste_types (id TEXT PRIMARY KEY, label TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS point_waste_types (point_id TEXT NOT NULL REFERENCES collection_points(id) ON DELETE CASCADE, material_id TEXT NOT NULL REFERENCES waste_types(id), PRIMARY KEY(point_id,material_id));
CREATE TABLE IF NOT EXISTS point_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, point_id TEXT NOT NULL REFERENCES collection_points(id) ON DELETE CASCADE, status TEXT NOT NULL, note TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS point_images (id TEXT PRIMARY KEY, point_id TEXT NOT NULL REFERENCES collection_points(id) ON DELETE CASCADE, mime_type TEXT NOT NULL, image BLOB NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()));`);
    const names = {paper:'Giấy',plastic:'Nhựa',glass:'Thủy tinh',metal:'Kim loại',organic:'Hữu cơ',batteries:'Pin',electronics:'Điện tử',textiles:'Quần áo',general:'Rác thường'};
    for(const [id,label] of Object.entries(names)) db.prepare('INSERT OR IGNORE INTO waste_types(id,label) VALUES (?,?)').run(id,label);
    // Initial demo dataset. Never re-seed when an operator deletes all rows.
    const initialized = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='collection_meta'").get();
    if (!initialized) {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec('CREATE TABLE collection_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
        if (!db.prepare('SELECT 1 FROM collection_points LIMIT 1').get()) {
          for (const point of SAMPLE_COLLECTION_POINTS) {
            db.prepare('INSERT INTO collection_points(id,name,addr,latitude,longitude,kind,note,hours,verified,sample) VALUES (?,?,?,?,?,?,?, ?,0,1)').run(point.id,point.name,point.addr,point.latitude,point.longitude,point.kind,'Chưa xác minh vị trí hoặc loại rác tiếp nhận.','Chưa xác minh');
            for (const material of point.materials) db.prepare('INSERT INTO point_waste_types VALUES (?,?)').run(point.id,material);
          }
        }
        db.prepare('INSERT INTO collection_meta VALUES (?,?)').run('seed_version','1');
        db.exec('COMMIT');
      } catch(error) {db.exec('ROLLBACK');throw error;}
    }
  } catch(error){db.close();throw error;}
  const rows=()=>db.prepare('SELECT * FROM collection_points ORDER BY id LIMIT 5000').all();
  const cleanLegacyLabel = value => typeof value === 'string' ? value.replace(/Vị trí minh họa khu vực /g,'Khu vực ').replace(/Vị trí minh họa gần VKU/g,'Khu vực gần VKU').replace(/Điểm minh họa, /g,'').replace(/Dữ liệu mẫu để trải nghiệm bản đồ\./g,'').replace(/Vị trí và nhóm vật liệu chỉ minh họa;/g,'Vị trí và nhóm vật liệu chưa kiểm chứng;').replace(/Thùng mẫu /g,'Thùng rác ') : value;
  const view=row=>{
    const materialIds=db.prepare('SELECT material_id FROM point_waste_types WHERE point_id=? ORDER BY material_id').all(row.id).map(item=>item.material_id);
    return {id:row.id,source:'server',sample:!!row.sample,verified:!!row.verified,name:cleanLegacyLabel(row.name),addr:cleanLegacyLabel(row.addr),coords:{latitude:row.latitude,longitude:row.longitude},kind:row.kind,materialIds,categories:[...new Set(materialIds.map(id=>categories[id]))],acceptedMaterials:materialIds,acceptanceKnown:!!row.verified,hours:cleanLegacyLabel(row.hours),hoursVerified:false,note:cleanLegacyLabel(row.note),updatedAt:row.updated_at};
  };
  function authorized(auth) {
    const supplied = typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!adminToken || !supplied) fail(403,'FORBIDDEN','Không có quyền quản trị điểm thu gom.');
    const a=Buffer.from(supplied), b=Buffer.from(adminToken);
    if(a.length!==b.length || !timingSafeEqual(a,b)) fail(403,'FORBIDDEN','Không có quyền quản trị điểm thu gom.');
  }
  function store(id,input,update=false) {
    id=safeId(id);
    const point=normalize(input);
    db.exec('BEGIN IMMEDIATE');
    try {
      if(update) {
        const result=db.prepare('UPDATE collection_points SET name=?,addr=?,latitude=?,longitude=?,kind=?,note=?,hours=?,verified=?,sample=?,updated_at=unixepoch() WHERE id=?').run(point.name,point.addr,point.latitude,point.longitude,point.kind,point.note,point.hours,Number(point.verified),Number(point.sample),id);
        if(!result.changes) fail(404,'NOT_FOUND','Không tìm thấy điểm thu gom.');
        db.prepare('DELETE FROM point_waste_types WHERE point_id=?').run(id);
      } else {
        if(db.prepare('SELECT 1 FROM collection_points WHERE id=?').get(id))fail(409,'CONFLICT','Mã địa điểm đã tồn tại.');
        db.prepare('INSERT INTO collection_points(id,name,addr,latitude,longitude,kind,note,hours,verified,sample) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id,point.name,point.addr,point.latitude,point.longitude,point.kind,point.note,point.hours,Number(point.verified),Number(point.sample));
      }
      for(const material of point.materialIds)db.prepare('INSERT INTO point_waste_types(point_id,material_id) VALUES (?,?)').run(id,material);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    return {point:view(db.prepare('SELECT * FROM collection_points WHERE id=?').get(id))};
  }
  function handle({method,pathname,body,authorization,adminAuthorized=false}) {
    if(method==='GET' && pathname==='/api/collection-points')return {points:rows().map(view)};
    if(!adminAuthorized)authorized(authorization);
    if(method==='POST' && pathname==='/api/collection-points')return store('point_'+randomBytes(12).toString('hex'),body);
    const prefix='/api/collection-points/';
    if(!pathname.startsWith(prefix))fail(404,'NOT_FOUND','Đường dẫn không tồn tại.');
    const id=safeId(decodeURIComponent(pathname.slice(prefix.length)));
    if(method==='PUT')return store(id,body,true);
    if(method==='DELETE'){
      const result=db.prepare('DELETE FROM collection_points WHERE id=?').run(id);
      if(!result.changes)fail(404,'NOT_FOUND','Không tìm thấy điểm thu gom.');
      return {ok:true};
    }
    fail(405,'INVALID_REQUEST','Phương thức chưa được hỗ trợ.');
  }
  return {handle,adminStats:()=>({collectionPoints:db.prepare('SELECT COUNT(*) n FROM collection_points').get().n,verifiedPoints:db.prepare('SELECT COUNT(*) n FROM collection_points WHERE verified=1').get().n}),close:()=>db.close()};
}
