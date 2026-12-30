// Only deploy known front-end assets. A JSON backup, document, SQL file or
// test fixture must never become available through the site's public URL.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {buildSync}=require('esbuild');
const out=path.join(__dirname,'dist');
const pdf=path.dirname(require.resolve('pdfjs-dist/package.json'));
const publicFiles=`
  index.html viewer.html manifest.webmanifest viewer.webmanifest
  toms-iso-logo.png qmr-mascot.png icon-180.png icon-192.png icon-512.png bunny.svg
  styles.css ux.css pastel.css mobile.css season.css mascot.css fit-layout.css
  cloud-sync.css reader.css viewer.css readiness.css
  share-files.js app.js backup-stream.js enhance.js ux.js oldrev.js pdftools.js
  ack.js help.js actions.js report.js pastel.js mobile.js season.js mascot.js
  fit-layout.js iso-config.js cloud-sync.js share-ui.js bigimport.js page-api.js
  catalog.js reader.js preview-source.js preview-center.js publish.js readiness.js viewer.js
  THIRD-PARTY-NOTICES.txt pdfjs-LICENSE.txt
`.trim().split(/\s+/);
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out);
for(const name of publicFiles)fs.copyFileSync(path.join(__dirname,name),path.join(out,name));
for(const name of ['cmaps','wasm','standard_fonts','iccs']){
  fs.cpSync(path.join(pdf,name),path.join(out,name),{
    recursive:true,
    // This site only rasterizes pages and extracts text. No form scripting.
    filter:src=>!path.basename(src).startsWith('quickjs-eval.')
  });
}
for(const [name,globalName] of [['pdf','pdfjsLib'],['pdf.worker','pdfjsWorker']]){
  buildSync({
    entryPoints:[path.join(pdf,'legacy','build',name+'.min.mjs')],
    format:'iife',globalName,minify:true,
    define:{'import.meta.url':'document.currentScript.src'},
    outfile:path.join(out,name+'.min.js')
  });
}
for(const entry of ['index.html','viewer.html']){
  const source=fs.readFileSync(path.join(out,entry),'utf8');
  for(const [,ref] of source.matchAll(/(?:src|href)="([^"?]+)/g)){
    if(!publicFiles.includes(ref))throw Error(entry+' references an unlisted asset '+ref);
  }
}
console.log('Built controller, reader and PDF.js in dist/');
