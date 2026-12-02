// EXTERNAL API CALL (IS 403 requirement).
// Work in the Solomon Islands is paid for in Solomon Islands dollars (SBD) but
// most donors think in US dollars, so the Accountability page shows a live
// exchange rate from open.er-api.com (free, no API key).
// The rate is cached for 12 hours, and if the API is down we fall back
// to a recent fixed rate and SAY so on the page — the page never breaks.
const FALLBACK = { usdToSbd: 8.4, source: 'fallback', asOf: null };
let cache = null;

async function getUsdToSbd() {
  if (cache && Date.now() - cache.fetchedAt < 12 * 60 * 60 * 1000) return cache.value;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);   // never hold the page hostage
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: ctrl.signal });
    clearTimeout(timer);
    const data = await res.json();
    const rate = data?.rates?.SBD;
    if (!rate) throw new Error('No SBD rate in response');
    const value = { usdToSbd: rate, source: 'live', asOf: data.time_last_update_utc };
    cache = { value, fetchedAt: Date.now() };
    return value;
  } catch (err) {
    console.warn('FX API unavailable, using fallback rate:', err.message);
    return FALLBACK;
  }
}
module.exports = { getUsdToSbd };
