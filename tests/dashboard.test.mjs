import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

// Exercise the distributable without network access or a server.
async function openDashboard(hash = '', fetch, LanguageModel, origin='') {
  const html = await readFile('Revlyth.html', 'utf8');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  const events = {};
  const windowEvents = {};
  const documentEvents = {};
  const location = {hash,origin};
  const classes = new Set();
  let focus = '';
  const root = {
    dataset: fetch ? {api:'/api'} : {},
    insertAdjacentHTML(position,html){this.opening=html},
    addEventListener: (name, callback) => { events[name] = callback; },
    querySelector: selector => ({
      setAttribute() {}, scrollIntoView() {},
      focus() { focus = selector; },
    }),
  };
  const context = {fetch, setTimeout, LanguageModel, AbortSignal, atob, TextDecoder, Uint8Array,
    location,
    document: {
      querySelector: () => root,
      addEventListener: (name, callback) => { documentEvents[name] = callback; },
      body: { classList: { contains: key => classes.has(key), remove: key => classes.delete(key) } },
    },
    window: {
      scrollTo() {},
      addEventListener: (name, callback) => { windowEvents[name] = callback; },
    },
  };
  vm.runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  return {
    events, root, location, windowEvents, documentEvents, getFocus: () => focus,
    click(dataset) {
      events.click({target:{closest:()=>({dataset,hasAttribute:()=>false})}});
    },
  };
}

test('offline overview renders sourced metrics and interactive period controls', async () => {
  const app = await openDashboard();
  assert.match(app.root.innerHTML, /Saved snapshot/);
  assert.match(app.root.innerHTML, /252.9K/);
  app.click({days:'7'});
  assert.match(app.root.innerHTML, /data-days="7" aria-pressed="true"/);
  assert.equal((app.root.innerHTML.match(/class="sample-point"/g) || []).length, 7);
});

test('developer deep link contains the portrait and every section is navigable', async () => {
  const app = await openDashboard('#person');
  assert.match(app.root.innerHTML, /class="developer panel"><img src="data:image\/jpeg;base64,/);
  for (const view of ['folder','book','spark','insight','activity','overview']) {
    app.click({view});
    assert.equal(app.location.hash, view);
    assert.ok(app.root.innerHTML.includes('aria-current="page"'));
  }
  app.location.hash = '#person';
  app.windowEvents.hashchange();
  assert.match(app.root.innerHTML, /class="developer panel"/);
});

test('keyboard shortcut returns to the analyzer and focuses its input', async () => {
  const app = await openDashboard('#activity');
  let prevented = false;
  app.documentEvents.keydown({key:'/',target:{closest:()=>null},preventDefault(){prevented=true}});
  assert.equal(prevented,true);
  assert.equal(app.getFocus(),'#repo');
});
test('a suggested source opens the desk at the exact file without submitting an AI request', async()=>{
  const app=await openDashboard();
  const path=app.root.innerHTML.match(/data-investigate="([^"]+)"/)[1];
  app.click({investigate:path});
  assert.equal(app.location.hash,'spark');
  assert.ok(app.root.innerHTML.includes('<option selected>'+path+'</option>'));
  assert.match(app.root.innerHTML,/Read pinned source/);
  assert.match(app.root.innerHTML,/Review source/);
});

test('skip link appears on arrival and direct report links bypass it',async()=>{
  assert.match((await openDashboard()).root.opening,/Scroll to explore/);
  assert.equal((await openDashboard('#folder')).root.opening,undefined);
});

