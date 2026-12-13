import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import cbcForecast from '../src/data/cbc-forecast.json' with { type: 'json' };
import circleAreas from '../src/data/circle-areas.json' with { type: 'json' };
import {
	findAreaForPoint,
	hydrateMicrohabitatDataset,
	isResidentialHeavyArea,
	summarizeAreaScouting,
} from '../src/scripts/microhabitats.ts';
import {
	MICROHABITAT_KINDS,
	microhabitatMarkerImageId,
	microhabitatMarkerSvg,
} from '../src/scripts/microhabitatMarkers.ts';
import { buildMapPlaceholderData } from '../src/scripts/mapPlaceholder.ts';
import { buildQrSvgParts } from '../src/scripts/qrSvg.ts';

// The schemaVersion of the published format the site's hydrate code reads.
const SITE_SCHEMA_VERSION = 1;

const rawDataset = JSON.parse(
	readFileSync(new URL('../public/data/mnbl-microhabitats.json', import.meta.url), 'utf8'),
);
const dataset = hydrateMicrohabitatDataset(rawDataset);

test('published MNBL microhabitats data uses the format version the site reads', () => {
	assert.equal(rawDataset.schemaVersion, SITE_SCHEMA_VERSION);
});

test('published MNBL microhabitats data is scored for the committed forecast file', () => {
	const label = /^Forecast (\S+) \((-?\d+)-(-?\d+) F, (\d+\.\d) in snow, /.exec(dataset.forecastLabel);
	assert.ok(label, `unexpected forecastLabel "${dataset.forecastLabel}"`);
	const [, date, lowF, highF, snowIn] = label;
	assert.equal(date, cbcForecast.date);
	// The label rounds in Python, which rounds halves to even, so compare within the rounding step.
	assert.ok(Math.abs(Number(lowF) - cbcForecast.inputs.low_f.value) <= 0.5, `low ${lowF} F`);
	assert.ok(Math.abs(Number(highF) - cbcForecast.inputs.high_f.value) <= 0.5, `high ${highF} F`);
	assert.ok(Math.abs(Number(snowIn) - cbcForecast.inputs.snow_depth_in.value) <= 0.05, `snow ${snowIn} in`);
});

test('published MNBL microhabitats data excludes all private-land outreach spots', () => {
	assert.equal(dataset.circleCode, 'MNBL');
	assert.ok(dataset.spots.length > 300);
	assert.equal(
		dataset.spots.filter((s) => s.accessTier === 'private_outreach_candidate').length,
		0,
	);
	assert.ok(dataset.attribution.includes('National Audubon Society'));
});

test('findAreaForPoint resolves Bloomington areas and excludes the St. Paul wedge', () => {
	assert.equal(findAreaForPoint(-93.255, 44.815), '17');
	const wedge = circleAreas.features.find((f) => f.properties.kind === 'not-counted');
	assert.ok(wedge, 'expected not-counted wedge in circle-areas.json');
	const ring = wedge.geometry.coordinates[0] as readonly (readonly number[])[];
	const avgLng = ring.reduce((s, p) => s + p[0], 0) / ring.length;
	const avgLat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
	assert.equal(findAreaForPoint(avgLng, avgLat), null);
});

test('summarizeAreaScouting aggregates area habitats, special access notes, and target birds', () => {
	const area5 = summarizeAreaScouting('5', dataset.spots);
	assert.ok(area5.spots.length > 0);
	assert.ok(area5.habitatCounts.length > 0);
	assert.ok(area5.unusualTargets.length > 0);
	assert.ok(area5.specialAccessNotes.some((n) => n.includes('Xcel')));
});

test('areaStats covers all 24 areas and classifies residential-heavy areas while excluding Area 19', () => {
	assert.ok(dataset.areaStats, 'expected areaStats in dataset');
	for (let i = 1; i <= 24; i += 1) {
		const stats = dataset.areaStats[String(i)];
		assert.ok(stats, `expected areaStats for area ${i}`);
		assert.ok(stats.totalAcres > 0);
	}
	const area12Spots = dataset.spots.filter((s) => s.area === '12').length;
	assert.equal(isResidentialHeavyArea('12', dataset.areaStats['12'], area12Spots), true);
	const area19Spots = dataset.spots.filter((s) => s.area === '19').length;
	assert.equal(isResidentialHeavyArea('19', dataset.areaStats['19'], area19Spots), false);
});

test('microhabitatMarkerSvg renders rounded-square habitat badges and scales to requested size', () => {
	for (const kind of MICROHABITAT_KINDS) {
		const svg = microhabitatMarkerSvg(kind, 20);
		assert.ok(svg.includes('<rect '), `expected rounded square for ${kind}`);
		assert.ok(svg.includes('width="20" height="20"'));
		assert.equal(microhabitatMarkerImageId(kind), `mh-marker-${kind}`);
	}
	assert.equal(microhabitatMarkerImageId('unknown_type'), 'mh-marker-default');
	assert.ok(microhabitatMarkerSvg('unknown_type', 26).includes('#334155'));
});

test('buildQrSvgParts produces a quiet-zoned QR path', () => {
	const parts = buildQrSvgParts('https://lizstanley.com/birdspotter/cbc/scout/#example');
	assert.ok(parts.size > 25);
	assert.ok(parts.pathData.startsWith('M'));
});

test('buildMapPlaceholderData projects all 24 areas plus outer circle and wedge', () => {
	const placeholder = buildMapPlaceholderData();
	assert.equal(placeholder.shapes.filter((s) => s.kind === 'area').length, 24);
	assert.equal(placeholder.shapes.filter((s) => s.kind === 'circle').length, 1);
	assert.equal(placeholder.shapes.filter((s) => s.kind === 'not-counted').length, 1);
});
