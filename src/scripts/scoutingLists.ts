import type { EbirdData, Hotspot, Observation } from './ebirdLayers';
import {
	findAreaForPoint,
	isResidentialHeavyArea,
	summarizeAreaScouting,
	type MicrohabitatDataset,
	type MicrohabitatSpot,
} from './microhabitats';

interface RenderScoutingOptions {
	readonly root: HTMLElement;
	readonly selectedArea: string;
	readonly dataset: MicrohabitatDataset | undefined;
	readonly isMicrohabitatsLoading: boolean;
	readonly ebirdData: EbirdData | undefined;
	readonly isEbirdLoading: boolean;
}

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

function extLink(href: string, text: string): HTMLAnchorElement {
	const a = el('a', text);
	a.href = href;
	a.target = '_blank';
	a.rel = 'noopener';
	return a;
}

function summaryHeading(text: string): HTMLElement {
	const summary = el('summary');
	summary.append(el('h2', text));
	return summary;
}

function areaText(area: string | null): string {
	return area ? `Area ${area}` : 'Outside areas';
}

function dedupeSightings(data: EbirdData): Array<Observation & { isNotable: boolean; area: string | null }> {
	const notableKeys = new Set(data.notableSightings.map((o) => `${o.subId}|${o.speciesCode}`));
	const seen = new Set<string>();
	const rows: Array<Observation & { isNotable: boolean; area: string | null }> = [];
	for (const obs of [...data.notableSightings, ...data.sightings]) {
		const key = `${obs.subId}|${obs.speciesCode}`;
		if (seen.has(key)) continue;
		seen.add(key);
		rows.push({ ...obs, isNotable: notableKeys.has(key), area: findAreaForPoint(obs.lng, obs.lat) });
	}
	return rows.sort((a, b) => Number(b.isNotable) - Number(a.isNotable) || a.comName.localeCompare(b.comName));
}

function hotspotsWithArea(data: EbirdData | undefined): Array<Hotspot & { area: string | null }> {
	return (data?.hotspots ?? [])
		.map((h) => ({ ...h, area: findAreaForPoint(h.lng, h.lat) }))
		.sort(
			(a, b) =>
				(b.numSpeciesAllTime ?? -1) - (a.numSpeciesAllTime ?? -1) || a.locName.localeCompare(b.locName),
		);
}

/** @returns a function that builds the body now, since the `toggle` event fires only after the current task */
function attachLazyBody(details: HTMLDetailsElement, buildBody: () => Node | readonly Node[]): () => void {
	let rendered = false;
	const render = () => {
		if (rendered) return;
		rendered = true;
		const content = buildBody();
		if (Array.isArray(content)) {
			details.append(...content);
		} else {
			details.append(content as Node);
		}
	};
	details.addEventListener('toggle', () => {
		if (details.open) render();
	});
	return render;
}

