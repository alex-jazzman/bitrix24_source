import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BMenu } from 'ui.system.menu.vue';
import { HeadlineSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { isTargetableFolder, selectFolder } from '../../feature/select-folder/select-folder';
import { type Breadcrumb, useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';

import './breadcrumbs.css';

const CHEVRON_SIZE = 24;
// A click on the button reaches it after the menu has closed itself; anything within this
// window belongs to that same click rather than to a new one.
const MENU_REOPEN_GUARD = 150;

const MORE_SIZE = 24;

// A path of this many segments or fewer is shown whole; a longer one keeps its ends and
// folds everything between them into the button. Three is what fits the row without
// truncating anything: the storage, one folder and the target.
const MAX_PLAIN_LENGTH = 3;

type CrumbRow = {
	index: number,
	crumb: Breadcrumb,
	// The chosen target itself: shown, but there is nothing left to choose in it.
	current: boolean,
	selectable: boolean,
};

/**
 * The path to the chosen destination, above the tree.
 *
 * The design system has no breadcrumb component, so the row is assembled here from
 * typography and the chevron glyph - a chevron between segments, not a slash: a slash
 * is not allowed in folder names and would read as part of one.
 *
 * The segments are the way into a folder the tree cannot offer: the root of the
 * storage has no row of its own down there, and picking the root of another disk is
 * what the previous dialog allowed. So a segment points the operation at its folder,
 * the first one included; the segment that is already the target is inert.
 *
 * Every segment is inert while the pick is frozen - the operation is on its way to the
 * folder that was chosen when it was sent, or the dialog is asking about that folder -
 * and the path reads as the plain text it is until the outcome is in.
 */
export const Breadcrumbs = defineComponent({
	name: 'DiskDestinationPickerBreadcrumbs',
	components: {
		BIcon,
		BMenu,
		HeadlineSm,
		TextXs,
	},
	setup(): Object
	{
		return {
			chevronIcon: Outline.CHEVRON_RIGHT_S,
			moreIcon: Outline.MORE_S,
			CHEVRON_SIZE,
			MORE_SIZE,
		};
	},
	data(): { menuTrigger: HTMLElement | null, closedAt: number }
	{
		// The button the menu belongs to, taken when it is opened: the menu is shown only
		// while this is set, and a node read out of `$refs` inside a computed would be
		// cached past the render that replaced it. `closedAt` is when the menu last closed
		// itself, which the click on the button has to be told from.
		return { menuTrigger: null, closedAt: 0 };
	},
	computed: {
		// Without a target there is still a path: the storage itself. That single crumb
		// is what makes its root reachable.
		rows(): CrumbRow[]
		{
			const tree = useFolderTreeStore();
			const session = useSessionStore();
			const targetFolderId = session.targetFolderId;
			const path = targetFolderId === null
				? this.rootCrumbs()
				: tree.pathTo(targetFolderId)
			;

			return path.map((crumb: Breadcrumb, index: number) => ({
				index,
				crumb,
				current: crumb.id === targetFolderId,
				selectable: !session.targetLocked
					&& crumb.id !== targetFolderId
					&& isTargetableFolder(crumb.id),
			}));
		},
		// The ends of the path: the storage it starts at and the folder it points at. A
		// path short enough is all ends and nothing is folded.
		visibleRows(): CrumbRow[]
		{
			const rows = this.rows;

			return rows.length > MAX_PLAIN_LENGTH ? [rows[0], rows[rows.length - 1]] : rows;
		},
		// What the button holds: everything between those ends, in the order of the path.
		collapsedRows(): CrumbRow[]
		{
			const rows = this.rows;

			return rows.length > MAX_PLAIN_LENGTH ? rows.slice(1, -1) : [];
		},
		// A path of one crumb is a storage nobody has opened a folder in yet: there is nothing
		// above the name, so the name is the heading of the list under it, as the file picker
		// has it. As soon as a folder is picked the path takes over and the name steps back to
		// the size of a crumb.
		currentTypography(): string
		{
			return this.rows.length > 1 ? 'TextXs' : 'HeadlineSm';
		},
		// A path of one crumb is the whole row: there is nothing before it to be squeezed
		// out and nothing to make room for, so the name of the storage keeps its width.
		solo(): boolean
		{
			return this.rows.length === 1;
		},
		collapsed(): boolean
		{
			return this.collapsedRows.length > 0;
		},
		// The menu is the folded part of the path, so an item does exactly what the segment
		// it stands for would: it points the operation at its folder. A folder the operation
		// cannot go to - the source subtree, or anything at all while the pick is frozen -
		// keeps its place and its name, and refuses the same way the segment does.
		menuOptions(): Object
		{
			return {
				bindElement: this.menuTrigger,
				items: this.collapsedRows.map((row: CrumbRow): Object => ({
					id: `disk-move-copy-breadcrumb-menu-item-${row.index}`,
					title: row.crumb.name,
					disabled: !row.selectable,
					onClick: () => {
						this.menuTrigger = null;
						this.handleSelect(row);
					},
				})),
			};
		},
	},
	watch: {
		// The path is rebuilt on every pick, and a pick made from the menu shortens it: the
		// items the open menu is showing may no longer be in the path at all.
		collapsed(value: boolean): void
		{
			if (!value)
			{
				this.menuTrigger = null;
			}
		},
	},
	methods: {
		// The button is rendered inside the loop over the path, and a `ref` in a loop is
		// collected as an array however few nodes match it.
		collapseTrigger(): HTMLElement | null
		{
			const trigger = this.$refs.collapseButton;

			return (Array.isArray(trigger) ? trigger[0] : trigger) ?? null;
		},
		handleMenuClose(): void
		{
			const trigger = this.menuTrigger;

			this.menuTrigger = null;
			this.closedAt = Date.now();

			// The menu took the focus when it opened, and the keyboard has to come back to
			// the control it came from rather than to the top of the dialog.
			trigger?.focus();
		},
		handleCollapseClick(): void
		{
			// The menu closes itself on a click outside, and a click on this very button is
			// one of those: by the time the click arrives the menu is already closed and the
			// trigger is null, so a plain toggle would open it straight back. The moment of
			// that closing is what tells the two cases apart.
			if (Date.now() - this.closedAt < MENU_REOPEN_GUARD)
			{
				return;
			}

			this.menuTrigger = this.menuTrigger === null ? this.collapseTrigger() : null;
		},
		rootCrumbs(): Breadcrumb[]
		{
			const root = useFolderTreeStore().root;

			return root === null ? [] : [{ id: root.folderId, name: root.name }];
		},
		// Straight from `main.core`, not through the loc mixin: the mixin gives the
		// template its `loc()`, but a method has no typed access to it.
		selectLabel(crumb: Breadcrumb): string
		{
			return Loc.getMessage('DISK_DESTINATION_PICKER_BREADCRUMB_SELECT', { '#NAME#': crumb.name }) ?? '';
		},
		handleSelect(row: CrumbRow): void
		{
			if (!row.selectable)
			{
				return;
			}

			void selectFolder(row.crumb.id);
		},
	},
	template: `
		<nav
			class="disk-destination-picker-breadcrumbs"
			data-testid="disk-move-copy-breadcrumbs"
			:aria-label="loc('DISK_DESTINATION_PICKER_BREADCRUMBS')"
		>
			<template v-for="(row, position) in visibleRows" :key="row.crumb.id">
				<BIcon
					v-if="position > 0"
					class="disk-destination-picker-breadcrumbs__separator"
					:data-testid="'disk-move-copy-picker-header-target-chevron-' + (row.index - 1)"
					:name="chevronIcon"
					:size="CHEVRON_SIZE"
					color="var(--ui-color-base-3)"
					aria-hidden="true"
				/>
				<template v-if="position > 0 && collapsed">
					<button
						ref="collapseButton"
						type="button"
						class="disk-destination-picker-breadcrumbs__collapse"
						data-testid="disk-move-copy-picker-header-target-collapse"
						:aria-label="loc('DISK_DESTINATION_PICKER_BREADCRUMB_COLLAPSED')"
						aria-haspopup="menu"
						:aria-expanded="menuTrigger === null ? 'false' : 'true'"
						@click="handleCollapseClick"
					>
						<BIcon
							:name="moreIcon"
							:size="MORE_SIZE"
							color="var(--ui-color-base-2)"
							aria-hidden="true"
						/>
					</button>
					<BIcon
						class="disk-destination-picker-breadcrumbs__separator"
						:name="chevronIcon"
						:size="CHEVRON_SIZE"
						color="var(--ui-color-base-3)"
						aria-hidden="true"
					/>
				</template>
				<button
					v-if="row.selectable"
					type="button"
					class="disk-destination-picker-breadcrumbs__segment --link"
					:class="{ '--solo': solo }"
					:data-folder-id="row.crumb.id"
					:data-testid="'disk-move-copy-picker-header-target-segment-' + row.index"
					:title="row.crumb.name"
					:aria-label="selectLabel(row.crumb)"
					@click="handleSelect(row)"
				>
					<component :is="currentTypography" wrap="truncate">{{ row.crumb.name }}</component>
				</button>
				<component
					v-else
					:is="currentTypography"
					class="disk-destination-picker-breadcrumbs__segment"
					:class="{ '--current': row.current, '--solo': solo }"
					wrap="truncate"
					:title="row.crumb.name"
					:data-folder-id="row.crumb.id"
					:data-testid="'disk-move-copy-picker-header-target-segment-' + row.index"
					:aria-current="row.current ? 'true' : null"
				>{{ row.crumb.name }}</component>
			</template>
			<BMenu
				v-if="menuTrigger"
				:options="menuOptions"
				@close="handleMenuClose"
			/>
		</nav>
	`,
});
