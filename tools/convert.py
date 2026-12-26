"""원본 엑셀(private/시간표.xlsx)을 시간표 데이터로 바꾼다.

python tools/convert.py
  → private/raw.json   개인 시트에서 그대로 읽은 수업 (비교용)
  → private/data.json  판·수업·반·학생 데이터
  → private/report.md  통합 시트와 다른 곳, 반·예외 목록
학생 배정은 개인 시트 기준, 통합 시트(261216)는 반 이름(칸 이름)을 붙이는 데만 쓴다.
"""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'private' / '시간표.xlsx'
OUT = ROOT / 'private'
PERSONAL = ['MA', 'MB', 'MC', 'MD', 'H1A', 'H1B', 'H1수학단과', 'H2남+수학단과', 'H2여', 'H3']
TOTAL = '261216'
DAYS = '월화수목금토'

# 개인 시트 표시 이름 → 통합 시트 과목 열
COL_OF = {
    '수학': '수학', '수학 클리닉': '수문풀', '수클': '수문풀', '수학 WT': 'TEST',
    '영어': '영어', '영어 클리닉': '영문풀', 'L-ing': '영문풀',
    '국어': '국어', '과학': '과학', '물리': '과학', '통합 과학': '과학', '과학 클리닉': '과학',
}
FAMILY = {'수학': '수학', '수문풀': '수학', 'TEST': '수학', '영어': '영어', '영문풀': '영어',
          '국어': '국어', '과학': '과학', '기타': '기타'}
MAIN_COL = {'수학': '수학', '영어': '영어', '국어': '국어', '과학': '과학'}


def hm(text, day):
    """'7:00', '700', '10' → '19:00' (원본엔 오전/오후가 없음: 평일은 모두 오후, 토요일은 9시 전만 오후)."""
    t = text.strip().replace(':', '')
    if not t:
        return None
    h, m = (int(t[:-2]), int(t[-2:])) if len(t) > 2 else (int(t), 0)
    if (day != '토' and h < 12) or (day == '토' and h < 9):
        h += 12
    return f'{h:02d}:{m:02d}'


def span(text, day):
    """'4:30\\n-5:20', '12:30\\n1:30', '3:40-4:30' → ('16:30', '17:20')."""
    parts = re.split(r'-|\n', re.sub(r'\s*\n\s*-?', '-', str(text).strip()), maxsplit=1)
    if len(parts) != 2:
        return None
    return hm(parts[0], day), hm(parts[1], day)


def paren_time(text, day):
    """'수클\\n(700\\n-750)' → ('19:00','19:50'), '(-930)' → (None,'21:30'), '(840-)' → ('20:40', None)."""
    m = re.search(r'\(([\d:\s\n-]+)\)', text)
    if not m:
        return None, None
    a, _, b = re.sub(r'\s', '', m.group(1)).partition('-')
    return hm(a, day), hm(b, day)


def clean_name(text):
    return ' '.join(re.sub(r'\([^)]*\)', '', text).split())


def mins(t):
    h, m = t.split(':')
    return int(h) * 60 + int(m)


def overlap(a, b):
    return min(mins(a[1]), mins(b[1])) - max(mins(a[0]), mins(b[0]))


class Sheet:
    """병합 칸은 범위 전체에 같은 값이 있는 것으로 읽는다."""
    def __init__(self, ws):
        self.ws = ws
        self.merge = {}
        for r in ws.merged_cells.ranges:
            for row in range(r.min_row, r.max_row + 1):
                for col in range(r.min_col, r.max_col + 1):
                    self.merge[(row, col)] = r

    def val(self, row, col):
        r = self.merge.get((row, col))
        if r:
            row, col = r.min_row, r.min_col
        v = self.ws.cell(row, col).value
        return None if v is None or str(v).strip() == '' else str(v)

    def anchor(self, row, col):
        """병합의 첫 칸이면 (행 끝, 열 끝), 병합 안의 나머지 칸이면 None."""
        r = self.merge.get((row, col))
        if not r:
            return row, col
        return (r.max_row, r.max_col) if (r.min_row, r.min_col) == (row, col) else None


