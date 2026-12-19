from base import *
from datetime import date,timedelta
p=new()
p.set_default_timeout(8000)
def click(s):p.locator(s).first.click()
def delay():p.wait_for_timeout(180)
def shot(n,w,h):
 p.set_viewport_size(dict(width=w,height=h));delay()
 assert p.evaluate('document.body.scrollWidth <= innerWidth'),(w,h)
def focus(s,k):
 p.focus(s);p.keyboard.press(k);delay()
 print('focus',p.evaluate('document.activeElement.className'))
 assert p.evaluate('(s)=>document.activeElement.matches(s)',s)
try:
 import json
 a=dict(title='Horizons',category='film',source='tmdb',externalId=100,year='2023',notes='A',lists=['Un'])
 b={**a,'externalId':101,'notes':'B','lists':['Deux']}
 imp(p,[a]);imp(p,[b],'merge')
 x=export(p)['items'];assert len(x)==2 and x[0]['lists']==['Un'] and x[1]['notes']=='B'
 print('distinct TMDB OK')
 bad=dict(title="Écart",category="serie",episodesWatched=9,totalEpisodes=10,status="en_cours",seasonsData=[dict(season=1,total=10,watched=1)])
 imp(p,[dict(bad,userRating=400)],None)
 p.wait_for_selector('#importOverlay.open')
 assert 'Note' in p.inner_text('#importOverlay')
 p.keyboard.press('Escape')
 imp(p,[bad]);click('#grid .advance');delay()
 assert '9/10' in p.inner_text('#grid')
 click('#grid .card');p.fill('#notesArea','avis');click('#closeDetail');delay()
 assert export(p)['items'][0]['episodesWatched']==9
 click('#grid .card');click('#align40');click('#closeDetail');delay()
 assert export(p)['items'][0]['episodesWatched']==1
 print('counter conflict + explicit adjustment OK')
 rows=[dict(title='Arcane',source='tmdb',category='serie',externalId=10,poster='assets/arcane2.webp',status='en_cours',episodesWatched=12,totalEpisodes=18,seasonsData=[dict(season=1,name="Saison 1",total=9,watched=9),dict(season=2,name='Saison 2',total=9,watched=3)],calendarDates=[dict(date=date.today().isoformat(),uid="sortie",label="Épisode spécial")]),
 dict(title="Frieren",category='anime',source='anilist',externalId=32,status='a_jour',episodesWatched=28,totalEpisodes=28,poster='assets/frieren.webp'),
 dict(title="Dune",category="livre",source="manual",externalId='x1',currentPage=1,totalPages=1000,status="en_cours",poster='assets/dune.webp'),
 dict(title="Dark",category="serie",source="manual",externalId='x2',episodesWatched=3,status="en_cours",poster='assets/dark.webp'),
 dict(title="Cyberpunk 2077",category="jeu",source="manual",externalId='x3',percentComplete=35,status="en_cours",poster='assets/blade.webp')]
 imp(p,rows);delay()
 assert 'Saison 2 · Ép. 4' in p.inner_text('#resumeSection')
 for w,h in [(390,844),(320,568),(844,390),(820,1180),(1440,900)]:shot('follow'+str(w),w,h)
 click('[data-follow=a_jour]');assert 'Frieren' in p.inner_text('#resumeRow')
 click('[data-follow=week]');assert 'Épisode spécial' in p.inner_text('#resumeRow')
 click('.dateJump');assert p.is_visible('#calendarView')
 click('[data-view=library]');click('[data-follow=en_cours]')
 click('#resumeRow .advance');delay();assert 'Ép. 5' in p.inner_text('#resumeRow')
 click('#filterTools');p.select_option('#state31','started');delay()
 assert p.locator('#grid .card').count()==4,p.inner_text('#grid')
 click('#reset31');click('#filterTools')
 focus('#grid .card:first-child .fav-btn','Enter')
 focus('#grid .card:first-child .advance','Enter')
 click('#selectModeBtn');focus('#grid .card:first-child','Space')
 assert p.locator('#grid .card:first-child').get_attribute('aria-pressed')=='true'
 click('#bulkDoneBtn')
 p.set_viewport_size(dict(width=390,height=844))
 p.select_option('#category40','livre');delay();assert p.locator('#grid .card').count()==1
 print("follow, week, filters, keyboard, category OK")
 p.close()
 p=new()
 imp(p,dict(format='MiWatchList',version=3,items=[],names=['Vide']))
 assert export(p)['names']==['Vide']
 imp(p,[a]);delay()
 tab(p,'lists');click('#listsView [data-archive=history]');click('#archiveRows .btn');delay()
 data=export(p);assert data['names']==['Vide'] and not data['items']
 print("EMPTY LIST RESTORED OK")
finally:end()
