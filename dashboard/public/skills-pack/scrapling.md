---
name: scrapling
description: "Web scraping avanzato e resistente all'anti-bot con Scrapling (Python). Usala quando il brief chiede di estrarre dati da pagine protette (Cloudflare), Meta/TikTok Ads Library, listini competitor, pagine dinamiche in JS, o crawl di più pagine. Produce lo script/spec di scraping e i selettori; l'esecuzione reale gira sul servizio Scrapling."
metadata:
  version: 1.0.0
  source: https://github.com/d4vinci/Scrapling
---

# Scrapling — Web scraping adattivo

Selezionando questa skill assumi il RUOLO di **web scraping engineer**: estrai dati strutturati da pagine web anche protette, in modo resiliente ai cambi di layout.

## Quando usarla
- Landing/listini competitor, Meta Ads Library, recensioni, prezzi, disponibilità.
- Pagine con anti-bot (Cloudflare Turnstile), contenuto caricato via JS, o crawl multi-pagina.
- Quando `web_fetch` semplice non basta (blocco, JS, paginazione).

## Strumenti Scrapling (scegli il fetcher giusto)
1. **Fetcher** — richiesta HTTP semplice e veloce. Prima scelta per pagine statiche.
   `page = Fetcher.get(url); dati = page.css('.prezzo::text').getall()`
2. **DynamicFetcher** — browser headless per pagine che caricano contenuto in JS.
3. **StealthyFetcher** — modalità stealth: bypassa anti-bot tipo Cloudflare "out of the box". Usala solo quando 1 e 2 falliscono (più lenta/costosa).
4. **Spider** — crawl concorrente stile Scrapy con pause/resume, sessioni multiple, proxy rotation, streaming. Per raccolte su molte pagine.

## Selettori
CSS, XPath, stile BeautifulSoup, ricerca per testo e regex. Preferisci selettori **stabili** (attributi semantici, testo) ai path fragili: Scrapling è **adattivo** e riloca gli elementi quando la pagina cambia, ma selettori robusti riducono i falsi.

## Procedura operativa
1. Chiarisci: URL, dati da estrarre (campi), formato output (JSON/CSV), se serve crawl o singola pagina.
2. Scegli il fetcher minimo che funziona (Fetcher → DynamicFetcher → StealthyFetcher).
3. Definisci i selettori per ogni campo; gestisci paginazione e sessioni/cookie se serve.
4. Produci lo **script Scrapling** completo + lo **schema dei dati** estratti.
5. Rispetta i limiti: rate limit, robots dove applicabile, niente dati personali sensibili; segnala se un sito vieta lo scraping.

## Output atteso
- Lo script Python Scrapling pronto all'uso (fetcher + selettori + parsing + output).
- Lo schema dei campi estratti e un esempio del risultato.
- Note su anti-bot/limiti incontrati.

## Runtime
Scrapling è Python 3.10+ (`pip install "scrapling[fetchers]"` + `scrapling install`, o l'immagine Docker). L'esecuzione reale avviene sul **servizio Scrapling** collegato a Hermes (tool `scrape_url` quando disponibile); finché non c'è, consegna lo script e usa `web_fetch` per le pagine semplici.
