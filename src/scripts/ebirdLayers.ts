import type { Feature, GeoJsonProperties } from 'geojson';
import maplibregl, { type PointLike } from 'maplibre-gl';
import { EBIRD_COPY_URL } from '../consts';

const FETCH_TIMEOUT_MS = 15_000;
const EBIRD_ATTRIBUTION = '<a href="https://ebird.org/">eBird</a>';

export const EBIRD_COLORS = {
	hotspots: '#15803d',
	sightings: '#2563eb',
	notable: '#dc2626',
} as const;

export const EBIRD_LAYERS = ['hotspots', 'sightings'] as const;
type EbirdLayer = (typeof EBIRD_LAYERS)[number];

const LAYER_IDS: Readonly<Record<EbirdLayer, string>> = {
	hotspots: 'ebird-hotspots',
	sightings: 'ebird-sightings',
};

interface Hotspot {
	readonly locId: string;
	readonly locName: string;
	readonly lat: number;
	readonly lng: number;
}

interface Observation {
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

interface EbirdCopy {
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
	return isRecord(value) && hasStrings(value, ['locId', 'locName']) && hasCoordinates(value);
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

/** @returns the copy when the body has the Worker's shape, else undefined */
function parseEbirdCopy(body: unknown): EbirdCopy | undefined {
	if (!isRecord(body) || typeof body.fetchedAt !== 'string') return undefined;
	const fetchedAt = new Date(body.fetchedAt);
	if (Number.isNaN(fetchedAt.getTime())) return undefined;
	const { hotspots, sightings, notableSightings } = body;
	if (!isArrayOf(hotspots, isHotspot)) return undefined;
	if (!isArrayOf(sightings, isObservation) || !isArrayOf(notableSightings, isObservation)) return undefined;
	return { fetchedAt, hotspots, sightings, notableSightings };
}

/**
 * The eBird layers are extra: any failure means the map shows without them, so this never throws.
 * @returns the circle's eBird copy from the Worker, or undefined when it can't be fetched or has another shape
 */
export async function fetchEbirdCopy(): Promise<EbirdCopy | undefined> {
	try {
		const response = await fetch(EBIRD_COPY_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
		if (!response.ok) return undefined;
		const copy = parseEbirdCopy(await response.json());
		if (!copy) console.warn('ebirdLayers: the eBird copy has an unexpected shape');
		return copy;
	} catch (error) {
		console.warn('ebirdLayers: could not load the eBird copy', error);
		return undefined;
	}
}

function sightingKey(observation: Observation): string {
	return `${observation.subId}|${observation.speciesCode}`;
}

function byLocation(copy: EbirdCopy): ReadonlyMap<string, SightingLocation> {
	const notableKeys = new Set(copy.notableSightings.map(sightingKey));
	const seen = new Set<string>();
	const grouped = new Map<string, LocationSighting[]>();
	for (const observation of [...copy.notableSightings, ...copy.sightings]) {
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

/** Draws the hotspots and the sightings grouped per location above the areas, with a popup on click. */
export function addEbirdLayers(map: maplibregl.Map, copy: EbirdCopy) {
	const hotspots = new Map(copy.hotspots.map((hotspot) => [hotspot.locId, hotspot]));
	const locations = byLocation(copy);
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
		type: 'circle',
		source: LAYER_IDS.hotspots,
		paint: {
			'circle-radius': 4,
			'circle-color': EBIRD_COLORS.hotspots,
			'circle-stroke-color': '#ffffff',
			'circle-stroke-width': 1,
		},
	});
	map.addLayer({
		id: LAYER_IDS.sightings,
		type: 'circle',
		source: LAYER_IDS.sightings,
		layout: { 'circle-sort-key': ['case', ['get', 'isNotable'], 1, 0] },
		paint: {
			'circle-radius': ['case', ['get', 'isNotable'], 8, 6],
			'circle-color': ['case', ['get', 'isNotable'], EBIRD_COLORS.notable, EBIRD_COLORS.sightings],
			'circle-stroke-color': '#ffffff',
			'circle-stroke-width': 1.5,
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
		new maplibregl.Popup({ maxWidth: '20rem' }).setLngLat(event.lngLat).setDOMContent(content).addTo(map);
	});
}
