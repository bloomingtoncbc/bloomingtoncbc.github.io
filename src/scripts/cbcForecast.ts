import type { Staffing } from '../data/areaStaffing';
import { isKnownTerm, termWords } from './weatherTerms.ts';

export type Band = 'likely' | 'possible' | 'long_shot' | 'unlikely';
export type ShownBand = Exclude<Band, 'unlikely'>;

export type MouStatus = 'plain' | 'occasional' | 'rare' | 'first';

export interface SpeciesNumber {
	readonly typical: number;
	readonly range_80: readonly [number, number];
}

export interface PushPart {
	readonly forecast: number;
	readonly at_mean: number;
	readonly adjusted_p_value: number | null;
	readonly clear: boolean | null;
}

/** One weather input's push: the chance and number with this year's forecast, and with that input at the region's mean. */
export interface WeatherPush {
	readonly input: string;
	readonly chance: PushPart | null;
	readonly number: PushPart | null;
}

export interface SpeciesChance {
	readonly species: string;
	readonly chance: number;
	readonly band: Band;
	readonly seen_recently?: boolean;
	readonly number?: SpeciesNumber | null;
	readonly mou_status?: MouStatus | null;
	/** Absent in a forecast made before pushes, null for a species not on the pooled fit. */
	readonly weather_pushes?: readonly WeatherPush[] | null;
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

export interface Turnout {
	readonly counters: number;
	readonly text: string;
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
		readonly count_year: number;
	};
	readonly long_range: { readonly note: string } | null;
	readonly turnout: Turnout;
	readonly method_url: string;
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
	if (data.attribution?.some((line) => !KNOWN_SOURCES.some((source) => mentionsAny(line, source.credits)))) {
		throw new ForecastFormatError('attribution');
	}
	if (data.added_inputs !== undefined && !(Array.isArray(data.added_inputs) && data.added_inputs.every(isAddedInput))) {
		throw new ForecastFormatError('added_inputs');
	}
	if (!(data.long_range === null || (isRecord(data.long_range) && typeof data.long_range.note === 'string'))) {
		throw new ForecastFormatError('long_range');
	}
	if (!(isRecord(data.turnout) && typeof data.turnout.counters === 'number' && typeof data.turnout.text === 'string')) {
		throw new ForecastFormatError('turnout');
	}
	if (!(typeof data.method_url === 'string' && data.method_url.startsWith('https://'))) {
		throw new ForecastFormatError('method_url');
	}
	return data as unknown as CbcForecast;
}

// The forecast refuses a count that is past, and its longer-range weather reaches the end of count day only 14 days
// out.
const FORECAST_LEAD_DAYS = 14;
const DAY_MS = 86_400_000;

function utcNoon(dateIso: string): number {
	const [year, month, day] = dateIso.split('-').map(Number);
	return Date.UTC(year, month - 1, day, 12);
}

/** The first day the forecast can be made: 14 days before the count. */
export function forecastReadyDateIso(countDate: string): string {
	return new Date(utcNoon(countDate) - FORECAST_LEAD_DAYS * DAY_MS).toISOString().slice(0, 10);
}

