"""Lyric Studio unattended renderer and official Meta publishing client."""
from __future__ import annotations
import argparse, base64, datetime as dt, hashlib, json, math, os, re, subprocess, sys, tempfile, time
from pathlib import Path
from urllib import request, error, parse
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
TZ = ZoneInfo("Asia/Ulaanbaatar")
THEMES = ("plain", "white", "red", "blue")
PALETTE = ("#C4A5FF","#83D5FF","#F7BE78","#F5A6C9","#A8E6B0","#F5E58C")
LIGHT = ("#7041A8","#12658A","#99500C","#A83769","#277447","#78600B")
HAN = re.compile(r"[\u3400-\u9fff]")
STATE_BRANCH = "lyricstudio-state"
STATE_PATH = "automated-reels-state.json"
W,H = 1080,1920

class ApiError(RuntimeError):
    def __init__(self, status, action, detail=""):
        self.status = status
        # Do not show raw payloads, URLs, secrets or private queue contents.
        super().__init__(f"{action}: HTTP {status}" + (f" ({detail})" if detail else ""))

def api(url, method="GET", headers=None, data=None, action="API request"):
    req = request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with request.urlopen(req, timeout=90) as f:
            return json.loads(f.read(2_000_000))
    except error.HTTPError as exc:
        detail=""
        try:
            payload=json.loads(exc.read(10000))
            code=payload.get("error",{}).get("code")
            if isinstance(code,int): detail=f"Meta error {code}"
        except Exception: pass
        raise ApiError(exc.code,action,detail) from None
    except (error.URLError, TimeoutError, OSError, ValueError):
        raise RuntimeError(f"{action} failed; check connectivity and credentials.") from None

def run(args):
    p=subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p.returncode: raise RuntimeError(f"{Path(args[0]).name} failed (exit {p.returncode}); check inputs and dependencies.")
    return p.stdout

def safe_text(s, limit=300):
    return isinstance(s,str) and bool(s.strip()) and len(s)<=limit and not any(ord(c)<32 and c not in "\n\t" for c in s)

def validate_queue(raw):
    if not isinstance(raw,list) or not raw or len(raw)>200:
        raise ValueError("Queue must contain 1–200 authorized tracks.")
    ids=set()
    for x in raw:
        if not isinstance(x,dict) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}",str(x.get("id",""))) or x["id"] in ids:
            raise ValueError("Each track needs a unique ID (letters, numbers, dash, underscore).")
        ids.add(x["id"])
        for k in ("title","artist","rights_note"):
            if not safe_text(x.get(k)): raise ValueError(f"Each track needs {k}.")
        if x.get("rights_confirmed") is not True:
            raise ValueError("Every song must explicitly authorize the audio, lyrics, translation and Instagram video reuse.")
        if not isinstance(x.get("audio_url"),str) or parse.urlsplit(x["audio_url"]).scheme!="https":
            raise ValueError("Each track requires an authorized direct HTTPS audio URL (not a SoundCloud page).")
        if x.get("theme") not in (None,*THEMES): raise ValueError("Invalid theme.")
        if "clip_start" in x and (not isinstance(x["clip_start"],(float,int)) or not math.isfinite(x["clip_start"]) or x["clip_start"]<0):
            raise ValueError("Invalid clip_start.")
        if not isinstance(x.get("clip_length",30),(float,int)) or not 15<=x.get("clip_length",30)<=30:
            raise ValueError("clip_length must be 15–30 seconds.")
    return raw

def track_key(item): return hashlib.sha256(item["id"].encode()).hexdigest()[:24]

def choose(queue,state,day):
    if any(v["status"]=="pending" for v in state["days"].values()):
        raise RuntimeError("A previous publish has an uncertain outcome. Reconcile the state branch before another publish.")
    if day in state["days"]: return None
    used={v["track"] for v in state["days"].values() if v["status"]=="published"}
    return next((x for x in queue if track_key(x) not in used),None)

