import { Dom, Loc, Type } from 'main.core';
import { renderRelatedValues } from './related-field-values';

const OWNER_ICON_URLS = {
	contact: '/bitrix/images/crm/grid_icons/contact.svg',
	company: '/bitrix/images/crm/grid_icons/company.svg',
};

/**
 * @typedef {import('./related-field-values').KanbanRelatedFieldData} KanbanRelatedFieldData
 * @typedef {{code: string, value: null, html: boolean, related: KanbanRelatedFieldData}} KanbanRelatedField
 * @typedef {{value: string, type: string, clientType: string, clientId: number}} KanbanChannelItem
 */

/**
 * A related field on a kanban card: the field title with its owner icon and the value below.
 */
export class RelatedFieldRow
{
	/** @type {KanbanRelatedField} */
	#field;
	/** @type {{url: string, title: string} | null} */
	#icon;
	/** @type {(item: KanbanChannelItem) => void} */
	#onChannelClick;

	/**
	 * @param {{
	 *     field: KanbanRelatedField,
	 *     icon?: {url: string, title: string},
	 *     onChannelClick: (item: KanbanChannelItem) => void,
	 * }} options
	 */
	constructor(options)
	{
		this.#field = options.field;
		this.#icon = options.icon;
		if (!Type.isStringFilled(this.#icon?.url))
		{
			this.#icon = {
				url: OWNER_ICON_URLS[this.#field.related.owner],
				title: this.#field.related.ownerTitle,
			};
		}

		const noop = () => {};
		this.#onChannelClick = Type.isFunction(options.onChannelClick) ? options.onChannelClick : noop;
	}

	render(): HTMLElement
	{
		const related = this.#field.related;
		const owner = ['contact', 'company', 'parent'].includes(related.owner) ? related.owner : 'parent';

		const row = Dom.create('div', {
			props: {
				className: `crm-kanban-item-fields-item --related --owner-${owner}`,
			},
			attrs: {
				role: 'group',
				'aria-label': this.#getAccessibleName(),
				'data-testid': 'crm-kanban-item-related-field',
				'data-field-code': String(this.#field.code ?? ''),
			},
		});

		const title = Dom.create('div', {
			props: {
				className: 'crm-kanban-item-fields-item-title',
			},
		});
		const titleWrapper = Dom.create('div', {
			props: {
				className: 'crm-kanban-item-fields-item-title-wrapper --related',
			},
		});
		Dom.append(this.#renderOwnerIcon(), titleWrapper);
		Dom.append(
			Dom.create('span', {
				props: {
					className: 'crm-kanban-item-fields-item-title-text',
				},
				text: String(related.fieldTitle ?? ''),
			}),
			titleWrapper,
		);
		Dom.append(titleWrapper, title);
		Dom.append(title, row);

		Dom.append(renderRelatedValues(related, this.#onChannelClick), row);


		return row;
	}

	#renderOwnerIcon(): ?HTMLElement
	{
		if (!Type.isObject(this.#icon) || !Type.isStringFilled(this.#icon.url))
		{
			return null;
		}

		return Dom.create('div', {
			props: {
				className: 'crm-kanban-item-fields-item-title-icon crm-kanban-item-fields-item-related-owner',
			},
			attrs: {
				'aria-hidden': 'true',
			},
			children: [Dom.create('img', {
				attrs: {
					src: encodeURI(this.#icon.url),
					title: this.#icon.title ?? '',
					alt: '',
				},
			})],
		});
	}

	#getAccessibleName(): string
	{
		const related = this.#field.related;

		return Loc.getMessage('CRM_KANBAN_ITEM_RELATED_FIELD_ROW_ARIA', {
			'#FIELD#': String(related.fieldTitle ?? ''),
			'#OWNER#': String(related.ownerTitle ?? ''),
		});
	}

}
