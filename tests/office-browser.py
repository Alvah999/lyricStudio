from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,os
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROME") or None,args=['--no-sandbox'])
    for w,h in [(1440,980),(390,844)]:
        tab=browser.new_page(viewport={'width':w,'height':h})
        errors=[]
        tab.on('pageerror',lambda e:errors.append(str(e)))
        tab.goto('http://127.0.0.1:%d/hq/'%server.server_port)
        tab.set_default_timeout(7000)
        assert tab.locator('#rooms button').count()==7
        tab.locator('#rooms button').nth(4).click()
        assert 'Ren' in tab.locator('#who').inner_text()
        tab.locator('#pause').click()
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth')
        tab.screenshot(path=f'office-{w}.png',full_page=True)
        tab.locator('#demo').click()
        assert tab.locator('#words input').count()==15
        assert tab.locator('#send').is_disabled()
        tab.locator('#review .close').click()
        tab.locator('#lyrics').set_input_files('agents/example.lrc')
        tab.locator('#prepare').click()
        tab.locator('#review').wait_for()
        assert tab.locator('#words input').count()==3
        tab.locator('#consent').check()
        tab.locator('#send').click()
        tab.locator('#auth').wait_for()
        assert not errors,errors
        tab.close()
    browser.close()
server.shutdown()
