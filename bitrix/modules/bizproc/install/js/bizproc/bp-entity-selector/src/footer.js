import { DefaultFooter, type Dialog } from 'ui.entity-selector';
import { Tag, Event, Text, Type } from 'main.core';
import { openEntitySlider, type SavedEntity } from './slider-link';

export default class Footer extends DefaultFooter
{
	constructor(dialog: Dialog, options: { [option: string]: any })
	{
		super(dialog, options);

		this.label = options.label ? options.label.toString() : '';
		this.url = options.url ? options.url.toString() : '';
		this.itemLink = options.itemLink ? options.itemLink.toString() : '';
		this.requestMethod = options.requestMethod === 'get' ? 'get' : 'post';
	}

	getContent(): HTMLElement
	{
		const link = Tag.render`
			<span class="ui-selector-footer-link ui-selector-footer-link-add">
				${Text.encode(this.label)}
			</span>
		`;
		this.#bindEvent(link);

		return link;
	}

	#bindEvent(link)
	{
		Event.bind(link, 'click', (event: MouseEvent) => {
			event.preventDefault();

			openEntitySlider(
				this.url,
				(data: SavedEntity) => this.#onItemCreated(data),
				{ requestMethod: this.requestMethod },
			);
		});
	}

	#onItemCreated(data: SavedEntity): void
	{
		const itemOptions = {
			id: data.id,
			entityId: this.getDialog().getEntities()[0].id,
			title: data.title,
		};
		if (Type.isStringFilled(this.itemLink))
		{
			itemOptions.link = `${this.itemLink}${data.id}`;
		}

		this.getDialog().addItem(itemOptions).select();
	}
}
