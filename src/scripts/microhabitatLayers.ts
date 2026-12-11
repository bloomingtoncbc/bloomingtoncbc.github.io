import type { FeatureCollection, Point } from 'geojson';
import maplibregl, { type ExpressionSpecification, type PointLike } from 'maplibre-gl';
import { isEbirdPointAt } from './ebirdLayers';
import { type MicrohabitatDataset, type MicrohabitatSpot } from './microhabitats';
import {
	MICROHABITAT_KINDS,
	MICROHABITAT_MARKER_SIZE_PX,
	microhabitatMarkerImageId,
	microhabitatMarkerSvg,
} from './microhabitatMarkers';

export const MICROHABITAT_SOURCE_ID = 'mnbl-microhabitats';
export const MICROHABITAT_LAYER_ID = 'mnbl-microhabitats-symbol';

const MARKER_PIXEL_RATIO = 2;

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	text?: string,
	className?: string,
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	if (text !== undefined) node.textContent = text;
	if (className) node.className = className;
	return node;
}

function accessBadgeClass(accessTier: string): string {
	return accessTier === 'special_access_coordinated' ? 'mh-badge mh-badge-special' : 'mh-badge mh-badge-public';
}

function buildHoverPopupContent(spot: MicrohabitatSpot): HTMLElement {
	const wrap = el('div', undefined, 'ebird-popup mh-popup');
	const badges = el('div', undefined, 'mh-badges');
	badges.append(
		el('span', spot.habitatLabel, 'mh-badge mh-badge-habitat'),
		el('span', spot.accessLabel, accessBadgeClass(spot.accessTier)),
	);
	wrap.append(badges, el('strong', `Area ${spot.area}: ${spot.name}`));
	if (spot.targets.length > 0) {
		const preview = spot.targets
			.slice(0, 3)
			.map((t) => t.species)
			.join(', ');
		const extra = spot.targets.length > 3 ? ` (+${spot.targets.length - 3} more)` : '';
		wrap.append(el('p', `Look for: ${preview}${extra}`));
	}
	wrap.append(el('p', 'Click for habitat details and weather influence', 'mh-muted'));
	return wrap;
}

function buildClickPopupContent(spot: MicrohabitatSpot, forecastLabel: string): HTMLElement {
	const wrap = el('div', undefined, 'ebird-popup mh-popup mh-popup-detail');
	const badges = el('div', undefined, 'mh-badges');
	badges.append(
		el('span', spot.habitatLabel, 'mh-badge mh-badge-habitat'),
		el('span', spot.accessLabel, accessBadgeClass(spot.accessTier)),
	);
	wrap.append(badges, el('strong', `Area ${spot.area}: ${spot.name}`));
	if (spot.detail) wrap.append(el('p', spot.detail, 'mh-muted'));
	if (spot.accessNote) wrap.append(el('p', spot.accessNote));

	if (spot.weatherSummary || forecastLabel) {
		const weatherBox = el('div', undefined, 'mh-weather-box');
		weatherBox.append(el('strong', 'Weather influence'));
		if (forecastLabel) weatherBox.append(el('p', forecastLabel, 'mh-muted'));
		if (spot.weatherSummary) weatherBox.append(el('p', spot.weatherSummary));
		wrap.append(weatherBox);
	}

	if (spot.targets.length > 0) {
		wrap.append(el('p', 'Birds to look for:', 'mh-section-label'));
		const list = el('ul');
		for (const t of spot.targets) {
			const li = el('li');
			li.append(el('strong', t.species));
			const meta = [t.weatherFit && t.weatherFit !== 'weather-neutral' ? t.weatherFit : '', t.owlWindow].filter(Boolean);
			if (meta.length > 0) li.append(document.createTextNode(` (${meta.join('; ')})`));
			if (t.tactic) li.append(el('div', t.tactic, 'mh-muted'));
			list.append(li);
		}
		wrap.append(list);
	}

	const mapsLink = el('a', `Open ${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)} in Google Maps`);
	mapsLink.href = `https://www.google.com/maps?q=${encodeURIComponent(`${spot.lat},${spot.lng}`)}`;
	mapsLink.target = '_blank';
	mapsLink.rel = 'noopener';
	const footer = el('p', undefined, 'mh-muted');
	footer.append(mapsLink);
	wrap.append(footer);
	return wrap;
}

function toFeatureCollection(spots: readonly MicrohabitatSpot[]): FeatureCollection<Point> {
	return {
		type: 'FeatureCollection',
		features: spots.map((spot) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [spot.lng, spot.lat] },
			properties: {
				id: spot.id,
				area: spot.area,
				microhabitat: spot.microhabitat,
				accessTier: spot.accessTier,
			},
		})),
	};
}

export function isMicrohabitatPointAt(map: maplibregl.Map, point: PointLike): boolean {
	if (!map.getLayer(MICROHABITAT_LAYER_ID)) return false;
	return map.queryRenderedFeatures(point, { layers: [MICROHABITAT_LAYER_ID] }).length > 0;
}

