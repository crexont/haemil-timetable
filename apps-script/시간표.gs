// 강서해밀 시간표 — 구글 시트 저장용 Apps Script 웹 앱
// 시트에 묶인(컨테이너) 스크립트로 붙여 넣고, 웹 앱으로 배포한다 (실행: 나, 액세스: 모든 사용자).
// 비밀번호는 [프로젝트 설정 → 스크립트 속성]에만 둔다: VIEW_PW(보기용), EDIT_PW(수정용).
// 요청은 POST 본문(JSON, Content-Type: text/plain)으로만 받는다. 비밀번호가 틀리면 데이터를 한 줄도 주지 않는다.
const VERSION = 3;
const TAB = '데이터';      // A1 = 판 번호(rev), A2부터 = JSON 조각
const CHUNK = 40000;       // 시트 칸 하나에 5만 자까지 들어감

function doGet() {
  return out_({ ok: true, version: VERSION, message: '시간표 데이터는 비밀번호와 함께 POST로만 받아요.' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: '요청 형식이 잘못됐어요.' }); }
  const role = roleOf_(req.pw);
  if (!role) {
    Utilities.sleep(1500); // 비밀번호 마구 넣어 보기를 느리게
    return out_({ ok: false, error: '비밀번호가 틀렸어요.' });
  }
  if (req.action === 'load') {
    const st = read_();
    // 전화번호는 수정용 비밀번호에만 준다
    if (role === 'view' && st.data) st.data.students.forEach(s => { delete s.phone; delete s.parent; });
    return out_({ ok: true, role: role, rev: st.rev, data: st.data });
  }
  if (req.action === 'save') {
    if (role !== 'edit') return out_({ ok: false, error: '보기용 비밀번호로는 고칠 수 없어요.' });
    const d = req.data;
    if (!d || !Array.isArray(d.students) || !Array.isArray(d.pans) || !d.pans.length) {
      return out_({ ok: false, error: '데이터 형식이 잘못됐어요.' });
    }
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return out_({ ok: false, error: '다른 저장이 진행 중이에요. 잠시 뒤 다시 저장하세요.' });
    try {
      const st = read_();
      if (req.rev !== st.rev) {
        return out_({ ok: false, error: 'conflict', message: '다른 사람이 먼저 수정했어요. 새로 불러오세요.', rev: st.rev });
      }
      write_(d, st.rev + 1);
      return out_({ ok: true, rev: st.rev + 1 });
    } finally {
      lock.releaseLock();
    }
  }
  return out_({ ok: false, error: '모르는 요청이에요.' });
}

function roleOf_(pw) {
  if (typeof pw !== 'string' || !pw) return null;
  const p = PropertiesService.getScriptProperties();
  const edit = p.getProperty('EDIT_PW'), view = p.getProperty('VIEW_PW');
  if (edit && pw === edit) return 'edit';
  if (view && pw === view) return 'view';
  return null;
}

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(TAB) || ss.insertSheet(TAB);
}

function read_() {
  const sh = sheet_();
  const n = sh.getLastRow();
  if (!n) return { rev: 0, data: null };
  const col = sh.getRange(1, 1, n, 1).getValues().map(r => String(r[0]));
  const json = col.slice(1).map(s => s.slice(1)).join(''); // 조각마다 앞에 붙인 'j'를 뗀다
  return { rev: Number(col[0]) || 0, data: json ? JSON.parse(json) : null };
}

function write_(data, rev) {
  const sh = sheet_();
  const json = JSON.stringify(data);
  const rows = [[rev]];
  // '='로 시작하는 조각이 수식으로 읽히지 않게 앞에 'j'를 붙인다
  for (let i = 0; i < json.length; i += CHUNK) rows.push(['j' + json.slice(i, i + CHUNK)]);
  sh.clearContents();
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
