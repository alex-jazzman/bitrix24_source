const PIN_WIDTH = 150;
const PIN_HEIGHT = 34;
const ROW_GAP = 46;

/**
 * @typedef {{ x: number, y: number }} ScopePinPoint
 * @typedef {{ x: number, y: number, width: number, height: number }} ScopePortRect
 * @typedef {import('../../../entities/template-blocks/scope-pins.ts').ScopePinProjection} ScopePinProjection
 * @typedef {ScopePortRect & { pin: ScopePinProjection['pins'][number], anchor: ScopePinPoint }} ScopePinPlacement
 * @typedef {{ edge: ScopePinProjection['edges'][number], from: ?ScopePinPoint,
 * to: ?ScopePinPoint, path: ?string }} ScopePinEdgePlacement
 * @typedef {{ pins: ScopePinPlacement[], edges: ScopePinEdgePlacement[] }} ScopePinLayout
 */

function isFinitePoint(point)
{
	return Number.isFinite(point?.x) && Number.isFinite(point?.y);
}

function portCenter(rect)
{
	if (!isFinitePoint(rect) || !Number.isFinite(rect.width) || !Number.isFinite(rect.height))
	{
		return null;
	}

	const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };

	return isFinitePoint(point) ? point : null;
}

function blockBounds(blocks)
{
	const measured = [];
	for (const block of blocks)
	{
		if (!isFinitePoint(block?.position))
		{
			continue;
		}

		const width = Number.isFinite(block.dimensions?.width) ? block.dimensions.width : 260;
		const right = block.position.x + width;
		if (Number.isFinite(right))
		{
			measured.push({ x: block.position.x, y: block.position.y, right });
		}
	}

	return measured.length > 0 ? {
		minX: Math.min(...measured.map(({ x }) => x)),
		maxX: Math.max(...measured.map(({ right }) => right)),
		minY: Math.min(...measured.map(({ y }) => y)),
	} : { minX: 0, maxX: 0, minY: 0 };
}

/**
 * @param {ScopePinPoint} from
 * @param {ScopePinPoint} to
 * @returns {string}
 */
export function buildScopePinPath(from, to)
{
	if (!isFinitePoint(from) || !isFinitePoint(to))
	{
		return '';
	}

	const dx = Math.max(50, Math.abs(to.x - from.x) / 2);
	if (!Number.isFinite(from.x + dx) || !Number.isFinite(to.x - dx))
	{
		return '';
	}

	return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y} ${to.x - dx} ${to.y} ${to.x} ${to.y}`;
}

/**
 * @param {ScopePinProjection} projection
 * @param {{ position?: ScopePinPoint, dimensions?: { width: number, height: number } }[]} blocks
 * @param {Record<string, Record<string, ScopePortRect>>} portRects
 * @returns {ScopePinLayout}
 */
export function layoutScopePins(projection, blocks, portRects)
{
	const bounds = blockBounds(blocks);
	const rows = { input: { index: 0, y: null }, output: { index: 0, y: null } };
	const placements = new Map();
	const pins = projection.pins.map((pin) => {
		const row = rows[pin.direction];
		const first = projection.edges.find(({ pinId }) => pinId === pin.id);
		const center = first ? portCenter(portRects[first.blockId]?.[first.portId]) : null;
		const desiredY = center ? center.y - PIN_HEIGHT / 2 : bounds.minY + row.index * ROW_GAP;
		const y = row.y === null ? desiredY : Math.max(desiredY, row.y + ROW_GAP);
		const x = pin.direction === 'input' ? bounds.minX - 250 : bounds.maxX + 110;
		const placement = {
			pin,
			x,
			y,
			width: PIN_WIDTH,
			height: PIN_HEIGHT,
			anchor: { x: x + (pin.direction === 'input' ? PIN_WIDTH : 0), y: y + PIN_HEIGHT / 2 },
		};
		row.index += 1;
		row.y = y;
		placements.set(pin.id, placement);

		return placement;
	});
	const edges = projection.edges.map((edge) => {
		const anchor = placements.get(edge.pinId)?.anchor ?? null;
		const center = portCenter(portRects[edge.blockId]?.[edge.portId]);
		const from = edge.direction === 'input' ? anchor : center;
		const to = edge.direction === 'input' ? center : anchor;

		return { edge, from, to, path: center && anchor ? buildScopePinPath(from, to) || null : null };
	});

	return { pins, edges };
}
