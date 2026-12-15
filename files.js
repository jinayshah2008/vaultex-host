// Convert browser file lists, dropped directories and ZIPs to one checked site.
const SiteFiles = (() => {
  const max = 5 * 1024 * 1024;
  const types = /\.(?:html?|css|m?js|json|map|txt|xml|webmanifest|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|pdf|mp3|wav|ogg|mp4|webm|wasm)$/i;
  const ignored = /(^|\/)(?:__MACOSX|\.DS_Store|Thumbs\.db|\.git|node_modules)(\/|$)/i;
  function validate(path) {
    if (path.length>320 || /[\\?#\u0000-\u001f\u007f]/.test(path) ||
      path.split('/').some(s=>!s || s.startsWith('.') || s.trim()!==s)) {
      throw new Error('Remove hidden files or rename this path before publishing: '+path);
    }
    if (!types.test(path)) throw new Error('Unsupported file: '+path+'. Choose the folder containing the finished static site.');
  }
  const picked = files => Array.from(files,f=>({path:f.webkitRelativePath||f.name, body:f}));
  async function dropped(transfer) {
    const entries=Array.from(transfer.items||[]).filter(i=>i.kind==='file').map(i=>i.webkitGetAsEntry?.());
    const fallback=picked(transfer.files);
    if (!entries.length || entries.some(e=>!e))return fallback;
    const files=[];
    async function walk(item,dir) {
      const path=dir+item.name;
      if (ignored.test(path))return;
      if(item.isFile) {
        const body=await new Promise((resolve,reject)=>item.file(resolve,reject));
        files.push({path,body});
        if(files.length>200)throw new Error('Choose a folder with at most 200 files.');
      } else if(item.isDirectory){
        const reader=item.createReader();
        for(;;){
          const children=await new Promise((resolve,reject)=>reader.readEntries(resolve,reject));
          if(!children.length)break;
          for(const child of children)await walk(child,path+'/');
        }
      }
    }
    for(const entry of entries)await walk(entry,'');
    return files;
  }
  function unpack(entry,remaining){
    return new Promise((resolve,reject)=>{
      let size=0;
      const chunks=[];
      const stream=entry.internalStream('uint8array');
      stream.on('data',part=>{
        size+=part.length;
        if(size>remaining){stream.pause();reject(new Error('The expanded ZIP exceeds 5 MB.'));return}
        chunks.push(part);
      });
      stream.on('error',()=>reject(new Error('The ZIP is damaged. Try the extracted folder.')));
      stream.on('end',()=>resolve(new Blob(chunks)));
      stream.resume();
    });
  }
  async function prepare(input){
    let files=input.filter(f=>!ignored.test(f.path));
    if(files.some(f=>/\.zip$/i.test(f.path))){
      if(files.length!==1)throw new Error('Choose a single ZIP or the extracted files.');
      if(!window.JSZip)throw new Error('ZIP support failed to load. Choose the extracted folder.');
      if(files[0].body.size>max+262144)throw new Error('Choose a smaller ZIP. The expanded limit is 5 MB.');
      let zip;
      try{zip=await window.JSZip.loadAsync(files[0].body)}
      catch{throw new Error('Cannot open this ZIP. Choose an unencrypted ZIP or a folder.')}
      files=[];
      let remaining=max;
      for(const item of Object.values(zip.files)){
        if(item.dir||ignored.test(item.name))continue;
        if(item.unsafeOriginalName && item.unsafeOriginalName!==item.name)throw new Error('Unsafe ZIP path. Repack the folder using relative paths.');
        validate(item.name);
        if(files.length>=200)throw new Error('A site can contain at most 200 files.');
        const body=await unpack(item,remaining);
        remaining-=body.size;
        files.push({path:item.name,body});
      }
    }
    if(!files.length)throw new Error('No site files found. Choose HTML, a folder or a ZIP.');
    if(files.length>200)throw new Error('A site can contain at most 200 files.');
    const seen=new Set();
    let size=0;
    for(const file of files){
      validate(file.path);
      if(seen.has(file.path.toLowerCase()))throw new Error('Duplicate file name. Choose the folder to preserve its structure.');
      seen.add(file.path.toLowerCase());
      size+=file.body.size;
      if(size>max)throw new Error('The site exceeds 5 MB. Remove large files and try again.');
    }
    const root=files[0].path.split('/')[0]+'/';
    if(files.every(f=>f.path.startsWith(root)))files=files.map(f=>({...f,path:f.path.slice(root.length)}));
    const pages=files.filter(f=>/\.html?$/i.test(f.path)&&f.body.size>0).map(f=>f.path).sort();
    if(!pages.length)throw new Error('Add a nonempty HTML file to publish this site.');
    const entry=pages.find(p=>/^index\.html?$/i.test(p)) || (pages.length===1?pages[0]:'');
    return {files,pages,entry,size};
  }
  return {picked,dropped,prepare};
})();
