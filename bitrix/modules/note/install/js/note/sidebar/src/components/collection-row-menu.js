import { Type } from 'main.core';
import { ActionMenuButton } from 'note.ui.action-menu';

import {
	buildDocumentRowMenu,
	buildRowMenuMessages,
	resolveCollectionRowRights,
	toActionMenuItems,
} from '../application/row-menu/build-document-row-menu';
import { toRowSheetSpec } from '../application/row-menu/build-row-sheet';
import { rowMenuLabel, settleRowSwitch } from '../utils/row-result';

// The "..." of the row of a knowledge base: one menu for the row in the tree and the row in the favorites
// block. The star of the row is its first item, archive and delete follow for a moderator of the base.
// On the phone the row of the tree has no "+": "create article" comes first in its menu instead.
// In the application on the phone the same items open in the native sheet.
export const CollectionRowMenu = {
	name: 'CollectionRowMenu',
	components: {
		ActionMenuButton,
	},
	inject: {
		noteRowMenu: { default: null },
		noteRowSheet: { default: null },
	},
	props: {
		// The base as the row knows it: id, title and the right of the base page, with its state.
		collection: { type: Object, required: true },
		isFavorite: { type: Boolean, default: false },
		// Answers whether the base is in the favorites now, as the store does.
		toggleFavorite: { type: Function, required: true },
		// Creates an article at the root of the base; none - no such item.
		createDocument: { type: Function, default: null },
		menuKey: { type: String, required: true },
	},
	emits: ['open', 'close'],
	computed: {
		label(): string
		{
			return rowMenuLabel('collection', this.collection.title);
		},
		hasNativeSheet(): boolean
		{
			return this.noteRowSheet?.isMobile?.() === true && this.noteRowSheet.port?.isNative?.() === true;
		},
	},
	methods: {
		opener(): HTMLElement | null
		{
			return this.$refs.button?.$el ?? null;
		},
		getMenu(): { entries: Array<Object>, handlers: Object }
		{
			const rights = resolveCollectionRowRights({
				canManagePermissions: this.collection.canManagePermissions,
				isArchived: this.collection.isArchived,
				rightsPending: this.collection.rightsPending,
			});
			const entries = buildDocumentRowMenu({
				entityType: 'collection',
				rights,
				isFavorite: this.isFavorite,
				canCreateDocument: Type.isFunction(this.createDocument),
			});
			const handlers = this.noteRowMenu?.handlers ?? {};
			// The right the menu was built on goes with the base: the actions do not ask for it again.
			const target = () => ({
				id: Number(this.collection.id),
				name: String(this.collection.title ?? ''),
				canManagePermissions: rights.canDelete,
			});
			const opener = () => ({ opener: this.opener() });

			return {
				entries,
				handlers: {
					createDocument: () => this.createDocument?.(),
					favorite: () => this.switchFavorite(),
					archive: () => handlers.archiveCollection?.(target(), opener()),
					delete: () => handlers.removeCollection?.(target(), opener()),
				},
			};
		},
		// Composed at the press, from the right and the state the row has right now.
		getItems(): Array<Object>
		{
			const { entries, handlers } = this.getMenu();

			return toActionMenuItems(entries, handlers, buildRowMenuMessages());
		},
		// The press reaches the button first in the capture phase: the web menu stays shut.
		onClickCapture(event: MouseEvent): void
		{
			if (!this.hasNativeSheet)
			{
				return;
			}

			event.preventDefault();
			event.stopImmediatePropagation();
			void this.openSheet();
		},
		async openSheet(): Promise<void>
		{
			const { entries, handlers } = this.getMenu();
			const choice = await this.noteRowSheet.port.open(toRowSheetSpec(entries, {
				title: String(this.collection.title ?? ''),
				emoji: this.collection.emoji,
				collection: true,
				messages: buildRowMenuMessages(),
			}));
			const handler = choice ? handlers[choice.itemId] : null;
			if (Type.isFunction(handler))
			{
				handler();
			}
		},
		switchFavorite(): Promise<void>
		{
			const wasOn = this.isFavorite;

			return settleRowSwitch(() => this.toggleFavorite(), {
				opener: this.opener(),
				title: this.collection.title,
				wasOn,
				onCode: 'NOTE_SIDEBAR_FAVORITE_ADDED_ARIA',
				offCode: 'NOTE_SIDEBAR_FAVORITE_REMOVED_ARIA',
				isDone: (isFavorite) => Type.isBoolean(isFavorite) && isFavorite !== wasOn,
			});
		},
		onOpen(): void
		{
			// The press that opened the menu of another row may as well have closed this one.
			this.$emit(this.$refs.button?.expanded === true ? 'open' : 'close');
		},
	},
	template: `
		<ActionMenuButton
			ref="button"
			:get-items="getItems"
			:menu-key="menuKey"
			:service="noteRowMenu?.service"
			:aria-label="label"
			:size="20"
			test-id="note-sidebar-row-menu"
			@click.capture="onClickCapture"
			@open="onOpen"
			@close="$emit('close')"
		/>
	`,
};
