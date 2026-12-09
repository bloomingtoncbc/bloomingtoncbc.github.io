import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	cToF,
	degreesToCompass,
	formatCentralTime,
	forecastWindowDateIso,
	getSunTimes,
	groupForecastDays,
	metersToMiles,
	speedToMph,
	weatherIconKind,
} from '../src/scripts/weather.ts';

test('computes Bloomington winter solstice-week sunrise and sunset accurately', () => {
	const sun = getSunTimes('2026-12-19');
	assert.equal(formatCentralTime(sun.civilDawn), '7:13 AM');
	assert.equal(formatCentralTime(sun.sunrise), '7:46 AM');
	assert.equal(formatCentralTime(sun.sunset), '4:34 PM');
	assert.equal(formatCentralTime(sun.civilDusk), '5:07 PM');
	assert.equal(sun.daylightMinutes, 527);
});

test('converts metric NWS units cleanly', () => {
	assert.equal(cToF(0), 32);
	assert.equal(cToF(-10), 14);
	assert.equal(cToF(null), null);
	assert.equal(speedToMph(16.0934, 'wmoUnit:km_h-1'), 10);
	assert.equal(speedToMph(10, 'wmoUnit:m_s-1'), 22);
	assert.equal(metersToMiles(16093.44), 10);
	assert.equal(metersToMiles(4023.36), 2.5);
	assert.equal(degreesToCompass(0), 'N');
	assert.equal(degreesToCompass(200), 'SSW');
	assert.equal(degreesToCompass(315), 'NW');
});

test('classifies NWS forecast text into weather icons', () => {
	assert.equal(weatherIconKind('Sunny', true), 'sun');
	assert.equal(weatherIconKind('Mostly Clear', false), 'cloudy-night');
	assert.equal(weatherIconKind('Clear', false), 'clear-night');
	assert.equal(weatherIconKind('Chance Light Snow', true), 'snow');
	assert.equal(weatherIconKind('Rain And Snow Likely', true), 'mix');
	assert.equal(weatherIconKind('Patchy Fog', true), 'fog');
});

test('groups daytime and nighttime forecast periods by calendar day and flags Count Day', () => {
	const days = groupForecastDays(
		[
			{
				number: 1,
				name: 'Tonight',
				startTime: '2026-12-18T18:00:00-06:00',
				endTime: '2026-12-19T06:00:00-06:00',
				isDaytime: false,
				temperature: 14,
				temperatureUnit: 'F',
				probabilityOfPrecipitation: { value: 10 },
				windSpeed: '10 mph',
				windDirection: 'NW',
				shortForecast: 'Mostly Clear',
				detailedForecast: 'Mostly clear, with a low around 14.',
			},
			{
				number: 2,
				name: 'Saturday',
				startTime: '2026-12-19T06:00:00-06:00',
				endTime: '2026-12-19T18:00:00-06:00',
				isDaytime: true,
				temperature: 26,
				temperatureUnit: 'F',
				probabilityOfPrecipitation: { value: 20 },
				windSpeed: '5 to 10 mph',
				windDirection: 'W',
				shortForecast: 'Partly Sunny',
				detailedForecast: 'Partly sunny, with a high near 26.',
			},
			{
				number: 3,
				name: 'Saturday Night',
				startTime: '2026-12-19T18:00:00-06:00',
				endTime: '2026-12-20T06:00:00-06:00',
				isDaytime: false,
				temperature: 12,
				temperatureUnit: 'F',
				probabilityOfPrecipitation: { value: 40 },
				windSpeed: '5 mph',
				windDirection: 'SW',
				shortForecast: 'Chance Light Snow',
				detailedForecast: 'A chance of snow after midnight.',
			},
		],
		'2026-12-19',
	);

	assert.equal(days.length, 2);
	assert.equal(days[0].isCountDay, false);
	assert.equal(days[0].high, null);
	assert.equal(days[0].low, 14);
	assert.equal(days[1].isCountDay, true);
	assert.equal(days[1].high, 26);
	assert.equal(days[1].low, 12);
	assert.equal(days[1].precipChance, 40);
	assert.equal(days[1].icon, 'partly-cloudy');
	assert.equal(forecastWindowDateIso('2026-12-19'), '2026-12-12');
});
