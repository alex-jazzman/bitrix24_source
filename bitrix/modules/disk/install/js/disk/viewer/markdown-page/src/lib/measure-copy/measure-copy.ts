import { Dom, Event } from 'main.core';

import { docBlockType, type MeasuredBlock, type Measurement } from '../block-map/block-map';

export type { MeasuredBlock, Measurement } from '../block-map/block-map';

export type MeasureCopyOptions = {
	fetchImage?: (url: string) => Promise<Blob>,
};

// Must match MarkdownRenderService::MERMAID_PLACEHOLDER_PREFIX/SUFFIX on the server.
const PLACEHOLDER = /\[\[DISK_MERMAID_PLACEHOLDER::(\d+)]]/g;

const DIAGRAM_CLASS = 'disk-markdown-diagram';
const DIAGRAM_ERROR_CLASS = 'disk-markdown-diagram--error';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// The closed list of the Markdown markup that is rebuilt in the copy; any other element gives only its text.
const ELEMENTS = new Set([
	'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'table', 'thead',
	'tbody', 'tr', 'th', 'td', 'hr', 'img', 'a', 'em', 'strong', 'del', 's', 'br', 'span', 'div',
]);

// Elements dropped with their content: not displayed, executable or embedding something.
const DROPPED = new Set([
	'script', 'style', 'link', 'meta', 'base', 'title', 'head', 'template', 'noscript', 'iframe', 'frame',
	'frameset', 'object', 'embed', 'applet', 'svg', 'math', 'video', 'audio', 'source', 'track', 'picture',
	'canvas', 'form', 'input', 'button', 'select', 'option', 'optgroup', 'textarea', 'datalist', 'output',
	'dialog', 'portal', 'slot',
]);

// Attributes that affect the layout, by element; the values are numbers (or percents) only.
const ATTRIBUTES: Record<string, string[]> = {
	ol: ['start'],
	th: ['colspan', 'rowspan', 'width', 'height'],
	td: ['colspan', 'rowspan', 'width', 'height'],
	table: ['width', 'height'],
	img: ['width', 'height'],
};

const NUMBER = /^\s*-?\d+(\.\d+)?%?\s*$/;
const SVG_SIZE = /^[\d\s.,%a-z-]*$/i;
const SVG_MAX_WIDTH = /max-width:\s*(\d+(?:\.\d+)?)px/i;

// Inheritance from the portal page stops at the host; the root of the copy starts as the root of a frame document.
const BASE_STYLE = `
	:host { all: initial; }
	html {
		display: block;
		font-family: initial;
		font-size: medium;
		font-style: normal;
		font-weight: normal;
		line-height: normal;
		color-scheme: normal;
		direction: ltr;
		writing-mode: horizontal-tb;
	}
`;

function fetchWithoutCredentials(url: string): Promise<Blob>
{
	return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((response) => {
		if (!response.ok)
		{
			throw new Error(`Image request failed: ${response.status}`);
		}

		return response.blob();
	});
}

/**
 * An invisible copy of the rendered document laid out at the width of the preview: the parent cannot look inside
 * the opaque frame, so it takes the block positions from here. The copy is built from a closed list of the
 * Markdown markup without any executable attribute, link or style of the document, and loads no frame or script.
 */
export class MeasureCopy
{
	readonly #host: HTMLElement;
	readonly #fetchImage: (url: string) => Promise<Blob>;
	readonly #listeners: Array<(measurement: Measurement) => void> = [];
	readonly #documentStyle: HTMLStyleElement;
	readonly #html: HTMLElement;
	readonly #body: HTMLElement;
	#objectUrls: string[] = [];
	#generation = 0;
	#isDestroyed = false;

