import { isKnownTerm, termWords } from './weatherTerms.ts';

export type FindingDirection = 'more found' | 'fewer found' | 'more counted' | 'fewer counted';
export type FindingModel = 'chances' | 'numbers';

export interface WeatherFinding {
	readonly term: string;
	readonly direction: FindingDirection;
	readonly effect: number;
	readonly standard_error: number;
	readonly adjusted_p_value: number;
	readonly model: FindingModel;
	readonly run: string;
	readonly forecast_uses: boolean;
}

export interface FindingsRun {
	readonly run: string;
	readonly file: string;
	readonly regions: readonly string[];
	readonly forecast_uses: boolean;
}

export interface WeatherFindings {
	readonly credit: string;
	readonly source: string;
	readonly false_discovery_rate: number;
	readonly runs: readonly FindingsRun[];
	readonly species: Readonly<Record<string, readonly WeatherFinding[]>>;
}

export class FindingsFormatError extends Error {
	readonly field: string;

	constructor(field: string) {
		super(`cbc-forecast-weather-findings.json: missing or malformed ${field}`);
		this.name = 'FindingsFormatError';
		this.field = field;
	}
}

const DIRECTIONS: ReadonlySet<string> = new Set(['more found', 'fewer found', 'more counted', 'fewer counted']);
const MODELS: ReadonlySet<string> = new Set(['chances', 'numbers']);

// Interactions name the input they modify, so the page words them from that input.
const OPEN_WATER = '_x_open_water';
const OPEN_COUNTRY = '_x_open_country';

function baseTerm(term: string): string {
	return term.replace(OPEN_WATER, '').replace(OPEN_COUNTRY, '');
}

const RUN_LABELS: Readonly<Record<string, string>> = {
	'the shipped fit': 'The 187-circle fit',
	Michigan: 'Adding Michigan',
	'Michigan + north Illinois': 'Adding Michigan and northern Illinois',
	'Michigan + all Illinois': 'Adding Michigan and Illinois',
	'cloud cover': 'Adding cloud cover',
	'wind direction': 'Adding wind direction',
	'weakest wind': 'Adding the weakest wind',
	'snow depth by open country': 'Snow depth by open country',
};

/**
 * @returns the findings, checked for every field the page shows.
 * @throws FindingsFormatError: a field is missing or malformed, or names a run or input the page has no words for.
 */
export function weatherFindings(data: unknown): WeatherFindings {
	if (!isRecord(data)) throw new FindingsFormatError('file');
	if (typeof data.credit !== 'string') throw new FindingsFormatError('credit');
	if (typeof data.source !== 'string') throw new FindingsFormatError('source');
	if (typeof data.false_discovery_rate !== 'number') throw new FindingsFormatError('false_discovery_rate');
	if (!(Array.isArray(data.runs) && data.runs.every(isRun))) throw new FindingsFormatError('runs');
	const runs = new Set(data.runs.map((run: FindingsRun) => run.run));
	const isFinding = (finding: unknown): boolean => isWeatherFinding(finding) && runs.has(finding.run);
	if (!(isRecord(data.species) && Object.values(data.species).every((list) => Array.isArray(list) && list.every(isFinding)))) {
		throw new FindingsFormatError('species');
	}
	return data as unknown as WeatherFindings;
}

/**
 * A finding in words, such as "Deeper snow on the ground: more found". An interaction says how the input's effect
 * changes with the circle, not the effect itself.
 */
export function findingText(finding: WeatherFinding): string {
	const words = termWords(baseTerm(finding.term));
	if (finding.term.endsWith(OPEN_WATER)) {
		return `${words.name}, at circles whose rivers stay open more often: the effect leans toward ${finding.direction}`;
	}
	if (finding.term.endsWith(OPEN_COUNTRY)) {
		return `${words.name}, at circles with more open country: the effect leans toward ${finding.direction}`;
	}
	return `${words.more}: ${finding.direction}`;
}

export function runLabel(run: string): string {
	return RUN_LABELS[run];
}

/** Each species' findings, by species name: in the file's run order, then clearest first. */
export function findingsBySpecies(findings: WeatherFindings): readonly (readonly [string, readonly WeatherFinding[]])[] {
	const runOrder = new Map(findings.runs.map((run, i) => [run.run, i]));
	return Object.entries(findings.species)
		.toSorted(([a], [b]) => a.localeCompare(b))
		.map(([species, list]) => [
			species,
			list.toSorted(
				(a, b) => (runOrder.get(a.run) ?? 0) - (runOrder.get(b.run) ?? 0) || a.adjusted_p_value - b.adjusted_p_value,
			),
		]);
}

function isRun(run: unknown): run is FindingsRun {
	return (
		isRecord(run) &&
		typeof run.run === 'string' &&
		Object.hasOwn(RUN_LABELS, run.run) &&
		typeof run.forecast_uses === 'boolean' &&
		Array.isArray(run.regions)
	);
}

function isWeatherFinding(finding: unknown): finding is WeatherFinding {
	return (
		isRecord(finding) &&
		typeof finding.term === 'string' &&
		isKnownTerm(baseTerm(finding.term)) &&
		typeof finding.direction === 'string' &&
		DIRECTIONS.has(finding.direction) &&
		typeof finding.model === 'string' &&
		MODELS.has(finding.model) &&
		typeof finding.run === 'string' &&
		typeof finding.forecast_uses === 'boolean' &&
		[finding.effect, finding.standard_error, finding.adjusted_p_value].every((n) => typeof n === 'number')
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
