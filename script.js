(() => {
  'use strict';
  const API='https://vaultex-host.jinays2008.workers.dev';
  const stored='vaultex.host.workspace.v1';
  const $=id=>document.getElementById(id);
  const publish=$('deploy-button'),entry=$('entry-file'),consent=$('public-site');
  const drop=$('drop-zone'),filesInput=$('file-input'),folderInput=$('folder-input');
  const dialog=$('dialog'),keyInput=$('workspace-key'),confirm=$('confirm');
  const urlFor=slug=>'https://'+slug+'.vaultex.me/';
  const subdomain=$('site-url'),rename=$('rename-url');
  let approved='',manual=false,suggestion='',timer,checkId=0;
  const validName=s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)&&!s.startsWith('xn--');
  const validKey=value=>/^vh_[0-9a-f]{64}$/.test(value);
  const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
  let key='',site=null,selected=null,slug='',revision=0,mode='',busy=false,reading=false,loaded=false;
  try{const saved=localStorage.getItem(stored);if(validKey(saved))key=saved}catch{}
  function random(n){
    return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
  }
  function remember(value) {
    try{
      if(value)localStorage.setItem(stored,value);else localStorage.removeItem(stored);
      if((localStorage.getItem(stored)||'')!==value)throw Error();
    }catch{throw new Error('Enable browser storage so you can manage this site after publishing.')}
    key=value;
    navigation();
  }
  function status(id,message,issue=false){
    $(id).textContent=message;
    $(id).classList.toggle('issue',issue);
  }
  function control(text,css,click){
    const b=document.createElement('button');
    b.type='button';b.textContent=text;b.className=css;b.addEventListener('click',click);
    return b;
  }
  function element(tag,css,text){
    const el=document.createElement(tag);
    el.className=css;el.textContent=text;
    return el;
  }
  function openLink(url,css,label){
    const a=element('a',css,label);
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function navigation(){
    const area=$('auth-area');
    area.replaceChildren();
    if(!key) area.append(control('Restore','nav-button',()=>openDialog('restore')));
    area.append(control(key?'Dashboard':'Deploy','nav-cta',()=>go(key?'dashboard':'deploy')));
  }
  async function api(path='',method='GET',body,secret=key){
    const headers={Authorization:'Bearer '+secret};
    if(typeof body==='object'){body=JSON.stringify(body);headers['Content-Type']='application/json'}
    let response;
    try{
      response=await fetch(API+'/api/sites'+path,{method,headers,body,credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(35000)});
    }catch{throw Error('Could not reach Vaultex Host. Check your connection and try again.')}
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data)throw Error(data?.error||'The host is busy. Please try again.');
    return data;
  }
  function go(page){
    if(busy)return;
    if(location.hash==='#'+page)route();
    else location.hash=page;
  }
  async function route(){
    if(busy)return;
    const target=location.hash.slice(1);
    let page=target==='dashboard'&&key?'dashboard':target==='deploy'?'deploy':'landing';
    if(key&&page!=='landing'&&!loaded){
      busy=true;
      show('dashboard');
      $('ticket-grid').replaceChildren();
      status('dashboard-status','Opening your workspace…');
      try{site=(await api()).site;loaded=true}
      catch(e){
        status('dashboard-status',e.message,true);
        $('dashboard-status').append(control('Retry','text-link',route));
        return;
      }finally{busy=false}
      return route();
    }
    if(page==='deploy'&&site)page='dashboard';
    if(page==='dashboard')dashboard();
    if(page==='deploy'){
      lock(false);
      $('success-card').hidden=true;
      if(!slug)address();else checkAddress();
      ready();
    }
    show(page);
    if(['how','pricing'].includes(target))$(target).scrollIntoView();
  }
  function show(name){
    for(const view of ['landing','deploy','dashboard'])$(view+'-view').hidden=view!==name;
    window.scrollTo(0,0);
  }
  function address(){
    suggestion='site-'+random(4);
    subdomain.value=suggestion;
    checkAddress();
  }
  function checkAddress(changing=false){
    const input=changing?rename:subdomain;
    const el=changing?'dialog-status':'url-status';
    const value=input.value.toLowerCase();
    if(input.value!==value)input.value=value;
    clearTimeout(timer);
    const id=++checkId;
    if(changing)confirm.disabled=true;
    else{slug=value;approved='';ready()}
    const report=(message,issue=false)=>{
      status(el,message,issue);
      input.setAttribute('aria-invalid',String(issue));
    };
    if(!validName(value)){
      report(value?'Use letters, numbers and hyphens. Start and end with a letter or number.':'Choose a name for your site.',true);
      return;
    }
    if(changing&&value===site.address){
      report('This is your current address.');
      return;
    }
    const allow=()=>{
      report('Available · '+urlFor(value));
      if(changing)confirm.disabled=false;
      else{approved=value;ready()}
    };
    if(changing&&value===site.slug){allow();return}
    report('Checking availability…');
    timer=setTimeout(async()=>{
      try{
        const r=await fetch(API+'/api/availability?name='+encodeURIComponent(value),{
          credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)
        });
        const data=await r.json();
        if(id!==checkId)return;
        if(!r.ok&&r.status!==409&&r.status!==400)throw Error();
        if(!r.ok||!data.available)report(data.error||'That name is taken. Try another.',true);
        else allow();
      }catch{
        if(id!==checkId)return;
        report('Could not check this name. ',true);
        $(el).append(control('Retry','text-link',()=>checkAddress(changing)));
      }
    },350);
  }
  function ready(){
    const valid=selected&&entry.value&&consent.checked&&slug&&approved===slug;
    publish.disabled=busy||reading||!valid||!!site;
    publish.textContent='Publish site';
    status('deploy-status',reading?'Checking your files…':!selected?'Select your site files to continue.':!entry.value?'Choose an HTML entry file.':!consent.checked?'Confirm that all selected files can be public.':!slug||approved!==slug?'Choose an available subdomain.':'Ready to publish.');
  }
  function lock(state){
    busy=state;
    for(const id of ['choose-files','choose-folder','clear-files','file-input','folder-input','site-name','site-url','refresh-slug','public-site','entry-file'])$(id).disabled=state;
    document.querySelectorAll('nav button').forEach(b=>b.disabled=state);
    drop.setAttribute('aria-disabled',String(state));
    publish.disabled=state;
  }
  function clear(){
    revision++;reading=false;selected=null;consent.checked=false;
    filesInput.value='';folderInput.value='';
    $('file-count').textContent='No files selected';
    $('file-list').replaceChildren(element('li','file-empty','Your selected files will appear here.'));
    $('file-warning').hidden=true;$('clear-files').hidden=true;
    entry.replaceChildren(new Option('Auto-detect index.html',''));
    ready();
  }
  async function choose(source){
    if(busy||site)return;
    clear();const id=revision;
    reading=true;ready();
    try{
      const found=await SiteFiles.prepare(await source);
      if(id!==revision)return;
      selected=found;
      const {files,pages,size}=found;
      $('file-count').textContent=files.length+' file'+(files.length===1?'':'s')+' · '+bytes(size);
      $('clear-files').hidden=false;
      const list=$('file-list');list.replaceChildren();
      for(const f of files){
        const li=element('li','file-item','');
        const filename=element('span','file-name',f.path);filename.title=f.path;
        li.append(filename,element('span','file-size',bytes(f.body.size)));list.append(li);
      }
      entry.replaceChildren(new Option('Choose a page',''),...pages.map(p=>new Option(p,p)));
      entry.value=found.entry;
    }catch(e){
      if(id!==revision)return;
      $('file-warning').hidden=false;
      status('file-warning',e.message||'Could not read this folder. Try a ZIP.',true);
    }finally{if(id===revision){reading=false;ready()}}
  }
  function dashboard(){
    const grid=$('ticket-grid');grid.replaceChildren();
    status('dashboard-status','');
    $('dashboard-pill').textContent='Free plan · '+(site?'1':'0')+'/1 sites';
    if(!site){
      grid.append(control('+  Deploy a new site','ticket-slot',()=>go('deploy')));
      return;
    }
    const card=element('div','site-card','');
    const header=element('div','site-card-top','');
    header.append(element('div','ticket-label',bytes(site.bytes)),element('span','live-badge',site.live?'Live':'Incomplete'));
    const footer=element('div','site-card-footer','');
    card.append(header,element('h2','ticket-file',site.name));
    if(site.live){
      const url=urlFor(site.address||site.slug);
      card.append(openLink(url,'ticket-url',url));
      footer.append(openLink(url,'site-card-action','Visit site'),control('Copy link','site-card-action',e=>copy(url,e.currentTarget)),control('Change address','site-card-action',()=>openDialog('rename')));
    }else{
      card.append(element('p','ticket-file','This upload stopped before publication. Discard it and try again.'));
    }
    footer.append(control(site.live?'Delete':'Discard','site-card-action',()=>openDialog('delete')));
    card.append(footer);grid.append(card);
  }
  async function copy(text,button){
    try{
      await navigator.clipboard.writeText(text);
      button.textContent='Copied';
      setTimeout(()=>{button.textContent='Copy link'},1600);
    }catch{
      const range=document.createRange();
      range.selectNodeContents(button.closest('section,.site-card').querySelector('a'));
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      button.textContent='Link selected';
    }
  }
  function openDialog(action){
    if(busy||dialog.open)return;
    mode=action;
    const options={
      rename:['Change address',site?.address===site?.slug?'Your original link will keep working. You can have one additional address.':'Your original link at '+(site?.slug||'')+'.vaultex.me will keep working. Your current extra address will be released for others to use.','Save address'],
      restore:['Restore a workspace','Enter the private key you saved when you published your site.','Restore'],
      key:['Your private key','Save this key in a password manager. It gives full control of your site. Only share the public link.','Copy key'],
      forget:['Forget this workspace?','Save your private key first. This clears access on this browser only. Your published site stays online.','Forget'],
      delete:[site?.live?'Delete this site?':'Discard incomplete upload?',(site?.name||'This site')+' and its files will be removed. This cannot be undone.',site?.live?'Delete site':'Discard upload']
    };
    const [title,info,label]=options[action];
    $('dialog-title').textContent=title;$('dialog-info').textContent=info;
    $('rename-field').hidden=action!=='rename';
    confirm.disabled=false;
    $('key-field').hidden=!['restore','key'].includes(action);
    keyInput.type='password';keyInput.readOnly=action==='key';
    keyInput.value=action==='key'?key:'';
    $('cancel').textContent=action==='key'?'Done':'Cancel';
    confirm.textContent=label;confirm.classList.toggle('danger',['delete','forget'].includes(action));
    status('dialog-status','');dialog.showModal();
    if(action==='rename'){
      rename.value=site.address||site.slug;rename.select();checkAddress(true);
    }else if(action==='restore')keyInput.focus();else $('cancel').focus();
  }
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  dialog.addEventListener('close',()=>{
    if(mode==='rename'){++checkId;clearTimeout(timer)}
    keyInput.value='';mode='';
  });
  $('close').onclick=$('cancel').onclick=()=>{if(!busy)dialog.close()};
  $('dialog-form').onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;
    if(confirm.disabled)return;
    if(mode==='key'){
      try{await navigator.clipboard.writeText(key);status('dialog-status','Key copied. Save it somewhere private.')}
      catch{keyInput.type='text';keyInput.select();status('dialog-status','Use your device’s Copy command.')}
      return;
    }
    busy=true;confirm.disabled=true;rename.disabled=true;
    try{
      if(mode==='restore'){
        const value=keyInput.value.trim();
        if(!validKey(value))throw Error('Check your workspace key and try again.');
        status('dialog-status','Checking key…');
        const data=await api('','GET',undefined,value);
        if(!data.site)throw Error('No site found for that key.');
        remember(value);site=data.site;loaded=true;
      }else if(mode==='rename'){
        status('dialog-status','Saving your address…');
        site=(await api('/'+site.slug+'/address','PUT',{address:rename.value})).site;
      }else if(mode==='forget'){
        remember('');site=null;loaded=false;clear();manual=false;slug='';$('site-name').value='';
      }else if(mode==='delete'){
        status('dialog-status','Removing files…');
        await api('/'+site.slug,'DELETE');
        site=null;clear();manual=false;slug='';$('site-name').value='';
      }
      const page=mode==='forget'?'home':'dashboard';
      dialog.close();busy=false;go(page);
    }catch(err){status('dialog-status',err.message,true)}
    finally{busy=false;confirm.disabled=false;rename.disabled=false}
  };
  function encode(blob){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(Error('Could not read a file. Select the folder again.'));
      reader.readAsDataURL(blob);
    });
  }
  publish.onclick=async()=>{
    if(busy||site||!selected||!entry.value||!consent.checked||!slug||slug!==approved)return;
    let reserved=false,finalizing=false;
    const path='/'+slug;
    lock(true);publish.textContent='Publishing…';$('success-card').hidden=true;
    try{
      if(!key)remember('vh_'+random(32));
      lock(true);
      const files=selected.files.map(f=>({path:f.path,size:f.body.size}));
      const blob=new Blob(selected.files.map(f=>f.body));
      const name=$('site-name').value.trim()||slug.slice(0,40);
      status('deploy-status','Reserving your address…');
      const {partSize}=await api('','POST',{name,entry:entry.value,files,slug});
      reserved=true;
      if(!Number.isInteger(partSize)||partSize<=0)throw Error('Invalid upload size.');
      for(let start=0;start<blob.size;start+=partSize){
        const data=await encode(blob.slice(start,start+partSize));
        await api(path+'/'+start/partSize,'PUT',data);
        status('deploy-status','Uploaded '+Math.round(Math.min(start+partSize,blob.size)/blob.size*100)+'%');
      }
      finalizing=true;status('deploy-status','Checking your published link…');
      site=(await api(path+'/publish','POST')).site;
      if(!site?.live)throw Error('Publication is not confirmed. Check your dashboard.');
      loaded=true;
      const url=urlFor(site.address||site.slug);
      const sample=site.entry.includes('/')?url+site.entry.split('/').map(encodeURIComponent).join('/'):url;
      const response=await fetch(sample,{method:'HEAD',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!response.ok||!/^text\/html/.test(response.headers.get('content-type')||''))throw Error('Site saved. The public link could not be verified. Check your dashboard.');
      status('url-status','Published · '+url);
      $('success-url').textContent=url;$('success-url').href=url;
      $('success-card').hidden=false;
      $('success-card').scrollIntoView({behavior:'smooth',block:'nearest'});
      publish.textContent='Published';
      status('deploy-status','Published and verified.');
    }catch(err){
      loaded=false;
      let message=site?'Site saved. Open the dashboard to check the public link.':err.message;
      if(reserved&&!finalizing){
        try{await api(path,'DELETE');loaded=true}
        catch{message+=' Check the dashboard for an incomplete upload.'}
      }
      status('deploy-status',message,true);
      publish.textContent='Try again';
      if(!loaded&&key)$('deploy-status').append(' ',control('Check dashboard','text-link',()=>go('dashboard')));
    }finally{
      lock(false);
      if(site){
        publish.disabled=true;
        for(const id of ['choose-files','choose-folder','clear-files','site-name','site-url','refresh-slug','public-site','entry-file'])$(id).disabled=true;
      }
      if(location.hash!=='#deploy')route();
    }
  };
  document.querySelectorAll('[data-go-home]').forEach(b=>b.onclick=()=>go('home'));
  document.querySelectorAll('[data-deploy-trigger]').forEach(b=>b.onclick=()=>go('deploy'));
  document.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>openDialog('key'));
  $('forget').onclick=()=>openDialog('forget');
  $('go-dashboard-from-success').onclick=()=>go('dashboard');
  $('copy-url').onclick=e=>copy($('success-url').href,e.currentTarget);
  $('refresh-slug').onclick=()=>{manual=true;address()};
  subdomain.oninput=()=>{manual=true;checkAddress()};
  subdomain.onfocus=()=>{if(subdomain.value===suggestion)subdomain.select()};
  rename.oninput=()=>checkAddress(true);
  $('site-name').oninput=e=>{
    if(manual)return;
    const label=e.target.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    subdomain.value=label||suggestion;
    checkAddress();
  };
  $('choose-files').onclick=()=>filesInput.click();
  $('choose-folder').onclick=()=>folderInput.click();
  for(const input of [filesInput,folderInput])input.onchange=()=>{if(input.files.length)choose(SiteFiles.picked(input.files))};
  drop.onclick=e=>{if(!e.target.closest('button')&&!busy&&!site)filesInput.click()};
  drop.onkeydown=e=>{if(e.target===drop&&['Enter',' '].includes(e.key)){e.preventDefault();drop.click()}};
  for(const event of ['dragover','dragenter','dragleave','drop']){
    drop.addEventListener(event,e=>{
      e.preventDefault();drop.classList.toggle('drag-over',['dragover','dragenter'].includes(event));
      if(event==='drop'&&!busy&&!site)choose(SiteFiles.dropped(e.dataTransfer));
    });
  }
  $('clear-files').onclick=clear;entry.onchange=ready;consent.onchange=ready;
  window.addEventListener('hashchange',route);
  window.addEventListener('storage',e=>{if(e.key===stored&&!busy)location.reload()});
  navigation();clear();route();
})();
