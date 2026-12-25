"""Exercise the browser + loopback integration without sending a real production."""
from pathlib import Path
import json,os,sys,threading
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import cursor_hq
from playwright.sync_api import sync_playwright
srv=cursor_hq.serve()
threading.Thread(target=srv.serve_forever,daemon=True).start()
calls=[]
def fake(path,body=None):
    calls.append(path)
    if path.endswith('/dispatches'):
        assert json.loads(body)['ref']=='main'
        return 200,b'{"workflow_run_id":12345}'
    if path.endswith('/jobs'):
        return 200,b'{"jobs":[{"name":"studio","status":"completed","conclusion":"success","steps":[]}]}'
    if path.endswith('/artifacts'):
        return 200,b'{"artifacts":[{"id":234,"name":"Studio-cut","expired":false}]}'
    return 404,b'{}'
with patch('cursor_hq.gh',fake),patch('cursor_hq.download',return_value=(200,b'fake MP4')),sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROME") or None,args=['--no-sandbox'])
    tab=browser.new_page()
    tab.set_default_timeout(7000)
    tab.goto(srv.origin+'/hq/')
    assert 'Cursor' in tab.locator('#connection').inner_text()
    tab.locator('#demo').click()
    tab.locator('#consent').check()
    tab.locator('#send').click()
    tab.locator('#mp4').wait_for()
    assert tab.locator('#mp4').get_attribute('href').startswith('blob:')
    assert sum(v.endswith('/dispatches') for v in calls)==1
    assert tab.evaluate("failure(403,new Headers({'x-ratelimit-remaining':'0'})).retry>0")
    assert tab.evaluate("failure(429,new Headers({'retry-after':'30'})).retry===30000")
    assert tab.evaluate("failure(403,new Headers()).retry===0")
    assert tab.evaluate("failure(401,new Headers()).retry===0")
    assert tab.evaluate("failure(502,new Headers()).retry>0")
    assert tab.evaluate("fetch('/office-api/runs/12345/jobs').then(r=>r.status)") == 403
    assert tab.evaluate("fetch('/office-api/runs/12345/cancel',{method:'POST',headers:{'X-Studio':'local-v1'}}).then(r=>r.status)") == 403
    browser.close()
srv.shutdown()
