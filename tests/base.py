from playwright.sync_api import sync_playwright
from pathlib import Path
import json, traceback, time, urllib.parse, os
root=Path(__file__).resolve().parents[1]
src=root
pw=sync_playwright().start()
if os.environ.get('MW_BROWSER') == 'msedge':
 browser=pw.chromium.launch(channel='msedge')
elif os.environ.get('MW_BROWSER') == 'webkit':
 browser=pw.webkit.launch(executable_path=pw.webkit.executable_path)
else:
 browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('MW_CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
origin='https://qa.local/'
errors=[]
def route(r):
 u=r.request.url
 if u.startswith(origin):
  path=src/(u[len(origin):].split('?')[0] or 'index.html')
  if path.name=='site-config.js':return r.fulfill(content_type='application/javascript',body='window.MIWATCHLIST_SITE = null;')
  # Le type WebP ne figure pas toujours dans le registre MIME de Windows.
  if path.is_file() and path.suffix=='.webp':return r.fulfill(path=path,content_type='image/webp')
  if path.is_file():return r.fulfill(path=path)
  return r.fulfill(status=404,body='')
 r.abort()
def new(width=1400,ctx=None):
 ctx=ctx or browser.new_context(viewport={'width':width,'height':920},service_workers='block',reduced_motion='reduce', locale='fr-FR')
 p=ctx.new_page()
 p.route('**/*',route)
 p.on('dialog',lambda d:(print("DIALOG",d.message),d.accept()))
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.set_default_timeout(8000)
 p.goto(origin); p.wait_for_timeout(180)
 return p
def export(p,button='#savePortable'):
 if not p.is_visible('#settingsOverlay.open'):p.click('#settingsBtn')
 with p.expect_download() as e: p.click(button)
 data=json.loads(e.value.path().read_text());p.keyboard.press('Escape')
 return data
def imp(p,data,action='replace',profile=False):
 p.set_input_files('#importFile',{'name':'fictif.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
 if action:
  p.wait_for_selector('#reviewOverlay.open')
  print('REVIEW',p.inner_text('#reviewDesc'))
  if profile:p.check('#restoreProfile')
  p.click('#'+action+'Choice' if action!='cancel' else '#cancelReview')
  p.wait_for_selector('#reviewOverlay.open',state='hidden')
  p.wait_for_timeout(100)
def add(p,category,title):
 p.click('#addBtn');p.click('#searchCatTabs [data-cat="'+category+'"]');p.click('#manualStart')
 p.fill('#manualTitle',title)
 if category=='livre':p.fill('#manualPages','250')
 p.click('#manualSubmit'); p.wait_for_selector('#grid .card[aria-label="'+title+'"]')
def tab(p,t):
 p.click('[data-view="'+t+'"]');p.wait_for_selector('#'+t+'View')
def dump(p):
 print('STATE',p.locator('.overlay.open').evaluate_all('els=>els.map(e=>e.id)'),p.inner_text('body')[-680:])
def end():
 browser.close();pw.stop()
 assert not errors,errors
