import { BIcon as Icon, Set as IconSet } from 'ui.icon-set.api.vue';
import 'ui.icon-set.crm';
import 'ui.notification';

import { Model } from 'booking.const';
import { limit } from 'booking.lib.limit';
import { DealCreationOutcome, type DealCreationOffer, type DealHelper } from 'booking.lib.deal-helper';

import './crm-button.css';

// @vue/component
export const CrmButton = {
	name: 'CrmButton',
	components: {
		Icon,
	},
	inject: {
		/** @type{ AbstractCardData } */
		cardDataService: {},
	},
	setup(): Object
	{
		return {
			IconSet,
		};
	},
	data(): Object
	{
		return {
			creationOffer: null,
		};
	},
	created(): void
	{
		void this.loadCreationOffer();
	},
	computed: {
		isFeatureEnabled(): boolean
		{
			return this.$store.getters[`${Model.Interface}/isFeatureEnabled`];
		},
		dataAttributes(): Object
		{
			return this.cardDataService.buildDataAttributes('booking-booking-card-crm-button');
		},
		dealHelper(): DealHelper
		{
			return this.cardDataService.dealHelper;
		},
		hasDeal(): boolean
		{
			return this.dealHelper.hasDeal?.() ?? false;
		},
		categoryMenuId(): string
		{
			return `booking-booking-card-deal-category-menu-${this.cardDataService.itemId}`;
		},
		// The badge creates a deal the same way the "+" of the card block does, so it disappears on
		// the same terms: a manager who may add deals to no category has nothing to create (AC-022).
		canCreateDeal(): boolean
		{
			return this.creationOffer?.canCreate ?? true;
		},
		isVisible(): boolean
		{
			return this.hasDeal || this.canCreateDeal;
		},
	},
	methods: {
		async loadCreationOffer(): Promise<void>
		{
			if (!this.dealHelper.supportsCategorySelection?.())
			{
				return;
			}

			const offer: DealCreationOffer = await this.dealHelper.getCreationOffer();

			this.creationOffer = offer;
		},
		onClick(): void
		{
			if (!this.isFeatureEnabled)
			{
				void limit.show();

				return;
			}

			if (this.hasDeal)
			{
				this.dealHelper.openDeal?.();

				return;
			}

			void this.createDeal();
		},
		async createDeal(): Promise<void>
		{
			// One path for every control that creates a deal by hand: the helper resolves the
			// category, offers the menu where there is a choice and names the outcome (AC-035).
			await this.dealHelper.createDealByHand({
				bindElement: this.$el,
				menuId: this.categoryMenuId,
				onOutcome: (outcome: string) => this.handleCreationOutcome(outcome),
			});
		},
		handleCreationOutcome(outcome: string): void
		{
			if (outcome === DealCreationOutcome.CategoryGone)
			{
				void this.loadCreationOffer();
				this.notify(this.loc('BOOKING_CARD_DEAL_CATEGORY_DELETED'));

				return;
			}

			if (outcome === DealCreationOutcome.Failed)
			{
				this.notify(this.loc('BOOKING_CARD_DEAL_CREATE_FAILED'));
			}
		},
		// The card has no room for a message of its own, so a refusal is told the way the rest of
		// the module tells one.
		notify(content: string): void
		{
			BX.UI.Notification.Center.notify({ content });
		},
	},
	template: `
		<Icon
			v-if="isVisible"
			:name="IconSet.CRM_LETTERS"
			class="booking-booking-card__crm-button"
			:class="{'--no-deal': !hasDeal}"
			v-bind="dataAttributes"
			@click="onClick"
		/>
	`,
};
