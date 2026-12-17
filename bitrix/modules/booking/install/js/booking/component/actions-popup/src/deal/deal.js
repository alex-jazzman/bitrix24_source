import { Event, Runtime } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { MenuManager, type Menu, type MenuItemOptions } from 'main.popup';

import { mapGetters } from 'ui.vue3.vuex';
import { Dialog } from 'ui.entity-selector';
import { hint } from 'ui.vue3.directives.hint';
import { BIcon as Icon, Set as IconSet } from 'ui.icon-set.api.vue';
import 'ui.icon-set.main';

import { EntitySelectorEntity, HelpDesk, Model } from 'booking.const';
import { limit } from 'booking.lib.limit';
import { helpDesk } from 'booking.lib.help-desk';
import { DealCreationOutcome, DealHelper, type DealCreationOffer } from 'booking.lib.deal-helper';
import { Button, ButtonSize, ButtonColor } from 'booking.component.button';
import { Loader } from 'booking.component.loader';
import { currencyFormat } from 'booking.lib.currency-format';
import type { DealData } from 'booking.model.bookings';

import './deal.css';

// @vue/component
export const Deal = {
	name: 'ActionsPopupDeal',
	components: {
		Button,
		Icon,
		Loader,
	},
	directives: { hint },
	props: {
		/**
		 * @type DealData
		 */
		deal: {
			type: Object,
			default: null,
		},
		dealHelper: {
			type: DealHelper,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		dataId: {
			type: [Number, String],
			default: '',
		},
		dataElementPrefix: {
			type: String,
			default: '',
		},
		dataAttributes: {
			type: Object,
			default: null,
		},
		resourceDealCreationEnabled: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['freeze', 'unfreeze'],
	setup(): Object
	{
		return {
			IconSet,
			ButtonSize,
			ButtonColor,
		};
	},
	data(): Object
	{
		return {
			isLoading: false,
			creationOffer: null,
			isDealCategoryDeleted: false,
		};
	},
	created(): void
	{
		this.saveDealDebounce = Runtime.debounce(this.saveDeal, 10, this);

		void this.loadCreationOffer();
	},
	computed: {
		...mapGetters({
			isFeatureEnabled: `${Model.Interface}/isFeatureEnabled`,
		}),
		menuId(): string
		{
			return `${this.dataElementPrefix}-actions-popup-deal-menu-${this.dataId}`;
		},
		categoryMenuId(): string
		{
			return `${this.dataElementPrefix}-actions-popup-deal-category-menu-${this.dataId}`;
		},
		supportsCategorySelection(): boolean
		{
			return this.dealHelper.supportsCategorySelection();
		},
		// The button works as before while the offer is unknown; it goes away only when the helper
		// answered that no category takes a deal from this manager (AC-022).
		canCreateDeal(): boolean
		{
			return this.creationOffer?.canCreate ?? true;
		},
		// A button that opens a menu says so; with a single category the click creates the deal.
		hasCategoryMenu(): boolean
		{
			return this.creationOffer?.hasCategoryMenu ?? false;
		},
		createDealText(): string
		{
			return this.loc('BOOKING_ACTIONS_POPUP_DEAL_CREATE_HINT');
		},
		createDealHint(): Object
		{
			return { text: this.createDealText };
		},
		dealLabel(): string
		{
			return this.resourceDealCreationEnabled
				? this.loc('BB_ACTIONS_POPUP_DEAL_ADD_LABEL')
				: this.loc('BOOKING_ACTIONS_POPUP_DEAL_DISABLED_BY_RESOURCE');
		},
		hasDealCategoryDeletedWarning(): boolean
		{
			return !this.deal && this.isDealCategoryDeleted;
		},
		dateFormatted(): string
		{
			if (!this.deal.data.createdTimestamp)
			{
				return '';
			}

			const format = DateTimeFormat.getFormat('DAY_MONTH_FORMAT');

			return DateTimeFormat.format(format, this.deal.data.createdTimestamp);
		},
		priceFormatted(): string
		{
			return currencyFormat.format(this.deal.data.currencyId, this.deal.data.opportunity);
		},
	},
	mounted(): void
	{
		this.dialog = new Dialog({
			context: 'BOOKING',
			multiple: false,
			targetNode: this.getDialogButton(),
			width: 340,
			height: 340,
			enableSearch: true,
			dropdownMode: true,
			preselectedItems: this.deal ? [[EntitySelectorEntity.Deal, this.deal.value]] : [],
			entities: [
				{
					id: EntitySelectorEntity.Deal,
					dynamicLoad: true,
					dynamicSearch: true,
				},
			],
			events: {
				onShow: this.freeze,
				onHide: this.unfreeze,
				'Item:onSelect': this.itemChange,
				'Item:onDeselect': this.itemChange,
			},
		});

		Event.bind(document, 'scroll', this.adjustPosition, true);
	},
	beforeUnmount(): void
	{
		Event.unbind(document, 'scroll', this.adjustPosition, true);
		MenuManager.destroy(this.categoryMenuId);
	},
	methods: {
		freeze(): void
		{
			this.$emit('freeze');
		},
		unfreeze(): void
		{
			const isMenuShown = this.getMenu()?.getPopupWindow().isShown()
				|| this.getCategoryMenu()?.getPopupWindow().isShown()
			;

			if (this.dialog?.isOpen() || isMenuShown)
			{
				return;
			}

			this.$emit('unfreeze');
		},
		async createDeal(): Promise<void>
		{
			if (!this.isFeatureEnabled)
			{
				void limit.show();

				return;
			}

			// One path for every control that creates a deal by hand: the helper resolves the
			// category, offers the menu where there is a choice and names the outcome.
			await this.dealHelper.createDealByHand({
				bindElement: this.$refs.createButton.$el,
				menuId: this.categoryMenuId,
				onOutcome: (outcome: string) => this.handleCreationOutcome(outcome),
				onMenuShow: this.freeze,
				onMenuClose: this.unfreeze,
			});
		},
		async loadCreationOffer(): Promise<void>
		{
			if (!this.supportsCategorySelection)
			{
				return;
			}

			const offer: DealCreationOffer = await this.dealHelper.getCreationOffer();

			this.creationOffer = offer;
		},
		handleCreationOutcome(outcome: string): void
		{
			if (outcome === DealCreationOutcome.Choosing)
			{
				return;
			}

			this.isDealCategoryDeleted = outcome === DealCreationOutcome.CategoryGone;

			if (this.isDealCategoryDeleted)
			{
				// The helper dropped the stale list; the block asks for the fresh one (ERR-006).
				this.creationOffer = null;
				void this.loadCreationOffer();
			}
		},
		getCategoryMenu(): Menu | null
		{
			return MenuManager.getMenuById(this.categoryMenuId);
		},
		showMenu(): void
		{
			if (!this.isFeatureEnabled)
			{
				void limit.show();

				return;
			}

			const bindElement = this.$refs.moreButton.$el;
			MenuManager.destroy(this.menuId);
			MenuManager.show({
				id: this.menuId,
				bindElement,
				items: this.getMenuItems(),
				offsetLeft: bindElement.offsetWidth / 2,
				angle: true,
				events: {
					onShow: this.freeze,
					onAfterClose: this.unfreeze,
					onDestroy: this.unfreeze,
				},
			});
		},
		getMenuItems(): MenuItemOptions[]
		{
			return [
				{
					text: this.loc('BB_ACTIONS_POPUP_DEAL_CHANGE'),
					onclick: () => {
						this.showDealDialog();
						this.getMenu().close();
					},
				},
				{
					text: this.loc('BB_ACTIONS_POPUP_DEAL_CLEAR'),
					onclick: () => {
						this.dialog?.deselectAll();
						this.saveDealDebounce(null);
						this.getMenu().close();
					},
				},
			];
		},
		showDealDialog(): void
		{
			if (!this.isFeatureEnabled)
			{
				void limit.show();

				return;
			}

			this.dialog.setTargetNode(this.getDialogButton());
			this.dialog.show();
		},
		adjustPosition(): void
		{
			this.dialog.setTargetNode(this.getDialogButton());
			this.dialog.adjustPosition();
			this.getMenu()?.getPopupWindow().adjustPosition();
			this.getCategoryMenu()?.getPopupWindow().adjustPosition();
		},
		getMenu(): Menu | null
		{
			return MenuManager.getMenuById(this.menuId);
		},
		openDeal(): void
		{
			this.dealHelper.openDeal();
		},
		itemChange(): void
		{
			const dealData = this.getDealData();

			this.saveDealDebounce(dealData);

			this.dialog.hide();
		},
		getDealData(): DealData | null
		{
			const item = this.dialog.getSelectedItems()[0];
			if (!item)
			{
				return null;
			}

			return this.dealHelper.mapEntityInfoToDeal(item.getCustomData().get('entityInfo'));
		},
		saveDeal(dealData: DealData | null): void
		{
			this.dealHelper.saveDeal(dealData);
		},
		getDialogButton(): HTMLElement
		{
			return this.deal ? this.$refs.moreButton.$el : this.$refs.addButton.$el;
		},
		showHelpDesk(): void
		{
			helpDesk.show(
				HelpDesk.BookingActionsDeal.code,
				HelpDesk.BookingActionsDeal.anchorCode,
			);
		},
	},
	template: `
		<div
			class="booking-actions-popup__item booking-actions-popup__item-deal-content"
			:class="{ '--active': deal }"
		>
			<Loader v-if="isLoading" class="booking-actions-popup__item-deal-loader" />
			<template v-else>
				<div class="booking-actions-popup__item-deal">
					<div class="booking-actions-popup-item-icon">
						<Icon :name="IconSet.DEAL"/>
					</div>
					<div class="booking-actions-popup-item-info">
						<div class="booking-actions-popup-item-title">
							<span>{{ loc('BB_ACTIONS_POPUP_DEAL_LABEL') }}</span>
							<Icon :name="IconSet.HELP" @click="showHelpDesk" />
						</div>
						<template v-if="deal">
							<div
								class="booking-actions-popup__item-deal-profit"
								:data-element="dataElementPrefix + '-menu-deal-profit'"
								:data-profit="deal.data.opportunity"
								v-bind="dataAttributes"
								v-html="priceFormatted"
							></div>
							<div
								class="booking-actions-popup-item-subtitle"
								:data-element="dataElementPrefix + '-menu-deal-ts'"
								:data-ts="deal.data.createdTimestamp * 1000"
								v-bind="dataAttributes"
							>
								{{ dateFormatted }}
							</div>
						</template>
						<template v-else>
							<div
								class="booking-actions-popup-item-subtitle"
								:data-element="dataElementPrefix + '-menu-deal-label'"
								v-bind="dataAttributes"
							>
								{{ dealLabel }}
							</div>
							<div
								v-if="hasDealCategoryDeletedWarning"
								class="booking-actions-popup-item-subtitle"
								:data-element="dataElementPrefix + '-menu-deal-category-deleted'"
								v-bind="dataAttributes"
							>
								{{ loc('BOOKING_ACTIONS_POPUP_DEAL_CATEGORY_DELETED') }}
							</div>
						</template>
					</div>
				</div>
				<div class="booking-actions-popup-item-buttons">
					<template v-if="deal">
						<Button
							:data-element="dataElementPrefix + '-menu-deal-open-button'"
							v-bind="dataAttributes"
							buttonClass="ui-btn-shadow"
							:text="loc('BB_ACTIONS_POPUP_DEAL_OPEN')"
							:size="ButtonSize.EXTRA_SMALL"
							:color="ButtonColor.LIGHT"
							:round="true"
							@click="openDeal"
						/>
						<Button
							:data-element="dataElementPrefix + '-menu-deal-more-button'"
							v-bind="dataAttributes"
							buttonClass="ui-btn-shadow"
							:size="ButtonSize.EXTRA_SMALL"
							:color="ButtonColor.LIGHT"
							:round="true"
							ref="moreButton"
							@click="showMenu"
						>
							<Icon :name="IconSet.MORE"/>
						</Button>
					</template>
					<template v-else>
						<Button
							v-if="canCreateDeal"
							v-hint="createDealHint"
							:ariaLabel="createDealText"
							:ariaHasPopup="hasCategoryMenu ? 'menu' : null"
							:data-element="dataElementPrefix + '-menu-deal-create-button'"
							v-bind="dataAttributes"
							class="booking-actions-popup-plus-button"
							:class="{'--lock': !isFeatureEnabled}"
							buttonClass="ui-btn-shadow"
							:size="ButtonSize.EXTRA_SMALL"
							:color="ButtonColor.LIGHT"
							:round="true"
							ref="createButton"
							@click="createDeal"
						>
							<Icon v-if="isFeatureEnabled" :name="IconSet.PLUS_30"/>
							<Icon v-else :name="IconSet.LOCK"/>
						</Button>
						<Button
							class="booking-menu-deal-add-button"
							:class="{'--lock': !isFeatureEnabled}"
							:data-element="dataElementPrefix + '-menu-deal-add-button'"
							v-bind="dataAttributes"
							buttonClass="ui-btn-shadow"
							:text="loc('BB_ACTIONS_POPUP_DEAL_BTN_LABEL')"
							:size="ButtonSize.EXTRA_SMALL"
							:color="ButtonColor.LIGHT"
							:round="true"
							ref="addButton"
							@click="showDealDialog"
						>
							<Icon v-if="!isFeatureEnabled" :name="IconSet.LOCK"/>
						</Button>
					</template>
				</div>
			</template>
		</div>
	`,
};
