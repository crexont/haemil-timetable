// 시간표 계산. 개인별·통합 화면이 모두 이 함수 결과를 쓴다.
// 학생 시간표 = 듣는 반의 수업 − 빼기 ± 바꾸기 + 추가
(function (root) {
  const DAYS = '월화수목금토';

  function byTime(a, b) {
    return DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start.localeCompare(b.start) || a.col.localeCompare(b.col);
  }

  function index(list) {
    const m = {};
    for (const x of list) m[x.id] = x;
    return m;
  }

  function studentLessons(pan, studentId) {
    const a = pan.assign[studentId];
    if (!a) return [];
    const C = index(pan.classes), L = index(pan.lessons);
    const ids = new Set();
    for (const cid of a.classes) for (const id of (C[cid] ? C[cid].lessons : [])) ids.add(id);
    for (const id of a.remove) ids.delete(id);
    for (const w of a.swap) { ids.delete(w.from); ids.add(w.to); }
    for (const id of a.add) ids.add(id);
    return [...ids].map(id => L[id]).filter(Boolean).sort(byTime);
  }

  // 수업 id → 그 수업을 듣는 재원생 목록 (통합 시간표용)
  function lessonStudents(pan, students) {
    const out = {};
    for (const l of pan.lessons) out[l.id] = [];
    for (const s of students) {
      if (!s.active) continue;
      for (const l of studentLessons(pan, s.id)) out[l.id].push(s);
    }
    return out;
  }

  // '19:00' → '7:00' (화면은 지금 엑셀처럼 12시간 표기)
  function hm(t) {
    const [h, m] = t.split(':').map(Number);
    return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}`;
  }

  // ── 고치기 (반·예외·삭제). 화면이 이 함수들만 써서 데이터를 바꾼다 ──
  const overlapT = (a, b) => a.day === b.day && a.start < b.end && b.start < a.end;

  function baseIds(pan, a) {
    const C = index(pan.classes);
    return new Set(a.classes.flatMap(c => (C[c] ? C[c].lessons : [])));
  }

  // 반이 바뀌어 뜻이 없어진 예외를 정리한다 (빼기할 반 수업이 없으면 지우고, 바꾸기는 추가로 남긴다)
  function prune(pan, a) {
    const base = baseIds(pan, a);
    a.remove = a.remove.filter(id => base.has(id));
    const swap = [];
    for (const w of a.swap) {
      if (base.has(w.from)) swap.push(w);
      else if (!base.has(w.to) && !a.add.includes(w.to)) a.add.push(w.to);
    }
    a.swap = swap;
    a.add = a.add.filter(id => !base.has(id));
  }

  // 한 과목의 반을 바꾼다 (classId 없으면 그 과목 반을 뺀다)
  function setClass(pan, a, subject, classId) {
    const C = index(pan.classes);
    a.classes = a.classes.filter(c => !C[c] || C[c].subject !== subject);
    if (classId) a.classes.push(classId);
    prune(pan, a);
  }

  function addLesson(pan, a, id) {
    if (a.remove.includes(id)) a.remove = a.remove.filter(x => x !== id);
    else if (!baseIds(pan, a).has(id) && !a.add.includes(id)) a.add.push(id);
  }

  function removeLesson(pan, a, id) {
    if (a.add.includes(id)) a.add = a.add.filter(x => x !== id);
    else if (a.swap.some(w => w.to === id)) a.swap = a.swap.filter(w => w.to !== id);
    else if (baseIds(pan, a).has(id) && !a.remove.includes(id)) a.remove.push(id);
  }

  function swapLesson(pan, a, from, to) {
    if (from === to) return;
    a.remove = a.remove.filter(x => x !== from);
    a.swap = a.swap.filter(w => w.from !== from);
    a.swap.push({ from, to });
  }

  // 이 수업에 걸린 예외 하나를 되돌린다
  function undo(a, id) {
    a.remove = a.remove.filter(x => x !== id);
    a.add = a.add.filter(x => x !== id);
    a.swap = a.swap.filter(w => w.from !== id && w.to !== id);
  }

  function clearExceptions(a) { a.remove = []; a.add = []; a.swap = []; }

  function deleteLesson(pan, id) {
    pan.lessons = pan.lessons.filter(l => l.id !== id);
    for (const c of pan.classes) c.lessons = c.lessons.filter(x => x !== id);
    for (const a of Object.values(pan.assign)) {
      for (const w of a.swap) if (w.from === id && w.to !== id && !a.add.includes(w.to)) a.add.push(w.to);
      a.swap = a.swap.filter(w => w.from !== id && w.to !== id);
      a.remove = a.remove.filter(x => x !== id);
      a.add = a.add.filter(x => x !== id);
    }
  }

  function deleteClass(pan, id) {
    pan.classes = pan.classes.filter(c => c.id !== id);
    for (const a of Object.values(pan.assign)) {
      a.classes = a.classes.filter(c => c !== id);
      prune(pan, a);
    }
  }

  // 경고: 한 학생의 수업 시간이 겹침 / 학생 없는 수업 / 반 없는 학생
  function warnings(pan, students) {
    const over = [];
    for (const s of students) {
      if (!s.active) continue;
      const ls = studentLessons(pan, s.id);
      for (let i = 0; i < ls.length; i++)
        for (let j = i + 1; j < ls.length; j++) if (overlapT(ls[i], ls[j])) over.push({ student: s, a: ls[i], b: ls[j] });
    }
    const att = lessonStudents(pan, students);
    return {
      over,
      empty: pan.lessons.filter(l => !att[l.id].length).sort(byTime),
      noClass: students.filter(s => s.active && !(pan.assign[s.id] && pan.assign[s.id].classes.length)),
    };
  }

  function nextId(prefix, list, width) {
    const n = Math.max(0, ...list.map(x => +String(x.id).slice(prefix.length) || 0)) + 1;
    return prefix + String(n).padStart(width, '0');
  }

  // 새 학기: 판을 통째로 복사 (수업·반·학생 배정까지, 학생 목록은 판끼리 같이 씀)
  function copyPan(data, src) {
    const p = JSON.parse(JSON.stringify(src));
    p.id = nextId('P', data.pans, 1);
    p.name = src.name + ' 복사';
    p.status = '작성 중';
    data.pans.push(p);
    return p;
  }

  // '사용 중'은 한 판만: 하나를 사용 중으로 하면 나머지는 작성 중으로
  function setStatus(data, pan, status) {
    if (status === '사용 중') for (const p of data.pans) if (p !== pan && p.status === '사용 중') p.status = '작성 중';
    pan.status = status;
  }

  // 학생 삭제: 모든 판의 배정까지 지운다
  function deleteStudent(data, sid) {
    data.students = data.students.filter(s => s.id !== sid);
    for (const p of data.pans) delete p.assign[sid];
  }

  // 신규생: 다른 학생의 반·예외를 모든 판에서 그대로 복사
  function copyAssign(data, from, to) {
    for (const p of data.pans) {
      p.assign[to] = p.assign[from] ? JSON.parse(JSON.stringify(p.assign[from])) : { classes: [], remove: [], add: [], swap: [] };
    }
  }

  const api = {
    DAYS, byTime, studentLessons, lessonStudents, hm, baseIds, prune, setClass, addLesson, removeLesson,
    swapLesson, undo, clearExceptions, deleteLesson, deleteClass, warnings, nextId, copyPan, setStatus, deleteStudent, copyAssign,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.TT = api;
})(this);
