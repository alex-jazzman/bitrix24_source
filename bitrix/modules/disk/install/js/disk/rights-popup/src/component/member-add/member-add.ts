import { Loc, Runtime } from 'main.core';
import { Dialog, type Item } from 'ui.entity-selector';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import {
	getAccessCodeByItem,
	getDialogEntities,
	getItemIdByAccessCode,
	type SelectorItemId,
} from 'disk.rights-access-codes';

import { TestId } from '../../const/rights-popup';
import { addMember, removeMember } from '../../feature/change-members/change-members';
import { saveRights } from '../../feature/save-rights/save-rights';
import { type RightsStore, useRightsStore } from '../../model/rights/rights';
import { type RightsMember } from '../../model/rights/types';

import './member-add.css';

const DialogId = 'disk-folder-list-rights-selector';
const DialogContext = 'DISK_RIGHTS';
const ButtonDataset = Object.freeze({ testid: TestId.add });

// the size of the selector of disk.sharing-access-popup
const DialogWidth = 420;
const DialogHeight = 360;

/**
 * The project items and the footer of the selector are drawn by socialnetwork.entity-selector. The
 * selector works without it, so a failed loading opens the selector all the same.
 */
function loadSelectorExtensions(): Promise<void>
{
	return Runtime.loadExtension('socialnetwork.entity-selector')
		.then(() => {})
		.catch(() => {})
	;
}

type SelectorItemEvent = {
	getData: () => { item: Item },
};

type SetupState = {
	store: RightsStore,
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	ButtonDataset: typeof ButtonDataset,
};

function toItemIds(members: RightsMember[]): SelectorItemId[]
{
	return members
		.map((member: RightsMember) => getItemIdByAccessCode(member.accessCode))
		.filter((itemId: SelectorItemId | null): itemId is SelectorItemId => itemId !== null)
	;
}

/**
 * Adding members through ui.entity-selector, as in disk.sharing-access-popup. The selector is built
 * anew on every opening, so it picks the members the list has then, the rows removed through their
 * menus and the rights read again after a save included. Its changes are stored when it closes.
 */
export const MemberAdd = defineComponent({
	name: 'DiskRightsMemberAdd',
	components: {
		TextSm,
		UiButton,
	},
	// the store is taken here, where the injection context of the component gives the pinia of the popup
	setup(): SetupState
	{
		return {
			store: useRightsStore(),
			AirButtonStyle,
			ButtonSize,
			ButtonDataset,
		};
	},
	data(): { dialog: Dialog | null, isUnmounting: boolean, isLoading: boolean, hasChanges: boolean }
	{
		return {
			dialog: null,
			isUnmounting: false,
			isLoading: false,
			// the list has changed through the selector since it opened
			hasChanges: false,
		};
	},
	computed: {
		buttonText(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_ADD') ?? '';
		},
		descriptionText(): string
		{
			return Loc.getMessage('JS_DISK_RIGHTS_POPUP_ADD_DESCRIPTION') ?? '';
		},
		// the selector picks the members of the stored rights, so it waits for a running save
		isDisabled(): boolean
		{
			return this.store.isSaving;
		},
	},
	beforeUnmount(): void
	{
		this.isUnmounting = true;
		this.destroyDialog();
	},
	methods: {
		// the vue button renders its node through the vanilla one, so the target comes from there
		getTargetNode(): HTMLElement | null
		{
			const button = this.$refs.selectButton as { button?: { getContainer: () => HTMLElement } } | undefined;

			return button?.button?.getContainer() ?? null;
		},
		createDialog(targetNode: HTMLElement): Dialog
		{
			// hidden groups of the cloud are not shown, so the selector does not offer them as picked either
			const visibleMembers: RightsMember[] = this.store.visibleMembers;

			return markRaw(new Dialog({
				id: DialogId,
				context: DialogContext,
				targetNode,
				width: DialogWidth,
				height: DialogHeight,
				multiple: true,
				enableSearch: true,
				compactView: true,
				entities: getDialogEntities(this.store.isBitrix24),
				preselectedItems: toItemIds(visibleMembers),
				// the dialog locks an item while adding it, so the list has to be known before items are loaded
				undeselectedItems: toItemIds(visibleMembers.filter((member: RightsMember) => member.isReadOnly)),
				events: {
					// the popup asks the model whether the selector is on top of it
					onShow: () => this.store.setSelectorOpen(true),
					onHide: () => this.handleHide(),
					'Item:onSelect': (event: SelectorItemEvent) => this.handleSelect(event.getData().item),
					'Item:onDeselect': (event: SelectorItemEvent) => this.handleDeselect(event.getData().item),
				},
			}));
		},
		destroyDialog(): void
		{
			if (this.dialog === null)
			{
				return;
			}

			this.dialog.destroy();
			this.dialog = null;
			this.store.setSelectorOpen(false);
		},
		handleSelect(item: Item): void
		{
			const accessCode = getAccessCodeByItem(item);
			if (accessCode !== null && addMember(this.store, { accessCode, title: item.getTitle() }))
			{
				this.hasChanges = true;
			}
		},
		handleDeselect(item: Item): void
		{
			const accessCode = getAccessCodeByItem(item);
			if (accessCode !== null && removeMember(this.store, accessCode))
			{
				this.hasChanges = true;
			}
		},
		// a member picked and taken back while the selector is open keeps its level, so the list is saved at once
		handleHide(): void
		{
			this.store.setSelectorOpen(false);

			if (this.hasChanges && !this.isUnmounting)
			{
				this.hasChanges = false;
				void saveRights(this.store);
			}
		},
		// the selector is built when the extensions it draws with are on the page
		async handleClick(): Promise<void>
		{
			if (this.isLoading || this.isDisabled)
			{
				return;
			}

			this.isLoading = true;
			await loadSelectorExtensions();
			this.isLoading = false;

			// a save may have started while the extensions were loading, and the window may have closed
			const targetNode = this.getTargetNode();
			if (this.isUnmounting || this.isDisabled || targetNode === null)
			{
				return;
			}

			this.destroyDialog();
			this.hasChanges = false;
			this.dialog = this.createDialog(targetNode);
			this.dialog.show();
		},
	},
	template: `
		<div class="disk-rights-popup-add">
			<TextSm tag="div" class="disk-rights-popup-add__description">{{ descriptionText }}</TextSm>
			<div class="disk-rights-popup-add__actions">
				<UiButton
					ref="selectButton"
					:text="buttonText"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE_ACCENT_2"
					:dataset="ButtonDataset"
					:disabled="isDisabled"
					@click="handleClick"
				/>
			</div>
		</div>
	`,
});
