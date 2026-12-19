// One invocation by a trusted job. No daemon, model, credential access or automatic enrollment.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { closeSync, lstatSync, openSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const URL_AUDIT = 'https://api.odilelabs.com/a2a/v1/x402/audit';
const USD = process.env.ODILE_AUDIT_PRICE_USDC ?? '0.25';
if (!['0.05','0.25'].includes(USD)) throw new Error('Invalid audit unit price');
const DAY = 86400000, CENTS = USD==='0.05'?5:25;
const BASE = 'eip155:8453';
const EXPECTED = {
  scheme:'exact', network:BASE, amount:String(CENTS*10000), maxTimeoutSeconds:300,
  asset:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', payTo:'0x7EDDA47eBbA72189D0c26B75728DAECb72cD10fF',
  extra:{ name:'USD Coin', version:'2' },
};
const BASICS = ['https','title','meta_description','structured_data','llms_txt','tel_link'];
const BOOKING = ['online_booking','request_form','phone_only'];
const hex = (s,n) => typeof s==='string' && new RegExp('^0x[0-9a-fA-F]{'+n+'}$').test(s);
const utc = ms => new Date(ms).toISOString().slice(0,10);
const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64');
const check = (ok, reason = 'Unexpected audit response') => { if (!ok) throw new Error(reason) };

function homepage(site) {
  check(typeof site==='string' && site.length<=200 &&
    /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\/?$/.test(site) &&
    !/\.(localhost|local|internal|onion|invalid|test|example|lan)\/?$/.test(site),
    'Use the approved public HTTPS homepage, without a path, port, user details or query');
  return new URL(site).href;
}

function validate(p) {
  check(hex(p.payer,40) && !/^0x0+$/.test(p.payer), 'Expected buyer public Base address');
  const start = Date.parse(p.firstDay+'T00:00:00Z');
  check(Number.isFinite(start) && utc(start)===p.firstDay && Number.isInteger(p.days) &&
    p.days>=1 && p.days<=30, 'Use a fixed first UTC date and 1 to 30 days');
  check(Number.isInteger(p.capCents) && p.capCents>=CENTS && p.capCents%CENTS===0 &&
    p.capCents<=CENTS*p.days, 'Total cap must be a multiple of the selected unit price within the window');
  check(['changed','daily','company','sitecheck','agent402','agent402-chat','agentsvc'].includes(p.mode), 'Choose changed, company, sitecheck, agent402 or daily explicitly');
  check(p.wallet===undefined || ['agentcash-mcp','odile-mcp'].includes(p.wallet), 'Unknown wallet integration');
  check((p.unitPrice??'0.25')===USD, 'Price changed. A new approval is required');
  return {...(CENTS===5?{unitPrice:USD}:{}),...(p.wallet?{wallet:p.wallet}:{}),site:homepage(p.site), payer:p.payer.toLowerCase(), firstDay:p.firstDay,
    days:p.days, capCents:p.capCents, mode:p.mode};
}

function privatePath(file,create=false) {
  check(typeof process.getuid==='function' && isAbsolute(file) && resolve(file)===file,
    'Use an absolute path in a private local directory');
  const dir=dirname(file), d=lstatSync(dir);
  check(d.isDirectory() && d.uid===process.getuid() && !(d.mode&0o077) && realpathSync(dir)===dir,
    'Use an owner-only 0700 directory and its real path');
  if (create) closeSync(openSync(file,'wx',0o600));
  const s=lstatSync(file);
  check(s.isFile() && s.uid===process.getuid() && s.nlink===1 && !(s.mode&0o077),
    'Use an owner-only 0600 approval database');
}

function database(file,fn) {
  privatePath(file);
  const db=new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; BEGIN IMMEDIATE');
    const result=fn(db);
    db.exec('COMMIT');
    return result;
  } finally { db.close() }
}

