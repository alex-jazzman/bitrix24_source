import { Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Dialog, type Item } from 'ui.entity-selector';
import 'ui.system.input';
import { mapState, mapActions } from 'ui.vue3.pinia';

import { useLoc } from '../../../../shared/composables';
import { useNodeDataInspectorStore } from '../../../../shared/stores/node-data-inspector-store';

import { type InspectorViewItemBase } from '../../../../entities/node-data-inspector';

import './filter-grid-view.css';

const NodeEntityId = 'bizproc-node';

// a select-only combobox holds a listbox until the dialog turns its list of items into a tree
const DefaultPopupRole = 'listbox';

// encodeURIComponent escapes both separators below, so a joined path stays unambiguous
// whatever an item id or title holds
const DialogItemIdSeparator = '/';
const DialogItemIdOrdinalSeparator = ':';

function isGroupItem(item: InspectorViewItemBase): boolean
{
	return Type.isArrayFilled(item?.items);
}

function getDialogItemSegment(item: InspectorViewItemBase): string
{
	return encodeURIComponent(Type.isStringFilled(item.id) ? item.id : item.text);
}

function getDialogItemId(parentItemId: string, segment: string, occurrence: number): string
{
	const uniqueSegment = occurrence === 1
		? segment
		: `${segment}${DialogItemIdOrdinalSeparator}${occurrence}`
	;

	return parentItemId === '' ? uniqueSegment : `${parentItemId}${DialogItemIdSeparator}${uniqueSegment}`;
}

// deepest branch first, so the group selected by default is the one the panel selected before:
// the group of the first branch, not the top level container it lies in
function flattenDialogItems(items: Array<Item>, flattened: Array<Item> = []): Array<Item>
{
	items.forEach((item) => {
		flattenDialogItems(item.children ?? [], flattened);
		flattened.push(item);
	});

	return flattened;
}

function getRowKey(row: InspectorViewItemBase): string
{
	return JSON.stringify([row?.id ?? null, row?.text ?? null, row?.value ?? null]);
}

function hasSameRows(left: ?Array<InspectorViewItemBase>, right: ?Array<InspectorViewItemBase>): boolean
{
	return Array.isArray(left)
		&& Array.isArray(right)
		&& left.length === right.length
		&& left.every((row, index) => getRowKey(row) === getRowKey(right[index]))
	;
}