def download_audio(url,dest):
    # Only use the direct file expressly supplied by the owner; never scrape a streaming player.
    if parse.urlsplit(url).scheme!="https": raise ValueError("HTTPS required.")
    try:
        with request.urlopen(request.Request(url,headers={"User-Agent":"LyricStudio/1.0"}),timeout=60) as f:
            if parse.urlsplit(f.geturl()).scheme!="https": raise ValueError("Insecure audio redirect.")
            content=f.headers.get("Content-Type","").lower()
            if "html" in content or "mpegurl" in content: raise ValueError("Audio URL returned a web page/playlist.")
            size=0
            with open(dest,"wb") as out:
                while chunk:=f.read(65536):
                    size+=len(chunk)
                    if size>60*1024*1024: raise ValueError("Audio exceeds the 60 MB limit.")
                    out.write(chunk)
            if size<100: raise ValueError("Audio download was empty.")
    except (error.URLError,OSError): raise RuntimeError("Authorized audio download failed.") from None

def probe(path):
    return json.loads(run(["ffprobe","-v","error","-protocol_whitelist","file,pipe","-show_streams","-show_format","-of","json",str(path)]))

def duration(path):
    info=probe(path)
    if not any(x["codec_type"]=="audio" for x in info["streams"]): raise ValueError("Source has no audio track.")
    d=float(info["format"]["duration"])
    if not math.isfinite(d) or not 15<=d<=900: raise ValueError("Source audio must be 15 seconds–15 minutes.")
    return d

def parse_lrc(lrc,d):
    offset=re.search(r"\[offset:([+-]?\d+)\]",lrc,re.I)
    shift=int(offset.group(1))/1000 if offset else 0
    entries=[]
    for row in lrc.splitlines():
        marks=list(re.finditer(r"\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]",row))
        lyric=re.sub(r"\[[^\]]+\]","",row).strip()
        if not HAN.search(lyric): continue
        for mark in marks:
            sec=int(mark[1])*60+int(mark[2])+float("0."+(mark[3] or "0"))+shift
            if 0<=sec<d: entries.append((sec,lyric))
    entries.sort()
    out=[]
    for i,(start,zh) in enumerate(entries):
        end=min(d,entries[i+1][0] if i+1<len(entries) else start+4)
        if end-start>=.3: out.append({"start":start,"end":end,"text":zh})
    if not out: raise ValueError("No usable Chinese timestamps in LRC.")
    return out

def transcribe(path):
    from faster_whisper import WhisperModel
    model=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=4)
    segments,_=model.transcribe(str(path),language="zh",beam_size=3,vad_filter=False,condition_on_previous_text=False)
    out=[]
    for s in segments:
        zh=s.text.strip()
        if HAN.search(zh) and s.avg_logprob>=-1.0 and s.no_speech_prob<.65 and s.end-s.start>=.3:
            out.append({"start":s.start,"end":s.end,"text":zh})
    if len(out)<2: raise ValueError("Insufficient reliable Chinese vocal segments; provide accurate LRC or project JSON.")
    return out

def validate_project(lines,d):
    if not isinstance(lines,list) or not lines or len(lines)>500: raise ValueError("Invalid project line list.")
    out=[]
    for l in lines:
        z=l["zh"].split("|"); p=l["py"].split("|"); m=l["mn"]
        if not 1<=len(z)<=6 or len(z)!=len(p) or not all(safe_text(v,180) for v in z+p) or not isinstance(m,list) or not m:
            raise ValueError("Invalid project color groups.")
        if not all(isinstance(a,list) and len(a)==2 and type(a[0]) is int and 0<=a[0]<len(z) and safe_text(a[1],180) for a in m): raise ValueError("Invalid Mongolian group mapping.")
        start,end=float(l["start"]),float(l["end"])
        if not math.isfinite(start) or not math.isfinite(end) or not 0<=start<end<=d+.5: raise ValueError("Project timing does not match recording.")
        out.append({"zh":l["zh"],"py":l["py"],"mn":m,"start":start,"end":min(d,end)})
    out.sort(key=lambda x:x["start"])
    if any(a["end"]>b["start"]+.05 for a,b in zip(out,out[1:])): raise ValueError("Project has overlapping subtitles.")
    return out

