'use strict';
/* 또박(TTOBAK) — AI 스피치 코칭 앱 (웹 MVP)
   - 마이크 녹음 + 브라우저 음성 인식(ko-KR)으로 발음·속도·억양·군말·논리 구조를 분석
   - 데이터는 이 기기의 localStorage / IndexedDB에만 저장 (서버 없음) */

// ───────────────────────── 콘텐츠 ─────────────────────────
const PASS = 60;
const DAILY_GOAL_SEC = 600; // 하루 10분

const ISLANDS = [
  { id:'i1', name:'또박 해변', icon:'🏖️', skill:'발음', color:'#8EE3F0', desc:'받침·쌍자음을 또박또박', missions:[
    { id:'i1m1', type:'read', title:'간장 공장', text:'간장 공장 공장장은 강 공장장이고 된장 공장 공장장은 공 공장장이다.', ideal:[260,360], tip:'ㅇ 받침을 콧소리로 끝까지 울려 주세요.' },
    { id:'i1m2', type:'read', title:'기린 그림', text:'내가 그린 기린 그림은 목이 긴 기린 그림이고 네가 그린 기린 그림은 목이 짧은 기린 그림이다.', ideal:[260,360], tip:'“그린”과 “기린”의 모음 차이를 또렷하게.' },
    { id:'i1m3', type:'read', title:'콩깍지', text:'저기 저 콩깍지가 깐 콩깍지냐 안 깐 콩깍지냐.', ideal:[240,340], tip:'쌍자음 ㄲ은 목에 힘을 주어 짧고 단단하게.' },
  ]},
  { id:'i2', name:'또박 숲', icon:'🌲', skill:'속도', color:'#A6E89A', desc:'뉴스 속도로 안정감 있게', missions:[
    { id:'i2m1', type:'read', title:'오프닝 멘트', text:'안녕하십니까. 오늘의 주요 뉴스를 전해 드리겠습니다. 오늘 아침 서울의 기온은 올겨울 들어 가장 낮았습니다.', ideal:[300,380], tip:'문장 끝 “습니다”를 흐리지 말고 끝까지.' },
    { id:'i2m2', type:'read', title:'경제 뉴스', text:'한국은행은 오늘 기준금리를 동결하기로 결정했습니다. 물가 상승세는 둔화되고 있지만 환율 변동성이 여전히 크다는 판단입니다.', ideal:[300,380], tip:'쉼표에서 짧게 숨을 고르세요.' },
    { id:'i2m3', type:'read', title:'사회 뉴스', text:'정부는 내년도 청년 일자리 예산을 크게 늘리겠다고 밝혔습니다. 특히 지역 청년의 창업 지원이 확대될 전망입니다.', ideal:[300,380], tip:'핵심 단어 “청년”, “창업”에 힘을 주세요.' },
  ]},
  { id:'i3', name:'또박 언덕', icon:'⛰️', skill:'억양', color:'#FFD28A', desc:'단조로운 톤 탈출', missions:[
    { id:'i3m1', type:'read', title:'놀람과 축하', text:'정말요? 그게 사실이에요? 와, 진심으로 축하드려요!', ideal:[220,340], tip:'질문은 끝을 올리고, 축하는 밝게 크게.' },
    { id:'i3m2', type:'read', title:'연설 한 줄', text:'여러분, 오늘은 특별한 날입니다. 우리가 함께 해낸 일을 꼭 기억해 주세요.', ideal:[220,330], tip:'“여러분” 다음에 한 박자 쉬어 주목을 끌어요.' },
    { id:'i3m3', type:'read', title:'반전', text:'지금까지의 결과는 놀라웠습니다. 하지만 진짜 도전은 지금부터입니다.', ideal:[230,340], tip:'“하지만”에서 톤을 낮췄다가 끝에서 올려 보세요.' },
  ]},
  { id:'i4', name:'또박 도서관', icon:'📚', skill:'논리', color:'#C9B6FF', desc:'결론-근거-예시 구조', missions:[
    { id:'i4m1', type:'speak', title:'1분 자기소개', prompt:'1분 동안 자기소개를 해 보세요.', time:[40,75], ideal:[250,340], tip:'“저는 ○○한 사람입니다” → 근거 → 경험 예시 → 마무리' },
    { id:'i4m2', type:'speak', title:'지원 동기', prompt:'우리 회사(기관)에 지원한 이유는 무엇인가요?', time:[30,70], ideal:[250,340], tip:'결론부터 말하고 “왜냐하면”으로 근거를 이어 가세요.' },
    { id:'i4m3', type:'speak', title:'강점과 약점', prompt:'본인의 강점과 약점을 하나씩 말해 주세요.', time:[30,70], ideal:[250,340], tip:'약점은 개선 노력까지 함께 말하면 좋아요.' },
  ]},
  { id:'i5', name:'실전 무대', icon:'🎙️', skill:'보스전', color:'#FF9C9C', boss:true, desc:'최종 보스 · 면접관 또박이', missions:[
    { id:'i5m1', type:'speak', title:'보스전 ① 도전 경험', prompt:'최근 가장 도전적이었던 경험과, 그 경험에서 배운 점을 말해 주세요.', time:[45,90], ideal:[250,340], pass:70, tip:'상황 → 행동 → 결과 → 배운 점 순서로.' },
    { id:'i5m2', type:'speak', title:'보스전 ② 마지막 한마디', prompt:'면접을 마치며, 마지막으로 하고 싶은 말을 해 주세요.', time:[20,50], ideal:[250,330], pass:70, tip:'핵심 한 문장 + 각오 + 감사 인사로 마무리.' },
  ]},
];

const COURSES = [
  { id:'news', name:'아나운서 뉴스 리딩', icon:'📺', free:true, desc:'정확한 발음과 안정된 속도', missions:[
    { id:'cn1', type:'read', title:'날씨 뉴스', text:'내일은 전국이 대체로 맑겠지만 아침 기온이 크게 떨어지겠습니다. 출근길 빙판길 안전에 유의하시기 바랍니다.', ideal:[300,380] },
    { id:'cn2', type:'read', title:'스포츠 뉴스', text:'대표팀이 연장 접전 끝에 역전승을 거두며 결승에 진출했습니다. 결승전은 이번 주 토요일 저녁에 열립니다.', ideal:[300,390] },
    { id:'cn3', type:'read', title:'문화 뉴스', text:'올해로 스무 번째를 맞은 지역 영화제가 오늘 개막했습니다. 열흘 동안 세계 각국의 작품 이백여 편이 상영됩니다.', ideal:[300,380] },
  ]},
  { id:'interview', name:'면접 답변', icon:'💼', free:false, desc:'결론부터, 근거는 구체적으로', missions:[
    { id:'ci1', type:'speak', title:'협업 경험', prompt:'팀원과 갈등이 있었던 경험과 해결 방법을 말해 주세요.', time:[40,80], ideal:[250,340] },
    { id:'ci2', type:'speak', title:'입사 후 포부', prompt:'입사 후 5년 뒤 어떤 모습이 되고 싶나요?', time:[30,70], ideal:[250,340] },
    { id:'ci3', type:'speak', title:'실패 경험', prompt:'실패했던 경험과 그것을 어떻게 극복했는지 말해 주세요.', time:[40,80], ideal:[250,340] },
  ]},
  { id:'pt', name:'발표·PT', icon:'📊', free:false, desc:'청중을 사로잡는 구조', missions:[
    { id:'cp1', type:'speak', title:'PT 오프닝', prompt:'발표의 첫 30초, 주제와 핵심 메시지를 소개해 보세요. (주제 자유)', time:[25,45], ideal:[260,340] },
    { id:'cp2', type:'speak', title:'제품 소개', prompt:'자주 쓰는 물건 하나를 골라 1분 동안 소개하고 추천해 보세요.', time:[40,75], ideal:[260,350] },
    { id:'cp3', type:'speak', title:'결론 정리', prompt:'발표를 마무리하는 30초 결론 멘트를 해 보세요.', time:[20,45], ideal:[250,340] },
  ]},
  { id:'daily', name:'일상 대화', icon:'💬', free:true, desc:'편안하고 또렷하게', missions:[
    { id:'cd1', type:'read', title:'카페 주문', text:'안녕하세요. 따뜻한 아메리카노 한 잔이랑 초코 케이크 하나 포장해 주세요.', ideal:[260,360] },
    { id:'cd2', type:'read', title:'길 묻기', text:'실례합니다. 여기서 가장 가까운 지하철역까지 어떻게 가야 하나요?', ideal:[260,360] },
    { id:'cd3', type:'speak', title:'주말 이야기', prompt:'지난 주말에 무엇을 했는지 친구에게 이야기하듯 말해 보세요.', time:[25,60], ideal:[260,360] },
  ]},
];

const SHOP = [
  { id:'heart', slot:null, name:'하트 충전 +1', e:'❤️', price:30 },
  { id:'cap', slot:'hat', name:'노란 캡모자', e:'🧢', price:60 },
  { id:'crown', slot:'hat', name:'왕관', e:'👑', price:200 },
  { id:'mic', slot:'mic', name:'골드 마이크', e:'🎤', price:80 },
  { id:'tie', slot:'tie', name:'빨간 넥타이', e:'👔', price:70 },
  { id:'glass', slot:'glass', name:'동그란 안경', e:'👓', price:90 },
  // 성장하면 해금되는 아이템 (grow.js isUnlocked)
  { id:'beret', slot:'hat', name:'아나운서 베레모', e:'🎨', price:0, unlock:'slv2' },
  { id:'pilot', slot:'hat', name:'승무원 모자', e:'✈️', price:0, unlock:'air' },
  { id:'bow', slot:'tie', name:'나비넥타이', e:'🎀', price:0, unlock:'streak7' },
  { id:'ribbon', slot:'hat', name:'리본 핀', e:'💝', price:0, ad:true }, // 광고 보상 전용 (서버가 지급 기록)
];

const COACHES = [
  { id:'c1', name:'김○○ 코치', role:'前 지역방송 아나운서 · 뉴스 리딩', price:20000, e:'📺' },
  { id:'c2', name:'이○○ 코치', role:'스피치 강사 10년 · 면접·PT', price:25000, e:'💼' },
  { id:'c3', name:'박○○ 코치', role:'승무원 면접 전문 · 이미지 스피치', price:30000, e:'✈️' },
];

const BADGES = [
  { id:'first', e:'🐣', name:'첫 삐약' },
  { id:'streak3', e:'🔥', name:'3일 연속' },
  { id:'streak7', e:'🌋', name:'7일 연속' },
  { id:'s90', e:'💯', name:'90점 돌파' },
  { id:'nofiller', e:'🤐', name:'군말 제로' },
  { id:'i1', e:'🏖️', name:'해변 정복' },
  { id:'i2', e:'🌲', name:'숲 정복' },
  { id:'i3', e:'⛰️', name:'언덕 정복' },
  { id:'i4', e:'📚', name:'도서관 정복' },
  { id:'i5', e:'🏆', name:'보스 격파' },
  { id:'ten', e:'⏱️', name:'하루 10분' },
  { id:'lv10', e:'📰', name:'앵커 승급' },
];

const STAGES = [
  { min:1, name:'아기 또박이', scale:.72 },
  { min:3, name:'또박이', scale:.84 },
  { min:6, name:'마이크 또박이', scale:.94 },
  { min:10, name:'앵커 또박이', scale:1 },
];

// 또박이 도감: 기본 진화 4단계 + 히든 진화 4종
const FORMS = [
  { id:'f0', stage:0, name:'아기 또박이', how:'처음 만나요', desc:'알에서 막 나온 아기 병아리. 아직은 “삐약”밖에 못 해요.', cond:() => true },
  { id:'f1', stage:1, name:'또박이', how:'Lv.3에 진화', desc:'알껍데기를 벗고 또박또박 말하기 시작했어요!', cond:() => level() >= 3, prog:() => [level(), 3] },
  { id:'f2', stage:2, name:'마이크 또박이', how:'Lv.6에 진화', desc:'첫 마이크를 손에 쥐었어요. 목소리에 자신감이 붙는 중!', cond:() => level() >= 6, prog:() => [level(), 6] },
  { id:'f3', stage:3, name:'앵커 또박이', how:'Lv.10에 진화', desc:'넥타이를 맨 어엿한 앵커! 9시 뉴스도 문제없어요.', cond:() => level() >= 10, prog:() => [level(), 10] },
  { id:'h1', hidden:true, stage:2, form:'flame', name:'불꽃 또박이', how:'7일 연속 연습', hint:'꺼지지 않는 불꽃을 오래오래 지켜 보세요…',
    desc:'하루도 빠짐없이 지핀 연습 불꽃이 깃털까지 옮겨 붙었어요!', cond:() => st.bestStreak >= 7, prog:() => [st.bestStreak, 7] },
  { id:'h2', hidden:true, stage:2, form:'gold', name:'황금 또박이', how:'90점 이상 10번', hint:'눈부신 점수가 쌓이면 무언가 반짝일지도…',
    desc:'완벽한 발음이 쌓이고 쌓여 온몸이 황금빛으로 빛나요.', cond:() => st.history.filter(h => h.total >= 90).length >= 10, prog:() => [st.history.filter(h => h.total >= 90).length, 10] },
  { id:'h3', hidden:true, stage:2, form:'champ', name:'챔피언 또박이', how:'대결 5승', hint:'아레나에서 이기고, 또 이기면…',
    desc:'아레나를 평정한 말하기 챔피언! 챔피언 벨트가 자랑이에요.', cond:() => st.battles.w >= 5, prog:() => [st.battles.w, 5] },
  { id:'h4', hidden:true, stage:3, form:'legend', name:'전설의 또박이', how:'보스 격파 + Lv.10', hint:'왕국의 끝, 그리고 그 너머에서 기다릴게…',
    desc:'말하기 왕국을 정복한 전설. 머리 위에 빛의 고리가 떠 있어요.', cond:() => ['i5m1','i5m2'].every(cleared) && level() >= 10,
    prog:() => [['i5m1','i5m2'].filter(cleared).length + Math.min(level(), 10) / 10 * 2, 4] },
];
const FORM_PAL = {
  gold:['#FFFBE0','#FFD95A','#F0A800','#C98A00'],
  flame:['#FFE9C7','#FFAA55','#F2603A','#D9481F'],
  champ:['#F3E9FF','#CDB2FF','#9C6BFF','#7E4FE0'],
  legend:['#FFFFFF','#EEF4FF','#BFD2F7','#97AEDF'],
};
const formOf = id => FORMS.find(f => f.id === id);
const hasForm = id => !!(st.forms && st.forms[id]);
const activeFormId = () => (st.form && hasForm(st.form)) ? st.form : 'f' + stage();
function myOpt(){ const f = formOf(st.form); return f && hasForm(f.id) ? { stage:f.stage, form:f.form || null } : {}; }
const formOpt = f => ({ stage:f.stage, form:f.form || null, equip:{} });