export function setMicrohabitatLayerVisible(map: maplibregl.Map, isVisible: boolean): void {
	if (!map.getLayer(MICROHABITAT_LAYER_ID)) return;
	map.setLayoutProperty(MICROHABITAT_LAYER_ID, 'visibility', isVisible ? 'visible' : 'none');
}

export function filterMicrohabitatsByArea(map: maplibregl.Map, selectedArea: string): void {
	if (!map.getLayer(MICROHABITAT_LAYER_ID)) return;
	map.setFilter(
		MICROHABITAT_LAYER_ID,
		selectedArea === 'all' ? null : ['==', ['get', 'area'], selectedArea],
	);
}

async function decodeMarker(kind: string): Promise<HTMLImageElement> {
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
		microhabitatMarkerSvg(kind, MICROHABITAT_MARKER_SIZE_PX * MARKER_PIXEL_RATIO),
	)}`;
	await image.decode();
	return image;
}

async function addMarkerImages(map: maplibregl.Map): Promise<void> {
	const kinds: readonly string[] = [...MICROHABITAT_KINDS, 'default'];
	const images = await Promise.all(kinds.map(decodeMarker));
	kinds.forEach((kind, index) => {
		const id = microhabitatMarkerImageId(kind);
		if (!map.hasImage(id)) {
			map.addImage(id, images[index], { pixelRatio: MARKER_PIXEL_RATIO });
		}
	});
}

function markerImageExpression(): ExpressionSpecification {
	return [
		'match',
		['get', 'microhabitat'],
		'groundwater_seep',
		microhabitatMarkerImageId('groundwater_seep'),
		'warm_water_outflow',
		microhabitatMarkerImageId('warm_water_outflow'),
		'conifer_grove',
		microhabitatMarkerImageId('conifer_grove'),
		'conifer_cemetery_roost',
		microhabitatMarkerImageId('conifer_cemetery_roost'),
		'south_facing_wooded_bluff',
		microhabitatMarkerImageId('south_facing_wooded_bluff'),
		'emergent_wetland',
		microhabitatMarkerImageId('emergent_wetland'),
		'open_grass_brush_edge',
		microhabitatMarkerImageId('open_grass_brush_edge'),
		'landfill_gull_staging',
		microhabitatMarkerImageId('landfill_gull_staging'),
		microhabitatMarkerImageId('default'),
	];
}

/** Draws habitat-specific rounded-square icons with hover tooltips and detailed click popups. */
export async function addMicrohabitatLayer(
	map: maplibregl.Map,
	dataset: MicrohabitatDataset,
	getSelectedArea: () => string,
): Promise<void> {
	await addMarkerImages(map);
	const byId = new Map(dataset.spots.map((s) => [s.id, s]));
	map.addSource(MICROHABITAT_SOURCE_ID, {
		type: 'geojson',
		data: toFeatureCollection(dataset.spots),
	});
	// Always place microhabitats strictly beneath eBird markers if eBird finished loading first.
	const beforeLayerId = map.getLayer('ebird-hotspots') ? 'ebird-hotspots' : undefined;
	map.addLayer(
		{
			id: MICROHABITAT_LAYER_ID,
			type: 'symbol',
			source: MICROHABITAT_SOURCE_ID,
			layout: {
				'icon-allow-overlap': true,
				'icon-ignore-placement': true,
				'icon-image': markerImageExpression(),
				'icon-size': ['interpolate', ['linear'], ['zoom'], 10.5, 0.55, 13, 1],
			},
		},
		beforeLayerId,
	);
	filterMicrohabitatsByArea(map, getSelectedArea());

	const hoverPopup = new maplibregl.Popup({
		offset: 10,
		closeButton: false,
		closeOnClick: false,
		maxWidth: '18rem',
	});
	let activePopup: maplibregl.Popup | null = null;
	let activeSpotId: string | null = null;

	map.on('mousemove', MICROHABITAT_LAYER_ID, (event) => {
		if (isEbirdPointAt(map, event.point)) {
			hoverPopup.remove();
			return;
		}
		const id = event.features?.[0]?.properties?.id;
		const spot = typeof id === 'string' ? byId.get(id) : undefined;
		if (!spot || (activePopup?.isOpen() && activeSpotId === spot.id)) {
			hoverPopup.remove();
			return;
		}
		hoverPopup.setLngLat([spot.lng, spot.lat]).setDOMContent(buildHoverPopupContent(spot)).addTo(map);
	});

	map.on('mouseleave', MICROHABITAT_LAYER_ID, () => {
		hoverPopup.remove();
	});

	map.on('click', MICROHABITAT_LAYER_ID, (event) => {
		if (isEbirdPointAt(map, event.point)) return;
		const id = event.features?.[0]?.properties?.id;
		const spot = typeof id === 'string' ? byId.get(id) : undefined;
		if (!spot) return;
		hoverPopup.remove();
		activePopup?.remove();
		activeSpotId = spot.id;
		activePopup = new maplibregl.Popup({ maxWidth: '21rem' })
			.setLngLat([spot.lng, spot.lat])
			.setDOMContent(buildClickPopupContent(spot, dataset.forecastLabel))
			.addTo(map);
		activePopup.on('close', () => {
			if (activeSpotId === spot.id) activeSpotId = null;
		});
	});
}
