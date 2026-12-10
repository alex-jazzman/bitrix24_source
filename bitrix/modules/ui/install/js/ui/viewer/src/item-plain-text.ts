import { Dom } from 'main.core';

import { Item, type ItemOptions, type ViewerNode } from './item';

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class PlainText extends Item
{
	declare content: string | undefined;

	constructor(rawOptions?: ItemOptions)
	{
		const options = rawOptions || {};

		super(rawOptions);

		this.content = options.content;
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.content = node.dataset.content;
	}

	render(): HTMLElement
	{
		const contentNode = Dom.create('span', {
			text: this.content,
		});

		Dom.style(contentNode, 'font-size', '14px');
		Dom.style(contentNode, 'color', 'white');

		return contentNode;
	}
}
