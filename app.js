// 강서해밀 시간표 — 보기 화면 (통합, 개인별)
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 색은 여기 한 곳에서 정한다.
// 통합: 학년마다 색, 같은 학년 안에서는 반(A·B·C·D)마다 짙기가 다르다.
// 개인별: 원본 엑셀 개인 시트의 과목 색.
const COLORS = {
  grade: {
    중: ['#E3F3EE', '#C6E7DD', '#A9DACB', '#8CCDB9'],
    고1: ['#E2ECF9', '#C3D7F2'],
    고2: ['#FBEBCF', '#F6D7A1'],
    고3: ['#F7E0E5', '#EEC0CB'],
    기타: ['#ECEFF1'],
  },
  subject: {
    '수학': '#DBEACE', '수학 클리닉': '#E7F1DF', '수클': '#E7F1DF', '수학 WT': '#CFDCF0',
    '영어': '#FCDED4', '영어 클리닉': '#FEF3F0', 'L-ing': '#FDE9E3',
    '국어': '#F8EBCC', 기타: '#F1F1EC',
  },
};
const ORDER = ['수학', '영어', '국어', '과학', '수문풀', '영문풀', 'TEST'];
const SAT_ORDER = ['TEST', '수학', '수문풀', '영문풀', '영어', '국어', '과학'];
const MUNPUL = new Set(['수문풀', '영문풀', 'TEST']); // 반 전체가 오면 반 이름만 쓰는 열

let D, P, members, dupNames;
// 화면에서는 한 요일씩 크게(오늘 요일부터), 인쇄는 늘 모든 요일
const state = { hide: false, sel: new Set(), pan: '', day: '월화수목금토'['0123456'.indexOf(new Date().getDay()) - 1] || '월' };

// 구글 시트 웹 앱 주소. 비밀번호는 코드·주소에 넣지 않고 화면에서 입력받는다.
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyGuTMHyiuRnYsEX2MxNV7GAnfNSZ27J_gRbmDWyj4hI0M629ecThX5-f7ZDBnVsAT7Fg/exec';
const qs = new URLSearchParams(location.search);
const onThisPc = ['127.0.0.1', 'localhost'].includes(location.hostname);
// 내 컴퓨터에서 확인할 때만: ?api=가짜 웹 앱 주소
const API = onThisPc && qs.get('api') || SCRIPT_URL;
// 웹 앱이 없거나 ?local이면 이 컴퓨터의 파일로 연다 (고친 내용은 파일로 저장)
const LOCAL = !API || qs.has('local');
const auth = { pw: '', role: LOCAL ? 'edit' : '', rev: 0 };
const canEdit = () => auth.role === 'edit';
const PW_KEY = 'timetable-pw';

function api(body) {
  return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
    .then(r => r.json());
}

async function load() {
  if (!LOCAL) {
    $('main').hidden = $('.tabs').hidden = true;
    $('#login').hidden = false;
    // 이 기기에서 한 번 맞게 넣은 비밀번호는 기억한다 (로그아웃하면 지움)
    const saved = localStorage.getItem(PW_KEY);
    if (saved) await login(saved);
    else $('#pw').focus();
    return;
  }
  // 이 컴퓨터에서: private/data.json(실제 이름)이 있으면 쓰고, 없으면 가짜 이름 예시
  for (const [url, note] of [['private/data.json', ''], ['data/sample.json', '예시 데이터 (가짜 이름)']]) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) { D = await r.json(); $('#source').textContent = note; break; }
    } catch (e) { /* 다음 후보 */ }
  }
  if (!D) {
    $('#source').textContent = '데이터를 불러오지 못했어요. 폴더에서 로컬 서버를 켜고 다시 여세요.';
    return;
  }
  start();
}

