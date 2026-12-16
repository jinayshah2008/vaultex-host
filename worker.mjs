// Vaultex Host. Bind a dedicated Cloudflare D1 database as DB.
// Only hashed workspace keys are stored. Site content is never executed by this Worker.
const DASHBOARD = 'https://host.vaultex.me';
const DOMAIN = '.vaultex.me';
// Include all individually routed hostnames before provisioning new DNS records.
const reserved = new Set((
  'ascii collage dhriti diva host ily3000 ily inventory jiyando mystery nd '+
  'www www2 app apps api admin dashboard accounts account auth docs dev beta test staging status '+
  'blog cdn files assets static images img media upload uploads storage download downloads '+
  'mail webmail smtp imap pop pop3 mx mailer autodiscover autoconfig ftp sftp ssh vpn dns ns ns1 ns2 '+
  'login signup signin register security abuse secure pay payments checkout billing support help contact '+
  'vaultex vaultex-host vaultex-router portfolio router root localhost ssl shop store gateway proxy cloud'
).split(' '));
function validName(s){
  return typeof s==='string' && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s) && !s.startsWith('xn--');
}
function checkName(s){
  requireThat(validName(s),'Use 1–63 letters, digits or internal hyphens.');
  requireThat(!reserved.has(s),'This subdomain is reserved. Try another.',409);
}
const LIMIT = 5 * 1024 * 1024;
const PART = 192 * 1024; // divisible by 3 so encoded chunks can be sliced independently
const TYPES = {
  html:'text/html; charset=utf-8', htm:'text/html; charset=utf-8', css:'text/css; charset=utf-8',
  js:'text/javascript; charset=utf-8', mjs:'text/javascript; charset=utf-8',
  json:'application/json', map:'application/json', txt:'text/plain; charset=utf-8', xml:'application/xml',
  webmanifest:'application/manifest+json', svg:'image/svg+xml', png:'image/png', jpg:'image/jpeg',
  jpeg:'image/jpeg', gif:'image/gif', webp:'image/webp', avif:'image/avif', ico:'image/x-icon',
  woff:'font/woff', woff2:'font/woff2', ttf:'font/ttf', otf:'font/otf', pdf:'application/pdf',
  mp3:'audio/mpeg', wav:'audio/wav', ogg:'audio/ogg', mp4:'video/mp4', webm:'video/webm', wasm:'application/wasm'
};
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS sites (slug TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE, name TEXT NOT NULL, entry TEXT NOT NULL, files TEXT NOT NULL, bytes INTEGER NOT NULL, created INTEGER NOT NULL, live INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS parts (slug TEXT NOT NULL REFERENCES sites(slug) ON DELETE CASCADE, n INTEGER NOT NULL, encoded TEXT NOT NULL, PRIMARY KEY(slug,n))',
  'CREATE TABLE IF NOT EXISTS aliases (address TEXT PRIMARY KEY, site TEXT NOT NULL UNIQUE REFERENCES sites(slug) ON DELETE CASCADE)',
  'CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, day INTEGER NOT NULL, count INTEGER NOT NULL)'
];
let ready;
async function init(db) {
  if (!ready) ready = db.batch(SCHEMA.map(q=>db.prepare(q))).catch(e=>{ready=null;throw e});
  await ready;
}
class Problem extends Error {
  constructor(status,message){super(message);this.status=status}
}
function requireThat(ok,message,status=400){if(!ok)throw new Problem(status,message)}
async function hash(text){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
const sitePath = slug => '/s/'+slug+'/';
const ext = path => path.split('.').pop().toLowerCase();
function validPath(p){
  return typeof p==='string' && p.length>0 && p.length<=320 &&
    !/[\\?#\u0000-\u001f\u007f]/.test(p) && p.split('/').every(s=>s && !s.startsWith('.') && s.trim()===s && !/^(node_modules|__MACOSX)$/i.test(s)) &&
    Object.hasOwn(TYPES,ext(p)) && /\.[a-z0-9]+$/i.test(p);
}
function prepareManifest(input){
  const {name,entry,files,slug}=input||{};
  checkName(slug);
  requireThat(typeof name==='string' && name.trim() && name.length<=40,'Enter a site name of up to 40 characters.');
  requireThat(Array.isArray(files) && files.length && files.length<=200,'Select between 1 and 200 files.');
  let bytes=0;
  const seen=new Set();
  const manifest=files.map(f=>{
    requireThat(validPath(f?.path) && Number.isSafeInteger(f.size) && f.size>=0,'Invalid file name, type or size.');
    requireThat(!seen.has(f.path.toLowerCase()),'Two files share a path.');
    seen.add(f.path.toLowerCase());
    const result={path:f.path,start:bytes,size:f.size};
    bytes+=f.size;
    requireThat(bytes<=LIMIT,'Site exceeds the 5 MB limit.',413);
    return result;
  });
  requireThat(manifest.some(f=>f.path===entry && f.size>0 && /\.html?$/i.test(f.path)),'Select a nonempty HTML entry file.');
  return {name:name.trim(),entry,slug,bytes,manifest};
}
const cors={
  'Access-Control-Allow-Origin':DASHBOARD,'Access-Control-Allow-Headers':'Authorization, Content-Type',
  'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Access-Control-Max-Age':'600',
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"
};
const json=(data,status=200)=>Response.json(data,{status,headers:cors});
const safeColumns='slug,name,entry,bytes,created,live,coalesce((SELECT address FROM aliases WHERE site=sites.slug),slug) AS address';
const taken='This subdomain is taken. Try another.';
async function api(req,url,db){
  const {method,headers}=req;
  const origin=headers.get('Origin');
  requireThat(!origin || origin===DASHBOARD,'This request must come from Vaultex Host.',403);
  if(method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(url.pathname==='/api/health' && method==='GET'){
    await init(db);
    return json({ok:true,version:2});
  }
  if(url.pathname==='/api/availability' && method==='GET'){
    const address=url.searchParams.get('name');
    checkName(address);
    await init(db);
    const found=await db.prepare('SELECT 1 FROM sites WHERE slug=? AND (live=1 OR created>=?) UNION ALL SELECT 1 FROM aliases WHERE address=? LIMIT 1').bind(address,Date.now()-3600000,address).first();
    return json({available:!found});
  }
  const auth=headers.get('Authorization')||'';
  requireThat(/^Bearer vh_[0-9a-f]{64}$/.test(auth),'Enter the private key for your workspace.',401);
  const owner=await hash(auth.slice(7));
  await init(db);
  const sql=(q,...args)=>db.prepare(q).bind(...args);
  if(url.pathname==='/api/sites'){
    if(method==='GET'){
      const site=await sql('SELECT '+safeColumns+' FROM sites WHERE owner=?',owner).first();
      return json({site:site||null});
    }
    requireThat(method==='POST','Unsupported action.',405);
    const len=Number(headers.get('content-length'));
    requireThat(len>0 && len<=128*1024,'Invalid file list size.',413);
    let input;
    try{input=await req.json()}catch{throw new Problem(400,'Invalid file list.')}
    const {name,entry,slug,bytes,manifest}=prepareManifest(input);
    const now=Date.now(),day=Math.floor(now/86400000);
    const id=await hash(day+':'+(headers.get('CF-Connecting-IP')||'local'));
    await db.batch([
      sql('DELETE FROM sites WHERE live=0 AND created<?',now-3600000),
      sql('DELETE FROM limits WHERE day<?',day-1),
      sql('INSERT INTO limits(id,day,count) VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET count=min(count+1,21)',id,day)
    ]);
    requireThat((await sql('SELECT count FROM limits WHERE id=?',id).first()).count<=20,'Daily upload limit reached. Try again tomorrow.',429);
    // Reserve the site and the workspace before accepting any data.
    try{
      const r=await sql('INSERT INTO sites(slug,owner,name,entry,files,bytes,created) SELECT ?,?,?,?,?,?,? WHERE (SELECT coalesce(sum(bytes),0) FROM sites)+?<=? AND (SELECT count(*) FROM sites)<2000 AND NOT EXISTS(SELECT 1 FROM aliases WHERE address=?)',
        slug,owner,name,entry,JSON.stringify(manifest),bytes,now,bytes,300*1024*1024,slug).run();
      if(!r.meta.changes && await sql('SELECT 1 FROM aliases WHERE address=?',slug).first())throw new Problem(409,taken);
      requireThat(r.meta.changes===1,'Hosting storage is full. Try again later.',507);
    }catch(e){
      if(/UNIQUE constraint/i.test(e.message))throw new Problem(409,/sites\.slug/i.test(e.message)?taken:'This workspace already has a site. Check your dashboard.');
      throw e;
    }
    return json({slug,partSize:PART},201);
  }
  const route=url.pathname.match(/^\/api\/sites\/([a-z0-9-]{1,63})(?:\/(publish|address|[0-9]{1,2}))?$/);
  requireThat(route,'Unknown route.',404);
  const [,slug,action]=route;
  const site=await sql('SELECT '+safeColumns+' FROM sites WHERE slug=? AND owner=?',slug,owner).first();
  requireThat(site,'Site not found in this workspace.',404);
  if(action==='address'){
    requireThat(method==='PUT' && site.live,'Publish your site first.',409);
    const len=Number(headers.get('content-length'));
    requireThat(len>0 && len<=512,'Invalid address.');
    const address=(await req.json().catch(()=>null))?.address;
    checkName(address);
    // The original link remains valid. Only the workspace owner can replace its one alias.
    if(address===slug){
      await sql('DELETE FROM aliases WHERE site=? AND EXISTS(SELECT 1 FROM sites WHERE slug=? AND owner=?)',slug,slug,owner).run();
    }else{
      try{
        const r=await sql('INSERT INTO aliases(address,site) SELECT ?,slug FROM sites WHERE slug=? AND owner=? AND live=1 AND NOT EXISTS(SELECT 1 FROM sites WHERE slug=?) ON CONFLICT(site) DO UPDATE SET address=excluded.address',address,slug,owner,address).run();
        requireThat(r.meta.changes===1,taken,409);
      }catch(e){
        if(/UNIQUE constraint/i.test(e.message))throw new Problem(409,taken);
        throw e;
      }
    }
    return json({site:{...site,address}});
  }
  if(method==='DELETE' && !action){
    const result=await sql('DELETE FROM sites WHERE slug=? AND owner=?',slug,owner).run();
    requireThat(result.meta.changes>=1,'Site was not removed.',409);
    return json({deleted:true});
  }
  if(action==='publish' && method==='POST'){
    const expected=Math.ceil(site.bytes/PART);
    const result=await sql('UPDATE sites SET live=1 WHERE slug=? AND owner=? AND (SELECT count(*) FROM parts WHERE slug=?)=?',slug,owner,slug,expected).run();
    requireThat(result.meta.changes===1,'Finish uploading all files before publishing.',409);
    return json({site:{...site,live:1}});
  }
  requireThat(!site.live && method==='PUT' && action!==undefined,'This upload is closed.',409);
  const n=Number(action),size=Math.min(PART,site.bytes-n*PART);
  const length=4*Math.ceil(size/3);
  requireThat(size>0 && Number(headers.get('content-length'))===length,'Wrong part size.');
  const encoded=await req.text();
  const padding=(3-size%3)%3;
  requireThat(encoded.length===length && !/[^A-Za-z0-9+/]/.test(encoded.slice(0,length-padding)) && encoded.endsWith('='.repeat(padding)),'Invalid upload data.');
  const r=await sql('INSERT OR IGNORE INTO parts(slug,n,encoded) SELECT slug,?,? FROM sites WHERE slug=? AND owner=? AND live=0',n,encoded,slug,owner).run();
  if(!r.meta.changes){
    const match=await sql('SELECT 1 FROM parts WHERE slug=? AND n=? AND encoded=?',slug,n,encoded).first();
    requireThat(match,'Could not save this part.',409);
  }
  return json({ok:true});
}

const assetHeaders={
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Access-Control-Allow-Origin':'*','X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"sandbox allow-scripts; worker-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'",
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()'
};
function missing(status=404){
  return new Response(status===404?'Site or file not found.':'Site temporarily unavailable.',{status,headers:{...assetHeaders,'Content-Type':'text/plain; charset=utf-8'}});
}
async function serve(req,url,db,custom){
  const route=custom?[null,url.hostname.slice(0,-DOMAIN.length),url.pathname]:url.pathname.match(/^\/s\/([a-z0-9-]{1,63})(\/.*)?$/);
  if(!route || !['GET','HEAD'].includes(req.method) || req.headers.has('Service-Worker'))return missing();
  const [,slug,tail]=route;
  if(custom && (!validName(slug) || reserved.has(slug)))return missing();
  await init(db);
  const site=await db.prepare('SELECT slug,entry,files FROM sites WHERE slug=coalesce((SELECT site FROM aliases WHERE address=?),?) AND live=1').bind(slug,slug).first();
  if(!site)return missing();
  let path;
  try{path=decodeURIComponent((tail||'').slice(1))}catch{return missing()}
  const files=JSON.parse(site.files);
  let target=path||site.entry;
  if(target.endsWith('/'))target+='index.html';
  if(!tail || (!path && site.entry.includes('/')) || (path && !path.endsWith('/') && files.some(f=>f.path===path+'/index.html'))){
    const dest=!tail?'':!path?site.entry:path+'/';
    return Response.redirect(url.origin+(custom?'/':sitePath(slug))+dest.split('/').map(encodeURIComponent).join('/')+url.search,302);
  }
  const f=files.find(x=>x.path===target);
  if(!f)return missing();
  const headers={...assetHeaders,'Content-Type':TYPES[ext(f.path)],'Content-Length':String(f.size)};
  if(req.method==='HEAD' || !f.size)return new Response(null,{headers});
  // Read only the relevant base64 groups, even for a tiny file in a large site.
  const from=Math.floor(f.start/PART),to=Math.floor((f.start+f.size-1)/PART);
  const first=Math.floor(f.start%PART/3)*4;
  const last=Math.ceil(((f.start+f.size-1)%PART+1)/3)*4;
  const {results}=await db.prepare('SELECT n, substr(encoded, (CASE WHEN n=? THEN ? ELSE 0 END)+1, (CASE WHEN n=? THEN ? ELSE length(encoded) END)-(CASE WHEN n=? THEN ? ELSE 0 END)) AS data FROM parts WHERE slug=? AND n BETWEEN ? AND ? ORDER BY n')
    .bind(from,first,to,last,from,first,site.slug,from,to).all();
  if(results.length!==to-from+1)return missing(503);
  const body=new Uint8Array(f.size);
  let offset=0;
  for(const row of results){
    const bytes=Reflect.get(Uint8Array,'fromBase64')?.(row.data) ?? decode(row.data);
    const start=row.n===from?f.start%3:0;
    const piece=bytes.subarray(start,start+f.size-offset);
    body.set(piece,offset);
    offset+=piece.length;
  }
  return offset===f.size?new Response(body,{headers}):missing(503);
}
function decode(data){
  const str=atob(data),bytes=new Uint8Array(str.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=str.charCodeAt(i);
  return bytes;
}
export default {
  async fetch(req,env){
    const url=new URL(req.url),custom=url.hostname.endsWith(DOMAIN);
    const isApi=!custom && url.pathname.startsWith('/api/');
    try{
      if(isApi)return await api(req,url,env.DB);
      if(!custom && url.pathname==='/')return Response.redirect(DASHBOARD+'/',302);
      return await serve(req,url,env.DB,custom);
    }catch(e){
      if(!isApi)return missing(503);
      return e instanceof Problem?json({error:e.message},e.status):json({error:'Storage is temporarily unavailable. Please try again.'},503);
    }
  }
};