const TIERS = ['브론즈','실버','골드','사파이어','다이아'];
const RIVALS = ['하늘','민준','서연','지호','유나','도윤','채원','태오','소율'];

const ALL = {};
ISLANDS.forEach(i => i.missions.forEach(m => { ALL[m.id] = { ...m, island:i.id, group:i.name }; }));
COURSES.forEach(c => c.missions.forEach(m => { ALL[m.id] = { ...m, course:c.id, group:c.name }; }));

// ───────────────────────── 상태 ─────────────────────────
const KEY = 'ttobak.v1';
const DEF = { name:'또박러', xp:0, coins:30, streak:0, bestStreak:0, lastDay:null, hearts:5, day:null, used:0,
  premium:false, done:{}, history:[], badges:[], owned:[], equip:{}, saveRec:false, secs:{},
  requests:[], wk:{ week:null, xp:0 }, tier:0, leagueMsg:null, tab:'home', seg:'report', course:'news',
  paidOrders:[], payments:[], customerKey:null,
  battles:{ w:0, l:0, d:0 }, battleLog:[], challenges:{}, forms:{}, form:null,
  role:null, airline:null, company:null, job:null, tts:true, sessions:[],
  login:null, portfolio:[], goal:null, plan:null, daily:null, streakClaimed:[], gbadges:{}, gflags:{}, pseg:'grow', cseg:'ch', afilter:'all', leagueMode:'role' };
let st = load();

function load(){
  try { return { ...structuredClone(DEF), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return structuredClone(DEF); }
}
function save(){ localStorage.setItem(KEY, JSON.stringify(st)); }

function dayKey(d = new Date()){ const z = new Date(d.getTime() - d.getTimezoneOffset()*60000); return z.toISOString().slice(0,10); }
function addDays(k, n){ const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d); }
function weekKey(d = new Date()){ const x = new Date(d); x.setDate(x.getDate() - (x.getDay()+6)%7); return dayKey(x); }
const today = () => dayKey();

function rollover(){
  const t = today();
  st.premium = !!ENT.premium; // 구독 상태는 서버가 판단 (plan.js)
  if (!st.customerKey) st.customerKey = (crypto.randomUUID ? crypto.randomUUID() : 'ck-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12));
  if (st.day !== t){ st.day = t; st.hearts = Math.max(st.hearts, 5); st.used = 0; }
  if (st.lastDay && st.lastDay !== t && st.lastDay !== addDays(t, -1)) st.streak = 0;
  const wk = weekKey();
  if (st.wk.week !== wk){
    if (st.wk.week){ // 지난주 리그 정산
      const rank = leagueTable(st.wk.week, st.wk.xp, 1).findIndex(r => r.me) + 1;
      if (rank && rank <= 3 && st.tier < TIERS.length-1){ st.tier++; st.leagueMsg = `지난주 ${rank}위! ${TIERS[st.tier]} 리그로 승급했어요 🎉`; }
      else if (rank >= 9 && st.tier > 0){ st.tier--; st.leagueMsg = `지난주 ${rank}위… ${TIERS[st.tier]} 리그로 내려왔어요. 이번 주엔 다시 올라가요!`; }
      else st.leagueMsg = `지난주 ${rank}위로 ${TIERS[st.tier]} 리그를 지켰어요.`;
    }
    st.wk = { week:wk, xp:0 };
  }
  save();
}

// ───────────────────────── 유틸 ─────────────────────────
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const level = () => Math.floor(st.xp / 100) + 1;
const stage = () => { let s = 0; STAGES.forEach((x,i) => { if (level() >= x.min) s = i; }); return s; };
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); }
function hashStr(s){ let h = 1779033703; for (const c of s){ h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; } return h >>> 0; }
function rand(seed){ let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const isPass = (m, s) => s >= (m.pass || PASS);
const cleared = id => isPass(ALL[id], st.done[id] || 0);
const islandOpen = i => i === 0 || ISLANDS[i-1].missions.every(m => cleared(m.id));
const starsOf = s => s >= 90 ? 3 : s >= 75 ? 2 : s >= PASS ? 1 : 0;

function nextMission(){
  for (let i = 0; i < ISLANDS.length; i++){
    if (!islandOpen(i)) break;
    const m = ISLANDS[i].missions.find(m => !cleared(m.id));
    if (m) return m.id;
  }
  const pool = COURSES.filter(c => c.free || st.premium).flatMap(c => c.missions);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

// ───────────────────────── 또박이 (SVG) ─────────────────────────
// opt: { stage, equip, pal:[밝은색, 기본색, 진한색, 테두리], flip }
const PAL_YELLOW = ['#FFF4AE','#FFD84D','#F9BE22','#EFAE0A'];
const PAL_PINK = ['#FFE6EF','#FFB8CF','#F68BAE','#E7739A'];
function mascot(mood = 'idle', size = 190, opt = {}){
  if (!opt.pal && opt.stage == null && opt.form == null) opt = { ...myOpt(), ...opt };
  const sg = opt.stage ?? stage(), s = STAGES[sg].scale, fm = opt.form || null;
  const eq = { ...(opt.equip ?? (st.equip || {})) };
  if (fm === 'champ' && !eq.hat) eq.hat = 'crown';
  if (fm === 'gold' || fm === 'legend') eq.mic = 'mic';
  const [c0, c1, c2, cs] = opt.pal || FORM_PAL[fm] || PAL_YELLOW;
  const star = (x, y, k, c) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-6L1.5-1.5 6 0 1.5 1.5 0 6-1.5 1.5-6 0-1.5-1.5z" fill="${c}"/>`;
  const aura = fm === 'flame' ? `<path class="aura" d="M100 28c-10 22-36 32-50 60c-16 32-10 70 10 88h80c20-18 26-56 10-88c-14-28-40-38-50-60z" fill="#FF8A3D" opacity=".3"/>`
    : fm === 'legend' ? `<circle class="aura" cx="100" cy="122" r="86" fill="#FFF1A8" opacity=".5"/><ellipse class="halo" cx="100" cy="38" rx="24" ry="6.5" fill="none" stroke="#FFC83D" stroke-width="4.5"/>` : '';
  const front = fm === 'champ' ? `<rect x="42" y="150" width="116" height="13" rx="6.5" fill="#FFC300" stroke="#D99A00" stroke-width="2"/>
      <circle cx="100" cy="156.5" r="10" fill="#FFE27A" stroke="#D99A00" stroke-width="2.5"/><path d="M100 151l1.6 3.4 3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" fill="#E5383B"/>` : '';
  const twinkle = (fm === 'gold' || fm === 'legend') ? `<g class="twinkle">${star(28, 82, 1.5, '#FFD54A')}${star(174, 112, 1.1, '#FFE27A')}</g>
      <g class="twinkle t2">${star(38, 160, 1, '#FFC83D')}${star(168, 58, 1.3, '#FFD54A')}</g>` : '';
  const id = 'mg' + (mascot.n = (mascot.n || 0) + 1);
  const ink = '#2B1D0E';
  const spark = (x, y) => `<circle cx="${x+3.5}" cy="${y-5}" r="4" fill="#fff"/><circle cx="${x-3.5}" cy="${y+4.5}" r="2" fill="#fff"/>`;
  let eyes, beak;
  if (mood === 'happy'){
    eyes = `<path d="M68 115q10-13 20 0M112 115q10-13 20 0" stroke="${ink}" stroke-width="5.5" fill="none" stroke-linecap="round"/>`;
    beak = `<path d="M90 121q10-6 20 0l-10 6z" fill="#FF9A3C"/><path d="M92 127q8 11 16 0z" fill="#FF6F61"/>`;
  } else if (mood === 'sad'){
    eyes = `<g class="eyes"><ellipse cx="78" cy="114" rx="10" ry="12.5" fill="${ink}"/><ellipse cx="122" cy="114" rx="10" ry="12.5" fill="${ink}"/>${spark(78,114)}${spark(122,114)}</g>
      <path d="M67 100l19-6M133 100l-19-6" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M66 126q5 9 0 14q-5-5 0-14z" fill="#8FD3FF"/>`;
    beak = `<path d="M93 125q7-4 14 0q-7 8-14 0z" fill="#FF9A3C"/>`;
  } else {
    eyes = `<g class="eyes"><ellipse cx="78" cy="113" rx="9.5" ry="11.5" fill="${ink}"/><ellipse cx="122" cy="113" rx="9.5" ry="11.5" fill="${ink}"/>${spark(78,113)}${spark(122,113)}</g>`;
    beak = `<path d="M92 123q8-5 16 0q-8 10-16 0z" fill="#FF9A3C"/>`;
  }
  const blush = `<ellipse cx="60" cy="129" rx="11" ry="7" fill="#FF8FAE" opacity=".6"/><ellipse cx="140" cy="129" rx="11" ry="7" fill="#FF8FAE" opacity=".6"/>`
    + (mood === 'happy' ? `<path d="M54 127l4-4M60 128l4-4M136 127l4-4M142 128l4-4" stroke="#F06C93" stroke-width="2" stroke-linecap="round"/>` : '');
  const tuft = `<g class="tuft ${mood === 'sad' ? 'droop' : ''}" fill="${c2}">
      <path d="M100 68c-9-6-11-17-4-24c2 9 6 13 4 24z"/><path d="M101 68c1-11 8-17 17-17c-4 7-8 13-17 17z"/><path d="M99 68c-6-7-15-7-21-3c7 0 15 2 21 3z"/></g>`;
  const shell = sg === 0 ? `<path d="M36 148l11-12 11 12 11-12 11 12 11-12 11 12 11-12 11 12 11-12 11 12 11-12 11 12v4q-2 44-66 44t-66-44z" fill="#FFFDF4" stroke="#E7DBBB" stroke-width="2.5"/>
      <circle cx="70" cy="174" r="4.5" fill="#F4E9C8"/><circle cx="132" cy="182" r="3.5" fill="#F4E9C8"/><circle cx="112" cy="164" r="2.5" fill="#F4E9C8"/>` : '';
  const tie = eq.tie === 'bow' ? `<path d="M100 146l-15-8v16zM100 146l15-8v16z" fill="#FF5C8A" stroke="#D93A6A" stroke-width="2" stroke-linejoin="round"/><circle cx="100" cy="146" r="4.5" fill="#D93A6A"/>`
    : (eq.tie || sg >= 3) ? `<path d="M100 147l-8 6 8 22 8-22z" fill="${eq.tie ? '#E5383B' : '#1F3A93'}"/><path d="M94 141h12l-6 7z" fill="${eq.tie ? '#B71C1C' : '#142a6e'}"/>` : '';
  const collar = sg >= 3 ? `<path d="M80 139l20 8 20-8-5 10-15-3-15 3z" fill="#fff" stroke="#E0E0E0"/>` : '';
  const mic = (eq.mic || sg >= 2) ? `<g transform="rotate(-20 160 134)"><rect x="155" y="132" width="9" height="32" rx="4" fill="#5A5A5A"/>
       <circle cx="159.5" cy="128" r="11" fill="${eq.mic ? '#F2C94C' : '#A7ADB3'}" stroke="#5A5A5A" stroke-width="2"/><path d="M152 126h15M152 131h15" stroke="#5A5A5A" stroke-width="1.5" opacity=".5"/></g>` : '';
  const hat = eq.hat === 'ribbon' ? `<g transform="translate(72 74) rotate(-18)"><path d="M0 0l-14-9v18zM0 0l14-9v18z" fill="#FF7AA8" stroke="#E0457B" stroke-width="2" stroke-linejoin="round"/><circle r="4.5" fill="#E0457B"/></g>`
    : eq.hat === 'beret' ? `<path d="M62 82q8-26 42-26q34 2 34 22q-36 14-76 4z" fill="#E5383B"/><circle cx="104" cy="56" r="4" fill="#B71C1C"/>`
    : eq.hat === 'pilot' ? `<path d="M66 84q2-26 34-28q32 2 34 28z" fill="#1F3A93"/><rect x="62" y="80" width="76" height="9" rx="4" fill="#142a6e"/>
      <path d="M92 66h16l-8 8z" fill="#FFC83D"/><path d="M86 70h28" stroke="#FFC83D" stroke-width="2"/>`
    : eq.hat === 'crown' ? `<path d="M76 74l10 12 14-16 14 16 10-12v20H76z" fill="#FFC300" stroke="#D99A00" stroke-width="2"/><circle cx="100" cy="82" r="3.5" fill="#FF5C7A"/>`
    : eq.hat === 'cap' ? `<path d="M64 84q36-38 72 0z" fill="#FF9F1C"/><path d="M128 82q24 0 28 9h-32z" fill="#E07B00"/><circle cx="100" cy="66" r="4" fill="#E07B00"/>` : '';
  const glass = eq.glass ? `<g fill="none" stroke="#3B2A14" stroke-width="3"><circle cx="78" cy="113" r="15"/><circle cx="122" cy="113" r="15"/><path d="M93 111h14"/></g>` : '';
  const hearts = mood === 'happy' ? `<g class="fl"><path transform="translate(26 70) scale(1.2)" d="M6 3C6-1 0-1 0 3c0 4 6 8 6 8s6-4 6-8c0-4-6-4-6 0z" fill="#FF6F91"/></g>
      <g class="fl fl2"><path transform="translate(160 84)" d="M6 3C6-1 0-1 0 3c0 4 6 8 6 8s6-4 6-8c0-4-6-4-6 0z" fill="#FF9DB5"/></g>` : '';
  const bubble = `<g transform="translate(128 24)"><rect width="50" height="28" rx="14" fill="#fff" stroke="#EADBAA" stroke-width="2"/>
       <path d="M9 26l-4 10 12-9z" fill="#fff" stroke="#EADBAA" stroke-width="2"/>
       <circle cx="15" cy="14" r="3" fill="#3B2A14"/><circle cx="25" cy="14" r="3" fill="#3B2A14"/><circle cx="35" cy="14" r="3" fill="#3B2A14"/></g>`;
  return `<svg class="mascot ${mood}" width="${size}" height="${size}" viewBox="0 0 200 200" role="img" aria-label="${STAGES[sg].name}"${opt.flip ? ' style="transform:scaleX(-1)"' : ''}>
    <defs><radialGradient id="${id}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${c0}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>
    <ellipse cx="100" cy="193" rx="${46*s}" ry="5" fill="#3B2A14" opacity=".08"/>
    ${opt.flip ? '' : bubble}
    <g class="bod"><g transform="translate(100 122) scale(${s}) translate(-100 -122)">
      ${aura}
      <path d="M86 176l-7 9M86 176v11M86 176l7 9M114 176l-7 9M114 176v11M114 176l7 9" stroke="#FF9A3C" stroke-width="4.5" stroke-linecap="round"/>
      ${tuft}
      <ellipse cx="100" cy="124" rx="63" ry="59" fill="url(#${id})" stroke="${cs}" stroke-width="3"/>
      <ellipse cx="100" cy="154" rx="34" ry="21" fill="#fff" opacity=".35"/>
      <ellipse cx="71" cy="88" rx="13" ry="7" fill="#fff" opacity=".55" transform="rotate(-32 71 88)"/>
      <g class="wing-l"><ellipse cx="41" cy="136" rx="12" ry="19" fill="${c1}" stroke="${cs}" stroke-width="2.5" transform="rotate(32 41 136)"/></g>
      <g class="wing-r"><ellipse cx="159" cy="136" rx="12" ry="19" fill="${c1}" stroke="${cs}" stroke-width="2.5" transform="rotate(-32 159 136)"/></g>
      ${shell}${collar}${tie}
      ${eyes}${glass}${blush}${beak}
      ${front}${hat}${mic}
    </g></g>${hearts}${twinkle}</svg>`;
}

const POKE_LINES = ['삐약! 간지러워 >_<','쓰다듬어 줘서 고마워 💛','오늘도 또박또박 말해 볼까?','삐약삐약! 연습하러 가자!','나 말하기 왕국의 왕이 될 거야!','너 목소리 진짜 좋다~','헤헤, 한 번 더 쓰다듬어 줘!'];
let audioCtx = null;
function chirp(){
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.17].forEach(d => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + d;
      o.type = 'sine';
      o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(2700, t + .07); o.frequency.exponentialRampToValueAtTime(1900, t + .14);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .16);
      o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + .18);
    });
  } catch {}
}

