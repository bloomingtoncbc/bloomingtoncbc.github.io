// Prints count_date=<COUNT_DATE> and run=<true|false> for the daily CBC Forecast workflow. run is true from 14 days
// before the count through the day before, by today's date in Central time.
// Usage: node scripts/forecast-day.mjs >> "$GITHUB_OUTPUT"
import { COUNT_DATE } from '../src/consts.ts';
import { isForecastDay } from '../src/scripts/cbcForecast.ts';

if (!/^\d{4}-\d{2}-\d{2}$/.test(COUNT_DATE)) {
	throw new Error(`forecast-day: COUNT_DATE must be YYYY-MM-DD, got ${COUNT_DATE}`);
}
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());

console.log(`count_date=${COUNT_DATE}`);
console.log(`run=${isForecastDay(COUNT_DATE, today)}`);
