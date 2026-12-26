/**
 * main.js — 허브(index.html) 화면: 슬라이드(농장 · 홈 · 게임 카드) · 카드 안의 지난 퍼즐 · 자유 연습 · 통계.
 *
 * 허브는 게임의 저장 형식을 모른다. 게임 목록은 games.json(슬러그 · 폴더)이고, 카드 정보 · 오늘 상태 · 달력 ·
 * 통계 · 공유 문구는 전부 각 게임의 src/hubApi.js에서 받는다 (모양은 hubApi.js 맨 위 주석).
 * 홈 카드(home.js)와 농장(DailyFarmingGame)은 일반 스크립트라 먼저 실행되고, 여기서 build(ctx)로 만든다.
 */
import { dateStrKST, shiftDateStr, msUntilNextReset, formatCountdown } from './common/dateUtil.js';
import { saveDarkMode } from './common/hub.js';

// ── 날짜 — 게임들과 같은 파일(common/dateUtil.js): 데일리 경계 = KST 06:00 ──
const todayStr = () => dateStrKST();
const shiftDate = shiftDateStr;
const untilNextReset = () => formatCountdown(msUntilNextReset());

function readJSON(key) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

// ── 게임 목록 — games.json 순서대로, 각 게임의 hubApi.js를 불러 카드 정보를 만든다 ──
// 불러오지 못한 게임(배포 직후 캐시가 엇갈렸거나 네트워크 문제)은 이번엔 빼고 그린다 — 허브 전체가 멈추지 않게
const apiCache = new Map();
const loadApi = (game) => {
  // 실패는 기억하지 않고 다음에 다시 시도
  if (!apiCache.has(game.slug)) {
    apiCache.set(game.slug, import(`./${game.dir}/src/hubApi.js`).catch((err) => { apiCache.delete(game.slug); throw err; }));
  }
  return apiCache.get(game.slug);
};

/**
 * 허브 안에서 쓰는 게임 모양 (home.js · 농장도 이걸 받는다)
 * - modes: [[id, 이름]] — 지난 퍼즐 · 통계 모드 탭 / statsKey(mode): 통계 저장 키 (홈의 전체 기록 · 농장 NP)
 * - dailies: [{ mode, open, name, desc, status(date) → [글, 'new'|'playing'|'solved'|'failed'] }]
 * - free: [[mode, 이름, 설명]] | null (null이면 freeOpen 버튼으로 게임 랜딩) / records(mode) → (date) => 달력 칸
 */
function toGame({ slug, dir }, api) {
  const { meta } = api;
  const modeName = Object.fromEntries(meta.modes);
  return {
    slug, dir,
    title: meta.title, icon: meta.icon, firstDate: meta.firstDate, modes: meta.modes,
    statsKey: api.statsKey,
    records: api.calendar,
    free: meta.free ? meta.free.map(({ mode, desc }) => [mode, modeName[mode], desc]) : null,
    freeOpen: meta.freeOpen,
    dailies: meta.dailies.map(({ mode, open, desc }) => ({
      mode, open, desc, name: modeName[mode],
      status: (date) => { const s = api.status(date, mode); return [s.text, s.kind]; },
    })),
  };
}

const GAMES = await (async () => {
  const list = await (await fetch('games.json', { cache: 'no-cache' })).json();
  const loaded = await Promise.allSettled(list.map(loadApi));
  return list.flatMap((g, i) => {
    const r = loaded[i];
    if (r.status === 'fulfilled' && r.value.meta) return [toGame(g, r.value)];
    console.error(`${g.dir}/src/hubApi.js를 불러오지 못해 이번엔 뺌`, r.reason ?? 'meta 없음');
    return [];
  });
})();

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방식으로 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

// ── 공통 조각 ──
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const link = (href, cls, text) => { const a = el('a', cls, text); a.href = href; return a; };
const button = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
const openUrl = (game, id) => `${game.dir}/?open=${id}`;
// tone: 'ok'(초록) · 'info'(회색) · 'error'(빨강)
function flash(noteEl, text, tone = 'ok') {
  noteEl.textContent = text;
  noteEl.dataset.tone = tone;
  clearTimeout(noteEl._t);
  noteEl._t = setTimeout(() => { noteEl.textContent = ''; }, 2600);
}

