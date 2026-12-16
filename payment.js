// Only public merchant details belong here. Leave blank to hide support.
const supportSettings = {
  payee: '',
  upiId: '',
  qrImage: '',
  paymentPage: ''
};

function setupSupport(settings){
  const $=id=>document.getElementById(id);
  const payee=settings.payee.trim(),upi=settings.upiId.trim();
  if(!payee || payee.length>100)return;
  const hasId=/^[a-zA-Z0-9._-]{2,200}@[a-zA-Z0-9.-]{2,64}$/.test(upi);
  const hasQr=/^[a-z0-9_-]+\.(png|webp|jpe?g)$/i.test(settings.qrImage);
  let page;
  try{
    const url=new URL(settings.paymentPage);
    if(url.protocol==='https:'&&!url.username&&!url.password)page=url.href;
  }catch{}
  if(!hasId&&!hasQr&&!page)return;
  $('support-name').textContent=payee;
  $('support-name').hidden=false;
  if(hasId){
    $('support-id').querySelector('span').textContent=upi;
    $('support-id').hidden=false;
    $('copy-upi').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(upi);
        $('support-status').textContent='UPI ID copied. Choose the amount in your app.';
      }catch{$('support-status').textContent='Select the UPI ID above and copy it.'}
    };
  }
  if(hasId||page){
    const link=$('support-link');
    if(page){
      link.href=page;
      link.target='_blank';
    }else{
      link.href='upi://pay?pa='+encodeURIComponent(upi)+'&pn='+encodeURIComponent(payee)+'&cu=INR&tn=Support%20Vaultex';
      link.textContent='Open UPI app';
    }
    link.hidden=false;
  }
  if(hasQr){
    const qr=$('support-qr');
    qr.onload=()=>{qr.hidden=false;$('support').hidden=false};
    qr.onerror=()=>{qr.hidden=true;$('support').hidden=!(hasId||page)};
    qr.src=settings.qrImage;
  }
  $('support').hidden=!(hasId||page);
}

setupSupport(supportSettings);