function moodNow(){
  if (st.lastDay === today()) return 'happy';
  if (st.history.length && st.lastDay !== today()) return 'sad';
  return 'idle';
}
function mascotLine(){
  const m = moodNow();
  if (m === 'happy') return ['오늘도 또박또박! 최고야 🔥','날개가 저절로 파닥여! 한 번 더?','내일은 더 자신 있게!'][st.history.length % 3];
  if (m === 'sad') return st.streak > 0 ? `오늘은 삐약도 안 했어…? 🔥${st.streak}일 불꽃이 꺼질 것 같아!` : '오늘은 삐약도 안 했어…? 10분만 같이 하자!';
  return '삐약! 나랑 같이 말하기 왕국을 정복하자!';
}

// ───────────────────────── 화면 ─────────────────────────
function render(){
  rollover();
  unlockForms();
  if (!st.login){ $('#app').innerHTML = viewLogin(); return; } // 첫 화면: 로그인 (발표용, pro.js)
  if (!st.role){ $('#app').innerHTML = viewOnboard(); return; } // 목표 고르기 (pro.js)
  growTick(); // 일일 미션·주간 계획·배지 (grow.js)
  const views = { home:viewHome, battle:viewCommunity, course:viewTrack, league:viewLeague, me:viewMe };
  if (!views[st.tab]) st.tab = 'home';
  $('#app').innerHTML = topbar() + `<main class="pad">${views[st.tab]()}</main>` + nav();
  if (st.tab === 'league' && st.leagueMode === 'role') fillRoleLeague();
  queueReveals();
}

// ───────────────────────── 또박이 도감 ─────────────────────────
const REVEAL_Q = [];
function unlockForms(){
  st.forms = st.forms || {};
  let changed = false;
  FORMS.forEach(f => {
    if (!st.forms[f.id] && f.cond()){ st.forms[f.id] = Date.now(); changed = true; if (f.id !== 'f0') REVEAL_Q.push(f.id); }
  });
  if (changed) save();
}
function queueReveals(){
  if (REVEAL_Q.length) setTimeout(() => { if (REVEAL_Q.length && $('#overlay').hidden) showReveal(REVEAL_Q.shift()); }, 350);
}
function showReveal(id){
  const f = formOf(id);
  chirp();
  openOverlay(`<div style="text-align:center;padding:18px 0 6px">
    <div class="sub" style="font-weight:900;color:${f.hidden ? '#7E4FE0' : 'var(--o)'}">${f.hidden ? '🌌 히든 진화 발견!' : '✨ 또박이가 진화했어요!'}</div>
    <div class="revealwrap">${mascot('happy', 190, formOpt(f))}</div>
    <h2>${esc(f.name)}</h2><p class="sub" style="margin:6px 20px 14px">${esc(f.desc)}</p>
    <button class="btn green" data-act="setform" data-id="${f.id}">이 모습으로 함께하기</button>
    <button class="btn ghost" style="margin-top:10px" data-act="dexgo">도감 보기</button></div>`);
}

function viewDex(){
  const got = FORMS.filter(f => hasForm(f.id)).length, act = activeFormId(), cur = formOf(act);
  const card = f => {
    const on = hasForm(f.id), here = act === f.id;
    return `<button class="dex ${f.hidden ? 'hid' : ''} ${on ? '' : 'lock'} ${here ? 'act' : ''}" data-act="form" data-id="${f.id}" aria-label="${on || !f.hidden ? esc(f.name) : '숨겨진 진화'}">
      <div class="sil">${mascot(on ? 'happy' : 'idle', 84, formOpt(f))}${on ? '' : '<span class="q">?</span>'}</div>
      <b>${on || !f.hidden ? esc(f.name) : '???'}</b>
      <span class="dsub">${here ? '⭐ 함께하는 중' : on ? '획득!' : f.hidden ? '히든 진화' : f.how}</span></button>`;
  };
  const main = FORMS.filter(f => !f.hidden), hid = FORMS.filter(f => f.hidden), hidGot = hid.filter(f => hasForm(f.id)).length;
  return `<div class="card" style="text-align:center">
      <div class="sub" style="font-weight:800">지금 함께하는 또박이</div>
      ${mascot('happy', 150)}<h3 style="margin:0">${esc(cur.name)}</h3>
      <div class="row" style="margin-top:10px"><span class="sub" style="font-weight:800">도감</span><div class="bar grow"><i style="width:${got / FORMS.length * 100}%"></i></div><b>${got}/${FORMS.length}</b></div></div>
    <h3 style="margin:16px 0 8px">🐣 진화 단계</h3>
    <div class="dexrow">${main.map(card).join('')}</div>
    <section class="hidzone"><div class="row sp"><h3 style="margin:0">🌌 히든 진화</h3><span class="tag pro">${hidGot}/${hid.length} 발견</span></div>
      <p class="sub" style="color:#CBBAF0;margin:4px 0 10px">특별한 조건을 채우면 숨겨진 모습이 깨어나요. 카드를 눌러 힌트를 확인해 보세요!</p>
      <div class="dexgrid">${hid.map(card).join('')}</div></section>`;
}
const formTap = { t:null, id:null };
function showForm(id, peek = false){
  const f = formOf(id), on = hasForm(id), here = activeFormId() === id;
  if (peek && !on){
    chirp();
    openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center;padding-top:8px">
      <div class="sub" style="font-weight:900;color:${f.hidden ? '#7E4FE0' : 'var(--o)'}">👀 미리보기 · 아직 만나지 못한 ${f.hidden ? '히든 ' : ''}진화</div>
      <div class="revealwrap">${mascot('happy', 190, formOpt(f))}</div>
      <h2>${esc(f.name)}</h2><p class="sub" style="margin:6px 16px">${esc(f.desc)}</p>
      <p class="note" style="font-weight:800">🔓 진화 조건: ${esc(f.how)}</p></div>`);
    return;
  }
  const [a, b] = f.prog ? f.prog() : [1, 1], pct = Math.round(clamp(a / b, 0, 1) * 100);
  const body = on
    ? `<h2>${esc(f.name)}</h2><p class="sub" style="margin:6px 16px">${esc(f.desc)}</p>
       <p class="sub" style="margin:8px 0">🗓️ ${new Date(st.forms[id]).toLocaleDateString('ko-KR')} 획득 · 조건: ${esc(f.how)}</p>
       ${here ? '<p class="note" style="font-weight:800">⭐ 지금 함께하고 있어요</p>' : `<button class="btn green" data-act="setform" data-id="${id}">이 모습으로 함께하기</button>`}`
    : f.hidden
    ? `<h2>???</h2><p class="sub" style="margin:8px 16px">🔮 ${esc(f.hint)}</p>
       <div class="bar" style="margin:14px 30px 4px"><i style="width:${pct}%;background:linear-gradient(90deg,#9C6BFF,#FF8FAE)"></i></div><p class="sub">깨어나는 중… ${pct}%</p>`
    : `<h2>${esc(f.name)}</h2><p class="sub" style="margin:6px 0">${esc(f.how)}해요</p>
       <div class="bar" style="margin:14px 30px 4px"><i style="width:${pct}%"></i></div><p class="sub">지금 Lv.${level()} · ${pct}%</p>`;
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center;padding-top:8px">
    <div class="${on ? '' : 'sil big'} ${f.hidden && !on ? 'hidsil' : ''}">${mascot(on ? 'happy' : 'idle', 180, formOpt(f))}</div>${body}</div>`);
}

function topbar(){
  return `<header class="top"><div class="brand">또박<span>.</span></div>
    <button class="chip" data-act="plans" title="내 이용권">${tierName()}</button>
    <span class="chip" title="연속 학습일">🔥 ${st.streak}</span>
    <span class="chip" title="모이 코인">🪙 ${st.coins}</span></header>`;
}

function nav(){
  const tabs = [['home','🏠','홈'],['battle','🏅','챌린지'],['course','🎯','연습'],['league','🏆','리그'],['me','🐥','마이']];
  return `<nav class="nav">${tabs.map(([k,i,l]) => `<button data-act="tab" data-v="${k}" class="${st.tab===k?'on':''}" aria-label="${l}"><span class="ic">${i}</span>${l}</button>`).join('')}</nav>`;
}

function ring(p, size = 84, color = '#FF9F1C'){
  const r = size/2 - 8, c = 2*Math.PI*r;
  return `<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#F4EBCB" stroke-width="10"/>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-clamp(p,0,1))}"/></svg>`;
}

function viewHome(){ return homeView(); } // 개인 맞춤 홈 (grow.js)
function viewMap(){
  const nodes = ISLANDS.map((isl, i) => {
    const open = islandOpen(i), got = isl.missions.filter(m => cleared(m.id)).length;
    return `${i ? '<div class="path"></div>' : ''}<div class="node ${i%2?'r':'l'}">
      <button class="island ${open?'':'locked'} ${isl.boss?'boss':''}" style="background:${isl.color}" data-act="island" data-i="${i}">
        <div class="row"><span class="ico">${open ? isl.icon : '🔒'}</span>
        <div class="grow"><div style="font-weight:900;font-size:18px">${i+1}. ${isl.name}</div>
        <div style="font-size:13px;font-weight:700">${isl.skill} · ${isl.desc}</div>
        <div class="stars">${'⭐'.repeat(got)}${'☆'.repeat(isl.missions.length-got)}</div></div></div>
      </button></div>`;
  }).join('');
  return `<h2 style="margin:6px 0 2px">말하기 왕국 정복기</h2>
    <p class="sub">섬의 미션을 모두 통과하면 다음 섬이 열려요. 마지막엔 실전 무대의 보스와 대결!</p>
    <div class="map">${nodes}</div>`;
}

const courseOpen = c => c.free || ENT.premium || c.missions.some(m => hasAccess(m.id)); // 광고 특별 미션으로 하루 연 미션 포함
function courseCard(c){
  const lock = !courseOpen(c);
  const got = c.missions.filter(m => cleared(m.id)).length;
  return `<button class="ccard ${lock?'lock':''}" data-act="course" data-id="${c.id}">
    <span class="big">${c.icon}</span><span class="grow"><span class="t">${c.name}</span> ${c.free?'<span class="tag ok">무료</span>':'<span class="tag pro">프리미엄</span>'}
    <br><span class="sub">${c.desc} · ${got}/${c.missions.length} 완료</span></span><span>${lock?'🔒':'›'}</span></button>`;
}

function missionRow(m){
  const best = st.done[m.id];
  const open = hasAccess(m.id), prem = isPremiumItem(m.id);
  return `<button class="ccard ${open ? '' : 'lock'}" data-act="start" data-id="${m.id}">
    <span class="big">${m.type==='read'?'📄':'💡'}</span>
    <span class="grow"><span class="t">${esc(m.title)}</span> <span class="tag">${m.type==='read'?'읽기':'말하기'}</span>${prem ? ` <span class="tag pro">${open && !ENT.premium ? '⭐ 오늘 체험' : '💎 PRO'}</span>` : ''}<br>
    <span class="sub">${best!=null ? `최고 ${best}점 ${'⭐'.repeat(starsOf(best))}` : '아직 도전 전'}${m.pass?` · 통과 ${m.pass}점`:''}</span></span><span>${open ? '▶' : '🔒'}</span></button>`;
}

function leagueTable(week, myXp, frac){
  const dayIdx = (new Date().getDay()+6)%7;
  const f = frac ?? clamp((dayIdx + new Date().getHours()/24) / 7, 0.05, 1);
  const base = 120 + st.tier * 90;
  const rows = RIVALS.map(n => { const r = rand(hashStr(week + n + st.tier)); return { name:n, xp:Math.round(base * (0.25 + r()*1.1) * f) }; });
  rows.push({ name:st.name, xp:myXp, me:true });
  return rows.sort((a,b) => b.xp - a.xp || (a.me ? -1 : 1));
}