def read_personal(wb):
    students = []
    for name in PERSONAL:
        sh = Sheet(wb[name])
        ws = sh.ws
        for row in ws.iter_rows():
            for c in row:
                v = c.value
                if not (isinstance(v, str) and '강서해밀 시간표_' in v) or sh.anchor(c.row, c.column) is None:
                    continue
                r0, c0 = c.row, c.column
                grade = v.split('_')[-1].strip()
                cend = None
                for col in range(c0 + 1, c0 + 12):
                    nv = sh.val(r0, col)
                    if nv and re.fullmatch(r'\[.+\]', nv.strip()):
                        sname = nv.strip()[1:-1].strip()
                        a = sh.anchor(r0, col)
                        cend = sh.merge[(r0, col)].max_col if (r0, col) in sh.merge else col
                        break
                assert cend, f'{name}!{c.coordinate} 이름 칸 없음'
                hr = next(r for r in range(r0 + 1, r0 + 5) if '요일' in (sh.val(r, c0) or ''))
                daycol, satcol = {}, None
                for col in range(c0 + 1, cend + 1):
                    hv = (sh.val(hr, col) or '').strip()
                    if hv in DAYS:
                        daycol[col] = hv
                    elif '요일' in hv:
                        satcol = col
                rows = []
                for r in range(hr + 1, hr + 12):
                    if (sh.val(r, c0) or '').strip().startswith('*'):
                        break
                    rows.append(r)
                else:
                    raise AssertionError(f'{name} {sname} 끝 줄 없음')
                entries = []
                for col, day in daycol.items():
                    tcol = satcol if day == '토' else c0
                    for r in rows:
                        a = sh.anchor(r, col)
                        cv = sh.val(r, col)
                        if a is None or not cv:
                            continue
                        rlast = min(a[0], rows[-1])
                        t1 = span(sh.val(r, tcol), day) if sh.val(r, tcol) else None
                        t2 = span(sh.val(rlast, tcol), day) if sh.val(rlast, tcol) else None
                        ps, pe = paren_time(cv, day)
                        start = ps or (t1 and t1[0])
                        end = pe or (t2 and t2[1]) or (t1 and t1[1])
                        assert start and end, f'{name}!{ws.cell(r, col).coordinate} 시간 모름'
                        entries.append({'day': day, 'start': start, 'end': end, 'name': clean_name(cv),
                                        'cell': f'{name}!{ws.cell(r, col).coordinate}'})
                students.append({'sheet': name, 'name': sname, 'grade': grade, 'entries': entries})
    return students


def read_total(wb):
    sh = Sheet(wb[TOTAL])
    ws = sh.ws
    day_of, col_of = {}, {}
    for col in range(2, ws.max_column + 1):
        d = sh.val(1, col)
        if d in DAYS:
            day_of[col] = d
        s = sh.val(2, col)
        if s:
            col_of[col] = s.strip()
    satcol = next(c for c in range(2, ws.max_column + 1) if day_of.get(c) == '토')  # 토요일 첫 열 = 시간 열
    cells = []
    for r in range(3, ws.max_row + 1):
        for col in range(2, ws.max_column + 1):
            if col == satcol or col not in col_of:
                continue
            a = sh.anchor(r, col)
            v = ws.cell(r, col).value
            if a is None or v is None or not str(v).strip():
                continue
            day = day_of[col]
            tcol = satcol if day == '토' else 1
            t1, t2 = span(sh.val(r, tcol), day), span(sh.val(a[0], tcol), day)
            ps, pe = paren_time(str(v), day)
            tm = (ps or t1[0], pe or t2[1])
            # 가로로 두 과목 열을 덮는 병합(예: 수문풀+영문풀)은 열마다 칸을 만든다
            for sub in sorted({col_of[c] for c in range(col, a[1] + 1) if c in col_of}):
                for tok in split_label(str(v)):
                    cells.append({'day': day, 'col': sub, 'start': tm[0], 'end': tm[1], 'raw': tok,
                                  'label': '' if '보강' in tok else re.sub(r'\(.*?\)', '', tok).strip(),
                                  'cell': f'{TOTAL}!{ws.cell(r, col).coordinate}'})
    # 통합 시간표의 시간 줄 (평일: A열, 토요일: 토요일 시간 열)
    rows = {}
    for key, tcol, day in (('weekday', 1, '월'), ('sat', satcol, '토')):
        seen = []
        for r in range(3, ws.max_row + 1):
            v = sh.val(r, tcol)
            t = v and span(v, day)
            if t and list(t) not in seen:
                seen.append(list(t))
        rows[key] = seen
    return cells, rows


def split_label(v):
    toks = []
    for line in [x.strip() for x in v.split('\n') if x.strip()]:
        if line.startswith('(') and toks and not toks[-1].endswith(')'):
            toks[-1] += line  # '정시과학\n(840-1000)'
        else:
            toks.append(line)
    return toks


