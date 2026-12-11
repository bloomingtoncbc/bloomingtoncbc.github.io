import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import config from '../astro.config.mjs';
import {
	FindingsFormatError,
	weatherFindings,
	weatherThatMatters,
	type WeatherFinding,
} from '../src/scripts/weatherFindings.ts';

function finding(term: string, direction: WeatherFinding['direction']): WeatherFinding {
	return { term, direction, model: direction.endsWith('found') ? 'chances' : 'numbers' };
}

test('reads the committed findings file and names the weather for every species in it', () => {
	const file = JSON.parse(readFileSync(new URL('../src/data/cbc-forecast-weather-findings.json', import.meta.url), 'utf8'));
	const findings = weatherFindings(file);
	const texts = Object.values(findings.species).map(weatherThatMatters);
	assert.ok(texts.length > 0);
	assert.ok(texts.every((text) => /^(More: [^.]+\.( Fewer: [^.]+\.)?|Fewer: [^.]+\.)$/.test(text)));
});

test('groups each input once under More, then Fewer, merging found and counted, in the page input order', () => {
	const findings = [
		finding('max_wind_mph', 'fewer counted'),
		finding('snow_depth_in', 'more found'),
		finding('max_wind_mph', 'fewer counted'),
		finding('max_wind_mph', 'fewer found'),
		finding('cloud_cover', 'more counted'),
		finding('still_water_frozen', 'more counted'),
		finding('snow_falling', 'fewer found'),
	];
	assert.equal(weatherThatMatters(findings), 'More: snow on the ground, frozen lakes, cloud. Fewer: wind, falling snow.');
});

test('shows only the group an input falls in', () => {
	assert.equal(weatherThatMatters([finding('fog', 'fewer found')]), 'Fewer: fog.');
	assert.equal(weatherThatMatters([finding('low_f', 'more counted')]), 'More: milder low.');
});

test('leaves out interactions and an input whose findings point both ways', () => {
	const findings = [
		finding('max_wind_mph_x_open_water', 'more counted'),
		finding('snow_depth_in_x_open_country', 'fewer counted'),
		finding('low_f', 'more found'),
		finding('low_f', 'fewer counted'),
		finding('fog', 'fewer found'),
	];
	assert.equal(weatherThatMatters(findings), 'Fewer: fog.');
});

test('is blank for a species with no findings, or only interactions and disagreements', () => {
	assert.equal(weatherThatMatters([]), '');
	assert.equal(
		weatherThatMatters([finding('fog_x_open_water', 'fewer found'), finding('rain_falling', 'more found'), finding('rain_falling', 'fewer found')]),
		'',
	);
});

test('rejects findings the page cannot name', () => {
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

test('sends the old findings page to the species tables, or to the not-posted note between counts', () => {
	const [path, anchor] = String(config.redirects?.['/cbc-forecast/weather-findings']).split('#');
	assert.equal(path, '/cbc-forecast/');
	const page = readFileSync(new URL('../src/pages/cbc-forecast.astro', import.meta.url), 'utf8');
	assert.equal(page.split(`id="${anchor}"`).length - 1, 2);
});