/** Whether the forecast can be made on `todayIso`: from 14 days before the count through count day. */
export function isForecastDay(countDate: string, todayIso: string): boolean {
	const daysBefore = Math.round((utcNoon(countDate) - utcNoon(todayIso)) / DAY_MS);
	return daysBefore >= 0 && daysBefore <= FORECAST_LEAD_DAYS;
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

// The forecast's own cutoffs, so the page and its sentences agree on what reads as no snow.
const NO_SNOW_IN = 0.5;
const TRACE_IN = 0.05;

/** Snow on the ground as counters would say it: "No snow on the ground" at 0.5 in or less, with a trace or the depth. */
export function snowOnGround(depthIn: number): string {
	if (Math.round(depthIn * 10) / 10 > NO_SNOW_IN) return `${depthIn.toFixed(1)} in`;
	if (depthIn <= 0) return 'No snow on the ground';
	return `No snow on the ground (${depthIn < TRACE_IN ? 'a trace' : `${depthIn.toFixed(1)} in`})`;
}

/** @returns the low and high of a staffing range like '39–43', or a single number as both. */
function peopleRange(people: string): readonly [number, number] {
	const [low, high = low] = people.split('–').map(Number);
	return [low, high];
}

/** How the expected counters compare with the circle's minimum and ideal staffing. */
export function turnoutAgainstStaffing(counters: number, staffing: { readonly minimum: Staffing; readonly ideal: Staffing }): string {
	const [minimumLow, minimumHigh] = peopleRange(staffing.minimum.people);
	const [idealLow, idealHigh] = peopleRange(staffing.ideal.people);
	const minimum = `the minimum of ${staffing.minimum.people} field counters`;
	const ideal = `the ideal of ${staffing.ideal.people}`;
	if (counters < minimumLow) return `That's fewer than ${minimum} the staffing guide calls for, and well short of ${ideal}.`;
	if (counters <= minimumHigh) return `That's about ${minimum} the staffing guide calls for, short of ${ideal}.`;
	if (counters < idealLow) return `That's more than ${minimum} the staffing guide calls for, but short of ${ideal}.`;
	if (counters <= idealHigh) return `That's within ${ideal} field counters the staffing guide calls for.`;
	return `That's more than ${ideal} field counters the staffing guide calls for.`;
}

/** A bird count as counters would say it: whole birds from 10 up, one decimal below, so a typical 0.4 doesn't read as 0. */
function birdCount(count: number): string {
	return new Intl.NumberFormat('en-US', { maximumFractionDigits: count < 10 ? 1 : 0 }).format(count);
}

/** The typical number and its likely range, or why a species seen on too few past counts has none. */
export function typicalNumber(number: SpeciesNumber | null | undefined): string {
	if (!number) return 'too few past counts for a number';
	const [low, high] = number.range_80;
	return `${birdCount(number.typical)} (${birdCount(low)} to ${birdCount(high)})`;
}

// Smaller pushes are left out to keep the list readable. The forecast rounds a chance to thousandths and a number to
// tenths, so the cutoffs compare whole thousandths and tenths, and a change of exactly 1 point or 5% stays in.
const MIN_CHANCE_THOUSANDTHS = 10;
const MIN_NUMBER_PARTS = 20;

type PushKind = 'chance' | 'number';

interface ShownPushPart {
	readonly kind: PushKind;
	readonly text: string;
	readonly isStrongLink: boolean;
}

export interface ShownPush {
	readonly name: string;
	readonly average: string;
	readonly parts: readonly string[];
	/**
	 * "strong link" when every part shown has a strong link to the weather, "strong link for the chance" or "for the
	 * number" when one does, else null.
	 */
	readonly strongLink: string | null;
}

function chancePart(part: PushPart | null): ShownPushPart | null {
	if (!part) return null;
	const change = Math.abs(Math.round(part.forecast * 1000) - Math.round(part.at_mean * 1000));
	const [forecast, atMean] = [chancePercent(part.forecast), chancePercent(part.at_mean)];
	if (change < MIN_CHANCE_THOUSANDTHS || forecast === atMean) return null;
	return { kind: 'chance', text: `${forecast} chance instead of ${atMean}`, isStrongLink: part.clear === true };
}

function numberPart(part: PushPart | null): ShownPushPart | null {
	if (!part) return null;
	const change = Math.abs(Math.round(part.forecast * 10) - Math.round(part.at_mean * 10));
	const [forecast, atMean] = [birdCount(part.forecast), birdCount(part.at_mean)];
	if (change * MIN_NUMBER_PARTS < Math.round(part.at_mean * 10) || forecast === atMean) return null;
	return {
		kind: 'number',
		text: `about ${forecast} counted instead of ${atMean}`,
		isStrongLink: part.clear === true,
	};
}

function strongLinkLabel(parts: readonly ShownPushPart[]): string | null {
	const linked = parts.filter((part) => part.isStrongLink);
	if (linked.length === 0) return null;
	return linked.length === parts.length ? 'strong link' : `strong link for the ${linked[0].kind}`;
}

/**
 * The weather inputs that move a species this year by at least 1 point in the chance or 5% in the number, those
 * with a strong link first; empty for a species with none, or not on the pooled fit.
 */
export function shownPushes(species: SpeciesChance): readonly ShownPush[] {
	const shown = (species.weather_pushes ?? []).flatMap((push) => {
		const parts = [chancePart(push.chance), numberPart(push.number)].filter((part) => part !== null);
		if (parts.length === 0) return [];
		const { name, average } = termWords(push.input);
		return [{ name, average, parts: parts.map((part) => part.text), strongLink: strongLinkLabel(parts) }];
	});
	return shown.toSorted((a, b) => Number(b.strongLink !== null) - Number(a.strongLink !== null));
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
	readonly license?: { readonly name: string; readonly url: string };
	readonly publisher?: { readonly name: string; readonly url: string };
	readonly citation?: string;
}

interface KnownSource extends ForecastSource {
	/** Text in the attribution line that credits this source. */
	readonly credits: readonly string[];
	/** Text in the name of an input this source supplies, for a source with no credit line of its own. */
	readonly inputs?: readonly string[];
	/** How the source's requested citation begins in the attribution, for a source that asks to be cited. */
	readonly citationStart?: string;
}

function mentionsAny(text: string, needles: readonly string[]): boolean {
	return needles.some((needle) => text.toLowerCase().includes(needle));
}

// Only these sources are named on the page, so the page words each one itself, and a credit line the catalog doesn't
// know fails the build instead of going uncredited.
const KNOWN_SOURCES: readonly KnownSource[] = [
	// Audubon's data terms ask for this credit line word for word, its citation, and links to both of its sites.
	{
		name: 'Audubon Christmas Bird Count',
		url: 'https://www.christmasbirdcount.org',
		contributes:
			"Every past Bloomington count in Audubon's data: which species each count found, how many of each it found, and how many people counted. The base of every chance and number. CBC data assets are provided by the National Audubon Society and through the generous efforts of Birds Canada and countless volunteers across the Western Hemisphere.",
		role: 'chances',
		publisher: { name: 'National Audubon Society', url: 'https://www.audubon.org' },
		credits: ['christmasbirdcount.org', 'national audubon society'],
		citationStart: 'National Audubon Society (',
	},
	{
		name: "The MOU's published CBC results",
		url: 'https://moumn.org/CBC/',
		contributes:
			"Bloomington counts newer than Audubon's data. A supplement to Audubon's data.",
		role: 'chances',
		credits: ['moumn.org'],
	},
	{
		name: 'Airport weather from the Iowa Environmental Mesonet',
		url: 'https://mesonet.agron.iastate.edu',
		contributes:
			'Weather on each past count day and the two weeks before, used to learn how weather changed what past counts found.',
		role: 'tested',
		credits: ['observed weather courtesy of the iowa environmental mesonet'],
	},
	{
		name: 'Daily temperature from the Iowa Environmental Mesonet',
		url: 'https://mesonet.agron.iastate.edu/iemre/',
		contributes: "Each day's temperature over the four weeks before the count, used to estimate how frozen the lakes and ponds will be.",
		role: 'tested',
		credits: ['iemre'],
	},
	{
		name: 'The National Weather Service forecast',
		url: 'https://www.weather.gov',
		contributes: "This year's count-day weather.",
		role: 'tested',
		credits: ['weather.gov'],
	},
	{
		name: 'The Open-Meteo forecast',
		url: 'https://open-meteo.com',
		contributes: 'Count-day weather past the end of the National Weather Service forecast, for a count more than about a week out.',
		role: 'tested',
		license: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
		credits: ['open-meteo.com'],
	},
	{
		name: 'USGS river gauges',
		url: 'https://waterdata.usgs.gov',
		contributes: 'How much water the Minnesota and Mississippi Rivers carry, and how this year compares with past counts.',
		role: 'tested',
		credits: ['usgs'],
	},
	{
		name: 'Minnesota DNR lake freeze-up records',
		url: 'https://www.dnr.state.mn.us/ice_in/index.html',
		contributes: 'How many of the tracked metro lakes had frozen by count day, compared with past counts.',
		role: 'tested',
		credits: ['department of natural resources', 'dnr.state.mn.us'],
	},
	{
		name: 'Snow depth up north',
		url: 'https://mesonet.agron.iastate.edu',
		contributes: 'Snow on the ground in northern Minnesota, compared with past counts.',
		role: 'tested',
		credits: [],
		inputs: ['north_snow'],
	},
	{
		name: 'eBird',
		url: 'https://ebird.org',
		contributes: 'Who has seen what inside the count circle in the last 7 days.',
		role: 'context',
		credits: ['ebird.org'],
	},
	{
		name: "The Finch Research Network's Winter Finch Forecast",
		url: 'https://finchnetwork.org',
		contributes: "This winter's outlook for finches and other birds that move south in some years and not others.",
		role: 'context',
		credits: ['finchnetwork.org'],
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
	return KNOWN_SOURCES.filter(
		(source) =>
			attribution.some((line) => mentionsAny(line, source.credits)) ||
			inputNames.some((name) => mentionsAny(name, source.inputs ?? [])),
	).map(({ credits: _, inputs: __, citationStart, ...source }) => {
		const citation = citationStart && attribution.find((line) => line.startsWith(citationStart));
		return citation ? { ...source, citation } : source;
	});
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

// The page prints the number and the pushes, so a malformed one must fail the build, not render as NaN.
function isSpecies(species: unknown): boolean {
	if (!isRecord(species)) return false;
	const { number, weather_pushes: pushes } = species;
	const isNumber =
		number == null ||
		(isRecord(number) &&
			typeof number.typical === 'number' &&
			Array.isArray(number.range_80) &&
			number.range_80.length === 2 &&
			number.range_80.every((n) => typeof n === 'number'));
	return isNumber && (pushes == null || (Array.isArray(pushes) && pushes.every(isPush)));
}

function isPush(push: unknown): boolean {
	return (
		isRecord(push) &&
		typeof push.input === 'string' &&
		isKnownTerm(push.input) &&
		(push.chance === null || isPushPart(push.chance)) &&
		(push.number === null || isPushPart(push.number))
	);
}

function isPushPart(part: unknown): boolean {
	return (
		isRecord(part) &&
		typeof part.forecast === 'number' &&
		typeof part.at_mean === 'number' &&
		(part.adjusted_p_value === null || typeof part.adjusted_p_value === 'number') &&
		(part.clear === null || typeof part.clear === 'boolean')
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
