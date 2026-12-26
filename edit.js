// 강서해밀 시간표 — 고치는 화면 (학생 관리, 수업·반 관리, 확인할 것)
// 데이터는 js/timetable.js의 함수로만 바꾸고, 바꾼 뒤 renderAll()로 모든 화면을 다시 그린다.
// 저장: 웹 앱이 있으면 구글 시트로(불러온 뒤 다른 사람이 먼저 고쳤으면 덮어쓰지 않음), 없으면 data.json 내려받기.
const Edit = (() => {
  const FAM_COLS = { 수학: ['수학', '수문풀', 'TEST'], 영어: ['영어', '영문풀'], 국어: ['국어'], 과학: ['과학'] };
  const SUBJECTS = ['수학', '영어', '국어', '과학'];
  const ms = { sel: new Set() }; // 학생 관리에서 고른 학생
  let dirty = 0;
  const dlg = $('#info');

  const L = id => P.lessons.find(l => l.id === id);
  const S = id => D.students.find(s => s.id === id);
  const lessonText = l => `${l.day} ${TT.hm(l.start)}-${TT.hm(l.end)} ${l.name}${l.label ? ` [${l.label}]` : ''}`;
  const nameG = s => `${s.name}(${s.grade})`;
  const assignOf = id => (P.assign[id] = P.assign[id] || { classes: [], remove: [], add: [], swap: [] });
  const subjects = () => [...new Set([...SUBJECTS, ...P.classes.map(c => c.subject)])];
  const lessonOptions = (list, sel) => list.slice().sort(TT.byTime)
    .map(l => `<option value="${l.id}"${l.id === sel ? ' selected' : ''}>${esc(lessonText(l))}</option>`).join('');

  function changed() {
    dirty++;
    renderAll();
  }

  function render() {
    $('#saveFile').hidden = !dirty;
    $('#saveFile').textContent = LOCAL ? '변경 내용 파일로 저장' : '저장';
    $('#dirty').textContent = dirty ? `저장 안 된 변경 ${dirty}건` : '';
    $('.panPick').hidden = !canEdit();
    $('#panSel').innerHTML = D.pans.map(p => `<option value="${p.id}"${p === P ? ' selected' : ''}>${esc(p.name)} (${p.status})</option>`).join('');
    renderManage();
    renderLessons();
    renderWarn();
  }

  function open(html) {
    dlg.onclose = null;
    dlg.returnValue = ''; // Esc로 닫으면 이전 값이 남아 있어 지난 동작이 다시 실행되지 않게
    dlg.innerHTML = `<form method="dialog" class="edit">${html}</form>`;
    if (!dlg.open) dlg.showModal();
  }

  // ── 학생 관리 ───────────────────────────────────
  function mVisible() {
    const q = $('#mq').value.trim(), g = $('#mGrade').value;
    return D.students.filter(s => (!q || s.name.includes(q)) && (!g || s.grade === g));
  }

  function renderManage() {
    const grades = [...new Set(D.students.map(s => s.grade))];
    const keep = $('#mGrade').value;
    $('#mGrade').innerHTML = '<option value="">모든 학년</option>' + grades.map(g => `<option>${esc(g)}</option>`).join('');
    $('#mGrade').value = keep;
    $('#gradeList').innerHTML = grades.map(g => `<option value="${esc(g)}">`).join('');
    $('#mlist').innerHTML = mVisible().map(s => `<li><label><input type="checkbox" value="${s.id}"${ms.sel.has(s.id) ? ' checked' : ''}>
      <span class="nm">${esc(s.name)}</span><span class="gr">${esc(s.grade)}</span></label></li>`).join('')
      || '<li class="nothing">맞는 학생이 없어요.</li>';
    const picked = [...ms.sel].map(S).filter(Boolean);
    $('#mpanel').innerHTML = picked.length === 1 ? studentPanel(picked[0])
      : picked.length > 1 ? bulkPanel(picked)
      : '<p class="nothing">왼쪽에서 학생을 고르세요. 여러 명을 고르면 한꺼번에 반을 정할 수 있어요.</p>';
  }

  function classSelect(subject, cur, attr) {
    const list = P.classes.filter(c => c.subject === subject);
    return `<select ${attr}><option value="">없음</option>${list.map(c =>
      `<option value="${c.id}"${c.id === cur ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
  }

  function studentPanel(s) {
    const a = assignOf(s.id);
    const C = Object.fromEntries(P.classes.map(c => [c.id, c]));
    const ex = [
      ...a.remove.map(id => ({ id, t: `빼기: ${lessonText(L(id))}` })),
      ...a.swap.map(w => ({ id: w.to, t: `바꾸기: ${lessonText(L(w.from))} → ${lessonText(L(w.to))}` })),
      ...a.add.map(id => ({ id, t: `추가: ${lessonText(L(id))}` })),
    ];
    const tel = (label, v) => v ? `<p><span>${label}</span><a href="tel:${esc(v.replace(/[^\d+]/g, ''))}">${esc(v)}</a></p>` : '';
    return `<div class="stu">
      <div class="stuHead"><p class="who2">${esc(s.name)} <span class="muted">${esc(s.grade)}</span></p>
        <button type="button" class="btn" id="sCopy">이 시간표로 새 학생</button>
        <button type="button" class="btn danger" id="sDel">학생 삭제</button></div>
      ${s.phone || s.parent ? `<div class="contact">${tel('학생', s.phone)}${tel('부모님', s.parent)}</div>` : ''}
      <h3>정보</h3>
      <div class="row">
        <label>이름 <input id="sName" value="${esc(s.name)}" required></label>
        <label>학년 <input id="sGrade" value="${esc(s.grade)}" list="gradeList" size="5" required></label>
        <label>학생 전화 <input id="sPhone" type="tel" value="${esc(s.phone || '')}" placeholder="010-0000-0000"></label>
        <label>부모님 전화 <input id="sParent" type="tel" value="${esc(s.parent || '')}" placeholder="010-0000-0000"></label>
        <span class="muted">번호 ${s.id}</span>
      </div>
      <h3>과목별 반</h3>
      <div class="row">${subjects().map(sub => `<label>${esc(sub)} ${classSelect(sub,
        a.classes.find(c => C[c]?.subject === sub), `data-subj="${esc(sub)}"`)}</label>`).join('')}</div>
      <h3>예외 ${ex.length}건 ${ex.length ? '<button type="button" class="link" id="clearEx">모두 되돌리기</button>' : ''}</h3>
      ${ex.length ? `<ul class="ex">${ex.map(e => `<li>${esc(e.t)} <button type="button" class="link" data-undo="${e.id}">되돌리기</button></li>`).join('')}</ul>`
        : '<p class="muted">반 수업 그대로예요. 아래 시간표 칸을 눌러 빼기·바꾸기·추가를 할 수 있어요.</p>'}
      <div class="row"><select id="addSel">${lessonOptions(P.lessons)}</select><button type="button" class="btn" id="addBtn">이 수업 추가</button></div>
      <div class="sheets">${sheet(s, true)}</div>
    </div>`;
  }

  function bulkPanel(list) {
    return `<div class="stu">
      <h3>${list.length}명 고름</h3>
      <p class="muted">${list.map(s => esc(nameG(s))).join(', ')}</p>
      <div class="row">
        <label>과목 <select id="bSubj">${subjects().map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
        <label>반 <span id="bClassBox">${classSelect(subjects()[0], '', 'id="bClass"')}</span></label>
        <button type="button" class="btn" id="bApply">고른 학생 모두 이 반으로</button>
      </div>
      <p class="muted">'없음'을 고르고 누르면 그 과목 반에서 뺍니다. 같은 과목의 다른 반은 이 반으로 바뀌어요.</p>
    </div>`;
  }

  function lessonInSheet(sid, id) {
    const s = S(sid), a = assignOf(sid), l = L(id);
    const swapFrom = a.swap.find(w => w.from === id), swapTo = a.swap.find(w => w.to === id);
    let act;
    if (a.remove.includes(id)) act = `<p>이 학생은 이 수업을 뺐어요.</p><button value="undo" class="btn">빼기 되돌리기</button>`;
    else if (swapFrom) act = `<p>${esc(lessonText(L(swapFrom.to)))}(으)로 바꿨어요.</p><button value="undo" class="btn">바꾸기 되돌리기</button>`;
    else if (swapTo) act = `<p>${esc(lessonText(L(swapTo.from)))} 대신 듣는 수업이에요.</p><button value="undo" class="btn">바꾸기 되돌리기</button>`;
    else if (a.add.includes(id)) act = `<p>반과 상관없이 따로 넣은 수업이에요.</p><button value="undo" class="btn">추가 되돌리기</button>`;
    else {
      const same = P.lessons.filter(x => x.id !== id && x.day === l.day && x.col === l.col);
      act = `<button value="remove" class="btn">이 학생만 빼기</button>
        <h3>다른 수업으로 바꾸기</h3>
        <select id="swapTo">${same.length ? `<optgroup label="같은 요일·같은 과목">${lessonOptions(same)}</optgroup>` : ''}
          <optgroup label="모든 수업">${lessonOptions(P.lessons.filter(x => x.id !== id))}</optgroup></select>
        <button value="swap" class="btn">바꾸기</button>`;
    }
    open(`<h2>${esc(nameG(s))} · ${esc(lessonText(l))}</h2>${act}<p><button value="close" class="link">닫기</button></p>`);
    dlg.onclose = () => {
      const v = dlg.returnValue;
      if (v === 'undo') TT.undo(a, id);
      else if (v === 'remove') TT.removeLesson(P, a, id);
      else if (v === 'swap') TT.swapLesson(P, a, id, $('#swapTo').value);
      else return;
      changed();
    };
  }

  function addHere(sid, day, start) {
    const here = P.lessons.filter(l => l.day === day);
    const near = here.filter(l => l.start <= start && start < l.end || TT.hm(l.start) === TT.hm(start));
    open(`<h2>${esc(nameG(S(sid)))} · ${day} ${TT.hm(start)}에 수업 추가</h2>
      <select id="addTo">${near.length ? `<optgroup label="이 시간">${lessonOptions(near)}</optgroup>` : ''}
        <optgroup label="${day}요일 모든 수업">${lessonOptions(here)}</optgroup></select>
      <p><button value="add" class="btn">추가</button> <button value="close" class="link">닫기</button></p>`);
    dlg.onclose = () => {
      if (dlg.returnValue !== 'add') return;
      TT.addLesson(P, assignOf(sid), $('#addTo').value);
      changed();
    };
  }

  function newStudent(from = '') {
    const src = from && S(from);
    const opts = [...D.students].sort((a, b) => a.grade.localeCompare(b.grade, 'ko') || a.name.localeCompare(b.name, 'ko'));
    open(`<h2>학생 추가</h2>
      <label>이름 <input id="nName" required></label>
      <label>학년 <input id="nGrade" list="gradeList" required size="5" value="${src ? esc(src.grade) : ''}"></label>
      <label>시간표 복사 <select id="nFrom"><option value="">복사 안 함 (빈 시간표)</option>
        ${opts.map(s => `<option value="${s.id}"${s.id === from ? ' selected' : ''}>${esc(s.grade)} ${esc(s.name)}</option>`).join('')}</select></label>
      <p class="muted">같은 반 학생을 고르면 반·예외가 그대로 복사돼요. 복사한 뒤 따로 고칠 수 있어요.</p>
      <p><button value="ok" class="btn primary">추가</button> <button value="close" class="link" formnovalidate>닫기</button></p>`);
    dlg.onclose = () => {
      if (dlg.returnValue !== 'ok') return;
      const s = { id: TT.nextId('S', D.students, 3), name: $('#nName').value.trim(), grade: $('#nGrade').value.trim(), active: true };
      D.students.push(s);
      if ($('#nFrom').value) TT.copyAssign(D, $('#nFrom').value, s.id);
      assignOf(s.id);
      ms.sel = new Set([s.id]);
      changed();
    };
  }

  // ── 수업·반 관리 ─────────────────────────────────
  function renderLessons() {
    const att = TT.lessonStudents(P, D.students);
    const day = $('#lDay').value;
    $('#classTable').innerHTML = '<tr><th>반</th><th>과목</th><th>학생</th><th>수업</th></tr>'
      + P.classes.map(c => `<tr data-class="${c.id}" tabindex="0"><td>${esc(c.name)}</td><td>${esc(c.subject)}</td>
        <td>${members[c.id].length}</td><td>${c.lessons.length}</td></tr>`).join('');
    $('#lessonTable').innerHTML = '<tr><th>요일</th><th>시간</th><th>과목 열</th><th>칸 이름</th><th>표시 이름</th><th>학생</th></tr>'
      + P.lessons.filter(l => !day || l.day === day).sort(TT.byTime).map(l => `<tr data-lesson="${l.id}" tabindex="0">
        <td>${l.day}</td><td>${TT.hm(l.start)}-${TT.hm(l.end)}</td><td>${esc(l.col)}</td><td>${esc(l.label)}</td>
        <td>${esc(l.name)}</td><td>${att[l.id].length || '<b class="warnTxt">0</b>'}</td></tr>`).join('');
  }

  // 통합 칸이나 수업 목록에서 누르면 여는 수업 편집 창
  function lesson(id) {
    const l = id ? L(id) : { day: '월', start: '19:00', end: '20:30', col: '수학', label: '', name: '수학' };
    const studs = id ? TT.lessonStudents(P, D.students)[id] : [];
    const names = [...new Set(P.lessons.map(x => x.name))];
    open(`<h2>${id ? '수업 고치기' : '수업 추가'}</h2>
      <div class="grid2">
        <label>요일 <select id="eDay">${[...TT.DAYS].map(d => `<option${d === l.day ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
        <label>과목 열 <select id="eCol">${[...ORDER, '기타'].map(c => `<option${c === l.col ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>시작 <input id="eStart" type="time" value="${l.start}" required></label>
        <label>끝 <input id="eEnd" type="time" value="${l.end}" required></label>
        <label>칸 이름 (통합) <input id="eLabel" value="${esc(l.label)}" placeholder="예: 고1A"></label>
        <label>표시 이름 (개인) <input id="eName" value="${esc(l.name)}" list="nameList" required></label>
      </div>
      <datalist id="nameList">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <h3>이 수업이 든 반</h3>
      <div class="checks">${P.classes.map(c => `<label><input type="checkbox" data-cls="${c.id}"${id && c.lessons.includes(id) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>
      ${id ? `<h3>듣는 학생 ${studs.length}명</h3><ol class="roster">${studs.map(s => `<li>${esc(s.name)} <small>${esc(s.grade)}</small></li>`).join('')}</ol>` : ''}
      <p class="acts"><button value="save" class="btn primary">저장</button>
        ${id ? '<button value="del" class="btn danger" formnovalidate>삭제</button>' : ''}
        <button value="close" class="link" formnovalidate>닫기</button></p>`);
    dlg.onclose = () => {
      const v = dlg.returnValue;
      if (v === 'del') return confirmDelete('수업', lessonText(l), studs, () => TT.deleteLesson(P, id));
      if (v !== 'save') return;
      const x = id ? l : { id: TT.nextId('L', P.lessons, 3) };
      Object.assign(x, { day: $('#eDay').value, col: $('#eCol').value, start: $('#eStart').value, end: $('#eEnd').value,
        label: $('#eLabel').value.trim(), name: $('#eName').value.trim() });
      if (!id) P.lessons.push(x);
      dlg.querySelectorAll('[data-cls]').forEach(cb => {
        const c = P.classes.find(k => k.id === cb.dataset.cls);
        c.lessons = c.lessons.filter(k => k !== x.id).concat(cb.checked ? [x.id] : []);
      });
      Object.values(P.assign).forEach(a => TT.prune(P, a));
      changed();
    };
  }

  function klass(id) {
    const c = id ? P.classes.find(k => k.id === id) : { name: '', subject: '수학', lessons: [] };
    const cols = FAM_COLS[c.subject] || null;
    const cand = P.lessons.filter(l => !cols || cols.includes(l.col) || l.col === '기타' || c.lessons.includes(l.id)).sort(TT.byTime);
    const mem = id ? members[id] : [];
    open(`<h2>${id ? '반 고치기' : '반 추가'}</h2>
      <div class="grid2">
        <label>반 이름 <input id="cName" value="${esc(c.name)}" placeholder="예: 수학 고1A" required></label>
        <label>과목 <input id="cSubj" value="${esc(c.subject)}" list="subjList" required></label>
      </div>
      <datalist id="subjList">${subjects().map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      <h3>반 수업 ${cols ? `(${cols.join('·')}·기타 열)` : ''}</h3>
      <div class="checks">${cand.map(l => `<label><input type="checkbox" data-les="${l.id}"${c.lessons.includes(l.id) ? ' checked' : ''}> ${esc(lessonText(l))}</label>`).join('')}</div>
      ${id ? `<h3>학생 ${mem.length}명</h3><p class="muted">${mem.map(s => esc(nameG(s))).join(', ') || '없음'}</p>` : ''}
      <p class="acts"><button value="save" class="btn primary">저장</button>
        ${id ? '<button value="del" class="btn danger" formnovalidate>삭제</button>' : ''}
        <button value="close" class="link" formnovalidate>닫기</button></p>`);
    dlg.onclose = () => {
      const v = dlg.returnValue;
      if (v === 'del') return confirmDelete('반', c.name, mem, () => TT.deleteClass(P, id));
      if (v !== 'save') return;
      const x = id ? c : { id: TT.nextId('C', P.classes, 2) };
      x.name = $('#cName').value.trim();
      x.subject = $('#cSubj').value.trim();
      x.lessons = [...dlg.querySelectorAll('[data-les]:checked')].map(cb => cb.dataset.les);
      if (!id) P.classes.push(x);
      Object.values(P.assign).forEach(a => TT.prune(P, a));
      changed();
    };
  }

  // ── 판 ───────────────────────────────────────
  function pan() {
    open(`<h2>판 고치기: ${esc(P.name)}</h2>
      <div class="grid2">
        <label>판 이름 <input id="pName" value="${esc(P.name)}" placeholder="예: 2027 1학기" required></label>
        <label>시간표 제목 <input id="pTitle" value="${esc(P.title)}" required></label>
        <label>적용 시작일 <input id="pStart" type="date" value="${esc(P.start)}" required></label>
        <label>상태 <select id="pStatus">${['작성 중', '사용 중'].map(x => `<option${x === P.status ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      </div>
      <p class="muted">보기용 비밀번호로는 '사용 중'인 판만 보여요. 사용 중은 한 판만 둘 수 있어요.</p>
      <h3>새 학기</h3>
      <p class="muted">이 판의 수업·반·학생 배정을 통째로 복사해 '작성 중' 판을 만들어요. 복사한 판을 고쳐도 이 판은 그대로예요.</p>
      <p class="acts"><button value="save" class="btn primary">저장</button>
        <button value="copy" class="btn" formnovalidate>이 판 복사해서 새 판</button>
        <button value="close" class="link" formnovalidate>닫기</button></p>`);
    dlg.onclose = () => {
      const v = dlg.returnValue;
      if (v === 'copy') { state.pan = TT.copyPan(D, P).id; start(); dirty++; render(); return; }
      if (v !== 'save') return;
      P.name = $('#pName').value.trim();
      P.title = $('#pTitle').value.trim();
      P.start = $('#pStart').value;
      TT.setStatus(D, P, $('#pStatus').value);
      changed();
    };
  }
  $('#editPan').addEventListener('click', pan);
  $('#panSel').addEventListener('change', e => { state.pan = e.target.value; start(); });

  // 지우기 전에 영향받는 학생을 보여 주고 한 번 더 묻는다
  function confirmDelete(kind, title, studs, run) {
    setTimeout(() => {
      open(`<h2>${kind} 삭제: ${esc(title)}</h2>
        <p>${studs.length ? `학생 ${studs.length}명의 시간표에서 빠져요.` : '이 ' + kind + '에 걸린 학생은 없어요.'}</p>
        ${studs.length ? `<p class="muted">${studs.map(s => esc(nameG(s))).join(', ')}</p>` : ''}
        <p class="acts"><button value="yes" class="btn danger">삭제</button> <button value="close" class="link">취소</button></p>`);
      dlg.onclose = () => { if (dlg.returnValue === 'yes') { run(); changed(); } };
    });
  }

  // ── 확인할 것 ───────────────────────────────────
  function renderWarn() {
    const w = TT.warnings(P, D.students);
    const n = w.over.length + w.empty.length + w.noClass.length;
    $('[data-view=warn]').textContent = n ? `확인할 것 ${n}` : '확인할 것';
    $('#warnBody').innerHTML = `
      <h2>수업 시간이 겹치는 학생 ${w.over.length}</h2>
      ${w.over.length ? `<ul>${w.over.map(o => `<li><button type="button" class="link" data-stu="${o.student.id}">${esc(nameG(o.student))}</button>
        ${esc(lessonText(o.a))} ↔ ${esc(lessonText(o.b))}</li>`).join('')}</ul>` : '<p class="muted">없어요.</p>'}
      <h2>학생이 없는 수업 ${w.empty.length}</h2>
      ${w.empty.length ? `<ul>${w.empty.map(l => `<li><button type="button" class="link" data-lesson="${l.id}">${esc(lessonText(l))}</button></li>`).join('')}</ul>` : '<p class="muted">없어요.</p>'}
      <h2>반이 없는 재원생 ${w.noClass.length}</h2>
      ${w.noClass.length ? `<ul>${w.noClass.map(s => `<li><button type="button" class="link" data-stu="${s.id}">${esc(nameG(s))}</button></li>`).join('')}</ul>` : '<p class="muted">없어요.</p>'}
      <p class="muted">겹쳐도 저장은 막지 않아요.</p>`;
  }

  function goStudent(id) {
    ms.sel = new Set([id]);
    $('#mq').value = '';
    $('#mGrade').value = '';
    $('[data-view=manage]').click();
    renderManage();
  }

  // ── 파일로 저장 ─────────────────────────────────
  function saveFile() {
    const blob = new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'data.json';
    a.click();
    URL.revokeObjectURL(a.href);
    dirty = 0;
    render();
  }

  // ── 이벤트 ──────────────────────────────────────
  ['#mq', '#mGrade'].forEach(s => $(s).addEventListener('input', renderManage));
  $('#mlist').addEventListener('change', e => {
    if (e.target.checked) ms.sel.add(e.target.value); else ms.sel.delete(e.target.value);
    renderManage();
  });
  $('#mNone').addEventListener('click', () => { ms.sel.clear(); renderManage(); });
  $('#newStudent').addEventListener('click', () => newStudent());
  $('#mpanel').addEventListener('change', e => {
    const t = e.target, sid = [...ms.sel][0];
    if (t.id === 'sPhone' || t.id === 'sParent') S(sid)[t.id === 'sPhone' ? 'phone' : 'parent'] = t.value.trim();
    else if (t.id === 'sName' || t.id === 'sGrade') {
      if (!t.value.trim()) return;
      S(sid)[t.id === 'sName' ? 'name' : 'grade'] = t.value.trim();
    } else if (t.dataset.subj) TT.setClass(P, assignOf(sid), t.dataset.subj, t.value);
    else if (t.id === 'bSubj') { $('#bClassBox').innerHTML = classSelect(t.value, '', 'id="bClass"'); return; }
    else return;
    changed();
  });
  $('#mpanel').addEventListener('click', e => {
    const t = e.target.closest('button'), sid = [...ms.sel][0];
    if (!t) return;
    if (t.id === 'sCopy') newStudent(sid);
    else if (t.id === 'sDel') {
      open(`<h2>학생 삭제: ${esc(nameG(S(sid)))}</h2><p>모든 판에서 이 학생과 시간표가 지워져요. 저장하기 전에는 새로 고침으로 되돌릴 수 있어요.</p>
        <p class="acts"><button value="yes" class="btn danger">삭제</button> <button value="close" class="link">취소</button></p>`);
      dlg.onclose = () => { if (dlg.returnValue === 'yes') { TT.deleteStudent(D, sid); ms.sel.delete(sid); state.sel.delete(sid); changed(); } };
    }
    else if (t.id === 'clearEx') { TT.clearExceptions(assignOf(sid)); changed(); }
    else if (t.dataset.undo) { TT.undo(assignOf(sid), t.dataset.undo); changed(); }
    else if (t.id === 'addBtn') { TT.addLesson(P, assignOf(sid), $('#addSel').value); changed(); }
    else if (t.classList.contains('ls')) lessonInSheet(sid, t.dataset.id);
    else if (t.classList.contains('addhere')) addHere(sid, t.dataset.day, t.dataset.start);
    else if (t.id === 'bApply') {
      for (const id of ms.sel) TT.setClass(P, assignOf(id), $('#bSubj').value, $('#bClass').value);
      changed();
    }
  });
  const rowOpen = e => {
    const r = e.target.closest('[data-class],[data-lesson]');
    if (!r || (e.type === 'keydown' && e.key !== 'Enter')) return;
    r.dataset.class ? klass(r.dataset.class) : lesson(r.dataset.lesson);
  };
  ['click', 'keydown'].forEach(t => { $('#classTable').addEventListener(t, rowOpen); $('#lessonTable').addEventListener(t, rowOpen); });
  $('#lDay').addEventListener('input', renderLessons);
  $('#newLesson').addEventListener('click', () => lesson(null));
  $('#newClass').addEventListener('click', () => klass(null));
  $('#warnBody').addEventListener('click', e => {
    const t = e.target.closest('button');
    if (t?.dataset.stu) goStudent(t.dataset.stu);
    else if (t?.dataset.lesson) lesson(t.dataset.lesson);
  });
  async function save() {
    if (LOCAL) return saveFile();
    const btn = $('#saveFile');
    btn.disabled = true;
    $('#dirty').textContent = '저장 중…';
    let r;
    try { r = await api({ action: 'save', pw: auth.pw, rev: auth.rev, data: D }); } catch (e) { r = { error: '저장하지 못했어요. 인터넷 연결을 확인하고 다시 저장하세요.' }; }
    btn.disabled = false;
    if (r.ok) { auth.rev = r.rev; dirty = 0; render(); return; }
    render();
    if (r.error === 'conflict') {
      open(`<h2>${esc(r.message)}</h2>
        <p>새로 불러오면 이 화면에서 고친 ${dirty}건은 사라져요. 필요하면 먼저 적어 두세요.</p>
        <p class="acts"><button value="reload" class="btn">새로 불러오기</button> <button value="close" class="link">닫기</button></p>`);
      dlg.onclose = async () => {
        if (dlg.returnValue !== 'reload') return;
        dirty = 0;
        try { await reloadData(); } catch (e) { open(`<h2>불러오지 못했어요</h2><p>${esc(e.message)}</p><button class="btn">닫기</button>`); }
      };
    } else {
      open(`<h2>저장하지 못했어요</h2><p>${esc(r.error)}</p><button class="btn">닫기</button>`);
    }
  }
  $('#saveFile').addEventListener('click', save);
  addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

  return { render, lesson };
})();
