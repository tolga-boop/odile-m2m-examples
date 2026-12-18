// Local application and MCP server. The fake server has no wallet, signer, external transport or internet.
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { approveAudit, runAudit, pageFromAgentCash } from '../skills/odile-m2m/scripts/daily-audit.mjs';
import { websiteAuditResult } from './daily-langchain.mjs';

const dir=realpathSync(mkdtempSync(join(tmpdir(),'odile-agentcash-')));
const file=join(dir,'approval.sqlite');
const owner='0x'+'1'.repeat(40), site='https://plumbing.example.com/';
const url='https://api.odilelabs.com/a2a/v1/x402/audit';
const network='eip155:8453';
const mockQuote={x402Version:2,resource:{url},accepts:[{
  scheme:'exact',network,amount:'250000',maxAmountRequired:'250000',maxTimeoutSeconds:300,
  asset:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',payTo:'0x7EDDA47eBbA72189D0c26B75728DAECb72cD10fF',
  extra:{name:'USD Coin',version:'2'}
}]};
const content=value=>({type:'text',text:JSON.stringify(value)});
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64');
const original=[globalThis.fetch,Date.now];
let count=0, quotes=0, day=0, prior;
Date.now=()=>Date.parse('2026-11-01T13:00:00Z')+day*86400000;
globalThis.fetch=async (target,options)=>{
  assert.equal(target,url);
  assert.equal(options.redirect,'error');
  assert.equal(options.headers['PAYMENT-SIGNATURE'],undefined);
  quotes++;
  return Response.json(mockQuote,{status:402,headers:{'payment-required':b64(mockQuote)}});
};
function result(data,amount,n) {
  const transaction='0x'+String(n).padStart(64,'0');
  const receipt={transaction,network,payer:owner,amount,success:true};
  const metadata={protocol:'x402',network:'base',payment:{success:true,transactionHash:transaction},
    price:'$'+Number(amount)/1e6,headers:{'payment-response':b64(receipt)}};
  return {content:[content({...data,settlement:{network,transaction}}),content(metadata)]};
}
const structured=value=>({content:[content(value)],structuredContent:value});
const server=new McpServer({name:'agentcash',version:'0.17.1'});
const client=new Client({name:'fictional-business-demo',version:'1.0.0'});
server.registerTool('list_accounts',{},async()=>structured({accounts:[{network:'base',address:owner,balance:1}]}));
server.registerTool('get_settings',{},async()=>structured({maxAmount:0.25}));
server.registerTool('fetch',{inputSchema:{
  url:z.literal(url),method:z.literal('POST'),body:z.object({site:z.literal(site),previous:z.string().optional()}).strict(),
  paymentProtocol:z.literal('x402'),paymentNetwork:z.literal('base'),maxAmount:z.literal(0.25),timeout:z.literal(90000)
}}, async ({body})=>{
  count++;
  assert.equal(body.previous,prior?.ref);
  const checked_at=new Date(Date.now()).toISOString();
  const ref='v1.'+'0'.repeat(16)+'.'+String(count).padStart(32,'0');
  const data={site,checked_at,ai_booking:prior?'phone_only':'online_booking',mobile_speed:null,
    basics:{https:true,title:true,meta_description:true,structured_data:true,llms_txt:false,tel_link:true},
    optional_audit:{body:{site,previous:ref}}};
  if(prior)data.comparison={previous_checked_at:prior.checked_at,
    changes:{ai_booking:{before:'online_booking',after:'phone_only'}}};
  prior={checked_at,ref};
  return result(data,'250000',count);
});
try {
  const [a,b]=InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  approveAudit({file,site,payer:owner,firstDay:'2026-11-01',days:7,capCents:50,mode:'changed',wallet:'agentcash-mcp'});
  const rows=[];
  for(day=0;day<5;day++){
    const blocked=day===1;
    const fetched=result({url:site,status:blocked?403:200,text:blocked?'Access Denied':day<3?'Book here':'Call us'},'1000',day+10);
    if(blocked){
      assert.throws(()=>pageFromAgentCash(fetched));
      rows.push('blocked');
      continue;
    }
    const summary=await runAudit({file,agentCash:client,page:pageFromAgentCash(fetched)});
    const tool=websiteAuditResult(summary);
    assert.deepEqual(JSON.parse(await tool.invoke({})),summary);
    assert.deepEqual(JSON.parse(await tool.invoke({})),summary);
    assert.ok(!JSON.stringify(summary).includes('v1.'));
    if(day===3) assert.equal(summary.review,true);
    rows.push(summary.status);
  }
  assert.deepEqual(rows,['baseline','blocked','unchanged','changed','budget_exhausted']);
  assert.equal(count,2);
  assert.equal(quotes,2);
  console.log({offline:true,days:rows,simulatedAudits:count,actualPayments:0});
} finally {
  [globalThis.fetch,Date.now]=original;
  await client.close();
  await server.close();
  rmSync(dir,{recursive:true,force:true});
}
