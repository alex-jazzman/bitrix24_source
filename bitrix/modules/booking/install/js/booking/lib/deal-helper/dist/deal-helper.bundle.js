/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, main_sidepanel, booking_const, main_popup, booking_lib_store, booking_feature_booking, booking_feature_mainPage, booking_feature_dealCategory, booking_feature_waitList) {
	'use strict';

	/**
	 * How an attempt to create a deal by hand ended. The button of the card block and the crm badge
	 * both show their own message, so the flow names the outcome instead of drawing it.
	 */
	const DealCreationOutcome = Object.freeze({
		// A deal was created, or the crm form was opened for an item that has no resource of its own.
		Done: 'done',
		// The menu of categories is open: the manager is choosing, the outcome will come after the click.
		Choosing: 'choosing',
		// The chosen category was gone by the time the deal was asked for (ERR-006).
		CategoryGone: 'category_gone',
		// The server refused for any other reason.
		Failed: 'failed'
	});

	const SidePanel = main_sidepanel.SidePanel || BX.SidePanel;
	class DealHelper {
		// Only an item that knows its resource can offer a category: everyone else
		// sends the user to the CRM deal form, where the category is picked by hand.
		supportsCategorySelection() {
			return false;
		}

		/**
		 * What the controls that create a deal by hand - the button of the card block and the crm badge -
		 * need before they are drawn. Without a category to choose there is nothing to forbid: the crm
		 * form decides for itself who may create a deal.
		 */
		async getCreationOffer() {
			return {
				canCreate: true,
				hasCategoryMenu: false,
				categories: []
			};
		}

		/**
		 * Creating a deal by hand, the single path behind every control that offers it. An item without
		 * a resource of its own has no category to choose, so it goes to the crm form, as before.
		 */
		async createDealByHand({
			onOutcome = () => {}
		} = {}) {
			this.createDeal();
			onOutcome(DealCreationOutcome.Done);
		}
		createDeal() {
			throw new Error('You must implement createDeal() method.');
		}
		openDealSidePanel({
			deal,
			onClose
		}) {
			SidePanel.Instance.open(`/crm/deal/details/${deal.value}/`, {
				events: {
					onClose: () => onClose(deal)
				}
			});
		}
		createCrmDeal({
			itemId,
			itemIdQueryParamName,
			queryParams = {},
			clients,
			onLoad,
			onClose
		}) {
			const createDealUrl = new main_core.Uri('/crm/deal/details/0/');
			createDealUrl.setQueryParam(itemIdQueryParamName, itemId);
			Object.keys(queryParams).forEach(queryParamsKey => {
				createDealUrl.setQueryParam(queryParamsKey, queryParams[queryParamsKey]);
			});
			clients.forEach(client => {
				const paramName = {
					[booking_const.CrmEntity.Contact]: 'contact_id',
					[booking_const.CrmEntity.Company]: 'company_id'
				}[client.type.code];
				createDealUrl.setQueryParam(paramName, client.id);
			});
			SidePanel.Instance.open(createDealUrl.toString(), {
				events: {
					onLoad: ({
						slider
					}) => {
						slider.getWindow().BX.Event.EventEmitter.subscribe('onCrmEntityCreate', event => {
							const [data] = event.getData();
							onLoad({
								isDeal: data.entityTypeName === booking_const.CrmEntity.Deal,
								isCanceled: data.isCanceled,
								itemIdFromQuery: parseInt(new main_core.Uri(data.sliderUrl).getQueryParam(itemIdQueryParamName), 10),
								dealData: this.mapEntityInfoToDeal(data.entityInfo)
							});
						});
					},
					onClose: () => onClose()
				}
			});
		}
		mapEntityInfoToDeal(info) {
			return {
				moduleId: booking_const.Module.Crm,
				entityTypeId: info.typeName,
				value: info.id,
				data: []
			};
		}
	}

	class BookingDealHelper extends DealHelper {
		#bookingId;
		constructor(bookingId) {
			super();
			this.#bookingId = bookingId;
		}
		hasDeal() {
			return Boolean(this.#deal);
		}
		supportsCategorySelection() {
			return true;
		}
		get #deal() {
			return this.#booking?.externalData?.find(data => data.entityTypeId === booking_const.CrmEntity.Deal) || null;
		}
		get #booking() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Bookings}/getById`](this.#bookingId);
		}

		// Deal settings live on the primary resource of the booking; it comes first in the model.
		get #primaryResource() {
			const [primaryResourceId] = this.#booking?.resourcesIds ?? [];
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Resources}/getById`](primaryResourceId) ?? null;
		}
		get #resourceCategoryId() {
			return this.#primaryResource?.dealCategoryId ?? null;
		}
		async getCreationOffer() {
			const list = await booking_feature_dealCategory.dealCategoryFeature.getList(this.#resourceCategoryId);
			const addable = this.#addableCategories(list.categories);
			return {
				// While crm says nothing of itself the control works as before and the server answers for
				// it; a manager who may add deals to no category has nothing to create (AC-022).
				canCreate: !list.crmAvailable || addable.length > 0,
				hasCategoryMenu: addable.length > 1,
				categories: list.categories
			};
		}
		async createDealByHand({
			bindElement = null,
			menuId = `booking-deal-category-menu-${this.#bookingId}`,
			onOutcome = () => {},
			onMenuShow = () => {},
			onMenuClose = () => {}
		} = {}) {
			const {
				categories
			} = await this.getCreationOffer();
			const addable = this.#addableCategories(categories);
			if (addable.length > 1 && bindElement) {
				this.#showCategoryMenu({
					categories: addable,
					bindElement,
					menuId,
					onOutcome,
					onMenuShow,
					onMenuClose
				});
				onOutcome(DealCreationOutcome.Choosing);
				return;
			}

			// An empty list is no reason to stay silent: the server names the refusal, and the manager
			// gets an answer instead of a click that does nothing (ERR-002).
			await this.#createInCategory(addable[0]?.id ?? null, onOutcome);
		}

		// The category of the resource leads the menu; the rest keep the order the server sent.
		#addableCategories(categories) {
			const addable = (categories ?? []).filter(category => category.canAdd);
			const resourceCategory = addable.find(category => category.id === this.#resourceCategoryId);
			if (!resourceCategory) {
				return addable;
			}
			return [resourceCategory, ...addable.filter(category => category !== resourceCategory)];
		}
		#showCategoryMenu({
			categories,
			bindElement,
			menuId,
			onOutcome,
			onMenuShow,
			onMenuClose
		}) {
			main_popup.MenuManager.destroy(menuId);
			main_popup.MenuManager.show({
				id: menuId,
				bindElement,
				titleBar: main_core.Loc.getMessage('BOOKING_DEAL_HELPER_CATEGORY_MENU_TITLE'),
				items: categories.map(category => ({
					...this.#getCategoryItemContent(category),
					// The promise is answered to the caller as well: a test drives the item of the menu the
					// way the manager does, and the deal it asks for is made before the test looks.
					onclick: () => {
						main_popup.MenuManager.getMenuById(menuId)?.close();
						return this.#createInCategory(category.id, onOutcome);
					}
				})),
				offsetLeft: bindElement.offsetWidth / 2,
				angle: true,
				events: {
					onShow: onMenuShow,
					onAfterClose: onMenuClose,
					onDestroy: onMenuClose
				}
			});
		}

		// The classes of the item belong to the "Deal" block of the card popup, which styles them:
		// both callers of this menu live on the booking page and load that extension.
		// The name of a category goes through one encoder whether the item carries the mark or not:
		// two ways of writing a name into a menu encode it differently, and one name would then read
		// differently in two items of the same menu.
		#getCategoryItemContent(category) {
			const name = main_core.Text.encode(this.#getCategoryName(category));
			if (category.id !== this.#resourceCategoryId) {
				return {
					html: main_core.Tag.render`<span>${name}</span>`
				};
			}
			return {
				html: main_core.Tag.render`
				<span class="booking-actions-popup__item-deal-category">
					${name}
					<span class="booking-actions-popup__item-deal-category-mark">
						${main_core.Text.encode(main_core.Loc.getMessage('BOOKING_DEAL_HELPER_CATEGORY_FROM_RESOURCE'))}
					</span>
				</span>
			`
			};
		}
		#getCategoryName(category) {
			return category.name ?? main_core.Loc.getMessage('BOOKING_DEAL_HELPER_HIDDEN_CATEGORY');
		}
		async #createInCategory(categoryId, onOutcome) {
			const [error] = await this.createDeal(categoryId);
			if (error === null) {
				onOutcome(DealCreationOutcome.Done);
				return;
			}
			if (!this.#isCategoryGone(error)) {
				onOutcome(DealCreationOutcome.Failed);
				return;
			}

			// The list the manager chose from is out of date; the next control to ask gets a fresh one.
			booking_feature_dealCategory.dealCategoryFeature.clearListCache();
			onOutcome(DealCreationOutcome.CategoryGone);
		}
		#isCategoryGone(error) {
			return (error?.errors ?? []).some(item => item.code === booking_const.DealErrorCode.CategoryNotFound);
		}
		openDeal() {
			super.openDealSidePanel({
				deal: this.#deal,
				onClose: async deal => {
					if (deal?.value) {
						void booking_feature_booking.bookingFeature.getById(this.#bookingId);
						void booking_feature_mainPage.mainPageFeature.fetchCounters();
					}
				}
			});
		}
		async createDeal(categoryId = null) {
			const [error, booking] = await booking_feature_booking.bookingFeature.createDeal(this.#bookingId, categoryId);
			if (error === null) {
				this.openDeal();
			}
			return [error, booking];
		}
		saveDeal(dealData) {
			const externalData = this.#booking.externalData.filter(data => data.entityTypeId !== booking_const.CrmEntity.Deal);
			if (dealData) {
				externalData.push(dealData);
			}
			void booking_feature_booking.bookingFeature.update({
				id: this.#bookingId,
				externalData
			});
		}
	}

	class WaitListDealHelper extends DealHelper {
		#waitListItemId;
		constructor(waitListItemId) {
			super();
			this.#waitListItemId = waitListItemId;
		}
		hasDeal() {
			return Boolean(this.#deal);
		}
		get #deal() {
			return this.#waitListItem?.externalData?.find(data => data.entityTypeId === booking_const.CrmEntity.Deal) || null;
		}
		get #waitListItem() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.WaitList}/getById`](this.#waitListItemId);
		}
		openDeal() {
			super.openDealSidePanel({
				deal: this.#deal,
				onClose: async deal => {
					if (deal?.value) {
						await booking_feature_waitList.waitListFeature.getById(this.#waitListItemId);
					}
				}
			});
		}
		createDeal() {
			const itemIdQueryParamName = 'waitListItemId';
			super.createCrmDeal({
				itemIdQueryParamName,
				itemId: this.#waitListItemId,
				clients: this.#waitListItem?.clients || [],
				onLoad: async data => {
					if (!data.isDeal || this.#waitListItemId !== data.itemIdFromQuery) {
						return;
					}
					await this.saveDeal(data.dealData);
				},
				onClose: async () => {
					if (this.#deal?.value) {
						await this.saveDeal(this.#deal);
					}
				}
			});
		}
		async saveDeal(dealData) {
			const externalData = dealData ? [dealData] : [];
			await booking_feature_waitList.waitListFeature.update({
				id: this.#waitListItemId,
				externalData
			});
		}
	}

	exports.BookingDealHelper = BookingDealHelper;
	exports.DealCreationOutcome = DealCreationOutcome;
	exports.DealHelper = DealHelper;
	exports.WaitListDealHelper = WaitListDealHelper;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX, BX.SidePanel, BX.Booking.Const, BX.Main, BX.Booking.Lib, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Feature);
//# sourceMappingURL=deal-helper.bundle.js.map