function viewLeague(){
  const rows = leagueTable(st.wk.week, st.wk.xp);
  const left = 7 - (new Date().getDay()+6)%7;
  const msg = st.leagueMsg ? `<div class="note">${esc(st.leagueMsg)}</div>` : '';
  const mode = st.leagueMode === 'all' ? 'all' : 'role', r = myRole();
  const seg = `<div class="seg"><button data-act="lmode" data-v="role" class="${mode === 'role' ? 'on' : ''}">${r.icon} ${r.name} 리그</button>
    <button data-act="lmode" data-v="all" class="${mode === 'all' ? 'on' : ''}">🏆 연습 리그 (체험)</button></div>`;
  if (mode === 'role') return `${seg}<div class="card" style="text-align:center;background:linear-gradient(${r.color},#fff)">
      <p style="font-size:44px">${r.icon}</p><h2>${r.name} 리그 · 이번 주</h2><p class="sub">같은 직업을 준비하는 사람들과 이번 주 XP로 겨뤄요 · 종료까지 ${left}일</p></div>
    <div id="roleleague"><p class="sub" style="padding:20px;text-align:center">불러오는 중…</p></div>
    <button class="btn ghost" data-act="invite">🐥 친구 초대하기</button>`;
  return `${seg}<div class="card" style="text-align:center;background:linear-gradient(#FFF1B8,#fff)">
      <p style="font-size:44px">🏆</p><h2>${TIERS[st.tier]} 리그</h2><p class="sub">이번 주 종료까지 ${left}일 · 상위 3명 승급, 하위 2명 강등</p></div>
    ${msg}
    <div class="card" style="padding:8px">${rows.map((r,i) => `<div class="lg ${r.me?'me':''} ${i<3?'up':''} ${i>=8?'down':''}">
      <span class="rk">${i<3?['🥇','🥈','🥉'][i]:i+1}</span><span class="nm">${esc(r.name)}${r.me?' (나)':''}</span><span>${r.xp} XP</span></div>`).join('')}</div>
    <p class="note">연습 리그는 혼자서도 승급·강등을 체험할 수 있게 만든 가상의 경쟁자예요. 실제 사용자와의 경쟁은 「${r.name} 리그」에서 해요.</p>
    <button class="btn ghost" data-act="invite">🐥 친구 초대하기 (초대 시 프리미엄 1주 무료)</button>`;
}

function viewMe(){
  const segs = [['report','포트폴리오'],['dex','도감'],['shop','꾸미기'],['coach','전문가'],['set','설정']];
  const body = ({ report:viewPortfolio, dex:viewDex, shop:meShop, coach:meCoach, set:meSet }[st.seg] || viewPortfolio)();
  return `<div class="row" style="margin:6px 0"><div style="width:70px">${mascot('idle',70)}</div>
      <div class="grow"><h2>${esc(st.name)}</h2><p class="sub">Lv.${level()} ${STAGES[stage()].name} · ${st.premium?'<span class="tag pro">프리미엄</span>':'무료 플랜'}</p></div></div>
    <div class="seg">${segs.map(([k,l]) => `<button data-act="seg" data-v="${k}" class="${st.seg===k?'on':''}">${l}</button>`).join('')}</div>${body}`;
}

const avg = a => a.length ? a.reduce((x,y) => x+y, 0) / a.length : null;

function meShop(){
  const packs = ['coin_100','coin_350','coin_650'].map(id => { const p = PRODUCTS[id];
    return `<button class="item" data-act="checkout" data-id="${id}"><div class="e">${p.e}</div><div style="font-weight:900">🪙 ${p.coins}</div><div class="sub">${p.price.toLocaleString()}원</div></button>`; }).join('');
  return `<div class="card" style="text-align:center">${mascot('happy',150)}<p class="sub">모이 코인으로 또박이를 꾸며 주세요 · 보유 🪙 ${st.coins}</p></div>
    <div class="card"><h3>🪙 모이 코인 충전</h3><div class="shopgrid" style="grid-template-columns:repeat(3,1fr)">${packs}</div>
      <p class="sub" style="margin-top:8px">토스페이 · 네이버페이 · 카카오페이 · 카드로 결제할 수 있어요.</p></div>
    <div class="shopgrid">${SHOP.map(it => {
      const own = st.owned.includes(it.id), on = it.slot && st.equip[it.slot] === it.id, locked = it.unlock && !isUnlocked(it.unlock);
      const btn = it.ad && !own ? (ENT.premium ? `<button class="btn sm" data-act="claimitem" data-id="${it.id}">💎 받기</button>`
          : adLeft('item') ? `<button class="btn sm" data-act="adreward" data-r="item" data-t="${it.id}">📺 광고 보고 받기</button>` : '<p class="sub" style="font-size:11.5px">광고 보상 전용</p>')
        : locked ? `<p class="sub" style="font-size:11.5px">🔒 ${UNLOCK_HOW[it.unlock]}</p>`
        : !it.slot ? `<button class="btn sm" data-act="buy" data-id="${it.id}">🪙 ${it.price}</button>`
        : own ? `<button class="btn ${on?'ghost':''} sm" data-act="equip" data-id="${it.id}">${on?'벗기':'착용'}</button>`
        : `<button class="btn sm" data-act="buy" data-id="${it.id}">${it.price ? `🪙 ${it.price}` : '🎁 받기'}</button>`;
      return `<div class="item ${locked ? 'locked' : ''}"><div class="e">${it.e}</div><div style="font-weight:800;margin:4px 0 8px">${it.name}${it.unlock ? ' <span class="tag ok">성장 보상</span>' : it.ad ? ' <span class="tag">📺 광고 보상</span>' : ''}</div>${btn}</div>`; }).join('')}</div>`;
}

function meCoach(){
  const reqs = st.requests.map(r => `<div class="reclist"><div class="r"><span class="grow"><b>${esc(r.coach)}</b><br>${esc(r.title)} · ${r.total}점</span><span class="tag">${esc(r.status)}</span></div></div>`).join('');
  return `<div class="card"><h3>👩‍🏫 전문가 1:1 코칭</h3><p class="sub">현직 아나운서·스피치 강사에게 최근 녹음을 보내고 1:1 피드백을 받아요. (회당 2~3만 원)</p></div>
    ${COACHES.map(c => `<div class="ccard"><span class="big">${c.e}</span><span class="grow"><span class="t">${c.name}</span><br><span class="sub">${c.role}</span><br><b>${c.price.toLocaleString()}원 / 회</b></span>
      <button class="btn sm" data-act="coach" data-id="${c.id}">신청</button></div>`).join('')}
    ${reqs ? `<div class="card"><h3>신청 내역</h3>${reqs}</div>` : ''}
    <p class="note">코치 프로필은 예시예요. 신청하면 결제 화면으로 넘어가고, 결제가 끝나면 최근 연습이 코칭 신청으로 접수돼요. (코치 매칭은 운영 서버가 생기면 연결돼요)</p>`;
}

function meSet(){
  const sw = (act, on, title, desc) => `<div class="toggle"><div><b>${title}</b><p class="sub">${desc}</p></div><button class="sw ${on?'on':''}" data-act="${act}" role="switch" aria-checked="${on}" aria-label="${title}"></button></div>`;
  return `<div class="card">
      <div class="toggle"><div><b>닉네임</b><p class="sub">${esc(st.name)}</p></div><button class="btn ghost sm" data-act="rename">변경</button></div>
      ${proSettingsRows()}
      <div class="toggle"><div><b>내 플랜</b><p class="sub">${ENT.premium ? `💎 프리미엄 · ${fmtDate(ENT.premiumUntil)}까지` : tierName()}${ENT.offline ? ' · 파일로 열림(이 기기 저장)' : ''}</p></div>
        <button class="btn sm" data-act="plans">플랜 보기</button></div>
      ${sw('admintoggle', adminOn(), '🛠️ 관리자 모드', adminOn() ? '켜짐 · 결제하기를 누르면 결제 없이 프리미엄이 적용돼요 (플랜 페이지에서 프리미엄 켜기/끄기)' : '꺼짐 · 일반 사용자와 똑같은 화면이에요')}
      <div class="toggle"><div><b>저장된 녹음 모두 삭제</b><p class="sub">이 기기에 저장된 녹음 파일을 지워요.</p></div><button class="btn red sm" data-act="delrecs">삭제</button></div>
      <div class="toggle"><div><b>모든 데이터 초기화</b><p class="sub">레벨·기록·코인을 처음 상태로 되돌려요.</p></div><button class="btn ghost sm" data-act="reset">초기화</button></div>
    </div>
    <div class="card"><h3>💳 결제 내역</h3>${st.payments.length ? `<div class="reclist">${st.payments.map(p => `<div class="r"><span class="grow"><b>${esc(p.name)}</b>${p.test ? ' <span class="tag">테스트</span>' : ''}<br>
      ${Number(p.amount).toLocaleString()}원 · ${esc(p.method || '')} · ${new Date(p.t).toLocaleDateString('ko-KR')}</span>
      ${p.receiptUrl && /^https:\/\//.test(p.receiptUrl) ? `<a class="btn ghost sm" href="${esc(p.receiptUrl)}" target="_blank" rel="noopener">영수증</a>` : ''}</div>`).join('')}</div>` : '<p class="sub">아직 결제 내역이 없어요.</p>'}</div>
    <p class="note">음성 분석은 브라우저 안에서 처리돼요. 단, 음성→텍스트 변환은 브라우저 제공 음성 인식(크롬의 경우 Google 서버)을 사용합니다.</p>
    <p class="sub" style="text-align:center;margin:16px 0">오늘도 또박또박, 내일은 더 자신 있게.<br>또박 TTOBAK v0.1</p>`;
}