// 모드 탭 (지난 퍼즐 · 통계 공용)
function modeTabs(game, onPick) {
  const wrap = el('div', 'mode-tabs');
  const btns = game.modes.map(([id, label]) => {
    const b = button('mode-tab', label);
    b.addEventListener('click', () => onPick(id));
    wrap.append(b);
    return b;
  });
  return { wrap, set: (mode) => btns.forEach((b, j) => b.classList.toggle('active', game.modes[j][0] === mode)) };
}

// 월 달력 (지난 퍼즐 · 통계 공용) — 게임 달력과 같은 규칙: 첫 달 이전·이번 달 이후로는 못 넘어감
const CAL_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
function monthCalendar(game, { pick = false, onPick = null } = {}) {
  let offset = 0;
  const nav = el('div', 'daily-cal-nav');
  const prev = button('daily-cal-arrow', '‹');
  const title = el('h3', 'daily-cal-title');
  const next = button('daily-cal-arrow', '›');
  prev.setAttribute('aria-label', '이전 달');
  next.setAttribute('aria-label', '다음 달');
  nav.append(prev, title, next);
  const grid = el('div', 'archive-cal');
  let last = null;
  prev.addEventListener('click', () => { offset -= 1; draw(last); });
  next.addEventListener('click', () => { if (offset < 0) { offset += 1; draw(last); } });

  function ym() {
    const [ty, tm] = todayStr().split('-').map(Number);
    const first = new Date(Date.UTC(ty, tm - 1 + offset, 1));
    return { y: first.getUTCFullYear(), m: first.getUTCMonth() + 1, dow: first.getUTCDay() };
  }
  function draw(opts) {
    last = opts;
    const { mode, selected = null } = opts;
    const today = todayStr();
    const maxDate = shiftDate(today, -1);
    const record = game.records(mode);
    const { y, m, dow } = ym();
    const mm = String(m).padStart(2, '0');
    title.textContent = `${y}년 ${m}월`;
    next.disabled = offset >= 0;
    prev.disabled = `${y}-${mm}` <= game.firstDate.slice(0, 7);

    grid.textContent = '';
    const head = el('div', 'cal-grid cal-head');
    CAL_WEEKDAYS.forEach((w) => head.append(el('span', 'cal-dow', w)));
    const cells = el('div', 'cal-grid');
    for (let k = 0; k < dow; k++) cells.append(el('span', 'cal-cell cal-cell--blank'));
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let d = 1; d <= days; d++) {
      const date = `${y}-${mm}-${String(d).padStart(2, '0')}`;
      const cell = el('span', 'cal-cell');
      cell.append(el('span', 'cal-day', d));
      if (date === today) cell.classList.add('cal-cell--today');
      if (pick && date === selected) cell.classList.add('cal-cell--picked');
      const r = record(date);
      if (r) {
        cell.classList.add('cal-cell--filled', r.kind === 'solved' ? 'cal-cell--solved' : 'cal-cell--fail');
        if (r.bg) cell.style.background = r.bg; // 스도쿠: 시간 · 완성률에 따라 진하기가 다른 색
        cell.append(el('span', 'cal-val', r.val));
      } else if (date > today) cell.classList.add('cal-cell--future');
      else if (date < game.firstDate) cell.classList.add('cal-cell--locked');
      else cell.classList.add('cal-cell--miss');
      if (pick && date >= game.firstDate && date <= maxDate) {
        cell.classList.add('cal-cell--pickable');
        cell.addEventListener('click', () => onPick(date));
      }
      cells.append(cell);
    }
    grid.append(head, cells);
  }
  return { nav, grid, draw, ym, reset: () => { offset = 0; } };
}

