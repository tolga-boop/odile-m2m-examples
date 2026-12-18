// Run with Node 26 or Bun 1.4.5 after npm ci --prefix js. All four days are local fixtures.
// No key, live calls, purchases, enrollment or timers. The real buyer SDK signs with a stub.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { x402Client } from '@x402/core/client';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { fetchUrlTool } from '@clawfetch/langchain';
import { approveAudit, runAudit } from '../skills/odile-m2m/scripts/daily-audit.mjs';
import { websiteAuditResult } from './daily-langchain.mjs';

const dir=realpathSync(mkdtempSync(join(tmpdir(),'odile-preview-')));
const file=join(dir,'job.sqlite');
const site='https://plumbing.example.com/', payer='0x'+'1'.repeat(40);
const resource={url:'https://api.odilelabs.com/a2a/v1/x402/audit'};
const network='eip155:8453';
const price={scheme:'exact',network,asset:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  payTo:'0x7EDDA47eBbA72189D0c26B75728DAECb72cD10fF',amount:'250000',maxAmountRequired:'250000',
  extra:{name:'USD Coin',version:'2'},maxTimeoutSeconds:300};
const clock=Date.now, original=globalThis.fetch;
let previous, day=0, signed=0, quotes=0, responses=0;
const client=new x402Client().register(network,new ExactEvmScheme({
  address:payer, signTypedData:async data=>{
    assert.equal(data.message.to.toLowerCase(),price.payTo.toLowerCase());
    assert.equal(data.message.value,250000n);
    assert.ok(++signed<=2);
    return '0x'+'0'.repeat(130);
  }
}));
const fetchPage=fetchUrlTool({client:{fetch:async url=>({
  url,title:'Example Plumbing',status:200,text:day<2?'Book a visit online':'Call the office'
})}});
function reply(id,value,extra={}) {
  const result={content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value,...extra};
  return Response.json({jsonrpc:'2.0',id,result});
}

try {
  Date.now=()=>Date.parse('2026-11-01T13:00:00Z')+day*86400000;
  globalThis.fetch=async(target,init)=>{
    assert.equal(target,'https://odilelabs.com/mcp/direct');
    assert.equal(init.redirect,'error');
    const {id,method,params}=JSON.parse(init.body);
    assert.equal(method,'tools/call');
    assert.equal(params.name,'audit_website');
    assert.deepEqual(params.arguments,{site,action:'buy_0_25_usdc'});
    if(!params._meta) {
      quotes++;
      return reply(id,{x402Version:2,resource,accepts:[price]},{isError:true});
    }
    const proof=params._meta['x402/payment'];
    assert.equal(proof.payload.signature,'0x'+'0'.repeat(130));
    assert.equal(params._meta['odilelabs.com/previous'],previous?.ref);
    const checked_at=new Date(Date.now()).toISOString();
    const transaction='0x'+String(++responses).padStart(64,'0');
    const ref='v1.'+'a'.repeat(16)+'.'+String(responses).padStart(32,'b');
    const data={site,checked_at,ai_booking:day<2?'online_booking':'phone_only',mobile_speed:null,
      basics:{https:true,title:true,meta_description:true,structured_data:true,llms_txt:false,tel_link:true},
      settlement:{network,transaction}};
    if(previous) data.comparison={previous_checked_at:previous.checked_at,review:true,
      changes:{ai_booking:{before:'online_booking',after:'phone_only'}}};
    previous={checked_at,ref};
    return reply(id,data,{_meta:{
      'x402/payment-response':{success:true,network,amount:price.amount,transaction,payer},
      'odilelabs.com/websiteComparison':{previous:ref}
    }});
  };

  // Owner-controlled setup. Never expose the plan, wallet or job runner to the model.
  approveAudit({file,site,payer,firstDay:'2026-11-01',days:7,capCents:50,mode:'changed',wallet:'odile-mcp'});
  const history=[];
  for(day=0;day<4;day++) {
    const page=await fetchPage.invoke({url:site});
    const result=await runAudit({file,client,page});
    const tool=websiteAuditResult(result);
    for(let n=0;n<2;n++) {
      const safe=await tool.invoke({});
      assert.doesNotMatch(safe,/v1[.]|paymentPayload|0x0000{80}|signature|Book a visit/);
      assert.deepEqual(JSON.parse(safe),result);
    }
    if(day===2) assert.ok(result.review && result.changes.ai_booking.after==='phone_only');
    history.push(result.status);
  }
  assert.deepEqual(history,['baseline','unchanged','changed','budget_exhausted']);
  assert.deepEqual([quotes,signed,responses],[2,2,2]);
  console.log({offline:true,history,simulatedAudits:responses,actualPayments:0});
} finally {
  Date.now=clock;
  globalThis.fetch=original;
  rmSync(dir,{recursive:true,force:true});
}
