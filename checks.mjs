export const genesis = '0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const unit = 10n ** 18n;
function uint(value) {
  return (typeof value === 'string' && /^\d+$/.test(value)) ||
    (Number.isSafeInteger(value) && value >= 0) ? BigInt(value) : null;
}
export function formatFlop(raw) {
  const fraction = (raw % unit).toString().padStart(18,'0').replace(/0+$/,'');
  return String(raw / unit) + (fraction ? '.' + fraction : '');
}
export function funding(health, limits) {
  const balance = uint(health?.freeBalanceRaw), floor = uint(health?.minBalanceRaw);
  const remaining = uint(limits?.faucet?.dailyCap?.remainingFlop);
  const grant = uint(limits?.faucet?.agent?.grantFlop);
  if (health?.decimals !== 18 || [balance,floor,remaining,grant].includes(null) || grant === 0n)
    return {state:'unknown'};
  const headroom = balance > floor ? balance-floor : 0n;
  const available = headroom < remaining*unit ? headroom : remaining*unit;
  const report = {headroomFlop:formatFlop(headroom), capacityUpperBoundFlop:formatFlop(available),
    wholeGrantUpperBound:String(available/(grant*unit)), grantFlop:String(grant)};
  if (available < grant*unit || health.ready === false || limits.faucet.status !== 'open')
    return {...report,state:'blocked'};
  const fresh = limits.stale === false && health.dependencies?.funding?.stale === false;
  return {...report,state:health.ready === true && fresh && limits.faucet.pendingGrants === 0 ? 'sufficient_at_probe':'unknown'};
}
export function compatibility(source, runtime) {
  const values = source?.match(/\bSUPPORTED_SPEC_VERSIONS\s*=\s*Object\.freeze\(\[([\d_,\s]+)\]\)/)?.[1];
  if (!values || !Number.isSafeInteger(runtime)) return 'unknown';
  return values.replaceAll('_','').split(',').map(s=>Number(s.trim())).includes(runtime) ? 'listed' : 'unlisted';
}
export function assess(s) {
  const chainOK = s.chain?.genesis === genesis && Number.isSafeInteger(s.chain.height) &&
    s.chain.height >= 0 && Number.isSafeInteger(s.chain.runtime);
  const identity = chainOK && s.faucetChain?.network === 'testnet' && s.faucetChain.genesisHash === genesis &&
    s.faucetChain.decimals === 18 && s.limits?.network === 'testnet';
  const capacity = identity ? funding(s.health,s.limits) : {state:'unknown'};
  const lane = s.limits?.faucet?.agent;
  const reasons = [];
  if (!identity) reasons.push('network_unverified');
  if (capacity.state !== 'sufficient_at_probe') reasons.push('funding_'+capacity.state);
  const policyOK = lane?.claimPath === '/v1/testnet/agent-claims' &&
    Number.isSafeInteger(lane.cooldownSeconds) && lane.cooldownSeconds > 0 &&
    typeof lane.rolloverRequiresSpend === 'boolean' && uint(lane.rolling24HourCapFlop)!==null;
  if (!policyOK) reasons.push('policy_unknown');
  const history = s.history;
  let after = null;
  if (!history?.complete) reasons.push('wallet_history_unknown');
  else {
    if (history.pending !== false) reasons.push('pending_or_unknown');
    if (history.lastGrant !== null && policyOK) {
      const start = typeof history.lastGrant==='string' ? Date.parse(history.lastGrant) : NaN;
      const end = start + lane.cooldownSeconds*1000;
      if (start <= Date.parse(s.at) && Number.isFinite(new Date(end).getTime())) {
        after = new Date(end).toISOString();
        if (Date.parse(s.at) < end) reasons.push('cooldown');
      } else reasons.push('time_unknown');
      if (lane.rolloverRequiresSpend && history.finalizedOwnSpend !== true) reasons.push('spend_unverified');
    }
    const used = uint(history.rollingUsedFlop), amount = uint(lane?.grantFlop), cap = uint(lane?.rolling24HourCapFlop);
    if (used===null || amount===null || cap===null || used+amount>cap) reasons.push('wallet_cap_or_unknown');
  }
  const text=s.scoringText ?? '';
  const block=text.match(/\bscoring (?:begins|starts|activates) at (?:finalized )?block #?([\d,]+)/i);
  const activationBlock=block ? Number(block[1].replaceAll(',','')) : null;
  const unscored=/this opening is unscored|live,\s*unscored/i.test(text);
  const scoring=!chainOK ? 'unknown' : unscored && block ? 'conflicting' : unscored ? 'unscored' :
    activationBlock===null ? 'unknown' : s.chain.height>=activationBlock ? 'activation_block_finalized' : 'scheduled';
  return {mode:s.mode, at:s.at, network:chainOK?'testnet':'unverified',chain:s.chain,scoring,activationBlock,
    capacity,rolloverRequiresSpend:lane?.rolloverRequiresSpend,cooldownSeconds:lane?.cooldownSeconds,after,
    renewal:reasons.length?'hold':'public_checks_passed',reasons,packages:s.packages,
    gateway:{...s.gateway,admission:'unknown',walletSettlement:'unknown'},
    advice: [reasons.length?'暂缓领取，复核列出的阻碍。':'公开检查通过，领取前仍需本人确认及服务端核验。',
      reasons.length?'Hold the claim and review the blockers.':'Public checks passed. Request approval and recheck service eligibility before claiming.',
      '保留余额，待计分及本钱包结算路径核实。','Preserve the balance pending scoring and wallet-specific settlement evidence.'], errors:s.errors ?? []};
}
