export const CIRCLE_LAT = 44.8127;
export const CIRCLE_LNG = -93.2199;
export const NWS_FORECAST_URL = 'https://api.weather.gov/gridpoints/MPX/110,64/forecast';
export const NWS_OBSERVATION_URL = 'https://api.weather.gov/stations/KMSP/observations/latest';
export const NWS_ALERTS_URL = `https://api.weather.gov/alerts/active?point=${CIRCLE_LAT},${CIRCLE_LNG}`;
export const NOAA_POINT_URL = `https://forecast.weather.gov/MapClick.php?CityName=Bloomington&state=MN&lat=${CIRCLE_LAT}&lon=${CIRCLE_LNG}`;
export const NOAA_HOURLY_URL = `https://forecast.weather.gov/MapClick.php?lat=${CIRCLE_LAT}&lon=${CIRCLE_LNG}&unit=0&lg=english&FcstType=graphical`;

const FETCH_TIMEOUT_MS = 15_000;
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const;

export type WeatherIconKind =
	| 'sun'
	| 'partly-cloudy'
	| 'cloudy'
	| 'snow'
	| 'rain'
	| 'mix'
	| 'storm'
	| 'fog'
	| 'wind'
	| 'clear-night'
	| 'cloudy-night';

export interface SunTimes {
	readonly civilDawn: Date;
	readonly sunrise: Date;
	readonly sunset: Date;
	readonly civilDusk: Date;
	readonly daylightMinutes: number;
}

export interface ForecastPeriod {
	readonly number: number;
	readonly name: string;
	readonly startTime: string;
	readonly endTime: string;
	readonly isDaytime: boolean;
	readonly temperature: number;
	readonly temperatureUnit: string;
	readonly probabilityOfPrecipitation?: { readonly value: number | null };
	readonly windSpeed: string;
	readonly windDirection: string;
	readonly shortForecast: string;
	readonly detailedForecast: string;
}

export interface ForecastDay {
	readonly dateIso: string;
	readonly label: string;
	readonly isCountDay: boolean;
	readonly day: ForecastPeriod | null;
	readonly night: ForecastPeriod | null;
	readonly high: number | null;
	readonly low: number | null;
	readonly precipChance: number | null;
	readonly windSummary: string;
	readonly shortForecast: string;
	readonly icon: WeatherIconKind;
}

export interface CurrentConditions {
	readonly stationName: string;
	readonly observedAt: Date;
	readonly description: string;
	readonly tempF: number | null;
	readonly feelsLikeF: number | null;
	readonly windMph: number | null;
	readonly windGustMph: number | null;
	readonly windDir: string | null;
	readonly humidityPct: number | null;
	readonly visibilityMiles: number | null;
	readonly icon: WeatherIconKind;
}

export interface WeatherAlert {
	readonly event: string;
	readonly headline: string;
	readonly severity: string;
	readonly description: string;
	readonly ends: Date | null;
}

export interface WeatherBundle {
	readonly updatedAt: Date | null;
	readonly current: CurrentConditions | null;
	readonly periods: readonly ForecastPeriod[];
	readonly alerts: readonly WeatherAlert[];
}

export function getSunTimes(dateIso: string, lat = CIRCLE_LAT, lng = CIRCLE_LNG): SunTimes {
	const [year, month, day] = dateIso.split('-').map(Number);
	const noonUtcMs = Date.UTC(year, month - 1, day, 12, 0, 0);
	const midnightUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0);
	const jd = noonUtcMs / 86_400_000 + 2_440_587.5;
	const t = (jd - 2_451_545.0) / 36_525.0;

	const l0 = (280.46646 + t * (36_000.76983 + 0.0003032 * t)) % 360;
	const m = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
	const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
	const c =
		Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
		Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) +
		Math.sin(3 * m * RAD) * 0.000289;
	const omega = 125.04 - 1934.136 * t;
	const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
	const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
	const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
	const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));

	const y = Math.tan((eps * RAD) / 2) ** 2;
	const eqTime =
		4 *
		DEG *
		(y * Math.sin(2 * l0 * RAD) -
			2 * e * Math.sin(m * RAD) +
			4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
			0.5 * y * y * Math.sin(4 * l0 * RAD) -
			1.25 * e * e * Math.sin(2 * m * RAD));

	const noonMin = 720 - 4 * lng - eqTime;

	function hourAngleDeg(zenithDeg: number): number {
		const cosHa = Math.cos(zenithDeg * RAD) / (Math.cos(lat * RAD) * Math.cos(decl)) - Math.tan(lat * RAD) * Math.tan(decl);
		const clamped = Math.max(-1, Math.min(1, cosHa));
		return Math.acos(clamped) * DEG;
	}

	const sunHa = hourAngleDeg(90.833);
	const civilHa = hourAngleDeg(96);

	const sunriseMin = noonMin - 4 * sunHa;
	const sunsetMin = noonMin + 4 * sunHa;
	const dawnMin = noonMin - 4 * civilHa;
	const duskMin = noonMin + 4 * civilHa;

	return {
		civilDawn: new Date(midnightUtcMs + Math.round(dawnMin) * 60_000),
		sunrise: new Date(midnightUtcMs + Math.round(sunriseMin) * 60_000),
		sunset: new Date(midnightUtcMs + Math.round(sunsetMin) * 60_000),
		civilDusk: new Date(midnightUtcMs + Math.round(duskMin) * 60_000),
		daylightMinutes: Math.round(sunsetMin - sunriseMin),
	};
}

