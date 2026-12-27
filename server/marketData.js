// Live Market Data — NSE India MCP (3-4 min cached live feed) + Yahoo Finance fallback
import { getNseStockQuote, searchNseEquity } from './nseMcpClient.js';

const CACHE = new Map();
const CACHE_TTL = 210_000; // 3.5 minutes (3-4 min delayed live feed)

// Yahoo Finance symbol mapping
function toYahooSymbol(symbol, exchange) {
  const s = symbol.toUpperCase().replace(/\s/g, '');
  if (exchange === 'NSE') return `${s}.NS`;
  if (exchange === 'BSE') return `${s}.BO`;
  // US stocks (NYSE/NASDAQ) — use symbol as-is
  return s;
}

async function fetchYahoo(yahooSymbol) {
  const cached = CACHE.get(yahooSymbol);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;

  const endpoints = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=5d`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=5d`
  ];

  let lastErr = null;
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(8000)
      });

      if (!res.ok) throw new Error(`Yahoo API ${res.status}`);
      const json = await res.json();
      const result = json.chart?.result?.[0];
      if (!result) throw new Error('No data');

      const meta = result.meta;
      const quotes = result.indicators?.quote?.[0];

      // Build 5-day mini sparkline data
      const sparkline = [];
      if (quotes?.close) {
        for (let i = 0; i < quotes.close.length; i++) {
          if (quotes.close[i] != null) sparkline.push(quotes.close[i]);
        }
      }

      const currentPrice = meta.regularMarketPrice || meta.chartPreviousClose || meta.previousClose || sparkline[sparkline.length - 1] || 0;
      const previousClose = meta.chartPreviousClose || meta.previousClose || currentPrice;
      const dayChange = currentPrice - previousClose;
      const dayChangePct = previousClose > 0 ? (dayChange / previousClose) * 100 : 0;
      const currency = meta.currency || 'INR';

      const data = {
        symbol: meta.symbol, price: currentPrice, previousClose,
        dayChange: Math.round(dayChange * 100) / 100,
        dayChangePct: Math.round(dayChangePct * 100) / 100,
        currency, sparkline,
        name: meta.shortName || meta.symbol,
        exchange: meta.exchangeName || ''
      };

      CACHE.set(yahooSymbol, { data, ts: Date.now() });
      return data;
    } catch (err) {
      lastErr = err;
    }
  }

  console.error(`Market data error for ${yahooSymbol}:`, lastErr?.message);
  if (cached?.data) return cached.data;
  return { symbol: yahooSymbol, price: 0, dayChange: 0, dayChangePct: 0, error: lastErr?.message || 'Fetch failed' };
}

/**
 * Compute technical Buy / Hold / Sell probability breakdown (sums to 100%)
 * Uses 52-week range position, 30-day momentum, intraday change, and user's P&L.
 */
