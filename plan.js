'use strict';
/* 또박(TTOBAK) — 이용권 3단계
   · 일반 무료(FREE): AI 음성 분석 무제한, 기본 피드백·연습, AI 원고 읽기 기본, 녹음 비교 최근 1개월, 녹음 저장 시 짧은 광고
   · 광고 보상(AD REWARD): 분석 결과 전 짧은 광고는 그대로, 사용자가 고를 때만 보상형 광고 → AI 원고 추가 기능 체험 / 상세 피드백 등
   · 프리미엄(PREMIUM): 광고 없음, 녹음 비교 최근 1년, 취약점 심층 분석·맞춤 코칭, AI 원고 읽기 전체 기능
   권한은 server.py가 판단하고, 이 파일은 서버 상태(ENT)를 화면에 반영한다. */

const FREE_LIMIT = 3;
const ENT = { loaded:false, offline:false, premium:false, premiumUntil:null, usage:{ used:0, limit:FREE_LIMIT, free:FREE_LIMIT, adBonus:0 },
  credits:{}, ads:{ enabled:false, provider:null, test:false, today:{}, caps:{}, dailyMax:0, minSeconds:15 }, unlocks:[], items:[], demo:false };
const AD_REWARDS = {
  adfree:{ name:'오늘 광고 없이 분석 보기', icon:'🚫' }, scriptplus:{ name:'광고 보상 원고 팩·원고 추가 기능 오늘 열기', icon:'📺' },
  analysis:{ name:'AI 분석 1회 추가', icon:'🎙️' }, feedback:{ name:'상세 피드백·모범 답변 1회', icon:'✨' },
  followup:{ name:'꼬리 질문 1회', icon:'↪' }, mission:{ name:'오늘의 특별 미션 열기', icon:'⭐' }, item:{ name:'리본 핀 (꾸미기)', icon:'🎀' },
};
// 실제 광고 SDK 설정 (외부 연동 필요). 비어 있으면 실제 광고는 재생하지 않는다.
const AD_CONFIG = { gptAdUnit:'' }; // 예: '/네트워크코드/ttobak_rewarded' (Google Ad Manager 보상형 웹 광고 단위)

// 서버(server.py PREMIUM_TRACK_ITEMS·is_premium_item)와 같은 규칙.
// 프리미엄: 기업·항공사 모의면접, 면접·PT 코스, 심화 AI 역할극. 원고 읽기·말하기 연습과 직업별 기본 역할극은 무료.
const PREMIUM_ITEMS = new Set(['crew.airline.0','job.company.0','host.price.0','host.live.0','reporter.sudden.0','crew.complaint.0','crew.emergency.0','crew.english.3','job.pressure.0',
  'ci1','ci2','ci3','cp1','cp2','cp3']);
const isPremiumItem = id => !!id && (id.startsWith('iv:') || PREMIUM_ITEMS.has(id) || /^[a-z]+\.pro\.\d+$/.test(id)); // 💎 프리미엄 실전 과정 포함
const isAdItem = id => !!id && /^[a-z]+\.adpack\.\d+$/.test(id);                                          // 📺 광고 보상 원고 팩
const scriptPlusOk_ = () => ENT.premium || ENT.unlocks.includes('scriptplus');
const hasAccess = id => isAdItem(id) ? scriptPlusOk_() : (!isPremiumItem(id) || ENT.premium || ENT.unlocks.includes(id));
const tierOf = id => isAdItem(id) ? 'ad' : isPremiumItem(id) ? 'pro' : 'free';
const remaining = () => ENT.usage.unlimited ? Infinity : Math.max(0, ENT.usage.limit - ENT.usage.used);
const adFreeToday = () => ENT.premium;  // 분석 결과 전 광고 없음: 프리미엄만 (일반 무료·광고 보상은 짧은 광고)
const scriptPlusOk = scriptPlusOk_; // AI 원고 읽기 추가 기능
const recordDays = () => ENT.recordDays || (ENT.premium ? 365 : 30);         // 녹음 비교 기간
const tierName = () => ENT.premium ? '💎 프리미엄' : ENT.unlocks.includes('scriptplus') ? '📺 광고 보상' : '🐣 일반 무료';
const adsToday = () => Object.values(ENT.ads.today || {}).reduce((a, b) => a + b, 0);
const adLeft = r => ENT.ads.enabled ? Math.max(0, Math.min((ENT.ads.caps[r] || 0) - ((ENT.ads.today || {})[r] || 0), ENT.ads.dailyMax - adsToday())) : 0;
const credit = k => (ENT.credits || {})[k] || 0;
const fmtDate = s => s ? new Date(s).toLocaleDateString('ko-KR') : '';

// ── 관리자 모드 스위치 (기본 켜짐): 설정·플랜 페이지에서 켜고 끈다. 켜져 있으면 '결제하기' → 결제 없이 프리미엄 ──
const adminOn = () => localStorage.getItem('ttobak.admin') !== '0';
function setAdmin(on){ localStorage.setItem('ttobak.admin', on ? '1' : '0'); }

