import { Event } from 'main.core';
import { MenuManager } from 'main.popup';
import { mapGetters } from 'ui.vue3.vuex';
import 'ui.hint';

import { Model } from 'booking.const';
import { RcwAnalytics } from 'booking.lib.analytics';
import { limit } from 'booking.lib.limit';
import { hideResources } from 'booking.lib.resources';
import { resourceUnavailability } from 'booking.lib.resource-unavailability';
import { WizardMode } from 'booking.model.resource-creation-wizard';
import { ResourceCreationWizard } from 'booking.resource-creation-wizard';
import { RemoveResource } from 'booking.lib.remove-resource';
import { DisableResource } from 'booking.lib.disable-resource';
import { type ResourceModel } from 'booking.model.resources';

import './resource-menu.css';

function menuItemLabel(text: string, testId: string, className: string | null = null): string
{
	const classAttribute = className === null ? '' : ` class="${className}"`;

	return `<span${classAttribute} data-testid="${testId}">${text}</span>`;
}

// @vue/component
export const ResourceMenu = {
	name: 'ResourceMenu',
	props: {
		resourceId: {
			type: Number,
			required: true,
		},
	},
	data(): Object
	{
		return {
			isMenuOpen: false,
		};
	},
	computed: {
		...mapGetters({
			favoritesIds: `${Model.Favorites}/get`,
			isEditingBookingMode: `${Model.Interface}/isEditingBookingMode`,
			isFeatureEnabled: `${Model.Interface}/isFeatureEnabled`,
			isFilterMode: `${Model.Filter}/isFilterMode`,
		}),
		popupId(): string
		{
			return `resource-menu-${this.resourceId || 'new'}`;
		},
		resource(): ResourceModel
		{
			return this.$store.getters[`${Model.Resources}/getById`](this.resourceId);
		},
	},
	created(): void
	{
		this.menuPopup = null;
		this.hint = BX.UI.Hint.createInstance({
			popupParameters: {},
		});
	},
	unmounted(): void
	{
		if (this.menuPopup)
		{
			this.destroy();
		}
	},
	methods: {
		openMenu(): void
		{
			if (this.menuPopup?.popupWindow?.isShown())
			{
				this.destroy();

				return;
			}

			if (this.isFilterMode)
			{
				return;
			}

			// The menu is cacheable, so it is rebuilt: the availability item may have gone stale.
			this.destroy();

			const menuButton = this.$refs['menu-button'];
			this.menuPopup = MenuManager.create(
				this.popupId,
				menuButton,
				this.getMenuItems(),
				{
					className: 'booking-resource-menu-popup',
					closeByEsc: true,
					autoHide: true,
					offsetTop: -3,
					offsetLeft: menuButton.offsetWidth - 6,
					angle: true,
					cacheable: true,
					events: {
						onShow: () => {
							this.isMenuOpen = true;
						},
						onClose: () => {
							this.isMenuOpen = false;
						},
						onDestroy: () => {
							this.isMenuOpen = false;
							this.unbindScrollEvent();
						},
					},
				},
			);
			this.menuPopup.show();
			this.bindScrollEvent();
		},
		getMenuItems(): Array
		{
			return [
				// {
				// 	html: `<span>${this.loc('BOOKING_RESOURCE_MENU_ADD_BOOKING')}</span>`,
				// 	onclick: () => this.destroy(),
				// },
				{
					html: menuItemLabel(this.loc('BOOKING_RESOURCE_MENU_EDIT_RESOURCE'), 'booking-resource-menu-edit'),
					className: (
						this.isFeatureEnabled
							? 'menu-popup-item menu-popup-no-icon'
							: 'menu-popup-item --lock'
					),
					onclick: async () => {
						if (!this.isFeatureEnabled)
						{
							limit.show();

							return;
						}
						const wizard = new ResourceCreationWizard();
						this.editResource(this.resourceId, wizard);
						this.destroy();
					},
				},
				// {
				// 	html: `<span>${this.loc('BOOKING_RESOURCE_MENU_EDIT_NOTIFY')}</span>`,
				// 	onclick: () => this.destroy(),
				// },
				{
					html: `<span>${this.loc('BOOKING_RESOURCE_MENU_CREATE_COPY')}</span>`,
					dataset: { testid: 'booking-resource-menu-create-copy' },
					className: (
						this.isFeatureEnabled
							? 'menu-popup-item menu-popup-no-icon'
							: 'menu-popup-item --lock'
					),
					onclick: () => {
						if (!this.isFeatureEnabled)
						{
							limit.show();

							return;
						}
						const wizard = new ResourceCreationWizard();
						this.copyResource(this.resourceId, wizard);
						this.destroy();
					},
				},
				// {
				// 	html: '<span></span>',
				// 	disabled: true,
				// 	className: 'menu-item-divider',
				// },
				...this.getUnavailabilityMenuItems(),
				{
					html: menuItemLabel(this.loc('BOOKING_RESOURCE_MENU_HIDE'), 'booking-resource-menu-hide'),
					onclick: async () => {
						this.destroy();
						await this.hideResource(this.resourceId);
					},
				},
				{
					html: menuItemLabel(
						this.loc('BOOKING_RESOURCE_MENU_DELETE'),
						'booking-resource-menu-delete',
						'alert-text',
					),
					onclick: async () => {
						this.destroy();
						await this.removeResource(this.resourceId);
					},
				},
			];
		},
		getUnavailabilityMenuItems(): Array
		{
			const nowTs = Date.now();

			// A disabled resource is only turned back on: its period is not changed anywhere.
			if (resourceUnavailability.isUnavailableNow(this.resource, nowTs))
			{
				return [
					this.buildUnavailabilityItem(
						'BOOKING_RESOURCE_MENU_ENABLE',
						'booking-resource-menu-enable',
						() => this.enableResource(),
					),
				];
			}

			// The same command under a different name: a period still ahead is called off, not turned on.
			if (resourceUnavailability.isUnavailabilityScheduled(this.resource, nowTs))
			{
				return [
					this.buildUnavailabilityItem(
						'BOOKING_RESOURCE_MENU_CANCEL_DISABLE',
						'booking-resource-menu-cancel-disable',
						() => this.enableResource(),
					),
				];
			}

			return [
				this.buildUnavailabilityItem(
					'BOOKING_RESOURCE_MENU_DISABLE',
					'booking-resource-menu-disable',
					(menuButton: HTMLElement) => this.disableResource(menuButton),
				),
			];
		},
		buildUnavailabilityItem(messageId: string, testId: string, action: (menuButton: HTMLElement) => void): Object
		{
			return {
				html: menuItemLabel(this.loc(messageId), testId),
				className: (
					this.isFeatureEnabled
						? 'menu-popup-item menu-popup-no-icon'
						: 'menu-popup-item --lock'
				),
				onclick: () => {
					if (!this.isFeatureEnabled)
					{
						limit.show();

						return;
					}

					const menuButton = this.$refs['menu-button'];
					this.destroy();
					action(menuButton);
				},
			};
		},
		disableResource(menuButton: HTMLElement): void
		{
			void (new DisableResource(this.resourceId)).run(menuButton);
		},
		enableResource(): void
		{
			void (new DisableResource(this.resourceId)).enable();
		},
		destroy(): void
		{
			MenuManager.destroy(this.popupId);
			this.unbindScrollEvent();
		},
		bindScrollEvent(): void
		{
			Event.bind(document, 'scroll', this.adjustPosition, { capture: true });
		},
		unbindScrollEvent(): void
		{
			Event.unbind(document, 'scroll', this.adjustPosition, { capture: true });
		},
		adjustPosition(): void
		{
			this.menuPopup?.popupWindow?.adjustPosition();
		},
		async editResource(resourceId: number, wizard: ResourceCreationWizard): void
		{
			wizard.open({ mode: WizardMode.Edit, resourceId });
		},
		copyResource(sourceResourceId: number, wizard: ResourceCreationWizard): void
		{
			wizard.open({ mode: WizardMode.Copy, sourceResourceId });
			RcwAnalytics.sendCopyResource();
		},
		async removeResource(resourceId: number): Promise<void>
		{
			await (new RemoveResource(resourceId)).run();
		},
		async hideResource(resourceId: number): Promise<void>
		{
			const ids = [...this.favoritesIds];
			const index = this.favoritesIds.indexOf(resourceId);
			if (index === -1)
			{
				return;
			}

			ids.splice(index, 1);

			await hideResources(ids);
		},
	},
	template: `
		<button
			ref="menu-button"
			class="ui-icon-set --more"
			data-testid="booking-resource-menu-button"
			data-element="booking-resource-actions-button"
			:data-id="resourceId"
			:aria-label="loc('BOOKING_RESOURCE_MENU_BUTTON')"
			aria-haspopup="true"
			:aria-expanded="isMenuOpen ? 'true' : 'false'"
			@click="openMenu"
		></button>
	`,
};