function buildSightingsCard(
	selectedArea: string,
	ebirdData: EbirdData | undefined,
	isEbirdLoading: boolean,
): HTMLElement {
	const details = el('details', undefined, 'scouting-card');
	const scopeLabel = selectedArea === 'all' ? 'MNBL' : `Area ${selectedArea}`;

	if (isEbirdLoading && !ebirdData) {
		details.append(summaryHeading(`Recent eBird Sightings Inside ${scopeLabel} (loading...)`));
		details.append(el('p', 'Loading recent 7-day sightings from eBird...', 'scouting-muted'));
		return details;
	}

	if (!ebirdData) {
		details.append(summaryHeading(`Recent eBird Sightings Inside ${scopeLabel} (unavailable)`));
		details.append(
			el(
				'p',
				'Live eBird data could not be loaded from this address. Open on https://bloomingtoncbc.org or http://localhost:4321 to fetch from the eBird worker.',
				'scouting-muted',
			),
		);
		return details;
	}

	const allRows = dedupeSightings(ebirdData);
	const rows = selectedArea === 'all' ? allRows : allRows.filter((r) => r.area === selectedArea);
	const speciesCount = new Set(rows.map((r) => r.speciesCode)).size;

	details.append(
		summaryHeading(`Recent eBird Sightings Inside ${scopeLabel} (${speciesCount} species)`),
	);

	if (rows.length === 0) {
		details.append(el('p', 'No recent 7-day eBird sightings reported inside this area.', 'scouting-muted'));
		return details;
	}

	attachLazyBody(details, () => {
		const tableWrap = el('div', undefined, 'scouting-table-wrap');
		const table = el('table', undefined, 'scouting-table');
		const thead = el('thead');
		const headRow = el('tr');
		const headers =
			selectedArea === 'all'
				? ['Species', 'Count', 'Area', 'Location', 'Date']
				: ['Species', 'Count', 'Location', 'Date'];
		for (const h of headers) headRow.append(el('th', h));
		thead.append(headRow);
		table.append(thead);

		const tbody = el('tbody');
		for (const s of rows) {
			const tr = el('tr');
			const spTd = el('td');
			spTd.append(el(s.isNotable ? 'strong' : 'span', s.comName));
			if (s.isNotable) spTd.append(el('span', ' Notable', 'scouting-notable-tag'));
			tr.append(spTd);
			tr.append(el('td', s.howMany === undefined ? 'X' : String(s.howMany)));
			if (selectedArea === 'all') tr.append(el('td', areaText(s.area)));
			tr.append(el('td', s.locName));
			const dateTd = el('td');
			dateTd.append(
				extLink(`https://ebird.org/checklist/${encodeURIComponent(s.subId)}`, s.obsDt.slice(0, 10)),
			);
			tr.append(dateTd);
			tbody.append(tr);
		}
		table.append(tbody);
		tableWrap.append(table);
		return tableWrap;
	});
	return details;
}

function buildHotspotsCard(
	selectedArea: string,
	ebirdData: EbirdData | undefined,
	isEbirdLoading: boolean,
): HTMLElement {
	const details = el('details', undefined, 'scouting-card');
	const scopeLabel = selectedArea === 'all' ? 'MNBL' : `Area ${selectedArea}`;

	if (isEbirdLoading && !ebirdData) {
		details.append(summaryHeading(`eBird Hotspots Inside ${scopeLabel} (loading...)`));
		details.append(el('p', 'Loading eBird hotspots...', 'scouting-muted'));
		return details;
	}

	if (!ebirdData) {
		details.append(summaryHeading(`eBird Hotspots Inside ${scopeLabel} (unavailable)`));
		details.append(
			el(
				'p',
				'Live eBird hotspots could not be loaded from this address. Open on https://bloomingtoncbc.org or http://localhost:4321.',
				'scouting-muted',
			),
		);
		return details;
	}

	const withArea = hotspotsWithArea(ebirdData);
	const rows = selectedArea === 'all' ? withArea : withArea.filter((h) => h.area === selectedArea);

	details.append(summaryHeading(`eBird Hotspots Inside ${scopeLabel} (${rows.length})`));

	if (rows.length === 0) {
		details.append(el('p', 'No eBird hotspots mapped inside this area.', 'scouting-muted'));
		return details;
	}

	attachLazyBody(details, () => {
		const tableWrap = el('div', undefined, 'scouting-table-wrap');
		const table = el('table', undefined, 'scouting-table');
		const thead = el('thead');
		const headRow = el('tr');
		headRow.append(el('th', 'Hotspot'));
		if (selectedArea === 'all') headRow.append(el('th', 'Area'));
		headRow.append(el('th', 'All-Time Species'), el('th', 'Latest Checklist'));
		thead.append(headRow);
		table.append(thead);

		const tbody = el('tbody');
		for (const h of rows) {
			const tr = el('tr');
			const td = el('td');
			td.append(extLink(`https://ebird.org/hotspot/${encodeURIComponent(h.locId)}`, h.locName));
			tr.append(td);
			if (selectedArea === 'all') tr.append(el('td', areaText(h.area)));
			tr.append(
				el('td', h.numSpeciesAllTime !== undefined ? String(h.numSpeciesAllTime) : '-'),
				el('td', h.latestObsDt ? h.latestObsDt.slice(0, 10) : '-'),
			);
			tbody.append(tr);
		}
		table.append(tbody);
		tableWrap.append(table);
		return tableWrap;
	});
	return details;
}