// ── 서버 없이 열었을 때(index.html 파일을 바로 열기): 서버와 같은 규칙으로 이 기기에서 이용권을 관리 ──
const LOCAL_KEY = 'ttobak.ent';
const L_CAPS = { adfree:1, scriptplus:1, feedback:5, followup:5, mission:1, item:1 }, L_DAILY_MAX = 10, L_MIN_SEC = 15;
function lget(){
  let s; try { s = JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch { s = {}; }
  if (s.day !== today()){ s.day = today(); s.ads = {}; s.unlocks = []; s.used = 0; s.pending = null; } // 일일 초기화
  s.credits = s.credits || {}; s.items = s.items || []; s.hist = s.hist || [];
  return s;
}
const lput = s => localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
function localMe(s = lget()){
  const prem = !!(s.premiumUntil && Date.parse(s.premiumUntil) > Date.now());
  return { premium:prem, premiumUntil:prem ? s.premiumUntil : null, plan:prem ? 'premium' : 'free', recordDays:prem ? 365 : 30,
    usage:{ used:s.used || 0, limit:Infinity, free:Infinity, adBonus:0, unlimited:true }, credits:s.credits, unlocks:s.unlocks, items:s.items,
    ads:{ enabled:!prem, provider:'test', test:true, today:s.ads, caps:L_CAPS, dailyMax:L_DAILY_MAX, minSeconds:L_MIN_SEC } };
}
function localApi(path, b = {}){
  const s = lget(), no = (code, message) => { throw Object.assign(new Error(message), { code }); };
  const ok = (extra = {}) => { lput(s); return { ok:true, ...extra, me:localMe(s) }; };
  const prem = localMe(s).premium, hist = id => s.hist.find(h => h.id === id);
  switch (path){
    case '/api/usage/consume': s.used = (s.used || 0) + 1; return ok({ ticket:'local' });
    case '/api/credits/use':
      if (!prem){ if (!(s.credits[b.kind] > 0)) no('NO_CREDIT', '이용권이 없어요. 광고 보상이나 프리미엄으로 열 수 있어요.'); s.credits[b.kind]--; }
      return ok();
    case '/api/ads/start': {
      if (prem) no('PREMIUM', '프리미엄은 광고 없이 이용해요.');
      if (!L_CAPS[b.reward]) no('BAD', '받을 수 없는 보상이에요.');
      const n = Object.values(s.ads).reduce((a, c) => a + c, 0);
      if (n >= L_DAILY_MAX || (s.ads[b.reward] || 0) >= L_CAPS[b.reward]) no('AD_LIMIT', '오늘 받을 수 있는 광고 보상을 모두 받았어요.');
      if (s.pending){ const h = hist(s.pending.id); if (h && h.status === 'started') h.status = 'expired'; }
      const id = 'L' + Date.now();
      s.pending = { id, reward:b.reward, target:b.target || '', t:Date.now() };
      s.hist.unshift({ id, reward:b.reward, at:new Date().toISOString(), provider:'test', status:'started' }); s.hist.length = Math.min(s.hist.length, 50);
      return ok({ id, provider:'test', minSeconds:L_MIN_SEC });
    }
    case '/api/ads/cancel': { const h = hist(b.id); if (h && h.status === 'started') h.status = 'cancelled'; if (s.pending && s.pending.id === b.id) s.pending = null; return ok(); }
    case '/api/ads/complete': {
      const pd = s.pending, h = hist(b.id);
      if (!pd || pd.id !== b.id || !h || h.status !== 'started') no('AD_NOT_FOUND', '광고 기록을 찾을 수 없어요.');
      if (Date.now() - pd.t < L_MIN_SEC * 1000) no('AD_TOO_SOON', '광고를 끝까지 봐야 보상을 받을 수 있어요.');
      const r = pd.reward; s.pending = null; h.status = 'rewarded'; s.ads[r] = (s.ads[r] || 0) + 1;
      if (r === 'feedback' || r === 'followup') s.credits[r] = (s.credits[r] || 0) + 1;
      else if (r === 'mission'){ if (pd.target && !s.unlocks.includes(pd.target)) s.unlocks.push(pd.target); }
      else if (r === 'adfree' || r === 'scriptplus'){ if (!s.unlocks.includes(r)) s.unlocks.push(r); }
      else if (r === 'item'){ if (pd.target && !s.items.includes(pd.target)) s.items.push(pd.target); }
      return ok();
    }
    case '/api/items/claim': if (!prem) no('PREMIUM_REQUIRED', '광고 보상 또는 프리미엄으로 받을 수 있어요.'); if (!s.items.includes(b.item)) s.items.push(b.item); return ok();
    case '/api/dev/premium':
      if (!adminOn()) no('DEMO_OFF', '관리자 모드를 켜야 쓸 수 있어요.');
      s.premiumUntil = b.on ? new Date(Math.max(Date.now(), Date.parse(s.premiumUntil || 0) || 0) + (b.days || 30) * 864e5).toISOString() : null;
      return ok();
  }
  no('OFFLINE', '이 기능은 온라인(서버) 버전에서 쓸 수 있어요.');
}

async function entPost(path, body){
  if (ENT.offline) return localApi(path, body);
  let r;
  try { r = await fetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ ...body, ck:st.customerKey }) }); }
  catch { throw Object.assign(new Error('서버에 연결할 수 없어요.'), { code:'OFFLINE' }); }
  const j = await r.json().catch(() => null);
  if (!j) throw Object.assign(new Error('서버(또박 실행.bat)로 앱을 열어야 해요.'), { code:'OFFLINE' });
  if (!r.ok) throw Object.assign(new Error(j.message || '요청을 처리하지 못했어요.'), { code:j.code });
  return j;
}
function applyMe(me){
  Object.assign(ENT, me, { loaded:true, offline:false });
  st.premium = ENT.premium;
  (me.items || []).forEach(i => { if (!st.owned.includes(i)) st.owned.push(i); });
  save();
}
function goOffline(){
  applyMe(localMe());
  ENT.offline = true;
}
async function refreshMe(rerender = true){
  if (!st.customerKey) return;
  try {
    const r = await fetch('/api/me?ck=' + encodeURIComponent(st.customerKey), { cache:'no-store' });
    const j = await r.json(); if (!r.ok) throw 0;
    applyMe(j);
  } catch { goOffline(); }
  if (rerender && st.login && st.role) render();
}

// ── AI 분석 횟수: 시작 전 확인(화면용) → 서버에서 차감하고 이용권(ticket) 발급 ──
function preCheck(item){
  if (!hasAccess(item)){ lockSheet(item); return false; }
  if (remaining() <= 0){ quotaSheet(); return false; }
  return true;
}
async function consume(item){
  try { const j = await entPost('/api/usage/consume', { item:item || '' }); applyMe(j.me); return j.ticket; }
  catch (e) {
    if (e.code === 'QUOTA_EXCEEDED'){ await refreshMe(false); quotaSheet(); }
    else if (e.code === 'PREMIUM_REQUIRED') lockSheet(item);
    else if (e.code === 'OFFLINE'){ goOffline(); return consume(item); }
    else toast(e.message);
    return null;
  }
}

