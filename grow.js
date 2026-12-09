'use strict';
/* 또박(TTOBAK) — 성장 시스템
   연습 → 평가 → 개선 → 재도전 → 성장
   · 맞춤 추천: 지난 평가(항목별 점수)에서 약점을 찾아 미션과 난이도를 고른다
   · 목표·주간 계획: 목표를 정하면 요일별 미션 계획 (AI 연결 시 Claude가 짠다)
   · 일일 미션·스트릭 보상·스피치 레벨·배지·해금 아이템
   · 포트폴리오: 점수 변화, 항목별 성장, 녹음 비교, 면접·영어 답변 모음
   · 챌린지·커뮤니티: server.py의 SQLite에 저장 (공개 범위 선택, 피드백, 직업별 랭킹)
   기존 기록(st.history, st.sessions)과 녹음 저장(IndexedDB), 평가(evaluate)를 그대로 사용한다. */

const DAY_NAMES = ['월','화','수','목','금','토','일'];
const LVL_NAME = { easy:'입문', mid:'중급', hard:'실전' };
const dayIdxNow = () => (new Date().getDay() + 6) % 7;
const seedPick = (arr, seed, n) => { const r = rand(hashStr(seed)); return [...arr].map(v => [r(), v]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); };
const GROW = { fromRec:null };

// ───────────────────────── 약점별 훈련 미션 (난이도별) ─────────────────────────
const SKILLS = {
  pron:{ name:'발음', train:'발음 집중 훈련', icon:'🗣️', lv:{ easy:['anchor.breath.1','host.script.0'], mid:['weather.numbers.0','reporter.field.0','host.script.3'], hard:['anchor.news.1','weather.numbers.1','host.script.4'] } },
  speed_fast:{ name:'말하기 속도', train:'속도 조절 훈련 (천천히·또박또박)', icon:'🐢', lv:{ easy:['weather.script.0'], mid:['anchor.breath.0'], hard:['weather.numbers.1'] } },
  speed_slow:{ name:'말하기 속도', train:'말하기 속도 끌어올리기', icon:'🐇', lv:{ easy:['reporter.field.0'], mid:['anchor.news.0'], hard:['host.pitch.1'] } },
  tone:{ name:'억양·전달력', train:'억양·전달력 훈련', icon:'🎵', lv:{ easy:['anchor.tone.0','host.script.1'], mid:['anchor.tone.1','host.script.2'], hard:['weather.face.0'] } },
  logic:{ name:'논리성', train:'면접 답변 구조 연습', icon:'🧩', lv:{ easy:['job.personality.1'], mid:['job.intro.0','crew.intro.0','job.personality.0'], hard:['job.pt.0','job.situation.0'] } },
  persuasion:{ name:'설득력', train:'쇼호스트 판매 멘트 연습', icon:'🛍️', lv:{ easy:['host.pitch.1'], mid:['host.pitch.0','host.persuade.0'], hard:['host.price.0','host.persuade.1'] } },
  fit:{ name:'직무 적합성', train:'직무 연결 답변 연습', icon:'🎯', lv:{ easy:['crew.mind.0','job.duty.1','anchor.camera.1'], mid:['crew.intro.1','job.duty.0','reporter.field.1'], hard:['crew.airline.0','job.company.0','weather.camera.0'] } },
  situation:{ name:'상황 대처', train:'고객 응대 롤플레이', icon:'🎭', lv:{ easy:['crew.cabin.0','host.qa.0','reporter.interview.0'], mid:['crew.complaint.0','host.price.0','reporter.sudden.0','job.situation.0'], hard:['crew.emergency.0','host.live.0','job.pressure.0'] } },
  english:{ name:'영어 답변', train:'영어 면접 집중 훈련', icon:'🌐', lv:{ easy:['crew.english.0'], mid:['crew.english.1'], hard:['crew.english.2','crew.english.3'] } },
};
const ROLE_FOCUS = { anchor:['pron','tone','logic'], host:['persuasion','situation','tone'], reporter:['situation','tone','logic'],
  weather:['pron','tone','fit'], crew:['situation','english','logic'], job:['logic','fit','persuasion'] };
const STRONG = 90; // 이 점수 이상이면 약점으로 보지 않는다
const skillAllowed = k => (k !== 'english' || st.role === 'crew' || (st.goal && st.goal.id === 'english'))
  && (k !== 'situation' || ['crew','host','reporter','job'].includes(st.role));
function skillOfMission(id){ for (const k in SKILLS) if (Object.values(SKILLS[k].lv).flat().includes(id)) return k; return null; }

