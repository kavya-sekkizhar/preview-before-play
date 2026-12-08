import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker,{videoID,evaluate,durationSeconds} from './worker.mjs';
const v='testVideo01';
test('accepts valid YouTube watch, Shorts and share URLs only',()=>{
 for(const u of ['https://www.youtube.com/watch?v='+v,'https://www.youtube.com/shorts/'+v,'https://youtu.be/'+v])assert.equal(videoID(u),v);
 for(const u of ['https://youtube.com.evil.test/watch?v='+v,'https://www.youtube.com@evil.test/watch?v='+v,'javascript:alert(1)','http://youtu.be/'+v])assert.equal(videoID(u),null);
});
test('missing media fails closed, repeat swears counted by occurrence, Skip takes precedence',()=>{
 const rules=[{id:'swearing',name:'Strong swears',action:'Preview'},{id:'affairs',name:'Infidelity',action:'Skip'}];
 const f=(rule,start)=>({rule,start,end:start+1,evidence:'evidence',reason:'reason'});
 const s=(flags,complete=true)=>evaluate({summary:'review',complete,flags},rules).outcome;
 assert.equal(s([f('swearing',3),f('swearing',3.2)]),'Approved');
 assert.equal(s([f('swearing',3),f('swearing',9)]),'Queued for Preview');
 assert.equal(s([],false),'Queued for Preview');
 assert.equal(evaluate({summary:'review',complete:true,flags:[f('affairs',12)]},[{id:'affairs',name:'Infidelity',action:'Approve'}]).outcome,'Approved');
 assert.equal(s([f('affairs',12)],false),'Rejected');
});
test('private setup, decision history, and duration preflight before any media scan',async t=>{
 let suppliedDuration='PT30M';let modelCalls=0;
 t.mock.method(globalThis,'fetch',async req=>{
  const u=new URL(req);
  if(u.hostname==='generativelanguage.googleapis.com'){modelCalls++;return Response.json({output_text:JSON.stringify({title:'Test video',summary:'No issues',complete:true,flags:[]})});}
  if(u.pathname.endsWith('/videos'))return Response.json({items:u.searchParams.get('id').split(',').map(id=>({id,contentDetails:{duration:suppliedDuration},status:{privacyStatus:'public'},snippet:{title:'YouTube title',channelTitle:'Uploader',liveBroadcastContent:'none'}}))});
  throw Error('Unexpected mock request: '+u);
 });
 const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0000_watchlist.sql','utf8'));
 const env={YOUTUBE_API_KEY:'mock-for-duration',DB:{prepare(sql){const p=db.prepare(sql);return {bind(...args){return {first:async()=>p.get(...args),run:async()=>({meta:p.run(...args)})}}}}}};
 const site='https://site.example';
 const call=async(path,body,user='a',origin=site)=>{
  const headers=user?{'oai-authenticated-user-id':user}:{};
  if(body){headers.origin=origin;headers['content-type']='application/json';}
  const r=await worker.fetch(new Request(site+'/api/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),env);
  return [r.status,await r.json()];
 };
 const rules=[{id:'affairs',name:'Infidelity',description:'Shown, mentioned or clearly implied.',action:'Skip'}];
 assert.equal((await call('state',null,''))[0],401);
 assert.equal((await call('rubric',{rules},'a','https://wrong.example'))[0],403);
 assert.equal((await call('rubric',{rules}))[1].version,1);
 const [,pref]=await call('state');
 assert.equal(pref.versions.length,1);
 const url='https://youtu.be/'+v;
 assert.equal((await call('scan',{url}))[0],409);
 assert.equal((await call('manual',{url,summary:'Manual notes'}))[0],404);
 const a={scanId:'legacy-scan',date:'2026-12-07T10:00:00Z',version:1,outcome:'Queued for Preview',complete:false,flags:[],summary:'Prior manual notes',manual:true};
 const old=JSON.parse(db.prepare('SELECT state FROM household WHERE owner=?').get('a').state);
 old.videos[v]={id:v,assessments:[a],decisions:{}};
 db.prepare('UPDATE household SET state=? WHERE owner=?').run(JSON.stringify(old),'a');
 assert.equal((await call('video-details',{id:v},'b'))[0],404);
 const [metadataStatus,details]=await call('video-details',{id:v});
 assert.equal(metadataStatus,200);assert.deepEqual(details,{title:'YouTube title',channel:'Uploader'});
 assert.equal(modelCalls,0);
 assert.equal(a.version,1);
 assert.equal(a.outcome,'Queued for Preview');
 assert.equal((await call('decision',{id:v,scanId:a.scanId,outcome:'Rejected',reason:'Not suitable'}))[0],200);
 const [,v2]=await call('rubric',{rules:[{...rules[0],action:'Approve'},{id:'horror',name:'Horror',action:'Preview'},{id:'violence',name:'Graphic violence',action:'Skip'}]});
 assert.equal(v2.version,2);assert.deepEqual(v2.rules.map(r=>r.action),['Approve','Preview','Skip']);
 const [,s]=await call('state');assert.equal(s.videos[v].assessments[0].version,1);
 assert.equal(s.videos[v].decisions[a.scanId].outcome,'Rejected');
 assert.equal((await call('decision',{id:v,scanId:a.scanId,outcome:'Approved'}))[0],200);
 const [,updated]=await call('state');
 const decision=updated.videos[v].decisions[a.scanId];
 assert.equal(decision.outcome,'Approved');
 assert.equal(decision.prior[0].outcome,'Rejected');
 assert.equal(decision.prior[0].reason,'Not suitable');
 assert.equal(updated.videos[v].assessments[0].outcome,'Queued for Preview');
 assert.equal((await call('state',null,'b'))[1].versions.length,0);
 env.GEMINI_API_KEY='mock';env.LIVE_SCANS='true';
 suppliedDuration='PT30M1S';
 const [tooLongStatus,tooLong]=await call('scan',{url});
 assert.equal(tooLongStatus,422);
 assert.match(tooLong.error,/longer than 30 minutes/);
 assert.equal((await call('manual',{url,summary:'A test'}))[0],404);
 assert.equal(modelCalls,0);
 assert.equal((await call('state'))[1].videos[v].assessments.length,1);
 suppliedDuration='P0D';
 assert.equal((await call('scan',{url}))[0],422);
 assert.equal(modelCalls,0);
 suppliedDuration='PT30M';
 const [ok,result]=await call('scan',{url});
 assert.equal(ok,200);assert.equal(result.duration,undefined);assert.equal(modelCalls,1);
 assert.deepEqual(result.youtube,{title:'YouTube title',channel:'Uploader'});
 assert.equal((await call('scan',{url}))[1].scanId,result.scanId);
 assert.equal(modelCalls,1);
 for(const removed of ['daily','discovery-preferences'])assert.equal((await call(removed,{}))[0],404);
 assert.deepEqual(Object.keys((await call('state'))[1]).sort(),['connection','versions','videos']);
 assert.equal(modelCalls,1);
 const [demoAllowed,demoResult]=await call('demo-length',{sample:'atLimit'});
 assert.equal(demoAllowed,200);assert.equal(demoResult.duration,1800);
 const [demoBlocked,demoError]=await call('demo-length',{sample:'overLimit'});
 assert.equal(demoBlocked,422);assert.equal(demoError.error,tooLong.error);
 assert.equal(modelCalls,1);
 const [,saved]=await call('state');
 assert.equal(JSON.stringify(saved).includes('mock-for-duration'),false);
 assert.deepEqual(saved.videos[v].youtube,result.youtube);
 assert.doesNotMatch(db.prepare('SELECT state FROM household WHERE owner=?').get('a').state,/YouTube title|Uploader/);

});
test('editor merges prior choices without altering prior rubric versions',()=>{
 const html=readFileSync('app.html','utf8');
 const defs=html.match(/const defaults=\[([\s\S]*?)\];/)[0];
 const fn=html.match(/function defaultRules\(\)\{([\s\S]*?)\n\}/)[0];
 const rules=[{id:'sex',action:'Preview'},{id:'affairs',action:'Skip'},{id:'custom-example',action:'Approve'}];
 const build=new Function('rules',defs+';const current=()=>({rules});'+fn+';return defaultRules();');
 const out=build(rules);
 assert.equal(out.filter(x=>x.id==='sexual-mature').length,1);
 assert.equal(out.find(x=>x.id==='sexual-mature').action,'Skip');
 assert.equal(out.some(x=>['sex','affairs'].includes(x.id)),false);
 assert.equal(out.some(x=>x.id==='custom-example'),true);
 assert.equal(rules.length,3);
 assert.equal(build([{id:'affairs',action:'Preview'}]).find(x=>x.id==='sexual-mature').action,'Preview');
 assert.equal(build([...rules,{id:'sexual-mature',action:'Approve'}]).find(x=>x.id==='sexual-mature').action,'Approve');
});
test('queue count represents undecided latest reviews, not how often they were viewed',()=>{
 const html=readFileSync('app.html','utf8');
 const functions=['latest','verdict','queueCount'].map(n=>html.match(new RegExp('function '+n+'\\([^\\n]*'))[0]).join('\n');
 const count=new Function('videos',"const QUEUE='Queued for Preview';"+functions+'\nreturn queueCount(videos);');
 const a={scanId:'a',outcome:'Queued for Preview'},b={scanId:'b',outcome:'Approved'},c={scanId:'c',outcome:'Queued for Preview'};
 const videos={a:{assessments:[a],decisions:{}},b:{assessments:[a,b],decisions:{}},c:{assessments:[c],decisions:{}}};
 assert.equal(count(videos),2);
 assert.equal(count(videos),2);
 videos.c.decisions.c={outcome:'Rejected'};
 assert.equal(count(videos),1);
 videos.a.decisions.a={outcome:'Approved'};
 assert.equal(count(videos),0);
});
test('navigation and help describe only user-submitted videos',()=>{
 const html=readFileSync('app.html','utf8');
 assert.match(html,/videoViews=\['Approved',QUEUE,'Rejected'\], rubricViews=\[VIEW,EDIT,HISTORY\]/);
 assert.match(html,/navGroup\(REVIEWED,videoViews,'reviewed-menu',queueCount\(data.videos\)\)/);
 assert.match(html,/else if\(tab===VIEW\)root.append\(rubricView\(\)\)/);
 assert.match(html,/one public YouTube video or Shorts link at a time/);
 assert.match(html,/Nothing is scanned automatically/);
 assert.doesNotMatch(html,/Reviewed Channels|Channel interests|Daily schedule|Try demo|Exit demo/);
 const js=html.split('<script>').at(-1).split('</script>')[0];
 assert.doesNotThrow(()=>new Function(js));
});
test('parses boundary durations without rounding fractional seconds down',()=>{
 assert.equal(durationSeconds('PT30M'),1800);
 assert.equal(durationSeconds('PT30M0.5S'),1800.5);
 assert.equal(durationSeconds('P1D'),86400);
 assert.equal(durationSeconds('PT0S'),null);
 assert.equal(durationSeconds(undefined),null);
});

test('view rubric maps stored decisions to labeled color badges without changing the editor',()=>{
 const html=readFileSync('app.html','utf8');
 const fn=html.slice(html.indexOf('function rubricDecision('),html.indexOf('function rubricView('));
 const decision=new Function("const QUEUE='Queued for Preview';const tag=(...x)=>x;"+fn+"return rubricDecision;")();
 assert.deepEqual(decision('Approve'),['Approved','Accept']);
 assert.deepEqual(decision('Skip'),['Rejected','Reject']);
 assert.deepEqual(decision('Preview'),['Queued for Preview','Queue for Preview']);
 assert.match(html,/rubric-view-row.+rubricDecision\(r.action\)/);
});

test('scan status updates below the input and metadata follows each saved verdict',async()=>{
 const {runInNewContext}=await import('node:vm');
 const script=readFileSync('app.html','utf8').split('<script>')[1].split('</script>')[0];
 for(const outcome of ['Approved','Queued for Preview','Rejected','Error']){
  let active,tick,cleared=false,clock=0;
  class ViewNode{
   constructor(tag,value=''){Object.assign(this,{tag,value,children:[],attrs:{},dataset:{}});}
   get textContent(){return this.tag==='#text'?this.value:this.children.map(c=>c.textContent).join('');}
   append(...nodes){this.children.push(...nodes.filter(Boolean));}
   replaceChildren(...nodes){this.children=nodes;}
   setAttribute(k,v){this.attrs[k]=v;}
   removeAttribute(k){delete this.attrs[k];}
   focus(){active=this;}
   find(f){if(f(this))return this;for(const c of this.children){const r=c.find(f);if(r)return r;}}
   querySelector(q){return this.find(n=>q.startsWith('#')?('#'+n.attrs.id===q):n.tag===q);}
  }
  const nodes=Object.fromEntries(['#root','#msg','#how-trigger','#decision','#cancel','#decisionForm'].map(id=>[id,new ViewNode('div')]));
  const document={querySelector:q=>nodes[q]??nodes['#root'].querySelector(q),createElement:t=>new ViewNode(t),createTextNode:s=>new ViewNode('#text',s),addEventListener(){}};
  const state={versions:[{version:1,rules:[]}],connection:{video:true,metadata:true},videos:{}};
  let finish;
  runInNewContext(script,{document,Date:class extends Date{static now(){return clock;}},setInterval(fn){tick=fn;return 1;},clearInterval(id){assert.equal(id,1);cleared=true;},location:{search:''},URLSearchParams,Node:ViewNode,fetch:async path=>{
   if(path==='/api/state')return Response.json(state);
   assert.equal(path,'/api/scan');
   return new Promise(resolve=>{finish=()=>{
    if(outcome==='Error')return resolve(Response.json({error:'Video is longer than 30 minutes.'},{status:422}));
    const a={scanId:'test',date:'2026-12-07T20:00:00Z',outcome,version:1,summary:'Test summary',complete:true,flags:[]};
    state.videos[v]={id:v,title:'YouTube video',assessments:[a],decisions:{}};
    resolve(Response.json({...a,id:v,youtube:{title:'Test video',channel:'Test channel'}}));
   };});
  }});
  await new Promise(setImmediate);
  const root=nodes['#root'];
  assert.match(root.textContent,/Paste a YouTube video link in the box below/);
  assert.doesNotMatch(root.textContent,/Record a manual review/);
  const form=root.querySelector('form');
  form.querySelector('input').value='https://youtu.be/'+v;
  form.onsubmit({preventDefault(){}});
  const feedback=root.querySelector('#scan-feedback');
  assert.match(feedback.textContent,/Analysis in progress/);
  assert.ok(!feedback.querySelector('progress'));
  clock=18000;tick();
  assert.match(feedback.textContent,/Still analyzing.*0:18 elapsed/);
  clock=47000;tick();
  assert.match(feedback.textContent,/Still waiting.*0:47 elapsed/);
  const scanCard=root.children.find(x=>x.querySelector('#scan-feedback'));
  assert.ok(scanCard.children.findIndex(x=>x.tag==='form')<scanCard.children.indexOf(feedback));
  assert.equal(nodes['#msg'].textContent,'');
  assert.equal(root.querySelector('form').querySelector('button').attrs.disabled,'');
  finish();
  await new Promise(setImmediate);
  assert.ok(cleared);
  assert.ok(!root.querySelector('#scan-status-text'));
  if(outcome==='Error'){
   assert.match(root.querySelector('#scan-feedback').textContent,/longer than 30 minutes/);
   assert.equal(root.querySelector('#latest-scan-result'),undefined);
   continue;
  }
  const result=root.querySelector('#latest-scan-result');
  assert.equal(active,result);
  assert.ok(result.textContent.includes('Analyzed Videos → '+outcome));
  assert.match(result.textContent,/Test video.*Test channel · Rubric v1 · Analyzed Dec 7, 2026/);
  const open=result.find(n=>n.tag==='button'&&n.textContent==='View '+outcome);
  assert.ok(open);
  open.onclick();
  assert.equal(root.querySelector('h2').textContent,outcome);
  assert.match(root.textContent,/Test video.*Test channel · Rubric v1 · Analyzed Dec 7, 2026/);
 }
});
