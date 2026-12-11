import { groups } from '../groups.js';
const KEY = 'greensteps-state-v3';
const DB_NAME = 'greensteps-web';
let connection;
function open() {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  if (!connection) connection = new Promise((resolve,reject) => {
    const request = indexedDB.open(DB_NAME,1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return connection;
}
async function read(key) {
  const db=await open();
  if(!db) { const value=globalThis.localStorage?.getItem(key); return value ? JSON.parse(value) : null; }
  return new Promise((resolve,reject)=>{ const request=db.transaction('state').objectStore('state').get(key); request.onsuccess=()=>resolve(request.result??null); request.onerror=()=>reject(request.error); });
}
async function write(key,value) {
  const db=await open();
  if(!db) { if(!globalThis.localStorage) throw new Error('Trình duyệt không hỗ trợ lưu dữ liệu.'); localStorage.setItem(key,JSON.stringify(value)); return; }
  return new Promise((resolve,reject)=>{ const tx=db.transaction('state','readwrite'); tx.objectStore('state').put(value,key); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); tx.onabort=()=>reject(tx.error??new Error('Không lưu được dữ liệu.')); });
}
export async function loadAppData() { return { groups, saved: !!await read('commitment') }; }
export async function commitGreenLiving() { await write('commitment',true); }
export async function loadAppState() { return read(KEY); }
export async function saveAppState(s) { await write(KEY,s); }
