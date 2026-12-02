/* IPD3.0全员智能练考平台 · 前端 */
const $=(s)=>document.querySelector(s), $$=(s)=>Array.from(document.querySelectorAll(s));
let USER=JSON.parse((localStorage.getItem('ipd_user')||sessionStorage.getItem('ipd_user'))||'null');
let META={total:0,chapters:[],types:[]};
// 章节数用实际章节列表动态显示（1~99 中文，超出用阿拉伯数字）
function chapCountCn(){
  const n=(META.chapters||[]).length;
  const d=['零','一','二','三','四','五','六','七','八','九'];
  if(n<10)return d[n];
  if(n<20)return '十'+(n%10?d[n%10]:'');
  return String(n);
}
let state={daily:false,page:'home',chapter:'',chapterType:'',mode:'practice',paper:null,answers:{},correctIds:new Set(),result:null,typeFilter:'',chapterFilter:'',authorFilter:'',kw:'',causeFilter:'all',misPage:1,misSize:20,favPage:1,favSize:20,recPage:1,recSize:20,bankPage:1,bankSize:20,examPage:1,examSize:20,memPage:1,memSize:20,knPage:1,knSize:10};

async function api(path,opts={}){
  const r=await fetch(path,{headers:{'Content-Type':'application/json'},...opts,body:opts.body?JSON.stringify(opts.body):undefined});
  const d=await r.json();
  if(!r.ok)throw new Error(d.error||'请求失败');
  return d;
}
function toast(m){$('#toastMsg').textContent=m;$('#toast').classList.add('show');clearTimeout(window._t);window._t=setTimeout(()=>$('#toast').classList.remove('show'),2400);}
function needLogin(){if(!USER){showLogin();return false;}return true;}
// 考试列表统一带身份参数，让后端的部门可见范围正确生效
function examsUrl(){
  const p=new URLSearchParams();
  if(USER){p.set('userId',USER.id);p.set('role',USER.role);p.set('dept',USER.dept||'');}
  return '/api/exams'+(p.toString()?'?'+p:'');
}
function showLogin(){
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>选择身份登录（演示账号）</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="field"><label>手机号</label><input id="lgPhone" placeholder="请输入手机号" inputmode="numeric" maxlength="11"></div>
      <div class="field"><label>密码</label><div class="pwd-wrap"><input id="lgPwd" type="password" placeholder="演示密码见下方"><button type="button" class="pwd-eye" onclick="togglePwd('lgPwd',this)" aria-label="显示密码">${EYE_OFF}</button></div></div>
      <div class="notice"><b>演示账号（手机号 / 密码）：</b><br>15865432356 / Wangwei@2026（成员/管理员/超管）<br>13900001001 / leader123（管理员）<br>18567437238 / Chenligen@2026（成员）</div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="doLogin()">登录</button></div>`;
  $('#modal').classList.remove('hidden');enhanceSelects($('#modalBox'));
}
function closeModal(){$('#modal').classList.add('hidden');}
async function doLogin(){
  try{
    const u=await api('/api/login',{method:'POST',body:{phone:$('#lgPhone').value.trim(),password:$('#lgPwd').value.trim()}});
    USER=u;localStorage.setItem('ipd_user',JSON.stringify(u));closeModal();updateUser();render();refreshNotice();
    toast('欢迎，'+u.name);
  }catch(e){toast(e.message);}
}
const ROLE_LABEL={employee:'普通成员',admin:'普通管理员',superadmin:'超级管理员',leader:'培训负责人'};
const ROLE_ORDER={superadmin:0,admin:1,employee:2,leader:3};
// 角色可见导航默认配置（超管可在"角色权限"页改）
const DEFAULT_ROLE_CFG={
  employee:['home','challenge','cards','practice','chapters','exam','mistakes','favorites','records','ask','profile'],
  admin:['home','challenge','cards','practice','chapters','exam','mistakes','favorites','records','ask','profile','admin-questions','admin-chapters','admin-knowledge','admin-exams','admin-stats','admin-members'],
  superadmin:['home','challenge','cards','practice','chapters','exam','mistakes','favorites','records','ask','profile','admin-questions','admin-chapters','admin-knowledge','admin-exams','admin-stats','admin-members','admin-roles']
};
let ROLE_CFG=null;
function roleLabel(r){return ROLE_LABEL[r]||r||'';}
async function loadRoleCfg(){try{ROLE_CFG=await api('/api/roles/config')||DEFAULT_ROLE_CFG;}catch(e){ROLE_CFG=DEFAULT_ROLE_CFG;}}
function navVisible(nav){
  if(!nav)return false;
  const pg=nav.dataset.page;
  if(!pg.startsWith('admin-'))return true;
  if(!USER)return false;
  const r=USER.role,cfg=ROLE_CFG||DEFAULT_ROLE_CFG;
  const allowed=cfg[r]||DEFAULT_ROLE_CFG[r]||[];
  return allowed.includes(pg);
}
function applyRoleNav(){
  $$('.nav-item').forEach(el=>{
    const vis=navVisible(el);
    el.style.display=vis?'':'none';
  });
  // 管理后台标题与分组小标题：管理员及以上才显示
  const anyAdmin=USER&&['admin','superadmin'].includes(USER.role);
  const adminTitle=$('#adminSideTitle');
  if(adminTitle)adminTitle.style.display=anyAdmin?'':'none';
  $$('.admin-group').forEach(el=>{el.style.display=anyAdmin?'':'none';});
}
function updateUser(){
  const box=$('#userBox');
  if(box)box.innerHTML=USER?`<span class="u-avatar">${esc((USER.name||'用').slice(0,1))}</span><span class="u-name">${esc(USER.name)} · ${roleLabel(USER.role)}</span><span class="u-caret">▾</span>`:'<span class="u-name">未登录</span><span class="u-caret">▾</span>';
  applyRoleNav();
}
let USER_MENU_OPEN=false;
function toggleUserMenu(ev){
  ev.stopPropagation();
  if(!USER){showLogin();return;}
  USER_MENU_OPEN=!USER_MENU_OPEN;
  $('#userMenu').classList.toggle('open',USER_MENU_OPEN);
  $('#userBox').classList.toggle('on',USER_MENU_OPEN);
  if(USER_MENU_OPEN)renderUserMenu();
}
/* 用户菜单操作项：线性风格图标（stroke） */
const UM_LINE_ICONS={
  pwd:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.3"/></svg>`,
  user:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c0-4.1 3.4-7 7.5-7s7.5 2.9 7.5 7"/></svg>`,
  logout:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>`
};
/* 解析/出处前的线性小图标 */
const EXP_LINE_ICONS={
  book:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C9.6 5.2 6.6 5.2 4 6v12c2.6-.8 5.6-.8 8 .8 2.4-1.6 5.4-1.6 8-.8V6c-2.6-.8-5.6-.8-8 .5z"/><path d="M12 6.5V18.8"/></svg>`,
  file:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 14h8M8 17.5h6"/></svg>`
};
function renderUserMenu(){
  const me=$('#userMenu');if(!me)return;
  const roles=USER.roles||[USER.role];
  const multi=roles.length>1;
  me.innerHTML=`<div class="um-head">
      <span class="um-avatar">${esc((USER.name||'用').slice(0,1))}</span>
      <div class="um-info"><b>${esc(USER.name)}<em class="um-role-n">${roles.length} 个角色</em></b><span class="um-dept">${USER.system?esc(USER.system)+' · ':''}${esc(USER.dept||'')}</span>${USER.phone?`<span class="um-phone">${esc(USER.phone)}</span>`:''}</div>
    </div>
    <div class="um-section-t">当前身份</div>
    <div class="um-current">${roleLabel(USER.role)} <span>✓</span></div>
    ${multi?`<div class="um-section-t">切换身份 <em>该账号拥有多个角色</em></div>
      ${roles.filter(r=>r!==USER.role).map(r=>`<div class="um-role" onclick="switchRole('${r}')"><span class="um-ri">${r==='superadmin'?'⚙':r==='admin'?'⚑':'◉'}</span>${roleLabel(r)}<span class="um-go">→</span></div>`).join('')}`
      :'<div class="um-single">该账号仅有 1 个角色，无需切换</div>'}
    <div class="um-divider"></div>
    <div class="um-action" onclick="openChangePwd()"><span>${UM_LINE_ICONS.pwd}</span>修改密码</div>
    <div class="um-action" onclick="goPage('profile')"><span>${UM_LINE_ICONS.user}</span>个人中心</div>
    <div class="um-action danger" onclick="doLogout()"><span>${UM_LINE_ICONS.logout}</span>退出登录</div>`;
}
function closeUserMenu(){USER_MENU_OPEN=false;const m=$('#userMenu');if(m)m.classList.remove('open');const b=$('#userBox');if(b)b.classList.remove('on');}
function switchRole(r){
  if(!USER||!USER.roles||USER.roles.length<2){toast('该账号只有一个角色，无法切换');return;}
  USER.role=r;localStorage.setItem('ipd_user',JSON.stringify(USER));
  closeUserMenu();updateUser();
  // 若当前页无权限则回首页
  const nav=$(`.nav-item[data-page="${state.page}"]`);
  if(state.page.startsWith('admin-')&&!navVisible(nav)){goPage('home');}
  else render();
  toast('已切换为 '+roleLabel(r));
  refreshNotice();
}
function doLogout(){
  USER=null;localStorage.removeItem('ipd_user');sessionStorage.removeItem('ipd_user');closeUserMenu();
  location.href='/login.html';
}
// 强密码规则提示与校验（前后端一致）
function pwdCheck(p){
  const s=String(p||'');const rules=[
    {ok:s.length>=8,t:'至少 8 位'},
    {ok:/[A-Z]/.test(s),t:'大写字母'},
    {ok:/[a-z]/.test(s),t:'小写字母'},
    {ok:/\d/.test(s),t:'数字'},
    {ok:/[^A-Za-z0-9]/.test(s),t:'特殊符号'}
  ];
  return {ok:rules.every(r=>r.ok),rules};
}
function openChangePwd(){
  closeUserMenu();
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>修改密码</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="field"><label>原密码 <span class="req-star">*</span></label><div class="pwd-wrap"><input id="pwdOld" type="password" placeholder="请输入当前密码"><button type="button" class="pwd-eye" onclick="togglePwd('pwdOld',this)" aria-label="显示密码">${EYE_OFF}</button></div></div>
      <div class="field"><label>新密码 <span class="req-star">*</span></label><div class="pwd-wrap"><input id="pwdNew" type="password" placeholder="≥8 位，含大写/小写/数字/特殊符号" oninput="renderPwdRules('pwdNew')"><button type="button" class="pwd-eye" onclick="togglePwd('pwdNew',this)" aria-label="显示密码">${EYE_OFF}</button></div></div>
      <div class="field"><label>确认新密码 <span class="req-star">*</span></label><div class="pwd-wrap"><input id="pwdNew2" type="password" placeholder="再次输入新密码"><button type="button" class="pwd-eye" onclick="togglePwd('pwdNew2',this)" aria-label="显示密码">${EYE_OFF}</button></div></div>
      <div class="pwd-rules" id="pwdRules"></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="doChangePwd()">确认修改</button></div>`;
  $('#modal').classList.remove('hidden');renderPwdRules('pwdNew');
}
// 当前密码弹窗的输入框 id（供规则渲染/随机生成共用）
let PWD_INPUT_ID='pwdNew';
function genStrongPwd(){
  // 保证 5 类字符各至少 1 个，再补足到 12 位，最后安全洗牌
  const groups=[ 'ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghjkmnpqrstuvwxyz', '23456789', '!@#$%^&*?-' ];
  const pick=a=>{const arr=new Uint32Array(1);crypto.getRandomValues(arr);return a[arr[0]%a.length];};
  let s='';groups.forEach(g=>{s+=pick(g);});
  const all=groups.join('');
  while(s.length<12)s+=pick(all);
  const chars=s.split('');
  for(let i=chars.length-1;i>0;i--){const arr=new Uint32Array(1);crypto.getRandomValues(arr);const j=arr[0]%(i+1);[chars[i],chars[j]]=[chars[j],chars[i]];}
  return chars.join('');
}
function genPwdFor(inputId){
  const src=inputId||PWD_INPUT_ID;
  const el=$('#'+src);if(!el){toast('未找到密码输入框');return;}
  el.value=genStrongPwd();
  // 若是隐藏态，生成后临时显示密码方便复制
  if(el.type==='password')el.type='text';
  const wrap=el.closest('.pwd-wrap'),eye=wrap&&wrap.querySelector('.pwd-eye');
  if(eye)eye.innerHTML=EYE_ON;
  renderPwdRules(src);
  toast('已生成强密码（12位，已显示可复制）');
}
const DICE_IC=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/></svg>`;
function renderPwdRules(inputId){
  const box=$('#pwdRules'),src=inputId||PWD_INPUT_ID||'pwdNew',v=$(('#'+src))?$('#'+src).value:'';
  PWD_INPUT_ID=src;
  if(!box)return;
  const {rules}=pwdCheck(v);
  box.innerHTML=`<div class="pr-t">密码规则（需全部满足）<button type="button" class="pwd-gen" onclick="genPwdFor('${src}')" title="随机生成强密码">${DICE_IC}随机生成</button></div><div class="pr-list">${rules.map(r=>`<span class="${r.ok?'ok':''}">${r.ok?'✓':'○'} ${r.t}</span>`).join('')}</div>`;
}
async function doChangePwd(){
  const old=$('#pwdOld').value,nw=$('#pwdNew').value,nw2=$('#pwdNew2').value;
  if(!old){toast('请输入原密码');return;}
  const chk=pwdCheck(nw);if(!chk.ok){toast('新密码不符合规则，请检查下方要求');return;}
  if(nw!==nw2){toast('两次输入的新密码不一致');return;}
  try{
    await api('/api/password/change',{method:'POST',body:{userId:USER.id,oldPassword:old,newPassword:nw}});
    closeModal();toast('密码修改成功，请牢记新密码');
  }catch(e){toast(e.message);}
}

/* ===== 管理端：成员管理（管理员/超管）===== */
/* 成员管理筛选状态（切页保留） */
let MEMBER_FILTER={kw:'',system:'',dept:'',role:''};
async function renderAdminMembers(){
  const all=await api('/api/users');
  const f=MEMBER_FILTER;
  // 从全量数据提取筛选项
  const systems=[...new Set(all.map(u=>u.system).filter(Boolean))].sort();
  const depts=[...new Set(all.map(u=>u.dept).filter(Boolean))].sort();
  // 过滤
  const kw=f.kw.trim().toLowerCase();
  const users=all.filter(u=>{
    if(kw&&!((u.name||'')+(u.phone||'')+(u.dept||'')+(u.system||'')).toLowerCase().includes(kw))return false;
    if(f.system&&u.system!==f.system)return false;
    if(f.dept&&u.dept!==f.dept)return false;
    if(f.role&&!(u.roles||[u.role]).includes(f.role))return false;
    return true;
  });
  const sel=(id,label,opts,cur)=>`<select onchange="MEMBER_FILTER.${id}=this.value;state.memPage=1;render()"><option value="">${label}</option>${opts.map(o=>`<option value="${esc(o)}" ${cur===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>成员管理</h2><span class="hd-pill" id="memPill"><b>${users.length}</b> 位</span></div><button class="btn btn-primary" onclick="openAddMember()">＋ 新增成员</button></div>
    <div class="panel">
      <div class="member-toolbar">
        <input id="memKw" class="mem-kw" placeholder="搜索姓名 / 手机号 / 部门" value="${esc(f.kw)}" oninput="MEMBER_FILTER.kw=this.value;state.memPage=1;renderMembersTableOnly()">
        ${sel('system','全部体系',systems,f.system)}
        ${sel('dept','全部部门',depts,f.dept)}
        <select onchange="MEMBER_FILTER.role=this.value;state.memPage=1;render()"><option value="">全部角色</option>${['employee','admin','superadmin'].map(r=>`<option value="${r}" ${f.role===r?'selected':''}>${roleLabel(r)}</option>`).join('')}</select>
        <button class="btn" onclick="exportMembers()" title="导出当前筛选结果，未筛选则导出全部">⇩ 导出成员</button>
        <div class="ff-actions"><button class="btn ff-reset" onclick="resetMemberFilter()">重置</button><button class="btn btn-primary ff-query" onclick="queryMemberFilter()">查询</button></div>
      </div>
      <div id="memTableWrap"></div><div id="memPager"></div>
    </div>`;
  renderMembersTableTo(users);
}
/* 成员筛选：重置清空条件，查询只重绘表格并提示 */
function resetMemberFilter(){
  MEMBER_FILTER={kw:'',system:'',dept:'',role:''};
  state.memPage=1;render();
}
function queryMemberFilter(){
  state.memPage=1;renderMembersTableOnly();
  toast('已按当前条件查询');
}
/* 成员导出：按当前筛选条件导出全部结果（不受分页限制），CSV 带 BOM，Excel 打开中文不乱码 */
async function exportMembers(){
  try{
    const all=await api('/api/users/export',{method:'POST',body:{actorId:USER?USER.id:''}});
    const f=MEMBER_FILTER,kw=f.kw.trim().toLowerCase();
    const users=all.filter(u=>{
      if(kw&&!((u.name||'')+(u.phone||'')+(u.dept||'')+(u.system||'')).toLowerCase().includes(kw))return false;
      if(f.system&&u.system!==f.system)return false;
      if(f.dept&&u.dept!==f.dept)return false;
      if(f.role&&!(u.roles||[u.role]).includes(f.role))return false;
      return true;
    });
    if(!users.length){toast('当前筛选没有成员可导出');return;}
    const escCsv=c=>{const s=String(c==null?'':c);return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
    const head=['姓名','体系','部门','手机号','密码','角色','状态'];
    const rows=[head].concat(users.map(u=>[
      u.name||'',u.system||'',u.dept||'',u.phone||'',u.password||'',
      (u.roles||[u.role]).slice().sort((a,b)=>(ROLE_ORDER[a]??9)-(ROLE_ORDER[b]??9)).map(roleLabel).join(';'),
      '正常'
    ]));
    const csv='\uFEFF'+rows.map(r=>r.map(escCsv).join(',')).join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
    a.download=`IPD成员清单_${users.length}位_${stamp}.csv`;
    document.body.appendChild(a);a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},200);
    toast(`已导出 ${users.length} 位成员（当前筛选结果）`);
  }catch(e){toast('导出失败：'+e.message);}
}
/* 只重绘表格（搜索框输入时用，避免整页重绘丢焦点/下拉状态） */
function renderMembersTableOnly(){
  const wrap=$('#memTableWrap');if(!wrap)return;
  const f=MEMBER_FILTER,kw=f.kw.trim().toLowerCase();
  api('/api/users').then(all=>{
    const users=all.filter(u=>{
      if(kw&&!((u.name||'')+(u.phone||'')+(u.dept||'')+(u.system||'')).toLowerCase().includes(kw))return false;
      if(f.system&&u.system!==f.system)return false;
      if(f.dept&&u.dept!==f.dept)return false;
      if(f.role&&!(u.roles||[u.role]).includes(f.role))return false;
      return true;
    });
    renderMembersTableTo(users);
  });
}
/* 成员表格 + 分页（整页渲染与搜索局部刷新共用） */
function renderMembersTableTo(users){
  const total=users.length,pages=Math.max(1,Math.ceil(total/state.memSize));
  state.memPage=Math.min(Math.max(1,state.memPage),pages);
  const pageList=users.slice((state.memPage-1)*state.memSize,state.memPage*state.memSize);
  const wrap=$('#memTableWrap');if(wrap)wrap.innerHTML=membersTableHTML(pageList);
  const pager=$('#memPager');if(pager)pager.innerHTML=total?paginationHTML(total,state.memPage,state.memSize,'memGoPage','memSetSize'):'';
  const pill=$('#memPill');if(pill)pill.innerHTML=`<b>${total}</b> 位`;
}
function memGoPage(p){state.memPage=p;render();}
function memSetSize(v){state.memSize=Number(v)||20;state.memPage=1;render();}
function membersTableHTML(users){
  return `<table class="m-table"><colgroup><col style="width:12%"><col style="width:11%"><col style="width:14%"><col style="width:13%"><col style="width:25%"><col style="width:8%"><col style="width:17%"></colgroup><thead><tr><th>姓名</th><th>体系</th><th>部门</th><th>手机号</th><th>角色</th><th>状态</th><th class="m-op-cell">操作</th></tr></thead><tbody>
      ${users.length?users.map(u=>`<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.system||'—')}</td><td>${esc(u.dept||'—')}</td><td style="font-size:11px;color:var(--ink2)">${esc(u.phone||'—')}</td><td class="m-role-cell">${(u.roles||[u.role]).slice().sort((a,b)=>(ROLE_ORDER[a]??9)-(ROLE_ORDER[b]??9)).map(r=>`<span class="author-badge ${r==='superadmin'?'a-purple':r==='admin'?'a-orange':'a-blue'}">${roleLabel(r)}</span>`).join('')}</td><td><span class="author-badge a-green">正常</span></td><td class="m-op-cell"><button class="btn" onclick="openResetPwd('${u.id}','${esc(u.name)}')">重置密码</button><button class="btn btn-del" onclick="confirmDelUser('${u.id}','${esc(u.name)}')" title="删除成员">删除</button></td></tr>`).join(''):'<tr><td colspan="7" style="text-align:center;color:var(--ink3);padding:30px">没有符合条件的成员，试试调整筛选条件</td></tr>'}
      </tbody></table>`;
}
function openAddMember(){
  const meIsSuper=!!(USER&&USER.role==='superadmin');
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>新增成员</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="grid2"><div class="field"><label>姓名 <span class="req-star">*</span></label><input id="mName" placeholder="真实姓名"></div><div class="field"><label>手机号 <span class="req-star">*</span></label><input id="mPhone" placeholder="如：15800000000"></div></div>
      <div class="grid2"><div class="field"><label>体系 <span class="req-star">*</span></label><input id="mSystem" placeholder="如：技术体系 / 营销体系"></div><div class="field"><label>部门 <span class="req-star">*</span></label><input id="mDept" placeholder="如：大模型开发部"></div></div>
      <div class="field"><label>角色（可多选） <span class="req-star">*</span></label>
        <div class="role-checks">
          <label><input type="checkbox" class="mRole" value="employee" checked> 普通成员</label>
          <label><input type="checkbox" class="mRole" value="admin"> 普通管理员</label>
          ${meIsSuper?'<label><input type="checkbox" class="mRole" value="superadmin"> 超级管理员</label>':''}
        </div>
        ${meIsSuper?'':'<div class="role-tip">超级管理员仅可由超级管理员分配</div>'}
      </div>
      <div class="field"><label>初始密码 <span class="req-star">*</span></label><div class="pwd-wrap"><input id="mPwd" type="password" placeholder="≥8位，含大写/小写/数字/特殊符号" oninput="renderPwdRules('mPwd')"><button type="button" class="pwd-eye" onclick="togglePwd('mPwd',this)" aria-label="显示密码">${EYE_OFF}</button></div></div>
      <div class="pwd-rules" id="pwdRules"></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="doAddMember()">创建成员</button></div>`;
  $('#modal').classList.remove('hidden');renderPwdRules('mPwd');
}
async function doAddMember(){
  const name=$('#mName').value.trim(),dept=$('#mDept').value.trim(),pwd=$('#mPwd').value;
  const system=$('#mSystem').value.trim(),phone=$('#mPhone').value.trim();
  const roles=[...document.querySelectorAll('.mRole:checked')].map(x=>x.value);
  if(!name||!phone||!system||!dept){toast('姓名、手机号、体系与部门均为必填');return;}
  if(!roles.length){toast('至少选择一个角色');return;}
  const chk=pwdCheck(pwd);if(!chk.ok){toast('初始密码不符合规则');return;}
  try{await api('/api/users/create',{method:'POST',body:{actorId:USER.id,actorRole:USER.role,name,system,dept,phone,roles,password:pwd}});closeModal();toast('成员已创建');render();}
  catch(e){toast(e.message);}
}
function openResetPwd(id,name){
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>重置密码 · ${esc(name)}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="field"><label>新密码 <span class="req-star">*</span></label><div class="pwd-wrap"><input id="rpPwd" type="password" placeholder="≥8位，含大写/小写/数字/特殊符号" oninput="renderPwdRules('rpPwd')"><button type="button" class="pwd-eye" onclick="togglePwd('rpPwd',this)" aria-label="显示密码">${EYE_OFF}</button></div></div>
      <div class="pwd-rules" id="pwdRules"></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="doResetPwd('${id}')">确认重置</button></div>`;
  $('#modal').classList.remove('hidden');renderPwdRules('rpPwd');
}
async function doResetPwd(id){
  const pwd=$('#rpPwd').value;
  const chk=pwdCheck(pwd);if(!chk.ok){toast('新密码不符合规则');return;}
  try{const r=await api('/api/users/reset-password',{method:'POST',body:{actorId:USER.id,userId:id,newPassword:pwd}});closeModal();toast('已重置 '+r.name+' 的密码');}
  catch(e){toast(e.message);}
}
/* 删除成员：二次确认，说明会一并清除学习数据 */
function confirmDelUser(id,name){
  if(id===USER.id){toast('不能删除当前登录账号');return;}
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>删除成员 · ${esc(name)}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice del-warn">确定要删除成员「<b>${esc(name)}</b>」吗？<div style="margin-top:8px">该账号的练习记录、错题本、收藏将一并清除，且<b>不可恢复</b>。</div></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-danger" onclick="doDelUser('${id}')">确认删除</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function doDelUser(id){
  try{const r=await api('/api/users/delete',{method:'POST',body:{actorId:USER.id,userId:id}});closeModal();toast('已删除成员 '+r.name);render();}
  catch(e){toast(e.message);}
}

/* ===== 管理端：角色权限配置（仅超管）===== */
const ROLE_NAV_ITEMS=[
  {id:'home',name:'平台首页'},{id:'challenge',name:'答题闯关'},{id:'cards',name:'卡片复习'},
  {id:'practice',name:'每日一练'},{id:'chapters',name:'章节练习'},{id:'exam',name:'模拟考试'},
  {id:'mistakes',name:'错题本'},{id:'favorites',name:'我的收藏'},{id:'records',name:'学习记录'},
  {id:'ask',name:'AI 问答助手'},{id:'profile',name:'个人中心'},
  {id:'admin-questions',name:'题库管理'},{id:'admin-chapters',name:'章节管理'},{id:'admin-knowledge',name:'知识管理'},{id:'admin-exams',name:'考试发布'},
  {id:'admin-stats',name:'数据看板'},{id:'admin-members',name:'成员管理'},{id:'admin-roles',name:'角色权限'}
];
async function renderAdminRoles(){
  const cfg=ROLE_CFG||DEFAULT_ROLE_CFG;
  $('#main').innerHTML=`<div class="panel-hd"><h2>角色权限</h2><span class="sub">超级管理员专用 · 配置每种角色可见的导航模块</span></div>
    <div class="notice" style="margin-bottom:16px"><b>说明：</b>勾选即表示该角色可以看到并使用对应模块。保存后成员登录后立即生效。</div>
    <div class="panel" style="overflow-x:auto">
      <table><thead><tr><th style="min-width:130px">导航模块</th>${['employee','admin','superadmin'].map(r=>`<th style="text-align:center">${roleLabel(r)}</th>`).join('')}</tr></thead><tbody>
      ${ROLE_NAV_ITEMS.map(item=>`<tr><td><b>${item.name}</b></td>${['employee','admin','superadmin'].map(r=>`<td style="text-align:center"><input type="checkbox" class="rc-cb" data-role="${r}" data-nav="${item.id}" ${(cfg[r]||[]).includes(item.id)?'checked':''} ${r==='superadmin'?'disabled title="超级管理员始终拥有全部权限"':''}></td>`).join('')}</tr>`).join('')}
      </tbody></table>
      <div style="margin-top:16px;text-align:right"><button class="btn btn-primary" onclick="saveRoleCfg()">保存权限配置</button></div>
    </div>`;
}
async function saveRoleCfg(){
  const cfg={};
  ['employee','admin','superadmin'].forEach(r=>{cfg[r]=[...document.querySelectorAll(`.rc-cb[data-role="${r}"]:checked`)].map(x=>x.dataset.nav);});
  cfg.superadmin=ROLE_NAV_ITEMS.map(x=>x.id); // 超管始终全量
  try{await api('/api/roles/config',{method:'POST',body:{actorId:USER.id,config:cfg}});ROLE_CFG=cfg;applyRoleNav();toast('角色权限已保存');}
  catch(e){toast(e.message);}
}
document.addEventListener('click',e=>{
  if(USER_MENU_OPEN&&!e.target.closest('#userWrap'))closeUserMenu();
});

/* ===== 导航 ===== */
/* 考试答题中切换模块：先阻拦确认，避免无声丢失作答进度 */
function inActiveExam(){
  return state.mode==='exam'&&!!(state.paper&&state.paper.length)&&!state.submitted;
}
/* 章节练习/每日一练答题中（非考试）：切走也要提示 */
function inActivePractice(){
  if(state.mode==='practice'&&state.daily&&!state.quizStarted)return false; /* 每日一练未点开始，只是看题 */
  return state.mode==='practice'&&!!(state.paper&&state.paper.length)&&!state.submitted;
}
function guardExamLeave(next){
  if(inActivePractice()){
    window._examLeaveNext=next;
    const total=state.paper.length;
    const done=Object.keys(state.answers||{}).filter(k=>{const v=state.answers[k];return v&&(!Array.isArray(v)||v.length);}).length;
    const src=state.chapter?`「${esc(state.chapter)} · ${TYPE_NAME[state.chapterType]||''}练习」`:'本次练习';
    $('#modalBox').innerHTML=`<div class="modal-hd"><b>练习进行中，确认离开？</b><span class="x" onclick="closeModal()">×</span></div>
      <div class="modal-bd">
        <div class="notice sub-warn"><b>${src} · 已答 ${done} / ${total} 题</b><br>直接切走会丢失本次作答与判分解析，且无法恢复。</div>
        <div class="exl-tips"><div><b>继续做题</b><span>留在本页，继续本次练习</span></div><div><b>交卷判分并离开</b><span>立即提交已作答部分、查看解析，再前往所选模块</span></div></div>
      </div>
      <div class="modal-ft"><button class="btn" onclick="closeModal()">继续做题</button><button class="btn btn-primary" onclick="submitPracticeAndLeave()" ${done?'':'disabled'}>交卷判分并离开</button><button class="btn btn-del" onclick="abandonPracticeAndLeave()">放弃作答直接离开</button></div>`;
    $('#modal').classList.remove('hidden');
    return;
  }
  if(!inActiveExam()){next();return;}
  window._examLeaveNext=next;
  const total=state.paper.length;
  const done=Object.keys(state.answers||{}).filter(k=>{const v=state.answers[k];return v&&(!Array.isArray(v)||v.length);}).length;
  const left=fmtSec(Math.max(0,(state.examLimitSec||3600)-sec));
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>考试进行中，确认离开？</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice sub-warn"><b>已答 ${done} / ${total} 题 · 剩余 ${left}</b><br>考试计时不会因本提示暂停；直接切走会丢失本卷已作答的内容，且无法恢复。</div>
      <div class="exl-tips"><div><b>继续做题</b><span>留在本页，倒计时正常进行</span></div><div><b>直接交卷并离开</b><span>未作答按 0 分计，判分后不可修改，再前往所选模块</span></div></div>
    </div>
    <div class="modal-ft"><button class="btn btn-primary" onclick="closeModal()">继续做题</button><button class="btn btn-del" onclick="submitExamAndLeave()">直接交卷并离开</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function submitExamAndLeave(){
  const next=window._examLeaveNext;window._examLeaveNext=null;
  try{await doSubmitExam();}catch(e){toast('交卷失败：'+e.message);return;}
  if(next)next();
}
/* 练习答题中切走：先提交判分，再跳转 */
async function submitPracticeAndLeave(){
  const next=window._examLeaveNext;
  closeModal();
  try{await submitPractice();}catch(e){toast('提交失败：'+e.message);return;}
  if(next){window._examLeaveNext=null;next();}
}
/* 练习答题中切走：放弃作答直接跳转 */
function abandonPracticeAndLeave(){
  const next=window._examLeaveNext;window._examLeaveNext=null;
  clearInterval(window._timer);window._timer=null;
  closeModal();
  if(next)next();
}
$$('.nav-item').forEach(el=>el.onclick=()=>{
  const pg=el.dataset.page;
  if(pg.startsWith('admin-')&&!navVisible(el)){toast('当前角色无权访问该功能');showLogin();return;}
  guardExamLeave(()=>{
    state.page=pg;state.paper=null;state.examId=null;state.result=null;state.submitted=false;state.lastResult=null;state.gradeMap=null;state.daily=false;clearInterval(window._timer);
    $$('.nav-item').forEach(x=>x.classList.toggle('on',x===el));
    render();
  });
});

/* ===== 首页 ===== */
/* 首页 3D 图标 SVG 库（渐变+高光+投影，对标参考图玻璃科技风） */
const ICON3D={
  book:`<svg viewBox="0 0 72 72"><defs><linearGradient id="b1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c9dff"/><stop offset="1" stop-color="#4f46e5"/></linearGradient><linearGradient id="b2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dbe6ff"/><stop offset="1" stop-color="#b9ccff"/></linearGradient></defs><ellipse cx="36" cy="60" rx="24" ry="5" fill="#c7d2fe" opacity=".5"/><path d="M18 22 Q36 16 54 22 L54 52 Q36 46 18 52 Z" fill="url(#b2)"/><path d="M18 22 Q36 16 54 22 L52 27 Q36 22 20 27 Z" fill="url(#b1)"/><path d="M18 22 L18 52 Q36 46 36 49 L36 19 Q27 17 18 22Z" fill="url(#b1)"/><path d="M36 19 L36 49 Q45 46 54 52 L54 22 Q45 17 36 19Z" fill="#5b6ff0"/><path d="M22 30 Q28 28 33 30 M22 36 Q28 34 33 36 M39 30 Q45 28 50 30 M39 36 Q45 34 50 36" stroke="#eef2ff" stroke-width="1.6" fill="none" opacity=".85"/></svg>`,
  cube:`<svg viewBox="0 0 72 72"><defs><linearGradient id="c1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset="1" stop-color="#7c3aed"/></linearGradient><linearGradient id="c2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs><ellipse cx="36" cy="60" rx="23" ry="5" fill="#ddd6fe" opacity=".55"/><path d="M36 14 L58 26 L36 38 L14 26 Z" fill="url(#c1)"/><path d="M14 26 L36 38 L36 58 L14 46 Z" fill="url(#c2)"/><path d="M58 26 L36 38 L36 58 L58 46 Z" fill="#6d28d9"/><path d="M36 14 L36 38 M14 26 L36 38 L58 26" stroke="#f5f3ff" stroke-width="1.4" fill="none" opacity=".7"/><circle cx="36" cy="26" r="2.6" fill="#ede9fe" opacity=".9"/></svg>`,
  clock:`<svg viewBox="0 0 72 72"><defs><linearGradient id="k1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#67e8f9"/><stop offset="1" stop-color="#0891b2"/></linearGradient></defs><ellipse cx="36" cy="60" rx="22" ry="5" fill="#a5f3fc" opacity=".5"/><circle cx="36" cy="37" r="22" fill="url(#k1)"/><circle cx="36" cy="37" r="22" fill="none" stroke="#ecfeff" stroke-width="2" opacity=".55"/><circle cx="36" cy="37" r="15" fill="#ecfeff" opacity=".92"/><path d="M36 37 L36 27 M36 37 L43 41" stroke="#0891b2" stroke-width="2.6" stroke-linecap="round" fill="none"/><circle cx="36" cy="37" r="2.6" fill="#0891b2"/><path d="M36 12 L36 8 M36 62 L36 66 M61 37 L65 37 M11 37 L7 37" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  cards:`<svg viewBox="0 0 72 72"><defs><linearGradient id="d1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f9a8d4"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs><ellipse cx="36" cy="61" rx="23" ry="5" fill="#fbcfe8" opacity=".5"/><rect x="24" y="20" width="34" height="34" rx="6" fill="#f5d0e6" transform="rotate(9 41 37)"/><rect x="16" y="16" width="36" height="38" rx="6" fill="url(#d1)"/><rect x="20" y="20" width="28" height="30" rx="4" fill="#fff" opacity=".9"/><path d="M25 28 h18 M25 34 h18 M25 40 h12" stroke="#db2777" stroke-width="2" stroke-linecap="round" opacity=".7"/></svg>`,
  target:`<svg viewBox="0 0 72 72"><defs><linearGradient id="t1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fcd34d"/><stop offset="1" stop-color="#d97706"/></linearGradient></defs><ellipse cx="36" cy="61" rx="22" ry="5" fill="#fde68a" opacity=".5"/><circle cx="36" cy="36" r="22" fill="url(#t1)"/><circle cx="36" cy="36" r="15" fill="#fffbeb"/><circle cx="36" cy="36" r="8" fill="url(#t1)"/><circle cx="36" cy="36" r="3" fill="#fff"/><path d="M36 8 L36 3 M64 36 L69 36" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  flag:`<svg viewBox="0 0 72 72"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6ee7b7"/><stop offset="1" stop-color="#059669"/></linearGradient></defs><ellipse cx="36" cy="61" rx="22" ry="5" fill="#a7f3d0" opacity=".5"/><path d="M28 12 Q40 18 52 12 L52 38 Q40 44 28 38 Z" fill="url(#g1)"/><path d="M28 12 Q34 15 40 15 L40 41 Q34 38 28 38 Z" fill="#34d399"/><circle cx="40" cy="25" r="4" fill="#fff" opacity=".9"/><rect x="25" y="10" width="3.5" height="48" rx="2" fill="#475569"/><path d="M20 58 h14" stroke="#475569" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  arrow:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`
};
/* 答题指标卡的轻量线性图标 */
const QICON={
  total:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 12h7M9 16h7M9 8h2"/></svg>`,
  done:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12l2.8 2.8L16.5 9"/></svg>`,
  right:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.6 2.6L16.4 9"/></svg>`,
  left:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 16.5l9 5 9-5"/></svg>`,
  fav:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,
  todo:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><path d="M9 12h6"/></svg>`,
  clock:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3.2 2"/></svg>`
};
/* 密码可见性切换：默认隐藏，点击眼睛切换 */
const EYE_OFF=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>`;
const EYE_ON=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
function togglePwd(id,btn){
  const el=document.getElementById(id);if(!el)return;
  const show=el.type==='password';
  el.type=show?'text':'password';
  if(btn){btn.innerHTML=show?EYE_ON:EYE_OFF;btn.classList.toggle('on',show);btn.setAttribute('aria-label',show?'隐藏密码':'显示密码');}
}

/* ===== 章节练习 · 蓝色玻璃拟物 3D 图标（7 章，风格统一） ===== */
function glassDefs(p){
  return `<defs>
    <linearGradient id="gb${p}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#f2f6ff"/><stop offset=".45" stop-color="#bdcfff"/><stop offset="1" stop-color="#7c8cf0"/></linearGradient>
    <linearGradient id="gg${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".5" stop-color="#d5e2ff" stop-opacity=".8"/><stop offset="1" stop-color="#93a9f5" stop-opacity=".9"/></linearGradient>
    <linearGradient id="gbase${p}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#dce5ff"/><stop offset="1" stop-color="#a9bdf3"/></linearGradient>
    <linearGradient id="gacc${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd692"/><stop offset="1" stop-color="#ff8a5b"/></linearGradient>
    <linearGradient id="gpur${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset="1" stop-color="#7c3aed"/></linearGradient>
  </defs>`;
}
function glassBase(p){
  return `<ellipse cx="60" cy="101" rx="40" ry="9" fill="#8093ec" opacity=".16"/>
    <ellipse cx="60" cy="98.5" rx="40" ry="9" fill="url(#gbase${p})" stroke="#fff" stroke-width="1.2"/>
    <ellipse cx="60" cy="98.5" rx="31" ry="5.6" fill="none" stroke="#fff" stroke-width="1" opacity=".85"/>
    <path d="M26 96 Q60 89 94 96" fill="none" stroke="#fff" stroke-width="1.7" opacity=".95" stroke-linecap="round"/>`;
}
const CHAP_ICONS=[
  // 1 术语与总览：玻璃文件夹 + 文档
  `<svg viewBox="0 0 120 120">${glassDefs('1')}${glassBase('1')}
    <rect x="37" y="29" width="36" height="32" rx="4" fill="url(#gb1)" stroke="#fff" stroke-width="1.4" opacity=".95"/>
    <path d="M45 40 h20 M45 47 h20 M45 54 h13" stroke="#7c8cf0" stroke-width="2.1" stroke-linecap="round" opacity=".6"/>
    <circle cx="66" cy="34" r="5" fill="url(#gacc1)"/>
    <path d="M24 46 a6 6 0 0 1 6-6 h19 l7 8 h34 a6 6 0 0 1 6 6 v30 a6 6 0 0 1-6 6 H30 a6 6 0 0 1-6-6 Z" fill="url(#gg1)" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M24 58 h72" stroke="#fff" stroke-width="1.6" opacity=".75"/>
    <path d="M32 44 h14 l5 6" fill="none" stroke="#fff" stroke-width="1.5" opacity=".8"/>
  </svg>`,
  // 2 IPD核心思想：玻璃大脑 + 电路节点
  `<svg viewBox="0 0 120 120">${glassDefs('2')}${glassBase('2')}
    <path d="M60 24 a16 16 0 0 0-27 11 a15 15 0 0 0-7 25 a15 15 0 0 0 12 21 a14 14 0 0 0 22 4 a14 14 0 0 0 22-4 a15 15 0 0 0 12-21 a15 15 0 0 0-7-25 a16 16 0 0 0-27-11 Z" fill="url(#gg2)" stroke="#fff" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M60 26 v62 M60 44 q-12 1-15 13 M60 57 q12 1 15 13 M47 39 q-9 4-9 13 M73 39 q9 4 9 13" fill="none" stroke="#7c8cf0" stroke-width="2" opacity=".6" stroke-linecap="round"/>
    <circle cx="60" cy="33" r="3.4" fill="url(#gacc2)"/><circle cx="45" cy="57" r="3" fill="#7c3aed"/><circle cx="75" cy="57" r="3" fill="#22d3ee"/>
  </svg>`,
  // 3 流程与阶段门禁：上升台阶 + 关卡旗
  `<svg viewBox="0 0 120 120">${glassDefs('3')}${glassBase('3')}
    <path d="M24 84 h23 v-15 h23 v-15 h23 v-16" fill="none" stroke="url(#gb3)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M24 84 h23 v-15 h23 v-15 h23 v-16" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".72"/>
    <circle cx="35.5" cy="84" r="6.5" fill="url(#gg3)" stroke="#fff" stroke-width="1.4"/>
    <circle cx="58.5" cy="69" r="6.5" fill="url(#gg3)" stroke="#fff" stroke-width="1.4"/>
    <circle cx="81.5" cy="53" r="7" fill="url(#gacc3)" stroke="#fff" stroke-width="1.5"/>
    <path d="M81.5 51 v-19 l13 4.5 -13 5" fill="url(#gpur3)" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/>
  </svg>`,
  // 4 决策评审DCP：玻璃日历 + 勾选
  `<svg viewBox="0 0 120 120">${glassDefs('4')}${glassBase('4')}
    <rect x="29" y="31" width="62" height="59" rx="8" fill="url(#gg4)" stroke="#fff" stroke-width="1.8"/>
    <rect x="29" y="31" width="62" height="17" rx="8" fill="url(#gb4)"/>
    <path d="M29 48 h62" stroke="#fff" stroke-width="1.5" opacity=".85"/>
    <rect x="43" y="25" width="6" height="14" rx="3" fill="url(#gpur4)"/><rect x="71" y="25" width="6" height="14" rx="3" fill="url(#gpur4)"/>
    <g fill="#8fa8f5" opacity=".5"><circle cx="43" cy="62" r="3"/><circle cx="60" cy="62" r="3"/><circle cx="77" cy="62" r="3"/><circle cx="43" cy="78" r="3"/><circle cx="77" cy="78" r="3"/></g>
    <circle cx="60" cy="76" r="10.5" fill="url(#gacc4)" stroke="#fff" stroke-width="1.6"/>
    <path d="M54.5 76 l3.6 3.7 L66 71.5" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  // 5 组织结构与角色：三节点组织树
  `<svg viewBox="0 0 120 120">${glassDefs('5')}${glassBase('5')}
    <path d="M60 46 v9 M38 76 v-9 q0-12 22-12 t22 12 v9" fill="none" stroke="#a9bdf3" stroke-width="3.2" stroke-linecap="round"/>
    <rect x="47" y="26" width="26" height="19" rx="6" fill="url(#gacc5)" stroke="#fff" stroke-width="1.6"/>
    <circle cx="60" cy="35.5" r="4.2" fill="#fff" opacity=".92"/>
    <rect x="25" y="74" width="26" height="19" rx="6" fill="url(#gg5)" stroke="#fff" stroke-width="1.6"/>
    <circle cx="38" cy="83.5" r="4.2" fill="#7c8cf0" opacity=".85"/>
    <rect x="69" y="74" width="26" height="19" rx="6" fill="url(#gg5)" stroke="#fff" stroke-width="1.6"/>
    <circle cx="82" cy="83.5" r="4.2" fill="#7c8cf0" opacity=".85"/>
  </svg>`,
  // 6 IPMS营销服：玻璃数据看板 + 饼图柱图
  `<svg viewBox="0 0 120 120">${glassDefs('6')}${glassBase('6')}
    <rect x="22" y="29" width="76" height="56" rx="7" fill="url(#gg6)" stroke="#fff" stroke-width="1.8"/>
    <path d="M22 42 h76" stroke="#fff" stroke-width="1.5" opacity=".8"/>
    <circle cx="46" cy="66" r="14" fill="url(#gb6)" stroke="#fff" stroke-width="1.4"/>
    <path d="M46 66 L46 52 A14 14 0 0 1 59.8 68.4 Z" fill="url(#gacc6)"/>
    <circle cx="46" cy="66" r="4.6" fill="#fff" opacity=".92"/>
    <rect x="69" y="57" width="5.5" height="19" rx="2.7" fill="url(#gpur6)"/>
    <rect x="78" y="51" width="5.5" height="25" rx="2.7" fill="#22d3ee" opacity=".88"/>
    <rect x="87" y="61" width="5.5" height="15" rx="2.7" fill="url(#gacc6)"/>
  </svg>`,
  // 7 综合与案例：学士帽 + 书堆
  `<svg viewBox="0 0 120 120">${glassDefs('7')}${glassBase('7')}
    <path d="M18 45 L60 30 L102 45 L60 60 Z" fill="url(#gpur7)" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M38 55 v13 q0 10 22 10 t22-10 V55" fill="url(#gb7)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M102 45 v16" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="102" cy="63" r="3.4" fill="url(#gacc7)"/>
    <path d="M58 51 q2 9 8 13" fill="none" stroke="#fff" stroke-width="1.4" opacity=".8"/>
    <rect x="36" y="82" width="48" height="6" rx="2" fill="url(#gg7)" stroke="#fff" stroke-width="1"/>
    <rect x="40" y="89" width="40" height="6" rx="2" fill="url(#gg7)" stroke="#fff" stroke-width="1"/>
  </svg>`
];
const CHAP_DESC=[
  '核心术语与缩写对照，打牢概念底子',
  '以市场为导向、跨部门协同的底层逻辑',
  '概念→计划→开发→验证→发布，逐关突破',
  '各决策评审点的定位、输入与输出',
  'IPMT / PDT / GR 等团队与角色职责辨析',
  '营销服体系与 IPD 的衔接要点',
  '跨章节知识融合，实战案例综合演练'
];

/* ===== 学习闭环 · 玻璃拟物 3D 场景图标（银色发光底座） ===== */
/* 四步图标各用一套主色：学=蓝紫、练=青绿、测=橙金、析=玫红 */
const FLOW_PALETTE={
  le:{body:['#f4f7ff','#c3d3ff','#7c8cf0'],deep:['#8b9dff','#4f46e5'],base:['#ffffff','#dbe4ff','#9fb0e0'],halo:'#a5b4fc',light:'#a5b4fc',mid:'#c7d2fe',stroke:'#7c8cf0',solid:'#4f46e5',solid2:'#4338ca'},
  pr:{body:['#f0fdfa','#99f6e4','#2dd4bf'],deep:['#5eead4','#0f766e'],base:['#ffffff','#ccfbf1','#8fd6cd'],halo:'#5eead4',light:'#5eead4',mid:'#99f6e4',stroke:'#14b8a6',solid:'#0f766e',solid2:'#115e59'},
  te:{body:['#fffbeb','#fde68a','#f59e0b'],deep:['#fbbf24','#b45309'],base:['#ffffff','#fef3c7','#e6c893'],halo:'#fcd34d',light:'#fcd34d',mid:'#fde68a',stroke:'#f59e0b',solid:'#b45309',solid2:'#92400e'},
  an:{body:['#fdf2f8','#fbcfe8','#ec4899'],deep:['#f9a8d4','#be185d'],base:['#ffffff','#fce7f3','#e2a8c6'],halo:'#f9a8d4',light:'#f9a8d4',mid:'#fbcfe8',stroke:'#ec4899',solid:'#be185d',solid2:'#9d174d'}
};
function flowDefs(p){
  const c=FLOW_PALETTE[p]||FLOW_PALETTE.le;
  return `<defs>
    <linearGradient id="fdBody${p}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${c.body[0]}"/><stop offset=".45" stop-color="${c.body[1]}"/><stop offset="1" stop-color="${c.body[2]}"/></linearGradient>
    <linearGradient id="fdDeep${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.deep[0]}"/><stop offset="1" stop-color="${c.deep[1]}"/></linearGradient>
    <linearGradient id="fdPink${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbcfe8"/><stop offset="1" stop-color="#db2777"/></linearGradient>
    <linearGradient id="fdCyan${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a5f3fc"/><stop offset="1" stop-color="#0891b2"/></linearGradient>
    <linearGradient id="fdBase${p}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.base[0]}"/><stop offset=".45" stop-color="${c.base[1]}"/><stop offset="1" stop-color="${c.base[2]}"/></linearGradient>
    <radialGradient id="fdHalo${p}"><stop offset="0" stop-color="${c.halo}" stop-opacity=".7"/><stop offset="1" stop-color="${c.halo}" stop-opacity="0"/></radialGradient>
  </defs>`;
}
function flowBase(p){
  return `<ellipse cx="60" cy="104" rx="46" ry="11" fill="#5b4fb5" opacity=".18"/>
    <ellipse cx="60" cy="101" rx="46" ry="11" fill="url(#fdBase${p})" stroke="#fff" stroke-width="1.4"/>
    <ellipse cx="60" cy="100" rx="35" ry="7" fill="none" stroke="#fff" stroke-width="1.2" opacity=".9"/>
    <path d="M22 98 Q60 90 98 98" fill="none" stroke="#fff" stroke-width="2" opacity=".95" stroke-linecap="round"/>`;
}
const FLOW_3D=[
  // 学：学士帽 + 书堆
  `<svg viewBox="0 0 120 120">${flowDefs('le')}${flowBase('le')}
    <ellipse cx="60" cy="94" rx="32" ry="7" fill="url(#fdHaloLe)" opacity=".6"/>
    <rect x="34" y="76" width="52" height="9" rx="3" fill="url(#fdBodyLe)"/><rect x="37" y="68" width="46" height="8" rx="3" fill="#a5b4fc"/>
    <rect x="40" y="60" width="40" height="8" rx="3" fill="url(#fdDeepLe)"/>
    <path d="M22 46 L60 30 L98 46 L60 62 Z" fill="url(#fdDeepLe)"/>
    <path d="M22 46 L60 62 L60 70 Q40 60 22 54 Z" fill="#4f46e5"/>
    <path d="M98 46 L60 62 L60 70 Q80 60 98 54 Z" fill="#4338ca"/>
    <ellipse cx="60" cy="46" rx="13" ry="5" fill="#c7d2fe"/><circle cx="60" cy="44" r="3" fill="#fff"/>
    <path d="M98 46 v14 l-5 -2" stroke="#fbbf24" stroke-width="2" fill="none"/><circle cx="93" cy="60" r="2.6" fill="#fbbf24"/>
  </svg>`,
  // 练：练习卡片 + 勾选清单 + 进度
  `<svg viewBox="0 0 120 120">${flowDefs('pr')}${flowBase('pr')}
    <rect x="30" y="30" width="46" height="58" rx="7" fill="#ccfbf1" transform="rotate(-8 53 59)"/>
    <rect x="40" y="24" width="50" height="64" rx="8" fill="url(#fdBodyPr)" stroke="#fff" stroke-width="1.6"/>
    <rect x="46" y="34" width="38" height="6" rx="3" fill="#99f6e4"/>
    <g fill="none" stroke="#14b8a6" stroke-width="2.4" stroke-linecap="round"><path d="M48 50 l3 3 5-6"/><path d="M48 64 l3 3 5-6"/><path d="M48 78 l3 3 5-6"/></g>
    <path d="M62 51 h20 M62 65 h20 M62 79 h14" stroke="#5eead4" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <circle cx="88" cy="80" r="15" fill="url(#fdCyanPr)" stroke="#fff" stroke-width="2"/><path d="M81 80 l5 5 9-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  // 测：时钟 + 试卷
  `<svg viewBox="0 0 120 120">${flowDefs('te')}${flowBase('te')}
    <rect x="26" y="34" width="44" height="56" rx="6" fill="url(#fdBodyTe)" stroke="#fff" stroke-width="1.6" transform="rotate(-6 48 62)"/>
    <path d="M34 48 h26 M34 58 h26 M34 68 h18" stroke="#fcd34d" stroke-width="3" stroke-linecap="round" transform="rotate(-6 48 62)"/>
    <circle cx="80" cy="60" r="26" fill="url(#fdDeepTe)" stroke="#fff" stroke-width="2.4"/>
    <circle cx="80" cy="60" r="19" fill="#fff" opacity=".92"/>
    <path d="M80 60 L80 48 M80 60 L88 65" stroke="#b45309" stroke-width="3" stroke-linecap="round"/>
    <circle cx="80" cy="60" r="2.8" fill="#b45309"/>
    <path d="M80 32 v5 M80 83 v5 M52 60 h5 M103 60 h5" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,
  // 析：大脑 + 数据面板
  `<svg viewBox="0 0 120 120">${flowDefs('an')}${flowBase('an')}
    <path d="M52 30 a13 13 0 0 0-22 9 a12 12 0 0 0-6 20 a12 12 0 0 0 10 17 a11 11 0 0 0 18 3 Z" fill="url(#fdBodyAn)" stroke="#fff" stroke-width="1.6"/>
    <path d="M52 30 a13 13 0 0 1 22 9 a12 12 0 0 1 6 20 a12 12 0 0 1-10 17 a11 11 0 0 1-18 3 Z" fill="#fbcfe8" stroke="#fff" stroke-width="1.6"/>
    <path d="M52 30 v49 M52 45 q-9 1-11 11 M52 57 q9 1 11 11 M43 38 q-7 3-7 10" fill="none" stroke="#ec4899" stroke-width="1.8" opacity=".7"/>
    <circle cx="52" cy="36" r="2.8" fill="#be185d"/><circle cx="63" cy="60" r="2.6" fill="#0891b2"/>
    <rect x="66" y="74" width="34" height="22" rx="5" fill="#fff" opacity=".95" stroke="#fce7f3"/>
    <rect x="71" y="85" width="4" height="8" rx="2" fill="#f59e0b"/><rect x="78" y="80" width="4" height="13" rx="2" fill="#8b5cf6"/><rect x="85" y="83" width="4" height="10" rx="2" fill="#22d3ee"/>
    <path d="M70 80 l6-4 6 3 6-6" fill="none" stroke="#be185d" stroke-width="1.6" opacity=".8"/>
  </svg>`
];

/* Banner 里的 3D 科技插画：悬浮书本 + 徽章 + 光环 */
function bannerArt(){
  return `<svg class="hb-art" viewBox="0 0 240 180" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bk1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b9dff"/><stop offset="1" stop-color="#4f46e5"/></linearGradient>
      <linearGradient id="bk2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef2ff"/><stop offset="1" stop-color="#dbe4ff"/></linearGradient>
      <linearGradient id="bdg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbbf24"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="#a5b4fc" stop-opacity=".55"/><stop offset="1" stop-color="#a5b4fc" stop-opacity="0"/></radialGradient>
    </defs>
    <circle cx="120" cy="92" r="74" fill="url(#halo)"/>
    <ellipse cx="120" cy="150" rx="66" ry="11" fill="#a5b4fc" opacity=".35"/>
    <!-- 悬浮层的光环 -->
    <ellipse cx="120" cy="132" rx="58" ry="14" fill="none" stroke="#a5b4fc" stroke-width="2" opacity=".7"/>
    <!-- 打开的书 -->
    <path d="M40 128 Q80 112 120 128 L120 68 Q80 54 40 68 Z" fill="url(#bk2)"/>
    <path d="M200 128 Q160 112 120 128 L120 68 Q160 54 200 68 Z" fill="#c7d2fe"/>
    <path d="M40 128 Q80 112 120 128 L120 70 Q82 56 40 70 Z" fill="url(#bk1)" opacity=".92"/>
    <path d="M200 128 Q160 112 120 128 L120 70 Q158 56 200 70 Z" fill="#5b6ff0"/>
    <path d="M52 84 Q84 74 112 86 M52 98 Q84 88 112 100 M128 86 Q156 74 188 84 M128 100 Q156 88 188 98" stroke="#eef2ff" stroke-width="2.4" fill="none" opacity=".8" stroke-linecap="round"/>
    <!-- 徽章 -->
    <g transform="translate(120 46)">
      <path d="M0 -30 L9 -12 L29 -9 L15 6 L18 26 L0 17 L-18 26 L-15 6 L-29 -9 L-9 -12 Z" fill="url(#bdg)" stroke="#fde68a" stroke-width="2"/>
      <path d="M0 -16 L6 -3 L20 -1 L10 9 L12 21 L0 15 L-12 21 L-10 9 L-20 -1 L-6 -3 Z" fill="#fcd34d" opacity=".55"/>
      <text x="0" y="8" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">✓</text>
    </g>
    <!-- 装饰星光 -->
    <path d="M32 52 l0 12 M26 58 l12 0" stroke="#c4b5fd" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M208 96 l0 10 M203 101 l10 0" stroke="#c4b5fd" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="196" cy="48" r="3" fill="#fbbf24"/>
    <circle cx="44" cy="104" r="2.5" fill="#8b5cf6"/>
  </svg>`;
}

async function renderHome(){
  // 按「当前身份」决定数据视角：管理员/超级管理员看全员，普通员工只看自己
  const curRole=USER?(USER.role||''):'';
  const isMgrView=curRole==='admin'||curRole==='superadmin';
  const stats=await api('/api/stats'+(isMgrView||!USER?'':'?userId='+encodeURIComponent(USER.id)));
  // 员工视角：补拉个人勋章/收藏数用于替换管理视角指标
  let myBadges=0,myFavs=0;
  if(!isMgrView&&USER){
    const uid=encodeURIComponent(USER.id);
    try{
      const [bg,fv]=await Promise.all([api('/api/badges?userId='+uid),api('/api/favorites?userId='+uid)]);
      myBadges=(bg.earned||[]).length;myFavs=fv.length;
    }catch(e){}
  }
  const exams=await api(examsUrl());
  const modes=[
    {page:'practice',name:'每日一练',desc:'随机抽题，快速热身，答完即时看解析与技巧',ic:'book'},
    {page:'chapters',name:'章节练习',desc:`按${chapCountCn()}大章节+题型逐个突破，定点补薄弱`,ic:'cube'},
    {page:'exam',name:'官方考试',desc:'管理员发布 · 指定范围与时长，交卷出得分与排名',ic:'clock',tab:'official'},
    {page:'cards',name:'卡片复习',desc:'像背单词一样翻卡记忆，零压力打基础',ic:'cards'},
    {page:'exam',name:'随机模拟考',desc:'系统自动组卷 · 随时开考，交卷即出得分',ic:'target',tab:'random'},
    {page:'challenge',name:'答题闯关',desc:`${chapCountCn()}关递进闯关，连击与星级，边玩边学`,ic:'flag'}
  ];
  // 薄弱章节汇总（首页面板用）
  const _cs=stats.chapterStats||[];
  const _weak=_cs.slice(0,5);
  const _sumR=_cs.reduce((a,c)=>a+c.right,0),_sumP=_cs.reduce((a,c)=>a+c.practiced,0);
  const _avg=_sumP?Math.round(_sumR/_sumP*100):0;
  const _weakCnt=_cs.filter(c=>c.rate<60).length;
  const _totalCh=Math.max((META.chapters||[]).length,_cs.length);
  const _dots=(n,max)=>Array.from({length:max},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('');
  const _avgColor=_avg<40?'#e11d48':_avg<60?'#d97706':_avg<80?'#b45309':'#059669';
  const _lv=r=>r<40?['薄弱','r']:r<60?['待提升','o']:r<80?['良好','b']:['扎实','g'];
  $('#main').innerHTML=`
    <div class="home-head"><div><b>你好，${USER?USER.name:'同事'} 👋</b><span>IPD3.0 知识随手练，答题技巧边练边学</span></div>${USER?`<button class="home-profile-btn" onclick="goPage('profile')"><span>${UM_LINE_ICONS.user}</span>个人中心</button>`:''}</div>
    <div class="home-banner">
      <div class="hb-copy">
        <span class="hb-kicker"><span class="spark"></span>AI 驱动 · 全员练考</span>
        <h2>把 IPD3.0 <em>练到会</em>，而不只是学过</h2>
        <p>覆盖术语、核心思想、组织角色、流程门禁、DCP 决策、IPMS 等 ${chapCountCn()} 大章节，单选/多选/判断/填空四种题型，每题带原文出处与答题技巧。</p>
        ${USER?'<button class="btn btn-primary" onclick="goPage(\'practice\')">开始今日练习</button>':'<button class="btn btn-primary" onclick="goLogin()">登录后开始练习</button>'}
      </div>
      ${bannerArt()}
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="si c1">${ICON3D.book}</div><div><b>${stats.totalQuestions}</b><span>题库总量</span></div></div>
      ${isMgrView||!USER
        ?`<div class="stat"><div class="si c2">${ICON3D.flag}</div><div><b>${stats.totalUsers}</b><span>在册学员</span></div></div>`
        :`<div class="stat"><div class="si c2">${ICON3D.flag}</div><div><b>${myBadges}</b><span>我的勋章</span></div></div>`}
      <div class="stat"><div class="si c3">${ICON3D.cards}</div><div><b>${stats.finished}</b><span>${isMgrView||!USER?'累计练习场次':'我的练习场次'}</span></div></div>
      <div class="stat"><div class="si c4">${ICON3D.target}</div><div><b>${stats.avgRate}%</b><span>${isMgrView||!USER?'平均正确率':'我的正确率'}</span><em class="stat-note">按练习场次统计</em></div></div>
      ${isMgrView||!USER
        ?`<div class="stat"><div class="si c5">${ICON3D.clock}</div><div><b>${stats.examCount}</b><span>已发布考试</span></div></div>`
        :`<div class="stat"><div class="si c5">${ICON3D.clock}</div><div><b>${myFavs}</b><span>我的收藏</span></div></div>`}
    </div>
    <div class="sec-t">练习模式 <span class="sec-en">LEARNING MODES</span></div>
    <div class="mode-grid mode-card-grid">
      ${modes.map((m,i)=>`<div class="mode-card" onclick="${m.tab?`goExamMode('${m.tab}')`:`goPage('${m.page}')`}">
        <span class="mc-glow"></span>
        <div class="mc-art">${ICON3D[m.ic]}</div>
        <div class="mc-info"><span class="mc-no">MODE 0${i+1}</span><b>${m.name}</b><p>${m.desc}</p><span class="mc-enter">进入练习 →</span></div>
      </div>`).join('')}
    </div>
    <div class="sec-t">学习闭环 <span class="sec-en">HOW IT WORKS</span></div>
    <div class="path-band">
      <div class="pb-hd"><span class="dot"></span>从学到会，四步形成认知闭环</div>
      <div class="path-steps">
        <div class="path-node"><div class="pn-art">${FLOW_3D[0]}</div><b>学</b><span>知识拆解·结构化</span></div><div class="path-arrow"></div>
        <div class="path-node"><div class="pn-art">${FLOW_3D[1]}</div><b>练</b><span>卡片·闯关·章节</span></div><div class="path-arrow"></div>
        <div class="path-node"><div class="pn-art">${FLOW_3D[2]}</div><b>测</b><span>模拟考·正式考核</span></div><div class="path-arrow"></div>
        <div class="path-node"><div class="pn-art">${FLOW_3D[3]}</div><b>析</b><span>掌握度·薄弱洞察</span></div>
      </div>
    </div>
    <div class="sec-t">${isMgrView?'全员':'我的'}薄弱章节 <span class="sec-en">正确率最低 TOP5 · 可一键去练</span></div>
    <div class="panel weak-panel">
      ${_weak.length?`
      <div class="weak-sum">
        <div class="ws ws-ring">
          <div class="ws-hd"><span class="ws-ic">${ICON3D.target}</span><span class="ws-label">章节掌握度</span></div>
          <div class="ws-val" style="color:${_avgColor}">${_avg}<small>%</small></div>
          <div class="ws-viz"><div class="ws-bar"><i style="width:${_avg}%;background:${_avgColor}"></i><u style="left:60%"></u></div></div>
          <div class="ws-note">${_lv(_avg)[0]} · 及格线 60%</div>
        </div>
        <div class="ws ws-weak">
          <div class="ws-hd"><span class="ws-ic">${ICON3D.book}</span><span class="ws-label">最弱章节</span></div>
          <div class="ws-val">${_weak[0].rate}<small>%</small></div>
          <div class="ws-viz"><div class="ws-bar"><i style="width:${Math.max(2,_weak[0].rate)}%;background:#e11d48"></i><u style="left:60%"></u></div></div>
          <div class="ws-note" title="${esc(_weak[0].name)}">${esc(_weak[0].name)}</div>
        </div>
        <div class="ws ws-count">
          <div class="ws-hd"><span class="ws-ic">${ICON3D.flag}</span><span class="ws-label">薄弱章节</span></div>
          <div class="ws-val">${_weakCnt}<small>个</small></div>
          <div class="ws-viz"><div class="ws-dots">${_dots(_weakCnt,_totalCh)}</div></div>
          <div class="ws-note">共 ${_totalCh} 章 · 低于 60%</div>
        </div>
        <div class="ws ws-cover">
          <div class="ws-hd"><span class="ws-ic">${ICON3D.cards}</span><span class="ws-label">覆盖章节</span></div>
          <div class="ws-val">${_cs.length}<small>章</small></div>
          <div class="ws-viz"><div class="ws-dots ws-dots-green">${_dots(_cs.length,_totalCh)}</div></div>
          <div class="ws-note">已产生练习数据</div>
        </div>
      </div>
      <div class="weak-list">
        ${_weak.map((c,i)=>{const L=_lv(c.rate),lv=L[0],cl=L[1],cov=c.bankTotal?Math.round(c.practiced/c.bankTotal*100):0;
          return `<div class="weak-row">
            <span class="wr-no">${i+1}</span>
            <div class="wr-body">
              <div class="wr-top"><b>${esc(c.name)}</b><span class="wr-tag ${cl}">${lv}</span><span class="wr-rate ${cl}">${c.rate}%</span></div>
              <div class="wr-bar"><i class="${cl}" style="width:${c.rate}%"></i></div>
              <div class="wr-f"><span>答对 ${c.right} 题</span><span>练过 ${c.practiced}/${c.bankTotal} 题</span><span>题库覆盖 ${cov}%</span></div>
            </div>
            <button class="btn wr-go" onclick="goPracticeChapter('${String(c.name).replace(/'/g,"\\'")}')">去练习</button>
          </div>`;}).join('')}
      </div>`:`<div class="empty">${isMgrView?'暂无全员练习数据':'你还没有练习记录，去「每日一练」开始吧'}</div>`}
    </div>`;
}

/* 从薄弱章节直接进入该章节练习 */
function goPracticeChapter(name){
  guardExamLeave(()=>{
    state.page='chapters';
    document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('on',x.dataset.page==='chapters'));
    state.chapter=name;state.chapterType='';render();
  });
}
function goPage(pg){
  const nav=$(`.nav-item[data-page="${pg}"]`);
  if(nav){nav.click();return;}
  // 无对应导航项（如个人中心已从侧栏移除）：直接切换页面渲染
  guardExamLeave(()=>{
    state.page=pg;state.paper=null;state.examId=null;state.result=null;state.submitted=false;state.lastResult=null;state.gradeMap=null;state.daily=false;clearInterval(window._timer);
    $$('.nav-item').forEach(x=>x.classList.remove('on'));
    render();
  });
}
function goExamMode(tab){
  state.examTab=tab;
  goPage('exam');
}
function goLogin(){location.href='/login.html';}

/* ===== 答题通用 ===== */
const TYPE_NAME={single:'单选',multiple:'多选',judge:'判断',fill:'填空'};
function optLabel(i){return String.fromCharCode(65+i);}
function renderQuiz(){
  if(!state.paper){$('#main').innerHTML='<div class="empty">暂无试卷</div>';return;}
  const mode=state.mode;
  const locked=!!state.submitted;
  // 考试与每日一练：不即时判分，整卷提交一次（避免每题产生一条记录）
  const inst=mode!=='exam'&&!state.daily;
  if(!locked){state.correctIds=new Set();state.favIds=new Set();state.sessionFavs=new Set();}
  const lr=state.lastResult;
  const lrPer=(lr&&lr.perScore)||2;
  const lrScore=lr?(Number.isFinite(lr.score)?lr.score:(lr.right||0)*lrPer):0;
  const lrFull=lr?(Number.isFinite(lr.fullScore)?lr.fullScore:(state.paper?state.paper.length:0)*lrPer):0;
  $('#main').innerHTML=`
    <div class="panel-hd"><h2>${mode==='exam'?'模拟考试':state.daily?'每日一练':(state.chapter?state.chapter+' · '+TYPE_NAME[state.chapterType]+'练习':'每日一练')}</h2><span class="sub">${state.daily?`今日 ${state.paper.length} 题 · 每天随机刷新 · 答完即时看解析`:state.paper.length+' 题 · '+(mode==='exam'?'交卷后统一判分':'答完即时看解析')} ${mode==='exam'?`<span style="cursor:pointer;color:var(--blue);margin-left:8px" onclick="confirmExitExam()">← 退出考试</span>`:(state.daily?'':`<span style="cursor:pointer;color:var(--blue);margin-left:8px" onclick="state.chapterType='';state.paper=null;render()">← 换题型</span>`)}</span></div>
    <div class="quiz-stat ${inst?'':'exam-5'}">
      <div class="qs q-total"><div class="qs-ic">${QICON.total}</div><div class="qs-meta"><b>${state.paper.length}</b><span>本卷题数</span></div><div class="qs-track"><i style="width:100%"></i></div></div>
      <div class="qs q-done"><div class="qs-ic">${QICON.done}</div><div class="qs-meta"><b id="qDone">0</b><span>已作答</span></div><div class="qs-track"><i id="qDoneBar" style="width:0%"></i></div></div>
      ${!inst
        ? `<div class="qs q-todo"><div class="qs-ic">${QICON.todo}</div><div class="qs-meta"><b id="qTodo">${state.paper.length}</b><span>未作答</span></div><div class="qs-track"><i id="qTodoBar" style="width:100%"></i></div></div>`
        : `<div class="qs q-right"><div class="qs-ic">${QICON.right}</div><div class="qs-meta"><b id="qRight">0</b><span>正确</span></div><div class="qs-track"><i id="qRightBar" style="width:0%"></i></div></div>
      <div class="qs q-rate"><div class="qs-ic">${QICON.right}</div><div class="qs-meta"><b id="qRate">--</b><span>正确率</span></div><div class="qs-track"><i id="qRateBar" style="width:0%"></i></div></div>`}
      <div class="qs q-fav"><div class="qs-ic">${QICON.fav}</div><div class="qs-meta"><b id="qFav">0</b><span>本场收藏</span></div><div class="qs-track"><i id="qFavBar" style="width:0%"></i></div></div>
      ${!inst?`<div class="qs q-time"><div class="qs-ic">${QICON.clock}</div><div class="qs-meta"><b id="qTime">00:00</b><span>已用时</span></div></div>`:''}
    </div>
    ${locked
      ? `<div class="quiz-bar locked-bar"><div class="st"><b class="lb-ok">✓ ${state.daily?'今日练习已完成':(state.examTimedOut?'考试时间到 · 已自动交卷':'本卷已交卷')}</b><span> · 得分 ${lrScore} / ${lrFull} 分 · ${state.daily?'明天会重新出 10 道新题':'交卷后不可再修改作答'}</span></div>
      <div>${state.daily?'<button class="btn" onclick="renderPractice()">返回今日结果</button>':'<button class="btn btn-primary" onclick="restartQuiz()">再做一卷</button>'}</div></div>`
      : `<div class="quiz-bar"><div class="st">当前进度 <b id="qDone2">0</b><span> / ${state.paper.length} 题</span></div>
      <div id="quizActions">${mode==='exam'?`<span class="exam-timer" style="font-size:12px;color:var(--ink3);margin-right:12px">⏱ 剩余 <b id="timer" style="color:var(--ink2)">--:--</b> · 限时 ${Math.round((state.examLimitSec||3600)/60)} 分钟</span><button class="btn btn-primary" onclick="submitExam()">交卷判分</button>`:(state.daily?(state.quizStarted?`<span style="font-size:12px;color:var(--ink3);margin-right:12px">⏱ <span id="timer">--:--</span></span><button class="btn btn-primary" onclick="submitPractice()">提交并看解析</button>`:`<span style="font-size:12px;color:var(--ink3);margin-right:12px">先从容看题，点击开始后计时</span><button class="btn btn-primary" onclick="startDailyQuiz()">▶ 开始答题</button>`):'<button class="btn btn-primary" onclick="submitPractice()">提交并看解析</button>')}</div></div>`}
    <div id="qlist">${state.paper.map((q,i)=>questionHTML(q,i,mode)).join('')}</div>
    <div id="resultBox"></div>`;
  loadQuizCoverage();
  if(locked){updateDone();if(state.lastResult)showResult(state.lastResult,true);}
  else if(state.daily&&!state.quizStarted){sec=0;updateTimer();}
  else startTimer();
}
// 异步拉收藏状态
async function loadQuizCoverage(){
  try{
    const uid=USER?USER.id:'';
    const [favs]=await Promise.all([api('/api/favorites?userId='+uid)]);
    // 星标只反映题目本身的收藏状态；「本场收藏」计数只算本次进入后点过的收藏
    state.favIds=new Set(favs.map(x=>x.qid));
    const paperIds=new Set((state.paper||[]).map(x=>x.id));
    const f=$('#qFav');if(f)f.textContent=(state.sessionFavs?state.sessionFavs.size:0);
    const favBar=$('#qFavBar');if(favBar)favBar.style.width=paperIds.size&&state.sessionFavs?Math.round(state.sessionFavs.size/paperIds.size*100)+'%':'0%';
    // 回填本卷已收藏题目的小星标
    document.querySelectorAll('#qlist .quiz-card').forEach(card=>{
      const qid=card.id.replace('qcard_',''),btn=card.querySelector('.q-fav-btn');
      if(btn){const on=state.favIds.has(qid);btn.classList.toggle('on',on);btn.textContent=on?'★':'☆';}
    });
  }catch(e){/* 静默失败，不影响答题 */}
}
/* 学习记录来源模块判定（与收藏来源对齐） */
function currentPracticeSource(){
  if(state.daily)return 'daily';
  if(state.chapter)return 'chapter';
  return 'practice';
}
function currentFavSource(){
  if(state.daily)return 'daily';
  if(state.mode==='exam')return 'exam';
  if(state.chapter)return 'chapter';
  return 'practice';
}
async function toggleQuestionFav(qid,btn){
  if(!needLogin())return;
  try{
    const r=await api('/api/favorites/toggle',{method:'POST',body:{userId:USER.id,qid,source:currentFavSource()}});
    const on=r.favorited;
    if(!state.favIds)state.favIds=new Set();
    if(!state.sessionFavs)state.sessionFavs=new Set();
    on?state.favIds.add(qid):state.favIds.delete(qid);
    // 本场计数只记「本次点收藏」的题；取消历史收藏不影响本场计数
    if(on)state.sessionFavs.add(qid);else state.sessionFavs.delete(qid);
    if(btn){btn.classList.toggle('on',on);btn.textContent=on?'★':'☆';btn.title=on?'取消收藏':'收藏本题';}
    const cnt=state.sessionFavs.size;
    const f=$('#qFav');if(f)f.textContent=cnt;
    const favBar=$('#qFavBar');if(favBar)favBar.style.width=state.paper&&state.paper.length?Math.round(cnt/state.paper.length*100)+'%':'0%';
    toast(on?'已收藏本题':'已取消收藏');
  }catch(e){toast('操作失败');}
}
function questionHTML(q,i,mode){
  const qn=i+1,ans=state.answers[q.id];
  const locked=!!state.submitted;
  const g=locked&&state.gradeMap?state.gradeMap[q.id]:null;
  const isRightOpt=L=>{if(!g)return false;const c=g.correct;return Array.isArray(c)?c.includes(L):String(c)===L;};
  let opts='';
  if(q.type==='fill'){
    opts=`<div class="ans-area"><input type="text" id="ans_${q.id}" placeholder="输入答案" value="${locked?esc(String(ans||'')):(ans||'')}" ${locked?'readonly':`oninput="setAns('${q.id}',this.value)" ${(mode==='exam'||state.daily)?'':'onchange="checkOne(\''+q.id+'\')"'}`}></div>`;
  }else{
    opts=(q.options||[]).map((o,oi)=>{
      const L=optLabel(oi);
      const sel=q.type==='multiple'?(Array.isArray(ans)&&ans.includes(L)):(ans===L);
      let cls='opt';
      if(g){ if(isRightOpt(L))cls+=' right'; else if(sel)cls+=' wrong'; }
      else if(sel)cls+=' sel';
      const click=locked?'':`onclick="pick('${q.id}',${oi},'${q.type}','${mode}')"`;
      return `<div class="${cls}" ${click}><span class="ol">${L}</span><span>${o}</span></div>`;
    }).join('');
  }
  const fbHTML=g?`<div class="fb ${g.right?'ok':'no'}"><b>${g.right?'✓ 正确':'✗ 错误'} · 你的答案 ${esc(String(g.userAnswer||'未作答'))} · 正确答案 ${esc(Array.isArray(g.correct)?g.correct.join(' / '):String(g.correct||''))}</b>
    <div style="margin-top:5px">📖 <b>考点解析：</b>${stripPagePrefix(g.explanation)||'—'}</div>
    ${g.tip?`<div style="margin-top:6px">💡 ${g.tip}</div>`:''}
    ${sourceLineHTML(g)}
  </div>`:'';
  return `<div class="quiz-card${locked?' locked':''}" id="qcard_${q.id}">
    <div class="q-head"><span class="q-num">第 ${qn} 题 · ${q.chapter||'综合'}</span><span class="q-hd-r"><span class="q-type qt-${q.type||'single'}">${q.typeName||TYPE_NAME[q.type]}</span><button class="q-fav-btn${state.favIds&&state.favIds.has(q.id)?' on':''}" onclick="toggleQuestionFav('${q.id}',this)" title="${state.favIds&&state.favIds.has(q.id)?'取消收藏':'收藏本题'}">${state.favIds&&state.favIds.has(q.id)?'★':'☆'}</button></span></div>
    <div class="q-text">${q.question}</div>${opts}
    <div id="fb_${q.id}">${fbHTML}</div></div>`;
}
function setAns(id,v){state.answers[id]=v;$('#qDone')&&updateDone();}
function pick(id,oi,type,mode){
  const L=optLabel(oi);
  if(type==='multiple'){
    const cur=Array.isArray(state.answers[id])?state.answers[id]:[];
    state.answers[id]=cur.includes(L)?cur.filter(x=>x!==L):[...cur,L];
  }else state.answers[id]=L;
  const card=$('#qcard_'+id);
  if(card)card.querySelectorAll('.opt').forEach((el,idx)=>el.classList.toggle('sel',type==='multiple'?(Array.isArray(state.answers[id])&&state.answers[id].includes(optLabel(idx))):state.answers[id]===optLabel(idx)));
  updateDone();
  if(mode!=='exam'&&!state.daily)checkOne(id);
}
function updateDone(){
  const done=Object.keys(state.answers).filter(k=>state.answers[k]&&(!Array.isArray(state.answers[k])||state.answers[k].length)).length;
  ['qDone','qDone2'].forEach(id=>{const el=$('#'+id);if(el)el.textContent=done;});
  const total=state.paper?state.paper.length:0;
  const setBar=(id,p)=>{const el=$('#'+id);if(el)el.style.width=Math.max(0,Math.min(100,p||0))+'%';};
  setBar('qDoneBar',total?done/total*100:0);
  if(state.mode!=='exam'&&!state.daily){
    const right=state.correctIds.size;
    const r=$('#qRight');if(r)r.textContent=right;
    const rate=done?Math.round(right/done*100):0;
    const rateEl=$('#qRate');if(rateEl)rateEl.textContent=done?rate+'%':'--';
    setBar('qRightBar',done?right/done*100:0);
    setBar('qRateBar',done?rate:0);
  }else{
    // 考试未交卷：正确/正确率无意义，改显示未作答
    const todo=Math.max(0,(state.paper?state.paper.length:0)-done);
    const t=$('#qTodo');if(t)t.textContent=todo;
    setBar('qTodoBar',total?todo/total*100:0);
  }
}
async function checkOne(qid){
  const q=state.paper.find(x=>x.id===qid);
  const ans=state.answers[qid];
  if(!ans||(Array.isArray(ans)&&!ans.length))return;
  const r=await api('/api/practice/submit',{method:'POST',body:{userId:USER?USER.id:'anonymous',mode:'practice',source:currentPracticeSource(),answers:[{qid,answer:ans}]}});
  const d=r.answers[0];
  if(d.right)state.correctIds.add(qid);else state.correctIds.delete(qid);
  updateDone();
  const quote=(d.sourceQuote||'').replace(/&amp;/g,'&');
  RECORD_QUOTES[qid]=quote;
  $('#fb_'+qid).innerHTML=`<div class="fb ${d.right?'ok':'no'}"><b>${d.right?'✓ 正确':'✗ 错误'} · 你的答案 ${d.userAnswer} · 正确答案 ${d.correct}</b>
    <div style="margin-top:5px">📖 <b>考点解析：</b>${stripPagePrefix(d.explanation)||'—'}</div>
    <div style="margin-top:6px">💡 ${d.tip}</div>
    ${sourceLineHTML(d)}
    ${(quote&&d.sourcePage)?`<div class="quote-block" id="qb_${qid}"><div class="qh">📘 课件原文（第 ${d.sourcePage} 页）：</div><span id="qbt_${qid}">${quote.slice(0,240)}${quote.length>240?'…':''}</span></div>
      ${quote.length>240?`<span class="quote-toggle" id="qt_${qid}" onclick="toggleQuote('${qid}')">展开完整课件原文 ▾</span>`:''}`:''}
    </div>`;
  const card=$('#qcard_'+qid);
  if(card)card.querySelectorAll('.opt').forEach((el,idx)=>{const L=optLabel(idx);if(L===d.correct)el.classList.add('right');else if((Array.isArray(ans)&&ans.includes(L))||ans===L)el.classList.add('wrong');});
}
function toggleQuote(qid){
  const t=$('#qbt_'+qid),btn=$('#qt_'+qid);
  if(!t||!RECORD_QUOTES[qid])return;
  const full=RECORD_QUOTES[qid];
  if(t.dataset.full==='1'){t.textContent=full.slice(0,240)+'…';t.dataset.full='0';btn.textContent='展开完整课件原文 ▾';}
  else{t.textContent=full;t.dataset.full='1';btn.textContent='收起原文 ▴';}
  const box=$('#qb_'+qid);if(box)box.style.maxHeight=t.dataset.full==='1'?'400px':'150px';
}
let RECORD_QUOTES={};
async function submitPractice(){
  if(!needLogin())return;
  if(state.submitted){toast('本卷已提交，不能重复提交');return;}
  const ans=Object.entries(state.answers).filter(([k,v])=>v&&(!Array.isArray(v)||v.length)).map(([qid,answer])=>({qid,answer}));
  if(!ans.length){toast('至少作答一题');return;}
  const paper=(state.paper||[]).map(q=>({qid:q.id,type:q.type}));
  const r=await api('/api/practice/submit',{method:'POST',body:{userId:USER.id,mode:'practice',source:currentPracticeSource(),duration:sec,answers:ans,paper,daily:!!state.daily}});
  state.submitted=true;state.lastResult=r;state.gradeMap={};
  (r.answers||[]).forEach(a=>{state.gradeMap[a.qid]=a;state.answers[a.qid]=a.userAnswer;});
  clearInterval(window._timer);window._timer=null;
  renderQuiz();refreshNotice();
}
// 退出考试：给出「交卷判分」与「放弃退出」两个选择，答题中途不能换题型
function confirmExitExam(){
  const done=Object.keys(state.answers).filter(k=>state.answers[k]&&(!Array.isArray(state.answers[k])||state.answers[k].length)).length;
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>退出考试</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice">已作答 <b>${done}/${state.paper?state.paper.length:0}</b> 题。退出后本次答题不再继续：</div>
      <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px">
        <button class="btn btn-primary" onclick="closeModal();submitExam()" style="width:100%">交卷并判分（推荐 · 保留本次成绩）</button>
        <button class="btn" onclick="doAbandonExam()" style="width:100%">放弃本次考试 · 返回入口</button>
      </div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">继续答题</button></div>`;
  $('#modal').classList.remove('hidden');
}
function doAbandonExam(){
  clearInterval(window._timer);window._timer=null;
  closeModal();
  state.paper=null;state.answers={};state.examId=null;state.mode='practice';state.page='exam';
  render();
}
async function submitExam(){
  if(!needLogin())return;
  if(state.submitted){toast('本卷已交卷，不能重复提交');return;}
  const total=state.paper?state.paper.length:0;
  const done=Object.keys(state.answers).filter(k=>state.answers[k]&&(!Array.isArray(state.answers[k])||state.answers[k].length)).length;
  const todo=Math.max(0,total-done);
  // 有未作答的题时先提醒，由用户决定是否继续交卷
  if(todo>0){confirmSubmitExam(done,todo);return;}
  await doSubmitExam();
}
function confirmSubmitExam(done,todo){
  const total=state.paper?state.paper.length:0;
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>还有 ${todo} 道题未作答</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice sub-warn"><b>确认要交卷吗？</b>本卷共 ${total} 题，你已作答 <b>${done}</b> 题，还有 <b>${todo}</b> 道未作答，未作答的题将按 0 分计。</div>
      <div style="margin-top:14px;display:flex;gap:6px;flex-wrap:wrap" id="subTodoList"></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">继续答题</button><button class="btn btn-primary" onclick="doSubmitExam()">仍然交卷判分</button></div>`;
  // 列出未作答的题号，方便回去补
  const box=$('#subTodoList');
  if(box){
    const todoNums=[];
    (state.paper||[]).forEach((q,i)=>{
      const v=state.answers[q.id];
      const filled=v&&(!Array.isArray(v)||v.length);
      if(!filled)todoNums.push(i+1);
    });
    box.innerHTML=todoNums.length
      ? `<span class="stl-lbl">未作答题号</span>${todoNums.slice(0,60).map(n=>`<span class="stl-num" onclick="closeModal();jumpToQuestion(${n})">${n}</span>`).join('')}${todoNums.length>60?'<span class="stl-more">…</span>':''}`
      : '';
  }
  $('#modal').classList.remove('hidden');
}
function jumpToQuestion(n){
  const el=document.getElementById('qcard_'+((state.paper||[])[n-1]||{}).id);
  if(el)el.scrollIntoView({behavior:'smooth',block:'center'});
}
async function doSubmitExam(){
  if(state.submitted){toast('本卷已交卷，不能重复提交');return;}
  closeModal();
  const ans=Object.entries(state.answers).filter(([k,v])=>v&&(!Array.isArray(v)||v.length)).map(([qid,answer])=>({qid,answer}));
  const paper=(state.paper||[]).map(q=>({qid:q.id,type:q.type}));
  const examSrc=state.examId?'exam-official':'exam-random';
  const r=await api('/api/practice/submit',{method:'POST',body:{userId:USER.id,mode:'exam',source:examSrc,examId:state.examId||null,duration:sec,answers:ans,paper,scores:state.examScores||null,perScore:state.examPerScore||2}});
  // 交卷后锁定本卷：禁止再改答案、禁止重复提交
  state.submitted=true;
  state.lastResult=r;
  state.gradeMap={};
  (r.answers||[]).forEach(a=>{state.gradeMap[a.qid]=a;state.answers[a.qid]=a.userAnswer;});
  clearInterval(window._timer);window._timer=null;
  renderQuiz();
  refreshNotice();
}
function showResult(r,skipScroll){
  clearInterval(window._timer);window._timer=null;
  const dur=r.duration||sec||0;
  const mm=String(Math.floor(dur/60)).padStart(2,'0'),ss=String(dur%60).padStart(2,'0');
  const sc=r.scores||null;
  const sameScore=!sc||EX_TYPES.every(t=>(sc[t]||2)===(sc[EX_TYPES[0]]||2));
  const per=r.perScore||2;
  const scoreLabel=sameScore?`每题 ${sc?sc[EX_TYPES[0]]:per} 分`:'各题型分别计分';
  const full=Number.isFinite(r.fullScore)?r.fullScore:r.total*per;
  const score=Number.isFinite(r.score)?r.score:r.right*per;
  const R=62,C=2*Math.PI*R,off=C*(1-r.rate/100);
  $('#resultBox').innerHTML=`<div class="analysis">
    <h3>本次${r.mode==='exam'?'考试':'练习'}情况分析 <span style="font-size:11px;color:var(--ink3);font-weight:400">· ${scoreLabel} · 满分 ${full} 分</span></h3>
    <div class="analysis-main">
      <div class="ring-wrap"><svg width="150" height="150" viewBox="0 0 150 150">
        <circle cx="75" cy="75" r="${R}" fill="none" stroke="#eef1f7" stroke-width="11"/>
        <circle cx="75" cy="75" r="${R}" fill="none" stroke="#e24b4a" stroke-width="11" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${off}"/>
      </svg><div class="ring-txt"><b>${score}</b><span>得分 / ${full} 分</span></div></div>
      <div class="analysis-types" id="analysisTypes"></div>
    </div>
    <div class="analysis-foot" id="analysisFoot">
      <span>得分 <b>${score}/${full}</b></span><span>答对 <b>${r.right}/${r.total}</b> 题</span><span>用时 <b>${mm}分${ss}秒</b></span>
    </div>
  </div>
  <div class="panel">
    <div style="font-weight:800;font-size:14px;margin-bottom:12px">逐题明细</div>
    <table><thead><tr><th style="width:38%">题目</th><th style="width:70px;white-space:nowrap">结果</th><th style="width:70px;white-space:nowrap">你的答案</th><th style="width:70px;white-space:nowrap">正确答案</th><th>解析</th></tr></thead><tbody>
    ${r.answers.map(a=>`<tr><td>${a.question}</td><td style="white-space:nowrap"><span class="tag ${a.right?'g':'r'}">${a.right?'正确':'错误'}</span></td><td>${a.userAnswer}</td><td>${a.correct}</td><td style="font-size:11px"><div>📖 <b>考点解析：</b>${stripPagePrefix(a.explanation)||'—'}</div>${sourceLineHTML(a,{cls:'',noSrcCls:''})}</td></tr>`).join('')}
    </tbody></table>
    <div style="margin-top:16px;display:flex;gap:10px;justify-content:center"><button class="btn" onclick="goPage('mistakes')">查看错题本</button>${state.daily?'<button class="btn btn-primary" onclick="renderPractice()">返回每日一练</button>':'<button class="btn btn-primary" onclick="restartQuiz()">再练一组</button>'}</div>
  </div>`;
  // 异步拉按题型统计与排名
  api('/api/exam-analysis?recordId='+r.id).then(a=>{
    const types=$('#analysisTypes');
    if(types)types.innerHTML=a.typeStats.map(t=>{
      const total=t.total||0;
      const ans=t.answered!=null?t.answered:(t.right||0);
      const wrong=t.wrong!=null?t.wrong:Math.max(0,ans-(t.right||0));
      const un=t.unanswered!=null?t.unanswered:Math.max(0,total-ans);
      const empty=total===0;
      const rateTxt=empty?'本卷 0 题':(ans?t.rate+'%':'未作答');
      return `<div class="atype${empty?' empty':''}">
        <div class="at-h"><span>${t.name}</span><span>${rateTxt}</span></div>
        <div class="at-bar"><i style="width:${empty||!ans?0:t.rate}%"></i></div>
        <div class="at-f"><span>共 ${total} 题 · 已答 ${ans}</span><span>对 ${t.right||0} · 错 ${wrong} · 未答 ${un}</span></div>
      </div>`;
    }).join('');
  }).catch(()=>{});
  if(!skipScroll)$('#resultBox').scrollIntoView({behavior:'smooth'});
}
function restartQuiz(){state.paper=null;state.answers={};state.submitted=false;state.lastResult=null;state.gradeMap=null;state.daily=false;render();}
let sec=0;
function fmtSec(n){n=Math.max(0,Math.floor(n));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
/* 每日一练：点「开始答题」后才开始计时 */
function startDailyQuiz(){
  if(state.quizStarted)return;
  state.quizStarted=true;
  startTimer();
  const act=$('#quizActions');
  if(act)act.innerHTML=`<span style="font-size:12px;color:var(--ink3);margin-right:12px">⏱ <span id="timer">00:00</span></span><button class="btn btn-primary" onclick="submitPractice()">提交并看解析</button>`;
}
function startTimer(){
  sec=0;clearInterval(window._timer);updateTimer();
  window._timer=setInterval(()=>{
    sec++;updateTimer();
    if(state.mode==='exam'&&sec>=(state.examLimitSec||3600))onExamTimeout();
  },1000);
}
function updateTimer(){
  const used=fmtSec(sec),qt=$('#qTime');if(qt)qt.textContent=used;
  const el=$('#timer');
  if(state.mode==='exam'){
    const left=Math.max(0,(state.examLimitSec||3600)-sec);
    if(el){el.textContent=fmtSec(left);const box=el.closest('.exam-timer');if(box)box.classList.toggle('urgent',left<=300);}
  }else if(el)el.textContent=used;
}
async function onExamTimeout(){
  if(state.submitted)return;
  clearInterval(window._timer);window._timer=null;
  state.examTimedOut=true;
  await doSubmitExam();
  toast('考试时间到，已自动交卷判分');
}

/* ===== 练习入口 ===== */
async function renderPractice(){
  if(!USER){showLogin();return;}
  const d=await api('/api/daily?userId='+encodeURIComponent(USER.id));
  if(d.done){renderDailyDone(d.record);return;}
  state.paper=d.paper;state.answers={};state.submitted=false;state.lastResult=null;state.gradeMap=null;
  state.quizStarted=false;
  state.mode='practice';state.daily=true;state.chapter='';state.chapterType='';renderQuiz();
}
// 今日已练完：只展示成绩，明天再出新题
function renderDailyDone(rec){
  state.paper=null;state.daily=true;
  const per=rec.perScore||2;
  const full=Number.isFinite(rec.fullScore)?rec.fullScore:((rec.paperMeta&&rec.paperMeta.length)?rec.paperMeta.length:(rec.total||10))*per;
  const score=Number.isFinite(rec.score)?rec.score:(rec.right||0)*per;
  const totalQ=((rec.paperMeta&&rec.paperMeta.length)?rec.paperMeta.length:(rec.total||10));
  const d=rec.duration||0,mm=Math.floor(d/60),ss=d%60;
  $('#main').innerHTML=`<div class="panel-hd"><h2>每日一练</h2><span class="sub">每天 10 题 · 次日刷新</span></div>
    <div class="panel"><div class="daily-done">
      <div class="dd-ic">${QICON.done}</div>
      <b>今天的 10 道题已经练完了</b>
      <div class="dd-meta">得分 <strong>${score}/${full}</strong> · 答对 <strong>${rec.right}/${totalQ}</strong> 题 · 用时 ${mm}分${String(ss).padStart(2,'0')}秒</div>
      <div class="dd-tip">明天会重新随机出 10 道新题，近 30 天练过的题不会再出现。</div>
      <div class="dd-btns"><button class="btn btn-primary" onclick="dailyReview('${rec.id}')">查看今日解析</button><button class="btn" onclick="goPage('chapters')">去章节练习</button></div>
    </div></div>`;
}
async function dailyReview(id){
  const recs=await api('/api/records?userId='+encodeURIComponent(USER.id));
  const rec=recs.find(x=>x.id===id);
  if(!rec){toast('记录不存在');return;}
  state.paper=null;state.daily=true;
  $('#main').innerHTML=`<div class="panel-hd"><h2>每日一练 · 今日解析</h2><span class="sub">每天 10 题 · 次日刷新</span></div><div id="resultBox"></div>`;
  showResult(rec,true);
}
/* 章节练习·题型选择卡图标（线性描边，配合渐变底色块） */
const TYPE_ART={
  single:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="7" cy="6.5" r="2.4" fill="currentColor" stroke="none"/><path d="M12.2 6.5h7.3"/><circle cx="7" cy="12" r="2.1"/><path d="M12.2 12h7.3"/><circle cx="7" cy="17.5" r="2.1"/><path d="M12.2 17.5h7.3"/></svg>',
  multiple:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.2" y="4.2" width="5.6" height="5.6" rx="1.6"/><path d="M4.6 7l1.4 1.4 2.2-2.4"/><path d="M11.8 7h9"/><rect x="3.2" y="14" width="5.6" height="5.6" rx="1.6"/><path d="M11.8 16.8h9"/></svg>',
  fill:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5h17"/><path d="M3.5 12.5h11"/><path d="M3.5 18.5h7"/><path d="M15.4 18.4l3.6-3.6 2.2 2.2-3.6 3.6z"/></svg>',
  judge:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 8.4l3.4 3.4L14.3 3.6"/><path d="M13.6 14.4l5.8 5.8"/><path d="M19.4 14.4l-5.8 5.8"/></svg>'
};
/* 掌握度层级图例：四档标签的判定规则，避免用户疑惑 */
function masteryLegendHTML(){
  return `<div class="ml-legend"><span class="ml-title">掌握度说明</span>
    <span class="ml-item lv-none">未开始 <em>尚未练习</em></span>
    <span class="ml-item lv-low">需加强 <em>正确率 &lt; 60%</em></span>
    <span class="ml-item lv-mid">学习中 <em>60% – 80%</em></span>
    <span class="ml-item lv-good">已掌握 <em>正确率 ≥ 80%</em></span>
    <span class="ml-note">按已练题目的正确率判定，与题目数量无关</span>
  </div>`;
}
async function renderChapters(){
  // 第一步：选章节
  if(!state.chapter){
    // 按章节聚合学习记录：已练题数、答对数、正确率
    const stats={};
    try{
      const recs=await api('/api/records?userId='+(USER?USER.id:''));
      (recs||[]).forEach(r=>(r.answers||[]).forEach(a=>{
        const ch=a.chapter;if(!ch)return;
        if(!stats[ch])stats[ch]={n:0,right:0};
        stats[ch].n++;if(a.right)stats[ch].right++;
      }));
    }catch(e){}
    $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>章节练习</h2><span class="hd-pill"><b>${(META.chapters||[]).length}</b> 个章节</span></div><span class="sub">按章节定点突破 · 一次只练一种题型</span></div>
      ${masteryLegendHTML()}
      <div class="chap-grid">${META.chapters.map((c,i)=>{
        const s=stats[c]||{n:0,right:0},rate=s.n?Math.round(s.right/s.n*100):0;
        const level=s.n===0?'未开始':rate>=80?'已掌握':rate>=60?'学习中':'需加强';
        const lvCls=s.n===0?'lv-none':rate>=80?'lv-good':rate>=60?'lv-mid':'lv-low';
        return `<div class="chap-card" onclick="startChapter('${c}')">
        <div class="chap-art">${CHAP_ICONS[i]||CHAP_ICONS[6]}</div>
        <div class="chap-info"><span class="chap-no">CHAPTER ${String(i+1).padStart(2,'0')}</span><b>${c}</b><p>${CHAP_DESC[i]||'点击进入该章节练习'}</p>
          <span class="chap-prog"><span class="cp-track"><i style="width:${rate}%"></i></span><span class="cp-txt">${s.n?`已练 ${s.n} 题 · ${rate}%`:'尚未练习'}</span><span class="cp-lv ${lvCls}">${level}</span></span>
          <span class="chap-enter">开始练习 →</span></div>
        <span class="chap-glow"></span>
      </div>`;
      }).join('')}</div>`;
    return;
  }
  // 第二步：选题型（一次只练一种，不混着来）
  if(!state.chapterType){
    // 聚合本章·本题型的练习进度
    const st={};
    try{
      const recs=await api('/api/records?userId='+(USER?USER.id:''));
      (recs||[]).forEach(r=>(r.answers||[]).forEach(a=>{
        if(a.chapter!==state.chapter||!a.type)return;
        if(!st[a.type])st[a.type]={n:0,right:0};
        st[a.type].n++;if(a.right)st[a.type].right++;
      }));
    }catch(e){}
    $('#main').innerHTML=`<div class="panel-hd"><h2>${state.chapter} · 选择题型</h2><span class="sub"><span style="cursor:pointer;color:var(--blue)" onclick="state.chapter='';render()">← 返回章节列表</span></span></div>
      <div class="notice" style="margin-bottom:12px"><b>为什么分题型？</b>一次只练一种题型，思路连贯不被打断；单选练熟了再练多选、填空，基础更扎实。</div>
      ${masteryLegendHTML()}
      <div class="ct-grid">
        ${(()=>{
          const cnts={single:0,multiple:0,judge:0,fill:0};
          const src=(META.chapterTypeCounts&&META.chapterTypeCounts[state.chapter])||{};
          ['single','multiple','judge','fill'].forEach(t=>cnts[t]=src[t]||0);
          return [['single','单选','考概念辨析'],['multiple','多选','考角色职责与流程步骤'],['judge','判断','考易混概念纠正'],['fill','填空','考术语与门禁名称']].map(([t,name,desc])=>{
            const n=cnts[t],p=st[t]||{n:0,right:0},rate=p.n?Math.round(p.right/p.n*100):0;
            const level=p.n===0?'未开始':rate>=80?'已掌握':rate>=60?'学习中':'需加强';
            const lvCls=p.n===0?'lv-none':rate>=80?'lv-good':rate>=60?'lv-mid':'lv-low';
            return `<div class="ct-card ct-${t}" onclick="startChapterType('${t}')">
              <span class="ct-art">${TYPE_ART[t]}</span>
              <span class="ct-info"><b>${name}</b><em>${desc}</em>
                <span class="ct-bar"><i style="width:${rate}%"></i></span>
                <span class="ct-num">本章 <strong>${n}</strong> 题 · 全部练习</span>
                <span class="ct-prog"><span class="ct-txt">${p.n?`已练 ${p.n} 题 · ${rate}%`:'尚未练习'}</span><span class="cp-lv ${lvCls}">${level}</span></span>
              </span></div>`;
          }).join('');
        })()}
      </div>`;
    return;
  }
  // 第三步：只出该题型（该章节该题型全部题，不限制数量、不从全库补）
  const counts={single:0,multiple:0,judge:0,fill:0};counts[state.chapterType]=1;
  const r=await api('/api/practice/paper',{method:'POST',body:{userId:USER?USER.id:'',chapter:state.chapter,counts,all:true}});
  if(!r.paper.length){toast('该章节暂无此题型题目');state.chapterType='';return renderChapters();}
  state.paper=r.paper;state.answers={};state.submitted=false;state.lastResult=null;state.gradeMap=null;state.daily=false;state.mode='practice';renderQuiz();
}
async function startChapter(c){state.chapter=c;state.chapterType='';render();}
async function startChapterType(t){state.chapterType=t;render();}
/* 已发布考试：按行序循环使用不同线性图标 + 配色，避免每行都一样 */
const EXAM_ICON_SETS=[
  {bg:'#efeaff',fg:'#6d3fc9',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>'},
  {bg:'#e6efff',fg:'#2563eb',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>'},
  {bg:'#dcf7ec',fg:'#059669',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3"/><path d="M12 14v3M9 21h6M10 21v-2h4v2"/></svg>'},
  {bg:'#fff1d9',fg:'#d97706',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h3M8 17.5h6"/></svg>'},
  {bg:'#fde8f1',fg:'#db2777',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 3v5.5c0 4.4-3 8-7.5 9.5-4.5-1.5-7.5-5.1-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>'},
  {bg:'#e6f6fb',fg:'#0891b2',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H19v3H6.5A2.5 2.5 0 0 1 4 20.5z"/><path d="M8 7h7M8 10.5h5"/></svg>'}
];
function examIconHTML(i){
  const s=EXAM_ICON_SETS[i%EXAM_ICON_SETS.length];
  return `<span class="ei-ic" style="background:${s.bg};color:${s.fg}">${s.svg}</span>`;
}
async function renderExam(){
  if(state.examId){
    const r=await api(`/api/exams/${state.examId}/paper`);
    state.paper=r.paper;state.answers={};state.submitted=false;state.lastResult=null;state.gradeMap=null;state.daily=false;state.mode='exam';
    state.examScores=(r.exam&&r.exam.scores)||{single:2,multiple:2,judge:2,fill:2};
    state.examPerScore=(r.exam&&r.exam.perScore)||2;
    state.examLimitSec=(r.exam&&r.exam.duration?r.exam.duration:60)*60;state.examTimedOut=false;
    const _title=(r.exam&&r.exam.title)||'官方考试',_cnt=(r.paper||[]).length,_min=Math.round(state.examLimitSec/60);
    await playExamCountdown(_cnt,{
      badge:'✦ IPD 3.0 · 官方考试',
      status:'正在载入官方试卷…',
      sub:`《${esc(_title)}》 · 共 ${_cnt} 题 · 限时 ${_min} 分钟`,
      readyStatus:'试卷已就绪，请准备考试',
      readySub:'即将进入答题，交卷后统一判分',
      hint:'考试计时从进入答题后开始，请保持专注'
    });
    renderQuiz();
    return;
  }
  const exams=await api(examsUrl());
  const published=exams.filter(x=>x.status==='published');
  const tab=state.examTab||'official';
  $('#main').innerHTML=`<div class="panel-hd"><h2>模拟考试</h2><span class="sub">两种模式任选 · 限时组卷 · 交卷后自动判分</span></div>
    <div class="exam-mode-tabs">
      <button class="emt ${tab==='official'?'on':''}" onclick="state.examTab='official';render()">
        <span class="emt-ic">${ICON3D.clock||'◷'}</span><span class="emt-txt"><b>官方考试</b><em>管理员发布 · 指定范围与时长</em></span><span class="emt-num">${published.length} 场</span></button>
      <button class="emt ${tab==='random'?'on':''}" onclick="state.examTab='random';render()">
        <span class="emt-ic">${ICON3D.target||'✦'}</span><span class="emt-txt"><b>随机模拟卷</b><em>系统自动组卷 · 随时开考</em></span><span class="emt-num">50 题</span></button>
    </div>
    ${tab==='official'?`
      <div class="ofx-wrap">
        <div class="ofx-hero">
          <div class="ofx-cover">
            <span class="ofx-cover-glow"></span>
            <span class="ofx-cover-deco" aria-hidden="true"><svg viewBox="0 0 220 240" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="ofxSheet" x1="60" y1="40" x2="170" y2="210" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity=".07"/></linearGradient>
                <linearGradient id="ofxSheet2" x1="70" y1="60" x2="180" y2="220" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
              </defs>
              <g fill="#fff" fill-opacity=".24">
                <circle cx="14" cy="24" r="1.6"/><circle cx="34" cy="24" r="1.6"/><circle cx="54" cy="24" r="1.6"/><circle cx="74" cy="24" r="1.6"/>
                <circle cx="14" cy="44" r="1.6"/><circle cx="34" cy="44" r="1.6"/><circle cx="54" cy="44" r="1.6"/><circle cx="74" cy="44" r="1.6"/>
                <circle cx="14" cy="64" r="1.6"/><circle cx="34" cy="64" r="1.6"/><circle cx="54" cy="64" r="1.6"/><circle cx="74" cy="64" r="1.6"/>
                <circle cx="14" cy="84" r="1.6"/><circle cx="34" cy="84" r="1.6"/><circle cx="54" cy="84" r="1.6"/><circle cx="74" cy="84" r="1.6"/>
              </g>
              <rect x="78" y="34" width="104" height="140" rx="9" transform="rotate(13 78 34)" fill="url(#ofxSheet2)" stroke="#fff" stroke-opacity=".20"/>
              <rect x="62" y="46" width="108" height="146" rx="10" transform="rotate(-8 62 46)" fill="url(#ofxSheet)" stroke="#fff" stroke-opacity=".38"/>
              <g transform="rotate(-8 62 46)" stroke="#fff" stroke-opacity=".55" stroke-linecap="round">
                <rect x="76" y="62" width="46" height="6" rx="3" fill="#fff" fill-opacity=".5" stroke="none"/>
                <path d="M76 84h80M76 100h80M76 116h56" stroke-width="4"/>
                <circle cx="82" cy="140" r="8" stroke-opacity=".6"/><path d="M78 140l3 3 5-6" stroke-width="3.4"/>
                <path d="M104 140h46" stroke-width="4"/>
              </g>
              <g fill="#fff">
                <path d="M180 30l3.2 8.6 8.8 3.2-8.8 3.2L180 54l-3.2-9-8.8-3.2 8.8-3.2z" fill-opacity=".9"/>
                <path d="M34 128l2.4 6.4 6.6 2.4-6.6 2.4L34 146l-2.4-6.8-6.6-2.4 6.6-2.4z" fill-opacity=".72"/>
                <path d="M198 178l2 5.4 5.4 2-5.4 2-2 5.4-2-5.4-5.4-2 5.4-2z" fill-opacity=".62"/>
              </g>
              <circle cx="150" cy="18" r="2.6" fill="#fff" fill-opacity=".75"/>
              <circle cx="206" cy="98" r="2.2" fill="#fff" fill-opacity=".65"/>
              <circle cx="52" cy="190" r="2.4" fill="#fff" fill-opacity=".6"/>
            </svg></span>
            <span class="ofx-cover-art">${ICON3D.flag||'⚑'}</span>
            <span class="ofx-cover-tag">IPD 3.0 · 正式考核</span>
            <b>官方考试</b>
            <span class="ofx-cover-sub">管理员发布 · 指定范围与开放时间</span>
            <div class="ofx-cover-stats">
              <div><b>${published.length}</b><span>场已发布</span></div>
              <div><b>${published.filter(x=>x.timeState==='ongoing'||x.timeState==='always').length}</b><span>场可参加</span></div>
              <div><b>${published.filter(x=>x.timeState==='ended').length}</b><span>场已结束</span></div>
            </div>
          </div>
          <div class="ofx-detail">
            <div class="ofx-detail-hd"><b>考试说明</b></div>
            <div class="ofx-points">
              <div class="ofx-pt"><span class="ofx-pt-n">01</span><span class="ofx-pt-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4v5c0 4.6-3.2 8.4-8 9.8-4.8-1.4-8-5.2-8-9.8V7z"/><path d="m9 12 2 2 4-4"/></svg></span><div><b>统一发布</b><em>管理员指定范围、题量与开放时间，按部门参加</em></div></div>
              <div class="ofx-pt"><span class="ofx-pt-n">02</span><span class="ofx-pt-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg></span><div><b>限时作答</b><em>进入答题后倒计时，最后 5 分钟高亮提醒</em></div></div>
              <div class="ofx-pt"><span class="ofx-pt-n">03</span><span class="ofx-pt-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4.5 4.5L19 7"/></svg></span><div><b>到点自动交卷</b><em>时间用尽自动判分，成绩与错题一并归档</em></div></div>
              <div class="ofx-pt"><span class="ofx-pt-n">04</span><span class="ofx-pt-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5v1"/></svg></span><div><b>交卷即锁定</b><em>判分后不可改答案，也不能重复提交</em></div></div>
            </div>
            <div class="ofx-detail-note">在开放时间内可随时进入；每题分值与题型构成由发布时确定，交卷后由系统统一判分并记录成绩。</div>
          </div>
        </div>
        <div class="panel">
          <div class="exam-sec-hd"><b>已发布考试</b><span><span class="lnk" onclick="refreshExams()">↻ 刷新列表</span></span></div>
          ${published.length?`<div class="exam-list">${published.map((e,i)=>{
            const ts=e.timeState||'always';
            const blocked=ts==='upcoming'||ts==='ended';
            const cnt=e.counts||{};
            const total=Object.values(cnt).reduce((a,b)=>a+b,0);
            const timeTxt=ts==='upcoming'?'<span class="exam-time-tag wait">未开始</span>':ts==='ended'?'<span class="exam-time-tag over">已结束</span>':ts==='ongoing'?'<span class="exam-time-tag open">进行中</span>':'';
            const fmtT=v=>v?new Date(v).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).replace(/\//g,'-'):'不限';
            const range=`<span class="ei-time">开始时间：${fmtT(e.startAt)}　·　结束时间：${fmtT(e.endAt)}</span>`;
            const chips=`<span class="ei-chips"><i class="ec-time">${e.duration} 分钟</i><i class="ec-count">${total} 题</i><i class="ec-dept">面向${esc(e.dept)}</i></span>`;
            const types=`<div class="ei-types">${[['single','单选'],['multiple','多选'],['judge','判断'],['fill','填空']].map(([t,label])=>{const n=cnt[t]||0;return `<span class="eit eit-${t}" style="flex:${n||0.15}" title="${label} ${n} 题"></span>`;}).join('')}</div><div class="ei-type-legend">${['single','multiple','judge','fill'].map((t,k)=>`<span class="eit-legend eil-${t}">${['单选','多选','判断','填空'][k]} ${cnt[t]||0}</span>`).join('')}</div>`;
            return `<div class="exam-item${blocked?' exam-disabled':''}">
            ${examIconHTML(i)}<div class="ei-body"><b>${esc(e.title)} ${timeTxt}</b>${chips}${types}${range}</div>
            ${blocked?`<span class="exam-blocked">${ts==='upcoming'?'未到开放时间':'考试已结束'}</span>`:`<button class="btn btn-primary" onclick="startExam('${e.id}')">开始考试</button>`}</div>`;}).join('')}</div>`
          :'<div class="empty">暂无已发布考试，可切换到「随机模拟卷」立即开考</div>'}
        </div>
      </div>
    `
    :`
      <div class="erp-wrap">
        <div class="erp-hero">
          <div class="erp-cover">
            <span class="erp-cover-glow"></span>
            <span class="erp-cover-deco" aria-hidden="true"><svg viewBox="0 0 220 240" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="erpSheet" x1="60" y1="40" x2="170" y2="210" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity=".06"/></linearGradient>
                <linearGradient id="erpSheet2" x1="70" y1="60" x2="180" y2="220" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient>
              </defs>
              <!-- 点阵纹理 -->
              <g fill="#fff" fill-opacity=".22">
                <circle cx="14" cy="24" r="1.6"/><circle cx="34" cy="24" r="1.6"/><circle cx="54" cy="24" r="1.6"/><circle cx="74" cy="24" r="1.6"/>
                <circle cx="14" cy="44" r="1.6"/><circle cx="34" cy="44" r="1.6"/><circle cx="54" cy="44" r="1.6"/><circle cx="74" cy="44" r="1.6"/>
                <circle cx="14" cy="64" r="1.6"/><circle cx="34" cy="64" r="1.6"/><circle cx="54" cy="64" r="1.6"/><circle cx="74" cy="64" r="1.6"/>
                <circle cx="14" cy="84" r="1.6"/><circle cx="34" cy="84" r="1.6"/><circle cx="54" cy="84" r="1.6"/><circle cx="74" cy="84" r="1.6"/>
              </g>
              <!-- 后面一张试卷 -->
              <rect x="78" y="34" width="104" height="140" rx="9" transform="rotate(13 78 34)" fill="url(#erpSheet2)" stroke="#fff" stroke-opacity=".18"/>
              <!-- 前面一张试卷 -->
              <rect x="62" y="46" width="108" height="146" rx="10" transform="rotate(-8 62 46)" fill="url(#erpSheet)" stroke="#fff" stroke-opacity=".34"/>
              <!-- 试卷标题条与勾选线 -->
              <g transform="rotate(-8 62 46)" stroke="#fff" stroke-opacity=".5" stroke-linecap="round">
                <rect x="76" y="62" width="46" height="6" rx="3" fill="#fff" fill-opacity=".45" stroke="none"/>
                <path d="M76 84h80M76 100h80M76 116h56" stroke-width="4"/>
                <circle cx="82" cy="140" r="8" stroke-opacity=".55"/><path d="M78 140l3 3 5-6" stroke-width="3.4"/>
                <path d="M104 140h46" stroke-width="4"/>
              </g>
              <!-- 星星 -->
              <g fill="#fff">
                <path d="M180 30l3.2 8.6 8.8 3.2-8.8 3.2L180 54l-3.2-9-8.8-3.2 8.8-3.2z" fill-opacity=".85"/>
                <path d="M34 128l2.4 6.4 6.6 2.4-6.6 2.4L34 146l-2.4-6.8-6.6-2.4 6.6-2.4z" fill-opacity=".7"/>
                <path d="M198 178l2 5.4 5.4 2-5.4 2-2 5.4-2-5.4-5.4-2 5.4-2z" fill-opacity=".6"/>
              </g>
              <circle cx="150" cy="18" r="2.6" fill="#fff" fill-opacity=".7"/>
              <circle cx="206" cy="98" r="2.2" fill="#fff" fill-opacity=".6"/>
              <circle cx="52" cy="190" r="2.4" fill="#fff" fill-opacity=".55"/>
            </svg></span>
            <span class="erp-cover-art">${ICON3D.book||'▤'}</span>
            <div class="erp-cover-tag">IPD 3.0 · AI 智能组卷</div>
            <b>随机模拟卷</b>
            <span class="erp-cover-sub">标准 50 题 · 限时 60 分钟</span>
            <div class="erp-cover-stats"><div><b>50</b><span>题</span></div><div><b>100</b><span>分</span></div><div><b>60</b><span>分钟</span></div></div>
          </div>
          <div class="erp-detail">
            <div class="erp-detail-hd"><b>试卷结构</b><span>从 ${META.total||'全部'} 题库按标准比例随机抽取</span></div>
            <div class="erp-quotas">
              ${[['single','单选题',10],['multiple','多选题',20],['judge','判断题',10],['fill','填空题',10]].map(([t,n,cnt])=>`
                <div class="erp-quota ${t}">
                  <span class="erp-q-ic ${t}">${TYPE_ART[t]}</span>
                  <b>${n}</b>
                  <span class="erp-q-bar"><i style="width:${cnt/20*100}%"></i></span>
                  <em>${cnt} 题</em>
                </div>`).join('')}
            </div>
            <div class="erp-detail-note">每次开考题目都不同 · 已练过的题会尽量避开 · 交卷后统一判分</div>
          </div>
        </div>
        <div class="erp-cta"><div><b>准备好了吗？</b><span>点击后将 AI 现场组卷，进入 50 题限时考试</span></div><button class="btn btn-primary" onclick="quickExam()">生成试卷并开始 →</button></div>
        <div class="erp-flow">
          <div class="epf-hd"><span class="epf-hd-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg></span><div><b>考试全流程</b><span>一次模拟考，走通练考闭环</span></div></div>
          <div class="epf-steps">
            ${[
              {n:'01',t:'AI 现场组卷',d:'1000+ 题库即时抽取',ic:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h5"/>',c:'b',a:'#4f46e5',ti:'#dfe7ff'},
              {n:'02',t:'限时 60 分钟',d:'50题作答 · 末5分钟提醒',ic:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',c:'p',a:'#7c3aed',ti:'#eae2ff'},
              {n:'03',t:'交卷即判分',d:'出得分排名 · 交后锁定',ic:'<circle cx="12" cy="12" r="9"/><path d="M8 12l2.6 2.6L16.4 9"/>',c:'r',a:'#e11d48',ti:'#ffe0ee'},
              {n:'04',t:'错题自动归档',d:'错因标注 · 一键补练',ic:'<path d="M4 19h16M6 16l4-5 3 3 5-7"/><path d="M15 7h3v3"/>',c:'c',a:'#0891b2',ti:'#d7f3fa'}
            ].map((x,i)=>`
              ${i>0?'<span class="epf-link"></span>':''}
              <div class="epf-step" style="--accent:${x.a};--tint:${x.ti}">
                <span class="epf-glow"></span><span class="epf-bar"></span>
                <span class="epf-node ${x.c}"><span class="epf-no">${x.n}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${x.ic}</svg></span>
                <div class="epf-txt"><b>${x.t}</b><span>${x.d}</span></div>
              </div>`).join('')}
          </div>
        </div>
      </div>`}`;
}
function startExam(id){ensureExamAudio();state.examId=id;render();}
async function refreshExams(){state.examId=null;await render();toast('考试列表已刷新');}
async function quickExam(){
  ensureExamAudio();
  // 并行：组卷 + 播放倒计时过场，随后进入答题
  const r=await api('/api/practice/paper',{method:'POST',body:{counts:{single:10,multiple:20,judge:10,fill:10}}});
  await playExamCountdown(r.paper.length);
  state.paper=r.paper;state.answers={};state.submitted=false;state.lastResult=null;state.gradeMap=null;state.daily=false;state.mode='exam';
  state.examLimitSec=3600;state.examTimedOut=false;renderQuiz();
}
/* ===== 考试开场音效：Web Audio 合成，无需外部音频文件 ===== */
function examSoundOn(){try{return localStorage.getItem('ipd_exam_sound')!=='0';}catch(e){return true;}}
function ensureExamAudio(){
  try{
    if(!window._examAudioCtx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;window._examAudioCtx=new AC();}
    if(window._examAudioCtx.state==='suspended')window._examAudioCtx.resume();
    return window._examAudioCtx;
  }catch(e){return null;}
}
function examTone(freq,dur,vol,delay){
  if(!examSoundOn())return;
  const ctx=ensureExamAudio();if(!ctx)return;
  try{
    const d=dur||0.14,t0=ctx.currentTime+(delay||0);
    const osc=ctx.createOscillator(),g=ctx.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(freq,t0);
    g.gain.setValueAtTime(0,t0);
    g.gain.linearRampToValueAtTime(vol||0.075,t0+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+d);
    osc.connect(g);g.connect(ctx.destination);
    osc.start(t0);osc.stop(t0+d+0.02);
  }catch(e){}
}
function examCountdownSound(step){
  if(step==='开始'){
    [[523,0],[659,0.085],[784,0.17],[1047,0.25]].forEach(([f,d])=>examTone(f,0.36,0.085,d));
  }else if(step==='3')examTone(660,0.13,0.07);
  else if(step==='2')examTone(784,0.13,0.07);
  else if(step==='1')examTone(988,0.13,0.07);
}
function examSoundIcon(on){
  return on
    ?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>'
    :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6m0-6-5 6"/></svg>';
}
function toggleExamSound(btn){
  const on=!examSoundOn();
  try{localStorage.setItem('ipd_exam_sound',on?'1':'0');}catch(e){}
  btn.innerHTML=examSoundIcon(on);
  btn.title=on?'关闭倒计时音效':'开启倒计时音效';
  btn.classList.toggle('off',!on);
  if(on)ensureExamAudio();
}
// 考试开场倒计时：AI 组卷中 → 请准备考试 → 3 2 1 → 开始
function playExamCountdown(count,opts){
  const o=opts||{};
  const badge=o.badge||'✦ IPD 3.0 · 智能组卷';
  const status0=o.status||'AI 正在自动随机出题中…';
  const sub0=o.sub||`已从题库智能抽取 ${count} 道题 · 单项10 / 多选20 / 判断10 / 填空10`;
  const readyStatus=o.readyStatus||'试卷生成完成，请准备考试';
  const readySub=o.readySub||'即将进入答题，请调整好状态';
  const hint=o.hint||'请准备考试，保持专注';
  return new Promise(resolve=>{
    let mask=document.getElementById('examCountdownMask');
    if(!mask){mask=document.createElement('div');mask.id='examCountdownMask';mask.className='exam-countdown-mask';document.body.appendChild(mask);}
    const reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    const _sndOn=examSoundOn();
    mask.innerHTML=`<div class="ecd-glow"></div>
      <button class="ecd-sound ${_sndOn?'':'off'}" onclick="toggleExamSound(this)" title="${_sndOn?'关闭倒计时音效':'开启倒计时音效'}">${examSoundIcon(_sndOn)}</button>
      <div class="ecd-box">
        <div class="ecd-badge">${badge}</div>
        <div class="ecd-orb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="5"/><path d="M9 12h6M12 9v6"/><circle cx="12" cy="12" r="9" stroke-dasharray="3 4" opacity=".5"/></svg></div>
        <div class="ecd-status" id="ecdStatus">${status0}</div>
        <div class="ecd-sub" id="ecdSub">${sub0}</div>
        <div class="ecd-num" id="ecdNum"></div>
        <div class="ecd-hint">${hint}</div>
      </div>`;
    mask.classList.add('show');
    const status=$('#ecdStatus'),sub=$('#ecdSub'),num=$('#ecdNum');
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    (async()=>{
      await sleep(reduced?200:850);
      status.textContent=readyStatus;
      sub.textContent=readySub;
      await sleep(reduced?200:550);
      const steps=reduced?['开始']:['3','2','1','开始'];
      for(const s of steps){
        num.textContent=s;
        num.classList.remove('pop');void num.offsetWidth;num.classList.add('pop');
        examCountdownSound(s);
        await sleep(s==='开始'?500:720);
      }
      mask.classList.remove('show');
      setTimeout(()=>mask.remove(),350);
      resolve();
    })();
  });
}

/* ===== 通用分页组件（参考 Ant Design 风格：共N条 + 页码省略 + 每页条数切换） ===== */
function paginationHTML(total,page,size,onPage,onSize){
  const pages=Math.max(1,Math.ceil(total/size));
  page=Math.min(Math.max(1,page),pages);
  // 页码序列：首尾必显，当前页附近展开，中间用省略号
  const shown=new Set([1,pages]);
  for(let i=page-2;i<=page+2;i++)if(i>=1&&i<=pages)shown.add(i);
  if(page<=4)for(let i=1;i<=Math.min(6,pages);i++)shown.add(i);
  if(page>=pages-3)for(let i=Math.max(1,pages-5);i<=pages;i++)shown.add(i);
  const sorted=[...shown].sort((a,b)=>a-b),nums=[];
  let prev=0;
  sorted.forEach(n=>{if(prev&&n-prev>1)nums.push('…');nums.push(n);prev=n;});
  const pageBtns=nums.map(n=>n==='…'
    ? '<span class="pg-ellipsis">…</span>'
    : `<button class="pg-num${n===page?' on':''}" onclick="${onPage}(${n})">${n}</button>`).join('');
  const sizes=[10,20,50,100];
  return `<div class="pg-wrap">
    <span class="pg-total">共 <b>${total}</b> 条</span>
    <div class="pg-controls">
      <button class="pg-arrow" onclick="${onPage}(${page-1})" ${page<=1?'disabled':''} aria-label="上一页">‹</button>
      ${pageBtns}
      <button class="pg-arrow" onclick="${onPage}(${page+1})" ${page>=pages?'disabled':''} aria-label="下一页">›</button>
    </div>
    <span class="pg-size">每页 <select onchange="${onSize}(this.value)">${sizes.map(s=>`<option value="${s}"${s===size?' selected':''}>${s}</option>`).join('')}</select> 条</span>
  </div>`;
}
function misGoPage(p){state.misPage=p;render();}
function misSetSize(v){state.misSize=Number(v)||20;state.misPage=1;render();}
/* ===== 错题本 / 收藏 / 记录 ===== */
async function renderMistakes(){
  const uid=USER?USER.id:'';
  const [list,st]=await Promise.all([api('/api/mistakes?userId='+uid),api('/api/mistakes/stats?userId='+uid)]);
  const causeOrder=[['concept','概念不清'],['flow','流程混淆'],['role','职责混淆']];
  const filtered=state.causeFilter==='all'?list:list.filter(x=>x.cause===state.causeFilter);
  const paginated=filtered.slice((state.misPage-1)*state.misSize,state.misPage*state.misSize);
  const tabs=[['all','全部 '+list.length],...causeOrder.map(([k,label])=>[k,label+' '+st.dist[k]])];
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>错题本</h2><span class="hd-pill" id="misPill"><b>${list.length}</b> 题</span></div></div>
    ${list.length?`
    <div class="cause-stats">
      ${causeOrder.map(([k,label])=>{const m=st.meta[k];return `<div class="cause-card">
        <div class="cc-top"><span class="cc-name"><span class="cc-dot" style="background:${m.color}"></span>${label}</span><span class="cc-num">${st.dist[k]}<small>题 · ${st.percent[k]}%</small></span></div>
        <div class="cc-bar"><i style="width:${st.percent[k]}%;background:${m.color}"></i></div>
        <div class="cc-advice">${m.advice}</div></div>`;}).join('')}
    </div>
    <div class="cause-tabs">${tabs.map(([k,label])=>`<div class="cause-tab ${state.causeFilter===k?'on':''}" onclick="state.causeFilter='${k}';state.misPage=1;render()">${label}</div>`).join('')}</div>
    <div class="panel"><table><thead><tr><th>题目</th><th>错因</th><th>章节</th><th>答错次数</th><th>正确答案</th><th>操作</th></tr></thead><tbody>
    ${paginated.length?paginated.map(x=>`<tr><td style="max-width:420px">${x.question}</td><td><span class="cause-badge" style="background:${x.causeColor}22;color:${x.causeColor}"><span class="cd" style="background:${x.causeColor}"></span>${x.causeLabel}</span></td><td>${x.chapter}</td><td><span class="tag r">${x.wrongCount}</span></td><td>${answerWithOptions(x.answer,x.type,x.options)}</td><td><button class="btn btn-nowrap" onclick="masterMistake('${x.id}')">已掌握</button></td></tr>`).join('')
      :`<tr><td colspan="6"><div class="empty">该错因下暂无错题</div></td></tr>`}
    </tbody></table>
    ${filtered.length>state.misSize?paginationHTML(filtered.length,state.misPage,state.misSize,'misGoPage','misSetSize'):''}
    </div>`
    :'<div class="panel"><div class="empty">暂无错题，继续练习吧</div></div>'}`;
}
async function masterMistake(id){await api('/api/mistakes/master',{method:'POST',body:{id}});toast('已标记为掌握');render();}
let FAV_ALL=[], FAV_FILTER={type:'',chapter:'',time:'',kw:'',from:'',to:'',source:''}, FAV_DEBOUNCE=null;
const FAV_SRC_MAP={
  cards:{n:'卡片复习',cls:'cards'},
  exam:{n:'模拟考试',cls:'exam'},
  daily:{n:'每日一练',cls:'daily'},
  chapter:{n:'章节练习',cls:'chapter'},
  practice:{n:'练习',cls:'practice'},
  ask:{n:'AI 问答',cls:'ask'}
};
function favSrcHTML(src){
  const m=FAV_SRC_MAP[src];
  return m?`<span class="fav-src-tag ${m.cls}">${m.n}</span>`:'<span class="fav-src-tag unknown">来源未记录</span>';
}
// 把答案（字母串 / 文本 / 数组）统一转成选项字母集合
function favLetters(v,options){
  const set=new Set(),vals=Array.isArray(v)?v:[v];
  vals.forEach(raw=>{
    const s=String(raw==null?'':raw).trim();
    if(!s)return;
    const i=(options||[]).indexOf(s);
    if(i>=0){set.add(String.fromCharCode(65+i));return;}
    (s.toUpperCase().match(/[A-Z]/g)||[]).forEach(L=>set.add(L));
  });
  return set;
}
/* 收藏卡解析：去掉开头的"第X页…："页码前缀（出处行已有页码，避免重复） */
/* 统一出处标注：有依据显示原文出处，无依据标注来源不造假 */
function sourceLineHTML(obj,opt){
  opt=opt||{};
  const page=obj&&obj.sourcePage, doc=(obj&&obj.sourceDoc)||'课件';
  if(page){
    const cls=opt.meta?'meta':(opt.cls||'meta');
    const tag=opt.tag||'📄';
    return `<div class="${cls}">${tag} 原文出处：${esc(doc)} · 第 ${esc(page)} 页</div>`;
  }
  const cls=opt.noSrcCls||'no-src-hint';
  const who=(obj&&obj.author)||'管理员';
  return `<div class="${cls}">✎ ${esc(who)}录入 · 无原文出处</div>`;
}
function stripPagePrefix(t){
  return String(t||'').replace(/^第\s*\d+\s*页[^：:]{0,12}[：:]\s*/,'').trim();
}
function favCardHTML(x){
  const ans=Array.isArray(x.answer)?x.answer.join(' / '):String(x.answer||'');
  const corr=favLetters(x.answer,x.options),mine=favLetters(x.myAnswer,x.options);
  const hasMine=!!String(x.myAnswer||'').trim();
  const opts=(x.options&&x.options.length)?`<div class="fav-opts">${x.options.map((o,i)=>{
    const L=String.fromCharCode(65+i),isC=corr.has(L),isM=mine.has(L);
    const cls=isC?'fo-right':(isM?'fo-wrong':'');
    const tag=(isC&&isM)?'<em class="t-ok">正确答案 · 你选了</em>':isC?'<em>正确答案</em>':isM?'<em class="t-no">你的选择</em>':'';
    return `<span class="${cls}"><b>${L}.</b> ${o}${tag}</span>`;
  }).join('')}</div>`:'';
  const favTime=x.createdAt?fmtDateTime(new Date(x.createdAt).getTime()):'';
  const mineHTML=hasMine
    ? `<span class="fa-mine ${x.myRight===false?'no':'ok'}">你的答案 <b>${esc(String(x.myAnswer))}</b>${x.myRight===false?' · 答错':x.myRight===true?' · 答对':''}</span>`
    : '<span class="fa-mine none">暂无作答记录</span>';
  return `<div class="fav-card">
    <div class="fav-hd"><span class="fav-type">${x.typeName||'题目'}</span><span class="fav-ch">${x.chapter}</span>${favSrcHTML(x.source)}
      ${favTime?`<span class="fav-time" title="收藏于 ${fmtDateTime(new Date(x.createdAt).getTime())}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${favTime}</span>`:''}
      <button class="fav-del" onclick="cancelFavorite('${x.id}','${x.qid}')" title="取消收藏">☆ 取消收藏</button></div>
    <div class="fav-q">${x.question}</div>
    ${opts}
    <div class="fav-ans"><span class="fa-lbl">正确答案</span><b>${ans}</b>${mineHTML}</div>
    ${stripPagePrefix(x.explanation)?`<div class="fav-exp"><span class="fav-ic">${EXP_LINE_ICONS.book}</span><b>考点解析：</b>${stripPagePrefix(x.explanation)}</div>`:''}
    ${x.sourcePage?`<div class="fav-src"><span class="fav-ic">${EXP_LINE_ICONS.file}</span>原文出处：${esc(x.sourceDoc||'课件')} · 第 ${x.sourcePage} 页</div>`:`<div class="fav-src no-src"><span class="fav-ic">✎</span>${esc((x.author||'管理员'))}录入 · 无原文出处</div>`}
  </div>`;
}
function applyFavFilter(){
  const box=$('#favList');if(!box)return;
  const f=FAV_FILTER,now=Date.now(),DAY=864e5;
  const list=FAV_ALL.filter(x=>{
    if(f.type&&x.typeName!==f.type)return false;
    if(f.chapter&&x.chapter!==f.chapter)return false;
    if(f.source&&String(x.source||'')!==f.source)return false;
    if(f.kw&&!String(x.question||'').toLowerCase().includes(f.kw.toLowerCase()))return false;
    if(f.time==='custom'){
      const t=x.createdAt?new Date(x.createdAt).getTime():0;
      if(f.from){const t0=new Date(f.from+'T00:00:00').getTime();if(!(t>=t0))return false;}
      if(f.to){const t1=new Date(f.to+'T23:59:59').getTime();if(!(t<=t1))return false;}
    }else if(f.time){
      const t=x.createdAt?new Date(x.createdAt).getTime():0,age=now-t;
      if(f.time==='today'&&!(age<DAY))return false;
      if(f.time==='7d'&&!(age<7*DAY))return false;
      if(f.time==='30d'&&!(age<30*DAY))return false;
      if(f.time==='older'&&!(age>=30*DAY))return false;
    }
    return true;
  });
  const pill=$('#favPill');if(pill)pill.innerHTML=`<b>${list.length}</b> 条`;
  const total=list.length,pages=Math.max(1,Math.ceil(total/state.favSize));
  state.favPage=Math.min(Math.max(1,state.favPage),pages);
  const pageList=list.slice((state.favPage-1)*state.favSize,state.favPage*state.favSize);
  box.innerHTML=pageList.length?`<div class="fav-list">${pageList.map(favCardHTML).join('')}</div>
    ${paginationHTML(total,state.favPage,state.favSize,'favGoPage','favSetSize')}`
    :'<div class="panel"><div class="empty">没有符合条件的收藏，试试调整筛选条件</div></div>';
}
function favGoPage(p){state.favPage=p;applyFavFilter();}
function favSetSize(v){state.favSize=Number(v)||20;state.favPage=1;applyFavFilter();}
function onFavTimeChange(v){
  FAV_FILTER.time=v;
  const box=$('#favRange');
  if(box)box.style.display=v==='custom'?'flex':'none';
  if(v!=='custom'){
    FAV_FILTER.from='';FAV_FILTER.to='';
    const a=$('#favFrom'),b=$('#favTo');if(a)a.value='';if(b)b.value='';
  }
  state.favPage=1;applyFavFilter();
}
function onFavRange(){
  const a=$('#favFrom'),b=$('#favTo');
  FAV_FILTER.from=a?a.value:'';FAV_FILTER.to=b?b.value:'';
  state.favPage=1;applyFavFilter();
}
function favQuery(){
  const kw=$('#favKw');if(kw)FAV_FILTER.kw=kw.value;
  clearTimeout(FAV_DEBOUNCE);
  state.favPage=1;applyFavFilter();
  const n=document.querySelectorAll('#favList .fav-card').length;
  const cnt=document.querySelectorAll('#favList .empty').length?'0':n;
  toast(`已查询：${cnt} 条收藏`);
}
function onFavKw(v){
  FAV_FILTER.kw=v;
  clearTimeout(FAV_DEBOUNCE);
  FAV_DEBOUNCE=setTimeout(()=>{state.favPage=1;applyFavFilter();},220);
}
function resetFavFilter(){
  FAV_FILTER={type:'',chapter:'',time:'',kw:'',from:'',to:'',source:''};
  const rg=$('#favRange');if(rg)rg.style.display='none';
  const fa=$('#favFrom'),fb=$('#favTo');if(fa)fa.value='';if(fb)fb.value='';
  ['favSrc','favType','favChap','favTime'].forEach(id=>{
    const el=$('#'+id);if(!el)return;
    el.value='';
    // 同步网页自定义下拉的显示文字与高亮
    const w=el.previousElementSibling;
    if(w&&w.classList&&w.classList.contains('wsel')){
      const lb=w.querySelector('.wsel-btn span');
      if(lb&&el.options[0])lb.textContent=el.options[0].textContent;
      w.querySelectorAll('.wsel-opt').forEach((o,i)=>o.classList.toggle('on',i===0));
    }
  });
  const kw=$('#favKw');if(kw)kw.value='';
  state.favPage=1;applyFavFilter();
}
async function renderFavorites(){
  const list=await api('/api/favorites?userId='+(USER?USER.id:''));
  FAV_ALL=list;
  const types=[...new Set(list.map(x=>x.typeName).filter(Boolean))];
  const chaps=[...new Set(list.map(x=>x.chapter).filter(Boolean))];
  const srcs=[...new Set(list.map(x=>x.source).filter(Boolean))];
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>我的收藏</h2><span class="hd-pill" id="favPill"><b>${list.length}</b> 条</span></div></div>
    ${list.length?`<div class="fav-filter">
      <div class="ff-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="favKw" placeholder="搜索题干关键词" value="${esc(FAV_FILTER.kw)}" oninput="onFavKw(this.value)"></div>
      <div class="ff-group"><label>来源</label><select id="favSrc" onchange="FAV_FILTER.source=this.value;state.favPage=1;applyFavFilter()"><option value="">全部来源</option>${srcs.map(v=>`<option value="${esc(v)}"${FAV_FILTER.source===v?' selected':''}>${esc(FAV_SRC_MAP[v]?FAV_SRC_MAP[v].n:v)}</option>`).join('')}</select></div>
      <div class="ff-group"><label>题型</label><select id="favType" onchange="FAV_FILTER.type=this.value;state.favPage=1;applyFavFilter()"><option value="">全部题型</option>${types.map(t=>`<option${FAV_FILTER.type===t?' selected':''}>${esc(t)}</option>`).join('')}</select></div>
      <div class="ff-group"><label>章节</label><select id="favChap" onchange="FAV_FILTER.chapter=this.value;state.favPage=1;applyFavFilter()"><option value="">全部章节</option>${chaps.map(c=>`<option${FAV_FILTER.chapter===c?' selected':''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="ff-group"><label>收藏时间</label><select id="favTime" onchange="onFavTimeChange(this.value)">
        <option value="">全部时间</option>
        <option value="today"${FAV_FILTER.time==='today'?' selected':''}>今天</option>
        <option value="7d"${FAV_FILTER.time==='7d'?' selected':''}>近 7 天</option>
        <option value="30d"${FAV_FILTER.time==='30d'?' selected':''}>近 30 天</option>
        <option value="older"${FAV_FILTER.time==='older'?' selected':''}>30 天以前</option>
        <option value="custom"${FAV_FILTER.time==='custom'?' selected':''}>自定义时间段…</option>
      </select></div>
      <div class="ff-range" id="favRange" style="display:${FAV_FILTER.time==='custom'?'flex':'none'}">
        <input type="date" id="favFrom" value="${esc(FAV_FILTER.from||'')}" onchange="onFavRange()" title="起始日期">
        <span>至</span>
        <input type="date" id="favTo" value="${esc(FAV_FILTER.to||'')}" onchange="onFavRange()" title="结束日期">
      </div>
      <div class="ff-actions"><button class="btn ff-reset" onclick="resetFavFilter()">重置</button><button class="btn btn-primary ff-query" onclick="favQuery()">查询</button></div>
    </div><div id="favList"></div>`
    :'<div class="panel"><div class="empty">答题或翻卡时点收藏，题目会存这里，答案与解析一并保留</div></div>'}`;
  applyFavFilter();
}
async function cancelFavorite(favId,qid){
  try{await api('/api/favorites/toggle',{method:'POST',body:{userId:USER?USER.id:'',qid}});toast('已取消收藏');render();}catch(e){toast('操作失败');}
}

let RECORD_CACHE={};
let REC_ALL=[], REC_FILTER={mode:'',chapter:'',time:'',from:'',to:'',rate:''};
const REC_MODE_MAP={
  cards:{n:'卡片复习',cls:'ca'},
  challenge:{n:'答题闯关',cls:'c'},
  chapter:{n:'章节练习',cls:'ch'},
  daily:{n:'每日一练',cls:'d'},
  'exam-official':{n:'官方考试',cls:'a'},
  'exam-random':{n:'随机模拟考',cls:'er'},
  exam:{n:'模拟考试',cls:'a'},
  practice:{n:'练习',cls:''}
};
function recModeKey(r){
  if(r.source==='exam')return r.examId?'exam-official':'exam-random';
  if(r.source&&REC_MODE_MAP[r.source])return r.source;
  return r.daily?'daily':(r.mode==='exam'?'exam-random':'practice');
}
function recModeTag(r){
  const m=REC_MODE_MAP[recModeKey(r)]||{n:'练习',cls:''};
  return `<span class="tag ${m.cls}">${m.n}</span>`;
}
function recRowsHTML(list){
  if(!list.length)return '<tr><td colspan="8" style="text-align:center;color:var(--ink3);padding:28px">没有符合条件的记录，试试调整筛选</td></tr>';
  return list.slice(0,100).map(r=>{
    const d=r.duration||0,mm=String(Math.floor(d/60)).padStart(2,'0'),ss=String(d%60).padStart(2,'0');
    const chapters=[...new Set((r.answers||[]).map(a=>a.chapter).filter(Boolean))];
    const chTxt=chapters.length>2?chapters.slice(0,2).join('、')+` +${chapters.length-2}`:(chapters.join('、')||'—');
    const score=Number.isFinite(r.score)?r.score:(r.right||0)*(Number(r.perScore)>0?Number(r.perScore):2);
    return `<tr><td>${new Date(r.createdAt).toLocaleString('zh-CN')}</td><td>${recModeTag(r)}</td><td>${r.total} / <b style="color:var(--green)">${r.right}</b></td><td>${d?mm+':'+ss:'—'}</td><td><b style="color:var(--violet)">${score}</b></td><td><span class="tag ${r.rate>=80?'g':r.rate>=60?'':'r'}">${r.rate}%</span></td><td style="font-size:11px;color:var(--ink2)">${chTxt}</td><td><button class="btn" onclick="viewRecord('${r.id}')">查看</button></td></tr>`;
  }).join('');
}
function applyRecFilter(){
  const box=$('#recTbody');if(!box)return;
  const f=REC_FILTER,now=Date.now(),DAY=864e5;
  const list=REC_ALL.filter(r=>{
    if(f.mode&&recModeKey(r)!==f.mode)return false;
    if(f.chapter&&!(r.answers||[]).some(a=>a.chapter===f.chapter))return false;
    if(f.rate){
      const v=Number(r.rate)||0;
      if(f.rate==='100'&&v<100)return false;
      if(f.rate==='80'&&v<80)return false;
      if(f.rate==='60'&&(v<60||v>=80))return false;
      if(f.rate==='40'&&(v<40||v>=60))return false;
      if(f.rate==='low'&&v>=40)return false;
    }
    const t=new Date(r.createdAt||0).getTime(),age=now-t;
    if(f.time==='custom'){
      if(f.from&&t<new Date(f.from+'T00:00:00').getTime())return false;
      if(f.to&&t>new Date(f.to+'T23:59:59').getTime())return false;
    }else if(f.time){
      if(f.time==='today'&&!(age<DAY))return false;
      if(f.time==='7d'&&!(age<7*DAY))return false;
      if(f.time==='30d'&&!(age<30*DAY))return false;
    }
    return true;
  });
  const total=list.length,pages=Math.max(1,Math.ceil(total/state.recSize));
  state.recPage=Math.min(Math.max(1,state.recPage),pages);
  const pageList=list.slice((state.recPage-1)*state.recSize,state.recPage*state.recSize);
  box.innerHTML=recRowsHTML(pageList);
  let pager=$('#recPager');
  if(pager)pager.innerHTML=total?paginationHTML(total,state.recPage,state.recSize,'recGoPage','recSetSize'):'';
  const pill=$('#recPill');if(pill)pill.innerHTML=`<b>${total}</b> 条`;
}
function recGoPage(p){state.recPage=p;applyRecFilter();}
function recSetSize(v){state.recSize=Number(v)||20;state.recPage=1;applyRecFilter();}
function onRecTimeChange(v){
  REC_FILTER.time=v;
  const box=$('#recRange');if(box)box.style.display=v==='custom'?'flex':'none';
  if(v!=='custom'){REC_FILTER.from='';REC_FILTER.to='';const a=$('#recFrom'),b=$('#recTo');if(a)a.value='';if(b)b.value='';}
  state.recPage=1;applyRecFilter();
}
function onRecRange(){
  const a=$('#recFrom'),b=$('#recTo');
  REC_FILTER.from=a?a.value:'';REC_FILTER.to=b?b.value:'';
  state.recPage=1;applyRecFilter();
}
function resetRecFilter(){
  REC_FILTER={mode:'',chapter:'',time:'',from:'',to:'',rate:''};
  ['recMode','recChap','recTime','recRate'].forEach(id=>{
    const el=$('#'+id);if(!el)return;
    el.value='';
    const w=el.previousElementSibling;
    if(w&&w.classList&&w.classList.contains('wsel')){
      const lb=w.querySelector('.wsel-btn span');
      if(lb&&el.options[0])lb.textContent=el.options[0].textContent;
      w.querySelectorAll('.wsel-opt').forEach((o,i)=>o.classList.toggle('on',i===0));
    }
  });
  const rg=$('#recRange');if(rg)rg.style.display='none';
  const fa=$('#recFrom'),fb=$('#recTo');if(fa)fa.value='';if(fb)fb.value='';
  state.recPage=1;applyRecFilter();
}
function recQuery(){state.recPage=1;applyRecFilter();toast('已按当前条件筛选');}
async function renderRecords(){
  const list=await api('/api/records?userId='+(USER?USER.id:''));
  REC_ALL=list;
  list.forEach(r=>RECORD_CACHE[r.id]=r);
  const chaps=[...new Set(list.flatMap(r=>(r.answers||[]).map(a=>a.chapter)).filter(Boolean))];
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>学习记录</h2><span class="hd-pill" id="recPill"><b>${list.length}</b> 条</span></div></div>
    ${list.length?`<div class="fav-filter rec-filter">
      <div class="ff-group"><label>模式</label><select id="recMode" onchange="REC_FILTER.mode=this.value;state.recPage=1;applyRecFilter()">
        <option value="">全部模式</option>
        ${['cards','challenge','chapter','daily','exam-official','exam-random'].map(k=>`<option value="${k}"${REC_FILTER.mode===k?' selected':''}>${REC_MODE_MAP[k].n}</option>`).join('')}
      </select></div>
      <div class="ff-group"><label>章节</label><select id="recChap" onchange="REC_FILTER.chapter=this.value;state.recPage=1;applyRecFilter()"><option value="">全部章节</option>${chaps.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
      <div class="ff-group"><label>时间</label><select id="recTime" onchange="onRecTimeChange(this.value)">
        <option value="">全部时间</option>
        <option value="today">今天</option>
        <option value="7d">近 7 天</option>
        <option value="30d">近 30 天</option>
        <option value="custom">自定义时间段…</option>
      </select></div>
      <div class="ff-group"><label>正确率</label><select id="recRate" onchange="REC_FILTER.rate=this.value;state.recPage=1;applyRecFilter()">
        <option value="">全部正确率</option>
        <option value="100"${REC_FILTER.rate==='100'?' selected':''}>全对 100%</option>
        <option value="80"${REC_FILTER.rate==='80'?' selected':''}>80% 及以上</option>
        <option value="60"${REC_FILTER.rate==='60'?' selected':''}>60% ~ 79%</option>
        <option value="40"${REC_FILTER.rate==='40'?' selected':''}>40% ~ 59%</option>
        <option value="low"${REC_FILTER.rate==='low'?' selected':''}>低于 40%</option>
      </select></div>
      <div class="ff-range" id="recRange" style="display:none">
        <input type="date" id="recFrom" onchange="onRecRange()" title="起始日期"><span>至</span><input type="date" id="recTo" onchange="onRecRange()" title="结束日期">
      </div>
      <div class="ff-actions"><button class="btn ff-reset" onclick="resetRecFilter()">重置</button><button class="btn btn-primary ff-query" onclick="recQuery()">查询</button></div>
    </div>
    <div class="panel"><table><colgroup><col style="width:19%"><col style="width:9%"><col style="width:11%"><col style="width:8%"><col style="width:7%"><col style="width:8%"><col style="width:28%"><col style="width:10%"></colgroup>
    <thead><tr><th>开始时间</th><th>模式</th><th>题数/答对</th><th>用时</th><th>得分</th><th>正确率</th><th>涉及章节</th><th>详情</th></tr></thead>
    <tbody id="recTbody"></tbody></table><div id="recPager"></div></div>`:'<div class="panel"><div class="empty">还没有练习记录，去做一组练习吧</div></div>'}`;
  applyRecFilter();
}
const OPT_LETTERS='ABCDEFGHIJKL';
// 把答案字母还原成「B. 选项内容」；判断题/填空/多选兼容
function answerWithOptions(correct,type,opts){
  const ans=String(correct||'').trim();
  if(!ans)return '—';
  if(!opts||!opts.length||type==='judge'||type==='fill')return esc(ans);
  // 兼容 "B" / "E,B,D" / "AB" / "正确" 等写法
  const letters=ans.replace(/[^A-La-l]/g,'').toUpperCase().split('');
  const labels=letters.map(L=>{const i=OPT_LETTERS.indexOf(L);return i>=0&&opts[i]?`<b>${L}.</b> ${esc(opts[i])}`:esc(L);});
  return labels.length?labels.join('<br>'):esc(ans);
}
async function viewRecord(id){
  const r=RECORD_CACHE[id];if(!r)return;
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>练习详情 · ${r.right}/${r.total}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="empty" style="padding:20px">正在加载题目选项…</div></div><div class="modal-ft"><button class="btn" onclick="closeModal()">关闭</button></div>`;
  $('#modal').classList.remove('hidden');
  // 按 qid 拉取题目，补出选项内容，让「B」能对应到具体文字
  const qids=[...new Set(r.answers.map(a=>a.qid).filter(Boolean))];
  const optMap={};
  await Promise.all(qids.map(async qid=>{
    try{const q=await api('/api/questions/'+encodeURIComponent(qid));optMap[qid]={type:q.type,options:q.options||[]};}catch(e){}
  }));
  const rows=r.answers.map(a=>{
    const q=optMap[a.qid]||{};
    const type=q.type||a.type;
    const ans=answerWithOptions(a.correct,type,q.options);
    const mine=answerWithOptions(a.userAnswer,type,q.options);
    return `<tr>
      <td>${esc(a.question)}${a.sourcePage?`<em class="rd-src">第${a.sourcePage}页</em>`:'<em class="rd-src no-src">无出处</em>'}</td>
      <td><span class="tag ${a.right?'g':'r'}">${a.right?'对':'错'}</span></td>
      <td>${mine}</td>
      <td class="rd-ans">${ans}</td>
    </tr>`;
  }).join('');
  $('#modalBox .modal-bd').innerHTML=`<table class="rd-table"><thead><tr><th style="width:42%">题目</th><th style="width:44px">结果</th><th style="width:23%">你的答案</th><th style="width:29%">正确答案</th></tr></thead><tbody>${rows}</tbody></table>`;
  enhanceSelects($('#modalBox'));
}

/* ===== 管理端：题库 ===== */
// 题库管理：查询（读取关键词输入框并刷新）/ 重置（清空全部筛选条件）
function applyQuestionFilter(){
  const el=$('#qKw');
  if(el)state.kw=el.value.trim();
  state.bankPage=1;render();
}
function resetQuestionFilter(){
  state.kw='';state.typeFilter='';state.chapterFilter='';state.authorFilter='';
  state.bankPage=1;render();
  toast('已重置筛选条件');
}
const TRASH_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;vertical-align:-2px;margin-right:5px"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg>';
async function renderAdminQuestions(){
  const params=new URLSearchParams({page:String(state.bankPage),size:String(state.bankSize),full:'1'});
  if(state.typeFilter)params.set('type',state.typeFilter);
  if(state.chapterFilter)params.set('chapter',state.chapterFilter);
  if(state.authorFilter)params.set('author',state.authorFilter);
  if(state.kw)params.set('keyword',state.kw);
  const [d,authors]=await Promise.all([api('/api/questions?'+params),api('/api/questions/authors')]);
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>题库管理</h2><span class="hd-pill" id="qBankPill"><b>${d.total}</b> 题</span></div>
    <div class="hd-actions"><button class="btn" onclick="openTrash()">${TRASH_ICON}回收站</button><button class="btn btn-primary" onclick="openAddQuestion()">+ 新增题目</button><button class="btn" onclick="openImport()">⇪ 批量导入</button><button class="btn" onclick="openAIGen()">✦ AI 批量出题</button></div></div>
    <div class="panel">
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center">
        <input id="qKw" placeholder="搜索题干/解析" value="${state.kw}" style="border:1.5px solid var(--line);border-radius:8px;padding:9px 12px;font-size:12px;width:200px;outline:none" onkeydown="if(event.key==='Enter'){state.kw=this.value;state.bankPage=1;render()}">
        <select onchange="state.typeFilter=this.value;state.bankPage=1;render()" style="border:1.5px solid var(--line);border-radius:8px;padding:9px;font-size:12px"><option value="">全部题型</option>${['single','multiple','judge','fill'].map(t=>`<option value="${t}" ${state.typeFilter===t?'selected':''}>${TYPE_NAME[t]}</option>`).join('')}</select>
        <select onchange="state.chapterFilter=this.value;state.bankPage=1;render()" style="border:1.5px solid var(--line);border-radius:8px;padding:9px;font-size:12px"><option value="">全部章节</option>${META.chapters.map(c=>`<option ${state.chapterFilter===c?'selected':''}>${c}</option>`).join('')}</select>
        <select onchange="state.authorFilter=this.value;state.bankPage=1;render()" style="border:1.5px solid var(--line);border-radius:8px;padding:9px;font-size:12px"><option value="">全部出题人</option>${authors.map(a=>`<option value="${esc(a.name)}" ${state.authorFilter===a.name?'selected':''}>${esc(a.name)}（${a.count}）</option>`).join('')}</select>
        <button class="btn" onclick="downloadQuestions()" title="下载当前筛选结果；未筛选则下载全部">⇩ 下载题库</button>
        <span class="q-filter-actions"><button class="btn" onclick="resetQuestionFilter()">重置</button><button class="btn btn-primary" onclick="applyQuestionFilter()">查询</button></span>
      </div>
      <table class="q-table"><colgroup><col style="width:9%"><col style="width:7%"><col style="width:36%"><col style="width:12%"><col style="width:12%"><col style="width:7%"><col style="width:5%"><col style="width:12%"></colgroup><thead><tr><th>ID</th><th>题型</th><th>题干</th><th>出题人</th><th>章节</th><th>出处</th><th>答案</th><th>操作</th></tr></thead><tbody>
      ${d.items.map(q=>`<tr><td style="font-size:10px;color:var(--ink3)">${q.id}</td><td><span class="tag tag-type t-${q.type}">${q.typeName}</span></td><td class="q-question" title="${esc(q.question)}">${q.question}</td><td>${authorBadge(q.author||'系统导入')}</td><td>${q.chapter}</td><td>${q.sourcePage?'P'+q.sourcePage:'<span class="no-src-cell">—</span>'}</td><td>${q.answer}</td><td><span class="q-ops"><button class="btn btn-xs" onclick="openEditQuestion('${q.id}')">编辑</button><button class="btn btn-xs btn-del" onclick="confirmDelQuestion('${q.id}','${esc(q.question).replace(/'/g,"\\'")}')">删除</button></span></td></tr>`).join('')}
      </tbody></table>
      ${paginationHTML(d.total,state.bankPage,state.bankSize,'bankGoPage','bankSetSize')}
    </div>`;
}
function bankGoPage(p){state.bankPage=p;render();}
function bankSetSize(v){state.bankSize=Number(v)||20;state.bankPage=1;render();}

/* 章节管理行徽章：彩色渐变方块 + 线性图标（按章节序号取，超出循环兜底） */
const CHAP_BADGES=[
  {c1:'#4f46e5',c2:'#7c8cf0',svg:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/><path d="M8 7h8M8 10h6"/>'},
  {c1:'#7c3aed',c2:'#a78bfa',svg:'<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .9 1.6h5.2c.1-.6.4-1.2.9-1.6A6 6 0 0 0 12 3z"/>'},
  {c1:'#0891b2',c2:'#22d3ee',svg:'<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h4a6 6 0 0 1 6 6v4"/><path d="M14 13l3 3 3-3"/>'},
  {c1:'#d97706',c2:'#fbbf24',svg:'<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'},
  {c1:'#db2777',c2:'#f472b6',svg:'<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v6M5 17v-2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/>'},
  {c1:'#059669',c2:'#34d399',svg:'<path d="M4 20V4M4 20h16"/><path d="M8 17v-5M13 17V9M18 17V6"/>'},
  {c1:'#b45309',c2:'#fbbf24',svg:'<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>'}
];
function chapBadgeHTML(i){
  const b=CHAP_BADGES[i%CHAP_BADGES.length];
  return `<span class="ch-badge" style="background:linear-gradient(135deg,${b.c1},${b.c2})"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b.svg}</svg></span>`;
}
/* ===== 管理后台：章节管理（章节列表 + 每章题目数 + 题型分布，点章看题目）===== */
async function renderAdminChapters(){
  const [m,cd]=await Promise.all([api('/api/meta'),api('/api/chapters')]);
  const chapters=m.chapters||[],counts=m.chapterTypeCounts||{},list=cd.chapters||[];
  const T=[['single','单选'],['multiple','多选'],['judge','判断'],['fill','填空']];
  const total=m.total||0;
  const rows=chapters.map((c,i)=>{
    const ct=counts[c]||{},n=T.reduce((a,[t])=>a+(ct[t]||0),0);
    // 进度条按题型题量分段：每段宽度正比于该题型数量，四色对应单选/多选/判断/填空
    const segs=T.map(([t,label])=>{const v=ct[t]||0;return `<i class="cht-${t}" style="flex:${v}" title="${label} ${v} 题"></i>`;}).join('');
    return `<div class="ch-row">
      ${chapBadgeHTML(i)}
      <div class="ch-main"><div class="ch-line"><b>${esc(c)}</b><span class="ch-total">${n} 题</span></div>
        <div class="ch-track ch-types">${segs}</div>
        <div class="ch-dists">${T.map(([t,label])=>`<span class="ch-dist ch-d-${t}">${label} <b>${ct[t]||0}</b></span>`).join('')}</div></div>
      <button class="btn btn-xs" onclick="viewChapterQuestions('${esc(c).replace(/'/g,"\\'")}')">查看题目 →</button>
    </div>`;
  }).join('');
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>章节管理</h2><span class="hd-pill"><b>${chapters.length}</b> 个章节 · <b>${total}</b> 题</span></div>
    <div class="hd-actions"><button class="btn" onclick="openChapterMgr()">⚙ 管理章节</button><button class="btn btn-primary" onclick="openChapterAdd()">＋ 新增章节</button></div></div>
    <div class="notice" style="margin-bottom:16px"><b>章节来源：</b>可由管理员统一维护；同时题库每道题的「所属章节」也会自动汇总进来。改名会同步更新该章节下所有题目。</div>
    <div class="panel ch-panel">${rows||'<div class="empty">题库暂无题目</div>'}</div>`;
}
/* ===== 章节管理 · 右侧抽屉：查看该章节题目（纯查看，按题型筛选 + 分页） ===== */
const CHAP_DRAWER={chapter:'',type:'',page:1,size:10,total:0};
const CD_TYPES=[['','全部'],['single','单选'],['multiple','多选'],['judge','判断'],['fill','填空']];
function closeChapterDrawer(){
  const mask=$('#chapDrawerMask');if(mask)mask.remove();
  document.body.classList.remove('no-scroll');
}
// 点击遮罩空白处关闭（点在抽屉内部不关）
document.addEventListener('click',e=>{if(e.target&&e.target.id==='chapDrawerMask')closeChapterDrawer();});
async function openChapterDrawer(chapter){
  CHAP_DRAWER.chapter=chapter;CHAP_DRAWER.type='';CHAP_DRAWER.page=1;CHAP_DRAWER.size=10;
  let mask=$('#chapDrawerMask');
  if(!mask){
    mask=document.createElement('div');mask.id='chapDrawerMask';mask.className='cd-mask';
    document.body.appendChild(mask);
  }
  mask.classList.add('open');
  await renderChapterDrawer();
}
async function renderChapterDrawer(){
  const d=CHAP_DRAWER,mask=$('#chapDrawerMask');if(!mask)return;
  const params=new URLSearchParams({page:'1',size:'20000',full:'1',chapter:d.chapter});
  const data=await api('/api/questions?'+params);
  const all=data.items||[];
  // 各题型数量（用于筛选按钮角标），基于该章节全部题目
  const cnt={single:0,multiple:0,judge:0,fill:0};all.forEach(q=>{if(cnt[q.type]!==undefined)cnt[q.type]++;});
  const filtered=d.type?all.filter(q=>q.type===d.type):all;
  d.total=filtered.length;
  const pages=Math.max(1,Math.ceil(d.total/d.size));d.page=Math.min(Math.max(1,d.page),pages);
  const pageList=filtered.slice((d.page-1)*d.size,d.page*d.size);
  const maxN=Math.max(1,...Object.values(cnt));
  const seg=CD_TYPES.slice(1).map(([t,n])=>`<i class="cd-seg cd-${t}" style="flex:${cnt[t]||0}" title="${n} ${cnt[t]||0} 题"></i>`).join('');
  const tabs=CD_TYPES.map(([t,n])=>`<button class="cd-tab${d.type===t?' on':''}" onclick="setChapterDrawerType('${t}')">${n}${t?` <em>${cnt[t]||0}</em>`:''}</button>`).join('');
  const list=pageList.length?pageList.map((q,i)=>{
    const no=(d.page-1)*d.size+i+1;
    return `<div class="cd-q">
      <div class="cd-q-h"><span class="cd-no">${no}</span><span class="tag tag-type t-${q.type}">${TYPE_NAME[q.type]||q.type}</span><span class="cd-src">P${q.sourcePage||'—'}</span></div>
      <div class="cd-q-text">${esc(q.question)}</div>
      ${(q.options||[]).length?`<div class="cd-opts">${q.options.map((o,k)=>`<div class="cd-opt${String(q.answer||'').includes(String.fromCharCode(65+k))?' right':''}"><b>${String.fromCharCode(65+k)}</b>${esc(o)}</div>`).join('')}</div>`:''}
      <div class="cd-ans"><span class="cd-ans-l">答案</span><b>${esc(q.answer||'—')}</b></div>
      ${q.explanation?`<div class="cd-exp"><span class="cd-exp-l">解析</span>${esc(q.explanation)}</div>`:''}
    </div>`;
  }).join(''):'<div class="empty">该章节暂无此类题目</div>';
  mask.innerHTML=`<div class="cd-panel">
    <div class="cd-hd"><div class="cd-hd-l"><span class="cd-eyebrow">章节题库</span><h3>${esc(d.chapter)}</h3><span class="cd-count">${all.length} 题</span></div>
      <button class="cd-close" onclick="closeChapterDrawer()" title="关闭">×</button></div>
    <div class="cd-summary"><div class="cd-track">${seg}</div><div class="cd-legend">${CD_TYPES.slice(1).map(([t,n])=>`<span class="cd-lg cdl-${t}"><i></i>${n} ${cnt[t]||0}</span>`).join('')}</div></div>
    <div class="cd-tabs">${tabs}</div>
    <div class="cd-list">${list}</div>
    <div class="cd-foot">${paginationHTML(d.total,d.page,d.size,'chapterDrawerGoPage','chapterDrawerSetSize')}</div>
  </div>`;
}
function setChapterDrawerType(t){CHAP_DRAWER.type=t;CHAP_DRAWER.page=1;renderChapterDrawer();}
function chapterDrawerGoPage(p){CHAP_DRAWER.page=p;renderChapterDrawer();}
function chapterDrawerSetSize(v){CHAP_DRAWER.size=Number(v)||10;CHAP_DRAWER.page=1;renderChapterDrawer();}
function viewChapterQuestions(chapter){openChapterDrawer(chapter);}
/* 新增章节弹窗 */
function openChapterAdd(){
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>＋ 新增章节</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="field"><label>章节名称</label><input id="chapNewName" placeholder="例如：新数据源· product 专题" style="width:100%;border:1.5px solid var(--line);border-radius:8px;padding:10px 12px;font-size:13px;font-family:inherit"></div>
      <div style="font-size:11px;color:var(--ink3);margin-top:10px">新增后即可在出题、导入题目时选用；也可直接在该章下添加题目。</div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="doChapterAdd()">确认新增</button></div>`;
  $('#modal').classList.remove('hidden');
  setTimeout(()=>$('#chapNewName')&&$('#chapNewName').focus(),50);
}
async function doChapterAdd(){
  const name=($('#chapNewName').value||'').trim();
  if(!name){toast('请填写章节名称');return;}
  try{await api('/api/chapters',{method:'POST',body:{name,actorId:USER?USER.id:''}});closeModal();toast('章节已新增');render();}
  catch(e){toast(e.message);}
}
/* 管理章节弹窗：查看已有章节、改名 */
let CHAPTER_MGR_LIST=[];
async function openChapterMgr(){
  const d=await api('/api/chapters');
  CHAPTER_MGR_LIST=d.chapters||[];
  const rows=CHAPTER_MGR_LIST.map((c,i)=>`<div class="cm-row" data-name="${esc(c.name)}">
    <div class="cm-main"><b>${esc(c.name)}</b><span>${c.count} 题${c.declared?'':' · 来自题库'}</span></div>
    <input class="cm-input" value="${esc(c.name)}" placeholder="章节名称">
    <button class="btn btn-xs btn-del" onclick="askDeleteChapter('${esc(c.name).replace(/'/g,"\\'")}',${c.count})">删除</button>
  </div>`).join('');
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>⚙ 管理章节</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice" style="margin-bottom:14px">直接在输入框修改章节名称，点底部「确认修改」统一保存（会同步更新该章下所有题目）；点「删除」可移除章节。</div>
      <div class="cm-list">${rows||'<div class="empty">暂无章节</div>'}</div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="confirmChapterEdits()">确认修改</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function confirmChapterEdits(){
  const rows=[...document.querySelectorAll('.cm-list .cm-row')];
  const changes=[];
  rows.forEach(row=>{
    const oldName=row.dataset.name,newName=(row.querySelector('.cm-input').value||'').trim();
    if(newName&&newName!==oldName)changes.push({oldName,newName});
  });
  if(!changes.length){closeModal();return;}
  // 新名重复校验
  const names=changes.map(c=>c.newName);
  if(new Set(names).size!==names.length){toast('新章节名称不能重复');return;}
  const allNames=(CHAPTER_MGR_LIST||[]).map(c=>c.name);
  const unchanged=allNames.filter(n=>!changes.some(c=>c.oldName===n));
  if(names.some(n=>unchanged.includes(n))){toast('新名称与已有章节重复');return;}
  const btn=[...document.querySelectorAll('#modalBox .modal-ft button')].find(b=>b.textContent.includes('确认'));
  if(btn){btn.disabled=true;btn.textContent='保存中…';}
  let ok=0,totalRenamed=0;
  for(const c of changes){
    try{const r=await api('/api/chapters',{method:'PUT',body:{oldName:c.oldName,newName:c.newName,actorId:USER?USER.id:''}});ok++;totalRenamed+=r.renamed||0;}
    catch(e){toast('「'+c.oldName+'」改名失败：'+e.message);}
  }
  closeModal();toast(`已更新 ${ok} 个章节名，同步 ${totalRenamed} 道题目`);render();
}
/* 删除章节：有题时给两条出路（去题库移除 / 移动到其他章节再删） */
function askDeleteChapter(name,count){
  const others=(CHAPTER_MGR_LIST||[]).map(c=>c.name).filter(n=>n!==name);
  if(!count){
    $('#modalBox').innerHTML=`<div class="modal-hd"><b>删除章节 · ${esc(name)}</b><span class="x" onclick="closeModal()">×</span></div>
      <div class="modal-bd"><div class="notice del-warn">确定删除空章节「<b>${esc(name)}</b>」吗？<div style="margin-top:6px">该章节下没有题目，删除后无法恢复。</div></div></div>
      <div class="modal-ft"><button class="btn" onclick="openChapterMgr()">取消</button><button class="btn btn-del" onclick="doDeleteChapter('${esc(name).replace(/'/g,"\\'")}','')">确定删除</button></div>`;
    $('#modal').classList.remove('hidden');
    return;
  }
  const opts=others.length?`<div class="field" style="margin-top:12px"><label>选择目标章节</label><select id="delMoveTo">${others.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></div>`:'<div style="font-size:11px;color:#b91c1c;margin-top:10px">没有其他可迁入的章节，请先将这些题目移到别的章节。</div>';
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>删除章节 · ${esc(name)}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice del-warn" style="margin-bottom:12px"><b>该章节下还有 ${count} 道题目。</b>删除前需要处理这些题目，二选一：</div>
      <div class="del-optcard"><b>方案一 · 先去题库移除</b><span>到题库管理筛出本章题目，删除或改编后再回来删除章节。</span><button class="btn" onclick="goRemoveChapterQuestions('${esc(name).replace(/'/g,"\\'")}')">去题库处理这 ${count} 题 →</button></div>
      <div class="del-optcard"><b>方案二 · 移动到其他章节后删除</b><span>将这 ${count} 道题整体迁入所选章节，再删除本章。</span>${opts}${others.length?`<button class="btn btn-primary" style="margin-top:10px" onclick="doDeleteChapter('${esc(name).replace(/'/g,"\\'")}',$('#delMoveTo').value)">迁入并删除章节</button>`:''}</div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="openChapterMgr()">返回章节列表</button></div>`;
  $('#modal').classList.remove('hidden');
  enhanceSelects($('#modalBox'));
}
function goRemoveChapterQuestions(name){state.chapterFilter=name;goPage('admin-questions');}
async function doDeleteChapter(name,moveTo){
  try{
    const r=await api('/api/chapters',{method:'DELETE',body:{name,moveTo,actorId:USER?USER.id:''}});
    toast(moveTo?`已把 ${r.moved} 题迁入「${moveTo}」并删除章节`:'章节已删除');
    closeModal();render();
  }catch(e){toast(e.message);}
}
// 出题人彩色胶囊：AI/系统导入固定配色，真人姓名按字符哈希取色
function authorBadge(name){
  const n=String(name||'系统导入');
  if(n==='AI')return `<span class="author-badge a-ai">✦ AI</span>`;
  if(n==='系统导入')return `<span class="author-badge a-sys">系统导入</span>`;
  let h=0;for(let i=0;i<n.length;i++)h=(h*31+n.charCodeAt(i))>>>0;
  const pal=['a-blue','a-green','a-purple','a-orange','a-pink','a-teal'];
  return `<span class="author-badge ${pal[h%pal.length]}">${esc(n)}</span>`;
}
function toggleNewChapter(selId,inputId,val){const inp=document.getElementById(inputId);if(inp)inp.style.display=(val==='__new__')?'':'none';}
function openAddQuestion(){editQuestion(null);}
async function openEditQuestion(id){const q=await api('/api/questions/'+id);editQuestion(q);}
/* 题目选项：逐行带字母标签的输入框，默认 4 行，可增删（最多 12 个） */
function optionLetter(i){return String.fromCharCode(65+i);}
function optionRowHTML(letter,val){
  return `<div class="qo-row" data-letter="${letter}"><span class="qo-l">${letter}</span><input class="qo-in" value="${esc(val||'')}" placeholder="选项 ${letter} 内容"><button type="button" class="qo-del" onclick="delOptionRow(this)" title="删除该选项">×</button></div>`;
}
function optionRowsInit(options){
  const arr=(options&&options.length)?options.slice():['','','',''];
  while(arr.length<4)arr.push('');
  return arr.slice(0,12).map((v,i)=>optionRowHTML(optionLetter(i),v)).join('');
}
function refreshOptionLetters(){
  [...document.querySelectorAll('#qoList .qo-row')].forEach((row,i)=>{
    const L=optionLetter(i);
    row.dataset.letter=L;row.querySelector('.qo-l').textContent=L;
    row.querySelector('.qo-in').placeholder='选项 '+L+' 内容';
  });
}
function addOptionRow(){
  const list=$('#qoList');if(!list)return;
  if(list.children.length>=12){toast('最多支持 12 个选项');return;}
  const div=document.createElement('div');
  div.innerHTML=optionRowHTML('','').trim();
  list.appendChild(div.firstElementChild);
  refreshOptionLetters();
  list.lastElementChild.querySelector('.qo-in').focus();
}
function delOptionRow(btn){
  const list=$('#qoList');if(!list)return;
  if(list.children.length<=1){toast('至少保留一个选项');return;}
  btn.closest('.qo-row').remove();refreshOptionLetters();
}
function editQuestion(q){
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>${q?'编辑题目':'新增题目'}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="grid2">
      <div class="field"><label>题型<i class="req">*</i></label><select id="fqType" onchange="updateOptReq()">${['single','multiple','judge','fill'].map(t=>`<option value="${t}" ${q&&q.type===t?'selected':''}>${TYPE_NAME[t]}</option>`).join('')}</select></div>
      <div class="field"><label>章节<i class="req">*</i></label><select id="fqChap" onchange="toggleNewChapter('fqChap','fqChapNew',this.value)">${META.chapters.map(c=>`<option ${q&&q.chapter===c?'selected':''}>${c}</option>`).join('')}<option value="__new__">＋ 新建章节…</option></select><input id="fqChapNew" placeholder="输入新章节名称" style="display:none;margin-top:6px;width:100%;border:1.5px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;font-family:inherit"></div>
    </div>
    <div class="field"><label>题干<i class="req">*</i></label><textarea id="fqQ" rows="3">${q?q.question:''}</textarea></div>
    <div class="field"><label>选项<i class="req opt-req">*</i>（按 A / B / C… 顺序填写；<span id="optHint">单选/多选题必填</span>，填空/判断题可留空）</label>
      <div id="qoList" class="qo-list">${optionRowsInit(q?q.options:[])}</div>
      <button type="button" class="qo-add" onclick="addOptionRow()">＋ 添加选项</button>
    </div>
    <div class="grid2">
      <div class="field"><label>答案（如 A / AB / 正确 / 答案文本）<i class="req">*</i></label><input id="fqAns" value="${q?q.answer:''}"></div>
      <div class="field"><label>出处页码 <span style="font-size:10px;color:var(--ink3);font-weight:400">（选填，无文件依据可留空）</span></label><input id="fqPage" type="number" min="1" placeholder="留空表示无原文出处" value="${q&&q.sourcePage?q.sourcePage:''}"></div>
    </div>
    <div class="field"><label>解析<span style="font-size:10px;color:var(--ink3);font-weight:400">（选填）</span></label><textarea id="fqExp" rows="3" placeholder="讲清为什么答案是它：正确答案的依据是什么？其他选项为什么不对？帮助同事真正理解，而不是只抄一句原文。">${q?q.explanation:''}</textarea><div style="font-size:10px;color:var(--ink3);margin-top:4px">好的解析 = 讲清理由 + 排除干扰项，让同事知其然也知其所以然</div></div>
    </div><div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="saveQuestion('${q?q.id:''}')">保存</button></div>`;
  $('#modal').classList.remove('hidden');enhanceSelects($('#modalBox'));updateOptReq();
}
/* 选项必填标识随题型切换：单选/多选必填，判断/填空可留空 */
function updateOptReq(){
  const t=$('#fqType')?$('#fqType').value:'single';
  const need=(t==='single'||t==='multiple');
  const star=document.querySelector('#modalBox .opt-req');
  const hint=document.getElementById('optHint');
  if(star)star.style.display=need?'':'none';
  if(hint)hint.textContent=need?'单选/多选题必填':'判断题可留空';
}
async function saveQuestion(id){
  let chapter=$('#fqChap').value;
  if(chapter==='__new__')chapter=($('#fqChapNew').value||'').trim();
  if(!chapter){toast('请选择章节或填写新章节名称');return;}
  const options=[...document.querySelectorAll('#qoList .qo-in')].map(inp=>inp.value.trim()).filter(Boolean);
  const body={type:$('#fqType').value,typeName:TYPE_NAME[$('#fqType').value],chapter,
    question:$('#fqQ').value.trim(),options,
    answer:$('#fqAns').value.trim(),sourcePage:$('#fqPage').value.trim()?Number($('#fqPage').value):null,explanation:$('#fqExp').value.trim()};
  // 新增题目记录出题人=当前登录账号真实姓名（AI 出题走 saveAIGen 单独标 AI）
  if(!id&&USER)body.author=USER.name;
  if(!body.question||!body.answer){toast('题干和答案必填');return;}
  try{await api('/api/questions'+(id?'/'+id:''),{method:id?'PUT':'POST',body});closeModal();toast('已保存');render();}
  catch(e){toast(e.message);}
}
/* ===== 批量导入（CSV 模板上传，严格按模板列顺序） ===== */
// 模板固定列顺序（与下载模板表头一致），系统按位置读取，不提供字段映射
const IMPORT_COLS=['question','type','options','answer','explanation','chapter','page','author'];
const IMPORT_HEADER=['题干','题型','选项','答案','解析','章节','出处页码（选填）','出题人'];
let IMPORT_STATE={rows:[],parsed:[],rawRows:[],header:true};
function openImport(){
  IMPORT_STATE={rows:[],parsed:[],rawRows:[],header:true};
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>⇪ 批量导入题目</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="imp-quick">
        <div class="imp-quick-t"><b>下载模板 → 严格按模板填写 → 上传导入</b><span>CSV 格式，Excel 可直接打开编辑，保存时选「CSV UTF-8」</span></div>
        <div class="imp-warn">请务必「下载模板」后填写：<b>列顺序、列数不可增删或调换</b>，系统按模板位置自动读取。若自行建表且列序不符，题目会导错。</div>
        <div class="imp-quick-b">
          <button class="btn" onclick="downloadImportTemplate()">⇩ 下载导入模板</button>
          <label class="btn btn-primary imp-upload-btn">⇧ 上传填好的文件<input type="file" accept=".csv,.txt" onchange="handleImportFile(this)"></label>
        </div>
      </div>
      <div style="font-size:11px;color:var(--ink3);margin-top:12px">章节列填写新章节名会自动创建该章节；<b>出处页码为选填，无文件依据可留空</b>（留空即标记为无原文出处）；出题人自动记为当前登录账号：<b style="color:var(--blue)">${esc(USER?USER.name:'系统导入')}</b></div>
      <div id="impPreview"></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" id="impDoBtn" onclick="doImport()" style="display:none">确认导入</button></div>`;
  $('#modal').classList.remove('hidden');
}
/* ===== 管理端：知识管理（文档上传 + 文本切片） ===== */
let KNOWLEDGE_DOCS=[];
// 来源标签：与左侧三种上传通道一一对应，让每条知识看得出是怎么加进来的
function knSrcTag(d){
  if(d.seed)return '<span class="kn-src-tag src-seed">存量归集</span>';
  if(d.ocr)return '<span class="kn-src-tag src-ocr">OCR 识别</span>';
  if(d.type==='paste')return '<span class="kn-src-tag src-paste">粘贴文本</span>';
  return '<span class="kn-src-tag src-text">文本类文件</span>';
}
async function renderAdminKnowledge(){
  KNOWLEDGE_DOCS=await api('/api/knowledge');
  const totalChunks=KNOWLEDGE_DOCS.reduce((a,d)=>a+d.chunkCount,0);
  const totalChars=KNOWLEDGE_DOCS.reduce((a,d)=>a+(d.size||0),0);
  // 本月新增：最近 30 天新增的知识文档数
  const nowMs=Date.now();
  const newlyAdded=KNOWLEDGE_DOCS.filter(d=>d.createdAt&&(nowMs-new Date(d.createdAt).getTime())<=30*86400000).length;
  // 知识文档列表分页
  const knTotal=KNOWLEDGE_DOCS.length,knPages=Math.max(1,Math.ceil(knTotal/state.knSize));
  state.knPage=Math.min(Math.max(1,state.knPage),knPages);
  const knPageDocs=KNOWLEDGE_DOCS.slice((state.knPage-1)*state.knSize,state.knPage*state.knSize);
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>知识管理</h2></div></div>
    <div class="kn-kpis">
      <div class="kn-kpi"><div class="kk-ic kk-blue">▤</div><div><b>${KNOWLEDGE_DOCS.length}</b><span>知识文档</span></div></div>
      <div class="kn-kpi"><div class="kk-ic kk-violet">✂</div><div><b>${totalChunks}</b><span>知识切片</span></div></div>
      <div class="kn-kpi"><div class="kk-ic kk-cyan">≋</div><div><b>${totalChars.toLocaleString()}</b><span>总字数</span></div></div>
      <div class="kn-kpi"><div class="kk-ic kk-amber">＋</div><div><b>${newlyAdded}</b><span>本月新增</span></div></div>
    </div>
    <div class="kn-layout">
      <div class="panel kn-upload">
        <div class="db-hd"><b>添加知识</b><span>三种方式，切片自动进入知识库</span></div>
        <div class="kn-channel">
          <div class="kc-head"><span class="kc-ic kc-text">▤</span><div><b>文本类文件</b><em>TXT / MD / CSV / 文本型 PDF</em></div><span class="kc-tip">?<span class="kc-tip-pop">文件能选中文字（不是扫描图片）就选它，自动按段落切片，秒级完成。</span></span></div>
          <label class="kn-drop" id="knDrop">
            <span class="kn-drop-ic">⇧</span><b>点击选择文件</b><span>自动按段落切片，秒级完成</span>
            <input type="file" id="knFile" accept=".txt,.md,.csv,.pdf" onchange="handleKnowledgeFile(this,false)" style="display:none">
          </label>
        </div>
        <div class="kn-channel kn-channel-ocr">
          <div class="kc-head"><span class="kc-ic kc-ocr">◉</span><div><b>扫描版 PDF（图片型）</b><em>OCR 逐页识别，约 1–3 分钟</em></div><span class="kc-tip">?<span class="kc-tip-pop">PDF 里选不动字、是图片截图，就用 OCR 逐页识别；进度实时显示，可最小化。</span></span></div>
          <label class="kn-drop kn-drop-ocr" id="knDropOcr">
            <span class="kn-drop-ic">◉</span><b>选择扫描 PDF 开始 OCR</b><span>识别进度会实时显示，可最小化</span>
            <input type="file" id="knFileOcr" accept=".pdf" onchange="handleKnowledgeFile(this,true)" style="display:none">
          </label>
        </div>
        <div class="kn-channel kn-channel-paste">
          <div class="kc-head"><span class="kc-ic kc-paste">✎</span><div><b>粘贴文本</b><em>没有文件 / 零散文字手动录入</em></div><span class="kc-tip">?<span class="kc-tip-pop">没有文件、或只有零散文字时用；空行分段，可一次加很多段。</span></span></div>
          <button class="kn-drop kn-drop-paste" onclick="openPasteKnowledge()">
            <span class="kn-drop-ic">✎</span><b>粘贴多段文字</b><span>空行分段，可加很多段</span>
          </button>
        </div>
      </div>
      <div class="panel kn-list">
        <div class="db-hd"><b>知识文档</b><span>共 ${totalChunks} 个切片 · 供 AI 出题/问答检索</span></div>
        ${KNOWLEDGE_DOCS.length?`<table><thead><tr><th>文档名称</th><th>来源</th><th>切片数</th><th>字数</th><th>上传于</th><th>操作</th></tr></thead><tbody>
          ${knPageDocs.map(d=>`<tr><td><b>${esc(d.name)}</b></td><td>${knSrcTag(d)}</td><td><b style="color:var(--blue)">${d.chunkCount}</b></td><td>${(d.size||0).toLocaleString()}</td><td style="font-size:11px;color:var(--ink3)">${d.createdAt?new Date(d.createdAt).toLocaleDateString('zh-CN'):'—'}</td><td><button class="btn btn-xs" onclick="viewKnowledgeChunks('${d.id}')">查看切片</button><button class="btn btn-xs btn-del" onclick="delKnowledge('${d.id}','${esc(d.name).replace(/'/g,"\\'")}')">删除</button></td></tr>`).join('')}
        </tbody></table>
        ${knTotal?paginationHTML(knTotal,state.knPage,state.knSize,'knGoPage','knSetSize'):''}`:'<div class="empty">暂无知识文档，用左侧方式添加知识</div>'}
      </div>
    </div>`;
  // 若页面重绘时有进行中的 OCR 任务，恢复浮动胶囊
  if(OCR_CURRENT)renderOCRFloat();
}
function knGoPage(p){state.knPage=p;renderAdminKnowledge();}
function knSetSize(v){state.knSize=Number(v)||10;state.knPage=1;renderAdminKnowledge();}
function openPasteKnowledge(docId,docName){
  window._pasteDocId=docId||null;
  const appending=!!docId;
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>${appending?'继续粘贴文本':'粘贴文本切片'}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      ${appending?`<div class="notice" style="margin-bottom:12px">将追加到现有文档「<b>${esc(docName||'')}</b>」，新文字会自动切成新片段接在原有切片之后。</div>`:''}
      <div class="field" ${appending?'style="display:none"':''}><label>文档名称 <span class="req-star">*</span></label><input id="knName" value="${appending?esc(docName||''):''}" placeholder="如：IPD 课件第 20-30 页文字"></div>
      <div class="field"><label>文本内容 <span class="req-star">*</span> <span style="font-size:10px;color:var(--ink3);font-weight:400">（可粘贴多段，空行分段）</span></label><textarea id="knText" rows="10" placeholder="可一次粘贴很多段文字：每段之间空一行，系统按段落与句子自动切成多条切片（每片约 400 字）" oninput="previewPasteChunks()"></textarea></div>
      <div class="paste-preview" id="pastePreview">尚未输入文字</div>
      <div class="notice" style="margin-top:10px">${appending?'追加的切片会与原有切片一起供 AI 出题与问答检索。':'适合零散文字、外部 OCR 后的文本，或没有文件在手时手动录入。切片会作为 AI 出题与问答的事实来源。'}</div>
    </div><div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="doPasteKnowledge()">${appending?'追加切片':'切片并保存'}</button></div>`;
  $('#modal').classList.remove('hidden');
}
function previewPasteChunks(){
  const el=$('#pastePreview'),box=$('#knText');if(!el||!box)return;
  const text=box.value.trim();
  if(!text){el.innerHTML='尚未输入文字';el.className='paste-preview';return;}
  const paras=text.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
  // 与后端 splitChunks 同口径预估：按句子累积，每片≤400字
  let n=0;
  paras.forEach(p=>{
    const sents=p.split(/(?<=[。！？；!?;])/).map(s=>s.trim()).filter(Boolean);
    let buf='';sents.forEach(s=>{if((buf+s).length>400&&buf){n++;buf=s;}else buf+=s;});
    if(buf)n++;
  });
  el.className='paste-preview has';
  el.innerHTML=`<b>${text.length}</b> 字 · <b>${paras.length}</b> 段 · 预计切成 <b>${n}</b> 条切片`;
}
async function doPasteKnowledge(){
  const nameEl=$('#knName'),name=nameEl?nameEl.value.trim():'',text=$('#knText').value.trim();
  const docId=window._pasteDocId||null;
  if(!text||(!docId&&!name)){toast('文档名称与文本内容必填');return;}
  try{
    const r=await api('/api/knowledge/paste',{method:'POST',body:{name:name||docId,text,type:'paste',docId,createdBy:USER?USER.id:''}});
    window._pasteDocId=null;closeModal();
    toast(r.appended?`已追加 ${r.chunkCount} 条切片，共 ${r.totalChunks} 条`:`已切片 ${r.chunkCount} 条`);
    renderAdminKnowledge();
  }catch(e){toast(e.message);}
}
async function handleKnowledgeFile(input,forceOcr){
  const file=input.files&&input.files[0];if(!file)return;
  const ext=(file.name.split('.').pop()||'').toLowerCase();
  input.value='';
  if(forceOcr){
    if(ext!=='pdf'){toast('OCR 仅支持 PDF 文件');return;}
    return startOCRUpload(file);
  }
  if(!['txt','md','csv','pdf'].includes(ext)){toast('仅支持 TXT / MD / CSV / PDF');return;}
  if(ext==='pdf'){
    // 已登记数据源走原文归集（秒级）；未登记的真实扫描件引导走 OCR 通道
    try{
      const r=await api('/api/knowledge/pdf',{method:'POST',body:{name:file.name,createdBy:USER?USER.id:''}});
      toast(r.already?`「${r.name}」已在知识库（${r.chunkCount} 条切片）`:`已归集「${r.name}」${r.chunkCount} 条切片`);
      renderAdminKnowledge();
    }catch(e){toast('该 PDF 未登记为数据源，请用左侧「扫描版 PDF」通道做 OCR 识别');}
    return;
  }
  try{
    const text=await file.text();
    if(!text.trim()){toast('文件为空');return;}
    const r=await api('/api/knowledge/upload',{method:'POST',body:{name:file.name,text,type:ext,createdBy:USER?USER.id:''}});
    toast(`已上传并切片 ${r.chunkCount} 条`);renderAdminKnowledge();
  }catch(e){toast(e.message);}
}
/* ===== OCR 异步任务：醒目进度面板 + 可最小化浮动胶囊 ===== */
let OCR_CURRENT=null,OCR_TIMER=null;
async function startOCRUpload(file){
  toast('已提交 OCR 任务，正在准备…');
  let base64;
  try{base64=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]||'');fr.onerror=rej;fr.readAsDataURL(file);});}
  catch(e){toast('读取文件失败');return;}
  try{
    const r=await api('/api/knowledge/ocr-upload',{method:'POST',body:{name:file.name,base64,createdBy:USER?USER.id:''}});
    OCR_CURRENT={taskId:r.taskId,name:r.name,minimized:false,status:'preparing'};
    showOCRPanel();
    pollOCRProgress();
  }catch(e){toast('提交 OCR 失败：'+e.message);}
}
function showOCRPanel(){
  if(!OCR_CURRENT)return;
  const t=OCR_CURRENT;
  const paused=t.status==='paused';
  const steps=[['preparing','准备文件'],['recognizing','逐页 OCR 识别'],['saving','生成切片入库'],['done','完成']];
  const cur=t.status==='done'?3:(t.status==='recognizing'||paused)?1:t.status==='saving'?2:0;
  const stepHTML=steps.map(([k,label],i)=>`<div class="ocr-step ${i<cur?'done':(i===cur&&!paused)?'active':i===cur&&paused?'paused':''}"><span class="os-num">${i<cur?'✓':i+1}</span><span>${label}</span></div>`).join('');
  const pct=t.total?Math.round((t.page||0)/t.total*100):(t.status==='done'?100:0);
  const running=t.status==='preparing'||t.status==='recognizing'||t.status==='saving'||paused;
  const sub=t.status==='done'?'识别完成':t.status==='error'?'识别失败':t.status==='cancelled'?'已取消':paused?'已暂停':'正在识别，可暂停或取消';
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>◉ OCR 识别进度</b>${t.minimized?'':'<span class="x" onclick="minimizeOCR()">−</span>'}</div>
    <div class="modal-bd ocr-panel">
      <div class="ocr-file"><span class="ocr-file-ic${paused?' paused':''}">▤</span><div><b>${esc(t.name)}</b><span>${sub}</span></div></div>
      <div class="ocr-steps">${stepHTML}</div>
      ${t.status!=='error'&&t.status!=='cancelled'?`<div class="ocr-bar${paused?' paused':''}"><i style="width:${pct}%"></i></div>
      <div class="ocr-stats"><span>${t.total?`已识别 <b>${t.page}</b> / ${t.total} 页`:'正在解析 PDF 页面结构…'}</span><span>${pct}%</span></div>
      <div class="ocr-progress-note">${paused?'<span class="ocr-pause-ic">❚❚</span>已暂停识别，可随时继续或取消':`<span class="ocr-spinner"></span>${t.status==='preparing'?'正在准备文件…':t.status==='done'?'正在整理切片…':'逐页渲染并识别中文，页数越多耗时越长'}`}</div>`:''}
      ${t.status==='error'?`<div class="ocr-error">${esc(t.error||'识别失败')}<br><span>可返回重新上传，或改用粘贴文本方式</span></div>`:''}
      ${t.status==='cancelled'?`<div class="ocr-error" style="background:#f1f5f9;border-color:#e2e8f0;color:#475569">已取消本次识别，未写入任何内容。<br><span>可重新选择文件上传。</span></div>`:''}
      ${t.status==='done'?`<div class="ocr-result"><b>✓ 已完成</b><span>识别 ${t.result.pages} 页 · 生成 ${t.result.chunkCount} 条切片 · ${t.result.chars.toLocaleString()} 字</span></div>`:''}
    </div>
    <div class="modal-ft">${t.status==='done'?'<button class="btn btn-primary" onclick="closeOCRPanel()">完成</button>'
      :t.status==='error'||t.status==='cancelled'?'<button class="btn" onclick="closeOCRPanel()">关闭</button>'
      :`<button class="btn" onclick="minimizeOCR()">最小化</button><button class="btn" onclick="doOCRCancel()" style="color:#b91c1c;border-color:#fecaca">取消</button>${paused?'<button class="btn btn-primary" onclick="doOCRResume()">继续识别</button>':'<button class="btn btn-primary" onclick="doOCRPause()">暂停</button>'}`}</div>`;
  $('#modal').classList.remove('hidden');
}
async function doOCRPause(){
  if(!OCR_CURRENT)return;
  try{
    const r=await api('/api/knowledge/ocr-control',{method:'POST',body:{taskId:OCR_CURRENT.taskId,action:'pause'}});
    OCR_CURRENT.status=r.status;
    clearTimeout(OCR_TIMER);
    showOCRPanel();
    toast('已暂停 OCR 识别');
  }catch(e){toast(e.message);}
}
async function doOCRResume(){
  if(!OCR_CURRENT)return;
  try{
    const r=await api('/api/knowledge/ocr-control',{method:'POST',body:{taskId:OCR_CURRENT.taskId,action:'resume'}});
    OCR_CURRENT.status=r.status;
    showOCRPanel();
    toast('已继续识别');
    pollOCRProgress();
  }catch(e){toast(e.message);}
}
async function doOCRCancel(){
  if(!OCR_CURRENT)return;
  if(!confirm('确定取消本次 OCR 识别吗？已识别的进度不会保存。'))return;
  const taskId=OCR_CURRENT.taskId;
  clearTimeout(OCR_TIMER);
  try{await api('/api/knowledge/ocr-control',{method:'POST',body:{taskId,action:'cancel'}});}catch(e){}
  OCR_CURRENT.status='cancelled';
  const old=document.getElementById('ocrFloat');if(old)old.remove();
  showOCRPanel();
}
async function pollOCRProgress(){
  if(!OCR_CURRENT||OCR_CURRENT.minimized)return;
  const taskId=OCR_CURRENT.taskId;
  try{
    const p=await api('/api/knowledge/ocr-progress?taskId='+encodeURIComponent(taskId));
    if(!OCR_CURRENT||OCR_CURRENT.taskId!==taskId)return;
    OCR_CURRENT.status=p.status;OCR_CURRENT.page=p.page;OCR_CURRENT.total=p.total;OCR_CURRENT.chars=p.chars;OCR_CURRENT.result=p.result;OCR_CURRENT.error=p.error;
    showOCRPanel();
    if(p.status==='done'){
      toast(`「${p.name}」识别完成：${p.result.pages} 页，${p.result.chunkCount} 条切片`);
      renderAdminKnowledge();
      return;
    }
    if(p.status==='error'||p.status==='cancelled'||p.status==='paused')return;
  }catch(e){/* 任务过期等，停止轮询 */}
  OCR_TIMER=setTimeout(pollOCRProgress,700);
}
function minimizeOCR(){
  if(!OCR_CURRENT)return;
  OCR_CURRENT.minimized=true;
  closeModal();
  clearTimeout(OCR_TIMER);
  renderOCRFloat();
  if(OCR_CURRENT.status==='preparing'||OCR_CURRENT.status==='recognizing'||OCR_CURRENT.status==='saving')OCR_TIMER=setTimeout(pollOCRProgress,1200);
}
function renderOCRFloat(){
  if(!OCR_CURRENT||!OCR_CURRENT.minimized)return;
  const old=document.getElementById('ocrFloat');if(old)old.remove();
  const t=OCR_CURRENT,pct=t.total?Math.round((t.page||0)/t.total*100):0;
  const d=document.createElement('div');d.id='ocrFloat';d.className='ocr-float'+(t.status==='done'?' ok':'');
  d.innerHTML=`<span class="of-spin"></span><div><b>${esc(t.name)}</b><span>${t.status==='done'?'识别完成':t.total?`已识别 ${t.page}/${t.total} 页 · ${pct}%`:'准备中…'}</span></div><button onclick="showOCRPanel();OCR_CURRENT.minimized=false;pollOCRProgress()">展开</button>`;
  document.body.appendChild(d);
}
function closeOCRPanel(){
  clearTimeout(OCR_TIMER);
  const old=document.getElementById('ocrFloat');if(old)old.remove();
  OCR_CURRENT=null;closeModal();
}
async function viewKnowledgeChunks(id){
  const chunks=await api(`/api/knowledge/${id}/chunks`);
  const doc=(KNOWLEDGE_DOCS||[]).find(d=>d.id===id);
  const canAppend=!!(doc&&doc.type==='paste');
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>知识切片${doc?' · '+esc(doc.name):''}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice" style="margin-bottom:10px">共 ${chunks.length} 个切片，AI 出题/问答将按语义检索这些片段。${canAppend?'手动粘贴的文档可继续追加文字，自动切成新片段。':''}</div>
      ${chunks.map(c=>`<div class="kn-chunk"><span class="kn-chunk-n">#${c.idx}</span><div>${esc(c.text)}</div></div>`).join('')}
    </div><div class="modal-ft">${canAppend?`<button class="btn btn-primary" onclick="openPasteKnowledge('${id}','${esc(doc.name).replace(/'/g,"\\'")}')">＋ 继续粘贴文本</button>`:''}<button class="btn" onclick="closeModal()">关闭</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function delKnowledge(id,name){
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>删除知识文档</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice del-warn">确定删除「<b>${esc(name)}</b>」吗？<div style="margin-top:6px">其全部切片会一并移除，AI 将不再使用该文档出题。</div></div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-danger" onclick="doDelKnowledge('${id}')">确认删除</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function doDelKnowledge(id){try{await api('/api/knowledge/'+id,{method:'DELETE'});closeModal();toast('已删除');renderAdminKnowledge();}catch(e){toast(e.message);}}
// 下载 CSV 模板（带 UTF-8 BOM，Excel 打开中文不乱码；含2行示例）
function downloadImportTemplate(){
  const head=IMPORT_HEADER;
  const rows=[
    head,
    ['IPD 的英文全称是什么？','单选','Integrated Product Development;产品整合开发;IPMS 营销管理','IPD','IPD 全称 Integrated Product Development（集成产品开发）；IPMS 是营销管理体系、其余项为干扰项，故答案是 IPD。','术语与总览','',''],
    ['TR 是技术评审','判断','正确;错误','正确','TR 即 Technical Review 技术评审，是 IPD 流程各阶段的关键决策关卡，故判「正确」。','流程与阶段门禁','','']
  ];
  const csv='\uFEFF'+rows.map(r=>r.map(c=>{
    const s=String(c==null?'':c);
    return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
  }).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='IPD题库导入模板.csv';document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},200);
  toast('模板已下载，填好后点「上传填好的文件」');
}
// 下载题库：导出当前筛选结果，列序与导入模板一致，可直接重新导入
async function downloadQuestions(){
  const params=new URLSearchParams({page:'1',size:'20000',full:'1'});
  if(state.typeFilter)params.set('type',state.typeFilter);
  if(state.chapterFilter)params.set('chapter',state.chapterFilter);
  if(state.authorFilter)params.set('author',state.authorFilter);
  if(state.kw)params.set('keyword',state.kw);
  try{
    const d=await api('/api/questions?'+params);
    const items=d.items||[];
    if(!items.length){toast('当前筛选没有题目可下载');return;}
    const TYPE_CN={single:'单选',multiple:'多选',judge:'判断',fill:'填空'};
    const head=IMPORT_HEADER;
    const escCsv=c=>{const s=String(c==null?'':c);return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
    const rows=[head].concat(items.map(q=>[
      q.question||'', TYPE_CN[q.type]||q.typeName||q.type,
      (q.options||[]).join(';'), q.answer||'', q.explanation||'',
      q.chapter||'', q.sourcePage||'', q.author||''
    ]));
    const csv='\uFEFF'+rows.map(r=>r.map(escCsv).join(',')).join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
    a.download=`IPD题库_${items.length}题_${stamp}.csv`;
    document.body.appendChild(a);a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},200);
    toast(`已下载 ${items.length} 题（当前筛选结果）`);
  }catch(e){toast('下载失败：'+e.message);}
}
// CSV 文本解析（支持引号包裹、引号内逗号/换行），返回二维数组
function parseCSVText(txt){
  txt=String(txt||'').replace(/^\uFEFF/,'');
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<txt.length;i++){
    const c=txt[i];
    if(quoted){
      if(c==='"'){if(txt[i+1]==='"'){field+='"';i++;}else quoted=false;}
      else field+=c;
    }else{
      if(c==='"')quoted=true;
      else if(c===','){row.push(field.trim());field='';}
      else if(c==='\n'){row.push(field.trim());field='';if(row.some(x=>x))rows.push(row);row=[];}
      else if(c!=='\r')field+=c;
    }
  }
  if(field!==''||row.length){row.push(field.trim());if(row.some(x=>x))rows.push(row);}
  return rows;
}
// 上传文件：读 CSV → 按模板固定列顺序读取（第1列题干…第8列出题人），无需字段映射
async function handleImportFile(input){
  const file=input.files&&input.files[0];if(!file)return;
  try{
    const text=await file.text();
    const rows=parseCSVText(text);
    if(!rows.length){toast('文件为空或格式无法识别');return;}
    IMPORT_STATE.rawRows=rows;
    parseImport();
    toast(`已读取 ${file.name}，解析 ${rows.length} 行`);
  }catch(e){toast('读取文件失败：'+e.message);}
  input.value='';
}
function parseImport(){
  const rows=IMPORT_STATE.rawRows||[];
  if(!rows.length){toast('请先上传填好的 CSV 文件');return;}
  // 首行若为模板表头（含"题干/题型"等），跳过；否则视为数据行
  const headRow=rows[0]||[];
  const isHeader=headRow.some(h=>/题干|题目题型|题型|^题干$|question/i.test(String(h).trim()));
  IMPORT_STATE.rows=isHeader?rows.slice(1):rows;
  previewImport();
}
const TYPE_ALIAS={'单选':'single','单选题':'single','single':'single','多选':'multiple','多选题':'multiple','multiple':'multiple','判断':'judge','判断题':'judge','judge':'judge','填空':'fill','填空题':'fill','fill':'fill'};
function buildImportItems(){
  const defaultAuthor=(USER&&USER.name)?USER.name:'系统导入';
  const items=[];
  // 严格按模板列序：get(0)=题干 1=题型 2=选项 3=答案 4=解析 5=章节 6=出处页码 7=出题人
  for(let r=0;r<IMPORT_STATE.rows.length;r++){
    const row=IMPORT_STATE.rows[r]||[];
    const get=i=>String(row[i]||'').trim();
    const question=get(0);if(!question)continue;
    const type=TYPE_ALIAS[get(1)]||'single';
    const opts=get(2);
    const options=opts?opts.split(/[;；\n]/).map(s=>s.trim()).filter(Boolean):[];
    const pageRaw=get(6);
    const page=pageRaw?parseInt(pageRaw,10):null;
    items.push({type,typeName:TYPE_NAME[type]||type,question,options,
      answer:get(3),explanation:get(4),chapter:get(5)||'综合',
      sourcePage:Number.isFinite(page)?page:null,author:get(7)||defaultAuthor});
  }
  return{items,err:''};
}
function previewImport(){
  const box=$('#impPreview');if(!box)return;
  const {items,err}=buildImportItems();IMPORT_STATE.parsed=items;
  if(err){box.innerHTML=`<div class="notice" style="margin-top:12px;color:#b91c1c">${err}</div>`;return;}
  if(!items.length){box.innerHTML=`<div class="empty" style="margin-top:12px">没有解析到题目，请确认第 1 列是题干、且严格按模板列顺序填写</div>`;return;}
  // 本地预估重复数（与题干归一化比对，含批次内）
  const norm=s=>String(s||'').replace(/[\s\u3000]+/g,'').toLowerCase();
  const local=new Set(items.map(x=>norm(x.question)));
  const dupIn=items.length-local.size;
  let h=`<div style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px">
    <div style="font-size:12px;font-weight:800;margin-bottom:8px">解析预览：共 ${items.length} 道${dupIn?`（其中本批次内重复 ${dupIn} 道，导入时自动去重）`:''}</div>
    <div class="imp-preview-list">`;
  items.slice(0,6).forEach((q,i)=>{
    h+=`<div class="imp-pv"><span class="imp-pv-n">${i+1}</span><div><b>${esc(q.question)}</b><em>${q.typeName} · ${q.chapter} · ${q.author}</em></div></div>`;
  });
  if(items.length>6)h+=`<div style="font-size:11px;color:var(--ink3);padding:6px">…还有 ${items.length-6} 道</div>`;
  h+=`</div></div>`;
  box.innerHTML=h;
  const btn=$('#impDoBtn');if(btn){btn.style.display='';btn.textContent=`确认导入 ${items.length} 道`;}
}
async function doImport(){
  const {items,err}=buildImportItems();
  if(err||!items.length){toast(err||'没有可导入的题目');return;}
  const btn=$('#impDoBtn');if(btn){btn.disabled=true;btn.textContent='导入中…';}
  try{
    const r=await api('/api/questions/import',{method:'POST',body:{questions:items}});
    closeModal();
    toast(`导入完成：新增 ${r.added} 道${r.skipped?`，跳过重复 ${r.skipped} 道`:''}${r.errors?`，失败 ${r.errors} 条`:''}`);
    render();
  }catch(e){toast(e.message);if(btn){btn.disabled=false;btn.textContent=`确认导入 ${items.length} 道`;}}
}
// 题库单题删除：确认后调 DELETE 接口
function confirmDelQuestion(id,question){
  const q=String(question||'').slice(0,60);
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>删除题目 · ${esc(id)}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice del-warn">确定要删除这道题吗？<div style="margin-top:8px">「<b>${esc(q)}</b>」<div style="margin-top:6px">删除后会移入「回收站」，可随时恢复；已练过的记录不受影响。</div></div></div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-danger" onclick="doDelQuestion('${id}')">确认删除</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function doDelQuestion(id){
  try{await api('/api/questions/'+encodeURIComponent(id),{method:'DELETE'});closeModal();toast('已移入回收站：'+id);render();}
  catch(e){toast(e.message);}
}
/* ===== 回收站：列出所有被删题目（不限时间），支持恢复/彻底删除 ===== */
async function openTrash(){
  const d=await api('/api/trash');
  const items=d.items||[];
  const rows=items.map(q=>`<tr>
    <td style="font-size:10px;color:var(--ink3)">${esc(q.id)}</td>
    <td><span class="tag tag-type t-${q.type}">${esc(q.typeName||TYPE_NAME[q.type]||q.type)}</span></td>
    <td class="q-question" title="${esc(q.question)}">${esc(q.question)}</td>
    <td>${esc(q.chapter||'—')}</td>
    <td style="font-size:10px;color:var(--ink3)">${q.deletedAt?new Date(q.deletedAt).toLocaleString('zh-CN'):'—'}</td>
    <td><span class="q-ops"><button class="btn btn-xs" onclick="restoreQuestion('${esc(q.id)}')">恢复</button><button class="btn btn-xs btn-del" onclick="purgeQuestion('${esc(q.id)}','${esc(q.question).replace(/'/g,"\\'")}')">彻底删除</button></span></td>
  </tr>`).join('');
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>${TRASH_ICON}回收站 · 已删除题目</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice" style="margin-bottom:14px">这里保存所有被删除的题目（不限时间）。「恢复」放回题库原位置；「彻底删除」不可恢复。</div>
      ${items.length?`<table class="q-table"><thead><tr><th>ID</th><th>题型</th><th>题干</th><th>章节</th><th>删除时间</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table>`
        :'<div class="empty">回收站是空的</div>'}
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">关闭</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function restoreQuestion(id){
  try{const r=await api('/api/trash/restore',{method:'POST',body:{id,actorId:USER?USER.id:''}});toast('已恢复题目 '+id+(r.note?'（'+r.note+'）':''));await openTrash();render();}
  catch(e){toast(e.message);}
}
async function purgeQuestion(id,question){
  if(!confirm(`彻底删除「${String(question).slice(0,50)}」？此操作不可恢复。`))return;
  try{await api('/api/trash/'+encodeURIComponent(id),{method:'DELETE',body:{actorId:USER?USER.id:''}});toast('已彻底删除');await openTrash();}
  catch(e){toast(e.message);}
}
let AI_STATUS=null, AI_PREVIEW=[], AI_SOURCES=[], AI_GEN_PARAMS=null, AI_GEN_META={eng:'AI',warning:''};
function updateAgTotal(){
  const el=$('#agTotal');if(!el)return;
  const n=['single','multiple','judge','fill'].reduce((a,t)=>a+(Number($('#agN_'+t)?.value)||0),0);
  el.textContent=n;
}
async function openAIGen(){
  try{ [AI_STATUS,AI_SOURCES]=await Promise.all([api('/api/ai/status'),api('/api/sources')]); }
  catch(e){ AI_STATUS={mode:'offline',model:'—',hasKey:false}; AI_SOURCES=[]; }
  const isLLM=AI_STATUS.mode==='llm';
  const engineBadge=isLLM
    ? `<span style="display:inline-block;background:#d1fae5;color:#065f46;border-radius:12px;padding:3px 10px;font-size:11px;font-weight:700">● 真实大模型 · ${AI_STATUS.model}</span>`
    : `<span style="display:inline-block;background:#fef3c7;color:#92400e;border-radius:12px;padding:3px 10px;font-size:11px;font-weight:700">● 离线引擎（课件原文生成）</span>`;
  const srcCards=AI_SOURCES.length?AI_SOURCES.map((s,i)=>`<label class="ai-source-card ${i===0?'on':''}" onclick="setTimeout(()=>syncSourceCards(),0)">
      <input type="checkbox" class="aiSrc" value="${s.id}" checked>
      <span class="ais-ic">▤</span>
      <span class="ais-info"><b>${esc(s.name)}</b><em>${s.chunkCount||s.questionCount||0} 切片 · ${s.pages?s.pages+' 页':(s.type==='txt'?'文本':'知识文档')}</em></span>
      <span class="ais-check">✓</span>
    </label>`).join(''):'<div style="font-size:11px;color:var(--ink3)">暂无数据源</div>';
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>✦ AI 智能出题</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice"><b>当前引擎：</b>${engineBadge}<div style="margin-top:8px">${isLLM
        ? '已接入真实大模型，AI 依据所选数据源原文生成题目，返回后由管理员审核上架。'
        : '未配置大模型密钥，使用内置离线引擎（基于所选数据源原文事实生成，同样带出处）。配置 LLM_API_KEY 环境变量即可切换为真模型。'}</div></div>
      <div class="field" style="margin-top:14px"><label>选择数据源（AI 将基于所选文档生成题目）</label>
        <div class="ai-src-bar">
          <span class="ais-count" id="aiSrcCount">已选 ${AI_SOURCES.length} / ${AI_SOURCES.length} 个</span>
          ${AI_SOURCES.length?`<span class="ais-actions"><button type="button" onclick="toggleAllSources(true)">全选</button><button type="button" onclick="toggleAllSources(false)">清空</button></span>`:''}
        </div>
        <div class="ai-source-list">${srcCards}</div>
        <div style="font-size:10px;color:var(--ink3);margin-top:6px">后续新增 PPT/PDF 会在此列出；图片型文档需 OCR，暂不支持自动解析。多选数据源时，AI 综合所有选中文档出题。</div>
      </div>
      <div class="field" style="margin-top:12px"><label>题目归入章节</label><select id="agChap" onchange="toggleNewChapter('agChap','agChapNew',this.value)"><option value="__auto__">AI 自动识别（按内容分别归入对应章节）</option>${META.chapters.map(c=>`<option value="${esc(c)}">指定：${esc(c)}</option>`).join('')}<option value="__new__">＋ 新建章节（指定）</option></select><input id="agChapNew" placeholder="输入新章节名称" style="display:none;margin-top:6px;width:100%;border:1.5px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;font-family:inherit"></div>
      <div style="font-size:10px;color:var(--ink3);margin-top:5px;line-height:1.5">「AI 自动识别」：逐题依据原文所属章节分别归入；「指定」：本批全部归入同一章节。</div>
      <div class="field"><label>各题型生成数量 <span style="font-size:10px;color:var(--ink3);font-weight:400">（填 0 表示不生成该题型）</span></label>
        <div class="ag-counts">
          ${[['single','单选题'],['multiple','多选题'],['judge','判断题'],['fill','填空题']].map(([t,label])=>`<div class="ag-count"><span>${label}</span><input id="agN_${t}" type="number" value="5" min="0" max="20" oninput="updateAgTotal()"></div>`).join('')}
        </div>
        <div style="font-size:10px;color:var(--ink3);margin-top:6px">共生成 <b id="agTotal">5</b> 道；系统会自动排除题库里已有的题，保证都是新题。</div>
      </div>
      <div id="aiPreview"></div>
    </div><div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" id="aiGenBtn" onclick="doAIGen()">生成候选题</button></div>`;
  $('#modal').classList.remove('hidden');enhanceSelects($('#modalBox'));syncSourceCards();updateAgTotal();
}
function syncSourceCards(){
  const cards=$$('.ai-source-card');
  cards.forEach(c=>c.classList.toggle('on',!!c.querySelector('input:checked')));
  const cnt=$('#aiSrcCount');
  if(cnt)cnt.textContent=`已选 ${cards.filter(c=>c.querySelector('input:checked')).length} / ${cards.length} 个`;
}
function toggleAllSources(on){
  $$('.aiSrc').forEach(el=>{el.checked=on;});
  syncSourceCards();
}
/* AI候选题审核弹窗（独立弹窗：展示每题完整选项+答案，勾选后入库） */
function aiAnswerSet(a){
  if(Array.isArray(a))return new Set(a.map(String));
  return new Set(String(a==null?'':a).split(/[\/、,，]/).map(s=>s.trim()).filter(Boolean));
}
function showAIReviewModal(eng,warning){
  const items=AI_PREVIEW.map((q,i)=>{
    const ans=aiAnswerSet(q.answer);
    const opts=(q.options||[]).map((o,oi)=>{
      const L=String.fromCharCode(65+oi);
      const ok=ans.has(L)||ans.has(String(o).trim());
      return `<div class="ar-opt${ok?' right':''}"><span class="ar-l">${L}</span><span>${esc(o)}</span>${ok?'<span class="ar-ok">✓ 正确答案</span>':''}</div>`;
    }).join('');
    const ansTxt=Array.isArray(q.answer)?q.answer.join(' / '):String(q.answer||'');
    return `<div class="ar-card">
      <label class="ar-top"><input type="checkbox" class="aiPick" data-i="${i}" checked><b>${i+1}. ${esc(q.question)}</b></label>
      <div class="ar-meta"><span class="tag tag-type t-${q.type}">${TYPE_NAME[q.type]||q.type}</span><span>归入章节：<b>${esc(q.chapter||'综合与案例')}</b></span><span>出处：${q.sourcePage?esc(q.sourceDoc||'IPD考试.pdf')+' P'+q.sourcePage:'管理员录入 · 无原文出处'}</span></div>
      ${opts?`<div class="ar-opts">${opts}</div>`:''}
      <div class="ar-ans">正确答案：<b>${esc(ansTxt)}</b></div>
      <div class="ar-exp">解析：${esc(q.explanation||'—')}</div>
    </div>`;
  }).join('');
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>✓ 审核 AI 生成的候选题</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice" style="margin-bottom:14px"><b>请逐题审核：</b>核对选项、正确答案与出处，取消勾选可剔除不合适的题目；点击「确认入库」后才会加入题库。（${AI_PREVIEW.length} 道 · 引擎：${esc(eng)}）</div>
      ${warning?`<div style="font-size:11px;color:#b45309;background:#fffbeb;border-radius:8px;padding:9px 11px;margin-bottom:12px">${esc(warning)}</div>`:''}
      <div class="ar-list">${items}</div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn" onclick="aiRegen()" title="用相同条件重新生成一批候选题">↻ 换一换</button><button class="btn btn-primary" onclick="saveAIGen()">确认入库</button></div>`;
  $('#modal').scrollTop=0;
}
async function aiRegen(){
  if(!AI_GEN_PARAMS){toast('缺少生成条件，请重新出题');return;}
  const btn=[...document.querySelectorAll('#modalBox .modal-ft button')].find(b=>b.textContent.includes('换一换'));
  if(btn){btn.disabled=true;btn.textContent='换题中…';}
  try{
    const r=await api('/api/ai/generate',{method:'POST',body:AI_GEN_PARAMS});
    AI_PREVIEW=r.items||[];
    AI_GEN_META={eng:r.engine==='offline'?'离线引擎':(r.engine||'AI'),warning:r.warning||''};
    if(!AI_PREVIEW.length){toast('本批未生成题目，请再试一次');return;}
    showAIReviewModal(AI_GEN_META.eng,AI_GEN_META.warning);
    toast('已换一批候选题');
  }catch(e){toast('换题失败：'+e.message);}
  finally{ if(btn){btn.disabled=false;btn.textContent='↻ 换一换';} }
}
async function doAIGen(){
  let chap=$('#agChap').value||'__auto__';
  if(chap==='__new__')chap=($('#agChapNew').value||'').trim();
  if(chap==='__new__'||!chap){toast('请填写新章节名称');return;}
  const counts={single:Number($('#agN_single').value)||0,multiple:Number($('#agN_multiple').value)||0,judge:Number($('#agN_judge').value)||0,fill:Number($('#agN_fill').value)||0};
  const num=Math.min(20,Math.max(1,Object.values(counts).reduce((a,b)=>a+b,0)));
  if(!num){toast('请至少填写一个题型的生成数量');return;}
  const sourceIds=[...document.querySelectorAll('.aiSrc:checked')].map(x=>x.value);
  if(!sourceIds.length){toast('请至少选择一个数据源');return;}
  const btn=$('#aiGenBtn'); if(btn){btn.disabled=true;btn.textContent='生成中…';}
  AI_GEN_PARAMS={chapter:chap,counts,num,sourceIds};
  try{
    const r=await api('/api/ai/generate',{method:'POST',body:AI_GEN_PARAMS});
    AI_PREVIEW=r.items||[];
    const eng=r.engine==='offline'?'离线引擎':(r.engine||'AI');
    AI_GEN_META={eng,warning:r.warning||''};
    if(!AI_PREVIEW.length){toast('未生成题目，请重试或换数据源');return;}
    showAIReviewModal(eng,r.warning||'');
  }catch(e){toast('生成失败：'+e.message);}
  finally{ if(btn){btn.disabled=false;btn.textContent='生成候选题';} }
}
async function saveAIGen(){
  const picks=[...document.querySelectorAll('.aiPick:checked')].map(el=>AI_PREVIEW[+el.dataset.i]);
  if(!picks.length){toast('请至少勾选一道题');return;}
  let n=0;
  for(const q of picks){
    const body={type:q.type,typeName:TYPE_NAME[q.type],question:q.question,options:q.options||[],
      answer:q.answer,explanation:q.explanation,sourcePage:q.sourcePage||1,
      sourceDoc:q.sourceDoc||'IPD考试.pdf',
      sourceQuote:q.sourceQuote||q.explanation,chapter:q.chapter||'综合与案例',
      difficulty:'中',tags:[TYPE_NAME[q.type],q.chapter||'综合与案例'],enabled:true,
      _ai:true,_engine:q._engine||'offline'};
    try{await api('/api/questions',{method:'POST',body});n++;}catch(e){}
  }
  closeModal();toast('已审核入库 '+n+' 道候选题');render();
}

/* ===== 管理端：考试发布 ===== */
let EXAM_ALL=[], EXAM_DEPTS=[], EXAM_FILTER={kw:'',status:'',dept:'',qty:''};
function examQty(e){return Object.values(e.counts||{}).reduce((a,b)=>a+b,0);}
function examRowsHTML(list){
  if(!list.length)return '<tr><td colspan="9" style="text-align:center;color:var(--ink3);padding:28px">没有符合条件的考试，试试调整筛选</td></tr>';
  const fmtT=v=>v?new Date(v).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).replace(/\//g,'-'):'不限';
  return list.map(e=>`<tr>
    <td>${esc(e.title)}</td><td>${esc(e.dept)}</td><td>${examQty(e)}</td><td>${e.duration} 分钟</td>
    <td style="white-space:nowrap">${fmtT(e.startAt)}</td>
    <td style="white-space:nowrap">${fmtT(e.endAt)}</td>
    <td>${esc(e.createdByName||'—')}</td>
    <td><span class="tag ${e.status==='published'?'g':'a'}">${e.status==='published'?'已发布':'草稿'}</span></td>
    <td><span class="q-ops"><button class="btn btn-xs" onclick="openExamDetail('${e.id}')">详情</button>${e.status!=='published'?`<button class="btn btn-xs btn-edit" onclick="openEditExam('${e.id}')">编辑</button><button class="btn btn-xs btn-publish" onclick="publishExam('${e.id}')">发布</button>`:''}<button class="btn btn-xs btn-del" onclick="confirmDelExam('${e.id}','${esc(e.title).replace(/'/g,"\\'")}')">删除</button></span></td>
  </tr>`).join('');
}
function confirmDelExam(id,title){
  const t=String(title||'').slice(0,60);
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>删除考试 · ${esc(id)}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice del-warn">确定要删除这场考试吗？<div style="margin-top:8px">「<b>${esc(t)}</b>」<div style="margin-top:6px">删除后员工将无法再看到该考试，已产生的考试记录不受影响。</div></div></div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-danger" onclick="doDelExam('${id}')">确认删除</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function doDelExam(id){
  try{await api('/api/exams/'+encodeURIComponent(id),{method:'DELETE'});closeModal();toast('已删除考试 '+id);render();}
  catch(e){toast(e.message);}
}
function applyExamFilter(){
  const box=$('#examTbody');if(!box)return;
  const f=EXAM_FILTER;
  const list=EXAM_ALL.filter(e=>{
    if(f.kw&&!String(e.title||'').toLowerCase().includes(f.kw.toLowerCase()))return false;
    if(f.status&&String(e.status||'')!==f.status)return false;
    if(f.dept&&String(e.dept||'')!==f.dept)return false;
    if(f.qty&&String(examQty(e))!==f.qty)return false;
    return true;
  });
  const total=list.length,pages=Math.max(1,Math.ceil(total/state.examSize));
  state.examPage=Math.min(Math.max(1,state.examPage),pages);
  const pageList=list.slice((state.examPage-1)*state.examSize,state.examPage*state.examSize);
  box.innerHTML=examRowsHTML(pageList);
  let pager=$('#examPager');
  if(pager)pager.innerHTML=total?paginationHTML(total,state.examPage,state.examSize,'examGoPage','examSetSize'):'';
  const pill=$('#examPill');if(pill)pill.innerHTML=`<b>${total}</b> 场`;
}
function examGoPage(p){state.examPage=p;applyExamFilter();}
function examSetSize(v){state.examSize=Number(v)||20;state.examPage=1;applyExamFilter();}
function onExamKw(v){EXAM_FILTER.kw=v;state.examPage=1;applyExamFilter();}
function resetExamFilter(){
  EXAM_FILTER={kw:'',status:'',dept:'',qty:''};
  ['examStatus','examDept','examQty'].forEach(id=>{
    const el=$('#'+id);if(!el)return;el.value='';
    const w=el.previousElementSibling;
    if(w&&w.classList&&w.classList.contains('wsel')){
      const lb=w.querySelector('.wsel-btn span');if(lb&&el.options[0])lb.textContent=el.options[0].textContent;
      w.querySelectorAll('.wsel-opt').forEach((o,i)=>o.classList.toggle('on',i===0));
    }
  });
  const kw=$('#examKw');if(kw)kw.value='';
  state.examPage=1;applyExamFilter();
}
function examQuery(){state.examPage=1;applyExamFilter();toast('已按当前条件查询');}
async function renderAdminExams(){
  const [list,users]=await Promise.all([api('/api/exams'),api('/api/users')]);
  EXAM_ALL=list;
  EXAM_DEPTS=[...new Set(users.map(u=>u.dept).filter(Boolean))].sort();
  const depts=EXAM_DEPTS;
  const qtys=[...new Set(list.map(examQty))].sort((a,b)=>a-b);
  $('#main').innerHTML=`<div class="panel-hd"><div class="hd-l"><h2>考试发布</h2><span class="hd-pill" id="examPill"><b>${list.length}</b> 场</span></div><button class="btn btn-primary" onclick="openAddExam()">＋ 新建考试</button></div>
    <div class="panel">
      <div class="exam-filter" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center">
        <input id="examKw" placeholder="搜索考试名称" value="${esc(EXAM_FILTER.kw)}" style="border:1.5px solid var(--line);border-radius:8px;padding:9px 12px;font-size:12px;width:190px;outline:none" oninput="onExamKw(this.value)">
        <select id="examStatus" onchange="EXAM_FILTER.status=this.value;state.examPage=1;applyExamFilter()"><option value="">全部状态</option><option value="published"${EXAM_FILTER.status==='published'?' selected':''}>已发布</option><option value="draft"${EXAM_FILTER.status==='draft'?' selected':''}>草稿</option></select>
        <select id="examDept" onchange="EXAM_FILTER.dept=this.value;state.examPage=1;applyExamFilter()"><option value="">不限范围（全部）</option>${depts.map(d=>`<option value="${esc(d)}"${EXAM_FILTER.dept===d?' selected':''}>${esc(d)}</option>`).join('')}</select>
        <select id="examQty" onchange="EXAM_FILTER.qty=this.value;state.examPage=1;applyExamFilter()"><option value="">全部题量</option>${qtys.map(q=>`<option value="${q}"${EXAM_FILTER.qty===String(q)?' selected':''}>${q} 题</option>`).join('')}</select>
        <div class="ff-actions"><button class="btn ff-reset" onclick="resetExamFilter()">重置</button><button class="btn btn-primary ff-query" onclick="examQuery()">查询</button></div>
      </div>
      <table class="exam-table"><thead><tr><th>考试名称</th><th>范围</th><th>题量</th><th>时长</th><th>开始时间</th><th>结束时间</th><th>创建人</th><th>状态</th><th>操作</th></tr></thead><tbody id="examTbody">
      ${examRowsHTML(list)}
      </tbody></table><div id="examPager"></div></div>`;
  applyExamFilter();
}
const EX_TYPES=['single','multiple','judge','fill'];
function exScore(t){
  const el=$('#exScore_'+t);return el?Math.max(1,Math.min(100,Number(el.value)||1)):2;
}
function exScores(){const s={};EX_TYPES.forEach(t=>s[t]=exScore(t));return s;}
function exQuotaSum(){
  const g=t=>{const el=$('#ex_'+t);return el?Math.max(0,Number(el.value)||0):0;};
  const vals={};EX_TYPES.forEach(t=>vals[t]=g(t));
  const n=EX_TYPES.reduce((a,t)=>a+vals[t],0);
  const maxN=Math.max(1,...EX_TYPES.map(t=>vals[t]));
  const full=EX_TYPES.reduce((a,t)=>a+vals[t]*exScore(t),0);
  const s=$('#exQSum'),f=$('#exQFull');
  if(s)s.textContent=n;if(f)f.textContent=full;
  // 实时更新占比条：条宽按最多题型归一，文字显示占总量百分比
  EX_TYPES.forEach(t=>{
    const bar=$('#exBar_'+t),pct=$('#exPct_'+t);
    if(bar)bar.style.width=Math.round(vals[t]/maxN*100)+'%';
    if(pct)pct.textContent=(n?Math.round(vals[t]/n*100):0)+'%';
  });
}
/* 题型数量 +/- 调整 */
function exQuotaStep(t,delta){
  const el=$('#ex_'+t);if(!el)return;
  const v=Math.max(0,Math.min(200,(Number(el.value)||0)+delta));
  el.value=v;exQuotaSum();
}
/* 某题型分值 +/- 调整 */
function exScoreStep(t,delta){
  const el=$('#exScore_'+t);if(!el)return;
  el.value=Math.max(1,Math.min(100,(Number(el.value)||1)+delta));exQuotaSum();
}
/* datetime-local <-> ISO（本地时区，无 Z） */
function isoToLocalInput(v){
  if(!v)return '';
  const d=new Date(v),p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes());
}
function openExamForm(ex){
  const isEdit=!!ex;
  const c=ex&&ex.counts||{},def={single:10,multiple:20,judge:10,fill:10};
  const initScore=t=>ex&&ex.scores&&Number(ex.scores[t])>0?ex.scores[t]:(ex&&Number(ex.perScore)>0?ex.perScore:2);
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>${isEdit?'编辑考试':'新建考试'}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="field"><label>考试名称</label><input id="exTitle" placeholder="如：IPD3.0 首季度认证考试" value="${esc(ex?ex.title:'')}"></div>
      <div class="grid2"><div class="field"><label>可见范围</label><select id="exDept"><option>全部</option>${EXAM_DEPTS.map(d=>`<option${ex&&ex.dept===d?' selected':''}>${esc(d)}</option>`).join('')}</select></div>
      <div class="field"><label>时长（分钟）</label><input id="exDur" type="number" value="${ex?ex.duration:30}"></div></div>
      <div class="field"><label>开放时间（留空表示不限）</label>
        <div class="ex-time-row">
          <div><span>开始时间</span><input id="exStart" type="datetime-local" value="${isoToLocalInput(ex&&ex.startAt)}"></div>
          <em>至</em>
          <div><span>结束时间</span><input id="exEnd" type="datetime-local" value="${isoToLocalInput(ex&&ex.endAt)}"></div>
        </div>
        <div class="ex-time-tip">未到开始时间或超过结束时间，员工将无法参加考试</div>
      </div>
      <div class="field"><label>题型配额 · 各题型单独设置题数与分值</label>
        <div class="ex-quota-viz">
          <div class="eqv eqv-head"><span class="eqh-nm">题型</span><span class="eqh-bar">占比</span><span class="eqh-score">每题分值</span><span class="eqh-qty">题数</span></div>
          ${[['single','单选题'],['multiple','多选题'],['judge','判断题'],['fill','填空题']].map(([t,nm])=>`<div class="eqv eqv-${t}">
            <span class="eqv-ic">${TYPE_ART[t]}</span>
            <span class="eqv-nm">${nm}</span>
            <div class="eqv-bar"><i id="exBar_${t}"></i></div>
            <span class="eqv-pct" id="exPct_${t}">0%</span>
            <span class="eqv-score" title="该题型每题分值"><input id="exScore_${t}" type="number" min="1" max="100" value="${initScore(t)}" oninput="exQuotaSum()"><em>分</em></span>
            <span class="eqv-step"><button type="button" onclick="exQuotaStep('${t}',-1)">−</button><input id="ex_${t}" type="number" min="0" max="200" value="${ex?(c[t]||0):def[t]}" oninput="exQuotaSum()"><button type="button" onclick="exQuotaStep('${t}',1)">＋</button></span>
          </div>`).join('')}
          <div class="eqv-sum"><span>合计 <b id="exQSum">0</b> 题</span><em>满分 <b id="exQFull">0</b> 分</em></div>
        </div>
      </div>
    </div><div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="saveExam()">${isEdit?'保存修改':'保存为草稿'}</button></div>`;
  $('#modal').classList.remove('hidden');enhanceSelects($('#modalBox'));exQuotaSum();
}
function openAddExam(){window._editingExamId=null;openExamForm(null);}
async function openEditExam(id){
  const list=await api('/api/exams');
  const ex=list.find(x=>x.id===id);
  if(!ex){toast('考试不存在');return;}
  if(ex.status==='published'){toast('已发布的考试不能编辑');return;}
  openExamForm(ex);window._editingExamId=id;
}
async function saveExam(){
  const counts={single:Number($('#ex_single').value)||0,multiple:Number($('#ex_multiple').value)||0,judge:Number($('#ex_judge').value)||0,fill:Number($('#ex_fill').value)||0};
  const scores=exScores();
  const fullScore=EX_TYPES.reduce((a,t)=>a+counts[t]*scores[t],0);
  const body={title:$('#exTitle').value.trim(),dept:$('#exDept').value,duration:Number($('#exDur').value)||30,
    startAt:$('#exStart').value?new Date($('#exStart').value).toISOString():'',
    endAt:$('#exEnd').value?new Date($('#exEnd').value).toISOString():'',
    counts,scores,perScore:scores.single,fullScore,createdBy:USER?USER.id:'admin'};
  if(!body.title){toast('请填考试名称');return;}
  const editing=window._editingExamId;
  if(editing){
    await api('/api/exams/'+encodeURIComponent(editing),{method:'PUT',body});
    window._editingExamId=null;closeModal();toast('已保存修改');
  }else{
    await api('/api/exams',{method:'POST',body});closeModal();toast('已保存草稿');
  }
  render();
}
/* 考试详情：查看题型配额等，不提供编辑 */
async function openExamDetail(id){
  const list=await api('/api/exams');
  const ex=list.find(x=>x.id===id);
  if(!ex){toast('考试不存在');return;}
  const c=ex.counts||{};
  const NM={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题'};
  const TS=['single','multiple','judge','fill'];
  const dPer=ex.perScore||2;
  const dScores={};TS.forEach(t=>dScores[t]=ex.scores&&Number(ex.scores[t])>0?ex.scores[t]:dPer);
  const dSame=TS.every(t=>dScores[t]===dScores[TS[0]]);
  const total=TS.reduce((a,t)=>a+(c[t]||0),0);
  const maxN=Math.max(1,...TS.map(t=>c[t]||0));
  const pub=ex.status==='published';
  const ts=ex.timeState||'always';
  const timeTag=ts==='upcoming'?'<span class="ed-time-tag wait">未开始</span>':ts==='ended'?'<span class="ed-time-tag over">已结束</span>':ts==='ongoing'?'<span class="ed-time-tag open">进行中</span>':'<span class="ed-time-tag always">长期开放</span>';
  const timeRange=(ex.startAt||ex.endAt)?`${ex.startAt?new Date(ex.startAt).toLocaleString('zh-CN'):'不限'} 至 ${ex.endAt?new Date(ex.endAt).toLocaleString('zh-CN'):'不限'}`:'不限时间';
  const ic={
    book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/></svg>',
    users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a5 5 0 0 1 10 0v1M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5v1"/></svg>',
    clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/></svg>'
  };
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>考试详情</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd ed-wrap">
      <div class="ed-hero">
        <span class="ed-hero-glow"></span>
        <span class="ed-hero-ic">${ic.book}</span>
        <div class="ed-hero-main"><div class="ed-hero-tag">IPD 3.0 · 官方考试</div><b>${esc(ex.title)}</b>
          <div class="ed-hero-sub"><span class="ed-st ${pub?'ok':'draft'}">${pub?'已发布':'草稿'}</span>${timeTag}<span>面向 ${esc(ex.dept)}</span></div></div>
      </div>
      <div class="ed-stats">
        <div class="ed-stat"><span>总题量</span><b>${total}<small>题</small></b></div>
        <div class="ed-stat"><span>${dSame?'每题分值':'分值范围'}</span><b>${dSame?dScores[TS[0]]:(Math.min(...TS.map(t=>dScores[t]))+'–'+Math.max(...TS.map(t=>dScores[t])))}<small>分</small></b></div>
        <div class="ed-stat"><span>满分</span><b>${Number(ex.fullScore)>0?ex.fullScore:TS.reduce((a,t)=>a+(c[t]||0)*dScores[t],0)}<small>分</small></b></div>
        <div class="ed-stat"><span>考试时长</span><b>${ex.duration}<small>分钟</small></b></div>
      </div>
      <div class="ed-info-grid">
        <div class="ed-info"><span class="ed-info-ic">${ic.users}</span><div><span>可见范围</span><b>${esc(ex.dept)}</b></div></div>
        <div class="ed-info"><span class="ed-info-ic">${ic.clock}</span><div><span>开放时间</span><b>${timeRange}</b></div></div>
        <div class="ed-info"><span class="ed-info-ic">${ic.user}</span><div><span>创建人</span><b>${esc(ex.createdByName||'—')}</b></div></div>
        <div class="ed-info"><span class="ed-info-ic">${ic.clock}</span><div><span>更新于</span><b>${ex.updatedAt?new Date(ex.updatedAt).toLocaleString('zh-CN'):'—'}</b></div></div>
      </div>
      <div class="ed-sec-t">题型配额 <span>${dSame?'每题 '+dScores[TS[0]]+' 分':'各题型分值不同'} · 占比条按最多题型的比例绘制</span></div>
      <div class="ed-quotas">
        ${TS.map(t=>{const n=c[t]||0,pct=total?Math.round(n/total*100):0,w=Math.round(n/maxN*100);
          return `<div class="ed-quota ed-${t}">
            <span class="ed-q-ic">${TYPE_ART[t]}</span>
            <div class="ed-q-body"><div class="ed-q-h"><b>${NM[t]}</b><span>${n} 题 · ${dScores[t]} 分/题 · ${pct}%</span></div>
            <div class="ed-q-bar"><i style="width:${w}%"></i></div></div>
          </div>`;}).join('')}
      </div>
    </div><div class="modal-ft"><button class="btn" onclick="closeModal()">关闭</button></div>`;
  $('#modal').classList.remove('hidden');
}
async function publishExam(id){await api('/api/exams/'+id+'/publish',{method:'POST'});toast('考试已发布，员工可见');render();}

/* ===== 管理端：数据看板 ===== */
/* 考试概况：计数型格子图标（线性） */
const EX_ICONS={
  paper:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>`,
  users:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h3A4.5 4.5 0 0 1 15 18.5V20"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6M17.5 14a4.5 4.5 0 0 1 3.5 4.4V20"/></svg>`
};
/* KPI 环形进度：pct 0-100，color 主色，center 中心显示文本 */
function kpiRing(pct,color,center,size){
  const sz=size||48,p=Math.max(0,Math.min(100,Number(pct)||0)),R=20,C=2*Math.PI*R,off=C*(1-p/100);
  return `<span class="kpi-ring" style="--kc:${color};width:${sz}px;height:${sz}px"><svg viewBox="0 0 48 48" style="width:${sz}px;height:${sz}px">
    <circle class="kr-bg" cx="24" cy="24" r="${R}"/>
    <circle class="kr-fg" cx="24" cy="24" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
    </svg><em style="font-size:${sz>=56?13:11}px">${center}</em></span>`;
}
/* 数量点阵：n 个点按数量点亮（最多 max 个） */
function exDots(n,max){
  const m=max||8,k=Math.max(0,Math.min(m,Number(n)||0));
  return `<div class="ex-dots">${Array.from({length:m},(_,i)=>`<i class="${i<k?'on':''}"></i>`).join('')}</div>`;
}
let STATS_FILTER={range:'',dept:'',source:'',from:'',to:''};
function onStatRangeChange(v){
  STATS_FILTER.range=v;
  if(v!=='custom'){STATS_FILTER.from='';STATS_FILTER.to='';}
  renderAdminStats();
}
function onStatRangeInput(){
  const a=$('#statFrom'),b=$('#statTo');
  STATS_FILTER.from=a?a.value:'';STATS_FILTER.to=b?b.value:'';
  if(STATS_FILTER.range==='custom')renderAdminStats();
}
function resetStatFilter(){
  STATS_FILTER={range:'',dept:'',source:'',from:'',to:''};
  renderAdminStats();toast('已重置筛选');
}
async function renderAdminStats(){
  const qp=new URLSearchParams();
  if(STATS_FILTER.range)qp.set('range',STATS_FILTER.range);
  if(STATS_FILTER.dept)qp.set('dept',STATS_FILTER.dept);
  if(STATS_FILTER.source)qp.set('source',STATS_FILTER.source);
  if(STATS_FILTER.from)qp.set('from',STATS_FILTER.from);
  if(STATS_FILTER.to)qp.set('to',STATS_FILTER.to);
  const s=await api('/api/stats'+(qp.toString()?'?'+qp.toString():''));
  const dashStats=[
    {label:'题库题量',val:s.totalQuestions,ic:ICON3D.book,c:'#4f46e5',c2:'#8b9dff',tint:'#e6ebff'},
    {label:'学员数',val:s.totalUsers,ic:ICON3D.cube,c:'#059669',c2:'#5fe0b0',tint:'#daf6e9'},
    {label:'练习场次',val:s.finished,ic:ICON3D.flag,c:'#0891b2',c2:'#4dd0e1',tint:'#d9f4fb'},
    {label:'平均正确率',val:s.avgRate+'%',ic:ICON3D.target,c:'#d97706',c2:'#fbbf24',tint:'#fff0d6',rate:s.avgRate},
    {label:'已发布考试',val:s.examCount,ic:ICON3D.clock,c:'#db2777',c2:'#f9a8d4',tint:'#ffe4f0'}
  ];
  const tr=s.trend||[],maxT=Math.max(1,...tr.map(d=>d.records));
  const ty=s.typeStats||[],dp=s.depts||[],pt=s.participation||{},ex=s.exams||{},ms=s.mistakes||{};
  const tyMax=Math.max(1,...ty.map(t=>t.total));
  // 进度条分色：题型按四类固定色；章节按序号循环配色（章节正确率普遍偏低，按高低分色会全同色）
  const TB_COLOR=[['#4f46e5','#8b9dff'],['#7c3aed','#c4b5fd'],['#0891b2','#67e8f9'],['#d97706','#fbbf24']];
  const CH_COLOR=[['#4f46e5','#8b9dff'],['#7c3aed','#c4b5fd'],['#0891b2','#67e8f9'],['#059669','#5fe0b0'],['#d97706','#fbbf24'],['#db2777','#f9a8d4'],['#0f766e','#5eead4']];
  const depts=(s.depts||[]).map(d=>d.dept);
  $('#main').innerHTML=`<div class="panel-hd"><h2>数据看板</h2><span class="sub">全员学习与分析</span></div>
    <div class="stats-filter">
      <div class="ff-group"><label>时间范围</label><select id="statRange" onchange="onStatRangeChange(this.value)">
        <option value="">全部时间</option>
        <option value="today"${STATS_FILTER.range==='today'?' selected':''}>今天</option>
        <option value="7d"${STATS_FILTER.range==='7d'?' selected':''}>近 7 天</option>
        <option value="30d"${STATS_FILTER.range==='30d'?' selected':''}>近 30 天</option>
        <option value="custom"${STATS_FILTER.range==='custom'?' selected':''}>自定义时间段…</option>
      </select></div>
      <div class="ff-range" id="statRangeBox" style="display:${STATS_FILTER.range==='custom'?'flex':'none'}">
        <input type="date" id="statFrom" value="${esc(STATS_FILTER.from||'')}" onchange="onStatRangeInput()" title="起始日期">
        <span>至</span>
        <input type="date" id="statTo" value="${esc(STATS_FILTER.to||'')}" onchange="onStatRangeInput()" title="结束日期">
      </div>
      <div class="ff-group"><label>部门</label><select id="statDept" onchange="STATS_FILTER.dept=this.value;renderAdminStats()">
        <option value="">全部部门</option>${depts.map(d=>`<option value="${esc(d)}"${STATS_FILTER.dept===d?' selected':''}>${esc(d)}</option>`).join('')}
      </select></div>
      <div class="ff-group"><label>模式</label><select id="statSource" onchange="STATS_FILTER.source=this.value;renderAdminStats()">
        <option value="">全部模式</option>
        ${['cards','challenge','chapter','daily','exam'].map(k=>`<option value="${k}"${STATS_FILTER.source===k?' selected':''}>${REC_MODE_MAP[k].n}</option>`).join('')}
      </select></div>
      <div class="ff-actions"><button class="btn ff-reset" onclick="resetStatFilter()">重置</button><button class="btn btn-primary ff-query" onclick="renderAdminStats();toast('已按当前条件刷新看板')">查询</button></div>
    </div>
    <div class="stat-grid">${dashStats.map(x=>`<div class="dash-stat" style="--ac:${x.c};--ac2:${x.c2};--tint:${x.tint}">
      <span class="ds-glow"></span>
      <div class="ds-ic">${x.ic}</div>
      <div class="ds-body"><b>${x.val}</b><span>${x.label}</span></div>
      ${x.rate!==undefined?`<div class="ds-ring" style="--p:${x.rate}"><svg viewBox="0 0 40 40"><circle class="dsr-bg" cx="20" cy="20" r="16"/><circle class="dsr-fg" cx="20" cy="20" r="16"/></svg></div>`:''}
    </div>`).join('')}</div>

    <div class="grid2 db-row align-stretch">
      <div class="panel">
        <div class="db-hd"><b>近 7 天练习趋势</b><span>每日练习场次，柱顶为当日场次</span></div>
        <div class="db-trend">
          ${tr.map(d=>{const h=Math.max(8,Math.round(d.records/maxT*100));
            return `<div class="db-tb ${d.records===maxT?'peak':''}" title="${d.date}：${d.records} 场 · ${d.users} 人参与">
              <span class="db-tv">${d.records}</span>
              <i style="height:${h}%"></i>
              <span class="db-tl">${d.date}</span></div>`;}).join('')}
        </div>
        <div class="db-foot">7 天合计 <b>${tr.reduce((a,b)=>a+b.records,0)}</b> 场 · 日均 <b>${Math.round(tr.reduce((a,b)=>a+b.records,0)/Math.max(1,tr.length))}</b> 场</div>
      </div>
      <div class="panel">
        <div class="db-hd"><b>参与与待办</b><span>学员覆盖与错题积压</span></div>
        <div class="db-kpis">
          <div class="db-kpi" style="--kc:#4f46e5">${kpiRing(pt.rate||0,'#4f46e5',(pt.rate||0)+'%')}<div class="dk-info"><span>学员参与率</span><b>${pt.rate||0}<small>%</small></b><em>${pt.activeUsers||0} / ${pt.totalUsers||0} 人练过</em></div></div>
          <div class="db-kpi" style="--kc:#0891b2">${kpiRing(Math.min(100,(pt.perUser||0)/20*100),'#0891b2',pt.perUser||0)}<div class="dk-info"><span>人均练习</span><b>${pt.perUser||0}<small>场</small></b><em>全员练习场次 ÷ 学员数</em></div></div>
          <div class="db-kpi" style="--kc:#d97706">${kpiRing(ms.total?Math.round((ms.unmastered||0)/ms.total*100):0,'#d97706',ms.unmastered||0)}<div class="dk-info"><span>待攻克错题</span><b>${ms.unmastered||0}<small>题</small></b><em>错题本共 ${ms.total||0} 题</em></div></div>
          <div class="db-kpi" style="--kc:#059669">${kpiRing(ex.passRate||0,'#059669',(ex.passRate||0)+'%')}<div class="dk-info"><span>考试及格率</span><b>${ex.passRate||0}<small>%</small></b><em>参考 ${ex.attempts||0} 人次</em></div></div>
        </div>
      </div>
    </div>

    <div class="grid2 db-row align-stretch">
      <div class="panel">
        <div class="db-hd"><b>题型掌握度</b><span>各题型正确率与练习量</span></div>
        <div class="db-typebars">
          ${ty.map((t,i)=>`<div class="db-tb2" style="--bc:${TB_COLOR[i%4][0]};--bc2:${TB_COLOR[i%4][1]}">
            <div class="db-tb2-h"><span>${t.name}</span><b>${t.rate}%</b></div>
            <div class="db-tb2-bar"><i style="width:${t.rate}%"></i></div>
            <div class="db-tb2-f"><span>答对 ${t.right} / ${t.total} 题次</span><span>练习量占比 ${Math.round(t.total/tyMax*100)}%</span></div>
          </div>`).join('')}
        </div>
      </div>
      <div class="panel">
        <div class="db-hd"><b>考试概况</b><span>已发布考试与参考情况</span></div>
        <div class="db-exam">
          <div class="db-ex ex-blue"><span class="ex-ic">${EX_ICONS.paper}</span><div class="ex-info"><span>已发布考试</span><b>${ex.published||0}</b>${exDots(ex.published)}</div></div>
          <div class="db-ex ex-cyan"><span class="ex-ic">${EX_ICONS.users}</span><div class="ex-info"><span>参考人次</span><b>${ex.attempts||0}</b>${exDots(ex.attempts)}</div></div>
          <div class="db-ex ex-violet">${kpiRing(Math.min(100,ex.avgScore||0),'#7c3aed',ex.avgScore||0,58)}<div class="ex-info"><span>平均得分</span><b>${ex.avgScore||0}<small>分</small></b><div class="ex-scale-wrap"><div class="ex-scale"><i style="width:${Math.min(100,ex.avgScore||0)}%"></i></div><span>满分 100 分</span></div></div></div>
          <div class="db-ex ex-amber">${kpiRing(ex.avgRate||0,'#d97706',(ex.avgRate||0)+'%',58)}<div class="ex-info"><span>平均正确率</span><b>${ex.avgRate||0}<small>%</small></b><div class="ex-scale-wrap"><div class="ex-scale"><i style="width:${ex.avgRate||0}%"></i><u style="left:60%"></u></div><span>及格线 60%</span></div></div></div>
        </div>
        <div class="db-foot">及格线按 60% 计算 · 及格率 <b>${ex.passRate||0}%</b></div>
      </div>
    </div>

    <div class="panel db-row">
      <div class="db-hd"><b>部门学习对比</b><span>参与人数、练习量与平均正确率</span></div>
      ${dp.length?`<table class="db-table"><thead><tr><th>部门</th><th>学员</th><th>参与人数</th><th>覆盖率</th><th>练习场次</th><th>平均正确率</th></tr></thead><tbody>
        ${dp.map(d=>`<tr><td><b>${esc(d.dept)}</b></td><td>${d.users}</td><td>${d.active}</td>
          <td><span class="db-cov"><i style="width:${d.cover}%"></i></span>${d.cover}%</td>
          <td>${d.records}</td>
          <td><span class="db-rate ${d.avgRate>=80?'g':d.avgRate>=60?'o':'r'}">${d.avgRate}%</span></td></tr>`).join('')}
      </tbody></table>`:'<div class="empty">暂无学员数据</div>'}
    </div>

    <div class="grid2 db-row align-stretch">
      <div class="panel rank-panel"><div class="db-hd"><b>学习排行榜</b><span>按平均正确率（至少 1 次）</span></div>
        <div class="db-rank">
          ${s.ranking.length?s.ranking.slice(0,6).map((r,i)=>`<div class="rank"><span class="rn ${i<3?'top top-'+(i+1):''}">${i+1}</span><b>${esc(r.name)}</b>${i<3?`<span class="top-tag tt-${i+1}">TOP${i+1}</span>`:''}<span class="dept">${esc(r.dept||'—')} · ${r.times} 次</span><span class="score">${r.avg}%</span></div>`).join(''):'<div class="empty">暂无数据</div>'}
        </div>
      </div>
      <div class="panel"><div class="db-hd"><b>章节掌握度</b><span>正确率最低的章节优先</span></div>
        <div class="db-rank">
          ${s.chapterStats.length?s.chapterStats.map((c,i)=>`<div class="db-ch" style="--bc:${CH_COLOR[i%7][0]};--bc2:${CH_COLOR[i%7][1]}">
            <div class="db-ch-h"><span>${esc(c.name)}</span><b>${c.rate}%</b></div>
            <div class="db-ch-bar"><i style="width:${c.rate}%"></i></div>
            <div class="db-ch-f">答对 ${c.right} · 练过 ${c.practiced}/${c.bankTotal} 题</div>
          </div>`).join(''):'<div class="empty">暂无数据</div>'}
        </div>
      </div>
    </div>`;

  enhanceSelects($('#main'));
}

/* ===== 路由 ===== */
async function render(){

/* ===== 个人中心 · 勋章体系 ===== */
/* 个人中心指标卡的 3D 立体插画图标（纯 SVG，带悬浮底座与光晕） */
const PM3D={
  books:`<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="pmbA" x1="18" y1="26" x2="46" y2="34" gradientUnits="userSpaceOnUse"><stop stop-color="#c7d2fe"/><stop offset="1" stop-color="#6366f1"/></linearGradient>
    <linearGradient id="pmbB" x1="16" y1="36" x2="48" y2="46" gradientUnits="userSpaceOnUse"><stop stop-color="#ddd6fe"/><stop offset="1" stop-color="#7c3aed"/></linearGradient>
    <radialGradient id="pmbG"><stop stop-color="#a5b4fc" stop-opacity=".55"/><stop offset="1" stop-color="#a5b4fc" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="32" cy="51" rx="23" ry="8" fill="url(#pmbG)"/>
    <path d="M16 39l16-7 16 7-16 7z" fill="url(#pmbB)"/>
    <path d="M16 39v5.5l16 7v-5.5z" fill="#6d28d9"/><path d="M48 39v5.5l-16 7v-5.5z" fill="#a78bfa"/>
    <path d="M18 28l14-6 14 6-14 6z" fill="url(#pmbA)"/>
    <path d="M18 28v5l14 6v-5z" fill="#4338ca"/><path d="M46 28v5l-14 6v-5z" fill="#818cf8"/>
    <path d="M32 22l14 6-14 6-14-6z" fill="#e0e7ff" opacity=".55"/>
    <path d="M30 45h4v3h-4z" fill="#312e81" opacity=".35"/></svg>`,
  exam:`<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="pmeA" x1="16" y1="17" x2="48" y2="41" gradientUnits="userSpaceOnUse"><stop stop-color="#67e8f9"/><stop offset="1" stop-color="#0891b2"/></linearGradient>
    <radialGradient id="pmeG"><stop stop-color="#67e8f9" stop-opacity=".5"/><stop offset="1" stop-color="#67e8f9" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="32" cy="51" rx="22" ry="7.5" fill="url(#pmeG)"/>
    <rect x="15" y="17" width="34" height="24" rx="3.5" fill="url(#pmeA)"/>
    <rect x="18" y="20" width="28" height="18" rx="2" fill="#ecfeff" opacity=".92"/>
    <path d="M24 29l4.5 4.5L38 24" stroke="#0891b2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M27 41h10l2.5 5.5h-15z" fill="#0891b2" opacity=".8"/>
    <rect x="21" y="46" width="22" height="3.6" rx="1.8" fill="#0891b2"/></svg>`,
  rate:`<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs>
    <radialGradient id="pmrA" cx=".5" cy=".45"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#d1fae5"/></radialGradient>
    <radialGradient id="pmrG"><stop stop-color="#6ee7b7" stop-opacity=".55"/><stop offset="1" stop-color="#6ee7b7" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="32" cy="51" rx="22" ry="7.5" fill="url(#pmrG)"/>
    <circle cx="32" cy="30" r="16.5" fill="url(#pmrA)" stroke="#10b981" stroke-width="2.6"/>
    <circle cx="32" cy="30" r="10" stroke="#34d399" stroke-width="2.4"/>
    <circle cx="32" cy="30" r="4.2" fill="#059669"/>
    <path d="M32 30L44 18" stroke="#047857" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M44 18l-1 5.5 5.5-1z" fill="#059669"/>
    <circle cx="32" cy="30" r="16.5" stroke="#a7f3d0" stroke-width="1" opacity=".8"/></svg>`,
  medal:`<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="pmmA" x1="20" y1="24" x2="44" y2="48" gradientUnits="userSpaceOnUse"><stop stop-color="#fde68a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
    <linearGradient id="pmmB" x1="26" y1="10" x2="38" y2="24" gradientUnits="userSpaceOnUse"><stop stop-color="#fb923c"/><stop offset="1" stop-color="#ea580c"/></linearGradient>
    <radialGradient id="pmmG"><stop stop-color="#fcd34d" stop-opacity=".55"/><stop offset="1" stop-color="#fcd34d" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="32" cy="51" rx="22" ry="7.5" fill="url(#pmmG)"/>
    <path d="M25 11h6l3 9-6 3z" fill="url(#pmmB)"/><path d="M39 11h-6l-3 9 6 3z" fill="#f97316"/>
    <circle cx="32" cy="34" r="14" fill="url(#pmmA)" stroke="#d97706" stroke-width="1.6"/>
    <circle cx="32" cy="34" r="10.5" stroke="#fff7ed" stroke-width="1.4" opacity=".8"/>
    <path d="M32 26.5l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="#fff" opacity=".95"/></svg>`
};
function statDots(ratio){
  const n=12,r=Math.max(0,Math.min(1,Number(ratio)||0)),on=Math.round(r*n);
  return Array.from({length:n},(_,i)=>`<i class="${i<on?'on':''}"></i>`).join('');
}
async function renderProfile(){
  if(!USER){showLogin();return;}
  const uid=USER.id;
  const [bd,recs]=await Promise.all([
    api('/api/badges?userId='+uid),
    api('/api/records?userId='+uid)
  ]);
  // 本地数据：闯关通关数 + 卡片翻看数
  let cleared=0;
  try{const prog=JSON.parse(localStorage.getItem('ipd_challenge_progress')||'{}');cleared=Object.values(prog).filter(x=>x&&x.cleared).length;}catch(e){}
  const flipped=Number(localStorage.getItem('ipd_cards_flipped')||0);
  const localProgress={challenge1:cleared,challenge7:cleared,cards100:flipped};

  // 合并全量勋章与进度，计算获得状态
  const all=(bd.allBadges||bd.badges).map(b=>{
    const cur=b.local?(localProgress[b.id]||0):(bd.progress[b.id]||0);
    const got=cur>=b.target;
    return {...b,cur,got};
  });
  const gotList=all.filter(b=>b.got), lockedList=all.filter(b=>!b.got);
  const practiceN=recs.length;
  const examN=recs.filter(r=>r.mode==='exam').length;
  const bestRate=recs.length?Math.max(...recs.map(r=>r.rate||0)):0;
  const pct=all.length?Math.round(gotList.length/all.length*100):0;
  const roleName=roleLabel(USER.role);

  $('#main').innerHTML=`
    <div class="profile-hero">
      <div class="profile-avatar">${USER.name?USER.name[0]:'考'}</div>
      <div class="pinfo"><b>${USER.name} · ${roleName}</b>
        <span>${USER.system?esc(USER.system)+' / ':''}${esc(USER.dept||'—')} · IPD3.0 练考学员</span>
        ${USER.phone?`<span class="pinfo-phone">📱 ${esc(USER.phone)}</span>`:''}
      </div>
      <div class="plevel"><b>${gotList.length}<span style="font-size:14px">/${all.length}</span></b><span>枚勋章 · ${pct}% 达成</span></div>
    </div>
    <div class="profile-metrics">
      <div class="pmv pmv-1"><div class="pmv-art">${PM3D.books}</div><div class="pmv-body"><span class="pmv-lb">累计练习场次</span><b class="pmv-num">${practiceN}</b><span class="pmv-sub">已累计完成 ${practiceN} 场练习</span></div></div>
      <div class="pmv pmv-2"><div class="pmv-art">${PM3D.exam}</div><div class="pmv-body"><span class="pmv-lb">完成考试次数</span><b class="pmv-num">${examN}</b><span class="pmv-sub">已提交 ${examN} 场正式考试</span></div></div>
      <div class="pmv pmv-3"><div class="pmv-art">${PM3D.rate}</div><div class="pmv-body"><span class="pmv-lb">历史最高正确率</span><b class="pmv-num">${bestRate}<small>%</small></b><span class="pmv-sub">单场最佳成绩 ${bestRate}%</span></div></div>
      <div class="pmv pmv-4"><div class="pmv-art">${PM3D.medal}</div><div class="pmv-body"><span class="pmv-lb">已解锁勋章</span><b class="pmv-num">${gotList.length}<small>/${all.length}</small></b><span class="pmv-sub">共 ${all.length} 枚，已解锁 ${gotList.length} 枚</span></div></div>
    </div>
    <div class="badge-progress">
      <div class="bp-top"><span>勋章收集进度</span><b>${gotList.length} / ${all.length}（${pct}%）</b></div>
      <div class="bp-bar"><i style="width:${pct}%"></i></div>
    </div>
    <div class="sec-t">已获得勋章 <span class="sec-en">EARNED · ${gotList.length}</span></div>
    ${gotList.length?`<div class="badge-grid">${gotList.map(b=>medalHTML(b)).join('')}</div>`:'<div class="panel"><div class="empty">还没有勋章，去练习吧——完成第 1 次练习即可解锁「初露锋芒」</div></div>'}
    <div class="sec-t">全部勋章 <span class="sec-en">ALL BADGES · ${all.length}</span></div>
    <div class="badge-grid">${all.map(b=>medalHTML(b)).join('')}</div>`;
}
/* 勋章线性图标（按 badge id 映射，stroke 用主题色） */
const MEDAL_ICONS={
  first:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21c-4-3-7-6-7-11a7 7 0 0 1 14 0c0 5-3 8-7 11z"/><path d="M12 10v6M9 13h6"/></svg>`,
  practice10:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1z"/><path d="M12 6v14"/></svg>`,
  practice50:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2s5 5 5 10a5 5 0 0 1-10 0c0-2 1-4 2-5 0 3 1 4 2 4 1 0 1-2 1-9z"/></svg>`,
  perfect:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16.5 9"/></svg>`,
  exam1:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h11l3 3v15H5z"/><path d="M8 11h8M8 15h6M8 7h4"/></svg>`,
  exam80:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/></svg>`,
  exam100:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M6 4h12v5a6 6 0 0 1-12 0z"/><path d="M18 5h3v3a3 3 0 0 1-3 3M6 5H3v3a3 3 0 0 0 3 3"/></svg>`,
  mistake5:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/></svg>`,
  allchapters:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/></svg>`,
  challenge1:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h12l-2 4 2 4H5"/></svg>`,
  challenge7:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l3 3 5-6 5 6 5-3-2 10H5z"/><path d="M5 21h14"/></svg>`,
  cards100:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="14" height="15" rx="2"/><path d="M7 3h11a2 2 0 0 1 2 2v12"/><path d="M7 12h6M7 16h4"/></svg>`
};
// 3D 勋章样式：不同 id 给不同主色与中心造型（钻石/星/皇冠/盾）
const MEDAL_STYLE={
  first:{shape:'star',c:'#4f8cff'}, practice10:{shape:'gem',c:'#6d5cf6'}, practice50:{shape:'flame',c:'#f59e0b'},
  perfect:{shape:'star',c:'#ec4899'}, exam1:{shape:'shield',c:'#0891b2'}, exam80:{shape:'gem',c:'#10b981'},
  exam100:{shape:'crown',c:'#eab308'}, mistake5:{shape:'gem',c:'#8b5cf6'}, allchapters:{shape:'star',c:'#4f46e5'},
  challenge1:{shape:'flag',c:'#10b981'}, challenge7:{shape:'crown',c:'#a855f7'}, cards100:{shape:'star',c:'#db2777'}
};
function shade(hex,p){
  const n=parseInt(hex.slice(1),16);let r=(n>>16)&255,g=(n>>8)&255,b=n&255;
  r=Math.max(0,Math.min(255,r+p));g=Math.max(0,Math.min(255,g+p));b=Math.max(0,Math.min(255,b+p));
  return '#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
}
// 立体勋章 SVG：星芒底 + 金属圆盘 + 中心造型 + 飘带
function badgeMedalSVG(id,color,got){
  const st=MEDAL_STYLE[id]||{},shape=st.shape||'star',c=(got&&st.c)||color||'#6366f1';
  const light=shade(c,55),dark=shade(c,-55),deep=shade(c,-95);
  const p='m'+id.replace(/[^a-zA-Z0-9]/g,'');
  // 12 角星芒
  let rays='';
  for(let i=0;i<12;i++){
    const a=i*30*Math.PI/180, r1=34, r2=(i%2===0?49:43);
    const x1=(50+Math.sin(a)*r1).toFixed(1),y1=(50-Math.cos(a)*r1).toFixed(1);
    const x2=(50+Math.sin(a)*r2).toFixed(1),y2=(50-Math.cos(a)*r2).toFixed(1);
    const a2=(a+Math.PI/12),x3=(50+Math.sin(a2)*r1).toFixed(1),y3=(50-Math.cos(a2)*r1).toFixed(1);
    rays+=`<path d="M${x1} ${y1} L${x2} ${y2} L${x3} ${y3} Z" fill="url(#${p}ray)" opacity="${i%2===0?'.95':'.6'}"/>`;
  }
  // 中心造型
  const shapes={
    star:`<path d="M50 33l5.3 10.8 11.9 1.7-8.6 8.4 2 11.9L50 59.1 39.4 65.8l2-11.9-8.6-8.4 11.9-1.7z" fill="url(#${p}core)" stroke="${shade(c,-70)}" stroke-width="1.2"/>`,
    gem:`<path d="M38 37h24l7 9-19 19-19-19z" fill="url(#${p}core)" stroke="${shade(c,-70)}" stroke-width="1.2"/><path d="M38 37l7 9h10l-5-9zM50 46l-7-9M50 46l7-9M38 46h24" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>`,
    crown:`<path d="M36 60l-3-19 9 6 8-12 8 12 9-6-3 19z" fill="url(#${p}core)" stroke="${shade(c,-70)}" stroke-width="1.2"/><circle cx="50" cy="35" r="2.6" fill="#fff" opacity=".9"/>`,
    shield:`<path d="M50 33l15 5v11c0 10-7 16-15 20-8-4-15-10-15-20V38z" fill="url(#${p}core)" stroke="${shade(c,-70)}" stroke-width="1.2"/><path d="M43 51l5 5 10-11" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`,
    flame:`<path d="M50 32c7 9 12 14 12 21a12 12 0 0 1-24 0c0-4 2-8 5-11 0 5 1 6 3 6 2 0 2-4 2-8 0-3 1-5 2-8z" fill="url(#${p}core)" stroke="${shade(c,-70)}" stroke-width="1.2"/>`,
    flag:`<path d="M42 33v28M42 35h18l-4 6 4 6H42z" fill="url(#${p}core)" stroke="${shade(c,-70)}" stroke-width="1.2" stroke-linejoin="round"/>`
  };
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="${p}ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${c}"/></linearGradient>
      <linearGradient id="${p}disc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
      <linearGradient id="${p}core" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${light}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
    </defs>
    <g opacity=".9">${rays}</g>
    <path d="M33 60l-6 22 12-6 6 5 5-19zM67 60l6 22-12-6-6 5-5-19z" fill="${dark}" opacity=".9"/>
    <circle cx="50" cy="50" r="32" fill="${shade(c,-40)}"/>
    <circle cx="50" cy="49" r="30" fill="url(#${p}disc)" stroke="#fff" stroke-opacity=".7" stroke-width="1.5"/>
    <circle cx="50" cy="49" r="24" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1"/>
    <g transform="translate(0,-1)">${shapes[shape]||shapes.star}</g>
    <path d="M28 44a24 24 0 0 1 18-16" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}
function medalHTML(b){
  const prog=b.target>1&&!b.got?`<div class="mprog">进度 <i>${Math.min(b.cur,b.target)}/${b.target}</i></div>`:'';
  const color=b.color||'#6366f1';
  const art=badgeMedalSVG(b.id,color,!!b.got);
  return `<div class="medal ${b.got?'':'locked'}" style="--mc:${color}" title="${b.desc}">
    <span class="medal-glow"></span>
    <div class="medal-ic">${art}</div>
    <b>${b.name}</b>
    <div class="mcat">${esc(b.cat||'')}</div>
    <div class="mdesc">${b.desc}</div>
    <span class="mstatus ${b.got?'got':'wait'}">${b.got?'✓ 已获得':'未获得'}</span>
    ${prog}</div>`;
}

  const fn={home:renderHome,profile:renderProfile,challenge:renderChallenge,cards:renderCards,practice:renderPractice,chapters:renderChapters,exam:renderExam,mistakes:renderMistakes,
    favorites:renderFavorites,records:renderRecords,ask:renderAsk,'admin-questions':renderAdminQuestions,'admin-chapters':renderAdminChapters,'admin-knowledge':renderAdminKnowledge,
    'admin-exams':renderAdminExams,'admin-stats':renderAdminStats,'admin-members':renderAdminMembers,'admin-roles':renderAdminRoles}[state.page];
  if(fn)await fn();
  enhanceSelects($('#main'));
}

/* ===================== AI 问答助手 ===================== */
const ASK_KEY='ipd_ask_sessions';
// 问答反馈按钮的线性图标（stroke 风格，统一 20x20）
// 与顶栏品牌 Logo 完全一致的「书本+星光」图标（对话标题、回答头像统一用它）
const BRAND_ICON=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><text x="12" y="11.8" text-anchor="middle" font-size="9" font-weight="800" fill="currentColor" stroke="none" font-family="Arial, sans-serif">IPD</text><path d="M3 15.2c2.8-1 5.6-1 9 .5 3.4-1.5 6.2-1.5 9-.5v5.1c-2.8-1-5.6-1-9 .5-3.4-1.5-6.2-1.5-9-.5z"/><path d="M12 15.7v5.1"/></svg>`;
const ASK_LINE_ICONS={
  up:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3z"/><path d="M7 10l4.2-6.6a1.5 1.5 0 0 1 2.8.9V9h4.3a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 16.9 20H7"/></svg>`,
  down:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14V3H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3z"/><path d="M7 14l4.2 6.6a1.5 1.5 0 0 0 2.8-.9V15h4.3a2 2 0 0 0 2-2.4l-1.4-7A2 2 0 0 0 16.9 4H7"/></svg>`,
  copy:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>`
};
const ASK_EXAMPLES=[
  '什么是 IPD？核心思想是什么？',
  'DCP 决策评审点有哪些，分别评审什么？',
  'IPMT 和 PDT 的职责有什么区别？',
  'IPD 流程分为哪几个阶段？各阶段的门禁是什么？'
];
/* 四个示例问题的语义图标（线性，颜色各异） */
const ASK_EX_ICONS=[
  {c:'#7c3aed',bg:'#efe9ff',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7"/><path d="M12 17h.01"/></svg>'},
  {c:'#d97706',bg:'#fff1d9',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-4"/><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 2v4M16 2v4"/></svg>'},
  {c:'#2563eb',bg:'#e6efff',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20v-1a5 5 0 0 1 10 0v1M13 16.5a5 5 0 0 1 8 3.5V20"/></svg>'},
  {c:'#059669',bg:'#dcf7ec',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="6" rx="2"/><rect x="14" y="14" width="7" height="6" rx="2"/><path d="M6.5 10v6a2 2 0 0 0 2 2H14M17.5 14V9a2 2 0 0 0-2-2H10"/></svg>'}
];

// 思考过程的阶段定义（逐步点亮，营造"深度思考"观感）
const THINK_IC={
  search:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>`,
  book:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-2.5-1.8-5.6-2-9-1.5v13c3.4-.5 6.5-.3 9 1.5 2.5-1.8 5.6-2 9-1.5v-13c-3.4-.5-6.5-.3-9 1.5z"/><path d="M12 6v13"/></svg>`,
  doc:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/></svg>`,
  pen:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/></svg>`
};
const ASK_THINK_STEPS=[
  {ic:THINK_IC.search,t:'理解问题',d:'正在解析你的问题意图…'},
  {ic:THINK_IC.book,t:'检索课件',d:'正在从题库与课件原文中检索…'},
  {ic:THINK_IC.doc,t:'归纳依据',d:'正在定位出处页码、梳理关键要点…'},
  {ic:THINK_IC.pen,t:'组织回答',d:'正在生成结构化的分点回答…'}
];
function loadSessions(){try{return JSON.parse(localStorage.getItem(ASK_KEY)||'[]');}catch(e){return [];}}
function saveSessions(s){try{localStorage.setItem(ASK_KEY,JSON.stringify(s));}catch(e){}}
let ASK=loadSessions(), ASK_CUR=null, ASK_BUSY=false, ASK_STREAMING_ID=null;
let ASK_SIDE_OPEN=localStorage.getItem('ipd_ask_side')!=='0';
function askToggleSide(){ASK_SIDE_OPEN=!ASK_SIDE_OPEN;localStorage.setItem('ipd_ask_side',ASK_SIDE_OPEN?'1':'0');renderAsk();}
// 回答模式（知识库内/全网/智能），如实标注能力边界；全网/智能暂未接入，置灰禁用
const ASK_MODES=[
  {id:'knowledge',ic:'▤',name:'知识库内',desc:'调用 IPD 内部题库与课件原文'},
  {id:'web',ic:'◎',name:'全网',desc:'暂未接入外网检索，敬请期待',disabled:true},
  {id:'smart',ic:'✦',name:'智能',desc:'暂未接入大模型推理，敬请期待',disabled:true}
];
let ASK_MODE=localStorage.getItem('ipd_ask_mode')||'knowledge';
if((ASK_MODES.find(x=>x.id===ASK_MODE)||{}).disabled){ASK_MODE='knowledge';localStorage.setItem('ipd_ask_mode','knowledge');}
function askToggleModeMenu(){const m=$('#askModeMenu');if(m)m.classList.toggle('open');}
function askSetMode(id){
  const t=ASK_MODES.find(x=>x.id===id);
  if(t&&t.disabled){toast(t.name+'：'+t.desc);return;}
  ASK_MODE=id;localStorage.setItem('ipd_ask_mode',id);
  const btn=$('#askModeBtn'),menu=$('#askModeMenu');
  const cur=ASK_MODES.find(x=>x.id===id)||ASK_MODES[0];
  if(btn)btn.innerHTML=`<span class="am-ic">${cur.ic}</span>${cur.name} <span class="am-caret">⌃</span>`;
  if(menu)menu.classList.remove('open');
  const hint=$('#askModeHint');if(hint)hint.textContent=cur.desc;
  $$('.ask-mode-opt').forEach(o=>o.classList.toggle('on',o.dataset.mode===id));
}
/* 语音输入：浏览器 Web Speech API，不支持/失败如实提示 */
let ASK_RECOG=null,ASK_LISTENING=false;
function askToggleVoice(){
  const btn=$('#askMicBtn');
  if(ASK_LISTENING){if(ASK_RECOG)try{ASK_RECOG.stop();}catch(e){}return;}
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){toast('当前浏览器不支持语音输入，请使用 Chrome 或手动输入');return;}
  try{
    ASK_RECOG=new SR();
    ASK_RECOG.lang='zh-CN';ASK_RECOG.interimResults=true;ASK_RECOG.continuous=false;
    let finalTxt='';
    ASK_RECOG.onresult=(e)=>{
      let interim='';
      for(let i=e.resultIndex;i<e.results.length;i++){
        const t=e.results[i][0].transcript;
        if(e.results[i].isFinal)finalTxt+=t;else interim+=t;
      }
      const el=$('#askInput');if(el){el.value=finalTxt+interim;askInputChange();}
    };
    ASK_RECOG.onstart=()=>{ASK_LISTENING=true;if(btn)btn.classList.add('listening');toast('正在聆听，请说出你的问题…');};
    ASK_RECOG.onend=()=>{ASK_LISTENING=false;if(btn)btn.classList.remove('listening');};
    ASK_RECOG.onerror=(e)=>{
      ASK_LISTENING=false;if(btn)btn.classList.remove('listening');
      const msg={'not-allowed':'麦克风权限被拒绝，请在浏览器设置中允许','no-speech':'未听到语音，请重试',network:'语音识别需要联网，请检查网络'}[e.error]||('语音识别失败：'+e.error);
      toast(msg);
    };
    ASK_RECOG.start();
  }catch(e){toast('无法启动语音输入：'+(e.message||e));}
}
function askNewChat(){ASK_CUR=null;renderAsk();}
function askOpenChat(id){ASK_CUR=id;renderAsk();}
function askDelChat(id,ev){
  ev.stopPropagation();ASK=ASK.filter(s=>s.id!==id);saveSessions(ASK);
  if(ASK_CUR===id)ASK_CUR=null;renderAsk();toast('会话已删除');
}
function askGroupLabel(ts){
  const d=new Date(ts),now=new Date();
  const days=Math.floor((now-d)/86400000);
  if(days<1)return '今天';
  if(days<7)return '最近 7 天';
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function renderAsk(){
  const cur=ASK_CUR?ASK.find(s=>s.id===ASK_CUR):null;
  $('#main').innerHTML=`<div class="ask-shell ${ASK_SIDE_OPEN?'':'side-collapsed'}">
    <aside class="ask-side">
      <div class="ask-side-hd">
        <button class="ask-new" onclick="askNewChat()"><span>＋</span> 新建对话</button>
        <button class="ask-side-toggle" onclick="askToggleSide()" title="收起会话列表">‹</button>
      </div>
      <div class="ask-side-scroll">
        ${ASK.length?Object.entries(ASK.reduce((g,s)=>{(g[askGroupLabel(s.updatedAt)]=g[askGroupLabel(s.updatedAt)]||[]).push(s);return g;},{})).map(([label,list])=>`
          <div class="ask-grp">${label}</div>
          ${list.map(s=>`<div class="ask-session ${s.id===ASK_CUR?'on':''}" onclick="askOpenChat('${s.id}')">
            <span class="ask-si">✦</span><span class="ask-st">${esc(s.title||'新对话')}</span><span class="ask-sdel" onclick="askDelChat('${s.id}',event)">×</span>
          </div>`).join('')}`).join(''):'<div class="ask-empty-hint">还没有对话记录<br>点击上方「新建对话」开始</div>'}
      </div>
    </aside>
    <section class="ask-main">
      <div class="ask-top"><div class="ask-top-l">
        <button class="ask-side-open" onclick="askToggleSide()" title="展开会话列表">☰</button>
        <span class="ask-top-ic">${BRAND_ICON}</span><div><b>IPD 知识问答助手</b></div></div>
      </div>
      <div class="ask-scroll" id="askScroll">
        ${cur&&cur.messages.length?cur.messages.map(m=>askMsgHTML(m)).join(''):askWelcomeHTML()}
      </div>
      <div class="ask-inputbar">
        <div class="ask-input-wrap">
          <div class="ask-mode-wrap">
            <button class="ask-mode-btn" id="askModeBtn" onclick="askToggleModeMenu()">${(()=>{const c=ASK_MODES.find(x=>x.id===ASK_MODE)||ASK_MODES[0];return `<span class="am-ic">${c.ic}</span>${c.name} <span class="am-caret">⌃</span>`;})()}</button>
            <div class="ask-mode-menu" id="askModeMenu">
              ${ASK_MODES.map(m=>`<div class="ask-mode-opt ${m.id===ASK_MODE?'on':''} ${m.disabled?'disabled':''}" data-mode="${m.id}" onclick="askSetMode('${m.id}')">
                <span class="amo-ic">${m.ic}</span><span class="amo-txt"><b>${m.name}</b><em>${m.desc}</em></span>${m.disabled?'<span class="amo-soon">未开放</span>':'<span class="amo-check">✓</span>'}
              </div>`).join('')}
            </div>
          </div>
          <textarea id="askInput" rows="1" placeholder="输入你的问题，或点麦克风说出问题…" oninput="askInputChange()" onkeydown="askKey(event)"></textarea>
          <button class="ask-mic" id="askMicBtn" onclick="askToggleVoice()" title="语音输入"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg></button>
          <button class="ask-send" id="askSendBtn" onclick="askSend()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg></button></div>
      </div>
    </section>
  </div>`;
  askScrollBottom();
}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function askWelcomeHTML(){
  return `<div class="ask-welcome">
    <div class="ask-w-logo">${BRAND_ICON}</div>
    <h2>你好，我是 IPD3.0 知识问答助手</h2>
    <p>关于 IPD 的任何问题，都可以问我。我会基于课件原文，给你专业、有条理的分点回答，并标注出处页码。</p>
    <div class="ask-ex-title">试试这样问</div>
    <div class="ask-examples">${ASK_EXAMPLES.map((q,i)=>`<div class="ask-ex" onclick="askFill('${q.replace(/'/g,"\\'")}')"><span class="ask-ex-n" style="color:${ASK_EX_ICONS[i].c};background:${ASK_EX_ICONS[i].bg}">${ASK_EX_ICONS[i].svg}</span>${q}<span class="ask-ex-ar">→</span></div>`).join('')}</div>
  </div>`;
}
function askMsgHTML(m){
  if(m.role==='user')return `<div class="ask-msg ask-msg-u"><div class="ask-bubble-u">${esc(m.text)}</div></div>`;
  const a=m.answer||{},pts=a.points||[];
  const voted=m.vote||'';
  const streaming=!!m.streaming, thinking=!!m.thinking;
  // 思考区：思考中展开步骤；思考完折叠成摘要（可点开）
  const thinkBox=`<div class="ask-think-box ${thinking?'thinking':'folded'}" id="thinkBox_${m.id}">
    <div class="ask-think-title" onclick="askToggleThink('${m.id}')">
      ${thinking?`<span class="ask-think-spin"></span><b>深度思考中</b><span class="ask-think-timer" id="thinkTimer_${m.id}">0.0s</span>`
        :`<span class="ask-think-done">✓</span><b>已深度思考</b><span class="ask-think-timer">${m.thinkSec||'1.7'}s</span><span class="ask-think-caret">▾</span>`}
    </div>
    <div class="ask-think-steps" id="thinkSteps_${m.id}" ${thinking?'':'style="display:none"'}>
      ${ASK_THINK_STEPS.map((s,i)=>`<div class="ask-think-step ${thinking?(i===0?'active':''):'done'}" id="tstep_${m.id}_${i}"><span class="ats-ic">${s.ic}</span><span class="ats-body"><b>${s.t}</b><em>${s.d}</em></span><span class="ats-ok">✓</span></div>`).join('')}
    </div>
  </div>`;
  return `<div class="ask-msg ask-msg-a" id="msg_${m.id}"><div class="ask-avatar">${BRAND_ICON}</div>
    <div class="ask-bubble-a ask-answer-bubble">
      ${thinkBox}
      <div class="ask-answer-body" id="abody_${m.id}" ${thinking?'style="display:none"':''}>
      <div class="ask-ans-hd"><span class="ask-ans-title">IPD 知识助手</span>
        <span class="ask-engine ${streaming?'pending':((a.engine||'').startsWith('llm')?'llm':'')}" id="eng_${m.id}">${streaming?'● 思考中':(a.engine==='identity'?'● 知识助手':((a.engine||'').startsWith('llm')?'● 大模型':'● 课件检索'))}</span>
        <span class="ask-mode-badge" id="modebadge_${m.id}" ${(streaming||!a.modeLabel)?'style="display:none"':''}>${(!streaming&&a.modeLabel)?esc(a.modeLabel):''}</span></div>
      <div class="ask-summary" id="sum_${m.id}">${streaming?'':esc(a.summary||m.text||'')}</div>
      <div class="ask-points" id="pts_${m.id}">${streaming?'':pts.map((p,i)=>askPointHTML(p,i)).join('')}</div>
      <div id="tail_${m.id}" ${streaming?'style="display:none"':''}>
        ${(a.chapters&&a.chapters.length)?`<div class="ask-tags">${a.chapters.map(c=>`<span class="ask-tag">${esc(c)}</span>`).join('')}</div>`:''}
        ${askRefsHTML(a,m.id)}
        ${a.modeNote?`<div class="ask-mode-note">${esc(a.modeNote)}</div>`:''}
        ${a.warning?`<div class="ask-warn">${esc(a.warning)}</div>`:''}
        <div class="ask-actions">
          <button class="ask-vote ${voted==='up'?'on':''}" onclick="askVote('${m.id}','up')" title="有帮助">${ASK_LINE_ICONS.up}<span>有帮助</span></button>
          <button class="ask-vote ${voted==='down'?'on':''}" onclick="askVote('${m.id}','down')" title="需改进">${ASK_LINE_ICONS.down}<span>需改进</span></button>
          <button class="ask-vote" onclick="askCopy('${m.id}')" title="复制答案">${ASK_LINE_ICONS.copy}<span>复制</span></button>
          <span class="ask-disclaimer">该答案由模型推理生成，仅供参考</span>
        </div>
      </div>
      </div>
    </div>
  </div>`;
}
function askToggleThink(msgId){
  const box=document.getElementById('thinkBox_'+msgId);if(!box||box.classList.contains('thinking'))return;
  const steps=document.getElementById('thinkSteps_'+msgId);
  const caret=box.querySelector('.ask-think-caret');
  if(!steps)return;
  const open=steps.style.display!=='none';
  steps.style.display=open?'none':'';
  if(caret)caret.textContent=open?'▾':'▴';
}
function askPointHTML(p,i){
  return `<div class="ask-point"><span class="ask-pn">${i+1}</span><div class="ask-pt">${esc(p.text)}${p.page?`<span class="ask-page">第 ${p.page} 页</span>`:''}</div></div>`;
}
// 参考文档引用区（类通义/豆包：编号 + PDF图标 + 文档名，点击展开依据题目）
function askRefsHTML(a,msgId){
  let refs=(a.refs||[]).filter(r=>r&&(r.doc||r.page));
  // 兼容旧答案：无 refs 但有 pages 时按页码生成条目
  if(!refs.length&&(a.pages||[]).length){
    refs=a.pages.map(p=>({doc:'IPD考试.pdf',page:p,question:'',chapter:''}));
  }
  // 兼容更老的答案：连 pages 都没有，但从要点页码角标可提取（历史会话）
  if(!refs.length&&(a.points||[]).length){
    const oldPages=[...new Set(a.points.map(p=>Number(p&&p.page)).filter(n=>Number.isFinite(n)&&n>0))].sort((x,y)=>x-y);
    if(oldPages.length)refs=oldPages.map(p=>({doc:'IPD考试.pdf',page:p,question:'',chapter:''}));
  }
  if(!refs.length)return '';
  // 同一份参考文档只展示一条：按文档名合并，页码去重汇总
  const groups=new Map();
  refs.forEach(r=>{
    const name=r.doc||'IPD考试.pdf';
    if(!groups.has(name))groups.set(name,{doc:name,pages:[],chapters:[],questions:[]});
    const g=groups.get(name);
    if(r.page)g.pages.push(Number(r.page));
    if(r.chapter&&!g.chapters.includes(r.chapter))g.chapters.push(r.chapter);
    if(r.question&&!g.questions.includes(r.question))g.questions.push(r.question);
  });
  const merged=[...groups.values()].map(g=>({
    doc:g.doc,
    pages:[...new Set(g.pages)].sort((x,y)=>x-y),
    chapters:g.chapters,
    questions:g.questions
  }));
  const pdfIcon=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>`;
  return `<div class="ask-refs">
    <div class="ar-title">参考文档</div>
    ${merged.map((r,i)=>{
      const pageText=r.pages.length?(' · 第 '+r.pages.join('、')+' 页'):'';
      return `<div class="ar-item">
        <span class="ar-num">[${i+1}]</span>
        <button class="ar-link" onclick="askOpenDoc(${r.pages[0]||1})" title="点击打开课件 PDF 预览">${pdfIcon}<span>${esc(r.doc)}${pageText}</span><span class="ar-open">↗</span></button>
      </div>
      <div class="ar-detail" id="ard_${msgId}_${i}" style="display:none">
        <div class="ard-chap">${esc(r.chapters.join(' · ')||'IPD 知识章节')}${r.pages.length?' · 第 '+r.pages.join('、')+' 页':''}</div>
        <div class="ard-q">${r.questions.length?esc(r.questions.join('；')):'该要点的依据来自课件原文对应页码'}</div>
      </div>`;
    }).join('')}
  </div>`;
}
function askToggleRef(msgId,i){
  const el=document.getElementById('ard_'+msgId+'_'+i);if(!el)return;
  const open=el.style.display!=='none';
  el.style.display=open?'none':'';
  askScrollBottom();
}
/* 打开参考文档 PDF 并定位到对应页（新标签预览） */
function askOpenDoc(page){
  const p=Math.max(1,Number(page)||1);
  window.open('/api/doc/pdf#page='+p,'_blank','noopener');
}
function askFill(q){const el=$('#askInput');if(el){el.value=q;el.focus();askInputChange();}}
function askInputChange(){const el=$('#askInput');if(!el)return;el.style.height='auto';el.style.height=Math.min(120,el.scrollHeight)+'px';}
function askKey(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();askSend();}}
function askScrollBottom(){const s=$('#askScroll');if(s)setTimeout(()=>s.scrollTop=s.scrollHeight,60);}
// 思考阶段：逐步点亮步骤并计时，返回一个 Promise（用最少展示时长保证观感）
function askRunThink(msgId,minMs){
  return new Promise(resolve=>{
    const steps=ASK_THINK_STEPS.length, stepMs=Math.round(minMs/steps);
    const t0=Date.now();
    const timer=setInterval(()=>{
      const elapsed=(Date.now()-t0)/1000;
      const tm=document.getElementById('thinkTimer_'+msgId);
      if(tm)tm.textContent=elapsed.toFixed(1)+'s';
      const idx=Math.min(steps,Math.floor((Date.now()-t0)/stepMs));
      for(let i=0;i<steps;i++){
        const el=document.getElementById('tstep_'+msgId+'_'+i);
        if(!el)continue;
        el.classList.toggle('done',i<idx);
        el.classList.toggle('active',i===idx);
      }
      if(Date.now()-t0>=minMs){clearInterval(timer);resolve();}
    },90);
  });
}
// 打字机：逐字写入一个元素，返回 Promise
function askType(el,text,speed){
  return new Promise(resolve=>{
    if(!el){resolve();return;}
    let i=0;el.textContent='';el.classList.add('typing');
    const step=()=>{
      i++;el.textContent=text.slice(0,i);
      askScrollBottom();
      if(i>=text.length){el.classList.remove('typing');resolve();}
      else setTimeout(step,speed);
    };
    setTimeout(step,speed);
  });
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// 流式输出完整答案：概要逐字 → 分点逐条淡入 → 显示出处与按钮
async function askStreamAnswer(m,ans){
  const id=m.id,pts=ans.points||[];
  const eng=document.getElementById('eng_'+id);
  const sum=document.getElementById('sum_'+id);
  const ptsBox=document.getElementById('pts_'+id);
  const tail=document.getElementById('tail_'+id);
  if(eng){eng.classList.remove('pending');eng.textContent=ans.engine==='identity'?'● 知识助手':((ans.engine||'').startsWith('llm')?'● 大模型':'● 课件检索');if((ans.engine||'').startsWith('llm'))eng.classList.add('llm');}
  const mb=document.getElementById('modebadge_'+id);
  if(mb&&ans.modeLabel){mb.textContent=ans.modeLabel;mb.style.display='';}
  await askType(sum,ans.summary||'',18);
  await sleep(160);
  if(ptsBox){
    for(let i=0;i<pts.length;i++){
      const wrap=document.createElement('div');
      ptsBox.appendChild(wrap);
      wrap.outerHTML=`<div class="ask-point" id="pt_${id}_${i}"><span class="ask-pn">${i+1}</span><div class="ask-pt" id="ptt_${id}_${i}"></div></div>`;
      const el=document.getElementById('pt_'+id+'_'+i);
      if(el)el.classList.add('appear');
      await askType(document.getElementById('ptt_'+id+'_'+i),pts[i].text,12);
      // 逐字完成后补上页码角标
      const ptEl=document.getElementById('ptt_'+id+'_'+i);
      if(pts[i].page){if(ptEl)ptEl.insertAdjacentHTML('beforeend',`<span class="ask-page">第 ${pts[i].page} 页</span>`);}
      else if(ptEl)ptEl.insertAdjacentHTML('beforeend',`<span class="ask-page no-src">题库要点 · 无原文出处</span>`);
      askScrollBottom();
      await sleep(90);
    }
  }
  if(tail){tail.style.display='';tail.classList.add('fade-in');}
  askScrollBottom();
}
async function askSend(){
  if(ASK_BUSY)return;
  const el=$('#askInput'),q=el?el.value.trim():'';
  if(!q){toast('请输入问题');return;}
  if(!ASK_CUR){
    const id='C'+Date.now().toString(36);
    ASK.unshift({id,title:q.slice(0,18),updatedAt:Date.now(),messages:[]});ASK_CUR=id;saveSessions(ASK);
  }
  const sess=ASK.find(s=>s.id===ASK_CUR);
  ASK_BUSY=true;const btn=$('#askSendBtn');if(btn)btn.classList.add('busy');
  if(el){el.value='';askInputChange();}
  // 1) 用户消息 + 同一个气泡内的思考阶段（answer-body 先隐藏）
  sess.messages.push({id:'U'+Date.now(),role:'user',text:q});
  const msgId='A'+Date.now();
  const answerMsg={id:msgId,role:'assistant',text:'',answer:{},vote:'',streaming:true,thinking:true};
  sess.messages.push(answerMsg);
  const thinkStart=Date.now();
  renderAsk();
  // 2) 并行：发起 API + 在同一个气泡内推进思考动画（至少 ~1.7s）
  const req=api('/api/ai/ask',{method:'POST',body:{question:q,answerMode:ASK_MODE}});
  const think=askRunThink(msgId,1700);
  let ans;
  try{
    ans=await req;
  }catch(e){
    await think;
    const i=sess.messages.findIndex(m=>m.id===msgId);
    if(i>=0)sess.messages.splice(i,1);
    saveSessions(ASK);renderAsk();
    toast('问答失败：'+e.message);
    ASK_BUSY=false;return;
  }
  await think; // 等思考阶段走完
  // 3) 折叠思考区、显示答案体（同一个气泡，答案顺着思考出来）
  answerMsg.thinking=false;answerMsg.answer=ans;answerMsg.text=ans.summary;
  ASK_STREAMING_ID=msgId;
  const box=document.getElementById('thinkBox_'+msgId);
  if(box){
    box.classList.remove('thinking');box.classList.add('folded');
    const ttl=box.querySelector('.ask-think-title');
    if(ttl)ttl.innerHTML=`<span class="ask-think-done">✓</span><b>已深度思考</b><span class="ask-think-timer">${((Date.now()-thinkStart)/1000).toFixed(1)}s</span><span class="ask-think-caret">▾</span>`;
    const steps=document.getElementById('thinkSteps_'+msgId);if(steps)steps.style.display='none';
  }
  const abody=document.getElementById('abody_'+msgId);if(abody)abody.style.display='';
  // 4) 逐字流式输出
  await askStreamAnswer(answerMsg,ans);
  // 5) 收尾：落盘（去掉 streaming 标记），恢复按钮
  ASK_STREAMING_ID=null;
  answerMsg.streaming=false;
  sess.updatedAt=Date.now();saveSessions(ASK);
  if(btn)btn.classList.remove('busy');
  ASK_BUSY=false;
}
const FB_REASONS=['答案不准确','出处页不对','内容不完整','表述不清','其他'];
// 局部更新投票按钮状态，不重渲染整块回答（避免回答区闪动/位移）
function applyVoteUI(msgId,vote){
  const box=document.querySelector('#msg_'+CSS.escape(msgId));
  if(!box)return;
  const btns=box.querySelectorAll('.ask-vote');
  // 按钮顺序：有帮助 / 需改进 / 复制
  if(btns[0])btns[0].classList.toggle('on',vote==='up');
  if(btns[1])btns[1].classList.toggle('on',vote==='down');
}
async function askVote(msgId,vote){
  const sess=ASK.find(s=>s.id===ASK_CUR);if(!sess)return;
  const m=sess.messages.find(x=>x.id===msgId);if(!m)return;
  if(vote==='down'){
    if(m.vote==='down'){m.vote='';saveSessions(ASK);applyVoteUI(msgId,'');toast('已取消反馈');return;}
    openFeedback(msgId);return;
  }
  // 有帮助：直接记录（仅局部更新按钮，回答内容保持不动）
  m.vote=m.vote==='up'?'':vote;saveSessions(ASK);applyVoteUI(msgId,m.vote);
  if(m.vote){
    try{await api('/api/ai/feedback',{method:'POST',body:{question:(sess.messages[0]||{}).text||'',vote:'up',userId:USER?USER.id:'',answer:(m.answer&&m.answer.summary)||''}});}catch(e){}
    toast('感谢反馈，已记录「有帮助」');
  }
}
/* 需改进：弹窗收集分类+描述 */
function openFeedback(msgId){
  window._fbMsgId=msgId;window._fbReason='';
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>反馈这个问题</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd">
      <div class="notice">请告诉我们哪里需要改进，帮助我们把回答做得更好。</div>
      <div class="field" style="margin-top:14px"><label>问题类型 <span class="req-star">*</span></label>
        <div class="fb-reasons">${FB_REASONS.map((r,i)=>`<button type="button" class="fb-reason ${i===0?'on':''}" data-r="${r}" onclick="pickFbReason('${r}')">${r}</button>`).join('')}</div></div>
      <div class="field"><label>具体描述</label><textarea id="fbDetail" class="fb-detail" rows="4" placeholder="例如：第 2 点答案应为 B，课件第 12 页写的是…"></textarea></div>
    </div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">取消</button><button class="btn btn-primary" onclick="submitFeedback()">提交反馈</button></div>`;
  window._fbReason=FB_REASONS[0];
  $('#modal').classList.remove('hidden');
}
function pickFbReason(r){
  window._fbReason=r;
  $$('.fb-reason').forEach(b=>b.classList.toggle('on',b.dataset.r===r));
}
async function submitFeedback(){
  const msgId=window._fbMsgId,reason=window._fbReason||FB_REASONS[0],detail=($('#fbDetail')&&$('#fbDetail').value.trim())||'';
  const sess=ASK.find(s=>s.id===ASK_CUR);if(!sess)return;
  const m=sess.messages.find(x=>x.id===msgId);if(!m)return;
  m.vote='down';saveSessions(ASK);closeModal();applyVoteUI(msgId,'down');
  try{await api('/api/ai/feedback',{method:'POST',body:{question:(sess.messages[0]||{}).text||'',vote:'down',userId:USER?USER.id:'',answer:(m.answer&&m.answer.summary)||'',reason,detail}});}catch(e){}
  toast('感谢反馈，我们会持续改进');
}
function askCopy(msgId){
  const sess=ASK.find(s=>s.id===ASK_CUR);if(!sess)return;
  const m=sess.messages.find(x=>x.id===msgId);if(!m||!m.answer)return;
  const a=m.answer;
  const txt=[a.summary,'',...(a.points||[]).map((p,i)=>`${i+1}. ${p.text}${p.page?'（第'+p.page+'页）':''}`),'','依据课件：'+(a.pages||[]).map(p=>'第'+p.page+'页').join('、')].join('\n');
  if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast('答案已复制')).catch(()=>toast('复制失败'));
  else toast('当前环境不支持复制');
}

/* ===== 网页自定义下拉（替换系统原生 select 菜单）===== */
function closeAllDropdowns(){document.querySelectorAll('.wsel.open').forEach(x=>x.classList.remove('open'));}
function enhanceSelects(root){
  const scope=root||document;
  scope.querySelectorAll('select:not([data-wsel])').forEach(sel=>{
    sel.setAttribute('data-wsel','1');
    sel.style.display='none';
    const opts=[...sel.options];
    const cur=opts.find(o=>o.selected)||opts[0];
    const wrap=document.createElement('div');wrap.className='wsel';
    const btn=document.createElement('div');btn.className='wsel-btn';
    const curLabel=cur?cur.textContent:'请选择';
    btn.innerHTML=`<span>${curLabel}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>`;
    const menu=document.createElement('div');menu.className='wsel-menu';
    menu.innerHTML=opts.map((o,i)=>`<div class="wsel-opt ${o.selected?'on':''}" data-i="${i}">${o.textContent}</div>`).join('');
    wrap.appendChild(btn);wrap.appendChild(menu);
    sel.parentNode.insertBefore(wrap,sel);
    btn.onclick=(e)=>{e.stopPropagation();const wasOpen=wrap.classList.contains('open');closeAllDropdowns();if(!wasOpen)wrap.classList.add('open');};
    menu.querySelectorAll('.wsel-opt').forEach(op=>{
      op.onclick=(e)=>{
        e.stopPropagation();
        const o=opts[+op.dataset.i];
        sel.value=o.value;
        btn.querySelector('span').textContent=o.textContent;
        menu.querySelectorAll('.wsel-opt').forEach(x=>x.classList.remove('on'));
        op.classList.add('on');
        wrap.classList.remove('open');
        // 触发原生 change（inline onchange 与 addEventListener 都会响应，只调一次）
        sel.dispatchEvent(new Event('change',{bubbles:true}));
      };
    });
  });
}
/* ===================== 消息通知（基于真实记录生成） ===================== */
/* 通知线性图标（stroke 风格），key 与各通知 ic 字段对应 */
const NOTICE_ICONS={
  login:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8-8-2z"/><path d="M11 13l10-10"/></svg>`,
  publish:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l9 5V6L6 11H4a1 1 0 0 0-1 1z"/><path d="M18 8a5 5 0 0 1 0 8"/><path d="M20.5 5.5a9 9 0 0 1 0 13"/></svg>`,
  exam:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M9 3v18"/><path d="M12.5 9h3.5M12.5 13h3.5"/><path d="M7.5 8.5l1 1 1.5-2"/></svg>`,
  practice:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z"/></svg>`,
  mistake:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 5h11l-2 3.5L16 12H5"/></svg>`,
  fav:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/></svg>`,
  system:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5C7 4.3 10 4.6 12 6c2-1.4 5-1.7 8-.5v13c-3-1.2-6-.9-8 .5-2-1.4-5-1.7-8-.5v-13z"/><path d="M12 6v13"/></svg>`
};
function noticeIcon(k){return NOTICE_ICONS[k]||NOTICE_ICONS.system;}
const NOTICE_READ_KEY='ipd_notice_read';
const NOTICE_PAGE_SIZE=3;
let NOTICE_LIST=[], NOTICE_OPEN=false, NOTICE_PAGE=1;
function noticeReadAt(){return Number(localStorage.getItem(NOTICE_READ_KEY)||0);}
function fmtDateTime(ts){
  const d=new Date(ts),p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function timeAgo(ts){
  const s=Math.floor((Date.now()-ts)/1000);
  if(s<60)return '刚刚';if(s<3600)return Math.floor(s/60)+' 分钟前';
  if(s<86400)return Math.floor(s/3600)+' 小时前';
  const d=new Date(ts);return (d.getMonth()+1)+'月'+d.getDate()+'日';
}
// 从真实练习/考试记录 + 错题/收藏，生成简短通知
async function buildNotices(){
  if(!USER)return [{type:'login',ic:'login',title:'欢迎使用 IPD 练考平台',desc:'登录后即可接收练习与考试结果提醒。',ts:Date.now(),page:'home'}];
  const uid=USER.id;
  const [recs,mis,favs,exams]=await Promise.all([
    api('/api/records?userId='+uid),
    api('/api/mistakes?userId='+uid).catch(()=>[]),
    api('/api/favorites?userId='+uid).catch(()=>[]),
    api(examsUrl()).catch(()=>[])
  ]);
  const list=[];
  // 考试发布提醒：按成员可见范围（已发布 + 部门匹配）生成
  (exams||[]).filter(x=>x.status==='published').forEach(x=>{
    const ts=new Date(x.publishedAt||x.createdAt).getTime();
    const stMap={upcoming:'即将开始',ongoing:'进行中',ended:'已结束',always:'长期开放'};
    const st=stMap[x.timeState]||'可参加';
    list.push({type:'publish',ic:'publish',title:'考试发布：'+x.title,
      desc:`面向${x.dept||'全部'} · ${x.duration||30}分钟 · ${st}，记得按时参加。`,ts,page:'exam'});
  });
  (recs||[]).slice(0,60).forEach(r=>{
    const exam=r.mode==='exam';
    const title=exam?'考试已完成':'练习已完成';
    const desc=exam
      ? `得分 ${Number.isFinite(r.score)?r.score:(r.right||0)*(Number(r.perScore)>0?Number(r.perScore):2)} 分 · 答对 ${r.right}/${r.total} · 正确率 ${r.rate}%`
      : `答对 ${r.right}/${r.total} · 正确率 ${r.rate}%${r.rate>=80?'，表现很棒！':'，继续加油！'}`;
    list.push({type:exam?'exam':'practice',ic:exam?'exam':'practice',title,desc,ts:new Date(r.createdAt).getTime(),page:'records'});
  });
  const unmastered=(mis||[]).filter(x=>!x.mastered).length;
  if(unmastered)list.push({type:'mistake',ic:'mistake',title:`错题本有 ${unmastered} 道待攻克`,desc:'及时复习错题，知识掌握更牢固。',ts:Date.now()-60000,page:'mistakes'});
  if((favs||[]).length)list.push({type:'fav',ic:'fav',title:`已收藏 ${favs.length} 道重点题`,desc:'收藏的题目可在「我的收藏」集中回看。',ts:Date.now()-120000,page:'favorites'});
  list.push({type:'system',ic:'system',title:`题库已更新至 ${META.total||0} 题`,desc:`覆盖 ${chapCountCn()} 大章节，支持按章节与题型定点练习。`,ts:Date.now()-86400000,page:'chapters'});
  return list.sort((a,b)=>b.ts-a.ts);
}
async function refreshNotice(){
  try{
    NOTICE_LIST=await buildNotices();
    const read=noticeReadAt();
    const unread=NOTICE_LIST.filter(n=>n.ts>read).length;
    const badge=$('#noticeBadge');
    if(badge){badge.textContent=unread>9?'9+':unread;badge.style.display=unread?'':'none';}
    if(NOTICE_OPEN)renderNoticePanel();
  }catch(e){/* 静默失败，不打扰主流程 */}
}
function renderNoticePanel(){
  const p=$('#noticePanel');if(!p)return;
  const read=noticeReadAt();
  const total=NOTICE_LIST.length, pages=Math.max(1,Math.ceil(total/NOTICE_PAGE_SIZE));
  if(NOTICE_PAGE>pages)NOTICE_PAGE=pages;
  const start=(NOTICE_PAGE-1)*NOTICE_PAGE_SIZE;
  const items=NOTICE_LIST.slice(start,start+NOTICE_PAGE_SIZE);
  p.innerHTML=`<div class="np-hd"><b>消息通知</b><button class="np-read" onclick="markNoticeRead(event)">全部已读</button></div>
    <div class="np-list">${total?items.map(n=>`<div class="np-item ${n.ts>read?'unread':''}" onclick="noticeGo('${n.page}',${n.ts})">
      <span class="np-ic t-${n.type}">${noticeIcon(n.ic)}</span>
      <div class="np-body"><b>${esc(n.title)}</b><p>${esc(n.desc)}</p><span class="np-time">${timeAgo(n.ts)}</span></div>
      ${n.ts>read?'<span class="np-dot"></span>':''}
    </div>`).join(''):'<div class="np-empty">暂无通知</div>'}</div>
    ${total>NOTICE_PAGE_SIZE?`<div class="np-page">
      <button class="np-pg-btn" ${NOTICE_PAGE<=1?'disabled':''} onclick="noticePage(-1,event)">‹ 上一页</button>
      <span class="np-pg-num">${NOTICE_PAGE} / ${pages}</span>
      <button class="np-pg-btn" ${NOTICE_PAGE>=pages?'disabled':''} onclick="noticePage(1,event)">下一页 ›</button>
    </div>`:''}
    <div class="np-ft">通知由你的真实练习与考试记录自动生成</div>`;
}
function noticePage(step,ev){
  if(ev)ev.stopPropagation();
  const pages=Math.max(1,Math.ceil(NOTICE_LIST.length/NOTICE_PAGE_SIZE));
  NOTICE_PAGE=Math.min(pages,Math.max(1,NOTICE_PAGE+step));
  renderNoticePanel();
}
function toggleNotice(ev){
  ev.stopPropagation();
  NOTICE_OPEN=!NOTICE_OPEN;
  $('#noticePanel').classList.toggle('open',NOTICE_OPEN);
  $('#noticeBell').classList.toggle('on',NOTICE_OPEN);
  if(NOTICE_OPEN){NOTICE_PAGE=1;renderNoticePanel();}
}
function markNoticeRead(ev){
  ev.stopPropagation();
  localStorage.setItem(NOTICE_READ_KEY,String(Date.now()+1000));
  const badge=$('#noticeBadge');if(badge)badge.style.display='none';
  renderNoticePanel();toast('已全部标记为已读');
}
function noticeGo(page,ts){
  localStorage.setItem(NOTICE_READ_KEY,String(Date.now()+1000));
  NOTICE_OPEN=false;$('#noticePanel').classList.remove('open');$('#noticeBell').classList.remove('on');
  refreshNotice();goPage(page);
}
document.addEventListener('click',e=>{
  if(NOTICE_OPEN&&!e.target.closest('#noticeWrap')){
    NOTICE_OPEN=false;$('#noticePanel').classList.remove('open');$('#noticeBell').classList.remove('on');
  }
});
document.addEventListener('click',closeAllDropdowns);

(async function init(){
  try{
    META=await api('/api/meta');
    await loadRoleCfg();updateUser();await render();refreshNotice();
  }catch(e){$('#main').innerHTML='<div class="empty">加载失败：'+e.message+'</div>';}
})();

/* ===== 卡片复习（轻量背基础）===== */
let CARD_STATE={cards:[],idx:0,flipped:false,chapter:'',type:'',selfAns:null,selfRight:null,offset:0,total:0};
async function loadCards(){
  const params=new URLSearchParams({userId:USER?USER.id:''});
  if(CARD_STATE.chapter)params.set('chapter',CARD_STATE.chapter);
  if(CARD_STATE.type)params.set('type',CARD_STATE.type);
  params.set('offset',String(CARD_STATE.offset));
  const d=await api('/api/cards?'+params);
  CARD_STATE.cards=d.cards;CARD_STATE.total=d.total||0;CARD_STATE.idx=0;CARD_STATE.flipped=false;CARD_STATE.selfAns=null;CARD_STATE.selfRight=null;
  return d;
}
async function renderCards(){
  CARD_STATE.offset=0;
  const d=await loadCards();
  if(!d.cards.length){$('#main').innerHTML='<div class="panel"><div class="empty">该筛选下暂无卡片</div></div>';return;}
  drawCard();
}

/* 卡片复习背景主题：10 套渐变 + 抽象装饰图案 */
const CARD_THEMES=[
  {g:['#eef2ff','#dbe4ff'], d:'dots',    c:'#a5b4fc'},
  {g:['#f3f0ff','#e6dcff'], d:'waves',   c:'#c4b5fd'},
  {g:['#ecfeff','#d3f3f7'], d:'circles', c:'#67e8f9'},
  {g:['#fff0f5','#ffdfec'], d:'stars',   c:'#f9a8d4'},
  {g:['#fff8e8','#ffedc4'], d:'grid',    c:'#fcd34d'},
  {g:['#eafaf1','#d2f3e0'], d:'leaves',  c:'#6ee7b7'},
  {g:['#f0f5ff','#e0ebff'], d:'triangles',c:'#93c5fd'},
  {g:['#f5f0ff','#e9dfff'], d:'bubbles', c:'#c4b5fd'},
  {g:['#fff4ec','#ffe4d2'], d:'rays',    c:'#fdba74'},
  {g:['#eef7f7','#d9eded'], d:'lines',   c:'#5eead4'},
];
function themeIndex(chapter){
  let h=0;for(let i=0;i<(chapter||'').length;i++)h=(h*31+chapter.charCodeAt(i))>>>0;
  return h%CARD_THEMES.length;
}
function cardDecorSVG(type,color){
  const c=color;
  const pats={
    dots:`<pattern id="pt" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.2" fill="${c}" opacity=".35"/></pattern><rect width="560" height="420" fill="url(#pt)"/>`,
    waves:`<path d="M0 60 Q70 20 140 60 T280 60 T420 60 T560 60" stroke="${c}" stroke-width="3" fill="none" opacity=".3"/><path d="M0 360 Q70 320 140 360 T280 360 T420 360 T560 360" stroke="${c}" stroke-width="3" fill="none" opacity=".25"/><path d="M0 210 Q70 170 140 210 T280 210 T420 210 T560 210" stroke="${c}" stroke-width="2" fill="none" opacity=".18"/>`,
    circles:`<circle cx="90" cy="80" r="60" fill="none" stroke="${c}" stroke-width="3" opacity=".3"/><circle cx="90" cy="80" r="38" fill="none" stroke="${c}" stroke-width="2" opacity=".25"/><circle cx="480" cy="350" r="80" fill="none" stroke="${c}" stroke-width="3" opacity=".25"/><circle cx="480" cy="350" r="50" fill="none" stroke="${c}" stroke-width="2" opacity=".2"/>`,
    stars:`<g fill="${c}" opacity=".35"><path d="M60 70 l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4z"/><path d="M500 100 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z"/><path d="M120 350 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z"/><circle cx="450" cy="340" r="4"/></g>`,
    grid:`<pattern id="gd" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0 L0 0 0 30" fill="none" stroke="${c}" stroke-width="1" opacity=".3"/></pattern><rect width="560" height="420" fill="url(#gd)"/>`,
    leaves:`<g fill="${c}" opacity=".28"><ellipse cx="70" cy="80" rx="34" ry="16" transform="rotate(-25 70 80)"/><ellipse cx="130" cy="60" rx="26" ry="12" transform="rotate(20 130 60)"/><ellipse cx="490" cy="350" rx="38" ry="18" transform="rotate(-20 490 350)"/></g>`,
    triangles:`<g fill="${c}" opacity=".25"><path d="M40 110 L80 40 L120 110Z"/><path d="M440 360 L480 290 L520 360Z"/><path d="M460 80 L490 30 L520 80Z"/></g>`,
    bubbles:`<g fill="${c}" opacity=".22"><circle cx="70" cy="90" r="34"/><circle cx="130" cy="50" r="18"/><circle cx="500" cy="330" r="46"/><circle cx="450" cy="380" r="22"/></g>`,
    rays:`<g stroke="${c}" stroke-width="4" opacity=".25"><path d="M60 60 L120 120"/><path d="M30 110 L110 150"/><path d="M110 30 L140 100"/><path d="M500 340 L440 290"/><path d="M530 300 L460 270"/></g>`,
    lines:`<g stroke="${c}" stroke-width="3" opacity=".28"><path d="M0 90 L560 30"/><path d="M0 130 L560 70"/><path d="M0 360 L560 300"/><path d="M0 400 L560 340"/></g>`
  };
  return `<svg class="card-decor" viewBox="0 0 560 420" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${pats[type]||pats.dots}</svg>`;
}

function drawCard(){
  const s=CARD_STATE,c=s.cards[s.idx];if(!c)return;
  const th=CARD_THEMES[themeIndex(c.chapter)];
  $('#main').innerHTML=`
    <div class="cards-head"><div><b>卡片复习</b></div></div>
    <div class="cards-toolbar">
      <select onchange="CARD_STATE.chapter=this.value;renderCards()" style="border:1.5px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;font-family:inherit">
        <option value="">全部章节</option>${META.chapters.map(x=>`<option ${CARD_STATE.chapter===x?'selected':''}>${x}</option>`).join('')}
      </select>
      <select onchange="CARD_STATE.type=this.value;renderCards()" style="border:1.5px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;font-family:inherit">
        <option value="">全部题型</option>${['single','multiple','judge','fill'].map(t=>`<option value="${t}" ${CARD_STATE.type===t?'selected':''}>${TYPE_NAME[t]}</option>`).join('')}
      </select>
    </div>
    ${cardStripHTML()}
    <div class="cards-layout">
    <div class="deck-wrap">
      <div class="deck">
        <div class="deck-stack"></div><div class="deck-stack"></div>
        <div class="card ${s.flipped?'flipped':''}" id="flipCard" onclick="flipCard()">
          <div class="card-face card-front" style="background:linear-gradient(155deg,${th.g[0]},${th.g[1]})">
            <div class="card-bg-decor">${cardDecorSVG(th.d,th.c)}</div>
            <div class="card-top"><span class="cnum">${s.idx+1} / ${s.cards.length}</span><span class="card-star ${c.favorited?'on':''}" onclick="event.stopPropagation();toggleCardFav()" title="收藏">${c.favorited?'★':'☆'}</span></div>
            <div class="card-body">
              <span class="ctype">${c.typeName} · ${c.chapter}</span>
              <div class="cq">${c.front}</div>
              <div class="hint">点击卡片翻面看答案 ↻</div>
            </div>
          </div>
          <div class="card-face card-back">
            <div class="card-top"><span class="cnum">答案与解析</span><span>${c.typeName}</span></div>
            <div class="card-body" style="justify-content:flex-start;padding-top:18px">
              <div class="lbl">正确答案</div><div class="ans">${c.answer}</div>
              <div class="exp">📖 考点解析：${stripPagePrefix(c.back)||'（该题为记忆卡，答案即上方内容）'}</div>
              <div class="src">📄 原文出处：${esc(c.sourceDoc||'课件')} · 第 ${c.page} 页 · ${c.chapter}</div>
            </div>
          </div>
        </div>
      </div>
      <div class="card-actions">
        <button class="btn" onclick="${s.idx===0&&s.offset>0?'prevGroup()':'prevCard()'}" ${s.idx===0&&s.offset===0?'disabled':''}>${s.idx===0&&s.offset>0?'← 上一组':'← 上一张'}</button>
        <button class="btn" onclick="flipCard()">翻面看答案</button>
        ${s.idx===s.cards.length-1&&s.offset+s.cards.length<s.total
          ?`<button class="btn btn-primary" onclick="nextGroup()">下一组 →</button>`
          :`<button class="btn btn-primary" onclick="nextCard()" ${s.idx===s.cards.length-1?'disabled':''}>下一张 →</button>`}
      </div>
    </div>
    <div class="selfcheck">
      <div class="sh"><span>自测一下</span><span style="font-size:10px;color:var(--ink3);font-weight:400">${c.type==='single'||c.type==='judge'?'单选':'可多选'}</span></div>
      <div class="sq">${c.front}</div>
      <div class="grid">${buildSelfOpts(c)}</div>
      ${selfResultHTML(c,s)}
      <div class="self-tips">
        <div class="st-line"><span class="st-ic">💡</span><b>本题提示</b></div>
        <p>${cardTip(c)}</p>
        <div class="st-meta"><span>📄 原文出处：${esc(c.sourceDoc||'课件')} · 第 ${c.page} 页</span><span>${c.chapter}</span></div>
      </div>
      <div class="self-progress"><div class="sp-bar"><i style="width:${Math.round((s.idx+1)/s.cards.length*100)}%"></i></div><span>本组进度 ${s.idx+1}/${s.cards.length}</span></div>
    </div>
    </div>
  </div>`;
  scrollStripToCurrent();
}
// 卡片足迹：当前缩略卡自动滚动跟随，保持在可视区域中央
function scrollStripToCurrent(){
  const strip=document.querySelector('.csp-strip');
  const cur=document.querySelector('.csp-item.current');
  if(!strip||!cur)return;
  // 用容器内相对位置计算，避免 scrollIntoView 带动整页纵向滚动
  const target=cur.offsetLeft-(strip.clientWidth-cur.offsetWidth)/2;
  strip.scrollTo({left:Math.max(0,target),behavior:'smooth'});
}
// 卡片足迹：统计 + 横向缩略卡带（可点击跳转，填满页面下方空白）
function cardStripHTML(){
  const s=CARD_STATE,seen=seenSet();
  const seenN=s.cards.filter(c=>seen.has(c.id)).length, favN=s.cards.filter(c=>c.favorited).length;
  const pct=s.cards.length?Math.round(seenN/s.cards.length*100):0;
  const grpCur=Math.floor(s.offset/25)+1, grpTotal=Math.max(1,Math.ceil(s.total/25));
  return `<div class="card-strip-panel">
    <div class="csp-head">
      <div class="csp-title"><div><b>卡片足迹 <span class="csp-group-badge">第 ${grpCur} / ${grpTotal} 组</span></b><span>题库共 ${META.total} 题 · 当前筛选 <em style="color:var(--blue);font-style:normal;font-weight:700">${s.total}</em> 题 · 每 25 张一组 · 点击缩略卡跳转</span></div></div>
      <div class="csp-stats">
        <div class="csp-stat"><b>${s.cards.length}</b><span>本组卡片</span></div>
        <div class="csp-stat"><b style="color:#0891b2">${s.total}</b><span>筛选总数</span></div>
        <div class="csp-stat seen"><b>${seenN}</b><span>已翻看</span></div>
        <div class="csp-stat fav"><b>${favN}</b><span>已收藏</span></div>
        <div class="csp-stat pct"><b>${pct}%</b><span>翻看率</span></div>
      </div>
    </div>
    <div class="csp-progress"><i style="width:${pct}%"></i></div>
    <div class="csp-strip">
      ${s.cards.map((c,i)=>{
        const isSeen=seen.has(c.id), cls=['csp-item',i===s.idx?'current':'',isSeen?'seen':'',c.favorited?'fav':''].filter(Boolean).join(' ');
        return `<div class="${cls}" id="strip_${i}" onclick="goCard(${i})" title="第 ${i+1} 张 · ${esc(c.chapter||'')}">
          <span class="csi-n">${i+1}</span>
          <span class="csi-mark">${isSeen?'✓':''}</span>
          ${c.favorited?'<span class="csi-fav">★</span>':''}
        </div>`;
      }).join('')}
    </div>
    <div class="csp-legend"><span><i class="lg cur"></i>当前卡片</span><span><i class="lg sn"></i>已翻看</span><span><i class="lg un"></i>未翻看</span><span class="csp-tip">💡 先自己想一想，再点卡片翻面对答案，记忆更牢</span></div>
  </div>`;
}
function cardTip(c){
  const t=(c.type||''),ch=c.chapter||'';
  let tip='';
  if(t==='judge')tip='判断题注意绝对化表述（"所有""必须""只能"），IPD 强调跨部门协同与分阶段决策，绝对化说法多半是错的。';
  else if(t==='multiple')tip='多选题宁可少选不要多选：先排除明显违背 IPD 原则的干扰项（如"单一部门决策""跳过评审"）。';
  else if(t==='fill')tip='填空题考术语和门禁名称，注意英文缩写大小写；拿不准就翻面看解析和课件原文。';
  else tip='单选题先看题干关键词：问"谁"找角色职责，问"阶段/门禁"找流程节点，问"全称"找术语表。';
  if(ch.indexOf('决策')>=0||ch.indexOf('DCP')>=0)tip+=' 本题涉及决策评审，记住 DCP 是决策、TR 是技术评审。';
  return tip;
}
function buildSelfOpts(c){
  if(c.type==='fill'&&!(c.options&&c.options.length)){
    return `<div class="self-fill"><input id="selfFill" type="text" placeholder="输入答案（如 CDCP）" autocomplete="off"
      onkeydown="if(event.key==='Enter')selfFillSubmit()"><button class="btn" onclick="selfFillSubmit()">提交答案</button></div>`;
  }
  let opts=[];
  if(c.type==='judge')opts=['正确','错误'];
  else if(c.type==='multiple'&&c.options&&c.options.length)opts=c.options;
  else if(c.options&&c.options.length)opts=c.options;
  else opts=['见解析'];
  const ans=c.answer;
  return opts.map((o,i)=>{
    const L=String.fromCharCode(65+i);
    let cls='';
    if(CARD_STATE.selfRight!==null){
      const isCorrect=String(ans).includes(L)||String(ans).includes(o)||ans===o;
      const isPicked=CARD_STATE.selfAns===L||CARD_STATE.selfAns===o;
      if(isCorrect)cls='right';else if(isPicked)cls='wrong';
    }
    return `<div class="so ${cls}" onclick="selfPick('${L}','${String(o).replace(/'/g,"\\'")}')"><b>${L}</b>${o}</div>`;
  }).join('');
}
// 自测反馈区：未作答时给引导，作答后给「你的答案 vs 正确答案」对照，填掉选项下方空白
function selfResultHTML(c,s){
  const targetIc=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>`;
  if(s.selfRight===null){
    return `<div class="self-result idle"><div class="sr-idle-ic">${targetIc}</div>
      <div class="sr-idle-txt"><b>先想一想，再点上方选项作答</b><span>作答后这里会立刻显示对错与正确答案对照</span></div>
      <span class="sr-idle-badge">待作答</span></div>`;
  }
  const ok=s.selfRight;
  const your=esc(String(s.selfAns||'—'));
  const right=esc(String(c.answer));
  const markIc=ok
    ?`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`
    :`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
  return `<div class="self-result ${ok?'ok':'no'}">
    <div class="sr-head"><span class="sr-mark">${markIc}</span><b>${ok?'回答正确':'回答错误'}</b><span class="sr-sub">${ok?'继续下一张，保持节奏':'对照正确答案，记住它'}</span></div>
    <div class="sr-cmp">
      <div class="sr-cmp-it"><span>你的答案</span><b class="${ok?'ok':'no'}">${your}</b></div>
      <div class="sr-cmp-it"><span>正确答案</span><b>${right}</b></div>
    </div>
  </div>`;
}
function selfFillSubmit(){
  const s=CARD_STATE,c=s.cards[s.idx];
  if(s.selfRight!==null)return;
  const input=$('#selfFill'),v=input&&input.value.trim();
  if(!v){toast('请先输入答案');if(input)input.focus();return;}
  selfPick('F',v);
}
function selfPick(L,text){
  const s=CARD_STATE,c=s.cards[s.idx];
  const n=v=>String(v==null?'':v).replace(/[\s，,。．.、；;：:（）()"'“”]/g,'').toLowerCase();
  const ans=n(c.answer);
  const right=ans.includes(n(text))||ans===n(L);
  s.selfAns=text;s.selfRight=right;drawCard();
  // 卡片自测也记入学习记录（source=cards），每题每次进入只记一条
  if(!s.loggedIds)s.loggedIds=new Set();
  if(!s.loggedIds.has(c.id)){
    s.loggedIds.add(c.id);
    const submitAns=c.type==='fill'?text:L;
    api('/api/practice/submit',{method:'POST',body:{userId:USER?USER.id:'',mode:'practice',source:'cards',answers:[{qid:c.id,answer:submitAns}]}})
      .catch(()=>{s.loggedIds.delete(c.id);});
  }
}
function flipCard(){
  CARD_STATE.flipped=!CARD_STATE.flipped;
  $('#flipCard')&&$('#flipCard').classList.toggle('flipped',CARD_STATE.flipped);
  // 累计翻卡计数（供"卡片达人"勋章使用）
  if(CARD_STATE.flipped){
    const n=Number(localStorage.getItem('ipd_cards_flipped')||0)+1;localStorage.setItem('ipd_cards_flipped',String(n));
    markCardSeen(CARD_STATE.cards[CARD_STATE.idx]&&CARD_STATE.cards[CARD_STATE.idx].id);
    updateStripItem(CARD_STATE.idx);
  }
}
function seenSet(){try{return new Set(JSON.parse(localStorage.getItem('ipd_cards_seen')||'[]'));}catch(e){return new Set();}}
function markCardSeen(id){if(!id)return;const s=seenSet();s.add(id);localStorage.setItem('ipd_cards_seen',JSON.stringify([...s]));}
function goCard(i){const s=CARD_STATE;if(i<0||i>=s.cards.length)return;s.idx=i;s.flipped=false;s.selfAns=null;s.selfRight=null;drawCard();}
function updateStripItem(i){
  const el=document.getElementById('strip_'+i);if(!el)return;
  const c=CARD_STATE.cards[i],sv=seenSet();
  el.classList.toggle('seen',!!c&&sv.has(c.id));
  el.classList.toggle('fav',!!c&&!!c.favorited);
  // 同步刷新统计数字与进度条
  const seenN=CARD_STATE.cards.filter(x=>sv.has(x.id)).length;
  const favN=CARD_STATE.cards.filter(x=>x.favorited).length;
  const pct=CARD_STATE.cards.length?Math.round(seenN/CARD_STATE.cards.length*100):0;
  const stats=document.querySelectorAll('.csp-stat b');
  if(stats.length>=4){stats[1].textContent=seenN;stats[2].textContent=favN;stats[3].textContent=pct+'%';}
  const bar=document.querySelector('.csp-progress i');if(bar)bar.style.width=pct+'%';
}
function nextCard(){const s=CARD_STATE;if(s.idx<s.cards.length-1){s.idx++;s.flipped=false;s.selfAns=null;s.selfRight=null;drawCard();}}
function prevCard(){const s=CARD_STATE;if(s.idx>0){s.idx--;s.flipped=false;s.selfAns=null;s.selfRight=null;drawCard();}}
/* 切换卡片组：一组 25 张 */
async function nextGroup(){const s=CARD_STATE;if(s.offset+s.cards.length>=s.total)return;s.offset+=25;await loadCards();drawCard();toast('已进入下一组卡片');}
async function prevGroup(){const s=CARD_STATE;if(s.offset<25)return;s.offset=Math.max(0,s.offset-25);await loadCards();drawCard();toast('已回到上一组卡片');}
async function toggleCardFav(){
  if(!needLogin())return;
  const s=CARD_STATE,c=CARD_STATE.cards[CARD_STATE.idx];
  const body={userId:USER.id,qid:c.id,source:'cards'};
  // 若刚做过自测，把「当时选的」一并存进收藏，便于以后回看
  if(s.selfAns){body.userAnswer=s.selfAns;body.right=!!s.selfRight;}
  const r=await api('/api/favorites/toggle',{method:'POST',body});
  c.favorited=r.favorited;toast(r.favorited?'已收藏':'已取消收藏');drawCard();
}
document.addEventListener('keydown',e=>{
  if(state.page!=='cards')return;
  if(e.key==='ArrowRight')nextCard();
  if(e.key==='ArrowLeft')prevCard();
  if(e.key===' '){e.preventDefault();flipCard();}
});

/* ===== 答题闯关（游戏化练习）===== */
const CHAL_KEY='ipd_challenge_progress';
const LEVEL_ICONS=['①','②','③','④','⑤','⑥','⑦'];
const LEVEL_DIFF=['入门','进阶','进阶','进阶','挑战','挑战','大师'];
const LEVEL_REWARD=['📘','💡','⚔️','🏅','💎','👑','🏆'];
// 精致玻璃挂锁 SVG（替换原 emoji 🔒），p 用于渐变 id 去重
function lockSVG(p){
  return `<svg class="mn-lock" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="lkBody${p}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f1f5ff"/><stop offset=".5" stop-color="#c7d2fe"/><stop offset="1" stop-color="#94a3d8"/>
      </linearGradient>
      <linearGradient id="lkShackle${p}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#94a3b8"/><stop offset=".45" stop-color="#f8fafc"/><stop offset="1" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <path d="M16 21 v-6 a8 8 0 0 1 16 0 v6" fill="none" stroke="url(#lkShackle${p})" stroke-width="4.6" stroke-linecap="round"/>
    <rect x="11.5" y="19.5" width="25" height="21" rx="6" fill="url(#lkBody${p})" stroke="#fff" stroke-width="1.6"/>
    <path d="M16 24 v13" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>
    <circle cx="24" cy="27.5" r="3.1" fill="#6b7bb5"/>
    <path d="M22.6 29.5 L21.6 35 h4.8 l-1-5.5 z" fill="#6b7bb5"/>
  </svg>`;
}
function loadChal(){try{return JSON.parse(localStorage.getItem(CHAL_KEY)||'{}');}catch(e){return {};}}
function saveChal(p){localStorage.setItem(CHAL_KEY,JSON.stringify(p));}
// 关卡状态：level1..7 -> {stars,bestRate,cleared}
let CHAL={level:0,questions:[],idx:0,lives:3,combo:0,correct:0,answered:false,finished:false};
function mapBackdropSVG(){
  // 游戏化闯关地图：星空网格 + 发光路径 + 浮空平台 + 宝箱 + 城堡 + 水晶 + 萤火虫（坐标 viewBox 0 0 1000 660）
  const ROAD='M120 560 C 220 560, 260 470, 340 470 C 430 470, 440 560, 540 540 C 640 520, 610 400, 710 380 C 810 360, 840 300, 900 200';
  return `<svg class="map-bg" viewBox="0 0 1000 660" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="space" x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0" stop-color="#dcd9f7"/><stop offset=".45" stop-color="#e6e6fb"/><stop offset="1" stop-color="#f0f3ff"/>
      </linearGradient>
      <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ded4ff"/></linearGradient>
      <linearGradient id="glow" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".5"/><stop offset="1" stop-color="#3b82f6" stop-opacity=".5"/></linearGradient>
      <linearGradient id="mtnFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9b0ec"/><stop offset="1" stop-color="#d7d2f6"/></linearGradient>
      <linearGradient id="mtnNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a99ce8"/><stop offset="1" stop-color="#cbc3f3"/></linearGradient>
      <radialGradient id="sun"><stop offset="0" stop-color="#c4b5fd" stop-opacity=".7"/><stop offset="1" stop-color="#c4b5fd" stop-opacity="0"/></radialGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="#a5b4fc" stop-opacity=".6"/><stop offset="1" stop-color="#a5b4fc" stop-opacity="0"/></radialGradient>
      <radialGradient id="tintIndigo"><stop offset="0" stop-color="#6d5fd0" stop-opacity=".26"/><stop offset="1" stop-color="#6d5fd0" stop-opacity="0"/></radialGradient>
      <radialGradient id="tintCyan"><stop offset="0" stop-color="#38a5d8" stop-opacity=".2"/><stop offset="1" stop-color="#38a5d8" stop-opacity="0"/></radialGradient>
      <radialGradient id="tintRose"><stop offset="0" stop-color="#c264c8" stop-opacity=".18"/><stop offset="1" stop-color="#c264c8" stop-opacity="0"/></radialGradient>
      <radialGradient id="vignette"><stop offset=".55" stop-color="#4a3f9e" stop-opacity="0"/><stop offset="1" stop-color="#4a3f9e" stop-opacity=".16"/></radialGradient>
      <radialGradient id="islandShade"><stop offset="0" stop-color="#5b4fb5" stop-opacity=".3"/><stop offset="1" stop-color="#5b4fb5" stop-opacity="0"/></radialGradient>
      <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0 L0 0 0 44" fill="none" stroke="#b9bff0" stroke-width="1" opacity=".34"/></pattern>
      <filter id="rshadow"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#5b4fb5" flood-opacity=".28"/></filter>
      <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
    </defs>
    <!-- 天空底 -->
    <rect width="1000" height="660" fill="url(#space)"/>
    <!-- 远景山峦剪影（两层，营造纵深）-->
    <path d="M0 250 Q120 150 240 220 T470 190 T700 230 T900 170 T1000 210 L1000 0 L0 0 Z" fill="url(#mtnFar)" opacity=".55"/>
    <path d="M0 300 Q90 220 210 280 T450 250 T680 285 T880 235 T1000 270 L1000 0 L0 0 Z" fill="url(#mtnNear)" opacity=".5"/>
    <!-- 多色氛围光斑：打破单一紫色 -->
    <ellipse cx="180" cy="140" rx="300" ry="230" fill="url(#tintIndigo)"/>
    <ellipse cx="820" cy="520" rx="320" ry="240" fill="url(#tintCyan)"/>
    <ellipse cx="560" cy="120" rx="260" ry="180" fill="url(#tintRose)"/>
    <ellipse cx="360" cy="600" rx="260" ry="170" fill="url(#tintIndigo)" opacity=".6"/>
    <!-- 网格 -->
    <rect width="1000" height="660" fill="url(#grid)"/>
    <!-- 星云光晕 -->
    <circle cx="880" cy="90" r="150" fill="url(#sun)"/><circle cx="120" cy="560" r="120" fill="url(#sun)" opacity=".7"/>
    <circle cx="500" cy="330" r="200" fill="url(#halo)" opacity=".35"/>
    <!-- 浮空岛底阴影：让路径区域像悬浮地块 -->
    <g opacity=".85">
      <ellipse cx="150" cy="600" rx="150" ry="42" fill="url(#islandShade)"/>
      <ellipse cx="430" cy="515" rx="170" ry="40" fill="url(#islandShade)"/>
      <ellipse cx="700" cy="430" rx="180" ry="44" fill="url(#islandShade)"/>
      <ellipse cx="900" cy="240" rx="120" ry="36" fill="url(#islandShade)"/>
    </g>
    <!-- 漂浮云朵 -->
    <g fill="#fff" opacity=".8" filter="url(#rshadow)" class="map-clouds">
      <g class="mcloud c-a"><ellipse cx="150" cy="90" rx="42" ry="18"/><ellipse cx="180" cy="82" rx="30" ry="22"/><ellipse cx="120" cy="84" rx="26" ry="16"/></g>
      <g class="mcloud c-b"><ellipse cx="600" cy="55" rx="34" ry="14"/><ellipse cx="628" cy="49" rx="24" ry="18"/></g>
      <g class="mcloud c-c"><ellipse cx="380" cy="230" rx="30" ry="12"/><ellipse cx="402" cy="225" rx="20" ry="15"/></g>
    </g>
    <!-- 蜿蜒发光路径（S形）：暗色底衬 + 发光 + 亮面 + 虚线 -->
    <path d="${ROAD}" fill="none" stroke="#5b4fb5" stroke-width="54" stroke-linecap="round" opacity=".14"/>
    <path d="${ROAD}" fill="none" stroke="url(#glow)" stroke-width="62" stroke-linecap="round" opacity=".45"/>
    <path d="${ROAD}" fill="none" stroke="url(#road)" stroke-width="40" stroke-linecap="round"/>
    <path d="${ROAD}" fill="none" stroke="#a5b4fc" stroke-width="3" stroke-dasharray="9 13" stroke-linecap="round" class="map-road-dash"/>
    <!-- 沿路径流动的能量光点 -->
    <g class="map-flow">
      <circle r="6" fill="#fff" filter="url(#soft)"><animateMotion dur="5s" repeatCount="indefinite" path="${ROAD}"/></circle>
      <circle r="3.5" fill="#8b5cf6"><animateMotion dur="5s" repeatCount="indefinite" path="${ROAD}"/></circle>
      <circle r="5" fill="#c4b5fd" filter="url(#soft)"><animateMotion dur="5s" begin="2.5s" repeatCount="indefinite" path="${ROAD}"/></circle>
    </g>
    <!-- 终点城堡 -->
    <g transform="translate(912 150)" filter="url(#rshadow)">
      <rect x="-30" y="-6" width="60" height="34" rx="6" fill="#ddd6fe"/>
      <rect x="-38" y="-30" width="18" height="30" rx="3" fill="#c4b5fd"/><rect x="20" y="-30" width="18" height="30" rx="3" fill="#c4b5fd"/>
      <rect x="-9" y="-46" width="18" height="46" rx="3" fill="#a78bfa"/>
      <path d="M-38 -30 L-29 -46 L-20 -30 Z M20 -30 L29 -46 L38 -30 Z M-9 -46 L0 -62 L9 -46 Z" fill="#7c3aed"/>
      <rect x="-5" y="-6" width="10" height="16" rx="5" fill="#7c3aed"/>
      <g class="castle-flag"><rect x="0" y="-62" width="2" height="16" fill="#6d28d9"/><path d="M2 -62 L16 -57 L2 -52 Z" fill="#fbbf24"/></g>
    </g>
    <!-- 浮空平台（关卡脚下的发光圆盘）-->
    <g class="map-platforms">
      <ellipse cx="150" cy="585" rx="46" ry="12" fill="#c7d2fe" opacity=".55"/>
      <ellipse cx="320" cy="498" rx="42" ry="11" fill="#c7d2fe" opacity=".5"/>
      <ellipse cx="430" cy="497" rx="42" ry="11" fill="#c7d2fe" opacity=".5"/>
      <ellipse cx="550" cy="565" rx="44" ry="11" fill="#c7d2fe" opacity=".5"/>
      <ellipse cx="690" cy="540" rx="42" ry="11" fill="#c7d2fe" opacity=".5"/>
      <ellipse cx="820" cy="405" rx="42" ry="11" fill="#c7d2fe" opacity=".5"/>
      <ellipse cx="900" cy="220" rx="44" ry="12" fill="#fbbf24" opacity=".45"/>
    </g>
    <!-- 宝箱（点缀在路径旁）-->
    <g transform="translate(255 510)" filter="url(#rshadow)" class="map-chest">
      <rect x="-16" y="-6" width="32" height="20" rx="3" fill="#fbbf24"/><path d="M-16 -6 Q0 -20 16 -6 Z" fill="#f59e0b"/>
      <rect x="-3" y="-4" width="6" height="10" rx="1" fill="#92400e"/>
    </g>
    <g transform="translate(765 300)" filter="url(#rshadow)" class="map-chest b">
      <rect x="-13" y="-5" width="26" height="16" rx="3" fill="#fbbf24"/><path d="M-13 -5 Q0 -17 13 -5 Z" fill="#f59e0b"/>
      <rect x="-2.5" y="-3" width="5" height="8" rx="1" fill="#92400e"/>
    </g>
    <!-- 水晶簇 -->
    <g filter="url(#rshadow)">
      <g transform="translate(60 420)" class="mcry"><path d="M0 22 L-14 -6 L0 -22 L14 -6 Z" fill="#a5b4fc" opacity=".9"/><path d="M0 22 L0 -22 L14 -6 Z" fill="#818cf8" opacity=".75"/></g>
      <g transform="translate(470 300)" class="mcry d2"><path d="M0 20 L-12 -4 L0 -18 L12 -4 Z" fill="#c4b5fd" opacity=".9"/><path d="M0 20 L0 -18 L12 -4 Z" fill="#a78bfa" opacity=".75"/></g>
      <g transform="translate(790 540)" class="mcry d3"><path d="M0 20 L-12 -4 L0 -18 L12 -4 Z" fill="#93c5fd" opacity=".9"/><path d="M0 20 L0 -18 L12 -4 Z" fill="#60a5fa" opacity=".75"/></g>
      <g transform="translate(230 200)" class="mcry d1"><path d="M0 16 L-9 -3 L0 -15 L9 -3 Z" fill="#c4b5fd" opacity=".8"/></g>
      <g transform="translate(660 170)" class="mcry d2"><path d="M0 16 L-9 -3 L0 -15 L9 -3 Z" fill="#a5b4fc" opacity=".8"/></g>
    </g>
    <!-- 萤火虫光点 + 星光 -->
    <g class="map-fireflies" fill="#a78bfa">
      <circle cx="240" cy="600" r="3"/><circle cx="400" cy="620" r="3"/><circle cx="660" cy="600" r="3"/>
      <circle cx="180" cy="300" r="3"/><circle cx="560" cy="180" r="3"/><circle cx="950" cy="420" r="3"/>
      <circle cx="330" cy="120" r="2.5"/><circle cx="720" cy="270" r="2.5"/><circle cx="850" cy="470" r="2.5"/>
    </g>
    <g fill="#a78bfa" opacity=".8" class="map-sparkles">
      <path d="M300 180 l0 12 M294 186 l12 0"/><path d="M700 110 l0 12 M694 116 l12 0"/>
      <path d="M520 400 l0 10 M515 405 l10 0"/><path d="M130 340 l0 10 M125 345 l10 0"/>
    </g>
    <!-- 暗角：四周压暗，聚焦中心路径，增强纵深 -->
    <rect width="1000" height="660" fill="url(#vignette)" pointer-events="none"/>
  </svg>`;
}

function renderChallenge(){
  const prog=loadChal(), chapters=META.chapters||[], N=chapters.length;
  const cleared=Object.values(prog).filter(x=>x.cleared).length;
  const totalStars=Object.values(prog).reduce((s,x)=>s+(x.stars||0),0);
  // 关卡点沿蜿蜒路径的坐标（百分比，与 SVG 路对应）；章节数变化时循环取模扩展
  const POINTS=[[15,85],[32,71],[43,72],[55,82],[69,78],[82,58],[90,30]];
  const COLORS=['#6366f1','#8b5cf6','#0891b2','#f59e0b','#ec4899','#10b981','#7c3aed'];
  const cyc=(arr,i)=>arr[i%arr.length];
  // 沿路径坐标：N 个关卡均匀插值铺满整条路径（N=7 时正好落在原 7 个点），避免取模导致重叠
  const pointAt=(i,total)=>{
    if(total<=1)return POINTS[0];
    const t=i/(total-1)*(POINTS.length-1),lo=Math.floor(t),hi=Math.min(POINTS.length-1,lo+1),f=t-lo;
    return [POINTS[lo][0]+(POINTS[hi][0]-POINTS[lo][0])*f,POINTS[lo][1]+(POINTS[hi][1]-POINTS[lo][1])*f];
  };
  // 判断章节是否无题（用于空关标注与跳过）
  const chapterEmpty=c=>{const ct=META.chapterTypeCounts&&META.chapterTypeCounts[c];return !ct||!((ct.single||0)+(ct.multiple||0)+(ct.judge||0)+(ct.fill||0));};
  // 当前关 = 第一个未通关且已解锁的关
  let currentIdx=-1;
  for(let i=0;i<N;i++){const unlocked=i===0||!!(prog['level'+i]&&prog['level'+i].cleared);if(unlocked&&!prog['level'+(i+1)]?.cleared){currentIdx=i;break;}}
  const nextChapter=currentIdx>=0?chapters[currentIdx]:'';
  $('#main').innerHTML=`
    <div class="chal-hero">
      <div class="chal-hero-l"><h2>★ 答题闯关</h2><p>${N} 大关卡对应 IPD 知识章节 · 每关 5 题 3 条命 · 全对拿 3 星 · 通关解锁下一关</p>
        <div class="chal-milestones">
          <span class="ms ${cleared>=Math.ceil(N*0.4)?'got':''}">🎖 ${Math.ceil(N*0.4)} 关 · 青铜徽章</span>
          <span class="ms ${cleared>=Math.ceil(N*0.7)?'got':''}">🏅 ${Math.ceil(N*0.7)} 关 · 白银徽章</span>
          <span class="ms ${cleared>=N?'got':''}">👑 ${N} 关 · 王者徽章</span>
        </div>
      </div>
      <div class="progress-ring">
        <svg class="pr-svg" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" class="pr-bg"/><circle cx="40" cy="40" r="34" class="pr-fg" style="stroke-dasharray:213.6;stroke-dashoffset:${213.6-213.6*cleared/Math.max(1,N)}"/></svg>
        <div class="pr-label"><b>${cleared}/${N}</b><span>已通关</span><span class="pr-star">★ ${totalStars}/${N*3}</span></div>
      </div>
    </div>
    ${cleared>=N&&N>0?'<div class="notice" style="margin-bottom:16px">🎉 恭喜全部通关！你已征服全部知识章节，去「模拟考试」检验成果吧。</div>':
      currentIdx>=0?`<div class="chal-next"><span class="cn-pulse"></span><b>下一站：第 ${currentIdx+1} 关 · ${nextChapter}</b><span>${chapterEmpty(nextChapter)?'该章节暂无题目，可跳过':'点击地图上闪烁的关卡开始挑战'} →</span>${chapterEmpty(nextChapter)?`<button class="cn-go" onclick="showEmptyChapter(${currentIdx+1},'${esc(nextChapter).replace(/'/g,"\\'")}')">跳过此关</button>`:`<button class="cn-go" onclick="startLevel(${currentIdx+1},'${esc(nextChapter).replace(/'/g,"\\'")}')">立即挑战</button>`}</div>`:''}
    <div class="chal-map">
      ${mapBackdropSVG()}
      <div class="map-inner">
        ${chapters.map((c,i)=>{
          const k='level'+(i+1),st=prog[k]||{};
          const unlocked=i===0||!!(prog['level'+i]&&prog['level'+i].cleared);
          const isCleared=!!st.cleared, isCurrent=i===currentIdx;
          const pt=pointAt(i,N), empty=chapterEmpty(c);
          const cls=[unlocked?'':'locked',isCleared?'cleared':'',isCurrent?'current':'',empty?'empty-chap':''].filter(Boolean).join(' ');
          const click=empty?`onclick="showEmptyChapter(${i+1},'${esc(c).replace(/'/g,"\\'")}')"`:unlocked?`onclick="startLevel(${i+1},'${esc(c).replace(/'/g,"\\'")}')"`:'';
          return `<div class="map-node ${cls}" style="left:${pt[0]}%;top:${pt[1]}%;--nc:${cyc(COLORS,i)}" ${click} title="${empty?c+'（暂无题目）':c}">
            ${isCurrent?'<span class="mn-start">'+(empty?'▶ 跳过':'▶ 挑战')+'</span>':''}
            ${isCleared?'<span class="mn-crown">👑</span>':''}
            <span class="mn-no">第 ${i+1} 关 · ${empty?'暂无题目':cyc(LEVEL_DIFF,i)}</span>
            <div class="mn-ring"></div>
            <div class="mn-badge">
              ${unlocked?`<span class="mn-icon">${empty?'⊘':cyc(LEVEL_ICONS,i)}</span>`:lockSVG(i)}
              <span class="mn-ripple"></span>
            </div>
            <b>${c}</b>
            <div class="mn-stars">${[1,2,3].map(n=>`<span class="${n<=(st.stars||0)?'on':''}">★</span>`).join('')}</div>
            <span class="mn-reward">${empty?'—':cyc(LEVEL_REWARD,i)}</span>
          </div>`;
        }).join('')}
        <div class="map-legend"><div><span class="lg-dot" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)"></span>可挑战　<span class="lg-dot" style="background:#fbbf24"></span>已通关（星星=评价）</div><div><span class="lg-dot" style="background:#cbd5e1"></span>未解锁 · 通关上一关后开启</div></div>
      </div>
    </div>`;
}

/* 空题章节：显示提示弹窗，可跳过（标记该关通关以解锁下一关） */
function showEmptyChapter(level,chapter){
  const hasNext=level<(META.chapters||[]).length;
  $('#modalBox').innerHTML=`<div class="modal-hd"><b>第 ${level} 关 · ${esc(chapter)}</b><span class="x" onclick="closeModal()">×</span></div>
    <div class="modal-bd"><div class="notice del-warn" style="border-color:#c7d2fe;background:#f5f7ff;color:var(--ink2)">
      <b>当前章节下暂无题目</b><div style="margin-top:6px">该章节还没有入库题目，暂时无法挑战。你可以跳过此关，继续后面的关卡。</div>
    </div></div>
    <div class="modal-ft"><button class="btn" onclick="closeModal()">返回地图</button><button class="btn btn-primary" onclick="skipChapter(${level},${hasNext},'${esc(chapter).replace(/'/g,"\\'")}')">跳过此关${hasNext?' →':''}</button></div>`;
  $('#modal').classList.remove('hidden');
}
function skipChapter(level,hasNext,chapter){
  const prog=loadChal(),key='level'+level;
  const old=prog[key]||{};
  prog[key]={stars:old.stars||0,bestRate:old.bestRate||0,cleared:true,skipped:true};
  saveChal(prog);closeModal();
  toast(hasNext?`已跳过「${chapter}」，下一关已解锁`:`已跳过「${chapter}」`);
  renderChallenge();
}
async function startLevel(level,chapter){
  const r=await api('/api/practice/paper',{method:'POST',body:{userId:USER?USER.id:'',chapter,counts:{single:1,multiple:1,judge:1,fill:2}}});
  let qs=r.paper;
  // 题库某章节可能题型不足，补足到5题
  if(qs.length<5){
    const more=await api('/api/practice/paper',{method:'POST',body:{chapter,counts:{single:5,multiple:5,judge:5,fill:5}}});
    const ids=new Set(qs.map(q=>q.id));
    qs=qs.concat(more.paper.filter(q=>!ids.has(q.id))).slice(0,5);
  }
  // 该章节确实无题：提示并可跳过，不进入答题
  if(!qs.length){showEmptyChapter(level,chapter);return;}
  CHAL={level,chapter,questions:qs.slice(0,5),idx:0,lives:3,combo:0,correct:0,answeredCount:0,answered:false,finished:false,sessionId:'CHAL-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase()};
  drawChalQ();
}
function exitChallenge(){
  if(typeof CHAL!=='undefined')CHAL=null;
  renderChallenge();
}
function drawChalQ(){
  const c=CHAL,q=c.questions[c.idx];if(!q){finishLevel();return;}
  const total=c.questions.length;
  const dots=Array.from({length:total},(_,i)=>{
    const cls=i<c.idx?'done':i===c.idx?'now':'';
    return `<span class="chal-dot ${cls}">${i<c.idx?'✓':i+1}</span>`;
  }).join('');
  const acc=c.idx?Math.round(c.correct/c.idx*100):0;
  const hue=[246,262,190,32,340,158,222][(c.level-1)%7];
  $('#main').innerHTML=`<div class="chal-play" style="--lv-h:${hue}">
    <div class="chal-glow"></div>
    <div class="chal-top"><div class="ct-left"><span class="lv-badge">${String(c.level).padStart(2,'0')}</span><span class="ct-level"><b>第 ${c.level} 关</b><em>${c.chapter}</em></span><button class="chal-exit" onclick="exitChallenge()" title="退出闯关">← 退出</button></div>
      <div class="lives">${[1,2,3].map(n=>`<span class="${n<=c.lives?'':'off'}">♥</span>`).join('')}</div>
      <div class="ct-right"><span class="combo">${c.combo>=2?'连击 '+c.combo:''}</span><span class="q-counter">${c.idx+1}<i>/</i>${total}</span></div></div>
    <div class="chal-body">
      <div class="chal-q">
        <div class="q-corner">Q${String(c.idx+1).padStart(2,'0')}</div>
        <span class="qtag">${q.typeName} · ${q.sourcePage?'出处 P'+q.sourcePage:'无原文出处'}</span>
        <div class="qtext">${q.question}</div>
        <div class="copts">${buildChalOpts(q)}</div>
        <div id="chalFb"></div>
      </div>
      <aside class="chal-side">
        <div class="cs-card">
          <div class="cs-hd">本关进度</div>
          <div class="chal-dots">${dots}</div>
          <div class="cs-prog"><i style="width:${Math.round(c.idx/total*100)}%"></i></div>
          <div class="cs-sub">已答 ${c.idx} / ${total} 题</div>
        </div>
        <div class="cs-card">
          <div class="cs-hd">闯关状态</div>
          <div class="cs-stat"><span>本关答对</span><b style="color:#0d9488">${c.correct} 题</b></div>
          <div class="cs-stat"><span>当前正确率</span><b style="color:#2563eb">${acc}%</b></div>
          <div class="cs-stat"><span>连击</span><b style="color:#e0761a">${c.combo>=2?'× '+c.combo:'—'}</b></div>
        </div>
        <div class="cs-card cs-rule">
          <div class="cs-hd">本关规则</div>
          <div>· 共 ${total} 题，3 条命</div>
          <div>· 答错扣 1 条命，连击可累积</div>
          <div>· 正确率 ≥60% 即通关解锁下一关</div>
        </div>
      </aside>
    </div>
  </div>`;
  if(q.type==='fill'){const fi=$('#chalFill');if(fi)setTimeout(()=>fi.focus(),60);}
}
function buildChalOpts(q){
  if(q.type==='fill'){
    return `<div class="chal-fill"><input id="chalFill" type="text" placeholder="输入答案，如 CDCP（大小写均可）" autocomplete="off"
      onkeydown="if(event.key==='Enter')chalFillSubmit()"><button class="btn btn-primary" onclick="chalFillSubmit()">确认作答</button></div>`;
  }
  const opts=q.options&&q.options.length?q.options:(q.type==='judge'?['正确','错误']:['见解析']);
  return opts.map((o,i)=>{
    const L=String.fromCharCode(65+i);
    return `<div class="copt" id="co_${i}" onclick="chalPick(${i},'${L}','${String(o).replace(/'/g,"\\'")}')"><span class="cl">${L}</span><span>${o}</span></div>`;
  }).join('');
}
async function chalFillSubmit(){
  const c=CHAL;if(c.answered)return;
  const input=$('#chalFill'),v=input&&input.value.trim();
  if(!v){toast('请先输入答案');if(input)input.focus();return;}
  const q=c.questions[c.idx];
  await chalAnswer(q,v,v);
}
async function chalPick(i,L,text){
  const q=CHAL.questions[CHAL.idx];
  await chalAnswer(q,q.type==='judge'?text:L,text,i);
}
async function chalAnswer(q,submitAns,pickedText,i){
  const c=CHAL;if(c.answered)return;c.answered=true;
  // 逐题交由后端判题（paper 不含答案，前端无法本地判）；后端按 sessionId 合并成同一条记录
  const r=await api('/api/practice/submit',{method:'POST',body:{userId:USER?USER.id:'',mode:'practice',source:'challenge',sessionId:c.sessionId,answers:[{qid:q.id,answer:submitAns}]}});
  // 合并会话后返回的是整条记录，需按本题 qid 取本次判题结果，不能取 answers[0]
  const judged=(r.answers||[]).find(a=>a.qid===q.id)||r.answers[0];
  const right=judged.right,correctAns=judged.correct;
  c.answeredCount++;
  if(right){c.correct++;c.combo++;}else{c.lives--;c.combo=0;}
  const el=i!=null?$('#co_'+i):null;if(el)el.classList.add(right?'right':'wrong');
  const fi=$('#chalFill');if(fi){fi.disabled=true;fi.classList.add(right?'right':'wrong');}
  const fb=$('#chalFb');
  const fbText=right?('✓ 答对！'+(c.combo>=2?' 连击 '+c.combo+' 🔥':'')):'✗ 答错，扣 1 条命';
  const answerLine=q.type==='fill'&&!right?`<div style="margin-top:4px;color:#b45309;font-weight:700">正确答案：${esc(Array.isArray(correctAns)?correctAns.join(' / '):String(correctAns||''))}</div>`:'';
  if(fb)fb.innerHTML=`<div class="chal-fb ${right?'ok':'no'}"><b>${fbText}</b>
    <div>${esc(q.explanation||'')}</div>${answerLine}</div>`;
  setTimeout(()=>{
    if(c.lives<=0){finishLevel(true);return;}
    c.idx++;c.answered=false;
    if(c.idx>=c.questions.length)finishLevel();else drawChalQ();
  },right?900:1500);
}
function finishLevel(failed){
  const c=CHAL,answeredN=c.answeredCount||c.questions.length,rate=Math.round(c.correct/answeredN*100);
  const stars=!failed?(rate===100?3:rate>=80?2:rate>=60?1:0):0;
  const cleared=!failed&&stars>=1;
  const prog=loadChal(),key='level'+c.level;
  const old=prog[key]||{};
  if(stars>(old.stars||0)||cleared){
    prog[key]={stars:Math.max(stars,old.stars||0),bestRate:Math.max(rate,old.bestRate||0),cleared:cleared||!!old.cleared};
    saveChal(prog);
  }
  c.finished=true;
  $('#main').innerHTML=`<div class="chal-play"><div class="panel chal-win">
    <div class="wstar">${failed?'💔':[1,2,3].map(n=>`<span style="color:${n<=stars?'#fbbf24':'#e2e8f0'}">★</span>`).join('')}</div>
    <h2>${failed?'生命耗尽，挑战失败':cleared?'闯关成功！':'再接再厉'}</h2>
    <p>答对 ${c.correct}/${answeredN} 题 · 正确率 ${rate}% · ${failed?'3 条命用完了，再来一次吧':cleared?(c.level<(META.chapters||[]).length?'已解锁下一关':'全部关卡通关！'):'答对 60% 以上即可通关'}</p>
    <div style="display:flex;gap:10px;justify-content:center">
      <button class="btn" onclick="render()">返回关卡地图</button>
      <button class="btn btn-primary" onclick="startLevel(${c.level},'${c.chapter}')">再挑战一次</button>
      ${cleared&&c.level<(META.chapters||[]).length?`<button class="btn btn-primary" onclick="startLevel(${c.level+1},'${esc((META.chapters||[])[c.level]||'').replace(/'/g,"\\'")}')">进入下一关 →</button>`:''}
    </div></div></div>`;
}
