import { Dom, Loc } from 'main.core';
import 'ui.buttons';

import { Item } from './item';

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class Unknown extends Item
{
	render(): HTMLElement
	{
		return Dom.create('div', {
			props: {
				className: 'ui-viewer-unsupported',
			},
			children: [
				Dom.create('div', {
					props: {
						className: 'ui-viewer-unsupported-title',
					},
					text: Loc.getMessage('JS_UI_VIEWER_ITEM_UNKNOWN_TITLE') as string,
				}),
				Dom.create('div', {
					props: {
						className: 'ui-viewer-unsupported-text',
					},
					text: Loc.getMessage('JS_UI_VIEWER_ITEM_UNKNOWN_NOTICE') as string,
				}),
				Dom.create('a', {
					props: {
						className: 'ui-btn ui-btn-light-border ui-btn-themes',
						href: this.getSrc(),
						target: '_blank',
					},
					text: Loc.getMessage('JS_UI_VIEWER_ITEM_UNKNOWN_DOWNLOAD_ACTION') as string,
				}),
			],
		});
	}
}
