import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { FolderType } from 'im.v2.const';
import { type ImModelFolder } from 'im.v2.model';

import '../css/folder-list-settings-item.css';

// @vue/component
export const FolderListSettingsItem = {
	name: 'FolderListSettingsItem',
	components: { BIcon },
	props: {
		item: {
			type: Object,
			required: true,
		},
		shown: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['menuClick'],
	computed: {
		OutlineIcons: () => OutlineIcons,
		folder(): ImModelFolder
		{
			return this.item;
		},
		isPersonal(): boolean
		{
			return this.folder.type === FolderType.personal;
		},
		isComposite(): boolean
		{
			return this.$store.getters['recent/folders/isComposite'](this.folder.id);
		},
		// Both halves of the visibility live in the "..." menu of the row and the section it stands in
		// decides which of them is there: a row of the hidden section is always brought back from the
		// menu, a row among the visible ones is hidden from it when the server allows hiding at all.
		canHide(): boolean
		{
			return this.shown && this.folder.canHide === true;
		},
		hasMenu(): boolean
		{
			return this.isPersonal || this.isComposite || this.canHide || !this.shown;
		},
		subtitle(): string
		{
			if (this.isPersonal)
			{
				return this.loc('IM_MESSENGER_FOLDER_LIST_PERSONAL_ITEM_SUBTITLE');
			}

			return this.folder.description ?? '';
		},
		menuAriaLabel(): string
		{
			return this.loc('IM_MESSENGER_FOLDER_LIST_ITEM_MENU_ARIA_LABEL', { '#TITLE#': this.folder.title });
		},
	},
	methods: {
		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			class="bx-im-folder-list-item__container"
			role="listitem"
			:data-folder-id="folder.id"
			:data-folder-code="folder.code || null"
			data-testid="folder-list-settings-item"
		>
			<BIcon
				:name="OutlineIcons.DRAG_XS"
				:hoverable="true"
				class="bx-im-folder-list-item__handle-icon"
				data-testid="folder-list-settings-item-handle"
			/>
			<div class="bx-im-folder-list-item__text">
				<div
					class="bx-im-folder-list-item__title --ellipsis"
					:title="folder.title"
					data-testid="folder-list-settings-item-title"
				>
					{{ folder.title }}
				</div>
				<div class="bx-im-folder-list-item__meta">
					<div
						class="bx-im-folder-list-item__subtitle --ellipsis"
						:title="subtitle"
						data-testid="folder-list-settings-item-subtitle"
					>
						{{ subtitle }}
					</div>
				</div>
			</div>
			<button
				v-if="hasMenu"
				type="button"
				class="bx-im-folder-list-item__menu-button --focus-visible"
				tabindex="0"
				aria-haspopup="menu"
				:aria-label="menuAriaLabel"
				data-testid="folder-list-settings-item-menu-btn"
				@click="$emit('menuClick', $event.currentTarget)"
			>
				<BIcon
					:name="OutlineIcons.MORE_L"
					:hoverable="true"
					class="bx-im-folder-list-item__menu-icon"
				/>
			</button>
		</div>
	`,
};
