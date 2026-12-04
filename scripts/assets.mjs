import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
for(const name of ['model','trace','dashboard']){
  const source = await readFile('src/'+name+'.ts','utf8');
  await writeFile('public/'+name+'.js',stripTypeScriptTypes(source).replace(/^[ \t]+$/gm,'').replaceAll("'./model.ts'","'./model.js'").replaceAll("'./trace.ts'","'./trace.js'"));
}
// The same dashboard can also run on a static host with no Node server.
if(process.argv.includes('--static')){
  await mkdir('out',{recursive:true});
  await cp('public','out',{recursive:true});
  const fingerprint = async file => createHash('sha256').update(await readFile('public/'+file)).digest('hex').slice(0,12);
  const [styleId,scriptId,modelId,traceId] = await Promise.all(['dashboard.css','dashboard.js','model.js','trace.js'].map(fingerprint));
  await writeFile('out/dashboard.js',(await readFile('public/dashboard.js','utf8')).replace("'./model.js'","'./model.js?v="+modelId+"'").replace("'./trace.js'","'./trace.js?v="+traceId+"'"));
  await writeFile('out/index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Explore public GitHub repository activity, language composition, and source evidence. Built by Deep Datta Chaudhury."><meta property="og:title" content="Revlyth | Repository intelligence"><meta property="og:description" content="Trace the commits, inspect the code, and explore the evidence."><meta property="og:image" content="https://deepgotnochill-cmd.github.io/Revlyth/social-preview.png"><link rel="icon" href="./revlyth.svg"><meta name="theme-color" content="#0e0e0e"><title>Revlyth · Repository intelligence</title><link rel="stylesheet" href="./dashboard.css?v='+styleId+'"></head><body><main id="devlens"><noscript>Enable JavaScript to analyze a repository.</noscript></main><script type="module" src="./dashboard.js?v='+scriptId+modelId+traceId+'"></script></body></html>');
}