def excerpt(lines,d,item):
    length=min(float(item.get("clip_length",30)),d)
    # Prefer dense voiced sections, not simply the intro. Explicit offsets override selection.
    candidates=[max(0,min(l["start"],d-length)) for l in lines]
    def coverage(s):
        return sum(max(0,min(s+length,l["end"])-max(s,l["start"])) for l in lines)
    start=float(item["clip_start"]) if "clip_start" in item else max(candidates,key=coverage)
    if start+length>d+.01: raise ValueError("Requested excerpt exceeds audio duration.")
    if coverage(start)<length*.25: raise ValueError("Excerpt has too little recognized lyric coverage.")
    visible=[]
    for l in lines:
        a,b=max(start,l["start"]),min(start+length,l["end"])
        if b-a>=.25: visible.append({**l,"start":a-start,"end":b-start})
    return start,length,visible

def split_groups(text):
    import jieba
    words=[w.strip() for w in jieba.cut(text) if w.strip() and w.strip() not in "|"]
    # Join adjacent groups until there are at most six visible colors.
    while len(words)>6:
        i=min(range(len(words)-1),key=lambda i:len(words[i])+len(words[i+1]))
        words[i:i+2]=["".join(words[i:i+2])]
    return words

class Translator:
    """CPU INT8 MADLAD translation; use identical source chunk IDs in every row."""
    def __init__(self):
        import ctranslate2
        from huggingface_hub import snapshot_download
        from transformers import AutoTokenizer
        model=snapshot_download("Nextcloud-AI/madlad400-3b-mt-ct2-int8_float32")
        self.tokenizer=AutoTokenizer.from_pretrained("google/madlad400-3b-mt")
        self.model=ctranslate2.Translator(model,device="cpu",compute_type="int8",intra_threads=4)
    def translate(self, texts):
        tok=self.tokenizer
        inputs=[tok.convert_ids_to_tokens(tok.encode("<2mn> "+t)) for t in texts]
        result=self.model.translate_batch(inputs,beam_size=3,max_decoding_length=80,max_batch_size=8)
        outs=[tok.decode(tok.convert_tokens_to_ids(r.hypotheses[0]),skip_special_tokens=True).strip() for r in result]
        if any(not s for s in outs): raise ValueError("Machine translation returned an empty phrase.")
        return outs

def auto_groups(lines):
    from pypinyin import lazy_pinyin,Style
    grouped=[split_groups(l["text"]) for l in lines]
    if any(not g for g in grouped): raise ValueError("Chinese segmentation returned empty lines.")
    unique=list(dict.fromkeys(w for g in grouped for w in g))
    words=Translator().translate(unique)
    mapping=dict(zip(unique,words))
    result=[]
    for l,g in zip(lines,grouped):
        py=[" ".join(lazy_pinyin(w,style=Style.TONE,neutral_tone_with_five=False)) for w in g]
        mn=[[i,mapping[w]] for i,w in enumerate(g)]
        if not any(re.search(r"[А-Яа-яЁёӨөҮү]",text) for _,text in mn):
            raise ValueError("Translation was not recognizable Mongolian Cyrillic.")
        result.append({"zh":"|".join(g),"py":"|".join(py),"mn":mn,"start":l["start"],"end":l["end"]})
    return result

def fonts(size,zh=False):
    from PIL import ImageFont
    path="/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc" if zh else "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
    return ImageFont.truetype(path,size,index=2 if zh else 0)

def background(theme):
    from PIL import Image,ImageDraw
    if theme in ("plain","white"): return Image.new("RGB",(W,H),"white" if theme=="white" else "black")
    c=((101,28,52),(16,4,8)) if theme=="red" else ((23,62,109),(2,9,22))
    # Mirror the editor's radial center; small canvas resized smoothly.
    img=Image.new("RGB",(135,240)); px=img.load()
    for y in range(240):
        for x in range(135):
            f=min(1,math.hypot((x-67.5)*8,(y-86)*8)/(H*.75))
            px[x,y]=tuple(round(a+(b-a)*f) for a,b in zip(*c))
    img=img.resize((W,H),Image.Resampling.BICUBIC)
    if theme=="blue":
        d=ImageDraw.Draw(img)
        for i in range(52):
            x=(i*113+151)%W;y=(i*167+72)%H
            d.line((x,y,x-5,y+20+i%8),fill=(29,59,95),width=1)
    return img