function buildMicrohabitatDetailBox(spot: MicrohabitatSpot, forecastLabel: string): HTMLElement {
	const box = el('div', undefined, 'mh-expand-box');
	if (spot.detail) {
		const p = el('p');
		p.append(el('strong', 'Habitat: '), document.createTextNode(spot.detail));
		box.append(p);
	}
	if (spot.accessNote) {
		const p = el('p');
		p.append(el('strong', 'Access: '), document.createTextNode(spot.accessNote));
		box.append(p);
	}
	if (spot.weatherSummary || forecastLabel) {
		const p = el('p');
		p.append(
			el('strong', 'Weather influence: '),
			document.createTextNode(spot.weatherSummary || forecastLabel),
		);
		box.append(p);
	}
	if (spot.targets.length > 0) {
		const ul = el('ul');
		for (const t of spot.targets) {
			const li = el('li');
			li.append(el('strong', t.species));
			const meta = [t.weatherFit && t.weatherFit !== 'weather-neutral' ? t.weatherFit : '', t.owlWindow].filter(Boolean);
			if (meta.length > 0) li.append(document.createTextNode(` (${meta.join('; ')})`));
			if (t.tactic) li.append(document.createTextNode(`: ${t.tactic}`));
			ul.append(li);
		}
		box.append(ul);
	}
	const mapP = el('p', undefined, 'scouting-muted');
	mapP.append(
		extLink(
			`https://www.google.com/maps?q=${encodeURIComponent(`${spot.lat},${spot.lng}`)}`,
			`Open ${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)} in Google Maps`,
		),
	);
	box.append(mapP);
	return box;
}

function isGenericSpotName(name: string): boolean {
	return name.startsWith('Unnamed ') || name.startsWith('NLCD ') || name.startsWith('South-facing wooded bluff (');
}

function sortSpotsForTable(spots: readonly MicrohabitatSpot[]): MicrohabitatSpot[] {
	return [...spots].sort((a, b) => {
		const areaDiff = Number(a.area) - Number(b.area);
		if (!Number.isNaN(areaDiff) && areaDiff !== 0) return areaDiff;
		const genericDiff = Number(isGenericSpotName(a.name)) - Number(isGenericSpotName(b.name));
		if (genericDiff !== 0) return genericDiff;
		return a.habitatLabel.localeCompare(b.habitatLabel) || a.name.localeCompare(b.name);
	});
}

/** @returns the spot's row, opened, or undefined when the spot is not listed */
type RevealSpot = (spotId: string) => HTMLElement | undefined;

interface MicrohabitatList {
	readonly nodes: readonly Node[];
	readonly revealSpot: RevealSpot;
}

interface ListedRow {
	readonly row: HTMLTableRowElement;
	readonly setOpen: (isOpen: boolean) => void;
}

function buildMicrohabitatRow(
	spot: MicrohabitatSpot,
	showAreaCol: boolean,
	forecastLabel: string,
): { readonly rows: readonly HTMLTableRowElement[]; readonly listed: ListedRow } {
	const tr = el('tr', undefined, 'mh-list-row');
	const nameTd = el('td');
	const btn = el('button', undefined, 'mh-expand-btn');
	btn.type = 'button';
	btn.setAttribute('aria-expanded', 'false');
	const arrow = el('span', '▸ ', 'mh-arrow');
	btn.append(arrow, el('strong', spot.name));
	nameTd.append(btn);
	tr.append(nameTd, el('td', spot.habitatLabel));
	if (showAreaCol) tr.append(el('td', `Area ${spot.area}`));
	tr.append(el('td', spot.accessLabel));
	const previewList = spot.targets.slice(0, 4).map((t) => t.species);
	const extra = spot.targets.length > 4 ? ` (+${spot.targets.length - 4} more)` : '';
	tr.append(el('td', previewList.length > 0 ? `${previewList.join(', ')}${extra}` : 'General check'));

	const detailTr = el('tr', undefined, 'mh-detail-row');
	detailTr.hidden = true;
	const detailTd = el('td');
	detailTd.colSpan = showAreaCol ? 5 : 4;
	detailTr.append(detailTd);
	let detailRendered = false;

	const setOpen = (isOpen: boolean) => {
		if (isOpen && !detailRendered) {
			detailRendered = true;
			detailTd.append(buildMicrohabitatDetailBox(spot, forecastLabel));
		}
		detailTr.hidden = !isOpen;
		btn.setAttribute('aria-expanded', String(isOpen));
		arrow.textContent = isOpen ? '▾ ' : '▸ ';
		tr.classList.toggle('is-open', isOpen);
	};
	tr.addEventListener('click', () => setOpen(detailTr.hidden));
	btn.addEventListener('click', (event) => {
		event.stopPropagation();
		setOpen(detailTr.hidden);
	});
	return { rows: [tr, detailTr], listed: { row: tr, setOpen } };
}