	constructor(host: HTMLElement, options: MeasureCopyOptions = {})
	{
		this.#host = host;
		this.#fetchImage = options.fetchImage ?? fetchWithoutCredentials;
		Dom.style(host, {
			all: 'initial',
			display: 'block',
			visibility: 'hidden',
			contain: 'strict',
			position: 'absolute',
			top: '0',
			left: '0',
			width: '0',
			height: '0',
			'pointer-events': 'none',
		});
		Dom.attr(host, { inert: '', 'aria-hidden': 'true' });

		const baseStyle = document.createElement('style');
		baseStyle.textContent = BASE_STYLE;
		this.#documentStyle = document.createElement('style');
		this.#html = document.createElement('html');
		this.#body = document.createElement('body');
		Dom.append(this.#body, this.#html);
		appendNode(host.attachShadow({ mode: 'open' }), baseStyle, this.#documentStyle, this.#html);
	}

	measure(serverHtml: string, diagramBlocks: string[], width: number): Promise<Measurement>
	{
		if (this.#isDestroyed)
		{
			return Promise.resolve({ height: 0, blocks: [] });
		}

		this.#generation++;
		this.#releaseObjectUrls();
		Dom.style(this.#host, 'width', `${Math.max(0, width)}px`);

		const source = new DOMParser().parseFromString(serverHtml, 'text/html');
		this.#documentStyle.textContent = documentCss(source);
		Dom.clean(this.#body);
		this.#copyChildren(source.body, this.#body, diagramBlocks);

		return Promise.resolve(this.#read());
	}

	onRemeasure(listener: (measurement: Measurement) => void): void
	{
		this.#listeners.push(listener);
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#generation++;
		this.#listeners.length = 0;
		this.#releaseObjectUrls();
		this.#documentStyle.textContent = '';
		Dom.clean(this.#body);
	}

	#read(): Measurement
	{
		const html = this.#html;
		const origin = html.getBoundingClientRect().top;
		const blocks: MeasuredBlock[] = [...this.#body.children].map((child) => {
			const rect = child.getBoundingClientRect();

			return { type: docBlockType(child), top: rect.top - origin, bottom: rect.bottom - origin };
		});
		const htmlRect = html.getBoundingClientRect();

		return { height: Math.max(htmlRect.height, html.scrollHeight), blocks };
	}

	#remeasure(generation: number): void
	{
		if (generation !== this.#generation)
		{
			return;
		}

		const measurement = this.#read();
		this.#listeners.forEach((listener) => listener(measurement));
	}

	#copyChildren(source: Node, target: Node, diagramBlocks: string[]): void
	{
		for (const child of source.childNodes)
		{
			if (child.nodeType === Node.TEXT_NODE)
			{
				this.#copyText(child.textContent ?? '', target, diagramBlocks);
			}
			else if (child.nodeType === Node.ELEMENT_NODE)
			{
				this.#copyElement(child as Element, target, diagramBlocks);
			}
		}
	}

	#copyText(text: string, target: Node, diagramBlocks: string[]): void
	{
		let from = 0;
		for (const match of text.matchAll(PLACEHOLDER))
		{
			const block = diagramBlocks[Number(match[1])];
			if (block === undefined)
			{
				// the frame leaves a placeholder without a block as it is
				continue;
			}

			appendText(target, text.slice(from, match.index));
			appendNode(target, diagramElement(block));
			from = match.index + match[0].length;
		}

		appendText(target, text.slice(from));
	}

	#copyElement(source: Element, target: Node, diagramBlocks: string[]): void
	{
		// the parser puts html elements into the html namespace, anything else (svg, math) is foreign
		const name = source.localName;
		if (source.namespaceURI !== HTML_NAMESPACE || DROPPED.has(name))
		{
			return;
		}

		if (!ELEMENTS.has(name))
		{
			this.#copyChildren(source, target, diagramBlocks);

			return;
		}

		const element = document.createElement(name);
		for (const attribute of ATTRIBUTES[name] ?? [])
		{
			const value = source.getAttribute(attribute);
			if (value !== null && NUMBER.test(value))
			{
				element.setAttribute(attribute, value.trim());
			}
		}

		if (name === 'img')
		{
			this.#setImageSource(element as HTMLImageElement, source.getAttribute('src'));
		}

		this.#copyChildren(source, element, diagramBlocks);
		appendNode(target, element);
	}

	#setImageSource(image: HTMLImageElement, src: string | null): void
	{
		const url = imageUrl(src);
		if (url === null)
		{
			return;
		}

		const generation = this.#generation;
		const remeasure = (): void => this.#remeasure(generation);
		Event.bind(image, 'load', remeasure);
		Event.bind(image, 'error', remeasure);

		if (url.origin !== window.location.origin)
		{
			// as the frame shows it: no referrer, the browser decides on cookies
			Dom.attr(image, { referrerpolicy: 'no-referrer', src: url.href });

			return;
		}

		// a portal image: without the cookies of the user, as the frame without an origin of its own gets it
		this.#fetchImage(url.href)
			.then((blob) => {
				if (generation !== this.#generation)
				{
					return;
				}

				const objectUrl = URL.createObjectURL(blob);
				this.#objectUrls.push(objectUrl);
				Dom.attr(image, 'src', objectUrl);
			})
			.catch(() => {
				// the frame shows a broken image as well
			})
		;
	}

	#releaseObjectUrls(): void
	{
		this.#objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
		this.#objectUrls = [];
	}
}

// Dom.append takes elements only: the text nodes and the shadow root go through here.
function appendNode(target: Node, ...nodes: Node[]): void
{
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- see above
	nodes.forEach((node) => target.appendChild(node));
}

function appendText(target: Node, text: string): void
{
	if (text !== '')
	{
		appendNode(target, document.createTextNode(text));
	}
}

// Only the stylesheet of the service: the first style in the head of the answer, without imports or resources.
function documentCss(source: Document): string
{
	const style = source.head?.querySelector(':scope > style');

	return (style?.textContent ?? '')
		.replaceAll(/@import/gi, '@disabled-import')
		.replaceAll(/url\s*\(/gi, 'disabled-url(')
	;
}

function imageUrl(src: string | null): URL | null
{
	if (src === null || src.trim() === '')
	{
		return null;
	}

	try
	{
		const url = new URL(src.trim(), document.baseURI);

		return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
	}
	catch
	{
		return null;
	}
}

/**
 * The block of a diagram the parent built: only what takes room is rebuilt — the box of the drawn diagram from the
 * size attributes of its svg root, or the text of the source fallback. The drawing itself is not copied.
 */
function diagramElement(blockHtml: string): HTMLElement
{
	const source = new DOMParser().parseFromString(blockHtml, 'text/html').body.firstElementChild;

	if (source?.localName === 'pre' && Dom.hasClass(source, DIAGRAM_ERROR_CLASS))
	{
		const pre = document.createElement('pre');
		Dom.addClass(pre, DIAGRAM_ERROR_CLASS);
		pre.textContent = source.textContent;

		return pre;
	}

	const block = document.createElement('div');
	Dom.addClass(block, DIAGRAM_CLASS);
	const drawing = source && Dom.hasClass(source, DIAGRAM_CLASS) ? source.querySelector(':scope > svg') : null;
	if (!drawing)
	{
		return block;
	}

	const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
	for (const attribute of ['width', 'height', 'viewBox', 'preserveAspectRatio'])
	{
		const value = drawing.getAttribute(attribute);
		if (value !== null && SVG_SIZE.test(value))
		{
			svg.setAttribute(attribute, value);
		}
	}

	const maxWidth = SVG_MAX_WIDTH.exec(drawing.getAttribute('style') ?? '');
	if (maxWidth !== null)
	{
		svg.setAttribute('style', `max-width: ${maxWidth[1]}px`);
	}

	appendNode(block, svg);

	return block;
}
