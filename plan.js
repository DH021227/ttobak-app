'use strict';
/* 또박(TTOBAK) — 3단계 수익 모델: FREE · AD REWARD · PREMIUM
   권한(구독·횟수·이용권·광고 보상)은 server.py가 판단한다. 이 파일은 서버 상태(ENT)를 받아 화면에 반영할 뿐이다.
   서버 없이(정적 파일로) 열면 '오프라인 무료 모드'로 이 기기에서만 횟수를 센다(광고·구독 불가). */

const FREE_LIMIT = 3;
const ENT = { loaded:false, offline:false, premium:false, premiumUntil:null, usage:{ used:0, limit:FREE_LIMIT, free:FREE_LIMIT, adBonus:0 },
  credits:{}, ads:{ enabled:false, provider:null, test:false, today:{}, caps:{}, dailyMax:0, minSeconds:15 }, unlocks:[], items:[], demo:false };
const AD_REWARDS = {
  analysis:{ name:'AI 분석 1회 추가', icon:'🎙️' }, feedback:{ name:'상세 피드백·모범 답변 1회', icon:'✨' },
  followup:{ name:'꼬리 질문 1회', icon:'↪' }, mission:{ name:'오늘의 특별 미션 열기', icon:'⭐' }, item:{ name:'리본 핀 (꾸미기)', icon:'🎀' },
};
// 실제 광고 SDK 설정 (외부 연동 필요). 비어 있으면 실제 광고는 재생하지 않는다.
const AD_CONFIG = { gptAdUnit:'' }; // 예: '/네트워크코드/ttobak_rewarded' (Google Ad Manager 보상형 웹 광고 단위)

// 서버(server.py PREMIUM_TRACK_ITEMS·is_premium_item)와 같은 규칙.
// 프리미엄: 기업·항공사 모의면접, 면접·PT 코스, 심화 AI 역할극. 원고 읽기·말하기 연습과 직업별 기본 역할극은 무료.
const PREMIUM_ITEMS = new Set(['crew.airline.0','job.company.0','host.price.0','host.live.0','reporter.sudden.0','crew.complaint.0','crew.emergency.0','crew.english.3','job.pressure.0',
  'ci1','ci2','ci3','cp1','cp2','cp3']);
const isPremiumItem = id => !!id && (id.startsWith('iv:') || PREMIUM_ITEMS.has(id));
const hasAccess = id => !isPremiumItem(id) || ENT.premium || ENT.unlocks.includes(id);
const remaining = () => Math.max(0, ENT.usage.limit - ENT.usage.used);
const adsToday = () => Object.values(ENT.ads.today || {}).reduce((a, b) => a + b, 0);
const adLeft = r => ENT.ads.enabled ? Math.max(0, Math.min((ENT.ads.caps[r] || 0) - ((ENT.ads.today || {})[r] || 0), ENT.ads.dailyMax - adsToday())) : 0;
const credit = k => (ENT.credits || {})[k] || 0;
const fmtDate = s => s ? new Date(s).toLocaleDateString('ko-KR') : '';