// ───────────────────────── 녹음 저장 (IndexedDB) ─────────────────────────
function idb(){
  return new Promise((res, rej) => { const r = indexedDB.open('ttobak', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('rec', { keyPath:'id', autoIncrement:true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function recTx(mode, fn){ const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('rec', mode); const out = fn(tx.objectStore('rec')); tx.oncomplete = () => res(out && out.result); tx.onerror = () => rej(tx.error); }); }
const recPut = o => recTx('readwrite', s => s.add(o));
const recAll = () => recTx('readonly', s => s.getAll());
const recDel = id => recTx('readwrite', s => s.delete(id));
const recClear = () => recTx('readwrite', s => s.clear());

// ───────────────────────── 오디오 분석 ─────────────────────────
function detectPitch(buf, sr){
  const N = Math.min(buf.length, 1024);
  let rms = 0; for (let i = 0; i < N; i++) rms += buf[i]*buf[i];
  rms = Math.sqrt(rms / N);
  if (rms < 0.012) return { rms, f0:0 };
  const minLag = Math.floor(sr / 420), maxLag = Math.floor(sr / 70);
  let c0 = 0; for (let i = 0; i < N; i++) c0 += buf[i]*buf[i];
  let best = 0, bestLag = 0;
  for (let lag = minLag; lag <= maxLag; lag++){
    let s = 0; for (let i = 0; i < N; i++) s += buf[i]*buf[i+lag];
    const nc = s / c0;
    if (nc > best){ best = nc; bestLag = lag; }
  }
  return { rms, f0: best > 0.5 && bestLag ? sr / bestLag : 0 };
}

// 숫자를 읽는 소리로 (30 → 삼십, 35 → 삼십오): 음성 인식이 "30mm"로 적든 "삼십 밀리미터"로 적든 같게 비교
function numKo(n){
  const d = '영일이삼사오육칠팔구', u = ['', '십', '백', '천'];
  n = Math.floor(+n); if (!n) return '영';
  const four = x => String(x).padStart(4, '0').split('').map((c, i) => { const v = +c, p = 3 - i; return v ? (v === 1 && p ? '' : d[v]) + u[p] : ''; }).join('');
  const man = Math.floor(n / 10000);
  return (man ? (man === 1 ? '' : four(man)) + '만' : '') + four(n % 10000);
}
const norm = s => String(s)
  .replace(/(\d[\d,]*)(?:\.\d+)?/g, m => numKo(m.replace(/,/g, '').split('.')[0]))
  .replace(/mm/gi, '밀리미터').replace(/ml/gi, '밀리리터').replace(/km/gi, '킬로미터').replace(/%/g, '퍼센트').replace(/℃|°C/g, '도')
  .replace(/[^가-힣a-zA-Z0-9]/g, '');
const sylCount = s => (String(s).match(/[가-힣]/g) || []).length;

function lev(a, b){
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length:n+1 }, (_, j) => j);
  for (let i = 1; i <= m; i++){
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j]+1, cur[j-1]+1, prev[j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const FILLER = /^(음+|으+음*|어+|에+|아+|그+|저+|뭐|뭐랄까|그니까|그러니까|이제|약간|막)$/;

function contentCheck(m, text, dur){
  const t = text.replace(/\s+/g, ' ').trim();
  const head = t.slice(0, Math.max(30, Math.floor(t.length * 0.3)));
  const tail = t.slice(-Math.max(30, Math.floor(t.length * 0.25)));
  const [lo, hi] = m.time || [20, 90];
  const checks = [
    { k:'결론 먼저', ok:/(결론|핵심|한마디로|저는|제가|생각합니다|입니다)/.test(head),
      tip:'첫 문장에 핵심 답을 먼저 말해 보세요.', ex:'“결론부터 말씀드리면, 저는 ○○한 사람입니다.”' },
    { k:'근거 제시', ok:/(왜냐하면|때문|이유|근거|덕분|그래서|따라서|그 결과)/.test(t),
      tip:'주장 뒤에 이유를 붙여 설득력을 높이세요.', ex:'“그 이유는 크게 두 가지입니다. 첫째, …”' },
    { k:'구체적 예시', ok:/(예를 들|예컨대|실제로|경험|당시|때|했던|했습니다)/.test(t),
      tip:'숫자나 실제 경험을 한 가지 넣어 보세요.', ex:'“실제로 지난 학기 팀 프로젝트에서 …했습니다.”' },
    { k:'마무리', ok:/(감사|하겠습니다|싶습니다|되겠습니다|정리하면|마지막으로|다짐|기여)/.test(tail),
      tip:'마지막 문장으로 각오나 요약을 남기세요.', ex:'“이 경험을 바탕으로 입사 후 ○○에 기여하겠습니다.”' },
    { k:'시간 배분', ok:dur >= lo && dur <= hi,
      tip: dur < lo ? `${Math.round(dur)}초로 짧아요. ${lo}~${hi}초를 목표로 내용을 더 채워 보세요.` : `${Math.round(dur)}초로 길어요. ${hi}초 안에 핵심만 남겨 보세요.`, ex:'' },
  ];
  return { score: Math.round(checks.filter(c => c.ok).length / checks.length * 100), checks };
}

function analyze(m, { text, confs = [], dur, voiced, f0s = [] }){
  const fb = [];
  // 발음
  let pron = null, words = null;
  if (m.type === 'read'){
    const a = norm(m.text), b = norm(text);
    pron = Math.round(clamp(1 - lev(a, b) / Math.max(a.length, 1), 0, 1) * 100);
    const T = norm(text);
    words = m.text.split(/\s+/).map(w => { const n = norm(w); return { w, ok: !n || T.includes(n) || (n.length >= 3 && T.includes(n.slice(0, -1))) }; });
    const miss = words.filter(x => !x.ok).map(x => x.w.replace(/[.,?!]/g,''));
    fb.push({ e:'🗣️', lv: pron >= 90 ? 'good' : pron >= 75 ? 'ok' : 'bad',
      t: pron >= 90 ? '발음이 아주 또박또박해요!' : pron >= 75 ? `대체로 정확해요. ${miss.slice(0,3).map(w => `“${w}”`).join(', ')} 부분을 다시 읽어 보세요.` : `빨간 단어가 잘 전달되지 않았어요. 받침과 모음을 천천히, 입을 크게 벌려 읽어 보세요.` });
  } else if (confs.length){
    const c = avg(confs);
    pron = Math.round(clamp((c - 0.5) / 0.45 * 60 + 40, 30, 100));
    fb.push({ e:'🗣️', lv: pron >= 80 ? 'good' : 'ok', t: pron >= 80 ? '전달력이 좋아요. AI가 또렷하게 알아들었어요.' : '일부 단어가 흐려졌어요. 문장 끝까지 힘을 유지해 보세요.' });
  }
  // 속도
  const syl = sylCount(text), secs = Math.max(voiced || dur, 1);
  const spm = Math.round(syl / secs * 60);
  const [lo, hi] = m.ideal || [260, 360];
  let speed;
  if (spm >= lo && spm <= hi) speed = 100;
  else { const d = spm < lo ? (lo - spm) / lo : (spm - hi) / hi; speed = Math.round(clamp(100 - d * 160, 30, 100)); }
  fb.push({ e:'⏱️', lv: speed >= 90 ? 'good' : 'ok',
    t: spm < lo ? `분당 ${spm}음절로 조금 느려요. 목표는 ${lo}~${hi}음절이에요.` : spm > hi ? `분당 ${spm}음절로 조금 빨라요. 쉼표에서 한 박자 쉬어 ${lo}~${hi}음절에 맞춰 보세요.` : `분당 ${spm}음절, 듣기 편한 속도예요!` });
  // 억양
  let inton = null, st2 = null;
  const f = f0s.filter(x => x > 70 && x < 420);
  if (f.length >= 15){
    const med = [...f].sort((a,b) => a-b)[Math.floor(f.length/2)];
    const semi = f.map(x => 12 * Math.log2(x / med)).filter(x => Math.abs(x) < 12);
    const mu = avg(semi); st2 = Math.sqrt(avg(semi.map(x => (x-mu)**2)));
    inton = st2 < 1.6 ? Math.round(50 + st2 / 1.6 * 45) : st2 <= 4.8 ? 100 : Math.round(clamp(100 - (st2 - 4.8) * 9, 55, 100));
    fb.push({ e:'🎵', lv: inton >= 90 ? 'good' : 'ok',
      t: st2 < 1.6 ? '톤이 조금 단조로워요. 강조할 단어와 문장 끝에서 높낮이를 주세요.' : st2 > 4.8 ? '억양 변화가 커서 들뜬 느낌이 나요. 차분하고 안정적인 톤을 유지해 보세요.' : '억양에 자연스러운 높낮이가 있어요!' });
  } else {
    fb.push({ e:'🎵', lv:'ok', t:'목소리 높낮이를 측정할 만큼 소리가 충분하지 않았어요. 마이크에 조금 더 가까이 말해 보세요.' });
  }
  // 군말
  const toks = text.split(/\s+/).map(w => w.replace(/[.,?!~…]/g, '')).filter(Boolean);
  const fillers = toks.filter(w => FILLER.test(w));
  const filler = Math.round(clamp(100 - fillers.length * 12, 30, 100));
  fb.push({ e:'🤐', lv: fillers.length ? 'ok' : 'good',
    t: fillers.length ? `“${[...new Set(fillers)].join('”, “')}” 같은 군말이 ${fillers.length}번 나왔어요. 군말 대신 짧게 쉬어 보세요.` : '군말 없이 깔끔해요!' });
  // 내용·논리
  let content = null, cc = null;
  if (m.type === 'speak'){ cc = contentCheck(m, text, dur); content = cc.score; }
  // 종합
  const W = m.type === 'read' ? { pron:40, speed:20, inton:20, filler:20 } : { pron:15, speed:20, inton:20, filler:20, content:25 };
  const vals = { pron, speed, inton, filler, content };
  let sw = 0, sv = 0; for (const k in W){ if (vals[k] != null){ sw += W[k]; sv += W[k] * vals[k]; } }
  const total = Math.round(sv / sw);
  return { total, pron, speed, inton, filler, content, spm, semitone: st2, fillers, words, cc, fb };
}

// ───────────────────────── 연습 화면 ─────────────────────────
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let P = null; // 진행 중인 연습 세션

function openOverlay(html, full){ const o = $('#overlay'); o.hidden = false; o.innerHTML = `<div class="sheet ${full?'full':''}">${html}</div>`; }
function closeOverlay(){ cleanupRec(); setSaveCtx(null); try { speechSynthesis.cancel(); } catch {} const o = $('#overlay'); o.hidden = true; o.innerHTML = ''; P = null; B = null; PAY = null; render(); }

function startPractice(id){
  const m = ALL[id];
  if (m.type === 'read'){ if (!hasAccess(m.id)){ lockSheet(m.id); return; } } // 원고 읽기는 횟수 제한 없음
  else if (!preCheck(m.id)) return; // 무료 횟수·프리미엄 코스 권한 (서버 상태 기준)
  setSaveCtx(null);
  P = { m, phase:'ready' };
  openOverlay(practiceHTML(), true);
}

function practiceHTML(){
  const m = P.m;
  const body = m.type === 'read'
    ? `<p class="sub" style="margin:8px 0">아래 문장을 또박또박 소리 내어 읽어 보세요.</p><div class="target">${esc(m.text)}</div>`
    : `<p class="sub" style="margin:8px 0">질문에 답해 보세요 · 목표 ${m.time[0]}~${m.time[1]}초</p><div class="target">Q. ${esc(m.prompt)}</div>`;
  const noSR = !SR ? `<p class="note">이 브라우저는 음성 인식을 지원하지 않아요. 크롬(안드로이드/PC) 또는 사파리 최신 버전을 권장해요. 녹음 후 말한 내용을 직접 입력해 분석할 수도 있어요.</p>` : '';
  const bh = P.battle && B ? `<div class="note" style="font-weight:900">⚔️ ${esc(B.kind === 'local' ? B.p[B.turn] : st.name)}의 차례${B.kind === 'local' ? ` · 라운드 ${B.round+1}/${B.rounds}` : ''} · 내기: ${esc(B.wager)}</div>` : '';
  return `<div><button class="x" data-act="close" aria-label="닫기">✕</button>
    <div class="sub">${esc(m.group)}</div><h2>${esc(m.title)}</h2></div>
    ${bh}${body}
    ${m.tip ? `<p class="sub" style="margin-top:8px">💡 또박이 팁: ${esc(m.tip)}</p>` : ''}
    ${noSR}
    <div style="margin-top:auto;text-align:center">
      <div class="live" id="live" aria-live="polite">${P.phase==='ready' ? '마이크 버튼을 누르고 말하기 시작!' : ''}</div>
      <div class="meter"><i id="lvl"></i></div>
      <div id="clock" style="font-weight:900;font-size:20px">0:00</div>
      <button class="rec" id="recbtn" data-act="rec" aria-label="녹음 시작">🎙️</button>
      <p class="sub" id="rechint">누르면 녹음 시작 · 다시 누르면 분석</p>
    </div>`;
}

async function toggleRec(){
  if (!P) return;
  if (P.phase === 'ready') return beginRec();
  if (P.phase === 'rec') return endRec();
}

// ── 음성 인식 (브라우저 내장, 크롬 권장) ──
// · 인식기가 실제로 켜진 뒤에 "지금 말씀하세요" 표시 (첫 단어 유실 방지)
// · 중간에 멈추면 자동으로 다시 켜고, 감시 타이머로 한 번 더 확인 (긴 원고 중간 유실 방지)
// · 원고 연습에서는 후보 여러 개 중 원고와 가장 가까운 것을 고름
// · 인터넷·마이크·권한 오류는 화면에 알려 줌
function srTarget(){ return !P || !P.m ? '' : P.m.type === 'read' ? (P.m.text || '') : (P.mode === 'script' && P.m.model) || ''; }
function pickAlt(res, target, soFar){
  if (!target || res.length < 2) return res[0];
  const T = norm(target), base = norm(soFar);
  let best = res[0], bestD = Infinity;
  for (let k = 0; k < res.length; k++){
    const c = base + norm(res[k].transcript), d = lev(c, T.slice(0, c.length + 2));
    if (d < bestD){ bestD = d; best = res[k]; }
  }
  return best;
}
function srError(code){
  if (!P) return;
  const msg = { network:'음성 인식은 인터넷 연결이 필요해요. 와이파이·데이터를 확인해 주세요.',
    'audio-capture':'마이크를 찾을 수 없어요. 마이크(이어폰) 연결을 확인해 주세요.',
    'not-allowed':'마이크 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠 → 마이크 → 허용으로 바꿔 주세요.',
    'service-not-allowed':'이 브라우저에서는 음성 인식을 쓸 수 없어요. 크롬에서 열어 주세요.',
    'language-not-supported':'이 브라우저는 한국어 음성 인식을 지원하지 않아요. 크롬에서 열어 주세요.' }[code];
  if (['not-allowed','service-not-allowed','language-not-supported','audio-capture'].includes(code)) P.srBlocked = true;
  if (msg && !P.srErrShown[code]){ P.srErrShown[code] = true; toast(msg); const lv = $('#live'); if (lv && !P.finalText) lv.textContent = '⚠️ ' + msg; }
}
function startSR(){
  if (!SR || !P || P.srBlocked) return;
  const r = new SR();
  r.lang = P.lang || 'ko-KR'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 5;
  r.onstart = () => {
    if (!P || P.sr !== r) return;
    P.srLive = true;
    const lv = $('#live'); if (lv && !(P.finalText + P.interim).trim()) lv.textContent = '✅ 듣고 있어요 — 지금 말씀하세요!';
    const h = $('#rechint'); if (h) h.textContent = '말이 끝나면 버튼을 눌러 주세요';
  };
  r.onresult = e => {
    if (!P || P.sr !== r) return;
    let interim = '';
    const target = srTarget();
    for (let i = e.resultIndex; i < e.results.length; i++){
      const res = e.results[i];
      if (res.isFinal){ const alt = pickAlt(res, target, P.finalText); P.finalText += alt.transcript + ' '; if (alt.confidence) P.confs.push(alt.confidence); }
      else interim += res[0].transcript;
    }
    P.interim = interim;
    const lv = $('#live'); if (lv) lv.textContent = (P.finalText + interim).trim() || '✅ 듣고 있어요 — 지금 말씀하세요!';
  };
  r.onerror = e => srError(e.error);
  r.onend = () => {
    if (!P || P.sr !== r) return;
    P.srLive = false;
    if (P.interim){ P.finalText += P.interim + ' '; P.interim = ''; } // 끊기기 직전에 들은 말도 보존
    if (P.phase === 'rec') setTimeout(() => { if (P && P.phase === 'rec' && P.sr === r && !P.srLive) startSR(); }, 150);
    else if (P.srDone) P.srDone();
  };
  P.sr = r;
  try { r.start(); } catch {}
}

async function beginRec(){
  if (!P || P.phase !== 'ready') return;
  try { speechSynthesis.cancel(); } catch {} // AI 음성이 녹음에 섞이지 않게
  P.phase = 'starting';
  Object.assign(P, { f0s:[], chunks:[], finalText:'', interim:'', confs:[], firstVoice:null, lastVoice:null, srLive:false, srBlocked:false, srErrShown:{} });
  const lv0 = $('#live'); if (lv0) lv0.textContent = '🎤 마이크 준비 중… 잠깐만 기다려 주세요';
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true } }); }
  catch (e) { P.phase = 'ready'; toast('마이크 권한이 필요해요. 주소창 왼쪽 자물쇠 → 마이크 → 허용으로 바꿔 주세요.'); if (lv0) lv0.textContent = '마이크 버튼을 누르고 말하기 시작!'; return; }
  if (!P){ stream.getTracks().forEach(t => t.stop()); return; }
  Object.assign(P, { phase:'rec', stream, t0:performance.now() });
  startSR(); // 인식기를 먼저 켜서 준비 시간을 줄임
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
  an.fftSize = 2048; src.connect(an);
  const buf = new Float32Array(an.fftSize);
  P.ctx = ctx;
  P.tick = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const { rms, f0 } = detectPitch(buf, ctx.sampleRate);
    const now = (performance.now() - P.t0) / 1000;
    if (rms > 0.02){ if (P.firstVoice == null) P.firstVoice = now; P.lastVoice = now; }
    if (f0) P.f0s.push(f0);
    const l = $('#lvl'); if (l) l.style.width = Math.min(100, rms * 600) + '%';
    const c = $('#clock'); if (c) c.textContent = `${Math.floor(now/60)}:${String(Math.floor(now%60)).padStart(2,'0')}`;
    if (now > 180) endRec();
  }, 50);
  // 감시: 인식기가 꺼진 채로 있으면 다시 켬
  P.srDog = setInterval(() => { if (P && P.phase === 'rec' && SR && !P.srLive && !P.srBlocked) startSR(); }, 2500);
  try {
    const mime = ['audio/webm','audio/mp4','audio/ogg'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    P.mr = new MediaRecorder(stream, mime ? { mimeType:mime } : undefined);
    P.mr.ondataavailable = e => e.data.size && P && P.chunks.push(e.data);
    P.mr.start();
  } catch {}
  $('#recbtn').classList.add('on'); $('#recbtn').textContent = '⏹'; $('#recbtn').setAttribute('aria-label','녹음 끝내기');
  $('#rechint').textContent = SR ? '인식기를 켜는 중이에요…' : '말이 끝나면 버튼을 눌러 주세요';
  const lv = $('#live'); if (lv && !P.srLive) lv.textContent = SR ? '🎤 마이크 준비 중… 잠깐만 기다려 주세요' : '녹음 중이에요…';
}

function cleanupRec(){
  if (!P) return;
  clearInterval(P.tick); clearInterval(P.srDog);
  try { P.stream && P.stream.getTracks().forEach(t => t.stop()); } catch {}
  try { P.ctx && P.ctx.close(); } catch {}
  try { P.cam && P.cam.getTracks().forEach(t => t.stop()); P.cam = null; } catch {}
}

