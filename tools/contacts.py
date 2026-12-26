# 연락처 엑셀에서 학생 성 이름·학생 전화·부모 전화를 찾아 private/data.json 학생에 붙일 후보를 만든다.
# python tools/contacts.py  → private/contacts.json(맞춘 결과), private/contacts-report.md(확인할 것)
# 결과는 private/에만 둔다 (실제 이름·전화번호).
import json, re, sys, openpyxl
sys.stdout.reconfigure(encoding='utf-8')
SRC = 'private/연락처.xlsx'
# 믿는 순서: 연락처(지금 명단) > 신규 > 출석부
SHEETS = ['연락처', '신규', '출석부(첨삭)', '출석부(영어)', '출석부(국과)']

def phone(v):
    if v is None: return ''
    s = str(v).strip()
    m = re.search(r'01\d[.\- ]?\d{3,4}[.\- ]?\d{4}', s)
    if not m: return ''
    d = re.sub(r'\D', '', m.group())
    p = f'{d[:3]}-{d[3:-4]}-{d[-4:]}'
    note = s[m.end():].strip()  # 예: (부)
    return p + (' ' + note if note else '')

def rows():
    wb = openpyxl.load_workbook(SRC, data_only=True)
    for rank, name in enumerate(SHEETS):
        ws = wb[name]
        hdr = next(r for r in ws.iter_rows(min_row=1, max_row=4) if any(c.value == '이름' for c in r))
        vals = [c.value for c in hdr]
        for i, v in enumerate(vals):
            if v != '이름': continue
            g0 = max(j for j in range(i) if vals[j] == '학년')
            ic, ip = vals.index('연락처', i), vals.index('부모님', i)
            for r in ws.iter_rows(min_row=hdr[0].row + 1, values_only=True):
                full = str(r[i] or '').strip()
                if not re.fullmatch(r'[가-힣]{2,4}', full): continue
                grade = next((str(r[j]).strip() for j in range(g0, i) if r[j] and re.fullmatch(r'[초중고]\d', str(r[j]).strip())), '')
                yield dict(full=full, grade=grade, phone=phone(r[ic]), parent=phone(r[ip]), src=name, rank=rank)

def main():
    D = json.load(open('private/data.json', encoding='utf-8'))
    cands = list(rows())
    out, report = {}, []
    for s in D['students']:
        def fits(c):
            return c['full'] == s['name'] or c['full'][1:] == s['name'] or c['full'][2:] == s['name']
        m = [c for c in cands if fits(c)]
        same = [c for c in m if c['grade'] == s['grade']]
        pool = same or m
        top = min((c['rank'] for c in pool), default=0)
        pool = [c for c in pool if c['rank'] == top]  # 지금 명단(앞 시트)에 있는 사람을 믿는다
        people = sorted({c['full'] for c in pool})
        if len(people) != 1:
            report.append(f"- {s['id']} {s['name']}({s['grade']}): " + ('못 찾음' if not people else '여러 명: ' + ', '.join(sorted({c['full'] + '(' + c['grade'] + ')' for c in pool}))))
            continue
        best = sorted([c for c in pool if c['full'] == people[0]], key=lambda c: c['rank'])
        ph = next((c['phone'] for c in best if c['phone']), '')
        pa = next((c['parent'] for c in best if c['parent']), '')
        out[s['id']] = dict(full=people[0], phone=ph, parent=pa)
        if not same: report.append(f"- {s['id']} {s['name']}({s['grade']}) → {people[0]}: 학년이 다름 ({', '.join(sorted({c['grade'] for c in best}))}), 이름만 보고 맞춤")
        if not ph or not pa: report.append(f"- {s['id']} {people[0]}({s['grade']}): " + ' · '.join(x for x, y in (('학생 번호 없음', ph), ('부모 번호 없음', pa)) if not y))
    json.dump(out, open('private/contacts.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open('private/contacts-report.md', 'w', encoding='utf-8').write(f"맞춤 {len(out)}/{len(D['students'])}명\n\n" + '\n'.join(report) + '\n')
    print(f"맞춤 {len(out)}/{len(D['students'])}명, 확인할 것 {len(report)}줄")

if __name__ == "__main__": main()
