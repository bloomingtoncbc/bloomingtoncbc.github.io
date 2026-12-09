export type Band = 'likely' | 'possible' | 'long_shot' | 'unlikely';
export type ShownBand = Exclude<Band, 'unlikely'>;

export interface SpeciesChance {
	readonly species: string;
	readonly chance: number;
	readonly band: Band;
	readonly model: string;
	readonly seen_recently?: boolean;
}

export interface ForecastInput {
	readonly value: number;
	readonly source: string;
}

export interface CbcForecast {
	readonly circle: string;
	readonly date: string;
	readonly generated_at: string;
	readonly inputs: {
		readonly low_f: ForecastInput;
		readonly high_f: ForecastInput;
		readonly mean_wind_mph: ForecastInput;
		readonly precip_in: ForecastInput;
		readonly snow_depth_in: ForecastInput & {
			readonly observed_in: number;
			readonly observed_on: string;
			readonly forecast_snowfall_in: number;
		};
		readonly freezing_degree_days: ForecastInput & { readonly forecast_days: number };
		readonly participants: ForecastInput;
		readonly count_year: number;
	};
	readonly species: readonly SpeciesChance[];
	readonly total: {
		readonly expected: number;
		readonly range_80: readonly [number, number];
		readonly history_average: number;
		readonly held_out_years: number;
		readonly mean_absolute_error: { readonly forecast: number; readonly history: number };
	};
	readonly ebird: { readonly unmatched_names: readonly string[] } | null;
}

export class ForecastFormatError extends Error {
	readonly field: string;

	constructor(field: string) {
		super(`cbc-forecast.json: missing or malformed ${field}`);
		this.name = 'ForecastFormatError';
		this.field = field;
	}
}

export const SHOWN_BANDS: readonly ShownBand[] = ['likely', 'possible', 'long_shot'];

/**
 * @returns the forecast when the file is for this count, else null.
 * @throws ForecastFormatError: the file is for this count but lacks a field the page shows.
 */
export function forecastForCount(data: unknown, countDate: string): CbcForecast | null {
	if (!isRecord(data) || data.date !== countDate) return null;
	if (!Array.isArray(data.species)) throw new ForecastFormatError('species');
	if (!isRecord(data.inputs)) throw new ForecastFormatError('inputs');
	if (!isTotal(data.total)) throw new ForecastFormatError('total');
	return data as unknown as CbcForecast;
}

/** The first day the NWS 7-day forecast covers all of count day. */
export function forecastReadyDateIso(countDate: string): string {
	const [year, month, day] = countDate.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, day - 6, 12)).toISOString().slice(0, 10);
}

/** Shown bands, each sorted by chance, highest first, then by name. */
export function speciesByBand(species: readonly SpeciesChance[]): Record<ShownBand, SpeciesChance[]> {
	const sorted = [...species].sort((a, b) => b.chance - a.chance || a.species.localeCompare(b.species));
	return {
		likely: sorted.filter((s) => s.band === 'likely'),
		possible: sorted.filter((s) => s.band === 'possible'),
		long_shot: sorted.filter((s) => s.band === 'long_shot'),
	};
}

export function chancePercent(chance: number): string {
	return `${Math.round(chance * 100)}%`;
}

// The numbers the page prints directly; a missing one would render as NaN or blank, not fail.
function isTotal(total: unknown): boolean {
	return (
		isRecord(total) &&
		Array.isArray(total.range_80) &&
		[total.expected, total.history_average, total.held_out_years].every((n) => typeof n === 'number')
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
