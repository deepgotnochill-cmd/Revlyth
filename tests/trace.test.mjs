import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importLinks,traceEvidence,verifyTrace} from '../src/trace.ts';

const docs=[
  {path:'src/main.ts',lines:["import {parseInput} from './parse';",'const config=parseInput(raw);']},
  {path:'src/parse.ts',lines:['export function parseInput(raw:string){','return JSON.parse(raw);','}']},
  {path:'tests/parse.ts',lines:["import {parseInput} from '../src/parse';","expect(parseInput('{}')).toEqual({});"]}
];

test('relative imports resolve only against unambiguous indexed paths',()=>{
  const entries=new Set(docs.map(d=>d.path));
  assert.deepEqual(importLinks(docs[2],entries),[{path:'src/parse.ts',line:1,specifier:'../src/parse'}]);
  entries.add('src/parse.js');
  assert.deepEqual(importLinks(docs[0],entries),[]);
  assert.deepEqual(importLinks({path:'src/a.py',lines:['from .lib import helper']},new Set(['src/lib.py']))[0].path,'src/lib.py');
  const file={path:'main.js',lines:["// require('./a')","require('../a')","require('a')","const tools = require('./tools')"]};
  assert.deepEqual(importLinks(file,new Set(['a.js','tools/index.ts'])),[{path:'tools/index.ts',line:4,specifier:'./tools'}]);
});

test('selected primary range stays exact and each context file contributes evidence',()=>{
  const {sources}=traceEvidence(docs,'Explain line 2');
  assert.equal(sources[0].excerpt,docs[0].lines[1]);
  assert.equal(new Set(sources.map(s=>s.path)).size,3);
  for(const s of sources){
    const doc=docs.find(d=>d.path===s.path);
    assert.equal(s.excerpt,doc.lines.slice(s.start-1,s.end).join('\n'));
  }
  assert.throws(()=>traceEvidence(docs,'Explain line 3'));
  assert.throws(()=>traceEvidence([docs[0],docs[0]],'Explain'));
});

test('traces reject wrong text, missing context, unknown citations and unsupported paragraphs',()=>{
  const {sources}=traceEvidence(docs,'How does parseInput work?');
  const answer='Input is parsed [1] [2]\n\nThe test uses an empty object [3]';
  assert.ok(verifyTrace({answer,sources},sources));
  for(const text of ['Only [1]','No citation\n\nClaim [1] [2] [3]',answer+' [44]',''])
    assert.equal(verifyTrace({answer:text,sources},sources),false);
  assert.equal(verifyTrace({answer,sources:sources.map(s=>({...s,excerpt:'incorrect'}))},sources),false);
});

test('a symbol far below the header ranks above unrelated declarations',()=>{
  const doc={path:'other.ts',lines:[...Array(190).fill('const first = 1;'),'export function parseInput() {}']};
  const result=traceEvidence([docs[0],doc],'Where is parseInput defined?');
  assert.ok(result.sources.some(s=>s.path==='other.ts' && s.end===191));
  assert.ok(result.sources.length<=6);
  assert.ok(result.sources.reduce((n,s)=>n+s.excerpt.length,0)<=12000);
});

test('local connection notes identify a shared declaration with both source references',()=>{
  const review=traceEvidence(docs.slice(0,2),'Trace parseInput');
  assert.match(review.answer,/parseInput appears alongside the import in src\/main.ts \[1\] and is declared in src\/parse.ts \[2\]/);
  assert.doesNotMatch(review.answer,/was executed/);
});
