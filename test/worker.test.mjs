import router from '../router.mjs';
import worker from '../worker.mjs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';

const site='https://host.vaultex.me';
const api='https://vaultex-host.jinays2008.workers.dev';
export const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
const DB={
 prepare(q){
   const s=db.prepare(q);
   let args=[];
   return {
     bind(...v){args=v;return this},
     first(){return s.get(...args)||null},
     run(){return {meta:s.run(...args)}},
     all(){return {results:s.all(...args)}}
   };
 },
 async batch(statements){
   db.exec('BEGIN');try{const r=statements.map(s=>s.run());db.exec('COMMIT');return r}
   catch(e){db.exec('ROLLBACK');throw e}
 }
};
const key=()=> 'vh_'+randomBytes(32).toString('hex');
const owner=key(),other=key();
let slug='vaultex-check-'+randomBytes(6).toString('hex');
let path='/api/sites/'+slug;

const getResponse=async (p,init={})=>{
 const req=new Request(api+p,{redirect:'manual',...init,signal:AbortSignal.timeout(20000)});
 return worker.fetch(req,{DB});
};
const act=async(method,p,body,status=200,user=owner,origin=site)=>{
 const headers={Authorization:'Bearer '+user,Origin:origin};
 if(body!==undefined){
   if(typeof body!=='string')body=JSON.stringify(body);
   headers['Content-Length']=String(Buffer.byteLength(body));headers['Content-Type']='text/plain';
 }
 const res=await getResponse(p,{method,body,headers});
 const result=await res.text();
 assert.equal(res.status,status,[method,p,res.status,result.slice(0,170)].join(' '));
 assert.equal(res.headers.get('access-control-allow-origin'),site);
 return JSON.parse(result);
};