// ── 무료 횟수 소진 / 프리미엄 콘텐츠: 사용자가 연습을 시작하려 할 때만 뜨는 안내 (자동 반복 팝업 없음) ──
function quotaSheet(){
  const left = adLeft('analysis');
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center">${mascot('sad', 110)}
    <h2>오늘 무료 AI 분석을 모두 썼어요</h2>
    <p class="note" style="font-weight:800">📄 원고 읽기 연습은 횟수 제한 없이 계속할 수 있어요!</p><p class="sub" style="margin:6px 0 14px">무료 ${ENT.usage.free}회${ENT.usage.adBonus ? ` + 광고 보상 ${ENT.usage.adBonus}회` : ''}를 모두 사용했어요. 자정에 다시 ${ENT.usage.free}회로 충전돼요.</p></div>
    ${left ? `<button class="btn green" data-act="adreward" data-r="analysis">📺 광고 보고 1회 추가하기 <small>(오늘 ${left}번 더 가능)</small></button>`
      : `<p class="note">${ENT.offline ? '광고 보상은 서버(또박 실행.bat)로 실행했을 때만 받을 수 있어요.' : '오늘 받을 수 있는 광고 보상을 모두 받았어요.'}</p>`}
    <button class="btn" style="margin-top:10px" data-act="goscript">📄 원고 읽기 연습하러 가기 (무제한)</button>
    <button class="btn ghost" style="margin-top:10px" data-act="close">🌙 내일 다시 할게요</button>
    <p class="sub" style="text-align:center;margin-top:12px">기록 보기·도감·챌린지 둘러보기는 횟수와 상관없이 쓸 수 있어요.</p>
    <button class="linkbtn" data-act="plans">💎 플랜 비교 보기</button>`);
}
// 📺 광고 보상 콘텐츠(원고 팩) 잠금 안내: 보상형 광고(사용자가 선택) 또는 프리미엄
function adLockSheet(item){
  const t = TRK[item] ? missionFor(item).title : '광고 보상 원고 팩', left = adLeft('scriptplus');
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center"><div style="font-size:44px">📺</div>
    <h2>${esc(t)}</h2><p class="sub" style="margin:6px 0 14px">광고 보상 원고 팩이에요. 보상형 광고를 끝까지 보면 오늘 하루 <b>모든 직업의 원고 팩</b>과<br>🔊 모범 낭독 · 📊 문장별 분석 · ✍️ AI 원고 만들기가 함께 열려요.</p></div>
    ${left ? `<button class="btn green" data-act="adreward" data-r="scriptplus" data-t="sheet">📺 광고 보고 오늘 하루 열기 (15초)</button>` : `<p class="note">${ENT.premium ? '' : '오늘은 이 광고 보상을 이미 받았어요. 내일 다시 열 수 있어요.'}</p>`}
    <button class="btn ghost" style="margin-top:10px" data-act="plans">💎 프리미엄은 항상 열려 있어요</button>
    <button class="btn ghost" style="margin-top:10px" data-act="close">닫기</button>`);
}
function lockSheet(item){
  if (isAdItem(item)) return adLockSheet(item);
  const t = TRK[item] ? missionFor(item).title : item && item.startsWith('iv:') ? (item === 'iv:airline' ? '항공사별 AI 모의면접' : '기업별 AI 모의면접') : '프리미엄 커리큘럼';
  const left = adLeft('mission');
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center"><div style="font-size:44px">💎</div>
    <h2>${esc(t)}</h2><p class="sub" style="margin:6px 0 14px">💎 프리미엄 연습이에요 (모의면접·심화 역할극·프리미엄 실전 과정).<br>기본 원고 읽기·말하기 연습과 직업별 기본 역할극은 무료로 모두 이용할 수 있어요.</p></div>
    ${left ? `<button class="btn green" data-act="adreward" data-r="mission" data-t="${esc(item)}">📺 광고 보고 오늘 하루 체험하기</button>
      <p class="sub" style="text-align:center;margin-top:6px">특별 미션은 하루 1번 받을 수 있어요. 분석 횟수는 따로 1회 써요.</p>` : ''}
    <button class="btn ghost" style="margin-top:10px" data-act="plans">💎 플랜 비교 보기</button>
    <button class="btn ghost" style="margin-top:10px" data-act="close">닫기</button>`);
}

// ── 보상형 광고 (사용자가 버튼을 눌렀을 때만) ──
let AD_BUSY = false;
async function watchAd(reward, target = ''){
  if (AD_BUSY) return null;
  if (ENT.premium){ toast('프리미엄은 광고 없이 이용해요.'); return null; }
  AD_BUSY = true;
  try {
    let s;
    try { s = await entPost('/api/ads/start', { reward, target }); } catch (e) { toast(e.message); return null; }
    const result = s.provider === 'test' ? await testAd(s, reward) : await gptRewardedAd(s);
    if (result !== 'completed'){
      entPost('/api/ads/cancel', { id:s.id }).catch(() => {});
      toast(result === 'unavailable' ? '지금은 광고를 불러올 수 없어요.' : '광고를 끝까지 보지 않아 보상이 지급되지 않았어요.');
      return null;
    }
    try {
      const j = await entPost('/api/ads/complete', { id:s.id });
      applyMe(j.me); chirp();
      toast(`${AD_REWARDS[reward].icon} 보상 지급: ${AD_REWARDS[reward].name}`);
      return j;
    } catch (e) { toast(e.message); return null; }
  } finally { AD_BUSY = false; }
}
// 개발용 테스트 광고: 실제 광고가 아님을 분명히 표시. 끝까지 보면 '보상 받기', 중간에 닫으면 보상 없음.
function testAd(s, reward){
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'adlayer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '테스트 광고');
    el.innerHTML = `<div class="adbox"><div class="row sp"><span class="tag">🧪 테스트 광고 · 개발용</span><button class="x" data-ad="close" aria-label="광고 닫기">✕</button></div>
      <div style="text-align:center;padding:16px 0">${mascot('happy', 110)}<h3>실제 광고가 아닌 테스트 화면이에요</h3>
      <p class="sub">광고 SDK를 연동하면 이 자리에 실제 보상형 광고가 재생돼요.</p>
      <p style="font-weight:900;margin-top:10px">보상: ${AD_REWARDS[reward].icon} ${AD_REWARDS[reward].name}</p></div>
      <div class="bar"><i id="adbar" style="width:0%"></i></div><p class="sub" id="adleft" style="text-align:center;margin:8px 0">${s.minSeconds}초 남았어요 · 중간에 닫으면 보상이 없어요</p>
      <button class="btn green" data-ad="done" disabled>보상 받기</button></div>`;
    document.body.appendChild(el);
    const t0 = Date.now(), total = (s.minSeconds + 1) * 1000;
    const iv = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / total), left = Math.max(0, Math.ceil((total - (Date.now() - t0)) / 1000));
      el.querySelector('#adbar').style.width = p * 100 + '%';
      el.querySelector('#adleft').textContent = left ? `${left}초 남았어요 · 중간에 닫으면 보상이 없어요` : '광고 시청 완료! 보상을 받으세요';
      if (p >= 1){ clearInterval(iv); el.querySelector('[data-ad=done]').disabled = false; }
    }, 200);
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-ad]'); if (!a) return;
      e.stopPropagation(); clearInterval(iv); el.remove();
      res(a.dataset.ad === 'done' ? 'completed' : 'cancelled');
    });
  });
}
// 실제 광고: Google Ad Manager 보상형 웹 광고 (외부 연동 필요 — 광고 단위 ID와 서버 검증 연동 전에는 동작하지 않음)
function gptRewardedAd(s){
  return new Promise(res => {
    if (!AD_CONFIG.gptAdUnit) return res('unavailable');
    const go = () => {
      const g = window.googletag; let granted = false;
      g.cmd.push(() => {
        const slot = g.defineOutOfPageSlot(AD_CONFIG.gptAdUnit, g.enums.OutOfPageFormat.REWARDED);
        if (!slot) return res('unavailable');
        slot.addService(g.pubads());
        g.pubads().addEventListener('rewardedSlotReady', e => e.makeRewardedVisible());
        g.pubads().addEventListener('rewardedSlotGranted', () => { granted = true; });
        g.pubads().addEventListener('rewardedSlotClosed', () => { g.destroySlots([slot]); res(granted ? 'completed' : 'cancelled'); });
        g.enableServices(); g.display(slot);
      });
    };
    if (window.googletag && window.googletag.cmd) return go();
    window.googletag = window.googletag || { cmd:[] };
    const sc = document.createElement('script'); sc.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js'; sc.async = true;
    sc.onload = go; sc.onerror = () => res('unavailable'); document.head.appendChild(sc);
  });
}

// ── 결과 화면의 잠금(상세 피드백·모범 답변·꼬리 질문) ──
let RES = null; // 지금 보고 있는 결과: { m, ev, text, o }
const CONTENT_KEYS = ['logic','persuasion','fit','situation','english','face'];
const fbLocked = ev => !ENT.premium && !ev.fbOpen;
const fuLocked = ev => !ENT.premium && !ev.fuOpen;
function unlockButtons(kind){
  const c = credit(kind), left = adLeft(kind);
  return `<div class="unlockrow">${c ? `<button class="btn sm" data-act="usecredit" data-k="${kind}">🎟️ 이용권 사용 (${c}개)</button>`
      : left ? `<button class="btn sm" data-act="adreward" data-r="${kind}">📺 광고 보고 열기</button>` : ''}
    <button class="btn ghost sm" data-act="plans">💎 프리미엄</button></div>`;
}
function rerenderResult(){ if (RES) openOverlay(proResultHTML(RES.m, RES.ev, RES.text, RES.o), true); }
async function openFeedback(viaCredit){
  if (!RES) return;
  const ev = RES.ev;
  try {
    if (ev.mode === 'ai' && ev.req){ // AI 결과는 서버가 잠근 상태 → 이용권으로 다시 받아 옴
      const ai = await aiCall('/api/ai/evaluate', { ...ev.req, ck:st.customerKey, unlock:['feedback'] });
      if (!(ai.unlocked || []).includes('feedback')) throw new Error('이용권이 없어요.');
      mergeAi(ev, ai);
    } else if (viaCredit !== 'premium'){
      const j = await entPost('/api/credits/use', { kind:'feedback' }); applyMe(j.me);
    }
    ev.fbOpen = true; rerenderResult(); toast('✨ 상세 피드백과 모범 답변을 열었어요');
  } catch (e) { toast(e.message); }
}
async function openFollow(){
  if (!RES) return;
  try { const j = await entPost('/api/credits/use', { kind:'followup' }); applyMe(j.me); RES.ev.fuOpen = true; rerenderResult(); toast('↪ 꼬리 질문을 열었어요'); }
  catch (e) { toast(e.message); }
}
function followCardHTML(m, ev, text){
  if (m.type !== 'speak' || m.kind === 'followup') return '';
  const fq = ev.follow || localFollow(text, { lang:m.lang, asked:[] });
  if (!fq) return '';
  RES.fq = fq;
  return fuLocked(ev)
    ? `<div class="card fucard lockbox"><div class="blur"><b>↪ 면접관의 꼬리 질문</b><p>그 경험에서 본인이 맡은 역할은 정확히 무엇이었나요?</p></div>
        <div class="cover"><b>🔒 내 답변에 맞춘 꼬리 질문</b>${unlockButtons('followup')}</div></div>`
    : `<div class="card fucard"><b>↪ 면접관의 꼬리 질문</b><p>${esc(fq)}</p><button class="btn sm" style="margin-top:8px" data-act="fqgo">🎙️ 꼬리 질문에 답하기</button></div>`;
}
function mergeAi(ev, ai){
  for (const k of CONTENT_KEYS){ const c = ai[k], cur = ev.crit.find(x => x.key === k); if (c && c.score >= 0 && cur){ cur.tip = c.tip; cur.src = 'AI'; } }
  if (ai.better_answer) ev.better = ai.better_answer;
  if (ai.follow_up) ev.follow = ai.follow_up;
}

// ── 특별 미션 (광고로 여는 오늘의 프리미엄 연습) ──
function specialMission(){
  const pool = (TRACKS[st.role] || []).flatMap(md => md.items).filter(it => isPremiumItem(it.id) && it.type !== 'interview');
  return pool.length ? seedPick(pool, today() + st.role + 'sp', 1)[0] : null;
}

// ── 플랜 안내 페이지 (사용자가 열 때만) ──
async function openPlans(reason = ''){
  cleanupRec(); P = null;
  const u = ENT.usage, prem = ENT.premium;
  const li = arr => arr.map(x => `<li>${x}</li>`).join('');
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div class="eyebrow">💎 또박 플랜</div><h2>나에게 맞는 방식으로 연습해요</h2>
    ${reason ? `<p class="note">${esc(reason)}</p>` : ''}
    <div class="card mystatus"><div class="row sp"><b>내 플랜</b><span class="tag ${prem ? 'pro' : ''}">${prem ? `PREMIUM · ${fmtDate(ENT.premiumUntil)}까지` : tierName()}</span></div>
      <p class="sub" style="margin-top:6px">현재: <b>${tierName()}</b> · AI 음성 분석 무제한 · 녹음 비교 최근 ${prem ? '1년' : '1개월'}${prem ? '' : ` · 분석 전 광고 ${adFreeToday() ? '없음(오늘)' : '있음'} · 원고 추가 기능 ${scriptPlusOk() ? '체험 중(오늘)' : '잠김'}`}</p>
      ${prem ? '' : `<p class="sub">보유 이용권: 상세 피드백 ${credit('feedback')} · 꼬리 질문 ${credit('followup')}</p>`}
      ${ENT.offline ? '<p class="note">📁 서버 없이 파일로 열려 있어요. 이용권·광고 보상·관리자 프리미엄은 이 기기에 저장돼요. (AI 코치·커뮤니티·실제 결제는 온라인 버전에서 동작해요)</p>' : ''}</div>
    ${adminCardHTML()}

    <div class="plancard"><div class="row sp"><h3>🐣 일반 무료</h3><b>0원</b></div><ul>${li(['AI 음성 분석 무제한','기본 피드백(발음·속도·억양)과 기본 연습 기능','AI 원고 읽기 기본 기능 (원고 읽기·채점·빠뜨린 단어 표시)','녹음 음성 비교: 최근 1개월','녹음이 끝나고 분석 결과를 보기 전에 짧은 광고가 나와요'])}</ul></div>
    <div class="plancard ad"><div class="row sp"><h3>📺 광고 보상</h3><b>0원 · 원할 때만</b></div>
      <ul>${li(['AI 음성 분석 무제한 · 녹음 음성 비교: 최근 1개월','분석 결과 전 짧은 광고는 일반 무료와 같아요','보상형 광고를 끝까지 보면: 직업별 📺 광고 보상 원고 팩 + AI 원고 추가 기능(모범 낭독 듣기·문장별 분석·AI 원고 만들기) 오늘 하루 열림','추가 보상: 상세 피드백·꼬리 질문 이용권, 특별 미션, 꾸미기','중간에 닫으면 보상 없음 · 한 광고 보상은 한 번만'])}</ul>
      <p class="sub">${ENT.ads.enabled ? '🧪 지금은 <b>개발용 테스트 광고</b>로 동작해요. 실제 광고 SDK는 아직 연동되지 않았어요.' : prem ? '프리미엄은 광고가 없어요.' : '광고 보상은 서버 실행 시에만 이용할 수 있어요.'} 보상형 광고는 버튼을 눌렀을 때만 재생돼요.</p>
      ${!prem && adLeft('scriptplus') ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">${adLeft('scriptplus') ? '<button class="btn ghost sm" data-act="adreward" data-r="scriptplus">📺 원고 추가 기능 체험</button>' : ''}</div>` : ''}</div>
    <div class="plancard pro"><div class="row sp"><h3>💎 프리미엄 구독</h3><b>월 9,900원</b></div>
      <ul>${li(['모든 광고 제거','AI 음성 분석 무제한 · 녹음 음성 비교: 최근 1년','개인별 취약점 심층 분석과 맞춤형 코칭','직업별 💎 프리미엄 실전 과정 (긴 실전 원고·실전 말하기)','AI 원고 읽기 전체 기능 (모범 낭독·문장별 분석·AI 원고 만들기 상시)','기업·항공사 모의면접, 심화 역할극, 상세 피드백·모범 답변·꼬리 질문 확장'])}</ul>
      ${prem ? `<p class="sub">✨ ${fmtDate(ENT.premiumUntil)}까지 이용 중이에요.</p><button class="btn ghost" data-act="checkout" data-id="premium_1m">1개월 연장하기</button>`
        : `<button class="btn green" data-act="checkout" data-id="premium_1m">💳 9,900원 결제하고 1개월 이용</button>`}
      <p class="sub" style="margin-top:6px">${adminOn() ? '🛠️ <b>관리자 모드</b>예요. 결제하기를 누르면 실제 결제 없이 바로 프리미엄이 적용돼요.'
        : '결제는 토스페이먼츠 <b>테스트 모드</b>라 실제로 청구되지 않아요. 결제 승인은 서버가 토스에 확인한 뒤에만 구독 기간을 부여해요. 매달 자동 결제(정기결제)는 아직 연동되지 않아 1개월 이용권으로 제공돼요.'}</p></div>
    <div class="card"><h3>📋 이용권별 기능 비교</h3><table class="ptable"><tr><th></th><th>일반 무료</th><th>광고 보상</th><th>프리미엄</th></tr>
      ${[['AI 음성 분석','무제한','무제한','무제한'],['기본 피드백·연습','✅','✅','✅'],['녹음 음성 비교','최근 1개월','최근 1개월','최근 1년'],['분석 결과 전 광고','짧은 광고','짧은 광고','없음'],
         ['AI 원고 읽기','기본','추가 기능 체험','전체'],['직업별 기본 연습(원고·말하기·기본 역할극)','✅','✅','✅'],['📺 직업별 광고 보상 원고 팩','🔒','광고 보면 오늘 열림','✅'],['💎 직업별 프리미엄 실전 과정','🔒','특별 미션으로 하루 1개','✅'],['상세 피드백·꼬리 질문','🔒','이용권','✅'],['취약점 심층 분석·맞춤 코칭','🔒','🔒','✅'],['기업 모의면접·심화 역할극','🔒','특별 미션 체험','✅']]
        .map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table></div>
    <div class="card"><h3>📜 광고 보상 내역</h3><div id="adhist"><p class="sub">불러오는 중…</p></div></div>`, true);
  try {
    const j = ENT.offline ? { rows:lget().hist } : await (await fetch('/api/ads/history?ck=' + encodeURIComponent(st.customerKey), { cache:'no-store' })).json();
    const st_ = { rewarded:'✅ 지급', cancelled:'✕ 중단(보상 없음)', expired:'⌛ 만료', started:'▶ 진행 중' };
    const el = $('#adhist'); if (el) el.innerHTML = (j.rows || []).length ? j.rows.map(r => `<div class="qrow"><span>${(AD_REWARDS[r.reward] || {}).icon || ''}</span>
      <span class="grow">${esc((AD_REWARDS[r.reward] || { name:r.reward }).name)}<br><span class="sub">${new Date(r.at).toLocaleString('ko-KR')} · ${r.provider === 'test' ? '테스트 광고' : esc(r.provider)}</span></span><span class="sub">${st_[r.status] || r.status}</span></div>`).join('')
      : '<p class="sub">아직 광고 보상 내역이 없어요.</p>';
  } catch { const el = $('#adhist'); if (el) el.innerHTML = '<p class="sub">서버 실행 시 내역이 보여요.</p>'; }
}

// ── 녹음 저장: 결과 화면의 '💾 저장하기'로 이 기기에 저장 (광고 없음) ──
let SAVE = null; // 지금 결과 화면의 녹음: { blob, title, total, mid, kind, saved }
function setSaveCtx(o){ SAVE = o && o.blob ? { ...o, saved:false } : null; }
function saveBoxHTML(){
  if (!SAVE || !SAVE.blob) return '';
  const days = ENT.premium ? '1년' : '1개월', af = adFreeToday();
  if (SAVE.saved) return `<div class="card savebox" id="savebox"><b>💾 저장했어요</b><p class="sub">마이 → 포트폴리오 → 녹음에서 최근 ${days} 녹음과 나란히 비교할 수 있어요.</p>
    <button class="btn ghost sm" style="margin-top:8px" data-act="pfrec">🎧 녹음 비교 보러 가기</button></div>`;
  return `<div class="card savebox" id="savebox"><b>💾 이 녹음 저장하기</b><p class="sub">저장해 두면 과거 녹음과 나란히 들으며 성장을 비교할 수 있어요 (비교 기간: 최근 ${days}).</p>
    <button class="btn green" style="margin-top:8px" data-act="recsave">💾 저장하기</button>
    ${af ? '' : adLeft('scriptplus') ? `<div class="adchoice"><p class="sub">원하면 보상형 광고를 골라 볼 수 있어요</p>
        ${adLeft('scriptplus') ? '<button class="btn ghost sm" data-act="adreward" data-r="scriptplus">📺 광고 보고 AI 원고 추가 기능 체험</button>' : ''}</div>` : ''}</div>`;
}
function refreshSaveBox(){ const el = document.getElementById('savebox'); if (el) el.outerHTML = saveBoxHTML(); }
async function saveRecording(){
  if (!SAVE || !SAVE.blob) return toast('저장할 녹음이 없어요.');
  if (SAVE.saved) return toast('이미 저장했어요.');
  const btn = document.querySelector('[data-act=recsave]'); if (btn) btn.disabled = true;
  try {
    const id = await recPut({ t:Date.now(), title:SAVE.title, total:SAVE.total, blob:SAVE.blob, mid:SAVE.mid, kind:SAVE.kind });
    if (SAVE.pf){ SAVE.pf.recId = id; save(); }
    SAVE.saved = true; toast('💾 녹음을 저장했어요');
  } catch { toast('저장하지 못했어요. 다시 시도해 주세요.'); }
  refreshSaveBox();
}
// 분석 결과 전 광고: 일반 사용자는 녹음이 끝나고 분석 화면이 나오기 전에 짧은 광고를 본다. 프리미엄(또는 오늘 광고 보상)은 바로 분석 화면.
async function adBeforeResult(){ if (!adFreeToday()) await interstitialAd(); }
// 전면 광고: 개발용 테스트 광고 — 실제 광고가 아님을 표시. 5초 뒤 닫기 가능, 보상 없음.
function interstitialAd(){
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'adlayer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '광고');
    el.innerHTML = `<div class="adbox"><div class="row sp"><span class="tag">🧪 테스트 광고 · 분석하는 동안 잠깐</span><button class="btn ghost sm" data-ad="x" disabled>5초 후 닫기</button></div>
      <div style="text-align:center;padding:20px 0">${mascot('happy', 100)}<h3>AI가 내 목소리를 분석하고 있어요</h3>
      <p class="sub">실제 광고가 아닌 테스트 화면이에요. 광고 SDK를 연동하면 이 자리에 전면 광고가 나와요.</p>
      <p class="sub" style="margin-top:8px">💎 프리미엄은 이 광고 없이 바로 분석 결과가 나와요.</p></div>
      <div class="bar"><i id="adbar2" style="width:0%"></i></div></div>`;
    document.body.appendChild(el);
    const t0 = Date.now(), total = 5000, x = el.querySelector('[data-ad=x]');
    const iv = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / total), left = Math.ceil((total - (Date.now() - t0)) / 1000);
      el.querySelector('#adbar2').style.width = p * 100 + '%';
      if (p < 1) x.textContent = `${left}초 후 닫기`; else { clearInterval(iv); x.disabled = false; x.textContent = '✕ 닫고 분석 결과 보기'; }
    }, 200);
    x.addEventListener('click', e => { e.stopPropagation(); if (x.disabled) return; clearInterval(iv); el.remove(); res(); });
  });
}

// ── AI 원고 읽기: 기본(무료) · 추가 기능(광고 보상 체험) · 전체(프리미엄) ──
// 기본: 원고 읽기 + 발음·속도·억양 채점 + 빠뜨린 단어 표시
// 추가: 🔊 모범 낭독 듣기 · 📊 문장별 정확도 분석 · ✍️ AI 원고 만들기(내 주제로)
function scriptPlusButton(label, act){
  return scriptPlusOk() ? `<button class="btn ghost sm" data-act="${act}">${label}</button>`
    : adLeft('scriptplus') ? `<button class="btn ghost sm" data-act="adreward" data-r="scriptplus">🔒 ${label.replace(/^\S+\s/, '')} · 📺 광고 보고 체험</button>`
    : `<button class="btn ghost sm" data-act="plans">🔒 ${label.replace(/^\S+\s/, '')} · 💎 프리미엄</button>`;
}
function sentenceCardHTML(m, ev){
  if (!ev.r || !ev.r.words || !m.text) return '';
  const sents = []; let cur = [];
  ev.r.words.forEach(w => { cur.push(w); if (/[.?!]$/.test(w.w)) { sents.push(cur); cur = []; } });
  if (cur.length) sents.push(cur);
  if (sents.length < 2 && !scriptPlusOk()) return '';
  const rows = sents.map(ws => ({ t:ws.map(w => w.w).join(' '), p:Math.round(ws.filter(w => w.ok).length / ws.length * 100) }));
  const worst = rows.reduce((a, b) => b.p < a.p ? b : a, rows[0]);
  const body = rows.map(r => `<div class="sentrow ${r === worst && r.p < 100 ? 'worst' : ''}"><span class="grow">${esc(r.t)}</span><b class="${r.p >= 90 ? 'up' : r.p < 70 ? 'down' : ''}">${r.p}%</b></div>`).join('');
  return scriptPlusOk()
    ? `<div class="card"><h3>📊 문장별 정확도 <span class="tag pro">원고 추가 기능</span></h3>${body}
        ${worst.p < 100 ? `<p class="sub" style="margin-top:6px">가장 아쉬운 문장을 천천히 세 번 읽고 다시 도전해 보세요.</p>` : '<p class="sub" style="margin-top:6px">모든 문장을 정확하게 읽었어요!</p>'}</div>`
    : (() => { const ad = adLeft('scriptplus') > 0; // 가린 카드 어디를 눌러도 광고(남은 광고가 없으면 프리미엄 안내)
      return `<div class="card lockbox"><div class="blur"><h3>📊 문장별 정확도</h3>${body}</div><button class="cover" ${ad ? 'data-act="adreward" data-r="scriptplus"' : 'data-act="plans"'} aria-label="문장별 정확도 분석 ${ad ? '광고 보고 열기' : '프리미엄으로 열기'}">
        <b>🔒 문장별 정확도 분석</b><span class="btn ghost sm">${ad ? '📺 광고 보고 보기' : '💎 프리미엄으로 보기'}</span>${ad ? '<span class="sub">짧은 광고를 보면 오늘 하루 열려요</span>' : ''}</button></div>`; })();
}
const SCRIPT_TPL = {
  anchor:'다음 소식입니다. 최근 {topic}에 대한 관심이 높아지고 있습니다. 관련 기관은 시민들의 불편이 없도록 대책을 마련하겠다고 밝혔습니다. 자세한 내용 전해 드리겠습니다.',
  host:'고객님, 오늘 소개해 드릴 상품은 바로 {topic}입니다. 한 번 써 보시면 왜 많은 분들이 찾으시는지 바로 아실 거예요. 오늘 방송에서만 드리는 특별 구성, 지금 바로 만나 보세요.',
  reporter:'저는 지금 {topic} 현장에 나와 있습니다. 보시는 것처럼 이른 시간부터 많은 시민들이 이곳을 찾았는데요, 현장 분위기를 생생하게 전해 드리겠습니다. 지금까지 현장에서 전해 드렸습니다.',
  weather:'{topic} 날씨 전해 드리겠습니다. 오늘은 대체로 맑겠지만 오후 한때 구름이 많아지겠습니다. 아침과 낮의 기온 차가 크니 겉옷을 꼭 챙기시기 바랍니다.',
  crew:'손님 여러분, 안녕하십니까. {topic}에 대해 안내 말씀드리겠습니다. 안전하고 편안한 비행을 위해 승무원의 안내에 협조해 주시기 바랍니다. 감사합니다.',
  job:'안녕하십니까, {topic}에 대해 말씀드리겠습니다. 저는 맡은 일을 끝까지 책임지는 사람입니다. 이 경험을 바탕으로 입사 후 꾸준히 성장하며 회사에 기여하겠습니다.',
};
function genScriptCardHTML(){
  return `<div class="card genscript"><h3>✍️ AI 원고 만들기 <span class="tag pro">원고 추가 기능</span></h3>
    <p class="sub">원하는 주제를 넣으면 ${esc(myRole().name)} 스타일의 읽기 원고를 만들어 바로 연습해요.</p>
    ${scriptPlusOk() ? `<div class="row" style="gap:8px;margin-top:8px"><input class="inp grow" id="gentopic" maxlength="40" placeholder="예) 봄꽃 축제, 무선 이어폰, 장마 소식"><button class="btn sm" data-act="genscript">만들기</button></div>`
      : `<div style="margin-top:8px">${scriptPlusButton('✍️ AI 원고 만들기', 'plans')}</div>`}</div>`;
}
async function genScript(){
  if (!scriptPlusOk()) return;
  const topic = (($('#gentopic') || {}).value || '').trim();
  if (topic.length < 2) return toast('주제를 두 글자 이상 넣어 주세요.');
  let title = `${topic} 원고`, text = '', src = '템플릿';
  if (await aiStatus()){
    try { const j = await aiCall('/api/ai/script', { ck:st.customerKey, role:myRole().who, topic }, 45000); if (j.script){ text = j.script; title = j.title || title; src = 'AI'; } } catch {}
  }
  if (!text) text = (SCRIPT_TPL[st.role] || SCRIPT_TPL.anchor).replace('{topic}', topic);
  proPractice({ id:'gen:' + Date.now(), kind:'track', type:'read', title, text, ideal:[270, 360], role:st.role, group:`✍️ ${src === 'AI' ? 'AI가 만든' : '주제로 만든'} 원고` });
}

// ── 관리자 모드 카드: 켜고 끄기 + 프리미엄 켜기/끄기 (플랜 페이지·설정) ──
function adminCardHTML(){
  const on = adminOn(), prem = ENT.premium;
  return `<div class="card admincard"><div class="toggle" style="border:0;padding:0"><div><b>🛠️ 관리자 모드 ${on ? '켜짐' : '꺼짐'}</b>
      <p class="sub">${on ? '결제하기를 누르면 실제 결제 없이 프리미엄이 적용돼요. 프리미엄을 끄면 무료 화면으로 돌아가요.' : '일반 사용자와 똑같이 보여요. 결제하기는 토스페이먼츠 결제(테스트)로 진행돼요.'}</p></div>
      <button class="sw ${on ? 'on' : ''}" data-act="admintoggle" role="switch" aria-checked="${on}" aria-label="관리자 모드"></button></div>
    ${on ? `<div class="row" style="gap:8px;margin-top:8px">${prem ? '<button class="btn ghost sm" data-act="demoprem" data-on="">프리미엄 끄기 (무료로 보기)</button>'
      : '<button class="btn sm" data-act="demoprem" data-on="1">💎 프리미엄 바로 켜기</button>'}</div>` : ''}</div>`;
}

// ── 관리자 모드: '결제하기' → 실제 결제 없이 프리미엄 부여 ──
async function adminPremium(){
  try {
    const j = await entPost('/api/dev/premium', { on:true, days:30 });
    applyMe(j.me); render(); chirp();
    openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center;padding-top:16px">${mascot('happy', 140)}
      <div class="eyebrow">🛠️ 관리자 모드</div><h2>프리미엄이 적용됐어요</h2>
      <div class="card"><b>또박 프리미엄</b><p class="sub">실제 결제 없이 적용 · ${fmtDate(ENT.premiumUntil)}까지</p>
        <p class="sub" style="margin-top:6px">기업별 모의면접 · 전체 커리큘럼 · 심층 피드백 · 취약점 분석 · 음성 비교를 모두 볼 수 있어요.</p></div>
      <button class="btn green" data-act="close">확인</button></div>`);
  } catch (e) { toast(e.message); }
}

