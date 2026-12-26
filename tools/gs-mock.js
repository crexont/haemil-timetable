// Code.gs를 node에서 돌리기 위한 가짜 Apps Script 환경 (시험·로컬 확인용)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function load(props = { VIEW_PW: 'view-pw', EDIT_PW: 'edit-pw' }) {
  const cells = [];
  const lock = { held: false };
  const sheet = {
    getLastRow: () => cells.length,
    getRange: (r, c, n) => ({
      getValues: () => cells.slice(r - 1, r - 1 + n).map(v => [v]),
      setValues: rows => rows.forEach((x, i) => { cells[r - 1 + i] = x[0]; }),
    }),
    clearContents: () => { cells.length = 0; },
  };
  const ctx = {
    JSON, Number, String, Array,
    Utilities: { sleep() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !lock.held && (lock.held = true), releaseLock: () => { lock.held = false; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => s }) },
    SpreadsheetApp: { getActive: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }) },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
  return {
    cells, lock,
    get: () => JSON.parse(ctx.doGet()),
    post: body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })),
  };
};
