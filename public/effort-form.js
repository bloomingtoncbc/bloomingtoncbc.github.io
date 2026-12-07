// Swap the form here and in the fallback link in effort.html.
export const EFFORT_FORM = Object.freeze({
	url: 'https://docs.google.com/forms/d/e/1FAIpQLScD0l8GJokg8uqT4unuStCOFo-NRKeLrxrxJu_2yBT6qYJ6dQ/viewform',
	entries: Object.freeze({
		area: 'entry.1119648773',
		participants: 'entry.1066340398',
		footHours: 'entry.1472946272',
		footMiles: 'entry.732131415',
		carHours: 'entry.594794144',
		carMiles: 'entry.1171465412',
		countingType: 'entry.1328951532',
	}),
	fieldCounting: 'Field counting (by foot and/or vehicle)',
});

const HASH_FIELDS = ['area', 'participants', 'footHours', 'footMiles', 'carHours', 'carMiles'];
const NUMBER = /^[0-9]+(\.[0-9]+)?$/;
const AREA = /^[0-9]{1,2}$/;
const AREA_COUNT = 24;

function decode(value) {
	try {
		return decodeURIComponent(value);
	} catch {
		return '';
	}
}

function isArea(value) {
	return AREA.test(value) && Number(value) >= 1 && Number(value) <= AREA_COUNT;
}

function formValue(field, value) {
	if (field === 'area') return isArea(value) ? `Area ${Number(value)}` : null;
	return NUMBER.test(value) ? value : null;
}

/**
 * @param {string} hash location.hash: `#{area},{participants},{foot_hours},{foot_miles},{car_hours},{car_miles}`
 * @returns {string} the effort form URL, prefilled with each valid value
 */
export function buildEffortUrl(hash) {
	const values = hash.replace(/^#/, '').split(',').map(decode);
	const params = new URLSearchParams();
	HASH_FIELDS.forEach((field, i) => {
		const value = formValue(field, values[i] ?? '');
		if (value !== null) params.set(EFFORT_FORM.entries[field], value);
	});
	// URLSearchParams.size is missing before iOS 17, so test the string.
	if (params.toString() === '') return EFFORT_FORM.url;
	params.set(EFFORT_FORM.entries.countingType, EFFORT_FORM.fieldCounting);
	return `${EFFORT_FORM.url}?${params}`;
}