// ── 지난 퍼즐 — 날짜를 고르고 플레이하면 게임이 ?archive=날짜&mode=모드 로 바로 시작 ──
function archiveView(game) {
  const st = { mode: game.modes[0][0], selected: null };
  const view = el('div', 'landing-stack sub-stack archive-stack');
  const note = el('p', 'archive-note', '연습용 — 통계·연승에 반영되지 않습니다.');
  const tabs = modeTabs(game, (mode) => { st.mode = mode; render(); }); // 달·고른 날짜는 유지
  const cal = monthCalendar(game, { pick: true, onPick: (date) => { st.selected = date; render(); } });
  const error = el('p', 'archive-error');
  const play = button('landing-btn primary-btn archive-play', '플레이');
  play.addEventListener('click', () => {
    if (st.selected) location.href = `${game.dir}/?archive=${st.selected}&mode=${st.mode}`;
  });
  view.append(note, tabs.wrap, cal.nav, cal.grid, error, play);

  function render() {
    tabs.set(st.mode);
    error.textContent = todayStr() <= game.firstDate ? '아직 지난 퍼즐이 없어요 — 내일부터 열려요.' : '';
    play.disabled = !st.selected;
    cal.draw({ mode: st.mode, selected: st.selected });
  }
  return {
    view, render,
    open() { st.mode = game.modes[0][0]; st.selected = null; cal.reset(); render(); }, // 들어올 때마다 스탠다드부터
  };
}

// ── 자유 연습 모드 고르기 — 고르면 게임이 ?free=모드 로 바로 시작 ──
function freeView(game) {
  const view = el('div', 'landing-stack');
  const cards = el('div', 'daily-cards');
  for (const [mode, name, desc] of game.free) {
    const a = link(`${game.dir}/?free=${mode}`, 'daily-card');
    a.append(el('span', 'daily-card-name', name), el('span', 'daily-card-desc', desc));
    cards.append(a);
  }
  view.append(el('h3', 'sub-title', '자유 연습 모드'), cards);
  return { view, render() {}, open() {} };
}

