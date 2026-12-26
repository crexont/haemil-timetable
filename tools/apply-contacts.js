// private/contacts.json(tools/contacts.py 결과)의 성 이름·전화번호를 학생에 넣는다.
// node tools/apply-contacts.js <웹 앱 주소>   → 시트의 지금 데이터에 넣고 저장 (수정용 비밀번호는 실행할 때 물음)
// node tools/apply-contacts.js <json 파일>     → 그 파일에 넣음 (로컬 확인용)
// 번호(S001…)가 같고, 지금 이름이 성 뺀 이름이거나 이미 성 이름일 때만 넣는다. 아니면 건너뛰고 알려 준다.
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const target = process.argv[2];
if (!target) { console.log('쓰는 법: node tools/apply-contacts.js <웹 앱 주소 | json 파일>'); process.exit(1); }
const C = JSON.parse(fs.readFileSync(path.join(__dirname, '../private/contacts.json'), 'utf8'));

function apply(data) {
  let n = 0; const skip = [];
  for (const s of data.students) {
    const c = C[s.id];
    if (!c) continue;
    if (s.name !== c.full && !c.full.endsWith(s.name)) { skip.push(`${s.id} ${s.name} ≠ ${c.full}`); continue; }
    s.name = c.full;
    if (c.phone && !s.phone) s.phone = c.phone;
    if (c.parent && !s.parent) s.parent = c.parent;
    n++;
  }
  return { n, skip };
}
const report = r => console.log(`넣음 ${r.n}명` + (r.skip.length ? `, 건너뜀 ${r.skip.length}명:\n  ` + r.skip.join('\n  ') : ''));

if (!/^https?:/.test(target)) {
  const data = JSON.parse(fs.readFileSync(target, 'utf8'));
  report(apply(data));
  fs.writeFileSync(target, JSON.stringify(data, null, 1));
} else {
  const api = body => fetch(target, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(r => r.json());
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question('수정용 비밀번호: ', async pw => {
    rl.close();
    const cur = await api({ action: 'load', pw });
    if (!cur.ok || cur.role !== 'edit') { console.log('실패:', cur.error || '수정용 비밀번호가 아니에요.'); process.exit(1); }
    const r = apply(cur.data);
    report(r);
    const s = await api({ action: 'save', pw, rev: cur.rev, data: cur.data });
    console.log(s.ok ? `저장했어요 (판 번호 ${s.rev})` : `저장 실패: ${s.message || s.error}`);
    process.exit(s.ok ? 0 : 1);
  });
}
