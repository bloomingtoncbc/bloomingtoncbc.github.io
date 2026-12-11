import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
	findingsBySpecies,
	FindingsFormatError,
	findingText,
	runLabel,
	weatherFindings,
	type WeatherFinding,
} from '../src/scripts/weatherFindings.ts';

function finding(fields: Partial<WeatherFinding>): WeatherFinding {
	return {
		term: 'snow_depth_in',
		direction: 'fewer counted',
		effect: -0.0488,
		standard_error: 0.0175,
		adjusted_p_value: 0.0241,
		model: 'numbers',
		run: 'the shipped fit',
		forecast_uses: true,
		...fields,
	};
}

const findingsFile = {
	credit: 'CBC data assets are provided by the National Audubon Society.',
	source: "Bird data: the National Audubon Society's Christmas Bird Count (https://www.christmasbirdcount.org)",
	false_discovery_rate: 0.05,
	runs: [
		{ run: 'the shipped fit', file: 'pooled_fit.json', regions: ['US-MN'], forecast_uses: true },
		{ run: 'Michigan', file: 'pooled_fit_b_mi.json', regions: ['US-MI', 'US-MN'], forecast_uses: false },
	],
	species: {
		Redhead: [finding({ term: 'fog' })],
		'American Black Duck': [
			finding({ run: 'Michigan', forecast_uses: false, adjusted_p_value: 0.0002 }),
			finding({ term: 'rain_falling', adjusted_p_value: 0.03 }),
			finding({}),
		],
	},
};

test('reads the committed findings file', () => {
	const file = JSON.parse(readFileSync(new URL('../src/data/cbc-forecast-weather-findings.json', import.meta.url), 'utf8'));
	const findings = weatherFindings(file);
	assert.ok(findingsBySpecies(findings).length > 0);
});

test('lists species by name, each in run order and clearest first', () => {
	const bySpecies = findingsBySpecies(weatherFindings(findingsFile));
	assert.deepEqual(
		bySpecies.map(([species, list]) => [species, list.map((f) => `${f.run} ${f.term}`)]),
		[
			['American Black Duck', ['the shipped fit snow_depth_in', 'the shipped fit rain_falling', 'Michigan snow_depth_in']],
			['Redhead', ['the shipped fit fog']],
		],
	);
});

test('words each finding from its input and direction, folding interactions into their input', () => {
	assert.equal(findingText(finding({ direction: 'more found' })), 'Deeper snow on the ground: more found');
	assert.equal(findingText(finding({ term: 'low_f', direction: 'more counted' })), 'Milder low: more counted');
	assert.equal(
		findingText(finding({ term: 'max_wind_mph_x_open_water' })),
		'Strongest wind, at circles whose rivers stay open more often: the effect leans toward fewer counted',
	);
	assert.equal(
		findingText(finding({ term: 'snow_depth_in_x_open_country' })),
		'Snow on the ground, at circles with more open country: the effect leans toward fewer counted',
	);
	assert.equal(runLabel('Michigan + all Illinois'), 'Adding Michigan and Illinois');
});

test('rejects findings the page cannot word or print', () => {
	const malformed = [
		['credit', { ...findingsFile, credit: undefined }],
		['source', { ...findingsFile, source: null }],
		['runs', { ...findingsFile, runs: [...findingsFile.runs, { run: 'humidity', regions: [], forecast_uses: false }] }],
		['species', { ...findingsFile, species: { Redhead: [finding({ term: 'dew_point_f' })] } }],
		['species', { ...findingsFile, species: { Redhead: [finding({ run: 'weakest wind' })] } }],
		['species', { ...findingsFile, species: { Redhead: [finding({ direction: 'more around' as never })] } }],
		['species', { ...findingsFile, species: { Redhead: [{ ...finding({}), effect: '-0.05' }] } }],
	] as const;
	for (const [field, data] of malformed) {
		assert.throws(
			() => weatherFindings(data),
			(err) => err instanceof FindingsFormatError && err.field === field,
		);
	}
});