// ── 통계 — 숫자·분포·공유 문구는 게임의 src/hubApi.js(게임 통계창과 같은 계산)로 ──
function statsView(game) {
  const st = { mode: game.modes[0][0], pane: 'cal' };
  let timer = 0;
  const view = el('div', 'landing-stack sub-stack stats-stack');
  const tabs = modeTabs(game, (mode) => { st.mode = mode; render(); });

  const numbers = el('div', 'stats-numbers');
  const num = {};
  for (const [key, label] of [['played', '게임'], ['winRate', '승률(%)'], ['curStreak', '현재 연승'], ['maxStreak', '최고 연승']]) {
    const box = el('div', 'stats-num');
    num[key] = el('strong', null, '0');
    box.append(num[key], el('span', null, label));
    numbers.append(box);
  }

  // 달력 / 분포 — 둘 다 펼치면 카드가 너무 길어져서 한 번에 하나씩
  const seg = el('div', 'stats-seg');
  const segBtns = { cal: button(null, '달력'), dist: button(null, '분포') };
  Object.entries(segBtns).forEach(([pane, b]) => { b.addEventListener('click', () => { st.pane = pane; render(); }); seg.append(b); });

  const calPane = el('div', 'stats-pane');
  const cal = monthCalendar(game);
  const calShareRow = el('div', 'cal-share-row');
  const calShare = button('mini-share', '📋 공유');
  calShare.setAttribute('aria-label', '달력 공유');
  const calNote = el('span', 'share-note');
  calShareRow.append(calShare, calNote);
  cal.nav.append(calShareRow); // 달 이동 줄 오른쪽 — 한 줄 아끼기
  calPane.append(cal.nav, cal.grid);

  const distPane = el('div', 'stats-pane');
  const distTitle = el('h3', 'dist-title');
  const distRows = el('div', 'stats-pane');
  distPane.append(distTitle, distRows);

  const footer = el('div', 'stats-footer');
  const next = el('div', 'stats-next');
  const countdown = el('strong', null, '--:--:--');
  next.append(el('span', null, '다음 데일리까지'), countdown);
  const share = button('landing-btn primary-btn stats-share', '공유');
  footer.append(next, share);
  const shareNote = el('p', 'share-note stats-note');

  view.append(tabs.wrap, numbers, seg, calPane, distPane, footer, shareNote);

  calShare.addEventListener('click', async () => {
    const api = await loadApi(game);
    const { y, m } = cal.ym();
    const ok = await copyText(api.calendarShareText(st.mode, y, m));
    flash(calNote, ok ? '복사했어요!' : '복사 실패', ok ? 'ok' : 'error');
  });
  share.addEventListener('click', async () => {
    try {
      const api = await loadApi(game);
      const text = await api.todayShareText(st.mode);
      if (!text) { flash(shareNote, '오늘 퍼즐을 먼저 풀어주세요.', 'info'); return; }
      const ok = await copyText(text);
      flash(shareNote, ok ? '클립보드에 복사했어요!' : '복사 실패', ok ? 'ok' : 'error');
    } catch (err) {
      console.error(err);
      flash(shareNote, '공유 문구를 만들지 못했어요.', 'error');
    }
  });

  async function render() {
    tabs.set(st.mode);
    Object.entries(segBtns).forEach(([pane, b]) => b.classList.toggle('active', pane === st.pane));
    calPane.hidden = st.pane !== 'cal';
    distPane.hidden = st.pane !== 'dist';
    cal.draw({ mode: st.mode });
    let s;
    try { s = (await loadApi(game)).stats(st.mode); } catch (err) {
      console.error(err);
      shareNote.textContent = '통계를 불러오지 못했어요.';
      shareNote.dataset.tone = 'error';
      return;
    }
    num.played.textContent = s.played;
    num.winRate.textContent = s.winRate;
    num.curStreak.textContent = s.curStreak;
    num.maxStreak.textContent = s.maxStreak;
    distTitle.textContent = s.distTitle;
    const max = Math.max(1, ...s.dist.map((d) => d.count));
    distRows.textContent = '';
    for (const d of s.dist) {
      const row = el('div', 'dist-row');
      const track = el('span', 'dist-track');
      const fill = el('span', 'dist-fill' + (d.fail ? ' fail' : ''));
      fill.style.width = `${(d.count / max) * 100}%`;
      track.append(fill);
      row.append(el('span', 'dist-label', d.label), track, el('span', 'dist-count', d.count));
      distRows.append(row);
    }
  }
  return {
    view, render,
    open() {
      st.mode = game.modes[0][0];
      st.pane = 'cal';
      cal.reset();
      render();
      const tick = () => { countdown.textContent = untilNextReset(); };
      tick();
      clearInterval(timer);
      timer = setInterval(tick, 1000);
    },
    close() { clearInterval(timer); },
  };
}

// ── 그리기 ──
const track = document.getElementById('hub-track');
const dotsEl = document.getElementById('hub-dots');
const prevBtn = document.getElementById('hub-prev');
const nextBtn = document.getElementById('hub-next');
const cardViews = []; // 슬라이드마다 { show(name), current() } — SLIDES와 같은 순서
// 슬라이드 순서 = 주소 #: 농장 · 홈 · 게임들 (games.json 순서, 주소에 #이 없으면 홈부터)
const SLIDES = ['farm', 'home', ...GAMES.map((g) => g.slug)];

function makeFooter() {
  const footer = el('p', 'landing-footer');
  const repo = link('https://github.com/nuclyee72/ProjectDaily', null, 'nuclyee');
  repo.target = '_blank';
  repo.rel = 'noopener';
  footer.append(link('about.html', null, '소개'), ' · ', link('privacy.html', null, '개인정보처리방침'), ' · ', repo);
  return footer;
}