async function entPost(path, body){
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
  ENT.loaded = true; ENT.offline = true; ENT.premium = false; st.premium = false;
  ENT.usage = { used:st.day === today() ? st.used : 0, limit:FREE_LIMIT, free:FREE_LIMIT, adBonus:0 };
  ENT.ads = { enabled:false, today:{}, caps:{}, dailyMax:0 };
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
  if (ENT.offline){
    if (st.used >= FREE_LIMIT){ quotaSheet(); return null; }
    st.used++; ENT.usage.used = st.used; save(); return 'local';
  }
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
function lockSheet(item){
  const t = TRK[item] ? missionFor(item).title : item && item.startsWith('iv:') ? (item === 'iv:airline' ? '항공사별 AI 모의면접' : '기업별 AI 모의면접') : '프리미엄 커리큘럼';
  const left = adLeft('mission');
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center"><div style="font-size:44px">💎</div>
    <h2>${esc(t)}</h2><p class="sub" style="margin:6px 0 14px">기업·항공사 모의면접과 심화 AI 역할극은 프리미엄 연습이에요.<br>원고 읽기·말하기 연습과 직업별 기본 역할극은 무료로 모두 이용할 수 있어요.</p></div>
    ${left ? `<button class="btn green" data-act="adreward" data-r="mission" data-t="${esc(item)}">📺 광고 보고 오늘 하루 체험하기</button>
      <p class="sub" style="text-align:center;margin-top:6px">특별 미션은 하루 1번 받을 수 있어요. 분석 횟수는 따로 1회 써요.</p>` : ''}
    <button class="btn ghost" style="margin-top:10px" data-act="plans">💎 플랜 비교 보기</button>
    <button class="btn ghost" style="margin-top:10px" data-act="close">닫기</button>`);
}

// ── 보상형 광고 (사용자가 버튼을 눌렀을 때만) ──
let AD_BUSY = false;
async function watchAd(reward, target = ''){
  if (AD_BUSY) return null;
  if (ENT.offline){ toast('광고 보상은 서버(또박 실행.bat)로 실행했을 때만 받을 수 있어요.'); return null; }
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
    <div class="card mystatus"><div class="row sp"><b>내 플랜</b><span class="tag ${prem ? 'pro' : ''}">${prem ? `PREMIUM · ${fmtDate(ENT.premiumUntil)}까지` : 'FREE'}</span></div>
      <div class="prog"><span>오늘 AI 분석</span><div class="bar"><i style="width:${Math.min(100, u.used / Math.max(u.limit, 1) * 100)}%"></i></div><b>${u.used}/${prem ? '∞' : u.limit}</b></div>
      ${prem ? '' : `<p class="sub" style="margin-top:6px">무료 ${u.free}회${u.adBonus ? ` + 광고 보상 ${u.adBonus}회` : ''} · 자정에 초기화 · 보유 이용권: 상세 피드백 ${credit('feedback')} · 꼬리 질문 ${credit('followup')}</p>`}
      ${ENT.offline ? '<p class="note">지금은 서버 없이 열려 있어 오프라인 무료 모드예요. 광고 보상·구독은 또박 실행.bat로 열어야 해요.</p>' : ''}</div>

    <div class="plancard"><div class="row sp"><h3>🐣 FREE</h3><b>0원</b></div><ul>${li(['📄 원고 읽기 연습 무제한 (발음·속도·억양 채점)','AI 스피치 분석(내 말로 답하기·면접·역할극) 하루 3회','발음·속도·억양 분석, 직업별 원고 읽기·말하기 연습 전체','직업별 기본 AI 역할극 1개, 오늘의 면접 질문, 일일 미션','성장 기록·포트폴리오(점수 그래프·답변 모음)','챌린지·모험·도감·또박이 기본 꾸미기'])}</ul></div>
    <div class="plancard ad"><div class="row sp"><h3>📺 AD REWARD</h3><b>0원 · 원할 때만</b></div>
      <ul>${li(['광고 끝까지 보면: AI 분석 +1회 (하루 3번까지)','상세 피드백·모범 답변 / 꼬리 질문 이용권','오늘의 특별 미션(프리미엄 연습 하루 체험)','광고 전용 꾸미기 아이템 🎀','중간에 닫으면 보상 없음 · 한 광고 보상은 한 번만'])}</ul>
      <p class="sub">${ENT.ads.enabled ? '🧪 지금은 <b>개발용 테스트 광고</b>로 동작해요. 실제 광고 SDK는 아직 연동되지 않았어요.' : prem ? '프리미엄은 광고가 없어요.' : '광고 보상은 서버 실행 시에만 이용할 수 있어요.'} 광고는 버튼을 눌렀을 때만 재생되고, 자동으로 뜨지 않아요.</p></div>
    <div class="plancard pro"><div class="row sp"><h3>💎 PREMIUM</h3><b>월 9,900원</b></div>
      <ul>${li(['광고 없음 · AI 분석 확장 이용(하루 100회)','기업·항공사별 AI 모의면접 + 꼬리 질문 확장','심화 AI 역할극(가격 반박·라이브 돌발·컴플레인·응급·압박 면접 등)·면접/PT 코스','심층 답변 분석과 모범 답변 · AI 맞춤 학습 계획','개인 취약점 분석·상세 성장 리포트·음성 비교'])}</ul>
      ${prem ? `<p class="sub">✨ ${fmtDate(ENT.premiumUntil)}까지 이용 중이에요.</p><button class="btn ghost" data-act="checkout" data-id="premium_1m">1개월 연장하기</button>`
        : `<button class="btn green" data-act="checkout" data-id="premium_1m">💳 9,900원 결제하고 1개월 이용</button>`}
      <p class="sub" style="margin-top:6px">${ENT.demo ? '🛠️ <b>관리자 모드</b>예요. 결제하기를 누르면 실제 결제 없이 바로 프리미엄이 적용돼요.'
        : '결제는 토스페이먼츠 <b>테스트 모드</b>라 실제로 청구되지 않아요. 결제 승인은 서버가 토스에 확인한 뒤에만 구독 기간을 부여해요. 매달 자동 결제(정기결제)는 아직 연동되지 않아 1개월 이용권으로 제공돼요.'}</p></div>
    ${ENT.demo && prem ? `<div class="card" style="border-color:#C9B6FF"><h3>🛠️ 관리자 모드</h3><p class="sub">무료 사용자 화면을 다시 보려면 프리미엄을 끄세요.</p>
      <button class="btn ghost sm" style="margin-top:8px" data-act="demoprem" data-on="">프리미엄 끄기 (FREE로 보기)</button></div>` : ''}
    <div class="card"><h3>📜 광고 보상 내역</h3><div id="adhist"><p class="sub">불러오는 중…</p></div></div>`, true);
  try {
    const j = await (await fetch('/api/ads/history?ck=' + encodeURIComponent(st.customerKey), { cache:'no-store' })).json();
    const st_ = { rewarded:'✅ 지급', cancelled:'✕ 중단(보상 없음)', expired:'⌛ 만료', started:'▶ 진행 중' };
    const el = $('#adhist'); if (el) el.innerHTML = (j.rows || []).length ? j.rows.map(r => `<div class="qrow"><span>${(AD_REWARDS[r.reward] || {}).icon || ''}</span>
      <span class="grow">${esc((AD_REWARDS[r.reward] || { name:r.reward }).name)}<br><span class="sub">${new Date(r.at).toLocaleString('ko-KR')} · ${r.provider === 'test' ? '테스트 광고' : esc(r.provider)}</span></span><span class="sub">${st_[r.status] || r.status}</span></div>`).join('')
      : '<p class="sub">아직 광고 보상 내역이 없어요.</p>';
  } catch { const el = $('#adhist'); if (el) el.innerHTML = '<p class="sub">서버 실행 시 내역이 보여요.</p>'; }
}

// ── 관리자 모드: '결제하기' → 실제 결제 없이 서버가 프리미엄 부여 ──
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
    if (d.r === 'analysis'){ closeOverlay(); toast(`🎙️ AI 분석 1회가 추가됐어요 (남은 횟수 ${remaining()}회)`); }
  },
  usecredit: d => d.k === 'feedback' ? openFeedback() : openFollow(),
  fqgo: () => { if (!RES || !RES.fq) return; const m = RES.m;
    proPractice({ id:'fq:' + Date.now(), kind:'followup', type:'speak', title:'꼬리 질문', prompt:RES.fq, time:[15, 60], role:m.role, lang:m.lang, group:'↪ 꼬리 질문' }); },
  demoprem: async d => { try { const j = await entPost('/api/dev/premium', { on:!!d.on }); applyMe(j.me); render(); openPlans(); toast(d.on ? '🛠️ 프리미엄을 적용했어요' : '프리미엄을 껐어요 (FREE 화면)'); } catch (e) { toast(e.message); } },
  claimitem: async d => { try { const j = await entPost('/api/items/claim', { item:d.id }); applyMe(j.me); render(); toast('🎀 받았어요!'); } catch (e) { toast(e.message); } },
};