async function login(pw) {
  $('#loginMsg').textContent = '여는 중…';
  let r;
  try { r = await api({ action: 'load', pw }); } catch (e) { r = { error: '웹 앱에 연결하지 못했어요. 인터넷 연결을 확인하세요.' }; }
  if (!r.ok) {
    localStorage.removeItem(PW_KEY); // 비밀번호가 바뀌었으면 기억한 것도 지움
    $('#loginMsg').textContent = r.error;
    $('#pw').focus();
    return;
  }
  if (!r.data) { $('#loginMsg').textContent = '시트에 아직 데이터가 없어요. 처음 데이터를 올린 뒤 다시 여세요.'; return; }
  Object.assign(auth, { pw, role: r.role, rev: r.rev });
  localStorage.setItem(PW_KEY, pw);
  $('#pw').value = '';
  $('#logout').hidden = false;
  D = r.data;
  $('#login').hidden = true;
  $('main').hidden = $('.tabs').hidden = false;
  $('#source').textContent = canEdit() ? '' : '보기 전용';
  start();
}

// 다른 사람이 먼저 고쳤을 때: 시트의 최신 내용으로 바꾼다 (이 화면에서 고친 것은 버림)
async function reloadData() {
  const r = await api({ action: 'load', pw: auth.pw });
  if (!r.ok) throw new Error(r.error);
  auth.rev = r.rev;
  D = r.data;
  start();
}

function start() {
  // 보기용은 늘 사용 중인 판, 수정용은 고른 판(state.pan)을 본다
  P = canEdit() && D.pans.find(p => p.id === state.pan) || D.pans.find(p => p.status === '사용 중') || D.pans[0];
  state.pan = P.id;
  if (!state.sel.size) { const first = D.students.find(s => s.active); if (first) state.sel.add(first.id); }
  for (const v of ['manage', 'lessons', 'warn']) $(`[data-view=${v}]`).hidden = !canEdit();
  renderAll();
}

// 데이터가 바뀌면 모든 화면을 다시 그린다
function renderAll() {
  const count = {};
  for (const s of D.students) count[s.name] = (count[s.name] || 0) + 1;
  dupNames = new Set(Object.keys(count).filter(n => count[n] > 1));
  members = {};
  for (const c of P.classes) members[c.id] = [];
  for (const s of D.students) if (s.active) for (const c of P.assign[s.id]?.classes || []) members[c]?.push(s);
  $('#title').textContent = `${P.title} · ${P.name}`;
  fillFilters();
  renderTotal();
  renderList();
  renderSheets();
  if (typeof Edit !== 'undefined') Edit.render();
}

// ── 공통 ──────────────────────────────────────────
function who(s, html = true) {
  if (!dupNames.has(s.name)) return html ? esc(s.name) : s.name;
  return html ? `${esc(s.name)}<small>${esc(s.grade)}</small>` : `${s.name}(${s.grade})`;
}

function gradeTone(label, studs) {
  let m = /(중|고)(\d)?([A-D])?/.exec(label || '');
  let key, idx = 0;
  if (/^[A-D]+$/.test(label || '')) { key = '중'; idx = label.charCodeAt(0) - 65; }
  else if (m && m[1] === '고' && m[2]) { key = '고' + m[2]; idx = m[3] ? m[3].charCodeAt(0) - 65 : 0; }
  else if (m && m[1] === '중') { key = '중'; idx = m[2] ? +m[2] - 1 : (m[3] ? m[3].charCodeAt(0) - 65 : 0); }
  else {
    // 반 이름에 학년이 없으면 듣는 학생 중 가장 많은 학년
    const c = {};
    for (const s of studs) c[s.grade] = (c[s.grade] || 0) + 1;
    const g = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || '';
    key = g.startsWith('고') ? g : g ? '중' : '기타';
  }
  const list = COLORS.grade[key] || COLORS.grade.기타;
  return list[Math.min(idx, list.length - 1)];
}

function rowOf(rows, l) {
  const i = rows.findIndex(r => l.start >= r[0] && l.start < r[1]);
  return i >= 0 ? i : (l.start < rows[0][0] ? 0 : rows.length - 1);
}

function shortClass(c) { return c.name.split(' ').slice(1).join(' ') || c.name; }