test('pasting a repository opens its overview above the fold after analysis',async()=>{
  const result=JSON.parse(await readFile('public/featured.json','utf8'));
  result.description='Description of the pasted repository';
  const app=await openDashboard('',async()=>Response.json(result));
  let pending;
  const form={id:'analyze',requestSubmit(){pending=app.events.submit({preventDefault(){},target:form})}};
  const input={id:'repo',value:'',form};
  app.events.paste({target:input,clipboardData:{getData:()=>result.url},preventDefault(){}});
  await pending;
  assert.equal(app.location.hash,'overview');
  assert.match(app.root.innerHTML,/Description of the pasted repository/);
  assert.doesNotMatch(app.root.innerHTML,/class="introStage"|aria-roledescription="carousel"/);
  assert.equal(app.getFocus(),'h1');
});
test('cat takes steady steps, pauses on wake and sits within the reference stopping radius',async()=>{
  const source=await readFile('public/dashboard.js','utf8');
  const cat={style:{},setAttribute(){}};
  const listeners={};
  let tick;
  vm.runInNewContext(source.slice(source.indexOf('function installCursorCat()')),{
    innerWidth:1000,innerHeight:800,
    window:{matchMedia:()=>({matches:true,addEventListener(){}}),clearInterval(){},setInterval(fn){tick=fn}},
    document:{createElement:()=>cat,body:{append(){}},addEventListener:(name,fn)=>listeners[name]=fn}
  });
  const move=(x,y)=>listeners.pointermove({pointerType:'mouse',clientX:x,clientY:y});
  const position=()=>cat.style.transform.match(/-?\d+(?=px)/g).map(v=>Number(v)+16);
  function settle(x,y){
    move(x,y);
    for(let i=0;i<200;i++){
      const [a,b]=position();tick();
      const [c,d]=position();
      assert.ok(Math.hypot(c-a,d-b)<11.5);
    }
    const [a,b]=position();
    const gap=Math.hypot(x-a,y-b);
    assert.ok(gap>=37 && gap<=49);
    move(x,y);tick();assert.deepEqual(position(),[a,b]);
  }
  for(const [x,y] of [[800,400],[200,400],[200,100],[200,700],[800,100],[200,700],[100,100],[850,700]])settle(x,y);
  const [a,b]=position();move(a,b);tick();assert.deepEqual(position(),[a,b]);
  move(0,0);tick();assert.deepEqual(position(),[a,b]);
  assert.equal(cat.style.backgroundPosition,'-224px -96px');
  settle(0,0);
});

