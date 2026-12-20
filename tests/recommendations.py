"""Recommandations en navigateur avec bibliothèque fictive et AniList simulé."""
from base import new, imp, tab, end

p = new(390)
requests = []

def media(i, title, native=None):
    return dict(id=i, title=dict(english=title, native=native),
                coverImage=dict(large="https://s4.anilist.co/test.jpg"))

def respond(route):
    query = route.request.post_data_json["query"]
    requests.append(query)
    if "recommendations(" not in query:
        return route.abort()
    rows = [media(71, "Seen"), media(72, "Dropped"), media(73, "New"),
            media(73, "Autre langue"), media(74, "Manual", "東京"), media(70, "Self")]
    nodes = [dict(mediaRecommendation=r) for r in rows]
    route.fulfill(json=dict(data=dict(Media=dict(recommendations=dict(nodes=nodes)))))

def settings():
    p.click("#profileBtn")
    p.click('[aria-controls="layoutPane"]')
    assert p.evaluate("document.body.scrollWidth <= innerWidth")

def similar(expected):
    p.click('#grid .card[aria-label="Source"]')
    p.wait_for_selector("#similarRow .similar-title")
    assert p.locator("#similarRow .similar-title").all_text_contents() == expected
    p.click("#closeDetail")

try:
    settings()
    assert not p.is_checked("#includeSeen")
    p.click('[data-feed="local"]')
    p.click("#saveProfile")
    catalog = p.evaluate("mwCatalog")
    rows = [{**x, "status": "termine", "title": "Traduit " + str(i),
             "externalId": str(x["externalId"])} for i, x in enumerate(catalog)]
    for i, status in enumerate(["a_voir", "en_cours", "pause", "a_jour", "abandonne"]):
        rows[i]["status"] = status
    imp(p, rows)
    tab(p, "home")
    for kind in ("all", "film", "anime", "personal"):
        p.click(f'#discoverTabs [data-kind="{kind}"]')
        assert p.locator("#picks .card").count() == 0
    p.click('#discoverTabs [data-kind="all"]')
    tab(p, "library")
    anime = dict(category="anime", source="anilist")
    imp(p, [dict(**anime, title="Source", externalId=70, status="a_voir"),
            dict(**anime, title="Vu", externalId="71", status="termine"),
            dict(**anime, title="Arrêt", externalId=72, status="abandonne"),
            dict(category="anime", source="manual", title="東京", status="termine")])
    p.route("https://graphql.anilist.co/**", respond)
    similar(["New"])
    p.set_viewport_size(dict(width=820, height=1180))
    settings()
    p.check("#includeSeen")
    p.click("#saveProfile")
    similar(["Seen", "New", "Manual"])
    assert sum("recommendations(" in q for q in requests) == 1, requests
    p.reload()
    p.wait_for_selector("#grid .card")
    settings()
    assert p.is_checked("#includeSeen")
    p.click("#saveProfile")
    p.click("#nightLibrary")
    p.wait_for_selector(".nightPick")
    assert set(p.locator(".nightPick strong").all_text_contents()) == {"Source", "Vu", "東京"}
    p.keyboard.press("Escape")
    settings()
    p.uncheck("#includeSeen")
    p.click("#saveProfile")
    p.click("#nightLibrary")
    p.wait_for_selector(".nightPick")
    assert p.locator(".nightPick strong").all_text_contents() == ["Source"]
    print("Catalogue épuisé, statuts, traductions, cache et option locale OK.")
    # Les tendances viennent ici du cache brut, comme après un rechargement.
    p.keyboard.press("Escape")
    p.evaluate("""rows => {
        localStorage.mw27_discovery_fr_anime = JSON.stringify({time:Date.now(), rows});
        localStorage.mw22_local_appearance25 = JSON.stringify({discovery:'taste'});
    }""", [media(71, "Seen"), media(72, "Dropped"), media(70, "Pending"),
           media(74, "Manual", "東京"), media(75, "Vu"), media(75, "Alias")])
    p.reload()
    tab(p, "home")
    p.click('#discoverTabs [data-kind="anime"]')
    assert p.locator("#picks .title").all_text_contents() == ["Vu"]
    banners = p.locator("#dots button").evaluate_all("bs=>bs.map(b=>b.ariaLabel)")
    assert not {"Seen", "Dropped", "Manual"}.intersection(banners)
    p.click('#discoverTabs [data-kind="personal"]')
    p.wait_for_function("!document.querySelector('#tasteNote').textContent.includes('Recherche')")
    titles = p.locator("#picks .title").all_text_contents()
    assert "Vu" in titles and not {"Seen", "Dropped", "Manual", "Pending"}.intersection(titles)
    assert not any("HomeTrends" in q for q in requests)

    # Une seule indexation par instantané de la bibliothèque, même sur 300 titres.
    assert p.evaluate("""() => {
        let count = 0;
        const rows = Array.from({length:300}, (_,i)=>({category:'film',source:'tmdb',
            externalId:i+1, get title(){count++;return 'Titre '+i}}));
        let snapshot = rows;
        const rules = createRecommendations(()=>snapshot,s=>s.toLowerCase(),()=>false);
        const first = {...rows[0], title:'Traduction'};
        const other = {...first, category:'serie'};
        const manual = {category:'film',source:'manual',title:'Titre 0',year:'2000'};
        if(!rules.known(first)||rules.known(other)||!rules.known(manual))return false;
        const before=count;
        for(let i=0;i<1000;i++)rules.known(first);
        if(count!==before)return false;
        snapshot=[{...manual,year:'2010'}];
        return !rules.known(manual)&&!rules.known(first);
    }""")
finally:
    end()
