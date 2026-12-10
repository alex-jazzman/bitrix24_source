import { Tag, Type } from 'main.core';

import { getMessage } from '../message/message';

/**
 * The document is untrusted user content: it goes into a frame that runs no scripts and has no
 * origin of its own, so nothing inside it can reach the page.
 */
export function createMarkdownFrame(html: string, title: string): HTMLIFrameElement
{
	const frame: HTMLIFrameElement = Tag.render`
		<iframe
			class="disk-viewer-markdown-frame"
			sandbox="allow-popups allow-popups-to-escape-sandbox"
			referrerpolicy="no-referrer"
		></iframe>
	`;
	frame.title = Type.isStringFilled(title) ? title : getMessage('DISK_VIEWER_MARKDOWN_FRAME_TITLE');
	frame.srcdoc = html;

	return frame;
}
