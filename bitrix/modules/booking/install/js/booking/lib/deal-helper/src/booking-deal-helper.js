import { Loc, Tag, Text } from 'main.core';
import { MenuManager } from 'main.popup';

import { bookingStore } from 'booking.lib.store';
import { CrmEntity, DealErrorCode, Model, type ServiceResult } from 'booking.const';
import { bookingFeature } from 'booking.feature.booking';
import { mainPageFeature } from 'booking.feature.main-page';
import { dealCategoryFeature, type DealCategory } from 'booking.feature.deal-category';
import type { BookingModel, DealData } from 'booking.model.bookings';
import type { ResourceModel } from 'booking.model.resources';

import { DealHelper } from './deal-helper';
import { DealCreationOutcome } from './const';
import type { CreateDealByHandParams, DealCreationOffer } from './types';

export class BookingDealHelper extends DealHelper
{
	#bookingId: number;

	constructor(bookingId: number)
	{
		super();
		this.#bookingId = bookingId;
	}

	hasDeal(): boolean
	{
		return Boolean(this.#deal);
	}

	supportsCategorySelection(): boolean
	{
		return true;
	}

	get #deal(): DealData | null
	{
		return this.#booking?.externalData?.find((data) => data.entityTypeId === CrmEntity.Deal) || null;
	}

	get #booking(): BookingModel
	{
		return bookingStore.get().getters[`${Model.Bookings}/getById`](this.#bookingId);
	}

	// Deal settings live on the primary resource of the booking; it comes first in the model.
	get #primaryResource(): ResourceModel | null
	{
		const [primaryResourceId] = this.#booking?.resourcesIds ?? [];

		return bookingStore.get().getters[`${Model.Resources}/getById`](primaryResourceId) ?? null;
	}

	get #resourceCategoryId(): number | null
	{
		return this.#primaryResource?.dealCategoryId ?? null;
	}

	async getCreationOffer(): Promise<DealCreationOffer>
	{
		const list = await dealCategoryFeature.getList(this.#resourceCategoryId);
		const addable = this.#addableCategories(list.categories);

		return {
			// While crm says nothing of itself the control works as before and the server answers for
			// it; a manager who may add deals to no category has nothing to create (AC-022).
			canCreate: !list.crmAvailable || addable.length > 0,
			hasCategoryMenu: addable.length > 1,
			categories: list.categories,
		};
	}

	async createDealByHand({
		bindElement = null,
		menuId = `booking-deal-category-menu-${this.#bookingId}`,
		onOutcome = () => {},
		onMenuShow = () => {},
		onMenuClose = () => {},
	}: CreateDealByHandParams = {}): Promise<void>
	{
		const { categories } = await this.getCreationOffer();
		const addable = this.#addableCategories(categories);

		if (addable.length > 1 && bindElement)
		{
			this.#showCategoryMenu({ categories: addable, bindElement, menuId, onOutcome, onMenuShow, onMenuClose });
			onOutcome(DealCreationOutcome.Choosing);

			return;
		}

		// An empty list is no reason to stay silent: the server names the refusal, and the manager
		// gets an answer instead of a click that does nothing (ERR-002).
		await this.#createInCategory(addable[0]?.id ?? null, onOutcome);
	}

	// The category of the resource leads the menu; the rest keep the order the server sent.
	#addableCategories(categories: DealCategory[]): DealCategory[]
	{
		const addable = (categories ?? []).filter((category: DealCategory) => category.canAdd);
		const resourceCategory = addable.find(
			(category: DealCategory) => category.id === this.#resourceCategoryId,
		);

		if (!resourceCategory)
		{
			return addable;
		}

		return [
			resourceCategory,
			...addable.filter((category: DealCategory) => category !== resourceCategory),
		];
	}

	#showCategoryMenu({ categories, bindElement, menuId, onOutcome, onMenuShow, onMenuClose }): void
	{
		MenuManager.destroy(menuId);
		MenuManager.show({
			id: menuId,
			bindElement,
			titleBar: Loc.getMessage('BOOKING_DEAL_HELPER_CATEGORY_MENU_TITLE'),
			items: categories.map((category: DealCategory) => ({
				...this.#getCategoryItemContent(category),
				// The promise is answered to the caller as well: a test drives the item of the menu the
				// way the manager does, and the deal it asks for is made before the test looks.
				onclick: () => {
					MenuManager.getMenuById(menuId)?.close();

					return this.#createInCategory(category.id, onOutcome);
				},
			})),
			offsetLeft: bindElement.offsetWidth / 2,
			angle: true,
			events: {
				onShow: onMenuShow,
				onAfterClose: onMenuClose,
				onDestroy: onMenuClose,
			},
		});
	}

	// The classes of the item belong to the "Deal" block of the card popup, which styles them:
	// both callers of this menu live on the booking page and load that extension.
	// The name of a category goes through one encoder whether the item carries the mark or not:
	// two ways of writing a name into a menu encode it differently, and one name would then read
	// differently in two items of the same menu.
	#getCategoryItemContent(category: DealCategory): Object
	{
		const name = Text.encode(this.#getCategoryName(category));

		if (category.id !== this.#resourceCategoryId)
		{
			return { html: Tag.render`<span>${name}</span>` };
		}

		return {
			html: Tag.render`
				<span class="booking-actions-popup__item-deal-category">
					${name}
					<span class="booking-actions-popup__item-deal-category-mark">
						${Text.encode(Loc.getMessage('BOOKING_DEAL_HELPER_CATEGORY_FROM_RESOURCE'))}
					</span>
				</span>
			`,
		};
	}

	#getCategoryName(category: DealCategory): string
	{
		return category.name ?? Loc.getMessage('BOOKING_DEAL_HELPER_HIDDEN_CATEGORY');
	}

	async #createInCategory(categoryId: number | null, onOutcome: (outcome: string) => void): Promise<void>
	{
		const [error] = await this.createDeal(categoryId);

		if (error === null)
		{
			onOutcome(DealCreationOutcome.Done);

			return;
		}

		if (!this.#isCategoryGone(error))
		{
			onOutcome(DealCreationOutcome.Failed);

			return;
		}

		// The list the manager chose from is out of date; the next control to ask gets a fresh one.
		dealCategoryFeature.clearListCache();
		onOutcome(DealCreationOutcome.CategoryGone);
	}

	#isCategoryGone(error: Object | null): boolean
	{
		return (error?.errors ?? []).some(
			(item: { code: string }) => item.code === DealErrorCode.CategoryNotFound,
		);
	}

	openDeal(): void
	{
		super.openDealSidePanel({
			deal: this.#deal,
			onClose: async (deal: DealData | null): Promise<void> => {
				if (deal?.value)
				{
					void bookingFeature.getById(this.#bookingId);
					void mainPageFeature.fetchCounters();
				}
			},
		});
	}

	async createDeal(categoryId: number | null = null): Promise<ServiceResult<BookingModel>>
	{
		const [error, booking] = await bookingFeature.createDeal(this.#bookingId, categoryId);

		if (error === null)
		{
			this.openDeal();
		}

		return [error, booking];
	}

	saveDeal(dealData: DealData | null): void
	{
		const externalData = this.#booking.externalData.filter((data) => data.entityTypeId !== CrmEntity.Deal);

		if (dealData)
		{
			externalData.push(dealData);
		}

		void bookingFeature.update({
			id: this.#bookingId,
			externalData,
		});
	}
}
