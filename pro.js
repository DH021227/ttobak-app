'use strict';
/* 또박(TTOBAK) — 직업별 맞춤 연습 · AI 모의면접 · AI 역할극 · 8개 항목 답변 평가
   app.js의 녹음/분석(beginRec·endRec·analyze·contentCheck)과 화면 부품(openOverlay·mascot·ring)을 그대로 재사용합니다.
   AI(Claude)는 server.py의 /api/ai/* 로 호출하고, 연결되지 않았으면 규칙 기반으로 동작합니다. */

// ───────────────────────── 공통 ─────────────────────────
const roleOf = id => ROLES.find(r => r.id === id);
const myRole = () => roleOf(st.role) || ROLES[0];
const airlineOf = id => AIRLINES.find(a => a.id === id);
const companyOf = id => COMPANIES.find(c => c.id === id);
const shuffleArr = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const sum = a => a.reduce((x, y) => x + y, 0);

function fillT(s, ex = {}){
  if (s == null) return s;
  const a = airlineOf(ex.airline !== undefined ? ex.airline : st.airline);
  const c = companyOf(ex.company !== undefined ? ex.company : st.company);
  const j = JOBS[ex.job !== undefined ? ex.job : st.job];
  const map = {
    airline: a ? a.name : '희망 항공사', airlineEn: a ? a.en : 'our airline',
    fscLcc: a ? (a.type === 'FSC' ? '대형 항공사(FSC)' : '저비용 항공사(LCC)') : '항공사 유형',
    company: c ? c.name : '희망 기업', biz: c ? c.biz : '주력 사업', value: c ? c.value : '핵심가치',
    industry: c ? c.industry : '지원 산업', motive: c ? c.motive : '이 회사가 고객의 일상에 꼭 필요한 가치를 만드는 곳이기 때문입니다. 고객으로서 느낀 만족을, 이제는 제가 직접 만들어 가고 싶습니다.', job: j ? j.name : '희망',
    target: ex.target || (a ? a.name : c ? c.name : '귀사'),
  };
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}
function targetLabel(){
  const r = myRole();
  if (r.id === 'crew') return `${airlineOf(st.airline)?.name || '항공사 미정'} 객실승무원`;
  if (r.id === 'job') return `${companyOf(st.company)?.name || '기업 미정'} · ${JOBS[st.job]?.name || '직무 미정'}`;
  return r.who;
}

// 트랙 미션 등록 (id: 직업.모드.번호)
const TRK = {};
for (const [rid, modes] of Object.entries(TRACKS)){
  modes.forEach(md => md.items.forEach((it, i) => { it.id = `${rid}.${md.id}.${i}`; it.role = rid; it.mode = md.id; TRK[it.id] = it; }));
}
const modeOf = it => TRACKS[it.role].find(x => x.id === it.mode);
function missionFor(id){
  const it = TRK[id]; if (!it) return null;
  const m = { ...it, title:fillT(it.title), text:fillT(it.text), prompt:fillT(it.prompt), model:fillT(it.model),
    group:`${roleOf(it.role).name} · ${modeOf(it).name}` };
  if (!m.ideal) m.ideal = it.lang === 'en' ? [110, 160] : [260, 350];
  if (!m.time) m.time = [10, 90];
  return m;
}

// ───────────────────────── AI 연결 ─────────────────────────
const AIX = { on:null, model:null };
async function aiStatus(force){
  if (AIX.on !== null && !force) return AIX.on;
  try { const r = await fetch('/api/ai/status', { cache:'no-store' }); const j = await r.json(); AIX.on = !!j.enabled; AIX.model = j.model; }
  catch { AIX.on = false; }
  const el = document.getElementById('aistat'); if (el) el.textContent = aiStatusText();
  return AIX.on;
}
const aiStatusText = () => AIX.on === null ? '확인 중…' : AIX.on ? `켜짐 · Claude(${AIX.model})가 면접관·역할극·평가를 맡아요` : '꺼짐 · 규칙 기반 모드 (서버에 Claude API 키를 연결하면 켜져요)';
async function aiCall(path, body, ms = 60000){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body), signal:ctl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw new Error((j && j.message) || 'AI 응답 오류');
    return j;
  } catch (e) { throw new Error(e.name === 'AbortError' ? 'AI 응답 시간이 초과됐어요' : e.message); }
  finally { clearTimeout(t); }
}
aiStatus();

