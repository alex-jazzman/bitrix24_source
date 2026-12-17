import { Dom, Loc, Runtime, Tag, Text } from 'main.core';
import { Input, InputDesign, InputSize } from 'ui.system.input';

import { Model, Module } from 'booking.const';
import { resourceDialogFeature } from 'booking.feature.resource-dialog';
import {
	formatUnavailableFrom,
	formatUnavailableUntil,
	resourceUnavailability,
} from 'booking.lib.resource-unavailability';
import { bookingStore } from 'booking.lib.store';
import { type ResourceModel } from 'booking.model.resources';
import { type ResourceTypeModel } from 'booking.model.resource-types';

import './replacement-resource-list.css';

const millisecondsInSecond = 1000;
const searchDelay = 300;
const defaultResourceIcon = '/bitrix/js/booking/images/sku-resources-editor/resource-icon.svg';

export type ReplacementResourceListOptions = {
	resourceId: number,
	timeZone: string,
	onSelect: (resourceId: number) => void,
};

// The server refuses the source and the deleted ones itself; the external ones it takes, so they are filtered here.
export class ReplacementResourceList
{
	#options: ReplacementResourceListOptions;
	#container: HTMLElement | null = null;
	#itemsContainer: HTMLElement | null = null;
	#search: Input | null = null;
	#query: string = '';
	#renderedIds: string | null = null;
	#searchOnServer: () => void;

	constructor(options: ReplacementResourceListOptions)
	{
		this.#options = options;
		this.#searchOnServer = Runtime.debounce(this.#loadQuery, searchDelay, this) as () => void;
	}

