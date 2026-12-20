// Produce a portable copy of the static frontend for local review.
import {readFile,writeFile} from 'node:fs/promises';
import {introCSS, introMarkup} from '../src/intro.ts';
const [page,css,model,trace,dashboard,snapshot,portrait]=await Promise.all([
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Revlyth · Repository intelligence</title><link rel="icon" href="./revlyth.svg"><link rel="stylesheet" href="./dashboard.css"><style>${introCSS}</style></head><body><div id="revlyth-intro" aria-hidden="true">${introMarkup()}</div><main id="revlyth" data-portable="true"><noscript><style>#revlyth-intro{display:none!important}html,body{overflow:auto!important}</style><article><h1>Revlyth</h1><p>Understand a public GitHub repository in minutes.</p><p>Explore GitHub activity, compare revisions and trace imports with source citations.</p><p>Preview the saved react/react snapshot with JavaScript enabled, or <a href="https://github.com/react/react/tree/33e52451f2ab39e0a4d186256b2b4d55277e6041">browse the sampled revision</a>.</p></article></noscript></main><script type="module" src="./dashboard.js"></script></body></html>`,readFile('public/dashboard.css','utf8'),
  readFile('public/model.js','utf8'),readFile('public/trace.js','utf8'),readFile('public/dashboard.js','utf8'),
  readFile('public/featured.json','utf8'),readFile('public/deep.jpg')
]);
const js=(model+'\n'+trace).replace(/^export /gm,'')+'\nconst h=safe;\n'+dashboard
  .replace(/^import[^;]+;/gm,'')
  .replace("request('./featured.json')","Promise.resolve("+snapshot+")")
  .replaceAll('./deep.jpg','data:image/jpeg;base64,'+portrait.toString('base64'));
let embeddedCss=css.replace('@import "./type.css";',await readFile('public/type.css','utf8'));
for(const [path,type] of [['geist-latin.woff2','font/woff2'],['geist-mono-latin.woff2','font/woff2'],['oneko.gif','image/gif']]){
  const art=await readFile('public/'+path);
  embeddedCss=embeddedCss.replaceAll('./'+path,'data:'+type+';base64,'+art.toString('base64'));
}
const icon=await readFile('public/revlyth.svg');
const html=page.replace('./revlyth.svg','data:image/svg+xml;base64,'+icon.toString('base64')).replace(/<link rel="stylesheet" href="\.\/dashboard\.css(?:\?v=[a-f0-9]+)?">/,()=>'<style>'+embeddedCss+'</style>')
  .replace(/<script type="module" src="\.\/dashboard\.js(?:\?v=[a-f0-9]+)?"><\/script>/,()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
const license=await readFile('public/oneko-LICENSE.txt','utf8');
await writeFile('Revlyth.html',html.replace('</body>','<!-- Oneko: '+license+' -->\n</body>'));

