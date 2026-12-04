import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

// Exercise the distributable without network access or a server.
async function openDashboard(hash = '', fetch) {
  const html = await readFile('Revlyth.html', 'utf8');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  const events = {};
  const windowEvents = {};
  const documentEvents = {};
  const location = {hash};
  const classes = new Set();
  let focus = '';
  const root = {
    dataset: fetch ? {api:'/api'} : {},
    insertAdjacentHTML(position,html){this.opening=html},
    addEventListener: (name, callback) => { events[name] = callback; },
    querySelector: selector => ({
      setAttribute() {},
      focus() { focus = selector; },
    }),
  };
  const context = {fetch, AbortSignal,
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
  assert.match(app.root.innerHTML,/Explain code/);
});

test('logo opening appears on arrival and direct report links bypass it',async()=>{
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
  assert.doesNotMatch(app.root.innerHTML,/class="hero launch"|aria-roledescription="carousel"/);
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
  app.events.change({target:{id:'history',value:'1'}});
  assert.match(app.root.innerHTML, /My &lt;draft&gt;/);
  assert.match(app.root.innerHTML, /#L4-L8/);
  await ask();
  assert.match(app.root.innerHTML, /no usable citations/);
  assert.doesNotMatch(app.root.innerHTML, /Answer 3/);
  assert.match(app.root.innerHTML, /My &lt;draft&gt;/);
});
