#!/usr/bin/env python3
"""Base musicale sintetica, gratis, in loop: pad + basso + pizzichi + cassa leggera. Uso: musica.py durata_s out.wav [bpm] [seed]"""
import sys,numpy as np,wave
def genera(D,bpm=92,seed=5,SR=48000):
    n=int(SR*D);t=np.arange(n)/SR;beat=60/bpm;bar=beat*4;rng=np.random.default_rng(seed);out=np.zeros(n)
    note=lambda f:440*2**((f-69)/12)
    chords=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]];bass=[45,41,36,43]
    for b in range(int(D/bar)+1):
        s=int(b*bar*SR)
        if s>=n:break
        L=min(int(bar*SR),n-s);tt=np.arange(L)/SR;ch=chords[b%4]
        pad=sum(np.sin(2*np.pi*note(c)*tt)+0.5*np.sin(2*np.pi*note(c)*1.004*tt) for c in ch)
        out[s:s+L]+=0.05*pad*np.minimum(1,tt/0.4)*np.minimum(1,(bar-tt)/0.5)
        out[s:s+L]+=0.16*np.sin(2*np.pi*note(bass[b%4])*tt)*np.exp(-tt*1.2)
        for k in range(8):
            i0=int(k*beat/2*SR)
            if i0>=L:break
            m=min(int(.35*SR),L-i0);u=np.arange(m)/SR
            out[s+i0:s+i0+m]+=0.05*np.sin(2*np.pi*note(ch[k%3]+12)*u)*np.exp(-u*9)
        for k in (0,2):
            i0=int(k*beat*SR);m=min(int(.25*SR),L-i0)
            if m>0:
                u=np.arange(m)/SR;out[s+i0:s+i0+m]+=0.22*np.sin(2*np.pi*np.cumsum(110*np.exp(-u*20)+42)/SR)*np.exp(-u*14)
        for k in (1,3,5,7):
            i0=int((k+.5)*beat/2*SR)
            if i0<L:
                m=min(int(.05*SR),L-i0);u=np.arange(m)/SR;out[s+i0:s+i0+m]+=0.03*rng.standard_normal(m)*np.exp(-u*90)
    y=np.zeros(n);acc=0.0
    for i in range(n):acc+=0.35*(out[i]-acc);y[i]=acc
    y*=np.minimum(1,t/1.5)*np.minimum(1,(D-t)/2.0)
    return y/np.abs(y).max()
if __name__=='__main__':
    D=float(sys.argv[1]);y=genera(D,float(sys.argv[3]) if len(sys.argv)>3 else 92,int(sys.argv[4]) if len(sys.argv)>4 else 5)
    w=wave.open(sys.argv[2],'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes((y*30000).astype(np.int16).tobytes());w.close()
