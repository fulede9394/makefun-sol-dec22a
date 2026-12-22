# Calm-Cross Solana Hourly Bot

[![make.fun](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/fulede9394/makefun-sol-dec22a/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/fulede9394/makefun-sol-dec22a/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)

Trend-filter insurance for the hourly Solana bars replay (FARTCOIN, JITOSOL,
POPCAT, RAY, SOL, WETH, WIF). A symbol is held only while its 8h EMA sits
above its 24h EMA and price holds above the slow EMA; position size shrinks
as hourly return volatility rises. Otherwise the bot sits in cash. This is
downside protection, not a return engine: in a rising final window it will
likely lag buy-and-hold.

Dev window (kit grade-local, process driver): net PnL -373.65 USDC on
10,000 USDC capital vs buy-and-hold baseline -869.34 USDC (margin +495.69).
52 trades, fees 101.75 USDC, max drawdown 4.42%, exposure ~30%. The dev
window fell, which flatters any flat-by-default design; no claim is made
about the final window.

Run: the harness speaks agent-fun/bars-replay/v1 on stdin/stdout.
`node main.ts` (Node 22.18+) with `vendor/makefun-bars.ts` as shipped.
Grade locally: `node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process`.
