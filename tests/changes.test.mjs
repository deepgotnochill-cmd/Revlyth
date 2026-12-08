import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {summarize,sortFiles,fileURL,compareURL,liveComparison} from '../public/change-model.js';
const row=(filename,extra={})=>({filename,status:'modified',additions:1,deletions:0,...extra});
test('empty comparison distinguishes identical from unavailable evidence',()=>{
  assert.equal(summarize({files:[],status:'identical'}).partial,false);
  assert.equal(summarize({files:[],status:'identical'}).first,undefined);
  assert.equal(summarize({status:'ahead'}).partial,true);
});
test('tied areas and suggested file retain order independent of API ordering',()=>{
  const files=['src/z','api/z','api/a','src/a'].map(f=>row(f));
  for(const rows of [files,[...files].reverse()]){
    const s=summarize({files:rows});assert.equal(s.first.path,'api/a');
    assert.deepEqual(s.areas,[['api/',2],['src/',2]]);
  }
});
test('missing or binary counts stay unknown and sort last, zero stays zero',()=>{
  const s=summarize({files:[row('b',{additions:null,deletions:undefined}),row('a',{additions:0})]});
  assert.equal(s.missing,true);assert.equal(s.files[0].add,null);assert.equal(s.add,0);
  assert.deepEqual(sortFiles(s.files,'add','').map(f=>f.path),['a','b']);
});
test('rename filter finds previous filename and deleted evidence points to merge base',()=>{
  const d={repo:'a/b',base:'base',head:'head',ancestor:'merged'};
  const s=summarize({files:[row('new name',{previous_filename:'old',status:'renamed'}),row('src/gone',{status:'removed'})]});
  assert.equal(s.first.path,'new name');assert.equal(sortFiles(s.files,'path','old').length,1);
  assert.match(fileURL(d,s.first),/head\/new%20name$/);
  assert.match(fileURL(d,s.files[1]),/merged\/src\/gone$/);
  assert.equal(fileURL({...d,ancestor:null},s.files[1]),compareURL(d));
});
test('cap, malformed rows and explicit truncation flag trigger partial scope',()=>{
  for(const d of [{files:Array(300).fill(row('a'))},{files:[null,row('a')]},{files:[row('a')],partial:true}])assert.equal(summarize(d).partial,true);
});
test('live resolution pins slash refs and never substitutes a fixture on failure',async t=>{
  const sha='a'.repeat(40),urls=[];
  const mock=t.mock.method(globalThis,'fetch',async url=>{urls.push(url);return Response.json(url.includes('/compare/')?{status:'identical',files:[]}:{sha})});
  assert.equal((await liveComparison('x/y','feat/a','tag')).base,sha);
  assert.match(urls[0],/feat%2Fa/);assert.ok(urls[2].includes(sha+'...'+sha));
  for(const [status,message,pattern] of [[404,'Not found',/unavailable/],[422,'Validation failed',/unavailable/],[403,'secondary rate limit',/rate limit/],[429,'Too many requests',/rate limit/]]){
    mock.mock.mockImplementation(async()=>Response.json({message},{status}));
    await assert.rejects(liveComparison('x/y','main','tag'),pattern);
  }
});
test('snapshot metadata and captured counts are internally consistent',async()=>{
  const d=JSON.parse(await readFile('public/change-snapshot.json','utf8'));
  assert.equal(d.mode,'Bundled snapshot');assert.equal(d.source,compareURL(d));assert.match(d.captured,/^\d{4}-\d\d-\d\d$/);
  assert.match(d.base,/^[a-f0-9]{40}$/);assert.match(d.head,/^[a-f0-9]{40}$/);
  const summary=summarize(d);
  assert.deepEqual([d.files.length,summary.add,summary.del],[18,1308,81]);
});