// Owner setup only. Never call from a scheduled job, prompt, or a tool.
export function approveAudit({file,...input}) {
  const p=validate(input);
  privatePath(file,true);
  return database(file,db=>{
    db.exec('CREATE TABLE authorization (id INTEGER PRIMARY KEY CHECK(id=1), plan TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);'+
      'CREATE TABLE runs (started INTEGER PRIMARY KEY, day TEXT UNIQUE NOT NULL, page_hash TEXT, tx TEXT UNIQUE, snapshot TEXT)');
    db.prepare('INSERT INTO authorization (id,plan) VALUES (1,?)').run(JSON.stringify(p));
    return {...p,cost_usdc:USD,automatic_renewal:false};
  });
}
export function revokeAudit(file) {
  return database(file,db=>{
    check(db.prepare('UPDATE authorization SET revoked=1 WHERE id=1').run().changes===1);
    return {status:'revoked'};
  });
}

function fromHeader(r,name) {
  const h=r.headers.get(name);
  check(h && h.length<65536 && /^[A-Za-z0-9+/]+=*$/.test(h));
  return JSON.parse(Buffer.from(h,'base64').toString('utf8'));
}
function reference(value) {
  check(typeof value==='string' && /^v1[.][a-f0-9]{16}[.][a-f0-9]{32}$/.test(value));
  return value;
}
async function request(site, payment, previous) {
  const headers={'Content-Type':'application/json','User-Agent':'Odile-Audit-Workflow/1'};
  if(payment) headers['PAYMENT-SIGNATURE']=encode(payment);
  const r=await fetch(URL_AUDIT,{method:'POST',headers,body:JSON.stringify({site,previous}),redirect:'error',
    credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(payment?90000:15000)});
  check(r.status===(payment?200:402),payment?'Audit needs review':'Quote unavailable. No signature requested');
  return [await boundedJSON(r),fromHeader(r,payment?'payment-response':'payment-required')];
}
async function boundedJSON(r) {
  const parts=[]; let length=0;
  for await(const chunk of r.body) {
    length+=chunk.byteLength;
    check(length<=131072);
    parts.push(chunk);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

// This host sends exactly one RPC per step on Odile's stateless Direct endpoint. Never wrap
// the unsigned call in an auto-paying transport. A lost or malformed paid reply stops the job.
async function directMcp(site,payment,previous) {
  const id=crypto.randomUUID();
  const params={name:'audit_website',arguments:{action:CENTS===5?'buy_0_05_usdc':'buy_0_25_usdc',site}};
  if(payment) params._meta={'x402/payment':payment,...(previous && {'odilelabs.com/previous':previous})};
  const r=await fetch('https://odilelabs.com/mcp/direct',{
    method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
    signal:AbortSignal.timeout(payment?90000:15000),
    headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream',
      'MCP-Protocol-Version':'2025-06-18','User-Agent':'Odile-Audit-Workflow/1'},
    body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params})
  });
  check(r.status===200 && r.headers.get('content-type')?.split(';')[0]==='application/json');
  const msg=await boundedJSON(r);
  const result=msg.result;
  check(msg.jsonrpc==='2.0' && msg.id===id && !('error' in msg) &&
    result?.content?.length===1 && result.content[0].type==='text');
  const data=result.structuredContent, text=JSON.parse(result.content[0].text);
  check(isDeepStrictEqual(data,text));
  const settled=result._meta?.['x402/payment-response'];
  if(!payment) {
    check(result.isError===true && settled===undefined);
    return [data,text];
  }
  check((result.isError===undefined || result.isError===false) && settled?.success===true &&
    data.site===site && data.optional_audit===undefined);
  const next=reference(result._meta?.['odilelabs.com/websiteComparison']?.previous);
  return [{...data,optional_audit:{body:{site,previous:next}}},settled];
}

