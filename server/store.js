/**
 * store.js — JSON 文件持久化（零依赖）
 */
const fs = require('node:fs');
const path = require('node:path');
const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const COLLECTIONS = ['questions','users','papers','records','favorites','mistakes','settings','feedback','sources','daily','documents','chunks','chapters','trash'];
const files = {};
COLLECTIONS.forEach(n => { files[n] = path.join(DATA_DIR, n + '.json'); });
function read(n){ try{ if(!fs.existsSync(files[n]))return[]; const t=fs.readFileSync(files[n],'utf8').trim(); return t?JSON.parse(t):[]; }catch(e){ console.error('[store]读'+n,e.message); return[]; } }
function write(n,a){ const t=files[n]+'.tmp'; fs.writeFileSync(t,JSON.stringify(a,null,2),'utf8'); fs.renameSync(t,files[n]); }
function upsert(n,item){ const a=read(n); const i=a.findIndex(x=>x.id===item.id); if(i>=0)a[i]=item; else a.unshift(item); write(n,a); return item; }
function remove(n,id){ const a=read(n),b=a.filter(x=>x.id!==id); write(n,b); return a.length!==b.length; }
function find(n,id){ return read(n).find(x=>x.id===id)||null; }
function nextId(p){ return p+'-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase(); }
module.exports={read,write,upsert,remove,find,nextId,DATA_DIR,COLLECTIONS};
