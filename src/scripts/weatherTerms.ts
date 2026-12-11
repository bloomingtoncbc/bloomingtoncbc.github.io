interface TermWords {
	/** The input as counters would name it. */
	readonly name: string;
	/** The input set to the average of the region's past counts. */
	readonly average: string;
	/** More of the input, worded to follow "more found" or "fewer counted". */
	readonly condition: string;
}

// Only these inputs are named on the pages, so a term the forecast or findings add later fails the build instead of
// showing a raw name.
const TERM_WORDS: Readonly<Record<string, TermWords>> = {
	low_f: { name: 'Low', average: 'an average low', condition: 'with a milder low' },
	high_f: { name: 'High', average: 'an average high', condition: 'with a milder high' },
	max_wind_mph: { name: 'Strongest wind', average: 'an average strongest wind', condition: 'in stronger wind' },
	min_wind_mph: {
		name: 'Weakest wind',
		average: 'an average weakest wind',
		condition: 'when the wind stays up all day',
	},
	snow_depth_in: {
		name: 'Snow on the ground',
		average: 'average snow on the ground',
		condition: 'with more snow on the ground',
	},
	still_water_frozen: {
		name: 'Lakes and ponds frozen',
		average: 'average lake and pond ice',
		condition: 'when lakes and ponds freeze',
	},
	moving_water_frozen: { name: 'Rivers frozen', average: 'average river ice', condition: 'when rivers freeze' },
	snow_falling: {
		name: 'Snow falling',
		average: 'snow falling as often as on an average count',
		condition: 'when snow is falling',
	},
	rain_falling: {
		name: 'Rain falling',
		average: 'rain falling as often as on an average count',
		condition: 'when rain is falling',
	},
	fog: { name: 'Fog', average: 'fog as often as on an average count', condition: 'in fog' },
	cloud_cover: { name: 'Cloud cover', average: 'average cloud cover', condition: 'under more cloud' },
	wind_from_north: { name: 'Wind from the north', average: 'average wind direction', condition: 'in wind from the north' },
	wind_from_east: { name: 'Wind from the east', average: 'average wind direction', condition: 'in wind from the east' },
};

/** Every input the pages name, in the order the pages list them. */
export const KNOWN_TERMS: readonly string[] = Object.keys(TERM_WORDS);

export class UnknownTermError extends Error {
	readonly term: string;

	constructor(term: string) {
		super(`weatherTerms: no words for ${term}`);
		this.name = 'UnknownTermError';
		this.term = term;
	}
}

export function isKnownTerm(term: string): boolean {
	return Object.hasOwn(TERM_WORDS, term);
}

/** @throws UnknownTermError: the term is not one the pages name. */
export function termWords(term: string): TermWords {
	if (!isKnownTerm(term)) throw new UnknownTermError(term);
	return TERM_WORDS[term];
}