async function quote(site,previous,send=request) {
  const [q,h]=await send(site,undefined,previous);
  const choices=q.accepts?.filter(a=>a.network===BASE);
  check(isDeepStrictEqual(q,h) && q.x402Version===2 && q.resource?.url===URL_AUDIT &&
    choices?.length===1 && isDeepStrictEqual(choices[0],{...EXPECTED,maxAmountRequired:EXPECTED.amount}),
    'Price or payment terms changed. No signature requested');
  // Only these reviewed fields reach the buyer wallet. Never forward extensions or instructions.
  return {x402Version:2, resource:{url:URL_AUDIT,description:'Website audit',mimeType:'application/json'},
    accepts:[structuredClone(EXPECTED)]};
}
export async function previewAudit(site) {
  site=homepage(site);
  await quote(site);
  return {status:'quote_only',site,network:BASE,cost_usdc:USD,paid:false,scheduled:false};
}

function verifiedPayment(p,payer) {
  const a=p?.payload?.authorization;
  const now=Math.floor(Date.now()/1000);
  check(p?.x402Version===2 && p.resource?.url===URL_AUDIT && isDeepStrictEqual(p.accepted,EXPECTED) &&
    a?.from?.toLowerCase()===payer && a.to?.toLowerCase()===EXPECTED.payTo.toLowerCase() &&
    a.value===EXPECTED.amount && hex(a.nonce,64) &&
    // Only the tested 65-byte and deployed contract 71-byte encodings. The facilitator verifies them.
    (hex(p.payload.signature,130) || hex(p.payload.signature,142)) &&
    /^\d+$/.test(a.validAfter) && Number(a.validAfter)<=now &&
    /^\d+$/.test(a.validBefore) && Number(a.validBefore)>now && Number(a.validBefore)<=now+300);
  return {x402Version:2,resource:{url:URL_AUDIT},accepted:structuredClone(EXPECTED),
    payload:{authorization:{from:a.from,to:a.to,value:a.value,validAfter:a.validAfter,validBefore:a.validBefore,nonce:a.nonce},
      signature:p.payload.signature}};
}

function snapshot(body,receipt,plan,started) {
  const {site,checked_at,ai_booking,basics,mobile_speed,settlement}=body;
  check(receipt.success===true && !receipt.settlement_pending && receipt.network===BASE &&
    (receipt.payer===undefined || receipt.payer.toLowerCase()===plan.payer) &&
    (receipt.amount===undefined || receipt.amount===EXPECTED.amount) && hex(receipt.transaction,64) &&
    settlement?.transaction===receipt.transaction && settlement.network===BASE);
  const stamp=Date.parse(checked_at);
  check(site===plan.site && typeof checked_at==='string' && new Date(stamp).toISOString()===checked_at &&
    stamp>=started-60000 && stamp<=Date.now()+60000 && BOOKING.includes(ai_booking) &&
    BASICS.every(k=>typeof basics?.[k]==='boolean'));
  check(mobile_speed===null || (Number.isFinite(mobile_speed?.score) && mobile_speed.score>=0 && mobile_speed.score<=100));
  return {checked_at,ai_booking,...Object.fromEntries(BASICS.map(k=>[k,basics[k]])),mobile_score:mobile_speed?.score??null};
}

export function compareSnapshots(previous,current) {
  const changes={};
  if (previous) for(const k of ['ai_booking',...BASICS,'mobile_score']) {
    const before=previous[k],after=current[k];
    if(before!=null && after!=null && before!==after) changes[k]={before,after};
  }
  return changes;
}

