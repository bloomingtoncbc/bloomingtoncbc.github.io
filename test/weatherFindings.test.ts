import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import config from '../astro.config.mjs';
import type { ShownPush } from '../src/scripts/cbcForecast.ts';
import {
	FindingsFormatError,
	speciesWeather,
	weatherFindings,
	weatherThatMatters,
	type WeatherFinding,
} from '../src/scripts/weatherFindings.ts';

function finding(term: string, direction: WeatherFinding['direction']): WeatherFinding {
	return { term, direction, model: direction.endsWith('found') ? 'chances' : 'numbers' };
}

const push: ShownPush = {
	name: 'High',
	average: 'an average high',
	parts: ['about 89 counted instead of 98'],
	strongLink: 'strong link',
};

test('reads the committed findings file and words every species in it', () => {
	const file = JSON.parse(readFileSync(new URL('../src/data/cbc-forecast-weather-findings.json', import.meta.url), 'utf8'));
	const findings = weatherFindings(file);
	const listed = speciesWeather([], findings);
	assert.equal(listed.length, Object.keys(file.species).length);
	assert.ok(listed.every(({ matters }) => matters.length > 0));
});

test('words each input and model once across runs, chance before number, in the pages input order', () => {
	const findings = [
		finding('max_wind_mph', 'fewer counted'),
		finding('snow_depth_in', 'more found'),
		finding('max_wind_mph', 'fewer counted'),
		finding('max_wind_mph', 'fewer found'),
		finding('still_water_frozen', 'fewer counted'),
	];
	assert.deepEqual(weatherThatMatters(findings), [
		'Fewer found and fewer counted in stronger wind.',
		'More found with more snow on the ground.',
		'Fewer counted when lakes and ponds freeze.',
	]);
});

test('leaves out interactions and an input and model whose runs disagree', () => {
	const findings = [
		finding('max_wind_mph_x_open_water', 'more counted'),
		finding('snow_depth_in_x_open_country', 'fewer counted'),
		finding('low_f', 'more counted'),
		finding('low_f', 'fewer counted'),
		finding('low_f', 'more found'),
		finding('fog', 'fewer found'),
	];
	assert.deepEqual(weatherThatMatters(findings), ['More found with a milder low.', 'Fewer found in fog.']);
	assert.deepEqual(weatherThatMatters([finding('rain_falling', 'more found'), finding('rain_falling', 'fewer found')]), []);
});

test('lists species with pushes first, then those with only findings, and drops those with neither', () => {
	const findings = weatherFindings({
		species: {
			'Snow Bunting': [finding('snow_depth_in', 'more found')],
			'Bald Eagle': [finding('still_water_frozen', 'more counted')],
			'Ring-billed Gull': [finding('low_f', 'more counted')],
			Mallard: [finding('fog_x_open_water', 'fewer found')],
		},
	});
	const listed = speciesWeather(
		[
			{ species: 'Bald Eagle', pushes: [] },
			{ species: 'Mallard', pushes: [] },
			{ species: 'Ring-billed Gull', pushes: [push] },
			{ species: 'Downy Woodpecker', pushes: [] },
		],
		findings,
	);
	assert.deepEqual(
		listed.map(({ species, pushes, matters }) => [species, pushes.length, matters]),
		[
			['Ring-billed Gull', 1, ['More counted with a milder low.']],
			['Bald Eagle', 0, ['More counted when lakes and ponds freeze.']],
			['Snow Bunting', 0, ['More found with more snow on the ground.']],
		],
	);
});

test('rejects findings the page cannot word', () => {
	const malformed = [
		{ species: [finding('fog', 'more found')] },
		{ species: { Redhead: [finding('dew_point_f', 'more found')] } },
		{ species: { Redhead: [{ ...finding('fog', 'more found'), direction: 'more around' }] } },
		{ species: { Redhead: [{ ...finding('fog', 'more found'), model: 'numbers' }] } },
		{ species: { Redhead: [{ term: 'fog', direction: 'more found' }] } },
	];
	for (const data of malformed) {
		assert.throws(
			() => weatherFindings(data),
			(err) => err instanceof FindingsFormatError && err.field === 'species',
		);
	}
	assert.throws(
		() => weatherFindings(null),
		(err) => err instanceof FindingsFormatError && err.field === 'file',
	);
});

test('sends the old findings page to the species section of the forecast page', () => {
	const [path, anchor] = String(config.redirects?.['/cbc-forecast/weather-findings']).split('#');
	assert.equal(path, '/cbc-forecast/');
	const page = readFileSync(new URL('../src/pages/cbc-forecast.astro', import.meta.url), 'utf8');
	assert.ok(page.includes(`<section id="${anchor}"`));
});
