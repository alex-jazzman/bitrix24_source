const ROOT_TEST_ID = 'check-in-route-layer-registry';
const LAYER_TEST_ID_PREFIX = 'check-in-route-layer-';

function routeLayerKind(id)
{
	if (typeof id !== 'string')
	{
		return null;
	}

	if (/(?:^|-)route-(?:dash(?:-bg)?)-\d+$/.test(id) || /(?:^|-)route-live-bridge$/.test(id))
	{
		return 'gap';
	}

	if (/(?:^|-)route-(?:bg|main)-\d+$/.test(id) || /(?:^|-)route-live-(?:bg|main)$/.test(id))
	{
		return 'solid';
	}

	return null;
}

function hasDistinctPoints(points)
{
	if (!Array.isArray(points))
	{
		return false;
	}

	const coordinateKeys = new Set(points.map((point) => {
		const latitude = Array.isArray(point) ? point[0] : point?.lat;
		const longitude = Array.isArray(point) ? point[1] : point?.lng;

		return Number.isFinite(latitude) && Number.isFinite(longitude)
			? `${latitude}:${longitude}`
			: null;
	}).filter(Boolean));

	return coordinateKeys.size > 1;
}

export default class RouteLayerTestRegistry
{
	constructor(container)
	{
		this.container = container;
		this.elements = new Map();
		this.root = null;
	}

	upsert(id, type, points)
	{
		const kind = routeLayerKind(id);
		if (type !== 'polyline' || !kind)
		{
			this.remove(id);

			return;
		}

		let element = this.elements.get(id);
		if (!element)
		{
			element = document.createElement('div');
			element.setAttribute('data-testid', `${LAYER_TEST_ID_PREFIX}${id}`);
			element.setAttribute('data-route-layer-id', id);
			this.#getRoot().append(element);
			this.elements.set(id, element);
		}

		element.setAttribute('data-route-layer-kind', kind);
		element.setAttribute('data-route-layer-has-distinct-points', String(hasDistinctPoints(points)));
	}

	remove(id)
	{
		const element = this.elements.get(id);
		if (!element)
		{
			return;
		}

		element.remove();
		this.elements.delete(id);
	}

	clear()
	{
		this.elements.forEach((element) => {
			element.remove();
		});
		this.elements.clear();
	}

	destroy()
	{
		this.clear();
		this.root?.remove();
		this.root = null;
	}

	#getRoot()
	{
		if (!this.root)
		{
			this.root = document.createElement('div');
			this.root.hidden = true;
			this.root.setAttribute('data-testid', ROOT_TEST_ID);
			this.container.append(this.root);
		}

		return this.root;
	}
}
