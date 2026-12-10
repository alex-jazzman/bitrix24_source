import { Dom, Loc } from 'main.core';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// The image shrinks with its container down to this share of its natural width, then the block scrolls:
// below it the labels of a wide diagram get too small to read.
const MIN_SCALE = 0.75;

type Size = { width: number, height: number };

/**
 * The block that replaces the code block of a drawn diagram, or null when the SVG would not make a valid image.
 * The SVG goes in as an image: an image cannot run scripts, fire handlers or fetch anything.
 */
export function createDiagramBlock(svg: string, source: string, number: number): HTMLElement | null
{
	const parsed = parseSvg(svg);
	if (parsed === null)
	{
		return null;
	}

	const { root, strict } = parsed;
	const size = readSize(root);
	if (size !== null)
	{
		// mermaid writes width="100%" with a max-width style; as an image that collapses to the default 300x150.
		root.setAttribute('width', String(size.exactWidth));
		root.setAttribute('height', String(size.exactHeight));
	}

	const markup = new XMLSerializer().serializeToString(root);
	// Parsed as XML, the markup is valid XML already; only the HTML parse may let through what XML forbids.
	if (!strict && !isValidImage(markup))
	{
		return null;
	}

	const image = Dom.create({
		tag: 'img',
		attrs: {
			className: 'ui-typography-diagram__image',
			src: `data:image/svg+xml;charset=utf-8,${encodeDataUrl(markup)}`,
		},
	}) as HTMLImageElement;
	// Not through attrs: Dom.create drops an attribute with an empty value, and an image without alt
	// is announced by its src.
	image.alt = diagramName(root, number);
	if (size !== null)
	{
		// The size is known before the image decodes, so the layout does not jump.
		Dom.attr(image, { width: String(size.width), height: String(size.height) });
		Dom.style(image, 'min-width', `${Math.round(size.width * MIN_SCALE)}px`);
	}

	const description = (root.querySelector(':scope > desc')?.textContent ?? '').trim();

	return Dom.create({
		tag: 'div',
		// A wide diagram scrolls, so the block takes keyboard focus to scroll it; watchTabStop() keeps a narrow
		// one out of the tab order. No role: an unnamed group says nothing, a named one repeats the alt read
		// right after it.
		attrs: { className: 'ui-typography-diagram', tabindex: '0' },
		children: [
			image,
			Dom.create({
				tag: 'div',
				attrs: { className: 'ui-typography-diagram__source' },
				children: [
					// The accessible description the author gave with accDescr.
					...(description === '' ? [] : [Dom.create({ tag: 'p', text: description })]),
					Dom.create({ tag: 'p', text: Loc.getMessage('UI_MARKDOWN_TO_HTML_DIAGRAM_SOURCE') ?? '' }),
					Dom.create({ tag: 'pre', text: source }),
				],
			}),
		],
	});
}

/**
 * Keeps a diagram block in the tab order only while it scrolls. Outside the document the block keeps
 * the tab stop it has: its width is unknown there.
 */
export function watchTabStop(block: HTMLElement): void
{
	if (typeof ResizeObserver === 'undefined')
	{
		return;
	}

	// An observer of its own: only the block refers to it, so they are collected together once the block
	// is removed, and a block inserted later or moved stays watched.
	const observer = new ResizeObserver((): void => {
		if (block.isConnected)
		{
			// -1, not none: the block stays focusable, so the focus moved to it from its code block is kept.
			Dom.attr(block, 'tabindex', block.scrollWidth > block.clientWidth ? '0' : '-1');
		}
	});
	observer.observe(block);
}

// mermaid serializes its SVG as HTML (&nbsp;, &copy; and the like), which a strict XML parser rejects;
// parsed as HTML and serialized back as XML, the image gets literal characters instead.
// The HTML parser closes the svg at an HTML element outside foreignObject, so such markup is refused
// rather than drawn cut.
function parseSvg(svg: string): { root: Element, strict: boolean } | null
{
	const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
	if (xml.querySelector('parsererror') === null)
	{
		const root = xml.documentElement;

		return root.namespaceURI === SVG_NAMESPACE && root.localName === 'svg' ? { root, strict: true } : null;
	}

	const { body } = new DOMParser().parseFromString(svg, 'text/html');
	const nodes = [...body.childNodes].filter((node) => {
		return node.nodeType !== Node.TEXT_NODE || (node.textContent ?? '').trim() !== '';
	});
	const root = nodes.length === 1 ? nodes[0] : null;

	return root instanceof Element && root.namespaceURI === SVG_NAMESPACE && root.localName === 'svg'
		? { root, strict: false }
		: null;
}

// The serializer passes through what XML forbids, such as C0 control characters of a label:
// such an image would not decode, and the code block it replaces would be gone.
function isValidImage(markup: string): boolean
{
	const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');

	return parsed.querySelector('parsererror') === null;
}

// Only what the URL parser would misread: % starts an escape, # a fragment, and tabs and line breaks are dropped.
// The rest, non-ASCII letters too, goes in as is: the URL parser encodes it, and the attribute stays short.
function encodeDataUrl(markup: string): string
{
	return markup.replaceAll(/[%#\t\n\r]/g, (char: string) => encodeURIComponent(char));
}

function readSize(root: Element): Size & { exactWidth: number, exactHeight: number } | null
{
	const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
	const width = viewBox[2];
	const height = viewBox[3];
	if (viewBox.length !== 4 || !isPositive(width) || !isPositive(height))
	{
		return null;
	}

	return { width: Math.ceil(width), height: Math.ceil(height), exactWidth: width, exactHeight: height };
}

function isPositive(value: number): boolean
{
	return Number.isFinite(value) && value > 0;
}

function diagramName(root: Element, number: number): string
{
	const title = (root.querySelector(':scope > title')?.textContent ?? '').trim();

	return title === ''
		? Loc.getMessage('UI_MARKDOWN_TO_HTML_DIAGRAM_NAME', { '#NUMBER#': String(number) }) ?? ''
		: title;
}
