export type Band = 'likely' | 'possible' | 'long_shot' | 'unlikely';
export type ShownBand = Exclude<Band, 'unlikely'>;

export type MouStatus = 'plain' | 'occasional' | 'rare' | 'first';

export interface SpeciesNumber {
	readonly typical: number;
	readonly range_80: readonly [number, number];
}

export interface SpeciesChance {
	readonly species: string;
	readonly chance: number;
	readonly band: Band;
	readonly model: string;
	readonly seen_recently?: boolean;
	readonly number?: SpeciesNumber | null;
	readonly mou_status?: MouStatus | null;
}

export interface DiscussionLine {
	readonly input?: string;
	readonly text: string;
}

export interface WeatherDiscussion {
	readonly conditions: readonly DiscussionLine[];
	readonly what_the_counts_show: { readonly text: string } | null;
	readonly what_the_numbers_show?: readonly DiscussionLine[];
	readonly general_context: readonly DiscussionLine[];
}

export interface AddedInput {
	readonly name: string;
	readonly value: number | null;
	readonly species: number;
	readonly number_species: number;
}

export interface IrruptionOutlook {
	readonly source: string;
	readonly links: readonly { readonly title: string; readonly url: string }[];
	readonly summary: string;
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
	readonly added_inputs?: readonly AddedInput[];
	readonly species: readonly SpeciesChance[];
	readonly total: {
		readonly expected: number;
		readonly range_80: readonly [number, number];
		readonly history_average: number;
		readonly held_out_years: number;
		readonly mean_absolute_error: { readonly forecast: number; readonly history: number };
	};
	readonly ebird: { readonly unmatched_names: readonly string[] } | null;
	readonly weather_discussion?: WeatherDiscussion;
	readonly irruption_outlook?: IrruptionOutlook | null;
	readonly worth_noting?: { readonly items: readonly string[] };
	readonly attribution?: readonly string[];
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
	if (!Array.isArray(data.species) || !data.species.every(isSpecies)) throw new ForecastFormatError('species');
	if (!isRecord(data.inputs)) throw new ForecastFormatError('inputs');
	if (!isTotal(data.total)) throw new ForecastFormatError('total');
	if (data.weather_discussion !== undefined && !isDiscussion(data.weather_discussion)) {
		throw new ForecastFormatError('weather_discussion');
	}
	if (data.worth_noting !== undefined && !(isRecord(data.worth_noting) && isStringArray(data.worth_noting.items))) {
		throw new ForecastFormatError('worth_noting');
	}
	if (data.irruption_outlook != null && !isOutlook(data.irruption_outlook)) throw new ForecastFormatError('irruption_outlook');
	if (data.attribution !== undefined && !isStringArray(data.attribution)) throw new ForecastFormatError('attribution');
	if (data.added_inputs !== undefined && !(Array.isArray(data.added_inputs) && data.added_inputs.every(isAddedInput))) {
		throw new ForecastFormatError('added_inputs');
	}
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

const MODEL_LABELS: Readonly<Record<string, string>> = {
	found_rate: 'found rate',
	weather: 'weather',
	without_weather: 'without weather',
};

export function modelLabel(model: string): string {
	return MODEL_LABELS[model] ?? model.replaceAll('_', ' ');
}

/** A bird count as counters would say it: whole birds from 10 up, one decimal below, so a typical 0.4 doesn't read as 0. */
function birdCount(count: number): string {
	return new Intl.NumberFormat('en-US', { maximumFractionDigits: count < 10 ? 1 : 0 }).format(count);
}

/** The typical number and its 80% range, or empty for a species seen on too few past counts to have one. */
export function typicalNumber(number: SpeciesNumber | null | undefined): string {
	if (!number) return '';
	const [low, high] = number.range_80;
	return `${birdCount(number.typical)} (${birdCount(low)} to ${birdCount(high)})`;
}

const MOU_MARKS: Readonly<Partial<Record<MouStatus, string>>> = {
	rare: 'rare',
	first: 'first record',
};

/** The mark shown next to a species the MOU marks rare or a first record for the circle; null for any other. */
export function mouMark(status: MouStatus | null | undefined): string | null {
	return (status && MOU_MARKS[status]) ?? null;
}

export type SourceRole = 'chances' | 'tested' | 'context';

export interface ForecastSource {
	readonly name: string;
	readonly url: string;
	readonly contributes: string;
	readonly role: SourceRole;
}

interface KnownSource extends ForecastSource {
	readonly isUsedBy: (attribution: readonly string[], inputNames: readonly string[]) => boolean;
}

const creditMentions =
	(...needles: readonly string[]) =>
	(attribution: readonly string[]): boolean =>
		attribution.some((line) => needles.some((needle) => line.toLowerCase().includes(needle)));

// Only these sources are named on the page, so a credit line the catalog doesn't know never reaches public text.
const KNOWN_SOURCES: readonly KnownSource[] = [
	{
		name: "The MOU's published CBC results",
		url: 'https://moumn.org/CBC/',
		contributes:
			'Every past Bloomington count: which species were found, how many of each, how many people counted, and which species it marks rare or a first record. The base of every chance and number.',
		role: 'chances',
		isUsedBy: creditMentions('moumn.org'),
	},
	{
		name: 'Airport weather from the Iowa Environmental Mesonet',
		url: 'https://mesonet.agron.iastate.edu',
		contributes:
			'Weather on each past count day and the two weeks before, used to learn how weather changed what past counts found.',
		role: 'tested',
		isUsedBy: creditMentions('mesonet.agron.iastate.edu'),
	},
	{
		name: 'The National Weather Service forecast',
		url: 'https://www.weather.gov',
		contributes: "This year's count-day weather.",
		role: 'tested',
		isUsedBy: creditMentions('weather.gov'),
	},
	{
		name: 'USGS river gauges',
		url: 'https://waterdata.usgs.gov',
		contributes: 'How much water the Minnesota and Mississippi Rivers carry, and how this year compares with past counts.',
		role: 'tested',
		isUsedBy: creditMentions('usgs'),
	},
	{
		name: 'Minnesota DNR lake freeze-up records',
		url: 'https://www.dnr.state.mn.us/ice_in/index.html',
		contributes: 'How many of the tracked metro lakes had frozen by count day, compared with past counts.',
		role: 'tested',
		isUsedBy: creditMentions('department of natural resources', 'dnr.state.mn.us'),
	},
	{
		name: 'Snow depth up north',
		url: 'https://mesonet.agron.iastate.edu',
		contributes: 'Snow on the ground in northern Minnesota, compared with past counts.',
		role: 'tested',
		isUsedBy: (_attribution, inputNames) => inputNames.some((name) => name.includes('north_snow')),
	},
	{
		name: 'eBird',
		url: 'https://ebird.org',
		contributes: 'Who has seen what inside the count circle in the last 7 days.',
		role: 'context',
		isUsedBy: creditMentions('ebird.org'),
	},
	{
		name: "The Finch Research Network's Winter Finch Forecast",
		url: 'https://finchnetwork.org',
		contributes: "This winter's outlook for finches and other birds that move south in some years and not others.",
		role: 'context',
		isUsedBy: creditMentions('finchnetwork.org'),
	},
];

/** The sources this forecast credits, in the order the page explains them; empty for a forecast with no attribution. */
export function forecastSources(forecast: CbcForecast): readonly ForecastSource[] {
	const attribution = forecast.attribution ?? [];
	const discussion = forecast.weather_discussion;
	const lines = discussion ? [...thisYearLines(discussion), ...discussion.general_context] : [];
	const usedAddedInputs = (forecast.added_inputs ?? []).filter(
		(added) => added.value !== null && added.species + added.number_species > 0,
	);
	const inputNames = [
		...Object.keys(forecast.inputs),
		...usedAddedInputs.map((added) => added.name),
		...lines.flatMap((line) => line.input ?? []),
	];
	return KNOWN_SOURCES.filter((source) => source.isUsedBy(attribution, inputNames)).map(
		({ isUsedBy: _, ...source }) => source,
	);
}

const NOT_THIS_YEAR_LISTS: ReadonlySet<string> = new Set(['conditions', 'what_the_numbers_show', 'general_context']);

/**
 * How this year compares with past counts: `conditions` first, then every other list of lines the discussion
 * carries, such as river gauges, so a list the forecast adds later shows without a page change.
 */
export function thisYearLines(discussion: WeatherDiscussion): readonly DiscussionLine[] {
	const added = Object.entries(discussion)
		.filter(([key, value]) => !NOT_THIS_YEAR_LISTS.has(key) && Array.isArray(value))
		.flatMap(([, value]) => value as readonly DiscussionLine[]);
	return [...discussion.conditions, ...added];
}

// The numbers the page prints directly; a missing one would render as NaN or blank, not fail.
function isTotal(total: unknown): boolean {
	return (
		isRecord(total) &&
		Array.isArray(total.range_80) &&
		[total.expected, total.history_average, total.held_out_years].every((n) => typeof n === 'number')
	);
}

// The page prints the number, so a malformed one must fail the build, not render as NaN.
function isSpecies(species: unknown): boolean {
	if (!isRecord(species)) return false;
	const { number } = species;
	return (
		number == null ||
		(isRecord(number) &&
			typeof number.typical === 'number' &&
			Array.isArray(number.range_80) &&
			number.range_80.length === 2 &&
			number.range_80.every((n) => typeof n === 'number'))
	);
}

function isAddedInput(added: unknown): boolean {
	return (
		isRecord(added) &&
		typeof added.name === 'string' &&
		(added.value === null || typeof added.value === 'number') &&
		typeof added.species === 'number' &&
		typeof added.number_species === 'number'
	);
}

function isDiscussion(discussion: unknown): boolean {
	return (
		isRecord(discussion) &&
		Array.isArray(discussion.conditions) &&
		Array.isArray(discussion.general_context) &&
		(discussion.what_the_numbers_show === undefined || Array.isArray(discussion.what_the_numbers_show)) &&
		Object.values(discussion).every((value) => !Array.isArray(value) || isLines(value)) &&
		(discussion.what_the_counts_show === null ||
			(isRecord(discussion.what_the_counts_show) && typeof discussion.what_the_counts_show.text === 'string'))
	);
}

function isOutlook(outlook: unknown): boolean {
	return (
		isRecord(outlook) &&
		typeof outlook.summary === 'string' &&
		typeof outlook.source === 'string' &&
		Array.isArray(outlook.links) &&
		outlook.links.every((link) => isRecord(link) && typeof link.title === 'string' && typeof link.url === 'string')
	);
}

function isLines(lines: readonly unknown[]): boolean {
	return lines.every(
		(line) =>
			isRecord(line) && typeof line.text === 'string' && (line.input === undefined || typeof line.input === 'string'),
	);
}

function isStringArray(value: unknown): value is readonly string[] {
	return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
