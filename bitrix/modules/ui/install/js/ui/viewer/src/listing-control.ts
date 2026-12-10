import { Dom, Loc, Tag, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';

export class ListingControl extends EventEmitter
{
	declare pages: number;
	declare current: number;
	container: HTMLElement | null = null;
	pagesContainer: HTMLElement | null = null;

	declare arrowClickHandler: (event: MouseEvent) => void;

	constructor(current: number = 1, pages: number = 1)
	{
		super();
		this.setEventNamespace('BX.UI.Viewer.SingleDocumentController.ListingControl');
		this.pages = Text.toInteger(pages);
		this.current = Text.toInteger(current);
		this.arrowClickHandler = this.handleArrowClick.bind(this);
	}

	update(rawCurrent: number, rawPages: number | null = null): void
	{
		let current = Text.toInteger(rawCurrent);
		const pages = Text.toInteger(rawPages);
		if (pages >= 1)
		{
			this.pages = pages;
		}

		if (current < 1)
		{
			current = 1;
		}

		if (current > this.pages)
		{
			current = this.pages;
		}

		if (current !== this.current)
		{
			this.current = current;
			this.emit('pageUpdated', { page: this.current });
		}
		this.adjust();
	}

	adjust(): void
	{
		(this.pagesContainer as HTMLElement).innerHTML = this.renderPages();
	}

	getCurrent(): number
	{
		return this.current;
	}

	render(): HTMLElement
	{
		if (!this.container)
		{
			this.pagesContainer = Tag.render`
				<div class="ui-viewer__single-document--listing-info">
					${this.renderPages()}
				</div>
			`;

			this.container = Tag.render`
				<div class="ui-viewer__single-document--listing">
					<div
						class="ui-viewer__single-document--listing--btn --prev"
						onclick="${this.arrowClickHandler}"
					></div>
					${this.pagesContainer}
					<div
						class="ui-viewer__single-document--listing--btn --next"
						onclick="${this.arrowClickHandler}"
					></div>
				</div>
			`;
		}

		return this.container as HTMLElement;
	}

	renderPages(): string
	{
		return (Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_LISTING_PAGES') as string)
			.replace('#CURRENT#', String(this.current))
			.replace('#ALL#', String(this.pages))
		;
	}

	handleArrowClick(event: MouseEvent): void
	{
		if (Dom.hasClass(event.target as HTMLElement, '--prev'))
		{
			this.update(this.current - 1);
		}

		if (Dom.hasClass(event.target as HTMLElement, '--next'))
		{
			this.update(this.current + 1);
		}
	}
}