// ── 농장 (서브모듈 DailyFarmingGame) — 맨 왼쪽 ──
const farm = DailyFarm.build({ GAMES, todayStr, untilNextReset, readJSON, el, button });
track.append(farm.slide);
cardViews.push({ show: farm.show, current: farm.current, render: () => {} });
{
  const dot = button('hub-dot hub-dot-farm');
  dot.setAttribute('aria-label', '데일리 농장');
  dot.addEventListener('click', () => goTo(SLIDES.indexOf('farm')));
  dotsEl.append(dot);
}

// ── 홈 (home.js) — 농장 오른쪽 ──
const home = DailyHome.build({
  GAMES, todayStr, shiftDate, untilNextReset, readJSON, openUrl, el, link, button, toggleDark,
  goToSlug: (slug) => goTo(SLIDES.indexOf(slug)),
  footer: makeFooter,
});
track.append(home.slide);
cardViews.push({ show() {}, current: () => 'main', render: () => {} });
{
  const dot = button('hub-dot hub-dot-home');
  dot.setAttribute('aria-label', '홈');
  dot.addEventListener('click', () => goTo(SLIDES.indexOf('home')));
  dotsEl.append(dot);
}

GAMES.forEach((game, i) => {
  const slide = el('section', 'hub-slide');
  slide.id = game.slug;
  slide.setAttribute('aria-label', game.title);
  const card = el('div', 'landing-card');
  const back = button('hub-back', '‹ 뒤로');
  back.hidden = true;

  const h1 = el('h1', 'landing-title');
  const icon = el('span', 'landing-title-icon', game.icon);
  icon.setAttribute('aria-hidden', 'true');
  h1.append(icon, ' ' + game.title);
  const date = el('p', 'landing-date');
  date.dataset.date = '';

  // 메인
  const main = el('div', 'landing-stack');
  const cards = el('div', game.dailies.length > 2 ? 'daily-cards is-compact' : 'daily-cards');
  game.dailies.forEach((daily, di) => {
    const a = link(openUrl(game, daily.open), 'daily-card');
    const badge = el('span', 'daily-card-status');
    badge.dataset.statusFor = `${i}:${di}`;
    const desc = el('span', 'daily-card-desc', daily.desc);
    a.append(el('span', 'daily-card-name', daily.name), desc, badge);
    cards.append(a);
  });
  const row = el('div', 'landing-row');
  // 자유 연습: 모드가 있는 게임은 카드 안에서 고르고, 없는 게임(스도쿠)은 게임 랜딩의 freeOpen 버튼으로
  const freeBtn = game.free ? button('landing-btn', '자유 연습') : link(openUrl(game, game.freeOpen), 'landing-btn', '자유 연습');
  const archiveBtn = button('landing-btn', '지난 퍼즐');
  row.append(freeBtn, archiveBtn);
  const mini = el('div', 'landing-mini-actions');
  const statsBtn = button('landing-mini-btn', '통계');
  const dark = button('landing-mini-btn', '다크 모드');
  dark.addEventListener('click', toggleDark);
  mini.append(statsBtn, dark);
  main.append(cards, row, mini);

  // 하위 화면 — 같은 카드 안에서 메인과 바꿔 보여 준다 (카드 가로 폭 그대로)
  const subs = { archive: archiveView(game), stats: statsView(game) };
  if (game.free) subs.free = freeView(game);
  Object.values(subs).forEach((s) => { s.view.hidden = true; });
  let currentView = 'main';
  const show = (name) => {
    if (currentView !== 'main') subs[currentView].close?.();
    currentView = name;
    if (name !== 'main') subs[name].open();
    main.hidden = name !== 'main';
    Object.entries(subs).forEach(([key, s]) => { s.view.hidden = key !== name; });
    back.hidden = name === 'main';
    card.classList.toggle('is-sub', name !== 'main');
  };
  archiveBtn.addEventListener('click', () => show('archive'));
  statsBtn.addEventListener('click', () => show('stats'));
  if (game.free) freeBtn.addEventListener('click', () => show('free'));
  back.addEventListener('click', () => show('main'));
  cardViews.push({ show, current: () => currentView, render: () => { if (currentView !== 'main') subs[currentView].render(); } });

  card.append(back, h1, date, main, ...Object.values(subs).map((s) => s.view), makeFooter());
  slide.append(card);
  track.append(slide);

  const dot = button('hub-dot');
  dot.setAttribute('aria-label', game.title);
  dot.addEventListener('click', () => goTo(SLIDES.indexOf(game.slug)));
  dotsEl.append(dot);
});

