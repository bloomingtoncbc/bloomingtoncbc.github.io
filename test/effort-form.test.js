import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { EFFORT_FORM, buildEffortUrl } from '../public/effort-form.js';

function paramsOf(url) {
	const parsed = new URL(url);
	assert.equal(`${parsed.origin}${parsed.pathname}`, EFFORT_FORM.url);
	return Object.fromEntries(parsed.searchParams);
}

test('prefills all six values and the field counting option', () => {
	assert.deepEqual(paramsOf(buildEffortUrl('#7,3,2.25,1.8,4.5,31.2')), {
		'entry.1119648773': 'Area 7',
		'entry.1066340398': '3',
		'entry.1472946272': '2.25',
		'entry.732131415': '1.8',
		'entry.594794144': '4.5',
		'entry.1171465412': '31.2',
		'entry.1328951532': 'Field counting (by foot and/or vehicle)',
	});
});

test('decodes URL-encoded values', () => {
	assert.equal(paramsOf(buildEffortUrl('#%32%34,1'))['entry.1119648773'], 'Area 24');
});

test('skips invalid values and keeps the valid ones', () => {
	assert.deepEqual(paramsOf(buildEffortUrl('#25,-1,1e3,,abc,5')), {
		'entry.1171465412': '5',
		'entry.1328951532': 'Field counting (by foot and/or vehicle)',
	});
});

test('sets area only for 1 through 24', () => {
	const areaOf = (hash) => paramsOf(buildEffortUrl(hash))['entry.1119648773'];
	assert.equal(areaOf('#1'), 'Area 1');
	assert.equal(areaOf('#07'), 'Area 7');
	assert.equal(areaOf('#0'), undefined);
	assert.equal(areaOf('#24'), 'Area 24');
	assert.equal(areaOf('#25'), undefined);
	assert.equal(areaOf('#100'), undefined);
	assert.equal(areaOf('#7.5'), undefined);
});

test('opens the empty form when no value is valid', () => {
	for (const hash of ['', '#', '#,,,,,', '#x,y', '#%E0%A4%A']) {
		assert.equal(buildEffortUrl(hash), EFFORT_FORM.url, hash);
	}
});

test('never takes the destination from the hash', () => {
	const url = buildEffortUrl('#https://evil.example/,3');
	assert.ok(url.startsWith(`${EFFORT_FORM.url}?`));
	assert.deepEqual(paramsOf(url), {
		'entry.1066340398': '3',
		'entry.1328951532': 'Field counting (by foot and/or vehicle)',
	});
});

test('the fallback link in effort.html matches the form', async () => {
	const html = await readFile(new URL('../public/effort.html', import.meta.url), 'utf8');
	assert.ok(html.includes(`href="${EFFORT_FORM.url}"`));
});
