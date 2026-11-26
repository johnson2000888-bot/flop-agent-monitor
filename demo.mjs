import {genesis} from './checks.mjs';
export function demo(){
  return {mode:'synthetic',at:'2030-01-03T12:00:00Z',chain:{name:'Synthetic testnet',height:420,runtime:12345,genesis},
    scoringText:'this opening is unscored',faucetChain:{network:'testnet',decimals:18,genesisHash:genesis},
    health:{ready:true,decimals:18,freeBalanceRaw:'105000000000000000000',minBalanceRaw:'100000000000000000000',dependencies:{funding:{stale:false}}},
    limits:{network:'testnet',stale:false,faucet:{pendingGrants:0,status:'open',dailyCap:{remainingFlop:'30'},
      agent:{grantFlop:10,rolling24HourCapFlop:10,cooldownSeconds:86400,rolloverRequiresSpend:true,claimPath:'/v1/testnet/agent-claims'}}},
    history:{complete:true,pending:false,lastGrant:'2030-01-01T12:00:00Z',finalizedOwnSpend:false,rollingUsedFlop:0},
    packages:{sdk:'synthetic',sdkRuntime:'listed',cli:'synthetic',cliSdkRuntime:'unknown',cliEndToEnd:'unverified'},
    gateway:{health:'ok',models:['example/tiny']}};
}
