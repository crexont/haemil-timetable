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

  const api = { DAYS, byTime, studentLessons, lessonStudents, hm };
  if (typeof module !== 'undefined') module.exports = api;
  else root.TT = api;
})(this);
