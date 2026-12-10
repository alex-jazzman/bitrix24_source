import { Type } from 'main.core';

import { type CellValue } from '../../model/grid/types';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** The picture of the value of a group, as its header shows it: the image of a link, the photo of a person. */
export function getGroupImageSource(value: CellValue | null): string | null
{
	const first: unknown = Type.isArray(value) ? value[0] : value;
	if (!Type.isPlainObject(first))
	{
		return null;
	}

	const { image, avatar } = first as { image?: { src?: unknown }, avatar?: unknown };
	const source = image?.src ?? avatar;

	return Type.isStringFilled(source) ? source as string : null;
}

/**
 * The picture of a group for an item of a menu, which takes it as an SVG node: round, filled by the image as a
 * cover (the class gives its size and its circle).
 */
export function renderGroupImage(source: string, className: string): SVGElement
{
	const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
	svg.setAttribute('class', className);
	const image = document.createElementNS(SVG_NAMESPACE, 'image');
	image.setAttribute('href', source);
	image.setAttribute('width', '100%');
	image.setAttribute('height', '100%');
	image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
	svg.append(image);

	return svg;
}