export function formatCentralTime(date: Date): string {
	return new Intl.DateTimeFormat('en-US', {
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'America/Chicago',
	}).format(date);
}

export function formatDuration(totalMinutes: number): string {
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	return `${hours}h ${minutes}m`;
}

export function cToF(celsius: number | null | undefined): number | null {
	if (typeof celsius !== 'number' || Number.isNaN(celsius)) return null;
	return Math.round((celsius * 9) / 5 + 32);
}

export function speedToMph(value: number | null | undefined, unitCode?: string): number | null {
	if (typeof value !== 'number' || Number.isNaN(value)) return null;
	if (unitCode?.includes('m_s-1')) return Math.round(value * 2.23694);
	return Math.round(value * 0.621371);
}

export function metersToMiles(meters: number | null | undefined): number | null {
	if (typeof meters !== 'number' || Number.isNaN(meters)) return null;
	const miles = meters / 1609.344;
	return miles >= 9.95 ? Math.round(miles) : Math.round(miles * 10) / 10;
}

export function degreesToCompass(deg: number | null | undefined): string | null {
	if (typeof deg !== 'number' || Number.isNaN(deg)) return null;
	const normalized = ((deg % 360) + 360) % 360;
	return COMPASS[Math.round(normalized / 22.5) % 16];
}

export function weatherIconKind(shortForecast: string, isDaytime = true): WeatherIconKind {
	const text = shortForecast.toLowerCase();
	if (text.includes('thunder') || text.includes('t-storm')) return 'storm';
	if (text.includes('sleet') || text.includes('freezing') || text.includes('wintry') || (text.includes('snow') && text.includes('rain'))) {
		return 'mix';
	}
	if (text.includes('snow') || text.includes('flurr') || text.includes('blizzard')) return 'snow';
	if (text.includes('rain') || text.includes('shower') || text.includes('drizzle')) return 'rain';
	if (text.includes('fog') || text.includes('mist') || text.includes('haze')) return 'fog';
	if (text.includes('wind') || text.includes('blustery') || text.includes('breezy')) {
		if (!text.includes('cloud') && !text.includes('sun') && !text.includes('clear')) return 'wind';
	}
	if (text.includes('overcast') || text.includes('mostly cloudy') || text === 'cloudy') return 'cloudy';
	if (text.includes('partly') || text.includes('mostly sunny') || text.includes('mostly clear') || text.includes('few clouds')) {
		return isDaytime ? 'partly-cloudy' : 'cloudy-night';
	}
	if (text.includes('cloud')) return isDaytime ? 'partly-cloudy' : 'cloudy-night';
	return isDaytime ? 'sun' : 'clear-night';
}

export function groupForecastDays(periods: readonly ForecastPeriod[], countDate: string): ForecastDay[] {
	const byDate = new Map<string, { day: ForecastPeriod | null; night: ForecastPeriod | null }>();

	for (const period of periods) {
		const dateIso = period.startTime.slice(0, 10);
		const existing = byDate.get(dateIso) ?? { day: null, night: null };
		if (period.isDaytime) {
			if (!existing.day) existing.day = period;
		} else if (!existing.night) {
			existing.night = period;
		}
		byDate.set(dateIso, existing);
	}

	const labelFmt = new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC',
	});

	const days: ForecastDay[] = [];
	for (const [dateIso, pair] of byDate.entries()) {
		const primary = pair.day ?? pair.night;
		if (!primary) continue;

		const dayPrecip = pair.day?.probabilityOfPrecipitation?.value ?? null;
		const nightPrecip = pair.night?.probabilityOfPrecipitation?.value ?? null;
		const precipValues = [dayPrecip, nightPrecip].filter((v): v is number => typeof v === 'number');
		const precipChance = precipValues.length > 0 ? Math.max(...precipValues) : null;

		const dateLabel = labelFmt.format(new Date(`${dateIso}T12:00:00Z`));
		const isTonightOnly = pair.day === null && pair.night !== null && pair.night.name.toLowerCase().includes('tonight');

		days.push({
			dateIso,
			label: isTonightOnly ? `Tonight (${dateLabel})` : dateLabel,
			isCountDay: dateIso === countDate,
			day: pair.day,
			night: pair.night,
			high: pair.day ? pair.day.temperature : null,
			low: pair.night ? pair.night.temperature : null,
			precipChance,
			windSummary: `${primary.windDirection} ${primary.windSpeed}`.trim(),
			shortForecast: primary.shortForecast,
			icon: weatherIconKind(primary.shortForecast, primary.isDaytime),
		});
	}

	return days;
}

