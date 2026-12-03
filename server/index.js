/**
 * IPD 考试与培训平台 · 全栈服务（Node 原生 http，零依赖）
 * 启动：node server/index.js
 */
const http=require('node:http'), fs=require('node:fs'), path=require('node:path');
const {execFile,spawn}=require('node:child_process');
const {URL}=require('node:url');
const store=require('./store'), quiz=require('./quiz'), ai=require('./ai'), badges=require('./badges');
const attributeCause=quiz.attributeCause, CAUSE_META=quiz.CAUSE_META;
const PORT=Number(process.env.PORT||3200);
const PUBLIC=path.join(__dirname,'..','public');
// Python 路径自动探测；无 Python 时 OCR 功能优雅降级，不影响其他功能
const {execFileSync}=require('node:child_process');
function detectPython(){
  const candidates=['/Users/wangzainiunaiwangwangwang/.workbuddy/binaries/python/envs/default/bin/python','python3','python'];
  for(const c of candidates){
    try{
      if(c.startsWith('/')){if(fs.existsSync(c))return c;}
      else{execFileSync(c,['--version'],{stdio:'ignore'});return c;}
    }catch(e){}
  }
  return '';
}
const PYTHON_BIN=detectPython();
const OCR_SCRIPT=path.join(__dirname,'ocr.py');
// OCR 异步任务进度表（内存，任务结束保留一段时间供前端确认）
const OCR_TASKS=new Map();
function ocrTaskGC(){const t=Date.now();for(const [k,v] of OCR_TASKS){if(v.doneAt&&t-v.doneAt>10*60*1000)OCR_TASKS.delete(k);}}
setInterval(ocrTaskGC,60000).unref();
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};

function send(res,status,body,type='application/json; charset=utf-8',extraHeaders={}){
  res.writeHead(status,Object.assign({'Content-Type':type,'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'},extraHeaders));
  res.end(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body));
}
const ok=(r,d)=>send(r,200,d), fail=(r,m,c=400)=>send(r,c,{error:m});
/* 解析各题型分值：scores 对象优先，缺省用 fallback(单一分值)，再回退默认 2 */
const SCORE_TYPES=['single','multiple','judge','fill'];
function parseScores(scores,fallback){
  const base=Number(fallback)>0?Number(fallback):quiz.SCORE_PER_QUESTION;
  const out={};
  SCORE_TYPES.forEach(t=>{
    const v=scores&&Number(scores[t])>0?Number(scores[t]):base;
    out[t]=Math.max(1,Math.min(100,v));
  });
  return out;
}
function scoresFullScore(counts,scores){
  return SCORE_TYPES.reduce((a,t)=>a+(Number(counts&&counts[t])||0)*scores[t],0);
}
function parseBody(req,maxBytes=8e6){return new Promise((res,rej)=>{let b='';req.on('data',c=>{b+=c;if(b.length>maxBytes)rej(new Error('请求体过大'));});req.on('end',()=>{try{res(b?JSON.parse(b):{});}catch(e){rej(new Error('JSON解析失败'));}});req.on('error',rej);});}
/* 文本切片：按空行分段 → 段内按句切，单条 ≤ 400 字，保留段序 */
function splitChunks(text,maxLen=400){
  const paragraphs=String(text||'').split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
  const out=[];
  paragraphs.forEach((para,pi)=>{
    const sentences=para.split(/(?<=[。！？；!?;])/).map(s=>s.trim()).filter(Boolean);
    let buf='';
    sentences.forEach(s=>{
      if((buf+s).length>maxLen&&buf){out.push({text:buf,para:pi+1});buf=s;}
      else buf+=s;
    });
    if(buf)out.push({text:buf,para:pi+1});
  });
  return out;
}
/* 文件名归一化：去扩展名 + 去「副本 / copy / (1)」等复制后缀，用于把副本识别为同一数据源 */
function normDocName(n){
  let s=String(n||'').trim().toLowerCase().replace(/\.(pdf|txt|md|csv|docx?)$/i,'');
  let prev;
  do{
    prev=s;
    s=s.replace(/[\s\-_—]*(副本|拷贝|复本|copy)(?:\s*\(\d+\))?$/i,'')
       .replace(/[\s\-_—]*\(\d+\)$/,'');
  }while(s!==prev);
  return s.replace(/[\s\-_—]+/g,'');
}
function matchSourceByName(n){
  const k=normDocName(n);if(!k)return null;
  return (store.read('sources')||[]).find(s=>normDocName(s.name)===k)||null;
}
function serveStatic(p,res){
  let rel=p==='/'?'/index.html':p;
  const f=path.join(PUBLIC,path.normalize(rel).replace(/^(\.\.[/\\])+/,''));
  if(!f.startsWith(PUBLIC))return fail(res,'非法路径',403);
  if(!fs.existsSync(f)||!fs.statSync(f).isFile())return fail(res,'不存在',404);
  const ext=path.extname(f);
  const noCache=['.html','.js','.css'].includes(ext)?{'Cache-Control':'no-store, no-cache, must-revalidate','Pragma':'no-cache','Expires':'0'}:{};
  send(res,200,fs.readFileSync(f),MIME[ext]||'application/octet-stream',noCache);
}

/* 初始化种子用户 */
function ensureUsers(){
  if(store.read('users').length)return;
  const users=[
    {id:'u_admin',name:'培训管理员',role:'admin',dept:'数字产品部',password:'admin123',phone:'13900001003'},
    {id:'u_wangwei',name:'王伟',role:'employee',dept:'数字产品部',password:'123456',phone:'15865432356'},
    {id:'u_lily',name:'李丽',role:'employee',dept:'研发中心',password:'123456',phone:'13900001004'},
    {id:'u_zhang',name:'张强',role:'employee',dept:'制造中心',password:'123456',phone:'13900001002'},
    {id:'u_leader',name:'培训负责人',role:'leader',dept:'人力资源部',password:'leader123',phone:'13900001001'}
  ];
  users.forEach(u=>store.upsert('users',{...u,createdAt:'2026-11-19'}));
}
ensureUsers();

/* 后台执行 OCR：流式读 stderr 更新逐页进度，完成后切片入库 */
function runOCRTask(taskId,buf,name,createdBy){
  const t=OCR_TASKS.get(taskId);
  if(!t)return;
  const tmp=path.join(require('node:os').tmpdir(),'ipd_ocr_'+taskId+'.pdf');
  try{
    fs.writeFileSync(tmp,buf);
    if(!PYTHON_BIN){t.status='error';t.error='当前环境未安装 Python，PDF OCR 不可用，请改用「粘贴文本切片」';t.doneAt=Date.now();try{fs.unlinkSync(tmp);}catch(e){}return;}
    t.status='recognizing';
    const child=spawn(PYTHON_BIN,[OCR_SCRIPT,tmp,'--dpi','150']);
    t._child=child;t._tmp=tmp;t.progress=t.page||0;
    let stdout='',stderr='';
    child.stdout.on('data',d=>{stdout+=d.toString();});
    child.stderr.on('data',d=>{
      const s=d.toString();stderr+=s;
      // [OCR] 第N/M页 X字 累计Ys
      const m=s.match(/第(\d+)\/(\d+)页\s+(\d+)字/);
      if(m){t.page=+m[1];t.total=+m[2];t.chars=+m[3];}
    });
    child.on('error',err=>{t.status='error';t.error='OCR 进程启动失败：'+err.message;t.doneAt=Date.now();try{fs.unlinkSync(tmp);}catch(e){}});
    child.on('close',code=>{
      // 已被用户取消：不再入库、不覆盖状态
      if(t.cancelled){try{fs.unlinkSync(tmp);}catch(e){}return;}
      try{
        if(code!==0)throw new Error('OCR 失败：'+(stderr||'').slice(-300));
        const pages=String(stdout||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{try{return JSON.parse(l);}catch(e){return null;}}).filter(x=>x&&x.text&&x.text.length>=8);
        if(!pages.length)throw new Error('OCR 未识别到有效文字，请确认 PDF 清晰，或改用「粘贴文本切片」');
        const id=store.nextId('DOC');
        const totalChars=pages.reduce((a,x)=>a+x.chars,0);
        store.upsert('documents',{id,name,type:'pdf',enabled:true,ocr:true,desc:'OCR 识别 '+pages.length+' 页，共 '+totalChars+' 字',createdAt:new Date().toISOString(),createdBy,size:totalChars});
        pages.forEach(pg=>{
          const sentences=pg.text.split(/(?<=[。！？；!?;\n])/).map(s=>s.trim()).filter(Boolean);
          let pieces=[],cur='';
          sentences.forEach(s=>{if((cur+s).length>400&&cur){pieces.push(cur);cur=s;}else cur+=s;});
          if(cur)pieces.push(cur);
          pieces.forEach(txt=>store.upsert('chunks',{id:store.nextId('CH'),docId:id,idx:store.read('chunks').filter(c=>c.docId===id).length+1,text:txt,page:pg.page,doc:name}));
        });
        const cnt=store.read('chunks').filter(c=>c.docId===id).length;
        t.status='done';t.page=t.total=pages.length;t.result={id,name,chunkCount:cnt,pages:pages.length,chars:totalChars};
      }catch(e){
        t.status='error';t.error=e.message||String(e);
      }finally{
        t.doneAt=Date.now();
        try{fs.unlinkSync(tmp);}catch(e){}
      }
    });
  }catch(e){t.status='error';t.error=e.message||String(e);t.doneAt=Date.now();try{fs.unlinkSync(tmp);}catch(e){}}
}

