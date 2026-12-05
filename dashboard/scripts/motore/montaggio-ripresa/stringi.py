#!/usr/bin/env python3
"""Ripresa unica: la presa resta intera, si stringono le pause scelte da ripresa.ts.
Fra un tratto e il successivo si ricostruiscono dal movimento i fotogrammi che li
collegano (minterpolate): saltare o accelerare i fotogrammi veri lascia uno scatto.
Lavora in YUV (nessuna conversione di colore) e in sequenza, senza tenere la presa
in memoria. L'audio dei fotogrammi ricostruiti è la stessa presa che continua, o il
suo rumore di fondo dove lì c'è voce.

Uso: stringi.py ripresa.mp4 uscita.mov piano.json
piano.json: {"larghezza", "altezza", "fps", "fotogrammi",
             "tratti": [[da, a], ...]   fotogrammi della ripresa, da incluso e a escluso, in ordine
             "ponti": [n, ...]          fotogrammi ricostruiti dopo il tratto k (uno meno dei tratti)
             "fondo_in_coda": bool}     l'ultimo ponte e l'ultimo tratto usano solo il rumore di fondo
"""
import json
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

FPS_USCITA = 25
SR = 48000


def decodifica(src, size):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-map', '0:v:0', '-fps_mode', 'passthrough',
                          '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], stdout=subprocess.PIPE)
    try:
        i = 0
        while True:
            raw = p.stdout.read(size)
            if len(raw) < size:
                return
            yield i, raw
            i += 1
    finally:
        p.stdout.close()
        p.kill()
        p.wait()


