import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { ApiError } from './gemini.mjs';
import { decodeMedia } from './social.mjs';

// Separate, editable SQLite file. All screens read this central database.
const identifier = prefix => prefix + '_' + randomBytes(12).toString('hex');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const reject = (status, code, message) => { throw new ApiError(status, code, message); };
const invalid = () => reject(400, 'INVALID_REQUEST', 'Thông tin bài viết chưa hợp lệ.');
const forbidden = () => reject(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa nội dung này.');
const missing = () => reject(404, 'NOT_FOUND', 'Không tìm thấy nội dung.');
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const clean = (value, max, required = false) => {
  if (typeof value !== 'string' || value.length > max) invalid();
  const text = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (required && !text) invalid();
  return text;
};
const key = (value, prefix) => {
  if (typeof value !== 'string' || !new RegExp('^' + prefix + '_[a-f0-9]{24}$').test(value)) invalid();
  return value;
};
const date = stamp => new Date(stamp).toISOString();
const privacyInput = value => {
  if (!['public','friends','private'].includes(value)) invalid();
  return value;
};
const pageSize = value => {
  const n = value == null ? 40 : Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 50) invalid();
  return n;
};
const number = (value, lower, upper) => {
  if (!Number.isInteger(value) || value < lower || value > upper) invalid();
  return value;
};

