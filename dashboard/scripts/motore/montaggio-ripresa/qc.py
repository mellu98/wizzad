"""Controllo qualità automatico del montaggio. Scrive qc.json e qc.md; ritorna True se non ci sono errori."""
import json,os,re,subprocess,glob
import numpy as np
from PIL import Image
SR=48000;W,H=1080,1920
def run(*a):return subprocess.run(a,capture_output=True,text=True)
def controlla(out,spec,rs,clips,N):
    q=spec.get('qc',{});R=[];err=0
    def ck(nome,ok,det,grave=True):
        nonlocal err
        R.append(dict(controllo=nome,esito='OK' if ok else ('ERRORE' if grave else 'ATTENZIONE'),dettaglio=det))
        if not ok and grave:err+=1
    name=spec.get('nome','video')
    for suf in ('senza-sottotitoli','con-sottotitoli'):
        f=f'{out}/{name}-{suf}.mp4'
        pr=run('ffprobe','-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate,pix_fmt,codec_type,duration','-of','json',f)
        st=json.loads(pr.stdout)['streams'];v=[s for s in st if s['codec_type']=='video'][0];a=[s for s in st if s['codec_type']=='audio'][0]
        ck(f'formato {suf}',(v['width'],v['height'])==(W,H) and v['r_frame_rate']=='25/1' and v['codec_name']=='h264' and v['pix_fmt']=='yuv420p',f"{v['width']}x{v['height']} {v['r_frame_rate']} {v['codec_name']} {v['pix_fmt']}")
        dv,da=float(v['duration']),float(a['duration'])
        ck(f'video e audio allineati {suf}',abs(dv-da)<0.15,f'video {dv:.2f} s, audio {da:.2f} s')
    dur=rs['dur'];lo,hi=q.get('durata_min_s',20),q.get('durata_max_s',40)
    ck('durata',lo<=dur<=hi,f'{dur:.1f} s (formato: {lo}-{hi} s; sopra {hi} s il video non passa)')
    # scene nei limiti
    bad=[s['template'] for s in rs['scenes'] if not(0<=s['from']<s['to']<=dur+0.05)]
    ck('scene dentro la durata',not bad,'ok' if not bad else f'fuori limiti: {bad}')
    # stacchi esposti: ogni cambio d'auto deve cadere dentro una scena grafica
    esp=[round(c,2) for c in rs['cuts'] if not any(s['from']<=c<s['to'] for s in rs['scenes'])]
    ck('stacchi coperti da grafiche',not esp,'tutti coperti' if not esp else f'scoperti a {esp} s',grave=False)
    # sottotitoli: dimensione, zona sicura, ritmo
    sb=q.get('zona_sicura',dict(x0=54,x1=1026,y0=300,y1=1700));bb=[];tall=[]
    for p in sorted(glob.glob(f'{out}/_frame/C*.png'))[::3]:
        al=np.array(Image.open(p).convert('RGBA'))[:,:,3]>40;ys,xs=np.where(al)
        if len(ys):bb.append((xs.min(),xs.max(),ys.min(),ys.max()));tall.append(ys.max()-ys.min())
    if bb:
        bb=np.array(bb);fuori=int(((bb[:,0]<sb['x0'])|(bb[:,1]>sb['x1'])|(bb[:,2]<sb['y0'])|(bb[:,3]>sb['y1'])).sum())
        ck('sottotitoli in zona sicura',fuori==0,f"x {bb[:,0].min()}-{bb[:,1].max()}, y {bb[:,2].min()}-{bb[:,3].max()} (zona {sb['x0']}-{sb['x1']} / {sb['y0']}-{sb['y1']}); frame fuori: {fuori}")
        ck('sottotitoli abbastanza grandi',min(tall)>=70,f'altezza minima del testo {min(tall)} px (min 70)')
    else:ck('sottotitoli presenti',False,'nessun frame di sottotitoli')
    ws=rs['words'];ch=[];cur=[]
    for i,w in enumerate(ws):
        if cur and len(' '.join(x[0] for x in cur)+' '+w[0])>15:ch.append(cur);cur=[]
        cur.append(w);nx=ws[i+1] if i+1<len(ws) else None
        if not nx or re.search(r'[.,!?]$',w[0]) or len(cur)>=3 or (nx[1]-w[2])>.22:ch.append(cur);cur=[]
    corti=[(round(c[0][1],2),round(c[-1][2]-c[0][1],2)) for c in ch if (c[-1][2]-c[0][1])<0.30 and len(c)>1]
    lun=[' '.join(x[0] for x in c) for c in ch if len(' '.join(x[0] for x in c))>18]
    ck('sottotitoli leggibili (durata e lunghezza)',not corti and not lun,'ok' if not(corti or lun) else f'troppo veloci {corti}; troppo lunghi {lun}',grave=False)
    # audio
    fa=f'{out}/audio_finale.wav';e=run('ffmpeg','-nostats','-i',fa,'-af','ebur128=peak=true','-f','null','-')
    I=re.findall(r'I:\s+(-?\d+\.\d+) LUFS',e.stderr);P=re.findall(r'Peak:\s+(-?\d+\.\d+) dBFS',e.stderr)
    if I:ck('volume complessivo',-18<=float(I[-1])<=-13,f'{I[-1]} LUFS (ideale -16, ammessi -18/-13)')
    if P:ck('picco vero',float(P[-1])<=-1.0,f'{P[-1]} dBTP (max -1)')
    try:
        v=np.load(f'{out}/_stem_voce.npy');m=np.load(f'{out}/_stem_musica.npy')
        env=np.convolve(np.abs(v),np.ones(2400)/2400,'same');act=env>0.02
        rv=np.sqrt((v[act]**2).mean());rm=np.sqrt((m[act]**2).mean());db=20*np.log10(rm/rv)
        ck('musica sotto la voce',-26<=db<=-14,f'musica {db:.1f} dB rispetto alla voce mentre parla (ammessi -26/-14)')
    except FileNotFoundError:R.append(dict(controllo='musica',esito='OK',dettaglio='nessuna musica'))
    sil=np.convolve(np.abs(v),np.ones(2400)/2400,'same')<0.01;run_=0;mx=0
    for x in sil:
        run_=run_+1 if x else 0;mx=max(mx,run_)
    # Col rumore di fondo la traccia non scende mai a zero: la pausa vera si legge anche fra le parole.
    buco,dopo=max(((ws[i+1][1]-ws[i][2],ws[i][2]) for i in range(len(ws)-1)),default=(0,0))
    pausa=max(mx/SR,buco)
    dove=f', dopo {dopo:.1f} s' if buco>=mx/SR and buco>0 else ''
    ck('pause della voce',pausa<=1.2,f'pausa più lunga {pausa:.2f} s{dove} (max 1.2)',grave=False)
    bd=run('ffmpeg','-nostats','-i',f'{out}/{name}-senza-sottotitoli.mp4','-vf','blackdetect=d=0.2:pix_th=0.05','-an','-f','null','-')
    ck('nessun fotogramma nero','black_start' not in bd.stderr,'ok' if 'black_start' not in bd.stderr else bd.stderr.split('black_start')[1][:40])
    json.dump(R,open(f'{out}/qc.json','w'),ensure_ascii=False,indent=1)
    with open(f'{out}/qc.md','w') as f:
        f.write(f'# Controllo qualità · {name}\n\n| Controllo | Esito | Dettaglio |\n|---|---|---|\n')
        for r in R:f.write(f"| {r['controllo']} | {r['esito']} | {r['dettaglio']} |\n")
    for r in R:print(f"{r['esito']:10} {r['controllo']}: {r['dettaglio']}")
    return err==0