// ── 동작 ──
const PLAN_ACT = {
  plans: () => openPlans(),
  goscript: () => { closeOverlay(); st.tab = 'course'; save(); render(); scrollTo(0, 0); toast('📄 원고 읽기 연습은 횟수 제한 없이 할 수 있어요'); },
  paywall: () => openPlans(),
  adreward: async d => {
    const j = await watchAd(d.r, d.t || ''); if (!j) return;
    if (d.r === 'feedback') return openFeedback('credit-ready');
    if (d.r === 'followup') return openFollow();
    if (d.r === 'mission'){ closeOverlay(); return toast('⭐ 오늘 하루 이 연습이 열렸어요. 바로 도전해 보세요!'); }
    if (d.r === 'item'){ render(); return; }
    if (d.r === 'analysis'){ closeOverlay(); toast('🎙️ AI 분석 1회가 추가됐어요'); }
    if (d.r === 'adfree'){ refreshSaveBox(); return toast('🚫 오늘은 광고 없이 바로 분석 결과를 볼 수 있어요'); }
    if (d.r === 'scriptplus'){ toast('📺 오늘 하루 광고 보상 원고 팩과 원고 추가 기능이 열렸어요'); if (d.t === 'sheet') return closeOverlay(); if (P && P.phase === 'ready' && P.rerender) return P.rerender(); if (RES && !$('#overlay').hidden) return rerenderResult(); return render(); }
  },
  recsave: () => saveRecording(),
  pfrec: () => { closeOverlay(); st.tab = 'me'; st.seg = 'report'; st.pseg = 'rec'; save(); render(); scrollTo(0, 0); },
  listen: () => { if (!scriptPlusOk()) return; const t = P && (P.m.type === 'read' ? P.m.text : P.m.model); if (!t) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = P.m.lang === 'en' ? 'en-US' : 'ko-KR'; u.rate = 0.95;
      const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.replace('_', '-').startsWith(u.lang.slice(0, 2))); if (v) u.voice = v; speechSynthesis.speak(u); } catch {} },
  genscript: () => genScript(),
  usecredit: d => d.k === 'feedback' ? openFeedback() : openFollow(),
  fqgo: () => { if (!RES || !RES.fq) return; const m = RES.m;
    proPractice({ id:'fq:' + Date.now(), kind:'followup', type:'speak', title:'꼬리 질문', prompt:RES.fq, time:[15, 60], role:m.role, lang:m.lang, group:'↪ 꼬리 질문' }); },
  admintoggle: () => { const on = !adminOn(); setAdmin(on); toast(on ? '🛠️ 관리자 모드를 켰어요' : '관리자 모드를 껐어요 · 일반 사용자 화면이에요');
    if ($('#overlay').hidden) render(); else openPlans(); },
  demoprem: async d => { try { const j = await entPost('/api/dev/premium', { on:!!d.on }); applyMe(j.me); render(); openPlans(); toast(d.on ? '🛠️ 프리미엄을 적용했어요' : '프리미엄을 껐어요 (FREE 화면)'); } catch (e) { toast(e.message); } },
  claimitem: async d => { try { const j = await entPost('/api/items/claim', { item:d.id }); applyMe(j.me); render(); toast('🎀 받았어요!'); } catch (e) { toast(e.message); } },
};
