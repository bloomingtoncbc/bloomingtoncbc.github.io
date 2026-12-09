import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	chancePercent,
	forecastForCount,
	forecastReadyDateIso,
	ForecastFormatError,
	forecastSources,
	modelLabel,
	speciesByBand,
	thisYearLines,
	type SpeciesChance,
} from '../src/scripts/cbcForecast.ts';

const COUNT_DATE = '2026-12-19';

function species(name: string, chance: number, band: SpeciesChance['band']): SpeciesChance {
	return { species: name, chance, band, model: 'found_rate' };
}

const forecastFile = {
	date: COUNT_DATE,
	inputs: { count_year: 2026 },
	species: [species('Mallard', 1, 'likely')],
	total: { expected: 58.5, range_80: [50, 69], history_average: 53.5, held_out_years: 58 },
	ebird: null,
};

test('uses the forecast only when it is for this count', () => {
	assert.equal(forecastForCount(forecastFile, COUNT_DATE), forecastFile);
	assert.equal(forecastForCount({ ...forecastFile, date: '2025-12-20' }, COUNT_DATE), null);
	assert.equal(forecastForCount({ date: null }, COUNT_DATE), null);
});

test('rejects a forecast for this count that lacks what the page shows', () => {
	assert.throws(
		() => forecastForCount({ ...forecastFile, species: undefined }, COUNT_DATE),
		(err) => err instanceof ForecastFormatError && err.field === 'species',
	);
	assert.throws(
		() => forecastForCount({ ...forecastFile, inputs: undefined }, COUNT_DATE),
		(err) => err instanceof ForecastFormatError && err.field === 'inputs',
	);
	assert.throws(
		() => forecastForCount({ ...forecastFile, total: { ...forecastFile.total, range_80: undefined } }, COUNT_DATE),
		(err) => err instanceof ForecastFormatError && err.field === 'total',
	);
	assert.throws(
		() => forecastForCount({ ...forecastFile, total: { ...forecastFile.total, expected: undefined } }, COUNT_DATE),
		(err) => err instanceof ForecastFormatError && err.field === 'total',
	);
});

test('the forecast appears six days before the count, across a month end', () => {
	assert.equal(forecastReadyDateIso('2026-12-19'), '2026-12-13');
	assert.equal(forecastReadyDateIso('2027-01-03'), '2026-12-28');
});

test('groups species into shown bands by chance, dropping unlikely ones', () => {
	const bands = speciesByBand([
		species('Snow Bunting', 0.02, 'unlikely'),
		species('Wood Duck', 0.3, 'possible'),
		species('Mallard', 1, 'likely'),
		species('Bald Eagle', 1, 'likely'),
		species('Merlin', 0.69, 'possible'),
		species('Northern Shrike', 0.05, 'long_shot'),
	]);

	assert.deepEqual(
		bands.likely.map((s) => s.species),
		['Bald Eagle', 'Mallard'],
	);
	assert.deepEqual(
		bands.possible.map((s) => s.species),
		['Merlin', 'Wood Duck'],
	);
	assert.deepEqual(
		bands.long_shot.map((s) => s.species),
		['Northern Shrike'],
	);
});

test('shows chances as whole percents', () => {
	assert.equal(chancePercent(0.983), '98%');
	assert.equal(chancePercent(0.05), '5%');
});

test('labels each model in plain words', () => {
	assert.equal(modelLabel('found_rate'), 'found rate');
	assert.equal(modelLabel('without_weather'), 'without weather');
	assert.equal(modelLabel('weather'), 'weather');
});

const discussion = {
	conditions: [{ input: 'low_f', text: 'Low 26 °F: milder than 50 of 59 past counts.' }],
	what_the_counts_show: null,
	general_context: [],
};

test('rejects a discussion, list, or attribution the page cannot render', () => {
	const malformed = [
		['weather_discussion', { ...discussion, conditions: [{ input: 'low_f' }] }],
		['weather_discussion', { ...discussion, what_the_counts_show: {} }],
		['weather_discussion', { ...discussion, rivers: [{ gauge: '05330000' }] }],
		['worth_noting', { items: [1] }],
		['irruption_outlook', { source: 'Finch Research Network', summary: 'x', links: [{ title: 't' }] }],
		['attribution', ['ok', null]],
	] as const;
	for (const [field, value] of malformed) {
		assert.throws(
			() => forecastForCount({ ...forecastFile, [field]: value }, COUNT_DATE),
			(err) => err instanceof ForecastFormatError && err.field === field,
		);
	}
	assert.ok(forecastForCount({ ...forecastFile, weather_discussion: discussion, irruption_outlook: null }, COUNT_DATE));
});

test("lists this year's lines with conditions first, then lists the forecast adds, never general context", () => {
	const lines = thisYearLines({
		rivers: [{ gauge: '05330000', text: 'Minnesota River higher than on 50 of 59 past count days.' }],
		...discussion,
		general_context: [{ input: 'snow_depth_in', text: 'Ground feeders spread out.' }],
	});
	assert.deepEqual(
		lines.map((line) => line.text),
		['Low 26 °F: milder than 50 of 59 past counts.', 'Minnesota River higher than on 50 of 59 past count days.'],
	);
});

function sourceNames(fields: object): string[] {
	const forecast = forecastForCount({ ...forecastFile, ...fields }, COUNT_DATE);
	assert.ok(forecast);
	return forecastSources(forecast).map((s) => s.name);
}

test('lists the sources the forecast credits, in the order the page explains them', () => {
	const attribution = [
		"Bird data: the MOU's published CBC results (https://moumn.org/CBC/)",
		'Forecast: National Weather Service (https://www.weather.gov)',
		'Observed weather courtesy of the Iowa Environmental Mesonet, Iowa State University (https://mesonet.agron.iastate.edu)',
		'Recent sightings from eBird (https://ebird.org)',
		'River data: U.S. Geological Survey, USGS Water Data (https://waterdata.usgs.gov/), public domain.',
	];
	assert.deepEqual(sourceNames({ attribution }), [
		"The MOU's published CBC results",
		'Airport weather from the Iowa Environmental Mesonet',
		'The National Weather Service forecast',
		'USGS river gauges',
		'eBird',
	]);
});

test('names lake and northern snow sources only when the forecast uses them', () => {
	const names = sourceNames({
		attribution: ['Lake ice data: Minnesota Department of Natural Resources, State Climatology Office.'],
		weather_discussion: { ...discussion, conditions: [{ input: 'north_snow_depth_in', text: 'Deep snow up north.' }] },
	});
	assert.deepEqual(names, ['Minnesota DNR lake freeze-up records', 'Snow depth up north']);
});

test('leaves out credit lines it does not know, and a forecast with no attribution', () => {
	assert.deepEqual(sourceNames({ attribution: ['Bird data: Audubon Christmas Bird Count results'] }), []);
	assert.deepEqual(sourceNames({}), []);
});
