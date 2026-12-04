type DocumentLines={path:string;lines:string[]};
type Excerpt={path:string;start:number;end:number;excerpt:string};
type Connection={path:string;line:number;specifier:string};

// Only resolve unambiguous, indexed relative paths. Package aliases need build settings.
export function importLinks(file:DocumentLines,paths:Set<string>){
  const links:Connection[]=[];
  const python=file.path.endsWith('.py');
  if(!python && !/\.[jt]sx?$/.test(file.path))return links;
  let comment=false;
  for(const [index,raw] of file.lines.entries()){
    let line=raw.trim();
    if(comment){
      const end=line.indexOf('*/');
      if(end<0)continue;
      comment=false;line=line.slice(end+2).trim();
    }
    if(line.startsWith('/*')){comment=!line.includes('*/');continue}
    if(/^(?:\/\/|#|\*|["'`])/.test(line))continue;
    const parts=file.path.split('/').slice(0,-1);
    const py=python && /^from\s+(\.+)([\w.]+)\s+import\s/.exec(line);
    const js=!python && /(?:\bfrom\s*|\brequire\s*\(\s*|^import\s*)['"](\.{1,2}\/[^'"]+)['"]/.exec(line.split('//')[0]);
    if(!py && !js)continue;
    const specifier=py?py[1]+py[2]:(js as RegExpExecArray)[1];
    const relative=py?'../'.repeat(py[1].length-1)+py[2].replaceAll('.','/'):specifier;
    let valid=true;
    for(const step of relative.split('/')){
      if(step==='..'){if(!parts.pop()){valid=false;break}}
      else if(step!=='.' && step)parts.push(step);
    }
    if(!valid)continue;
    const base=parts.join('/');
    const suffixes=python?['.py','/__init__.py']:['.js','.jsx','.ts','.tsx','.json','/index.js','/index.jsx','/index.ts','/index.tsx'];
    const candidates=paths.has(base)?[base]:suffixes.map(s=>base+s).filter(p=>paths.has(p));
    if(candidates.length!==1 || candidates[0]===file.path || links.some(l=>l.path===candidates[0]))continue;
    links.push({path:candidates[0],line:index+1,specifier});
    if(links.length===12)break;
  }
  return links;
}

const skipWords=new Set('const let var import export from default function def class async return true false require module exports this that file files these those how what where when which does with are the and for can show explain trace through between code line lines test tests'.split(' '));
function identifiers(text:string){
  return [...new Set(text.match(/[a-zA-Z_$][\w$]{2,}/g)?.filter(word=>!skipWords.has(word.toLowerCase()))||[])];
}

export function traceEvidence(docs:DocumentLines[],question:string){
  if(docs.length<2 || docs.length>3 || new Set(docs.map(d=>d.path)).size!==docs.length)
    throw Error('Choose two or three distinct files.');
  const paths=new Set(docs.map(d=>d.path));
  const terms=new Set(identifiers(question).map(s=>s.toLowerCase()));
  const range=/\b(?:lines?\s*|L)(\d+)(?:\s*(?:[-\u2013\u2014]|\bto\b)\s*L?(\d+))?\b/i.exec(question.split('Selected source excerpt:')[0]);
  const names=docs.map(d=>new Set(identifiers(d.lines.join('\n'))));
  const refs:Excerpt[]=[],observations:string[]=[];
  for(const [i,doc] of docs.entries()){
    const {path,lines}=doc;
    const imports=importLinks(doc,paths);
    const ranked=lines.flatMap((line,index)=>{
      const text=line.trim();
      if(!text || text.length>1800 || /^(\/\/|# |\/\*|\*)/.test(text))return [];
      const words=identifiers(text);
      const link=imports.find(l=>l.line===index+1);
      const matches=words.filter(word=>terms.has(word.toLowerCase()));
      const shared=words.filter(word=>names.some((set,n)=>i!==n && set.has(word)));
      const definition=/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:def|function|class|const|let|func|fn|interface|type)\s+|^module\.exports/.test(text);
      const score=(link?55:0)+Math.min(3,matches.length)*16+Math.min(3,shared.length)*5+(definition?8:0);
      return [{index,score,link,word:matches[0]||shared[0]}];
    }).sort((a,b)=>b.score-a.score||a.index-b.index);
    const local:Excerpt[]=[];
    if(i===0 && range){
      const start=Number(range[1]),end=Number(range[2]||range[1]);
      if(start<1||end<start||end>lines.length||end-start>=100)throw Error('Select up to 100 consecutive lines in the primary file.');
      const excerpt=lines.slice(start-1,end).join('\n');
      if(!excerpt.trim()||excerpt.length>6000)throw Error('Select a shorter range containing code.');
      local.push({path,start,end,excerpt});
    }
    for(const hit of ranked){
      if(local.length>=2 || (local.length && hit.score<5))break;
      const n=hit.index+1;
      if(local.some(s=>s.start<=n && n<=s.end))continue;
      let start=Math.max(1,n-3),end=Math.min(lines.length,n+9);
      for(const prev of local){
        if(n>prev.end)start=Math.max(start,prev.end+1);
        if(n<prev.start)end=Math.min(end,prev.start-1);
      }
      while(end>n && !lines[end-1].trim())end--;
      while(start<n && !lines[start-1].trim())start++;
      const cap=range?1100:1800;
      while(lines.slice(start-1,end).join('\n').length>cap && (start<n||end>n)){
        if(end-n>n-start)end--;else start++;
      }
      const excerpt=lines.slice(start-1,end).join('\n');
      if(excerpt.length<=cap)local.push({path,start,end,excerpt});
    }
    if(!local.length)throw Error('No readable excerpt in '+path+'. Choose another file.');
    for(const source of local){
      const hit=ranked.find(h=>h.index>=source.start-1 && h.index<source.end);
      const label=hit?.link?`references ${hit.link.specifier}, matching ${hit.link.path}`:
        hit?.word?`contains “${hit.word}”`:'selected source';
      refs.push(source);
      observations.push(`[${refs.length}] ${path} · ${label}`);
    }
  }
  const bridges:string[]=[];
  for(const doc of docs){
    for(const link of importLinks(doc,paths)){
      const origin=refs.findIndex(r=>r.path===doc.path && link.line>=r.start && link.line<=r.end);
      if(origin<0)continue;
      const source=refs[origin].excerpt;
      const used=new Set(identifiers(source));
      const matches=new Set<string>();
      for(const [index,target] of refs.entries()){
        if(target.path!==link.path)continue;
        for(const match of target.excerpt.matchAll(/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:const|let|function|def|class|interface|type)\s+([\w$]+)/gm)){
          const name=match[1];
          if(matches.size>=3 || !used.has(name) || matches.has(name))continue;
          matches.add(name);
          bridges.push(`${name} appears alongside the import in ${doc.path} [${origin+1}] and is declared in ${target.path} [${index+1}].`);
        }
      }
    }
  }
  if(bridges.length)observations.unshift(...bridges.slice(0,3));
  return {sources:refs,answer:observations.join('\n\n')+'\n\nThese are text matches. Check the excerpts before inferring runtime behavior.'};
}

export function verifyTrace(result:{answer:string;sources:Excerpt[]},expected:Excerpt[]){
  if(typeof result?.answer!=='string'||!Array.isArray(result.sources)||result.sources.length!==expected.length)return false;
  const cited=new Set<string>();
  for(const [i,e] of expected.entries()){
    const r=result.sources[i];
    if(!r || r.path!==e.path || r.start!==e.start || r.end!==e.end || r.excerpt!==e.excerpt)return false;
  }
  for(const paragraph of result.answer.trim().split(/\n\s*\n/)){
    const refs=[...paragraph.matchAll(/\[(\d+)\]/g)];
    if(!refs.length || !paragraph.replace(/\[\d+\]/g,'').trim())return false;
    for(const ref of refs){
      const source=expected[Number(ref[1])-1];
      if(!source)return false;
      cited.add(source.path);
    }
  }
  return expected.every(s=>cited.has(s.path));
}
