/**
 * IPD 智能出题引擎（可配置 AI 层）
 *
 * 两种模式：
 * 1) LLM 模式：配置环境变量后走真实大模型（OpenAI 兼容 /chat/completions）
 *    - LLM_API_KEY      密钥（必填）
 *    - LLM_BASE_URL     接口根地址，默认 https://api.openai.com/v1
 *    - LLM_MODEL        模型名，默认 gpt-4o-mini
 * 2) 离线模式（默认）：无 Key 时基于题库课件原文事实生成，保证零依赖可演示
 *
 * 无论哪种模式，生成的题都经过结构校验 + 去重，并标注 engine 来源，
 * 便于界面如实展示"当前用真模型还是离线引擎"，不伪装。
 */
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');

const DATA = path.join(__dirname, '..', 'data');
const CFG = {
  apiKey: process.env.LLM_API_KEY || '',
  baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
  model: process.env.LLM_MODEL || 'gpt-4o-mini',
  timeout: Number(process.env.LLM_TIMEOUT || 20000),
};
function mode() { return CFG.apiKey ? 'llm' : 'offline'; }

/* ---------- 公共：从题库提取课件事实（离线引擎与 LLM 上下文共用） ---------- */
function factsFromBank() {
  const qs = store.read('questions') || [];
  const seen = new Set();
  const facts = [];
  const noise = ['ROBAM', '老板', '王伟', 'AI烹饪', '24089', '161022', '电器', '杭州', '28161'];
  for (const q of qs) {
    if (!q.explanation) continue;
    let body = String(q.explanation)
      .replace(/^第[\d、,，页]+[：:]?\s*/, '')
      .replace(/(依据课件原文|课件原文|依据课件)[：:]?/g, '')
      .replace(/原文[：:]/g, '').trim();
    for (const sent of body.split(/[。；]/)) {
      let s = sent.replace(/^[“”"'\s]+|[“”"'\s]+$/g, '').trim();
      if (noise.some(n => s.includes(n)) || /\d{4,}/.test(s)) continue;
      if (!(10 <= s.length <= 80)) continue;
      if (/^(以上|选项中|答案是|依据|其中|下列|故该|所以)/.test(s)) continue;
      if (/^[“”"]/.test(s)) continue;
      const key = s.replace(/\s/g, '');
      if (seen.has(key)) continue;
      seen.add(key);
      facts.push({ text: s, page: q.sourcePage, chapter: q.chapter });
    }
  }
  // 合并「知识管理」中已启用文档的文本切片（与题库事实同等参与 AI 出题/上下文）
  const enabledDocs=new Set((store.read('documents')||[]).filter(d=>d.enabled!==false).map(d=>d.id));
  for (const c of (store.read('chunks')||[])) {
    if (!enabledDocs.has(c.docId)) continue;
    if (c.seed) continue; // 存量种子切片与题库 facts 同源，避免重复计入
    for (const sent of String(c.text||'').split(/(?<=[。！？；!?;])/)) {
      let s=sent.replace(/^[“”"'\s]+|[“”"'\s]+$/g,'').trim();
      if (noise.some(n=>s.includes(n)) || /\d{4,}/.test(s)) continue;
      if (!(10 <= s.length <= 80)) continue;
      if (/^(以上|选项中|答案是|依据|其中|下列|故该|所以)/.test(s)) continue;
      const key=s.replace(/\s/g,'');
      if (seen.has(key)) continue;
      seen.add(key);
      facts.push({ text:s, page:0, chapter:'', doc:c.doc });
    }
  }
  return facts;
}

const TYPE_NAME = { single: '单选题', multiple: '多选题', judge: '判断题', fill: '填空题' };

/* ---------- 离线引擎 ---------- */
const SWAP = {
  'IPD': 'IPMS', 'IPMS': 'IPD', 'IRB': 'IPMT', 'IPMT': 'IRB',
  'PDT': 'LMT', 'LMT': 'PDT', 'DCP': 'TR', 'TR': 'DCP',
  '是': '不是', '包括': '不包括', '具有': '不具有', '终止': '启动', '正确': '错误',
};
function falseOf(t) {
  for (const [a, b] of Object.entries(SWAP)) if (t.includes(a) && a.length >= 2) return t.replace(a, b);
  return null;
}
// 从事实句提取一个主题词，用于让题干多样化（避免所有题题干相同被去重）
function topicOf(text) {
  const t = text.replace(/^(课件|原文|术语表|流程全景图说明|演进图|运作机制)[：:]?\s*/, '');
  // 优先取缩写词；否则取到第一个标点/空格前的完整短语（不硬截断）
  const abbr = t.match(/^([A-Z]{2,6})\b/);
  if (abbr) return abbr[1];
  const seg = t.split(/[，。；、\s]/)[0];
  return (seg && seg.length <= 14 ? seg : t.slice(0, 8)).trim();
}
function offlineGenerate({ chapter = '', type = 'single', num = 5 } = {}) {
  const auto = chapter === '__auto__';
  let facts = factsFromBank();
  if (chapter && !auto) facts = facts.filter(f => f.chapter === chapter);
  if (!facts.length) facts = factsFromBank();
  const bank = store.read('questions') || [];
  const existing = new Set(bank.map(q => String(q.question || '').replace(/\s/g, '')));
  const out = [];
  let tries = 0;
  while (out.length < num && tries < num * 60 && facts.length) {
    tries++;
    const f = facts[Math.floor(Math.random() * facts.length)];
    // 清理题干常见前缀，保证读起来像题目
    const clean = String(f.text).replace(/^(课件|原文|术语表|课件原文)[：:]?\s*/, '').trim();
    let q, options = [], answer, explanation;
    const srcLabel = f.doc ? `${f.doc}` : `第${f.page}页课件`;
    const exp = `${srcLabel}：${f.text}。`;
    if (type === 'judge') {
      const wrong = falseOf(clean);
      const useWrong = wrong && Math.random() < .5;
      q = (useWrong ? wrong : clean).replace(/[。；]$/, '') + '。';
      options = ['正确', '错误'];
      answer = useWrong ? '错误' : '正确';
      explanation = useWrong ? `${srcLabel}原文为：${f.text}。故该说法错误。` : exp;
    } else if (type === 'fill') {
      const m = clean.match(/(是|指|表示|强调|包括|由)([^，。；、（）()：:]{3,16})(?=[，。；])/);
      if (!m) continue;
      const key = m[2].trim();
      if (key.length < 3 || /[的了和与及对为]$/.test(key) || /[（）()]/.test(key)) continue;
      q = clean.replace(key, '________') + '。';
      answer = [key];
      explanation = exp;
    } else if (type === 'single') {
      const distract = facts.filter(x => x.text !== f.text).sort(() => Math.random() - .5).slice(0, 3).map(x => x.text);
      if (distract.length < 3) continue;
      options = [f.text, ...distract];
      // 洗牌
      for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
      q = `关于 IPD「${topicOf(f.text)}」相关内容，下列说法正确的是？`;
      answer = String.fromCharCode(65 + options.indexOf(f.text));
      explanation = exp;
    } else if (type === 'multiple') {
      const others = facts.filter(x => x.text !== f.text).sort(() => Math.random() - .5).slice(0, 4);
      if (others.length < 4) continue;
      const picks = [f.text, ...others.slice(0, 2)];
      const optionsAll = [f.text, ...others];
      for (let i = optionsAll.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [optionsAll[i], optionsAll[j]] = [optionsAll[j], optionsAll[i]]; }
      options = optionsAll;
      q = `关于 IPD「${topicOf(f.text)}」相关内容，下列说法正确的有哪些？（多选）`;
      answer = picks.map(p => String.fromCharCode(65 + options.indexOf(p))).sort();
      explanation = exp;
    }
    const key = String(q).replace(/\s/g, '');
    if (existing.has(key) || out.some(o => String(o.question).replace(/\s/g, '') === key)) continue;
    existing.add(key);
    out.push({ type, typeName: TYPE_NAME[type], question: q, options, answer, explanation,
      sourcePage: f.page, chapter: auto ? (f.chapter || '综合与案例') : chapter, _engine: 'offline' });
  }
  return out;
}

/* ---------- LLM 模式 ---------- */
const SYSTEM_PROMPT = `你是企业 IPD 培训的出题专家。根据提供的《IPD3.0》课件原文事实点生成考题。
严格要求：
1. 只依据给定原文事实出题，不得杜撰课件里没有的内容；
2. 每题必须准确、答案唯一明确，选项之间要有区分度；
3. 每题附"依据"字段，写明依据的原文页码与要点；
4. 返回严格的 JSON 数组，不要任何解释文字、不要 markdown 代码块；
5. 每个对象字段：question(字符串)、options(字符串数组，填空/判断可为[]或['正确','错误'])、answer(单选填'A'等字母；多选填字母数组；判断填'正确'/'错误'；填空填字符串数组)、explanation(字符串)。`;

async function llmGenerate({ chapter = '', type = 'single', num = 5 } = {}) {
  const auto = chapter === '__auto__';
  const facts = factsFromBank().filter(f => auto || (chapter && f.chapter === chapter)).slice(0, 30);
  const context = facts.map(f => `【章节：${f.chapter || '综合与案例'}｜第${f.page}页】${f.text}`).join('\n');
  const userPrompt = auto
    ? `请基于下列原文事实生成 ${num} 道${TYPE_NAME[type] || type}。每题都要根据其内容判断所属章节，从提供的章节列表中选一个最贴合的填入 chapter 字段。\n可选章节：${[...new Set(facts.map(f=>f.chapter).filter(Boolean))].join('、')||'综合与案例'}\n课件原文事实点：\n${context}\n\n返回 JSON 数组，每题含 question/options/answer/explanation/chapter 字段。`
    : `章节：${chapter}；题型：${TYPE_NAME[type] || type}；数量：${num}。\n课件原文事实点：\n${context}\n\n请生成 ${num} 道${TYPE_NAME[type] || type}，返回 JSON 数组。`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CFG.timeout);
  try {
    const resp = await fetch(`${CFG.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CFG.apiKey}` },
      body: JSON.stringify({ model: CFG.model, temperature: 0.4,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt }] }),
      signal: ctrl.signal,
    });
    if (!resp.ok) throw new Error(`模型接口 ${resp.status}`);
    const data = await resp.json();
    let content = data.choices?.[0]?.message?.content || '';
    content = content.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
    const arr = JSON.parse(content);
    if (!Array.isArray(arr)) throw new Error('返回非数组');
    return arr.slice(0, num).map(x => ({
      type, typeName: TYPE_NAME[type], question: String(x.question || '').trim(),
      options: Array.isArray(x.options) ? x.options : [], answer: x.answer,
      explanation: String(x.explanation || ''),
      sourcePage: Number(String(x.explanation || '').match(/第(\d+)页/)?.[1]) || (facts[0]?.page || 1),
      chapter: auto ? (x.chapter || facts[0]?.chapter || '综合与案例') : chapter,
      _engine: 'llm:' + CFG.model,
    })).filter(x => x.question && x.answer !== undefined);
  } finally { clearTimeout(timer); }
}

/** 统一入口：优先 LLM，失败自动降级离线，并标注 engine */
async function generate(params) {
  const modeNow = mode();
  const report = { requestedMode: modeNow, engine: '', warning: '', items: [], sourceDocs: params.sourceDocs||[] };
  // 支持按题型分别设数量：counts:{single,multiple,judge,fill}；无 counts 时沿用旧 type/num 单题型模式
  const counts=params.counts&&typeof params.counts==='object'?params.counts:null;
  const TYPES=['single','multiple','judge','fill'];
  const plan=counts?TYPES.map(t=>({type:t,num:Math.min(20,Math.max(0,Number(counts[t])||0))})).filter(x=>x.num>0)
                   :[{type:['single','multiple','judge','fill'].includes(params.type)?params.type:'single',num:Math.min(20,Math.max(1,Number(params.num)||5))}];
  if(!plan.length)plan.push({type:'single',num:5});
  for(const {type,num} of plan){
    const p={...params,type,num};
    if(modeNow==='llm'){
      try{report.items.push(...(await llmGenerate(p)));report.engine='llm:'+CFG.model;}
      catch(e){report.warning='大模型调用失败，已自动降级为离线引擎：'+(e.message||e);report.items.push(...offlineGenerate(p));report.engine='offline(fallback)';}
    }else{
      report.items.push(...offlineGenerate(p));report.engine='offline';
    }
  }
  if(!report.warning&&modeNow!=='llm')report.warning='未配置大模型密钥，当前使用离线引擎（基于课件原文事实生成）。配置 LLM_API_KEY 后可切换为真模型。';
  // 全局去重：与题库已有题目比对（题干+选项归一化），并去掉本批次内重复，确保生成的都是题库里没有的新题
  const keyOf=q=>String(q.question||'').replace(/\s/g,'')+'|'+(Array.isArray(q.options)?q.options.map(o=>String(o).replace(/\s/g,'')).join(','):'');
  const bank=new Set((store.read('questions')||[]).map(keyOf));
  const seen=new Set(),uniq=[];
  for(const q of report.items){const k=keyOf(q);if(bank.has(k)||seen.has(k))continue;seen.add(k);uniq.push(q);}
  report.items=uniq;
  // 给每道生成的题标注所选数据源（用于入库后问答的参考文档引用可追溯）
  const docs=params.sourceDocs||[];
  report.items.forEach(q=>{ q.sourceDoc=docs[0]||'IPD考试.pdf'; });
  return report;
}

/* ============ 自然语言问答（RAG：题库检索 + LLM / 离线组织） ============ */
const QA_STOP = new Set(['什么','怎么','为什么','哪些','哪个','是否','请问','一下','关于','这个','那个','我们','你们','的','了','吗','呢','啊','IPD','ipd','3.0','中','是','和','与','及','有','在','对','把','被','请','问','讲','说','介绍','解释','告诉','帮我','我想','需要']);
// 中文按 2-gram 切词，兼容无分词依赖
function bigrams(text) {
  const s = String(text || '').toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, '');
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
// 从题库检索与问题最相关的原文片段（题干/解析/原文 Quote 都算）
function retrieve(question, topK = 6) {
  const qs = store.read('questions') || [];
  const grams = bigrams(question).filter(g => !QA_STOP.has(g));
  const scored = [];
  for (const q of qs) {
    const hay = `${q.question || ''} ${q.explanation || ''} ${q.sourceQuote || ''} ${q.chapter || ''}`.toLowerCase();
    let score = 0;
    for (const g of grams) if (hay.includes(g)) score += 1;
    // 章节/专业关键词额外加权
    for (const kw of ['DCP','TR','IPMT','PDT','IRB','IPMS','BSC','LMT','决策','评审','门禁','阶段','流程','职责','核心思想','市场','需求','团队','结构化','并行','发布','概念','计划','开发','验证']) {
      if (question.includes(kw) && hay.includes(kw.toLowerCase())) score += 2;
    }
    if (score > 0) scored.push({ q, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map(x => x.q);
}
function cleanFact(t) {
  return String(t || '').replace(/^第[\d、,，页]+[：:]?\s*/, '').replace(/(依据课件原文|课件原文|依据课件)[：:]?/g, '')
    .replace(/原文[：:]/g, '').replace(/^[“”"'\s]+|[“”"'\s]+$/g, '').trim();
}
// 离线组织：把检索到的题干+解析+原文，归纳成有条理的分点答案
function offlineAnswer(question, refs) {
  const points = [];
  const seen = new Set();
  for (const q of refs) {
    let text = cleanFact(q.explanation || q.sourceQuote || q.question);
    if (!text || text.length < 8) continue;
    // 拆句，取信息量最大的 1-2 句
    const sents = text.split(/[。；]/).map(s => s.trim()).filter(s => s.length >= 12 && s.length <= 120);
    const pick = sents.slice(0, 2);
    for (const s of pick) {
      const key = s.replace(/\s/g, '');
      if (seen.has(key)) continue;
      seen.add(key);
      points.push({ text: s, page: q.sourcePage, chapter: q.chapter });
      if (points.length >= 5) break;
    }
    if (points.length >= 5) break;
  }
  // 关联章节汇总
  const chapters = [...new Set(refs.map(q => q.chapter).filter(Boolean))];
  const pages = [...new Set(refs.map(q => q.sourcePage).filter(Boolean))].sort((a, b) => a - b);
  const hasSource = pages.length > 0;
  const summary = points.length
    ? `${hasSource?'根据课件原文':'根据题库内容'}，关于「${question.replace(/[？?]/g, '')}」可归纳为以下 ${points.length} 个要点：`
    : `题库中暂未检索到与「${question}」直接对应的内容，建议换个说法或参考相关章节练习。`;
  return {
    summary,
    points,
    chapters,
    pages,
    refs: refs.slice(0, 4).map(q => ({ question: q.question, page: q.sourcePage, chapter: q.chapter, doc: 'IPD考试.pdf' })),
    engine: 'offline',
    warning: hasSource?'未配置大模型密钥，答案由课件原文检索归纳生成，已标注出处页码。配置 LLM_API_KEY 后可切换真模型生成更自然的回答。':'未配置大模型密钥，答案由题库内容归纳生成；其中部分题目无原文出处（管理员录入），故未标注页码。'
  };
}
const QA_SYSTEM = `你是企业 IPD3.0 培训的知识问答助手。只依据提供的《IPD3.0》课件原文事实回答，不得杜撰课件没有的内容。
要求：用中文、专业有条理、分点作答；先给一句话结论，再列 3-5 个要点，每点尽量标注依据页码；语气简洁清晰。
返回严格 JSON：{"summary":"一句话结论","points":[{"text":"要点内容","page":数字或null}],"chapters":["相关章节"]}，不要 markdown 代码块。`;
async function llmAnswer(question, refs) {
  const context = refs.map(q => `【${q.sourcePage?('第'+q.sourcePage+'页·'+(q.chapter||'综合')):'管理员录入·无原文出处'}】题干：${q.question}\n解析：${cleanFact(q.explanation)}`).join('\n');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CFG.timeout);
  try {
    const resp = await fetch(`${CFG.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CFG.apiKey}` },
      body: JSON.stringify({ model: CFG.model, temperature: 0.35,
        messages: [{ role: 'system', content: QA_SYSTEM }, { role: 'user', content: `问题：${question}\n\n题库事实（部分无原文出处，不得为其编造页码）：\n${context}` }] }),
      signal: ctrl.signal,
    });
    if (!resp.ok) throw new Error(`模型接口 ${resp.status}`);
    const data = await resp.json();
    let content = data.choices?.[0]?.message?.content || '';
    content = content.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
    const obj = JSON.parse(content);
    const points = (Array.isArray(obj.points) ? obj.points : []).map(p => ({
      text: String(p.text || '').trim(), page: Number(p.page) || null
    })).filter(p => p.text).slice(0, 6);
    return {
      summary: String(obj.summary || '').trim() || '根据题库内容，要点如下：',
      points,
      chapters: Array.isArray(obj.chapters) ? obj.chapters.filter(Boolean).slice(0, 5) : [],
      pages: [...new Set(points.map(p => p.page).filter(Boolean))].sort((a, b) => a - b),
      refs: refs.slice(0, 4).map(q => ({ question: q.question, page: q.sourcePage, chapter: q.chapter, doc: 'IPD考试.pdf' })),
      engine: 'llm:' + CFG.model, warning: ''
    };
  } finally { clearTimeout(timer); }
}
/** 回答模式元信息：如实标注能力边界，不伪装联网 */
const ANSWER_MODES={
  knowledge:{label:'知识库内',note:'仅基于 IPD 题库与课件原文作答，每条要点可追溯出处页码。',topK:6},
  web:{label:'全网',note:'当前为内网演示环境，未接入外网实时搜索；已自动基于 IPD 知识库作答，保证答案可信可追溯。',topK:6},
  smart:{label:'智能',note:'知识库优先；已检索课件原文组织答案，配置大模型密钥后可融合更自然的推理表述。',topK:8}
};
/** 自然语言问答统一入口：检索题库 → LLM/离线组织，始终标注引擎与回答模式 */
// 身份/能力类问题：直接介绍自己，不去题库检索（避免"你是谁"检索到无关题干）
function isIdentityQuestion(q){
  const s=String(q||'').trim().replace(/[？?！!，,。\s]/g,'');
  return /^(你是谁|你叫什么|你是什么|自我介绍|介绍下你自己|介绍你自己|你能干什么|你能做什么|你有什么功能|你都可以帮我什么|你都可以做什么|你能帮我什么|请问你是谁|帮我介绍下你|嗨|你好|hi|hello)$/i.test(s)
    || /你是谁|你叫什么名字|做个自我介绍|介绍一下自己/.test(s);
}
function identityAnswer(){
  return {
    summary:'我是老板电器 IPD3.0 全员智能练考平台的「IPD 知识问答助理」，专门帮你学懂、练会 IPD3.0。',
    points:[
      {text:'我能回答 IPD 术语与全称、核心思想、流程阶段与门禁、DCP 决策评审点、组织与角色职责、IPMS 营销服等各类问题，并标注课件出处页码。',page:null},
      {text:'我能帮你把 1000 道题库与课件原文对照理解，遇到概念不清、流程混淆、职责混淆时给出针对性解析。',page:null},
      {text:'我会随学习闭环陪你「学—练—测—析」：结合每日一练、章节练习、卡片复习、模拟考，帮你查漏补缺、提高考核通过率和对 IPD3.0 的统一认知。',page:null},
      {text:'有问题直接问我就行；想系统巩固，也可以去左侧「章节练习」「卡片复习」「模拟考试」继续练。',page:null}
    ],
    chapters:[], pages:[], refs:[], engine:'identity'
  };
}
async function ask(question, answerMode='knowledge') {
  const info=ANSWER_MODES[answerMode]||ANSWER_MODES.knowledge;
  if(isIdentityQuestion(question)){
    const r=identityAnswer();
    r.answerMode=ANSWER_MODES[answerMode]?answerMode:'knowledge';
    r.modeLabel=info.label; r.modeNote=info.note;
    return r;
  }
  const refs = retrieve(question, info.topK);
  let r;
  if (mode() === 'llm') {
    try {
      r = await llmAnswer(question, refs);
      r.requestedMode = 'llm';
    } catch (e) {
      r = offlineAnswer(question, refs);
      r.engine = 'offline(fallback)';
      r.warning = '大模型调用失败，已降级为课件原文检索归纳：' + (e.message || e);
      r.requestedMode = 'llm';
    }
  } else {
    r = offlineAnswer(question, refs);
    r.requestedMode = 'offline';
  }
  // 附加回答模式信息（前端如实展示，不伪装）
  r.answerMode=ANSWER_MODES[answerMode]?answerMode:'knowledge';
  r.modeLabel=info.label;
  r.modeNote=info.note;
  return r;
}

module.exports = { generate, ask, mode, config: () => ({ mode: mode(), model: CFG.model, baseUrl: CFG.baseUrl, hasKey: !!CFG.apiKey }), factsFromBank, ANSWER_MODES };
