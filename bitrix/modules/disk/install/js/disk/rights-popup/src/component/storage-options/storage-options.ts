import { Loc, Text } from 'main.core';
import { Checkbox } from 'ui.system.checkbox.vue';
// The Vue checkbox lives inside the bundle of ui.system.checkbox, and its own extension does not
// ask for that bundle: without this line the page loads nothing and the namespace is undefined.
import 'ui.system.checkbox';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { RightsPopupMode, TestId } from '../../const/rights-popup';
import {
	changeApplyToSystemFolders,
	changeShowExtendedRights,
} from '../../feature/change-storage-options/change-storage-options';
import { saveRights } from '../../feature/save-rights/save-rights';
import { type RightsStore, useRightsStore } from '../../model/rights/rights';

import './storage-options.css';

const SystemFoldersSeparator = ', ';

type SetupState = {
	store: RightsStore,
	TestId: typeof TestId,
};

/**
 * The flags of the storage popup, each stored as soon as it is switched. The checkbox of the design
 * system renders the box alone, so the caption is a label bound to its input: a click on the text
 * toggles the flag.
 */
export const StorageOptions = defineComponent({
	name: 'DiskRightsStorageOptions',
	components: {
		Checkbox,
		TextSm,
	},
	// the store is taken here, where the injection context of the component gives the pinia of the popup
	setup(): SetupState
	{
		return { store: useRightsStore(), TestId };
	},
	data(): { extendedRightsId: string, systemFoldersId: string }
	{
		return {
			extendedRightsId: `disk-rights-popup-extended-${Text.getRandom(8)}`,
			systemFoldersId: `disk-rights-popup-system-folders-${Text.getRandom(8)}`,
		};
	},
	computed: {
		isVisible(): boolean
		{
			return this.store.mode === RightsPopupMode.Storage;
		},
		hasSystemFolders(): boolean
		{
			return this.store.systemFolderNames.length > 0;
		},
		showExtendedRights: {
			get(): boolean
			{
				return this.store.showExtendedRights;
			},
			set(showExtendedRights: boolean): void
			{
				if (changeShowExtendedRights(this.store, showExtendedRights))
				{
					void saveRights(this.store);
				}
			},
		},
		applyToSystemFolders: {
			get(): boolean
			{
				return this.store.applyToSystemFolders;
			},
			set(applyToSystemFolders: boolean): void
			{
				if (changeApplyToSystemFolders(this.store, applyToSystemFolders))
				{
					void saveRights(this.store);
				}
			},
		},
		extendedRightsCaption(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_SHOW_EXTENDED_RIGHTS') ?? '';
		},
		systemFoldersCaption(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_CHANGE_SYSTEM_FOLDERS', {
				'#FOLDERS#': this.store.systemFolderNames.join(SystemFoldersSeparator),
			}) ?? '';
		},
	},
	template: `
		<div v-if="isVisible" class="disk-rights-popup-options">
			<div class="disk-rights-popup-options__item" :data-testid="TestId.showExtended">
				<Checkbox
					v-model="showExtendedRights"
					:id="extendedRightsId"
				/>
				<TextSm
					tag="label"
					class="disk-rights-popup-options__caption"
					:for="extendedRightsId"
				>{{ extendedRightsCaption }}</TextSm>
			</div>
			<div v-if="hasSystemFolders" class="disk-rights-popup-options__item" :data-testid="TestId.systemFolders">
				<Checkbox
					v-model="applyToSystemFolders"
					:id="systemFoldersId"
				/>
				<TextSm
					tag="label"
					class="disk-rights-popup-options__caption"
					:for="systemFoldersId"
				>{{ systemFoldersCaption }}</TextSm>
			</div>
		</div>
	`,
});