async function endRec(){
  if (!P || P.phase !== 'rec') return;
  P.phase = 'stopping';
  if (P.snap){ try { P.snapshot = P.snap(); } catch {} } // 카메라 연습: 표정 분석용 사진 1장
  const dur = (performance.now() - P.t0) / 1000;
  $('#rechint').textContent = 'AI가 분석 중이에요…'; $('#recbtn').textContent = '⏳'; $('#recbtn').classList.remove('on');
  // 마지막 문장의 최종 인식 결과를 최대 3.5초 기다림 (느린 인터넷에서 끝부분 유실 방지)
  const srWait = P.sr ? new Promise(res => { P.srDone = res; setTimeout(res, 3500); try { P.sr.stop(); } catch { res(); } }) : Promise.resolve();
  const mrWait = P.mr && P.mr.state !== 'inactive' ? new Promise(res => { P.mr.onstop = res; P.mr.stop(); setTimeout(res, 1500); }) : Promise.resolve();
  cleanupRec();
  await Promise.all([srWait, mrWait]);
  if (!P) return;
  P.dur = dur;
  P.voiced = P.firstVoice != null ? Math.max(1, P.lastVoice - P.firstVoice + 0.3) : dur;
  P.blob = P.chunks.length ? new Blob(P.chunks, { type:P.chunks[0].type }) : null;
  const text = (P.finalText + ' ' + (P.interim || '')).trim();
  if (dur < 2){ P.phase = 'ready'; if (P.rerender) P.rerender(); else openOverlay(practiceHTML(), true); toast('너무 짧아요. 다시 말해 볼까요?'); return; }
  if (!text){
    P.phase = 'typed';
    openOverlay(`<button class="x" data-act="close">✕</button><h2>말소리를 알아듣지 못했어요</h2>
      <p class="sub" style="margin:8px 0">${SR ? `하트와 분석 횟수는 차감되지 않았어요. 아래를 확인하고 다시 해 보세요.</p>
      <div class="card" style="text-align:left"><b>🔧 음성 인식이 잘 안 될 때</b><ul style="margin:6px 0 0;padding-left:18px;line-height:1.8;font-size:14px">
        <li><b>크롬</b>(또는 엣지)에서 열었는지 확인</li><li>"✅ 듣고 있어요"가 보인 <b>뒤에</b> 말하기 시작</li>
        <li>마이크(이어폰)에 가까이, 또렷하고 조금 크게</li><li>주변 소음·음악 끄기</li>
        <li>인터넷 연결 확인 (크롬 음성 인식은 인터넷을 써요)</li><li>주소창 왼쪽 자물쇠 → 마이크 <b>허용</b></li></ul></div><p class="sub">` : '이 브라우저는 음성 인식을 지원하지 않아요. 방금 말한 내용을 그대로 입력하면 속도·군말·논리를 분석해요.'}</p>
      ${SR ? '' : `<textarea id="typed" placeholder="말한 내용을 입력해 주세요"></textarea><button class="btn green" style="margin-top:12px" data-act="typedgo">분석하기</button>`}
      <button class="btn ghost" style="margin-top:12px" data-act="retry">다시 녹음하기</button>`, true);
    return;
  }
  finish(text);
}

async function finish(text){
  // 일반 사용자: 분석 결과가 나오기 전에 짧은 광고 (프리미엄은 광고 없이 바로). 친구 대결·역할극 대화 중에는 광고 없음.
  const p = P, inRp = typeof rpAnswered === 'function' && P.onDone === rpAnswered;
  if (!P.battle && !inRp){ await adBeforeResult(); if (P !== p) return; }
  if (P.onDone) return P.onDone(text); // 직업별 트랙·모의면접·역할극 (pro.js)
  if (!P.battle && P.m.type !== 'read' && !(await consume(P.m.id))) return; // AI 분석 1회 차감 (원고 읽기는 무제한)
  const m = P.m;
  const r = analyze(m, { text, confs:P.confs, dur:P.dur, voiced:P.voiced, f0s:P.f0s });
  P.result = r; P.text = text; P.phase = 'result';
  if (P.battle) return battleTurnDone(r);
  // 보상·게임 상태
  const t = today(), lvBefore = level(), stageBefore = stage();
  const passed = isPass(m, r.total);
  const firstClear = passed && !cleared(m.id);
  const xp = Math.round(r.total / 5) + (passed ? 10 : 2) + (firstClear ? 10 : 0);
  const coins = (passed ? Math.round(r.total / 10) : 1) + (firstClear && m.pass ? 50 : 0);
  st.xp += xp; st.coins += coins; st.wk.xp += xp;
  st.done[m.id] = Math.max(st.done[m.id] || 0, r.total);
  if (st.lastDay !== t){ st.streak = st.lastDay === addDays(t, -1) ? st.streak + 1 : 1; st.lastDay = t; }
  st.bestStreak = Math.max(st.bestStreak, st.streak);
  st.secs[t] = (st.secs[t] || 0) + Math.round(P.dur);
  st.history.push({ t:Date.now(), id:m.id, title:m.title, total:r.total, pron:r.pron, speed:r.speed, inton:r.inton, filler:r.filler, content:r.content, spm:r.spm });
  if (st.history.length > 300) st.history.shift();
  const nb = checkBadges(r);
  save();
  growAfter({ kind:'adventure', id:m.id, title:m.title, total:r.total, text, spm:r.spm,
    crit:{ pron:r.pron, speed:r.speed, tone:r.inton, logic:r.content }, m:{ ideal:m.ideal, role:st.role, lang:'ko', prompt:m.prompt || m.text } });
  setSaveCtx({ blob:P.blob, title:m.title, total:r.total, mid:m.id, kind:'adventure', pf:st.portfolio[st.portfolio.length - 1] });
  P.reward = { xp, coins, passed, firstClear, nb, lvUp: level() > lvBefore, evolve: stage() > stageBefore };
  openOverlay(resultHTML(), true);
}

function checkBadges(r){
  const add = id => { if (!st.badges.includes(id)){ st.badges.push(id); return id; } };
  const got = [];
  const push = id => { const x = add(id); if (x) got.push(x); };
  push('first');
  if (st.streak >= 3) push('streak3');
  if (st.streak >= 7) push('streak7');
  if (r.total >= 90) push('s90');
  if (!r.fillers.length && r.filler != null && P.m.type === 'speak') push('nofiller');
  ISLANDS.forEach(i => { if (i.missions.every(m => cleared(m.id))) push(i.id); });
  if ((st.secs[today()] || 0) >= DAILY_GOAL_SEC) push('ten');
  if (level() >= 10) push('lv10');
  return got;
}

function resultHTML(){
  const { m, result:r, reward:w, text } = P;
  const stars = starsOf(r.total);
  const head = w.passed ? (m.pass ? '보스를 물리쳤어요! 🏆' : stars === 3 ? '완벽해요! 날개 파닥파닥 🐥' : '통과! 잘했어요 🎉') : '아쉬워요, 한 번 더! 💪';
  const metric = (l, v, extra = '') => v == null ? '' : `<div class="metric"><span>${l}</span><div class="bar ${v>=75?'g':v<PASS?'r':''}"><i style="width:${v}%"></i></div><b>${v}</b></div>${extra}`;
  const transcript = r.words
    ? `<div class="target" style="font-size:18px">${r.words.map(x => `<span class="${x.ok?'good':'bad'}">${esc(x.w)}</span>`).join(' ')}</div>
       <p class="sub" style="margin-top:6px">AI가 들은 문장: “${esc(text)}”</p>`
    : `<div class="live" style="color:var(--brown)">“${esc(text)}”</div>`;
  const content = r.cc ? (st.premium
    ? `<div class="card"><h3>🧠 내용·논리 피드백 <span class="tag pro">프리미엄</span></h3>
        ${r.cc.checks.map(c => `<div class="fb"><span class="e">${c.ok?'✅':'⚠️'}</span><div><b>${c.k}</b>${c.ok ? ' — 좋아요!' : `<br>${esc(c.tip)}${c.ex?`<br><span class="sub">더 나은 표현: ${esc(c.ex)}</span>`:''}`}</div></div>`).join('')}</div>`
    : `<div class="card lockbox"><div class="blur"><h3>🧠 내용·논리 피드백</h3><div class="fb">✅ 결론 먼저 — 좋아요!</div><div class="fb">⚠️ 구체적 예시 — 실제 경험을 넣어 보세요.</div><div class="fb">⚠️ 마무리 — 각오로 끝내 보세요.</div></div>
        <div class="cover"><b>🔒 결론-근거-예시 구조 분석과 표현 제안</b><button class="btn sm" data-act="paywall">프리미엄으로 보기</button></div></div>`) : '';
  const extras = [w.lvUp && `⬆️ 레벨 업! Lv.${level()}`, w.evolve && `✨ 또박이가 「${STAGES[stage()].name}」로 성장했어요!`,
    ...w.nb.map(id => { const b = BADGES.find(b => b.id === id); return `${b.e} 배지 획득: ${b.name}`; })].filter(Boolean);
  const nextId = nextMission();
  return `<div><button class="x" data-act="close" aria-label="닫기">✕</button><div class="sub">${esc(m.group)}</div><h2>${esc(m.title)}</h2></div>
    <div class="score">${mascot(w.passed ? 'happy' : 'sad', 130)}
      <div class="ringwrap" style="width:110px;height:110px">${ring(r.total/100, 110, w.passed ? '#58CC02' : '#FF4B4B')}<b style="font-size:30px">${r.total}</b></div>
      <div class="stars" style="font-size:24px;margin-top:4px">${'⭐'.repeat(stars)}${'☆'.repeat(3-stars)}</div>
      <h2 style="margin-top:4px">${head}</h2>
      <p class="sub">+${w.xp} XP · +${w.coins} 🪙${!w.passed && !st.premium ? ' · ❤️ -1' : ''}${m.pass ? ` · 통과 기준 ${m.pass}점` : ''}</p>
      ${extras.map(e => `<p class="note" style="font-weight:800">${e}</p>`).join('')}
    </div>
    <div class="card"><h3>AI 스피치 분석</h3>
      ${metric('발음', r.pron)}${metric('속도', r.speed)}<p class="sub" style="margin:-4px 0 4px 86px">분당 ${r.spm}음절</p>
      ${metric('억양', r.inton)}${r.semitone!=null?`<p class="sub" style="margin:-4px 0 4px 86px">높낮이 폭 ±${r.semitone.toFixed(1)} 반음</p>`:''}
      ${metric('군말', r.filler)}<p class="sub" style="margin:-4px 0 4px 86px">군말 ${r.fillers.length}회</p>
      ${metric('논리', r.content)}
    </div>
    <div class="card"><h3>또박이 코칭</h3>${r.fb.map(f => `<div class="fb"><span class="e">${f.e}</span><div>${esc(f.t)}</div></div>`).join('')}</div>
    ${content}
    <div class="card"><h3>내 말하기</h3>${transcript}
      ${P.blob ? `<button class="btn ghost sm" style="margin-top:10px" data-act="play">▶ 내 녹음 듣기</button>` : ''}</div>
    ${saveBoxHTML()}
    <p class="sub" style="margin:4px 0 12px">※ 음성 인식이 “음, 어” 같은 군말을 지워서 받아쓰는 경우가 있어요. 군말 점수는 참고용이에요.</p>
    <div class="row" style="gap:10px;padding-bottom:20px">
      <button class="btn ghost" data-act="retry">다시 하기</button>
      <button class="btn green" data-act="start" data-id="${nextId}">다음 미션</button></div>`;
}

// ───────────────────────── 모달 ─────────────────────────
function modalPaywall(reason = ''){ openPlans(reason); } // 구독 안내는 별도 플랜 페이지 (plan.js)
function modalHearts(){
  openOverlay(`<button class="x" data-act="close">✕</button><div style="text-align:center">${mascot('sad',120)}
    <h2>하트를 모두 썼어요</h2><p class="sub" style="margin:8px 0 14px">하트는 매일 5개로 충전돼요. 모이 코인으로 바로 충전할 수도 있어요.</p></div>
    <button class="btn" data-act="buy" data-id="heart">🪙 30으로 하트 1개 충전</button>
    <button class="btn ghost" style="margin-top:12px" data-act="paywall">프리미엄 — 하트 무제한</button>`);
}
function modalIsland(i){
  const isl = ISLANDS[i];
  if (!islandOpen(i)) return toast(`${ISLANDS[i-1].name}의 미션을 모두 통과하면 열려요!`);
  openOverlay(`<button class="x" data-act="close">✕</button><div class="row"><span style="font-size:40px">${isl.icon}</span>
    <div><h2>${isl.name}</h2><p class="sub">${isl.skill} · ${isl.desc}</p></div></div>
    ${isl.boss ? `<p class="note">최종 보스 「면접관 또박이」! ${isl.missions[0].pass}점 이상이어야 이겨요. 격파 시 🪙50 보너스.</p>` : ''}
    ${isl.missions.map(missionRow).join('')}`);
}

// ───────────────────────── 대결 아레나 ─────────────────────────
const WAGERS = ['☕ 커피','🍗 치킨','🍦 아이스크림','🧋 버블티','🧹 청소 당번','🎤 노래 한 곡'];
const BETS = [0, 10, 30, 50, 100];
const BF = { p2:'', wager:WAGERS[0], custom:'', rounds:1, bet:10 };
let B = null, PENDING_CH = null;

const battlePool = () => [...ISLANDS.slice(0, 3).flatMap(i => i.missions), ...COURSES.filter(c => c.free).flatMap(c => c.missions)]
  .filter(m => m.type === 'read').map(m => m.id);
const pickMissions = n => battlePool().sort(() => Math.random() - .5).slice(0, n);
const wagerText = () => BF.wager === 'custom' ? (BF.custom.trim() || '소원 들어주기') : BF.wager;
const resKey = r => r === 'win' ? 'w' : r === 'lose' ? 'l' : 'd';

function b64e(o){ let s = ''; new TextEncoder().encode(JSON.stringify(o)).forEach(x => s += String.fromCharCode(x)); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function b64d(s){ s = s.replace(/-/g,'+').replace(/_/g,'/'); while (s.length % 4) s += '='; return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)))); }

