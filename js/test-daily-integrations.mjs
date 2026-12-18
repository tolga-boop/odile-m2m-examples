// Run with Node 24+ after npm ci. All transports are fixtures, including the wallet.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { x402Client } from '@x402/core/client';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { fetchUrlTool, renderPageTool, enrichCompanyTool } from '@clawfetch/langchain';
import { clawfetchTools } from '@clawfetch/ai-sdk';
import { websiteAuditResult as langchain } from './daily-langchain.mjs';
import { websiteAuditResult as vercel } from './daily-audit.ts';
import { approveAudit, runAudit } from '../skills/odile-m2m/scripts/daily-audit.mjs';

const site = 'https://plumbing.example.com/';
const endpoint = 'https://api.odilelabs.com/a2a/v1/x402/audit';
const network = 'eip155:8453', payer = '0x'+'1'.repeat(40);
const terms = { scheme:'exact', network, asset:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  payTo:'0x7EDDA47eBbA72189D0c26B75728DAECb72cD10fF', amount:'250000',
  maxAmountRequired:'250000', maxTimeoutSeconds:300, extra:{name:'USD Coin',version:'2'} };
const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64');
const first = Date.parse('2026-11-01T12:00:00Z'), original = [Date.now,globalThis.fetch];

for (const integration of ['LangChain','Vercel AI SDK']) for (const source of ['fetch','render','company']) {
  let signs=0, attempts=0, quotes=0, day=0;
  const file = join(realpathSync(mkdtempSync(join(tmpdir(),'odile-'))),'run.sqlite');
  const signer = {address:payer, signTypedData:async v=>{
    assert.equal(v.message.value,250000n);
    signs++;
    return '0x'+'0'.repeat(source==='company'?142:130); // Invalid signature for a local test.
  }};
  const client = new x402Client().register(network,new ExactEvmScheme(signer));
  const domain = new URL(site).hostname;
  const page = url=>({url,title:'Plumbing',text:day<2?'Book now':'Call us'});
  const fetcher = {
    fetch:async url=>({...page(url),status:200}), render:async url=>page(url),
    company:async value=>({domain:value,url:site,phones:day<2?['+12025550101']:[],emails:['private@example.com'],
      fetchedAt:new Date(Date.now()).toISOString(),fetchedPages:[site],pages:{contact:site+'contact'}})
  };
  const options = {toolCallId:'example',messages:[],context:{}};
  const input = source==='company'?{domain}:{url:site};
  const native = {fetch:fetchUrlTool,render:renderPageTool,company:enrichCompanyTool}[source]({client:fetcher});
  const vercelTools = clawfetchTools({client:fetcher});
  const other = {fetch:vercelTools.fetchUrl,render:vercelTools.renderPage,company:vercelTools.enrichCompany}[source];
  const readPage = integration==='LangChain' ? ()=>native.invoke(input) : ()=>other.execute(input,options);
  const read = integration==='LangChain' ? async r=>JSON.parse(await langchain(r).invoke({}))
    : r=>vercel(r).execute({},options);
  try {
    Date.now = ()=>first+day*86400000;
    globalThis.fetch = async (url,init)=>{
      assert.equal(url,endpoint);
      if (!init.headers['PAYMENT-SIGNATURE']) {
        quotes++;
        const q={x402Version:2,resource:{url},accepts:[terms]};
        return Response.json(q,{status:402,headers:{'payment-required':b64(q)}});
      }
      const mock=JSON.parse(Buffer.from(init.headers['PAYMENT-SIGNATURE'],'base64'));
      assert.equal(mock.payload.signature.length,source==='company'?144:132);
      assert.deepEqual(JSON.parse(init.body),{site});
      const receipt={network,success:true,payer,amount:'250000',transaction:'0x'+String(++attempts).padStart(64,'0')};
      return Response.json({site,checked_at:new Date(Date.now()).toISOString(),mobile_speed:null,
        ai_booking:day===0?'online_booking':'phone_only',settlement:{network,transaction:receipt.transaction},
        basics:{https:true,title:true,structured_data:false,meta_description:true,tel_link:true,llms_txt:false}},
        {headers:{'payment-response':b64(receipt)}});
    };
    approveAudit({file,site,payer,firstDay:'2026-11-01',days:7,capCents:50,mode:source==='company'?'company':'changed'});
    const seen=[];
    for (day=0;day<4;day++) {
      const result=await runAudit({file,client,page:await readPage()});
      assert.deepEqual(await read(result),result);
      assert.deepEqual(await read(result),result);
      if (day===2) assert.deepEqual(result.changes.ai_booking,{before:'online_booking',after:'phone_only'});
      seen.push(result.status);
    }
    assert.deepEqual(seen,['baseline','unchanged','changed','budget_exhausted']);
    assert.deepEqual([signs,attempts,quotes],[2,2,2]);
    console.log(integration,source,seen,'offline, 0 USDC spent');
  } finally {
    [Date.now,globalThis.fetch] = original;
    rmSync(dirname(file),{recursive:true,force:true});
  }
}