function buildMicrohabitatList(
	spots: readonly MicrohabitatSpot[],
	selectedArea: string,
	forecastLabel: string,
): MicrohabitatList {
	const controlsRow = el('div', undefined, 'mh-filter-row');
	controlsRow.append(
		el(
			'p',
			'Sorted by area. Click any row to expand its description, access note, weather influence, and birds to look for.',
			'scouting-muted',
		),
	);

	const habitatCounts = new Map<string, { label: string; count: number }>();
	for (const spot of spots) {
		const prev = habitatCounts.get(spot.microhabitat);
		habitatCounts.set(spot.microhabitat, {
			label: spot.habitatLabel,
			count: (prev?.count ?? 0) + 1,
		});
	}

	let activeHabitat = 'all';
	const select = el('select', undefined, 'mh-filter-select');
	if (habitatCounts.size > 1) {
		const filterLabel = el('label', undefined, 'mh-filter-label');
		filterLabel.append(document.createTextNode('Habitat: '));
		const allOpt = el('option', `All habitats (${spots.length})`);
		allOpt.value = 'all';
		select.append(allOpt);
		for (const [slug, info] of [...habitatCounts.entries()].sort((a, b) =>
			a[1].label.localeCompare(b[1].label),
		)) {
			const opt = el('option', `${info.label} (${info.count})`);
			opt.value = slug;
			select.append(opt);
		}
		select.addEventListener('change', () => {
			activeHabitat = select.value;
			renderRows();
		});
		filterLabel.append(select);
		controlsRow.append(filterLabel);
	}

	const showAreaCol = selectedArea === 'all';
	const tableWrap = el('div', undefined, 'scouting-table-wrap');
	const table = el('table', undefined, 'scouting-table');
	const thead = el('thead');
	const headRow = el('tr');
	headRow.append(el('th', 'Spot'), el('th', 'Habitat Type'));
	if (showAreaCol) headRow.append(el('th', 'Area'));
	headRow.append(el('th', 'Access'), el('th', 'Birds to Look For'));
	thead.append(headRow);
	table.append(thead);

	const tbody = el('tbody');
	const listedById = new Map<string, ListedRow>();
	function renderRows() {
		tbody.replaceChildren();
		listedById.clear();
		const visible =
			activeHabitat === 'all' ? spots : spots.filter((s) => s.microhabitat === activeHabitat);
		for (const spot of visible) {
			const { rows, listed } = buildMicrohabitatRow(spot, showAreaCol, forecastLabel);
			listedById.set(spot.id, listed);
			tbody.append(...rows);
		}
	}

	renderRows();
	table.append(tbody);
	tableWrap.append(table);

	const revealSpot: RevealSpot = (spotId) => {
		if (!listedById.has(spotId) && activeHabitat !== 'all') {
			activeHabitat = 'all';
			select.value = 'all';
			renderRows();
		}
		const listed = listedById.get(spotId);
		if (!listed) return undefined;
		listed.setOpen(true);
		return listed.row;
	};
	return { nodes: [controlsRow, tableWrap], revealSpot };
}