// 출처가 확인된 기출 질문 (content/verified-questions.json)
let VERIFIED = null;
async function loadVerified(){
  if (VERIFIED) return VERIFIED;
  try {
    const j = await (await fetch('content/verified-questions.json', { cache:'no-store' })).json();
    VERIFIED = (j.questions || []).filter(q => q && q.q && q.source && /^https?:\/\//.test(q.url || ''));
  } catch { VERIFIED = []; }
  return VERIFIED;
}
loadVerified();

// AI 음성 (브라우저 내장 음성 합성)
function say(text, lang = 'ko'){
  if (!st.tts || !window.speechSynthesis || !text) return;
  try {
    speechSynthesis.cancel();
    const clean = String(text).replace(/^\[채팅\]\s*[^:]+:\s*/, '').replace(/\([^)]*\)/g, '').trim();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = lang === 'en' ? 'en-US' : 'ko-KR';
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.replace('_', '-').startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
}

const loadingHTML = msg => `<div style="text-align:center;padding:70px 0">${mascot('idle', 130)}<h3>${esc(msg)}</h3><div class="dots"><i></i><i></i><i></i></div></div>`;

// ───────────────────────── 로그인 화면 (발표용: 어떤 버튼이든 바로 시작) ─────────────────────────
// 실제 인증·외부 이동 없음. 비밀번호는 읽지도 저장하지도 않는다.
function viewLogin(){
  return `<section class="login">
    <div class="onb-hero">${mascot('happy', 120)}<h1>또박<span>.</span></h1><p class="sub">AI 스피치 코칭 · 오늘도 또박또박, 내일은 더 자신 있게.</p></div>
    <form class="loginform" onsubmit="return false">
      <label class="lbl" for="lemail">아이디(이메일)</label>
      <input class="inp" id="lemail" type="email" inputmode="email" autocomplete="off" placeholder="example@email.com">
      <label class="lbl" for="lpw">비밀번호</label>
      <input class="inp" id="lpw" type="password" autocomplete="off" placeholder="비밀번호">
      <button class="btn green" style="margin-top:14px" data-act="login" data-m="email">로그인</button>
    </form>
    <div class="divider"><span>간편 로그인</span></div>
    <div class="social">
      <button class="sbtn naver" data-act="login" data-m="naver"><b>N</b>네이버로 시작하기</button>
      <button class="sbtn kakao" data-act="login" data-m="kakao"><b>💬</b>카카오로 시작하기</button>
      <button class="sbtn google" data-act="login" data-m="google"><b>G</b>Google로 시작하기</button>
    </div>
    <button class="btn ghost" style="margin-top:12px" data-act="login" data-m="guest">비회원으로 시작하기</button>
    <p class="sub" style="text-align:center;margin-top:12px">발표용 시연 화면 · 실제 인증 없이 바로 시작되고, 기록은 이 기기에 저장돼요.</p>
  </section>`;
}
const LOGIN_NAME = { email:'이메일', naver:'네이버', kakao:'카카오', google:'Google', guest:'비회원' };

// ───────────────────────── 첫 화면: 목표 고르기 ─────────────────────────
const ONB = { step:0, role:null, airline:null, company:null, job:null };
function pickBtn(key, val, label, sub = ''){
  const on = (ONB[key] || '') === val;
  return `<button class="pill pick ${on ? 'on' : ''}" data-act="onbpick" data-k="${key}" data-v="${val}">${label}${sub ? ` <small>${sub}</small>` : ''}</button>`;
}
function viewOnboard(){
  if (ONB.step === 0) return `<section class="onb">
    <div class="onb-hero">${mascot('happy', 130)}<h1>또박<span>.</span></h1><p class="sub">오늘도 또박또박, 내일은 더 자신 있게.</p></div>
    <h2 class="onb-q">어떤 무대를 준비하고 있나요?</h2>
    <p class="sub" style="text-align:center;margin-bottom:12px">고른 목표에 맞춰 연습·면접·역할극을 구성해 드려요.</p>
    <div class="rolegrid">${ROLES.map(r => `<button class="rolecard ${ONB.role === r.id ? 'on' : ''}" style="--rc:${r.color}" data-act="onbrole" data-id="${r.id}">
      <span class="ri">${r.icon}</span><b>${r.name}</b><span class="rt">${r.tag}</span></button>`).join('')}</div></section>`;
  const r = roleOf(ONB.role);
  let detail = '';
  if (r.id === 'crew') detail = `<div class="card"><h3>목표 항공사</h3><div class="pills">${AIRLINES.map(a => pickBtn('airline', a.id, `${a.icon} ${a.name}`, a.type)).join('')}${pickBtn('airline', '', '🤔 아직 미정')}</div></div>`;
  if (r.id === 'job') detail = `<div class="card"><h3>목표 기업</h3><div class="pills">${COMPANIES.map(c => pickBtn('company', c.id, `${c.icon} ${c.name}`)).join('')}${pickBtn('company', '', '🤔 아직 미정')}</div>
      <h3 style="margin-top:14px">희망 직무</h3><div class="pills">${Object.entries(JOBS).map(([k, j]) => pickBtn('job', k, j.name)).join('')}${pickBtn('job', '', '🤔 아직 미정')}</div></div>`;
  return `<section class="onb">
    <button class="btn ghost sm" data-act="onbback">← 다시 고르기</button>
    <div class="onb-hero small">${mascot('happy', 100)}<h2>${r.icon} ${r.who}</h2><p class="sub">${r.tag}</p></div>
    ${detail}
    <div class="card"><h3>이렇게 구성해 드릴게요</h3>${TRACKS[r.id].map(md => `<div class="fb"><span class="e">${md.icon}</span><div><b>${md.name}</b><br>
      <span class="sub">${md.items.map(it => it.type === 'roleplay' ? '🎭 AI 역할극' : it.type === 'interview' ? '🏢 AI 모의면접' : it.lang === 'en' ? '🌐 영어 답변' : it.type === 'read' ? '📄 원고 읽기' : '💡 말하기').filter((v, i, a) => a.indexOf(v) === i).join(' · ')}</span></div></div>`).join('')}</div>
    <button class="btn green" data-act="onbdone">🐥 이 목표로 시작하기</button>
    <p class="sub" style="text-align:center;margin:10px 0 20px">목표는 마이 → 설정에서 언제든 바꿀 수 있어요.</p></section>`;
}

// ───────────────────────── 홈 · 연습 탭 ─────────────────────────
const TYPE_LABEL = { read:'📄 원고 읽기', speak:'💡 말하기', roleplay:'🎭 AI 역할극', interview:'🏢 AI 모의면접' };
const SIGNATURE = { anchor:'anchor.news.0', host:'host.qa.0', reporter:'reporter.interview.0', weather:'weather.camera.0', crew:'crew.airline.0', job:'job.company.0' };
function nextTrackItem(rid){
  const all = TRACKS[rid].flatMap(md => md.items).filter(it => it.type !== 'interview');
  return all.find(it => st.done[it.id] == null) || all[Math.floor(Math.random() * all.length)];
}

let TRACK_PEEK = null;
function itemRow(it){
  const m = missionFor(it.id), best = st.done[it.id];
  const tag = it.lang === 'en' ? '🌐 영어' : TYPE_LABEL[it.type];
  const prem = isPremiumItem(it.id), open = hasAccess(it.id);
  const sub = it.type === 'interview' ? '기업·직무·유형을 골라 실전처럼 · 꼬리 질문 포함'
    : best != null ? `최고 ${best}점 ${'⭐'.repeat(starsOf(best))}` : '아직 도전 전';
  const tier = tierOf(it.id);
  const tierTag = tier === 'ad' ? ` <span class="tag ad">${open && !ENT.premium ? '📺 오늘 열림' : '📺 광고 보상'}</span>`
    : tier === 'pro' ? ` <span class="tag pro">${open && !ENT.premium ? '⭐ 오늘 체험' : '💎 PRO'}</span>` : '';
  return `<button class="ccard ${open ? '' : 'lock'}" data-act="trk" data-id="${it.id}"><span class="grow"><span class="t">${esc(m.title)}</span> <span class="tag">${tag}</span>${it.camera ? ' <span class="tag">📹 카메라</span>' : ''}
    ${tierTag}<br>
    <span class="sub">${sub}</span></span><span>${open ? '▶' : '🔒'}</span></button>`;
}
function viewTrack(){
  const r = TRACK_PEEK ? roleOf(TRACK_PEEK) : myRole();
  const peek = TRACK_PEEK && TRACK_PEEK !== st.role;
  return `<div class="card rolehead" style="background:${r.color}">
      <div class="row"><span style="font-size:40px">${r.icon}</span><div class="grow"><h2>${r.who}</h2>
        <p class="sub" style="color:#5b4a2a">${peek ? '다른 직업 둘러보는 중' : esc(targetLabel())}</p></div>
        ${peek ? '<button class="btn sm" data-act="unpeek">내 목표로</button>' : '<button class="btn ghost sm" data-act="rolechange">목표 변경</button>'}</div></div>
    <p class="note">${AIX.on ? '🤖 AI 연결됨 · 면접관 꼬리 질문, 역할극 대화, 답변 평가를 Claude가 맡아요.' : '📐 지금은 규칙 기반 모드예요. 서버에 Claude API 키를 연결하면 AI가 실시간으로 대화하고 평가해요.'}</p>
    ${tierLegendHTML(r)}
    ${TRACKS[r.id].map((md, i) => `<div class="card ${md.tier ? 'tiermod ' + md.tier : ''}"><h3>${md.icon} ${md.name}</h3>${md.tier ? tierModNote(md) : ''}${md.items.map(itemRow).join('')}</div>${i === 0 && !peek ? genScriptCardHTML() : ''}`).join('')}
    <h3 style="margin:18px 0 6px">📚 공통 코스</h3>${COURSES.map(courseCard).join('')}
    <h3 style="margin:18px 0 6px">🔁 다른 직업 연습도 해 보기</h3>
    <div class="pills" style="margin-bottom:12px">${ROLES.filter(x => x.id !== r.id).map(x => `<button class="pill" data-act="peekrole" data-id="${x.id}">${x.icon} ${x.name}</button>`).join('')}</div>`;
}
// 이 직업에서 이용권별로 할 수 있는 것 (한눈에)
function tierLegendHTML(r){
  const items = TRACKS[r.id].flatMap(md => md.items), n = t => items.filter(it => tierOf(it.id) === t).length;
  const cur = ENT.premium ? 'pro' : scriptPlusOk() ? 'ad' : 'free';
  const col = (t, icon, name, desc) => `<div class="tiercol ${t} ${cur === t ? 'on' : ''}"><b>${icon} ${name}</b><span class="n">${n(t)}개</span><p>${desc}</p></div>`;
  return `<div class="card tierlegend"><div class="row sp"><h3>이용권별 ${esc(r.name)} 연습</h3><button class="btn ghost sm" data-act="plans">비교</button></div>
    <div class="tiercols">${col('free', '🐣', '일반 무료', '기본 원고 읽기·말하기·기본 역할극')}${col('ad', '📺', '광고 보상', '광고 보면 오늘 원고 팩·원고 추가 기능')}${col('pro', '💎', '프리미엄', '모의면접·심화 역할극·실전 과정')}</div>
    <p class="sub" style="margin-top:6px">지금: <b>${cur === 'pro' ? '💎 프리미엄 — 모두 열려 있어요' : cur === 'ad' ? '📺 광고 보상 — 오늘 원고 팩이 열렸어요' : '🐣 일반 무료'}</b></p></div>`;
}
function tierModNote(md){
  if (md.tier === 'ad') return ENT.premium ? '<p class="sub">💎 프리미엄은 항상 열려 있어요</p>'
    : scriptPlusOk() ? '<p class="sub">✅ 오늘 하루 열렸어요 (광고 보상)</p>'
    : `<p class="sub">보상형 광고를 보면 오늘 하루 열려요 · ${adLeft('scriptplus') ? '<button class="linkbtn" data-act="adreward" data-r="scriptplus">📺 광고 보고 열기</button>' : '오늘은 이미 받았어요'}</p>`;
  return ENT.premium ? '<p class="sub">💎 프리미엄 이용 중</p>' : '<p class="sub">💎 프리미엄 전용 · 홈의 특별 미션(광고)으로 하루 1개 체험할 수 있어요</p>';
}
function courseSheet(id){
  const c = COURSES.find(x => x.id === id);
  if (!courseOpen(c)) return lockSheet(c.missions[0].id); // 프리미엄 코스: 광고 특별 미션으로 연 미션이 있으면 열림
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><h2>${c.icon} ${c.name}</h2><p class="sub">${c.desc}</p>${c.missions.map(missionRow).join('')}`);
}
function openTrackItem(id){
  const it = TRK[id]; if (!it) return;
  if (it.type === 'interview') return ivOpen(it.kind);
  if (it.type === 'roleplay') return rpStart(it.scenario, id);
  proPractice(id);
}
function proSettingsRows(){
  const lg = st.login || {};
  return `<div class="toggle"><div><b>계정</b><p class="sub">${esc(LOGIN_NAME[lg.method] || '비회원')}${lg.email ? ' · ' + esc(lg.email) : ''}</p></div><button class="btn ghost sm" data-act="logout">로그아웃</button></div>
    <div class="toggle"><div><b>내 목표</b><p class="sub">${myRole().icon} ${esc(targetLabel())}</p></div><button class="btn ghost sm" data-act="rolechange">변경</button></div>
    <div class="toggle"><div><b>AI 목소리</b><p class="sub">면접관·역할극 상대의 말을 소리 내어 읽어 줘요.</p></div>
      <button class="sw ${st.tts ? 'on' : ''}" data-act="ttstoggle" role="switch" aria-checked="${st.tts}" aria-label="AI 목소리"></button></div>
    <div class="toggle"><div><b>AI 연결 상태</b><p class="sub" id="aistat">${aiStatusText()}</p></div></div>`;
}
function proSessionsCard(){
  if (!st.sessions.length) return '';
  return `<div class="card"><h3>🏢 모의면접·역할극 기록</h3><div class="reclist">${st.sessions.slice(0, 12).map(s => `<div class="r"><span class="grow"><b>${esc(s.title)}</b>
    <br>${new Date(s.t).toLocaleDateString('ko-KR')} · ${s.kind === 'interview' ? `답변 ${s.n}개` : `대화 ${s.n}턴`} · ${s.mode === 'ai' ? 'AI 평가' : '기본 평가'}</span><b>${s.total}점</b></div>`).join('')}</div></div>`;
}

// ───────────────────────── 직업별 미션 연습 (원고·말하기·영어·카메라) ─────────────────────────
function recDock(hint){
  return `<div style="margin-top:auto;text-align:center">
    <div class="live" id="live" aria-live="polite">${esc(hint || '마이크 버튼을 누르고 말하기 시작!')}</div>
    <div class="meter"><i id="lvl"></i></div><div id="clock" style="font-weight:900;font-size:20px">0:00</div>
    <button class="rec" id="recbtn" data-act="rec" aria-label="녹음 시작">🎙️</button>
    <p class="sub" id="rechint">누르면 녹음 시작 · 다시 누르면 분석</p></div>`;
}
async function startCam(){
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'user', width:{ ideal:640 } }, audio:false });
    if (!P || !P.m.camera){ s.getTracks().forEach(t => t.stop()); return; }
    P.cam = s;
    const v = $('#cam'); if (v) v.srcObject = s;
    P.snap = () => {
      const v = $('#cam'); if (!v || !v.videoWidth) return null;
      const c = document.createElement('canvas'), w = 480, h = Math.round(v.videoHeight * w / v.videoWidth);
      c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h);
      return c.toDataURL('image/jpeg', .7);
    };
  } catch {
    const w = document.querySelector('.camwrap');
    if (w) w.innerHTML = '<p class="note">카메라를 켤 수 없어요. 카메라 없이 연습해도 음성 분석은 그대로 돼요.</p>';
  }
}
// id(트랙 미션) 또는 미션 객체(오늘의 질문·챌린지·공유 질문)로 연습 시작
function proPractice(idOrM, extra = {}){
  const m = typeof idOrM === 'string' ? missionFor(idOrM) : { ideal:[260, 350], time:[10, 90], ...idOrM };
  Object.assign(m, extra);
  // 원고 읽기(읽기 미션, 원고가 있는 말하기)는 횟수 제한 없음 — 프리미엄 권한만 확인
  if (m.type === 'read' || hasScript(m)){ if (!hasAccess(m.id)){ lockSheet(m.id); return; } }
  else if (!preCheck(m.id)) return; // 무료 횟수·프리미엄 권한 (서버 상태 기준)
  cleanupRec(); setSaveCtx(null);
  P = { m, phase:'ready', lang:m.lang === 'en' ? 'en-US' : 'ko-KR', rerender:proPracticeRender, onDone:proFinish };
  proPracticeRender();
}
// 말하기 연습도 기본은 '원고 읽기': 모범 원고를 화면에 띄우고 읽게 한다. '내 말로 답하기'로 바꿀 수 있다.
const hasScript = m => m.type === 'speak' && !!m.model && !/\[|○/.test(m.model);
function proPracticeRender(){
  const m = P.m;
  if (P.mode == null) P.mode = hasScript(m) ? 'script' : 'free';
  const modeTabs = hasScript(m) ? `<div class="seg" style="margin:10px 0 4px">
      <button data-act="pmode" data-v="script" class="${P.mode === 'script' ? 'on' : ''}">📄 원고 읽기</button>
      <button data-act="pmode" data-v="free" class="${P.mode === 'free' ? 'on' : ''}">🎙️ 내 말로 답하기</button></div>` : '';
  const body = m.type === 'read'
    ? `<p class="sub" style="margin:8px 0">아래 원고를 또박또박 읽어 보세요.</p><div class="target">${esc(m.text)}</div>`
    : P.mode === 'script'
    ? `${modeTabs}<p class="sub" style="margin:8px 0">${m.lang === 'en' ? 'Q. ' : '질문: '}${esc(m.prompt)}<br>아래 원고를 또박또박 소리 내어 읽어 보세요.</p><div class="target">${esc(m.model)}</div>`
    : `${modeTabs}<p class="sub" style="margin:8px 0">${m.lang === 'en' ? '영어로 답해 보세요' : '질문에 답해 보세요'} · 목표 ${m.time[0]}~${m.time[1]}초</p><div class="target">${m.lang === 'en' ? '🌐 ' : 'Q. '}${esc(m.prompt)}</div>`;
  openOverlay(`<div><button class="x" data-act="close" aria-label="닫기">✕</button><div class="sub">${esc(m.group)}</div><h2>${esc(m.title)}</h2></div>
    ${m.camera ? `<div class="camwrap"><video id="cam" autoplay muted playsinline></video><span class="camtip">📹 렌즈를 시청자라고 생각하세요${AIX.on ? ' · 녹음을 끝낼 때 사진 1장이 표정 분석에 쓰여요' : ''}</span></div>` : ''}
    ${body}${m.type === 'read' || P.mode === 'script' ? `<div class="row" style="margin-top:8px">${scriptPlusButton('🔊 모범 낭독 듣기', 'listen')}</div>` : ''}
    ${m.tip ? `<p class="sub" style="margin-top:8px">💡 또박이 팁: ${esc(m.tip)}</p>` : ''}
    ${recDock()}`, true);
  if (m.camera) startCam();
}
async function proFinish(text){
  const p = P;
  // 원고 읽기로 했으면 원고와 비교해 채점 (발음·빠뜨린 단어 표시)
  const m = p.mode === 'script' && hasScript(p.m) ? { ...p.m, type:'read', text:p.m.model, kind:p.m.kind } : p.m;
  // 원고 읽기는 브라우저에서 원고와 비교해 채점 → AI 분석 횟수를 쓰지 않음(무제한)
  const scriptRead = m.type === 'read';
  const ticket = scriptRead ? null : await consume(m.id); // 서버가 횟수·권한을 확인하고 분석 이용권 발급
  if (!scriptRead && !ticket) return;
  openOverlay(loadingHTML(AIX.on ? 'AI 코치가 답변을 분석하고 있어요…' : '답변을 분석하고 있어요…'), true);
  const ev = await evaluate(m, text, p, { kind:m.type, snapshot:p.snapshot, lang:m.lang, ticket });
  if (P !== p) return; // 그사이 창을 닫음
  const rw = proReward(TRK[m.id] ? m.id : null, m.title, ev, p.dur);
  const kind = m.challenge ? 'challenge' : m.kind || 'track';
  growAfter({ kind, id:m.id, title:m.title, total:ev.total, ev, text, m, recId:null, dur:p.dur });
  setSaveCtx({ blob:p.blob, title:m.title, total:ev.total, mid:m.id, kind:m.kind || 'track', pf:st.portfolio[st.portfolio.length - 1] });
  p.phase = 'result';
  LAST_M = m;
  if (m.challenge) CH_LAST = { cid:m.challenge, ev, text, blob:p.blob };
  openOverlay(proResultHTML(m, ev, text, { reward:rw, snapshot:p.snapshot, follow:true, buttons:`
    ${m.challenge ? challengeSubmitHTML() : ''}
    ${nextStepHTML(m.id)}
    <button class="btn ghost" style="margin:10px 0 20px" data-act="again">🔁 같은 연습 다시 하기</button>` }), true);
}
let LAST_M = null, CH_LAST = null;
// 녹음은 결과 화면의 '💾 저장하기'를 눌렀을 때만 이 기기(IndexedDB)에 저장된다 (plan.js saveRecording)

// ───────────────────────── 답변 평가 (8개 항목 + 표정) ─────────────────────────
const CRIT_NAMES = { pron:'발음 정확도', speed:'말하기 속도', tone:'억양·전달력', logic:'논리성·구성', persuasion:'설득력·구체성',
  fit:'직무 적합성', situation:'상황 대처', english:'영어 표현·정확도', face:'표정·시선' };
const CRIT_ORDER = ['pron','speed','tone','logic','persuasion','fit','situation','english','face'];
const EN_FILLER = /^(um+|uh+|er+|ah+|hmm+|like|basically|actually)$/i;
const EN_FIT = ['safety','passenger','service','team','care','help','smile','customer','responsib','communicat','calm','kind'];
const SITUATION_TYPES = ['situation','cabin','complaint','emergency','pressure'];

function measure(m, text, p){
  const am = { ...m, type:m.type === 'read' ? 'read' : 'speak', time:m.time || [10, 90] };
  const r = analyze(am, { text, confs:p.confs || [], dur:p.dur || 1, voiced:p.voiced || p.dur || 1, f0s:p.f0s || [] });
  r.unit = '음절/분';
  if (m.lang === 'en'){
    const words = text.match(/[A-Za-z']+/g) || [], secs = Math.max(p.voiced || p.dur || 1, 1);
    const wpm = Math.round(words.length / secs * 60), [lo, hi] = m.ideal || [110, 160];
    r.spm = wpm; r.unit = '단어/분'; r.words = null; r.enWords = words;
    r.speed = wpm >= lo && wpm <= hi ? 100 : Math.round(clamp(100 - (wpm < lo ? (lo - wpm) / lo : (wpm - hi) / hi) * 160, 30, 100));
    r.fillers = words.filter(w => EN_FILLER.test(w)).concat(text.match(/you know/gi) || []);
    r.filler = Math.round(clamp(100 - r.fillers.length * 12, 30, 100));
  }
  return r;
}

function localEval(m, text, r, ctx){
  const role = roleOf(m.role) || myRole(), en = m.lang === 'en', kind = ctx.kind;
  const t = text.replace(/\s+/g, ' ').trim();
  const size = en ? (t.match(/[A-Za-z']+/g) || []).length : sylCount(t);
  const expect = Math.max(8, (m.time ? m.time[0] : 15) * (en ? 1.6 : 4));
  const [lo, hi] = m.ideal || [260, 350];
  const C = {};
  // 발음
  const miss = (r.words || []).filter(x => !x.ok).map(x => x.w.replace(/[.,?!]/g, ''));
  C.pron = { score:r.pron, tip: r.pron == null ? '음성 인식 신뢰도가 없어 발음 점수를 내지 못했어요.'
    : r.pron >= 90 ? '또렷하게 잘 전달됐어요. 지금처럼 문장 끝까지 힘을 유지하세요.'
    : r.pron >= 75 ? (miss.length ? `“${miss.slice(0, 3).join('”, “')}” 부분이 흐렸어요. 그 단어만 천천히 세 번 읽어 보세요.` : '일부 단어가 흐려졌어요. 받침과 문장 끝을 끝까지 발음하세요.')
    : en ? '핵심 단어에 강세를 주고, 단어 끝 자음(t, d, s)까지 또렷하게 발음해 보세요.' : '입을 크게 벌려 한 음절씩 또박또박, 속도를 조금 늦춰 다시 읽어 보세요.' };
  // 속도
  C.speed = { score:r.speed, tip: r.spm < lo ? `분당 ${r.spm}${r.unit.replace('/분', '')}로 느린 편이에요. 목표는 ${lo}~${hi}. 문장 사이 쉼을 줄여 보세요.`
    : r.spm > hi ? `분당 ${r.spm}${r.unit.replace('/분', '')}로 빨라요. 목표는 ${lo}~${hi}. 쉼표마다 반 박자 쉬어 보세요.`
    : `분당 ${r.spm}${r.unit.replace('/분', '')}, 듣기 편한 속도예요.` };
  // 억양·전달력 (높낮이 + 군말)
  const tone = r.inton == null ? r.filler : Math.round(r.inton * 0.7 + r.filler * 0.3);
  C.tone = { score:tone, tip: r.fillers.length ? `“${[...new Set(r.fillers)].slice(0, 3).join('”, “')}” 같은 군말이 ${r.fillers.length}번 나왔어요. 군말 대신 짧게 쉬어 보세요.`
    : r.semitone == null ? '목소리 높낮이를 잴 만큼 소리가 크지 않았어요. 마이크에 조금 더 가까이 말해 보세요.'
    : r.semitone < 1.6 ? '톤이 단조로워요. 강조할 단어와 문장 끝에서 높낮이를 주세요.'
    : r.semitone > 4.8 ? '억양 변화가 커서 들떠 보여요. 차분하고 안정적인 톤을 유지해 보세요.'
    : '높낮이가 자연스럽고 군말도 없어 전달력이 좋아요.' };
  if (kind !== 'read'){
    // 논리성·구성
    if (en){
      const head = t.slice(0, Math.max(40, t.length * 0.35)), tail = t.slice(-Math.max(40, t.length * 0.3));
      const ck = [
        { k:'핵심 먼저', ok:/\b(i am|i'm|i believe|i think|i want|i would|my name is|i will|i'd)\b/i.test(head), tip:'첫 문장에서 질문에 대한 답을 먼저 말하세요. (예: “I want to be a flight attendant because…”)' },
        { k:'이유', ok:/\b(because|since|so that|that's why|the reason)\b/i.test(t), tip:'because / the reason is 로 이유를 붙이세요.' },
        { k:'예시', ok:/\b(for example|for instance|when i|once|last year|experience|while i)\b/i.test(t), tip:'For example, when I… 로 경험을 하나 넣으세요.' },
        { k:'마무리', ok:/\b(thank you|i will|i would|that is why|that's why|in conclusion|so i)\b/i.test(tail), tip:'That is why I… 로 마무리하세요.' },
      ];
      const bad = ck.filter(c => !c.ok);
      C.logic = { score:Math.round(ck.filter(c => c.ok).length / ck.length * 100), tip: bad.length ? bad[0].tip : '이유와 예시가 있는 탄탄한 구성이에요.' };
    } else if (kind === 'roleplay'){
      // 대화: 매 차례 완결된 문장으로, 상대 말에 맞는 내용을 담아 답했는지
      const turns = ctx.turnTexts || [t];
      const done = turns.filter(x => sylCount(x) >= 10 && /(니다|세요|어요|아요|해요|게요|죠|까요|요)[.!?]?\s*$/.test(x.trim()));
      const short = turns.filter(x => sylCount(x) < 10).length;
      C.logic = { score:Math.round(done.length / Math.max(turns.length, 1) * 100),
        tip: short ? `${short}번의 답변이 너무 짧았어요. 공감 → 확인·안내 → 마무리 순서로 한 번에 말해 보세요.`
          : done.length < turns.length ? '문장을 끝까지 마무리하지 않은 답변이 있어요. “~하겠습니다”처럼 분명하게 끝맺어 보세요.'
          : '매 차례 완결된 문장으로 또렷하게 응대했어요.' };
    } else {
      const cc = contentCheck({ ...m, time:m.time }, t, ctx.dur || 30);
      const bad = cc.checks.filter(c => !c.ok);
      C.logic = { score:cc.score, tip: bad.length ? `${bad[0].k}: ${bad[0].tip}` : '결론-근거-예시-마무리 구성이 잘 갖춰졌어요.' };
    }
    // 설득력·구체성
    const nums = (t.match(/\d+|(?:한|두|세|네|다섯|열|백|천|만)\s?(?:개|명|번|배|가지|년|시간|분|위|차례)|\b(one|two|three|four|five|ten|hundred|percent)\b/gi) || []).length;
    const ex = en ? /\b(for example|for instance|when i|once|last)\b/i.test(t) : /(예를 들|예컨대|실제로|당시|경험|했을 때|사례|직접)/.test(t);
    const benRe = role.id === 'host' ? /(고객님|혜택|지금|오늘|한정|무료|사은품|보장|후기|추천|만족|구성)/g
      : en ? /\b(help|improve|result|achieve|safe|comfort|happy|grateful)\w*/gi : /(성과|결과|개선|높였|줄였|달성|기여|효과|도움|해결|만족)/g;
    const ben = (t.match(benRe) || []).length;
    const pers = Math.round(clamp(28 + Math.min(nums, 3) * 12 + (ex ? 18 : 0) + Math.min(ben, 4) * 7 + (size >= expect ? 10 : 0), 15, 100));
    C.persuasion = { score:pers, tip: !nums ? (en ? 'Add a number or fact (how long, how many, what result).' : '숫자(기간·횟수·결과)를 하나 넣으면 훨씬 구체적으로 들려요.')
      : !ex ? (en ? 'Add one real example with “For example, when I…”.' : '실제 경험 사례를 한 문장 넣어 보세요.')
      : role.id === 'host' && ben < 2 ? '“고객님께 이런 혜택이 있다”는 이득을 더 분명히 말해 보세요.'
      : '숫자와 사례가 있어 설득력이 좋아요.' };
    // 직무 적합성
    const kws = en ? EN_FIT : [...role.kw, ...((JOBS[ctx.job || st.job] || {}).kw || []), ...(m.kw || [])];
    const low = t.toLowerCase();
    const hits = [...new Set(kws.filter(k => low.includes(k.toLowerCase())))];
    let fit = clamp(35 + hits.length * 13, 20, 100);
    if (size < expect * 0.5) fit = Math.min(fit, 50);
    C.fit = { score:Math.round(fit), tip: hits.length >= 3 ? `“${hits.slice(0, 3).join('”, “')}” 등 ${role.name} 직무와 연결되는 표현이 좋아요.`
      : `${role.name} 직무와 연결되는 말(예: ${(en ? EN_FIT : role.kw).slice(0, 4).join(', ')})을 넣어 경험을 직무로 연결해 보세요.` };
    // 상황 대처 (역할극·상황형 질문)
    if (kind === 'roleplay' || SITUATION_TYPES.includes(ctx.qtype)){
      const emp = /(죄송|불편|이해|그러셨|걱정|놀라|속상|괜찮으세요|sorry|apolog|understand|i see)/i.test(t);
      const act = /(확인|도와|바로|준비|안내|해결|조치|알아보|가져다|말씀드리|드리겠|let me|i will|right away|check|bring|i'll)/i.test(t);
      const calm = r.filler >= 76;
      const keys = ((ctx.lastPrompt || '').match(/[가-힣]{2,}|[A-Za-z]{4,}/g) || []).filter(w => !/(그런데|근데|있어요|하는데|있나요|저기요)/.test(w));
      const resp = !keys.length || keys.some(w => low.includes(w.toLowerCase().slice(0, Math.max(2, w.length - 1))));
      const sc = 20 + (emp ? 25 : 0) + (act ? 25 : 0) + (calm ? 15 : 0) + (resp ? 15 : 0);
      C.situation = { score:sc, tip: !emp ? (en ? 'Start with empathy: “I’m sorry to hear that.”' : '먼저 상대의 감정을 받아 주세요. (예: “많이 불편하셨겠어요, 죄송합니다.”)')
        : !act ? (en ? 'Offer a concrete action: “Let me check that for you right away.”' : '구체적인 행동을 약속하세요. (예: “지금 바로 확인해 드리겠습니다.”)')
        : !resp ? '상대가 물은 내용에 직접 답했는지 확인해 보세요.'
        : !calm ? '군말을 줄이면 더 침착하고 믿음직해 보여요.' : '공감과 해결책을 침착하게 전달했어요.' };
    }
    // 영어
    if (en){
      const w = r.enWords || [], uniq = new Set(w.map(x => x.toLowerCase())).size, ttr = uniq / Math.max(w.length, 1);
      const parts = [r.speed, r.filler, Math.min(100, w.length * 3.5), Math.min(100, Math.round(ttr * 140)), r.pron || 70];
      C.english = { score:Math.round(avg(parts)), tip:`유창성·어휘 다양성 기준 점수예요(단어 ${w.length}개, 다른 단어 ${uniq}개).${AIX.on ? '' : ' 문법 교정은 AI 연결 시 제공돼요.'}` };
    }
  }
  if (ctx.snapshot) C.face = { score:null, tip:'표정·시선 점수는 AI 연결 시 제공돼요. 아래 사진으로 렌즈를 봤는지, 표정이 내용과 어울리는지 직접 확인해 보세요.' };
  for (const k in C) C[k].src = (k === 'pron' || k === 'speed' || k === 'tone') ? '측정' : '기본';
  return C;
}

function localFollow(text, ctx){
  const asked = ctx.asked || [];
  if (ctx.lang === 'en'){
    const h = FOLLOW_RULES_EN.find(x => x.re.test(text) && !asked.includes(x.q));
    return h ? h.q : 'Could you give me a specific example?';
  }
  const hit = FOLLOW_RULES.find(x => x.re.test(text) && !asked.includes(x.q));
  if (ctx.qtype === 'pressure'){ const pq = PRESSURE_FOLLOWS.find(q => !asked.includes(q)); if (pq && (!hit || Math.random() < .5)) return pq; }
  if (hit) return hit.q;
  const cc = contentCheck({ time:[10, 90] }, text, 30);
  if (!cc.checks[2].ok) return '방금 말씀하신 내용을 실제 경험 사례로 설명해 주시겠어요?';
  if (!cc.checks[1].ok) return '그렇게 생각하는 이유를 구체적으로 말씀해 주시겠어요?';
  return '그 경험을 입사 후 업무에 어떻게 연결할 수 있을까요?';
}

async function evaluate(m, text, p, ctx){
  const r = measure(m, text, p);
  const C = localEval(m, text, r, { ...ctx, dur:p.dur });
  let ai = null, aiErr = null, req = null;
  if (await aiStatus() && ctx.ticket && ctx.ticket !== 'local'){
    try {
      ai = await aiCall('/api/ai/evaluate', req = {
        ck:st.customerKey, ticket:ctx.ticket,
        role:`${(roleOf(m.role) || myRole()).who} (${targetLabel()})`,
        context:ctx.context || m.group || '', kind:ctx.kind, lang:m.lang === 'en' ? 'en' : 'ko',
        question:m.type === 'read' ? m.text : (m.prompt || m.title),
        transcript:ctx.aiTranscript || text,
        metrics:{ 발음:r.pron, 속도:`${r.spm}${r.unit}`, 억양_반음폭:r.semitone == null ? null : +r.semitone.toFixed(1), 군말:r.fillers.length },
        image:ctx.snapshot ? ctx.snapshot.split(',')[1] : undefined,
      });
    } catch (e) { aiErr = e.message; }
  }
  if (ai){
    for (const k of ['logic','persuasion','fit','situation','english','face']){
      const c = ai[k];
      if (c && c.score >= 0) C[k] = { score:clamp(Math.round(c.score), 0, 100), tip:c.tip, src:'AI' };
      else if (k === 'face' && C.face && ctx.snapshot) delete C.face;
    }
  }
  const crit = CRIT_ORDER.filter(k => C[k]).map(k => ({ key:k, name:CRIT_NAMES[k], ...C[k] }));
  const scored = crit.filter(c => c.score != null);
  const total = scored.length ? Math.round(avg(scored.map(c => c.score))) : 0;
  const better = (ai && ai.better_answer) || m.model || (ctx.qtype && MODEL_TPL[ctx.qtype] ? fillT(MODEL_TPL[ctx.qtype], ctx.fill || {}) : '');
  return { crit, total, better, follow:(ai && ai.follow_up) || '', summary:(ai && ai.summary) || '', mode:ai ? 'ai' : 'basic', aiErr, r, req };
}

function critRows(ev){
  const lock = fbLocked(ev);
  return ev.crit.map(c => (lock && CONTENT_KEYS.includes(c.key)) ? `<div class="crit"><div class="metric"><span>${c.name}</span>
    <div class="bar ${c.score == null ? '' : c.score >= 75 ? 'g' : c.score < PASS ? 'r' : ''}"><i style="width:${c.score || 0}%"></i></div><b>${c.score == null ? '—' : c.score}</b></div>
    <p class="ctip locked">🔒 개선 방법은 상세 피드백에서 볼 수 있어요</p></div>` : `<div class="crit"><div class="metric"><span>${c.name}</span>
    <div class="bar ${c.score == null ? '' : c.score >= 75 ? 'g' : c.score < PASS ? 'r' : ''}"><i style="width:${c.score || 0}%"></i></div><b>${c.score == null ? '—' : c.score}</b></div>
    <p class="ctip">${c.src === 'AI' ? '<span class="tag pro">AI</span> ' : c.src === '측정' ? '<span class="tag">측정</span> ' : ''}${esc(c.tip || '')}</p></div>`).join('');
}
function proResultHTML(m, ev, text, o = {}){
  RES = { m, ev, text, o };
  const pass = ev.total >= PASS, lock = fbLocked(ev);
  const hasDetail = ev.crit.some(c => CONTENT_KEYS.includes(c.key)) || ev.better;
  const trans = o.transcriptHTML || (ev.r.words
    ? `<div class="target" style="font-size:18px">${ev.r.words.map(x => `<span class="${x.ok ? 'good' : 'bad'}">${esc(x.w)}</span>`).join(' ')}</div><p class="sub" style="margin-top:6px">AI가 들은 문장: “${esc(text)}”</p>`
    : `<div class="live" style="color:var(--brown)">“${esc(text)}”</div>`);
  return `<div><button class="x" data-act="close" aria-label="닫기">✕</button><div class="sub">${esc(o.group || m.group || '')}</div><h2>${esc(o.title || m.title)}</h2></div>
    <div class="score">${mascot(pass ? 'happy' : 'sad', 110)}
      <div class="ringwrap" style="width:110px;height:110px">${ring(ev.total / 100, 110, pass ? '#58CC02' : '#FF4B4B')}<b style="font-size:30px">${ev.total}</b></div>
      <p class="sub">${ev.mode === 'ai' ? '🤖 AI 코치 분석' : '📐 기본 분석 (AI 미연결)'}${o.reward ? ` · +${o.reward.xp} XP · +${o.reward.coins} 🪙` : ''}</p>
      ${ev.summary ? `<p style="font-weight:800;margin-top:4px;text-align:center">${esc(ev.summary)}</p>` : ''}</div>
    ${ev.aiErr ? `<p class="note">AI 분석을 받지 못해 기본 분석으로 보여 드려요. (${esc(ev.aiErr)})</p>` : ''}
    <div class="card"><h3>항목별 점수와 개선 방법</h3>${critRows(ev)}
      ${lock && hasDetail ? `<div class="unlockbox"><b>✨ 상세 피드백 · 모범 답변</b><p class="sub">발음·속도·억양 분석은 무료예요. 내용 항목의 개선 방법과 모범 답변은 광고 보상 또는 프리미엄으로 열 수 있어요.</p>${unlockButtons('feedback')}</div>` : ''}</div>
    ${ev.better ? (lock ? `<div class="card better lockbox"><div class="blur"><h3>✨ 더 나은 답변 예시</h3><p>결론부터 말씀드리면 저는 이 직무에 맞는 경험을 갖춘 지원자입니다. 실제로 저는 구체적인 성과를 만들었습니다.</p></div>
        <div class="cover"><b>🔒 모범 답변</b></div></div>`
      : `<div class="card better"><h3>✨ 더 나은 답변 예시</h3><p>${esc(ev.better)}</p>${/\[[^\]]+\]/.test(ev.better) ? '<p class="sub" style="margin-top:6px">[ ] 부분을 내 경험으로 채워 말해 보세요.</p>' : ''}</div>`) : ''}
    ${o.follow ? followCardHTML(m, ev, text) : ''}
    ${m.type === 'read' ? sentenceCardHTML(m, ev) : ''}
    ${o.snapshot ? `<div class="card"><h3>📸 녹음 끝 무렵 내 모습</h3><img class="snap" src="${o.snapshot}" alt="녹화 중 내 모습"></div>` : ''}
    <div class="card"><h3>${o.transcriptHTML ? '대화 기록' : '내 답변'}</h3>${trans}
      ${P && P.blob && !o.transcriptHTML ? '<button class="btn ghost sm" style="margin-top:10px" data-act="play">▶ 내 녹음 듣기</button>' : ''}</div>
    ${o.transcriptHTML ? '' : saveBoxHTML()}
    ${o.buttons || ''}`;
}

function proReward(id, title, ev, dur){
  const t = today(), xp = Math.round(ev.total / 5) + 10, coins = Math.round(ev.total / 10);
  st.xp += xp; st.coins += coins; st.wk.xp += xp;
  if (id) st.done[id] = Math.max(st.done[id] || 0, ev.total);
  if (st.lastDay !== t){ st.streak = st.lastDay === addDays(t, -1) ? st.streak + 1 : 1; st.lastDay = t; }
  st.bestStreak = Math.max(st.bestStreak, st.streak);
  st.secs[t] = (st.secs[t] || 0) + Math.round(dur || 0);
  const g = k => (ev.crit.find(c => c.key === k) || {}).score ?? null;
  st.history.push({ t:Date.now(), id:id || 'pro', title, total:ev.total, pron:g('pron'), speed:g('speed'), inton:g('tone'), filler:null, content:g('logic'), spm:ev.r.spm });
  if (st.history.length > 300) st.history.shift();
  save();
  return { xp, coins };
}

// ───────────────────────── 기업·항공사 AI 모의면접 ─────────────────────────
let IV = null;
const ivOrg = () => IV.kind === 'airline' ? airlineOf(IV.org) : companyOf(IV.org);
const ivType = () => IV_TYPES[IV.kind].find(x => x.id === IV.type);
const ivFill = () => IV.kind === 'airline' ? { airline:IV.org, target:ivOrg().name } : { company:IV.org, job:IV.job, target:ivOrg().name };

function ivOpen(kind){
  if (!preCheck('iv:' + kind)) return; // 기업·항공사 모의면접은 프리미엄 (광고 특별 미션으로 하루 체험 가능)
  cleanupRec(); P = null;
  IV = { kind, org:kind === 'airline' ? st.airline : st.company, job:st.job, step:'org' };
  if (IV.org) IV.step = kind === 'company' && !(IV.job && companyOf(IV.org).jobs.includes(IV.job)) ? 'job' : 'type';
  ivSetupRender();
}
function ivSetupRender(){
  const steps = IV.kind === 'airline' ? ['org','type'] : ['org','job','type'];
  const names = { org:IV.kind === 'airline' ? '항공사' : '기업', job:'직무', type:'면접 유형' };
  const at = steps.indexOf(IV.step), org = IV.org ? ivOrg() : null;
  let body;
  if (IV.step === 'org'){
    const list = IV.kind === 'airline' ? AIRLINES : COMPANIES;
    body = `<h3>${IV.kind === 'airline' ? '어느 항공사 면접인가요?' : '어느 기업 면접인가요?'}</h3><div class="orggrid">${list.map(o => `<button class="orgcard ${IV.org === o.id ? 'on' : ''}" data-act="ivpick" data-k="org" data-v="${o.id}">
      <span class="oi">${o.icon}</span><b>${o.name}</b><small>${IV.kind === 'airline' ? (o.type === 'FSC' ? '대형 항공사' : '저비용 항공사') : o.industry}</small></button>`).join('')}</div>`;
  } else if (IV.step === 'job'){
    body = `<h3>${org.name} · 지원 직무</h3><div class="orggrid">${org.jobs.map(j => `<button class="orgcard ${IV.job === j ? 'on' : ''}" data-act="ivpick" data-k="job" data-v="${j}"><b>${JOBS[j].name}</b></button>`).join('')}</div>`;
  } else {
    const vc = (VERIFIED || []).filter(q => q.org === IV.org).length;
    body = `<h3>${org.name}${IV.kind === 'company' ? ' · ' + JOBS[IV.job].name : ''} · 면접 유형</h3>
      <div class="orggrid">${IV_TYPES[IV.kind].map(t => `<button class="orgcard" data-act="ivpick" data-k="type" data-v="${t.id}"><span class="oi">${t.icon}</span><b>${t.name}</b>${t.lang === 'en' ? '<small>English</small>' : ''}</button>`).join('')}</div>
      <div class="card"><h3>질문 출처 안내</h3>
        <p class="sub"><span class="qbadge ok">✅ 확인된 기출</span> 출처가 확인된 실제 면접 질문 · 현재 ${vc}개${vc ? '' : ' (등록된 기출이 없어 AI 예상 질문으로 진행해요)'}</p>
        <p class="sub" style="margin-top:6px"><span class="qbadge ai">🤖 AI 예상 질문</span> ${org.name}의 공개된 사업 정보와 면접 유형으로 만든 연습 질문이에요. 실제 기출이 아니에요.</p>
        <p class="sub" style="margin-top:6px">질문 3개 + 답변마다 꼬리 질문 1개 · ${AIX.on ? '🤖 AI 면접관이 답변을 듣고 꼬리 질문을 만들어요' : '📐 답변 내용에 맞춰 규칙 기반 꼬리 질문을 골라요'}</p></div>`;
  }
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div class="sub">AI 실전 모의면접</div>
    <h2>${IV.kind === 'airline' ? '✈️ 항공사별 면접' : '🏢 기업별 면접'}</h2>
    <div class="steps">${steps.map((s, i) => `<span class="${i <= at ? 'on' : ''}">${i + 1}. ${names[s]}</span>`).join('')}</div>
    ${at > 0 ? '<button class="btn ghost sm" style="margin:6px 0" data-act="ivback">← 이전</button>' : ''}${body}`, true);
}
async function ivStart(type){
  const ticket = await consume('iv:' + IV.kind);
  if (!ticket) return;
  IV.ticket = ticket; IV.depth = 0;
  IV.type = type;
  const t = ivType();
  IV.lang = t.lang || 'ko'; IV.time = t.time;
  const ver = (await loadVerified()).filter(q => q.org === IV.org && q.type === type).map(q => ({ q:q.q, src:'verified', source:q.source, url:q.url }));
  const gen = shuffleArr(QBANK[IV.kind][type]).map(q => ({ q:fillT(q, ivFill()), src:'ai' }));
  IV.queue = [...shuffleArr(ver), ...gen].slice(0, 3); // 확인된 기출을 먼저
  Object.assign(IV, { qi:0, follow:false, answers:[], asked:[], cur:IV.queue[0], pendingFollow:null, step:'run' });
  ivAsk();
}
function ivAsk(){
  const org = ivOrg(), cur = IV.cur, t = ivType();
  cleanupRec(); setSaveCtx(null);
  const m = { id:'iv', type:'speak', lang:IV.lang, title:`${org.name} ${t.name}`, prompt:cur.q,
    time:IV.follow ? [15, 60] : IV.time, ideal:IV.lang === 'en' ? [110, 160] : [250, 340],
    kw:IV.kind === 'company' ? JOBS[IV.job].kw : [], role:IV.kind === 'airline' ? 'crew' : 'job', group:`${org.name} 모의면접` };
  P = { m, phase:'ready', lang:IV.lang === 'en' ? 'en-US' : 'ko-KR', rerender:ivAsk, onDone:ivAnswered };
  const badge = cur.src === 'verified' ? `<span class="qbadge ok">✅ 확인된 기출</span> <a class="sub" href="${esc(cur.url)}" target="_blank" rel="noopener">출처: ${esc(cur.source)}</a>`
    : cur.src === 'follow' ? `<span class="qbadge fu">↪ 꼬리 질문${cur.ai ? ' · AI 생성' : ''}</span>` : '<span class="qbadge ai">🤖 AI 예상 질문</span>';
  openOverlay(`<div class="row sp"><div><div class="sub">${esc(org.name)}${IV.kind === 'company' ? ' · ' + JOBS[IV.job].name : ''} · ${t.name}</div>
      <b>질문 ${IV.qi + 1} / ${IV.queue.length}${IV.follow ? ' · 꼬리 질문' : ''}</b></div><button class="btn ghost sm" data-act="ivend">면접 종료</button></div>
    <div class="ivstage">${mascot('idle', 104, { stage:3, equip:{ glass:'glass' } })}<div class="ivbubble">${badge}<p>${esc(cur.q)}</p>
      <button class="btn ghost sm" data-act="ivsay">🔊 다시 듣기</button></div></div>
    ${recDock(IV.lang === 'en' ? 'Listen to the question and press the mic to answer in English.' : '질문을 듣고 마이크 버튼을 눌러 답변하세요')}`, true);
  say(cur.q, IV.lang);
}
async function ivAnswered(text){
  const p = P, m = p.m, cur = IV.cur, iv = IV;
  openOverlay(loadingHTML(AIX.on ? 'AI 면접관이 답변을 듣고 있어요…' : '답변을 분석하고 있어요…'), true);
  const ev = await evaluate(m, text, p, { kind:'interview', qtype:iv.type, lang:iv.lang, lastPrompt:cur.q, ticket:iv.ticket, interview:true,
    context:`${ivOrg().name} ${iv.kind === 'company' ? JOBS[iv.job].name + ' 직무 ' : '객실승무원 '}${ivType().name}${iv.follow ? ' (꼬리 질문)' : ''}`, fill:ivFill() });
  if (IV !== iv || P !== p) return;
  growAfter({ kind:'iv_answer', id:`iv:${iv.org}:${iv.type}`, title:m.title, total:ev.total, ev, text, m, recId:null, dur:p.dur,
    org:iv.org, orgName:ivOrg().name, ivKind:iv.kind, type:iv.type, q:cur.q, qsrc:cur.src, follow:iv.follow });
  setSaveCtx({ blob:p.blob, title:`${ivOrg().name} · ${cur.q.slice(0, 30)}`, total:ev.total, mid:m.id, kind:'interview', pf:st.portfolio[st.portfolio.length - 1] });
  iv.answers.push({ q:cur.q, src:cur.src, follow:iv.follow, text, ev, dur:p.dur || 0 });
  iv.asked.push(cur.q);
  const maxDepth = ENT.premium ? 2 : 1; // 프리미엄: 꼬리 질문 확장(질문당 2개)
  const fq = (iv.depth || 0) < maxDepth ? (ev.follow || localFollow(text, { lang:iv.lang, qtype:iv.type, asked:iv.asked })) : null;
  iv.pendingFollow = fq ? { q:fq, src:'follow', ai:!!ev.follow } : null;
  const isLast = iv.qi >= iv.queue.length - 1 && !fq;
  p.phase = 'result';
  openOverlay(proResultHTML(m, ev, text, { title:`답변 ${iv.answers.length} · ${ev.total}점`, group:`Q. ${cur.q}`, buttons:`
    ${fq ? `<div class="card fucard"><b>↪ 면접관의 꼬리 질문${ev.follow ? ' (AI 생성)' : ''}</b><p>${esc(fq)}</p></div>` : ''}
    <div class="row" style="gap:10px;padding-bottom:20px"><button class="btn ghost" data-act="ivend">면접 끝내기</button>
      <button class="btn green" data-act="ivnext">${fq ? '꼬리 질문 답하기 →' : isLast ? '🏁 결과 보기' : '다음 질문 →'}</button></div>` }), true);
}
function ivNext(){
  if (IV.pendingFollow){ IV.cur = IV.pendingFollow; IV.pendingFollow = null; IV.follow = true; IV.depth = (IV.depth || 0) + 1; return ivAsk(); }
  IV.qi++; IV.follow = false; IV.depth = 0;
  if (IV.qi >= IV.queue.length) return ivReport();
  IV.cur = IV.queue[IV.qi]; ivAsk();
}
function ivReport(){
  cleanupRec(); P = null;
  try { speechSynthesis.cancel(); } catch {}
  const A = IV.answers;
  if (!A.length){ IV = null; return closeOverlay(); }
  const total = Math.round(avg(A.map(a => a.ev.total)));
  const agg = {};
  A.forEach(a => a.ev.crit.forEach(c => { if (c.score != null) (agg[c.key] = agg[c.key] || []).push(c.score); }));
  const crit = CRIT_ORDER.filter(k => agg[k]).map(k => ({ key:k, name:CRIT_NAMES[k], score:Math.round(avg(agg[k])) }));
  const sorted = [...crit].sort((a, b) => b.score - a.score), best = sorted[0], worst = sorted[sorted.length - 1];
  const mode = A.some(a => a.ev.mode === 'ai') ? 'ai' : 'basic';
  const title = `${ivOrg().name} ${ivType().name}`;
  const rw = proReward(null, title, { total, crit, r:{ spm:null } }, sum(A.map(a => a.dur)));
  st.sessions.unshift({ t:Date.now(), kind:'interview', title, total, n:A.length, mode, org:IV.org, ivKind:IV.kind, type:IV.type });
  st.sessions = st.sessions.slice(0, 50); save();
  growAfter({ kind:'interview', id:`iv:${IV.kind}`, title, total, org:IV.org, ivKind:IV.kind, type:IV.type, noLog:true });
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button>
    <div style="text-align:center"><div class="sub">🏁 모의면접 결과</div><h2>${esc(title)}</h2>
      <div class="score">${mascot(total >= PASS ? 'happy' : 'sad', 110)}<div class="ringwrap" style="width:110px;height:110px">${ring(total / 100, 110, total >= PASS ? '#58CC02' : '#FF4B4B')}<b style="font-size:30px">${total}</b></div>
      <p class="sub">답변 ${A.length}개 · ${mode === 'ai' ? '🤖 AI 평가' : '📐 기본 평가'} · +${rw.xp} XP · +${rw.coins} 🪙</p></div></div>
    <div class="stats"><div class="stat"><b>💪</b><span>강점: ${best.name}</span></div><div class="stat"><b>🎯</b><span>보완: ${worst.name}</span></div><div class="stat"><b>${A.filter(a => a.follow).length}</b><span>꼬리 질문 답변</span></div></div>
    <div class="card"><h3>항목별 평균</h3>${crit.map(c => `<div class="metric"><span>${c.name}</span><div class="bar ${c.score >= 75 ? 'g' : c.score < PASS ? 'r' : ''}"><i style="width:${c.score}%"></i></div><b>${c.score}</b></div>`).join('')}</div>
    <div class="card"><h3>질문별 점수</h3>${A.map(a => `<div class="qrow"><span class="qbadge ${a.src === 'verified' ? 'ok' : a.follow ? 'fu' : 'ai'}">${a.src === 'verified' ? '✅ 기출' : a.follow ? '↪ 꼬리' : '🤖 예상'}</span>
      <span class="grow">${esc(a.q)}</span><b>${a.ev.total}</b></div>`).join('')}</div>
    ${nextStepHTML(null)}
    <button class="btn ghost" style="margin:10px 0 20px" data-act="ivagain">🔁 같은 조건으로 다시</button>`, true);
}

// ───────────────────────── AI 대화형 역할극 ─────────────────────────
let RP = null;
const lastAi = () => [...RP.hist].reverse().find(h => h.role === 'ai')?.text || '';
async function rpStart(scId, itemId){
  const base = SCENARIOS[scId]; if (!base) return;
  const item = itemId || 'rp:' + scId;
  if (!preCheck(item)) return;
  const ticket = await consume(item);
  if (!ticket) return;
  cleanupRec(); P = null;
  const sc = { ...base, id:scId, setting:fillT(base.setting) };
  RP = { ticket, sc, itemId, hist:[{ role:'ai', text:sc.opening }], turn:0, used:new Set(), lineIdx:0, turnsData:[], ended:false, ai:await aiStatus() };
  rpRender();
  say(sc.opening, sc.lang);
}
function rpRender(busy = false){
  const sc = RP.sc;
  cleanupRec();
  P = { m:{ id:'rp', type:'speak', lang:sc.lang, title:sc.title, prompt:lastAi(), time:[3, 90], ideal:sc.lang === 'en' ? [110, 160] : [260, 360],
    role:RP.itemId ? TRK[RP.itemId].role : st.role, group:'AI 역할극' },
    phase:'ready', lang:sc.lang === 'en' ? 'en-US' : 'ko-KR', rerender:() => rpRender(), onDone:rpAnswered };
  const chat = RP.hist.map(h => h.role === 'event' ? `<div class="evt">${esc(h.text)}</div>`
    : `<div class="msg ${h.role}">${h.role === 'ai' ? `<span class="av">${sc.avatar}</span>` : ''}<div class="mb">${esc(h.text)}</div></div>`).join('');
  const dock = RP.ended ? `<button class="btn green" style="margin-top:12px" data-act="rpend">📊 대화 평가 보기</button>`
    : busy ? '' : recDock(sc.lang === 'en' ? 'Press the mic and answer in English.' : `${sc.me}(으)로서 답하려면 마이크를 누르세요`);
  openOverlay(`<div class="row sp"><div><div class="sub">🎭 AI 역할극 · 나는 ${esc(sc.me)}</div><b>${esc(sc.title)}</b></div>
      <button class="btn ghost sm" data-act="rpend">${RP.ended ? '평가 보기' : '끝내기'}</button></div>
    <p class="sub" style="margin:6px 0">📍 ${esc(sc.setting)}<br>🎯 ${esc(sc.goal)}</p>
    <div class="chat" id="chat">${chat}${busy ? `<div class="msg ai"><span class="av">${sc.avatar}</span><div class="mb typing">···</div></div>` : ''}</div>
    <div class="sub" style="text-align:center;margin-top:6px">대화 ${Math.min(RP.turn + (RP.ended ? 0 : 1), sc.turns)} / ${sc.turns} · ${RP.ai ? '🤖 AI가 실시간으로 대답해요' : '📐 규칙 기반 상대역 (AI 미연결)'}
      <button class="btn ghost sm" style="padding:3px 8px;margin-left:4px" data-act="rpsay" aria-label="다시 듣기">🔊</button></div>
    ${dock}`, true);
  const c = $('#chat'); if (c) c.scrollTop = c.scrollHeight;
}
function rpLocalNext(text, last){
  const sc = RP.sc;
  if (last) return { reply:sc.closing, event:'', end:true };
  const evt = sc.events && sc.events[RP.turn];
  if (evt) return { reply:evt.say, event:evt.note, end:false };
  const i = sc.react.findIndex((x, j) => !RP.used.has(j) && x.re.test(text));
  if (i >= 0){ RP.used.add(i); return { reply:sc.react[i].say, event:'', end:false }; }
  const short = sc.lang === 'en' ? (text.match(/[A-Za-z]+/g) || []).length < 4 : sylCount(text) < 8;
  if (short) return { reply:sc.lang === 'en' ? 'Sorry, could you explain that a little more?' : '네? 조금만 더 자세히 말해 주실래요?', event:'', end:false };
  return { reply:sc.lines[RP.lineIdx++ % sc.lines.length], event:'', end:false };
}
async function rpAnswered(text){
  const rp = RP, sc = rp.sc, p = P;
  rp.hist.push({ role:'user', text });
  rp.turnsData.push({ text, dur:p.dur || 0, voiced:p.voiced || 0, confs:p.confs || [], f0s:p.f0s || [] });
  rp.turn++;
  const last = rp.turn >= sc.turns;
  rpRender(true);
  let next = null;
  if (rp.ai){
    try {
      next = await aiCall('/api/ai/turn', { scenario:{ setting:sc.setting, persona:sc.persona, goal:sc.goal, me:sc.me, them:sc.them, lang:sc.lang },
        history:rp.hist.filter(h => h.role !== 'event').map(h => ({ role:h.role, text:h.text })), turn:rp.turn, turns:sc.turns,
        ck:st.customerKey, ticket:rp.ticket }, 45000);
      if (!next || !next.reply) throw new Error('AI 대사가 비어 있어요');
    } catch (e) { next = null; rp.ai = false; toast(`AI 응답을 받지 못해 규칙 기반으로 이어 가요 (${e.message})`); }
  }
  if (RP !== rp) return;
  if (!next) next = rpLocalNext(text, last);
  if (next.event) rp.hist.push({ role:'event', text:/^⚡/.test(next.event) ? next.event : '⚡ 돌발: ' + next.event });
  rp.hist.push({ role:'ai', text:next.reply });
  if (last || next.end) rp.ended = true;
  rpRender();
  say(next.reply, sc.lang);
}
async function rpReport(){
  const rp = RP, sc = rp.sc, T = rp.turnsData;
  cleanupRec();
  try { speechSynthesis.cancel(); } catch {}
  if (!T.length){ RP = null; return closeOverlay(); }
  await adBeforeResult(); if (RP !== rp) return; // 역할극은 대화가 끝나고 결과 보기 전에 한 번
  openOverlay(loadingHTML(AIX.on ? 'AI 코치가 대화를 돌아보고 있어요…' : '대화를 분석하고 있어요…'), true);
  const text = T.map(x => x.text).join(' ');
  const agg = { confs:T.flatMap(x => x.confs), f0s:T.flatMap(x => x.f0s), dur:sum(T.map(x => x.dur)), voiced:sum(T.map(x => x.voiced)) || sum(T.map(x => x.dur)) };
  const m = { id:rp.itemId || 'rp', type:'speak', lang:sc.lang, title:sc.title, prompt:`[역할극] 상황: ${sc.setting} / 사용자 역할: ${sc.me} / 상대: ${sc.them} / 목표: ${sc.goal}`,
    time:[sc.turns * 5, sc.turns * 90], ideal:sc.lang === 'en' ? [110, 160] : [260, 360], role:rp.itemId ? TRK[rp.itemId].role : st.role, model:sc.model, group:'AI 역할극 결과' };
  const dialog = rp.hist.map(h => `${h.role === 'ai' ? sc.them : h.role === 'user' ? sc.me + '(사용자)' : '상황'}: ${h.text}`).join('\n');
  const ev = await evaluate(m, text, agg, { kind:'roleplay', ticket:rp.ticket, lang:sc.lang, context:`AI 역할극 · ${sc.title}`, aiTranscript:dialog, turnTexts:T.map(x => x.text),
    lastPrompt:rp.hist.filter(h => h.role === 'ai').map(h => h.text).join(' ') });
  if (RP !== rp) return;
  const rw = proReward(rp.itemId, sc.title, ev, agg.dur);
  st.sessions.unshift({ t:Date.now(), kind:'roleplay', title:sc.title, total:ev.total, n:T.length, mode:ev.mode });
  st.sessions = st.sessions.slice(0, 50); save();
  growAfter({ kind:'roleplay', id:rp.itemId || `rp:${sc.id}`, title:sc.title, total:ev.total, ev, text:dialog, m, dur:agg.dur });
  P = { m, phase:'result' };
  const log = `<div class="chat small">${rp.hist.map(h => h.role === 'event' ? `<div class="evt">${esc(h.text)}</div>`
    : `<div class="msg ${h.role}">${h.role === 'ai' ? `<span class="av">${sc.avatar}</span>` : ''}<div class="mb">${esc(h.text)}</div></div>`).join('')}</div>`;
  openOverlay(proResultHTML(m, ev, text, { title:`${sc.title} · 결과`, reward:rw, transcriptHTML:log, buttons:`
    ${nextStepHTML(rp.itemId)}
    <button class="btn ghost" style="margin:10px 0 20px" data-act="rpagain">🔁 같은 역할극 다시 하기</button>` }), true);
}

// ───────────────────────── 동작 ─────────────────────────
const PRO_ACT = {
  pmode: d => {
    if (!P || P.phase !== 'ready') return;
    P.mode = d.v; proPracticeRender();
  },
  login: d => {
    const email = (($('#lemail') || {}).value || '').trim();
    const pw = $('#lpw'); if (pw) pw.value = '';
    st.login = { method:d.m, email:d.m === 'email' ? email.slice(0, 60) : '', t:Date.now() };
    try { sessionStorage.setItem('ttobak.session', '1'); } catch {}
    // 로그인할 때마다: 어떤 유형인지 고르기 → 목표 설정 (이전 선택은 미리 골라 둠, 기록은 유지)
    Object.assign(ONB, { step:0, role:st.role, airline:st.airline, company:st.company, job:st.job });
    st.role = null;
    if (d.m === 'email' && email && st.name === DEF.name) st.name = email.split('@')[0].slice(0, 12) || st.name;
    save(); render(); scrollTo(0, 0);
    toast(d.m === 'guest' ? '비회원으로 시작해요 🐥' : `${LOGIN_NAME[d.m]}로 로그인했어요 🐥`);
  },
  logout: () => { if (!confirm('로그아웃할까요? 연습 기록은 이 기기에 그대로 남아요.')) return; st.login = null; try { sessionStorage.removeItem('ttobak.session'); } catch {} save(); render(); scrollTo(0, 0); },
  onbrole: d => { ONB.role = d.id; ONB.step = 1; render(); scrollTo(0, 0); },
  onbpick: d => { ONB[d.k] = d.v || null; render(); },
  onbback: () => { ONB.step = 0; render(); scrollTo(0, 0); },
  onbdone: () => {
    st.role = ONB.role;
    if (ONB.role === 'crew') st.airline = ONB.airline || null;
    if (ONB.role === 'job'){ st.company = ONB.company || null; st.job = ONB.job || null; }
    st.tab = 'home'; TRACK_PEEK = null; save(); render(); scrollTo(0, 0);
    toast(`${roleOf(st.role).who} 맞춤으로 구성했어요!`);
  },
  rolechange: () => {
    Object.assign(ONB, { step:0, role:st.role, airline:st.airline, company:st.company, job:st.job });
    st.role = null; save();
    if (!$('#overlay').hidden) closeOverlay(); else render();
    scrollTo(0, 0);
  },
  trk: d => openTrackItem(d.id),
  trknext: d => {
    const all = TRACKS[TRK[d.id].role].flatMap(md => md.items), i = all.findIndex(x => x.id === d.id);
    openTrackItem(all[(i + 1) % all.length].id);
  },
  course: d => courseSheet(d.id),
  peekrole: d => { TRACK_PEEK = d.id; render(); scrollTo(0, 0); },
  unpeek: () => { TRACK_PEEK = null; render(); scrollTo(0, 0); },
  ttstoggle: () => { st.tts = !st.tts; save(); if (!st.tts) try { speechSynthesis.cancel(); } catch {} render(); },
  ivopen: d => ivOpen(d.kind),
  ivpick: d => {
    if (d.k === 'org'){ IV.org = d.v; IV.step = IV.kind === 'company' ? 'job' : 'type'; if (IV.kind === 'company' && !companyOf(d.v).jobs.includes(IV.job)) IV.job = null; }
    else if (d.k === 'job'){ IV.job = d.v; IV.step = 'type'; }
    else return ivStart(d.v);
    ivSetupRender();
  },
  ivback: () => { const s = IV.kind === 'airline' ? ['org','type'] : ['org','job','type']; IV.step = s[Math.max(0, s.indexOf(IV.step) - 1)]; ivSetupRender(); },
  ivsay: () => IV && IV.cur && say(IV.cur.q, IV.lang),
  ivnext: () => ivNext(),
  ivend: () => (IV && IV.answers && IV.answers.length) ? ivReport() : (IV = null, closeOverlay()),
  ivagain: () => ivStart(IV.type),
  rpend: () => rpReport(),
  rpagain: () => rpStart(RP.sc.id, RP.itemId),
  rpsay: () => RP && say(lastAi(), RP.sc.lang),
};
