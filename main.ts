// Calm-cross: hold a symbol only while its fast EMA sits above its slow EMA,
// and shrink the position when hourly returns get jumpy. Flat is the default;
// this is downside insurance, not a return engine.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const FAST = 8;
const SLOW = 24;
const FULL_WEIGHT = 0.23; // under the 25% per-symbol cap
const CHURN_BAND = 0.035; // fees punish fiddling; only move on real drift

interface Track {
  closes: number[];
  fastEma: number;
  slowEma: number;
}

const tracks = new Map<string, Track>();

function pushClose(symbol: string, close: number): Track {
  let t = tracks.get(symbol);
  if (!t) {
    t = { closes: [], fastEma: close, slowEma: close };
    tracks.set(symbol, t);
  }
  t.closes.push(close);
  if (t.closes.length > 96) t.closes.shift();
  t.fastEma += (2 / (FAST + 1)) * (close - t.fastEma);
  t.slowEma += (2 / (SLOW + 1)) * (close - t.slowEma);
  return t;
}

// Hourly log-return stdev over the last day, as a rough turbulence gauge.
function turbulence(t: Track): number {
  const window = t.closes.slice(-25);
  if (window.length < 8) return 0.01;
  const rets: number[] = [];
  for (let i = 1; i < window.length; i++) rets.push(Math.log(window[i]! / window[i - 1]!));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length;
  return Math.sqrt(variance);
}

function desiredWeight(t: Track): number {
  if (t.closes.length < SLOW) return 0;
  const last = t.closes[t.closes.length - 1]!;
  if (t.fastEma <= t.slowEma || last <= t.slowEma) return 0;
  const vol = turbulence(t);
  // Calm tape (~0.5%/h) gets full size; a 2%/h tape gets roughly half.
  const scale = Math.min(1, Math.max(0.35, 0.01 / Math.max(vol, 0.002)));
  return FULL_WEIGHT * scale;
}

await runBars({
  onBatch(state: BarsState, batch) {
    for (const bar of batch.bars) {
      const meta = state.symbols.get(bar.symbol);
      if (!meta) continue;
      pushClose(bar.symbol, Number(bar.c) / 10 ** meta.price_scale);
    }
    if (state.warmingUp) return [];

    const equity = Number(state.equity);
    if (equity <= 0) return [];

    // Normalize so simultaneous signals never ask for more cash than exists.
    const wants = new Map<string, number>();
    let totalWant = 0;
    for (const symbol of state.symbols.keys()) {
      const t = tracks.get(symbol);
      const w = t ? desiredWeight(t) : 0;
      wants.set(symbol, w);
      totalWant += w;
    }
    const shrink = totalWant > 0.95 ? 0.95 / totalWant : 1;

    const orders: OrderInput[] = [];
    // Sells first so exits are never starved by entries in the same reply.
    for (const [symbol, w] of wants) {
      const held = state.positions.get(symbol);
      const heldValue = held ? Number(state.value(symbol, held.qty)) : 0;
      const target = w * shrink * equity;
      if (held && held.qty > 0n && target < heldValue - CHURN_BAND * equity) {
        const sellFraction = target <= 0 ? 1 : 1 - target / heldValue;
        const qty = sellFraction >= 0.999 ? held.qty : (held.qty * BigInt(Math.floor(sellFraction * 10000))) / 10000n;
        if (qty > 0n) orders.push({ side: 'sell', symbol, qty, max_slippage_bps: 150 });
      }
    }
    let cashLeft = Number(state.cash);
    for (const [symbol, w] of wants) {
      const held = state.positions.get(symbol);
      const heldValue = held ? Number(state.value(symbol, held.qty)) : 0;
      const target = w * shrink * equity;
      const gap = target - heldValue;
      if (gap > CHURN_BAND * equity && cashLeft > 0) {
        const spend = Math.min(gap, cashLeft * 0.98, Number(state.weightRoom(symbol)));
        if (spend > equity * 0.005) {
          orders.push({ side: 'buy', symbol, notional_quote_units: BigInt(Math.floor(spend)), max_slippage_bps: 150 });
          cashLeft -= spend;
        }
      }
    }
    return orders;
  },
});