export function createCommunityService({ dbPath = ':memory:', now = () => Date.now() } = {}) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec([
      'PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;',
      'CREATE TABLE IF NOT EXISTS posts (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL, name TEXT NOT NULL, avatar TEXT NOT NULL, client_id TEXT NOT NULL, text TEXT NOT NULL, privacy TEXT NOT NULL CHECK(privacy IN (\'public\',\'friends\',\'private\')), feeling TEXT NOT NULL DEFAULT \'\', feeling_index INTEGER, place TEXT NOT NULL DEFAULT \'\', created_at INTEGER NOT NULL, edited_at INTEGER, UNIQUE(owner_id,client_id));',
      'CREATE INDEX IF NOT EXISTS posts_recent ON posts(seq DESC);',
      'CREATE INDEX IF NOT EXISTS posts_owner ON posts(owner_id,seq DESC);',
      'CREATE TABLE IF NOT EXISTS post_images (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, client_id TEXT NOT NULL, post_id TEXT REFERENCES posts(id) ON DELETE CASCADE, mime_type TEXT NOT NULL, size INTEGER NOT NULL, bytes BLOB NOT NULL, digest TEXT NOT NULL, created_at INTEGER NOT NULL, position INTEGER NOT NULL DEFAULT 0, modified_at INTEGER, UNIQUE(owner_id,client_id));',
      'CREATE INDEX IF NOT EXISTS post_images_post ON post_images(post_id,position);',
      'CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, owner_id TEXT NOT NULL, name TEXT NOT NULL, avatar TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, edited_at INTEGER);',
      'CREATE INDEX IF NOT EXISTS comments_post ON comments(post_id,created_at,id);',
      'CREATE TABLE IF NOT EXISTS comment_likes (comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE, account_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(comment_id,account_id));',
      'CREATE TABLE IF NOT EXISTS likes (post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, account_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(post_id,account_id));',
    ].join('\n'));
    // Existing installations may already have a database from an earlier version.
    const columns = db.prepare('PRAGMA table_info(post_images)').all().map(column => column.name);
    if (!columns.includes('modified_at')) db.exec('ALTER TABLE post_images ADD COLUMN modified_at INTEGER;');
    if (!db.prepare('PRAGMA table_info(comments)').all().some(c=>c.name==='parent_id')) db.exec('ALTER TABLE comments ADD COLUMN parent_id TEXT REFERENCES comments(id) ON DELETE SET NULL;');
    db.exec('CREATE INDEX IF NOT EXISTS comments_parent ON comments(parent_id);');
    db.exec("CREATE TRIGGER IF NOT EXISTS community_image_touch AFTER UPDATE OF bytes,mime_type ON post_images BEGIN UPDATE post_images SET modified_at=CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) WHERE id=NEW.id; END;");
  } catch (error) { db.close(); throw error; }
  const one = (sql, ...values) => db.prepare(sql).get(...values);
  const all = (sql, ...values) => db.prepare(sql).all(...values);
  const run = (sql, ...values) => db.prepare(sql).run(...values);
  const transaction = work => {
    db.exec('BEGIN IMMEDIATE');
    try { const data = work(); db.exec('COMMIT'); return data; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  const getPost = id => one('SELECT * FROM posts WHERE id=?', id);
  // There is no real friendship relationship yet. "Friends" and "private"
  // are author-only, never silently treated as public.
  const allowed = (actor, post) => post && (post.privacy === 'public' || post.owner_id === actor.id);
  const requirePost = (actor, value, write = false) => {
    const post = getPost(key(value, 'post'));
    if (!post || !allowed(actor, post)) missing();
    if (write && post.owner_id !== actor.id) forbidden();
    return post;
  };
  const view = (actor, row) => ({
    id: row.id, ownerId: row.owner_id, name: row.name, avatar: row.avatar,
    text: row.text, privacy: row.privacy, feeling: row.feeling, feelingIndex: row.feeling_index,
    place: row.place, createdAt: date(row.created_at), editedAt: row.edited_at == null ? null : date(row.edited_at),
    images: all('SELECT id FROM post_images WHERE post_id=? ORDER BY position,id', row.id).map(image => image.id),
    // Exposing a revision lets clients invalidate their image cache when the
    // binary is edited directly in DB Browser, without re-downloading each poll.
    imageVersions: Object.fromEntries(all('SELECT id,COALESCE(modified_at,created_at) AS version FROM post_images WHERE post_id=?',row.id).map(image => [image.id,image.version])),
    likes: one('SELECT COUNT(*) AS n FROM likes WHERE post_id=?', row.id).n,
    isLiked: !!one('SELECT 1 FROM likes WHERE post_id=? AND account_id=?', row.id, actor.id),
    commentCount: one('SELECT COUNT(*) AS n FROM comments WHERE post_id=?', row.id).n,
    isMine: row.owner_id === actor.id,
  });
  const commentView = (actor,row) => ({
    id: row.id, postId: row.post_id, parentId: row.parent_id || null, ownerId: row.owner_id,
    likes: one('SELECT COUNT(*) n FROM comment_likes WHERE comment_id=?',row.id).n,
    isLiked: !!one('SELECT 1 FROM comment_likes WHERE comment_id=? AND account_id=?',row.id,actor.id),
    name: row.name, avatar: row.avatar, text: row.text,
    createdAt: date(row.created_at), editedAt: row.edited_at == null ? null : date(row.edited_at),
  });
  function postInput(body) {
    if (!isObject(body) || body.ownerId !== undefined || body.name !== undefined || body.avatar !== undefined) invalid();
    const text = clean(body.text || '', 3000);
    const privacy = privacyInput(body.privacy);
    const feeling = clean(body.feeling || '', 120);
    const place = clean(body.place || '', 100);
    const feelingIndex = body.feelingIndex == null ? null : number(body.feelingIndex, 0, 7);
    const images = body.images || [];
    if (!Array.isArray(images) || images.length > 9 || new Set(images).size !== images.length) invalid();
    for (const image of images) key(image, 'cimg');
    if (!text && !images.length) invalid();
    return { text, privacy, feeling, place, feelingIndex, images };
  }
  function imageOwnership(actor, images, postId = null) {
    for (const imageId of images) {
      const image = one('SELECT owner_id,post_id FROM post_images WHERE id=?', imageId);
      if (!image || image.owner_id !== actor.id || (image.post_id && image.post_id !== postId)) forbidden();
    }
  }
  function setImages(actor, postId, images) {
    imageOwnership(actor, images, postId);
    run('UPDATE post_images SET post_id=NULL WHERE post_id=?', postId);
    images.forEach((image, position) => run('UPDATE post_images SET post_id=?,position=? WHERE id=? AND owner_id=?', postId, position, image, actor.id));
  }
  function list(actor, query) {
    const limit = pageSize(query.get('limit'));
    const before = query.get('before');
    let rows;
    if (before != null) {
      const n = Number(before);
      if (!Number.isSafeInteger(n) || n <= 0) invalid();
      rows = all("SELECT * FROM posts WHERE (privacy='public' OR owner_id=?) AND seq<? ORDER BY seq DESC LIMIT ?", actor.id, n, limit + 1);
    } else rows = all("SELECT * FROM posts WHERE privacy='public' OR owner_id=? ORDER BY seq DESC LIMIT ?", actor.id, limit + 1);
    return { posts: rows.slice(0,limit).map(row => view(actor,row)), hasMore: rows.length > limit, nextCursor: rows.length > limit ? rows[limit-1].seq : null };
  }
  function create(actor, body) {
    const payload = postInput(body), clientId = clean(body.clientId || '',100,true);
    if (!/^[a-zA-Z0-9_.:-]+$/.test(clientId)) invalid();
    return transaction(() => {
      const previous = one('SELECT * FROM posts WHERE owner_id=? AND client_id=?', actor.id, clientId);
      if (previous) {
        const images = all('SELECT id FROM post_images WHERE post_id=? ORDER BY position,id',previous.id).map(row => row.id);
        const same = previous.text === payload.text && previous.privacy === payload.privacy
          && previous.feeling === payload.feeling && previous.place === payload.place
          && previous.feeling_index === payload.feelingIndex
          && JSON.stringify(images) === JSON.stringify(payload.images);
        if (!same) reject(409,'IDEMPOTENCY_CONFLICT','Bài đăng đã thay đổi. Hãy gửi lượt mới.');
        return { post: view(actor,previous), created:false };
      }
      imageOwnership(actor,payload.images);
      const id = identifier('post'), at = now();
      run('INSERT INTO posts(id,owner_id,name,avatar,client_id,text,privacy,feeling,feeling_index,place,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        id, actor.id, actor.name, actor.avatar, clientId, payload.text, payload.privacy, payload.feeling, payload.feelingIndex, payload.place, at);
      setImages(actor,id,payload.images);
      return { post: view(actor,getPost(id)), created: true };
    });
  }
  function edit(actor, body) {
    if (!isObject(body)) invalid();
    const post = requirePost(actor,body.id,true), payload = postInput(body);
    return transaction(() => {
      imageOwnership(actor,payload.images,post.id);
      run('UPDATE posts SET text=?,privacy=?,feeling=?,feeling_index=?,place=?,edited_at=? WHERE id=? AND owner_id=?',
        payload.text,payload.privacy,payload.feeling,payload.feelingIndex,payload.place,now(),post.id,actor.id);
      setImages(actor,post.id,payload.images);
      return { post: view(actor,getPost(post.id)) };
    });
  }
  function remove(actor, body) {
    if (!isObject(body)) invalid();
    const post = requirePost(actor,body.id,true);
    run('DELETE FROM posts WHERE id=? AND owner_id=?',post.id,actor.id);
    return { ok: true };
  }
  function comments(actor, query) {
    const post = requirePost(actor,query.get('postId'));
    const rows = all('SELECT * FROM comments WHERE post_id=? ORDER BY created_at,id LIMIT 200',post.id);
    return { comments: rows.map(row=>commentView(actor,row)) };
  }
  function comment(actor, body) {
    if (!isObject(body) || !['create','edit','delete'].includes(body.action)) invalid();
    if (body.action === 'create') {
      const post = requirePost(actor,body.postId);
      const text = clean(body.text,1000,true), id = identifier('comment');
      const parentId=body.parentId==null?null:key(body.parentId,'comment');
      if(parentId){
        const parent=one('SELECT id,post_id,parent_id FROM comments WHERE id=?',parentId);
        if(!parent || parent.post_id!==post.id || parent.parent_id)invalid();
      }
      run('INSERT INTO comments(id,post_id,owner_id,name,avatar,text,created_at,parent_id) VALUES(?,?,?,?,?,?,?,?)',id,post.id,actor.id,actor.name,actor.avatar,text,now(),parentId);
      return { comment: commentView(actor,one('SELECT * FROM comments WHERE id=?',id)) };
    }
    const id = key(body.id,'comment'), row = one('SELECT * FROM comments WHERE id=?',id);
    if (!row) missing();
    requirePost(actor,row.post_id);
    if (row.owner_id !== actor.id) forbidden();
    if (body.action === 'delete') {
      run('DELETE FROM comments WHERE id=? AND owner_id=?',id,actor.id);
      return { ok: true };
    }
    const text = clean(body.text,1000,true);
    run('UPDATE comments SET text=?,edited_at=? WHERE id=? AND owner_id=?',text,now(),id,actor.id);
    return { comment: commentView(actor,one('SELECT * FROM comments WHERE id=?',id)) };
  }
  function commentLike(actor,body){
    if(!isObject(body)||typeof body.liked!=='boolean')invalid();
    const id=key(body.id,'comment'),row=one('SELECT * FROM comments WHERE id=?',id);
    if(!row)missing();requirePost(actor,row.post_id);
    if(body.liked)run('INSERT OR IGNORE INTO comment_likes(comment_id,account_id,created_at) VALUES(?,?,?)',id,actor.id,now());
    else run('DELETE FROM comment_likes WHERE comment_id=? AND account_id=?',id,actor.id);
    return {id,likes:one('SELECT COUNT(*) n FROM comment_likes WHERE comment_id=?',id).n,liked:body.liked};
  }
  function like(actor, body) {
    if (!isObject(body) || typeof body.liked !== 'boolean') invalid();
    const post = requirePost(actor,body.postId);
    if (body.liked) run('INSERT OR IGNORE INTO likes(post_id,account_id,created_at) VALUES(?,?,?)',post.id,actor.id,now());
    else run('DELETE FROM likes WHERE post_id=? AND account_id=?',post.id,actor.id);
    return { postId:post.id,liked:body.liked,likes:one('SELECT COUNT(*) AS n FROM likes WHERE post_id=?',post.id).n };
  }
  function uploadImage(actor, body) {
    if (!isObject(body)) invalid();
    // An upload abandoned by the composer must not consume the quota forever.
    run('DELETE FROM post_images WHERE post_id IS NULL AND created_at<?',now()-24*60*60*1000);
    const clientId = clean(body.clientId,100,true);
    if (!/^[a-zA-Z0-9_.:-]+$/.test(clientId)) invalid();
    const image = decodeMedia({kind:'image',mimeType:body.mimeType,data:body.data});
    const checksum = digest(image.bytes);
    return transaction(() => {
      const prior = one('SELECT * FROM post_images WHERE owner_id=? AND client_id=?',actor.id,clientId);
      if (prior) {
        if (prior.digest !== checksum || prior.mime_type !== image.mimeType) reject(409,'IDEMPOTENCY_CONFLICT','Ảnh đã tải lên có nội dung khác.');
        return { image:{id:prior.id,mimeType:prior.mime_type,size:prior.size} };
      }
      const used = one('SELECT COALESCE(SUM(size),0) AS n FROM post_images WHERE owner_id=?',actor.id).n;
      if (used + image.bytes.length > 60*1024*1024) reject(413,'STORAGE_LIMIT','Đã dùng hết dung lượng ảnh cộng đồng.');
      const id = identifier('cimg');
      run('INSERT INTO post_images(id,owner_id,client_id,mime_type,size,bytes,digest,created_at) VALUES(?,?,?,?,?,?,?,?)',
        id,actor.id,clientId,image.mimeType,image.bytes.length,image.bytes,checksum,now());
      return { image:{id,mimeType:image.mimeType,size:image.bytes.length} };
    });
  }
  function image(actor, query) {
    const id = key(query.get('id'),'cimg'), row = one('SELECT * FROM post_images WHERE id=?',id);
    if (!row || (row.post_id ? !allowed(actor,getPost(row.post_id)) : row.owner_id !== actor.id)) missing();
    return { media:{ id:row.id,kind:'image',mimeType:row.mime_type,size:row.size },data:Buffer.from(row.bytes).toString('base64') };
  }
  function handle({ method,pathname,query=new URLSearchParams(),body,actor }) {
    if (!actor?.id) reject(401,'AUTH_REQUIRED','Đăng nhập để sử dụng Cộng đồng.');
    const action = pathname.slice('/api/social/'.length);
    if (method === 'GET' && action === 'posts') return list(actor,query);
    if (method === 'POST' && action === 'posts') return create(actor,body);
    if (method === 'POST' && action === 'postedit') return edit(actor,body);
    if (method === 'POST' && action === 'postdelete') return remove(actor,body);
    if (method === 'GET' && action === 'comments') return comments(actor,query);
    if (method === 'POST' && action === 'comment') return comment(actor,body);
    if (method === 'POST' && action === 'commentlike') return commentLike(actor,body);
    if (method === 'POST' && action === 'like') return like(actor,body);
    if (method === 'POST' && action === 'postimage') return uploadImage(actor,body);
    if (method === 'GET' && action === 'postimage') return image(actor,query);
    missing();
  }
  function syncProfile(accountId,name,avatar) {
    transaction(()=>{
      run('UPDATE posts SET name=?,avatar=? WHERE owner_id=?',name,avatar,accountId);
      run('UPDATE comments SET name=?,avatar=? WHERE owner_id=?',name,avatar,accountId);
    });
  }
  function adminStats(){
    return {posts:one('SELECT COUNT(*) n FROM posts').n,comments:one('SELECT COUNT(*) n FROM comments').n};
  }
  function adminList(kind){
    if(kind==='posts')return {items:all('SELECT id,owner_id,name,text,privacy,created_at FROM posts ORDER BY seq DESC LIMIT 200').map(x=>({id:x.id,ownerId:x.owner_id,name:x.name,text:x.text,privacy:x.privacy,createdAt:x.created_at}))};
    if(kind==='comments')return {items:all('SELECT id,post_id,owner_id,name,text,created_at FROM comments ORDER BY created_at DESC LIMIT 200').map(x=>({id:x.id,postId:x.post_id,ownerId:x.owner_id,name:x.name,text:x.text,createdAt:x.created_at}))};
    reject(400,'INVALID_REQUEST','Danh mục nội dung không hợp lệ.');
  }
  function adminRemove(kind,id){
    if(!['posts','comments'].includes(kind)||typeof id!=='string'||id.length>120)reject(400,'INVALID_REQUEST','Yêu cầu quản trị không hợp lệ.');
    const table=kind==='posts'?'posts':'comments';
    const result=run('DELETE FROM '+table+' WHERE id=?',id);
    if(!result.changes)reject(404,'NOT_FOUND','Không tìm thấy nội dung.');
    return {ok:true};
  }
  return { handle, syncProfile, adminStats, adminList, adminRemove, dbPath, close: () => db.close() };
}
