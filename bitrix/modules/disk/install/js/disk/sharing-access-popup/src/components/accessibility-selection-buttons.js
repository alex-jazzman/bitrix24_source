import { Dom, Loc, Type } from 'main.core';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Outline } from 'ui.icon-set.api.vue';

export function getTabId(tabsId, isPublic)
{
	return `${tabsId}-${isPublic ? 'public' : 'private'}`;
}

export function getTabPanelId(tabsId)
{
	return `${tabsId}-panel`;
}

// @vue/component
export const SharingAccessButtons = {
	name: 'SharingAccessButtons',
	components: { UiButton },
	props: {
		isPublic: { type: Boolean, required: true },
		tabsId: { type: String, required: true },
	},
	emits: ['update:isPublic'],
	computed: {
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		Outline: () => Outline,
	},
	mounted()
	{
		this.applyTabAttributes();
	},
	updated()
	{
		this.applyTabAttributes();
	},
	methods: {
		tabId(isPublic)
		{
			return getTabId(this.tabsId, isPublic);
		},
		// the design system button is rendered by its own vanilla class and reads its dataset once,
		// so the tab state is written on the rendered node after every render
		findTab(isPublic)
		{
			return this.$el.querySelector(`#${this.tabId(isPublic)}`);
		},
		applyTabAttributes()
		{
			[false, true].forEach((isPublicTab) => {
				const isSelected = isPublicTab === this.isPublic;

				Dom.attr(this.findTab(isPublicTab), {
					role: 'tab',
					'aria-selected': isSelected ? 'true' : 'false',
					'aria-controls': getTabPanelId(this.tabsId),
					tabindex: '0',
					'data-autofocus': isSelected ? '' : null,
				});
			});
		},
		// not FocusZone: its observer puts tabindex="-1" back on the other tab whenever the buttons
		// re-render their content, while both tabs have to stay in the tab order;
		// the arrows only move the focus: a tab is switched on its activation, as it is by a click
		onTabsKeyDown(event)
		{
			if (
				event.defaultPrevented
				|| event.altKey
				|| event.ctrlKey
				|| event.metaKey
				|| !Type.isElementNode(event.target)
				|| event.target.getAttribute('role') !== 'tab'
			)
			{
				return;
			}

			const tabs = [...this.$el.querySelectorAll('[role="tab"]')];
			const index = tabs.indexOf(event.target);
			if (index === -1)
			{
				return;
			}

			const lastIndex = tabs.length - 1;
			let nextIndex = null;
			switch (event.key)
			{
				case 'ArrowRight':
					nextIndex = index === lastIndex ? 0 : index + 1;
					break;
				case 'ArrowLeft':
					nextIndex = index === 0 ? lastIndex : index - 1;
					break;
				case 'Home':
					nextIndex = 0;
					break;
				case 'End':
					nextIndex = lastIndex;
					break;
				default:
					return;
			}

			event.preventDefault();
			tabs[nextIndex].focus();
		},
		setPublic(value)
		{
			this.$emit('update:isPublic', value);
		},
	},
	template: `
		<div
			class="disk-sharing-access-popup__buttons"
			role="tablist"
			data-testid="disk-sharing-access-tabs"
			@keydown="onTabsKeyDown"
		>
			<UiButton
				:id="tabId(false)"
				text="${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_ACCESSIBILITY_BUTTON')}"
				:dataset="{ testid: 'disk-sharing-access-tab-private' }"
				:leftIcon="Outline.GROUP"
				:size="ButtonSize.MEDIUM"
				:style="!isPublic ? AirButtonStyle.SELECTION : AirButtonStyle.OUTLINE"
				:remove-right-corners="true"
				:wide="true"
				@click="setPublic(false)"
			/>
			<UiButton
				:id="tabId(true)"
				text="${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_ACCESSIBILITY_BUTTON')}"
				:dataset="{ testid: 'disk-sharing-access-tab-public' }"
				:leftIcon="Outline.EARTH"
				:size="ButtonSize.MEDIUM"
				:style="isPublic ? AirButtonStyle.SELECTION : AirButtonStyle.OUTLINE"
				:remove-left-corners="true"
				:wide="true"
				@click="setPublic(true)"
			/>
		</div>
	`,
};
