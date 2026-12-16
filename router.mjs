// Vaultex wildcard router. Bind HOST to the production vaultex-host Worker.
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(!/^[a-z0-9-]{1,63}\.vaultex\.me$/.test(url.hostname) ||
       !['GET','HEAD'].includes(request.method) || request.headers.has('Service-Worker')){
      return new Response('Site or file not found.',{status:404,headers:{'Cache-Control':'no-store'}});
    }
    if(url.protocol==='http:'){
      url.protocol='https:';
      url.port='';
      return Response.redirect(url.href,308);
    }
    // Do not forward caller cookies, credentials or headers to the site service.
    try{
      return await env.HOST.fetch(new Request(url.href,{method:request.method,redirect:'manual'}));
    }catch{
      return new Response('Site temporarily unavailable.',{status:503,headers:{'Cache-Control':'no-store'}});
    }
  }
};
