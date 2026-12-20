from base import *
from tempfile import TemporaryDirectory
import shutil
fixture=TemporaryDirectory()
local=Path(fixture.name)
for f in root.iterdir():
 if f.is_file() and f.name!='site-config.js' and f.suffix in ('.html','.js','.css','.webmanifest'):shutil.copy2(f,local/f.name)
shutil.copytree(root/'assets',local/'assets')
(local/'site-config.js').write_text('window.MIWATCHLIST_SITE = null;')
url=(local/'index.html').as_uri()

import json,time,copy
base=dict(title="Voyage",category="anime",source="anilist",externalId=27,totalEpisodes=16,episodesWatched=2,status="en_cours",notes="",userRating=4,dateAdded='2026-01-01T10:00:00Z',updatedAt='2026-02-01T12:00:00Z')
cloud=dict(lastModified='2026-03-01T12:00:00.000Z',items=[base])
mode='ok';requests=[];puts=[]
def handle(r):
 global cloud,mode
 req=r.request
 if '/users/demo/library.json' not in req.url:return r.abort()
 tag='"'+str(len(puts)+1)+'"'
 requests.append(req.method)
 if req.method=='GET':
  assert req.headers.get('x-firebase-etag')=='true'
  if mode=='missing':return r.fulfill(json=cloud)
 if req.method=='PUT':
  assert req.headers.get('if-match')==tag
  assert 'x-firebase-etag' not in req.headers
  assert 'print=' not in req.url
  if mode=='etag400':return r.fulfill(status=400,json={'error':'ETag request rejected'})
  if mode=='bad':return r.fulfill(status=400,json={'error':'Invalid key in /users/demo/private?auth=testing'})
  if mode=='unknown':return r.fulfill(status=400,body='private')
  if mode=='cut':return r.abort()
  if mode=='stale':return r.fulfill(status=412,json={})
  cloud=req.post_data_json;puts.append(copy.deepcopy(cloud))
  return r.fulfill(json=cloud)  # PUT réussi sans nouvel ETag
 return r.fulfill(body=json.dumps(cloud),content_type="application/json",headers={'ETag':tag,'Access-Control-Expose-Headers':'ETag'})
def device():
 c=browser.new_context(viewport=dict(width=390,height=844),reduced_motion="reduce")
 c.add_init_script('''if(location.protocol==="file:"){
  localStorage.mw22_firebase_url="https://demo.firebaseio.com"; localStorage.mw22_firebase_apikey="demo";
  localStorage.mw22_auth=JSON.stringify({uid:"demo",email:"sample@example.org",idToken:"testing",refreshToken:"test",verified:true,expiresAt:Date.now()+3600000})
 }''')
 c.route("http://**/*",lambda r:r.abort());c.route("https://**/*",handle);t=c.new_page();t.set_default_timeout(6500)
 t.on("pageerror",lambda e:(print(e),errors.append(str(e))))
 t.on("dialog",lambda d:d.accept())
 t.goto(url);t.wait_for_function('document.querySelectorAll("#grid .card").length===1')
 t.click('[data-view=library]:visible')
 return t
def edit(t,what):
 t.click('#grid .card');t.fill('#notesArea',what);t.click('#saveItem');t.wait_for_selector('#detailOverlay.open',state='hidden')
def sync(t):
 if not t.is_visible('#refreshCloudBtn'):t.click('#moreActions')
 t.click('#refreshCloudBtn')
 t.wait_for_timeout(500)
def wait(t):t.wait_for_timeout(500)
a=device();b=device()
edit(a,'Ma note');b.locator('#grid .advance').first.evaluate('b=>b.click()')
sync(a)
assert cloud['items'][0]['notes']=='Ma note',cloud
sync(b)
assert cloud['items'][0]['episodesWatched']==3 and cloud['items'][0]['notes']=='Ma note',cloud
print("independent changes preserved",len(puts))
sync(a)
edit(a,'Mac');edit(b,'PC');sync(a);sync(b)
assert b.is_visible('#cloudCompare')
print(b.inner_text('#cloudCompare')[:240])
b.keyboard.press('Escape');wait(b)
assert cloud['items'][0]['notes']=='Mac'
sync(b);b.locator('#cloudCompare input').first.check();b.click('#cloudCompare .btn-primary');wait(b)
assert cloud['items'][0]['notes']=='PC'
print('choice and cancellation OK')
sync(a);edit(a,'Connexion perdue');mode='cut';sync(a)
assert cloud['items'][0]['notes']=='PC'
a.reload();a.wait_for_timeout(550);a.click('#grid .card');assert a.input_value('#notesArea')=='Connexion perdue'
a.click('#saveItem');mode='ok';sync(a)
assert cloud['items'][0]['notes']=='Connexion perdue'
print("network interruption on PUT then reload and sync OK")
edit(a,"Après conflit")
mode='missing'
before=requests.count('PUT')
sync(a)
assert requests.count('PUT')==before
assert cloud['items'][0]['notes']=='Connexion perdue'
mode='etag400'
sync(a)
assert requests.count('PUT')==before+1
assert cloud['items'][0]['notes']=='Connexion perdue'
print("ETag absent ou refusé, aucun écrasement OK")
mode='stale';sync(a)
assert cloud['items'][0]['notes']=='Connexion perdue'
mode='ok';sync(a);assert cloud['items'][0]['notes']=='Après conflit'
print("conditional ETag 412 OK")
# Échec d’envoi sur deux formats mobiles. La réponse brute reste privée.
for width, failure, label in [(390,'bad','Clé ou chemin invalide'),(820,'unknown','Motif non identifié')]:
 a.set_viewport_size(dict(width=width,height=900))
 a.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.copied=text}})")
 mode=failure
 edit(a,'Note confidentielle')
 sync(a)
 assert cloud['items'][0]['notes']=='Après conflit'
 before=len(requests)
 a.click('#settingsBtn');a.click('#appTab')
 if not a.locator('#diag35').evaluate('e=>e.open'):a.click('#diag35 summary')
 a.click('#copyUpload')
 report=a.evaluate('window.copied')
 assert 'HTTP 400' in report and label in report and 'octets' in report,report
 assert not any(word in report for word in ('demo','private','testing','Voyage','confidentielle','auth='))
 assert a.evaluate("document.body.scrollWidth <= innerWidth")
 assert len(requests)==before
 a.keyboard.press('Escape')
 a.click('#grid .card');assert a.input_value('#notesArea')=='Note confidentielle'
 a.click('#saveItem')
 mode='ok'
 sync(a)
 assert cloud['items'][0]['notes']=='Note confidentielle'
 assert 'Envoi accepté' in a.text_content('#uploadReport')
 edit(a,'Après conflit');sync(a)
print('HTTP 400, confidentialité, reprise et copie sans requête OK')
sync(b);edit(b,'Garder');a.click('#grid .card');a.click('#deleteItem');wait(a);sync(a)
assert not cloud['items']
sync(b);assert 'Suppression' in b.inner_text('#cloudCompare')
b.locator('#cloudCompare input').first.check();b.click('#cloudCompare .btn-primary');wait(b)
assert cloud['items'][0]['notes']=='Garder'
print('deletion conflict preserved')
b.click('#settingsBtn');b.click('#appTab');b.click('#diag35 summary')
b.wait_for_selector('#rules35')
with b.expect_download() as dl:b.click('#rules35')
data=json.loads(dl.value.path().read_text())
for path in ['library','profile']:
 for k in ['.read','.write']:assert "auth.uid === 'demo'" in data['rules']['users']['$uid'][path][k]
assert not errors,errors
print('rules export verified OK',len(puts))
end();fixture.cleanup()
