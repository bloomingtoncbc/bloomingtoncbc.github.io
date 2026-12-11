import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	chancePercent,
	forecastForCount,
	forecastReadyDateIso,
	ForecastFormatError,
	forecastSources,
	isForecastDay,
	mouMark,
	showsNumberWhenFound,
	shownNumber,
	speciesByBand,
	snowOnGround,
	thisYearLines,
	turnoutComparedWithStaffing,
	type SpeciesChance,
} from '../src/scripts/cbcForecast.ts';
import { CIRCLE_STAFFING } from '../src/data/areaStaffing.ts';

const COUNT_DATE = '2026-12-19';

function species(name: string, chance: number, band: SpeciesChance['band']): SpeciesChance {
	return { species: name, chance, band };
}

const forecastFile = {
	date: COUNT_DATE,
	inputs: { count_year: 2026 },
	species: [species('Mallard', 1, 'likely')],
	total: { expected: 58.5, range_80: [50, 69], history_average: 53.5, held_out_years: 58 },
	ebird: null,
	long_range: null,
	turnout: { counters: 64, text: 'Expect about 64 counters.' },
	method_url: 'https://github.com/lizmstanley/cbc-forecast/blob/main/docs/method.md',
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

test('rejects a species number the page would print as NaN, and accepts a species with none', () => {
	const withNumber = (number: unknown) => ({ ...forecastFile, species: [{ ...forecastFile.species[0], number }] });
	for (const number of [
		{ typical: 540.9 },
		{ typical: 540.9, range_80: [311] },
		{ typical: '541', range_80: [311, 859] },
		{ typical: 540.9, range_80: [311, '859'] },
		{ typical: 540.9, range_80: [311, 859], when_found: { typical: 600 } },
		{ typical: 540.9, range_80: [311, 859], when_found: { typical: 600, range_80: [400, '900'] } },
	]) {
		assert.throws(
			() => forecastForCount(withNumber(number), COUNT_DATE),
			(err) => err instanceof ForecastFormatError && err.field === 'species',
		);
	}
	assert.ok(forecastForCount(withNumber(null), COUNT_DATE));
	assert.ok(forecastForCount(withNumber({ typical: 540.9, range_80: [311, 859.3] }), COUNT_DATE));
	assert.ok(forecastForCount(withNumber({ typical: 540.9, range_80: [311, 859.3], when_found: null }), COUNT_DATE));
	assert.ok(
		forecastForCount(
			withNumber({ typical: 540.9, range_80: [311, 859.3], when_found: { typical: 600.2, range_80: [400, 900.4] } }),
			COUNT_DATE,
		),
	);
});

test('rejects an added input the page cannot read', () => {
	assert.throws(
		() => forecastForCount({ ...forecastFile, added_inputs: [{ name: 'lakes_frozen_share', value: 0 }] }, COUNT_DATE),
		(err) => err instanceof ForecastFormatError && err.field === 'added_inputs',
	);
});

test('the forecast appears two weeks before the count, across a month and year end', () => {
	assert.equal(forecastReadyDateIso('2026-12-19'), '2026-12-05');
	assert.equal(forecastReadyDateIso('2027-01-03'), '2026-12-20');
});

test('runs the forecast from two weeks before the count through count day', () => {
	assert.equal(isForecastDay('2026-12-19', '2026-12-04'), false);
	assert.equal(isForecastDay('2026-12-19', '2026-12-05'), true);
	assert.equal(isForecastDay('2026-12-19', '2026-12-18'), true);
	assert.equal(isForecastDay('2026-12-19', '2026-12-19'), true);
	assert.equal(isForecastDay('2026-12-19', '2026-12-20'), false);
	assert.equal(isForecastDay('2027-01-03', '2026-12-25'), true);
	assert.equal(isForecastDay('2026-12-19', '2025-12-10'), false);
});

test('rejects a turnout, long-range note, or method link the page cannot show', () => {
	const malformed = [
		['turnout', undefined],
		['turnout', { counters: '64', text: 'Expect about 64 counters.' }],
		['turnout', { counters: 64 }],
		['long_range', undefined],
		['long_range', { lead_days: 10 }],
		['method_url', undefined],
		['method_url', 'javascript:alert(1)'],
	] as const;
	for (const [field, value] of malformed) {
		assert.throws(
			() => forecastForCount({ ...forecastFile, [field]: value }, COUNT_DATE),
			(err) => err instanceof ForecastFormatError && err.field === field,
		);
	}
	assert.ok(forecastForCount({ ...forecastFile, long_range: { lead_days: 10, note: 'Rough.' } }, COUNT_DATE));
});

test('says plainly when there is no snow on the ground', () => {
	assert.equal(snowOnGround(0), 'No snow on the ground');
	assert.equal(snowOnGround(0.04), 'No snow on the ground (a trace)');
	assert.equal(snowOnGround(0.5), 'No snow on the ground (0.5 in)');
	assert.equal(snowOnGround(0.54), 'No snow on the ground (0.5 in)');
	assert.equal(snowOnGround(0.55), '0.6 in');
	assert.equal(snowOnGround(3), '3.0 in');
});

test("compares expected counters with the site's staffing guide", () => {
	assert.match(turnoutComparedWithStaffing(38, CIRCLE_STAFFING), /^That's fewer than the minimum of 39–43 field counters/);
	assert.match(turnoutComparedWithStaffing(39, CIRCLE_STAFFING), /^That's about the minimum of 39–43 field counters/);
	assert.match(turnoutComparedWithStaffing(43, CIRCLE_STAFFING), /^That's about the minimum/);
	assert.match(turnoutComparedWithStaffing(44, CIRCLE_STAFFING), /^That's more than the minimum .* but short of the ideal of 76–96\.$/);
	assert.match(turnoutComparedWithStaffing(76, CIRCLE_STAFFING), /^That's within the ideal of 76–96 field counters/);
	assert.match(turnoutComparedWithStaffing(96, CIRCLE_STAFFING), /^That's within the ideal/);
	assert.match(turnoutComparedWithStaffing(97, CIRCLE_STAFFING), /^That's more than the ideal of 76–96 field counters/);
	const single = { minimum: { people: '3', parties: '2' }, ideal: { people: '5–6', parties: '3' } };
	assert.match(turnoutComparedWithStaffing(3, single), /^That's about the minimum of 3 field counters/);
	assert.match(turnoutComparedWithStaffing(4, single), /^That's more than the minimum/);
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

test('shows the number when found with its range in whole birds, rounded to nearest', () => {
	const number = (typical: number, range_80: [number, number]) => ({
		typical: 0.3,
		range_80: [0, 2.2] as const,
		when_found: { typical, range_80 },
	});
	assert.equal(shownNumber(number(1.3, [1, 3.1])), '1 (1 to 3)');
	assert.equal(shownNumber(number(1540.9, [311, 2859.3])), '1,541 (311 to 2,859)');
	assert.equal(shownNumber(number(0.5, [0.4, 2.5])), '1 (0 to 3)');
	assert.equal(shownNumber(null), 'too few past counts for a number');
	assert.equal(shownNumber(undefined), 'too few past counts for a number');
});

test('shows the typical number over every count for a species with no number when found', () => {
	assert.equal(shownNumber({ typical: 1540.9, range_80: [311, 2859.3] }), '1,541 (311 to 2,859)');
	assert.equal(shownNumber({ typical: 0.04, range_80: [0, 0.4], when_found: null }), '0 (0 to 0)');
});

test('labels numbers when found only when a species has one', () => {
	const withNumber = (number: SpeciesChance['number']): SpeciesChance => ({ ...species('Mallard', 1, 'likely'), number });
	assert.equal(showsNumberWhenFound([withNumber({ typical: 2, range_80: [1, 3] }), withNumber(null)]), false);
	assert.equal(showsNumberWhenFound([withNumber({ typical: 2, range_80: [1, 3], when_found: null })]), false);
	assert.equal(
		showsNumberWhenFound([withNumber(null), withNumber({ typical: 2, range_80: [1, 3], when_found: { typical: 3, range_80: [1, 5] } })]),
		true,
	);
	assert.equal(showsNumberWhenFound([]), false);
});

test('marks only species the MOU marks rare or a first record', () => {
	assert.equal(mouMark('rare'), 'rare');
	assert.equal(mouMark('first'), 'first record');
	assert.equal(mouMark('occasional'), null);
	assert.equal(mouMark('plain'), null);
	assert.equal(mouMark(null), null);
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
		['weather_discussion', { ...discussion, what_the_numbers_show: 'gulls' }],
		['worth_noting', { items: [1] }],
		['irruption_outlook', { source: 'Finch Research Network', summary: 'x', links: [{ title: 't' }] }],
		['attribution', ['Recent sightings from eBird (https://ebird.org)', null]],
	] as const;
	for (const [field, value] of malformed) {
		assert.throws(
			() => forecastForCount({ ...forecastFile, [field]: value }, COUNT_DATE),
			(err) => err instanceof ForecastFormatError && err.field === field,
		);
	}
	assert.ok(forecastForCount({ ...forecastFile, weather_discussion: discussion, irruption_outlook: null }, COUNT_DATE));
});

test("lists this year's lines with conditions first, then lists the forecast adds, never numbers or general context", () => {
	const lines = thisYearLines({
		rivers: [{ gauge: '05330000', text: 'Minnesota River higher than on 50 of 59 past count days.' }],
		...discussion,
		what_the_numbers_show: [{ text: 'In the 20 mildest past counts, a median of 406 gulls.' }],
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

const AUDUBON_SOURCE =
	"Bird data: the National Audubon Society's Christmas Bird Count (https://www.audubon.org, https://www.christmasbirdcount.org)";
const AUDUBON_CREDIT =
	'CBC data assets are provided by the National Audubon Society and through the generous efforts of Birds Canada and countless volunteers across the Western Hemisphere.';
const AUDUBON_CITATION =
	'National Audubon Society (2025). The Christmas Bird Count Historical Results [Online]. Available https://www.christmasbirdcount.org [February 5, 2025]';
const MOU_SUPPLEMENT =
	"Supplement, for counts newer than the Audubon download: the MOU's published CBC results (https://moumn.org/CBC/)";

test('lists the sources the forecast credits, in the order the page explains them', () => {
	const attribution = [
		AUDUBON_SOURCE,
		AUDUBON_CREDIT,
		AUDUBON_CITATION,
		MOU_SUPPLEMENT,
		'Forecast: National Weather Service (https://www.weather.gov)',
		'Longer-range forecast: weather data by Open-Meteo.com (https://open-meteo.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
		'Observed weather courtesy of the Iowa Environmental Mesonet, Iowa State University (https://mesonet.agron.iastate.edu)',
		"Temperature before the count: the Iowa Environmental Mesonet's daily reanalysis (IEMRE), Iowa State University (https://mesonet.agron.iastate.edu/iemre/)",
		'Recent sightings from eBird (https://ebird.org)',
		'River data: U.S. Geological Survey, USGS Water Data (https://waterdata.usgs.gov/), public domain.',
	];
	assert.deepEqual(sourceNames({ attribution }), [
		'Audubon Christmas Bird Count',
		"The MOU's published CBC results",
		'Airport weather from the Iowa Environmental Mesonet',
		'Daily temperature from the Iowa Environmental Mesonet',
		'The National Weather Service forecast',
		'The Open-Meteo forecast',
		'USGS river gauges',
		'eBird',
	]);
});

function sources(attribution: readonly string[]) {
	const forecast = forecastForCount({ ...forecastFile, attribution }, COUNT_DATE);
	assert.ok(forecast);
	return forecastSources(forecast);
}

test("credits Audubon with its credit line, its citation from the forecast, and links to both of its sites", () => {
	const [audubon] = sources([AUDUBON_SOURCE, AUDUBON_CREDIT, AUDUBON_CITATION]);
	assert.equal(audubon.name, 'Audubon Christmas Bird Count');
	assert.equal(audubon.url, 'https://www.christmasbirdcount.org');
	assert.equal(audubon.publisher?.url, 'https://www.audubon.org');
	assert.ok(audubon.contributes.includes(AUDUBON_CREDIT));
	assert.equal(audubon.citation, AUDUBON_CITATION);
});

test('names the MOU results only when the forecast took counts from them, and cites only sources that ask', () => {
	assert.deepEqual(
		sources([AUDUBON_SOURCE, AUDUBON_CREDIT, AUDUBON_CITATION]).map((s) => s.name),
		['Audubon Christmas Bird Count'],
	);
	const mou = sources([AUDUBON_SOURCE, AUDUBON_CREDIT, AUDUBON_CITATION, MOU_SUPPLEMENT]).find((s) => s.name === "The MOU's published CBC results");
	assert.match(mou?.contributes ?? '', /^Bloomington counts newer than Audubon's data/);
	assert.equal(mou?.citation, undefined);
});

test('names lake and northern snow sources only when the forecast uses them', () => {
	const names = sourceNames({
		attribution: ['Lake ice data: Minnesota Department of Natural Resources, State Climatology Office.'],
		weather_discussion: { ...discussion, conditions: [{ input: 'north_snow_depth_in', text: 'Deep snow up north.' }] },
	});
	assert.deepEqual(names, ['Minnesota DNR lake freeze-up records', 'Snow depth up north']);
});

test('names snow up north when the forecast adds it to some species, and not when it has no reading', () => {
	const northSnow = { name: 'north_snow_depth_in', value: 0.5, species: 0, number_species: 22 };
	assert.deepEqual(sourceNames({ added_inputs: [northSnow] }), ['Snow depth up north']);
	assert.deepEqual(sourceNames({ added_inputs: [{ ...northSnow, value: null }] }), []);
	assert.deepEqual(sourceNames({ added_inputs: [{ ...northSnow, number_species: 0 }] }), []);
});

test('rejects a credit line it does not know, so no source goes uncredited', () => {
	// The second line shares a site with a known source, so a credit that matches by site alone would swallow it.
	for (const unknown of [
		'Bird data: a count compiler (https://example.org)',
		'Soil data: Iowa Environmental Mesonet (https://mesonet.agron.iastate.edu/soil/)',
	]) {
		assert.throws(
			() => forecastForCount({ ...forecastFile, attribution: [AUDUBON_SOURCE, unknown] }, COUNT_DATE),
			(err) => err instanceof ForecastFormatError && err.field === 'attribution',
		);
	}
	assert.deepEqual(sourceNames({}), []);
});
