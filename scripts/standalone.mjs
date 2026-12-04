// Produce a portable copy of the static frontend for local review.
import {readFile,writeFile} from 'node:fs/promises';
const [page,css,model,trace,dashboard,snapshot,portrait]=await Promise.all([
  readFile('out/index.html','utf8'),readFile('public/dashboard.css','utf8'),
  readFile('public/model.js','utf8'),readFile('public/trace.js','utf8'),readFile('public/dashboard.js','utf8'),
  readFile('public/featured.json','utf8'),readFile('public/deep.jpg')
]);
const js=(model+'\n'+trace).replace(/^export /gm,'')+'\nconst h=safe;\n'+dashboard
  .replace(/^import[^;]+;/gm,'')
  .replace("request('./featured.json')","Promise.resolve("+snapshot+")")
  .replaceAll('./deep.jpg','data:image/jpeg;base64,'+portrait.toString('base64'));
let embeddedCss=css;
for(const [path,type] of [['pixel-cat.jpg','image/jpeg'],['cat-silhouette.jpg','image/jpeg'],['pixel-branch.svg','image/svg+xml'],['oneko.gif','image/gif']]){
  const art=await readFile('public/'+path);
  embeddedCss=embeddedCss.replaceAll('./'+path,'data:'+type+';base64,'+art.toString('base64'));
}
const icon=await readFile('public/revlyth.svg');
const html=page.replace('./revlyth.svg','data:image/svg+xml;base64,'+icon.toString('base64')).replace(/<link rel="stylesheet" href="\.\/dashboard\.css(?:\?v=[a-f0-9]+)?">/,()=>'<style>'+embeddedCss+'</style>')
  .replace(/<script type="module" src="\.\/dashboard\.js(?:\?v=[a-f0-9]+)?"><\/script>/,()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
const license=await readFile('public/oneko-LICENSE.txt','utf8');
await writeFile('Revlyth.html',html.replace('</body>','<!-- Oneko: '+license+' -->\n</body>'));

