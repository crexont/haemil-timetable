// 고치기 함수 시험 (가짜 이름 예시 데이터로). node tools/test.js
const assert = require('assert');
const TT = require('../js/timetable.js');
const fresh = () => JSON.parse(JSON.stringify(require('../data/sample.json')));
const ids = (pan, sid) => TT.studentLessons(pan, sid).map(l => l.id);

let D = fresh(), P = D.pans[0];
// 반 수업이 있는 학생 하나
const s = D.students.find(x => P.assign[x.id].classes.length && !P.assign[x.id].remove.length && !P.assign[x.id].swap.length);
const a = P.assign[s.id];
const base = [...TT.baseIds(P, a)];
const other = P.lessons.find(l => !base.includes(l.id) && !a.add.includes(l.id));

TT.removeLesson(P, a, base[0]);
assert(!ids(P, s.id).includes(base[0]), '빼기');
TT.addLesson(P, a, base[0]);
assert(ids(P, s.id).includes(base[0]) && !a.remove.length, '빼기 취소는 다시 추가');
TT.swapLesson(P, a, base[0], other.id);
assert(!ids(P, s.id).includes(base[0]) && ids(P, s.id).includes(other.id), '바꾸기');
TT.undo(a, other.id);
assert(ids(P, s.id).includes(base[0]) && !ids(P, s.id).includes(other.id), '바꾸기 되돌리기');
TT.addLesson(P, a, other.id);
assert(ids(P, s.id).includes(other.id), '추가');
TT.clearExceptions(a);
assert.deepStrictEqual(ids(P, s.id).sort(), [...TT.baseIds(P, a)].sort(), '예외 모두 되돌리기');

// 반을 빼면 그 반 예외는 정리되고, 바꾸기는 추가로 남는다
const cls = P.classes.find(c => c.id === a.classes[0]);
TT.swapLesson(P, a, cls.lessons[0], other.id);
TT.removeLesson(P, a, cls.lessons[1] || cls.lessons[0]);
TT.setClass(P, a, cls.subject, null);
assert(!a.classes.includes(cls.id) && !a.swap.length && !a.remove.length && a.add.includes(other.id), '반 빼기 정리');

// 수업 삭제: 반·예외 어디에도 남지 않는다
D = fresh(); P = D.pans[0];
const L = P.lessons.find(l => TT.lessonStudents(P, D.students)[l.id].length > 3);
TT.deleteLesson(P, L.id);
assert(!P.lessons.some(l => l.id === L.id));
assert(!JSON.stringify(P.classes).includes(`"${L.id}"`) && !JSON.stringify(P.assign).includes(`"${L.id}"`));

// 반 삭제
const C = P.classes[0];
TT.deleteClass(P, C.id);
assert(!JSON.stringify(P.assign).includes(`"${C.id}"`));

// 경고: 같은 시간 수업을 하나 더 넣으면 겹침이 나온다
D = fresh(); P = D.pans[0];
const w0 = TT.warnings(P, D.students).over.length;
const t = D.students[0], tl = TT.studentLessons(P, t.id)[0];
P.lessons.push({ ...tl, id: TT.nextId('L', P.lessons, 3), label: '시험' });
TT.addLesson(P, P.assign[t.id], P.lessons.at(-1).id);
assert.strictEqual(TT.warnings(P, D.students).over.length, w0 + 1, '겹침 경고');
assert.strictEqual(TT.nextId('S', [{ id: 'S009' }, { id: 'S079' }], 3), 'S080');

// 판 복사: 내용은 같고 따로 바뀐다, 사용 중은 한 판만
{
  const D2 = fresh(), P1 = D2.pans[0];
  TT.setStatus(D2, P1, '사용 중');
  const P2 = TT.copyPan(D2, P1);
  assert(P2.id !== P1.id && P2.status === '작성 중' && D2.pans.length === 2, '판 복사');
  assert.deepStrictEqual(P2.lessons, P1.lessons);
  P2.lessons[0].start = '09:00';
  P2.assign[D2.students[0].id].classes = [];
  assert(P1.lessons[0].start !== '09:00' && P1.assign[D2.students[0].id].classes.length, '복사한 판을 고쳐도 원래 판은 그대로');
  TT.setStatus(D2, P2, '사용 중');
  assert.deepStrictEqual(D2.pans.map(p => p.status), ['작성 중', '사용 중'], '사용 중은 한 판만');
}
// 신규생 시간표 복사, 학생 삭제
{
  const D3 = fresh(); TT.copyPan(D3, D3.pans[0]);
  const src = D3.students.find(x => D3.pans[0].assign[x.id].swap.length) || D3.students[0];
  D3.students.push({ id: 'S999', name: '새', grade: src.grade, active: true });
  TT.copyAssign(D3, src.id, 'S999');
  for (const p of D3.pans) assert.deepStrictEqual(ids(p, 'S999'), ids(p, src.id), '시간표 복사');
  D3.pans[0].assign.S999.classes = [];
  assert(D3.pans[0].assign[src.id].classes.length, '복사한 뒤 고쳐도 원래 학생은 그대로');
  TT.deleteStudent(D3, src.id);
  assert(!D3.students.some(x => x.id === src.id) && D3.pans.every(p => !p.assign[src.id]), '학생 삭제');
}
console.log('고치기 시험 모두 통과');
