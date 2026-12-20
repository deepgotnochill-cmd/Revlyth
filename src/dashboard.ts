import {safe as h,quota,browserToken,slug,loadRepo,request,signals,buckets,reviewable,readIndexedFile,declaredChecks,sourceReview,deviceStatus,prepareDevice,deviceReview,deviceEvidence} from './model.ts';
import {importLinks,traceEvidence,verifyTrace} from './trace.ts';
import type {Report,Entry} from './model.ts';
type SourceRef = {path:string; start:number; end:number; excerpt:string};
type Review = {context?:string[]; origin?:string; requestKey?:string; prompt:string; original:string; draft:string; sources:SourceRef[]};

const root=document.querySelector<HTMLElement>('#revlyth')!;
// Pages never needs the optional self-hosted Postgres service.
const pages=location.origin==='https://deepgotnochill-cmd.github.io';
const api=pages?'':(root.dataset.api||'').replace(/\/$/,'');
const explainApi = pages ? 'https://revlyth-ai.dattachaudhurydeep17.workers.dev' : api;
const paths:Record<string,string>={
 lens:'<path d="M12 2 22 8v8l-10 6-10-6V8z M2 8l10 6 10-6 M12 14v8"/>',
 overview:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 activity:'<path d="M2 13h4l3-8 5 14 3-8h5"/>',
 code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
 branch:'<circle cx="6" cy="5" r="2.3"/><circle cx="6" cy="19" r="2.3"/><circle cx="18" cy="6" r="2.3"/><path d="M6 8v9m0-3c7 0 12-1 12-6"/>',
 star:'<path d="m12 2 3 6.5 7 .9-5 5 1.3 7-6.3-3.4-6.3 3.4 1.3-7-5-5 7-.9z"/>',
 issue:'<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 2v1"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 file:'<path d="M5 2h9l5 5v15H5z M14 2v6h5 M8 13h8m-8 4h6"/>',
 folder:'<path d="M3 5h6l3 3h9v12H3z"/>',book:'<path d="M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2z M12 6v15"/>',
 spark:'<path d="m11 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2z M19 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
 person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 terminal:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6 9 3 3-3 3m6 0h5"/>',
 scan:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5 M3 12h18"/>',
 github:'<path fill="currentColor" stroke="none" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.06c-3.1.67-3.76-1.32-3.76-1.32-.5-1.29-1.24-1.63-1.24-1.63-1.02-.69.07-.68.07-.68 1.13.08 1.72 1.16 1.72 1.16 1 .97 2.61.89 3.24.68.1-.73.4-1.22.71-1.5-2.47-.28-5.07-1.24-5.07-5.5 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.06 1.14a10.53 10.53 0 0 1 5.57 0c2.12-1.44 3.06-1.14 3.06-1.14.61 1.54.23 2.68.11 2.96.72.78 1.15 1.77 1.15 2.99 0 4.27-2.61 5.21-5.1 5.49.4.35.76 1.02.76 2.06v3.3c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9z"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v7l4 2"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 insight:'<path d="M8 16c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7z M9 19h6m-5 3h4"/>',
 link:'<path d="M14 3h7v7m0-7L10 14m0-9H4v15h15v-6"/>'
};
const ic=(key:string,n=18)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${paths[key]||''}</svg>`;
const nav=[['overview','Overview'],['activity','Commit activity'],['folder','File explorer'],['book','Documentation'],['spark','Investigation desk'],['insight','Recommendations'],['person','Meet the developer']];
const compact=(n:number)=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n);
const date=(s:string)=>new Date(s).toLocaleDateString('en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const colors=['#357fb2','#b96249','#398875','#9266a9'];
let report:Report|null=null,view='overview',featured=true,busy=false,error='',days=14,dir='',answer='',question='',selected='',aiBusy=false,aiToken=0,query='',fileSearch='';
function brand(){return `<span class="brandmark"><svg width="36" height="36" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="#242424"/><path fill="#dadada" fill-rule="evenodd" d="M9 32V8h13a8 8 0 0 1 3 15l8 9h-8l-9-11v11zm7-18v5h6a2.5 2.5 0 0 0 0-5z"/><path d="m24 26 8-6" stroke="#dadada" stroke-width="4"/></svg></span><span>Revlyth</span>`}
function sidebar(){return `<aside id="side"><div class="brand">${brand()}</div><div class="sidebody">${nav.map(([id,label],i)=>`${i===0?'<p class="navgroup">WORKSPACE</p>':i===4?'<p class="navgroup">INTELLIGENCE</p>':i===6?'<p class="navgroup">ABOUT</p>':''}<button data-view="${id}" class="nav ${view===id?'active':''}" ${view===id?'aria-current="page"':''}>${ic(id)}${label}</button>`).join('')}</div><button class="signature" data-view="person"><img src="./deep.jpg" alt=""><span><b>Deep Datta Chaudhury</b><small>Platform developer</small></span></button></aside>`}
// Keep the skip link outside the report so it survives data refreshes.
let opening:Element|null=null;
if(!location.hash){
 root.insertAdjacentHTML('beforebegin',`<a class="opening" href="#revlyth">Scroll to explore</a>`);
 opening=root.previousElementSibling;
}
let showSearch=!location.hash||location.hash==='#revlyth';
let plate=0;
function launchEvidence(){
 if(!report)return '';
 const files=report.files.filter(reviewable);
 const starts=[...new Set([...files.filter(f=>/^readme\.md$/i.test(f.path)),...files.filter(f=>f.path==='package.json'),...files])].slice(0,3);
 const commit=report.commits[0];
 const pages=[
   {title:'Open the source',body:starts.map(f=>`<button data-investigate="${h(f.path)}">${ic('file',15)}<span>${h(f.path)}</span>↗</button>`).join('')||'<p>No eligible files in this sample.</p>'},
   {title:'Read the latest change',body:commit?`<a class="plateLink" href="${h(report.url)}/commit/${h(commit.sha)}" target="_blank" rel="noreferrer"><small>${h(commit.sha.slice(0,7))}</small><span>${h(commit.message)}</span> ↗</a>`:'<p>No sampled commits.</p>'},
   {title:'Walk the file map',body:`<p>${report.files.length} indexed ${plural(report.files.length,'path')} · ${report.truncated?'partial tree':'returned tree'}</p><button data-view="folder">Open file explorer ↗</button>`}
 ];
 const page=pages[plate];
 return `<aside class="launchEvidence plate plate${plate}" aria-label="Repository field guide" aria-roledescription="carousel" tabindex="0">
 <div class="plateNav"><span>FIELD GUIDE　/　0${plate+1} OF 03</span><div><button data-step="-1" aria-label="Previous slide">←</button><button data-step="1" aria-label="Next slide">→</button></div></div>
 <div class="printArt" aria-hidden="true">${art(plate)}</div><div class="plateText" aria-live="polite"><h2>${page.title}</h2><p>${h(report.full_name)} · ${h(report.head.slice(0,7)||'empty repository')}</p>${page.body}</div></aside>`;
}

const changes=location.protocol==='file:'||root.dataset.portable?'https://deepgotnochill-cmd.github.io/Revlyth/changes.html':'./changes.html';
function art(index:number){
 const strokes=[
 '<path d="M113 39h92l45 45v119H113zM205 39v45h45M137 114h76m-76 22h46m-46 22h65"/>',
 '<path d="M38 120h284M88 120c50 0 28-64 90-64h40c46 0 21 64 75 64M90 120c50 0 28 60 90 60h38"/><g fill="#121214"><circle cx="88" cy="120" r="9"/><circle cx="180" cy="56" r="9"/><circle cx="180" cy="120" r="22"/><circle cx="293" cy="120" r="9"/><circle cx="218" cy="180" r="9"/></g><path d="M171 120h18m-9-9v18"/>',
 '<path d="M180 70v45m-98 32v-32h196v32m-98-32v32M144 34h72v36h-72zM46 147h72v36H46zm98 0h72v36h-72zm98 0h72v36h-72z"/>'
 ];
 return `<svg viewBox="0 0 360 240" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${Array.from({length:11},(_,i)=>`<g opacity="${.012+i*.007}" transform="translate(${-20+2*i} ${30-3*i})">${strokes[index]}</g>`).join('')}${strokes[index]}</svg>`;
}
function streams(){
 return `<svg class="streams" aria-hidden="true" viewBox="0 0 1440 520" preserveAspectRatio="none" fill="none" stroke="white">${[0,1].map(i=>`<g transform="${i?'translate(1440 0) scale(-1 1)':''}">${Array.from({length:36},(_,n)=>`<path opacity="${.055+n*.003}" d="M-20 ${60+8*n} C220 ${74+7*n} 110 ${470-6*n} 530 505"/>`).join('')}<g fill="white"><circle cx="115" cy="250" r="3"/><circle cx="212" cy="380" r="2"/></g></g>`).join('')}</svg>`
}
const capabilities=[
 ['lens','Architecture maps','Find the folders behind a feature.'],
 ['branch','3-dot diffs','Compare changes from a common ancestor.'],
 ['link','Import tracing','Resolve relative imports against the tree.'],
 ['activity','Maintenance signals','Check for tests, docs and workflows.'],
 ['scan',api?'pgvector RAG':'Cited explanations','Review exact source lines at the selected commit.'],
 ['terminal','Static + Docker modes','Run in a browser or host the full stack.'],
 ['file','Markdown export','Save review notes with source links.'],
 ['eye','Zero-key snapshot mode','Explore a saved revision offline.'],
 ['code','Keyboard-first UX','Press / to switch repositories.']
];
const example='deepgotnochill-cmd/Revlyth';
const diffRange='54b5a6f...4368341';
const traceLine="import {importLinks,traceEvidence,verifyTrace} from './trace.ts';";
const pinnedExample='4368341a87b2447ce6ebc3cfc568f45eb5a2fa46';
function modeLabel(live:string){
 return live && !featured && globalThis.navigator?.onLine!==false?'Live backend':'Static snapshot';
}
function sampleAnswer(){
 return `<details class="scope" open><summary>Static snapshot · Revlyth example</summary>
 <p>Which helpers does the dashboard import from the trace module?</p>
 <pre>${h(traceLine)}</pre>
 <a href="https://github.com/${example}/blob/${pinnedExample}/src/dashboard.ts#L2">src/dashboard.ts:2 at ${pinnedExample.slice(0,7)}</a></details>`;
}
function showcase(r:Report){
 const sha=h(r.head.slice(0,7)),repo=h(r.full_name);
 const data=buckets(r.commits,new Date(r.analyzed_at),14);
 const peak=Math.max(1,...data.map(b=>b.count));
 const sampleStart=sampledFrom(r);
 const graph=data.map(b=>`<i title="${b.date} · ${b.date<sampleStart?'Outside sample':b.count}" style="height:${Math.max(2,100*b.count/peak)}%"></i>`).join('');
 const imports=importLinks({path:'src/dashboard.ts',lines:[traceLine]},new Set(['src/trace.ts']));
 const panels=[
 [`repos/${repo}`,`<div class="mini"><div>${ic('github')} ${repo}<small>${featured?'Saved snapshot':'Analyzed'} · ${sha}</small><strong>${compact(r.stars)} ${plural(r.stars,'star')}</strong>${r.files.length} ${plural(r.files.length,'path')} indexed</div>${data.some(d=>d.count)?`<div class="columns" aria-label="14 days of sampled commits">${graph}</div>`:'<small>No sampled commits in 14 days.</small>'}</div>`],
 [`repos/${example}/compare/${diffRange}`,`<small>Revlyth · saved comparison</small><pre>${diffRange}\n<b>+1308</b>  −81   /   18 files\napi/main.py    <b>+8</b>  −1</pre><a href="${changes}#sample">Inspect files →</a>`],
 [r.head?`repos/${repo}/git/trees/${r.head}`:`repos/${repo}`,`<small>${repo} · ${sha}</small>${r.files.slice(0,5).map(f=>`<div>${ic(f.type==='tree'?'folder':'file',14)} ${h(f.path)}</div>`).join('')}<button data-view="folder">Explore files →</button>`],
 [`repos/${example}/contents/src/dashboard.ts?ref=${pinnedExample}`,`<small>Revlyth · src/dashboard.ts:2</small><pre>${h(traceLine)}</pre>${imports.map(link=>`Resolved → ${h(link.path)}`).join('')}<br><button data-view="spark">Trace across files →</button>`]
 ];
 return `<section class="bezel" aria-label="Repository preview">
 <div class="switch">${['Overview','Commit Diff','File Tree','Trace Imports'].map((name,i)=>`<button data-tab="${i}" aria-pressed="${i===0}">${name}</button>`).join('')}<i></i></div>
 ${panels.map(([url,html],i)=>`<div class="screen" data-screen="${i}" ${i?'hidden':''}><div>${html}</div><div class="cli"><code><b>curl</b> https://api.github.com/${url}</code><button data-copy>Copy</button></div></div>`).join('')}</section>
 <div class="duo">
 <article><h2>Investigation desk</h2><p>Follow a symbol from its import to its definition.</p>
 <details open><summary>Trace across files</summary>src/dashboard.ts → src/trace.ts</details>
 <details><summary>Read pinned source</summary><code>${h(traceLine)}</code></details>
 <details><summary>Explain code</summary>The dashboard imports the relative path resolver from trace.ts. <a href="https://github.com/${example}/blob/1fab2db/src/dashboard.ts#L2">[dashboard.ts:2]</a></details>
 <button data-view="spark">Ask Revlyth <small>${modeLabel(explainApi)}</small> ↗</button></article>
 <article><h2>Revision diffs</h2><p>Revlyth · saved three-dot comparison</p><code>${diffRange}</code><strong>+1308 <span>−81</span></strong>
 <details><summary>Open first · api/main.py</summary>Source paths rank above tests and documentation. Ties follow filename order.</details>
 <a href="${changes}#sample">Open comparison ↗</a></article></div>
 <section class="cap">${capabilities.map(([icon,title,copy])=>`<article>${ic(icon,22)}<h3>${icon==='scan'?`<button data-view="spark">${title} · ${modeLabel(explainApi)}</button>`:title}</h3><p>${copy}</p></article>`).join('')}</section>${launchEvidence()}`;
}
function hero(){return `<section class="introStage">${streams()}<div>
 <h1><span>Read between</span> <span>the commits.</span></h1>
 <p>Trace a change from a GitHub commit to the lines behind it.</p>
  <form id="analyze" aria-busy="${busy}"><label class="urlfield">${ic('github',19)}<input id="repo" type="text" aria-label="Public GitHub repository URL" placeholder="GitHub repository URL" required maxlength="300" value="${h(query)}"></label><button class="primary" ${busy?'disabled':''}>${ic('scan',17)}${busy?'Analyzing…':'Analyze'}</button></form>
  ${error?`<div class="notice" role="alert">${h(error)}</div>`:''}
  <details class="scope"><summary>GitHub access · ${browserToken()?'token set':'optional'}</summary>
  <form id="githubAccess"><label>Public repositories only · use a read-only token for this tab
  <input type="password" autocomplete="off" id="githubToken" placeholder="Leave blank to clear"></label><button>Save</button></form></details>
  <div class="samples"><span>Try a repo</span>${['pallets/flask','react/react','deepgotnochill-cmd/cpp-practice'].map(n=>`<button data-sample="${n}" ${busy?'disabled':''}>${n}</button>`).join('')}</div>
 <a href="${changes}">Compare revisions →</a></div></section>${report?showcase(report):''}`}
function head(){return report?`<div class="repohead"><div><div class="repoTitle"><span class="repoicon">${ic('github',21)}</span><h2>${h(report.full_name.split('/')[0])}<i> / </i><strong>${h(report.full_name.split('/')[1])}</strong></h2><span class="badge">Public</span></div><p>${h(report.description)}</p><div class="revision">${ic('branch',14)}<span>${h(report.default_branch)}</span> ${report.head ? `<a href="${h(report.url)}/commit/${h(report.head)}" target="_blank" rel="noreferrer" aria-label="View analyzed commit ${h(report.head)}">${h(report.head.slice(0,7))} ${ic('link',12)}</a>` : ''}</div></div><div class="stamp"><span class="badge source">${ic('time',13)} ${featured?'Saved snapshot':'Analyzed'}</span><small>${date(report.analyzed_at)} UTC</small>${view==='overview' && report.files.some(reviewable)?`<button class="primary openDesk" data-view="spark">${ic('spark',15)} Ask Revlyth <small>${modeLabel(explainApi)}</small></button>`:''}</div></div>`:''}
function stats(r:Report){return `<div class="stats">${[['star','Stars',r.stars,'gold'],['branch','Forks',r.forks,'purple'],['issue','Open items',r.open_items,'green'],['eye','Watchers',r.watchers,'blue']].map(([key,label,val,color])=>`<article class="stat"><div><span class="metricicon ${color}">${ic(String(key),17)}</span><span>${label}${key==='issue'?' <small title="GitHub open_issues_count">(issues + PRs)</small>':''}</span></div><b title="${Number(val).toLocaleString()}">${compact(Number(val))}</b></article>`).join('')}</div>`}
function plural(n:number,word:string){return word+(n===1?'':'s')}
function sampledFrom(r:Report){
 return r.commits.map(c=>c.date.slice(0,10)).sort()[0]||'';
}
function activity(r:Report){
 const data=buckets(r.commits,new Date(r.analyzed_at),days),max=Math.max(1,...data.map(d=>d.count)),x=(i:number)=>36+i*458/(data.length-1),y=(n:number)=>115-90*n/max;
 const latest=Math.max(...r.commits.map(c=>Date.parse(c.date)).filter(t=>t<=Date.parse(r.analyzed_at)));
 const empty=!data.some(d=>d.count);
 const sampleStart=sampledFrom(r);
 const first=Math.max(0,data.findIndex(d=>d.date>=sampleStart));
 const label=(i:number)=>i<first?'Outside sample':data[i].count+' '+plural(data[i].count,'commit');
 const pts=data.map((d,i)=>`${x(i)},${y(d.count)}`).slice(first).join(' ');
 return `<section class="panel chartpanel"><div class="panelhead"><h3>${ic('activity')} Commit activity</h3><div class="period" role="group" aria-label="Activity period">${[7,14,30].map(n=>`<button data-days="${n}" aria-pressed="${n===days}">${n}D</button>`).join('')}</div></div><p>Sampled commits by day · UTC</p>${empty?`<div class="quiet" role="status">No sampled commits in the ${days} days ending ${date(r.analyzed_at)}. ${Number.isFinite(latest)?'Latest sampled commit was on '+date(new Date(latest).toISOString())+'.':'No dated commits available.'}</div>`:`<svg viewBox="0 0 510 146" class="chart" role="group" aria-label="Daily commit counts from the retrieved sample">${[...new Set([0,Math.round(max/2),max])].map(n=>`<path d="M36 ${y(n)}H494" stroke="#343434" stroke-dasharray="3 5"/><text x="12" y="${y(n)+3}">${n}</text>`).join('')}<polygon points="${x(first)},115 ${pts} 494,115" fill="#286c68" fill-opacity=".19"/><polyline class="activityTrace" pathLength="1" points="${pts}" fill="none" stroke="#469e92" stroke-width="2.7" stroke-linejoin="round"/>${data.map((d,i)=>`<g class="sample-point" tabindex="0" role="img" aria-label="${d.date}, ${label(i)}"><rect x="${x(i)-7}" y="16" width="14" height="103" fill="transparent"/><g class="sample-tip" pointer-events="none"><line x1="${x(i)}" x2="${x(i)}" y1="22" y2="115" stroke="#cbcbcb" stroke-dasharray="3 4"/><circle cx="${x(i)}" cy="${y(d.count)}" r="4.5" fill="#469e92" stroke="#000" stroke-width="1.5"/><rect x="${Math.min(366,Math.max(4,x(i)-70))}" y="0" width="140" height="20" rx="5" fill="#363636"/><text x="${Math.min(366,Math.max(4,x(i)-70))+70}" y="14" text-anchor="middle">${d.date.slice(5)} · ${label(i)}</text></g></g>`).join('')}${[0,Math.floor((days-1)/2),days-1].map((i,j)=>`<text x="${x(i)}" text-anchor="${['start','middle','end'][j]}" y="139">${date(data[i].date).split(',')[0]}</text>`).join('')}</svg>`}<small class="legend"><i></i>Commits in retrieved history</small></section>`;
}
function languages(r:Report){
 const entries=Object.entries(r.languages).sort((a,b)=>b[1]-a[1]),total=entries.reduce((a,e)=>a+e[1],0);
 if(!total)return '<section class="panel"><h3>Languages</h3><p>No language bytes reported by GitHub.</p></section>';
 const rows=entries.slice(0,3);if(entries.length>3)rows.push(['Other',entries.slice(3).reduce((a,e)=>a+e[1],0)]);
 let sum=0;const gradient=rows.map(([,n],i)=>{const start=sum;sum+=100*n/total;return `${colors[i]} ${start}% ${sum}%`}).join(',');
 return `<section class="panel"><div class="panelhead"><h3>${ic('code')} Languages</h3></div><p>Share of repository code by bytes</p><div class="langbody"><div class="donut" style="background:conic-gradient(${gradient})"><div><b>${entries.length}</b> <small>${plural(entries.length,'language')}</small></div></div><div class="langkey" role="list" aria-label="Language shares">${rows.map(([k,n],i)=>`<div role="listitem" title="${n.toLocaleString()} bytes"><i style="background:${colors[i]}"></i><span>${h(k)}</span> <b>${(100*n/total).toFixed(1)}%</b></div>`).join('')}</div></div>${entries.length>3?`<details class="scope"><summary>Other languages</summary>${entries.slice(3).map(([name,n])=>`<p>${h(name)} ${(100*n/total).toFixed(2)}%</p>`).join('')}</details>`:''}</section>`;
}
const srcLink=(r:Report,path:string,type='blob')=>h(r.url+'/'+type+'/'+r.head+'/'+path.split('/').map(encodeURIComponent).join('/'));
type ChangedFile = {filename:string; previous_filename?:string; status:string; additions:number; deletions:number; patch?:string};
type Comparison = {ahead_by:number; behind_by:number; files:ChangedFile[]};
let compareBase='', compareHead='', comparison:Comparison|null=null, compareError='', comparing=false, comparisonVersion=0;

function resetComparison(){
 comparisonVersion++;
 comparison=null;
 compareError='';
 comparing=false;
}

function comparisonPanel(r:Report){
 if(r.commits.length<2)return '<section class="panel"><h3>Compare revisions</h3><p>This report needs two commits to show a comparison.</p></section>';
 if(!compareBase)compareBase=r.commits[1].sha;
 if(!compareHead)compareHead=r.commits[0].sha;
 const options=(selected:string)=>r.commits.map(c=>`<option value="${h(c.sha)}" ${selected===c.sha?'selected':''}>${h(c.sha.slice(0,7))} · ${h(c.message)}</option>`).join('');
 const url=r.url+'/compare/'+compareBase+'...'+compareHead;
 let result='';
 if(comparison){
   const files=comparison.files;
   result=`<div class="diffResult"><div class="panelhead"><h4>Changed files (${files.length}${files.length===300?'+':''})</h4><a href="${h(url)}" target="_blank" rel="noreferrer">Full comparison ↗</a></div>
   <p>Head is ${comparison.ahead_by} ahead and ${comparison.behind_by} behind the base.</p>
   ${files.length===300?'<p>GitHub returned its 300-file limit. Open the full comparison for the complete scope.</p>':''}
   ${files.length?'':'<p>GitHub returned no changed files for this comparison.</p>'}
   ${files.map(f=>`<details class="diffFile"><summary><span class="diffStatus">${h(f.status)}</span><b>${h(f.filename)}</b><span class="lineCounts">+${f.additions} / −${f.deletions}</span></summary>
     ${f.previous_filename?`<p>Previously ${h(f.previous_filename)}</p>`:''}
     ${f.patch?`<pre aria-label="Patch excerpt">${f.patch.split('\n').slice(0,60).map(line=>`<span class="${line.startsWith('+')?'added':line.startsWith('-')?'removed':''}">${h(line)}</span>`).join('\n')}</pre><small>Showing up to 60 lines of the returned patch.</small>`:'<p>GitHub supplied no inline patch for this file.</p>'}
   </details>`).join('')}</div>`;
 }
 return `<section class="panel revisionCompare"><h3>${ic('branch')} Compare revisions</h3><p>Pick two commits to inspect the files and lines changed since their common ancestor.</p>
 <div class="diffControls"><label>Base commit<select id="compareBase">${options(compareBase)}</select></label><label>Head commit<select id="compareHead">${options(compareHead)}</select></label>
 <button class="primary" data-compare ${comparing||compareBase===compareHead?'disabled':''}>${comparing?'Comparing…':'Compare commits'}</button></div>
 <div aria-live="polite">${compareBase===compareHead?'<p>Select two different commits.</p>':''}${compareError?`<p class="notice" role="alert">${h(compareError)}</p>`:''}${result}</div></section>`;
}

async function compareRevisions(r:Report){
 if(comparing || compareBase===compareHead)return;
 const version=++comparisonVersion;
 comparing=true; compareError=''; comparison=null; render();
 try{
   const data=await request('https://api.github.com/repos/'+slug(r.url)+'/compare/'+encodeURIComponent(compareBase)+'...'+encodeURIComponent(compareHead)+'?per_page=1');
   if(!Array.isArray(data.files))throw Error('GitHub returned no file list for this comparison.');
   if(version===comparisonVersion)comparison=data;
 }catch(err){if(version===comparisonVersion){
     if(snapshot && [403,429].includes((err as {status:number}).status)){
       useSnapshot();banner='GitHub access limited. Showing saved react/react snapshot.';render();
     }else compareError=(err as Error).message;
   }}
 finally{if(version===comparisonVersion){comparing=false;render();if(view==='activity')root.querySelector<HTMLElement>('[data-compare]')?.focus({preventScroll:true})}}
}
function commitList(r:Report,limit:number){return `<section class="panel list"><div class="panelhead"><h3>${ic('branch')} Recent commits</h3>${limit===4?'<button data-view="activity" class="textbtn">View activity</button>':''}</div>${r.commits.slice(0,limit).map(c=>`<div class="row"><a class="hash" href="${h(r.url)}/commit/${h(c.sha)}" target="_blank" rel="noreferrer">${h(c.sha.slice(0,7))}</a><span>${h(c.message)}</span><small>${date(c.date)}</small></div>`).join('')||'<p>No commits in this repository.</p>'}</section>`}
function evidence(r:Report){return `<section class="panel"><h3>${ic('insight')} Maintenance signals</h3><p>Evidence from the inspected revision</p>${signals(r).map(s=>`<div class="signal"><span>${h(s.name)}</span><small class="${s.path?'found':''}">${s.path?'Detected':s.uncertain?(r.files.some(f=>f.path.includes('/'))?'Partial tree':'Root-only scan'):'No match'}</small></div>`).join('')}</section>`}
function projectMap(r:Report){
 const prefix=dir?dir+'/':'';
 const counts=new Map<string,number>();
 for(const f of r.files){
   if(!f.path.startsWith(prefix))continue;
   const relative=f.path.slice(prefix.length), split=relative.indexOf('/');
   if(split<0 && f.type==='tree' && !counts.has(relative))counts.set(relative,0);
   if(split<0 || f.type!=='blob')continue;
   const child=relative.slice(0,split);
   counts.set(child,(counts.get(child)||0)+1);
 }
 const folders=[...counts.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
 const maximum=folders[0]?.[1]||1;
 const parent=dir.split('/').slice(0,-1).join('/');
 return `<section class="panel mapPanel"><div class="panelhead"><h3>${ic('folder')} Project map</h3>
   ${dir?`<button class="textbtn" data-dir="${h(parent)}">Parent folder</button>`:''}</div>
   <p>${h(dir||r.full_name)} · ${folders.length} immediate ${plural(folders.length,'folder')}. Bars count indexed files beneath each folder.</p>
   ${r.truncated?'<p class="mapNote">Partial tree. Counts cover only the paths returned by GitHub.</p>':''}
   <div class="mapGrid">${folders.slice(0,12).map(([name,n])=>{
     const path=prefix+name;
     const inner=`<b>${ic('folder',15)} ${h(name)}</b><small>${n} indexed ${n===1?'file':'files'}</small><span class="mapTrack"><i style="width:${100*n/maximum}%"></i></span>`;
     return n?`<button class="mapTile" data-dir="${h(path)}">${inner}</button>`:`<a class="mapTile" href="${srcLink(r,path,'tree')}" target="_blank" rel="noreferrer">${inner}</a>`;
   }).join('')}</div>${!folders.length?'<p>No child folders in this listing.</p>':folders.length>12?'<p>Showing the 12 largest folders. All returned paths are searchable below.</p>':''}</section>`;
}
function tooling(r:Report){
 const rules:[string,RegExp][]=[
   ['Next.js',/^next\.config\.(ts|mjs|js|cjs)$/i],['TypeScript',/^tsconfig(?:\..+)?\.json$/i],
   ['Docker Compose',/^(?:docker-)?compose\.ya?ml$/i],['Docker',/^(?:Dockerfile(?:\..+)?|.+\.Dockerfile)$/i],
   ['Node.js packages',/^package\.json$/i],['Python packaging',/^(?:pyproject\.toml|requirements\.txt|Pipfile)$/i],
   ['Rust packages',/^Cargo\.toml$/],['Go modules',/^go\.mod$/],['Prisma',/^schema\.prisma$/i],
   ['GitHub Actions',/^\.github\/workflows\/[^/]+\.ya?ml$/]
 ];
 const blobs=r.files.filter(f=>f.type==='blob').sort((a,b)=>a.path.length-b.path.length||a.path.localeCompare(b.path));
 return rules.flatMap(([name,pattern])=>{
   const hit=blobs.find(f=>pattern.test(f.path.split('/').pop()!)||pattern.test(f.path));
   return hit?[{name,path:hit.path}]:[];
 });
}
function toolPanel(r:Report){
 const hits=tooling(r);
 return `<section class="panel"><h3>${ic('terminal')} Tooling evidence</h3><p>Configuration files found in the indexed revision.</p>
   ${hits.map(t=>`<div class="signal"><b>${h(t.name)}</b><a href="${srcLink(r,t.path)}" target="_blank" rel="noreferrer">${h(t.path)}</a></div>`).join('')||'<p>No recognized configuration files in the sample.</p>'}</section>`;
}
function explorer(r:Report){
 const prefix=dir?dir+'/':'',needle=fileSearch.toLowerCase();
 const files=r.files.filter(f=>needle?f.path.toLowerCase().includes(needle):f.path.startsWith(prefix)&&!f.path.slice(prefix.length).includes('/')).sort((a,b)=>Number(b.type==='tree')-Number(a.type==='tree')||a.path.localeCompare(b.path));
 return `<section class="panel"><div class="panelhead"><h3>${ic('folder')} File explorer</h3><span class="badge">${h(r.default_branch)}</span></div><p>${r.truncated?'Partial file listing':'Indexed file tree'} · ${h(r.head.slice(0,7))}</p><input id="filter" placeholder="Filter paths…" aria-label="Filter file paths" value="${h(fileSearch)}"><div class="crumb"><button data-dir="">Repository root</button> / ${h(dir)}</div><div id="fileRows">${files.slice(0,200).map(f=>`<div class="row">${ic(f.type==='tree'?'folder':'file',16)}${f.type==='tree' && r.files.some(e=>e.path.startsWith(f.path+'/'))?`<button class="plain" data-dir="${h(f.path)}">${h(f.path)}</button>`:`<a href="${srcLink(r,f.path,f.type==='tree'?'tree':'blob')}" target="_blank" rel="noreferrer">${h(f.path)}</a>`}${reviewable(f)?`<button class="inspect" data-investigate="${h(f.path)}" aria-label="Investigate ${h(f.path)}">Investigate</button>`:''}</div>`).join('')||'<p>No matching paths.</p>'}${files.length>200?'<p>Showing the first 200 matches. Refine your filter.</p>':''}</div></section>`;
}
function docs(r:Report){const files=r.files.filter(f=>f.type==='blob'&&/(^|\/)(readme|contributing|changelog|license)|^docs\//i.test(f.path));return `<section class="panel"><h3>${ic('book')} Documentation</h3><p>Documentation and guides found in the sampled tree.</p>${files.slice(0,160).map(f=>`<div class="row">${ic('file',16)}<a href="${srcLink(r,f.path)}" target="_blank" rel="noreferrer">${h(f.path)}</a></div>`).join('')||'<p>No matching documents in the sample.</p>'}</section>`}
function brief(r:Report){
  const observations=signals(r).map(s=>s.name+' — '+(s.path || (s.uncertain?'unknown in partial tree':'no matching path')));
  return ['Review '+r.url+' at revision '+(r.head||'(empty repository)')+'.',
    'Sample: '+r.commits.length+' '+plural(r.commits.length,'commit')+' and '+r.files.length+' '+plural(r.files.length,'path')+'. Tree coverage: '+(r.truncated?'partial':'complete returned tree')+'.',
    ...observations,
    'Inspect the source before proposing up to three improvements. For each, cite the exact file and lines, explain the impact, suggest a minimal edit and give a verification step. State what you could not verify.'
  ].join('\n');
}
function recommendations(r:Report){return `<section class="panel"><h3>${ic('insight')} Evidence-backed recommendations</h3><details class="brief"><summary>Prepare an AI review prompt</summary><button class="textbtn" data-export-review>Download review as Markdown</button><p>Copy this prompt into your AI tool with repository access.</p><textarea readonly aria-label="Repository review prompt">${h(brief(r))}</textarea></details><p>File-presence checks at revision ${h(r.head.slice(0,7))}. Open each source to review its contents.</p>${signals(r).map(s=>`<article class="rec"><b>${h(s.name)}</b><p>${s.path?`Detected in <a href="${srcLink(r,s.path)}" target="_blank" rel="noreferrer">${h(s.path)}</a>.`:s.uncertain?'Coverage is partial. Inspect the full tree before drawing a conclusion.':`No matching path in the indexed tree. ${h(s.action)}`}</p></article>`).join('')}<a href="${srcLink(r,'','tree')}" target="_blank" rel="noreferrer">Inspect revision on GitHub</a></section>`}
const reviews:Review[]=[];
let activeReview=0;
const responseStyles = [
  ['Direct answer', ''],
  ['Explain for a beginner', 'Define unfamiliar terms and walk through one example in plain language.'],
  ['Trace execution', 'Trace the control flow in order, naming functions and line numbers.'],
  ['Plan tests', 'Give a short test plan with inputs, expected observations and supporting lines.']
];
let styleIndex=0, device='unavailable';
function deviceControl(){
  if(device==='available')return '<button class="inspect" type="submit" value="device">Use on-device AI</button>';
  if(device==='downloadable')return '<button class="inspect" type="button" data-download-model>Download on-device AI (several GB)</button>';
  if(device==='downloading')return '<small>Preparing on-device AI…</small>';
  return '';
}
let attached:string[]=[],suggestions:{path:string;line:number}[]=[],extras:Entry[]=[];
let scanNote='',scanning=false;
const pinned=new Map<string,string[]>();
const tracePrompt='How do these files work together? Trace the shared symbols and explain any missing link.';
function setContext(paths:string[]){
  if(aiBusy || paths.length>2)return;
  attached=paths;answer='';
  if(paths.length && !question.trim())question=tracePrompt;
  if(!paths.length && tracePrompts.some(p=>p[1]===question))question='';
  render();
}
const tracePrompts=[
  ['Trace the flow',tracePrompt],
  ['Check assumptions','What does one file expect from another? Separate confirmed behavior from assumptions and cite both sides.'],
  ['Plan an integration test','Propose a focused integration test across these files. Identify the setup, input, expected result and any missing evidence.']
];
function contextPanel(r:Report){
  const available=[...extras,...r.files.filter(reviewable)].filter(f=>f.path!==selected&&!attached.includes(f.path));
  const locked=aiBusy||attached.length>=2?'disabled':'';
  return `<section class="tracePanel" aria-label="Related files">
    <div class="traceHeader"><strong>${ic('code',16)} Trace across files</strong><small>${1+attached.length} / 3 files</small></div>
    ${attached.map(path=>`<div class="traceFile"><code>${h(path)}</code><button type="button" class="inspect" data-detach="${h(path)}" aria-label="Remove ${h(path)}" ${aiBusy?'disabled':''}>Remove</button></div>`).join('')}
    <div class="traceTools">
      <select aria-label="Add a related file" id="attachFile" ${locked}><option value="">${attached.length===2?'File limit reached':'+ Add a related file'}</option>${available.map(f=>`<option value="${h(f.path)}">${h(f.path)}</option>`).join('')}</select>
      <button type="button" class="inspect" data-scan ${locked} ${scanning?'disabled':''}>${scanning?'Reading imports…':'Find imports'}</button>
    </div>
    <small role="status">${h(suggestions.length && suggestions.every(s=>attached.includes(s.path))?'All matching imports have been added.':scanNote||'Follow a local import or compare the code with a test at this revision.')}</small>
    ${suggestions.filter(s=>!attached.includes(s.path)).map(m=>`<button type="button" class="traceMatch" data-attach="${h(m.path)}" ${locked}><span>L${m.line}</span> ${h(m.path)} <b>+</b></button>`).join('')}
  </section>`;
}
async function scanImports(r:Report){
  if(scanning || aiBusy)return;
  const path=selected,token=readToken;
  scanning=true;scanNote='';render();
  try{
    const content=lines||pinned.get(path)||await readIndexedFile(r,path);
    if(token!==readToken)return;
    lines=content;
    const candidates=r.files.filter(reviewable);
    let partial=r.truncated;
    if(partial && !api){
      try{
        const result=await request('https://api.github.com/repos/'+slug(r.url)+'/git/trees/'+r.head+'?recursive=1');
        if(token!==readToken)return;
        if(!Array.isArray(result.tree))throw Error();
        const indexed=new Set(candidates.map(f=>f.path));
        for(const entry of result.tree){
          if(typeof entry?.path==='string' && !indexed.has(entry.path) && reviewable(entry) && /^[0-9a-f]{40}$/i.test(entry.sha)){
            candidates.push(entry);indexed.add(entry.path);
          }
        }
        partial=Boolean(result.truncated);
      }catch{partial=true}
    }
    if(token!==readToken)return;
    suggestions=importLinks({path,lines:content},new Set(candidates.map(f=>f.path)));
    const known=new Set([...r.files,...extras].map(f=>f.path));
    for(const suggestion of suggestions){
      if(!known.has(suggestion.path))extras.push(candidates.find(f=>f.path===suggestion.path)!);
    }
    scanNote=(suggestions.length?'Choose a matching import below.':'No unambiguous relative imports found.')+(partial?' Only part of the file tree is available.':'');
  }catch{if(token===readToken)scanNote='Could not read the pinned file. Try again or add a file manually.'}
  finally{if(token===readToken){scanning=false;render()}}
}
function traceSummary(item:Review){
  if(!item.context?.length)return '';
  const html=h(item.original).replace(/\[(\d+)\]/g,(match,id)=>{
    const ref=item.sources[Number(id)-1];
    return ref?`<button type="button" class="refJump" data-ref="${id}" title="${h(ref.path)} · L${ref.start}">${match}</button>`:match;
  });
  return `<div class="traceAnswer"><small>${item.context.length+1} ${plural(item.context.length+1,'file')} · ${item.sources.length} excerpts · Select a number to inspect its source</small>${html}</div>`;
}
function reviewResult(r:Report){
  const item=reviews[activeReview];
  if(!item)return '';
  return `<article class="rec investigationResult">
    <div class="reviewTop"><h3>${h(item.origin||'Review notes')}</h3>
      ${reviews.length>1?`<label>Review <select id="history">${reviews.map((_,i)=>`<option value="${i}" ${i===activeReview?'selected':''}>${reviews.length-i} of ${reviews.length}</option>`).join('')}</select></label>`:''}
    </div>
    <p class="asked">${h(item.prompt)}</p>
    ${traceSummary(item)}
    ${item.context?.length?'<details class="editTrace"><summary>Edit your notes</summary>':''}
    <label>${item.context?.length?'Markdown draft':'Edit your notes'}<textarea id="draft" rows="7">${h(item.draft)}</textarea></label>
    ${item.context?.length?'</details>':''}
    <div class="noteActions">
      <button class="inspect" data-restore>${item.original?'Restore original':'Clear note'}</button>
      <button class="inspect" data-follow ${aiBusy?'disabled':''}>Ask a follow-up</button>
      <button class="primary" data-save-note>Save Markdown</button>
    </div>
    <small>Edits stay in this tab for this file. Save a copy before changing files.</small>
    ${item.sources.map((source,i)=>`<details id="ref-${i+1}" class="citation"><summary>[${i+1}] ${h(source.path)} · lines ${source.start}–${source.end}</summary><pre>${source.excerpt.split('\n').map((row,n)=>`<span class="lineNo">${source.start+n}</span>  ${h(row)}`).join('\n')}</pre><a href="${srcLink(r,source.path)}#L${source.start}-L${source.end}" target="_blank" rel="noreferrer">View cited lines on GitHub ${ic('link',13)}</a></details>`).join('')}
  </article>`;
}
function saveMarkdown(text:string, filename:string){
  const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download=filename;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const reviewPrompts = [
 ['Explain this file', 'What does this file do, and which lines show its main responsibility?'],
 ['Trace the inputs', 'How does this file handle inputs and errors? Cite the relevant lines.'],
 ['Suggest a test', 'Suggest a test for a behavior visible in this file. Cite the lines that justify it.']
];
let lines:string[]|null=null, readerError='', reading=false, line=1, findText='', noMatch=false, readToken=0;
function selectSource(path:string){
 reviews.length=0;activeReview=0;
 attached=[];extras=[];suggestions=[];scanNote='';scanning=false;pinned.clear();
 selected=path; question=''; answer=''; aiBusy=false; aiToken++;
 lines=null; readerError=''; reading=false; line=1; findText=''; noMatch=false; readToken++;
}
function reader(r:Report){
 if(!lines)return `<div class="sourceReader"><button type="button" class="inspect" data-read ${reading?'disabled':''}>${reading?'Loading source…':'Read pinned source'}</button>
 ${readerError?`<p role="alert">${h(readerError)}</p>`:''}</div>`;
 const end=Math.min(lines.length,line+5);
 const checks=declaredChecks(selected,lines);
 const tasks=checks.length?`<div class="declaredChecks"><h3>Declared project checks</h3><p>Inspect the declared command before running a local check.</p>
 ${checks.map(c=>`<button class="inspect" data-line="${c.line}">${h(c.name)} · line ${c.line}</button>`).join(' ')}</div>`:'';

 return `<section class="sourceReader">${tasks}<form id="findLine"><label>Find text in this file<input id="literal" maxlength="200" required value="${h(findText)}"></label><button class="inspect">Find next</button></form>
 ${noMatch?'<p role="status">No matching line in this file.</p>':''}
 <a href="${srcLink(r,selected)}#L${line}-L${end}" target="_blank" rel="noreferrer">Lines ${line}–${end} ↗</a>
 <pre tabindex="0">${lines.slice(line-1,end).map((v,i)=>`<span>${line+i}</span>  ${h(v)}`).join('\n')}</pre>
 <div class="noteActions"><button type="button" class="inspect" data-ask-lines>Prepare a test question for these lines</button>
 <button type="button" class="inspect" data-start-note>Start notes from these lines</button></div></section>`;
}
function ai(r:Report){
 const files=r.files.filter(reviewable);
 const file=files.find(f=>f.path===selected) || files[0];
 selected=file?.path || '';
 return `<section class="reviewDesk">
   <aside class="panel sourceContext">
     <div class="contextIcon">${ic('code',26)}</div>
     ${sampleAnswer()}<h3>Source context</h3>
     ${file?`<p class="fileName">${h(file.path)}</p><dl>
       <div><dt>Branch</dt><dd>${h(r.default_branch)}</dd></div>
       <div><dt>Revision</dt><dd>${h(r.head.slice(0,7))}</dd></div>
       <div><dt>File size</dt><dd>${file.size.toLocaleString()} bytes</dd></div>
     </dl><a href="${srcLink(r,file.path)}" target="_blank" rel="noreferrer">Open source ${ic('link',14)}</a>`:'<p>No eligible text files in this report.</p>'}
   </aside>
   <section class="panel composer">
     <h3>${ic('spark')} Investigate a file</h3>
     <div class="fileChoice">
       <label>Source file<select id="source">${files.map(f=>`<option ${f.path===selected?'selected':''}>${h(f.path)}</option>`).join('')}</select></label>
       </div>${file?contextPanel(r)+reader(r):''}<form id="explain" aria-busy="${aiBusy}"><label>Your question<textarea id="question" maxlength="1200" minlength="3" required placeholder="Which lines should I understand first?">${h(question)}</textarea></label>
       <div class="promptChoices" role="group" aria-label="Suggested questions">${(attached.length?tracePrompts:reviewPrompts).map(([label],i)=>`<button type="button" data-prompt="${i}">${h(label)}</button>`).join('')}</div>
       <div class="answerTools"><label>Answer style<select id="styleChoice">${responseStyles.map(([label],i)=>`<option value="${i}" ${i===styleIndex?'selected':''}>${label}</option>`).join('')}</select></label>
       <button class="primary" ${!file||aiBusy?'disabled':''}>${ic('spark')} ${aiBusy?'Checking source…':explainApi?(attached.length?'Trace files':'Explain code'):'Review source'}</button></div>
       ${explainApi&&file?`<div class="noteActions"><button class="inspect" type="submit" value="source" ${aiBusy?'disabled':''}>Review source without AI</button></div>`:''}
       <div class="noteActions" id="deviceControl">${aiBusy?'':deviceControl()}</div>
     </form>
     ${!explainApi?'<div class="notice">Source review uses GitHub and runs in your browser. You can also <a href="https://deepgotnochill-cmd.github.io/Revlyth/#spark" target="_blank" rel="noreferrer">open the hosted Investigation desk</a> for AI answers.</div>':''}
     <div aria-live="polite">${answer}</div>${reviewResult(r)}
   </section>
 </section>`;
}
function developer(){return `<section class="developer panel"><img src="./deep.jpg" alt="Deep Datta Chaudhury, developer of Revlyth"><div><div class="eyebrow">MEET THE DEVELOPER</div><h1>Deep Datta Chaudhury</h1><p>When I open a new repository, I want to know where to start reading. I built Revlyth to connect the project map, its recent commits and the exact lines behind each explanation.</p><div class="devskills"><span>TypeScript</span><span>Python</span><span>pgvector</span></div><a class="primary" href="https://github.com/deepgotnochill-cmd" target="_blank" rel="noreferrer">${ic('github')} GitHub profile</a></div></section>`}
let lastRenderedView = "";
function render(){
 const entering = view !== lastRenderedView;
 lastRenderedView = view;
 const r=report,title=nav.find(n=>n[0]===view)![1];
 const body=view==='person'?developer():!r?'':view==='overview'?`<section class="reportOverview" aria-label="Repository overview">${head()}${stats(r)}<div class="charts">${activity(r)}${languages(r)}</div><div class="lower">${commitList(r,4)}${evidence(r)}</div></section>`:`${head()}${view==='activity'?activity(r)+comparisonPanel(r)+commitList(r,100):view==='folder'?projectMap(r)+toolPanel(r)+explorer(r):view==='book'?docs(r):view==='spark'?ai(r):recommendations(r)}`;
 root.innerHTML=`${sidebar()}<button class="scrim" aria-label="Close navigation" data-dismiss></button><div class="shell"><header><button id="toggle" aria-controls="side" aria-expanded="${document.body.classList.contains('menuopen')}" aria-label="Toggle navigation">${ic('menu',20)}</button><button class="mastBrand" data-search aria-label="Revlyth analyzer">Revlyth</button><nav><button data-view="overview">Overview</button><a href="${changes}">Changes</a><button data-view="spark">Investigation</button><button data-view="book">Docs</button></nav><button class="topbrand" data-search>${ic('scan',15)} Analyze repo <kbd>/ or ${/Mac|iPhone|iPad/.test(globalThis.navigator?.platform||'')?'Cmd+K':'Ctrl+K'}</kbd></button></header><div role="status" data-quota>${h(quota.text)}</div>${banner?`<div role="status" class="notice">${h(banner)}</div>`:""}<div class="content ${entering?'enterView':''}">${view==='overview'&&showSearch?hero():view==='person'?'':`<div class="eyebrow">REPOSITORY WORKSPACE</div><h1 class="pageh">${h(title)}</h1>`}${error&&!showSearch?`<div class="notice" role="alert">${h(error)}</div>`:''}${r&&view!=='person'?`<nav class="workspace" aria-label="Repository workspace">${[['overview','Overview'],['activity','Activity'],['files','Files'],['spark','Investigation'],['recommendations','Recommendations']].map(([id,name])=>`<button data-view="${id}" aria-label="${name}" aria-pressed="${route(id)===view}"><span>${name}</span> ${id==="spark"?"<small>Desk</small>":id==="recommendations"?"<small>Review</small>":""}</button>`).join('')}</nav>`:''}${body||(!error?'<div class="notice" role="status">Loading repository evidence…</div>':'')}${r&&view!=='person'?`<details class="scope"><summary>Analysis scope & sources</summary><p>${r.commits.length} sampled ${plural(r.commits.length,'commit')} · ${r.files.length} indexed ${plural(r.files.length,'path')} · ${r.truncated?'partial tree':'complete returned tree'}. Open items include issues and pull requests.</p>${(r.notes||[]).map(n=>`<p>${h(n)}</p>`).join('')}<a href="${h(r.url)}" target="_blank" rel="noreferrer">View repository on GitHub</a></details>`:''}<footer>Revlyth <span>Made by <button data-view="person">Deep Datta Chaudhury</button></span></footer></div></div>`;
}
function closeMenu(){
 document.body.classList.remove('menuopen');
 const toggle=root.querySelector<HTMLElement>('#toggle');
 toggle?.setAttribute('aria-expanded','false');
 toggle?.focus();
}
function route(hash:string){return hash==='files'?'folder':hash==='recommendations'?'insight':hash}
function navigate(next:string){
 const target=next;
 next=route(next);
 showSearch=false;
 if(!nav.some(([id])=>id===next))return;
 opening?.remove();opening=null;
 view=next;
 document.body.classList.remove('menuopen');
 if(location.hash!=='#'+target)location.hash=target;
 render();
 const heading=root.querySelector<HTMLElement>('h1');
 heading?.setAttribute('tabindex','-1');
 heading?.focus({preventScroll:true});
 window.scrollTo(0,0);
}
function focusSearch(){
 if(window.history && location.hash)window.history.pushState(null,'',location.pathname+location.search);
 view='overview';showSearch=true;render();
 window.scrollTo(0,0);
 document.body.classList.remove('menuopen');
 root.querySelector<HTMLInputElement>('#repo')?.focus();
}
function readLocation(){
 const hash=route(location.hash.slice(1));
 const next=nav.some(([id])=>id===hash)?hash:'overview';
 const home=!hash||hash==='revlyth';
 if(view!==next||home!==showSearch){showSearch=home;opening?.remove();opening=null;view=next;document.body.classList.remove('menuopen');render()}
}
window.addEventListener('hashchange',readLocation);
document.addEventListener('keydown',event=>{
 if(event.key==='Escape' && document.body.classList.contains('menuopen')){closeMenu();return}
 if(((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k') || event.key==='/' && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as Element)?.closest('input,textarea,select,[contenteditable]')){
   event.preventDefault();focusSearch();
 }
});
function turnPlate(step:number,control?:string){
 const current=root.querySelector<HTMLElement>('.plate');
 if(!current)return;
 plate=(plate+step+3)%3;
 current.outerHTML=launchEvidence();
 root.querySelector<HTMLElement>(control?`.plate [data-step="${control}"]`:'.plate')?.focus({preventScroll:true});
}
root.addEventListener('pointermove',e=>{
 const card=(e.target as Element).closest<HTMLElement>('.duo article');
 if(!card || e.pointerType==='touch')return;
 const box=card.getBoundingClientRect();
 card.style.setProperty('--x',e.clientX-box.left+'px');
 card.style.setProperty('--y',e.clientY-box.top+'px');
},{passive:true});
let swipeX=0,swipeY=0;
root.addEventListener('touchstart',e=>{swipeX=e.touches[0].clientX;swipeY=e.touches[0].clientY},{passive:true});
root.addEventListener('touchend',e=>{
 if(!(e.target as Element).closest('.plate'))return;
 const dx=e.changedTouches[0].clientX-swipeX,dy=e.changedTouches[0].clientY-swipeY;
 if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.5)turnPlate(dx<0?1:-1);
},{passive:true});
root.addEventListener('keydown',e=>{
 if((e.target as Element).closest('.plate') && ['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();turnPlate(e.key==='ArrowRight'?1:-1);
 }
});
root.addEventListener('click',async e=>{const t=(e.target as Element).closest<HTMLElement>('button');if(!t)return;
 if(t.dataset.tab){
   const bar=t.parentElement!;
   bar.style.setProperty('--tab',t.dataset.tab);
   bar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===t)));
   root.querySelectorAll<HTMLElement>('[data-screen]').forEach(p=>p.hidden=p.dataset.screen!==t.dataset.tab);
   return;
 }
 if(t.hasAttribute('data-copy')){
   const code=t.previousElementSibling!;
   try{await navigator.clipboard.writeText(code.textContent||'');t.textContent='Copied'}
   catch{window.getSelection()?.selectAllChildren(code);t.textContent='Select & copy'}
   return;
 }
 if(t.hasAttribute('data-compare') && report){await compareRevisions(report);return}
 if(t.hasAttribute('data-scan') && report){await scanImports(report);return}
 if(t.dataset.attach && suggestions.some(s=>s.path===t.dataset.attach) && !attached.includes(t.dataset.attach)){
   setContext([...attached,t.dataset.attach]);return;
 }
 if(t.dataset.detach){setContext(attached.filter(f=>f!==t.dataset.detach));return}
 if(t.dataset.ref){
   const details=root.querySelector<HTMLDetailsElement>('#ref-'+Number(t.dataset.ref));
   if(details){details.open=true;details.querySelector('summary')?.focus();details.scrollIntoView({block:'center'})}
   return;
 }
 if(t.hasAttribute('data-download-model') && device==='downloadable'){
   device='downloading';
   const pending=prepareDevice();
   render();
   try{await pending;device=await deviceStatus()}
   catch{device=await deviceStatus();answer='<p class="notice" role="alert">The browser could not prepare its model. Source review is still available.</p>'}
   render();return;
 }
 if(t.dataset.step){turnPlate(Number(t.dataset.step),t.dataset.step);return}
 if(t.dataset.investigate && report?.files.some(f=>reviewable(f)&&f.path===t.dataset.investigate)){
   selectSource(t.dataset.investigate);navigate('spark');return;
 }
 if(t.hasAttribute('data-read') && report && !reading){
   const token=++readToken; scanning=false; reading=true;readerError='';render();
   try{const data=pinned.get(selected)||await readIndexedFile(report,selected);if(token===readToken)lines=data}
   catch(err){if(token===readToken)readerError=(err as Error).message}
   finally{if(token===readToken){reading=false;render();if(view==='spark')root.querySelector<HTMLElement>('#literal, [data-read]')?.focus()}}
   return;
 }
 if(t.dataset.line && lines){
   const next=Number(t.dataset.line);
   if(Number.isInteger(next) && next>=1 && next<=lines.length){
     line=next;noMatch=false;render();root.querySelector<HTMLElement>('.sourceReader pre')?.focus();
   }
   return;
 }
 if(t.hasAttribute('data-start-note') && lines){
   const end=Math.min(line+5,lines.length);
   const source={path:selected,start:line,end,excerpt:lines.slice(line-1,end).join('\n')};
   const prompt=`Source notes · ${selected} · lines ${line}–${end}`;
   reviews.unshift({prompt,original:'',draft:'',sources:[source]});
   activeReview=0;answer='';render();
   root.querySelector<HTMLElement>('#draft')?.focus();return;
 }
 if(t.hasAttribute('data-ask-lines') && lines){
   const excerpt=lines.slice(line-1,line+5).join('\n').slice(0,700);
   question=`What behavior should I verify around lines ${line}–${Math.min(line+5,lines.length)}? Suggest a test only if the retrieved evidence supports it. Selected source excerpt:\n${excerpt}`;
   render();root.querySelector<HTMLElement>('#question')?.focus();return;
 }
 if(t.id==='toggle'){t.setAttribute('aria-expanded',String(document.body.classList.toggle('menuopen')));return}
 if(t.hasAttribute('data-export-review') && report){
   const evidence=tooling(report).map(f=>f.name+' — '+srcLink(report!,f.path).replaceAll('&amp;','&'));
   const text='# Repository review: '+report.full_name+'\\n\\n'+brief(report)+'\\n\\n## Tooling evidence\\n\\n'+(evidence.join('\\n')||'No recognized tooling files in this sample.')+'\\n';
   saveMarkdown(text,report.full_name.replace('/','-')+'-review.md');return;
 }
 const item=reviews[activeReview];
 if(item && report && t.hasAttribute('data-save-note')){
   const citations=item.sources.map((ref,i)=>`- [${i+1}] [${ref.path} lines ${ref.start}–${ref.end}](${srcLink(report!,ref.path).replaceAll('&amp;','&')}#L${ref.start}-L${ref.end})`);
   const text=[`# ${report.full_name} · ${selected}`,report.head,item.origin||'Personal notes',item.prompt,item.draft,'## Sources',citations.join('\n')].join('\n\n');
   saveMarkdown(text,report.full_name.replace('/','-')+'-notes.md');return;
 }
 if(item && t.hasAttribute('data-restore')){
   item.draft=item.original;
   const field=root.querySelector<HTMLTextAreaElement>('#draft')!;
   const panel=field.closest?.('details');
   if(panel)panel.open=true;
   field.value=item.draft;field.focus();return;
 }
 if(item && t.hasAttribute('data-follow')){
   if(aiBusy)return;
   if(item.context?.length){
     question=`Previous question: ${item.prompt.split('Follow-up: ').at(-1)?.slice(0,240)}\nPrevious answer (verify against source): ${item.original.slice(0,360)}\n\nFollow-up: `;
     setContext([...item.context]);
     const field=root.querySelector<HTMLTextAreaElement>('#question')!;
     field.focus();field.setSelectionRange(question.length,question.length);return;
   }
   if(attached.length)setContext([]);
   const first=item.sources[0];
   const context=item.requestKey?item.original.slice(0,240):'';
   question=`About lines ${first.start}-${first.end}${context?', '+context:''}\n\nFollow-up: `;
   const field=root.querySelector<HTMLTextAreaElement>('#question')!;
   field.value=question;field.focus();field.setSelectionRange(question.length,question.length);return;
 }
 if(t.hasAttribute('data-dismiss')){closeMenu();return}
 if(t.hasAttribute('data-search')){focusSearch();return}
 if(t.dataset.prompt!==undefined){
   const prompt=(attached.length?tracePrompts:reviewPrompts)[Number(t.dataset.prompt)];
   const field=root.querySelector<HTMLTextAreaElement>('#question');
   if(prompt && field){question=prompt[1];field.value=question;field.focus()}
   return;
 }
 if(t.dataset.sample){query='https://github.com/'+t.dataset.sample;const input=root.querySelector<HTMLInputElement>('#repo')!;input.value=query;input.form?.requestSubmit();return}
 if(t.dataset.days){days=Number(t.dataset.days);render();root.querySelector<HTMLElement>(`[data-days="${days}"]`)?.focus({preventScroll:true});return}
 if(t.dataset.view)navigate(t.dataset.view);
 if(t.dataset.dir!==undefined){dir=t.dataset.dir;fileSearch='';render()}
});
root.addEventListener('input',e=>{const t=e.target as HTMLInputElement;if(t.id==='draft' && reviews[activeReview])reviews[activeReview].draft=t.value;if(t.id==='repo')query=t.value;if(t.id==='question')question=t.value;if(t.id==='filter'){fileSearch=t.value;if(report){const template=document.createElement('template');template.innerHTML=explorer(report);const rows=template.content.querySelector('#fileRows');if(rows)root.querySelector('#fileRows')?.replaceChildren(...Array.from(rows.childNodes))}}});
root.addEventListener('change',e=>{const t=e.target as HTMLSelectElement;if(t.id==='compareBase'||t.id==='compareHead'){resetComparison();if(t.id==='compareBase')compareBase=t.value;else compareHead=t.value;render();root.querySelector<HTMLElement>('#'+t.id)?.focus({preventScroll:true});return}
 if(t.id==='styleChoice')styleIndex=Number(t.value);
 if(t.id==='attachFile' && t.value && t.value!==selected && !attached.includes(t.value) &&
    [...(report?.files||[]),...extras].some(f=>f.path===t.value && reviewable(f)))setContext([...attached,t.value]);
 if(t.id==='history'){activeReview=Number(t.value);answer='';render();root.querySelector<HTMLElement>('#history')?.focus()}
 if(t.id==='days'){days=Number(t.value);render()}if(t.id==='source'){selectSource(t.value);render();root.querySelector<HTMLElement>('#source')?.focus()}});
