import { Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

import { mapGetters } from 'ui.vue3.vuex';

import { EventName, Model } from 'tasks.v2.const';
import { CheckListBbCode } from 'tasks.v2.lib.check-list-bb-code';
import { highlighter } from 'tasks.v2.lib.highlighter';
import { checkListService } from 'tasks.v2.provider.service.check-list-service';
import type { TaskModel } from 'tasks.v2.model.tasks';
import type { CheckListModel } from 'tasks.v2.model.check-list';

import { CheckListItemDragManager } from '../../lib/check-list-item-drag-manager';
import { CheckListListDragManager } from '../../lib/check-list-list-drag-manager';
import { CheckListManager } from '../../lib/check-list-manager';
import { buildDisplayNumbers } from '../../lib/check-list-numbering';
import { buildCopyText, type CheckListCopySelection } from '../../lib/check-list-copy-text';

import { CheckListParentItem } from './component/check-list-parent-item';
import { CheckListChildItem } from './component/check-list-child-item';
import { CheckListAddItem } from './component/check-list-add-item';
import { CheckListDropList } from './component/check-list-drop-list';
import { CheckListDropItem } from './component/check-list-drop-item';
import { CheckListGroupCompletedList } from './component/check-list-group-completed-list';

import './check-list-widget.css';

const closeButtonSelector = '[data-testid="task-check-list-close-btn"]';

// @vue/component
export const CheckListWidget = {
	name: 'CheckListWidget',
	components: {
		CheckListParentItem,
		CheckListChildItem,
		CheckListAddItem,
		CheckListDropList,
		CheckListDropItem,
		CheckListGroupCompletedList,
	},
	inject: {
		task: {},
		taskId: {},
		checkListCopyDraftScope: { default: () => ({ hasItem: () => false, isSending: () => false }) },
	},
	props: {
		checkListId: {
			type: [Number, String],
			default: 0,
		},
		parentId: {
			type: [Number, String],
			default: 0,
		},
		isPreview: {
			type: Boolean,
			default: false,
		},
		entityPanelItemId: {
			type: [Number, String],
			default: null,
		},
		showCloseButton: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'show',
		'update',
		'addItem',
		'addItemFromBtn',
		'removeItem',
		'focus',
		'blur',
		'emptyBlur',
		'formattingSelectionChange',
		'startGroupMode',
		'toggleGroupModeSelected',
		'openCheckList',
		'copyTargetSelect',
		'itemPointerEnter',
		'itemPointerLeave',
		'panelTab',
		'unlinkTask',
		'close',
	],
	setup(): { task: TaskModel } {},
	data(): Object
	{
		return {
			scrollContainer: null,
			stickyParentItemIds: [],
		};
	},
	computed: {
		...mapGetters({
			currentUserId: `${Model.Interface}/currentUserId`,
			disableCheckListAnimations: `${Model.Interface}/disableCheckListAnimations`,
			draggedCheckListId: `${Model.Interface}/draggedCheckListId`,
			deletingCheckListIds: `${Model.Interface}/deletingCheckListIds`,
		}),
		autonumberingEnabled(): boolean
		{
			return this.task.checklistAutonumbering === true;
		},
		displayNumbers(): Map<number | string, string>
		{
			const numbers = new Map();
			if (!this.autonumberingEnabled)
			{
				return numbers;
			}

			const excludedIds = new Set(Object.values(this.deletingCheckListIds ?? {}));
			this.checkLists.filter((item: CheckListModel) => item.parentId === 0).forEach((root: CheckListModel) => {
				buildDisplayNumbers(this.checkLists, root.id, excludedIds).forEach((number, id) => numbers.set(id, number));
			});

			return numbers;
		},
		checkLists(): CheckListModel[]
		{
			return this.$store.getters[`${Model.CheckList}/getByIds`](this.task.checklist);
		},
		parentCheckLists(): CheckListModel[] {
			return this.checkLists
				.filter((checkList: CheckListModel) => {
					if (checkList.parentId !== 0 || checkList.hidden)
					{
						return false;
					}

					return !(this.isPreview && checkList.isComplete);
				})
				.sort((a: CheckListModel, b: CheckListModel) => {
					if (a.isComplete === b.isComplete)
					{
						return a.sortIndex - b.sortIndex;
					}

					return a.isComplete ? 1 : -1;
				});
		},
		totalCompletedParents(): number
		{
			return this.checkLists.filter((checkList: CheckListModel) => {
				return checkList.parentId === 0 && checkList.isComplete;
			}).length;
		},
		siblings(): CheckListModel[]
		{
			return this.checkLists
				.filter((item: CheckListModel) => item.parentId === this.parentId)
				.sort((a: CheckListModel, b: CheckListModel) => a.sortIndex - b.sortIndex);
		},
		canAddItem(): boolean
		{
			return this.task.rights.checklistAdd;
		},
		parentItemDragged(): boolean
		{
			return this.checkListManager.isParentItem(this.draggedCheckListId);
		},
		closeButtonParentItemId(): number | string | null
		{
			if (!this.showCloseButton || this.parentCheckLists.length === 0)
			{
				return null;
			}

			const stickyParentItemIds = new Set(this.stickyParentItemIds.map((id: number | string) => String(id)));
			const stickyParentCheckLists = this.parentCheckLists.filter((checkList: CheckListModel) => {
				return stickyParentItemIds.has(String(checkList.id));
			});

			return stickyParentCheckLists[stickyParentCheckLists.length - 1]?.id ?? this.parentCheckLists[0].id;
		},
	},
	watch: {
		displayNumbers(numbers): void
		{
			this.itemDragManager?.updateDisplayNumbers(numbers);
		},
	},
	created(): void
	{
		this.checkListManager = new CheckListManager({
			computed: {
				checkLists: () => this.checkLists,
			},
		});

		if (!this.isPreview)
		{
			this.listDragManager = new CheckListListDragManager({
				store: this.$store,
				checkListManager: this.checkListManager,
			});
			this.listDragManager.subscribe('update', (baseEvent: BaseEvent) => {
				const draggedItemId = baseEvent.getData();
				this.$emit('update', draggedItemId);
			});
			this.listDragManager.subscribe('end', (baseEvent: BaseEvent) => {
				const draggedItemId = baseEvent.getData();
				setTimeout(() => {
					this.scrollToTarget(draggedItemId, 0, false);
					this.handleDropException();
				}, 100);
			});

			this.itemDragManager = new CheckListItemDragManager({
				store: this.$store,
				checkListManager: this.checkListManager,
				canAddItem: this.canAddItem,
				stubItemId: 'add-item',
				currentUserId: this.currentUserId,
			});
			this.itemDragManager.subscribe('update', (baseEvent: BaseEvent) => {
				const draggedItemId = baseEvent.getData();
				this.$emit('update', draggedItemId);
			});
			this.itemDragManager.subscribe('end', () => {
				setTimeout(() => {
					this.handleDropException();
				}, 100);
			});
		}
	},
	mounted(): void
	{
		this.scrollContainer = this.$el.parentElement;

		this.subscribeToEvents();

		if (!this.isPreview)
		{
			this.initDragManager();
		}

		this.focusTo(this.checkListId);

		this.$emit('show');
	},
	beforeUnmount(): void
	{
		this.listDragManager?.destroy();
		this.itemDragManager?.destroy();
		this.unsubscribeFromEvents();
	},
	methods: {
		handleCopy(event: ClipboardEvent): void
		{
			if (!this.autonumberingEnabled || !event.clipboardData || this.isCopyEditor(event.target))
			{
				return;
			}

			const selection = this.$el.ownerDocument.getSelection();
			if (!selection || selection.isCollapsed || selection.rangeCount !== 1)
			{
				return;
			}

			const range = selection.getRangeAt(0);
			if (
				!this.$el.contains(range.startContainer) || !this.$el.contains(range.endContainer)
				|| this.isCopyEditor(range.startContainer) || this.isCopyEditor(range.endContainer)
			)
			{
				return;
			}

			const rows = this.getCopySelection(range);
			if (rows.length === 0 || (rows.length === 1 && !rows[0].fullySelected))
			{
				return;
			}

			event.clipboardData.setData('text/plain', buildCopyText(rows, this.displayNumbers));
			event.preventDefault();
		},
		isCopyEditor(node: Node): boolean
		{
			const element = Type.isElementNode(node) ? node : node?.parentElement;
			const selector = [
				'textarea',
				'input:not([type="checkbox"]):not([type="radio"])',
				'[contenteditable="true"]',
				'.tasks-check-list-formatting-layer-editor',
			].join(', ');

			return Boolean(element?.closest(selector));
		},
		getCopySelection(range: Range): Array<CheckListCopySelection & { fullySelected: boolean }>
		{
			const rows = [];
			const seen = new Set();
			const selector = '[data-testid="tasks-check-list-formatting-layer-display"]';
			this.$el.querySelectorAll(selector).forEach((title: HTMLElement) => {
				if (
					title.getClientRects().length === 0 || getComputedStyle(title).visibility === 'hidden'
					|| !range.intersectsNode(title)
				)
				{
					return;
				}

				const id = title.closest('[data-id]')?.dataset.id;
				const item = this.checkLists.find((candidate: CheckListModel) => String(candidate.id) === id);
				if (!item || item.hidden || seen.has(item.id) || (item.parentId !== 0 && !this.displayNumbers.has(item.id)))
				{
					return;
				}

				const contents = title.ownerDocument.createRange();
				contents.selectNodeContents(title);
				const selected = range.cloneRange();
				if (range.compareBoundaryPoints(Range.START_TO_START, contents) < 0)
				{
					selected.setStart(contents.startContainer, contents.startOffset);
				}

				if (range.compareBoundaryPoints(Range.END_TO_END, contents) > 0)
				{
					selected.setEnd(contents.endContainer, contents.endOffset);
				}

				const selectedText = selected.toString();
				if (!selectedText)
				{
					return;
				}

				seen.add(item.id);
				rows.push({
					itemId: item.id,
					selectedText,
					level: this.getItemLevel(item),
					isChecklistTitle: item.parentId === 0,
					fullySelected: selectedText === contents.toString(),
				});
			});

			return rows;
		},
		isCopyDraftLocked(itemId: number | string): boolean
		{
			return (
				this.checkListCopyDraftScope.hasItem(itemId)
				&& this.checkListCopyDraftScope.isSending?.() === true
			);
		},
		subscribeToEvents(): void
		{
			EventEmitter.subscribe(EventName.ShowCheckList, this.handleShowCheckListEvent);
			EventEmitter.subscribe(EventName.ShowCheckListItems, this.handleShowCheckListItemsEvent);
			EventEmitter.subscribe(EventName.RevealCheckListItems, this.handleRevealCheckListItemsEvent);
		},
		unsubscribeFromEvents(): void
		{
			EventEmitter.unsubscribe(EventName.ShowCheckList, this.handleShowCheckListEvent);
			EventEmitter.unsubscribe(EventName.ShowCheckListItems, this.handleShowCheckListItemsEvent);
			EventEmitter.unsubscribe(EventName.RevealCheckListItems, this.handleRevealCheckListItemsEvent);
		},
		focusTo(checkListId: string | number): void
		{
			const focusedItem = this.checkListManager.getItem(checkListId);
			if (!focusedItem)
			{
				return;
			}

			const { targetId, offset, shouldHighlight } = this.calculateFocusTarget(focusedItem);

			this.scrollToTarget(targetId, offset, shouldHighlight);
		},
		calculateFocusTarget(focusedItem: CheckListModel): {
			targetId: string | number,
			offset: number,
			shouldHighlight: boolean,
		}
		{
			const isRootItem = focusedItem.parentId === 0;
			if (!isRootItem)
			{
				return {
					targetId: focusedItem.id,
					offset: 140,
					shouldHighlight: false,
				};
			}

			const childWithEmptyTitle = this.checkListManager.getChildWithEmptyTitle(focusedItem.id);

			return {
				targetId: childWithEmptyTitle?.id ?? focusedItem.id,
				offset: childWithEmptyTitle ? 140 : 0,
				shouldHighlight: true,
			};
		},
		scrollToTarget(targetId: string | number, offset: number, shouldHighlight: boolean): void
		{
			setTimeout(() => {
				const targetNode = this.scrollContainer.querySelector(`[data-id="${targetId}"]`);
				if (!targetNode)
				{
					return;
				}

				if (shouldHighlight)
				{
					this.highlightParentContainer(targetId);
				}

				this.scrollContainer.scrollTop = targetNode.offsetTop - offset;
			}, 0);
		},
		highlightParentContainer(targetId: string | number): void
		{
			const highlightElement = this.scrollContainer.querySelector(`[data-parent-container="${targetId}"]`);
			if (highlightElement)
			{
				void highlighter.highlight(highlightElement);
			}
		},
		getItemOffset(item: CheckListModel): string
		{
			if (item.parentId === 0)
			{
				return '0';
			}

			const level = this.checkListManager.getItemLevel(item);
			if (level === 1)
			{
				return '0';
			}

			return `${(level - 1) * 28}px`;
		},
		getItemLevel(item: CheckListModel): number
		{
			return this.checkListManager.getItemLevel(item);
		},
		getChildItemKey(rootItemId: number | string, itemId: number | string): string
		{
			return JSON.stringify(['child', rootItemId, itemId]);
		},
		getListName(parentItem: CheckListModel): string
		{
			return CheckListBbCode.toPlainText(parentItem.title) || this.loc('TASKS_V2_CHECK_LIST_TITLE');
		},
		handleDropException(): void
		{
			const container = this.$el.closest('[data-list]');
			const allItems = container.querySelectorAll('.check-list-widget-item.--dragged_item');
			allItems.forEach((item: HTMLElement) => item.remove());
		},
		getChildren(parent: CheckListModel): CheckListModel[]
		{
			return this.checkListManager
				.getAllChildren(parent.id)
				.filter((checkList: CheckListModel) => !checkList.hidden);
		},
		isCollapsed(item: CheckListModel, positionIndex: number): boolean
		{
			if (this.checkListManager.isParentItem(this.draggedCheckListId))
			{
				return true;
			}

			return this.checkListManager.isItemCollapsed(item, this.isPreview, positionIndex);
		},
		getFirstCompletedCheckList(): ?CheckListModel
		{
			const completedCheckLists = this.checkLists
				.filter((checkList: CheckListModel) => {
					return checkList.parentId === 0 && checkList.isComplete === true;
				})
				.sort((a: CheckListModel, b: CheckListModel) => a.sortIndex - b.sortIndex);

			return completedCheckLists[0];
		},
		isEntityPanelActive(itemId: number | string): boolean
		{
			return (
				this.entityPanelItemId !== null
				&& String(this.entityPanelItemId) === String(itemId)
			);
		},
		handleShowCheckListEvent(event: BaseEvent): void
		{
			const { checkListId } = event.getData();
			if (!checkListId)
			{
				return;
			}

			this.$emit('openCheckList', checkListId);

			this.focusTo(checkListId);
		},
		async handleShowCheckListItemsEvent(event: BaseEvent): Promise<void>
		{
			const { checkListItemIds } = event.getData();

			if (!Type.isArrayFilled(checkListItemIds))
			{
				return;
			}

			const firstItemId = checkListItemIds[0];

			this.focusTo(firstItemId);

			this.$emit('openCheckList', firstItemId);

			await this.$nextTick();

			this.highlightItems(checkListItemIds);
		},
		// Shows the item where the card is showing its check lists right now. The preview and the sheet never
		// live at the same time, so the mounted one answers: the sheet scrolls to the item and keeps standing,
		// the preview unfolds the list of the item in place. A completed list is not rendered in the preview at
		// all, so its item is still shown through the sheet.
		async handleRevealCheckListItemsEvent(event: BaseEvent): Promise<void>
		{
			const { checkListItemIds } = event.getData();

			if (!Type.isArrayFilled(checkListItemIds))
			{
				return;
			}

			const firstItemId = checkListItemIds[0];
			const rootItem = this.checkListManager.getRootParentByChildId(firstItemId);

			// A hidden item is kept out of the render by both the preview and the sheet, so it has no row to
			// scroll to and no mounted component to highlight. The link lands on the list holding it instead.
			if (rootItem && this.checkListManager.getItem(firstItemId)?.hidden)
			{
				this.focusTo(rootItem.id);

				if (this.isPreview)
				{
					this.$emit('openCheckList', rootItem.id);
				}

				return;
			}

			if (!this.isPreview)
			{
				this.focusTo(firstItemId);

				await this.$nextTick();

				this.highlightItems(checkListItemIds);

				return;
			}

			if (!rootItem || rootItem.isComplete)
			{
				await this.handleShowCheckListItemsEvent(event);

				return;
			}

			// In the card preview every list but the first one is collapsed, so the item would stay hidden.
			await this.$store.dispatch(`${Model.CheckList}/update`, {
				id: rootItem.id,
				fields: { localCollapsedState: false },
			});

			// Expanding must clear the `hidden` flag the descendants kept while collapsed.
			await checkListService.recomputeVisibility(this.taskId);

			await this.$nextTick();

			this.checkListManager.scrollToCheckList(this.$root.$el, firstItemId, 'smooth');

			this.highlightItems(checkListItemIds);
		},
		highlightItems(checkListItemIds: number[]): void
		{
			checkListItemIds.forEach((itemId: number) => {
				EventEmitter.emit(EventName.HighlightCheckListItem + itemId);
			});
		},
		showFirstCompletedCheckList(): void
		{
			const firstCompletedCheckList = this.getFirstCompletedCheckList();

			this.$emit('openCheckList', firstCompletedCheckList.id);
		},
		handleParentStickinessChange({ id, isSticky }: { id: number | string, isSticky: boolean }): void
		{
			const shouldRestoreCloseButtonFocus = (
				this.showCloseButton
				&& document.activeElement?.matches(closeButtonSelector)
				&& this.$el.contains(document.activeElement)
			);

			this.stickyParentItemIds = this.stickyParentItemIds.filter((stickyId: number | string) => {
				return String(stickyId) !== String(id);
			});

			if (isSticky)
			{
				this.stickyParentItemIds = [...this.stickyParentItemIds, id];
			}

			if (shouldRestoreCloseButtonFocus)
			{
				this.restoreCloseButtonFocus();
			}
		},
		restoreCloseButtonFocus(): void
		{
			void this.$nextTick(() => {
				this.$el.querySelector(closeButtonSelector)?.focus({ preventScroll: true });
			});
		},
		initDragManager(): void
		{
			this.listDragManager.init(this.scrollContainer);

			const listDropzone = this.canAddItem ? this.$refs.parentComponents?.map((parent) => parent.$el) : [];

			this.itemDragManager.init(this.scrollContainer, listDropzone);
		},
	},
	template: `
		<div class="check-list-widget-container" data-testid="tasks-check-list-widget" @copy="handleCopy">
			<TransitionGroup
				:css="!disableCheckListAnimations"
				name="check-list"
				tag="ul"
				role="list"
				class="check-list-widget --parent"
				:class="{
					'--preview': isPreview,
					'--dragged': parentItemDragged,
				}"
			>
				<li
					v-for="(parentItem, parentItemIndex) in parentCheckLists"
					:key="'parent-' + parentItem.id + parentItemIndex"
					role="listitem"
					class="check-list-widget-item --parent check-list-draggable-list print-no-page-break print-no-box-shadow print-font-color-base-1-recursive"
					:class="{
						'--preview': isPreview,
						'--collapsed': isCollapsed(parentItem, parentItemIndex),
						'--hidden': parentItem.hidden,
						'--dragged_item': parentItem.id === draggedCheckListId,
					}"
					:data-id="parentItem.id"
					:data-parent-container="parentItem.id"
				>
					<template v-if="parentItem.id === draggedCheckListId">
						<CheckListDropList/>
					</template>
					<template v-else>
						<CheckListParentItem
							ref="parentComponents"
							:id="parentItem.id"
							:isPreview
							:positionIndex="parentItemIndex"
							:showCloseButton="String(parentItem.id) === String(closeButtonParentItemId)"
							@update="(id) => $emit('update', id)"
							@removeItem="(id) => $emit('removeItem', id)"
							@focus="(id) => $emit('focus', id)"
							@blur="(id) => $emit('blur', id)"
							@emptyBlur="(id) => $emit('emptyBlur', id)"
							@formattingSelectionChange="(itemId, actions) => $emit('formattingSelectionChange', itemId, actions)"
							@startGroupMode="(id) => $emit('startGroupMode', id)"
							@openCheckList="(id) => $emit('openCheckList', id)"
							@copyTargetSelect="(data) => $emit('copyTargetSelect', data)"
							@panelTab="(data) => $emit('panelTab', data)"
							@close="$emit('close')"
							@stickinessChange="handleParentStickinessChange"
						/>
					</template>
					<TransitionGroup
						v-if="parentItem.id !== draggedCheckListId"
						:css="!disableCheckListAnimations"
						name="check-list"
						tag="ul"
						role="list"
						:aria-label="getListName(parentItem)"
						class="check-list-widget"
					>
					<li
						v-if="!isCollapsed(parentItem, parentItemIndex)"
						v-for="childItem in getChildren(parentItem)"
						:key="getChildItemKey(parentItem.id, childItem.id)"
							:data-id="childItem.id"
							role="listitem"
							:aria-level="getItemLevel(childItem)"
							class="check-list-widget-item check-list-draggable-item"
							:class="{
								'--dragged_item': childItem.id === draggedCheckListId,
							}"
						>
							<template v-if="childItem.id === draggedCheckListId">
								<CheckListDropItem :dropOffset="getItemOffset(childItem)"/>
							</template>
							<template v-else>
								<CheckListChildItem
									:id="childItem.id"
									:displayNumber="displayNumbers.get(childItem.id) ?? null"
									:itemOffset="getItemOffset(childItem)"
									:isPreview
									:checkListId
									:entityPanelActive="isEntityPanelActive(childItem.id)"
									@update="(id) => $emit('update', id)"
									@addItem="(data) => $emit('addItem', data)"
									@removeItem="(id) => $emit('removeItem', id)"
									@focus="(id) => $emit('focus', id)"
									@blur="(id) => $emit('blur', id)"
									@emptyBlur="(id) => $emit('emptyBlur', id)"
									@formattingSelectionChange="(itemId, actions) => $emit('formattingSelectionChange', itemId, actions)"
									@toggleGroupModeSelected="(id) => $emit('toggleGroupModeSelected', id)"
									@openCheckList="(id) => $emit('openCheckList', id)"
									@itemPointerEnter="(data) => $emit('itemPointerEnter', data)"
									@itemPointerLeave="(data) => $emit('itemPointerLeave', data)"
									@panelTab="(data) => $emit('panelTab', data)"
									@unlinkTask="(id) => $emit('unlinkTask', id)"
								/>
							</template>
						</li>
						<li
							v-if="!isCollapsed(parentItem, parentItemIndex)"
							:key="'add-' + parentItem.id + parentItemIndex"
							data-id="add-item"
							:data-parent-id="parentItem.id"
							role="listitem"
							class="check-list-widget-item check-list-draggable-item"
						>
							<CheckListAddItem
								v-if="canAddItem && !isCopyDraftLocked(parentItem.id)"
								:isPreview
								@addItem="$emit('addItemFromBtn', parentItem.id)"
							/>
						</li>
					</TransitionGroup>
				</li>
				<li
					v-if="isPreview && totalCompletedParents > 0"
					key="completed-list"
					role="listitem"
					class="check-list-widget-item --completed-list print-no-box-shadow"
				>
					<CheckListGroupCompletedList :totalCompletedParents @click="showFirstCompletedCheckList"/>
				</li>
			</TransitionGroup>
		</div>
	`,
};
