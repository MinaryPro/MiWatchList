"""Navigation dans les réglages, avec une collection fictive et le réseau bloqué."""
from base import new, imp, tab, end

p = new()
try:
    imp(p, [dict(title=f"Jeu {i}", category="jeu", source="manual", externalId=str(i),
                 status="a_voir", poster="assets/dune.webp") for i in range(300)])
    tab(p, "library")
    assert p.locator("#grid .card").count() == 300
    p.click("#settingsBtn")
    tabs = p.locator("#prefs button")
    pane = p.locator("#settingsOverlay .pref:visible")
    for w, h in [(1440, 900), (390, 844), (844, 390), (820, 1180), (1180, 820), (320, 568)]:
        p.set_viewport_size(dict(width=w, height=h))
        start = tabs.first.bounding_box()
        for i in [1, 2, 3, 0]:
            tabs.nth(i).click()
            assert tabs.nth(i).get_attribute("aria-pressed") == "true"
            assert pane.count() == 1
            assert pane.evaluate("e => e.scrollTop === 0 && e.scrollWidth <= e.clientWidth"), (w, i)
            assert p.is_visible("#saveSettings") == (i in (0, 1))
            pane.evaluate("e => e.scrollTop = e.scrollHeight")
            assert tabs.first.bounding_box() == start, (w, i)
            assert p.locator("#settingsOverlay").evaluate("e => e.scrollHeight <= e.clientHeight")
        assert pane.evaluate("e => e.scrollTop > 0")
        tabs.first.click()
        assert pane.evaluate("e => e.scrollTop > 0")
    p.keyboard.press("Escape")
    assert p.evaluate("document.activeElement.id === 'settingsBtn'")

    # Un simple enregistrement ne doit pas republier les compteurs ou les suggestions.
    p.set_viewport_size(dict(width=1440, height=900))
    p.click("#settingsBtn")
    assert pane.evaluate("e => e.scrollTop === 0")
    p.click('#modes [data-theme="light"]')
    assert p.evaluate("""() => {
        const observer = new MutationObserver(() => {});
        observer.observe(document.querySelector('main'), {childList:true, subtree:true});
        document.querySelector('#saveSettings').click();
        const changes = observer.takeRecords();
        observer.disconnect();
        return changes.length === 0;
    }""")
    assert not p.is_visible("#settingsOverlay")
    assert p.get_attribute("html", "data-theme") == "light"

    # Les changements utiles doivent encore être appliqués après plusieurs allers-retours.
    p.click("#settingsBtn")
    p.uncheck('#categoryCheckboxes [data-cat="jeu"]')
    tabs.nth(1).click()
    p.fill("#rawgKeyInput", "fictif")
    tabs.nth(2).click()
    p.fill("#authPasswordInput", "fictif")
    tabs.first.click()
    assert p.input_value("#authPasswordInput") == ""
    p.click("#saveSettings")
    assert p.locator("#grid .card").count() == 0
    p.reload()
    p.click("#settingsBtn")
    assert not p.is_checked('#categoryCheckboxes [data-cat="jeu"]')
    assert p.input_value("#rawgKeyInput") == "fictif"
    p.check('#categoryCheckboxes [data-cat="jeu"]')
    p.click("#saveSettings")
    assert p.locator("#grid .card").count() == 300
    print("Réglages, positions, défilement, clavier et préférences OK")
finally:
    end()