const visit=(name,p='/',init={})=>router.fetch(new Request('https://'+name+'.vaultex.me'+p,init),{
  HOST:{fetch(req){
    assert.equal(req.headers.has('Cookie'),false);
    assert.equal(req.headers.has('Authorization'),false);
    return worker.fetch(req,{DB});
  }}
});
const free=async s=>{
  const r=await getResponse('/api/availability?name='+encodeURIComponent(s));
  assert.equal(r.status,200);
  return (await r.json()).available;
};
const sample={
  'index.html':'<!doctype html><meta charset="utf-8"><title>Vaultex sample</title><link rel="stylesheet" href="./assets/test.css"><h1>Vaultex sample</h1><p id="result">Waiting</p><script src="./assets/test.js"></script>',
  'assets/test.css':'body{margin:3rem;background:#f4efe6;color:#246351;font:22px sans-serif}',
  'assets/test.js':"document.getElementById('result').textContent='JavaScript loaded';"
};
const publicUrl=()=>'/s/'+slug+'/';
async function run(files,entry='index.html'){
 let data=Buffer.concat(Object.values(files).map(v=>Buffer.from(v)));
 const info={slug,name:'Vaultex sample',files:Object.entries(files).map(([path,v])=>({path,size:Buffer.byteLength(v)})),entry};
 let reserved=false;
 try{
 {
  await act('GET','/api/sites',undefined,401,'invalid');
  await act('GET','/api/sites',undefined,403,owner,'https://example.org');
  await act('POST','/api/sites',{...info,entry:'missing.html'},400);
  await act('POST','/api/sites',{...info,files:[...info.files,{path:'../x.html',size:5}]},400);
  await act('POST','/api/sites',{...info,files:[...info.files,{path:'x.html',size:5242881}]},413);
 }
 assert.equal((await act('GET','/api/sites')).site,null);

 for(const s of ['a.b','bad-','-bad','xn--test','a_b','_','x'.repeat(64),' ','π']){
   await act('POST','/api/sites',{...info,slug:s},400);
 }
 for(const s of 'ascii collage dhriti diva host ily3000 ily inventory jiyando mystery nd www mail admin'.split(' ')){
   await act('POST','/api/sites',{...info,slug:s},409);
 }
 assert.equal(await free(slug),true);
 const {partSize}=await act('POST','/api/sites',info,201);
 reserved=true;
 assert.equal(await free(slug),false);
 assert.equal((await visit(slug)).status,404);
 await act('POST','/api/sites',info,409,other);

 {
  assert.equal((await getResponse(publicUrl())).status,404);
  await act('POST',path+'/publish','',409);
  await act('DELETE',path,undefined,404,other);
  await act('POST','/api/sites',info,409);
 }
 for(let i=0;i*partSize<data.length;i++){
  const body=data.subarray(i*partSize,(i+1)*partSize).toString('base64');
  await act('PUT',path+'/'+i,body);
  if(i===0)await act('PUT',path+'/0',body);
 }
 const {site:published}=await act('POST',path+'/publish','');
 assert.equal(published.live,1);
 assert.deepEqual((await act('GET','/api/sites')).site,published);
 assert.equal((await act('GET','/api/sites',undefined,200,other)).site,null);

 const rename=address=>act('PUT',path+'/address',{address});
 await act('PUT',path+'/address',{address:'demo'},404,other);
 await act('PUT',path+'/address',{address:'host'},409);
 await act('PUT',path+'/address',{address:'invalid.name'},400);
 assert.equal((await visit(slug,'/api/health')).status,404);
 assert.equal((await visit(slug,'/',{headers:{'Service-Worker':'script'}})).status,404);
 assert.equal((await visit(slug,'/',{method:'POST'})).status,404);
 assert.equal((await visit('foo.bar')).status,404);
 assert.equal((await visit(slug,'/'+entry,{method:'HEAD',headers:{Authorization:'omit',Cookie:'omit'}})).status,200);
 const alias='a'.repeat(63);
 await rename('a');assert.equal(await free('a'),false);
 await rename(alias);assert.equal(await free('a'),true);
 assert.equal((await act('GET','/api/sites')).site.address,alias);
 assert.equal(await free(alias),false);
 await act('POST','/api/sites',{...info,slug:alias},409,other);
 const homepage=await visit(alias);
 if(entry.includes('/'))assert.equal(homepage.headers.get('location'),'https://'+alias+'.vaultex.me/'+entry);
 else assert.equal(await homepage.text(),files[entry]);
 for(const [file,value] of Object.entries(files)){
   const r=await getResponse(publicUrl()+file);
   for(const addr of [slug,alias]){
     const res=await visit(addr,'/'+file);
     assert.equal(res.status,200);
     assert.deepEqual(Buffer.from(await res.arrayBuffer()),Buffer.from(value));
   }
   assert.equal(r.status,200);assert.ok(r.headers.get('content-security-policy').includes('sandbox allow-scripts'));
   assert.deepEqual(Buffer.from(await r.arrayBuffer()),Buffer.from(value));

 }
 assert.equal((await getResponse(publicUrl()+'unknown.html')).status,404);
 const root=await getResponse(publicUrl());
 if(entry.includes('/'))assert.equal(root.status,302);
 else assert.equal(await root.text(),files[entry]);
 console.log('PASS upload, publication, reload, all file bytes and MIME checks',data.length);

 }finally{
  if(reserved){
    await act('DELETE',path);
    assert.equal((await visit(slug)).status,404);
    assert.equal(await free(slug),true);
    assert.equal(await free('a'.repeat(63)),true);
    assert.equal(db.prepare('SELECT count(*) AS n FROM aliases').get().n,0);
    assert.equal((await getResponse(publicUrl())).status,404);
    assert.equal((await act('GET','/api/sites')).site,null);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM parts').get().n,0);
    console.log('PASS deletion confirmed, 404 and empty dashboard');
  }
 }
}
{
 console.log(await act('GET','/api/health'));
 await run(sample);
 {
   await run({'nested/main.htm':'<h1>Nested</h1>','nested/large.png':randomBytes(5242880-15),'empty.txt':''},'nested/main.htm');
   await run({'index.html':'OK','large.png':randomBytes(196605),'more.png':randomBytes(262149),'final.png':'ok'});
 }
}
