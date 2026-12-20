import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {request,quota,deviceEvidence,deviceReview,sourceReview,slug,buckets,signals,safe,loadRepo} from '../src/model.ts';
test('URL allowlist rejects userinfo, ports, extra paths, and traversal',()=>{
  for(const url of ['https://github.com.evil.test/a/b','https://github.com/x/..','https://a@github.com/x/y','https://github.com/a/b?x','https://github.com:443/a/b','https://github.com/a/b/tree/main']) assert.throws(()=>slug(url));
  assert.equal(slug(' https://github.com/deep/my-app.git/ '),'deep/my-app');
});
test('UTC buckets include the final day and exclude future commits',()=>{
  const commits=['2026-01-02T23:59:59Z','2026-01-03T00:01:00Z','2026-01-04T00:00:00Z'].map(date=>({date}));
  assert.deepEqual(buckets(commits,new Date('2026-01-03T12:00:00Z'),2).map(b=>b.count),[1,1]);
});
test('partial trees preserve uncertainty and untrusted strings are escaped',()=>{
  const s=signals({files:[{path:'docs/README.md',type:'blob'}],truncated:true});
  assert.equal(s[0].path,'docs/README.md');assert.ok(s[1].uncertain);assert.equal(safe('<x>'),'&lt;x&gt;');
});
test('featured snapshot source and history agree',async()=>{
  const r=JSON.parse(await readFile('public/featured.json','utf8'));
  assert.equal(r.head,r.commits[0].sha);assert.ok(r.truncated);assert.ok(Object.values(r.languages).every(x=>Number.isSafeInteger(x)&&x>=0));
  assert.ok(r.sources.files.startsWith('https://api.github.com/repos/'));
});
test('successful requests are cached; failures are retryable',async()=>{
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;return calls===1?new Response('{}',{status:429}):Response.json({full_name:'a/b'})};
  try{await assert.rejects(loadRepo('https://github.com/a/b','/api'));await loadRepo('https://github.com/a/b','/api');await loadRepo('https://github.com/a/b','/api');assert.equal(calls,2)}finally{globalThis.fetch=original}
});

import {readIndexedFile} from '../src/model.ts';
test('source reader uses the analyzed revision and rejects mismatched bytes or paths', async()=>{
  const original=globalThis.fetch;
  const file={type:'blob',path:'docs/a b.md',size:3,sha:'blob-id'};
  const report={url:'https://github.com/test/repo',head:'f'.repeat(40),files:[file]};
  let payload={...file,type:'file',content:'YQpi',encoding:'base64'};
  globalThis.fetch=async url=>{
    assert.equal(url,'https://api.github.com/repos/test/repo/contents/docs/a%20b.md?ref='+report.head);
    return Response.json(payload);
  };
  try{
    assert.deepEqual(await readIndexedFile(report,file.path),['a','b']);
    payload={...payload,path:'wrong.md'};
    await assert.rejects(readIndexedFile(report,file.path));
    payload={...payload,path:file.path,content:'YQ=='};
    await assert.rejects(readIndexedFile(report,file.path));
    await assert.rejects(readIndexedFile(report,'unindexed.md'));
  }finally{globalThis.fetch=original}
});
import {declaredChecks} from '../src/model.ts';
test('checks cite unique literal script declarations in the manifest',()=>{
  const lines=JSON.stringify({scripts:{test:'node --test',lint:'lint [a-z]'}},null,2).split('\n');
  assert.deepEqual(declaredChecks('app/package.json',lines).map(c=>c.line),[3,4]);
  assert.deepEqual(declaredChecks('package.json',['broken']),[]);
  assert.deepEqual(declaredChecks('other.json',lines),[]);
  const ambiguous=JSON.stringify({scripts:{test:'x'},other:{test:'x'}},null,2);
  assert.deepEqual(declaredChecks('package.json',ambiguous.split('\n')),[]);
});

test('source review cites only exact ranges and rejects invalid requests',()=>{
  const lines=['// A','function sum(a,b) {','  return a + b;','}'];
  for(const q of ['L2-L3','lines 2–3','lines 2 to 3']){
    assert.deepEqual(sourceReview('sum.js',lines,q).sources,[{path:'sum.js',start:2,end:3,excerpt:lines.slice(1,3).join('\n')}]);
  }
  for(const q of ['lines 0-1','L3-L2','line 5','lines 1-101'])assert.throws(()=>sourceReview('sum.js',lines,q));
  assert.match(sourceReview('sum.js',lines,'Explain this file').answer,/declares sum/);
  assert.throws(()=>sourceReview('.eslintrc.js',['// rules: {}'],'Explain this file'));
});