// 최근 평가에서 항목별 평균
function skillStats(n = 20){
  const E = (st.portfolio || []).filter(e => e.crit).slice(-n), acc = {};
  E.forEach(e => { for (const [k, v] of Object.entries(e.crit)) if (v != null) (acc[k] = acc[k] || []).push(v); });
  const out = {};
  for (const k in acc) out[k] = { avg:Math.round(avg(acc[k])), n:acc[k].length };
  const sp = E.filter(e => e.spm && e.ideal);
  const fast = sp.filter(e => e.spm > e.ideal[1]).length, slow = sp.filter(e => e.spm < e.ideal[0]).length;
  if (out.speed) out.speed.dir = fast > slow ? 'fast' : slow > fast ? 'slow' : null;
  return out;
}
// 원고를 보고 읽을 수 있는 연습인지 (읽기 미션, 모범 원고가 있는 말하기)
const scriptable = id => { const it = TRK[id]; return !!it && (it.type === 'read' || (it.type === 'speak' && !!it.model && !/\[|○/.test(it.model))); };
const roleItems = () => (TRACKS[st.role] || []).flatMap(md => md.items).filter(it => it.type !== 'interview');
// 추천은 항상 '내 직업' 연습에서만 고른다
function pickMission(key, lvl, skip){
  const order = [lvl, ...['easy','mid','hard'].filter(x => x !== lvl)];
  for (const l of order){
    const c = (SKILLS[key].lv[l] || []).filter(id => TRK[id] && TRK[id].role === st.role && !skip.has(id) && hasAccess(id));
    if (c[0]) return { id:c[0], lvl:l };
  }
  // 이 약점용 미션이 내 직업에 없으면, 내 직업 안에서 비슷한 연습으로 대신 (발음·속도·억양 → 원고 읽기, 내용 → 원고 있는 말하기)
  const pool = roleItems().filter(it => !skip.has(it.id) && hasAccess(it.id));
  const want = ['pron','tone','speed_fast','speed_slow'].includes(key) ? pool.filter(it => it.type === 'read')
    : key === 'situation' ? pool.filter(it => it.type === 'roleplay')
    : pool.filter(it => it.type === 'speak' && scriptable(it.id));
  const list = want.length ? want : pool.filter(it => scriptable(it.id));
  if (!list.length) return null;
  return { id:list[lvl === 'easy' ? 0 : lvl === 'mid' ? Math.floor(list.length / 2) : list.length - 1].id, lvl };
}
// 오늘의 원고: 내 직업의 '멘트 따라 읽기'에서 아직 안 한 것부터
function todayScript(skip){
  const items = roleItems().filter(it => scriptable(it.id) && hasAccess(it.id) && !skip.has(it.id));
  const ment = items.filter(it => it.mode === 'ment' || it.mode === 'script');
  return [...ment, ...items].find(it => st.done[it.id] == null) || ment[0] || items[0] || null;
}
// 오늘 원고를 다 읽었으면: 오늘 덜 읽은 것 → 점수가 낮은 것 순으로 다시 읽기 (원고가 끊기지 않게)
function nextScript(){
  const items = roleItems().filter(it => scriptable(it.id) && hasAccess(it.id));
  if (!items.length) return null;
  const n = {}; (st.portfolio || []).filter(e => dayKey(new Date(e.t)) === today()).forEach(e => { n[e.id] = (n[e.id] || 0) + 1; });
  return items.slice().sort((a, b) => (n[a.id] || 0) - (n[b.id] || 0) || (st.done[a.id] ?? -1) - (st.done[b.id] ?? -1))[0];
}
// 개인 맞춤 추천 — 점수가 낮은 항목 → 그 항목 훈련 미션 (점수대별 난이도)
function recommend(limit = 3, exclude = null){
  const S = skillStats(), focus = (st.goal && st.goal.focus) || [];
  const skip = new Set((st.portfolio || []).filter(e => dayKey(new Date(e.t)) === today()).map(e => e.id));
  if (exclude) skip.add(exclude);
  const weak = Object.entries(S).filter(([k]) => skillAllowed(k) && k !== 'face')
    .map(([k, v]) => ({ k, ...v, w:v.avg - (focus.includes(k) ? 8 : 0) })).sort((a, b) => a.w - b.w);
  const recs = [];
  for (const s of weak){
    if (recs.length >= limit) break;
    if (s.avg >= STRONG) continue;
    const key = s.k === 'speed' ? (s.dir === 'fast' ? 'speed_fast' : s.dir === 'slow' ? 'speed_slow' : null) : s.k;
    if (!key || !SKILLS[key] || recs.some(r => r.skill === key)) continue;
    const p = pickMission(key, s.avg < 60 ? 'easy' : s.avg < 80 ? 'mid' : 'hard', skip);
    if (!p) continue;
    skip.add(p.id);
    recs.push({ skill:key, id:p.id, lvl:p.lvl, data:true,
      reason: key.startsWith('speed') ? `최근 말하기 속도가 ${key === 'speed_fast' ? '빠른' : '느린'} 편이에요 (속도 평균 ${s.avg}점)` : `최근 ${s.n}회 ${SKILLS[key].name} 평균 ${s.avg}점` });
  }
  if (!recs.length){
    const t = todayScript(skip);
    if (t){ skip.add(t.id); recs.push({ skill:skillOfMission(t.id) || 'pron', id:t.id, lvl:'easy', data:false, reason:'오늘의 원고 — 실전 멘트를 또박또박 소리 내어 읽어 봐요' }); }
  }
  for (const k of [...focus, ...(ROLE_FOCUS[st.role] || [])]){
    if (recs.length >= limit) break;
    if (!SKILLS[k] || recs.some(r => r.skill === k) || !skillAllowed(k) || (S[k] && S[k].avg >= STRONG)) continue;
    const p = pickMission(k, 'easy', skip);
    if (!p) continue;
    skip.add(p.id);
    recs.push({ skill:k, id:p.id, lvl:p.lvl, data:false, reason:`${st.goal ? '목표' : myRole().name + ' 준비'}에 필요한 ${SKILLS[k].name}부터 다져요` });
  }
  // 첫 추천은 항상 원고를 보고 읽는 연습 (홈의 '지금 할 일' 버튼 → 바로 원고가 나오게)
  if (recs.length && !scriptable(recs[0].id)){
    const i = recs.findIndex(r => scriptable(r.id));
    if (i > 0) recs.unshift(recs.splice(i, 1)[0]);
    else { const t = todayScript(skip); if (t) recs.unshift({ skill:skillOfMission(t.id) || 'pron', id:t.id, lvl:'easy', data:false, reason:'오늘의 원고 — 실전 멘트를 또박또박 소리 내어 읽어 봐요' }); }
  }
  return recs.slice(0, limit);
}

// ───────────────────────── 목표 · 주간 학습 계획 ─────────────────────────
function goalPresets(){
  const c = companyOf(st.company), a = airlineOf(st.airline);
  return [
    { id:'company', title:`${c ? c.name : '희망 기업'} 취업 준비`, icon:c ? c.icon : '🏢', role:'job', focus:['logic','fit','persuasion'] },
    { id:'anchor_exam', title:'아나운서 공채 준비', icon:'🎙️', role:'anchor', focus:['pron','tone','logic'] },
    { id:'host_audition', title:'쇼호스트 오디션 준비', icon:'🛍️', role:'host', focus:['persuasion','situation','tone'] },
    { id:'crew_interview', title:`${a ? a.name : '항공사'} 승무원 면접 준비`, icon:'✈️', role:'crew', focus:['situation','english','logic'] },
    { id:'reporter_exam', title:'리포터 지원 준비', icon:'🎤', role:'reporter', focus:['situation','tone','logic'] },
    { id:'weather_exam', title:'기상캐스터 오디션 준비', icon:'🌤️', role:'weather', focus:['pron','tone','fit'] },
    { id:'english', title:'영어 면접 완성', icon:'🌐', focus:['english','logic'] },
    { id:'speech', title:'발표 및 스피치 역량 향상', icon:'📊', focus:['logic','tone','persuasion'] },
  ];
}
const GS = { pid:null, custom:'', dday:'', days:[0, 2, 4] };
function openGoal(){
  const g = st.goal;
  Object.assign(GS, g ? { pid:g.id, custom:g.custom ? g.title : '', dday:g.dday || '', days:[...g.days] }
    : { pid:(goalPresets().find(p => p.role === st.role) || {}).id || 'speech', custom:'', dday:'', days:[0, 2, 4] });
  goalRender();
}
function goalRender(){
  const pre = goalPresets(), sel = pre.find(p => p.id === GS.pid);
  const roleNote = sel && sel.role && sel.role !== st.role ? `<p class="note">이 목표를 고르면 연습 구성이 「${roleOf(sel.role).who}」 맞춤으로 바뀌어요.</p>` : '';
  const plan = st.plan && st.goal ? planListHTML() : '';
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button>
    <div class="eyebrow">🎯 나의 목표</div><h2>목표를 정하면 주간 계획을 짜 드려요</h2>
    <div class="goalgrid">${pre.map(p => `<button class="goalopt ${GS.pid === p.id ? 'on' : ''}" data-act="goalpick" data-id="${p.id}"><span>${p.icon}</span><b>${esc(p.title)}</b></button>`).join('')}
      <button class="goalopt ${GS.pid === 'custom' ? 'on' : ''}" data-act="goalpick" data-id="custom"><span>✏️</span><b>직접 입력</b></button></div>
    ${GS.pid === 'custom' ? `<input class="inp" id="gcustom" maxlength="30" placeholder="예) 공기업 PT 면접 합격" value="${esc(GS.custom)}">` : ''}
    ${roleNote}
    <div class="lbl">목표 날짜 (선택)</div><input class="inp" id="gdday" type="date" value="${esc(GS.dday)}">
    <div class="lbl">연습할 요일</div><div class="pills">${DAY_NAMES.map((d, i) => `<button class="pill ${GS.days.includes(i) ? 'on' : ''}" data-act="goalday" data-i="${i}">${d}</button>`).join('')}</div>
    <button class="btn green" style="margin-top:14px" data-act="goalsave">${st.goal ? '목표 저장하고 계획 다시 짜기' : '🎯 목표 설정하고 주간 계획 받기'}</button>
    <p class="sub" style="text-align:center;margin-top:6px">${AIX.on && ENT.premium ? '🤖 AI가 내 기록과 목표를 보고 계획을 짜요' : '📊 내 기록의 약점과 목표를 바탕으로 계획을 짜요'}${AIX.on && !ENT.premium ? ' · AI 계획은 프리미엄' : ''}</p>
    ${plan}`);
}
function candidateMissions(){
  const ids = new Set();
  (TRACKS[st.role] || []).forEach(md => md.items.forEach(it => ids.add(it.id)));
  ((st.goal && st.goal.focus) || []).forEach(k => SKILLS[k] && Object.values(SKILLS[k].lv).flat().forEach(id => ids.add(id)));
  return [...ids].filter(id => TRK[id]).map(id => {
    const k = skillOfMission(id), it = TRK[id];
    return { id, title:missionFor(id).title, mode:modeOf(it).name, type:it.type, skill:k ? SKILLS[k].name : modeOf(it).name, level:k ? Object.entries(SKILLS[k].lv).find(([, v]) => v.includes(id))[0] : 'mid' };
  });
}
function rulePlan(){
  const g = st.goal, days = [...g.days].sort((a, b) => a - b), recs = recommend(days.length);
  const used = new Set(), items = [], focus = g.focus.length ? g.focus : ROLE_FOCUS[st.role];
  days.forEach((d, i) => {
    let it = null;
    if (i === days.length - 1 && SIGNATURE[st.role] && ['job','crew'].includes(st.role) && hasAccess(SIGNATURE[st.role])) it = { id:SIGNATURE[st.role], reason:'한 주의 마무리는 실전 모의면접으로 점검해요' };
    if (!it){ const r = recs.find(x => !used.has(x.id)); if (r) it = { id:r.id, reason:`${r.reason} → ${SKILLS[r.skill].train} (${LVL_NAME[r.lvl]})` }; }
    if (!it){
      const k = focus[i % focus.length], p = SKILLS[k] && pickMission(k, i < 2 ? 'easy' : i < 4 ? 'mid' : 'hard', used);
      if (p) it = { id:p.id, reason:`목표에 필요한 ${SKILLS[k].name}을(를) ${LVL_NAME[p.lvl]} 단계로 연습해요` };
    }
    if (!it){ const n = nextTrackItem(st.role); it = { id:n.id, reason:'아직 해 보지 않은 연습이에요' }; }
    used.add(it.id); items.push({ day:d, id:it.id, reason:it.reason, done:false });
  });
  return { week:weekKey(), items, source:'rule', summary:`약점 보완 미션과 실전 연습을 섞어 주 ${days.length}회 계획했어요.` };
}
async function buildPlan(useAI){
  let plan = rulePlan();
  if (useAI && ENT.premium && await aiStatus()){ // AI 맞춤 계획은 프리미엄 (서버에서도 확인)
    try {
      const weak = Object.fromEntries(Object.entries(skillStats()).map(([k, v]) => [CRIT_NAMES[k] || k, v.avg]));
      const r = await aiCall('/api/ai/plan', { ck:st.customerKey, goal:st.goal.title, role:`${myRole().who} (${targetLabel()})`, dday:st.goal.dday || '', weak, days:st.goal.days, missions:candidateMissions() }, 90000);
      const items = (r.days || []).filter(d => TRK[d.mission_id]).map(d => ({ day:d.day, id:d.mission_id, reason:d.reason, done:false })).sort((a, b) => a.day - b.day);
      if (items.length) plan = { week:weekKey(), items, source:'ai', summary:r.summary };
    } catch (e) { plan.aiErr = e.message; }
  }
  st.plan = plan; save();
  return plan;
}
function ensurePlan(){ if (st.goal && (!st.plan || st.plan.week !== weekKey())){ st.plan = rulePlan(); save(); } }
function planListHTML(){
  const p = st.plan, di = dayIdxNow();
  return `<div class="card" style="margin-top:16px"><div class="row sp"><h3>📅 이번 주 학습 계획</h3><span class="tag ${p.source === 'ai' ? 'pro' : ''}">${p.source === 'ai' ? '🤖 AI 계획' : '📊 기록 기반'}</span></div>
    <p class="sub" style="margin-bottom:6px">${esc(p.summary || '')}</p>${p.aiErr ? `<p class="note">AI 계획을 받지 못해 기록 기반으로 짰어요. (${esc(p.aiErr)})</p>` : ''}
    ${p.items.map(it => { const m = missionFor(it.id);
      return `<button class="planrow ${it.done ? 'done' : ''} ${it.day === di ? 'today' : ''}" data-act="gplan" data-id="${it.id}">
        <span class="pd">${DAY_NAMES[it.day]}</span><span class="grow"><b>${esc(m.title)}</b><br><span class="sub">${esc(it.reason)}</span></span><span>${it.done ? '✅' : '▶'}</span></button>`; }).join('')}
    ${AIX.on && ENT.premium ? '<button class="btn ghost sm" style="margin-top:8px" data-act="planai">🤖 AI로 계획 다시 짜기</button>' : ''}</div>`;
}
// 준비 진도 = 직업 연습 완료율(절반) + 목표 핵심 역량 평균 점수(절반)
function prepProgress(){
  const items = (TRACKS[st.role] || []).flatMap(md => md.items).filter(it => it.type !== 'interview');
  const doneRate = items.length ? items.filter(it => (st.done[it.id] || 0) >= PASS).length / items.length : 0;
  const S = skillStats(), keys = ((st.goal && st.goal.focus) || ROLE_FOCUS[st.role] || []).filter(k => S[k]);
  const skill = keys.length ? avg(keys.map(k => S[k].avg)) / 100 : 0;
  return Math.round((doneRate * 0.5 + skill * 0.5) * 100);
}

// ───────────────────────── 일일 미션 · 스트릭 보상 ─────────────────────────
const DAILY_POOL = {
  rec:{ name:'맞춤 추천 학습 1개 완료', icon:'🎯', goal:1, test:e => e.fromRec },
  dq:{ name:'오늘의 면접 질문에 답하기', icon:'❓', goal:1, test:e => e.kind === 'daily_q' },
  min10:{ name:'10분 연습하기', icon:'⏱️', goal:600, value:() => st.secs[today()] || 0, fmt:v => `${Math.floor(v / 60)}/10분` },
  three:{ name:'연습 3회 하기', icon:'🔁', goal:3, test:e => !['iv_answer','challenge_submit'].includes(e.kind) },
  s75:{ name:'75점 이상 한 번 받기', icon:'💯', goal:1, test:e => e.total >= 75 && !['interview','challenge_submit'].includes(e.kind) },
  rp:{ name:'AI 역할극 1회 완주', icon:'🎭', goal:1, test:e => e.kind === 'roleplay', roles:['host','reporter','crew','job'] },
  iv:{ name:'모의면접 1회 완주', icon:'🏢', goal:1, test:e => e.kind === 'interview', roles:['crew','job'] },
  ch:{ name:'챌린지에 1회 제출', icon:'🏅', goal:1, test:e => e.kind === 'challenge_submit' },
};
const DAILY_REWARD = { xp:20, coins:15 }, CHEST = { xp:30, coins:50 };
function ensureDaily(){
  const t = today();
  if (st.daily && st.daily.day === t) return st.daily;
  const pool = Object.keys(DAILY_POOL).filter(k => k !== 'rec' && (!DAILY_POOL[k].roles || DAILY_POOL[k].roles.includes(st.role)));
  st.daily = { day:t, ids:['rec', ...seedPick(pool, t + st.customerKey, 2)], prog:{}, claimed:{}, chest:false };
  save();
  return st.daily;
}
const dailyVal = k => DAILY_POOL[k].value ? DAILY_POOL[k].value() : (st.daily.prog[k] || 0);
const dailyDone = k => dailyVal(k) >= DAILY_POOL[k].goal;
const STREAK_REWARDS = [{ d:3, coins:30 }, { d:7, coins:70, item:'bow' }, { d:14, coins:150 }, { d:30, coins:300 }, { d:50, coins:500 }, { d:100, coins:1000 }];
const nextStreakReward = () => STREAK_REWARDS.find(r => !(st.streakClaimed || []).includes(r.d));

// ───────────────────────── 스피치 레벨 · 배지 · 해금 아이템 ─────────────────────────
const SPEECH_LV = [
  { n:'새싹', e:'🌱', count:0, score:0 }, { n:'연습생', e:'🌿', count:5, score:50 }, { n:'준비생', e:'🌳', count:15, score:65 },
  { n:'실전형', e:'🎤', count:40, score:75 }, { n:'프로', e:'🏆', count:80, score:85 },
];
const speechScore = () => { const H = st.history.slice(-10); return H.length ? Math.round(avg(H.map(h => h.total))) : null; };
function growthRate(){
  const H = st.history; if (H.length < 4) return null;
  const k = Math.min(5, Math.floor(H.length / 2)), a = avg(H.slice(-k).map(h => h.total)), b = avg(H.slice(-2 * k, -k).map(h => h.total));
  return Math.round((a - b) / Math.max(b, 1) * 100);
}
function speechLevel(){
  const c = st.history.length, s = speechScore() || 0;
  let i = 0; SPEECH_LV.forEach((l, j) => { if (c >= l.count && s >= l.score) i = j; });
  const next = SPEECH_LV[i + 1];
  return { i, ...SPEECH_LV[i], next, c, s, prog:next ? Math.round((Math.min(c / next.count, 1) + Math.min(s / next.score, 1)) / 2 * 100) : 100 };
}
function growBadgeDefs(){
  const iv = org => st.sessions.filter(s => s.kind === 'interview' && s.org === org);
  return [
    ...SPEECH_LV.slice(1).map((l, i) => ({ id:`slv${i + 1}`, e:l.e, name:`스피치 레벨 ${l.n}`, how:`연습 ${l.count}회 · 최근 평균 ${l.score}점`, test:() => speechLevel().i >= i + 1 })),
    ...COMPANIES.map(c => ({ id:`iv_${c.id}`, e:c.icon, name:`${c.name} 면접 준비 완료`, how:`${c.name} 모의면접 2회 이상 · 평균 70점 이상`,
      test:() => iv(c.id).length >= 2 && avg(iv(c.id).map(s => s.total)) >= 70 })),
    ...AIRLINES.map(a => ({ id:`air_${a.id}`, e:a.icon, name:`${a.name} 면접 챌린지`, how:`${a.name} 면접 유형 3가지를 70점 이상으로 완주`,
      test:() => new Set(iv(a.id).filter(s => s.total >= 70).map(s => s.type)).size >= 3 })),
    { id:'plan_week', e:'📅', name:'주간 계획 완주', how:'한 주 학습 계획을 모두 완료', test:() => !!(st.plan && st.plan.items.length && st.plan.items.every(i => i.done)) },
    { id:'streak14', e:'☄️', name:'2주 연속 연습', how:'14일 연속 연습', test:() => st.bestStreak >= 14 },
    { id:'first_ch', e:'🏅', name:'첫 챌린지 도전', how:'챌린지에 답변 제출', test:() => !!st.gflags.challenged },
    { id:'feedback', e:'💬', name:'따뜻한 피드백', how:'다른 사람 답변에 피드백 남기기', test:() => !!st.gflags.commented },
  ];
}
// 해금 아이템 (app.js SHOP의 unlock 키)
function isUnlocked(key){
  if (!key) return true;
  if (key === 'air') return Object.keys(st.gbadges).some(k => k.startsWith('air_'));
  if (key === 'streak7') return st.badges.includes('streak7');
  return !!st.gbadges[key];
}
const UNLOCK_HOW = { slv2:'스피치 레벨 「준비생」 달성', air:'항공사 면접 챌린지 배지 1개 획득', streak7:'7일 연속 연습' };
function checkGrowBadges(){
  const got = [];
  growBadgeDefs().forEach(b => { if (!st.gbadges[b.id] && b.test()){ st.gbadges[b.id] = Date.now(); got.push(b); } });
  if (got.length){ save(); setTimeout(() => toast(`🏅 새 배지: ${got.map(b => b.name).join(', ')}`), 400); }
}

// ───────────────────────── 연습이 끝날 때마다 (모든 연습 흐름에서 호출) ─────────────────────────
function growAfter(e){
  e.fromRec = !!GROW.fromRec && GROW.fromRec === e.id;
  if (e.fromRec) GROW.fromRec = null;
  if (!e.noLog){
    const crit = e.ev ? Object.fromEntries(e.ev.crit.map(c => [c.key, c.score])) : (e.crit || null);
    st.portfolio.push({ t:Date.now(), kind:e.kind, id:e.id, title:e.title, total:e.total, crit,
      role:(e.m && e.m.role) || st.role, lang:(e.m && e.m.lang) || 'ko', q:e.q || (e.m && (e.m.prompt || e.m.text)) || '',
      text:String(e.text || '').slice(0, 3000), better:e.ev ? e.ev.better : '', recId:e.recId || null,
      org:e.org || null, orgName:e.orgName || null, ivKind:e.ivKind || null, type:e.type || null, qsrc:e.qsrc || null, follow:!!e.follow,
      spm:e.ev ? e.ev.r.spm : (e.spm || null), ideal:e.m ? e.m.ideal : null, mode:e.ev ? e.ev.mode : null });
    if (st.portfolio.length > 400) st.portfolio.splice(0, st.portfolio.length - 400);
  }
  const D = ensureDaily();
  D.ids.forEach(k => { const def = DAILY_POOL[k]; if (def.test && def.test(e)) D.prog[k] = (D.prog[k] || 0) + 1; });
  if (st.plan) st.plan.items.forEach(it => {
    const t = TRK[it.id];
    if (!it.done && (it.id === e.id || (t && t.type === 'interview' && e.kind === 'interview' && t.kind === e.ivKind))) it.done = true;
  });
  save();
  checkGrowBadges();
  syncProfile();
}
// 결과 화면 아래 "다음 할 일"
function nextStepHTML(curId){
  const r = recommend(1, curId)[0], D = ensureDaily(), dn = D.ids.filter(dailyDone).length;
  const plan = st.plan && st.plan.items.find(it => !it.done && it.id !== curId);
  return `<div class="card nextcard"><div class="eyebrow">▶ 다음 할 일 · 오늘의 미션 ${dn}/${D.ids.length}</div>
    ${r ? `<button class="btn green" data-act="grec" data-id="${r.id}">${SKILLS[r.skill].icon} ${esc(missionFor(r.id).title)} <small>(${LVL_NAME[r.lvl]})</small></button>
      <p class="sub" style="margin-top:6px">${esc(r.reason)} → ${SKILLS[r.skill].train}</p>` : ''}
    ${plan ? `<button class="ccard" style="margin:10px 0 0" data-act="gplan" data-id="${plan.id}"><span class="big">📅</span><span class="grow"><span class="t">이번 주 계획 · ${esc(missionFor(plan.id).title)}</span><br><span class="sub">${DAY_NAMES[plan.day]}요일 계획</span></span><span>▶</span></button>` : ''}
    <button class="btn ghost sm" style="margin-top:10px" data-act="gohome">🏠 홈에서 오늘 진행 상황 보기</button></div>`;
}

// ───────────────────────── 오늘의 면접 질문 ─────────────────────────
const ROLE_QS = {
  anchor:['아나운서가 되고 싶은 이유를 1분 동안 말해 보세요.','최근 가장 인상 깊게 본 뉴스와 그 이유는 무엇인가요?','생방송 중 원고가 사라진다면 어떻게 하시겠어요?','본인 목소리의 강점과 약점은 무엇인가요?'],
  host:['본인을 상품이라고 생각하고 30초 동안 판매해 보세요.','지금까지 산 물건 중 가장 만족한 상품을 추천해 보세요.','쇼호스트에게 가장 중요한 자질은 무엇이라고 생각하나요?','방송 중 상품 시연이 실패하면 어떻게 하시겠어요?'],
  reporter:['리포터로서 가장 취재하고 싶은 현장은 어디인가요?','인터뷰를 거절하는 시민을 어떻게 설득하시겠어요?','생방송 중 돌발 상황이 생긴다면 어떻게 대처할까요?','좋은 리포팅의 조건은 무엇이라고 생각하나요?'],
  weather:['기상캐스터에게 필요한 역량은 무엇인가요?','어려운 기상 용어 하나를 시청자에게 쉽게 설명해 보세요.','폭염 특보를 전할 때 무엇을 강조하시겠어요?','날씨 방송을 더 친근하게 만들 아이디어가 있나요?'],
};
function todayQuestion(){
  let pool;
  if (st.role === 'job') pool = ['personality','duty','situation','pressure'].flatMap(k => QBANK.company[k]).map(q => fillT(q));
  else if (st.role === 'crew') pool = ['intro','personality','cabin','complaint','emergency'].flatMap(k => QBANK.airline[k]).map(q => fillT(q));
  else pool = ROLE_QS[st.role] || ROLE_QS.anchor;
  return seedPick(pool, today() + st.role, 1)[0];
}
const dqDoneToday = () => (st.portfolio || []).filter(e => e.kind === 'daily_q' && dayKey(new Date(e.t)) === today()).pop();

// ───────────────────────── 홈 ─────────────────────────
function homeView(){
  const D = ensureDaily(); ensurePlan();
  const r = myRole(), g = st.goal, lv = speechLevel(), sc = speechScore(), gr = growthRate(), prep = prepProgress();
  const recs = recommend(3), di = dayIdxNow();
  const plan = st.plan, pDone = plan ? plan.items.filter(i => i.done).length : 0, pTot = plan ? plan.items.length : 0;
  // '지금 할 일'(연두색 버튼)은 항상 원고가 나오는 연습으로 — 오늘 계획이 역할극·면접이면 원고 추천으로 대신
  const todayPlan = plan && plan.items.find(i => i.day === di && !i.done && scriptable(i.id));
  const claimable = D.ids.find(k => dailyDone(k) && !D.claimed[k]);
  const sr = nextStreakReward(), srReady = sr && st.streak >= sr.d;
  // 지금 할 일 (우선순위: 받을 보상 → 오늘 계획 → 맞춤 추천)
  // 지금 할 일 = 누를 때마다 항상 원고 연습 (보상 받기는 아래 미션 카드의 '받기' 버튼에서)
  const sRec = recs.find(r => scriptable(r.id)), again = !todayPlan && !sRec && nextScript();
  const next = todayPlan ? { act:`data-act="gplan" data-id="${todayPlan.id}"`, t:`📅 오늘 계획: ${missionFor(todayPlan.id).title}` }
    : sRec ? { act:`data-act="grec" data-id="${sRec.id}"`, t:`${SKILLS[sRec.skill].icon} 추천: ${missionFor(sRec.id).title}` }
    : again ? { act:`data-act="gplan" data-id="${again.id}"`, t:`📄 다시 읽기: ${missionFor(again.id).title}` } : null;
  const dq = todayQuestion(), dqDone = dqDoneToday();
  const practiced = new Set(st.history.map(h => dayKey(new Date(h.t)))), wk = weekKey();
  const recent = (st.portfolio || []).filter(e => e.kind !== 'challenge_submit').slice(-3).reverse();
  const myCh = CHALLENGES.find(c => c.role === st.role), introCh = CHALLENGES[0];
  setTimeout(fillHomeChallenges, 0);
  return `
  <section class="hero compact">
    <div class="bubble" id="mbub">${esc(mascotLine())}</div>
    <button class="mbtn" data-act="poke" aria-label="또박이 쓰다듬기">${mascot(moodNow(), 120)}</button>
    <div style="font-weight:900">Lv.${level()} ${esc(formOf(activeFormId()).name)} <button class="btn ghost sm" style="padding:4px 10px;margin-left:4px" data-act="dexgo">📖 도감</button></div>
    <div class="bar" style="width:220px;margin:6px 0 2px"><i style="width:${st.xp % 100}%"></i></div>
    <div class="sub">다음 레벨까지 ${100 - st.xp % 100} XP</div>
  </section>
  ${next ? `<button class="btn green nextbtn" ${next.act}><small>▶ 지금 할 일</small>${esc(next.t)}</button>` : ''}

  <div class="card goal" style="--rc:${r.color}">
    <div class="row sp"><div><div class="eyebrow">${r.icon} 나의 목표${g && g.dday ? ` · ${ddayText(g.dday)}` : ''}</div><h3 style="margin:2px 0 0">${esc(g ? g.title : targetLabel())}</h3></div>
      <button class="btn ghost sm" data-act="goalopen">${g ? '계획 보기' : '목표 설정'}</button></div>
    <div class="kpis"><div><b>${sc ?? '–'}</b><span>나의 스피치 점수</span></div>
      <div><b class="${gr == null ? '' : gr >= 0 ? 'up' : 'down'}">${gr == null ? '–' : (gr >= 0 ? '▲ ' : '▼ ') + Math.abs(gr) + '%'}</b><span>지난 학습 대비</span></div>
      <div><b>${lv.e} ${lv.n}</b><span>스피치 레벨</span></div></div>
    <div class="prog"><span>준비 진도</span><div class="bar"><i style="width:${prep}%"></i></div><b>${prep}%</b></div>
    ${plan ? `<div class="prog"><span>이번 주 계획</span><div class="bar g"><i style="width:${pTot ? pDone / pTot * 100 : 0}%"></i></div><b>${pDone}/${pTot}</b></div>`
      : '<button class="btn sm" style="margin-top:8px" data-act="goalopen">🎯 목표 정하고 주간 계획 받기</button>'}
  </div>

  <div class="card"><div class="row sp"><h3>✅ 오늘의 미션</h3><span class="sub">하나에 +${DAILY_REWARD.xp}XP · +${DAILY_REWARD.coins}🪙</span></div>
    ${D.ids.map(k => { const d = DAILY_POOL[k], v = dailyVal(k), done = v >= d.goal, cl = D.claimed[k];
      return `<div class="dm ${cl ? 'claimed' : ''}"><span class="dmi">${cl ? '✅' : d.icon}</span><div class="grow"><b>${d.name}</b>
        <div class="bar ${done ? 'g' : ''}" style="height:8px;margin-top:4px"><i style="width:${Math.min(100, v / d.goal * 100)}%"></i></div></div>
        ${cl ? '<span class="sub">완료</span>' : done ? `<button class="btn sm" data-act="dclaim" data-k="${k}">받기</button>` : `<span class="sub">${d.fmt ? d.fmt(v) : `${v}/${d.goal}`}</span>`}</div>`; }).join('')}
    ${(() => { const sp = specialMission(); if (!sp) return ''; const open = hasAccess(sp.id), done = (st.done[sp.id] || 0) > 0 && open;
      // 카드 전체를 누르면 열기/도전 (작은 버튼만 눌러야 하는 불편 해소)
      const act = open ? `data-act="trk" data-id="${sp.id}"` : adLeft('mission') ? `data-act="adreward" data-r="mission" data-t="${sp.id}"` : '';
      const sub = ENT.premium ? '프리미엄 연습' : open ? '✅ 오늘 하루 열렸어요 · 눌러서 도전' : adLeft('mission') ? '프리미엄 연습 · 눌러서 광고(15초) 보고 오늘 하루 열기' : '오늘 특별 미션 광고를 이미 봤어요 · 내일 다시 열 수 있어요';
      return `<div class="dm special" ${act} ${act ? 'role="button" tabindex="0" style="cursor:pointer"' : ''}><span class="dmi">⭐</span><div class="grow"><b>특별 미션 · ${esc(missionFor(sp.id).title)}</b><br><span class="sub">${sub}</span></div>
        ${open ? `<button class="btn sm" data-act="trk" data-id="${sp.id}">${done ? '다시' : '도전'}</button>`
          : adLeft('mission') ? `<button class="btn sm" data-act="adreward" data-r="mission" data-t="${sp.id}">📺 열기</button>` : '<span class="sub">내일 다시</span>'}</div>`; })()}
    <div class="dm chest ${D.chest ? 'claimed' : ''}"><span class="dmi">${D.chest ? '🎉' : '🎁'}</span><div class="grow"><b>3개 모두 완료 보상</b><br><span class="sub">+${CHEST.xp}XP · +${CHEST.coins}🪙</span></div>
      ${D.chest ? '<span class="sub">받음</span>' : D.ids.every(k => D.claimed[k]) ? '<button class="btn sm" data-act="dchest">열기</button>' : `<span class="sub">${D.ids.filter(k => D.claimed[k]).length}/3</span>`}</div></div>

  <div class="card"><div class="row sp"><h3>${AIX.on ? '🤖 AI 맞춤 추천 학습' : '📊 나에게 맞춘 추천 학습'}</h3><span class="tag">${recs.some(x => x.data) ? '내 평가 기록 기반' : '목표 기반'}</span></div>
    ${recs.map((x, i) => { const m = missionFor(x.id);
      return `<button class="ccard reccard ${i ? '' : 'top'}" data-act="grec" data-id="${x.id}"><span class="big">${SKILLS[x.skill].icon}</span>
        <span class="grow"><span class="t">${esc(SKILLS[x.skill].train)}</span> <span class="tag lv-${x.lvl}">${LVL_NAME[x.lvl]}</span><br>
        <span class="sub">${esc(m.title)} · ${esc(x.reason)}</span></span><span>▶</span></button>`; }).join('')}</div>

  <div class="card dqcard"><div class="eyebrow">❓ 오늘의 면접 질문 · 🤖 AI 예상 질문</div><p class="dq">${esc(dq)}</p>
    ${dqDone ? `<p class="sub">오늘 답변 완료 · ${dqDone.total}점 <button class="btn ghost sm" data-act="dq">다시 답하기</button></p>` : '<button class="btn" data-act="dq">🎙️ 답변하기</button>'}</div>

  <div class="card"><div class="row sp"><h3>🔥 연속 학습 ${st.streak}일</h3><span class="sub">최고 ${st.bestStreak}일</span></div>
    <div class="days">${DAY_NAMES.map((n, i) => { const k = addDays(wk, i); return `<div class="day ${practiced.has(k) ? 'on' : ''} ${k === today() ? 'now' : ''}"><i>${practiced.has(k) ? '🔥' : ''}</i>${n}</div>`; }).join('')}</div>
    ${sr ? `<div class="dm" style="margin-top:10px"><span class="dmi">🎁</span><div class="grow"><b>${sr.d}일 연속 보상</b><br><span class="sub">🪙 ${sr.coins}${sr.item ? ' + 나비넥타이 해금' : ''}</span>
      <div class="bar" style="height:8px;margin-top:4px"><i style="width:${Math.min(100, st.streak / sr.d * 100)}%"></i></div></div>
      ${srReady ? `<button class="btn sm" data-act="sclaim" data-d="${sr.d}">받기</button>` : `<span class="sub">${st.streak}/${sr.d}</span>`}</div>` : ''}</div>

  <div class="card"><div class="row sp"><h3>🏅 진행 중인 챌린지</h3><button class="btn ghost sm" data-act="tab" data-v="battle">전체</button></div>
    ${[introCh, myCh].filter(Boolean).map(c => `<button class="ccard" data-act="chopen" data-k="${c.key}"><span class="big">${c.icon}</span><span class="grow"><span class="t">${c.name}</span>
      <span class="tag">${c.period === 'day' ? '오늘' : '이번 주'}</span><br><span class="sub" id="hch-${c.key}">참여 현황 불러오는 중…</span></span><span>›</span></button>`).join('')}</div>

  <div class="card"><div class="row sp"><h3>🕘 최근 연습 기록</h3><button class="btn ghost sm" data-act="pfgo">포트폴리오</button></div>
    ${recent.length ? recent.map(e => `<div class="qrow"><span class="tag">${kindLabel(e)}</span><span class="grow">${esc(e.title)}</span><b>${e.total}점</b></div>`).join('')
      : '<p class="sub">아직 기록이 없어요. 위의 추천 학습으로 시작해 보세요!</p>'}</div>

  <div class="pills" style="justify-content:center;margin:6px 0 14px">
    <button class="pill" data-act="cseg" data-v="duel">⚔️ 친구 대결</button><button class="pill" data-act="tab" data-v="course">🎯 전체 연습</button></div>`;
}
const ddayText = d => { const n = Math.ceil((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5); return n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : `D+${-n}`; };
const kindLabel = e => ({ interview:'🏢 면접', iv_answer:'🏢 면접', roleplay:'🎭 역할극', daily_q:'❓ 오늘의 질문', challenge:'🏅 챌린지', adventure:'🗺️ 모험' }[e.kind] || (e.lang === 'en' ? '🌐 영어' : '🎯 연습'));
async function fillHomeChallenges(){
  const els = CHALLENGES.map(c => [c, document.getElementById('hch-' + c.key)]).filter(x => x[1]);
  if (!els.length) return;
  try {
    const j = await cmGet('/api/community/challenges', { ids:els.map(([c]) => chId(c)).join(',') });
    els.forEach(([c, el]) => { const s = j[chId(c)] || {}; el.textContent = `${s.count || 0}명 참여${s.top != null ? ` · 최고 ${s.top}점` : ''}${s.mine != null ? ` · 내 최고 ${s.mine}점` : ' · 아직 도전 전'}`; });
  } catch { els.forEach(([, el]) => { el.textContent = '커뮤니티 서버에 연결하면 참여 현황이 보여요'; }); }
}

// ───────────────────────── 포트폴리오 ─────────────────────────
function lineChart(pts, opt = {}){
  if (pts.length < 2) return `<p class="sub">${opt.empty || '기록이 2개 이상 쌓이면 그래프가 그려져요.'}</p>`;
  const W = 320, H = opt.h || 110, xs = i => 14 + i * (W - 28) / (pts.length - 1), ys = v => H - 16 - v / 100 * (H - 30);
  const color = opt.color || '#FF9F1C';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || '점수 변화')}">
    <line x1="10" x2="${W - 10}" y1="${ys(PASS)}" y2="${ys(PASS)}" stroke="#F0E3BC" stroke-dasharray="4 4"/>
    <polyline points="${pts.map((p, i) => `${xs(i)},${ys(p.v)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${xs(i)}" cy="${ys(p.v)}" r="3.5" fill="#fff" stroke="${color}" stroke-width="2"><title>${esc(p.l)}: ${p.v}점</title></circle>`).join('')}
    <text x="12" y="${H - 2}" font-size="10" fill="#8B7E6A">${esc(pts[0].l)}</text><text x="${W - 12}" y="${H - 2}" font-size="10" fill="#8B7E6A" text-anchor="end">${esc(pts[pts.length - 1].l)}</text></svg>`;
}
function viewPortfolio(){
  const seg = st.pseg || 'grow';
  const segs = [['grow','📈 성장'],['rec','🎧 녹음'],['ans','📝 답변'],['badge','🏅 배지']];
  const body = { grow:pfGrow, rec:pfRec, ans:pfAns, badge:pfBadges }[seg]();
  return `<div class="seg sub2">${segs.map(([k, l]) => `<button data-act="pseg" data-v="${k}" class="${seg === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
}
function pfGrow(){
  const H = st.history, lv = speechLevel(), sc = speechScore(), gr = growthRate();
  const byDay = {}; H.forEach(h => { const k = dayKey(new Date(h.t)); (byDay[k] = byDay[k] || []).push(h.total); });
  const days = Object.keys(byDay).sort().slice(-30).map(k => ({ l:k.slice(5).replace('-', '/'), v:Math.round(avg(byDay[k])) }));
  const series = key => H.filter(h => h[key] != null).slice(-20).map(h => ({ l:new Date(h.t).toLocaleDateString('ko-KR', { month:'numeric', day:'numeric' }), v:h[key] }));
  const delta = s => s.length >= 4 ? Math.round(avg(s.slice(-3).map(p => p.v)) - avg(s.slice(0, 3).map(p => p.v))) : null;
  const crit = [['pron','발음','#1CB0F6'],['speed','말하기 속도','#58CC02'],['content','논리성','#9C6BFF']].map(([k, n, c]) => { const s = series(k), d = delta(s);
    return `<div class="card"><div class="row sp"><h3>${n} 성장</h3><b class="${d == null ? '' : d >= 0 ? 'up' : 'down'}">${d == null ? '' : (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + '점'}</b></div>${lineChart(s, { color:c, label:n + ' 성장' })}</div>`; }).join('');
  const roleRows = ROLES.map(r => { const E = st.portfolio.filter(e => e.role === r.id && e.kind !== 'challenge_submit'); if (!E.length) return '';
    const items = TRACKS[r.id].flatMap(md => md.items).filter(it => it.type !== 'interview'), done = items.filter(it => (st.done[it.id] || 0) >= PASS).length;
    return `<div class="qrow"><span style="font-size:22px">${r.icon}</span><span class="grow"><b>${r.name}</b><br><span class="sub">${E.length}회 · 평균 ${Math.round(avg(E.map(e => e.total)))}점 · 최고 ${Math.max(...E.map(e => e.total))}점</span>
      <div class="bar" style="height:7px;margin-top:4px"><i style="width:${done / items.length * 100}%"></i></div></span><span class="sub">연습 ${done}/${items.length}</span></div>`; }).join('');
  return `<div class="stats" style="margin-top:10px"><div class="stat"><b>${sc ?? '–'}</b><span>스피치 점수</span></div>
      <div class="stat"><b class="${gr == null ? '' : gr >= 0 ? 'up' : 'down'}">${gr == null ? '–' : (gr >= 0 ? '+' : '') + gr + '%'}</b><span>지난 학습 대비</span></div>
      <div class="stat"><b>${H.length}</b><span>총 연습</span></div></div>
    <div class="card"><div class="row sp"><h3>${lv.e} 스피치 레벨 · ${lv.n}</h3><span class="sub">${lv.next ? `다음: ${lv.next.e} ${lv.next.n}` : '최고 레벨!'}</span></div>
      <div class="bar" style="margin:6px 0"><i style="width:${lv.prog}%"></i></div>
      <p class="sub">${lv.next ? `연습 ${lv.c}/${lv.next.count}회 · 최근 평균 ${lv.s}/${lv.next.score}점` : '모든 단계를 달성했어요 🎉'}</p></div>
    <div class="card"><h3>📅 날짜별 점수 변화</h3>${lineChart(days, { label:'날짜별 평균 점수' })}</div>
    ${weaknessCard()}
    ${st.premium ? crit : `<div class="card lockbox"><div class="blur"><h3>발음 · 속도 · 논리성 성장 그래프</h3>${lineChart([{ l:'1', v:55 }, { l:'2', v:63 }, { l:'3', v:71 }, { l:'4', v:78 }])}</div>
      <div class="cover"><b>🔒 항목별 성장 그래프는 프리미엄</b><button class="btn sm" data-act="paywall">자세히 보기</button></div></div>`}
    <div class="card"><h3>💼 직업별 연습 결과</h3>${roleRows || '<p class="sub">직업별 연습을 하면 여기에 쌓여요.</p>'}</div>`;
}
function pfRec(){
  setTimeout(fillRecCompare, 0);
  return `<div class="card"><b>🎧 녹음 음성 비교 · 최근 ${ENT.premium ? '1년' : '1개월'}</b><p class="sub">연습 결과 화면에서 <b>💾 저장하기</b>를 누른 녹음만 이 기기에 저장돼요.
      ${ENT.premium ? '💎 프리미엄은 최근 1년 녹음을 비교할 수 있어요.' : '일반 무료·광고 보상은 최근 1개월 녹음을 비교해요. 💎 프리미엄은 최근 1년까지 비교할 수 있어요.'}</p>
      ${ENT.premium ? '' : '<button class="btn ghost sm" style="margin-top:8px" data-act="plans">이용권 비교 보기</button>'}</div>
    <div id="reccmp"><p class="sub">불러오는 중…</p></div>`;
}
async function fillRecCompare(){
  const el = $('#reccmp'); if (!el) return;
  let list = []; try { list = (await recAll()) || []; } catch {}
  if (!list.length){ el.innerHTML = `<div class="card"><p class="sub">아직 저장된 녹음이 없어요. 연습이 끝나면 결과 화면에서 💾 저장하기를 눌러 보세요.</p></div>`; return; }
  const since = Date.now() - recordDays() * 864e5, all = list.length, old = list.filter(r => r.t < since).length;
  list = list.filter(r => r.t >= since);
  const groups = {};
  list.forEach(r => { const k = r.mid || r.title; (groups[k] = groups[k] || []).push(r); });
  const cmpGroups = Object.values(groups).filter(g => g.length >= 2);
  const cmp = cmpGroups.map(g => { g.sort((a, b) => a.t - b.t); const a = g[0], b = g[g.length - 1], d = b.total - a.total;
    return `<div class="card cmp"><h3>${esc(b.title)}</h3><p class="sub">${g.length}번 녹음 · 처음과 최근 비교</p>
      <div class="cmprow"><div><span class="sub">처음 · ${new Date(a.t).toLocaleDateString('ko-KR')}</span><b>${a.total}점</b><button class="btn ghost sm" data-act="recplay" data-id="${a.id}">▶ 듣기</button></div>
        <div class="arrow ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}</div>
        <div><span class="sub">최근 · ${new Date(b.t).toLocaleDateString('ko-KR')}</span><b>${b.total}점</b><button class="btn ghost sm" data-act="recplay" data-id="${b.id}">▶ 듣기</button></div></div></div>`; }).join('');
  el.innerHTML = `${cmp || '<div class="card"><p class="sub">같은 연습을 두 번 이상 녹음하면 과거와 최근 목소리를 나란히 비교할 수 있어요.</p></div>'}
    ${old ? `<p class="note">📦 ${recordDays() === 365 ? '1년' : '1개월'}보다 오래된 녹음 ${old}개는 비교에서 빠졌어요${ENT.premium ? '' : ' · 💎 프리미엄은 최근 1년까지 비교해요'}.</p>` : ''}
    <div class="card"><div class="row sp"><h3>최근 ${recordDays() === 365 ? '1년' : '1개월'} 녹음 ${list.length}개${all > list.length ? ` <small class="sub">(전체 ${all}개)</small>` : ''}</h3><button class="btn ghost sm" data-act="delrecs">모두 삭제</button></div>
    <div class="reclist">${list.sort((a, b) => b.t - a.t).slice(0, 40).map(r => `<div class="r"><span class="grow"><b>${esc(r.title)}</b> · ${r.total}점<br>${new Date(r.t).toLocaleString('ko-KR')}</span>
      <button class="btn ghost sm" data-act="recplay" data-id="${r.id}">▶</button><button class="btn ghost sm" data-act="recdel" data-id="${r.id}">🗑</button></div>`).join('')}</div></div>`;
}
function pfAns(){
  const f = st.afilter || 'all';
  const F = { all:e => true, iv:e => e.kind === 'iv_answer', en:e => e.lang === 'en', rp:e => e.kind === 'roleplay', role:e => ['track','daily_q','challenge'].includes(e.kind) };
  const E = st.portfolio.filter(e => e.kind !== 'challenge_submit' && e.kind !== 'adventure' && F[f](e)).slice().reverse();
  const card = e => `<details class="ans"><summary><span class="tag">${kindLabel(e)}</span>${e.qsrc ? ` <span class="qbadge ${e.qsrc === 'verified' ? 'ok' : e.follow ? 'fu' : 'ai'}">${e.qsrc === 'verified' ? '✅ 기출' : e.follow ? '↪ 꼬리' : '🤖 예상'}</span>` : ''}
      <span class="grow">${esc(e.q ? e.q.slice(0, 60) : e.title)}</span><b>${e.total}점</b></summary>
    <p class="sub">${new Date(e.t).toLocaleString('ko-KR')} · ${esc(e.title)}${e.mode === 'ai' ? ' · 🤖 AI 평가' : ''}</p>
    ${e.q ? `<p class="aq">Q. ${esc(e.q)}</p>` : ''}<p class="at">${esc(e.text || '')}</p>
    ${e.crit ? `<div class="pills">${Object.entries(e.crit).filter(([, v]) => v != null).map(([k, v]) => `<span class="pill ${v >= 75 ? 'good' : v < PASS ? 'bad' : ''}">${CRIT_NAMES[k] || k} ${v}</span>`).join('')}</div>` : ''}
    ${e.better ? `<p class="sub" style="margin-top:6px"><b>✨ 더 나은 답변</b><br>${esc(e.better)}</p>` : ''}</details>`;
  let list;
  if (f === 'iv'){
    const groups = {}; E.forEach(e => { const k = e.orgName || '기타'; (groups[k] = groups[k] || []).push(e); });
    list = Object.entries(groups).map(([org, g]) => `<h3 style="margin:14px 0 6px">${esc(org)} · 답변 ${g.length}개 · 평균 ${Math.round(avg(g.map(e => e.total)))}점</h3>${g.map(card).join('')}`).join('');
  } else list = E.slice(0, 60).map(card).join('');
  return `<div class="pills" style="margin:10px 0">${[['all','전체'],['iv','🏢 기업·항공사 면접'],['en','🌐 영어'],['rp','🎭 역할극'],['role','💼 직업별 연습']].map(([k, l]) =>
      `<button class="pill ${f === k ? 'on' : ''}" data-act="afilter" data-v="${k}">${l}</button>`).join('')}</div>
    ${list || '<div class="card"><p class="sub">아직 이 분류의 답변이 없어요.</p></div>'}`;
}
function pfBadges(){
  const G = growBadgeDefs();
  return `<div class="card"><h3>🏅 성장 배지 ${Object.keys(st.gbadges).length}/${G.length}</h3><div class="badges">${G.map(b => `<div class="badge ${st.gbadges[b.id] ? '' : 'off'}" title="${esc(b.how)}"><span class="e">${b.e}</span>${esc(b.name)}<small>${esc(b.how)}</small></div>`).join('')}</div></div>
    <div class="card"><h3>🐥 배지</h3><div class="badges">${BADGES.map(b => `<div class="badge ${st.badges.includes(b.id) ? '' : 'off'}"><span class="e">${b.e}</span>${b.name}</div>`).join('')}</div></div>
    ${proSessionsCard()}`;
}

// 개인 취약점 분석 (프리미엄): 항목별 평균·최근 추세·다음 훈련
function weaknessCard(){
  const S = skillStats(30), E = (st.portfolio || []).filter(e => e.crit);
  const rows = Object.entries(S).filter(([k]) => CRIT_NAMES[k] && k !== 'face').sort((a, b) => a[1].avg - b[1].avg);
  if (!rows.length) return `<div class="card"><h3>🔍 나의 취약점 분석</h3><p class="sub">직업별 연습을 하면 항목별 강점과 약점을 분석해 드려요.</p></div>`;
  const trend = k => { const v = E.map(e => e.crit[k]).filter(x => x != null); if (v.length < 4) return null; const h = Math.floor(v.length / 2); return Math.round(avg(v.slice(h)) - avg(v.slice(0, h))); };
  const body = rows.map(([k, v], i) => { const t = trend(k), key = k === 'speed' ? (v.dir ? `speed_${v.dir}` : null) : k, weak = v.avg < STRONG, mark = weak && i < 2;
    return `<div class="wk ${mark ? 'weak' : ''}"><div class="row sp"><b>${mark ? '⚠️ ' : ''}${CRIT_NAMES[k]}</b><span><b>${v.avg}점</b>${t == null ? '' : ` <span class="${t >= 0 ? 'up' : 'down'}">${t >= 0 ? '▲' : '▼'}${Math.abs(t)}</span>`}</span></div>
      <div class="bar" style="height:7px;margin:4px 0"><i style="width:${v.avg}%"></i></div>
      <p class="sub">${v.n}회 평가${weak && SKILLS[key] ? ` · 추천 훈련: ${SKILLS[key].train}` : ''}</p></div>`; }).join('');
  return ENT.premium ? `<div class="card"><h3>🔍 나의 취약점 분석</h3><p class="sub" style="margin-bottom:6px">최근 30회 평가 기준 · 낮은 순서</p>${body}</div>`
    : `<div class="card lockbox"><div class="blur"><h3>🔍 나의 취약점 분석</h3>${body}</div>
        <div class="cover"><b>🔒 개인 취약점 분석은 프리미엄</b><button class="btn sm" data-act="plans">플랜 보기</button></div></div>`;
}

// ───────────────────────── 챌린지 · 커뮤니티 (server.py SQLite) ─────────────────────────
const CHALLENGES = [
  { key:'intro', period:'day', name:'오늘의 1분 자기소개', icon:'🙋', role:null,
    m:{ type:'speak', title:'1분 자기소개 챌린지', prompt:'1분 동안 나를 소개해 보세요. 듣는 사람이 기억할 한 문장을 꼭 넣어 보세요!', time:[40, 75], ideal:[260, 340] } },
  { key:'news', period:'week', name:'아나운서 뉴스 리딩', icon:'📰', role:'anchor', track:'anchor.news.0' },
  { key:'sell', period:'week', name:'쇼호스트 상품 판매', icon:'🛍️', role:'host', track:'host.pitch.0' },
  { key:'interview', period:'week', name:'리포터 현장 인터뷰', icon:'🎤', role:'reporter',
    m:{ type:'speak', title:'현장 인터뷰 챌린지', prompt:'봄꽃 축제 현장에서 시민 한 명에게 인터뷰를 요청하고, 질문 두 개를 자연스럽게 이어 가 보세요. (시민의 대답은 상상해서 짧게 넣어도 좋아요)', time:[25, 60], ideal:[280, 360], role:'reporter' } },
  { key:'weather', period:'week', name:'기상캐스터 원고 리딩', icon:'🌤️', role:'weather', track:'weather.script.0' },
  { key:'crew_en', period:'week', name:'승무원 영어 면접', icon:'🌐', role:'crew', track:'crew.english.0' },
];
const chId = c => `${c.key}@${c.period === 'day' ? today() : weekKey()}`;
const chOf = key => CHALLENGES.find(c => c.key === key);
function chMission(c){
  const base = c.track ? missionFor(c.track) : { id:'ch:' + c.key, role:st.role, ...c.m };
  return { ...base, kind:'challenge', challenge:chId(c), group:`🏅 ${c.name}` };
}
// 서버(또박 실행.bat)로 열면 server.py에, 서버 없이 열면(파일·GitHub Pages) 이 기기 저장소에 같은 규칙으로 저장
let CM_LOCAL = false;
async function cmGet(path, params = {}){
  const q = { ...params, ck:st.customerKey };
  if (CM_LOCAL || ENT.offline) return cmLocal('GET', path, q);
  let r; try { r = await fetch(`${path}?${new URLSearchParams(q)}`, { cache:'no-store' }); } catch { CM_LOCAL = true; return cmLocal('GET', path, q); }
  const j = await r.json().catch(() => null);
  if (!j){ CM_LOCAL = true; return cmLocal('GET', path, q); } // 서버가 없는 곳(정적 호스팅)
  if (!r.ok) throw new Error(j.message || '요청을 처리하지 못했어요');
  return j;
}
async function cmPost(path, body){
  const b = { ...body, ck:st.customerKey, name:st.name, role:st.role };
  if (CM_LOCAL || ENT.offline) return cmLocal('POST', path, b);
  let r; try { r = await fetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(b) }); } catch { CM_LOCAL = true; return cmLocal('POST', path, b); }
  const j = await r.json().catch(() => null);
  if (!j){ CM_LOCAL = true; return cmLocal('POST', path, b); }
  if (!r.ok) throw new Error(j.message || '요청을 처리하지 못했어요');
  return j;
}
const CM_KEY = 'ttobak.cm';
function cmLoad(){ let s; try { s = JSON.parse(localStorage.getItem(CM_KEY)) || {}; } catch { s = {}; }
  s.entries = s.entries || []; s.comments = s.comments || []; s.questions = s.questions || []; s.likes = s.likes || []; s.users = s.users || {}; s.seq = s.seq || 1; return s; }
function cmSave(s){
  try { localStorage.setItem(CM_KEY, JSON.stringify(s)); }
  catch { s.entries.forEach(e => { e.audio = null; }); localStorage.setItem(CM_KEY, JSON.stringify(s)); toast('저장 공간이 부족해 음성은 저장하지 못했어요.'); }
}
const cmWeekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
function cmLocal(method, path, b){
  const s = cmLoad(), ck = b.ck, bad = m => { throw new Error(m); };
  const best = cid => { const m = {}; s.entries.filter(e => e.challenge === cid).forEach(e => { const o = m[e.ck]; if (!o || e.score > o.score || (e.score === o.score && e.id > o.id)) m[e.ck] = e; }); return Object.values(m); };
  if (method === 'GET') switch (path){
    case '/api/community/league': return { rows:Object.entries(s.users).filter(([, u]) => u.role === b.role && u.week === b.week && u.xp > 0)
      .sort((x, y) => y[1].xp - x[1].xp).map(([k, u]) => ({ name:u.name, xp:u.xp, me:k === ck })) };
    case '/api/community/challenges': { const out = {};
      (b.ids || '').split(',').filter(Boolean).forEach(cid => { const E = s.entries.filter(e => e.challenge === cid), M = E.filter(e => e.ck === ck);
        out[cid] = { count:new Set(E.map(e => e.ck)).size, top:E.length ? Math.max(...E.map(e => e.score)) : null, mine:M.length ? Math.max(...M.map(e => e.score)) : null }; });
      return out; }
    case '/api/community/entries': return { rows:best(b.challenge).sort((x, y) => y.score - x.score || x.id - y.id).map(e => { const mine = e.ck === ck;
      return { id:e.id, name:e.name, role:e.role, score:e.score, vis:e.vis, mine, text:e.vis !== 'private' || mine ? e.text : '', audio:!!e.audio && (e.vis === 'voice' || mine),
        crit:e.crit || {}, comments:s.comments.filter(c => c.entry === e.id).length, created:e.created }; }) };
    case '/api/community/comments': return { rows:s.comments.filter(c => c.entry === +b.entry).map(c => ({ id:c.id, name:c.name, body:c.body, mine:c.ck === ck, created:c.created })) };
    case '/api/community/questions': return { rows:s.questions.filter(q => !b.org || q.org === b.org).map(q => ({ ...q, likes:s.likes.filter(l => l.qid === q.id).length,
      liked:s.likes.some(l => l.qid === q.id && l.ck === ck), mine:q.ck === ck })).sort((x, y) => y.likes - x.likes || y.id - x.id) };
    case '/api/community/ranking': { const m = {}, ws = cmWeekStart();
      s.entries.filter(e => e.role === b.role && e.t >= ws).forEach(e => { const o = m[e.ck] || (m[e.ck] = { name:e.name, best:0, n:0, me:e.ck === ck }); o.best = Math.max(o.best, e.score); o.n++; });
      return { rows:Object.values(m).sort((x, y) => y.best - x.best || y.n - x.n) }; }
  }
  const now = new Date().toISOString(), id = s.seq++;
  switch (path){
    case '/api/community/profile': s.users[ck] = { name:b.name, role:b.role, week:b.week, xp:b.weekXp || 0 }; cmSave(s); return { ok:true };
    case '/api/community/entries':
      s.entries.push({ id, challenge:b.challenge, ck, name:b.name, role:b.role, score:b.score, crit:b.crit, text:b.text, vis:b.vis,
        audio:b.vis === 'voice' && b.audio ? `data:${b.mime || 'audio/webm'};base64,${b.audio}` : null, created:now, t:Date.now() });
      cmSave(s); return { ok:true, id };
    case '/api/community/entries/delete': { const e = s.entries.find(x => x.id === +b.id && x.ck === ck); if (!e) bad('내 기록만 지울 수 있어요.');
      s.entries = s.entries.filter(x => x !== e); s.comments = s.comments.filter(c => c.entry !== e.id); cmSave(s); return { ok:true }; }
    case '/api/community/comments': { const e = s.entries.find(x => x.id === +b.entry); if (!e || (e.vis === 'private' && e.ck !== ck)) bad('공개된 답변에만 피드백을 남길 수 있어요.');
      s.comments.push({ id, entry:e.id, ck, name:b.name, body:b.body, created:now }); cmSave(s); return { ok:true }; }
    case '/api/community/questions': s.questions.push({ id, org:b.org, type:b.type, q:b.q, ck, name:b.name, created:now }); cmSave(s); return { ok:true };
    case '/api/community/questions/like': { const i = s.likes.findIndex(l => l.qid === +b.id && l.ck === ck);
      if (i >= 0) s.likes.splice(i, 1); else s.likes.push({ qid:+b.id, ck }); cmSave(s); return { ok:true }; }
  }
  bad('지원하지 않는 요청이에요.');
}
const cmLocalAudio = id => { const e = cmLoad().entries.find(x => x.id === +id); return e && e.audio; };
const cmScope = () => CM_LOCAL || ENT.offline ? '서버 없이 열려 있어 <b>이 기기에 저장된 기록</b>만 보여요. 또박 실행.bat(서버)으로 열면 같은 서버에 접속한 사람끼리 함께 볼 수 있어요.'
  : '<b>이 서버에 접속한 사람끼리만</b> 함께 볼 수 있어요.';
function syncProfile(){ if (st.role && st.wk.week) cmPost('/api/community/profile', { week:st.wk.week, weekXp:st.wk.xp }).catch(() => {}); }
const cmOffline = msg => `<div class="card" style="text-align:center"><p style="font-size:34px">📡</p><h3>커뮤니티 서버에 연결할 수 없어요</h3>
  <p class="sub">${esc(msg || '')}<br>챌린지·질문 공유·랭킹은 <b>또박 실행.bat</b>(server.py)으로 앱을 열어야 이용할 수 있어요.</p></div>`;
const roleIcon = id => (roleOf(id) || {}).icon || '🐥';

function viewCommunity(){
  const seg = st.cseg || 'ch';
  const segs = [['ch','🏅 챌린지'],['qa','💬 질문 공유'],['rank','🏆 랭킹'],['duel','⚔️ 친구 대결']];
  if (seg !== 'duel') setTimeout(() => fillCommunity(seg), 0);
  return `<div class="seg">${segs.map(([k, l]) => `<button data-act="cseg" data-v="${k}" class="${seg === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${seg === 'duel' ? viewBattle() : '<div id="cmbody"><p class="sub" style="padding:20px;text-align:center">불러오는 중…</p></div>'}`;
}
const QA = { org:'', rows:[] }, RK = { role:null };
async function fillCommunity(seg){
  const el = $('#cmbody'); if (!el) return;
  try {
    if (seg === 'ch'){
      const list = [...CHALLENGES].sort((a, b) => (b.role === st.role) - (a.role === st.role) || (a.role === null ? -1 : 1));
      const j = await cmGet('/api/community/challenges', { ids:list.map(chId).join(',') });
      el.innerHTML = `<p class="sub" style="margin:8px 0">같은 미션에 도전하고, 공개를 고른 사람끼리 답변을 듣고 피드백을 나눠요. ${cmScope()}</p>
        ${list.map(c => { const s = j[chId(c)] || {};
          return `<div class="card chcard ${c.role === st.role || !c.role ? 'mine' : ''}"><div class="row"><span style="font-size:32px">${c.icon}</span><div class="grow"><b>${c.name}</b>
            <span class="tag">${c.period === 'day' ? '오늘' : '이번 주'}</span>${c.role ? ` <span class="tag">${roleIcon(c.role)} ${roleOf(c.role).name}</span>` : ''}<br>
            <span class="sub">${s.count || 0}명 참여${s.top != null ? ` · 최고 ${s.top}점` : ''}${s.mine != null ? ` · 내 최고 ${s.mine}점` : ''}</span></div></div>
            <div class="row" style="margin-top:10px;gap:8px"><button class="btn ghost sm" data-act="chopen" data-k="${c.key}">순위·답변 보기</button><button class="btn sm" data-act="chgo" data-k="${c.key}">🎙️ 도전하기</button></div></div>`; }).join('')}`;
    } else if (seg === 'qa'){
      const j = await cmGet('/api/community/questions', { org:QA.org });
      QA.rows = j.rows;
      const orgs = [...COMPANIES.map(c => [c.id, c.icon + ' ' + c.name]), ...AIRLINES.map(a => [a.id, a.icon + ' ' + a.name])];
      const orgName = id => (orgs.find(o => o[0] === id) || [, id])[1];
      el.innerHTML = `<div class="card"><h3>💬 기업별 면접 질문 공유</h3><p class="sub">면접에서 받은 질문을 나눠요. 이곳의 질문은 모두 <b>사용자 공유(검증되지 않음)</b> 후기예요. ${cmScope()}</p>
          <div class="pills" style="margin-top:8px"><button class="pill ${!QA.org ? 'on' : ''}" data-act="qaorg" data-v="">전체</button>${orgs.map(([id, n]) => `<button class="pill ${QA.org === id ? 'on' : ''}" data-act="qaorg" data-v="${id}">${n}</button>`).join('')}</div></div>
        ${j.rows.length ? j.rows.map(q => `<div class="card qacard"><span class="qbadge fu">👥 사용자 공유(검증되지 않음)</span><div class="sub" style="margin-top:4px">${esc(orgName(q.org))} · ${esc(qTypeName(q.type))} · ${esc(q.name)}</div><p class="dq" style="font-size:16px">${esc(q.q)}</p>
          <div class="row" style="gap:8px"><button class="btn ghost sm" data-act="qalike" data-id="${q.id}">${q.liked ? '💛' : '🤍'} 도움돼요 ${q.likes}</button><button class="btn sm" data-act="qapractice" data-id="${q.id}">🎙️ 이 질문으로 연습</button></div></div>`).join('')
          : '<div class="card"><p class="sub">아직 공유된 질문이 없어요. 첫 질문을 남겨 주세요!</p></div>'}
        <div class="card"><h3>✍️ 내가 받은 질문 공유하기</h3>
          <div class="lbl">기업·항공사</div><select class="inp" id="qaorg">${orgs.map(([id, n]) => `<option value="${id}" ${(QA.org || st.company || st.airline) === id ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <div class="lbl">면접 유형</div><select class="inp" id="qatype">${[...IV_TYPES.company, ...IV_TYPES.airline.filter(t => !IV_TYPES.company.some(c => c.id === t.id))].map(t => `<option value="${t.id}">${t.name}</option>`).join('')}</select>
          <div class="lbl">질문</div><textarea id="qatext" maxlength="300" placeholder="예) 우리 회사 제품 중 개선하고 싶은 것은?"></textarea>
          <button class="btn" style="margin-top:10px" data-act="qapost">공유하기</button></div>`;
    } else if (seg === 'rank'){
      RK.role = RK.role || st.role;
      const j = await cmGet('/api/community/ranking', { role:RK.role });
      el.innerHTML = `<div class="pills" style="margin:10px 0">${ROLES.map(r => `<button class="pill ${RK.role === r.id ? 'on' : ''}" data-act="rankrole" data-v="${r.id}">${r.icon} ${r.name}</button>`).join('')}</div>
        <div class="card"><h3>${roleIcon(RK.role)} ${roleOf(RK.role).name} 스피치 랭킹 · 이번 주</h3><p class="sub">이번 주 챌린지 최고 점수 기준이에요.</p>
          ${j.rows.length ? j.rows.map((r, i) => `<div class="lg ${r.me ? 'me' : ''}"><span class="rk">${i < 3 ? ['🥇','🥈','🥉'][i] : i + 1}</span><span class="nm">${esc(r.name)}${r.me ? ' (나)' : ''}</span><span class="sub">${r.n}회</span><b>${r.best}점</b></div>`).join('')
            : '<p class="sub" style="margin-top:8px">이번 주에는 아직 기록이 없어요. 챌린지에 도전해 1등을 차지해 보세요!</p>'}</div>`;
    }
  } catch (e) { el.innerHTML = cmOffline(e.message); }
}
const qTypeName = id => ([...IV_TYPES.company, ...IV_TYPES.airline].find(t => t.id === id) || { name:id }).name;
const CH = { key:null, rows:[] };
async function chOpen(key){
  const c = chOf(key); CH.key = key;
  const m = chMission(c);
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div class="eyebrow">🏅 ${c.period === 'day' ? '오늘의' : '이번 주'} 챌린지</div><h2>${c.icon} ${c.name}</h2>
    <div class="target" style="font-size:17px">${esc(m.type === 'read' ? m.text : m.prompt)}</div>
    <button class="btn green" style="margin-top:12px" data-act="chgo" data-k="${key}">🎙️ 도전하기</button>
    <div id="chlist"><p class="sub" style="padding:20px;text-align:center">순위를 불러오는 중…</p></div>`);
  try {
    const j = await cmGet('/api/community/entries', { challenge:chId(c) });
    CH.rows = j.rows;
    const el = $('#chlist'); if (!el) return;
    el.innerHTML = `<h3 style="margin:16px 0 6px">순위 · ${j.rows.length}명</h3>${j.rows.length ? j.rows.map((r, i) => `<div class="card entry ${r.mine ? 'me' : ''}">
      <div class="row"><span class="rk">${i < 3 ? ['🥇','🥈','🥉'][i] : i + 1}</span><span class="grow"><b>${esc(r.name)}</b> ${roleIcon(r.role)}${r.mine ? ' <span class="tag">나</span>' : ''}
        <br><span class="sub">${r.vis === 'private' ? '🔒 점수만 공개' : r.vis === 'voice' ? '🔊 음성·글 공개' : '📝 글 공개'}</span></span><b style="font-size:20px">${r.score}</b></div>
      ${r.text ? `<p class="at">${esc(r.text)}</p>` : ''}
      <div class="row" style="gap:6px;flex-wrap:wrap">${r.audio ? `<button class="btn ghost sm" data-act="chaudio" data-id="${r.id}">▶ 음성 듣기</button>` : ''}
        ${r.vis !== 'private' || r.mine ? `<button class="btn ghost sm" data-act="entry" data-id="${r.id}">💬 피드백 ${r.comments}</button>` : ''}
        ${r.mine ? `<button class="btn ghost sm" data-act="entdel" data-id="${r.id}">🗑 내 기록 삭제</button>` : ''}</div></div>`).join('')
      : '<p class="sub">아직 도전한 사람이 없어요. 첫 번째 도전자가 되어 보세요!</p>'}`;
  } catch (e) { const el = $('#chlist'); if (el) el.innerHTML = cmOffline(e.message); }
}
let CH_VIS = 'text';
function challengeSubmitHTML(){
  const voiceOk = !!(P && P.blob);
  return `<div class="card chsub"><h3>🏅 챌린지에 제출하기</h3><p class="sub">공개 범위를 골라 주세요. 점수는 랭킹에 항상 반영돼요.</p>
    <div class="pills" id="chvis">${[['private','🔒 점수만'],['text','📝 답변 글 공개'],['voice','🔊 음성+글 공개']].map(([k, l]) =>
      `<button class="pill ${CH_VIS === k ? 'on' : ''}" data-act="chvis" data-v="${k}" ${k === 'voice' && !voiceOk ? 'disabled' : ''}>${l}</button>`).join('')}</div>
    ${voiceOk ? '' : '<p class="sub">녹음 파일이 없어 음성 공개는 할 수 없어요.</p>'}
    <button class="btn" style="margin-top:10px" data-act="chsubmit">제출하기</button></div>`;
}
const blobB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(b); });
async function chSubmit(){
  if (!CH_LAST) return;
  const c = CHALLENGES.find(x => chId(x) === CH_LAST.cid);
  if (!c) return toast('챌린지 기간이 끝났어요.');
  const vis = CH_VIS === 'voice' && !CH_LAST.blob ? 'text' : CH_VIS;
  try {
    const body = { challenge:CH_LAST.cid, score:CH_LAST.ev.total, crit:Object.fromEntries(CH_LAST.ev.crit.map(x => [x.key, x.score])), text:CH_LAST.text || '-', vis };
    if (vis === 'voice'){ body.audio = await blobB64(CH_LAST.blob); body.mime = CH_LAST.blob.type || 'audio/webm'; }
    await cmPost('/api/community/entries', body);
    st.gflags.challenged = true;
    growAfter({ kind:'challenge_submit', id:'ch:' + c.key, title:c.name, total:CH_LAST.ev.total, noLog:true });
    CH_LAST = null;
    toast('챌린지에 제출했어요! 🏅');
    chOpen(c.key);
  } catch (e) { toast(e.message); }
}
async function entryOpen(id){
  const r = CH.rows.find(x => x.id === +id); if (!r) return;
  openOverlay(`<button class="x" data-act="chback" aria-label="뒤로">←</button><div class="eyebrow">💬 피드백</div><h2>${esc(r.name)}의 답변 · ${r.score}점</h2>
    ${r.text ? `<p class="at">${esc(r.text)}</p>` : '<p class="sub">답변 글은 공개되지 않았어요.</p>'}
    ${r.audio ? `<button class="btn ghost sm" data-act="chaudio" data-id="${r.id}">▶ 음성 듣기</button>` : ''}
    <div class="pills" style="margin:8px 0">${Object.entries(r.crit || {}).filter(([, v]) => v != null).map(([k, v]) => `<span class="pill">${CRIT_NAMES[k] || k} ${v}</span>`).join('')}</div>
    <div id="cmts"><p class="sub">피드백을 불러오는 중…</p></div>
    ${r.vis !== 'private' ? `<textarea id="cmttext" maxlength="500" placeholder="좋았던 점 하나, 개선할 점 하나를 따뜻하게 남겨 주세요"></textarea>
      <button class="btn" style="margin-top:8px" data-act="cmtsend" data-id="${r.id}">피드백 남기기</button>` : ''}`);
  try {
    const j = await cmGet('/api/community/comments', { entry:id });
    const el = $('#cmts'); if (el) el.innerHTML = j.rows.length ? j.rows.map(c => `<div class="cmt"><b>${esc(c.name)}${c.mine ? ' (나)' : ''}</b><p>${esc(c.body)}</p></div>`).join('') : '<p class="sub">아직 피드백이 없어요. 첫 피드백을 남겨 주세요!</p>';
  } catch (e) { const el = $('#cmts'); if (el) el.innerHTML = cmOffline(e.message); }
}

// 직업별 리그 (리그 탭) — 같은 직업 실제 사용자의 이번 주 XP
async function fillRoleLeague(){
  const el = $('#roleleague'); if (!el) return;
  try {
    syncProfile();
    const j = await cmGet('/api/community/league', { role:st.role, week:st.wk.week });
    el.innerHTML = `<div class="card" style="padding:8px">${j.rows.length ? j.rows.map((r, i) => `<div class="lg ${r.me ? 'me' : ''}"><span class="rk">${i < 3 ? ['🥇','🥈','🥉'][i] : i + 1}</span><span class="nm">${esc(r.name)}${r.me ? ' (나)' : ''}</span><span>${r.xp} XP</span></div>`).join('')
      : '<p class="sub" style="padding:10px">이번 주 이 리그에 아직 아무도 없어요. 연습하면 바로 올라가요!</p>'}</div>
      <p class="note">${CM_LOCAL || ENT.offline ? '서버 없이 열려 있어 이 기기의 기록만 보여요. 또박 실행.bat(서버)으로 열면' : '이 서버에 접속한'} ${myRole().who}들과 이번 주 XP로 겨뤄요.</p>`;
  } catch (e) { el.innerHTML = cmOffline(e.message); }
}

// ───────────────────────── 렌더 때마다 ─────────────────────────
function growTick(){
  st.portfolio = st.portfolio || []; st.gbadges = st.gbadges || {}; st.gflags = st.gflags || {}; st.streakClaimed = st.streakClaimed || [];
  if (!st.role) return;
  ensureDaily(); ensurePlan(); checkGrowBadges();
}
let GROW_SYNCED = false;

// ───────────────────────── 동작 ─────────────────────────
const GROW_ACT = {
  onbdone: d => { // 유형을 고르면 항상 목표 설정으로 이어짐
    PRO_ACT.onbdone(d);
    const p = st.goal && goalPresets().find(x => x.id === st.goal.id);
    if (p && p.role && p.role !== st.role){ st.goal = null; st.plan = null; save(); render(); } // 다른 직업의 목표는 정리
    setTimeout(openGoal, 300);
  },
  grec: d => { GROW.fromRec = d.id; openTrackItem(d.id); },
  gplan: d => openTrackItem(d.id),
  gohome: () => { st.tab = 'home'; save(); closeOverlay(); scrollTo(0, 0); },
  pfgo: () => { st.tab = 'me'; st.seg = 'report'; st.pseg = 'ans'; save(); render(); scrollTo(0, 0); },
  goalopen: () => openGoal(),
  goalpick: d => { GS.custom = ($('#gcustom') || {}).value ?? GS.custom; GS.dday = ($('#gdday') || {}).value ?? GS.dday; GS.pid = d.id; goalRender(); },
  goalday: d => { GS.dday = ($('#gdday') || {}).value ?? GS.dday; const i = +d.i; GS.days = GS.days.includes(i) ? GS.days.filter(x => x !== i) : [...GS.days, i]; goalRender(); },
  goalsave: async () => {
    const custom = (($('#gcustom') || {}).value || '').trim(), dday = ($('#gdday') || {}).value || '';
    GS.custom = custom; GS.dday = dday;
    if (!GS.days.length) return toast('연습할 요일을 하나 이상 골라 주세요.');
    const p = goalPresets().find(x => x.id === GS.pid);
    if (GS.pid === 'custom' && !custom) return toast('목표를 입력해 주세요.');
    if (p && p.role && p.role !== st.role) st.role = p.role;
    st.goal = { id:GS.pid, title:p ? p.title : custom, custom:GS.pid === 'custom', focus:p ? p.focus : (ROLE_FOCUS[st.role] || []), dday, days:[...GS.days].sort(), set:Date.now() };
    save();
    openOverlay(loadingHTML(AIX.on ? 'AI가 이번 주 학습 계획을 짜고 있어요…' : '이번 주 학습 계획을 짜고 있어요…'));
    await buildPlan(true);
    render(); goalRender(); toast('목표와 이번 주 계획을 세웠어요! 🎯');
  },
  planai: async () => { openOverlay(loadingHTML('AI가 계획을 다시 짜고 있어요…')); await buildPlan(true); render(); goalRender(); },
  dclaim: d => {
    const D = ensureDaily(); if (D.claimed[d.k] || !dailyDone(d.k)) return;
    D.claimed[d.k] = true; st.xp += DAILY_REWARD.xp; st.wk.xp += DAILY_REWARD.xp; st.coins += DAILY_REWARD.coins; save(); chirp(); render();
    toast(`+${DAILY_REWARD.xp} XP · +${DAILY_REWARD.coins} 🪙 받았어요!`);
  },
  dchest: () => {
    const D = ensureDaily(); if (D.chest || !D.ids.every(k => D.claimed[k])) return;
    D.chest = true; st.xp += CHEST.xp; st.wk.xp += CHEST.xp; st.coins += CHEST.coins; save(); chirp(); render();
    toast(`🎉 오늘의 상자! +${CHEST.xp} XP · +${CHEST.coins} 🪙`);
  },
  sclaim: d => {
    const r = STREAK_REWARDS.find(x => x.d === +d.d); if (!r || st.streak < r.d || st.streakClaimed.includes(r.d)) return;
    st.streakClaimed.push(r.d); st.coins += r.coins; save(); chirp(); render();
    toast(`🔥 ${r.d}일 연속 보상 +${r.coins} 🪙${r.item ? ' · 나비넥타이 해금!' : ''}`);
  },
  dq: () => proPractice({ id:'dq:' + today(), kind:'daily_q', type:'speak', title:'오늘의 면접 질문', prompt:todayQuestion(), time:[30, 80], role:st.role,
    group:'❓ 오늘의 면접 질문 · AI 예상 질문', kw:st.role === 'job' && JOBS[st.job] ? JOBS[st.job].kw : [] }),
  again: () => LAST_M && proPractice(LAST_M),
  cseg: d => { st.cseg = d.v; st.tab = 'battle'; save(); render(); scrollTo(0, 0); },
  chopen: d => chOpen(d.k),
  chback: () => chOpen(CH.key),
  chgo: d => { const c = chOf(d.k); CH_VIS = 'text'; proPractice(chMission(c)); },
  chvis: d => { CH_VIS = d.v; document.querySelectorAll('#chvis .pill').forEach(b => b.classList.toggle('on', b.dataset.v === d.v)); },
  chsubmit: () => chSubmit(),
  chaudio: d => { if (audioEl) audioEl.pause(); const la = (CM_LOCAL || ENT.offline) && cmLocalAudio(d.id); audioEl = new Audio(la || `/api/audio?id=${encodeURIComponent(d.id)}&ck=${encodeURIComponent(st.customerKey)}`); audioEl.play().catch(() => toast('재생할 수 없어요.')); },
  entry: d => entryOpen(d.id),
  cmtsend: async d => {
    const body = (($('#cmttext') || {}).value || '').trim();
    if (body.length < 2) return toast('피드백을 두 글자 이상 써 주세요.');
    try { await cmPost('/api/community/comments', { entry:+d.id, body }); st.gflags.commented = true; save(); checkGrowBadges();
      const r = CH.rows.find(x => x.id === +d.id); if (r) r.comments++; toast('피드백을 남겼어요 💛'); entryOpen(d.id); } catch (e) { toast(e.message); }
  },
  entdel: async d => {
    if (!confirm('이 챌린지 기록을 삭제할까요? 점수·답변·음성이 모두 지워져요.')) return;
    try { await cmPost('/api/community/entries/delete', { id:+d.id }); toast('삭제했어요.'); chOpen(CH.key); } catch (e) { toast(e.message); }
  },
  qaorg: d => { QA.org = d.v; fillCommunity('qa'); },
  qalike: async d => { try { await cmPost('/api/community/questions/like', { id:+d.id }); fillCommunity('qa'); } catch (e) { toast(e.message); } },
  qapost: async () => {
    const q = (($('#qatext') || {}).value || '').trim();
    if (q.length < 5) return toast('질문을 다섯 글자 이상 써 주세요.');
    try { await cmPost('/api/community/questions', { org:$('#qaorg').value, type:$('#qatype').value, q }); toast('질문을 공유했어요. 고마워요!'); QA.org = $('#qaorg').value; fillCommunity('qa'); }
    catch (e) { toast(e.message); }
  },
  qapractice: d => {
    const q = QA.rows.find(x => x.id === +d.id); if (!q) return;
    const org = companyOf(q.org) || airlineOf(q.org);
    proPractice({ id:'qa:' + q.id, kind:'shared_q', type:'speak', title:`${org ? org.name : ''} 공유 질문`, prompt:q.q, time:[30, 80], role:airlineOf(q.org) ? 'crew' : 'job',
      group:'👥 사용자 공유(검증되지 않음)' });
  },
  rankrole: d => { RK.role = d.v; fillCommunity('rank'); },
  pseg: d => { st.pseg = d.v; save(); render(); },
  afilter: d => { st.afilter = d.v; save(); render(); },
  recplay: async d => { const r = ((await recAll()) || []).find(x => x.id === +d.id); if (r) playBlob(r.blob); },
  recdel: async d => { await recDel(+d.id).catch(() => {}); fillRecCompare(); },
  lmode: d => { st.leagueMode = d.v; save(); render(); },
};