def grade_ok(label, grade):
    m = re.search(r'(중|고)(\d)?', label)
    if not m and re.fullmatch(r'[A-D]+', label):
        m = re.match(r'(중)()', '중')  # A·B·C·D·ABC는 중등 반
    if not m:
        return 2 if label else 0
    if m.group(2):
        return 3 if grade == m.group(1) + m.group(2) else 0
    return 2 if grade.startswith(m.group(1)) or (m.group(1) == '중' and grade.startswith('초')) else 0


def match(entry, grade, cells):
    """개인 수업 → 통합 칸. (라벨, 메모) 라벨 ''이면 통합에 맞는 반 이름이 없음."""
    col = COL_OF.get(entry['name'], '기타')
    if col == '기타':
        return col, '', None
    here = [c for c in cells if c['day'] == entry['day'] and c['col'] == col
            and overlap((c['start'], c['end']), (entry['start'], entry['end'])) > 0]
    good = sorted(((grade_ok(c['raw'], grade) if c['label'] else 0,
                    overlap((c['start'], c['end']), (entry['start'], entry['end'])), c) for c in here),
                  key=lambda x: (x[0], x[1]), reverse=True)
    if good and good[0][0] > 0:
        return col, good[0][2]['label'], None
    seen = ', '.join(sorted({c['raw'] for c in here})) or '빈칸'
    return col, '', f'통합의 그 시간 {col} 칸: {seen}'


def build(students, cells):
    lessons, lesson_id = [], {}
    issues = []
    for i, s in enumerate(students, 1):
        s['id'] = f'S{i:03d}'
        s['actual'] = []
        for e in s['entries']:
            col, label, note = match(e, s['grade'], cells)
            key = (e['day'], e['start'], e['end'], col, e['name'], label)
            if key not in lesson_id:
                lesson_id[key] = f'L{len(lessons) + 1:03d}'
                lessons.append({'id': lesson_id[key], 'day': e['day'], 'start': e['start'], 'end': e['end'],
                                'col': col, 'label': label, 'name': e['name']})
            s['actual'].append(lesson_id[key])
            if note and col != '기타':
                issues.append((e['day'], e['start'], e['end'], col, e['name'], note, s))
    L = {l['id']: l for l in lessons}

    # 반: (과목 묶음, 통합 칸 이름, 단과 여부)로 묶고, 반 학생 절반 넘게 듣는 수업을 반 수업으로 삼는다
    members = defaultdict(list)
    for s in students:
        fams = {FAMILY[L[x]['col']] for x in s['actual']} - {'기타'}
        s['classes'] = []
        for fam in sorted(fams):
            mine = [L[x] for x in s['actual'] if FAMILY[L[x]['col']] == fam]
            labels = Counter(l['label'] for l in mine if l['col'] == MAIN_COL[fam] and l['label']) \
                or Counter(l['label'] for l in mine if l['label'])
            label = labels.most_common(1)[0][0] if labels else s['grade']
            key = (fam, label, len(fams) == 1)
            members[key].append(s)
    classes = []
    for (fam, label, dangwa), ss in sorted(members.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2])):
        # 자습·점심 같은 '기타'도 반 학생 대부분이 들으면 반 수업에 넣는다
        cnt = Counter(x for s in ss for x in set(s['actual']) if FAMILY[L[x]['col']] in (fam, '기타'))
        cid = f'C{len(classes) + 1:02d}'
        les = sorted((x for x, n in cnt.items() if n * 2 > len(ss)), key=lambda x: order(L[x]))
        classes.append({'id': cid, 'name': f'{fam} {label}' + (' 단과' if dangwa else ''), 'subject': fam,
                        'lessons': les})
        for s in ss:
            s['classes'].append(cid)
    C = {c['id']: c for c in classes}

    # 예외 = 실제 수업과 반 수업의 차이. 같은 요일·같은 과목 열끼리는 바꾸기로 묶는다
    for s in students:
        base = {x for c in s['classes'] for x in C[c]['lessons']}
        act = set(s['actual'])
        rem = sorted(base - act, key=lambda x: order(L[x]))
        add = sorted(act - base, key=lambda x: order(L[x]))
        swap = []
        for r in list(rem):
            cand = [a for a in add if L[a]['day'] == L[r]['day'] and L[a]['col'] == L[r]['col']]
            if cand:
                a = min(cand, key=lambda a: abs(mins(L[a]['start']) - mins(L[r]['start'])))
                swap.append({'from': r, 'to': a})
                rem.remove(r)
                add.remove(a)
        s['remove'], s['add'], s['swap'] = rem, add, swap
    return lessons, classes, issues


def order(l):
    return DAYS.index(l['day']), l['start'], l['col']