function refreshStatus() {
  const today = todayStr();
  document.querySelectorAll('[data-date]').forEach((p) => { p.textContent = today; });
  document.querySelectorAll('[data-status-for]').forEach((badge) => {
    const [gi, di] = badge.dataset.statusFor.split(':').map(Number);
    const [text, status] = GAMES[gi].dailies[di].status(today);
    badge.textContent = text;
    badge.dataset.status = status;
  });
  cardViews.forEach((v) => v.render()); // 열려 있는 하위 화면(달력·통계)도 다시
  farm.refresh(); // 출석 · 시즌 넘김 · NP 다시 계산 (홈이 보는 지난 시즌 기록도 여기서 남는다)
  home.refresh();
}

// ── 슬라이드 이동 ──
let current = 0;
function goTo(i, smooth = true) {
  i = Math.max(0, Math.min(SLIDES.length - 1, i));
  track.scrollTo({ left: i * track.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  setCurrent(i);
}
function setCurrent(i) {
  current = i;
  [...dotsEl.children].forEach((d, j) => d.setAttribute('aria-current', String(j === i)));
  prevBtn.disabled = i === 0;
  nextBtn.disabled = i === SLIDES.length - 1;
  // 게임에서 돌아올 때 같은 게임이 보이도록 주소에 남긴다 (#home · #sudoku 등)
  history.replaceState(null, '', '#' + SLIDES[i]);
}
// 카드가 제자리에 멈췄을 때만 갱신 — 부드러운 스크롤 도중의 중간 위치로 점이 되돌아가지 않게
track.addEventListener('scroll', () => {
  const x = track.scrollLeft / track.clientWidth;
  const i = Math.round(x);
  if (Math.abs(x - i) < 0.02 && i !== current) setCurrent(i);
}, { passive: true });
window.addEventListener('resize', () => { track.scrollLeft = current * track.clientWidth; });
prevBtn.addEventListener('click', () => goTo(current - 1));
nextBtn.addEventListener('click', () => goTo(current + 1));
document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return; // 홈 닉네임 입력 중
  if (e.key === 'Escape' && cardViews[current].current() !== 'main') cardViews[current].show('main');
  else if (e.key === 'ArrowLeft') goTo(current - 1);
  else if (e.key === 'ArrowRight') goTo(current + 1);
});

// ── 다크 모드 — 허브에서 바꾸면 모든 게임이 같이 바뀐다 (저장 키는 게임과 같은 common/hub.js) ──
function toggleDark() {
  const on = document.documentElement.getAttribute('data-theme') !== 'dark';
  if (on) document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  saveDarkMode(on);
}

// ── 시작 ──
refreshStatus();
// 주소에 #이 없으면 홈부터 (농장은 홈 왼쪽)
const start = SLIDES.indexOf(location.hash.slice(1));
goTo(start < 0 ? SLIDES.indexOf('home') : start, false);
// 다 그렸음 — 게임 hubApi를 불러온 뒤에 그리므로 load 이벤트보다 늦을 수 있다 (테스트가 이걸 기다린다)
document.documentElement.dataset.hubReady = '';
// 데일리 리셋(아침 6시) 순간에도 — 허브를 켜 둔 채 넘어가면 날짜·상태가 전날로 남지 않게
(function scheduleResetRefresh() {
  setTimeout(() => { refreshStatus(); scheduleResetRefresh(); }, msUntilNextReset() + 1000);
})();
// 뒤로 가기(bfcache)로 돌아오거나 탭을 다시 볼 때 — 게임에서 바뀐 상태·날짜 반영
window.addEventListener('pageshow', refreshStatus);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshStatus(); });
