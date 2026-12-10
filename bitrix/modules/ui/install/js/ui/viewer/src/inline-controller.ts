import { Dom } from 'main.core';

import { Controller, type ControllerOptions, type ViewerElement, type ViewportSize } from './controller';
import { type Item, type ViewerNode } from './item';

/**
 * @extends {BX.UI.Viewer.Controller}
 */
export class InlineController extends Controller
{
	constructor(options?: ControllerOptions)
	{
		super(options || {});
	}

	adjustViewport(): void
	{}

	addBodyPadding(): void
	{}

	adjustViewerHeight(): void
	{}
	// showLoading: function(){},

	/**
	 * @param {HTMLElement} node
	 */
	renderItemByNode(node: ViewerNode): void
	{
		if (!node)
		{
			return;
		}

		void this.buildItemListByNode(node).then((items: Item[]) => {
			if (items.length === 0)
			{
				return;
			}

			void this.setItems(items).then(() => {
				this.open(0);
			});
		});
	}

	getViewerContainer(): ViewerElement
	{
		if (!this.layout.container)
		{
			// this.layout.inner? for showLoading
			const container = Dom.create('div', {
				props: {
					className: 'ui-viewer-inner',
				},
				children: [
					this.getItemContainer(),
				],
			});
			this.layout.inner = container;
			this.layout.container = container;
		}

		return this.layout.container as ViewerElement;
	}

	handleClickOnItemContainer(): void
	{}

	handleKeyPress(): boolean | void
	{}

	// The inline viewer is a part of the page
	isEmbedded(): boolean
	{
		return true;
	}

	getImageViewportSize(): ViewportSize
	{
		const container = this.getItemContainer();

		return { width: container.clientWidth, height: container.clientHeight };
	}
}
