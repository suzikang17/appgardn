"""Collect measurement and price candidates from a short list of public product pages.
No login, browser emulation, or automatic publication. Verify candidates before use.
"""
import sys, json, re, time, datetime, pathlib, urllib.request, urllib.parse, urllib.robotparser
from html.parser import HTMLParser
agent = 'AppgardnCatalog/1.0'
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = False
        self.structured = False
        self.text, self.products = [], []
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','svg','noscript'):
            self.hidden=True
            self.structured=tag=='script' and dict(attrs).get('type')=='application/ld+json'
    def handle_endtag(self,tag):
        if tag in ('script','style','svg','noscript'):
            self.hidden=False
            self.structured=False
    def handle_data(self,data):
        if self.structured:
            try:self.parse_object(json.loads(data))
            except ValueError:pass
        if not self.hidden and data.strip():self.text.append(' '.join(data.split()))
    def parse_object(self,obj):
        if isinstance(obj,list):
            for item in obj:self.parse_object(item)
        if isinstance(obj,dict):
            if obj.get('@type') in ('Product','ProductGroup'):
                self.products.append({k:obj[k] for k in ('name','width','height','depth','sku') if k in obj})
                offers=obj.get('offers',[])
                if isinstance(offers,dict):offers=[offers]
                self.products[-1]['offers']=[{k:o.get(k) for k in ('price','lowPrice','priceCurrency','availability')} for o in offers if isinstance(o,dict)]
            self.parse_object(obj.get('@graph',[]))
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
def fetch(url):
    request=urllib.request.Request(url,headers={'User-Agent':agent})
    with urllib.request.build_opener(NoRedirect).open(request,timeout=14) as r:
        return r.read(5000000).decode('utf-8',errors='replace')
def main():
    urls=json.loads(pathlib.Path(sys.argv[1]).read_text())
    out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
    rules={}
    for i,url in enumerate(dict.fromkeys(urls)):
        dest=out/f'{i:03}.json'
        if dest.exists() and json.loads(dest.read_text())['url']==url:continue
        u=urllib.parse.urlsplit(url)
        if u.scheme!='https' or u.username or u.port or not u.hostname or '.' not in u.hostname:raise ValueError(url)
        host='https://'+u.hostname
        row=dict(url=url,checked=datetime.date.today().isoformat())
        try:
            if host not in rules:
                rp=urllib.robotparser.RobotFileParser()
                rules[host]=None
                rp.parse(fetch(host+'/robots.txt').splitlines())
                rules[host]=rp
            policy=rules[host]
            if not policy or not policy.can_fetch(agent,url):raise ValueError('robots unavailable or excluded')
            time.sleep(max(1,policy.crawl_delay(agent) or 0))
            page=Page();page.feed(fetch(url))
            row['products']=page.products
            row['measurements']=[s[:320] for s in page.text if re.search(r'\d\s*(?:inches|in\b|mm|cm|[”"]|records|LPs|vinyl|lbs|albums)|\$[0-9]|capacity|dimensions|top shelf|top panel|top surface',s,re.I)][:60]
        except Exception as e:row['issue']=str(e)[:140]
        dest.write_text(json.dumps(row,indent=2,ensure_ascii=False))
        print(i,host,row.get('issue',len(row.get('measurements',[]))),flush=True)
if __name__=='__main__':main()
