"""private/data.json의 학생 이름을 가짜 이름으로 바꿔 data/sample.json(저장소용)을 만든다.
같은 이름이던 학생은 같은 가짜 이름이 되어 '이름이 같은 학생' 경우도 그대로 남는다."""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
A = '가나다라마바사아자차카타파하'
B = '온린솔별담빛봄결찬율'
data = json.loads((ROOT / 'private/data.json').read_text('utf-8'))
raw = json.loads((ROOT / 'private/raw.json').read_text('utf-8'))
real = {s['name'] for s in data['students']} | {s['name'][1:] for s in data['students']}
SUR = '김이박최정강조윤장임'
fakes = (sur + a + b for b in B for a in A for sur in SUR[(A.index(a) + B.index(b)) % 10])
fake = {}
for s in data['students']:
    if s['name'] not in fake:
        fake[s['name']] = next(f for f in fakes if f not in real and f[1:] not in real)
    s['name'] = fake[s['name']]
    # 가짜 전화번호 (실제 번호는 저장소에 넣지 않음)
    n = int(s['id'][1:])
    if s.pop('phone', None): s['phone'] = f'010-0000-{n:04d}'
    if s.pop('parent', None): s['parent'] = f'010-9999-{n:04d}'
assert not real & ({s['name'] for s in data['students']} | {s['name'][1:] for s in data['students']})
(ROOT / 'data/sample.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), 'utf-8')
(ROOT / 'data/sample-raw.json').write_text(json.dumps(raw, ensure_ascii=False, indent=1), 'utf-8')
print('data/sample.json', len(data['students']), '명')
