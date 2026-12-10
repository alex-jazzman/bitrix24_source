import { Extension } from 'main.core';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { defineComponent, markRaw } from 'ui.vue3';

import { Layout, type LayoutType } from 'im.v2.const';
import { VibecodeCatalogWindow } from 'im.v2.lib.vibecode-catalog';

import './vibe-code-catalog-button.css';

type State = {
	isActive: boolean;
	isListActive: boolean;
	counter: number;
	catalogWindow: VibecodeCatalogWindow | null;
};

const ICON_NAME = OutlineIcons.VIBECODE_CATALOG;
const COUNTER_DISPLAY_LIMIT = 99;
// The setup screen of the composite folder keeps that folder's list on the left, header and all.
const AVAILABLE_LAYOUTS = new Set([
	Layout.chat,
	Layout.folderAll,
	Layout.folderAllSettings,
	Layout.notification,
	Layout.vibecodeApp,
]);

/**
 * The class and the events attribute of the button are the catalog icon markers of the contract
 * with vibecodeconnector.im-button-binder and must match CatalogIconMarker.
 *
 * @see im/install/js/im/v2/lib/vibecode-catalog/src/vibecode-catalog.ts
 */
// @vue/component
export const VibeCodeCatalogButton = defineComponent({
	name: 'VibeCodeCatalogButton',
	components: { BIcon } as { BIcon: typeof BIcon },
	data(): State
	{
		return {
			isActive: false,
			isListActive: true,
			counter: 0,
			catalogWindow: null,
		};
	},
	computed: {
		ICON_NAME: () => ICON_NAME,
		layoutName(): LayoutType
		{
			return this.$store.getters['application/getLayout'].name;
		},
		shouldShow(): boolean
		{
			if (!this.isAvailable || !this.isListActive)
			{
				return false;
			}

			return AVAILABLE_LAYOUTS.has(this.layoutName);
		},
		isAvailable(): boolean
		{
			const settings = Extension.getSettings('im.v2.component.list.container.elements.vibe-code-catalog-button');

			return settings.get('isAvailable', false);
		},
		shouldShowCounter(): boolean
		{
			if (this.isActive)
			{
				return false;
			}

			return this.counter > 0;
		},
		isCounterValueOverflowed(): boolean
		{
			return this.counter > COUNTER_DISPLAY_LIMIT;
		},
		formattedCounterValue(): string
		{
			if (this.isCounterValueOverflowed)
			{
				return `${COUNTER_DISPLAY_LIMIT}+`;
			}

			return this.counter.toString();
		},
	},
	created(): void
	{
		this.catalogWindow = markRaw(new VibecodeCatalogWindow({
			onStateChange: (isOpen: boolean): void => {
				this.isActive = isOpen;
			},
		}));
		this.isActive = this.catalogWindow.isOpen();
	},
	activated(): void
	{
		this.isListActive = true;
	},
	// Folder lists are kept alive and detached as a whole, while the binder watches only the children of the icon's
	// parent: the icon of a hidden list leaves its parent, so the binder moves to the icon on the screen.
	deactivated(): void
	{
		this.isListActive = false;
		this.catalogWindow?.close();
	},
	beforeUnmount(): void
	{
		this.catalogWindow?.destroy();
	},
	methods: {
		onClick(): void
		{
			this.catalogWindow?.toggle(this.$el);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<button
			v-if="shouldShow"
			type="button"
			class="bx-im-list-container-vibe-code-catalog-button__container"
			data-bx-vibe-code-catalog-events="true"
			data-testid="im-vibe-code-catalog-button"
			:class="{'--active': isActive }"
			:aria-label="loc('IM_ELEMENTS_VIBE_CODE_CATALOG_ARIA_TITLE')"
			:aria-pressed="isActive"
			@click="onClick"
		>
			<BIcon
				class="bx-im-list-container-vibe-code-catalog-button__icon"
				:name="ICON_NAME"
				:aria-hidden="true"
			/>
			<span 
				v-if="shouldShowCounter"
				class="bx-im-list-container-vibe-code-catalog-button__counter"
				:class="{'--overflowed': isCounterValueOverflowed}"
				:aria-hidden="true"
			>
				{{ formattedCounterValue }}
			</span>
		</button>
	`,
});