test('investigations preserve editable drafts and accept citations only from the selected file', async () => {
  const requests = [];
  const app = await openDashboard('#spark', async (url, init) => {
    const data = JSON.parse(init.body);
    requests.push(data);
    const path = requests.length === 3 ? 'unrelated.js' : data.path;
    return Response.json({
      answer:'Answer ' + requests.length,
      sources:[{path, start:4, end:8, excerpt:'function example() {}'}]
    });
  });
  const ask = () => app.events.submit({target:{id:'explain'}, preventDefault(){}});
  app.events.input({target:{id:'question',value:'Explain lines 4-8'}});
  app.events.change({target:{id:'styleChoice',value:'1'}});
  await ask();
  assert.match(requests[0].question, /Define unfamiliar terms/);
  assert.match(app.root.innerHTML, /Answer 1/);
  app.events.input({target:{id:'draft',value:'My <draft>'}});
  await ask();
  assert.equal(requests.length,1);
  assert.match(app.root.innerHTML,/Reopened your saved answer/);
  app.events.input({target:{id:'question',value:'What does this file do?'}});
  await ask();
  app.events.change({target:{id:'history',value:'1'}});
  assert.match(app.root.innerHTML, /My &lt;draft&gt;/);
  assert.match(app.root.innerHTML, /#L4-L8/);
  app.events.input({target:{id:'question',value:'Describe the exports'}});
  await ask();
  assert.match(app.root.innerHTML, /no usable citations/);
  assert.doesNotMatch(app.root.innerHTML, /Answer 3/);
  assert.match(app.root.innerHTML, /My &lt;draft&gt;/);
});

const prompt='What does this file do, and which lines show its main responsibility?';
function ask(app,value=prompt){
  app.events.input({target:{id:'question',value}});
  return app.events.submit({target:{id:'explain'},preventDefault(){}});
}
// Match the saved snapshot's path and byte count using a synthetic fixture.
function eslintFile(){
  const text='/*\nrules: ignored\n*/\nmodule.exports = {\n  rules: {},\n};\n'.padEnd(20934);
  return Response.json({type:'file',path:'.eslintrc.js',size:20934,encoding:'base64',content:Buffer.from(text).toString('base64')});
}
test('rate limits, quota errors and timeouts recover using the same pinned source',async()=>{
  let reads=0,calls=0;
  const app=await openDashboard('#spark',async url=>{
    if(url==='/api/explain'){
      calls++;
      if(calls===3)throw new DOMException('Timed out','TimeoutError');
      return Response.json({detail:'Provider unavailable'},{status:calls===1?429:503});
    }
    assert.equal(url,'https://api.github.com/repos/react/react/contents/.eslintrc.js?ref=33e52451f2ab39e0a4d186256b2b4d55277e6041');
    reads++;
    return eslintFile();
  });
  for(let i=0;i<3;i++){
    await ask(app);
    assert.match(app.root.innerHTML,/Source review · no AI/);
    assert.match(app.root.innerHTML,/#L4-L4/);
    assert.match(app.root.innerHTML,/#L5-L5/);
    assert.doesNotMatch(app.root.innerHTML,/#L2-L2/);
  }
  assert.equal(reads,1);
  assert.equal(calls,3);
});
test('missing pinned source reports uncertainty without inventing citations',async()=>{
  const app=await openDashboard('#spark',async()=>Response.json({},{status:429}));
  await ask(app);
  assert.match(app.root.innerHTML,/No lines could be verified/);
  assert.doesNotMatch(app.root.innerHTML,/id="draft"/);
});
test('a stale revision does not fall back to different source',async()=>{
  let calls=0;
  const app=await openDashboard('#spark',async()=>{calls++;return Response.json({detail:'Refresh the revision'},{status:409})});
  await ask(app);
  assert.equal(calls,1);
  assert.match(app.root.innerHTML,/Refresh the revision/);
});
test('late source reviews cannot overwrite a new file selection',async()=>{
  const pending=Promise.withResolvers(),started=Promise.withResolvers();
  const app=await openDashboard('#spark',async url=>{
    if(url==='/api/explain')return Response.json({},{status:429});
    started.resolve();
    return pending.promise;
  });
  const task=ask(app);
  await started.promise;
  app.events.change({target:{id:'source',value:'.prettierrc.js'}});
  pending.resolve(eslintFile());await task;
  assert.doesNotMatch(app.root.innerHTML,/id="draft"|module.exports|Checking the pinned source/);
});

test('manual source review skips AI and a later reply must agree with loaded source',async()=>{
  let calls=0;
  const app=await openDashboard('#spark',async url=>{
    if(url!=='/api/explain')return eslintFile();
    calls++;
    return Response.json({answer:'Unverified claim',sources:[{path:'.eslintrc.js',start:4,end:4,excerpt:'wrong text'}]});
  });
  app.events.input({target:{id:'question',value:prompt}});
  await app.events.submit({target:{id:'explain'},submitter:{value:'source'},preventDefault(){}});
  assert.equal(calls,0);
  assert.match(app.root.innerHTML,/Source review · no AI/);
  await ask(app);
  assert.equal(calls,1);
  assert.match(app.root.innerHTML,/no usable citations/);
  assert.doesNotMatch(app.root.innerHTML,/Unverified claim/);
});

test('an installed browser model can recover a hosted rate limit, manual source mode stays model-free',async()=>{
  let ai=0,cloud=0;
  const app=await openDashboard('#spark',async url=>{
    if(url!=='/api/explain')return eslintFile();
    cloud++;return Response.json({detail:'Rate limited'},{status:429});
  },{availability:async()=>'available',create:async()=>({prompt:async()=>{ai++;return 'L4 exports the configuration.'},destroy(){}})});
  await ask(app,'Explain lines 4-5');
  assert.match(app.root.innerHTML,/Generated on this device/);
  assert.match(app.root.innerHTML,/L4 exports the configuration/);
  await app.events.submit({target:{id:'explain'},submitter:{value:'source'},preventDefault(){}});
  assert.match(app.root.innerHTML,/Source review · no AI/);
  assert.equal(ai,1);assert.equal(cloud,1);
});

test('overview opens the investigation desk without sending a model request',async()=>{
  const app=await openDashboard('#overview');
  assert.match(app.root.innerHTML,/data-view="spark">[^]*?Ask Revlyth/);
  app.click({view:'spark'});
  assert.equal(app.location.hash,'spark');
  assert.match(app.root.innerHTML,/Trace across files/);
});

test('cross-file requests send pinned ranges, verify excerpts, and cache by file selection',async()=>{
  const files=new Map([
    ['.eslintrc.js',"const rules = require('./.prettierrc.js');\nmodule.exports = rules;\n".padEnd(20934)],
    ['.prettierrc.js','const rules = {};\nmodule.exports = rules;\n'.padEnd(1044)]
  ]);
  let calls=0,reads=0;
  const app=await openDashboard('#spark',async (url,init)=>{
    if(url!=='/api/explain'){
      const path=url.split('/contents/')[1].split('?')[0];
      const text=files.get(path);reads++;
      return Response.json({path,type:'file',encoding:'base64',size:text.length,content:Buffer.from(text).toString('base64')});
    }
    calls++;
    const body=JSON.parse(init.body);
    assert.equal(body.revision,'33e52451f2ab39e0a4d186256b2b4d55277e6041');
    assert.equal(body.path,'.eslintrc.js');
    if(!body.spans)return Response.json({answer:'Single file',sources:[{path:body.path,start:2,end:2,excerpt:'module.exports = rules;'}]});
    assert.equal(new Set(body.spans.map(s=>s.path)).size,2);
    assert.equal(body.spans.some(s=>'excerpt' in s),false);
    const sources=body.spans.map(s=>({...s,excerpt:files.get(s.path).split('\n').slice(s.start-1,s.end).join('\n')}));
    if(body.question==='Wrong file?')sources[1].excerpt='tampered';
    return Response.json({answer:'Uses rules [1] ['+sources.length+']',sources});
  });
  app.events.change({target:{id:'attachFile',value:'.prettierrc.js'}});
  await ask(app,'Where are the rules defined?');
  assert.match(app.root.innerHTML,/data-ref="1"/);
  assert.match(app.root.innerHTML,/AI answer/);
  await ask(app,'Where are the rules defined?');
  assert.equal(calls,1);
  await ask(app,'Wrong file?');
  assert.match(app.root.innerHTML,/did not match the selected excerpts/);
  assert.doesNotMatch(app.root.innerHTML,/tampered/);
  assert.equal(reads,2);
  app.click({detach:'.prettierrc.js'});
  await ask(app,'Where are the rules defined?');
  assert.equal(calls,3);
  assert.match(app.root.innerHTML,/Single file/);
});

test('changing files during a trace discards delayed reads before any AI request',async()=>{
  const pending=Promise.withResolvers();
  let calls=0;
  const app=await openDashboard('#spark',async url=>{
    if(url==='/api/explain'){calls++;return Response.json({})}
    if(url.includes('.eslintrc.js'))return eslintFile();
    return pending.promise;
  });
  app.events.change({target:{id:'attachFile',value:'.prettierrc.js'}});
  const task=ask(app);
  app.events.change({target:{id:'source',value:'ReactVersions.js'}});
  pending.resolve(Response.json({path:'.prettierrc.js',type:'file',encoding:'base64',size:1044,
    content:Buffer.from('module.exports = {};'.padEnd(1044)).toString('base64')}));
  await task;
  assert.equal(calls,0);
  assert.doesNotMatch(app.root.innerHTML,/class="traceFile"|class="traceAnswer"|Checking source/);
});

test('revision comparison requests pinned commits and escapes patch content',async()=>{
  let requested;
  const app=await openDashboard('#activity',async url=>{
    requested=url;
    return Response.json({ahead_by:1,behind_by:0,files:[{filename:'client.ts',status:'modified',additions:1,deletions:0,patch:'+<script>alert(1)</script>'}]});
  });
  assert.match(app.root.innerHTML,/Compare revisions/);
  await app.events.click({target:{closest:()=>({dataset:{},hasAttribute:k=>k==='data-compare'})}});
  assert.match(requested,/\/compare\/[a-f0-9]{40}\.\.\.[a-f0-9]{40}/);
  assert.match(app.root.innerHTML,/Changed files \(1\)/);
  assert.match(app.root.innerHTML,/&lt;script&gt;/);
  assert.doesNotMatch(app.root.innerHTML,/<script>alert/);
});

test('canonical workspace routes and keyboard search',async()=>{
 for(const [hash,label] of [['#files','File explorer'],['#recommendations','Recommendations'],['#overview','Overview']]){
   const app=await openDashboard(hash);
   assert.ok(app.root.innerHTML.includes(`<h1 class="pageh">${label}</h1>`));
   app.documentEvents.keydown({key:'k',metaKey:true,preventDefault(){}});
   assert.equal(app.getFocus(),'#repo');
 }
});
test('source preview keeps TypeScript imports while executable imports use JS',async()=>{
 const app=await openDashboard();
 assert.match(app.root.innerHTML,/Resolved → src\/trace.ts/);
 assert.match(app.root.innerHTML,/id="toggle"[^>]*><svg/);
 assert.match(app.root.innerHTML,/class="printArt"[^>]*><svg/);
 assert.doesNotMatch(app.root.innerHTML,/\u283f/);
});
test('stale and empty histories explain every window without drawing a flat chart',async()=>{
 for(const dates of [[],['2024-03-06T22:10:00Z']]){
   const result=JSON.parse(await readFile('public/featured.json','utf8'));
   result.commits=dates.map(date=>({...result.commits[0],date}));
   const app=await openDashboard('',async()=>Response.json(result));
   let pending;
   const form={id:'analyze',requestSubmit(){pending=app.events.submit({preventDefault(){},target:form})}};
   app.events.paste({target:{id:'repo',value:'',form},clipboardData:{getData:()=>result.url},preventDefault(){}});
   await pending;
   for(const days of [7,14,30]){
     app.click({days:String(days)});
     assert.ok(app.root.innerHTML.includes(`No sampled commits in the ${days} days`));
     assert.match(app.root.innerHTML,dates.length?/Mar 6, 2024/:/No dated commits/);
     assert.doesNotMatch(app.root.innerHTML,/class="sample-point"/);
   }
 }
});

test('30-day snapshot distinguishes older dates and singular commits',async()=>{
  const app=await openDashboard('#activity');
  app.click({days:'30'});
  assert.match(app.root.innerHTML,/2026-11-09, Outside sample/);
  assert.match(app.root.innerHTML,/2026-11-19, 1 commit"/);
  assert.doesNotMatch(app.root.innerHTML,/\b1 commits\b/);
});

test('limited analysis keeps the saved report available without retry',async()=>{
  let calls=0;
  const app=await openDashboard('',async()=>{
    calls++;
    return Response.json({}, {status:429});
  });
  app.events.input({target:{id:'repo',value:'https://github.com/example/project'}});
  await app.events.submit({preventDefault(){},target:{id:'analyze'}});
  assert.equal(calls,1);
  assert.match(app.root.innerHTML,/Showing saved react\/react snapshot/);
  assert.match(app.root.innerHTML,/252.9K/);
});

test('a slow hosted backend keeps the snapshot navigable through timeout',async()=>{
  const pending=Promise.withResolvers();
  const app=await openDashboard('',()=>pending.promise);
  app.events.input({target:{id:'repo',value:'https://github.com/pallets/flask'}});
  const request=app.events.submit({preventDefault(){},target:{id:'analyze'}});
  assert.match(app.root.innerHTML,/Starting backend/);
  app.click({view:'activity'});
  assert.match(app.root.innerHTML,/Commit activity/);
  assert.match(app.root.innerHTML,/Saved snapshot/);
  pending.reject(new DOMException('Timed out','TimeoutError'));
  await request;
  assert.match(app.root.innerHTML,/Service unavailable.*saved react\/react snapshot/);
});

test('hosted Explain this file submits JSON and displays verified AI citations',async()=>{
  const path='flow-typed.config.json';
  const {size}=JSON.parse(await readFile('public/featured.json','utf8')).files.find(f=>f.path===path);
  const raw=JSON.stringify({image:'python:3',customizations:{}},null,2).padEnd(size);
  let calls=0;
  const app=await openDashboard('#spark',async(url,init)=>{
    if(url.startsWith('https://api.github.com/'))return Response.json({
      path,type:'file',size,encoding:'base64',content:Buffer.from(raw).toString('base64')
    });
    calls++;
    const {sources}=JSON.parse(init.body);
    assert.deepEqual(sources,[{path,start:1,end:raw.split('\n').length,excerpt:raw}]);
    return Response.json({answer:'The image uses Python 3 [1].',sources});
  },undefined,'https://deepgotnochill-cmd.github.io');
  app.events.change({target:{id:'source',value:path}});
  app.events.input({target:{id:'question',value:'What does this file do, and which lines show it?'}});
  await app.events.submit({preventDefault(){},target:{id:'explain'}});
  assert.equal(calls,1);
  assert.match(app.root.innerHTML,/The image uses Python 3/);
  assert.match(app.root.innerHTML,/AI answer/);
});

test('Pages analyzes directly with a dead configured backend and recovers AI in one click',async()=>{
  const report=JSON.parse(await readFile('public/featured.json','utf8'));
  const path='config.json',raw='{"image":"python:3"}';
  const urls=[],attempts=[];
  const app=await openDashboard('',async(url,init)=>{
    urls.push(url);
    if(url.includes('/contents/'))return Response.json({path,size:raw.length,type:'file',encoding:'base64',content:Buffer.from(raw).toString('base64')});
    if(url.includes('/commits?'))return Response.json([{sha:report.head,commit:{committer:{date:report.analyzed_at},message:'Example'}}]);
    if(url.includes('/git/trees/'))return Response.json({tree:[{path,type:'blob',size:raw.length}],truncated:false});
    if(url.endsWith('/languages'))return Response.json({});
    if(url.startsWith('https://api.github.com/'))return Response.json({...report,private:false,html_url:report.url,stargazers_count:1,forks_count:0,open_issues_count:0,subscribers_count:0});
    if(!url.endsWith('.workers.dev/explain'))throw Error('Unexpected service');
    attempts.push(init);
    if(attempts.length===1)return Response.json({code:'PROVIDER_TIMEOUT'},{status:503});
    return Response.json({answer:'A Python image is specified [1].',sources:JSON.parse(init.body).sources});
  },undefined,'https://deepgotnochill-cmd.github.io');
  app.events.input({target:{id:'repo',value:report.url}});
  await app.events.submit({preventDefault(){},target:{id:'analyze'}});
  app.click({view:'spark'});
  app.events.input({target:{id:'question',value:'Explain this file'}});
  await app.events.submit({preventDefault(){},target:{id:'explain'}});
  assert.ok(urls.every(url=>url.startsWith('https://api.github.com/')||url.endsWith('.workers.dev/explain')));
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].body,attempts[1].body);
  assert.equal(attempts[0].signal,attempts[1].signal);
  assert.match(app.root.innerHTML,/A Python image is specified/);
  assert.match(app.root.innerHTML,/AI answer/);
});
