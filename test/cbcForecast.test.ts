import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	chancePercent,
	forecastForCount,
	forecastReadyDateIso,
	ForecastFormatError,
	speciesByBand,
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