export function forecastWindowDateIso(countDate: string): string {
	const [year, month, day] = countDate.split('-').map(Number);
	const dt = new Date(Date.UTC(year, month - 1, day - 7, 12, 0, 0));
	return dt.toISOString().slice(0, 10);
}

export function weatherIconSvg(kind: WeatherIconKind): string {
	switch (kind) {
		case 'sun':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="9" fill="#f59e0b"/><g stroke="#f59e0b" stroke-width="3" stroke-linecap="round"><line x1="24" y1="5" x2="24" y2="10"/><line x1="24" y1="38" x2="24" y2="43"/><line x1="5" y1="24" x2="10" y2="24"/><line x1="38" y1="24" x2="43" y2="24"/><line x1="10.6" y1="10.6" x2="14.1" y2="14.1"/><line x1="33.9" y1="33.9" x2="37.4" y2="37.4"/><line x1="37.4" y1="10.6" x2="33.9" y2="14.1"/><line x1="14.1" y1="33.9" x2="10.6" y2="37.4"/></g></svg>`;
		case 'partly-cloudy':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="19" cy="18" r="7" fill="#f59e0b"/><g stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"><line x1="19" y1="5" x2="19" y2="8.5"/><line x1="6" y1="18" x2="9.5" y2="18"/><line x1="10" y1="9" x2="12.5" y2="11.5"/><line x1="28" y1="9" x2="25.5" y2="11.5"/></g><path d="M16 36h20a7 7 0 0 0 1-13.9A9 9 0 0 0 19.6 20a6.5 6.5 0 0 0-3.6 16Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/></svg>`;
		case 'cloudy':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 36h23a7.5 7.5 0 0 0 1.2-14.9A10 10 0 0 0 18 18.5a7.5 7.5 0 0 0-5 17.5Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/></svg>`;
		case 'snow':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 29h24a6.5 6.5 0 0 0 1-12.9A9 9 0 0 0 19.6 14a6.5 6.5 0 0 0-7.6 15Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/><g fill="#0a7bbd"><circle cx="16" cy="35" r="2.2"/><circle cx="24" cy="38" r="2.2"/><circle cx="32" cy="35" r="2.2"/><circle cx="20" cy="42" r="1.8"/><circle cx="28" cy="42" r="1.8"/></g></svg>`;
		case 'rain':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 28h24a6.5 6.5 0 0 0 1-12.9A9 9 0 0 0 19.6 13a6.5 6.5 0 0 0-7.6 15Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/><g stroke="#0a7bbd" stroke-width="2.5" stroke-linecap="round"><line x1="17" y1="33" x2="15" y2="40"/><line x1="25" y1="33" x2="23" y2="40"/><line x1="33" y1="33" x2="31" y2="40"/></g></svg>`;
		case 'mix':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 28h24a6.5 6.5 0 0 0 1-12.9A9 9 0 0 0 19.6 13a6.5 6.5 0 0 0-7.6 15Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/><line x1="17" y1="33" x2="15" y2="40" stroke="#0a7bbd" stroke-width="2.5" stroke-linecap="round"/><circle cx="25" cy="37" r="2.3" fill="#0a7bbd"/><line x1="33" y1="33" x2="31" y2="40" stroke="#0a7bbd" stroke-width="2.5" stroke-linecap="round"/></svg>`;
		case 'storm':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 28h24a6.5 6.5 0 0 0 1-12.9A9 9 0 0 0 19.6 13a6.5 6.5 0 0 0-7.6 15Z" fill="#94a3b8" stroke="#475569" stroke-width="2" stroke-linejoin="round"/><polygon points="24,29 18,38 23,38 21,45 31,34 25.5,34" fill="#f59e0b"/></svg>`;
		case 'fog':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="#64748b" stroke-width="3" stroke-linecap="round"><line x1="8" y1="16" x2="36" y2="16"/><line x1="12" y1="24" x2="40" y2="24"/><line x1="8" y1="32" x2="34" y2="32"/></g></svg>`;
		case 'wind':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="#475569" stroke-width="3" stroke-linecap="round"><path d="M8 19h22a4 4 0 1 0-4-4"/><path d="M6 26h30a4 4 0 1 1-4 4"/><path d="M10 33h14a3.5 3.5 0 1 1-3.5 3.5"/></g></svg>`;
		case 'clear-night':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M31 11a13 13 0 1 0 6 24 11 11 0 0 1-6-24Z" fill="#475569"/></svg>`;
		case 'cloudy-night':
			return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M23 9a9 9 0 1 0 4 17 7.5 7.5 0 0 1-4-17Z" fill="#475569"/><path d="M15 36h21a6.5 6.5 0 0 0 1-12.9A8.5 8.5 0 0 0 20.5 21a6.5 6.5 0 0 0-5.5 15Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/></svg>`;
	}
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
	const response = await fetch(url, {
		headers: { Accept: 'application/geo+json' },
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as Record<string, unknown>;
}

function parseObservation(data: Record<string, unknown>): CurrentConditions | null {
	const props = data.properties as Record<string, unknown> | undefined;
	if (!props) return null;

	const timestamp = typeof props.timestamp === 'string' ? new Date(props.timestamp) : null;
	if (!timestamp || Number.isNaN(timestamp.getTime())) return null;

	const numField = (key: string): { value: number | null; unitCode?: string } => {
		const raw = props[key] as { value?: number | null; unitCode?: string } | undefined;
		return { value: typeof raw?.value === 'number' ? raw.value : null, unitCode: raw?.unitCode };
	};

	const temp = numField('temperature');
	const windChill = numField('windChill');
	const heatIndex = numField('heatIndex');
	const windSpeed = numField('windSpeed');
	const windGust = numField('windGust');
	const windDir = numField('windDirection');
	const humidity = numField('relativeHumidity');
	const visibility = numField('visibility');

	const description = typeof props.textDescription === 'string' && props.textDescription.trim() !== '' ? props.textDescription.trim() : 'Current conditions';
	const hourCentral = Number(
		new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Chicago' }).format(timestamp),
	);
	const isDaytime = hourCentral >= 7 && hourCentral < 17;

	const tempF = cToF(temp.value);
	const feelsLikeF = cToF(windChill.value) ?? cToF(heatIndex.value) ?? tempF;

	return {
		stationName: 'MSP Airport (KMSP)',
		observedAt: timestamp,
		description,
		tempF,
		feelsLikeF,
		windMph: speedToMph(windSpeed.value, windSpeed.unitCode),
		windGustMph: speedToMph(windGust.value, windGust.unitCode),
		windDir: degreesToCompass(windDir.value),
		humidityPct: humidity.value !== null ? Math.round(humidity.value) : null,
		visibilityMiles: metersToMiles(visibility.value),
		icon: weatherIconKind(description, isDaytime),
	};
}

function parseAlerts(data: Record<string, unknown>): WeatherAlert[] {
	const features = Array.isArray(data.features) ? data.features : [];
	const alerts: WeatherAlert[] = [];
	for (const feature of features) {
		const props = (feature as { properties?: Record<string, unknown> }).properties;
		if (!props || typeof props.event !== 'string') continue;
		const endsRaw = typeof props.ends === 'string' ? props.ends : typeof props.expires === 'string' ? props.expires : null;
		const ends = endsRaw ? new Date(endsRaw) : null;
		alerts.push({
			event: props.event,
			headline: typeof props.headline === 'string' ? props.headline : props.event,
			severity: typeof props.severity === 'string' ? props.severity : 'Advisory',
			description: typeof props.description === 'string' ? props.description.trim() : '',
			ends: ends && !Number.isNaN(ends.getTime()) ? ends : null,
		});
	}
	return alerts;
}

export async function fetchWeatherBundle(): Promise<WeatherBundle> {
	const [forecastRes, obsRes, alertsRes] = await Promise.allSettled([
		fetchJson(NWS_FORECAST_URL),
		fetchJson(NWS_OBSERVATION_URL),
		fetchJson(NWS_ALERTS_URL),
	]);

	let periods: ForecastPeriod[] = [];
	let updatedAt: Date | null = null;
	if (forecastRes.status === 'fulfilled') {
		const props = forecastRes.value.properties as Record<string, unknown> | undefined;
		if (Array.isArray(props?.periods)) {
			periods = props.periods as ForecastPeriod[];
		}
		const generated = typeof props?.generatedAt === 'string' ? props.generatedAt : typeof props?.updateTime === 'string' ? props.updateTime : null;
		if (generated) {
			const parsed = new Date(generated);
			if (!Number.isNaN(parsed.getTime())) updatedAt = parsed;
		}
	}

	const current = obsRes.status === 'fulfilled' ? parseObservation(obsRes.value) : null;
	const alerts = alertsRes.status === 'fulfilled' ? parseAlerts(alertsRes.value) : [];

	return { updatedAt, current, periods, alerts };
}
