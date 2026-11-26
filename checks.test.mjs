import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,compatibility} from './checks.mjs';
import {demo} from './demo.mjs';
import {collect} from './live.mjs';

function funded(){
  const s=demo();
  s.health.freeBalanceRaw='110000000000000000000';
  s.history.finalizedOwnSpend=true;
  return s;
}
test('open and ready with five tokens of headroom cannot fund ten',()=>{
  const r=assess(demo());
  assert.equal(r.capacity.wholeGrantUpperBound,'0');
  assert.deepEqual(r.reasons,['funding_blocked','spend_unverified']);
});
test('one raw unit short and daily budget short independently block',()=>{
  const s=funded(); s.health.freeBalanceRaw='109999999999999999999';
  assert.equal(assess(s).capacity.headroomFlop,'9.999999999999999999');
  assert.equal(assess(s).capacity.state,'blocked');
  s.health.freeBalanceRaw='110000000000000000000'; s.limits.faucet.dailyCap.remainingFlop='9';
  assert.equal(assess(s).capacity.capacityUpperBoundFlop,'9');
});
test('exact funding and substantiated wallet summary pass public checks only',()=>{
  assert.equal(assess(funded()).renewal,'public_checks_passed');
});
test('cooldown, pending, daily cap, missing history, spend and stale observations each prevent renewal',()=>{
  for(const change of [
    s=>s.history.lastGrant=s.at,s=>s.history.pending=true,s=>s.history.rollingUsedFlop=1,
    s=>delete s.history,s=>s.history.finalizedOwnSpend=false,s=>s.limits.stale=true,
    s=>s.limits.faucet.pendingGrants=1,s=>delete s.health.minBalanceRaw,
    s=>s.faucetChain.genesisHash='different',s=>s.chain.genesis='different',
    s=>delete s.limits.faucet.agent.rolloverRequiresSpend
  ]){
    const s=funded(); change(s); assert.equal(assess(s).renewal,'hold');
  }
});
test('scoring transitions require verified chain and consistent announcement',()=>{
  const s=funded(); s.scoringText='Scoring starts at block 421';
  assert.equal(assess(s).scoring,'scheduled'); s.chain.height++;
  assert.equal(assess(s).scoring,'activation_block_finalized');
  s.scoringText+='; this opening is unscored';assert.equal(assess(s).scoring,'conflicting');
  s.chain.genesis='different';assert.equal(assess(s).scoring,'unknown');
});
test('runtime membership is exact, missing manifest stays unknown',()=>{
  const src='export const SUPPORTED_SPEC_VERSIONS = Object.freeze([12_000,12_002]);';
  assert.equal(compatibility(src,12001),'unlisted');assert.equal(compatibility(src,12002),'listed');
  assert.equal(compatibility('',12002),'unknown');
});
test('catalog and service health do not prove wallet attribution',()=>{
  assert.equal(assess(funded()).gateway.walletSettlement,'unknown');
  assert.equal(assess(funded()).gateway.admission,'unknown');
});

test('invalid grant timestamp and oversized cooldown cannot produce a pass',()=>{
  for(const mutate of [s=>s.history.lastGrant=0,s=>s.limits.faucet.agent.cooldownSeconds=Number.MAX_SAFE_INTEGER]){
    const s=funded();mutate(s);assert.ok(assess(s).reasons.includes('time_unknown'));
  }
});

test('live transport uses public reads and no credentials',async(t)=>{
  const s=demo(), head='0x'+'a'.repeat(64);
  const responses=new Map([
    ['https://faucet.flop.network/chain',s.faucetChain],['https://faucet.flop.network/health',s.health],
    ['https://faucet.flop.network/limits',s.limits],['https://docs.flop.network/docs/network-testnet',s.scoringText],
    ['https://api.flop.network/v1/models',{data:[]}],['https://api.flop.network/health',{status:'ok'}],
    ['https://registry.npmjs.org/@flop-labs%2fsdk/latest',{version:'1.2.3'}],
    ['https://registry.npmjs.org/@flop-labs%2fcli/latest',{version:'1.2.3',dependencies:{'@flop-labs/sdk':'^1.2.3'}}],
    ['https://unpkg.com/@flop-labs/sdk@1.2.3/dist/runtime-compatibility.js','']
  ]);
  const methods=new Map([
    ['chain_getBlockHash',[[0],s.chain.genesis]],['chain_getFinalizedHead',[[],head]],
    ['chain_getHeader',[[head],{number:'0x1'}]],['state_getRuntimeVersion',[[head],{specVersion:1}]],['system_chain',[[],'Testnet']]
  ]);
  const seen=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.redirect,'error');
    if(url==='https://testnet.flop.network/'){
      assert.equal(options.method,'POST');assert.deepEqual(options.headers,{'Content-Type':'application/json'});
      const {method,params}=JSON.parse(options.body);
      const [expected,result]=methods.get(method);assert.deepEqual(params,expected);seen.push(method);
      return Response.json({result});
    }
    assert.equal(options.method??'GET','GET');assert.equal(options.headers,undefined);assert.equal(options.body,undefined);
    assert.ok(responses.has(url));seen.push(url);
    const body=responses.get(url);
    return typeof body==='string'?new Response(body):Response.json(body);
  });
  const snapshot=await collect();
  assert.deepEqual(snapshot.errors,[]);
  assert.deepEqual(seen.sort(),[...methods.keys(),...responses.keys()].sort());
});