interface MicrohabitatsCard {
	readonly element: HTMLElement;
	readonly revealSpot: RevealSpot;
}

function buildMicrohabitatsCard(
	selectedArea: string,
	dataset: MicrohabitatDataset | undefined,
	isMicrohabitatsLoading: boolean,
): MicrohabitatsCard {
	const details = el('details', undefined, 'scouting-card');
	const scopeLabel = selectedArea === 'all' ? 'MNBL' : `Area ${selectedArea}`;
	const unlisted: MicrohabitatsCard = { element: details, revealSpot: () => undefined };

	if (isMicrohabitatsLoading && !dataset) {
		details.append(summaryHeading(`Microhabitats Inside ${scopeLabel} (loading...)`));
		details.append(el('p', 'Loading microhabitats...', 'scouting-muted'));
		return unlisted;
	}

	if (!dataset) {
		details.append(summaryHeading(`Microhabitats Inside ${scopeLabel} (unavailable)`));
		return unlisted;
	}

	const rawSpots =
		selectedArea === 'all' ? dataset.spots : dataset.spots.filter((s) => s.area === selectedArea);
	const spots = sortSpotsForTable(rawSpots);
	details.append(summaryHeading(`Microhabitats Inside ${scopeLabel} (${spots.length})`));

	if (spots.length === 0) {
		details.append(el('p', 'No public or special-access microhabitat spots mapped here.', 'scouting-muted'));
		return unlisted;
	}

	let list: MicrohabitatList | undefined;
	const renderBody = attachLazyBody(details, () => {
		list = buildMicrohabitatList(spots, selectedArea, dataset.forecastLabel);
		return list.nodes;
	});
	const revealSpot: RevealSpot = (spotId) => {
		if (!spots.some((s) => s.id === spotId)) return undefined;
		details.open = true;
		renderBody();
		return list?.revealSpot(spotId);
	};
	return { element: details, revealSpot };
}