def draw_row(img,parts,y,size,gap,zh,theme):
    from PIL import ImageDraw
    d=ImageDraw.Draw(img); colors=LIGHT if theme=="white" else PALETTE
    while True:
        f=fonts(size,zh); widths=[d.textlength(s,font=f) for _,s in parts]
        width=sum(widths)+gap*(len(parts)-1)
        if width<=W-132: break
        size=int(size*.93)
        if size<24: raise ValueError("Lyric line is too long for legible 9:16 rendering.")
    x=(W-width)/2
    for (k,txt),w in zip(parts,widths):
        d.text((x,y),txt,font=f,fill=colors[k%6],anchor="lm")
        x+=w+gap

def render(lines,audio,start,length,theme,out,work):
    base=background(theme)
    # Freeze subtitle frames, change at exact timestamp; 30fps output snaps to nearest frame.
    frames=[]
    def add(l,span):
        if span<=0: return
        img=base.copy()
        if l:
            draw_row(img,list(enumerate(l["zh"].split("|"))),H*.442,94,10,True,theme)
            draw_row(img,list(enumerate(l["py"].split("|"))),H*.5,54,20,False,theme)
            draw_row(img,l["mn"],H*.56,49,16,False,theme)
        name=f"frame-{len(frames):04}.png"; img.save(work/name)
        frames.append((name,span))
    cursor=0.
    for l in lines:
        a=max(cursor,l["start"]); b=min(length,l["end"])
        if b<=a: continue
        add(None,a-cursor); add(l,b-a); cursor=b
    add(None,length-cursor)
    if not frames: raise ValueError("Nothing to render.")
    path=work/"concat.txt"
    path.write_text("ffconcat version 1.0\n"+"".join(f"file '{n}'\nduration {s:.6f}\n" for n,s in frames)+f"file '{frames[-1][0]}'\n")
    run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","concat","-safe","1","-i",str(path),"-ss",str(start),"-protocol_whitelist","file,pipe","-i",str(audio),"-t",str(length),"-map","0:v:0","-map","1:a:0","-vf","fps=30,format=yuv420p","-c:v","libx264","-threads","4","-preset","veryfast","-crf","20","-c:a","aac","-b:a","128k","-ar","48000","-ac","2","-movflags","+faststart",str(out)])
    info=probe(out); video=next(s for s in info["streams"] if s["codec_type"]=="video")
    if (video["width"],video["height"],video["codec_name"])!=(W,H,"h264") or not any(s["codec_name"]=="aac" for s in info["streams"]) or abs(float(info["format"]["duration"])-length)>.12:
        raise RuntimeError("Rendered reel did not pass media verification.")

def prepare(item,out,work,theme):
    audio=work/"audio.media"; download_audio(item["audio_url"],audio); d=duration(audio)
    if item.get("project"):
        lines=validate_project(item["project"].get("lines",[]),d)
        start,length,lines=excerpt(lines,d,item)
    else:
        if item.get("allow_machine_translation") is not True:
            raise ValueError("Provide a Lyric Studio project or expressly enable machine translation for this track.")
        raw=parse_lrc(item["lrc"],d) if item.get("lrc") else transcribe(audio)
        start,length,raw=excerpt(raw,d,item); lines=auto_groups(raw)
    render(lines,audio,start,length,theme,out,work)
    return lines

def caption(item):
    # Always keep attribution and license notice. No fabricated artist or song data.
    return f"{item['title']} — {item['artist']}\n中文 · pinyin · монгол\n{item['rights_note']}\n\n#chineselyrics #mongoliantranslation #pinyin #mandarin #lyricstudio"[:2200]

