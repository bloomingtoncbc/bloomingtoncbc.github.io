import type { ShownPush } from './cbcForecast.ts';
import { isKnownTerm, KNOWN_TERMS, termWords } from './weatherTerms.ts';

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

export interface SpeciesWeather {
	readonly species: string;
	readonly pushes: readonly ShownPush[];
	/** One sentence per input with a strong link, such as "Fewer counted in stronger wind." */
	readonly matters: readonly string[];
}

export class FindingsFormatError extends Error {
	readonly field: string;

	constructor(field: string) {
		super(`cbc-forecast-weather-findings.json: missing or malformed ${field}`);
		this.name = 'FindingsFormatError';
		this.field = field;
	}
}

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
 * @throws FindingsFormatError: a field is missing or malformed, or names an input the page has no words for.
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
 * The weather that matters for one species, merged across the forecast's fit and every test run: each input and model
 * once, in words. An input and model whose runs disagree on the direction is left out, and so is every interaction.
 */
export function weatherThatMatters(findings: readonly WeatherFinding[]): readonly string[] {
	const directions = new Map<string, Set<FindingDirection>>();
	for (const finding of findings.filter((f) => !isInteraction(f.term))) {
		const key = `${finding.term} ${finding.model}`;
		directions.set(key, (directions.get(key) ?? new Set()).add(finding.direction));
	}
	const agreed = (term: string, model: FindingModel): FindingDirection | null => {
		const found = directions.get(`${term} ${model}`);
		return found?.size === 1 ? [...found][0] : null;
	};
	return KNOWN_TERMS.flatMap((term) => {
		const phrases = MODELS.map((model) => agreed(term, model)).filter((direction) => direction !== null);
		if (phrases.length === 0) return [];
		const sentence = `${phrases.join(' and ')} ${termWords(term).condition}.`;
		return [sentence[0].toUpperCase() + sentence.slice(1)];
	});
}

/**
 * Every species with a push this year or a finding: those with pushes first in the order given, then the rest in that
 * order, then species with findings but not given, by name.
 */
export function speciesWeather(
	shown: readonly { readonly species: string; readonly pushes: readonly ShownPush[] }[],
	findings: WeatherFindings,
): readonly SpeciesWeather[] {
	const matters = (species: string): readonly string[] => weatherThatMatters(findings.species[species] ?? []);
	const given = new Set(shown.map(({ species }) => species));
	const notGiven = Object.keys(findings.species)
		.filter((species) => !given.has(species))
		.toSorted((a, b) => a.localeCompare(b))
		.map((species) => ({ species, pushes: [] }));
	const all = [...shown, ...notGiven].map(({ species, pushes }) => ({ species, pushes, matters: matters(species) }));
	return [
		...all.filter(({ pushes }) => pushes.length > 0),
		...all.filter(({ pushes, matters }) => pushes.length === 0 && matters.length > 0),
	];
}

function isFinding(finding: unknown): finding is WeatherFinding {
	return (
		isRecord(finding) &&
		typeof finding.term === 'string' &&
		isKnownTerm(baseTerm(finding.term)) &&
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