function startText(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}/${d}(${'일월화수목금토'[new Date(y, m - 1, d).getDay()]})`;
}

// ── 통합 시간표 ───────────────────────────────────
function colsOf(day) {
  const have = new Set(P.lessons.filter(l => l.day === day && l.col !== '기타').map(l => l.col));
  return (day === '토' ? SAT_ORDER : ORDER).filter(c => have.has(c));
}

function renderTotal() {
  const attend = TT.lessonStudents(P, D.students);
  const wk = P.rows.weekday, sat = P.rows.sat;
  if (state.day !== '전체' && !colsOf(state.day).length) state.day = [...TT.DAYS].find(d => colsOf(d).length);
  const all = document.body.classList.contains('printing') || state.day === '전체';
  const days = [...TT.DAYS].filter(d => all || d === state.day).map(d => ({ d, cols: colsOf(d), rows: d === '토' ? sat : wk }));
  const printing = document.body.classList.contains('printing');
  $('#totalTable').classList.toggle('oneDay', !all);
  $('#totalTable').classList.toggle('allDay', all && !printing);
  const sat1 = !all && state.day === '토';
  renderDayPick();
  const cell = {}; // `${day}|${col}|${row}` → 수업 목록
  for (const l of P.lessons) {
    if (l.col === '기타') continue;
    const k = `${l.day}|${l.col}|${rowOf(l.day === '토' ? sat : wk, l)}`;
    (cell[k] = cell[k] || []).push(l);
  }
  const rowsN = sat1 ? sat.length : all ? Math.max(wk.length, sat.length) : wk.length;
  let h = sat1 ? '<thead><tr>' : '<thead><tr><th class="corner" rowspan="2">시간</th>';
  for (const x of days) {
    if (x.d === '토') h += '<th class="corner" rowspan="2">토 시간</th>';
    if (x.cols.length) h += `<th class="day" colspan="${x.cols.length}">${x.d}</th>`;
  }
  h += '</tr><tr>';
  for (const x of days) for (const c of x.cols) h += `<th class="col">${c}</th>`;
  h += '</tr></thead><tbody>';
  for (let i = 0; i < rowsN; i++) {
    if (!days.some(x => x.cols.some(c => cell[`${x.d}|${c}|${i}`] && x.rows[i]))) continue; // 수업 없는 줄은 뺀다
    if (!sat1) h += `<tr><th class="time">${wk[i] ? TT.hm(wk[i][0]) + '<br>' + TT.hm(wk[i][1]) : ''}</th>`;
    else h += '<tr>';
    for (const x of days) {
      if (x.d === '토') h += `<th class="time">${sat[i] ? TT.hm(sat[i][0]) + '<br>' + TT.hm(sat[i][1]) : ''}</th>`;
      for (const c of x.cols) {
        const ls = (cell[`${x.d}|${c}|${i}`] || []).sort(TT.byTime);
        h += ls.length && x.rows[i] ? totalCell(ls, attend, x.rows[i], MUNPUL.has(c)) : '<td class="empty"></td>';
      }
    }
    h += '</tr>';
  }
  $('#totalTable').innerHTML = h + '</tbody>';
  if (!printing) fitWidth();
}

// '전체' 보기: 가로 스크롤 없이 화면 너비에 맞춰 줄인다 (인쇄 맞춤은 fitTotal)
function fitWidth() {
  const t = $('#totalTable');
  t.style.zoom = '';
  if (!t.classList.contains('allDay') || $('#total').hidden) return;
  const room = t.parentElement.clientWidth;
  // 0.7배보다 작으면 못 읽어서, 그 아래로는 줄이지 않고 남는 만큼 가로로 넘긴다
  if (t.scrollWidth > room) t.style.zoom = Math.max(0.7, room / t.scrollWidth).toFixed(4);
}
addEventListener('resize', () => fitWidth());

function renderDayPick() {
  const days = [...TT.DAYS].filter(d => colsOf(d).length);
  $('#dayPick').innerHTML = [...days, '전체'].map(d =>
    `<button type="button" data-day="${d}" aria-pressed="${d === state.day}">${d}</button>`).join('');
}

function totalCell(ls, attend, row, munpul) {
  let bg = null, inner = '';
  for (const l of ls) {
    const studs = attend[l.id];
    bg = bg || gradeTone(l.label, studs);
    const off = l.start !== row[0] || l.end !== row[1];
    let names = studs, groups = [];
    if (munpul) {
      // 반 학생이 모두 오면 반 이름만, 일부만 오면 이름
      const left = new Set(studs);
      for (const c of P.classes) {
        const mem = members[c.id];
        if (c.lessons.includes(l.id) && mem.length && mem.every(s => left.has(s))) {
          if (shortClass(c) !== l.label) groups.push(shortClass(c));
          mem.forEach(s => left.delete(s));
        }
      }
      names = studs.filter(s => left.has(s));
    }
    const head = l.label || (state.hide ? groups.join(' ') : '');
    inner += `<button type="button" class="lesson${studs.length ? '' : ' none'}" data-id="${l.id}">`
      + (head ? `<b class="label">${esc(head)}</b>` : '')
      + (off ? `<span class="at">${TT.hm(l.start)}-${TT.hm(l.end)}</span>` : '')
      + (state.hide ? '' : (groups.length ? `<span class="grp">${esc(groups.join(' '))}</span>` : '')
        + (names.length ? `<span class="names">${names.map(s => `<span>${who(s)}</span>`).join('')}</span>` : ''))
      + (studs.length ? '' : '<span class="at">학생 없음</span>')
      + '</button>';
  }
  return `<td style="--bg:${bg}">${inner}</td>`;
}

function showLesson(id) {
  const l = P.lessons.find(x => x.id === id);
  const studs = TT.lessonStudents(P, D.students)[id];
  const cls = P.classes.filter(c => c.lessons.includes(id)).map(c => c.name);
  $('#info').innerHTML = `<form method="dialog">
    <h2>${l.day} ${TT.hm(l.start)}-${TT.hm(l.end)} ${esc(l.name)}</h2>
    <dl><dt>과목 열</dt><dd>${esc(l.col)}</dd><dt>칸 이름</dt><dd>${esc(l.label || '없음')}</dd>
    <dt>반</dt><dd>${cls.length ? cls.map(esc).join(', ') : '반에 묶이지 않음 (개인 추가)'}</dd></dl>
    <h3>학생 ${studs.length}명</h3>
    <ol class="roster">${studs.map(s => `<li>${esc(s.name)} <small>${esc(s.grade)}</small></li>`).join('')}</ol>
    <button>닫기</button></form>`;
  $('#info').showModal();
}

// ── 개인별 시간표 ─────────────────────────────────
function fillFilters() {
  const grades = [...new Set(D.students.map(s => s.grade))].sort((a, b) => key(a) - key(b));
  function key(g) { return ({ 초: 0, 중: 10, 고: 20 }[g[0]] || 30) + (+g.slice(1) || 0); }
  const keep = [$('#fGrade').value, $('#fClass').value];
  $('#fGrade').innerHTML = '<option value="">모든 학년</option>' + grades.map(g => `<option>${esc(g)}</option>`).join('');
  $('#fClass').innerHTML = '<option value="">모든 반</option>' + P.classes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  [$('#fGrade').value, $('#fClass').value] = keep;
}

function visible() {
  const q = $('#q').value.trim(), g = $('#fGrade').value, c = $('#fClass').value;
  return D.students.filter(s => s.active && (!q || s.name.includes(q)) && (!g || s.grade === g)
    && (!c || P.assign[s.id]?.classes.includes(c)));
}

function renderList() {
  $('#list').innerHTML = visible().map(s => `<li><label><input type="checkbox" value="${s.id}"${state.sel.has(s.id) ? ' checked' : ''}>
    <span class="nm">${esc(s.name)}</span><span class="gr">${esc(s.grade)}</span></label></li>`).join('')
    || '<li class="nothing">맞는 학생이 없어요. 검색어나 학년·반을 바꿔 보세요.</li>';
}

function renderSheets() {
  const picked = D.students.filter(s => state.sel.has(s.id));
  $('#sheets').innerHTML = picked.length ? picked.map(sheet).join('')
    : '<p class="nothing">왼쪽에서 학생을 고르면 시간표가 나와요.</p>';
}

// 수업이 있는 줄만 남긴다 (앞뒤 빈 줄 숨김)
function usedRows(rows, ls) {
  if (!ls.length) return [];
  const idx = ls.flatMap(l => [rowOf(rows, l), lastRow(rows, l)]);
  return rows.slice(Math.min(...idx), Math.max(...idx) + 1);
}
function lastRow(rows, l) {
  let j = rowOf(rows, l);
  while (j + 1 < rows.length && rows[j + 1][0] < l.end && rows[j + 1][1] <= l.end) j++;
  return j;
}

// edit: 학생 관리 화면용. 예외 표시, 뺀 수업은 흐리게, 칸을 누를 수 있게
function sheet(s, edit = false) {
  const a = P.assign[s.id] || { classes: [], remove: [], add: [], swap: [] };
  let ls = TT.studentLessons(P, s.id).map(l => ({
    ...l, mark: !edit ? '' : a.add.includes(l.id) ? 'add' : a.swap.some(w => w.to === l.id) ? 'swap' : '',
  }));
  if (edit) {
    const gone = [...a.remove, ...a.swap.map(w => w.from)];
    ls = ls.concat(P.lessons.filter(l => gone.includes(l.id)).map(l => ({ ...l, mark: 'gone' })));
  }
  const wkL = ls.filter(l => l.day !== '토'), satL = ls.filter(l => l.day === '토');
  const wk = usedRows(P.rows.weekday, wkL), sat = usedRows(P.rows.sat, satL);
  const days = ['월', '화', '수', '목', '금'];
  const n = Math.max(wk.length, sat.length);
  const place = (rows, list) => { // day → 줄 번호 → {lessons, span}
    const g = {};
    for (const l of list) {
      const i = rowOf(rows, l), j = lastRow(rows, l);
      const d = (g[l.day] = g[l.day] || {});
      (d[i] = d[i] || { ls: [], span: 1 }).ls.push(l);
      d[i].span = Math.max(d[i].span, j - i + 1);
    }
    for (const d of Object.values(g)) { // 아래 칸에 다른 수업이 있으면 병합을 거기서 멈춘다
      for (const i of Object.keys(d).map(Number)) {
        for (let k = 1; k < d[i].span; k++) if (d[i + k]) { d[i].span = k; break; }
      }
    }
    return g;
  };
  const gw = place(wk, wkL), gs = place(sat, satL);
  const covered = new Set();
  const td = (g, day, i, rows) => {
    if (covered.has(`${day}${i}`)) return '';
    const c = g[day]?.[i];
    if (!c || !rows[i]) return edit && rows[i]
      ? `<td class="free"><button type="button" class="addhere" data-day="${day}" data-start="${rows[i][0]}" aria-label="${day} ${TT.hm(rows[i][0])} 수업 추가">+</button></td>` : '<td></td>';
    for (let k = 1; k < c.span; k++) covered.add(`${day}${i + k}`);
    const r0 = rows[i], r1 = rows[i + c.span - 1];
    const body = c.ls.map(l => {
      const txt = esc(l.name).replaceAll(' ', '<br>')
        + (l.start !== r0[0] || l.end !== r1[1] ? `<small>${TT.hm(l.start)}-${TT.hm(l.end)}</small>` : '');
      const tag = { add: '추가', swap: '바꿈', gone: '뺌' }[l.mark];
      return edit ? `<button type="button" class="ls ${l.mark}" data-id="${l.id}">${txt}${tag ? `<i>${tag}</i>` : ''}</button>` : txt;
    }).join('<hr>');
    const live = c.ls.find(l => l.mark !== 'gone');
    const bg = live ? COLORS.subject[live.name] || COLORS.subject.기타 : '#fff';
    return `<td${c.span > 1 ? ` rowspan="${c.span}"` : ''} style="--bg:${bg}">${body}</td>`;
  };
  const tm = r => r ? `<th class="time">${TT.hm(r[0])}<br>-${TT.hm(r[1])}</th>` : '<th class="time blank"></th>';
  let t = `<tr><th class="corner">요일<br>시간</th>${days.map(d => `<th>${d}</th>`).join('')}`
    + (sat.length ? '<th class="corner">요일<br>시간</th><th class="sat">토</th>' : '') + '</tr>';
  for (let i = 0; i < n; i++) {
    t += `<tr>${tm(wk[i])}${days.map(d => wk[i] ? td(gw, d, i, wk) : '<td class="blank"></td>').join('')}`;
    if (sat.length) t += `${tm(sat[i])}${sat[i] ? td(gs, '토', i, sat) : '<td class="blank"></td>'}`;
    t += '</tr>';
  }
  return `<article class="sheet${sat.length ? '' : ' nosat'}">
    <header><h2>${esc(P.title)}_${esc(s.grade)}</h2><p class="who">[${esc(s.name)}]</p></header>
    <table>${t}</table>
    <p class="foot">* ${startText(P.start)}부터 적용될 시간표입니다!</p></article>`;
}

// ── 이벤트 ────────────────────────────────────────
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-pressed', x === b));
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== b.dataset.view; });
  fitWidth();
}));
$('#logout').addEventListener('click', () => {
  // 저장 안 된 변경이 있으면 새로 고침 전에 브라우저가 묻는다 (edit.js beforeunload)
  localStorage.removeItem(PW_KEY);
  location.reload();
});
$('#loginForm').addEventListener('submit', e => { e.preventDefault(); login($('#pw').value); });
$('#dayPick').addEventListener('click', e => {
  const b = e.target.closest('[data-day]');
  if (b) { state.day = b.dataset.day; renderTotal(); }
});
$('#hideNames').addEventListener('change', e => { state.hide = e.target.checked; renderTotal(); });
$('#totalTable').addEventListener('click', e => {
  const b = e.target.closest('.lesson');
  if (b) (canEdit() ? Edit.lesson : showLesson)(b.dataset.id);
});
['#q', '#fGrade', '#fClass'].forEach(s => $(s).addEventListener('input', renderList));
$('#list').addEventListener('change', e => {
  if (e.target.checked) state.sel.add(e.target.value); else state.sel.delete(e.target.value);
  renderSheets();
});
$('#selAll').addEventListener('click', () => { visible().forEach(s => state.sel.add(s.id)); renderList(); renderSheets(); });
$('#selNone').addEventListener('click', () => { state.sel.clear(); renderList(); renderSheets(); });

// ── 인쇄 ──────────────────────────────────────────
// A4 가로(297×210mm, 여백 7mm) 안쪽을 CSS px로. 통합은 이름이 잘리지 않게 글자를 줄여 한 장에 맞춘다.
const PAGE_W = 283 * 96 / 25.4, PAGE_H = 196 * 96 / 25.4;
function fitTotal() {
  const t = $('#totalTable');
  const room = PAGE_H - $('#title').getBoundingClientRect().height - 8;
  let lo = 0.2, hi = 1;
  for (let k = 0; k < 14; k++) {
    const z = (lo + hi) / 2;
    t.style.zoom = 1;
    t.style.width = PAGE_W / z + 'px';
    if (t.getBoundingClientRect().height * z <= room * 0.98) lo = z; else hi = z;
  }
  // 확대·축소하면 글자 줄바꿈이 조금 달라지므로 실제 높이를 다시 재서 넘치면 더 줄인다
  for (let k = 0; k < 20; k++, lo *= 0.97) {
    t.style.width = PAGE_W / lo + 'px';
    t.style.zoom = lo;
    if (t.getBoundingClientRect().height <= room) break;
  }
}
function beforePrint() {
  document.body.classList.add('printing');
  renderTotal();
  if (!$('#total').hidden) fitTotal();
}
function afterPrint() {
  document.body.classList.remove('printing');
  $('#totalTable').style.width = $('#totalTable').style.zoom = '';
  renderTotal();
}
addEventListener('beforeprint', beforePrint);
addEventListener('afterprint', afterPrint);
document.querySelectorAll('.print').forEach(b => b.addEventListener('click', () => print()));

// 인쇄 모양 확인용 주소: #person(개인별, 보이는 학생 모두), #print(인쇄 맞춤 미리 적용)
load().then(() => document.fonts.ready).then(() => {
  if (location.hash.includes('person')) { $('[data-view=person]').click(); $('#selAll').click(); }
  if (location.hash.includes('print')) beforePrint();
});