export function computeTradeSignal(holding, market, livePrice, pnlPct) {
  let buyScore = 30;
  let holdScore = 40;
  let sellScore = 30;
  const reasons = [];

  const high52 = Number(market.fiftyTwoWeekHigh) || 0;
  const low52 = Number(market.fiftyTwoWeekLow) || 0;
  if (high52 > low52 && livePrice > 0) {
    const rangePos = ((livePrice - low52) / (high52 - low52)) * 100;
    if (rangePos <= 35) {
      buyScore += 22;
      sellScore -= 12;
      reasons.push(`Near 52W support (${Math.round(rangePos)}% of range)`);
    } else if (rangePos >= 80) {
      sellScore += 20;
      buyScore -= 12;
      reasons.push(`Near 52W high (${Math.round(rangePos)}% of range)`);
    } else {
      holdScore += 10;
      reasons.push(`Mid 52W range (${Math.round(rangePos)}%)`);
    }
  }

  const chg30d = Number(market.perChange30d);
  if (Number.isFinite(chg30d) && chg30d !== 0) {
    if (chg30d > 5) {
      buyScore += 10;
      holdScore += 5;
      reasons.push(`+${chg30d.toFixed(1)}% 30D momentum`);
    } else if (chg30d < -7) {
      buyScore += 8; // dip-buying opportunity vs trend weakness
      sellScore += 6;
      reasons.push(`${chg30d.toFixed(1)}% 30D pullback`);
    }
  }

  if (pnlPct >= 20) {
    sellScore += 18;
    buyScore -= 8;
    reasons.push(`+${pnlPct.toFixed(1)}% profit (partial booking zone)`);
  } else if (pnlPct <= -12) {
    buyScore += 8;
    holdScore += 8;
    reasons.push(`${pnlPct.toFixed(1)}% below avg buy`);
  } else {
    holdScore += 8;
  }

  const dayPct = Number(market.dayChangePct) || 0;
  if (dayPct <= -2.5) {
    buyScore += 6;
  } else if (dayPct >= 3.5) {
    sellScore += 6;
  }

  buyScore = Math.max(5, buyScore);
  holdScore = Math.max(5, holdScore);
  sellScore = Math.max(5, sellScore);
  const total = buyScore + holdScore + sellScore;

  const buyProb = Math.round((buyScore / total) * 100);
  const sellProb = Math.round((sellScore / total) * 100);
  const holdProb = Math.max(0, 100 - buyProb - sellProb);

  let action = 'HOLD';
  let confidence = holdProb;
  if (buyProb > holdProb && buyProb >= sellProb) {
    action = 'BUY';
    confidence = buyProb;
  } else if (sellProb > holdProb && sellProb > buyProb) {
    action = 'SELL';
    confidence = sellProb;
  }

  return {
    action,
    confidence,
    buyProb,
    holdProb,
    sellProb,
    reason: reasons.slice(0, 2).join(' • ') || 'Balanced risk/reward at current price'
  };
}

/**
 * Get live prices for multiple holdings (NSE MCP primary for NSE, Yahoo Finance fallback)
 * Returns: array of { ...holding, livePrice, dayChange, dayChangePct, currentValue, pnl, pnlPct, signal }
 */
export async function getLivePrices(holdings) {
  return Promise.all(holdings.map(async (h) => {
    let market = null;
    const ex = String(h.exchange || 'NSE').toUpperCase();

    if (ex === 'NSE') {
      market = await getNseStockQuote(h.symbol);
    }

    if (!market || !market.price) {
      const yahooSym = toYahooSymbol(h.symbol, h.exchange);
      market = await fetchYahoo(yahooSym);
    }

    const livePrice = market.price || h.avg_buy_price;
    const currentValue = livePrice * h.quantity;
    const investedValue = h.avg_buy_price * h.quantity;
    const pnl = currentValue - investedValue;
    const pnlPct = investedValue > 0 ? (pnl / investedValue) * 100 : 0;
    const signal = computeTradeSignal(h, market, livePrice, pnlPct);

    return {
      ...h,
      livePrice: Math.round(livePrice * 100) / 100,
      dayChange: market.dayChange || 0,
      dayChangePct: market.dayChangePct || 0,
      currentValue: Math.round(currentValue * 100) / 100,
      investedValue: Math.round(investedValue * 100) / 100,
      pnl: Math.round(pnl * 100) / 100,
      pnlPct: Math.round(pnlPct * 100) / 100,
      fiftyTwoWeekHigh: market.fiftyTwoWeekHigh || null,
      fiftyTwoWeekLow: market.fiftyTwoWeekLow || null,
      perChange30d: market.perChange30d ?? null,
      dataSource: market.source || 'Yahoo Finance',
      marketTimestamp: market.latestTimestamp || null,
      signal,
      sparkline: market.sparkline || [],
      marketName: market.name || h.symbol,
      currency: market.currency || 'INR',
      priceError: market.error || null
    };
  }));
}

/**
 * Search for a stock symbol
 */
export async function searchSymbol(query) {
  const endpoints = [
    `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0`,
    `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0`
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
      });
      if (res.ok) {
        const json = await res.json();
        const quotes = json.quotes || [];
        if (quotes.length > 0) {
          return quotes.map(q => ({
            symbol: q.symbol,
            name: q.shortname || q.longname || q.symbol,
            exchange: q.exchange,
            type: q.quoteType
          }));
        }
      }
    } catch { /* try next endpoint */ }
  }
  return searchNseEquity(query);
}
