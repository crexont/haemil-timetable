// 처음 한 번: private/data.json을 구글 시트(웹 앱)로 올린다. 수정용 비밀번호는 실행할 때 묻는다.
// node tools/upload.js <웹 앱 주소> [--force]   (--force: 시트에 이미 데이터가 있어도 덮어씀)
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const [url, flag] = process.argv.slice(2);
if (!url) { console.log('쓰는 법: node tools/upload.js <웹 앱 주소> [--force]'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../private/data.json'), 'utf8'));
const api = body => fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).then(r => r.json());

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('수정용 비밀번호: ', async pw => {
  rl.close();
  const cur = await api({ action: 'load', pw });
  if (!cur.ok) { console.log('실패:', cur.error); process.exit(1); }
  if (cur.role !== 'edit') { console.log('수정용 비밀번호가 아니에요.'); process.exit(1); }
  if (cur.data && flag !== '--force') {
    console.log(`시트에 이미 데이터가 있어요 (학생 ${cur.data.students.length}명, 판 번호 ${cur.rev}). 덮어쓰려면 --force를 붙이세요.`);
    process.exit(1);
  }
  const r = await api({ action: 'save', pw, rev: cur.rev, data });
  console.log(r.ok ? `올렸어요: 학생 ${data.students.length}명, 판 번호 ${r.rev}` : `실패: ${r.message || r.error}`);
  process.exit(r.ok ? 0 : 1);
});
