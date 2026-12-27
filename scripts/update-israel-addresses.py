"""Refresh the Israeli Population Authority street registry. Run from repository root."""
import json
import time
from pathlib import Path
from urllib.request import urlopen

RESOURCE = '9ad3862c-8391-4b2f-84a4-2d4c68625f4b'
URL = 'https://data.gov.il/api/3/action/datastore_search?resource_id=' + RESOURCE
index = {}
seen = set()
while True:
    for attempt in range(4):
        try:
            with urlopen(URL + f'&limit=5000&offset={len(seen)}&sort=_id%20asc', timeout=40) as response:
                page = json.load(response)['result']
            break
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2)
    if not page['records']:
        raise ValueError('Incomplete response')
    for row in page['records']:
        if row['_id'] in seen:
            raise ValueError('Duplicate page')
        seen.add(row['_id'])
        city = (row['שם_ישוב'] or '').strip()
        street = (row['שם_רחוב'] or '').strip()
        if city:
            streets = index.setdefault(city, set())
            if street and street != city:
                streets.add(street)
    if len(seen) >= page['total']:
        break
if len(index) < 1000 or len(index.get('ירושלים', [])) < 500 or len(seen) != page['total']:
    raise ValueError('Unexpected registry')
print(len(index), sum(map(len, index.values())), [c for c in index if c.startswith(('תל אביב','פתח תק','ירושלים','יבנה'))])
Path('public/il-streets.json').write_text(json.dumps({c: sorted(index[c]) for c in sorted(index)}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
