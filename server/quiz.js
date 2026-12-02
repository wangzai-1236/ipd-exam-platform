/**
 * quiz.js — 组卷、判分、答题技巧生成
 */
const { read } = require('./store');

const TYPE_NAME = { single:'单选', multiple:'多选', judge:'判断', fill:'填空' };

function norm(s){ return String(s??'').replace(/[\s，,。．.、；;：:（）()"'“”]/g,'').toLowerCase(); }

/** 判分：返回 {right, correct, userAnswerText} */
function judge(q, userAns){
  const answerIsArr = Array.isArray(q.answer);
  const ans = norm(q.answer);
  const uaSorted = Array.isArray(userAns) ? userAns.map(norm).sort().join('') : norm(userAns);
  const uaRaw = Array.isArray(userAns) ? userAns.map(norm) : norm(userAns).split(/[\s，,、]/).filter(Boolean);
  let right = false;
  if(q.type==='fill'){
    // 填空题：答案可能是数组（多空）或字符串（多个备选以 / 、 | 分隔）
    const alts = answerIsArr
      ? [q.answer.map(norm).sort().join(''), q.answer.map(norm).join(',')]
      : String(q.answer).split(/[\/、|]/).map(norm).filter(Boolean);
    const uaStr = uaSorted;
    right = alts.some(a => a===uaStr || (a.length>1 && uaStr.includes(a))) ||
            (answerIsArr && q.answer.every((v,i)=>norm(v)===norm(uaRaw[i])));
  } else if(q.type==='multiple' || answerIsArr){
    const ca = answerIsArr ? q.answer.map(norm).sort().join('') : ans.split('').sort().join('');
    right = uaSorted===ca;
  } else {
    right = uaSorted===ans;
  }
  return { right, correct:q.answer, userAnswerText:Array.isArray(userAns)?userAns.join(','):String(userAns??'') };
}

/** 组卷：按题型配额 + 章节 + 排除已练 */
// 标准考试卷：4 题型 50 题（单选10/多选20/判断10/填空10），每题 2 分满分 100
const EXAM_COUNTS={single:10,multiple:20,judge:10,fill:10};
const SCORE_PER_QUESTION=2;
function buildPaper({ counts=EXAM_COUNTS, chapter='', excludeIds=[], mode='exam', size=0, all=false }){
  let pool = read('questions').filter(q=>q.enabled!==false);
  if(chapter) pool = pool.filter(q=>q.chapter===chapter);
  const ex = new Set(excludeIds);
  const picked=[];
  const quota = size ? {single:Math.ceil(size*.4),multiple:Math.ceil(size*.27),judge:Math.ceil(size*.2),fill:Math.floor(size*.13)} : counts;
  for(const type of ['single','multiple','judge','fill']){
    let cand = pool.filter(q=>q.type===type && !ex.has(q.id));
    if(all){
      // 章节练习：只出 counts 里标记(>0)的题型，取该章节该题型全部题，不从全库补、不按配额截断
      if((quota[type]||0)<=0) continue;
      shuffle(cand);
      picked.push(...cand);
      continue;
    }
    // 题不够时允许复用（从全库该题型补足）
    if(cand.length < (quota[type]||0)){
      const fallback = read('questions').filter(q=>q.type===type && q.enabled!==false && !cand.find(c=>c.id===q.id));
      cand = cand.concat(fallback);
    }
    shuffle(cand);
    picked.push(...cand.slice(0, quota[type]||0));
  }
  // 不再跨题型打乱：按 单选→多选→判断→填空 顺序分组，做同一种题型时思路不被打断
  return picked.map(q=>({
    id:q.id, type:q.type, typeName:TYPE_NAME[q.type]||q.type, question:q.question,
    options:q.options, chapter:q.chapter, sourcePage:q.sourcePage, difficulty:q.difficulty
    // 注意：组卷不下发答案，答题时才由服务端判分
  }));
}
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }

/** 答题技巧：按题型和章节给固定提示（规则版，LLM 可替换） */
function tipFor(q, isRight){
  if(isRight) return '答对了。' + (q.type==='multiple'?'多选题注意漏选，逐项核对选项。':'保持节奏，下一题。');
  const byType = {
    single:'单选技巧：先排除明显错误的选项（如把 IPD/IPMS/IRB 缩写混淆的），再在剩余项中找关键词。',
    multiple:'多选技巧：IPD 中「角色职责」「流程阶段」「DCP 决策点」是多选高频区，逐项判断不要凭印象。',
    judge:'判断技巧：注意绝对化表述（"必须""所有""仅"），IPD 强调分阶段、分层决策，绝对化常是错的。',
    fill:'填空技巧：术语类填空题答案通常在术语表页，记住英文缩写与中文全称的对应。'
  };
  let tip = byType[q.type] || '回到原文出处对照记忆。';
  if(q.chapter && q.chapter.includes('决策')) tip += ' 决策类题目记住：DCP 是决策评审，TR 是技术评审，二者别混。';
  return tip;
}

/**
 * 错题归因：把一道题判为三类错因之一
 * - 职责混淆：考"谁来做/哪个团队/角色职责"
 * - 流程混淆：考"流程顺序/阶段门禁/评审节点"
 * - 概念不清：考"术语定义/缩写全称/核心思想"等基础概念
 * 依据题干 + 章节关键词，按优先级判定；返回 {cause, label, advice}
 */
const CAUSE_META = {
  concept: { label: '概念不清', color: '#6366f1', advice: '回到术语表与核心思想，先把定义和全称记牢。' },
  flow:    { label: '流程混淆', color: '#f59e0b', advice: '对照流程全景图，理清阶段顺序与 DCP/TR 门禁。' },
  role:    { label: '职责混淆', color: '#ec4899', advice: '整理角色职责对照表（IPMT/PDT/IRB/SPDT），明确谁决策谁执行。' },
};
function attributeCause(q) {
  const question = String(q.question || '');
  // 关键词只匹配题干：章节名（"核心思想""流程与阶段门禁"）本身含关键词，拼进来会误判
  const hit = (arr) => {
    for (const k of arr) { if (question.indexOf(k) >= 0) return true; }
    return false;
  };
  // 0) 定义型问法优先归概念
  if (hit(['是指','是什么','的全称','英文全称','中文全称','缩写','的含义','指什么','指的是','核心思想','什么是','定义','代表'])) {
    return { cause: 'concept', ...CAUSE_META.concept };
  }
  // 1) 职责/角色
  if (hit(['职责','负责','由谁','谁负责','角色','哪个团队','哪个组织','成员','组长','决策机构','执行团队','承担','主导','牵头','汇报','任命','IPMT','PDT','SPDT','LMT','RDT','TDT','CDT','RAT','评审组','本部长'])) {
    return { cause: 'role', ...CAUSE_META.role };
  }
  // 2) 流程/阶段/门禁
  if (hit(['流程','阶段','门禁','评审','DCP','TR','CDCP','PDCP','ADCP','EDCP','EOX','顺序','先后','步骤','概念阶段','计划阶段','开发阶段','验证阶段','发布阶段','生命周期','节点','里程碑','退出','终止','之后','之前','进入'])) {
    return { cause: 'flow', ...CAUSE_META.flow };
  }
  // 3) 其余归为概念
  return { cause: 'concept', ...CAUSE_META.concept };
}

module.exports = { judge, buildPaper, tipFor, norm, TYPE_NAME, shuffle, EXAM_COUNTS, SCORE_PER_QUESTION, attributeCause, CAUSE_META };
