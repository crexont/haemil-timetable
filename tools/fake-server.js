// 로컬 확인용 가짜 웹 앱: Code.gs를 그대로 돌린다. 비밀번호는 시험용 view-pw / edit-pw.
// node tools/fake-server.js  → http://127.0.0.1:8767  (사이트는 http://127.0.0.1:8766/?api=http://127.0.0.1:8767)
const http = require('http');
const gs = require('./gs-mock.js')();
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'GET') return res.end(JSON.stringify(gs.get()));
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => res.end(JSON.stringify(gs.post(body))));
}).listen(8767, '127.0.0.1', () => console.log('가짜 웹 앱 http://127.0.0.1:8767'));
