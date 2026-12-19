"""Migration en place depuis le commit de référence 3.0, sans aucune vraie configuration."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from tempfile import TemporaryDirectory
from functools import partial
import shutil,json,threading,os,subprocess,tarfile,io,re

root=Path(__file__).resolve().parents[1]
baseline='83f7a470e7bd44d4f2db0c425f417faeedd417f7'
version=re.search(r"const VERSION = '([^']+)'", (root/'sw.js').read_text()).group(1)
with TemporaryDirectory() as directory:
    live=Path(directory)/'MiWatchList'
    live.mkdir()
    if os.environ.get('MW_LEGACY_DIR'):
        shutil.copytree(os.environ['MW_LEGACY_DIR'],live,dirs_exist_ok=True,ignore=shutil.ignore_patterns('site-config.js'))
    else:
        archive=subprocess.check_output(['git','archive',baseline],cwd=root)
        with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
            tar.extractall(live,filter='data',members=[m for m in tar.getmembers() if m.name!='site-config.js'])
    config=live/'site-config.js'
    config.write_text("window.MIWATCHLIST_SITE=null; window.MARKER='PERSONAL-CONFIG';")
    before=config.read_bytes()
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self,*a): pass
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=directory))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/MiWatchList/'
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.environ.get('MW_CHROMIUM'),args=['--no-sandbox','--disable-background-networking'])
            c=b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce')
            c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            t=c.new_page();t.set_default_timeout(15000)
            errs=[]
            t.on('pageerror',lambda e:errs.append(str(e)))
            t.on('dialog',lambda d:d.accept())
            t.goto(url)
            data=[dict(title=f'Jeu {i}',category='jeu',source='manual',externalId=str(i),year='2023',status='a_voir',poster='assets/dune.webp') for i in range(300)]
            t.set_input_files('#importFile',dict(name='liste.json',mimeType='application/json',buffer=json.dumps(data).encode()))
            t.click('#replaceChoice')
            def count():t.wait_for_function('document.querySelectorAll("#grid .card").length===300')
            count()
            t.wait_for_function('navigator.serviceWorker.controller && document.querySelector("#appReady").textContent==="Disponible"')
            assert t.text_content('#appVersion')=='3.0'
            t.evaluate("localStorage.setItem('mw22_size','small');localStorage.setItem('mw22_theme','light')")
            for f in root.iterdir():
                if f.is_file() and f.name!='site-config.js' and f.suffix in ('.html','.js','.css','.webmanifest'):shutil.copy2(f,live/f.name)
            shutil.copytree(root/'assets',live/'assets',dirs_exist_ok=True)
            assert config.read_bytes()==before
            t.click('#settingsBtn');t.click('#appTab')
            t.locator('#checkApp:visible, #applyApp:visible').first.wait_for()
            if not t.is_visible('#applyApp'):t.evaluate('document.getElementById("checkApp").click()')
            t.wait_for_selector('#applyApp:visible')
            with t.expect_navigation():t.click('#applyApp')
            count()
            t.wait_for_function('(v)=>document.querySelector("#appVersion").textContent===v',arg=version)
            assert t.get_attribute('html','data-theme')=='light'
            assert t.get_attribute('html','data-size')=='small'
            assert t.evaluate('window.MARKER')=='PERSONAL-CONFIG'
            t.wait_for_function('navigator.serviceWorker.controller && document.querySelector("#appReady").textContent==="Disponible"')
            c.set_offline(True)
            t.reload();count()
            assert t.evaluate('window.MARKER')=='PERSONAL-CONFIG'
            t.click('[data-view=library]:visible')
            t.locator('#grid .advance').first.evaluate('b=>b.click()')
            t.wait_for_function('document.querySelector("#grid .progressText")?.innerText.includes("1%")')
            t.reload();count()
            assert '1%' in t.text_content('#grid .progressText')
            assert not errs,errs
            b.close()
    finally:server.shutdown()
print(f'Migration 3.0 vers {version}, 300 titres, préférences, configuration fictive et hors ligne OK.')