function buildAreaGuideBox(
	selectedArea: string,
	dataset: MicrohabitatDataset,
	ebirdData: EbirdData | undefined,
	isEbirdLoading: boolean,
): HTMLElement {
	const summary = summarizeAreaScouting(selectedArea, dataset.spots);
	const stats = dataset.areaStats?.[selectedArea];
	const box = el('div', undefined, 'area-scouting-guide');
	box.append(el('h2', `Area ${selectedArea} Scouting Guide`));
	box.append(
		el(
			'p',
			`Weather context: ${dataset.forecastLabel}. Only public parks, trails, cemeteries, roadside overlooks, and coordinated special-access spots are listed.`,
			'scouting-muted',
		),
	);

	if (summary.specialAccessNotes.length > 0) {
		const noteBox = el('div', undefined, 'scouting-access-callout');
		noteBox.append(el('strong', 'Special access note: '));
		noteBox.append(document.createTextNode(summary.specialAccessNotes.join(' ')));
		box.append(noteBox);
	}

	box.append(el('h3', 'eBird hotspots to check'));
	if (isEbirdLoading && !ebirdData) {
		box.append(el('p', 'Loading eBird hotspots for this area...', 'scouting-muted'));
	} else if (!ebirdData) {
		box.append(
			el(
				'p',
				'Live eBird hotspots could not be reached from this address; view on https://bloomingtoncbc.org or http://localhost:4321.',
				'scouting-muted',
			),
		);
	} else {
		const areaHotspots = hotspotsWithArea(ebirdData).filter((h) => h.area === selectedArea);
		if (areaHotspots.length > 0) {
			const ul = el('ul', undefined, 'scouting-hotspot-list');
			for (const h of areaHotspots) {
				const li = el('li');
				li.append(extLink(`https://ebird.org/hotspot/${encodeURIComponent(h.locId)}`, h.locName));
				if (h.numSpeciesAllTime !== undefined) {
					li.append(document.createTextNode(` (${h.numSpeciesAllTime} all-time species)`));
				}
				ul.append(li);
			}
			box.append(ul);
		} else {
			box.append(
				el('p', 'No public eBird hotspots are mapped inside this area; focus on the microhabitats and neighborhood routes below.'),
			);
		}

		const areaSightings = dedupeSightings(ebirdData).filter((s) => s.area === selectedArea);
		if (areaSightings.length > 0) {
			const topRecent = areaSightings
				.slice(0, 8)
				.map((s) => s.comName)
				.join(', ');
			const more = areaSightings.length > 8 ? ` (+${areaSightings.length - 8} more in the sightings list below)` : '';
			const p = el('p');
			p.append(el('strong', 'Reported here in the last 7 days: '), document.createTextNode(`${topRecent}${more}.`));
			box.append(p);
		}
	}

	if (isResidentialHeavyArea(selectedArea, stats, summary.spots.length)) {
		box.append(el('h3', 'Neighborhood and feeder scouting'));
		const pctNote = stats ? `about ${stats.developedPct}% developed/residential` : 'heavily residential';
		box.append(
			el(
				'p',
				`Area ${selectedArea} is ${pctNote}. In addition to parks and natural pockets, plan to drive or walk slowly through quiet residential streets looking for active backyard feeders, brushy yard edges, berry-bearing crabapples, and mature spruce or cedar yard trees. Neighborhood feeders often produce Red-breasted Nuthatch, Purple Finch, Pine Siskin, Red-bellied Woodpecker, White-throated Sparrow, and Cooper's or Sharp-shinned Hawk patrolling yard flocks.`,
			),
		);
	}

	if (summary.habitatCounts.length > 0) {
		box.append(el('h3', 'Microhabitats in this area'));
		const habText = summary.habitatCounts.map((h) => `${h.label} (${h.count})`).join(', ');
		box.append(
			el(
				'p',
				`Mapped accessible microhabitats: ${habText}. Expand the Microhabitats list below, or click a dot on the map and follow its details link, for coordinates and spot-by-spot notes.`,
			),
		);
	}

	if (summary.unusualTargets.length > 0 || summary.owlTargets.length > 0) {
		box.append(el('h3', 'Birds to look for here'));
		const ul = el('ul');
		for (const t of summary.unusualTargets.slice(0, 8)) {
			const li = el('li');
			li.append(el('strong', t.species));
			if (t.weatherFit && t.weatherFit !== 'weather-neutral') {
				li.append(document.createTextNode(` (${t.weatherFit})`));
			}
			if (t.tactic) li.append(document.createTextNode(`: ${t.tactic}`));
			ul.append(li);
		}
		for (const owl of summary.owlTargets.slice(0, 4)) {
			const li = el('li');
			li.append(el('strong', owl.species));
			if (owl.owlWindow) li.append(document.createTextNode(` [${owl.owlWindow}]`));
			if (owl.tactic) li.append(document.createTextNode(`: ${owl.tactic}`));
			ul.append(li);
		}
		box.append(ul);
	}

	return box;
}

export interface ScoutingSection {
	/** Opens the microhabitat list at a spot's row, clearing a habitat filter that hides it. */
	readonly revealMicrohabitat: RevealSpot;
}

export function renderScoutingSection({
	root,
	selectedArea,
	dataset,
	isMicrohabitatsLoading,
	ebirdData,
	isEbirdLoading,
}: RenderScoutingOptions): ScoutingSection {
	root.replaceChildren();

	if (selectedArea !== 'all' && dataset) {
		root.append(buildAreaGuideBox(selectedArea, dataset, ebirdData, isEbirdLoading));
	}

	const microhabitatsCard = buildMicrohabitatsCard(selectedArea, dataset, isMicrohabitatsLoading);
	const cards = el('div', undefined, 'scouting-cards');
	cards.append(
		buildSightingsCard(selectedArea, ebirdData, isEbirdLoading),
		buildHotspotsCard(selectedArea, ebirdData, isEbirdLoading),
		microhabitatsCard.element,
	);
	root.append(cards);

	if (dataset?.attribution) {
		root.append(el('p', dataset.attribution, 'embed-caption scouting-credit'));
	}
	return { revealMicrohabitat: microhabitatsCard.revealSpot };
}
