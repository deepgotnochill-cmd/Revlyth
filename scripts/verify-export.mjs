import {writeFileSync} from 'node:fs';
writeFileSync('out/.nojekyll','');
import {introCSS, introMarkup} from '../src/intro.ts';
import {readFileSync,statSync,readdirSync} from 'node:fs';
import {join,relative,resolve,sep} from 'node:path';

// Version the entire browser module graph, including transitive imports.
const release=process.env.GITHUB_SHA;
if(release){
  if(!/^[a-f0-9]{40}$/.test(release))throw Error('Invalid build revision');
  for(const name of ['dashboard.js','changes.js','change-model.js','changes.html']){
    const file=join('out',name);
    const text=readFileSync(file,'utf8');
    writeFileSync(file,text.replace(/(from ['"]|src=")(\.\/[\w-]+\.js)(?=['"])/g,'$1$2?v='+release));
  }
  if(!readFileSync('out/index.html','utf8').includes('dashboard.js?v='+release))
    throw Error('Missing release version on dashboard entry point');
}

// Catch a missing first-paint shell or a stale portable build before publishing.
const normalize = text => text.replace(/\s+/g, ' ');
for (const file of ['out/index.html', 'Revlyth.html']) {
  const html = normalize(readFileSync(file, 'utf8'));
  const head = html.slice(0, html.indexOf('</head>'));
  const shell = html.slice(html.indexOf('<body'), html.indexOf('<main'));
  if (!head.includes(normalize(introCSS)) || !shell.includes(normalize(introMarkup()))) {
    throw Error(file + ': expected shared intro styles and markup before the dashboard');
  }
}

const root=resolve('out');
const prefix=(process.env.REVLYTH_BASE_PATH||'')+'/';
const origin='https://export.invalid';
const paths=new Set();
function check(source,ref){
  if(!ref||ref.startsWith('#')||ref.startsWith('data:'))return;
  const url=new URL(ref,origin+prefix+source);
  if(url.origin!==origin)return;
  if(!url.pathname.startsWith(prefix))throw Error(`${source}: outside base path ${ref}`);
  const name=decodeURIComponent(url.pathname.slice(prefix.length));
  const path=resolve(root,name.endsWith('/')||!name?name+'index.html':name);
  if(!path.startsWith(root+sep)||!statSync(path,{throwIfNoEntry:false})?.isFile()){
    throw Error(`${source}: missing local file ${ref}`);
  }
  paths.add(name);
}
for(const file of ['index.html','changes.html','dashboard.js','dashboard.css','featured.json','change-snapshot.json','deep.jpg','revlyth.svg','oneko.gif'])check('index.html',file);
for(const entry of readdirSync(root,{recursive:true,withFileTypes:true})){
  if(!entry.isFile())continue;
  const path=join(entry.parentPath,entry.name);
  const file=relative(root,path).split(sep).join('/');
  if(file.startsWith('_next/')&&!file.endsWith('.css'))continue;
  const pattern=file.endsWith('.html')?/\b(?:src|href)=["']([^"']+)["']/g:
    file.endsWith('.css')?/(?:url\(\s*|@import\s+)["']?([^)"'\s]+)/g:
    file.endsWith('.js')?/(?:^\s*import\s+(?:[^;\n]*?\s+from\s*)?|import\s*\(|fetch\(|request\()["'](\.{1,2}\/[^"']+)["']/gm:null;
  if(pattern)for(const match of readFileSync(path,'utf8').matchAll(pattern))check(file,match[1]);
}
console.log(`Verified ${paths.size} local export paths under ${prefix}`);
