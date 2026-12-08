// Normalize only facts supplied by GitHub or the captured Git comparison.
const order = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
export function summarize(data) {
  const raw = Array.isArray(data.files) ? data.files : [];
  const files = raw.filter(f => f && typeof f.filename === 'string' && f.filename).map(f => ({
    path:f.filename, old:typeof f.previous_filename === 'string' ? f.previous_filename : '',
    status:typeof f.status === 'string' ? f.status : 'unknown', add:count(f.additions), del:count(f.deletions)
  }));
  const groups = new Map();
  for(const f of files){
    const slash=f.path.indexOf('/'), group=slash<0?'Repository root':f.path.slice(0,slash+1);
    groups.set(group,(groups.get(group)||0)+1);
  }
  const areas=[...groups].sort((a,b)=>b[1]-a[1]||order(a[0],b[0]));
  // Prefer hand-authored code over generated assets, documentation and tests.
  const rank=f=>f.status==='removed'?3:/^(src|api|app)\//.test(f.path)?0:/^(tests?|scripts)\//.test(f.path)?1:2;
  const first=[...files].sort((a,b)=>rank(a)-rank(b)||order(a.path,b.path))[0];
  return {files,areas,first, partial:data.partial===true || !Array.isArray(data.files) || files.length!==raw.length || raw.length>=300 || (!files.length && data.status!=='identical' && data.status!=='behind'),
    add:files.reduce((n,f)=>n+(f.add??0),0),del:files.reduce((n,f)=>n+(f.del??0),0),
    missing:files.some(f=>f.add===null||f.del===null)};
}
export function sortFiles(files,by,filter){
  const q=filter.toLowerCase();
  return files.filter(f=>[f.path,f.old,f.status].some(v=>v.toLowerCase().includes(q))).sort((a,b)=>{
    if(by==='add'||by==='del') return (b[by]??-1)-(a[by]??-1)||order(a.path,b.path);
    return order(a[by],b[by])||order(a.path,b.path);
  });
}
export function repoName(value){
  const m=/^(?:https:\/\/github\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+?)\/?$/i.exec(value.trim());
  if(!m || /^\.{1,2}$/.test(m[2]))throw Error('Enter a GitHub repository as owner/name or its public HTTPS URL.');
  return m[1]+'/'+m[2].replace(/\.git$/i,'');
}
export async function liveComparison(repo,base,head,signal){
  const root='https://api.github.com/repos/'+repoName(repo);
  async function get(path,label){
    const r=await fetch(root+path,{signal,credentials:'omit',headers:{Accept:'application/vnd.github+json'}});
    if(!r.ok){
      const body=await r.json().catch(()=>({}));
      if(r.status===429 || r.status===403 && (r.headers.get('X-RateLimit-Remaining')==='0'||/rate limit/i.test(body.message)||r.headers.has('Retry-After'))) throw Error('GitHub rate limit reached. Wait before retrying or explicitly choose the bundled snapshot.');
      if(r.status===404||r.status===422)throw Error(label+' unavailable. Check the public repository name and revision spelling.');
      throw Error('GitHub could not return '+label+' (HTTP '+r.status+').');
    }
    return r.json();
  }
  async function resolve(ref,label){
    if(!ref.trim())throw Error('Enter both revisions.');
    const v=await get('/commits/'+encodeURIComponent(ref.trim())+'?per_page=1',label);
    if(!/^[a-f0-9]{40}$/i.test(v.sha))throw Error('GitHub did not return a pinned '+label+'.');
    return v.sha;
  }
  const [a,b]=await Promise.all([resolve(base,'base revision'),resolve(head,'head revision')]);
  const data=await get('/compare/'+a+'...'+b+'?page=1&per_page=1','comparison');
  return {repo:repoName(repo),base:a,head:b,ancestor:/^[a-f0-9]{40}$/i.test(data.merge_base_commit?.sha)?data.merge_base_commit.sha:null, ...{files:data.files,status:data.status,partial:!!data.truncated||!data.status},mode:'Live GitHub comparison'};
}
export function fileURL(d,f){
  if(f.status==='removed'&&!d.ancestor)return compareURL(d);
  return 'https://github.com/'+d.repo+'/blob/'+(f.status==='removed'?d.ancestor:d.head)+'/'+f.path.split('/').map(encodeURIComponent).join('/');
}
export const compareURL=d=>'https://github.com/'+d.repo+'/compare/'+d.base+'...'+d.head;
