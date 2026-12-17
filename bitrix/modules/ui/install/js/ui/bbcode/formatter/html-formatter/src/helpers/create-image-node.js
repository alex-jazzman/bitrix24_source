import { Dom, Type } from 'main.core';

export function createImageNode({ src, width, height, alt = null, viewerAttrs = {} }): HTMLSpanElement
{
	const image: HTMLImageElement = Dom.create({
		tag: 'img',
		// Keep src last. WebKit starts the request as soon as src is set, so loading must already be there:
		// consumers set request attributes (referrerpolicy) on the finished node and rely on the lazy start.
		attrs: {
			className: 'ui-typography-image',
			// Dom.create writes null as the text "null"
			...(width > 0 ? { width } : {}),
			loading: 'lazy',
			src,
		},
		style: {
			aspectRatio: width > 0 && height > 0 ? `${width} / ${height}` : 'auto',
		},
		events: {
			error: (event) => {
				const img: HTMLImageElement = event.target;
				img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
				Dom.addClass(img.parentNode, '--error ui-icon-set__scope');
			},
		},
	});

	// Not through attrs: Dom.create drops an attribute with an empty value, and alt="" must stay
	if (Type.isString(alt))
	{
		image.setAttribute('alt', alt);
	}

	return Dom.create({
		tag: 'span',
		attrs: {
			className: 'ui-typography-image-container',
		},
		dataset: {
			decorator: true,
			// ui.typography shows it as the caption of a broken image: the transparent stub has no alt text to show
			...(Type.isStringFilled(alt) ? { alt } : {}),
			...viewerAttrs,
		},
		children: [image],
	});
}
