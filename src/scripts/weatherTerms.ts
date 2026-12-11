interface TermWords {
	/** The input as counters would name it. */
	readonly name: string;
	/** The input set to the average of the region's past counts. */
	readonly average: string;
	/** More of the input: a higher value, or the condition present. */
	readonly more: string;
}

// Only these inputs are named on the pages, so a term the forecast or findings add later fails the build instead of
// showing a raw name.
const TERM_WORDS: Readonly<Record<string, TermWords>> = {
	low_f: { name: 'Low', average: 'an average low', more: 'Milder low' },
	high_f: { name: 'High', average: 'an average high', more: 'Milder high' },
	max_wind_mph: { name: 'Strongest wind', average: 'an average strongest wind', more: 'Stronger wind' },
	min_wind_mph: { name: 'Weakest wind', average: 'an average weakest wind', more: 'Stronger wind at its calmest' },
	snow_depth_in: { name: 'Snow on the ground', average: 'average snow on the ground', more: 'Deeper snow on the ground' },
	still_water_frozen: {
		name: 'Lakes and ponds frozen',
		average: 'average lake and pond ice',
		more: 'More of the lakes and ponds frozen',
	},
	moving_water_frozen: { name: 'Rivers frozen', average: 'average river ice', more: 'More of the rivers frozen' },
	snow_falling: { name: 'Snow falling', average: 'snow falling as often as on an average count', more: 'Snow falling' },
	rain_falling: { name: 'Rain falling', average: 'rain falling as often as on an average count', more: 'Rain falling' },
	fog: { name: 'Fog', average: 'fog as often as on an average count', more: 'Fog' },
	cloud_cover: { name: 'Cloud cover', average: 'average cloud cover', more: 'More cloud' },
	wind_from_north: { name: 'Wind from the north', average: 'average wind direction', more: 'Wind from the north' },
	wind_from_east: { name: 'Wind from the east', average: 'average wind direction', more: 'Wind from the east' },
};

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
