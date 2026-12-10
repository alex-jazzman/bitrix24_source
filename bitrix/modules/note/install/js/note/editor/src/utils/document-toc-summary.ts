import { type Node as PMNode, type Schema } from '@tiptap/pm/model';

import { MERMAID_LANGUAGE } from '../extensions/lowlight-languages';
import { DIAGRAM_IMAGE_CLASS, DIAGRAM_MEDIA_CLASS } from '../extensions/code-block/mermaid-diagram';
import { drawnDiagramPicture, tocDiagramPictures } from './document-toc-diagram.ts';
import { renderSectionLead, sectionLooksKey } from './document-toc-lead.ts';

// The beginning of a section the preview stands for: a picture found later than this much text is not its own.
export const TOC_SUMMARY_TEXT_BUDGET = 160;
// A picture smaller than this on its longer side is an icon or a decoration, not the picture of a section.
const TOC_THUMB_MIN_SIDE = 120;
const SAFE_IMAGE_SRC = /^(?:https?:|blob:|data:image\/|\/(?!\/))/i;
const SAFE_VIDEO_SRC = /^(?:https?:|blob:|\/(?!\/))/i;
// A diagram's picture is its SVG in base64, the root tag at the start: this much of it holds the root tag.
const DIAGRAM_PICTURE_PREFIX = 'data:image/svg+xml;base64,';
const DIAGRAM_PICTURE_HEAD = 4096;

const IMAGE_NODES = new Set(['imageAttachment', 'image']);
const VIDEO_NODES = new Set(['video', 'videoEmbed', 'videoEmbedAsset']);

export type TocSummaryMediaKind = 'image' | 'video' | 'diagram';
type MediaKind = TocSummaryMediaKind;

export type TocSummaryThumb = {
	src: string,
	kind: MediaKind,
	// Seconds, once the editor knows them.
	duration: number | null,
	more: number,
	// A diagram the editor has not drawn yet: its picture is drawn on request, and the preview asks again.
	pending: boolean,
	draw: (() => Promise<void>) | null,
	// Width to height of the picture once the editor knows it.
	ratio: number | null,
	// The address of a video with no poster, for the card to show its first frame; empty otherwise.
	video: string,
};

export type TocSectionSummary = {
	// The beginning of the text as plain text: the text itself, the headers of a table, the first line of code or
	// the name of a figure.
	lead: string,
	leadKind: 'text' | 'table' | 'code' | 'file' | 'figure' | 'none',
	// The same drawn with its formatting, mentions and dates, and the table, code or file it comes to, for a lead of
	// kind 'text', 'table', 'code' or 'file'.
	content: DocumentFragment | null,
	// No blocks of its own: only subsections, or nothing at all.
	bare: boolean,
	// The picture of the section and how many more pictures, videos and diagrams follow it; src is empty for a
	// video with no poster.
	thumb: TocSummaryThumb | null,
	// The kind of the first picture, video or diagram of the section, named where it has no text and no picture.
	holds: TocSummaryMediaKind | null,
};

type Media = {
	node: PMNode,
	pos: number,
	kind: MediaKind,
	// A figure of its own between the blocks, not one inside a paragraph, a list, a table or a callout.
	standalone: boolean,
	// The text of the section before it.
	textBefore: number,
};

function mediaKind(node: PMNode): MediaKind | null
{
	if (IMAGE_NODES.has(node.type.name))
	{
		return 'image';
	}

	if (VIDEO_NODES.has(node.type.name))
	{
		return 'video';
	}

	return node.type.name === 'codeBlock' && node.attrs.language === MERMAID_LANGUAGE ? 'diagram' : null;
}

