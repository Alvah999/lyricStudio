"""Local-only bridge from the trusted Studio HQ checkout to GitHub CLI."""
import json
import os
import re
import shutil
import subprocess
import sys
import webbrowser
import zipfile
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
REPO='Alvah999/lyricStudio'
API='repos/'+REPO+'/actions/'
WF='workflows/studio-office.yml/'
PATHS={
    'GET':r'(?:workflows/studio-office\.yml/runs\?(?:per_page=(?:1|6)|event=workflow_dispatch&per_page=30)|runs/[0-9]{1,16}/(?:jobs|artifacts)|cut/[0-9]{1,16})',
    'POST':r'workflows/studio-office\.yml/dispatches'
}

def gh(path, body=None, output=subprocess.PIPE):
    args=['gh','api','--hostname','github.com',API+path]
    if body is not None:
        args+=['--method','POST','--input','-']
    proc=subprocess.run(args,input=body,stdout=output,stderr=subprocess.PIPE,timeout=150,
                        env={**os.environ,'GH_PROMPT_DISABLED':'1','GH_NO_UPDATE_NOTIFIER':'1'})
    if proc.returncode:
        err=proc.stderr.decode(errors='replace')
        status=re.search(r'HTTP (\d{3})',err)
        if 'rate limit' in err.lower():return 429,b'{}'
        return (int(status[1]) if status else 502),b'{}'
    return 200,proc.stdout or b'{}'

def validate_job(data):
    if data['ref']!='main' or not re.fullmatch('[a-f0-9-]{12}',data['inputs']['job']):
        raise ValueError()
    project=json.loads(data['inputs']['project'])
    if not 1<=len(project['lines'])<=40 or len(project['brief'])>800:raise ValueError()
    return json.dumps({'ref':'main','inputs':{'job':data['inputs']['job'],'project':data['inputs']['project']}},ensure_ascii=False).encode()

def download(run):
    status,raw=gh('runs/'+run+'/artifacts')
    if status!=200:return status,raw
    item=next((a for a in json.loads(raw)['artifacts'] if a['name']=='Studio-cut' and not a['expired']),None)
    if not item:return 404,b'{}'
    if not 0<item['size_in_bytes']<250_000_000:return 413,b'{}'
    with TemporaryDirectory() as temp:
        path=Path(temp)/'cut.zip'
        with path.open('wb') as f:
            status,raw=gh('artifacts/'+str(int(item['id']))+'/zip',output=f)
        if status!=200:return status,raw
        with zipfile.ZipFile(path) as archive:
            info=archive.getinfo('reel.mp4')
            if not 0<info.file_size<250_000_000:raise ValueError()
            video=archive.read(info)
            if video[4:8]!=b'ftyp':raise ValueError()
            return 200,video

class HQ(BaseHTTPRequestHandler):
    def reply(self,status,body=b'{}',mime='application/json'):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host')!=self.server.origin[7:]:return self.reply(403)
        if self.path.startswith('/office-api/'):
            path=self.path[len('/office-api/'):]
            if (self.headers.get('X-Studio')!='local-v1' or
                self.headers.get('Origin',self.server.origin)!=self.server.origin or
                (self.command=='POST' and self.headers.get('Origin')!=self.server.origin) or
                not re.fullmatch(PATHS[self.command],path)):return self.reply(403)
            try:
                body=None
                if self.command=='POST':
                    size=int(self.headers.get('Content-Length',0))
                    if not 0<size<=65536:return self.reply(413)
                    body=validate_job(json.loads(self.rfile.read(size)))
                if path.startswith('cut/'):
                    status,data=download(path.split('/')[1])
                    return self.reply(status,data,'video/mp4' if status==200 else 'application/json')
                return self.reply(*gh(path,body))
            except (ValueError,TypeError,KeyError,zipfile.BadZipFile):return self.reply(400)
            except (OSError,subprocess.SubprocessError):return self.reply(502)
        if self.command!='GET':return self.reply(405)
        path=urlsplit(self.path).path
        if path in ('/','/hq/'):path='/hq/index.html'
        if not re.fullmatch(r'/(lrc.js|hq/(index\.html|office\.css|building\.js|studio\.js|whisper\.js))',path):
            return self.reply(404)
        data=(ROOT/path[1:]).read_bytes()
        if path.endswith('.html'):
            data=data.replace(b'content="no-referrer"',b'content="same-origin"').replace(b'<html lang="en">',b'<html lang="en" data-cursor="1">').replace(
                b'href="../"',b'href="https://lyric-studio-hq.vercel.app/" target="_blank" rel="noopener"')
        self.reply(200,data,{'.js':'text/javascript','.css':'text/css','.html':'text/html'}[Path(path).suffix]+'; charset=utf-8')
    do_POST=do_GET

def serve():
    server=ThreadingHTTPServer(('127.0.0.1',0),HQ)
    server.origin='http://127.0.0.1:'+str(server.server_port)
    return server

if __name__=='__main__':
    if not shutil.which('gh'):sys.exit('Install GitHub CLI from https://cli.github.com then run this task again.')
    if subprocess.run(['gh','auth','status','--hostname','github.com'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:
        subprocess.run(['gh','auth','login','--hostname','github.com','--web'],check=True)
    code,_=gh(WF+'runs?per_page=1')
    if code!=200:sys.exit(f'GitHub returned {code}. Check gh auth status and access to {REPO}.')
    with serve() as srv:
        print('Studio HQ:',srv.origin+'/hq/','· Keep this terminal open. Ctrl+C to stop.',flush=True)
        webbrowser.open(srv.origin+'/hq/')
        try:srv.serve_forever()
        except KeyboardInterrupt:pass