async function api(req,res,url){
  const p=url.pathname,m=req.method,seg=p.split('/').filter(Boolean).slice(1);
  const q=url.searchParams;

  // 健康检查（供 Render 等云平台的 health check / 保活探测使用；不读数据、秒回）
  if(p==='/api/health'&&m==='GET'){
    return ok(res,{ok:true,service:'ipd-exam-platform',time:Date.now()});
  }

  // 元信息
  if(p==='/api/meta'&&m==='GET'){
    const qs=store.read('questions').filter(q=>q.enabled!==false);
    // 按章节×题型的真实题数（供章节练习显示「本章 N 题」，不写死）
    const chapterTypeCounts={};
    qs.forEach(q=>{
      const c=q.chapter||'综合', t=q.type||'single';
      if(!chapterTypeCounts[c])chapterTypeCounts[c]={single:0,multiple:0,judge:0,fill:0};
      if(chapterTypeCounts[c][t]!==undefined)chapterTypeCounts[c][t]++;
    });
    const fromBank=[...new Set(qs.map(x=>x.chapter))];
    // 题库已有章节保持原顺序在前；「纯新增、题库里还没有题」的章节按创建时间追加到末尾
    const declaredAll=store.read('chapters')||[];
    const extra=declaredAll
      .filter(x=>x.name&&!fromBank.includes(x.name))
      .sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')))
      .map(x=>x.name);
    const chapters=[...new Set([...fromBank,...extra])];
    return ok(res,{total:qs.length,chapters,types:[...new Set(qs.map(x=>x.typeName))],chapterTypeCounts});
  }

  // ===== 勋章体系 =====
  if(p==='/api/badges'&&m==='GET'){
    const uid=q.get('userId')||'';
    const r=badges.compute(uid);
    return ok(res,{...r,allBadges:badges.BADGES});
  }

  // ===== AI 智能出题（可配置大模型 / 离线引擎降级）=====
  if(p==='/api/ai/status'&&m==='GET'){
    return ok(res, ai.config());
  }
  // 知识源库：数据源列表 + 真实统计（题数/章节/事实条数）
  if(p==='/api/sources'&&m==='GET'){
    // 数据源统一来自知识库文档（documents），与知识管理页保持一致
    const docs=store.read('documents').filter(d=>d.enabled!==false);
    const qs=store.read('questions');
    const chunks=store.read('chunks');
    const facts=ai.factsFromBank().length;
    const chapters=new Set(qs.map(q=>q.chapter)).size;
    return ok(res,docs.map(d=>({
      id:d.id,name:d.name,type:d.type||'text',enabled:true,
      desc:d.desc||'',size:d.size||0,createdAt:d.createdAt||'',
      questionCount:qs.filter(q=>!q.sourceDoc||q.sourceDoc===d.name).length,
      chunkCount:chunks.filter(c=>c.docId===d.id).length,
      chapterCount:chapters, factCount:facts,
      pages:d.ocr?Number(String(d.desc||'').match(/识别\s*(\d+)\s*页/)?.[1]||0):(d.type==='pdf'?91:undefined)
    })));
  }
  // ===== 知识管理：文档登记 + 文本切片 =====
  // 存量种子：用题库 sourceQuote（来自 IPD考试.pdf）生成知识文档，仅首次执行
  function ensureSeedKnowledge(){
    if((store.read('settings')||[]).some(x=>x.id==='kn_seed'))return;
    const qs=store.read('questions')||[];
    const src=(store.read('sources')||[])[0];
    if(!qs.length||!src)return;
    const seen=new Set(),items=[];
    qs.forEach(q=>{
      const txt=String(q.sourceQuote||'').trim();if(!txt||txt.length<8)return;
      const key=q.sourcePage+'|'+txt;if(seen.has(key))return;seen.add(key);
      items.push({txt,page:q.sourcePage||0});
    });
    if(!items.length)return;
    const id=store.nextId('DOC');
    store.upsert('documents',{id,name:src.name,type:'pdf',enabled:true,seed:true,desc:'由题库原文引用（sourceQuote）自动归集，共 '+items.length+' 条切片',createdAt:new Date().toISOString(),createdBy:'system',size:items.reduce((a,x)=>a+x.txt.length,0)});
    items.forEach((it,i)=>store.upsert('chunks',{id:store.nextId('CH'),docId:id,idx:i+1,text:it.txt,page:it.page,doc:src.name,seed:true}));
    store.upsert('settings',{id:'kn_seed',done:true,at:new Date().toISOString()});
    console.log('[知识管理] 已归集存量文档：'+src.name+'，'+items.length+' 条切片');
  }
  ensureSeedKnowledge();
  if(p==='/api/knowledge'&&m==='GET'){
    const docs=store.read('documents'),chunks=store.read('chunks');
    return ok(res,docs.map(d=>({...d,chunkCount:chunks.filter(c=>c.docId===d.id).length})));
  }
  if((p==='/api/knowledge/upload'||p==='/api/knowledge/paste')&&m==='POST'){
    const b=await parseBody(req);
    const text=String(b.text||'').trim();
    if(!text)return fail(res,'文本不能为空');
    const name=String(b.name||'').trim()||('粘贴文本-'+new Date().toLocaleDateString('zh-CN'));
    const rawDocId=String(b.docId||'').trim();
    let doc=rawDocId?store.find('documents',rawDocId):null;
    if(rawDocId&&!doc)return fail(res,'目标文档不存在');
    if(doc){
      // 只允许手动粘贴型文档追加：文件/OCR 类切片是源文件的一次性投影，不接受混入手打文字
      if(doc.type!=='paste')return fail(res,'该文档不支持追加文本，请新建粘贴文档');
    }else{
      if(store.read('documents').some(d=>d.name===name))return fail(res,'同名文档已存在');
    }
    const parts=splitChunks(text);
    if(!parts.length)return fail(res,'未切出有效内容');
    let id,base=0;
    if(doc){
      id=doc.id;
      base=store.read('chunks').filter(c=>c.docId===id).length;
      store.upsert('documents',{...doc,size:(Number(doc.size)||0)+text.length,updatedAt:new Date().toISOString()});
    }else{
      id=store.nextId('DOC');
      store.upsert('documents',{id,name,type:b.type||'text',enabled:true,createdAt:new Date().toISOString(),createdBy:b.createdBy||'',size:text.length});
    }
    parts.forEach((c,i)=>store.upsert('chunks',{id:store.nextId('CH'),docId:id,idx:base+i+1,text:c.text,para:c.para,doc:doc?doc.name:name}));
    return ok(res,{id,name:doc?doc.name:name,chunkCount:parts.length,totalChunks:base+parts.length,appended:!!doc});
  }
  // PDF 上传：扫描件无文字层，按文件名匹配已知数据源，用题库原文归集切片（幂等）
  if(p==='/api/knowledge/pdf'&&m==='POST'){
    const b=await parseBody(req);
    const uploadName=String(b.name||'').trim();
    if(!uploadName)return fail(res,'文件名不能为空');
    const src=matchSourceByName(uploadName);
    const name=src?src.name:uploadName; // 副本统一按数据源规范名归集，避免重复文档
    const existing=store.read('documents').find(d=>d.name===name||d.sourceName===uploadName);
    if(existing){
      const cnt=store.read('chunks').filter(c=>c.docId===existing.id).length;
      return ok(res,{id:existing.id,name:existing.name,chunkCount:cnt,already:true});
    }
    if(!src)return fail(res,'扫描版 PDF 无法自动提取文字；该文档未在数据源中登记，请用「粘贴文本切片」录入');
    const seen=new Set(),items=[];
    (store.read('questions')||[]).forEach(q=>{
      if(q.sourceDoc&&q.sourceDoc!==name)return;
      const txt=String(q.sourceQuote||'').trim();if(!txt||txt.length<8)return;
      const key=(q.sourcePage||0)+'|'+txt;if(seen.has(key))return;seen.add(key);
      items.push({txt,page:q.sourcePage||0});
    });
    if(!items.length)return fail(res,'该数据源暂无可归集的原文，请用「粘贴文本切片」');
    const id=store.nextId('DOC');
    store.upsert('documents',{id,name,type:'pdf',enabled:true,desc:'扫描件按题库原文归集，共 '+items.length+' 条切片',createdAt:new Date().toISOString(),createdBy:b.createdBy||'',size:items.reduce((a,x)=>a+x.txt.length,0)});
    items.forEach((it,i)=>store.upsert('chunks',{id:store.nextId('CH'),docId:id,idx:i+1,text:it.txt,page:it.page,doc:name}));
    return ok(res,{id,name,chunkCount:items.length});
  }
  // PDF 真 OCR（异步任务）：接收 base64 → 立即返回 taskId → 后台 Python 逐页识别 → 前端轮询进度
  if(p==='/api/knowledge/ocr-upload'&&m==='POST'){
    const b=await parseBody(req,60e6);
    const name=String(b.name||'扫描文档.pdf').trim();
    if(!b.base64)return fail(res,'文件内容为空');
    let buf;try{buf=Buffer.from(b.base64,'base64');}catch(e){return fail(res,'文件解码失败');}
    if(buf.length>40e6)return fail(res,'PDF 超过 40MB，请先压缩或拆分为多个文件');
    const taskId=store.nextId('OCR');
    OCR_TASKS.set(taskId,{status:'preparing',name,page:0,total:0,chars:0,startedAt:Date.now(),doneAt:0,result:null,error:''});
    // 后台异步执行，不阻塞响应
    setImmediate(()=>runOCRTask(taskId,buf,name,b.createdBy||''));
    return ok(res,{taskId,name});
  }
  // 轮询 OCR 进度（过滤 _child/_tmp 等内部字段，避免进程对象被序列化）
  if(p==='/api/knowledge/ocr-progress'&&m==='GET'){
    const id=q.get('taskId')||'';
    const t=OCR_TASKS.get(id);
    if(!t)return fail(res,'任务不存在或已过期',404);
    const {_child,_tmp,...pub}=t;
    return ok(res,{...pub,elapsed:Math.round((Date.now()-t.startedAt)/1000)});
  }
  // OCR 暂停 / 继续 / 取消
  if(p==='/api/knowledge/ocr-control'&&m==='POST'){
    const b=await parseBody(req);
    const t=OCR_TASKS.get(String(b.taskId||''));
    if(!t)return fail(res,'任务不存在或已过期',404);
    if(t.status==='done'||t.status==='error'||t.status==='cancelled')return fail(res,'任务已结束，无法操作');
    const child=t._child;
    if(!child)return fail(res,'任务尚未开始渲染');
    const act=String(b.action||'');
    if(act==='pause'){
      if(t.status==='paused')return ok(res,{status:'paused'});
      try{child.kill('SIGSTOP');t.status='paused';}catch(e){return fail(res,'暂停失败：'+e.message);}
      return ok(res,{status:'paused'});
    }
    if(act==='resume'){
      if(t.status!=='paused')return ok(res,{status:t.status});
      try{child.kill('SIGCONT');t.status='recognizing';}catch(e){return fail(res,'继续失败：'+e.message);}
      return ok(res,{status:'recognizing'});
    }
    if(act==='cancel'){
      t.cancelled=true;t.status='cancelled';t.doneAt=Date.now();
      try{child.kill('SIGKILL');}catch(e){}
      try{if(t._tmp)fs.unlinkSync(t._tmp);}catch(e){}
      return ok(res,{status:'cancelled'});
    }
    return fail(res,'未知操作');
  }
  if(p.startsWith('/api/knowledge/')&&p.endsWith('/chunks')&&m==='GET'){
    const id=p.slice('/api/knowledge/'.length,-'/chunks'.length);
    const doc=store.find('documents',id);if(!doc)return fail(res,'文档不存在',404);
    return ok(res,store.read('chunks').filter(c=>c.docId===id).sort((a,b)=>a.idx-b.idx));
  }
  if(p.startsWith('/api/knowledge/')&&m==='DELETE'){
    const id=p.slice('/api/knowledge/'.length);
    if(!store.find('documents',id))return fail(res,'文档不存在',404);
    store.remove('documents',id);
    store.write('chunks',store.read('chunks').filter(c=>c.docId!==id));
    return ok(res,{deleted:id});
  }
  if(p==='/api/ai/generate'&&m==='POST'){
    const b=await parseBody(req);
    const num=Math.min(20,Math.max(1,Number(b.num)||5));
    const type=['single','multiple','judge','fill'].includes(b.type)?b.type:'single';
    const ids=Array.isArray(b.sourceIds)?b.sourceIds:[];
    const sourceDocs=ids.length?store.read('documents').filter(d=>ids.includes(d.id)&&d.enabled!==false).map(d=>d.name):store.read('documents').filter(d=>d.name==='IPD考试.pdf').map(d=>d.name);
    try{
      const r=await ai.generate({chapter:b.chapter||'',type,num,counts:b.counts||null,sourceDocs});
      return ok(res,r);
    }catch(e){return fail(res,'AI 出题失败：'+(e.message||e),500);}
  }

  // ===== 自然语言问答：检索题库原文 → 分点作答 → 点赞点踩反馈 =====
  if(p==='/api/ai/ask'&&m==='POST'){
    const b=await parseBody(req);
    const question=String(b.question||'').trim();
    if(!question)return fail(res,'请输入问题');
    if(question.length>300)return fail(res,'问题过长，请控制在 300 字以内');
    const answerMode=['knowledge','web','smart'].includes(b.answerMode)?b.answerMode:'knowledge';
    try{return ok(res,await ai.ask(question,answerMode));}
    catch(e){return fail(res,'问答失败：'+(e.message||e),500);}
  }
  if(p==='/api/ai/feedback'&&m==='POST'){
    const b=await parseBody(req);
    const vote=b.vote==='up'?'up':(b.vote==='down'?'down':'');
    if(!vote||!b.question)return fail(res,'反馈参数不完整');
    const row={id:store.nextId('FB'),question:String(b.question).slice(0,300),vote,
      userId:b.userId||'',answer:String(b.answer||'').slice(0,500),
      reason:String(b.reason||'').slice(0,60),detail:String(b.detail||'').slice(0,1000),
      createdAt:new Date().toISOString()};
    return ok(res,store.upsert('feedback',row));
  }
  if(p==='/api/ai/feedback/stats'&&m==='GET'){
    const all=store.read('feedback');
    return ok(res,{total:all.length,up:all.filter(x=>x.vote==='up').length,down:all.filter(x=>x.vote==='down').length});
  }

  // 登录：仅支持手机号 + 密码（演示用，明文密码仅Demo）；姓名不作为登录账号
  if(p==='/api/login'&&m==='POST'){
    const b=await parseBody(req);
    const phone=String(b.phone||'').trim();
    if(!phone)return fail(res,'请输入手机号',401);
    const u=store.read('users').find(x=>x.password===b.password&&String(x.phone||'').trim()===phone);
    return u?ok(res,{id:u.id,name:u.name,role:u.role,roles:u.roles||[u.role],dept:u.dept,system:u.system||'',phone:u.phone||''}):fail(res,'手机号或密码错误',401);
  }
  if(p==='/api/users'&&m==='GET')return ok(res,store.read('users').map(({password,...x})=>x));

  /* ===== 账号体系：强密码 / 多角色 / 成员管理 / 角色权限 ===== */
  // 强密码：≥8位，且同时含大写、小写、数字、特殊符号
  function pwdError(pwd){
    const s=String(pwd||'');
    if(s.length<8)return '密码至少 8 位';
    if(!/[A-Z]/.test(s))return '必须包含大写字母';
    if(!/[a-z]/.test(s))return '必须包含小写字母';
    if(!/\d/.test(s))return '必须包含数字';
    if(!/[^A-Za-z0-9]/.test(s))return '必须包含特殊符号';
    return '';
  }
  // 校验当前用户是否具某角色（多角色）
  function hasRole(u,roles){if(!u)return false;const rs=u.roles||[u.role];return roles.some(r=>rs.includes(r));}
  // 导出成员（含密码）：仅管理员可用，供前端导出 CSV 专用；普通 /api/users 仍脱敏
  if(p==='/api/users/export'&&m==='POST'){
    const b=await parseBody(req);
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限导出成员密码',403);
    return ok(res,store.read('users'));
  }
  // 修改密码（本人）
  if(p==='/api/password/change'&&m==='POST'){
    const b=await parseBody(req);
    const users=store.read('users'),u=users.find(x=>x.id===b.userId);
    if(!u)return fail(res,'用户不存在',404);
    if(u.password!==b.oldPassword)return fail(res,'原密码不正确');
    const err=pwdError(b.newPassword);if(err)return fail(res,'新密码不符合规则：'+err);
    if(b.newPassword===b.oldPassword)return fail(res,'新密码不能与原密码相同');
    u.password=b.newPassword;store.upsert('users',u);
    return ok(res,{ok:true});
  }
  // 新增成员（管理员/超管）
  if(p==='/api/users/create'&&m==='POST'){
    const b=await parseBody(req);
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
    if(!b.name||!b.dept)return fail(res,'姓名与部门必填');
    if(store.read('users').some(x=>x.name===b.name))return fail(res,'该姓名已存在');
    const roles=Array.isArray(b.roles)&&b.roles.length?b.roles.filter(r=>['employee','admin','superadmin'].includes(r)):['employee'];
    // 仅超级管理员可授予超级管理员角色（以「当前身份」为准，与界面显示口径一致）
    const actorRole=b.actorRole||actor.role;
    if(roles.includes('superadmin')&&actorRole!=='superadmin')return fail(res,'仅超级管理员可授予超级管理员角色',403);
    const err=pwdError(b.password);if(err)return fail(res,'初始密码不符合规则：'+err);
    const u={id:store.nextId('U'),name:b.name,system:b.system||'',dept:b.dept,phone:b.phone||'',roles,role:roles[0],password:b.password,createdAt:new Date().toISOString(),createdBy:actor.name};
    store.upsert('users',u);
    const {password,...safe}=u;return ok(res,safe);
  }
  // 删除成员（管理员/超管，含安全保护）
  if(p==='/api/users/delete'&&m==='POST'){
    const b=await parseBody(req);
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
    if(b.userId===actor.id)return fail(res,'不能删除当前登录账号');
    const users=store.read('users');
    const u=users.find(x=>x.id===b.userId);
    if(!u)return fail(res,'用户不存在',404);
    // 不能删除最后一个超级管理员，避免系统无人管理
    if(hasRole(u,['superadmin'])){
      const suCount=users.filter(x=>hasRole(x,['superadmin'])).length;
      if(suCount<=1)return fail(res,'不能删除最后一个超级管理员');
    }
    store.remove('users',b.userId);
    // 清理该用户的关联数据，避免孤儿记录
    ['records','mistakes','favorites'].forEach(n=>{
      store.write(n,store.read(n).filter(x=>x.userId!==b.userId));
    });
    return ok(res,{ok:true,name:u.name});
  }
  // 重置成员密码（管理员/超管）
  if(p==='/api/users/reset-password'&&m==='POST'){
    const b=await parseBody(req);
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
    const u=store.read('users').find(x=>x.id===b.userId);
    if(!u)return fail(res,'用户不存在',404);
    const err=pwdError(b.newPassword);if(err)return fail(res,'新密码不符合规则：'+err);
    u.password=b.newPassword;store.upsert('users',u);
    return ok(res,{ok:true,name:u.name});
  }
  // 角色权限配置（仅超管）：配置每个角色可见的导航模块
  const ROLE_CFG_KEY='role_nav_config';
  if(p==='/api/roles/config'&&m==='GET'){
    const cfg=store.read('settings').find(x=>x.key===ROLE_CFG_KEY);
    return ok(res,cfg?cfg.value:null);
  }
  if(p==='/api/roles/config'&&m==='POST'){
    const b=await parseBody(req);
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['superadmin']))return fail(res,'仅超级管理员可配置角色权限',403);
    if(!b.config||typeof b.config!=='object')return fail(res,'配置格式错误');
    const all=store.read('settings');
    const idx=all.findIndex(x=>x.key===ROLE_CFG_KEY);
    const row={key:ROLE_CFG_KEY,value:b.config,updatedAt:new Date().toISOString(),updatedBy:actor.name};
    if(idx>=0)all[idx]={...all[idx],...row};else all.push(row);
    store.write('settings',all);
    return ok(res,row);
  }

  /* ===== 章节管理（独立章节表 + 改名批量同步题目） ===== */
  if(seg[0]==='chapters'){
    const chapters=store.read('chapters')||[];
    // 章节列表：独立表 + 题库里出现的章节（并集，兼容历史数据）
    if(m==='GET'){
      const qs=store.read('questions')||[];
      const fromBank=[...new Set(qs.map(x=>x.chapter).filter(Boolean))];
      const extra=chapters.filter(x=>x.name&&!fromBank.includes(x.name))
        .sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||''))).map(x=>x.name);
      const names=[...new Set([...fromBank,...extra])];
      const list=names.map(name=>({name,count:qs.filter(x=>x.chapter===name).length,declared:chapters.some(x=>x.name===name)}));
      return ok(res,{chapters:list});
    }
    // 新增章节
    if(m==='POST'){
      const b=await parseBody(req);
      const actor=store.read('users').find(x=>x.id===b.actorId);
      if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
      const name=String(b.name||'').trim();
      if(!name)return fail(res,'章节名称不能为空');
      const qs=store.read('questions')||[];
      if(chapters.some(x=>x.name===name)||qs.some(x=>x.chapter===name))return fail(res,'该章节已存在');
      store.upsert('chapters',{id:store.nextId('CHAP'),name,createdAt:new Date().toISOString()});
      return ok(res,{name});
    }
    // 重命名章节：批量同步所有题目的 chapter 字段
    if(m==='PUT'){
      const b=await parseBody(req);
      const actor=store.read('users').find(x=>x.id===b.actorId);
      if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
      const oldName=String(b.oldName||'').trim(),newName=String(b.newName||'').trim();
      if(!oldName||!newName)return fail(res,'原名称与新名称不能为空');
      if(oldName===newName)return ok(res,{renamed:0});
      const qs=store.read('questions')||[];
      const others=[...new Set([...chapters.map(x=>x.name).filter(Boolean),...qs.map(x=>x.chapter).filter(Boolean)])];
      if(others.includes(newName))return fail(res,'新章节名称已存在');
      let renamed=0;
      const updated=qs.map(x=>{if(x.chapter===oldName){renamed++;return {...x,chapter:newName};}return x;});
      if(renamed)store.write('questions',updated);
      const hit=chapters.find(x=>x.name===oldName);
      if(hit)store.upsert('chapters',{...hit,name:newName,updatedAt:new Date().toISOString()});
      else store.upsert('chapters',{id:store.nextId('CHAP'),name:newName,createdAt:new Date().toISOString()});
      return ok(res,{renamed});
    }
  }

  /* ===== 题库 ===== */
  // 顺序题号：取现有 Q#### 最大值 +1，短且连续（如 Q0311、Q0312），不再用随机长串
  function nextQuestionId(){
    const arr=store.read('questions');
    let max=0;
    arr.forEach(x=>{const m=/^Q(\d+)$/.exec(String(x.id||''));if(m)max=Math.max(max,parseInt(m[1],10));});
    return 'Q'+String(max+1).padStart(4,'0');
  }
  if(seg[0]==='chapters'&&m==='DELETE'){
    const b=await parseBody(req);
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
    const name=String(b.name||'').trim();
    if(!name)return fail(res,'章节名称不能为空');
    const qs=store.read('questions')||[];
    const inChapter=qs.filter(x=>x.chapter===name);
    const moveTo=String(b.moveTo||'').trim();
    // 章节下还有题目且未指定去处：让前端提示，二选一（先清空/移到别的章节）
    if(inChapter.length&&!moveTo){
      return ok(res,{needDecision:true,count:inChapter.length});
    }
    const allChapters=store.read('chapters')||[];
    if(moveTo){
      if(moveTo===name)return fail(res,'目标章节不能与原章节相同');
      const others=[...new Set([...allChapters.map(x=>x.name).filter(Boolean),...qs.map(x=>x.chapter).filter(Boolean)])];
      if(!others.includes(moveTo))return fail(res,'目标章节不存在');
      const updated=qs.map(x=>x.chapter===name?{...x,chapter:moveTo}:x);
      store.write('questions',updated);
    }
    const left=allChapters.filter(x=>x.name!==name);
    if(left.length!==allChapters.length)store.write('chapters',left);
    return ok(res,{deleted:true,moved:inChapter.length,moveTo:moveTo||''});
  }
  if(seg[0]==='questions'){
    if(m==='GET'&&seg.length===1&&seg[1]===undefined){
      let arr=store.read('questions');
      const type=q.get('type'),chapter=q.get('chapter'),author=q.get('author'),kw=(q.get('keyword')||'').toLowerCase();
      if(type)arr=arr.filter(x=>x.type===type);
      if(chapter)arr=arr.filter(x=>x.chapter===chapter);
      if(author)arr=arr.filter(x=>(x.author||'系统导入')===author);
      if(kw)arr=arr.filter(x=>(x.question+x.explanation).toLowerCase().includes(kw));
      const page=Number(q.get('page')||1),size=Number(q.get('size')||20);
      return ok(res,{total:arr.length,page,size,items:arr.slice((page-1)*size,page*size).map(x=>m_stripAnswer(x,q.get('full')==='1'))});
    }
    if(m==='GET'&&seg[1]==='authors'){
      const arr=store.read('questions');
      const cnt={};arr.forEach(x=>{const a=x.author||'系统导入';cnt[a]=(cnt[a]||0)+1;});
      return ok(res,Object.entries(cnt).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count));
    }
    if(m==='GET'&&seg[1]){const x=store.find('questions',seg[1]);return x?ok(res,x):fail(res,'题目不存在',404);}
    if(m==='POST'&&seg.length===1){
      const b=await parseBody(req);
      if(!b.question||!b.type)return fail(res,'题干和题型必填');
      b.id=b.id||nextQuestionId();b.enabled=true;b.createdAt=new Date().toISOString();
      b.typeName=quiz.TYPE_NAME[b.type]||b.type;
      b.author=b._ai||b._engine?'AI':(String(b.author||'系统导入').trim()||'系统导入');
      return ok(res,store.upsert('questions',b));
    }
    // 批量导入：题干归一化去重（与现有题库 + 本批次内部双向去重），顺序编号
    if(m==='POST'&&seg[1]==='import'){
      const b=await parseBody(req);
      const list=Array.isArray(b.questions)?b.questions:[];
      if(!list.length)return fail(res,'没有可导入的题目');
      const norm=s=>String(s||'').replace(/[\s\u3000]+/g,'').replace(/[，,。．.？?！!；;：:、""''"'（）()\[\]【】]/g,'').toLowerCase();
      const exist=new Set(store.read('questions').map(x=>norm(x.question)));
      // 起始号只算一次，循环内本地递增，避免重复 ID
      let seq=parseInt(nextQuestionId().slice(1),10);
      const added=[],skipped=[],errors=[];
      for(let i=0;i<list.length;i++){
        const raw=list[i];
        if(!raw.question||!raw.type){errors.push({row:i+1,reason:'题干或题型为空'});continue;}
        const key=norm(raw.question);
        if(exist.has(key)){skipped.push({row:i+1,question:String(raw.question).slice(0,60),reason:'与已有题目重复'});continue;}
        exist.add(key);
        const q={...raw,id:'Q'+String(seq++).padStart(4,'0'),enabled:true,createdAt:new Date().toISOString(),
          typeName:quiz.TYPE_NAME[raw.type]||raw.type,
          author:String(raw.author||'系统导入').trim()||'系统导入'};
        added.push(q);
      }
      if(added.length){const all=store.read('questions');store.write('questions',all.concat(added));}
      return ok(res,{total:list.length,added:added.length,skipped:skipped.length,errors:errors.length,skippedList:skipped,errorList:errors,ids:added.map(x=>x.id)});
    }
    if(m==='PUT'&&seg[1]){const old=store.find('questions',seg[1]);if(!old)return fail(res,'题目不存在',404);const b=await parseBody(req);return ok(res,store.upsert('questions',{...old,...b,id:old.id,author:b.author||old.author||'系统导入',updatedAt:new Date().toISOString()}));}
    if(m==='DELETE'&&seg[1]){
      const q=store.find('questions',seg[1]);
      if(!q)return fail(res,'题目不存在',404);
      // 软删除：移入回收站，保留原始 id 与完整字段，可恢复
      store.upsert('trash',{...q,deletedAt:new Date().toISOString()});
      store.remove('questions',seg[1]);
      return ok(res,{deleted:true,trashed:true});
    }
  }
  /* ===== 回收站（题目软删除：列出 / 恢复 / 彻底删除） ===== */
  if(seg[0]==='trash'){
    if(m==='GET'){
      const list=(store.read('trash')||[]).slice().sort((a,b)=>String(b.deletedAt||'').localeCompare(String(a.deletedAt||'')));
      return ok(res,{items:list,total:list.length});
    }
    const b=(m==='POST'||m==='DELETE')?await parseBody(req):{};
    const actor=store.read('users').find(x=>x.id===b.actorId);
    if(!hasRole(actor,['admin','superadmin']))return fail(res,'无权限操作',403);
    // 恢复：把题放回题库（原 id），从回收站移除
    if(m==='POST'){
      const id=String(b.id||'').trim();
      const t=store.find('trash',id);
      if(!t)return fail(res,'回收站中无此题',404);
      if(store.find('questions',id)){store.remove('trash',id);return ok(res,{restored:true,note:'题库已存在同ID，已仅移出回收站'});}
      const {deletedAt,...q}=t;
      store.upsert('questions',q);
      store.remove('trash',id);
      return ok(res,{restored:true,id});
    }
    // 彻底删除
    if(m==='DELETE'){
      const id=String(seg[1]||b.id||'').trim();
      const okd=store.remove('trash',id);
      return ok(res,{deleted:okd});
    }
  }
  function m_stripAnswer(x,full){return full?x:{id:x.id,type:x.type,typeName:x.typeName,question:x.question,options:x.options,chapter:x.chapter,sourcePage:x.sourcePage,difficulty:x.difficulty};}
  function localDayKey(d){const t=d||new Date(),p=n=>String(n).padStart(2,'0');return t.getFullYear()+'-'+p(t.getMonth()+1)+'-'+p(t.getDate());}

  /* ===== 练习组卷 / 判分 ===== */
  // 每日一练：每天固定 10 题（单选3/多选3/判断2/填空2），当天只能练一次，排除近 30 天练过的题
  if(p==='/api/daily'&&m==='GET'){
    const uid=q.get('userId')||'';
    const today=localDayKey();
    const doneRec=store.read('records').find(r=>r.userId===uid&&r.daily&&r.dailyKey===today);
    if(doneRec)return ok(res,{done:true,today,record:doneRec});
    const did='D-'+uid+'-'+today;
    const qsAll=store.read('questions').filter(x=>x.enabled!==false);
    const byId=new Map(qsAll.map(x=>[x.id,x]));
    const saved=store.find('daily',did);
    let qids=(saved&&Array.isArray(saved.qids))?saved.qids.filter(id=>byId.has(id)):[];
    if(qids.length!==10){
      const since=Date.now()-30*864e5;
      const used=new Set();
      store.read('records').filter(r=>r.userId===uid&&new Date(r.createdAt||0).getTime()>=since)
        .forEach(r=>(r.answers||[]).forEach(a=>{if(a&&a.qid)used.add(a.qid);}));
      const counts={single:3,multiple:3,judge:2,fill:2};
      const picked=[];
      for(const t of ['single','multiple','judge','fill']){
        let cand=qsAll.filter(x=>x.type===t&&!used.has(x.id)&&!picked.some(p=>p.id===x.id));
        if(cand.length<counts[t])cand=qsAll.filter(x=>x.type===t&&!picked.some(p=>p.id===x.id));
        quiz.shuffle(cand);
        picked.push(...cand.slice(0,counts[t]));
      }
      qids=picked.map(x=>x.id);
      store.upsert('daily',{id:did,userId:uid,date:today,qids,createdAt:new Date().toISOString()});
    }
    const paper=qids.map(id=>byId.get(id)).filter(Boolean).map(m_stripAnswer);
    return ok(res,{done:false,today,paper});
  }
  if(p==='/api/practice/paper'&&m==='POST'){
    const b=await parseBody(req);
    const doneIds=(store.read('records').filter(r=>r.userId===b.userId).flatMap(r=>r.answers||[]).map(a=>a.qid));
    const paper=quiz.buildPaper({chapter:b.chapter||'',counts:b.counts||{single:5,multiple:3,judge:3,fill:2},excludeIds:b.excludeDone?doneIds:[],all:!!b.all});
    return ok(res,{paper,createdAt:new Date().toISOString()});
  }
  if(p==='/api/practice/submit'&&m==='POST'){
    const b=await parseBody(req); // {userId, mode:'practice'|'exam', answers:[{qid,answer}], scores?, perScore?, paper?}
    const qs=store.read('questions');
    const scores=parseScores(b.scores,b.perScore);
    const paperMeta=Array.isArray(b.paper)?b.paper.map(x=>({qid:x&&x.qid,type:x&&x.type})).filter(x=>x&&x.type):[];
    // 每道题的分值：按该题型配置；未知题型兜底 single
    const scoreOf=t=>scores[t]||scores.single;
    const details=(b.answers||[]).map(a=>{
      const q=qs.find(x=>x.id===a.qid); if(!q)return null;
      const j=quiz.judge(q,a.answer);
      const sc=scoreOf(q.type);
      return {qid:q.id,question:q.question,type:q.type,score:sc,userAnswer:j.userAnswerText,correct:j.correct,right:j.right,explanation:q.explanation,sourcePage:q.sourcePage,sourceDoc:q.sourceDoc||'IPD考试.pdf',sourceQuote:q.sourceQuote||'',chapter:q.chapter,tip:quiz.tipFor(q,j.right)};
    }).filter(Boolean);
    const right=details.filter(d=>d.right).length;
    const gained=details.reduce((s,d)=>s+(d.right?d.score:0),0);
    // 卷面满分：按整卷题型构成计（含未作答），无 paperMeta 时用已作答明细
    const fullTypes=paperMeta.length?paperMeta:details;
    const fullScore=fullTypes.reduce((s,d)=>s+scoreOf(d.type),0);
    const uid=b.userId||'anonymous',sessionId=String(b.sessionId||'').trim();
    // 同一会话（如闯关一关多题逐题提交）合并到同一条记录，避免每题一条
    const allRecs=store.read('records');
    const exist=sessionId?allRecs.find(x=>x.sessionId===sessionId&&x.userId===uid):null;
    let rec;
    if(exist){
      const merged=(exist.answers||[]).concat(details);
      const mRight=merged.filter(d=>d.right).length;
      rec={...exist,answers:merged,total:merged.length,right:mRight,
        score:merged.reduce((s,d)=>s+(d.right?d.score:0),0),
        rate:merged.length?Math.round(mRight/merged.length*100):0,
        duration:b.duration||exist.duration||0,updatedAt:new Date().toISOString()};
    }else{
      rec={id:store.nextId('REC'),userId:uid,mode:b.mode||'practice',examId:b.examId||null,
        source:b.source||null,sessionId:sessionId||null,scores,perScore:scores.single,score:gained,fullScore,
        daily:!!b.daily,dailyKey:b.daily?localDayKey():null,
        duration:b.duration||0,
        total:details.length,right,rate:details.length?Math.round(right/details.length*100):0,
        paperMeta,
        answers:details,createdAt:new Date().toISOString()};
    }
    store.upsert('records',rec);
    // 错题自动进错题本（带错因归因）
    details.filter(d=>!d.right).forEach(d=>{
      const qq=store.find('questions',d.qid);
      const cause=attributeCause(qq||{question:d.question,chapter:d.chapter||''}).cause;
      const ex=store.read('mistakes').find(x=>x.userId===rec.userId&&x.qid===d.qid);
      if(ex){store.upsert('mistakes',{...ex,cause:ex.cause||cause,wrongCount:(ex.wrongCount||0)+1,lastWrong:rec.createdAt});}
      else store.upsert('mistakes',{id:store.nextId('MIS'),userId:rec.userId,qid:d.qid,cause,wrongCount:1,lastWrong:rec.createdAt,mastered:false});
    });
    return ok(res,rec);
  }

  /* ===== 错题本 / 收藏 ===== */
  if(p==='/api/mistakes'&&m==='GET'){
    const uid=q.get('userId');
    const list=store.read('mistakes').filter(x=>x.userId===uid&&!x.mastered);
    const qs=store.read('questions');
    const enriched=list.map(x=>{
      const qq=qs.find(y=>y.id===x.qid)||{};
      // 旧错题无 cause 时动态补全，兼容历史数据
      const ac=attributeCause({question:qq.question||'',chapter:qq.chapter||''});
      const cause=x.cause||ac.cause;
      return {...x,cause,causeLabel:CAUSE_META[cause].label,causeColor:CAUSE_META[cause].color,
        causeAdvice:CAUSE_META[cause].advice,
        question:qq.question||'',chapter:qq.chapter||'',answer:qq.answer||'',
        type:qq.type||'',options:qq.options||[]};
    });
    return ok(res,enriched);
  }
  if(p==='/api/mistakes/stats'&&m==='GET'){
    const uid=q.get('userId');
    const qs=store.read('questions');
    const list=store.read('mistakes').filter(x=>x.userId===uid&&!x.mastered);
    const dist={concept:0,flow:0,role:0};
    list.forEach(x=>{
      let cause=x.cause;
      if(!cause){const qq=qs.find(y=>y.id===x.qid)||{};cause=attributeCause({question:qq.question||'',chapter:qq.chapter||''}).cause;}
      if(dist[cause]!==undefined)dist[cause]++;
    });
    const total=list.length;
    return ok(res,{total,dist,meta:CAUSE_META,
      percent:Object.fromEntries(Object.keys(dist).map(k=>[k,total?Math.round(dist[k]/total*100):0]))});
  }
  if(p==='/api/mistakes/master'&&m==='POST'){
    const b=await parseBody(req);const x=store.find('mistakes',b.id);if(!x)return fail(res,'不存在',404);
    return ok(res,store.upsert('mistakes',{...x,mastered:true,masteredAt:new Date().toISOString()}));
  }
  if(p==='/api/favorites'&&m==='GET'){
    const uid=q.get('userId');const list=store.read('favorites').filter(x=>x.userId===uid);
    const qs=store.read('questions');
    // 关联该用户最近一次作答，回显「我当时选的是什么」
    const recs=store.read('records').filter(r=>r.userId===uid)
      .sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
    const lastAns={};
    recs.forEach(r=>(r.answers||[]).forEach(a=>{if(a&&a.qid&&!lastAns[a.qid])lastAns[a.qid]=a;}));
    return ok(res,list.map(x=>{const qq=qs.find(y=>y.id===x.qid)||{};const la=lastAns[x.qid]||{};const sn=x.answerSnapshot||{};
      const myAnswer=la.userAnswer||sn.userAnswer||'';
      const myRight=(typeof la.right==='boolean')?la.right:(typeof sn.right==='boolean'?sn.right:null);
      return {...x,question:qq.question||'',chapter:qq.chapter||'',answer:qq.answer||'',
        explanation:qq.explanation||'',sourcePage:qq.sourcePage||0,typeName:qq.typeName||'',
        sourceDoc:qq.sourceDoc||'IPD考试.pdf',options:qq.options||[],
        myAnswer,myRight};}));
  }
  if(p==='/api/favorites/toggle'&&m==='POST'){
    const b=await parseBody(req);const arr=store.read('favorites');const i=arr.findIndex(x=>x.userId===b.userId&&x.qid===b.qid);
    if(i>=0){arr.splice(i,1);store.write('favorites',arr);return ok(res,{favorited:false});}
    // 收藏时顺带留存「当时作答」，便于以后回看选了什么
    const snap=(b.userAnswer!=null&&String(b.userAnswer).trim()!=='')
      ? {userAnswer:String(b.userAnswer),right:!!b.right,at:new Date().toISOString()} : undefined;
    store.upsert('favorites',{id:store.nextId('FAV'),userId:b.userId,qid:b.qid,createdAt:new Date().toISOString(),
      source:b.source?String(b.source).slice(0,24):'',...(snap?{answerSnapshot:snap}:{})});
    return ok(res,{favorited:true});
  }

  /* ===== 卡片复习（轻量背基础，不进模拟考试）===== */
  if(p==='/api/cards'&&m==='GET'){
    let arr=store.read('questions').filter(x=>x.enabled!==false);
    const chapter=q.get('chapter'),type=q.get('type');
    if(chapter)arr=arr.filter(x=>x.chapter===chapter);
    if(type)arr=arr.filter(x=>x.type===type);
    const fav=new Set(store.read('favorites').filter(x=>x.userId===q.get('userId')).map(x=>x.qid));
    // 每 25 张一组，支持 offset 翻组
    const offset=Math.max(0,Number(q.get('offset'))||0),size=25;
    const cards=arr.slice(offset,offset+size).map(x=>({
      id:x.id, type:x.type, typeName:x.typeName, chapter:x.chapter,
      front:x.question, answer:x.answer, options:x.options||[],
      back:x.explanation||'', quote:x.sourceQuote||'', page:x.sourcePage, sourceDoc:x.sourceDoc||'IPD考试.pdf', favorited:fav.has(x.id)
    }));
    return ok(res,{total:arr.length,offset,size,cards});
  }

  /* ===== 考试发布 ===== */
  if(p==='/api/exams'&&m==='GET'){
    const uid=q.get('userId'), role=q.get('role'), dept=q.get('dept')||'';
    let arr=store.read('papers');
    // 管理员/领导看到全部；员工只看到已发布且范围匹配的
    if(role!=='admin'&&role!=='leader'&&uid){
      arr=arr.filter(x=>x.status==='published'&&(x.dept==='全部'||x.dept===dept));
    }
    // 附带创建人姓名（createdBy 是 userId）与开放时间状态
    const userMap={};store.read('users').forEach(u=>userMap[u.id]=u.name);
    const now=Date.now();
    const timeState=x=>{
      const a=x.startAt?new Date(x.startAt).getTime():0,b=x.endAt?new Date(x.endAt).getTime():0;
      if(a&&now<a)return 'upcoming';
      if(b&&now>b)return 'ended';
      if(a||b)return 'ongoing';
      return 'always';
    };
    return ok(res,arr.map(x=>({...x,createdByName:userMap[x.createdBy]||x.createdBy||'—',timeState:timeState(x)})));
  }
  if(p==='/api/exams'&&m==='POST'){
    const b=await parseBody(req);
    if(!b.title)return fail(res,'考试名称必填');
    const counts=b.counts||quiz.EXAM_COUNTS;
    const scores=parseScores(b.scores,b.perScore);
    const ex={id:store.nextId('EXAM'),title:b.title,dept:b.dept||'全部',duration:b.duration||30,
      counts,status:b.status||'draft',scores,perScore:scores.single,fullScore:scoresFullScore(counts,scores),
      startAt:b.startAt||'',endAt:b.endAt||'',createdBy:b.createdBy||'admin',createdAt:new Date().toISOString()};
    return ok(res,store.upsert('papers',ex));
  }
  if(p==='/api/exams/'+seg[1]&&m==='PUT'){
    const ex=store.find('papers',seg[1]);if(!ex)return fail(res,'考试不存在',404);
    if(ex.status==='published')return fail(res,'已发布的考试不能编辑');
    const b=await parseBody(req);
    if(!b.title)return fail(res,'考试名称必填');
    const counts=b.counts||ex.counts;
    const scores=parseScores(b.scores,b.perScore!==undefined?b.perScore:ex.perScore);
    return ok(res,store.upsert('papers',{...ex,
      title:b.title,dept:b.dept||'全部',duration:b.duration||30,counts,scores,perScore:scores.single,fullScore:scoresFullScore(counts,scores),
      startAt:b.startAt||'',endAt:b.endAt||'',updatedAt:new Date().toISOString()}));
  }
  if(p==='/api/exams/'+seg[1]&&m==='DELETE'){
    const ex=store.find('papers',seg[1]);if(!ex)return fail(res,'考试不存在',404);
    store.remove('papers',seg[1]);
    return ok(res,{deleted:seg[1]});
  }
  if(p==='/api/exams/'+seg[1]+'/publish'&&m==='POST'){
    const ex=store.find('papers',seg[1]);if(!ex)return fail(res,'考试不存在',404);
    return ok(res,store.upsert('papers',{...ex,status:'published',publishedAt:new Date().toISOString()}));
  }
  if(p==='/api/exams/'+seg[1]+'/paper'&&m==='GET'){
    const ex=store.find('papers',seg[1]);if(!ex)return fail(res,'考试不存在',404);
    const now=Date.now();
    if(ex.startAt&&now<new Date(ex.startAt).getTime())return fail(res,'考试尚未开始，请在开放时间后参加');
    if(ex.endAt&&now>new Date(ex.endAt).getTime())return fail(res,'考试时间已结束，不能再答题');
    const scores=parseScores(ex.scores,ex.perScore);
    return ok(res,{exam:{id:ex.id,title:ex.title,duration:ex.duration,scores,perScore:scores.single,
      fullScore:Number(ex.fullScore)>0?Number(ex.fullScore):scoresFullScore(ex.counts,scores)},
      paper:quiz.buildPaper({counts:ex.counts})});
  }

  /* ===== 学习记录 / 统计 ===== */
  if(p==='/api/records'&&m==='GET'){
    const uid=q.get('userId');let arr=store.read('records');
    if(uid)arr=arr.filter(x=>x.userId===uid);
    return ok(res,arr.slice(0,100));
  }
  // 考试情况分析：本场按题型统计 + 排名（同场所有人）
  if(p==='/api/exam-analysis'&&m==='GET'){
    const rid=q.get('recordId');
    const rec=store.find('records',rid);
    if(!rec)return fail(res,'记录不存在',404);
    const users=store.read('users');
    const byType={};
    (rec.answers||[]).forEach(a=>{
      const t=a.type||'other';
      if(!byType[t])byType[t]={type:t,total:0,right:0};
      byType[t].total++;if(a.right)byType[t].right++;
    });
    const typeNames={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题'};
    // 本卷题型结构（含未作答）：优先用记录里的 paperMeta；老记录退回到考试发布时配置的配额
    let meta=Array.isArray(rec.paperMeta)?rec.paperMeta.filter(x=>x&&x.type):[];
    if(!meta.length&&rec.examId){
      const ex=store.find('papers',rec.examId);
      if(ex&&ex.counts){
        meta=[];
        Object.entries(ex.counts).forEach(([t,n])=>{for(let i=0;i<(Number(n)||0);i++)meta.push({type:t});});
      }
    }
    const totalByType={},ansByType={},rightByType={};
    if(meta.length){
      meta.forEach(m=>{totalByType[m.type]=(totalByType[m.type]||0)+1;});
      (rec.answers||[]).forEach(a=>{
        const t=a.type||'other';
        if(!String(a.userAnswer==null?'':a.userAnswer).trim())return; // 空作答视为未作答
        ansByType[t]=(ansByType[t]||0)+1;
        if(a.right)rightByType[t]=(rightByType[t]||0)+1;
      });
    }
    // 同场考试的所有记录（按 examId；若无 examId 则按相同 total 的考试记录近似）
    let peers=store.read('records').filter(r=>r.mode==='exam'&&(rec.examId?r.examId===rec.examId:r.total===rec.total));
    // 某人在某题型上答对几题
    function typeRight(record,type){return (record.answers||[]).filter(a=>a.type===type&&a.right).length;}
    // 四种题型固定全展示（本卷没有的题型显示 0 题），未知题型追加在末尾
    const ORDER=['single','multiple','judge','fill'];
    const allTypes=ORDER.concat(Object.keys(byType).filter(t=>!ORDER.includes(t)));
    const recScores=parseScores(rec.scores,rec.perScore);
    const typeStats=allTypes.map(t=>{
      const x=byType[t]||{type:t,total:0,right:0};
      const total=meta.length?(totalByType[t]||0):x.total;
      const answered=meta.length?(ansByType[t]||0):x.total;
      const rightN=meta.length?(rightByType[t]||0):x.right;
      const wrong=Math.max(0,answered-rightN);
      const unanswered=Math.max(0,total-answered);
      const same=peers.filter(p=>p.id!==rec.id&&(p.answers||[]).some(a=>a.type===t));
      const better=same.filter(p=>typeRight(p,t)>rightN).length;
      return {type:t,name:typeNames[t]||t,total,answered,right:rightN,wrong,unanswered,
        rate:answered?Math.round(rightN/answered*100):0,
        score:rightN*(recScores[t]||recScores.single), rank:better+1, peers:same.length+1};
    });
    const rankOf=(val,key,higherBetter=true)=>{
      const sorted=peers.slice().sort((a,b)=>higherBetter?b[key]-a[key]:a[key]-b[key]);
      const i=sorted.findIndex(r=>r.id===rec.id);
      return i<0?(sorted.length+1):(i+1);
    };
    const totalPeers=Math.max(1,peers.length);
    const legacyPer=Number(rec.perScore)>0?Number(rec.perScore):quiz.SCORE_PER_QUESTION;
    return ok(res,{
      recordId:rec.id,rate:rec.rate,right:rec.right,total:rec.total,duration:rec.duration||0,
      score:Number.isFinite(rec.score)?rec.score:rec.right*legacyPer,
      fullScore:Number.isFinite(rec.fullScore)?rec.fullScore:rec.total*legacyPer,
      perScore:legacyPer,scores:recScores,
      typeStats,
      rankRate:rankOf(rec.rate,'rate',true),rankTime:rankOf(rec.duration||0,'duration',false),
      totalPeers,
      userName:(users.find(u=>u.id===rec.userId)||{}).name||rec.userId
    });
  }
  if(p==='/api/stats'&&m==='GET'){
    const uidFilter=q.get('userId')||'';
    const rangeFilter=q.get('range')||'',deptFilter=q.get('dept')||'',sourceFilter=q.get('source')||'';
    const fromFilter=q.get('from')||'',toFilter=q.get('to')||'';
    let recs=store.read('records'),users=store.read('users'),qs=store.read('questions');
    // 传 userId 时只看该用户数据（普通员工看自己）；不传则全员（管理员看全员）
    if(uidFilter)recs=recs.filter(r=>r.userId===uidFilter);
    // 管理员看板筛选：时间范围
    if(rangeFilter&&rangeFilter!=='custom'){
      const DAY=864e5,now=Date.now();
      const since=rangeFilter==='today'?new Date().setHours(0,0,0,0)
        :rangeFilter==='7d'?now-7*DAY:rangeFilter==='30d'?now-30*DAY:0;
      if(since)recs=recs.filter(r=>new Date(r.createdAt||0).getTime()>=since);
    }
    // 自定义时间段（range=custom 时用 from/to，含今天也可单独用 from/to）
    if(fromFilter||toFilter){
      const fromT=fromFilter?new Date(fromFilter+'T00:00:00').getTime():0;
      const toT=toFilter?new Date(toFilter+'T23:59:59').getTime():Infinity;
      recs=recs.filter(r=>{const t=new Date(r.createdAt||0).getTime();return t>=fromT&&t<=toT;});
    }
    // 管理员看板筛选：部门（按记录所属用户的 dept）
    if(deptFilter){
      const uids=new Set(users.filter(u=>(u.dept||'未分配')===deptFilter).map(u=>u.id));
      recs=recs.filter(r=>uids.has(r.userId));
    }
    // 管理员看板筛选：来源模块
    if(sourceFilter)recs=recs.filter(r=>(r.source||(r.daily?'daily':(r.mode==='exam'?'exam':'practice')))===sourceFilter);
    const finished=recs.length;
    const avg=finished?Math.round(recs.reduce((s,r)=>s+r.rate,0)/finished):0;
    // 个人榜（按平均分，至少3次）
    const byUser={};recs.forEach(r=>{if(!byUser[r.userId])byUser[r.userId]={sum:0,n:0};byUser[r.userId].sum+=r.rate;byUser[r.userId].n++;});
    const ranking=Object.entries(byUser).map(([uid,v])=>{
      const u=users.find(x=>x.id===uid)||{name:uid,dept:'-'};
      return {userId:uid,name:u.name,dept:u.dept,avg:Math.round(v.sum/v.n),times:v.n};
    }).filter(x=>x.times>=1).sort((a,b)=>b.avg-a.avg).slice(0,10);
    // 章节掌握度：分母=该章节题库真实题量（不再用"练过的题次"误导为章节题量）
    // 正确率仍基于实际答过的题（按 qid 去重，避免没练过的题算成答错）
    const bankByCh={};qs.forEach(q=>{const c=q.chapter||'综合';bankByCh[c]=(bankByCh[c]||0)+1;});
    const ch={};recs.forEach(r=>(r.answers||[]).forEach(a=>{
      const c=a.chapter||'综合';if(!ch[c])ch[c]={};
      if(ch[c][a.qid]===undefined||a.right)ch[c][a.qid]=!!a.right;
    }));
    const chapterStats=Object.entries(bankByCh).map(([name,bankTotal])=>{
      const m=ch[name]||{},qids=Object.keys(m),practiced=qids.length;
      const right=qids.filter(k=>m[k]).length;
      return {name,bankTotal,practiced,right,rate:practiced?Math.round(right/practiced*100):0};
    }).filter(x=>x.practiced>0).sort((a,b)=>a.rate-b.rate);
    // ===== 管理员看板扩展指标 =====
    const dayKey=d=>{const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
    // 近 7 天练习趋势（场次 / 参与人数）
    const trend=[];
    for(let i=6;i>=0;i--){
      const d=new Date();d.setDate(d.getDate()-i);
      const k=dayKey(d);
      const dayRecs=recs.filter(r=>r.createdAt&&dayKey(new Date(r.createdAt))===k);
      trend.push({date:k.slice(5),records:dayRecs.length,users:new Set(dayRecs.map(r=>r.userId)).size});
    }
    // 题型掌握度
    const tp={};recs.forEach(r=>(r.answers||[]).forEach(a=>{const t=a.type||'other';if(!tp[t])tp[t]={total:0,right:0};tp[t].total++;if(a.right)tp[t].right++;}));
    const TYPE_N={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题'};
    const typeStats=['single','multiple','judge','fill'].map(t=>{const x=tp[t]||{total:0,right:0};
      return {type:t,name:TYPE_N[t],total:x.total,right:x.right,rate:x.total?Math.round(x.right/x.total*100):0};});
    // 部门维度
    const emp=users.filter(u=>u.role==='employee');
    // 参与度只算员工：分子须排除管理员账号的练习记录，否则会出现 >100%
    const empIds=new Set(emp.map(u=>u.id));
    const activeIds=new Set(recs.map(r=>r.userId).filter(id=>empIds.has(id)));
    const dmap={};
    emp.forEach(u=>{const d=u.dept||'未分配';if(!dmap[d])dmap[d]={users:0,records:0,sumRate:0};dmap[d].users++;});
    recs.forEach(r=>{const u=emp.find(x=>x.id===r.userId);if(!u)return;const d=u.dept||'未分配';
      if(!dmap[d])return;dmap[d].records++;dmap[d].sumRate+=r.rate;});
    const depts=Object.keys(dmap).map(d=>{
      const m=dmap[d];
      const active=emp.filter(u=>(u.dept||'未分配')===d&&activeIds.has(u.id)).length;
      return {dept:d,users:m.users,active,records:m.records,
        avgRate:m.records?Math.round(m.sumRate/m.records):0,
        cover:emp.filter(u=>(u.dept||'未分配')===d).length?Math.round(active/emp.filter(u=>(u.dept||'未分配')===d).length*100):0};
    }).sort((a,b)=>b.records-a.records);
    // 参与度
    const participation={totalUsers:emp.length,activeUsers:activeIds.size,
      rate:emp.length?Math.round(activeIds.size/emp.length*100):0,
      perUser:emp.length?+(recs.length/emp.length).toFixed(1):0};
    // 考试概况
    const papers=store.read('papers').filter(x=>x.status==='published');
    const examRecs=recs.filter(r=>r.mode==='exam');
    const exams={published:papers.length,attempts:examRecs.length,
      avgScore:examRecs.length?Math.round(examRecs.reduce((s2,r)=>s2+(Number.isFinite(r.score)?r.score:(r.right||0)*(Number(r.perScore)>0?Number(r.perScore):2)),0)/examRecs.length):0,
      avgRate:examRecs.length?Math.round(examRecs.reduce((s2,r)=>s2+r.rate,0)/examRecs.length):0,
      passRate:examRecs.length?Math.round(examRecs.filter(r=>r.rate>=60).length/examRecs.length*100):0};
    // 错题概览
    const misAll=store.read('mistakes');
    const mistakes={total:misAll.length,unmastered:misAll.filter(x=>!x.mastered).length};
    return ok(res,{totalQuestions:qs.length,totalUsers:emp.length,finished,avgRate:avg,ranking,chapterStats,
      examCount:papers.length,trend,typeStats,depts,participation,exams,mistakes,
      filter:{range:rangeFilter,dept:deptFilter,source:sourceFilter,from:fromFilter,to:toFilter}});
  }
  return fail(res,'接口不存在: '+p,404);
}

const server=http.createServer(async(req,res)=>{
  if(req.method==='OPTIONS')return send(res,204,'');
  try{
    const url=new URL(req.url,'http://'+(req.headers.host||'localhost'));
    // 参考文档 PDF 预览：流式返回 + 支持 Range（浏览器 PDF 查看器分页需要）
    if(url.pathname==='/api/doc/pdf'){
      const pdf=path.join(__dirname,'..','..','02_参考资产','IPD考试.pdf');
      if(!fs.existsSync(pdf))return fail(res,'参考文档不存在',404);
      const size=fs.statSync(pdf).size;
      const base={'Content-Type':'application/pdf','Accept-Ranges':'bytes','Cache-Control':'public,max-age=3600','Access-Control-Allow-Origin':'*'};
      const range=req.headers.range;
      if(range){
        const m=/bytes=(\d+)-(\d*)/.exec(range);
        if(m){
          const start=Number(m[1]),end=m[2]?Number(m[2]):size-1;
          if(start>=0&&start<=end&&start<size){
            res.writeHead(206,Object.assign({},base,{'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':end-start+1}));
            return fs.createReadStream(pdf,{start,end}).pipe(res);
          }
        }
      }
      res.writeHead(200,Object.assign({},base,{'Content-Length':size}));
      return fs.createReadStream(pdf).pipe(res);
    }
    if(url.pathname.startsWith('/api/'))return await api(req,res,url);
    return serveStatic(url.pathname,res);
  }catch(e){console.error('[server]',e);return fail(res,e.message||'错误',500);}
});
server.listen(PORT,()=>{
  console.log('\n  IPD 考试与培训平台 · 服务已启动');
  console.log('  地址: http://localhost:'+PORT);
  console.log('  题库: '+store.read('questions').length+' 题');
  console.log('  数据目录: '+store.DATA_DIR+'\n');
});