// @vue/component
export const FilterGridView = {
	name: 'FilterGridView',
	props:
	{
		/** @type { groups: Array<InspectorViewItemBase> } */
		templateData:
		{
			type: Object,
			required: true,
		},
	},
	setup(): { getMessage: () => string; }
	{
		const { getMessage } = useLoc();

		return { getMessage };
	},
	data(): Object
	{
		return {
			isDialogOpen: false,
			popupRole: DefaultPopupRole,
			popupListBoxId: null,
		};
	},
	computed:
	{
		...mapState(useNodeDataInspectorStore, ['selectedGridViewGroup']),
		selectedTitles(): { title: string, userTitle: string }
		{
			const group = this.selectedGridViewGroup;

			return {
				title: group?.title ?? '',
				userTitle: Type.isStringFilled(group?.userTitle) ? group.userTitle : '',
			};
		},
		// The closed field is the main state of the screen, so it carries both titles of the node: two
		// nodes of the same type are told apart by the title the user gave them, not by their type.
		dropdownValue(): string
		{
			const { title, userTitle } = this.selectedTitles;

			return userTitle === '' ? title : `${title} (${userTitle})`;
		},
		// the field holds a single line, so the hint stacks the titles the way the scheme mode does
		dropdownHint(): string
		{
			const { title, userTitle } = this.selectedTitles;

			return userTitle === '' ? title : `${title}\n${userTitle}`;
		},
		// the accessible name of the field is its visible text, so the placeholder serves as both
		placeholderText(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_DATA_INSPECTOR_GRID_VIEW_PLACEHOLDER');
		},
	},
	watch:
	{
		templateData:
		{
			handler(): void
			{
				this.dialogItems = this.getDialogItems(this.templateData.groups);
				this.syncSelectedGridViewGroup();
			},
			immediate: true,
		},
	},
	beforeUnmount(): void
	{
		this.destroyDialog();
	},
	methods:
	{
		...mapActions(useNodeDataInspectorStore, ['selectGridViewGroup', 'refreshGridViewGroup', 'resetGridView']),
		getDialogItems(items: Array<InspectorViewItemBase>, parentItemId: string = ''): Array<Item>
		{
			const segmentOccurrences = new Map();

			return items.filter((item) => isGroupItem(item)).map((item) => {
				const segment = getDialogItemSegment(item);
				// a repeated segment gets an ordinal, so same-named siblings never share a dialog row
				const occurrence = (segmentOccurrences.get(segment) ?? 0) + 1;
				segmentOccurrences.set(segment, occurrence);

				const id = getDialogItemId(parentItemId, segment, occurrence);
				const dialogItem = {
					id,
					entityId: NodeEntityId,
					title: item.text,
					tabs: 'recents',
					customData: {
						values: item.items,
						outputSelection: item.outputSelection,
					},
				};

				// the title the user gave the node, shown by the dialog under its node type title
				if (Type.isStringFilled(item.userText))
				{
					dialogItem.subtitle = item.userText;
				}

				const children = this.getDialogItems(item.items, id);
				if (children.length > 0)
				{
					const values = item.items.filter((value) => !isGroupItem(value));
					if (values.length > 0)
					{
						// Parent rows only expand in the selector. Keep their own fields selectable as a leaf.
						// A literal colon cannot collide with the encoded segments of source groups.
						children.push({
							...dialogItem,
							id: `${id}${DialogItemIdSeparator}${DialogItemIdOrdinalSeparator}values`,
							customData: { values, outputSelection: item.outputSelection },
						});
					}

					dialogItem.children = children;
				}

				return dialogItem;
			});
		},
		syncSelectedGridViewGroup(): void
		{
			const dialogItems = flattenDialogItems(this.dialogItems);
			const selectedId = this.selectedGridViewGroup?.id;
			// the group chosen by the user survives a rebuild of the tree; a group gone from the
			// rebuilt tree gives its place back to the group the panel selects by default
			const item = dialogItems.find((dialogItem) => dialogItem.id === selectedId) ?? dialogItems[0];

			if (!item)
			{
				this.resetGridView();

				return;
			}

			const group = {
				id: item.id,
				title: item.title,
				userTitle: item.subtitle ?? null,
				values: item.customData.values,
				outputSelection: item.customData.outputSelection,
			};

			// a checkbox of outgoing data rebuilds the tree with the very rows of the group, so the table
			// stays on its page; a search or another group starts the table over
			if (item.id === selectedId && hasSameRows(this.selectedGridViewGroup.values, group.values))
			{
				this.refreshGridViewGroup(group);

				return;
			}

			this.selectGridViewGroup(group);
		},
		openDialog(): void
		{
			// a dialog left over from a previous open would report its own closing over the new one
			this.destroyDialog();

			const dialog = new Dialog({
				targetNode: this.$refs.filterGridDropdown,
				width: 400,
				height: 300,
				multiple: false,
				dropdownMode: true,
				enableSearch: true,
				cacheable: false,
				showAvatars: false,
				items: this.dialogItems,
				events: {
					onShow: this.handleDialogShow,
					onHide: this.handleDialogHide,
					'Item:onSelect': (event: BaseEvent): void => {
						const item = event.getData().item;
						const customData = item.getCustomData();
						// the dialog keeps both titles as text nodes, the tree of the panel as plain
						// strings: the store holds one kind, so the strings are taken out here
						this.selectGridViewGroup({
							id: item.id,
							title: item.getTitle(),
							userTitle: item.getSubtitle(),
							values: customData.get('values'),
							outputSelection: customData.get('outputSelection'),
						});
					},
					'Item:onDeselect': () => {
						this.resetGridView();
					},
				},
			});

			this.dialog = dialog;
			dialog.show();
			// onShow waits for the opening animation of the popup, so the state of the field is set here
			this.isDialogOpen = true;

			const items = dialog.getItems();
			const selectedItem = items.find((item) => item.id === this.selectedGridViewGroup?.id);
			selectedItem?.select(true);
		},
		handleDialogShow(): void
		{
			// the list of the popup owns its own id and role, so the field reads them instead of guessing
			const listBox = this.dialog?.getActiveTab()?.getListBoxContainer();

			this.popupListBoxId = Type.isStringFilled(listBox?.id) ? listBox.id : null;
			this.popupRole = listBox?.getAttribute('role') ?? DefaultPopupRole;
		},
		handleDialogHide(): void
		{
			this.forgetDialog();
		},
		destroyDialog(): void
		{
			this.dialog?.destroy();
			this.forgetDialog();
		},
		// a closed dropdown popup destroys the dialog behind it, and its list leaves the document with it
		forgetDialog(): void
		{
			this.dialog = null;
			this.isDialogOpen = false;
			this.popupListBoxId = null;
		},
	},
	template: `
		<div
			class="ui-system-input-container editor-chart-filter-grid-view-dropdown"
			ref="filterGridDropdown"
			:data-test-id="$testId('nodeDataInspectorGridGroupFilter')"
			@click="openDialog"
		>
			<input
				class="ui-system-input-value"
				type="text"
				readonly
				role="combobox"
				:aria-label="placeholderText"
				:aria-expanded="isDialogOpen ? 'true' : 'false'"
				:aria-haspopup="popupRole"
				:aria-controls="popupListBoxId"
				:placeholder="placeholderText"
				:value="dropdownValue"
				:title="dropdownHint"
				:data-test-id="$testId('nodeDataInspectorGridGroupFilterValue')"
				@keydown.enter.prevent="openDialog"
				@keydown.space.prevent="openDialog"
			/>
			<div class="ui-icon-set --chevron-down-l ui-system-input-dropdown"></div>
		</div>
	`,
};
