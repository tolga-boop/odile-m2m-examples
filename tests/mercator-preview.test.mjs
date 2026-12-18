import test from 'node:test';
import assert from 'node:assert/strict';
import { previewMercator } from '../js/mercator-preview.mjs';

const quote=()=>({
  stages:[['fetch'],['audit']],currency:'USD',decimals:6,costMultiplier:'1',
  totalAmount:'0.251',totalAmountUnits:'251000',dynamic:false,quoteToken:'private',
  nodes:[['fetch','0.001','1000'],['audit','0.25','250000']].map(([nodeId,amount,amountUnits])=>
    ({nodeId,amount,amountUnits,currency:'USD',decimals:6,source:'live'}))
});

test('Mercator preview allows only an anonymous quote and never returns payment material',async t=>{
  const f=globalThis.fetch;
  t.after(()=>globalThis.fetch=f);
  let calls=0;
  globalThis.fetch=async (url,params)=>{
    calls++;
    assert.equal(url,'https://mercator.sh/v1/quote');
    assert.equal(params.method,'POST');assert.equal(params.redirect,'error');
    assert.equal(params.credentials,'omit');
    assert.deepEqual(Object.keys(params.headers),['Content-Type']);
    assert.deepEqual(JSON.parse(params.body),{nodes:[
      {dependsOn:[],id:'fetch',serviceId:'x402-api-clawfetch-ai-e3269933',method:'POST',path:'/fetch',input:{url:'https://example.com/'}},
      {dependsOn:['fetch'],id:'audit',serviceId:'x402-api-odilelabs-com-68fad532',method:'POST',path:'/a2a/v1/x402/audit',input:{site:'https://example.com/'}},
    ]});
    return Response.json(quote());
  };
  assert.deepEqual(await previewMercator(),{paid:false,example:'https://example.com/',fetch_usd:'0.001',audit_usd:'0.25',total_usd:'0.251'});
  assert.equal(calls,1);
});

test('Mercator preview never retries an error or accepts an unexpected quote',async t=>{
  const f=globalThis.fetch;
  t.after(()=>globalThis.fetch=f);
  let calls=0;
  for(const change of [
    x=>x.dynamic=true,x=>x.currency='USDC',x=>x.costMultiplier='2',
    x=>x.totalAmount='0.252',x=>x.totalAmountUnits='250000',x=>x.decimals=2,
    x=>x.stages=[['fetch','audit']],x=>x.nodes[0].amount='0.05',
    x=>x.nodes[0].source='catalog',x=>x.nodes[1].amountUnits='300000',
    x=>x.nodes[0].nodeId='audit',x=>x.nodes.pop(),x=>x.nodes[0].currency='EUR',
    x=>x.nodes[1].decimals=8,x=>x.nodes[1].source='catalog',
  ]) {
    const q=quote();change(q);
    globalThis.fetch=async ()=>{calls++;return Response.json(q)};
    const before=calls;
    await assert.rejects(previewMercator(),/Unexpected/);
    assert.equal(calls,before+1);
  }
  for (const response of [new Response('private',{status:402}),new Response('private',{status:429}),new Response('private'),new Response('{',{headers:{'Content-Type':'application/json'}})]){
    const before=calls;
    globalThis.fetch=async ()=>{calls++;return response};
    await assert.rejects(previewMercator(),e=>!e.message.includes('private'));
    assert.equal(calls,before+1);
  }
});