function collectMedia(blocks: PMNode[], blockPos: number[]): Media[]
{
	const media: Media[] = [];
	let text = 0;
	blocks.forEach((block: PMNode, index: number) => {
		const add = (node: PMNode, pos: number, standalone: boolean): void => {
			const kind = mediaKind(node);
			if (kind)
			{
				media.push({ node, pos, kind, standalone, textBefore: text });
			}
		};
		add(block, blockPos[index], true);
		block.descendants((child: PMNode, pos: number) => {
			add(child, blockPos[index] + 1 + pos, false);
		});
		text += mediaKind(block) ? 0 : block.textContent.length;
	});

	return media;
}

function ratioOf(width: unknown, height: unknown): number | null
{
	const across = Number(width);
	const down = Number(height);

	return across > 0 && down > 0 ? across / down : null;
}

// The proportions of a diagram's picture are those of the view box of its root.
function diagramRatio(src: string): number | null
{
	if (!src.startsWith(DIAGRAM_PICTURE_PREFIX))
	{
		return null;
	}

	let head = '';
	try
	{
		head = atob(src.slice(DIAGRAM_PICTURE_PREFIX.length, DIAGRAM_PICTURE_PREFIX.length + DIAGRAM_PICTURE_HEAD));
	}
	catch
	{
		return null;
	}

	const box = /<svg\b[^>]*?\sviewbox="([^"]*)"/i.exec(head)?.[1].trim().split(/[\s,]+/) ?? [];

	return box.length === 4 ? ratioOf(box[2], box[3]) : null;
}

function resolveVideoThumb(item: Media, more: number, dom: HTMLElement | null): TocSummaryThumb
{
	const video = dom instanceof HTMLVideoElement ? dom : dom?.querySelector('video');
	const frame = dom?.querySelector('img');
	const poster = video?.getAttribute('poster') || frame?.currentSrc || '';
	const src = SAFE_IMAGE_SRC.test(poster) ? poster : '';
	const address = src === '' ? (video?.currentSrc || video?.getAttribute('src') || '') : '';
	const duration = video && Number.isFinite(video.duration) ? Math.round(video.duration) : null;
	const ratio = ratioOf(video?.videoWidth, video?.videoHeight)
		?? ratioOf(item.node.attrs.naturalWidth, item.node.attrs.naturalHeight)
		?? ratioOf(frame?.naturalWidth, frame?.naturalHeight);

	return {
		src,
		kind: 'video',
		duration,
		more,
		pending: false,
		draw: null,
		ratio,
		video: SAFE_VIDEO_SRC.test(address) ? address : '',
	};
}

// Pictures made of diagrams the editor shows in a frame, by the frame, while its document stays the same.
const framePictures: WeakMap<HTMLIFrameElement, { srcdoc: string, src: string }> = new WeakMap();

// The diagram as the editor drew it, once it did: its picture, or the diagram of its frame drawn the way the
// editor draws a picture - an image, which neither runs nor fetches anything. Until then there is none.
function diagramPicture(dom: HTMLElement | null): string
{
	const image = dom?.querySelector(`img.${DIAGRAM_IMAGE_CLASS}`);
	if (image instanceof HTMLImageElement)
	{
		return image.src;
	}

	const frame = dom?.querySelector(`iframe.${DIAGRAM_MEDIA_CLASS}`);
	if (!(frame instanceof HTMLIFrameElement) || frame.srcdoc === '')
	{
		return '';
	}

	const known = framePictures.get(frame);
	if (known?.srcdoc === frame.srcdoc)
	{
		return known.src;
	}

	const svg = new DOMParser().parseFromString(frame.srcdoc, 'text/html').querySelector('svg');
	const src = svg ? drawnDiagramPicture(svg.outerHTML, dom) : '';
	if (src !== '' || !svg)
	{
		framePictures.set(frame, { srcdoc: frame.srcdoc, src });
	}

	return src;
}

