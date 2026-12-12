import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
for(const name of ['model','trace','dashboard']){
  const source = await readFile('src/'+name+'.ts','utf8');
  await writeFile('public/'+name+'.js',stripTypeScriptTypes(source).replace(/^[ \t]+$/gm,'').replace(/^(import .* from '\.\/(?:model|trace))\.ts';/gm,"$1.js';"));
}

for(const name of ['geist-latin','geist-mono-latin']){
  await copyFile(`node_modules/next/dist/next-devtools/server/font/${name}.woff2`,`public/${name}.woff2`);
}
await import('./standalone.mjs');
