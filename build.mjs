import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const PAGE='+JSON.stringify(readFileSync('app.html','utf8'))+';\nconst TV_ART='+JSON.stringify(readFileSync('assets/tv-static.webp').toString('base64'))+';\n'+readFileSync('worker.mjs','utf8'));