class State:
    def __init__(self):
        repo=os.environ["GITHUB_REPOSITORY"]
        if not re.fullmatch(r"[\w.-]+/[\w.-]+",repo): raise ValueError("Invalid repository.")
        self.base=f"https://api.github.com/repos/{repo}"
        self.headers={"Authorization":"Bearer "+os.environ["GH_STATE_TOKEN"],"Accept":"application/vnd.github+json"}
        self.sha=None; self.exists=True
    def call(self,path,method="GET",body=None):
        return api(self.base+path,method,self.headers,json.dumps(body).encode() if body is not None else None,"GitHub state")
    def read(self):
        try:
            r=self.call(f"/contents/{STATE_PATH}?ref={STATE_BRANCH}")
            self.sha=r["sha"]
            state=json.loads(base64.b64decode(r["content"]))
            if not isinstance(state.get("days"),dict): raise ValueError("Invalid state file.")
            return state
        except ApiError as exc:
            if exc.status!=404: raise
            # Distinguish a brand-new state branch from lost state.
            try: self.call(f"/git/ref/heads/{STATE_BRANCH}")
            except ApiError as e:
                if e.status!=404: raise
                self.exists=False
                return {"days":{}}
            raise RuntimeError("Existing state branch has no state file. Do not recreate without checking past posts.")
    def write(self,state):
        if not self.exists:
            self.call("/git/refs","POST",{"ref":f"refs/heads/{STATE_BRANCH}","sha":os.environ["GITHUB_SHA"]})
            self.exists=True
        body={"message":"Update automated Reel publication ledger","branch":STATE_BRANCH,"content":base64.b64encode((json.dumps(state,indent=2)+"\n").encode()).decode()}
        if self.sha: body["sha"]=self.sha
        r=self.call(f"/contents/{STATE_PATH}","PUT",body); self.sha=r["content"]["sha"]

class Meta:
    def __init__(self):
        self.token=os.environ["META_ACCESS_TOKEN"]
        self.ig=os.environ["META_IG_USER_ID"]
        self.expected=os.environ["META_EXPECTED_USERNAME"].strip().lstrip("@").lower()
        mode=os.environ.get("META_API_MODE","facebook")
        version=os.environ.get("META_API_VERSION","v23.0")
        if not re.fullmatch(r"v\d+\.0",version) or not self.ig.isdigit() or not self.expected or mode not in ("facebook","instagram"):
            raise ValueError("Invalid Meta configuration.")
        self.base=f"https://graph.{mode}.com/{version}"
        self.headers={"Authorization":"Bearer "+self.token}
    def call(self,path,params=None,method="GET"):
        encoded=parse.urlencode(params or {})
        url=self.base+"/"+path
        body=None
        if method=="GET" and encoded: url+="?"+encoded
        if method=="POST": body=encoded.encode()
        return api(url,method,self.headers,body,"Meta "+method)
    def verify(self):
        data=self.call(self.ig,{"fields":"id,username"})
        if str(data.get("id"))!=self.ig or data.get("username","").lower()!=self.expected:
            raise RuntimeError("Meta credentials do not match the configured Instagram username.")
        return data["username"]
    def upload(self,video,text):
        data=self.call(self.ig+"/media",{"media_type":"REELS","upload_type":"resumable","caption":text,"share_to_feed":"true"},"POST")
        cid=str(data.get("id","")); uri=data.get("uri","")
        parts=parse.urlsplit(uri)
        if not cid.isdigit() or parts.scheme!="https" or parts.hostname!="rupload.facebook.com" or parts.username or parts.password:
            raise RuntimeError("Meta did not return a trusted resumable upload URL. Check Facebook Login permissions.")
        # Stream only the generated reel directly to Meta; no public file hosting.
        data=video.read_bytes()
        resp=api(uri,"POST",{"Authorization":"OAuth "+self.token,"offset":"0","file_size":str(len(data)),"Content-Type":"application/octet-stream"},data,"Meta video upload")
        if resp.get("success") is False: raise RuntimeError("Meta declined video upload.")
        for _ in range(30):
            info=self.call(cid,{"fields":"status_code"})
            if info.get("status_code")=="FINISHED": return cid
            if info.get("status_code") in ("ERROR","EXPIRED"): raise RuntimeError("Meta container processing failed.")
            time.sleep(10)
        raise RuntimeError("Meta processing timed out before publication.")
    def publish(self,cid):
        result=self.call(self.ig+"/media_publish",{"creation_id":cid},"POST")
        media=str(result.get("id",""))
        if not media.isdigit(): raise RuntimeError("No confirmed Instagram media ID; do not retry blindly.")
        return media