let sequence=0;
let snapshot:Report|null=null;
let banner='';
function useSnapshot(){
 if(!snapshot || report===snapshot)return;
 resetComparison();compareBase='';compareHead='';report=snapshot;featured=true;
 dir='';fileSearch='';selectSource('');
}

root.addEventListener('paste',event=>{
 const input=event.target as HTMLInputElement;
 if(input.id!=='repo' || busy)return;
 const url=event.clipboardData?.getData('text/plain').trim();
 if(!url)return;
 try{slug(url)}catch{return}
 event.preventDefault();
 input.value=query=url;
 input.form?.requestSubmit();
});
root.addEventListener('submit',async e=>{
 e.preventDefault();const id=(e.target as HTMLFormElement).id;
 if(id==='githubAccess'){
   const value=root.querySelector<HTMLInputElement>('#githubToken')!.value.trim();
   try{
     if(value)sessionStorage.setItem('revlyth.github',value);
     else sessionStorage.removeItem('revlyth.github');
     quota.text='';error='';
   }catch{error='Browser storage unavailable. Token was not saved.'}
   render();return;
 }
 if(id==='findLine' && lines){
   const term=root.querySelector<HTMLInputElement>('#literal')!.value;
   const offset=term===findText?line:0;
   const matches=(value:string)=>value.toLowerCase().includes(term.toLowerCase());
   let index=lines.findIndex((v,i)=>i>=offset && matches(v));
   if(index<0)index=lines.findIndex(matches);
   noMatch=index<0;if(!noMatch)line=index+1;findText=term;render();
   root.querySelector<HTMLElement>('#findLine button')?.focus();return;
 }
 if(id==='analyze' && !busy){
   const seq=++sequence;
   busy=true;error='';banner='';
   if(api){useSnapshot();banner='Starting backend (~30–60s) — browse the saved snapshot meanwhile'}
   render();
   try{
     const next=await loadRepo(query.trim(),api);
     if(seq!==sequence)return;
     resetComparison();compareBase='';compareHead='';report=next;featured=false;showSearch=false;dir='';fileSearch='';selectSource('');
     busy=false;banner='';query=next.url;navigate('overview');
   }catch(err){
     busy=false;banner='';
     const status=(err as {status?:number}).status;
     if(snapshot && (status===403||status===429||err instanceof TypeError||(err as Error).name==='TimeoutError'||(api && status && status>=500))){
       useSnapshot();banner=(status===403||status===429?'GitHub access limited.':'Service unavailable.')+' Showing saved react/react snapshot.';
     }else error=(err as Error).message+(report?' The previous report is still displayed.':'');
     render();
     if(view==='overview')root.querySelector<HTMLElement>('.notice[role="alert"]')?.scrollIntoView({block:'center'});
   }
 }
 if(id==='explain' && report && selected && !aiBusy){
   const prompt=question.trim();
   const style=attached.length && styleIndex===2
     ? 'Trace execution in order, naming the functions and citing the relevant excerpts.'
     : responseStyles[styleIndex][1];
   const message=style?prompt+'\n\n'+style:prompt;
   if(prompt.length<3 || message.length>1200){
     answer=`<p role="alert" class="notice">Enter between 3 and ${1200-(message.length-prompt.length)} characters for this style.</p>`;
     render();return;
   }
   const method=(e.submitter as HTMLButtonElement|null)?.value;
   const localOnly=method==='source', useDevice=method==='device';
   const context=[...attached],suffix=JSON.stringify([context,message]);
   const key=(useDevice?'device:':'hosted:')+suffix;
   const chosenStyle=responseStyles[styleIndex][0];
   const cached=localOnly?-1:reviews.findIndex(review=>review.requestKey===key);
   if(cached>=0){
     activeReview=cached;answer='<p role="status">Reopened your saved answer for this question and style.</p>';
     render();return;
   }
   const token=++aiToken, current=report, path=selected;
   aiBusy=true;answer='';render();
   try{
     let result,reason='',onDevice=false;
     let trace:ReturnType<typeof traceEvidence>|undefined;
     if(context.length){
       answer='<p role="status">Reading the selected files at the pinned commit…</p>';render();
       const snapshot={...current,files:[...current.files,...extras]};
       const docs=await Promise.all([path,...context].map(async name=>({
         path:name,lines:(name===path?lines:null)||pinned.get(name)||await readIndexedFile(snapshot,name)
       })));
       if(token!==aiToken)return;
       for(const doc of docs){
         if(pinned.size>=8)pinned.delete(pinned.keys().next().value!);
         pinned.set(doc.path,doc.lines);
       }
       trace=traceEvidence(docs,prompt.split('Follow-up: ').at(-1)!);
       answer=`<p role="status">Comparing ${trace.sources.length} excerpts from ${docs.length} ${plural(docs.length,'file')}…</p>`;render();
     }
     if(explainApi && !localOnly && !useDevice){
       if(api && explainApi===api){
         answer='<p class="notice" role="status">Starting backend (~30\u201360s) \u2014 browse the saved snapshot meanwhile</p>';
         render();
       }
       try{
         const cloudEndpoint='https://revlyth-ai.dattachaudhurydeep17.workers.dev';

        if(explainApi===cloudEndpoint){
          let evidence:SourceRef[];

          if(trace){
            evidence=trace.sources;
          }else{
            const data=lines||await readIndexedFile(current,path);

            if(token!==aiToken)return;

            lines=data;

            const review=sourceReview(
              path,data,prompt,chosenStyle
            );

            evidence=/\b(?:lines?\s*|L)\d+/i.test(prompt)
              ?review.sources
              :deviceEvidence(data,review.sources);
          }

          const cloudError=(status:number,errBody:{error?:string;code?:string}|null)=>{
            const code=errBody?.code;
            const msg=
              status===429||code==='RATE_LIMITED'?'AI request limit reached. Please wait a moment and try again.':
              status===400||status===413?'The selected source excerpts could not be processed by AI.':
              code==='CITATION_VALIDATION_FAILED'?'AI could not verify citations against the selected source.':
              code==='PROVIDER_TIMEOUT'?'AI provider timed out.':
              'Cloud AI is temporarily unavailable.';
            return Object.assign(Error(msg),{status,code});
          };

          if(
            !evidence.length ||
            evidence.length>12 ||
            evidence.reduce((n,s)=>n+s.excerpt.length,0)>12000
          ){
            throw cloudError(413,{code:'PAYLOAD_TOO_LARGE'});
          }

          answer='<p role="status">Revlyth AI is analyzing your repository...</p>';
          render();

          // One user action, one deadline and at most one transient retry.
          const signal=AbortSignal.timeout(30000);
          const body=JSON.stringify({question:message,sources:evidence});
          const askCloud=async()=>{
            const response=await fetch(cloudEndpoint+'/explain',{
              method:'POST',headers:{'Content-Type':'application/json'},body,signal
            });
            if(!response.ok){
              const errBody=await response.json().catch(()=>null) as {error?:string;code?:string}|null;
              if(token!==aiToken)return;
              throw Object.assign(cloudError(response.status,errBody),{
                retryAfter:response.headers.has('Retry-After')
              });
            }

            const generated=await response.json();

            if(token!==aiToken)return;

            if(
              typeof generated?.answer!=='string' ||
              !generated.answer.trim() ||
              !Array.isArray(generated.sources) ||
              generated.sources.length!==evidence.length ||
              !generated.sources.every((s:SourceRef,i:number)=>
                s.path===evidence[i].path &&
                s.start===evidence[i].start &&
                s.end===evidence[i].end &&
                s.excerpt===evidence[i].excerpt
              )
            ){
              throw cloudError(502,{code:'CITATION_VALIDATION_FAILED'});
            }

            return generated;
          };
          let generated;
          try{
            generated=await askCloud();
          }catch(err){
            const failure=err as Error & {status?:number;code?:string;retryAfter?:boolean};
            const temporary=[500,502,503,504].includes(failure.status||0) ||
              failure.name==='TypeError' || failure.name==='SyntaxError';
            if(token!==aiToken)return;
            if(!temporary || failure.retryAfter || failure.code==='RATE_LIMITED' ||
              signal.aborted || globalThis.navigator?.onLine===false)throw err;
            answer='<p role="status">Retrying AI once with the same pinned lines.</p>';
            render();
            await new Promise(resolve=>setTimeout(resolve,800));
            if(token!==aiToken)return;
            signal.throwIfAborted();
            generated=await askCloud();
          }
          if(token!==aiToken || !generated)return;
          result={
            answer:generated.answer,
            sources:evidence
          };

        }else{
          result=await request(explainApi+'/explain',{
            method:'POST',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({
              url:current.url,
              revision:current.head,
              path,
              question:message,
              spans:trace?.sources.map(({path,start,end})=>({path,start,end}))
            })
          });
        }
         if(trace && !verifyTrace(result,trace.sources))reason='The hosted answer did not match the selected excerpts.';
       }catch(err){
         const error=err as Error & {status?:number;code?:string};
         if(explainApi!=='https://revlyth-ai.dattachaudhurydeep17.workers.dev' && error.status && error.status!==429 && error.status<500)throw err;
         reason=
           error.name==='TimeoutError'||error.name==='AbortError'?'Revlyth AI timed out after 30 seconds.':
           error.status?error.message:
           'Could not reach the AI service.';
       }
     }else reason=localOnly?'AI skipped.':useDevice?'On-device review requested.':'Cloud AI is unavailable in this preview.';
     if(token!==aiToken)return;
     if(reason && trace){
       result=trace;
       if(!localOnly && (!pages || useDevice) && device==='available'){
         const generated=await deviceReview(message,trace.sources).catch(()=>null);
         if(token!==aiToken)return;
         if(generated && verifyTrace(generated,trace.sources)){result=generated;onDevice=true}
         else reason='The local model could not cite all selected files.';
       }
     }else if(reason){
       answer=`<p role="status">${h(reason)} Checking the pinned source…</p>`;render();
       try{
         const data=lines||await readIndexedFile(current,path);
         if(token!==aiToken)return;
         lines=data;
       }catch{
         if(token!==aiToken)return;
         const hint=/(?:^|\/)\.eslintrc\.js$/.test(path)?' The filename suggests an ESLint configuration.':'';
         answer=`<p class="notice" role="alert">${h(reason)}${hint} Source unavailable. No lines could be verified. Use Read pinned source to retry or <a href="${srcLink(current,path)}" target="_blank" rel="noreferrer">open the file on GitHub</a>.</p>`;
         return;
       }
       result=sourceReview(path,lines,prompt,chosenStyle);
       if(!localOnly && (!pages || useDevice) && device==='available'){
         answer='<p role="status">Reviewing the pinned source on this device…</p>';render();
         const evidence=/\b(?:lines?\s*|L)\d+/i.test(prompt)?result.sources:deviceEvidence(lines,result.sources);
         const generated=await deviceReview(message,evidence).catch(()=>null);
         if(token!==aiToken)return;
         if(generated){result=generated;onDevice=true}
         else reason='On-device AI could not provide a cited answer.';
       }
     }
     const sources:SourceRef[]=result?.sources;
     if(typeof result?.answer!=='string'||!result.answer.trim()||!Array.isArray(sources)||!sources.length||
       !trace && !sources.every(s=>s?.path===path && Number.isSafeInteger(s.start) && Number.isSafeInteger(s.end) &&
         s.start>0 && s.end>=s.start && typeof s.excerpt==='string' && s.excerpt.trim() &&
         (!lines || (s.end<=lines.length && s.excerpt===lines.slice(s.start-1,s.end).join('\n'))))){
       throw Error('This response had no usable citations for the selected file. Try a narrower question.');
     }
     reviews.unshift({prompt,context,original:result.answer,draft:result.answer,sources,
       origin:onDevice?'On-device AI':reason?'Source review · no AI':'AI answer',requestKey:onDevice?"device:"+suffix:reason?undefined:key});
     activeReview=0;
     answer=onDevice?'<p role="status">Generated on this device. Check the cited source below.</p>':reason?`<p class="notice" role="status">${h(reason)} Showing a local source review.</p>`:
       '<p role="status">Answer ready. Review the cited lines below.</p>';
   }catch(err){
     if(token===aiToken)answer=`<p role="alert" class="notice">${h((err as Error).message)}</p>`;
   }finally{
     if(token===aiToken){
       aiBusy=false;render();
       if(view==='spark')root.querySelector<HTMLElement>('.composer [aria-live]')?.scrollIntoView?.({block:'nearest'});
     }
   }
 }
});
readLocation();
render();
deviceStatus().then(state=>{
  device=state;
  const panel=root.querySelector<HTMLElement>('#deviceControl');
  if(panel && !aiBusy)panel.innerHTML=deviceControl();
});
request('./featured.json').then(r=>{snapshot=r;if(!report){report=r;render()}}).catch(()=>{if(sequence===0){error='Enter a repository URL to begin.';render()}});



