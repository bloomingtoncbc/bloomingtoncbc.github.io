import type { Feature, GeoJsonProperties } from 'geojson';
import maplibregl, { type ExpressionSpecification, type PointLike } from 'maplibre-gl';
import { EBIRD_DATA_URL } from '../consts';
import { openPopupInView, popupMaxWidth } from './mapPopup';
import { EBIRD_COLORS, type EbirdMarkerKind, MARKER_SIZE_PX, markerSvg } from './ebirdMarkers';

const FETCH_TIMEOUT_MS = 15_000;
const SESSION_CACHE_KEY = 'mnbl-ebird-cache-v1';
const SESSION_CACHE_TTL_MS = 10 * 60 * 1000;
const EBIRD_ATTRIBUTION = '<a href="https://ebird.org/">eBird</a>';

const MARKER_PIXEL_RATIO = 2;

export const EBIRD_LAYERS = ['hotspots', 'sightings'] as const;
type EbirdLayer = (typeof EBIRD_LAYERS)[number];

const LAYER_IDS: Readonly<Record<EbirdLayer, string>> = {
	hotspots: 'ebird-hotspots',
	sightings: 'ebird-sightings',
};

export interface Hotspot {
	readonly locId: string;
	readonly locName: string;
	readonly lat: number;
	readonly lng: number;
	readonly numSpeciesAllTime?: number;
	readonly latestObsDt?: string;
}

export interface Observation {
	readonly speciesCode: string;
	readonly comName: string;
	readonly locId: string;
	readonly locName: string;
	readonly obsDt: string;
	readonly howMany?: number;
	readonly lat: number;
	readonly lng: number;
	readonly subId: string;
}

export interface EbirdData {
	readonly fetchedAt: Date;
	readonly hotspots: readonly Hotspot[];
	readonly sightings: readonly Observation[];
	readonly notableSightings: readonly Observation[];
}

interface LocationSighting extends Observation {
	readonly isNotable: boolean;
}

interface SightingLocation {
	readonly locName: string;
	readonly lat: number;
	readonly lng: number;
	readonly sightings: readonly LocationSighting[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function hasStrings(value: Record<string, unknown>, keys: readonly string[]): boolean {
	return keys.every((key) => typeof value[key] === 'string');
}

function hasCoordinates(value: Record<string, unknown>): boolean {
	return Number.isFinite(value.lat) && Number.isFinite(value.lng);
}

function isHotspot(value: unknown): value is Hotspot {
	return (
		isRecord(value) &&
		hasStrings(value, ['locId', 'locName']) &&
		hasCoordinates(value) &&
		(value.numSpeciesAllTime === undefined || Number.isFinite(value.numSpeciesAllTime)) &&
		(value.latestObsDt === undefined || typeof value.latestObsDt === 'string')
	);
}

const OBS_DATE = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/;

function isObservation(value: unknown): value is Observation {
	return (
		isRecord(value) &&
		hasStrings(value, ['speciesCode', 'comName', 'locId', 'locName', 'obsDt', 'subId']) &&
		OBS_DATE.test(value.obsDt as string) &&
		(value.howMany === undefined || Number.isFinite(value.howMany)) &&
		hasCoordinates(value)
	);
}

function isArrayOf<T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] {
	return Array.isArray(value) && value.every(isItem);
}

/** @returns the data when the body has the expected shape, else undefined */
function parseEbirdData(body: unknown): EbirdData | undefined {
	if (!isRecord(body) || typeof body.fetchedAt !== 'string') return undefined;
	const fetchedAt = new Date(body.fetchedAt);
	if (Number.isNaN(fetchedAt.getTime())) return undefined;
	const { hotspots, sightings, notableSightings } = body;
	if (!isArrayOf(hotspots, isHotspot)) return undefined;
	if (!isArrayOf(sightings, isObservation) || !isArrayOf(notableSightings, isObservation)) return undefined;
	return { fetchedAt, hotspots, sightings, notableSightings };
}

function readSessionCache(): EbirdData | undefined {
	try {
		if (typeof sessionStorage === 'undefined') return undefined;
		const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
		if (!raw) return undefined;
		const parsed = JSON.parse(raw) as { savedAt?: number; body?: unknown };
		if (typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > SESSION_CACHE_TTL_MS) {
			return undefined;
		}
		return parseEbirdData(parsed.body);
	} catch {
		return undefined;
	}
}

function writeSessionCache(body: unknown): void {
	try {
		if (typeof sessionStorage === 'undefined') return;
		sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), body }));
	} catch {
		// Ignore quota or private-mode storage errors.
	}
}