test('Plan tests recognizes the six-line destructuring example without assuming types',()=>{
  const lines=["'use strict';",'','const {','  es5Paths,','  esNextPaths,',"} = require('./scripts/shared/pathsByLanguageVersion');"];
  const review=sourceReview('.eslintrc.js',lines,'About lines 1-6, Lines 1–6 from .eslintrc.js','Plan tests');
  assert.match(review.answer,/es5Paths, esNextPaths/);
  assert.match(review.answer,/Omit es5Paths/);
  assert.match(review.answer,/undefined/);
  assert.match(review.answer,/not run/);
  assert.equal(review.sources[0].excerpt,lines.join('\n'));
  assert.doesNotMatch(sourceReview('a.js',['const {x=3} = require("file");'],'line 1','Plan tests').answer,/Omit/);
  assert.doesNotMatch(sourceReview('a.js',lines,'lines 1-6').answer,/Proposed tests/);
});
test('device review validates absolute line references and releases every session',async()=>{
  let released=0,created=0,response='L7 reads the input.';
  const refs=[{path:'a.js',start:7,end:8,excerpt:'const x = input;\nreturn x;'}];
  const original=globalThis.LanguageModel;
  globalThis.LanguageModel={availability:async()=>'available',create:async()=>{
    created++;
    return {prompt:async text=>{assert.equal(JSON.parse(text).evidence[0].firstLine,7);return response},destroy(){released++}};
  }};
  try{
    assert.equal((await deviceReview('Explain',refs)).answer,response);
    for(response of ['See lines 7–12','No references','See L6-L8','See L7 and L10'])assert.equal(await deviceReview('Explain',refs),null);
    globalThis.LanguageModel.availability=async()=>'downloadable';
    assert.equal(await deviceReview('Explain',refs),null);
    assert.equal(created,5);assert.equal(released,5);
  }finally{if(original===undefined)delete globalThis.LanguageModel;else globalThis.LanguageModel=original}
});

test('on-device context stays within the pinned text and skips overlapping landmarks',()=>{
  const lines=Array.from({length:15},(_,i)=>'text '+i);
  const refs=[2,4,15].map(start=>({start,end:start,path:'file.ts',excerpt:lines[start-1]}));
  const context=deviceEvidence(lines,refs);
  assert.deepEqual(context.map(s=>[s.start,s.end]),[[2,13],[15,15]]);
  for(const s of context)assert.equal(s.excerpt,lines.slice(s.start-1,s.end).join('\n'));
});

test('public ETags revalidate a response and refresh quota on 304',async t=>{
  const store=new Map();
  globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  t.after(()=>{delete globalThis.localStorage});
  const url='https://api.github.com/repos/example/project';
  let calls=0;
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    if(!calls++)return Response.json({private:false},{headers:{etag:'"version"'}});
    assert.equal(init.headers['If-None-Match'],'"version"');
    return new Response(null,{status:304,headers:{'x-ratelimit-remaining':'47','x-ratelimit-reset':'1800000000'}});
  });
  assert.deepEqual(await request(url),await request(url));
  assert.match(quota.text,/47 requests left.*resets/);
});

test('JSON overview cites exact configuration without a manual range',()=>{
  const path='.devcontainer/devcontainer.json';
  const lines=['{','  "name": "pallets/flask",','  "image": "python:3",','  "customizations": {}','}'];
  const result=sourceReview(path,lines,'What does this file do, and which lines show it?');
  assert.match(result.answer,/selects the container image/);
  assert.deepEqual(result.sources,[{path,start:1,end:5,excerpt:lines.join('\n')}]);
  assert.equal(sourceReview(path,lines,'Explain lines 2-3').sources[0].excerpt,lines.slice(1,3).join('\n'));
});

test('JSON evidence supports arrays, minified input, comments and late keys',()=>{
  for(const raw of ['[]','{"key":"'+'x'.repeat(3000)+'"}','// config\n{"key":true,}']){
    const result=sourceReview('config.json',raw.split('\n'),'Explain this file');
    assert.equal(deviceEvidence(raw.split('\n'),result.sources)[0].excerpt,raw);
  }
  const lines=['{',...Array.from({length:150},(_,i)=>'  "k'+i+'": 0,'),'  "target": true','}'];
  const ref=sourceReview('config.json',lines,'Where is target?').sources[0];
  assert.equal(ref.start,152);
  assert.equal(ref.excerpt,lines.slice(151).join('\n'));
  assert.throws(()=>sourceReview('config.json',[' '],'Explain this file'),/empty/);
});
