// 계산한 개인 시간표가 원본 개인 시트와 칸 단위로 같은지 비교한다.
// node tools/check.js [data.json] [raw.json]   (기본: private/data.json, private/raw.json)
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const TT = require('../js/timetable.js');

const dir = path.join(__dirname, '..', 'private');
const data = JSON.parse(fs.readFileSync(process.argv[2] || path.join(dir, 'data.json'), 'utf8'));
const raw = JSON.parse(fs.readFileSync(process.argv[3] || path.join(dir, 'raw.json'), 'utf8'));
const pan = data.pans[0];
const key = x => `${x.day} ${x.start}-${x.end} ${x.name}`;

let bad = 0;
for (const s of data.students) {
  const got = TT.studentLessons(pan, s.id).map(key).sort();
  const want = raw[s.id].map(key).sort();
  const extra = got.filter(k => !want.includes(k));
  const miss = want.filter(k => !got.includes(k));
  if (extra.length || miss.length || got.length !== want.length) {
    bad++;
    console.log(`${s.id}: 더 나옴 [${extra}] 빠짐 [${miss}]`);
  }
}

// 수업 시간을 하나 바꾸면 개인별과 통합이 함께 바뀐다
const l = pan.lessons.find(x => TT.lessonStudents(pan, data.students)[x.id].length);
const who = TT.lessonStudents(pan, data.students)[l.id][0];
l.start = '06:00';
assert(TT.studentLessons(pan, who.id).some(x => x.id === l.id && x.start === '06:00'));
assert(TT.lessonStudents(pan, data.students)[l.id].includes(who));

console.log(bad ? `다른 학생 ${bad}명` : `${data.students.length}명 모두 원본과 같음`);
process.exit(bad ? 1 : 0);