/**
 * The eBird layers are extra: any failure means the map shows without them, so this never throws.
 * Reuses a 10-minute tab-only sessionStorage cache so refreshes draw markers immediately.
 * @returns the circle's eBird data, or undefined when it can't be fetched or has another shape
 */
export async function fetchEbirdData(): Promise<EbirdData | undefined> {
	const cached = readSessionCache();
	if (cached) return cached;
	try {
		const response = await fetch(EBIRD_DATA_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
		if (!response.ok) return undefined;
		const body: unknown = await response.json();
		const data = parseEbirdData(body);
		if (!data) {
			console.warn('ebirdLayers: the eBird data has an unexpected shape');
			return undefined;
		}
		writeSessionCache(body);
		return data;
	} catch (error) {
		console.warn('ebirdLayers: could not load the eBird data', error);
		return undefined;
	}
}

function sightingKey(observation: Observation): string {
	return `${observation.subId}|${observation.speciesCode}`;
}

function byLocation(data: EbirdData): ReadonlyMap<string, SightingLocation> {
	const notableKeys = new Set(data.notableSightings.map(sightingKey));
	const seen = new Set<string>();
	const grouped = new Map<string, LocationSighting[]>();
	for (const observation of [...data.notableSightings, ...data.sightings]) {
		const key = sightingKey(observation);
		if (seen.has(key)) continue;
		seen.add(key);
		const atLocation = grouped.get(observation.locId) ?? [];
		atLocation.push({ ...observation, isNotable: notableKeys.has(key) });
		grouped.set(observation.locId, atLocation);
	}
	return new Map(
		[...grouped].map(([locId, sightings]) => {
			const { locName, lat, lng } = sightings[0];
			const sorted = sightings.sort(
				(a, b) => Number(b.isNotable) - Number(a.isNotable) || a.comName.localeCompare(b.comName),
			);
			return [locId, { locName, lat, lng, sightings: sorted }];
		}),
	);
}

function pointFeature(coordinates: [number, number], properties: GeoJsonProperties): Feature {
	return { type: 'Feature', properties, geometry: { type: 'Point', coordinates } };
}

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** @returns an eBird date such as `2026-12-05 15:33` as `Dec 5` */
function formatObsDate(obsDt: string): string {
	const [year, month, day] = obsDt.slice(0, 10).split('-').map(Number);
	return dateFormat.format(new Date(year, month - 1, day));
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	if (text !== undefined) node.textContent = text;
	return node;
}

function link(href: string, text: string): HTMLAnchorElement {
	const anchor = element('a', text);
	anchor.href = href;
	anchor.target = '_blank';
	anchor.rel = 'noopener';
	return anchor;
}

function hotspotUrl(locId: string): string {
	return `https://ebird.org/hotspot/${encodeURIComponent(locId)}`;
}

function hotspotPopup(hotspot: Hotspot): HTMLElement {
	const content = element('div');
	content.className = 'ebird-popup';
	const title = element('strong');
	title.append(link(hotspotUrl(hotspot.locId), hotspot.locName));
	content.append(title, element('p', 'eBird hotspot'));
	if (hotspot.numSpeciesAllTime !== undefined) {
		content.append(element('p', `All-time species: ${hotspot.numSpeciesAllTime}`));
	}
	if (hotspot.latestObsDt) {
		content.append(element('p', `Latest checklist: ${hotspot.latestObsDt.slice(0, 10)}`));
	}
	return content;
}

function sightingsPopup(location: SightingLocation, isHotspot: boolean, locId: string): HTMLElement {
	const content = element('div');
	content.className = 'ebird-popup';
	const title = element('strong');
	title.append(isHotspot ? link(hotspotUrl(locId), location.locName) : location.locName);
	const list = element('ul');
	for (const sighting of location.sightings) {
		const item = element('li');
		const species = element(sighting.isNotable ? 'strong' : 'span', sighting.comName);
		const count = sighting.howMany === undefined ? 'present' : String(sighting.howMany);
		item.append(
			species,
			`: ${count}, ${formatObsDate(sighting.obsDt)} `,
			link(`https://ebird.org/checklist/${encodeURIComponent(sighting.subId)}`, 'checklist'),
		);
		if (sighting.isNotable) item.classList.add('notable');
		list.append(item);
	}
	content.append(title, list);
	return content;
}

/** @returns whether an eBird point is drawn at `point`, so a click there is for the point, not the area under it */
export function isEbirdPointAt(map: maplibregl.Map, point: PointLike): boolean {
	const layers = Object.values(LAYER_IDS).filter((id) => map.getLayer(id));
	return layers.length > 0 && map.queryRenderedFeatures(point, { layers }).length > 0;
}

export function setEbirdLayerVisible(map: maplibregl.Map, layer: EbirdLayer, isVisible: boolean) {
	map.setLayoutProperty(LAYER_IDS[layer], 'visibility', isVisible ? 'visible' : 'none');
}

function markerImageId(kind: EbirdMarkerKind): string {
	return `ebird-marker-${kind}`;
}

async function decodeMarker(kind: EbirdMarkerKind): Promise<HTMLImageElement> {
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markerSvg(kind, MARKER_SIZE_PX * MARKER_PIXEL_RATIO))}`;
	await image.decode();
	return image;
}

async function addMarkerImages(map: maplibregl.Map) {
	const kinds = Object.keys(EBIRD_COLORS) as EbirdMarkerKind[];
	const images = await Promise.all(kinds.map(decodeMarker));
	kinds.forEach((kind, index) => map.addImage(markerImageId(kind), images[index], { pixelRatio: MARKER_PIXEL_RATIO }));
}

/** Full size crowds the whole-circle view, so markers shrink to half as the map zooms out. */
function zoomedIconSize(fullSize: number | ExpressionSpecification): ExpressionSpecification {
	return ['interpolate', ['linear'], ['zoom'], 11, ['*', 0.5, fullSize], 13, fullSize];
}

// Notable sightings are larger too, so they stand out without relying on red alone.
const NOTABLE_ICON_SCALE = 1.2;

const MARKER_LAYOUT = { 'icon-allow-overlap': true, 'icon-ignore-placement': true } as const;

/**
 * Draws the hotspots and the sightings grouped per location above the areas, with a popup on click.
 * @throws when a marker image can't be decoded, before anything is added to the map
 */
export async function addEbirdLayers(map: maplibregl.Map, data: EbirdData) {
	await addMarkerImages(map);
	const hotspots = new Map(data.hotspots.map((hotspot) => [hotspot.locId, hotspot]));
	const locations = byLocation(data);
	map.addSource(LAYER_IDS.hotspots, {
		type: 'geojson',
		attribution: EBIRD_ATTRIBUTION,
		data: {
			type: 'FeatureCollection',
			features: [...hotspots.values()].map((h) => pointFeature([h.lng, h.lat], { locId: h.locId })),
		},
	});
	map.addSource(LAYER_IDS.sightings, {
		type: 'geojson',
		attribution: EBIRD_ATTRIBUTION,
		data: {
			type: 'FeatureCollection',
			features: [...locations].map(([locId, location]) =>
				pointFeature([location.lng, location.lat], {
					locId,
					isNotable: location.sightings.some((sighting) => sighting.isNotable),
				}),
			),
		},
	});
	map.addLayer({
		id: LAYER_IDS.hotspots,
		type: 'symbol',
		source: LAYER_IDS.hotspots,
		layout: { ...MARKER_LAYOUT, 'icon-image': markerImageId('hotspots'), 'icon-size': zoomedIconSize(1) },
	});
	map.addLayer({
		id: LAYER_IDS.sightings,
		type: 'symbol',
		source: LAYER_IDS.sightings,
		layout: {
			...MARKER_LAYOUT,
			'icon-image': ['case', ['get', 'isNotable'], markerImageId('notable'), markerImageId('sightings')],
			'icon-size': zoomedIconSize(['case', ['get', 'isNotable'], NOTABLE_ICON_SCALE, 1]),
			'symbol-sort-key': ['case', ['get', 'isNotable'], 1, 0],
		},
	});

	map.on('click', (event) => {
		const feature = map.queryRenderedFeatures(event.point, { layers: Object.values(LAYER_IDS) })[0];
		const locId = feature?.properties.locId;
		if (typeof locId !== 'string') return;
		const location = feature.layer.id === LAYER_IDS.sightings ? locations.get(locId) : undefined;
		const hotspot = hotspots.get(locId);
		const content = location ? sightingsPopup(location, hotspot !== undefined, locId) : hotspot && hotspotPopup(hotspot);
		if (!content) return;
		openPopupInView(map, new maplibregl.Popup({ maxWidth: popupMaxWidth('20rem') }).setLngLat(event.lngLat).setDOMContent(content));
	});
}
