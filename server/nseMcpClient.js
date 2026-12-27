// NSE India Capital Market MCP Client
// Endpoint: https://mcp.nseindia.in/cmmkt/mcp
// Caches live market quotes for 3.5 minutes (3-4 min delayed live feed)

const rawUrl = process.env.NSE_MCP_URL || 'https://mcp.nseindia.in/cmmkt/mcp';
const NSE_MCP_URL = rawUrl.replace(/^http:\/\//i, 'https://');
const NSE_CACHE_TTL = 210_000; // 3.5 minutes

const quoteCache = new Map();
let overviewCache = { data: null, ts: 0 };

async function callNseMcpTool(toolName, args = {}) {
  const res = await fetch(NSE_MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name: toolName, arguments: args }
    }),
    signal: AbortSignal.timeout(8000)
  });

  if (!res.ok) {
    throw new Error(`NSE MCP HTTP ${res.status}`);
  }

  const json = await res.json();
  if (json.error) {
    throw new Error(json.error.message || 'NSE MCP RPC error');
  }
  if (json.result?.isError) {
    const errText = json.result?.content?.[0]?.text || 'NSE MCP tool error';
    throw new Error(errText);
  }

  const text = json.result?.content?.[0]?.text;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

/**
 * Fetch a live NSE stock quote (cached 3.5 minutes)
 */
export async function getNseStockQuote(symbol) {
  const clean = String(symbol || '').toUpperCase().replace(/\.(NS|BO)$/i, '').trim();
  if (!clean) return null;

  const cached = quoteCache.get(clean);
  if (cached && Date.now() - cached.ts < NSE_CACHE_TTL) {
    return cached.data;
  }

  try {
    const res = await callNseMcpTool('cm_get_stock_quote', { symbol: clean });
    const s = res?.stock;
    if (!s || !s.lastTradedPrice) return null;

    const price = Number(s.lastTradedPrice) || 0;
    const previousClose = Number(s.preClosePrice) || price;
    const dayChange = Number(s.change) || (price - previousClose);
    const dayChangePct = Number(s.perChange) || (previousClose > 0 ? (dayChange / previousClose) * 100 : 0);

    const data = {
      symbol: s.symbol || clean,
      price,
      previousClose,
      openPrice: Number(s.openPrice) || price,
      highPrice: Number(s.highPrice) || price,
      lowPrice: Number(s.lowPrice) || price,
      dayChange: Math.round(dayChange * 100) / 100,
      dayChangePct: Math.round(dayChangePct * 100) / 100,
      volume: Number(s.volume) || 0,
      fiftyTwoWeekHigh: Number(s.fiftyTwoWeekHigh) || 0,
      fiftyTwoWeekLow: Number(s.fiftyTwoWeekLow) || 0,
      perChange30d: Number(s.perChange30d) || 0,
      latestTimestamp: s.latestTimestamp || res.updatedAt || '',
      currency: 'INR',
      exchange: 'NSE',
      name: s.symbol || clean,
      source: 'NSE MCP'
    };

    quoteCache.set(clean, { data, ts: Date.now() });
    return data;
  } catch (err) {
    console.error(`NSE MCP quote failed for ${clean}:`, err.message);
    if (cached?.data) return cached.data;
    return null;
  }
}

/**
 * Search NSE equity symbols via cm_get_equity_stocks
 */
export async function searchNseEquity(query) {
  const clean = String(query || '').toUpperCase().trim();
  if (!clean) return [];
  try {
    const res = await callNseMcpTool('cm_get_equity_stocks', { limit: 8, symbolFilter: clean });
    const list = res?.stocks || res?.data || [];
    if (!Array.isArray(list)) return [];
    return list.map(item => ({
      symbol: `${item.symbol}.NS`,
      name: item.companyName || item.name || item.symbol,
      exchange: 'NSE',
      type: 'EQUITY'
    }));
  } catch {
    return [];
  }
}

/**
 * Fetch NSE Market Overview: NIFTY 50, NIFTY BANK, INDIA VIX + Top Gainers & Losers
 * Cached for 3.5 minutes.
 */
export async function getNseMarketOverview() {
  if (overviewCache.data && Date.now() - overviewCache.ts < NSE_CACHE_TTL) {
    return overviewCache.data;
  }

  try {
    const [nifty, bankNifty, vix, gainers, losers] = await Promise.allSettled([
      callNseMcpTool('cm_get_index_quote', { indexName: 'NIFTY 50' }),
      callNseMcpTool('cm_get_index_quote', { indexName: 'NIFTY BANK' }),
      callNseMcpTool('cm_get_index_quote', { indexName: 'INDIA VIX' }),
      callNseMcpTool('nse_get_gainers', { limit: 5 }),
      callNseMcpTool('nse_get_losers', { limit: 5 })
    ]);

    const extractIdx = (settled) => {
      if (settled.status !== 'fulfilled' || !settled.value) return null;
      const v = settled.value.index || settled.value;
      return {
        name: v.indexName || v.name || '',
        last: Number(v.last || v.indexValue || v.lastPrice || 0),
        perChange: Number(v.percChange || v.perChange || v.pChange || 0)
      };
    };

    const extractMovers = (settled) => {
      if (settled.status !== 'fulfilled' || !settled.value) return [];
      const arr = settled.value.gainers || settled.value.losers || settled.value.stocks || settled.value.data || [];
      return Array.isArray(arr) ? arr.slice(0, 5).map(s => ({
        symbol: s.symbol,
        ltp: Number(s.ltp || s.lastTradedPrice || s.lastPrice || 0),
        perChange: Number(s.perChange || s.pChange || s.netPrice || 0)
      })) : [];
    };

    const data = {
      source: 'NSE MCP (3-4m cached)',
      updatedAt: new Date().toISOString(),
      indices: [extractIdx(nifty), extractIdx(bankNifty), extractIdx(vix)].filter(Boolean),
      topGainers: extractMovers(gainers),
      topLosers: extractMovers(losers)
    };

    overviewCache = { data, ts: Date.now() };
    return data;
  } catch (err) {
    console.error('NSE MCP overview error:', err.message);
    return overviewCache.data || null;
  }
}
