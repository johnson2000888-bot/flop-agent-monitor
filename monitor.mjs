import {assess} from './checks.mjs';
import {demo} from './demo.mjs';
import {collect} from './live.mjs';
import {readFile} from 'node:fs/promises';
import {genesis} from './checks.mjs';
const args=process.argv.slice(2);
const withHistory=args.length===3 && args[0]==='--live' && args[1]==='--history';
if(!withHistory && (args.length>1 || (args.length && !['--demo','--live'].includes(args[0])))) {
  console.error('Usage: node monitor.mjs [--demo|--live [--history sanitized-summary.json]]');
  process.exitCode=2;
} else {
  const snapshot=args[0]==='--live'?await collect():demo();
  if(withHistory){
    try {
      const input=JSON.parse(await readFile(args[2],'utf8'));
      const age=Date.parse(snapshot.at)-Date.parse(input.asOf);
      if(input.genesis!==genesis || !(age>=0 && age<=300000) || input.complete!==true)
        throw Error();
      snapshot.history={complete:true,pending:input.pending,lastGrant:input.lastGrant,
        finalizedOwnSpend:input.finalizedOwnSpend,rollingUsedFlop:input.rollingUsedFlop};
    } catch {
      snapshot.errors.push('Local summary unreadable, incomplete, stale or for a different network.');
    }
  }
  const result=assess(snapshot);
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length)process.exitCode=2;
}
