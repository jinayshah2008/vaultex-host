import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../payment.js',import.meta.url),'utf8');
function render(config){
  const els={};
  const document={getElementById(id){
    return els[id]??={hidden:true,querySelector(){return this}};
  }};
  const blank={payee:'Sample & Co',upiId:'',qrImage:'',paymentPage:''};
  runInNewContext(source.replace('setupSupport(supportSettings);','setupSupport(config);'),{URL,document,config:{...blank,...config}});
  return els;
}
for(const bad of [{},{payee:'',upiId:'merchant@example'},{paymentPage:'javascript:void(0)'},{paymentPage:'http://example.org'},{qrImage:'https://example.org/pay.png'},{upiId:'invalid'}]){
  assert.notEqual(render(bad).support?.hidden,false);
}
const upi=render({upiId:'merchant@example'});
assert.equal(upi.support.hidden,false);
assert.equal(upi['support-link'].href,'upi://pay?pa=merchant%40example&pn=Sample%20%26%20Co&cu=INR&tn=Support%20Vaultex');
assert.equal(upi['support-id'].textContent,'merchant@example');
const qr=render({qrImage:'merchant.png'});
assert.equal(qr.support.hidden,true);
qr['support-qr'].onload();
assert.equal(qr.support.hidden,false);
qr['support-qr'].onerror();
assert.equal(qr.support.hidden,true);
const page=render({paymentPage:'https://example.org/support'});
assert.equal(page['support-link'].href,'https://example.org/support');
assert.equal(page.support.hidden,false);
console.log('PASS optional support stays hidden without a destination. Checked UPI intent, local QR and HTTPS links offline.');
