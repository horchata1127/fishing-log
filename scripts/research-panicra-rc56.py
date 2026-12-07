"""Read-only RC56 source inspection. No catalog changes or image downloads."""
import concurrent.futures
import html
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from html.parser import HTMLParser

sys.stdout.reconfigure(encoding='utf-8')

class Page(HTMLParser):
    def __init__(self, source):
        super().__init__(); self.links = []; self.text = []; self.href = None; self.label = []
        self.feed(source)
    def handle_starttag(self, tag, attrs):
        if tag == 'a': self.href = dict(attrs).get('href'); self.label = []
    def handle_data(self, data):
        self.text.append(data)
        if self.href: self.label.append(data)
    def handle_endtag(self, tag):
        if tag == 'a' and self.href:
            self.links.append((self.href, ''.join(self.label).strip())); self.href = None

def fetch(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=35) as r:
            data = r.read(); charset = r.headers.get_content_charset()
            if not charset:
                match = re.search(br'charset=["\x27]?([a-zA-Z0-9_-]+)', data[:10000]); charset = match[1].decode() if match else 'utf-8'
            source = data.decode(charset, 'replace'); p = Page(source)
            lines = [re.sub(r'\s+', ' ', t).strip() for t in p.text if t.strip()]
            result = {'url': url, 'finalUrl': r.url, 'status': r.status,
                'links': [(h,t) for h,t in p.links if any(c in t for c in ['VIBES', '霞オリーブ', 'PaniCra', 'パニクラ', 'KIBI', 'キビ', 'フラパニ'])],
                'matches': [t[:500] for t in lines if len(t)<2000 and any(c in t for c in ['VIBES', '霞オリーブ', 'FOCUS', 'FORODOX', 'Weight', 'Size'])]}
            result['title'] = re.sub('<.*?>', '', re.search(r'<title>(.*?)</title>', source, re.S)[1]).strip() if '<title>' in source else ''
            if 'pid=' in url:
                result['details'] = [t for t in lines if len(t)<300 and (re.search(r'4525807\d{6}|[0-9.]+g|[0-9]+ｍ?mm',t) or '【' in t)]
            if '.js' in url and 'fish-hook' in url:
                j=json.loads(source); result={'url':url,'status':r.status,'variants':[v for v in j['variants'] if any(c in v['title'] for c in ['VIBES','霞','バイブス'])]}
            return result
    except Exception as e: return {'url':url,'error':str(e)}

if __name__ == '__main__':
    report = '--report' in sys.argv
    urls = sys.argv[1:]
    if report:
        urls = [
            'https://www.fishing-shop-jh.shop-pro.jp/?gid=3116054&mode=grp&sort=p',
            'https://www.fishing-shop-jh.shop-pro.jp/?gid=1287663&mode=grp&sort=n',
            'https://www.fishing-shop-jh.com/?gid=3116054&mode=grp&sort=p',
            'https://www.fishing-shop-jh.com/?gid=1287663&mode=grp&sort=n',
            'https://www.jackall.co.jp/timon/products/lure/crank/panicra-dr-rattle/',
            'https://www.jackall.co.jp/timon/products/lure/crank/kibipani/',
            'https://www.jackall.co.jp/timon/products/lure/crank/micro-panicra/',
            'https://www.jackall.co.jp/timon/products/lure/crank/flapani/',
            'https://www.kitiya.jp/?pid=182978155',
            'https://www.point-official.shop/shop/g/g4525807316162/',
            'https://www.johshuya.co.jp/shop/detail.php?no=647098&s=216',
        ]
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(fetch, urls))
    if report:
        # Store only facts and short catalog labels; no source HTML/images or personal data.
        for r in results:
            r.pop('matches', None)
            r['focusColorLinks'] = [(h,t) for h,t in r.pop('links',[]) if any(c in t for c in ['VIBES', '霞オリーブ'])]
        output = {'checkedAt': datetime.now(timezone.utc).isoformat(), 'checkedDateJapan': '2026-12-07', 'sources': results,
            'decision': 'Only independently confirmed model/color pairs enter RC56. No matches in a sampled page do not prove absence. FORODOX and Daigo colors are excluded.'}
        Path('docs/rc56/ADDITIONAL_RESEARCH.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print(json.dumps({'sources':len(results),'errors':[r for r in results if 'error' in r]},ensure_ascii=False))
    else:
        for result in results: print(json.dumps(result,ensure_ascii=False))
