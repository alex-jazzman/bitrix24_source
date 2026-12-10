import { Dom } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { PERMISSIONS_PANEL_ID, PERMISSIONS_TAB_ID, PermissionsTab, type PermissionsTabValue } from '../../const';

import './tab-bar.css';

const TAB_ORDER: PermissionsTabValue[] = [PermissionsTab.Members, PermissionsTab.Public];

const ARROW_STEP: Readonly<Record<string, number>> = Object.freeze({
	ArrowRight: 1,
	ArrowLeft: -1,
});

export const NotePermissionsTabBar = defineComponent({
	name: 'NotePermissionsTabBar',
	components: { UiButton },
	props: {
		activeTab: {
			type: String as PropType<PermissionsTabValue>,
			required: true,
		},
	},
	emits: ['update:activeTab'],
	setup(): Object
	{
		return { ButtonSize, Outline, PermissionsTab };
	},
	mounted(): void
	{
		this.applyTabSemantics();
	},
	updated(): void
	{
		this.applyTabSemantics();
	},
	methods: {
		styleOf(tab: PermissionsTabValue): string
		{
			return this.activeTab === tab ? AirButtonStyle.SELECTION : AirButtonStyle.OUTLINE;
		},

		handleSelect(tab: PermissionsTabValue): void
		{
			if (tab !== this.activeTab)
			{
				this.$emit('update:activeTab', tab);
			}
		},

		buttonOf(tab: PermissionsTabValue): HTMLElement | null
		{
			const bar = this.$el as HTMLElement | null;

			return bar?.querySelector<HTMLElement>(`[data-testid="${PERMISSIONS_TAB_ID[tab]}"]`) ?? null;
		},

		/**
		 * `ui.vue3.components.button` throws its placeholder away and puts the button of `ui.buttons`
		 * in its place, so nothing written as an attribute in the template reaches the rendered node:
		 * the tab semantics are put on it from here.
		 */
		applyTabSemantics(): void
		{
			for (const tab of TAB_ORDER)
			{
				const button = this.buttonOf(tab);
				if (!button)
				{
					continue;
				}

				const isActive = tab === this.activeTab;
				Dom.attr(button, {
					role: 'tab',
					id: PERMISSIONS_TAB_ID[tab],
					'aria-selected': isActive ? 'true' : 'false',
					'aria-controls': PERMISSIONS_PANEL_ID[tab],
					// Roving tabindex: the bar is one tab stop and the arrows move within it.
					tabindex: isActive ? '0' : '-1',
				});
			}
		},

		handleKeydown(event: KeyboardEvent): void
		{
			const next = this.tabByKey(event.key);
			if (next === null)
			{
				return;
			}

			// The arrows scroll the contents of the window otherwise.
			event.preventDefault();
			this.handleSelect(next);
			void this.$nextTick(() => this.buttonOf(next)?.focus());
		},

		tabByKey(key: string): PermissionsTabValue | null
		{
			const step = ARROW_STEP[key];
			if (step !== undefined)
			{
				const index = TAB_ORDER.indexOf(this.activeTab);

				return TAB_ORDER[(index + step + TAB_ORDER.length) % TAB_ORDER.length];
			}

			if (key === 'Home')
			{
				return TAB_ORDER[0];
			}

			if (key === 'End')
			{
				return TAB_ORDER[TAB_ORDER.length - 1];
			}

			return null;
		},
	},
	template: `
		<div class="note-permissions-tab-bar" role="tablist" @keydown="handleKeydown">
			<div class="note-permissions-tab-bar__item" role="none">
				<UiButton
					:text="loc('NOTE_PERMISSIONS_POPUP_TAB_MEMBERS')"
					:size="ButtonSize.MEDIUM"
					:style="styleOf(PermissionsTab.Members)"
					:leftIcon="Outline.GROUP"
					:dataset="{ testid: 'note-permissions-tab-members' }"
					removeRightCorners
					wide
					@click="handleSelect(PermissionsTab.Members)"
				/>
			</div>
			<div class="note-permissions-tab-bar__item" role="none">
				<UiButton
					:text="loc('NOTE_PERMISSIONS_POPUP_TAB_PUBLIC')"
					:size="ButtonSize.MEDIUM"
					:style="styleOf(PermissionsTab.Public)"
					:leftIcon="Outline.EARTH"
					:dataset="{ testid: 'note-permissions-tab-public' }"
					removeLeftCorners
					wide
					@click="handleSelect(PermissionsTab.Public)"
				/>
			</div>
		</div>
	`,
});
