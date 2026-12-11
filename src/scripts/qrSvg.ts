import qrcode from 'qrcode-generator';

const QUIET_ZONE_MODULES = 4;
const SVG_NS = 'http://www.w3.org/2000/svg';

export interface QrSvgParts {
	readonly size: number;
	readonly pathData: string;
}

/** @returns viewBox size and single-path dark-module data with a 4-module quiet zone */
export function buildQrSvgParts(link: string): QrSvgParts {
	const qr = qrcode(0, 'M');
	qr.addData(link, 'Byte');
	qr.make();

	const moduleCount = qr.getModuleCount();
	const size = moduleCount + 2 * QUIET_ZONE_MODULES;
	const runs: string[] = [];
	for (let row = 0; row < moduleCount; row += 1) {
		let col = 0;
		while (col < moduleCount) {
			if (!qr.isDark(row, col)) {
				col += 1;
				continue;
			}
			const start = col;
			while (col < moduleCount && qr.isDark(row, col)) col += 1;
			runs.push(`M${start + QUIET_ZONE_MODULES} ${row + QUIET_ZONE_MODULES}h${col - start}v1h-${col - start}z`);
		}
	}
	return { size, pathData: runs.join('') };
}

/** Renders the QR code SVG inside a lazy anchor element once. */
export function renderQrIntoAnchor(anchor: HTMLAnchorElement, area: string): void {
	if (anchor.querySelector('svg')) return;
	const link = anchor.getAttribute('href');
	if (!link) return;
	const { size, pathData } = buildQrSvgParts(link);

	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
	svg.setAttribute('shape-rendering', 'crispEdges');
	svg.setAttribute('role', 'img');
	svg.setAttribute('aria-label', `QR code that loads Area ${area} in CBC Scout`);

	const bg = document.createElementNS(SVG_NS, 'rect');
	bg.setAttribute('width', String(size));
	bg.setAttribute('height', String(size));
	bg.setAttribute('fill', '#fff');

	const path = document.createElementNS(SVG_NS, 'path');
	path.setAttribute('d', pathData);
	path.setAttribute('fill', '#000');

	svg.append(bg, path);
	anchor.replaceChildren(svg);
}