function viewBattle(){
  const b = st.battles;
  const sent = Object.values(st.challenges).sort((x, y) => y.t - x.t).slice(0, 8);
  const label = { open:'⏳ 기다리는 중', won:'🏆 승리', lost:'😢 패배', draw:'🤝 무승부' };
  const pills = (key, list, fmt) => list.map(v => `<button class="pill ${BF[key] === v ? 'on' : ''}" data-act="bf" data-k="${key}" data-v="${v}">${fmt ? fmt(v) : esc(v)}</button>`).join('');
  return `<section class="arena">
      <div class="vsrow">${mascot('happy', 96)}<span class="vs">VS</span>${mascot('idle', 96, { pal:PAL_PINK, flip:true, equip:{} })}</div>
      <h2>또박 아레나</h2><p class="sub" style="color:#5b3d1a">같은 문장, 누가 더 또박또박 읽을까? · 전적 ${b.w}승 ${b.l}패 ${b.d}무</p></section>
    <div class="card"><h3>🎯 내기 정하기</h3>
      <div class="pills">${pills('wager', [...WAGERS, 'custom'], v => v === 'custom' ? '✏️ 직접 입력' : esc(v))}</div>
      ${BF.wager === 'custom' ? `<input class="inp" data-bf="custom" maxlength="20" placeholder="예) 진 사람이 점심 사기" value="${esc(BF.custom)}">` : ''}
      <div class="lbl">모이 코인도 걸까요? (보유 🪙 ${st.coins})</div>
      <div class="pills">${pills('bet', BETS, v => v ? `🪙 ${v}` : '안 걸기')}</div></div>
    <div class="card"><h3>🤝 한 폰으로 대결</h3><p class="sub">친구와 같이 있을 때! 폰을 번갈아 넘기며 같은 문장을 읽어요.</p>
      <div class="lbl">상대 이름</div><input class="inp" data-bf="p2" maxlength="10" placeholder="친구 이름" value="${esc(BF.p2)}">
      <div class="lbl">판 수</div><div class="pills">${pills('rounds', [1, 3], v => v === 1 ? '⚡ 단판 승부' : '🔥 3판 합산')}</div>
      <button class="btn green" style="margin-top:14px" data-act="blocal">⚔️ 대결 시작</button></div>
    <div class="card"><h3>💌 도전장 보내기</h3><p class="sub">멀리 있는 친구에게! 내가 먼저 녹음해 점수를 남기고, 도전장 링크를 카톡으로 보내요. 친구가 도전하면 결과 링크가 돌아와요.</p>
      <button class="btn" style="margin-top:12px" data-act="bsend">💌 내 점수 먼저 남기기</button></div>
    ${sent.length ? `<div class="card"><h3>보낸 도전장</h3>${sent.map(c => `<div class="lg"><span class="nm">${esc(ALL[c.m]?.title || '')} · 내 점수 ${c.s}<br>
      <span class="sub">${esc(c.w)}${c.b ? ` · 🪙${c.b}` : ''}${c.opp ? ` · vs ${esc(c.opp)} ${c.os}점` : ''}</span></span><span class="tag">${label[c.status]}</span></div>`).join('')}</div>` : ''}
    ${st.battleLog.length ? `<div class="card"><h3>최근 대결</h3>${st.battleLog.slice(0, 6).map(l => `<div class="lg"><span class="nm">vs ${esc(l.vs)} <span class="sub">${l.me} : ${l.op} · ${esc(l.wager)}</span></span><span class="tag ${l.res === 'win' ? 'ok' : ''}">${l.res === 'win' ? '승' : l.res === 'lose' ? '패' : '무'}</span></div>`).join('')}</div>` : ''}
    <p class="note">내기는 친구끼리 재미로 하는 약속이에요. 모이 코인은 앱 안에서만 쓰는 포인트이며 현금으로 바꿀 수 없어요. 대결은 하트와 AI 분석 횟수를 쓰지 않아요.</p>`;
}

function startLocal(){
  const p2 = BF.p2.trim();
  if (!p2) return toast('상대 이름을 입력해 주세요!');
  if (BF.bet > st.coins) return toast('걸 코인이 부족해요.');
  B = { kind:'local', p:[st.name, p2], wager:wagerText(), bet:BF.bet, rounds:BF.rounds, missions:pickMissions(BF.rounds), scores:[[], []], round:0, turn:0 };
  turnIntro();
}
function startSend(){
  if (BF.bet > st.coins) return toast('걸 코인이 부족해요.');
  B = { kind:'send', wager:wagerText(), bet:BF.bet, missions:pickMissions(1) };
  turnIntro();
}
function turnIntro(){
  cleanupRec(); P = null;
  const m = ALL[B.missions[B.kind === 'local' ? B.round : 0]];
  const who = B.kind === 'local' ? B.p[B.turn] : st.name;
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button>
    <div style="text-align:center;padding:16px 0">
      ${B.kind === 'local' ? `<div class="sub">라운드 ${B.round + 1} / ${B.rounds}</div>` : ''}
      ${mascot('happy', 130, B.kind === 'local' && B.turn === 1 ? { pal:PAL_PINK, equip:{} } : {})}
      <div class="big-turn">${esc(who)}의 차례!</div>
      ${B.kind === 'local' ? `<p class="sub">📱 폰을 <b>${esc(who)}</b>에게 넘겨 주세요</p>` : ''}
      ${B.kind === 'recv' ? `<p class="note">${esc(B.ch.from)}님 점수 <b>${B.ch.s}점</b>을 넘으면 이겨요!</p>` : ''}
      <div class="card"><b>📄 ${esc(m.title)}</b><p class="sub">내기: ${esc(B.wager)}${B.bet ? ` · 🪙 ${B.bet}` : ''}</p></div>
      <button class="btn green" data-act="bgo">🎙️ 준비 완료!</button></div>`, true);
}
function battleGo(){
  const id = B.missions[B.kind === 'local' ? B.round : 0];
  P = { m:ALL[id], phase:'ready', battle:true };
  openOverlay(practiceHTML(), true);
}
function logBattle(res, vs, me, op, wager){
  st.battles[resKey(res)]++;
  st.battleLog.unshift({ t:Date.now(), vs, me, op, res, wager });
  st.battleLog = st.battleLog.slice(0, 50);
}

function battleTurnDone(r){
  const m = P.m;
  const mini = `<div class="stats" style="margin:10px 0"><div class="stat"><b>${r.pron ?? '-'}</b><span>발음</span></div>
    <div class="stat"><b>${r.speed}</b><span>속도</span></div><div class="stat"><b>${r.inton ?? '-'}</b><span>억양</span></div></div>`;
  if (B.kind === 'local'){
    const who = B.p[B.turn];
    B.scores[B.turn][B.round] = r.total;
    const last = B.turn === 1 && B.round === B.rounds - 1;
    let next;
    if (B.turn === 0){ B.turn = 1; next = `${esc(B.p[1])} 차례로 →`; }
    else { B.turn = 0; B.round++; next = last ? '🏆 결과 보기' : '다음 라운드 →'; }
    openOverlay(`<div style="text-align:center;padding-top:24px"><div class="sub">${esc(who)}의 점수</div>
      <div class="ringwrap" style="width:120px;height:120px;margin:10px auto">${ring(r.total / 100, 120)}<b style="font-size:34px">${r.total}</b></div>
      ${mini}<button class="btn green" style="margin-top:14px" data-act="${last ? 'bend' : 'bnext'}">${next}</button></div>`, true);
    return;
  }
  if (B.kind === 'send'){
    st.coins -= B.bet;
    const ch = { id:Math.random().toString(36).slice(2, 10), from:st.name, m:m.id, s:r.total, b:B.bet, w:B.wager, t:Date.now() };
    st.challenges[ch.id] = { ...ch, status:'open' };
    save(); B = null;
    const link = `${location.origin}${location.pathname}?c=${b64e(ch)}`;
    shareSheet('💌 도전장 완성!', `내 점수 ${r.total}점! 링크를 친구에게 보내세요.${ch.b ? ` 건 코인 🪙${ch.b}은 결과가 나올 때까지 맡아 둘게요.` : ''}`,
      link, `${st.name}님의 또박 도전장! 「${m.title}」 ${r.total}점을 넘을 수 있을까? 내기: ${ch.w}`);
    return;
  }
  // recv: 받은 도전장에 도전
  const ch = B.ch, res = r.total > ch.s ? 'win' : r.total < ch.s ? 'lose' : 'draw';
  if (ch.b){ if (res === 'win') st.coins += ch.b; else if (res === 'lose') st.coins = Math.max(0, st.coins - ch.b); }
  logBattle(res, ch.from, r.total, ch.s, ch.w);
  st.recvDone = [...(st.recvDone || []), ch.id];
  save(); B = null;
  const back = `${location.origin}${location.pathname}?r=${b64e({ id:ch.id, by:st.name, s:r.total })}`;
  battleResult({ res, me:st.name, op:ch.from, ms:r.total, os:ch.s, wager:ch.w, bet:ch.b, back });
}

function battleEnd(){
  const tot = B.scores.map(a => a.reduce((x, y) => x + y, 0));
  const res = tot[0] > tot[1] ? 'win' : tot[0] < tot[1] ? 'lose' : 'draw';
  if (B.bet){ if (res === 'win') st.coins += B.bet; else if (res === 'lose') st.coins = Math.max(0, st.coins - B.bet); }
  logBattle(res, B.p[1], tot[0], tot[1], B.wager);
  save();
  const table = B.rounds > 1 ? `<table class="tbl"><tr><th></th>${B.scores[0].map((_, i) => `<th>${i + 1}R</th>`).join('')}<th>합계</th></tr>
    ${B.p.map((n, j) => `<tr><td>${esc(n)}</td>${B.scores[j].map(s => `<td>${s}</td>`).join('')}<td><b>${tot[j]}</b></td></tr>`).join('')}</table>` : '';
  battleResult({ res, me:B.p[0], op:B.p[1], ms:tot[0], os:tot[1], wager:B.wager, bet:B.bet, table, local:true });
}

function battleResult(o){
  cleanupRec(); P = null;
  const winner = o.res === 'win' ? o.me : o.res === 'lose' ? o.op : null;
  const loser = o.res === 'win' ? o.op : o.res === 'lose' ? o.me : null;
  const coin = o.bet ? `<p class="sub">내 코인 ${o.res === 'win' ? `+${o.bet}` : o.res === 'lose' ? `-${o.bet}` : '그대로'} 🪙</p>` : '';
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button>
    <div style="text-align:center;padding-top:8px">
      <div class="confetti">${winner ? '🎉✨🎊' : '🤝'}</div>
      <h2>${winner ? `${esc(winner)} 승리! 🏆` : '무승부!'}</h2>
      <div class="vsrow">${mascot(o.res === 'lose' ? 'sad' : 'happy', 104)}<span class="vs" style="font-size:26px">${o.ms}:${o.os}</span>${mascot(o.res === 'win' ? 'sad' : 'happy', 104, { pal:PAL_PINK, flip:true, equip:{} })}</div>
      <div class="row sp" style="font-weight:900;padding:0 28px"><span>${esc(o.me)}</span><span>${esc(o.op)}</span></div>
      ${o.table || ''}
      <div class="card" style="font-size:19px;font-weight:900">${loser ? `📢 ${esc(loser)}님이 ${esc(o.wager)}!` : `내기는 다음 판으로! (${esc(o.wager)})`}${coin}</div>
      ${o.back ? `<p class="sub" style="margin-bottom:8px">결과를 ${esc(o.op)}님에게 알려 주세요!</p>
        <button class="btn" data-act="share" data-link="${esc(o.back)}" data-text="${esc(`또박 대결 결과! ${o.me} ${o.ms}점 vs ${o.op} ${o.os}점`)}">📨 결과 보내기</button>` : ''}
      ${o.local ? `<button class="btn green" style="margin-top:12px" data-act="brematch">🔁 리매치</button>` : ''}
      <button class="btn ghost" style="margin-top:12px" data-act="close">닫기</button></div>`, true);
}

function shareSheet(title, desc, link, text){
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button>
    <div style="text-align:center">${mascot('happy', 110)}<h2>${title}</h2><p class="sub">${esc(desc)}</p></div>
    <div class="linkbox">${esc(link)}</div>
    <button class="btn green" data-act="share" data-link="${esc(link)}" data-text="${esc(text)}">📤 친구에게 보내기</button>
    ${/^(localhost|127\.)/.test(location.hostname) ? '<p class="note">지금은 내 컴퓨터(localhost)에서 실행 중이라 친구가 링크를 열 수 없어요. 앱을 인터넷에 배포하면 바로 동작해요.</p>' : ''}`, true);
}
async function shareLink(link, text){
  if (navigator.share){ try { await navigator.share({ title:'또박 TTOBAK', text, url:link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${link}`); toast('링크를 복사했어요! 카톡에 붙여넣어 보내세요.'); }
  catch { prompt('아래 링크를 복사해 보내 주세요', link); }
}

