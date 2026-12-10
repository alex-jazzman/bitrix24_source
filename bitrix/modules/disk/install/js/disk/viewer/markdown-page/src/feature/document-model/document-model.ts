import { type EditOptions } from '../../model/page-state/types';

/**
 * How the document is laid out in its area. `area`: the frame is as high as the measured document and the region
 * scrolls it, as the preview does - the parent knows the position. `frame`: the frame is as high as the region and
 * scrolls itself, as the reader always had it.
 */
export type DocumentModel = 'area' | 'frame';

const StylePattern = /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;

/**
 * The area model is taken only where the editing offers the preview and the render is not over its threshold.
 * The page knows no size of the source: the html of the render without its stylesheet stands for it - the html of
 * Markdown is rarely shorter than the source, so a false "no" is possible only near the threshold.
 */
export function chooseDocumentModel(edit: EditOptions | null, renderHtml: string): DocumentModel
{
	if (edit?.preview !== true)
	{
		return 'frame';
	}

	const threshold = Math.min(edit.previewMaxSize ?? edit.maxSize, edit.maxSize);
	const bytes = new TextEncoder().encode(renderHtml.replaceAll(StylePattern, '')).length;

	return bytes <= threshold ? 'area' : 'frame';
}
