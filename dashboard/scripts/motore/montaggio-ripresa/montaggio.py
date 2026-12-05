#!/usr/bin/env python3
"""Passo 8 del motore: montaggio. Ingresso: clip + parole con i secondi + copione delle scene. Uscita: video con e senza sottotitoli + rapporto qualità.
Uso:  montaggio.py spec.json -o cartella_uscita [--parole]
      --parole   stampa le parole numerate con i secondi (per scrivere gli ancoraggi w12, w12e) e si ferma."""
import json,sys,os,re,subprocess,shutil,argparse,wave,math
import numpy as np
from PIL import Image,ImageDraw
HERE=os.path.dirname(os.path.abspath(__file__))
FPS=25;W,H=1080,1920;SR=48000
PAPER=(244,240,232)
sh=lambda *a,**k:subprocess.run(a,check=True,**k)

def pcm(path,sr):
    raw=subprocess.run(['ffmpeg','-v','error','-i',path,'-ac','1','-ar',str(sr),'-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.int16).astype(np.float32)/32768
def dur_of(path):
    return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',path],capture_output=True,text=True).stdout)
def speech_bounds(a,sr=16000):
    w=int(sr*.01);n=len(a)//w;r=np.sqrt((a[:n*w].reshape(n,w)**2).mean(1))
    thr=max(0.15*np.percentile(r,95),1e-4);idx=np.where(r>thr)[0]
    return (idx[0]*.01,(idx[-1]+1)*.01) if len(idx) else (0,len(a)/sr)

# ---------- 1. linea del tempo ----------
def costruisci_tempo(spec,base_dir,out):
    clips=[];clips_seg=[];words=[];t0=0.0
    for c in spec['clips']:
        f=c['file'] if os.path.isabs(c['file']) else os.path.join(base_dir,c['file'])
        ws=c.get('words')
        if ws is None:
            side=f+'.parole.json'
            if os.path.exists(side):ws=json.load(open(side))
            else:sys.exit(f'Mancano le parole per {f}: mettile in "words" o in {side}')
        ws=[list(w) for w in ws]
        # pulizia testo: scarti, apostrofi, fusioni, correzioni
        drop=set(spec.get('drop',[]));ws=[w for w in ws if w[0] not in drop]
        m=[]
        for w in ws:
            if w[0].startswith("'") and m:m[-1]=[m[-1][0]+w[0],m[-1][1],w[2]]
            else:m.append(w)
        ws=m
        for seq in spec.get('merge',[]):
            k=len(seq)-1;i=0
            while i+k<=len(ws):
                if [x[0].lower().strip('.,') for x in ws[i:i+k]]==[q.lower() for q in seq[:-1]]:
                    tail=ws[i+k-1][0][len(ws[i+k-1][0].rstrip('.,')):]
                    ws[i:i+k]=[[seq[-1]+tail,ws[i][1],ws[i+k-1][2]]]
                i+=1
        fix=spec.get('fix',{});ws=[[fix.get(w[0].strip('.,'),w[0].strip('.,'))+w[0][len(w[0].rstrip('.,')):],w[1],w[2]] for w in ws]
        # "misura": la stessa clip, con gli stessi tempi, ma con la voce di partenza. Inizio, fine e
        # pause si leggono lì: cambiando voce, un fiato reso più forte non deve spostare un taglio
        g=c.get('misura');g=f if not g else (g if os.path.isabs(g) else os.path.join(base_dir,g))
        a=pcm(g,16000);s0,s1=speech_bounds(a);d=len(a)/16000
        ws[0][1]=max(ws[0][1],s0);ws[-1][2]=min(ws[-1][2],s1)
        tin=max(0,s0-spec.get('pad_in',0.05));tout=min(d,s1+spec.get('pad_out',0.10))
        # pause dentro la clip: si accorciano a "pausa_min_s" (default 0.12 s) tagliando il centro del silenzio
        segs=taglia_pause(a,tin,tout,spec.get('pausa_min_s',0.12),spec.get('pausa_da_s',0.20))
        for (x0,x1) in segs:
            n=max(1,round((x1-x0)*FPS));clips_seg.append(dict(file=f,tin=x0,n=n,off=t0,clip=len(clips),soft=bool(clips_seg and clips_seg[-1]['clip']==len(clips))));t0+=n/FPS
        base_off=[c for c in clips_seg if c['clip']==len(clips)]
        def mp(w):
            for c in base_off:
                if w<c['tin']+c['n']/FPS:return c['off']+max(0,w-c['tin'])
            c=base_off[-1];return c['off']+c['n']/FPS
        clips.append(dict(file=f,off=base_off[0]['off']))
        for w in ws:words.append([w[0],round(mp(w[1]),3),round(max(mp(w[2]),mp(w[1])+0.05),3)])
    S=spec.get('velocita',1.05)
    ins=[];fc=[]
    for i,c in enumerate(clips_seg):
        ins+=['-i',c['file']];d=c['n']/FPS
        fc.append(f"[{i}:v]trim=start={c['tin']:.3f}:duration={d:.3f},setpts=PTS-STARTPTS,fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1[v{i}]")
        fc.append(f"[{i}:a]atrim=start={c['tin']:.3f}:duration={d:.3f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=mono,afade=t=in:d=0.012,afade=t=out:st={max(0,d-0.02):.3f}:d=0.02[a{i}]")
    n=len(clips_seg)
    fc.append(''.join(f'[v{i}][a{i}]' for i in range(n))+f'concat=n={n}:v=1:a=1[v0][a0]')
    fc.append(f'[v0]setpts=PTS/{S},fps={FPS}[v];[a0]atempo={S}[a]')
    sh('ffmpeg','-v','error','-y',*ins,'-filter_complex',';'.join(fc),'-map','[v]','-c:v','libx264','-crf','12','-preset','fast','-pix_fmt','yuv420p','-an',f'{out}/base.mp4','-map','[a]','-ar',str(SR),f'{out}/voce.wav')
    for w in words:w[1]=round(w[1]/S,3);w[2]=round(w[2]/S,3)
    for c in clips:c['off']=c['off']/S
    soft=[c['off']/S for c in clips_seg if c['soft']]
    for c in clips_seg:c['off']=c['off']/S
    dur=round(float(subprocess.run(['ffprobe','-v','error','-count_frames','-select_streams','v','-show_entries','stream=nb_read_frames','-of','csv=p=0',f'{out}/base.mp4'],capture_output=True,text=True).stdout)/FPS,3)
    return clips,words,dur,soft

def taglia_pause(a,tin,tout,keep,da,sr=16000):
    w=160;n=len(a)//w;r=np.sqrt((a[:n*w].reshape(n,w)**2).mean(1));thr=0.15*np.percentile(r,95)
    on=r>thr;cuts=[];run=0
    i0,i1=int(tin*100),int(tout*100)
    for i in range(i0,i1):
        if not on[i]:run+=1
        else:
            if run*.01>=da and run*.01>keep+0.06:
                g0=(i-run)*.01;g1=i*.01;cuts.append((g0+keep/2,g1-keep/2))
            run=0
    segs=[];x=tin
    for g0,g1 in cuts:segs.append((x,g0));x=g1
    segs.append((x,tout));return segs

# ---------- 2. ancoraggi ----------
ANC=re.compile(r'^(?:w(\d+)(e?)|(start)|(end))([+-]\d+(?:\.\d+)?)?$')
def risolvi_t(v,words,dur):
    if isinstance(v,(int,float)):return float(v)
    m=ANC.match(v.strip())
    if not m:raise ValueError(f'ancoraggio non valido: {v}')
    if m.group(1) is not None:
        w=words[int(m.group(1))];base=w[2] if m.group(2) else w[1]
    else:base=0.0 if m.group(3) else dur
    return round(base+float(m.group(5) or 0),3)
def risolvi(o,words,dur,key=''):
    if isinstance(o,dict):return {k:risolvi(v,words,dur,k) for k,v in o.items()}
    if isinstance(o,list):return [risolvi(v,words,dur,key) for v in o]
    if key.endswith('_at') or key in('from','to','at') or key.endswith('_ats'):
        if isinstance(o,(str,int,float)) and not isinstance(o,bool):return risolvi_t(o,words,dur)
    return o

# ---------- 3. suoni ----------
def suoni(scenes,dur,rng):
    out=np.zeros(int(SR*(dur+1)))
    def add(t,s,g):
        i=int(max(0,t)*SR);n=min(len(s),len(out)-i)
        if n>0:out[i:i+n]+=s[:n]*g
    def whoosh(d=.35):
        n=int(SR*d);x=rng.standard_normal(n);k=np.linspace(0.02,0.25,n);y=np.zeros(n);acc=0
        for j in range(n):acc+=k[j]*(x[j]-acc);y[j]=acc
        return y*np.sin(np.linspace(0,np.pi,n))**2/(np.abs(y).max()+1e-9)
    def thump():
        n=int(SR*.25);u=np.arange(n)/SR;return np.sin(2*np.pi*np.cumsum(120*np.exp(-u*18)+45)/SR)*np.exp(-u*16)
    def pop():
        n=int(SR*.08);u=np.arange(n)/SR;return np.sin(2*np.pi*(900-5000*u)*u)*np.exp(-u*55)
    def tick():
        n=int(SR*.03);u=np.arange(n)/SR;return np.sin(2*np.pi*2500*u)*np.exp(-u*200)
    def ding():
        n=int(SR*.9);u=np.arange(n)/SR;return (np.sin(2*np.pi*1318*u)+.5*np.sin(2*np.pi*1976*u))*np.exp(-u*5)
    Wh=whoosh()
    for s in scenes:
        p=s.get('params',{});tp=s['template']
        add(s['from']-.05,Wh,.12)
        if s['mode']=='fs':add(s['to']-.25,Wh,.12)
        if tp=='ticket':
            [add(x,tick(),.35) for x in p['stops_at']];add(p['stamp_at'],thump(),.25)
        if tp=='counter':
            [add(x['at'],thump(),.25) for x in p.get('results',[]) if x.get('bad')]
            n=int((p['count_to_at']-p['count_from_at'])*10)
            [add(p['count_from_at']+i/10,tick(),.07) for i in range(n)]
        if tp=='search':
            n=int((p['type_to_at']-p['type_from_at'])*14);[add(p['type_from_at']+i/14,tick(),.10) for i in range(n)]
        if tp=='steps':[add(x,tick(),.35) for x in p['item_ats']]
        if tp in('cta','cta_over'):add(s['from'],ding(),.18)
        if tp=='fs_product':
            [add(p['copies_at']+i*.08,pop(),.18) for i in range(len(p['copy_prices']))];add(p['tag_at'],pop(),.18)
        if tp=='fs_store':add(p['stamp_at'],thump(),.25)
        if tp=='title':add(p['serif_at'],thump(),.2)
    return out

def mix(spec,voce,sfx,dur,out,rng):
    n=int(SR*dur);v=voce[:n];v=np.pad(v,(0,max(0,n-len(v))))
    ms=spec.get('musica','auto');mu=None
    if ms and ms!='nessuna':
        if ms=='auto' or isinstance(ms,dict):
            sys.path.insert(0,HERE);import musica
            o=ms if isinstance(ms,dict) else {};mu=musica.genera(dur+1,o.get('bpm',92),o.get('seed',5))
        else:
            mu=pcm(ms,SR)
            if len(mu)<n:mu=np.tile(mu,int(np.ceil(n/len(mu))))
            mu=mu/max(1e-6,np.abs(mu).max())
        mu=mu[:n];mu=mu*np.minimum(1,np.arange(n)/SR/1.5)*np.minimum(1,(dur-np.arange(n)/SR)/2.0)
    env=np.convolve(np.abs(v),np.ones(int(SR*.05))/int(SR*.05),'same');act=(env>0.02).astype(float)
    act=np.convolve(act,np.ones(int(SR*.3))/int(SR*.3),'same')
    vrms=np.sqrt((v[env>0.02]**2).mean()) if (env>0.02).any() else .1
    stems={'voce':v}
    if mu is not None:
        g=vrms*10**(spec.get('musica_db_sotto_voce',-20)/20)
        duck=1-0.45*act;mu=mu*g/np.sqrt((mu**2).mean())*1.0*duck;stems['musica']=mu
    stems['sfx']=sfx[:n]*vrms*0.9
    m=sum(np.pad(x,(0,n-len(x))) for x in stems.values())
    def wr(p,x):
        w=wave.open(p,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(x,-1,1)*32767).astype(np.int16).tobytes());w.close()
    wr(f'{out}/_mix_pre.wav',m/max(1,np.abs(m).max()/0.95))
    sh('ffmpeg','-v','error','-y','-i',f'{out}/_mix_pre.wav','-af','loudnorm=I=-16:TP=-1.5:LRA=9','-ar',str(SR),f'{out}/audio_finale.wav')
    for k,x in stems.items():np.save(f'{out}/_stem_{k}.npy',np.pad(x,(0,n-len(x))).astype(np.float32))

# ---------- 4. composizione ----------
mask=Image.new('L',(300,375),0);ImageDraw.Draw(mask).rounded_rectangle((0,0,299,374),34,fill=255)
def pip(base,t,a,q=None):
    p=min(1,max(0,(t-a)/0.25)) if q is None else q;p=1-(1-p)**3
    face=base.resize((300,375),Image.BICUBIC,box=(190,230,890,1105))
    w=int(300*(0.5+0.5*p));h=int(375*(0.5+0.5*p))
    bor=Image.new('RGBA',(w+16,h+16),(0,0,0,0));ImageDraw.Draw(bor).rounded_rectangle((0,0,w+15,h+15),40,fill=(255,255,255,255))
    return face.resize((w,h)),mask.resize((w,h)),bor,w,h
def componi(base,t,fr,clips,scenes,cuts,N):
    split=[s for s in scenes if s['mode']=='split' and s['from']<=t<s['to']]
    fs=[s for s in scenes if s['mode']=='fs' and s['from']<=t<s['to']]
    c=max([c for c in clips if c['off']<=t],key=lambda c:c['off']);zs=1.0+0.04*min(1,(t-c['off'])/6)
    if split:
        s0=min(s['from'] for s in split);s=1.0+0.04*min(1,(t-s0)/3)
        out=Image.new('RGB',(W,H),PAPER);cw,ch=W/s,1056/s;x0=(W-cw)/2;y0=150+(1056-ch)*0.45
        if any(abs(t-k)<0.3 for k in cuts):
            face,m,bor,w,h=pip(base,t,t-1);x=(W-w)//2;y=1440+(375-h)//2;out.paste(bor,(x-8,y-8),bor);out.paste(face,(x,y),m)
        else:out.paste(base.resize((W,1056),Image.BICUBIC,box=(x0,y0,x0+cw,y0+ch)),(0,864))
    else:
        cw,ch=W/zs,H/zs;x0=min(max(540-cw/2,0),W-cw);y0=min(max(720-ch/2,0),H-ch)
        out=base.resize((W,H),Image.BICUBIC,box=(x0,y0,x0+cw,y0+ch))
    fb=f'{fr}/B{fr_i[0]:05d}.png'
    if fs and os.path.exists(fb):
        B=Image.open(fb).convert('RGBA');out.paste(B,(0,0),B)
        # il riquadro col viso entra quando la scheda l'ha coperto ed esce prima che si riscopra: mai due visi insieme
        q=min(1,(t-fs[0]['from']-0.28)/0.2,(fs[0]['to']-0.10-t)/0.15)
        if q>0:face,m,bor,w,h=pip(base,t,0,q);x=(W-w)//2;y=1500+(375-h)//2;out.paste(bor,(x-8,y-8),bor);out.paste(face,(x,y),m)
    ft=f'{fr}/T{fr_i[0]:05d}.png'
    if os.path.exists(ft):
        T=Image.open(ft).convert('RGBA');out.paste(T,(0,0),T)
    return out
fr_i=[0]

def main():
    ap=argparse.ArgumentParser();ap.add_argument('spec');ap.add_argument('-o','--out',default='uscita');ap.add_argument('--parole',action='store_true');a=ap.parse_args()
    spec=json.load(open(a.spec));bd=os.path.dirname(os.path.abspath(a.spec));out=os.path.abspath(a.out);os.makedirs(out,exist_ok=True)
    clips,words,dur,soft=costruisci_tempo(spec,bd,out)
    if a.parole:
        for i,w in enumerate(words):print(i,w[0],w[1],w[2])
        print('durata',round(dur,2),'stacchi',[round(c['off'],2) for c in clips[1:]],'tagli di pausa',[round(x,2) for x in soft]);return
    cuts=[c['off'] for c in clips[1:]]
    scenes=risolvi(spec['scenes'],words,dur)
    for s in scenes:
        s['mode']=s.get('mode') or {'fs_product':'fs','fs_store':'fs'}.get(s['template'],'split')
    rs=dict(words=words,scenes=scenes,cuts=cuts,cuts_soft=soft,dur=dur,captions=risolvi(spec.get('captions',{}),words,dur),product_icon=spec.get('product_icon','lamp'),splitExtra=[])
    # le parole evidenziate si scrivono in maiuscolo nel copione
    rs['captions']={k:[x.upper() for x in v] for k,v in spec.get('captions',{}).items()}
    json.dump(rs,open(f'{out}/spec_risolto.json','w'),ensure_ascii=False,indent=1)
    N=round(dur*FPS);fr=f'{out}/_frame';shutil.rmtree(fr,ignore_errors=True)
    ps=[];k=3;edges=[round(N*i/k) for i in range(k+1)]
    for i in range(k):ps.append(subprocess.Popen(['node',os.path.join(HERE,'cattura.js'),f'{out}/spec_risolto.json',fr,str(edges[i]),str(edges[i+1])]))
    if any(p.wait() for p in ps):sys.exit('errore nella cattura delle grafiche')
    rng=np.random.default_rng(3);voce=pcm(f'{out}/voce.wav',SR)
    mix(spec,voce,suoni(scenes,dur,rng),dur,out,rng)
    name=spec.get('nome','video')
    def enc(path):return subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',f'{out}/audio_finale.wav','-map','0:v','-map','1:a','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',path],stdin=subprocess.PIPE)
    e1=enc(f'{out}/{name}-senza-sottotitoli.mp4');e2=enc(f'{out}/{name}-con-sottotitoli.mp4')
    dec=subprocess.Popen(['ffmpeg','-v','error','-i',f'{out}/base.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    for i in range(N):
        raw=dec.stdout.read(W*H*3)
        if len(raw)<W*H*3:break
        fr_i[0]=i;t=i/FPS
        img=componi(Image.frombytes('RGB',(W,H),raw),t,fr,clips,scenes,cuts,N);e1.stdin.write(img.tobytes())
        fc=f'{fr}/C{i:05d}.png'
        if os.path.exists(fc):C=Image.open(fc).convert('RGBA');img.paste(C,(0,0),C)
        e2.stdin.write(img.tobytes())
    e1.stdin.close();e2.stdin.close();e1.wait();e2.wait()
    import qc;ok=qc.controlla(out,spec,rs,clips,N);print('QC:','OK' if ok else 'DA GUARDARE (vedi qc.md)')
if __name__=='__main__':main()
