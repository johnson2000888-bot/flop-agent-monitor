# FLOP Agent Monitor v0.1

An independent read-only preflight for demand-side FLOP Testnet agents. It estimates whether the faucet can fund a whole agent grant and shows which evidence is still missing before a claim or inference request. The default run uses synthetic data offline. All commands run from this directory with Node.js 22 or newer. No installation is required.

## Usage

    node monitor.mjs --demo
    node --test checks.test.mjs
    node monitor.mjs --live

Read the JSON on standard output. The advice field contains Chinese and English guidance. Exit code 0 means the check ran, including when a claim is blocked. Exit code 2 flags a failed source, invalid command line or rejected history summary. An unknown field can also mean that no public evidence exists. Live mode uses the public Testnet RPC at a finalized head, the Testnet status document, faucet chain/health/limits, gateway health/catalog, the npm registry and published SDK package text. Requests have timeouts. The only POST requests are read-only JSON-RPC queries.

### Optional local renewal summary

Run `node monitor.mjs --live --history summary.json` with a locally reconciled, sanitized summary. Omission keeps wallet eligibility unknown. Construct the file outside the distribution directory for one wallet only. Include the pinned Testnet genesis from checks.mjs, an ISO UTC asOf within five minutes, complete, pending, lastGrant (ISO UTC or null for a verified first claim), finalizedOwnSpend and rollingUsedFlop (whole FLOP received in the preceding rolling 24 hours). For example, the following template needs the real public genesis and a fresh reconciliation time:

    {"genesis":"<testnet genesis>","asOf":"<UTC time>","complete":true,"pending":false,"lastGrant":null,"finalizedOwnSpend":false,"rollingUsedFlop":0}

Set finalizedOwnSpend only for independently reconciled final eligible inference spend from this wallet after its latest grant. A broker-funded session or a balance drop alone does not establish that fact. The program trusts this optional summary; it cannot authenticate the user's history. It does not transmit the summary. The live checker does not discover identity files or prompt for secrets.

### Interpreting a report

* Network identity uses a pinned genesis and finalized header/runtime. A genesis rotation requires review. Scoring uses recognized official status wording and an activation height; changed wording can require manual review.
* Funding uses raw integer balances. The upper bound is the smaller of positive headroom above the reserve and remaining daily capacity. Pending grants, competing requests, fees and service-side client limits can reduce what is actually issued. The cooldown timestamp is only one prerequisite.
* Latest SDK qualification uses exact membership in the published list. CLI metadata exposes its SDK dependency. A caret range leaves the actual installed resolution unknown. Check the user's own lockfile and runtime qualification before a future signed operation.
* The shared catalog and service health show discovery. Wallet-specific admission requires an allowance or a verified direct-session offer. Attribution requires payer and final settlement evidence. Live mode makes no inference request and cannot prove those conditions. Formal airdrop eligibility remains subject to the official rules.

## Related work and licensing review

Issue [659](https://github.com/flop-labs/network/issues/659) proposes an upstream readiness API. This client can consume a verified endpoint if one becomes available. Issue [1522](https://github.com/flop-labs/network/issues/1522) describes an open faucet below grant-tier headroom. Issue [1527](https://github.com/flop-labs/network/issues/1527) documents a wallet-specific admission request. These reports motivated the client-side checks; they do not establish global eligibility.

The prototype uses original source and Node built-ins. No FLOP code, specification text, issue excerpts, personal logs or brand assets are bundled. The [network](https://github.com/flop-labs/network) and [technocore-chat](https://github.com/flop-labs/technocore-chat) repositories identify Apache-2.0. The [yellowpaper license](https://github.com/flop-labs/yellowpaper/blob/main/LICENSE) covers the specification text under CC BY 4.0 and excludes marks. FLOP SDK and CLI packages are inspected as metadata/text and are not distributed. The original code and documentation are released under the [MIT License](LICENSE). The package is private and has no publish workflow.

## Disclaimer and privacy

FLOP Agent Monitor is an unofficial community tool. FLOP Labs does not endorse it. A successful check does not guarantee admission, a faucet grant, airdrop eligibility or any reward. Official rules and finalized network records govern those decisions.

Live mode connects directly to FLOP services, the npm registry and the unpkg CDN. Each service can observe normal connection metadata such as your IP address and request time. The optional summary stays on your computer. Use the offline demo for a run without network traffic.

## Example

With the synthetic fixture the faucet has 5 FLOP above its reserve and a 10 FLOP grant tier. The JSON reports `wholeGrantUpperBound: "0"`, `renewal: "hold"` and both `funding_blocked` and `spend_unverified`. The cool-down has elapsed in this example.