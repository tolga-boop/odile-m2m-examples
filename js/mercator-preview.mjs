// Free quote for a fixed public example. No wallet, cookies, job creation or retries.
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

const site='https://example.com/';
const nodes=[
  {id:'fetch',dependsOn:[],serviceId:'x402-api-clawfetch-ai-e3269933',method:'POST',path:'/fetch',input:{url:site}},
  {id:'audit',dependsOn:['fetch'],serviceId:'x402-api-odilelabs-com-68fad532',method:'POST',path:'/a2a/v1/x402/audit',input:{site}},
];

export async function previewMercator() {
  const response=await fetch('https://mercator.sh/v1/quote',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nodes}),
    credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000),
  });
  if (response.status!==200 || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))
    throw new Error('Mercator quote unavailable. No job submitted');
  const q=await response.json().catch(()=>null);
  function matches(id,usd,atomic) {
    return q.nodes.some(n=>n?.nodeId===id && n.source==='live' && n.currency==='USD' &&
      n.decimals===6 && n.amount===usd && n.amountUnits===atomic);
  }
  if (q?.dynamic!==false || q.currency!=='USD' || q.costMultiplier!=='1' ||
      q.decimals!==6 || q.totalAmount!=='0.251' || q.totalAmountUnits!=='251000' ||
      !isDeepStrictEqual(q.stages,[['fetch'],['audit']]) ||
      !Array.isArray(q.nodes) || q.nodes.length!==2 ||
      !matches('fetch','0.001','1000') || !matches('audit','0.25','250000'))
    throw new Error('Unexpected price or workflow. No job submitted');
  return {paid:false,example:site,fetch_usd:'0.001',audit_usd:'0.25',total_usd:'0.251'};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await previewMercator())) }
  catch { console.error('Could not confirm the example quote. No job submitted'); process.exitCode=1 }
}
