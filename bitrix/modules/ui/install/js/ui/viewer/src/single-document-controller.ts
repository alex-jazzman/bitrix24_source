import { Dom, Tag, Uri } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { InlineController } from './inline-controller';
import { type Item } from './item';
import { Document } from './item-document';
import { ListingControl } from './listing-control';
import { ScaleControl } from './scale-control';

/**
 * @memberof BX.UI.Viewer
 * @extends BX.UI.Viewer.InlineController
 */
export class SingleDocumentController extends InlineController
{
	declare listingControl: ListingControl | undefined;
	declare scaleControl: ScaleControl | undefined;

	#pageNumberSubscription: { item: Document, handler: () => void } | null = null;

	bindEvents(): void
	{
		if (!this.eventsAlreadyBinded && this.getDocumentItem())
		{
			const documentItem = this.getDocumentItem() as Document;
			const handler = (): void => {
				this.getListingControl().update((this.getDocumentItem() as Document).getPageNumber());
			};
			EventEmitter.subscribe(documentItem, 'BX.UI.Viewer.Item.Document:updatePageNumber', handler);
			this.#pageNumberSubscription = { item: documentItem, handler };
		}

		super.bindEvents();
	}

	unbindEvents(): void
	{
		// Otherwise every reopening of the viewer adds one more page number handler
		if (this.eventsAlreadyBinded && this.#pageNumberSubscription)
		{
			const { item, handler } = this.#pageNumberSubscription;
			EventEmitter.unsubscribe(item, 'BX.UI.Viewer.Item.Document:updatePageNumber', handler);
			this.#pageNumberSubscription = null;
		}

		super.unbindEvents();
	}

	// Embedded document pages keep locking the page scroll, unlike other inline viewers
	shouldLockPageScroll(): boolean
	{
		return true;
	}

	getDocumentItem(): Document | undefined
	{
		return (this.items as Item[])[0] as Document | undefined;
	}

	updateControls(): void
	{
		super.updateControls();

		this.updateListingControl();
	}

	getViewerContainer(): HTMLElement
	{
		if (!this.layout.container)
		{
			this.layout.inner = Tag.render`
				<div class="ui-viewer__single-document--container ">${this.getItemContainer()}</div>
			`;
			if (this.stretch)
			{
				Dom.addClass(this.layout.inner, '--stretch');
			}
			this.layout.container = Tag.render`<div class="">${this.layout.inner}${this.getControlsContainer()}</div>`;
		}

		return this.layout.container as HTMLElement;
	}

	getControlsContainer(): HTMLElement
	{
		if (!this.layout.controlsContainer)
		{
			return Tag.render`
				<div class="ui-viewer__single-document--controls">
					${this.getListingControl().render()}
					${this.getScaleControl().render()}
				</div>
			`;
		}

		return this.layout.controlsContainer;
	}

	getListingControl(): ListingControl
	{
		if (!this.listingControl)
		{
			this.listingControl = new ListingControl();
			this.listingControl.subscribe('pageUpdated', () => {
				this.getDocumentItem()?.scrollToPage((this.listingControl as ListingControl).getCurrent());
			});
			this.updateListingControl();
		}

		return this.listingControl;
	}

	getScaleControl(): ScaleControl
	{
		if (!this.scaleControl)
		{
			this.scaleControl = new ScaleControl();
			this.scaleControl.subscribe('scaleUpdated', () => {
				this.getDocumentItem()?.updateScale((this.scaleControl as ScaleControl).getScale());
			});
		}

		return this.scaleControl;
	}

	updateListingControl(): void
	{
		const item = this.getDocumentItem();
		if (item)
		{
			item.loadDocument().then(() => {
				(this.listingControl as ListingControl).update(1, item.getPagesNumber());
			}).catch((error) => {
				console.error(error);
			});
		}
	}

	setScale(scale: number): this
	{
		this.getDocumentItem()?.setScale(scale);
		this.getScaleControl().update(scale);

		return this;
	}

	setPdfSource(pdfSource: string | Uri | ArrayBuffer): this
	{
		this.getDocumentItem()?.setPdfSource(pdfSource);

		return this;
	}

	print(): void
	{
		this.getDocumentItem()?.print();
	}
}
