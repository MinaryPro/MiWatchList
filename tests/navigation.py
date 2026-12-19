from base import *
from datetime import date
p=new()
p.set_default_timeout(8000)
try:
 imp(p,[dict(title='Futur',category='film',source='tmdb',externalId=158,status='a_voir',year='2024')])
 p.evaluate('''d=>localStorage.mw22_local_release26=JSON.stringify({"film:tmdb:158":{checked:Date.now(),dates:[{date:d,label:'Première',uid:'first'}]}})''',date.today().isoformat())
 p.reload();p.wait_for_selector('#resumeRow .dateJump')
 assert 'Première' in p.inner_text('#resumeSection');p.click('.dateJump');assert 'Première' in p.inner_text('#calEvents');print('cached calendar, no active items OK')
 p.keyboard.press('Control+k');p.fill('#findInput','Futu');p.locator('#matches .result-row').first.click()
 p.fill('#notesArea','texte à garder');p.click('#backSearch40')
 p.wait_for_selector('#findOverlay.open');assert p.input_value('#findInput')=='Futu'
 p.keyboard.press('Escape');assert export(p)['items'][0]['notes']=='texte à garder';print('return local search + save OK')
 imp(p,[dict(title='Le jeu',category='jeu',status='en_cours',percentComplete=4,poster='assets/dune.webp',source='manual',externalId='i1')])
 p.evaluate("localStorage.setItem('mw22_size','small')");p.reload();p.wait_for_selector('#grid .card')
 for w,h in [(320,568),(375,812),(380,740),(390,844),(430,844),(510,846),(634,768),(768,1024),(820,1180),(844,390),(1180,820),(1440,900)]:
  p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(120)
  p.evaluate("document.querySelector('#grid .card').scrollIntoView({block:'center',behavior:'instant'})")
  result=p.evaluate("""()=>{let card=document.querySelector('#grid .card'),el=card.getBoundingClientRect(),q=card.querySelector('.advance').getBoundingClientRect(),t=document.elementFromPoint(el.x+el.width/2,el.y+el.height/2);return [t?.className,Math.round(el.width),Math.round(q.x-el.x-el.width/2),document.body.scrollWidth <= innerWidth]}""")
  print(w,result)
  assert result[0]!='advance' and result[-1]
 print('small cover control OK')
 assert p.evaluate('''()=>{let initial={title:"A",category:"film",source:"tmdb",externalId:1},linked={...initial,externalId:2,linkOrigin:mwIdentity(initial)},both=[linked,initial];return [mwMergePlan(both,both,{items:[initial]},[],[]).rows().length,mwEpisodeUpdate({title:"Anime",category:"anime",status:"a_jour",episodesWatched:8,totalEpisodes:12,releaseState:"ongoing",airedCount:8},{status:"FINISHED",episodes:12}).status]}''')==[2,'en_cours']
finally:end()
