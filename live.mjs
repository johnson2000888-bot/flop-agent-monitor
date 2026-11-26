import {compatibility,genesis} from './checks.mjs';

export async function collect() {
  const errors=[];
  async function read(url,options={},asText=false) {
    const r=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!r.ok && !(url==='https://faucet.flop.network/health' && r.status===503)) throw Error('HTTP '+r.status);
    return asText?r.text():r.json();
  }
  async function probe(label,fn) {
    try { return await fn(); } catch(e) {errors.push(label+' '+e.message);return null;}
  }
  async function rpc(method,params) {
    const r=await read('https://testnet.flop.network/',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    if(r.result==null) throw Error(method+' unavailable');
    return r.result;
  }
  const faucet='https://faucet.flop.network/';
  const gateway='https://api.flop.network/';
  const [chain,faucetChain,health,limits,scoringHTML,models,gwHealth,sdk,cli]=await Promise.all([
    probe('rpc',async()=>{
      const hash=await rpc('chain_getBlockHash',[0]);
      if(hash!==genesis)return {genesis:hash};
      const head=await rpc('chain_getFinalizedHead',[]);
      if(typeof head!=='string' || !/^0x[0-9a-f]{64}$/i.test(head)) throw Error('Invalid finalized head');
      const [header,version,name]=await Promise.all([rpc('chain_getHeader',[head]),rpc('state_getRuntimeVersion',[head]),rpc('system_chain',[])]);
      if(typeof header.number!=='string' || !/^0x[0-9a-f]+$/i.test(header.number)) throw Error('Invalid finalized height');
      return {name,genesis:hash,height:Number.parseInt(header.number,16),runtime:version.specVersion};
    }),
    ...['chain','health','limits'].map(route=>probe('faucet/'+route,()=>read(faucet+route))),
    probe('scoring',()=>read('https://docs.flop.network/docs/network-testnet',{},true)),
    probe('models',async()=>{
      const result=await read(gateway+'v1/models');
      if(!Array.isArray(result?.data) || !result.data.every(m=>typeof m?.id==='string')) throw Error('Invalid model catalog');
      return result;
    }),probe('gateway health',()=>read(gateway+'health')),
    ...['sdk','cli'].map(pkg=>probe(pkg,()=>read('https://registry.npmjs.org/@flop-labs%2f'+pkg+'/latest')))
  ]);
  async function sdkCheck(version) {
    if(!/^\d+\.\d+\.\d+$/.test(version??''))return 'unknown';
    const source=await probe('sdk list',()=>read('https://unpkg.com/@flop-labs/sdk@'+version+'/dist/runtime-compatibility.js',{},true));
    return compatibility(source,chain?.runtime);
  }
  const sdkRange=cli?.dependencies?.['@flop-labs/sdk'];
  const sdkRuntime=await sdkCheck(sdk?.version);
  const packages={sdk:sdk?.version??null,sdkRuntime,cli:cli?.version??null,
    cliSdkDependency:sdkRange??null,cliSdkRuntime:await sdkCheck(sdkRange),
    publishedSdkMatchesCliBase:typeof sdkRange==='string' && sdkRange==='^'+sdk?.version && sdkRuntime==='listed',
    cliEndToEnd:'unverified'};
  const scoringText=scoringHTML?.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  const routeNotes=scoringText?.match(/[^.!?]{0,180}(?:gateway allowance|wallet enrollment|direct.session|broker funds|testnet settlement)[^.!?]{0,180}/gi)?.slice(0,5)??[];
  return {mode:'live',at:new Date().toISOString(),chain,faucetChain,health,limits,packages,
    scoringText,gateway:{health:gwHealth?.status??null,models:models?.data?.map(m=>m.id)??null,
      routeNotes,policySource:'https://docs.flop.network/docs/network-testnet',
      requiredEvidence:['wallet-scoped allowance or direct-session offer','payer attribution','finalized settlement']},errors};
}
