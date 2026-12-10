import { Outline } from 'ui.icon-set.api.core';
import { ref } from 'ui.vue3';
import { type MenuOptions } from 'ui.vue3.components.menu';
import { mapState } from 'ui.vue3.pinia';
import { useKeyboardShortcuts } from 'bizprocdesigner.block-diagram';

import { diagramStore as useDiagramStore } from '../../../../entities/blocks';
import { EditTemplateName } from '../../../../features/blocks';
import { EditTemplateSettingsDialog } from '../../../../features/blocks/ui/edit-template-settings-dialog/edit-template-settings-dialog';
import { EDITOR_ACTION_ID } from '../../../../entities/hotkeys';

const SECTION_CODE = 'space';

// The settings window gives the focus back to the arrow of this menu when the item it was opened from
// has closed along with the menu, or when a shortcut opened it with the focus nowhere.
const TEMPLATE_MENU_SELECTOR = '[data-testid="bizprocdesigner-editor-template-name-menu"]';

// @vue/component
export const TemplateName = {
	name: 'TemplateName',
	components:
	{
		EditTemplateName,
		EditTemplateSettingsDialog,
	},
	setup(): Object
	{
		// A plain ref rather than data(): the shortcut below opens the popup from outside `this`,
		// and a ref returned here reads and writes through `this.isPopupShown` exactly as data() would.
		const isPopupShown = ref(false);

		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.OPEN_TEMPLATE_SETTINGS,
				handler: () => {
					if (useDiagramStore().isWriteLocked)
					{
						return;
					}

					isPopupShown.value = true;
				},
			},
		]);

		return { isPopupShown, TEMPLATE_MENU_SELECTOR };
	},
	computed:
	{
		...mapState(useDiagramStore, ['isWriteLocked']),
	},
	watch:
	{
		isWriteLocked(isWriteLocked: boolean): void
		{
			if (isWriteLocked)
			{
				this.isPopupShown = false;
			}
		},
	},
	methods:
	{
		loc(locString: string): string
		{
			return this.$bitrix.Loc.getMessage(locString);
		},
		getMenuItems(): MenuOptions
		{
			return {
				sections: [
					{
						code: SECTION_CODE,
					},
				],
				items: [
					{
						title: this.loc('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_ACTION_SETTINGS'),
						icon: Outline.SETTINGS,
						onClick: this.onOpenSettingsPopup,
					},
					// {
					// 	title: this.loc('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_ACTION_OPEN'),
					// 	icon: Outline.BULLETED_LIST,
					// 	sectionCode: SECTION_CODE,
					// 	onClick: () => alert(this.loc('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_ACTION_OPEN')),
					// },
					// {
					// 	title: this.loc('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_ACTION_CREATE'),
					// 	icon: Outline.PLUS_M,
					// 	sectionCode: SECTION_CODE,
					// 	onClick: () => alert(this.loc('BIZPROCDESIGNER_EDITOR_TOP_PANEL_TITLE_ACTION_CREATE')),
					// },
				],
			};
		},
		onOpenSettingsPopup(): void
		{
			if (this.isWriteLocked)
			{
				return;
			}

			this.isPopupShown = true;
		},
		onCloseSettingsPopup(): void
		{
			this.isPopupShown = false;
		},
	},
	template: `
		<EditTemplateName :dropdownOptions="getMenuItems()"/>
		<EditTemplateSettingsDialog
			v-if="isPopupShown"
			:openerFallbackSelector="TEMPLATE_MENU_SELECTOR"
			@close="onCloseSettingsPopup"
		/>
	`,
};