def wait_for_slot(day):
    now=dt.datetime.now(TZ)
    target=dt.datetime.combine(dt.date.fromisoformat(day),dt.time(20),TZ)
    if now<target: time.sleep((target-now).total_seconds())
    if dt.datetime.now(TZ)>target+dt.timedelta(minutes=45):
        raise RuntimeError("Missed today's publication window; no late post was sent.")

def self_test(out,work):
    # Original test phrases and generated test tone, never published.
    audio=work/"test.wav"
    run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","lavfi","-i","sine=frequency=440:sample_rate=48000:duration=4",str(audio)])
    lines=[{"zh":"今天|很好","py":"Jīntiān|hěn hǎo","mn":[[0,"Өнөөдөр"],[1,"сайхан байна"]],"start":0,"end":2},
           {"zh":"一起|学习","py":"Yìqǐ|xuéxí","mn":[[0,"Хамтдаа"],[1,"сурцгаая"]],"start":2,"end":4}]
    render(lines,audio,0,4,"blue",out,work)
    print("Synthetic video, audio and subtitle rendering passed.")

def main():
    p=argparse.ArgumentParser(); p.add_argument("mode",choices=("self-test","verify","preview","scheduled","publish-now"))
    p.add_argument("--out",default="reel-output"); args=p.parse_args()
    out=Path(args.out).resolve(); out.mkdir(parents=True,exist_ok=True); video=out/"reel.mp4"
    if args.mode=="verify":
        print("Meta account verified: @"+Meta().verify()); return
    if args.mode in ("scheduled","publish-now") and os.environ.get("AUTOPUBLISH_ENABLED")!="true":
        print("Publishing disabled. Set repository variable AUTOPUBLISH_ENABLED=true only after tests."); return
    with tempfile.TemporaryDirectory(prefix="lyricstudio-") as tmp:
        work=Path(tmp)
        if args.mode=="self-test": self_test(video,work); return
        raw=os.environ.get("LYRICSTUDIO_QUEUE_JSON","")
        if not raw: raise ValueError("Set LYRICSTUDIO_QUEUE_JSON in GitHub Actions secrets.")
        queue=validate_queue(json.loads(raw))
        now=dt.datetime.now(TZ); day=now.date().isoformat()
        live=args.mode in ("scheduled","publish-now")
        if args.mode=="scheduled" and not dt.time(19)<=now.time()<=dt.time(20,45):
            raise RuntimeError("Scheduled run started outside the intended evening window.")
        ledger=State() if live else None
        state=ledger.read() if ledger else {"days":{}}
        item=choose(queue,state,day)
        if not item:
            print("Already posted today, or no unused cleared tracks remain."); return
        meta=Meta() if live else None
        if meta: meta.verify()
        theme=item.get("theme") or THEMES[(now.date().toordinal())%len(THEMES)]
        lines=prepare(item,video,work,theme)
        text=caption(item)
        if not live:
            (out/"project.json").write_text(json.dumps({"title":item["title"],"bg":theme,"scale":100,"lines":lines},ensure_ascii=False,indent=2))
            (out/"caption.txt").write_text(text)
            print("Preview created; no Instagram calls or publication.")
            return
        cid=meta.upload(video,text)
        if args.mode=="scheduled": wait_for_slot(day)
        # Commit a durable pending marker BEFORE calling the irreversible publish endpoint.
        state["days"][day]={"track":track_key(item),"status":"pending","container":cid}
        ledger.write(state)
        media=meta.publish(cid)
        state["days"][day].update(status="published",media_id=media)
        ledger.write(state)
        print("Confirmed Instagram Reel published. Media ID:",media)

if __name__=="__main__":
    try: main()
    except Exception as exc:
        # Input/model/library exceptions may contain private URLs. Expose only controlled errors.
        print(str(exc) if type(exc) in (ValueError,RuntimeError,ApiError) and not isinstance(exc,json.JSONDecodeError) else f"Automation failed ({type(exc).__name__}).",file=sys.stderr)
        sys.exit(1)