// The fetch result can suppress work. It never supplies a merchant, target, price or permission.
function parsedJSON(value) {
  try { return JSON.parse(value) }
  catch { throw new Error('Expected a complete JSON result. No audit requested') }
}
function readablePage(title,content) {
  const denial=/^(?:(?:error|http)\s*)?(?:40[13]|429|50[0234]|access denied|request (?:was )?blocked|forbidden|just a moment|attention required|(?:please )?verify (?:that )?you(?: are|'re) (?:a )?human|checking your browser|captcha|security check|unusual traffic)\b/i;
  return [title,content].every(s=>s==null || (typeof s==='string' &&
    !denial.test(s.slice(0,512).trim().replace(/^[#*_\s]+/,''))));
}
function fingerprint(page,site) {
  check(typeof page!=='string' || page.length<=2000000,'Page too large');
  const raw=typeof page==='string' && page.startsWith('{') ? parsedJSON(page) : page;
  const text=typeof raw==='string' ? raw.match(/^# [^\r\n]*\nURL: ([^\r\n]+)\n\n([\s\S]+)$/) : null;
  const url=text?text[1]:raw?.url, content=text?text[2]:raw?.text;
  check(homepage(url)===site && (raw?.status===undefined || raw.status===200) &&
    typeof content==='string' && content.trim() && content.length<=2000000,
    'Pass a successful fetch of the approved homepage');
  // Some adapters keep the title and body but omit the upstream status.
  const title=text?raw.split('\n',1)[0].slice(2):raw?.title;
  check(raw?.error==null && readablePage(title,content),'Blocked or failed page. No audit requested');
  return createHash('sha256').update(content.trim().replace(/\s+/g,' ')).digest('hex');
}

// Accept only the source the owner selected. Ignore display copy and URLs in suggested actions.
// Compare presence, never retain a contact value. The trusted host verifies the original response.
function contactHash(input,{site,mode},now) {
  const reason='Pass a complete, recent result for the approved homepage and source';
  check(typeof input!=='string' || input.length<=2000000,reason);
  const r=typeof input==='string'?parsedJSON(input):input;
  check(r && typeof r==='object' && !Array.isArray(r),reason);
  const company=mode==='company', when=company?r.fetchedAt:r.checked_at;
  check(typeof when==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(when),reason);
  const stamp=Date.parse(when);
  check(Number.isFinite(stamp) && new Date(stamp).toISOString()===when.replace(/(\d\d:\d\d:\d\d)Z$/,'$1.000Z')
    && now-stamp<DAY && stamp<=now,reason);
  const phones=company?r.phones:r.phone_numbers_found;
  check(Array.isArray(phones) && phones.length<=(company?200:5) &&
    phones.every(x=>typeof x==='string' && x.length<=200 && /\d/.test(x)),reason);
  let link;
  if(company) {
    check(homepage(r.url)===site && r.domain===new URL(site).hostname.replace(/^www\./,'') &&
      (r.status===undefined || r.status===200) && Array.isArray(r.fetchedPages) &&
      r.fetchedPages.length>=1 && r.fetchedPages.length<=3 && r.fetchedPages.includes(r.url) &&
      r.pages && typeof r.pages==='object' && !Array.isArray(r.pages),reason);
    const path=r.pages.contact;
    check(path===null || (typeof path==='string' && path.length<=2048 && path.startsWith(site) &&
      path.length>site.length && !/[\\\s]/.test(path)),reason);
    link=path!==null;
  } else {
    check(homepage(r.site)===site && homepage(r.final_url)===site && r.status===200 && r.redirected===false &&
      r.settlement?.network===BASE && hex(r.settlement.transaction,64) && typeof r.booking_link_present==='boolean',reason);
    link=r.booking_link_present;
  }
  return createHash('sha256').update(mode+':'+Number(phones.length>0)+':'+Number(link)).digest('hex');
}

function readPlan(db) {
  const row=db.prepare('SELECT * FROM authorization WHERE id=1').get();
  return {plan:validate(JSON.parse(row.plan)),revoked:row.revoked!==0};
}
function inWindow(p,now) {
  const start=Date.parse(p.firstDay+'T00:00:00Z');
  return now>=start && now<start+p.days*DAY;
}
function stopped(status) {return {status,charged:false}}
// The trusted host supplies the completion clock and parsed result of its own job.
// The report is untrusted. Only numbered references in the prose can match a fixed homepage.
function citesHomepage(input,site,now) {
  const r=input?.result, at=input?.completedAt;
  check(Number.isSafeInteger(at) && now>=at && now-at<=600000 &&
    ['research','research-pro','research-max','market-brief'].includes(r?.meta?.tier) &&
    typeof r.report==='string' && r.report.length<=500000 &&
    Array.isArray(r.sources) && r.sources.length<=256 && Number.isInteger(r.meta.sources_cited) &&
    r.meta.sources_cited>=0 && r.meta.sources_cited<=r.sources.length,'Expected a fresh Agent402 report');
  const citations=new Set(r.report.split(/^## Sources\s*$/m,1)[0].match(/\[[1-9]\d{0,2}\]/g));
  const ids=new Set();
  let hit=false;
  for(const source of r.sources) {
    const n=source?.n;
    check(Number.isSafeInteger(n) && n>0 && n<=999 && !ids.has(n),'Invalid source number');
    ids.add(n);
    if((source.url===site || source.url===site.slice(0,-1)) && citations.has('['+n+']')) hit=true;
  }
  return hit && r.meta.sources_cited>0;
}
// Trusted buyer host supplies its own synchronous AgentSvc web-scrape response.
// Payment metadata is a consistency check, never an authorization.
function agentSvcSignal(input,{site,payer},now) {
  const {success,data:d,payment:p}=input??{};
  const reason='Expected a fresh settled AgentSvc web-scrape for the approved site';
  check(success===true && d?.status===200 && d.truncated===false && d.url===site &&
    typeof d.title==='string' && typeof d.markdown==='string' && d.markdown.trim() &&
    d.markdown.length<=60000 && readablePage(d.title,d.markdown) &&
    typeof d.fetched_at==='string' && d.fetched_at.endsWith('Z') &&
    Date.parse(d.fetched_at)<=now && now-Date.parse(d.fetched_at)<=600000 &&
    p?.status==='settled' && p.settled===true && p.amount_usdc===0.0015 &&
    p.network===BASE && hex(p.transaction,64) && p.payer?.toLowerCase()===payer &&
    Array.isArray(d.links) && d.links.length<100,reason);
  const signals=new Set();
  for(const l of d.links) {
    check(typeof l?.text==='string' && l.text.length<=1024 &&
      typeof l.href==='string' && l.href.length<=2048,reason);
    if(/^tel:\+?[0-9 ()-]+$/i.test(l.href)) signals.add('phone');
    if(!/\b(book(ing)?|appointments?|schedule|reserve|reservations?)\b/i.test(l.text)) continue;
    if(!l.href.trim() || l.href.startsWith('#')) continue;
    const u=new URL(l.href,site);
    if(u.protocol==='https:' && !u.username && !u.password)
      signals.add(u.origin+u.pathname);
  }
  return createHash('sha256').update(JSON.stringify([...signals].sort())).digest('hex');
}

function eligible(db,page,reserve=false,expected) {
  const {plan,revoked}=readPlan(db);
  const now=Date.now();
  if (revoked) return stopped('revoked');
  if (expected) check(isDeepStrictEqual(plan,expected));
  const prior=db.prepare('SELECT * FROM runs ORDER BY started DESC').all();
  if (prior.some(r=>!r.tx || !r.snapshot)) return {status:'review_required'};
  if (!inWindow(plan,now)) return stopped('outside_window');
  if ((prior.length+1)*CENTS>plan.capCents) return stopped('budget_exhausted');
  const last=prior[0];
  if (last && now-last.started<DAY) return stopped('too_soon');
  if(plan.mode==='agent402-chat') check(isDeepStrictEqual(page?.[chatJob],plan),'Expected a scoped chat job');
  if(plan.mode==='agent402' && !citesHomepage(page,plan.site,now)) return stopped('no_matching_source');
  const hash=['daily','agent402','agent402-chat'].includes(plan.mode)?null:
    plan.mode==='agentsvc'?agentSvcSignal(page,plan,now):
    plan.mode==='changed'?fingerprint(page,plan.site):contactHash(page,plan,now);
  if (last && hash && hash===last.page_hash) return stopped('unchanged');
  if (reserve) db.prepare('INSERT INTO runs (started,day,page_hash) VALUES (?,?,?)').run(now,utc(now),hash);
  return {plan,started:now,previous:last?JSON.parse(last.snapshot):null,spent_cents:(prior.length+1)*CENTS};
}

// This is the merchant-independent AgentCash MCP response format in 0.17.1.
// Never send the raw tool result (including session and receipt headers) to the model.
function paidResult(result) {
  check(result && !result.isError && result.content?.length===2);
  const [data,metadata]=result.content.map(p=>{
    check(p.type==='text' && typeof p.text==='string' && p.text.length<=2200000);
    return parsedJSON(p.text);
  });
  return [data,metadata];
}
function settledMetadata(metadata) {
  check(metadata?.protocol==='x402' && metadata.network==='base' &&
    metadata.payment?.success===true && hex(metadata.payment.transactionHash,64));
  const headers=metadata.headers;
  check(typeof headers?.['payment-response']==='string');
  const receipt=fromHeader({headers:new Headers({'payment-response':headers['payment-response']})},'payment-response');
  check(receipt?.transaction===metadata.payment.transactionHash && receipt.network===BASE &&
    receipt.success===true && !receipt.settlement_pending);
  return receipt;
}

// A trusted host supplies its completed, single-node /fetch job from Mercator.
// Retain the approved request and submission time locally. A job ID can grant
// access to results. Never expose the job, receipt or raw page to the model.
export function pageFromMercator(job, {jobId, nodeId, site, submittedAt} = {}) {
  const reject='Expected a fresh, complete Mercator ClawFetch job. No audit requested';
  const age=Date.now()-submittedAt;
  check(typeof jobId==='string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(jobId) &&
    job?.jobId===jobId && Number.isSafeInteger(submittedAt) && age>=0 && age<=900000 &&
    typeof nodeId==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/.test(nodeId) &&
    job.status==='succeeded' && Array.isArray(job.failures) && !job.failures.length &&
    job.summary?.succeeded===1 && job.summary.failed===0 && job.summary.skipped===0 &&
    job.payments?.complete===true && Array.isArray(job.payments.legs) && job.payments.legs.length===1 &&
    isDeepStrictEqual(Object.keys(job.result ?? {}), [nodeId]), reject);
  // Provider leg only. The gateway's payer is never the buyer's approval to pay Odile.
  const [leg]=job.payments.legs;
  check(leg?.nodeId===nodeId && leg.serviceId==='x402-api-clawfetch-ai-e3269933' &&
    leg.network==='base' && leg.protocol==='x402' &&
    typeof leg.amount==='string' && /^0\.0010{0,3}$/.test(leg.amount) &&
    hex(leg.currency,40) && leg.currency.toLowerCase()===EXPECTED.asset.toLowerCase() &&
    hex(leg.recipient,40) && leg.recipient.toLowerCase()==='0xc2afb91833f4de19542a025872c6085cc29185eb', reject);
  const page=job.result[nodeId], url=homepage(site);
  check(page?.status===200 && page.error==null && typeof page.text==='string' && page.text.length<=2000000 &&
    (page.content===undefined || page.content===page.text) &&
    (page.length===undefined || page.length===page.text.length || page.length===[...page.text].length) &&
    [page.cached,page.truncated,page.redirected].every(x=>x===undefined || x===false) &&
    [page.final_url,page.finalUrl].every(x=>x===undefined || homepage(x)===url), reject);
  fingerprint(page,url);
  return {url,status:200,text:page.text};
}

// The trusted host supplies its complete result and verifies its original source.
// This reader handles existing /fetch responses, never initiates a paid fetch.
export function pageFromAgentCash(result) {
  const [page,metadata]=result?.success===true?[result.data,result.metadata]:paidResult(result);
  settledMetadata(metadata);
  check(page?.status===200 && page.error==null && (page.cached===undefined || page.cached===false) &&
    (page.truncated===undefined || page.truncated===false) &&
    typeof page.text==='string' && page.text.length<=2000000,
    'Need a complete, uncached fetch with upstream status 200');
  const site=homepage(page.url);
  fingerprint(page,site);
  return {url:site,status:200,text:page.text};
}

function checkPeer(peer) {
  const version=peer?.getServerVersion?.();
  check(version?.name==='agentcash' && version.version==='0.17.1' && typeof peer.callTool==='function',
    'Use a trusted, existing AgentCash 0.17.1 MCP connection');
}
async function readyAccount(peer,payer) {
  // Do not initialize or change a wallet. A per-call amount must not lift a lower saved limit.
  checkPeer(peer);
  try {
    const details=await peer.callTool({name:'list_accounts',arguments:{}});
    check(!details.isError && Array.isArray(details.structuredContent?.accounts));
    const eligible=details.structuredContent.accounts.filter(a=>a.network==='base');
    check(eligible.length===1 && eligible[0].address.toLowerCase()===payer &&
      Number.isFinite(eligible[0].balance) && eligible[0].balance>=CENTS/100);
    const settings=await peer.callTool({name:'get_settings',arguments:{}});
    const saved=settings.structuredContent;
    check(!settings.isError && saved && typeof saved==='object' && !Array.isArray(saved) &&
      Object.keys(saved).every(k=>k==='maxAmount') &&
      (saved.maxAmount===undefined || (Number.isFinite(saved.maxAmount) && saved.maxAmount>=CENTS/100)));
  } catch {
    throw Error('Check the existing Base account, balance and spending limit. No purchase requested');
  }
}
async function viaAgentCash(peer,plan,previous) {
  checkPeer(peer);
  const body=previous?{site:plan.site,previous}:{site:plan.site};
  const [data,metadata]=paidResult(await peer.callTool({
    name:'fetch',arguments:{url:URL_AUDIT,method:'POST',body,paymentProtocol:'x402',
      paymentNetwork:'base',maxAmount:CENTS/100,timeout:90000}
  },undefined,{timeout:120000}));
  const receipt=settledMetadata(metadata);
  check(metadata.price==='$'+USD && receipt.payer?.toLowerCase()===plan.payer);
  return [data,receipt];
}

// Leave a durable pending row on any uncertainty, including a process crash. Never retry or expose a header.
// Explicit host entry point. No approval creation, renewal, or import-time work.
export async function startDailyAudit({file,client,signal,onResult}) {
  const wait=ms=>new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);signal?.removeEventListener('abort',finish);resolve()};
    const timer=setTimeout(finish,ms);
    signal?.addEventListener('abort',finish,{once:true});
    if(signal?.aborted) finish();
  });
  const {plan}=database(file,readPlan);
  check(CENTS===5 && plan.mode==='daily' && plan.capCents===10 &&
    plan.wallet!=='agentcash-mcp' && typeof onResult==='function',
    'Requires an existing daily two-check 5 cent plan and result handler');
  while(!signal?.aborted) {
    const result=await runAudit({file,client,expectedPlan:plan});
    if(result.status!=='too_soon') {
      await onResult(result);
      if(result.status!=='baseline' || result.spent_cents!==5) return result.status;
    }
    await wait(900000);
  }
  return 'stopped';
}

export async function runAudit({file,client,page,agentCash,expectedPlan}) {
  const initial=database(file,db=>eligible(db,page,false,expectedPlan));
  if(initial.status) return initial;
  const viaPeer=initial.plan.wallet==='agentcash-mcp';
  check(viaPeer?agentCash && !client:!agentCash && typeof client?.createPaymentPayload==='function',
    'Supply only the wallet connection approved for this job');
  const ref=initial.previous?._previous;
  if(ref!==undefined) reference(ref);
  const send=initial.plan.wallet==='odile-mcp'?directMcp:request;
  const offer=await quote(initial.plan.site,ref,send);
  if(viaPeer) await readyAccount(agentCash,initial.plan.payer);
  const reservation=database(file,db=>eligible(db,page,true,initial.plan));
  if(reservation.status) return reservation;
  const {plan,started,previous,spent_cents}=reservation;
  const active=()=>database(file,db=>{
    const row=readPlan(db);
    check(!row.revoked && isDeepStrictEqual(row.plan,plan) && inWindow(plan,Date.now()) &&
      utc(Date.now())===utc(started) && Date.now()>=started && Date.now()-started<=300000 &&
      db.prepare('SELECT day FROM runs WHERE started=? AND tx IS NULL').get(started)?.day===utc(started));
  });
  try {
    active();
    check(previous?._previous===ref);
    let data,receipt;
    if(viaPeer) {
      [data,receipt]=await viaAgentCash(agentCash,plan,ref);
    } else {
      const payload=verifiedPayment(await client.createPaymentPayload(offer),plan.payer);
      active();
      [data,receipt]=await send(plan.site,payload,ref);
    }
    const current=snapshot(data,receipt,plan,started);
    const tx=receipt.transaction.toLowerCase();
    const changes=compareSnapshots(previous,current);
    if (ref) check(data.comparison?.previous_checked_at===previous.checked_at &&
      isDeepStrictEqual(data.comparison.changes,changes));
    const saved={...current}, next=data.optional_audit?.body;
    if (next?.previous!==undefined) {
      check(next.site===plan.site);
      saved._previous=reference(next.previous);
    }
    database(file,db=>{
      check(db.prepare('UPDATE runs SET tx=?,snapshot=? WHERE started=? AND tx IS NULL')
        .run(tx,JSON.stringify(saved),started).changes===1);
    });
    return {status:!previous?'baseline':Object.keys(changes).length?'changed':'stable',
      site:plan.site, snapshot:current, changes, review:!!changes.ai_booking || changes.tel_link?.after===false,
      transaction:tx, cost_usdc:USD,spent_cents};
  } catch {
    return {status:'review_required',instruction:'Reconcile the original attempt in your wallet. Do not sign again.'};
  }
}

// For a trusted host's Agent402 metered chat job. Wallet and approval stay outside chat.
export function agent402BookingTool({file,client,agentCash}) {
  const {plan,revoked}=database(file,readPlan);
  check(!revoked && plan.mode==='agent402-chat','A separate chat approval is required');
  const name='check_booking_access';
  const tool={type:'function',function:{name,
    description:'Check the public booking path for '+plan.site+' only when this booking job needs fresh evidence. Costs '+USD+' USDC directly. Does not confirm appointments.',
    parameters:{type:'object',properties:{},additionalProperties:false}}};
  async function handle(completion) {
    const choice=completion?.choices?.[0], calls=choice?.message?.tool_calls;
    if(!calls?.length) return null;
    check(completion.choices.length===1 && choice.finish_reason==='tool_calls' &&
      choice.message.role==='assistant' && Array.isArray(calls) && calls.length===1,'Expected one tool request');
    const [call]=calls;
    check(call?.type==='function' && typeof call.id==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(call.id) &&
      call.function?.name===name && typeof call.function.arguments==='string' &&
      /^\s*\{\s*\}\s*$/.test(call.function.arguments),'Expected an empty booking tool request');
    const result=await runAudit({file,client,agentCash,page:{[chatJob]:plan}});
    const {status,snapshot,review}=result;
    const content={status};
    if(snapshot) Object.assign(content,{booking:snapshot.ai_booking,phoneLink:snapshot.tel_link,review});
    return {role:'tool',tool_call_id:call.id,content:JSON.stringify(content)};
  }
  return {tool,handle};
}
const chatJob=Symbol('approved chat job');

// Deliberately no paid CLI. Neither mode opens the plan database or loads a wallet.
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [flag,site,...extra]=process.argv.slice(2);
  try {
    let result;
    if(flag==='--demo' && !site && !extra.length) {
      const changes=compareSnapshots({ai_booking:'online_booking'},{ai_booking:'phone_only'});
      result={mode:'offline example',paid:false,scheduled:false,changes,review:!!changes.ai_booking};
    } else if(flag==='--preview' && site && !extra.length) result=await previewAudit(site);
    else throw Error();
    console.log(JSON.stringify(result,null,2));
  } catch {
    console.error('Use --demo or --preview https://example.com/ with the selected USDC quote available.');
    process.exitCode=1;
  }
}