// Oneko sprite coordinates and behavior adapted from adryd325/oneko.js (MIT).
function installCursorCat(){
  const motion=window.matchMedia?.('(min-width: 901px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  if(!motion)return;
  const cat=document.createElement('div');
  cat.className='cursorCat';
  cat.setAttribute('aria-hidden','true');
  const frames:Record<string,number[][]>={
    idle:[[3,3]],alert:[[7,3]],tired:[[3,2]],sleep:[[2,0],[2,1]],
    scratch:[[5,0],[6,0],[7,0]],wallN:[[0,0],[0,1]],wallS:[[7,1],[6,2]],
    wallE:[[2,2],[2,3]],wallW:[[4,0],[4,1]],
    N:[[1,2],[1,3]],NE:[[0,2],[0,3]],E:[[3,0],[3,1]],SE:[[5,1],[5,2]],
    S:[[6,3],[7,2]],SW:[[5,3],[6,1]],W:[[4,2],[4,3]],NW:[[1,0],[1,1]]
  };
  let x=32,y=innerHeight-40,targetX=32,targetY=innerHeight-40,step=0,idleTicks=0,pose='',poseTick=0;
  let timer:number|undefined;
  function draw(name:string,index=0){
    const tiles=frames[name];
    const [col,row]=tiles[index%tiles.length];
    cat.style.backgroundPosition=`${-32*col}px ${-32*row}px`;
    cat.style.transform=`translate3d(${Math.round(x)-16}px,${Math.round(y)-16}px,0)`;
  }
  function rest(){
    idleTicks++;
    if(!pose && idleTicks>10 && Math.floor(Math.random()*200)===0){
      const choices=['sleep','scratch'];
      if(x<32)choices.push('wallW');
      if(y<32)choices.push('wallN');
      if(x>innerWidth-32)choices.push('wallE');
      if(y>innerHeight-32)choices.push('wallS');
      pose=choices[Math.floor(Math.random()*choices.length)];
      poseTick=0;
    }
    if(!pose){draw('idle');return}
    if(pose==='sleep')draw(poseTick<8?'tired':'sleep',Math.floor(poseTick/4));
    else draw(pose,poseTick);
    if(++poseTick>(pose==='sleep'?193:10))pose='';
  }
  function tick(){
    step++;
    const dx=targetX-x,dy=targetY-y,distance=Math.hypot(dx,dy);
    if(distance<48){rest();return}
    pose='';
    if(idleTicks>1){idleTicks=Math.min(7,idleTicks)-1;draw('alert');return}
    const horizontal=dx/distance,vertical=dy/distance;
    const direction=(vertical<-.5?'N':vertical>.5?'S':'')+(horizontal<-.5?'W':horizontal>.5?'E':'');
    x=Math.max(16,Math.min(innerWidth-16,x+10*horizontal));
    y=Math.max(16,Math.min(innerHeight-16,y+10*vertical));
    draw(direction,step);
  }
  function aim(event:PointerEvent){
    if(event.pointerType==='mouse'){targetX=event.clientX;targetY=event.clientY}
  }
  function sync(){
    window.clearInterval(timer);
    if(motion!.matches && !document.hidden){
      document.body.append(cat);draw('idle');
      document.addEventListener('pointermove',aim,{passive:true});
      timer=window.setInterval(tick,100);
    }else{
      cat.remove();document.removeEventListener('pointermove',aim);
    }
  }
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
}
installCursorCat();
