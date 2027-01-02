"""Parcours JSON et sélecteurs réels, sans compte ni service externe."""
import base64
import json
from base import browser, end, export, new, root, tab

row = dict(title="Orbite", category="serie", source="manual", externalId="s1",
           status="en_cours", dateAdded="2020-01-01", genres=["Aventure"], poster="assets/dune.webp")
p = new()
try:
    print("Navigateur", browser.version)
    p.click("#recover")
    assert p.evaluate("document.activeElement.id === 'importBtn'")
    assert p.locator("#backupData").get_by_role("heading", name="Sauvegarde et données").count() == 1
    with p.expect_file_chooser() as picker:
        p.click("#importBtn")
    picker.value.set_files(dict(name="test.json", mimeType="application/json",
                                buffer=json.dumps([row]).encode()))
    p.click("#replaceChoice")
    p.wait_for_selector("#grid .card")
    assert not p.locator("main #importBtn, main #exportBtn, main #saveJson").count()
    p.click("#backupReminderSettings")
    assert p.evaluate("document.activeElement.id === 'saveJson'")
    assert export(p, "#saveJson")[0]["title"] == "Orbite"
    image = export(p, "#exportImagesBtn")[0]["poster"]
    assert image.startswith("data:image/webp;base64,"), image[:48]
    assert base64.b64decode(image.split(",", 1)[1]) == (root / row["poster"]).read_bytes()
    saved = export(p)
    assert saved["version"] == 3 and saved["items"][0]["title"] == "Orbite"
    tab(p, "home")
    assert not p.is_visible("#recover")
    p.click("#settingsBtn")
    p.click("#pasteBackup")
    p.fill("#jsonText", json.dumps(saved))
    p.click("#importPaste")
    p.wait_for_selector("#restoreProfile")
    p.click("#cancelReview")
    tab(p, "library")
    assert p.locator("#grid .card").count() == 1

    # Les options restent celles des select, y compris dans les fiches dynamiques.
    p.click("#grid .card")
    p.wait_for_selector("#ratingSelect")
    assert p.evaluate("""() => [...document.querySelectorAll('select')].every(s =>
        (s.labels.length || s.ariaLabel) && getComputedStyle(s).appearance === 'base-select')""")
    p.click("#ratingSelect")
    p.keyboard.press("Escape")
    assert p.is_visible("#detailOverlay.open")
    p.click("#closeDetail")
    initial = p.locator("#sortBy").bounding_box()
    p.focus("#sortBy")
    for key in ["Space", "ArrowDown", "Enter"]:
        p.keyboard.press(key)
    assert p.input_value("#sortBy") == "recent"
    assert p.locator("#sortBy").bounding_box()["width"] == initial["width"]
    p.click("#filterTools")
    p.select_option("#genre31", label="Aventure")
    assert p.locator("#grid .card").count() == 1
    p.click("#reset31")
    tab(p, "calendar")
    p.click("#calNew")
    p.fill("#dateSearch", "Orbi")
    assert p.locator("#dateTitle option:checked").text_content().startswith("Orbite")
    p.keyboard.press("Escape")

    touch = browser.new_context(has_touch=True, viewport=dict(width=390, height=844),
                                service_workers="block", reduced_motion="reduce")
    t = new(ctx=touch)
    tab(t, "library")
    assert t.is_visible("#emptyState [data-import]")
    with t.expect_file_chooser():
        t.tap("#emptyState [data-import]")
    for w, h in [(320,568), (390,844), (844,390), (820,1180), (1180,820)]:
        t.set_viewport_size(dict(width=w, height=h))
        assert t.evaluate("document.body.scrollWidth <= innerWidth"), w
        if t.is_visible("#category40"):
            t.tap("#category40")
            t.tap('#category40 option[value="serie"]')
            assert t.input_value("#category40") == "serie"
        t.tap("#settingsBtn")
        assert t.locator("#backupData").evaluate("e => e.scrollWidth <= e.clientWidth"), w
        t.tap("#closeSettings")
    print("Récupération, exports, collage, menus, clavier et tactile OK")
finally:
    end()
