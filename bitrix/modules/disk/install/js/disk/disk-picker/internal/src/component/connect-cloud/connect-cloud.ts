import { Dom, Event, Loc } from 'main.core';
import { type PositionEvent } from 'main.popup';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BMenu } from 'ui.system.menu.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { openCloudService } from '../../feature/open-cloud/open-cloud';
import { cloudServiceLogo } from '../../lib/cloud-service-logo/cloud-service-logo';
import { useCloudStore } from '../../model/cloud/cloud';

const SCROLL_CONTAINER_SELECTOR = '.disk-picker-source-sidebar__scroll';
const PICKER_WINDOW_SELECTOR = '.disk-picker-popup';
const MENU_ITEM_ID_PREFIX = 'universal-disk-picker-cloud-connect-item-';
// A click on the button reaches it after the menu has closed itself; anything within this
// window belongs to that same click rather than to a new one.
const MENU_REOPEN_GUARD = 150;

function isFocusLost(): boolean
{
	const active = document.activeElement;

	return active === null || active === document.body;
}

// The open menu takes its name from the button, so the button is the one the menu labels.
export function holdsMenuFocus(button: HTMLElement): boolean
{
	const menu = document.activeElement?.closest<HTMLElement>('[role="menu"]') ?? null;

	return menu !== null && button.id !== '' && menu.getAttribute('aria-labelledby') === button.id;
}

// The last row of the external drives group: the menu of the drives that can be connected.
// Choosing one opens it the way a row of the group does, the sign-in screen included.
// `aria-expanded` is static: the menu stamps it on its trigger while open and rolls it back
// to what it found when destroyed, which would overwrite a value bound here.
export const ConnectCloud = defineComponent({
	name: 'DiskPickerConnectCloud',
	components: {
		BIcon,
		BMenu,
		TextSm,
	},
	props: {
		tabindex: {
			type: Number,
			required: true,
		},
		compositeId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { plusIcon: Outline.PLUS_M };
	},
	data(): { menuTrigger: HTMLElement | null, closedAt: number, scrollContainer: HTMLElement | null }
	{
		return { menuTrigger: null, closedAt: 0, scrollContainer: null };
	},
	computed: {
		label(): string
		{
			return Loc.getMessage('DISK_PICKER_CLOUD_CONNECT') ?? '';
		},
		menuOptions(): Object
		{
			return {
				bindElement: this.menuTrigger,
				bindOptions: { position: 'top' },
				events: { onBeforeAdjustPosition: this.handleBeforeAdjustPosition },
				items: useCloudStore().connectServices.map((service): Object => ({
					id: `${MENU_ITEM_ID_PREFIX}${service.serviceId}`,
					title: service.title,
					...cloudServiceLogo(service.serviceId),
					onClick: () => {
						this.menuTrigger = null;
						void openCloudService(service.serviceId);
					},
				})),
			};
		},
	},
	watch: {
		menuTrigger(trigger: HTMLElement | null): void
		{
			this.unbindScroll();
			if (trigger === null)
			{
				return;
			}

			this.scrollContainer = trigger.closest<HTMLElement>(SCROLL_CONTAINER_SELECTOR);
			if (this.scrollContainer !== null)
			{
				Event.bind(this.scrollContainer, 'scroll', this.handleListScroll, { passive: true });
			}
		},
	},
	beforeUnmount(): void
	{
		this.unbindScroll();
	},
	methods: {
		unbindScroll(): void
		{
			if (this.scrollContainer !== null)
			{
				Event.unbind(this.scrollContainer, 'scroll', this.handleListScroll);
			}

			this.scrollContainer = null;
		},
		handleListScroll(): void
		{
			this.menuTrigger = null;
		},
		// The button ends the list, so the menu opens upwards; a list too short to leave room
		// for it above within the picker window opens it downwards instead.
		handleBeforeAdjustPosition(event: PositionEvent): void
		{
			const trigger = this.menuTrigger;
			const picker = trigger?.closest<HTMLElement>(PICKER_WINDOW_SELECTOR) ?? null;
			if (trigger === null || picker === null)
			{
				return;
			}

			const pickerBox = Dom.getPosition(picker);
			if (event.top >= pickerBox.top)
			{
				return;
			}

			const triggerBottom = Dom.getPosition(trigger).bottom;
			const popupHeight = event.getTarget().getPopupContainer().offsetHeight;
			if (triggerBottom + popupHeight <= pickerBox.bottom)
			{
				// eslint-disable-next-line no-param-reassign -- the popup reads its position back from the event
				event.top = triggerBottom;
			}
		},
		handleMenuClose(): void
		{
			const trigger = this.menuTrigger;

			this.menuTrigger = null;
			this.closedAt = Date.now();

			// The menu brings the focus back to its button itself; this only catches a focus
			// lost on the way. Focus the user has moved to another control stays there.
			if (trigger !== null && (isFocusLost() || holdsMenuFocus(trigger)))
			{
				trigger.focus();
			}
		},
		handleClick(event: MouseEvent): void
		{
			// The menu closes itself on a click outside, and a click on this very button is
			// one of those: a plain toggle would open it straight back.
			if (Date.now() - this.closedAt < MENU_REOPEN_GUARD)
			{
				return;
			}

			this.menuTrigger = this.menuTrigger === null ? event.currentTarget as HTMLElement : null;
		},
	},
	template: `
		<button
			type="button"
			class="disk-picker-source-sidebar__item"
			:title="label"
			:tabindex="tabindex"
			:data-composite-id="compositeId"
			data-testid="universal-disk-picker-cloud-connect"
			aria-haspopup="menu"
			aria-expanded="false"
			@click="handleClick"
		>
			<span class="disk-picker-source-sidebar__connect-icon" aria-hidden="true">
				<BIcon :name="plusIcon" :size="20"/>
			</span>
			<TextSm class="disk-picker-source-sidebar__name">{{ label }}</TextSm>
			<BMenu
				v-if="menuTrigger"
				:options="menuOptions"
				@close="handleMenuClose"
			/>
		</button>
	`,
});
