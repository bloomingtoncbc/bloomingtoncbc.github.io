import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markerSvg } from '../src/scripts/ebirdMarkers.ts';

const BINOCULARS_LENS = '<circle cx="6.5" cy="15.5" r="3.5"/>';
const BIRD_BODY = '<path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/>';

for (const [kind, color, icon, otherIcon] of [
	['hotspots', '#059669', BINOCULARS_LENS, BIRD_BODY],
	['sightings', '#d97706', BIRD_BODY, BINOCULARS_LENS],
	['notable', '#dc2626', BIRD_BODY, BINOCULARS_LENS],
] as const) {
	test(`draws a ${kind} marker as its white icon on ${color} inside a white border`, () => {
		const svg = markerSvg(kind, 30);
		assert.match(svg, new RegExp(`<circle cx="15" cy="15" r="14" fill="${color}" stroke="#ffffff" stroke-width="2"/>`));
		assert.ok(svg.includes(icon));
		assert.ok(!svg.includes(otherIcon));
		assert.match(svg, /<g transform="translate\(7 7\)" color="#ffffff">/);
	});
}

test('scales the marker to the requested size', () => {
	assert.match(markerSvg('hotspots', 60), /^<svg [^>]*viewBox="0 0 30 30" width="60" height="60"/);
});
