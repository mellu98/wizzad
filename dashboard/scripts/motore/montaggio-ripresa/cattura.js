/* eslint-disable */
// Uso: node cattura.js spec_risolto.json cartella_frame da a
// Cattura i livelli grafici (B = a tutto schermo, T = schede sopra, C = sottotitoli) come PNG trasparenti, 25 fps.
// PLAYWRIGHT e CHROME li passa il motore: nel repo non ci sono dipendenze in più.
const { chromium } = require(process.env.PLAYWRIGHT||'playwright');
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
(async()=>{
 const [specPath,out,from,to]=process.argv.slice(2);
 // la pagina si scrive accanto ai fotogrammi (mai nel codice); <base> serve a trovare i caratteri del kit
 fs.mkdirSync(out,{recursive:true});
 const base=`<base href="${pathToFileURL(__dirname+'/').href}">`;
 const html=fs.readFileSync(path.join(__dirname,'templates.html'),'utf8').replace('<head>',()=>'<head>'+base).replace('__SPEC__',()=>fs.readFileSync(specPath,'utf8'));
 const tmp=path.join(path.resolve(out),`.run_${process.pid}.html`);fs.writeFileSync(tmp,html);
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:540,height:960},deviceScaleFactor:2});
 p.on('pageerror',e=>{console.error('ERRORE PAGINA',e.message);process.exitCode=2});
 await p.goto(pathToFileURL(tmp).href);await p.evaluate(()=>document.fonts.ready);
 for(let i=+from;i<+to;i++){const t=i/25;const n=await p.evaluate(t=>need(t),t);
  for(const L of ['B','T','C']){if(!n[L])continue;
   await p.evaluate(([t,L])=>render(t,L),[t,L]);
   await p.screenshot({path:`${out}/${L}${String(i).padStart(5,'0')}.png`,omitBackground:true})}}
 // la chiusura del browser a volte non torna (Mac con poca memoria): non si resta appesi
 await Promise.race([b.close(),new Promise(r=>setTimeout(r,20000))]);fs.unlinkSync(tmp);process.exit(process.exitCode||0);
})();
