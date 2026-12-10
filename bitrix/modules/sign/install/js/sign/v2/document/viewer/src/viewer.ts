import { Dom, Type } from 'main.core';

export type DocumentViewerAction = {
	type: string;
	href?: string;
	action?: () => void;
};

export type OpenDocumentOptions = {
	viewUrl?: string | null;
	title?: string | null;
	actions?: DocumentViewerAction[];
};

// Minimal shape of what the top window must provide; ui.viewer ships no types.
type TopWindowApi = {
	BX: {
		Runtime: {
			loadExtension: (name: string) => Promise<unknown>;
		};
		UI: {
			Viewer: {
				Instance: {
					openByNode: (node: HTMLElement) => void;
				};
			};
		};
	};
};

export async function openDocument(options: OpenDocumentOptions): Promise<void>
{
	const { viewUrl, title, actions } = options;

	if (!Type.isStringFilled(viewUrl))
	{
		return;
	}

	const node = Dom.create('span', {
		attrs: {
			'data-viewer': '',
			'data-viewer-type': 'document',
			'data-src': viewUrl,
			'data-title': title ?? '',
			'data-actions': JSON.stringify(Type.isArray(actions) ? actions : []),
		},
	});

	// the section also lives inside a side panel, so the viewer belongs to the top window
	const { BX: topBX } = top as unknown as TopWindowApi;

	await topBX.Runtime.loadExtension('ui.viewer');
	topBX.UI.Viewer.Instance.openByNode(node);
}