def ponte(quattro, n, w, h, size):
    # quattro = contesto, ultimo fotogramma prima del ponte, primo dopo, contesto
    passi = n + 1
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f'{w}x{h}',
                          '-r', '1', '-i', '-', '-vf',
                          f'minterpolate=fps={passi}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none',
                          '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'],
                         input=b''.join(quattro), capture_output=True, check=True, timeout=300).stdout
    out = [raw[i * size:(i + 1) * size] for i in range(len(raw) // size)]
    assert len(out) >= 2 * passi + 1, f'ponte: usciti solo {len(out)} fotogrammi'
    for k, atteso in ((passi, quattro[1]), (2 * passi, quattro[2])):
        scarto = np.abs(np.frombuffer(out[k], np.uint8).astype(np.int16) -
                        np.frombuffer(atteso, np.uint8).astype(np.int16)).mean()
        assert scarto < 3, f'ponte fuori posto al fotogramma {k}: scarto {scarto:.1f}'
    return out[passi + 1: 2 * passi]


def suono(src, fps, tratti, ponti, fondo_in_coda):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-vn', '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True, timeout=120).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float64)
    c = lambda f: int(round(f * SR / fps))
    limite = 0.12 * max(1.0, np.abs(x).max())
    quieto = lambda p: len(p) == 0 or np.abs(p).max() < limite

    def fondo(n):
        # il rumore di fondo vero: fra le finestre senza voce, quella di volume mediano
        # (la più bassa in assoluto può essere silenzio digitale, che suona come un buco)
        lung = c(n)
        buone, tutte = [], []
        for da in range(0, max(1, len(x) - lung), c(1)):
            p = x[da: da + lung]
            r = float(np.sqrt((p ** 2).mean()))
            tutte.append((r, da))
            if quieto(p):
                buone.append((r, da))
        if buone:
            buone.sort()
            da = buone[len(buone) // 2][1]
        else:
            da = min(tutte)[1]
            print('avviso: nella ripresa non c\'è un tratto senza voce lungo abbastanza per il fondo')
        return x[da: da + lung]

    def presa(da, lung):
        p = x[da: da + lung]
        return np.pad(p, (0, max(0, lung - len(p))))

    pezzi = []
    for k, (a, b) in enumerate(tratti):
        extra = ponti[k] if k < len(ponti) else 0
        ultimo_ponte = fondo_in_coda and k >= len(ponti) - 1
        if ultimo_ponte and k == len(ponti) - 1:
            pezzi.append(presa(c(a), c(b - a)))
            pezzi.append(fondo(extra + tratti[k + 1][1] - tratti[k + 1][0]))
            break
        if not extra:
            pezzi.append(presa(c(a), c(b - a)))
        elif quieto(x[c(b): c(b + extra)]):
            pezzi.append(presa(c(a), c(b - a + extra)))
        else:
            pezzi.append(presa(c(a), c(b - a)))
            pezzi.append(fondo(extra))

    def sfuma(p, ms=15):
        p = p.copy()
        k = min(int(SR * ms / 1000), len(p) // 2)
        if k:
            r = np.linspace(0, 1, k)
            p[:k] *= r
            p[-k:] *= r[::-1]
        return p

    return np.concatenate([sfuma(p) for p in pezzi])


def main():
    src, dst = sys.argv[1], sys.argv[2]
    piano = json.load(open(sys.argv[3]))
    w, h, fps = piano['larghezza'], piano['altezza'], piano['fps']
    size = w * h * 3 // 2
    tratti, ponti = piano['tratti'], piano['ponti']
    assert len(ponti) == len(tratti) - 1, 'ci vuole un ponte fra un tratto e il successivo'

    # primo giro: i quattro fotogrammi di ogni giunta
    voluti = {}
    for k, n in enumerate(ponti):
        i0, i1 = tratti[k][1] - 1, tratti[k + 1][0]
        for i in (i0 - 1, i0, i1, i1 + 1):
            voluti[i] = None
    if voluti:
        for i, raw in decodifica(src, size):
            if i in voluti:
                voluti[i] = raw
            if i >= max(voluti):
                break
        assert all(v is not None for v in voluti.values()), 'giunta oltre la fine della ripresa'
    giunte = []
    for k, n in enumerate(ponti):
        i0, i1 = tratti[k][1] - 1, tratti[k + 1][0]
        giunte.append(ponte([voluti[i0 - 1], voluti[i0], voluti[i1], voluti[i1 + 1]], n, w, h, size))

    totale = sum(b - a for a, b in tratti) + sum(ponti)
    y = suono(src, fps, tratti, ponti, piano.get('fondo_in_coda', False))

    with tempfile.TemporaryDirectory() as t:
        wav = os.path.join(t, 'a.wav')
        f = wave.open(wav, 'wb')
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(np.clip(y, -32768, 32767).astype(np.int16).tobytes())
        f.close()
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f'{w}x{h}',
                              '-r', str(FPS_USCITA), '-i', '-', '-i', wav, '-map', '0:v', '-map', '1:a',
                              '-af', f'atempo={FPS_USCITA / fps:.7f}',
                              '-c:v', 'libx264', '-crf', '12', '-preset', 'medium', '-pix_fmt', 'yuv420p',
                              '-color_range', 'tv', '-colorspace', 'smpte170m', '-color_primaries', 'smpte170m',
                              '-color_trc', 'smpte170m', '-c:a', 'pcm_s16le', dst], stdin=subprocess.PIPE)
        scritti, k = 0, 0
        for i, raw in decodifica(src, size):
            if k >= len(tratti):
                break
            a, b = tratti[k]
            if a <= i < b:
                p.stdin.write(raw)
                scritti += 1
            if i == b - 1:
                if k < len(giunte):
                    for fr in giunte[k]:
                        p.stdin.write(fr)
                        scritti += 1
                k += 1
        p.stdin.close()
        assert p.wait() == 0, 'ffmpeg non ha scritto la presa stretta'
    assert scritti == totale, f'scritti {scritti} fotogrammi su {totale}: la ripresa è più corta del piano'
    print(f'fotogrammi {totale}  durata {totale / FPS_USCITA:.2f} s')


if __name__ == '__main__':
    main()