function receiveChallenge(raw){
  const ch = { id:String(raw.id || '').slice(0, 12), from:String(raw.from || '친구').slice(0, 12), m:raw.m, s:clamp(Math.round(+raw.s || 0), 0, 100),
    b:clamp(Math.round(+raw.b || 0), 0, 100), w:String(raw.w || '소원 들어주기').slice(0, 24) };
  if (!ch.id || !ALL[ch.m]) return toast('도전장 링크가 올바르지 않아요.');
  if (st.challenges[ch.id]) return toast('내가 보낸 도전장이에요! 친구에게 보내 주세요.');
  if ((st.recvDone || []).includes(ch.id)) return toast('이미 도전한 도전장이에요.');
  PENDING_CH = ch;
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center;padding-top:12px">
    <div style="font-size:48px">💌</div><h2>${esc(ch.from)}님의 도전장!</h2>
    <div class="vsrow">${mascot('happy', 100, { pal:PAL_PINK, equip:{} })}<span class="vs">VS</span>${mascot('idle', 100, { flip:true })}</div>
    <div class="card">미션 「<b>${esc(ALL[ch.m].title)}</b>」<p style="font-size:30px;font-weight:900">${ch.s}점</p>
      <p class="sub">내기: ${esc(ch.w)}${ch.b ? ` · 🪙 ${ch.b} (이기면 받고, 지면 내요)` : ''}</p></div>
    <button class="btn green" data-act="baccept">⚔️ 도전 받기</button></div>`, true);
}
function receiveResult(raw){
  const c = st.challenges[raw.id];
  if (!c) return toast('내가 보낸 도전장의 결과가 아니에요.');
  if (c.status !== 'open') return toast('이미 정산된 대결이에요.');
  const os = clamp(Math.round(+raw.s || 0), 0, 100), res = c.s > os ? 'win' : c.s < os ? 'lose' : 'draw';
  c.status = res === 'win' ? 'won' : res === 'lose' ? 'lost' : 'draw'; c.opp = String(raw.by || '친구').slice(0, 12); c.os = os;
  if (c.b){ if (res === 'win') st.coins += c.b * 2; else if (res === 'draw') st.coins += c.b; }
  logBattle(res, c.opp, c.s, os, c.w);
  save(); render();
  battleResult({ res, me:st.name, op:c.opp, ms:c.s, os, wager:c.w, bet:c.b });
}

// ───────────────────────── 결제 (토스페이먼츠 결제위젯) ─────────────────────────
// 가격은 서버(server.py)가 최종 결정합니다. 여기 값은 화면 표시용입니다.
const PRODUCTS = {
  premium_1m:{ name:'또박 프리미엄 1개월', price:9900, e:'✨' },
  coin_100:{ name:'모이 코인 100개', price:1000, coins:100, e:'🪙' },
  coin_350:{ name:'모이 코인 350개', price:3000, coins:350, e:'💰' },
  coin_650:{ name:'모이 코인 650개', price:5000, coins:650, e:'🏦' },
  coach_c1:{ name:'전문가 1:1 코칭 · 김○○ 코치', price:20000, coach:'c1', e:'📺' },
  coach_c2:{ name:'전문가 1:1 코칭 · 이○○ 코치', price:25000, coach:'c2', e:'💼' },
  coach_c3:{ name:'전문가 1:1 코칭 · 박○○ 코치', price:30000, coach:'c3', e:'✈️' },
};
let PAY = null;

async function api(path, body){
  let res;
  try { res = await fetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }); }
  catch { throw Object.assign(new Error('결제 서버에 연결할 수 없어요.'), { code:'NO_SERVER' }); }
  const j = await res.json().catch(() => null);
  if (!j) throw Object.assign(new Error('결제 서버가 꺼져 있어요. server.py로 앱을 실행해 주세요.'), { code:'NO_SERVER' });
  if (!res.ok) throw Object.assign(new Error(j.message || '결제 처리 중 오류가 났어요.'), { code:j.code });
  return j;
}
function loadToss(){
  if (window.TossPayments) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://js.tosspayments.com/v2/standard';
    s.onload = res; s.onerror = () => rej(new Error('토스페이먼츠 결제 모듈을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'));
    document.head.appendChild(s);
  });
}

async function checkout(pid){
  const p = PRODUCTS[pid]; if (!p) return;
  if (pid === 'premium_1m' && adminOn()) return adminPremium(); // 관리자 모드: 결제 없이 프리미엄
  if (ENT.offline) return toast('실제 결제는 온라인(서버) 버전에서 할 수 있어요. 관리자 모드를 켜면 결제 없이 프리미엄을 볼 수 있어요.');
  cleanupRec(); P = null; PAY = null;
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><h2>결제하기</h2>
    <div class="card row"><span style="font-size:34px">${p.e}</span><div class="grow"><b>${esc(p.name)}</b>
      ${pid === 'premium_1m' ? '<p class="sub">무제한 분석 · 논리 피드백 · 전체 코스 · 성장 리포트 (30일)</p>' : ''}</div><b>${p.price.toLocaleString()}원</b></div>
    <div class="paylogos"><span class="pl toss">toss pay</span><span class="pl naver">N pay</span><span class="pl kakao">kakao pay</span><span class="pl card">💳 카드</span></div>
    <p class="sub">아래에서 결제 수단을 고르고 결제하기를 누르면 토스·네이버·카카오 또는 카드사 결제 화면으로 넘어가요.</p>
    <div id="pm"><p class="sub" style="padding:24px;text-align:center">결제 수단을 불러오는 중…</p></div><div id="agree"></div>
    <button class="btn green" id="paybtn" data-act="pay" disabled>${p.price.toLocaleString()}원 결제하기</button>
    <p class="note" id="paynote">결제는 토스페이먼츠를 통해 안전하게 처리돼요.</p>`, true);
  try {
    const o = await api('/api/orders', { productId:pid, ck:st.customerKey });
    await loadToss();
    if (!$('#pm')) return; // 그사이 창을 닫음
    const widgets = TossPayments(o.clientKey).widgets({ customerKey:st.customerKey });
    await widgets.setAmount({ currency:'KRW', value:o.amount });
    $('#pm').innerHTML = '';
    await Promise.all([
      widgets.renderPaymentMethods({ selector:'#pm', variantKey:'DEFAULT' }),
      widgets.renderAgreement({ selector:'#agree', variantKey:'AGREEMENT' }),
    ]);
    PAY = { widgets, o };
    const b = $('#paybtn'); if (b) b.disabled = false;
    if (o.testMode) $('#paynote').textContent = '🧪 테스트 모드예요. 결제 화면까지 그대로 진행되지만 실제로 돈이 빠져나가지 않아요.';
  } catch (e) {
    const pm = $('#pm'); if (pm) pm.innerHTML = `<div class="note">⚠️ ${esc(e.message)}</div>`;
  }
}
async function doPay(){
  if (!PAY) return;
  const { widgets, o } = PAY, base = location.origin + location.pathname;
  try {
    await widgets.requestPayment({ orderId:o.orderId, orderName:o.orderName, successUrl:base + '?pay=success', failUrl:base + '?pay=fail', customerName:st.name });
  } catch (e) { toast(e.message || '결제를 진행하지 못했어요.'); }
}
async function confirmPayment(q){
  openOverlay(`<div style="text-align:center;padding:60px 0">${mascot('idle', 120)}<h2>결제 확인 중…</h2><p class="sub">잠시만 기다려 주세요</p></div>`, true);
  try {
    const r = await api('/api/confirm', { paymentKey:q.get('paymentKey'), orderId:q.get('orderId'), amount:Number(q.get('amount')) });
    applyPurchase(r);
  } catch (e) { payFail(e.code, e.message); }
}
async function applyPurchase(r){
  await refreshMe(false); // 구독 기간은 서버가 결제 승인 후 부여 → 서버 상태를 다시 받음
  const p = PRODUCTS[r.productId];
  if (!p) return payFail('UNKNOWN_PRODUCT', '알 수 없는 상품이에요.');
  if (!st.paidOrders.includes(r.orderId)){
    st.paidOrders.push(r.orderId);
    if (p.coins) st.coins += p.coins;
    if (p.coach){
      const c = COACHES.find(c => c.id === p.coach), last = st.history[st.history.length - 1];
      st.requests.unshift({ coach:c.name, title:last ? last.title : '최근 연습', total:last ? last.total : 0, status:'결제 완료 · 코치 배정 중', t:Date.now() });
    }
    st.payments.unshift({ orderId:r.orderId, name:p.name, amount:r.amount, method:r.method, receiptUrl:r.receiptUrl, test:r.testMode, t:Date.now() });
    save();
  }
  render();
  const receipt = r.receiptUrl && /^https:\/\//.test(r.receiptUrl) ? `<a class="btn ghost sm" style="margin-top:8px" href="${esc(r.receiptUrl)}" target="_blank" rel="noopener">🧾 영수증 보기</a>` : '';
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center;padding-top:16px">${mascot('happy', 140)}
    <h2>결제 완료! 고마워요 💛</h2>
    <div class="card"><b>${esc(p.name)}</b><p class="sub">${Number(r.amount).toLocaleString()}원 · ${esc(r.method || '')}${r.testMode ? ' · 테스트 결제' : ''}</p>
      ${p.coins ? `<p style="font-weight:900">🪙 +${p.coins} 코인</p>` : ''}
      ${r.productId === 'premium_1m' ? `<p style="font-weight:900">✨ 프리미엄 ${fmtDate(ENT.premiumUntil)}까지</p>` : ''}
      ${p.coach ? '<p>코치가 배정되면 알려 드릴게요.</p>' : ''}${receipt}</div>
    <button class="btn green" data-act="close">확인</button></div>`, true);
}
function payFail(code, msg){
  const cancel = code === 'PAY_PROCESS_CANCELED' || code === 'USER_CANCEL';
  openOverlay(`<button class="x" data-act="close" aria-label="닫기">✕</button><div style="text-align:center;padding-top:20px">${mascot('sad', 120)}
    <h2>${cancel ? '결제를 취소했어요' : '결제에 실패했어요'}</h2><p class="sub" style="margin:8px 0">${esc(msg || '')}</p>
    ${code && !cancel ? `<p class="sub">오류 코드: ${esc(code)}</p>` : ''}<button class="btn" data-act="close">닫기</button></div>`);
}

async function handleUrl(){
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].length) return;
  history.replaceState(null, '', location.pathname);
  if (q.get('pay') === 'success') return confirmPayment(q);
  if (q.get('pay') === 'fail') return payFail(q.get('code'), q.get('message'));
  try {
    if (q.get('c')) return receiveChallenge(b64d(q.get('c')));
    if (q.get('r')) return receiveResult(b64d(q.get('r')));
  } catch { toast('링크가 올바르지 않아요.'); }
}

// ───────────────────────── 이벤트 ─────────────────────────
let audioEl = null;
function playBlob(blob){ if (audioEl) audioEl.pause(); audioEl = new Audio(URL.createObjectURL(blob)); audioEl.play().catch(() => toast('재생할 수 없어요.')); }

const ACT = {
  tab: d => { st.tab = d.v; save(); render(); scrollTo(0,0); },
  seg: d => { st.seg = d.v; save(); render(); },
  start: d => { cleanupRec(); P = null; startPractice(d.id); },
  island: d => modalIsland(+d.i),
  course: d => { st.course = d.id; st.tab = 'course'; save(); render(); },
  close: () => closeOverlay(),
  rec: () => toggleRec(),
  retry: () => {
    if (P && P.rerender){ cleanupRec(); P.phase = 'ready'; return P.rerender(); }
    const id = P && P.m.id, bt = P && P.battle; cleanupRec(); P = null; if (bt && B) return battleGo(); if (id) startPractice(id);
  },
  typedgo: () => { const v = ($('#typed').value || '').trim(); if (!v) return toast('내용을 입력해 주세요.'); finish(v); },
  play: () => P && P.blob && playBlob(P.blob),
  paywall: () => { cleanupRec(); P = null; modalPaywall(); },
  checkout: d => checkout(d.id),
  // 한 번 누르면 정보/힌트, 빠르게 두 번 누르면 잠긴 모습도 미리보기 (발표용)
  form: d => {
    if (formTap.t && formTap.id === d.id){ clearTimeout(formTap.t); formTap.t = null; return showForm(d.id, true); }
    clearTimeout(formTap.t); formTap.id = d.id;
    formTap.t = setTimeout(() => { formTap.t = null; showForm(d.id); }, 280);
  },
  setform: d => { st.form = d.id; save(); closeOverlay(); toast(`${formOf(d.id).name}와(과) 함께해요! 💛`); },
  dexgo: () => { st.tab = 'me'; st.seg = 'dex'; save(); if (!$('#overlay').hidden) closeOverlay(); else render(); scrollTo(0, 0); },
  pay: () => doPay(),
  poke: () => {
    chirp();
    const svg = document.querySelector('.mbtn .mascot');
    if (svg){ svg.classList.remove('jump'); void svg.getBBox(); svg.classList.add('jump'); setTimeout(() => svg.classList.remove('jump'), 520); }
    const b = $('#mbub'); if (b) b.textContent = POKE_LINES[Math.floor(Math.random() * POKE_LINES.length)];
  },
  bf: d => { BF[d.k] = (d.k === 'rounds' || d.k === 'bet') ? +d.v : d.v; render(); },
  blocal: () => startLocal(),
  bsend: () => startSend(),
  bgo: () => battleGo(),
  bnext: () => turnIntro(),
  bend: () => battleEnd(),
  brematch: () => startLocal(),
  baccept: () => { if (!PENDING_CH) return; B = { kind:'recv', ch:PENDING_CH, wager:PENDING_CH.w, bet:PENDING_CH.b, missions:[PENDING_CH.m] }; PENDING_CH = null; turnIntro(); },
  share: d => shareLink(d.link, d.text),
  delrecs: async () => { if (!confirm('저장된 녹음을 모두 삭제할까요? 되돌릴 수 없어요.')) return; await recClear().catch(() => {}); toast('녹음을 모두 삭제했어요.'); render(); },
  delrec: async d => { await recDel(+d.id).catch(() => {}); fillRecCompare(); },
  playrec: async d => { const r = ((await recAll()) || []).find(x => x.id === +d.id); if (r) playBlob(r.blob); },
  reset: () => { if (!confirm('모든 기록을 초기화할까요? 되돌릴 수 없어요.')) return; st = structuredClone(DEF); save(); render(); },
  rename: () => { const n = prompt('닉네임을 입력해 주세요 (최대 12자)', st.name); if (n && n.trim()){ st.name = n.trim().slice(0, 12); save(); render(); } },
  buy: d => {
    const it = SHOP.find(x => x.id === d.id);
    if (it.ad) return; // 광고 보상 아이템은 서버가 지급
    if (it.unlock && !isUnlocked(it.unlock)) return toast(`🔒 ${UNLOCK_HOW[it.unlock]}하면 받을 수 있어요.`);
    if (st.owned.includes(it.id)) return;
    if (st.coins < it.price) return toast('모이 코인이 부족해요. 미션을 깨서 모아 보세요!');
    if (it.id === 'heart'){ if (st.hearts >= 5) return toast('하트가 이미 가득해요.'); st.coins -= it.price; st.hearts++; save(); toast('❤️ 하트를 충전했어요!'); if (!$('#overlay').hidden) closeOverlay(); else render(); return; }
    st.coins -= it.price; st.owned.push(it.id); st.equip[it.slot] = it.id; save(); render(); toast(`${it.name}을(를) 착용했어요!`);
  },
  equip: d => { const it = SHOP.find(x => x.id === d.id); st.equip[it.slot] = st.equip[it.slot] === it.id ? null : it.id; save(); render(); },
  coach: d => {
    const last = st.history[st.history.length - 1];
    if (!last) return toast('먼저 연습을 한 번 해 주세요. 그 녹음을 코치에게 보내요.');
    checkout('coach_' + d.id);
  },
  invite: async () => {
    const msg = '나랑 또박(TTOBAK)에서 하루 10분 말하기 연습하자! 🐥 오늘도 또박또박, 내일은 더 자신 있게.';
    try { await navigator.clipboard.writeText(msg); toast('초대 메시지를 복사했어요!'); } catch { prompt('아래 메시지를 복사해 친구에게 보내 주세요', msg); }
  },
};

if (typeof PRO_ACT !== 'undefined') Object.assign(ACT, PRO_ACT); // 직업별 트랙·면접·역할극 동작 (pro.js)
if (typeof GROW_ACT !== 'undefined') Object.assign(ACT, GROW_ACT); // 추천·목표·미션·포트폴리오·챌린지 (grow.js)
if (typeof PLAN_ACT !== 'undefined') Object.assign(ACT, PLAN_ACT); // 플랜·광고 보상·이용권 (plan.js)

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) { if (e.target.id === 'overlay' && P?.phase !== 'rec') closeOverlay(); return; }
  const f = ACT[el.dataset.act]; if (f) f(el.dataset);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#overlay').hidden && P?.phase !== 'rec') closeOverlay(); });

document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.bf; if (k) BF[k] = e.target.value; });

// 앱을 새로 열 때마다 로그인 화면부터 (같은 탭에서 새로고침·결제 후 돌아올 때는 유지). 연습 기록은 그대로 남는다.
try { if (!sessionStorage.getItem('ttobak.session')) st.login = null; } catch {}
render();
refreshMe(); // 구독·횟수·이용권 상태를 서버에서 받아 옴
handleUrl();
window.TT = { analyze, ALL, get st(){ return st; } }; // 디버그용