def main():
    wb = openpyxl.load_workbook(SRC)
    students = read_personal(wb)
    cells, rows = read_total(wb)
    lessons, classes, issues = build(students, cells)
    raw = {s['id']: [{k: e[k] for k in ('day', 'start', 'end', 'name')} for e in s['entries']] for s in students}
    data = {
        'students': [{'id': s['id'], 'name': s['name'], 'grade': s['grade'], 'active': True} for s in students],
        'pans': [{
            'id': 'P1', 'name': '2027 1학기', 'title': '2027 강서해밀 시간표', 'start': '2027-01-04',
            'status': '작성 중', 'rows': rows, 'lessons': lessons, 'classes': classes,
            'assign': {s['id']: {'classes': s['classes'], 'remove': s['remove'], 'add': s['add'],
                                 'swap': s['swap']} for s in students},
        }],
    }
    OUT.joinpath('raw.json').write_text(json.dumps(raw, ensure_ascii=False, indent=1), 'utf-8')
    OUT.joinpath('data.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), 'utf-8')
    OUT.joinpath('report.md').write_text(report(students, cells, lessons, classes, issues), 'utf-8')
    print(f'학생 {len(students)}명, 수업 {len(lessons)}개, 반 {len(classes)}개, 통합과 다른 개인 수업 {len(issues)}개')


def who(s, dup):
    return f"{s['name']}({s['grade']})" if s['name'] in dup else s['name']


def hhmm(t):
    h, m = map(int, t.split(':'))
    return f'{h - 12 if h > 12 else h}:{m:02d}'


def report(students, cells, lessons, classes, issues):
    L = {l['id']: l for l in lessons}
    names = Counter(s['name'] for s in students)
    dup = {n for n, k in names.items() if k > 1}
    out = ['# 변환 결과 (학생 이름 포함 — 저장소에 올리지 않음)', '',
           f'- 학생 {len(students)}명, 수업 {len(lessons)}개, 반 {len(classes)}개',
           f"- 이름이 같은 학생: {', '.join(f'{n} {k}명' for n, k in sorted(names.items()) if k > 1)}", '',
           '## 1. 개인 시트 수업이 통합(261216)의 같은 시간·같은 과목 열에 없음', '',
           '| 요일 | 시간 | 과목 열 | 개인 표시 | 학생 | 통합에 있는 것 |', '|---|---|---|---|---|---|']
    grp = defaultdict(list)
    for d, a, b, col, nm, note, s in issues:
        grp[(DAYS.index(d), a, b, col, nm, note, d)].append(who(s, dup))
    for (_, a, b, col, nm, note, d), ss in sorted(grp.items()):
        out.append(f'| {d} | {hhmm(a)}-{hhmm(b)} | {col} | {nm} | {", ".join(ss)} | {note.split(": ", 1)[1]} |')
    used = {(l['day'], l['col'], l['label']) for l in lessons}
    out += ['', '## 2. 통합(261216)에 있는데 개인 시트에 그 반 학생이 없는 칸', '']
    for c in cells:
        if c['label'] and (c['day'], c['col'], c['label']) not in used:
            out.append(f"- {c['day']} {hhmm(c['start'])}-{hhmm(c['end'])} {c['col']} `{c['raw']}` ({c['cell']})")
    out += ['', '## 3. 반 (반 학생 절반 넘게 듣는 수업을 반 수업으로 함)', '']
    byc = defaultdict(list)
    for s in students:
        for c in s['classes']:
            byc[c].append(who(s, dup))
    for c in classes:
        les = ', '.join(f"{L[x]['day']} {hhmm(L[x]['start'])} {L[x]['name']}" for x in c['lessons'])
        out.append(f"- **{c['name']}** ({len(byc[c['id']])}명: {', '.join(byc[c['id']])})  \n  {les}")
    out += ['', '## 4. 학생별 예외 (반 수업과 다른 것)', '']
    def fmt(x):
        l = L[x]
        return f"{l['day']} {hhmm(l['start'])} {l['name']}" + (f"[{l['label']}]" if l['label'] else '')
    for s in students:
        parts = []
        if s['remove']: parts.append('빼기 ' + ', '.join(map(fmt, s['remove'])))
        if s['swap']: parts.append('바꾸기 ' + ', '.join(f"{fmt(w['from'])}→{fmt(w['to'])}" for w in s['swap']))
        if s['add']: parts.append('추가 ' + ', '.join(map(fmt, s['add'])))
        if parts:
            out.append(f"- {who(s, dup)} ({s['sheet']}): " + ' / '.join(parts))
    return '\n'.join(out) + '\n'


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
