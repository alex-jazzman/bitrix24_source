import { type FileValue } from '../../model/grid/types';

/** The kinds of ui.viewer a file opens in by its extension; any other file opens as one to download. */
const VIEWER_TYPES: { [type: string]: string[] } = {
	image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif'],
	video: ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', 'ogv'],
	audio: ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'aac'],
	document: ['pdf'],
	plainText: ['txt', 'log', 'csv'],
};

const TYPE_BY_EXTENSION: Map<string, string> = new Map(
	Object.entries(VIEWER_TYPES).flatMap(([type, extensions]): Array<[string, string]> => {
		return extensions.map((extension: string): [string, string] => [extension, type]);
	}),
);

function getExtension(name: string): string
{
	const dot = name.lastIndexOf('.');

	return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

/** The kind of ui.viewer for a file by its name: an image, a video, an audio, a PDF, a text, or unknown. */
export function getViewerType(name: string): string
{
	return TYPE_BY_EXTENSION.get(getExtension(name)) ?? 'unknown';
}

/**
 * The data attributes ui.viewer opens a file by, all the files of a cell in one group the viewer pages through. The
 * attributes the server built, as those of Disk, are taken as they are; else they are made of the address and the
 * name of the file. A file without an address and without attributes of the server has none.
 */
export function getViewerAttributes(file: FileValue, groupBy: string): { [attribute: string]: string }
{
	const attributes: { [attribute: string]: string } = {};
	const fromServer = Object.entries(file.viewer ?? {}).filter(([name]): boolean => name.startsWith('data-'));
	if (fromServer.length > 0)
	{
		fromServer.forEach(([name, value]): void => {
			attributes[name] = value;
		});
	}
	else if (file.url)
	{
		attributes['data-viewer'] = '';
		attributes['data-viewer-type'] = getViewerType(file.name);
		attributes['data-src'] = file.url;
		attributes['data-title'] = file.name;
		if (file.previewUrl)
		{
			attributes['data-viewer-preview'] = file.previewUrl;
		}
	}
	else
	{
		return attributes;
	}

	attributes['data-viewer-group-by'] = groupBy;

	return attributes;
}