	render(): HTMLElement
	{
		if (this.#container !== null)
		{
			return this.#container;
		}

		this.#itemsContainer = Tag.render`<div class="booking-replacement-resource-list__items"></div>`;
		this.#container = Tag.render`
			<div
				class="booking-replacement-resource-list"
				data-testid="booking-resource-disable-replacement-dialog"
			>
				<div class="booking-replacement-resource-list__search">${this.#renderSearch()}</div>
				${this.#itemsContainer}
			</div>
		`;

		this.#renderItems();
		void this.#fill();

		return this.#container!;
	}

	focus(): void
	{
		this.#search?.focus();
	}

	destroy(): void
	{
		this.#itemsContainer = null;
		this.#renderedIds = null;
		this.#search?.destroy();
		this.#search = null;
		Dom.remove(this.#container);
		this.#container = null;
	}

	#renderSearch(): HTMLElement
	{
		this.#search = new Input({
			size: InputSize.Md,
			design: InputDesign.Grey,
			stretched: true,
			withSearch: true,
			withClear: true,
			placeholder: this.#loc('SEARCH'),
			ariaLabel: this.#loc('SEARCH'),
			dataTestId: 'booking-resource-disable-replacement-search',
			onInput: this.#onQueryChange,
			onClear: this.#onQueryChange,
		});

		return this.#search.render();
	}

	#onQueryChange = (): void => {
		this.#query = this.#search?.getValue().trim() ?? '';

		this.#renderItems();
		this.#searchOnServer();
	};

	// The list of the page holds what the grid has loaded; the dialog of the date brings the rest.
	async #fill(): Promise<void>
	{
		await resourceDialogFeature.fillDialog(this.#dateTs);

		this.#renderItems();
	}

	async #loadQuery(): Promise<void>
	{
		if (this.#itemsContainer === null || this.#query === '')
		{
			return;
		}

		await resourceDialogFeature.doSearch(this.#query, this.#dateTs, []);

		this.#renderItems();
	}

	#renderItems(): void
	{
		if (this.#itemsContainer === null)
		{
			return;
		}

		const replacements = this.#replacements;
		const renderedIds = replacements.map((resource: ResourceModel) => resource.id).join(',');

		// The dialog reads the list again whenever the store answers, and a rebuild of the same rows
		// changes the width of the window under the pointer.
		if (renderedIds === this.#renderedIds)
		{
			return;
		}

		this.#renderedIds = renderedIds;

		Dom.clean(this.#itemsContainer);

		if (replacements.length === 0)
		{
			Dom.append(this.#renderEmptyState(), this.#itemsContainer);

			return;
		}

		replacements.forEach((resource: ResourceModel) => {
			Dom.append(this.#renderItem(resource), this.#itemsContainer);
		});
	}

	#renderItem(resource: ResourceModel): HTMLElement
	{
		return Tag.render`
			<button
				type="button"
				class="booking-replacement-resource-list__item"
				data-testid="booking-resource-disable-replacement-item"
				data-id="${resource.id}"
				onclick="${() => this.#options.onSelect(resource.id!)}"
			>
				${this.#renderAvatar(resource)}
				<span class="booking-replacement-resource-list__text">
					<span class="booking-replacement-resource-list__name">${Text.encode(resource.name ?? '')}</span>
					<span
						class="booking-replacement-resource-list__subtitle"
					>${Text.encode(this.#getSubtitle(resource))}</span>
				</span>
			</button>
		`;
	}

	// The url goes on the node and not into the markup: spliced into an attribute it would have to be trusted.
	#renderAvatar(resource: ResourceModel): HTMLElement
	{
		const avatar = Tag.render`<img class="booking-replacement-resource-list__avatar" alt="">`;

		Dom.attr(avatar, 'src', resource.avatar?.url ?? defaultResourceIcon);

		return avatar;
	}

	#renderEmptyState(): HTMLElement
	{
		return Tag.render`
			<div
				class="booking-replacement-resource-list__empty"
				data-testid="booking-resource-disable-replacement-empty"
			>${Text.encode(this.#loc('EMPTY'))}</div>
		`;
	}

	get #dateTs(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/selectedDateTs`] / millisecondsInSecond;
	}

	get #replacements(): ResourceModel[]
	{
		const resources: ResourceModel[] = bookingStore.get().getters[`${Model.Resources}/get`];

		return resources.filter(
			(resource: ResourceModel) => this.#canReplace(resource) && this.#matchesQuery(resource),
		);
	}

	#canReplace(resource: ResourceModel): boolean
	{
		return resource.id !== this.#options.resourceId
			&& !resource.isDeleted
			&& !this.#isExternal(resource)
		;
	}

	#isExternal(resource: ResourceModel): boolean
	{
		const moduleId = this.#getResourceType(resource)?.moduleId ?? null;

		return moduleId !== null && moduleId !== Module.Booking;
	}

	#matchesQuery(resource: ResourceModel): boolean
	{
		return this.#query === '' || (resource.name ?? '').toLowerCase().includes(this.#query.toLowerCase());
	}

	#getResourceType(resource: ResourceModel): ResourceTypeModel | null
	{
		return bookingStore.get().getters[`${Model.ResourceTypes}/getById`](resource.typeId) ?? null;
	}

	// A resource that works today may be closed over the stretch the bookings would move to.
	#getSubtitle(resource: ResourceModel): string
	{
		const nowTs = Date.now();

		if (resourceUnavailability.isUnavailableNow(resource, nowTs))
		{
			return this.#loc('UNAVAILABLE_UNTIL', {
				'#DATE_TIME#': formatUnavailableUntil(resource, this.#options.timeZone),
			});
		}

		if (resourceUnavailability.isUnavailabilityScheduled(resource, nowTs))
		{
			return this.#loc('UNAVAILABLE_FROM', {
				'#DATE_TIME#': formatUnavailableFrom(resource, this.#options.timeZone),
			});
		}

		return this.#getResourceType(resource)?.name ?? '';
	}

	#loc(code: string, replacements: { [key: string]: string } = {}): string
	{
		return Loc.getMessage(`BOOKING_RESOURCE_DISABLE_REPLACEMENT_${code}`, replacements) as string;
	}
}
