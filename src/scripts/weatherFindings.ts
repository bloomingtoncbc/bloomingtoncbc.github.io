export type FindingDirection = 'more found' | 'fewer found' | 'more counted' | 'fewer counted';
export type FindingModel = 'chances' | 'numbers';

export interface WeatherFinding {
	readonly term: string;
	readonly direction: FindingDirection;
	readonly model: FindingModel;
}

export interface WeatherFindings {
	readonly species: Readonly<Record<string, readonly WeatherFinding[]>>;
}

type Way = 'More' | 'Fewer';

export class FindingsFormatError extends Error {
	readonly field: string;

	constructor(field: string) {
		super(`cbc-forecast-weather-findings.json: missing or malformed ${field}`);
		this.name = 'FindingsFormatError';
		this.field = field;
	}
}

// Only these inputs are named on the page, so an input the findings add later fails the build instead of showing a
// raw name. Each name reads as more of the input: "More: milder low" means more with a milder low.
const TERM_NAMES: Readonly<Record<string, string>> = {
	low_f: 'milder low',
	high_f: 'milder high',
	max_wind_mph: 'wind',
	min_wind_mph: 'wind all day',
	snow_depth_in: 'snow on the ground',
	still_water_frozen: 'frozen lakes',
	moving_water_frozen: 'frozen rivers',
	snow_falling: 'falling snow',
	rain_falling: 'rain',
	fog: 'fog',
	cloud_cover: 'cloud',
	wind_from_north: 'north wind',
	wind_from_east: 'east wind',
};

const MODELS: readonly FindingModel[] = ['chances', 'numbers'];
// The chance model says whether a species is found, the number model how many are counted.
const MODEL_DIRECTIONS: Readonly<Record<FindingModel, readonly FindingDirection[]>> = {
	chances: ['more found', 'fewer found'],
	numbers: ['more counted', 'fewer counted'],
};

// An interaction says how an input's effect changes with the circle, which the method notes explain and the page
// leaves out.
const INTERACTIONS = ['_x_open_water', '_x_open_country'];

function isInteraction(term: string): boolean {
	return INTERACTIONS.some((suffix) => term.endsWith(suffix));
}

function baseTerm(term: string): string {
	return INTERACTIONS.reduce((name, suffix) => name.replace(suffix, ''), term);
}

/**
 * @returns the findings, checked for every field the page reads.
 * @throws FindingsFormatError: a field is missing or malformed, or names an input the page has no name for.
 */
export function weatherFindings(data: unknown): WeatherFindings {
	if (!isRecord(data)) throw new FindingsFormatError('file');
	const { species } = data;
	if (!(isRecord(species) && Object.values(species).every((list) => Array.isArray(list) && list.every(isFinding)))) {
		throw new FindingsFormatError('species');
	}
	return data as unknown as WeatherFindings;
}

/**
 * The weather that matters for one species, such as "More: frozen lakes. Fewer: wind, rain.", or empty for none.
 * Merged across the forecast's fit, every test run, and both found and counted: an input goes under "More" or "Fewer"
 * when every finding for it points that way, and is left out when they disagree. Interactions are left out.
 */
export function weatherThatMatters(findings: readonly WeatherFinding[]): string {
	const directions = new Map<string, Set<Way>>();
	for (const { term, direction } of findings.filter((f) => !isInteraction(f.term))) {
		directions.set(term, (directions.get(term) ?? new Set()).add(direction.startsWith('more') ? 'More' : 'Fewer'));
	}
	const merged = Object.keys(TERM_NAMES).flatMap((term) => {
		const ways = directions.get(term);
		return ways ? [{ term, ways: [...ways] }] : [];
	});
	const group = (way: Way): string[] => {
		const names = merged.filter(({ ways }) => ways.length === 1 && ways[0] === way).map(({ term }) => TERM_NAMES[term]);
		return names.length > 0 ? [`${way}: ${names.join(', ')}.`] : [];
	};
	return [...group('More'), ...group('Fewer')].join(' ');
}

function isFinding(finding: unknown): finding is WeatherFinding {
	return (
		isRecord(finding) &&
		typeof finding.term === 'string' &&
		Object.hasOwn(TERM_NAMES, baseTerm(finding.term)) &&
		isModel(finding.model) &&
		MODEL_DIRECTIONS[finding.model].some((direction) => direction === finding.direction)
	);
}

function isModel(model: unknown): model is FindingModel {
	return MODELS.some((known) => known === model);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
