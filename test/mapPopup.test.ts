import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overflowOffset, popupMaxWidth } from '../src/scripts/mapPopup.ts';

const phoneMap = { left: 16, top: 100, right: 344, bottom: 580 };

test('a popup inside the map with room to spare needs no pan', () => {
	assert.deepEqual(overflowOffset({ left: 40, top: 200, right: 300, bottom: 350 }, phoneMap, 8), [0, 0]);
});

test('a popup past the right edge pans the map by the overflow plus the margin', () => {
	assert.deepEqual(overflowOffset({ left: 120, top: 200, right: 400, bottom: 350 }, phoneMap, 8), [64, 0]);
});

test('a popup past the left edge pans the map the other way', () => {
	assert.deepEqual(overflowOffset({ left: -30, top: 200, right: 250, bottom: 350 }, phoneMap, 8), [-54, 0]);
});

test('a popup past the top and bottom edges pans vertically', () => {
	assert.deepEqual(overflowOffset({ left: 40, top: 90, right: 300, bottom: 200 }, phoneMap, 8), [0, -18]);
	assert.deepEqual(overflowOffset({ left: 40, top: 450, right: 300, bottom: 600 }, phoneMap, 8), [0, 28]);
});

test('a popup wider than the map keeps its left edge in view', () => {
	assert.deepEqual(overflowOffset({ left: 0, top: 200, right: 400, bottom: 350 }, phoneMap, 8), [-24, 0]);
});

test('a popup touching the margin exactly needs no pan', () => {
	assert.deepEqual(overflowOffset({ left: 24, top: 108, right: 336, bottom: 572 }, phoneMap, 8), [0, 0]);
});

test('the popup max width never exceeds the map width less both margins', () => {
	assert.equal(popupMaxWidth('20rem'), 'min(20rem, calc(100% - 16px))');
});