// A diagram below the fold is not drawn until the reader gets to it; until then its preview draws it apart, on
// request. One that cannot be drawn keeps an empty place.
function resolveDiagramThumb(item: Media, more: number, dom: HTMLElement | null): TocSummaryThumb
{
	const shown = diagramPicture(dom);
	const source = item.node.textContent;
	const known = SAFE_IMAGE_SRC.test(shown) ? shown : tocDiagramPictures.pictureOf(source);
	const pending = known === undefined;
	const src = known && SAFE_IMAGE_SRC.test(known) ? known : '';

	return {
		src,
		kind: 'diagram',
		duration: null,
		more,
		pending,
		draw: pending ? () => tocDiagramPictures.draw(source, dom) : null,
		ratio: diagramRatio(src),
		video: '',
	};
}

// The picture is read from the editor, where its address is already resolved for the reader.
function resolveThumb(item: Media, more: number, dom: HTMLElement | null): TocSummaryThumb | null
{
	if (item.kind === 'video')
	{
		return resolveVideoThumb(item, more, dom);
	}

	if (item.kind === 'diagram')
	{
		return resolveDiagramThumb(item, more, dom);
	}

	const image = dom instanceof HTMLImageElement ? dom : dom?.querySelector('img');
	const src = image?.currentSrc || image?.getAttribute('src') || '';
	const side = Math.max(image?.naturalWidth ?? 0, image?.naturalHeight ?? 0);
	if (!SAFE_IMAGE_SRC.test(src) || (side > 0 && side < TOC_THUMB_MIN_SIDE))
	{
		return null;
	}

	return {
		src,
		kind: 'image',
		duration: null,
		more,
		pending: false,
		draw: null,
		ratio: ratioOf(image?.naturalWidth, image?.naturalHeight),
		video: '',
	};
}

// The first picture of the section within the beginning of its text that the editor shows well enough.
function findThumb(media: Media[], resolveDom: (pos: number) => HTMLElement | null): TocSummaryThumb | null
{
	const candidates = media.filter((item: Media) => item.standalone && item.textBefore < TOC_SUMMARY_TEXT_BUDGET);
	for (const item of candidates)
	{
		const thumb = resolveThumb(item, media.length - 1, resolveDom(item.pos));
		if (thumb)
		{
			return thumb;
		}
	}

	return null;
}

/**
 * What the preview of a section takes from what the editor drew rather than from the blocks: the address, the
 * proportions and the length of its picture, and the captions of its mentions. Read without building the preview;
 * the same blocks with the same key make the same preview.
 */
export function sectionLiveKey(
	blocks: PMNode[],
	blockPos: number[],
	resolveDom: (pos: number) => HTMLElement | null,
): string
{
	const thumb = findThumb(collectMedia(blocks, blockPos), resolveDom);

	return [
		thumb?.src,
		thumb?.video,
		thumb?.duration,
		thumb?.pending,
		thumb?.ratio,
		sectionLooksKey(blocks, blockPos, resolveDom, TOC_SUMMARY_TEXT_BUDGET),
	].join('|');
}

function cut(text: string): string
{
	return text.length > TOC_SUMMARY_TEXT_BUDGET ? `${text.slice(0, TOC_SUMMARY_TEXT_BUDGET).trimEnd()}…` : text;
}

/**
 * What the preview of a section says about it, from its blocks only: the beginning of its text and the picture
 * it begins with. `blockPos` is the position of each block.
 */
export function summarizeSection(
	blocks: PMNode[],
	blockPos: number[],
	schema: Schema,
	resolveDom: (pos: number) => HTMLElement | null,
): TocSectionSummary
{
	const media = collectMedia(blocks, blockPos);
	const lead = renderSectionLead(blocks, blockPos, schema, resolveDom, TOC_SUMMARY_TEXT_BUDGET);

	const thumb = findThumb(media, resolveDom);
	const figure = String(media[0]?.node.attrs.name ?? '').trim();

	return {
		lead: cut(lead?.text ?? figure),
		leadKind: lead?.kind ?? (figure === '' ? 'none' : 'figure'),
		content: lead?.content ?? null,
		bare: blocks.length === 0,
		thumb,
		holds: media[0]?.kind ?? null,
	};
}
