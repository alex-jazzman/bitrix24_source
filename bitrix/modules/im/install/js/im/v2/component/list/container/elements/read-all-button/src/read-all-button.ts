import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';

import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { ReadAllMenu, ReadAllOperation } from 'im.v2.lib.menu';
import { type ImModelFolder } from 'im.v2.model';

import 'im.v2.css.classes';

import './read-all-button.css';

type ReadAllButtonData = {
	isMenuOpened: boolean,
	readAllMenu: ReadAllMenu | null,
};

// @vue/component
export const ReadAllButton = defineComponent({
	name: 'ImListContainerReadAllButton',
	components: { BIcon } as { BIcon: typeof BIcon },
	props: {
		folderId: {
			type: Number as PropType<number | null>,
			default: null,
		},
	},
	data(): ReadAllButtonData
	{
		return {
			isMenuOpened: false,
			readAllMenu: null,
		};
	},
	computed: {
		folder(): ImModelFolder | null
		{
			return this.$store.getters['recent/folders/getById'](this.folderId) ?? null;
		},
		iconName: (): string => OutlineIcons.CHATS_WITH_CHECK,
		isAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isChatShellNavigationWebAvailable)
				&& FeatureManager.isFeatureAvailable(Feature.isReadAllButtonAvailable)
				&& ReadAllOperation.isAvailableFor(this.folder);
		},
	},
	created(): void
	{
		this.readAllMenu = markRaw(new ReadAllMenu());
		this.readAllMenu.subscribe(ReadAllMenu.events.close, this.handleMenuClose);
	},
	beforeUnmount(): void
	{
		this.readAllMenu?.unsubscribe(ReadAllMenu.events.close, this.handleMenuClose);
		this.readAllMenu?.destroy();
	},
	methods: {
		handleClick(event: MouseEvent): void
		{
			if (this.isMenuOpened)
			{
				this.readAllMenu?.close();

				return;
			}

			this.readAllMenu?.openMenu({ folder: this.folder }, event.currentTarget as HTMLElement);
			this.isMenuOpened = true;
		},
		handleMenuClose(): void
		{
			this.isMenuOpened = false;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<button
			v-if="isAvailable"
			type="button"
			class="bx-im-list-container-read-all-button__container --focus-visible"
			:class="{ '--menu-opened': isMenuOpened }"
			data-testid="im-list-read-all-btn"
			:title="loc('IM_LIST_CONTAINER_READ_ALL_BUTTON')"
			:aria-label="loc('IM_LIST_CONTAINER_READ_ALL_BUTTON')"
			aria-haspopup="menu"
			:aria-expanded="isMenuOpened ? 'true' : 'false'"
			@click="handleClick"
		>
			<BIcon
				class="bx-im-list-container-read-all-button__icon"
				:name="iconName"
				:aria-hidden="true"
			/>
		</button>
	`,
});
