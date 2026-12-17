import { Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { Label, LabelStyle } from 'ui.system.label';

export type KanbanOtherContactsItem = {
	id: number,
	title: string,
	url?: string,
};

export type KanbanOtherContacts = {
	items: KanbanOtherContactsItem[],
	restCount: number,
	isOverLimit: boolean,
	link: string,
};

export type OtherContactsOptions = {
	data: KanbanOtherContacts,
	showHint?: (text: string, target: HTMLElement) => void,
	hideHint?: () => void,
};

const MAX_NAMES = 3;
const CONTACT_DETAILS_URL = '/crm/contact/details/#ID#/';

export class OtherContacts
{
	#data: KanbanOtherContacts;
	#miniCards = [];
	#hoverHandlers = [];
	#generation = 0;
	#showHint: (text: string, target: HTMLElement) => void;
	#hideHint: () => void;

	constructor(options: OtherContactsOptions)
	{
		this.#data = options.data;

		const noop = () => {};
		this.#showHint = Type.isFunction(options.showHint) ? options.showHint : noop;
		this.#hideHint = Type.isFunction(options.hideHint) ? options.hideHint : noop;
	}

	destroy(): void
	{
		this.#generation++;
		this.#hoverHandlers.forEach(([element, eventName, handler]) => Event.unbind(element, eventName, handler));
		this.#hoverHandlers = [];
		this.#miniCards.forEach((miniCard) => miniCard.destroy());
		this.#miniCards = [];
	}

	render(): HTMLElement
	{
		this.destroy();
		const value = Tag.render`
			<div class="crm-kanban-item-fields-item-value crm-kanban-item-other-contacts"></div>
		`;

		const items = Type.isArray(this.#data.items) ? this.#data.items.slice(0, MAX_NAMES) : [];
		items.forEach((item) => {
			Dom.append(this.#renderName(item), value);
		});

		const rest = this.#renderRest();
		if (rest)
		{
			Dom.append(rest, value);
		}

		return Tag.render`
			<div class="crm-kanban-item-fields-item --other-contacts" data-testid="crm-kanban-item-other-contacts">
				${value}
			</div>
		`;
	}

	#renderName(item: KanbanOtherContactsItem): HTMLElement
	{
		const id = Text.toInteger(item.id);
		const title = Type.isString(item.title) ? item.title : '';
		const href = Type.isStringFilled(item.url) ? item.url : CONTACT_DETAILS_URL.replace('#ID#', String(id));

		const name = Tag.render`
			<a class="crm-kanban-item-other-contacts-name" href="${Text.encode(href)}">${Text.encode(title)}</a>
		`;

		this.#bindMiniCard(name, id);

		return name;
	}

	#bindMiniCard(element: HTMLElement, contactId: number): void
	{
		let isHovered = false;
		let isLoading = false;
		let isCreated = false;
		const generation = this.#generation;

		const onLeave = () => {
			isHovered = false;
		};

		const onEnter = () => {
			isHovered = true;
			if (isLoading || isCreated)
			{
				return;
			}

			isLoading = true;

			void Runtime
				.loadExtension('crm.mini-card')
				.then(({ EntityMiniCard }) => {
					if (generation !== this.#generation)
					{
						return;
					}

					const miniCard = new EntityMiniCard({
						entityTypeId: BX.CrmEntityType.enumeration.contact,
						entityId: contactId,
						bindElement: element,
					});

					isCreated = true;
					this.#miniCards.push(miniCard);

					// The mini card listens to the hover itself; replay the one that loaded it.
					if (isHovered)
					{
						element.dispatchEvent(new MouseEvent('mouseenter'));
					}
				})
				.catch(() => {
					isLoading = false;
				})
			;
		};

		Event.bind(element, 'mouseenter', onEnter);
		Event.bind(element, 'mouseleave', onLeave);
		this.#hoverHandlers.push([element, 'mouseenter', onEnter], [element, 'mouseleave', onLeave]);
	}

	#renderRest(): ?HTMLElement
	{
		const link = Type.isStringFilled(this.#data.link) ? this.#data.link : null;

		if (this.#data.isOverLimit === true)
		{
			return this.#renderOverLimit(link);
		}

		const restCount = Text.toInteger(this.#data.restCount);
		if (restCount <= 0)
		{
			return null;
		}

		const text = Loc.getMessage('CRM_KANBAN_ITEM_RELATED_FIELD_MORE', { '#COUNT#': restCount });
		const more = this.#renderRestElement(link, 'crm-kanban-item-other-contacts-more');
		Dom.attr(more, 'data-testid', 'crm-kanban-item-other-contacts-more');
		more.textContent = text;

		if (link !== null)
		{
			Dom.attr(
				more,
				'aria-label',
				Loc.getMessagePlural('CRM_KANBAN_ITEM_OTHER_CONTACTS_MORE_ARIA', restCount, { '#COUNT#': restCount }),
			);
		}

		return more;
	}

	#renderOverLimit(link: ?string): HTMLElement
	{
		const hint = Loc.getMessage('CRM_KANBAN_ITEM_OTHER_CONTACTS_OVER_LIMIT_HINT');

		const label = (new Label({
			value: '?',
			style: LabelStyle.FILLED_NO_ACCENT,
		})).render();

		const wrapper = this.#renderRestElement(link, 'crm-kanban-item-other-contacts-over-limit');
		Dom.attr(wrapper, 'data-testid', 'crm-kanban-item-other-contacts-over-limit');
		Dom.append(label, wrapper);

		if (link !== null)
		{
			Dom.attr(wrapper, 'aria-label', Loc.getMessage('CRM_KANBAN_ITEM_OTHER_CONTACTS_OVER_LIMIT_ARIA'));
		}

		// One hint for the mouse and the keyboard instead of a title that only the mouse gets.
		Event.bind(wrapper, 'mouseenter', () => this.#showHint(hint, wrapper));
		Event.bind(wrapper, 'mouseleave', () => this.#hideHint());
		Event.bind(wrapper, 'focus', () => this.#showHint(hint, wrapper));
		Event.bind(wrapper, 'blur', () => this.#hideHint());

		return wrapper;
	}

	/**
	 * Without the link of the deal there is nowhere to go, so the element is plain text, not a link.
	 */
	#renderRestElement(link: ?string, className: string): HTMLElement
	{
		if (link === null)
		{
			return Dom.create('span', { props: { className } });
		}

		return Dom.create('a', {
			props: { className },
			attrs: { href: link },
		});
	}
}
