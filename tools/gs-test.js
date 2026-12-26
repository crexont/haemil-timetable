// apps-script/시간표.gs를 가짜 시트로 시험한다. node tools/gs-test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const gs = require('./gs-mock.js')();
const { cells, post } = gs;
const ctx = { doGet: gs.get, doPost: e => post(e.postData.contents) };

const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/sample.json'), 'utf8'));
const someName = data.students[0].name;

// 비밀번호 없이 열면 학생 이름이 없다
assert(!JSON.stringify(ctx.doGet()).includes(someName));
assert.deepStrictEqual(post({ action: 'load' }).ok, false);
assert.deepStrictEqual(post({ action: 'load', pw: 'wrong' }).ok, false);
assert.strictEqual(post({ action: 'load', pw: 'view-pw' }).data, null, '처음엔 비어 있음');

// 수정용으로 저장 → 보기용으로 읽기
assert.deepStrictEqual(post({ action: 'save', pw: 'edit-pw', rev: 0, data }), { ok: true, rev: 1 });
const got = post({ action: 'load', pw: 'view-pw' });
assert.strictEqual(got.role, 'view');
assert.strictEqual(got.rev, 1);
assert.deepStrictEqual(post({ action: 'load', pw: 'edit-pw' }).data, data, '쪼개 저장해도 그대로');
assert(cells.slice(1).every(c => c.startsWith('j')));

// 틀린 비밀번호로 저장하거나 읽으면 데이터 없음
const bad = post({ action: 'save', pw: 'nope', rev: 1, data });
assert(!bad.ok && !JSON.stringify(bad).includes(someName));

// 보기용 비밀번호로 수정하면 거절
const v = post({ action: 'save', pw: 'view-pw', rev: 1, data });
assert(!v.ok && /보기용/.test(v.error));
assert.strictEqual(post({ action: 'load', pw: 'edit-pw' }).rev, 1, '거절된 저장은 아무것도 안 바꿈');

// 동시 수정: 같은 rev에서 두 사람이 저장하면 두 번째는 충돌
const a = JSON.parse(JSON.stringify(data)); a.students[0].grade = 'A';
const b = JSON.parse(JSON.stringify(data)); b.students[0].grade = 'B';
assert.deepStrictEqual(post({ action: 'save', pw: 'edit-pw', rev: 1, data: a }), { ok: true, rev: 2 });
const c = post({ action: 'save', pw: 'edit-pw', rev: 1, data: b });
assert.strictEqual(c.error, 'conflict');
assert.strictEqual(post({ action: 'load', pw: 'edit-pw' }).data.students[0].grade, 'A', '먼저 저장한 것이 남음');

// 다른 저장이 잠금을 쥐고 있으면 기다리라고 함, 형식이 틀린 데이터는 거절
gs.lock.held = true;
assert(/진행 중/.test(post({ action: 'save', pw: 'edit-pw', rev: 2, data }).error));
gs.lock.held = false;
assert(!post({ action: 'save', pw: 'edit-pw', rev: 2, data: { students: [] } }).ok);
assert(!ctx.doPost({ postData: { contents: '{깨짐' } }).ok);

// 전화번호는 보기용에 안 준다
{
  const cur = post({ action: 'load', pw: 'edit-pw' });
  const d2 = cur.data; d2.students[0].phone = '010-0000-0000'; d2.students[0].parent = '010-1111-1111';
  assert(post({ action: 'save', pw: 'edit-pw', rev: cur.rev, data: d2 }).ok);
  assert(!JSON.stringify(post({ action: 'load', pw: 'view-pw' })).includes('010-'), '보기용엔 전화번호 없음');
  assert.strictEqual(post({ action: 'load', pw: 'edit-pw' }).data.students[0].parent, '010-1111-1111');
}
console.log('시간표.gs 시험 모두 통과 (VERSION ' + ctx.doGet().version + ')');
