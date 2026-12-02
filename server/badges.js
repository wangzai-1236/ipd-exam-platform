/**
 * badges.js — 勋章体系
 * 基于服务端数据（练习记录/考试/错题）计算用户成就。
 * 闯关/卡片复习数据存在浏览器本地，由前端合并后补全对应勋章。
 */
const { read } = require('./store');

// 勋章定义：id / 名称 / 说明 / 图标(emoji) / 色系 / 类别 / 目标值
const BADGES = [
  // 练习类
  { id:'first',    name:'初露锋芒', desc:'完成第 1 次练习',              icon:'🌱', color:'#3b82f6', cat:'练习', target:1 },
  { id:'practice10',name:'勤学不辍', desc:'累计完成 10 次练习',          icon:'📖', color:'#6366f1', cat:'练习', target:10 },
  { id:'practice50',name:'百炼成钢', desc:'累计完成 50 次练习',          icon:'🔥', color:'#f59e0b', cat:'练习', target:50 },
  { id:'perfect',  name:'满分达人', desc:'单次练习正确率达到 100%',     icon:'💯', color:'#ec4899', cat:'练习', target:1 },
  // 考试类
  { id:'exam1',    name:'考场新兵', desc:'完成 1 次模拟考试',            icon:'📝', color:'#0891b2', cat:'考试', target:1 },
  { id:'exam80',   name:'高分通过', desc:'考试得分达到 80 分及以上',    icon:'🎯', color:'#059669', cat:'考试', target:80 },
  { id:'exam100',  name:'满分学霸', desc:'考试拿到 100 分满分',         icon:'🏆', color:'#d97706', cat:'考试', target:100 },
  // 精进类（服务端可算）
  { id:'mistake5', name:'错题猎手', desc:'掌握 5 道错题',                icon:'🧹', color:'#8b5cf6', cat:'精进', target:5 },
  { id:'allchapters',name:'七章全能',desc:'七大章节都练习过',           icon:'🎓', color:'#4f46e5', cat:'精进', target:7 },
  // 精进类（前端本地数据补全）
  { id:'challenge1',name:'闯关先锋',desc:'通关 1 个关卡',                icon:'🚩', color:'#10b981', cat:'闯关', target:1, local:true },
  { id:'challenge7',name:'闯关王者',desc:'7 个关卡全部通关',            icon:'👑', color:'#eab308', cat:'闯关', target:7, local:true },
  { id:'cards100', name:'卡片达人', desc:'累计翻看 100 张复习卡',       icon:'🃏', color:'#db2777', cat:'闯关', target:100, local:true },
];

/**
 * 计算用户成就进度
 * @returns { total, earned:[id], progress:{id:当前值}, badges }
 */
function compute(userId) {
  const recs = read('records').filter(r => r.userId === userId);
  const mistakes = read('mistakes').filter(x => x.userId === userId);
  const practiceCount = recs.length;
  const examRecs = recs.filter(r => r.mode === 'exam');
  const hasPerfectPractice = recs.some(r => r.total > 0 && r.rate >= 100);
  const maxExamScore = examRecs.length ? Math.max(...examRecs.map(r => Math.round((r.right||0) * (r.perScore||2)))) : 0;
  const mastered = mistakes.filter(x => x.mastered).length;
  // 练过的章节集合
  const chapters = new Set();
  recs.forEach(r => (r.answers||[]).forEach(a => { if (a.chapter) chapters.add(a.chapter); }));

  const progress = {
    first: practiceCount,
    practice10: practiceCount,
    practice50: practiceCount,
    perfect: hasPerfectPractice ? 1 : 0,
    exam1: examRecs.length,
    exam80: maxExamScore,
    exam100: maxExamScore,
    mistake5: mastered,
    allchapters: chapters.size,
  };
  const earned = BADGES.filter(b => !b.local && (progress[b.id]||0) >= b.target).map(b => b.id);
  return { total: BADGES.length, earned, progress, badges: BADGES.filter(b => !b.local) };
}

module.exports = { BADGES, compute };
