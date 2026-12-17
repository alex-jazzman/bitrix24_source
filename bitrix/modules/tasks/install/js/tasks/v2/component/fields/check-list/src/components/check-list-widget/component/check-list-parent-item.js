import { Event, Text } from 'main.core';

import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { BMenu } from 'ui.system.menu.vue';
import { type MenuOptions, type MenuItemOptions } from 'ui.system.menu';
import { BIcon, Actions, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.actions';
import 'ui.icon-set.outline';

import { CardType, Endpoint, Model } from 'tasks.v2.const';
import { analytics } from 'tasks.v2.lib.analytics';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { UserCheckbox } from 'tasks.v2.component.elements.user-checkbox';
import { ProgressBar } from 'tasks.v2.component.elements.progress-bar';
import { tooltip } from 'tasks.v2.component.elements.hint';
import { checkListService } from 'tasks.v2.provider.service.check-list-service';
import { taskService } from 'tasks.v2.provider.service.task-service';

import { type CheckListModel } from 'tasks.v2.model.check-list';
import { type UserModel } from 'tasks.v2.model.users';

import { CheckListFormattingLayer } from '../../check-list-formatting/check-list-formatting-layer';
import { CheckListCopyTarget, type CopyTargetSelection } from '../../check-list-copy/check-list-copy-target';
import { getCopyTargetConfig, type CopyTargetConfig } from '../../../lib/copy/copy-target-config';
import { CheckListItemMixin } from './check-list-item-mixin';
import { CheckListItemParticipants } from './check-list-item-participants';

// @vue/component
export const CheckListParentItem = {
	name: 'CheckListParentItem',
	components: {
		BIcon,
		BMenu,
		CheckListFormattingLayer,
		CheckListCopyTarget,
		CheckListItemParticipants,
		UserCheckbox,
		ProgressBar,
	},
	directives: { hint },
	mixins: [
		CheckListItemMixin,
	],
	inject: {
		setItemsRef: {},
		analytics: { default: () => ({}) },
		cardType: { default: CardType.Full },
		embedded: { default: false },
	},
	props: {
		positionIndex: {
			type: Number,
			required: true,
		},
		showCloseButton: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'startGroupMode',
		'openCheckList',
		'panelTab',
		'close',
		'stickinessChange',
		'copyTargetSelect',
	],
	setup(): Object
	{
		return {
			Actions,
			Outline,
		};
	},
	data(): Object
	{
		return {
			isSticky: false,
			isMenuShown: false,
			isCopyTargetShown: false,
			menuRemoveSectionCode: 'removeSection',
		};
	},
	computed: {
		menuOptions(): MenuOptions
		{
			return {
				id: `check-list-parent-item-action-menu-${Text.getRandom()}`,
				bindElement: this.$refs.more,
				minWidth: 250,
				offsetLeft: -100,
				sections: [
					{
						code: this.menuRemoveSectionCode,
					},
				],
				items: this.menuItems,
				targetContainer: document.body,
				closeByEsc: true,
			};
		},
		autonumberingItem(): ?MenuItemOptions
		{
			if (!this.task.rights.checklistAdd)
			{
				return null;
			}

			return {
				title: this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_AUTONUMBERING'),
				icon: Outline.NUMBERED_LIST,
				isSelected: this.task.checklistAutonumbering === true,
				dataset: {
					id: `MenuProfileAutonumbering-${this.id}`,
					testid: 'tasks-check-list-parent-item-autonumbering-btn',
				},
				onClick: () => {
					void this.toggleAutonumbering();
				},
			};
		},
		menuItems(): MenuItemOptions[]
		{
			const collapseItem = {
				title: (this.item.areCompletedCollapsed
					? this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_SHOW')
					: this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_HIDE')
				),
				icon: this.item.areCompletedCollapsed ? Outline.OBSERVER : Outline.CROSSED_EYE,
				dataset: {
					id: `MenuProfileHide-${this.id}`,
				},
				onClick: () => {
					const newValue = !this.item.areCompletedCollapsed;

					void this.updateCheckList(this.id, { areCompletedCollapsed: newValue });

					this.toggleCompleted(newValue);
				},
			};

			const groupActionsItem = {
				title: this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_GROUP'),
				icon: Outline.MULTICHOICE_ON,
				dataset: {
					id: `MenuProfileGroup-${this.id}`,
				},
				onClick: () => {
					if (this.collapsed)
					{
						this.toggleCollapse();
					}
					this.$emit('startGroupMode', this.id);
				},
			};

			const editItem = {
				sectionCode: this.menuRemoveSectionCode,
				title: this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_EDIT'),
				icon: Outline.EDIT_L,
				dataset: {
					id: `MenuProfileEdit-${this.id}`,
				},
				onClick: () => {
					if (this.canModify)
					{
						this.$emit('openCheckList', this.id);
					}
				},
			};

			const copyItem = {
				title: this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_COPY'),
				icon: Outline.COPY,
				dataset: {
					id: `MenuProfileCopy-${this.id}`,
					testid: 'tasks-check-list-parent-item-copy-btn',
				},
				onClick: this.showCopyTarget.bind(this),
			};

			const removeItem = {
				sectionCode: this.menuRemoveSectionCode,
				design: 'alert',
				title: this.loc('TASKS_V2_CHECK_LIST_ITEM_MENU_REMOVE'),
				icon: Outline.TRASHCAN,
				dataset: {
					id: `MenuProfileRemove-${this.id}`,
				},
				onClick: this.removeItem.bind(this),
			};

			if (this.isPreview)
			{
				return [
					collapseItem,
					this.autonumberingItem,
					this.canCopyCheckList ? copyItem : null,
					this.canModify ? editItem : null,
					this.canRemove ? removeItem : null,
				];
			}

			return [
				collapseItem,
				this.autonumberingItem,
				this.canModify ? groupActionsItem : null,
				this.canCopyCheckList ? copyItem : null,
				this.canRemove ? removeItem : null,
			];
		},
		copyTargetConfig(): ?CopyTargetConfig
		{
			return getCopyTargetConfig(this.taskId);
		},
		canCopyCheckList(): boolean
		{
			return (
				this.copyTargetConfig?.menuEnabled === true
				&& idUtils.isReal(this.taskId)
				&& this.isItemEdit
				&& !this.hasCopyDraft
			);
		},
		hasCopyDraft(): boolean
		{
			const drafts = this.$store.getters[`${Model.Interface}/checkListCopyDrafts`];

			return Boolean(drafts?.[this.taskId]);
		},
		isMenuExpanded(): boolean
		{
			return this.isMenuShown || this.isCopyTargetShown;
		},
		itemIcon(): string
		{
			return this.completed ? Outline.CHECK_L : Outline.CHECK_LIST;
		},
		checkListStatus(): string
		{
			const label = this.loc('TASKS_V2_CHECK_LIST_STATUS_LABEL_NEW');

			return label
				.replace('#completed#', this.completedCount)
				.replace('#total#', this.totalCount);
		},
		completedCount(): number
		{
			return this.checkLists.filter((checklist: CheckListModel) => {
				if (checklist.parentId !== this.id)
				{
					return false;
				}

				return checklist.localCompleteState ?? checklist.isComplete;
			}).length;
		},
		totalCount(): number
		{
			return this.checkLists.filter((checklist: CheckListModel) => {
				return checklist.parentId === this.id;
			}).length;
		},
		currentUserResponsible(): boolean
		{
			return this.task.responsibleIds.includes(this.currentUserId);
		},
		currentUser(): UserModel
		{
			return this.$store.getters[`${Model.Users}/getById`](this.currentUserId);
		},
		numberMyItems(): number
		{
			return this.checkListManager.findItemIdsWithUser(this.id, this.currentUserId).size;
		},
		myFilterTooltip(): Function
		{
			return (): HintParams => tooltip({
				text: (
					this.myFilterActive
						? this.loc('TASKS_V2_CHECK_LIST_MY_FILTER_HINT_ALL')
						: this.loc('TASKS_V2_CHECK_LIST_MY_FILTER_HINT_MY')
				),
				popupOptions: {
					offsetLeft: this.$refs.myFilter.offsetWidth / 2,
				},
			});
		},
		myFilterActive(): boolean
		{
			return this.item.myFilterActive;
		},
		fontSize(): number
		{
			return this.isPreview ? 15 : 17;
		},
		collapsed(): boolean
		{
			if (this.checkListManager.isParentItem(this.draggedCheckListId))
			{
				return true;
			}

			return this.checkListManager.isItemCollapsed(this.item, this.isPreview, this.positionIndex);
		},
	},
	watch: {
		async isMenuExpanded(): Promise<void>
		{
			await this.$nextTick();
			this.syncMenuExpandedState();
		},
		myFilterActive(value: boolean): void
		{
			this.handleMyFilter(value);
		},
		totalCount(): void
		{
			this.handleCompleteState();

			if (!this.numberMyItems && this.myFilterActive)
			{
				this.handleMyFilter(false);
			}
		},
	},
	created(): void
	{
		this.menuAriaObserver = null;
		this.menuAriaTrigger = null;
	},
	mounted(): void
	{
		this.startMenuAriaSynchronization();
		this.scrollContainer = this.$parent.$el?.closest('[data-list]');

		if (this.setItemsRef)
		{
			this.setItemsRef(this.id, this);
		}

		if (this.scrollContainer)
		{
			Event.bind(this.scrollContainer, 'scroll', this.handleScroll);

			void this.$nextTick(this.checkSticky);

			this.mutationObserver = new MutationObserver(() => {
				this.checkSticky();
			});
			this.mutationObserver.observe(
				this.scrollContainer,
				{
					childList: true,
					subtree: true,
				},
			);
		}

		if (!this.isPreview)
		{
			this.handleCompleteState();
		}
	},
	beforeUnmount(): void
	{
		this.stopMenuAriaSynchronization();

		if (this.scrollContainer)
		{
			Event.unbind(this.scrollContainer, 'scroll', this.handleScroll);
		}

		if (this.mutationObserver)
		{
			this.mutationObserver.disconnect();
		}

		this.$emit('stickinessChange', { id: this.id, isSticky: false });

		if (this.setItemsRef)
		{
			this.setItemsRef(this.id, null);
		}
	},
	methods: {
		async toggleAutonumbering(): Promise<void>
		{
			const enabled = !this.task.checklistAutonumbering;
			let isSuccess = false;

			try
			{
				const result = await taskService.update(this.taskId, { checklistAutonumbering: enabled });
				isSuccess = taskService.isUpdateConfirmed(this.taskId, result, Endpoint.CheckListSetAutonumbering);
			}
			catch
			{
				isSuccess = false;
			}

			analytics.sendCheckListAutoNumbering(this.analytics, {
				cardType: this.cardType,
				embedded: this.embedded,
				isSuccess,
				enabled,
				taskId: this.taskId,
				viewersCount: this.task.auditorsIds?.length ?? 0,
				...(this.task.groupId > 0 ? { projectId: this.task.groupId } : {}),
				coexecutorsCount: this.task.accomplicesIds?.length ?? 0,
			});
		},
		startMenuAriaSynchronization(): void
		{
			this.menuAriaObserver = new MutationObserver(() => {
				this.syncMenuExpandedState();
			});
			this.syncMenuExpandedState();
		},
		stopMenuAriaSynchronization(): void
		{
			this.menuAriaObserver?.disconnect();
			this.menuAriaObserver = null;
			this.menuAriaTrigger = null;
		},
		syncMenuExpandedState(): void
		{
			const trigger = this.$refs.more;
			if (this.menuAriaTrigger !== trigger)
			{
				this.menuAriaObserver?.disconnect();
				this.menuAriaTrigger = trigger ?? null;

				if (trigger)
				{
					this.menuAriaObserver?.observe(trigger, {
						attributes: true,
						attributeFilter: ['aria-expanded'],
					});
				}
			}

			if (!trigger)
			{
				return;
			}

			const expanded = this.isMenuExpanded ? 'true' : 'false';
			if (trigger.getAttribute('aria-expanded') !== expanded)
			{
				trigger.setAttribute('aria-expanded', expanded);
			}
		},
		handleScroll(): void
		{
			this.checkSticky();
		},
		handleTextClick(): void
		{
			if (this.isPreview && this.canModify)
			{
				this.$emit('openCheckList', this.id);
			}
		},
		handleIndent(): void
		{
			this.$emit('indent', this.id);
		},
		handleOutdent(): void
		{
			this.$emit('outdent', this.id);
		},
		handlePanelTab({ shiftKey }: { shiftKey: boolean }): void
		{
			if (shiftKey)
			{
				this.handleOutdent();
			}
			else
			{
				this.handleIndent();
			}
		},
		handlePanelEntryTab(event: KeyboardEvent): void
		{
			if (
				event.shiftKey
				|| event.ctrlKey
				|| event.metaKey
				|| event.altKey
				|| event.target !== this.$refs.item
			)
			{
				return;
			}

			this.$emit('panelTab', { itemId: this.id, shiftKey: false, event });
		},
		async handleMyFilter(checked: boolean): Promise<void>
		{
			await this.$store.dispatch(`${Model.CheckList}/update`, {
				id: this.id,
				fields: { myFilterActive: checked },
			});

			await checkListService.recomputeVisibility(this.taskId);
		},
		toggleCompleted(collapsed: boolean): void
		{
			const checkListItems = [
				this.item,
				...this.checkListManager.getAllChildren(this.id),
			];
			const currentUserItemIds = this.checkListManager.findItemIdsWithUser(
				this.id,
				this.currentUserId,
			);
			const deletingMap = this.$store.getters[`${Model.Interface}/deletingCheckListIds`] ?? {};
			const forceHiddenItemIds = new Set(Object.values(deletingMap));
			const itemsById = new Map(checkListItems.map((item: CheckListModel) => [item.id, item]));
			const changed = checkListItems
				.map((item: CheckListModel) => {
					let currentItem = item;
					let isHiddenByCollapsedParent = false;
					let isForceHidden = false;
					const visitedItemIds = new Set();

					while (currentItem && !visitedItemIds.has(currentItem.id))
					{
						visitedItemIds.add(currentItem.id);
						isForceHidden = isForceHidden || forceHiddenItemIds.has(currentItem.id);

						if (currentItem.id !== item.id)
						{
							isHiddenByCollapsedParent = (
								isHiddenByCollapsedParent
								|| currentItem.localCollapsedState === true
							);
						}

						currentItem = itemsById.get(currentItem.parentId);
					}

					const isRoot = item.id === this.id;
					const hidden = (
						isForceHidden
						|| isHiddenByCollapsedParent
						|| (!isRoot && collapsed && this.checkListManager.isItemCompleted(item))
						|| (!isRoot && this.myFilterActive === true && !currentUserItemIds.has(item.id))
					);

					return item.hidden === hidden ? null : { ...item, hidden };
				})
				.filter((item: ?CheckListModel): boolean => item !== null);

			if (changed.length > 0)
			{
				void this.upsertCheckLists(changed);
			}
		},
		handleCompleteState(): void
		{
			if (this.totalCount > 0)
			{
				this.complete(this.totalCount === this.completedCount, /* persist */ false);
			}
			else if (this.completed)
			{
				this.complete(false, /* persist */ false);
			}
		},
		checkSticky(): void
		{
			if (!this.scrollContainer || !this.$refs.item)
			{
				return;
			}

			const stickyRect = this.$refs.item.getBoundingClientRect();
			const containerRect = this.scrollContainer.getBoundingClientRect();

			const isSticky = stickyRect.top <= (containerRect.top + stickyRect.height / 2);
			if (this.isSticky === isSticky)
			{
				return;
			}

			this.isSticky = isSticky;
			this.$emit('stickinessChange', { id: this.id, isSticky });
		},
		showMenu(): void
		{
			this.isMenuShown = true;
		},
		showCopyTarget(): void
		{
			this.isCopyTargetShown = true;
		},
		handleCopyTargetSelect(selection: CopyTargetSelection): void
		{
			this.isCopyTargetShown = false;
			this.$emit('copyTargetSelect', { checkListId: this.id, ...selection });
		},
		handleCopyTargetClose(): void
		{
			this.isCopyTargetShown = false;
		},
		toggleCollapse(): void
		{
			const localCollapsedState = !this.collapsed;

			if (this.isPreview && this.isEdit)
			{
				if (localCollapsedState === true)
				{
					void checkListService.collapse(this.taskId, this.id);
				}
				else
				{
					void checkListService.expand(this.taskId, this.id);
				}
			}

			// Recompute only on expand (after the store reflects localCollapsedState): collapsing hides
			// descendants via `v-if`, but expanding must clear the `hidden` flag they kept while collapsed.
			void this.$store
				.dispatch(`${Model.CheckList}/update`, {
					id: this.id,
					fields: { localCollapsedState },
				})
				.then(() => {
					if (!localCollapsedState)
					{
						void checkListService.recomputeVisibility(this.taskId);
					}
				});
		},
		collapse(): void
		{
			this.$store.dispatch(`${Model.CheckList}/update`, {
				id: this.id,
				fields: { localCollapsedState: true },
			});
		},
	},
	template: `
		<div
			ref="item"
			tabindex="-1"
			class="check-list-widget-parent-item print-no-before"
			:data-testid="isCopyDraftItem ? 'tasks-check-list-copy-draft-item' : 'tasks-check-list-parent-item'"
			:class="{
				'--complete': completed,
				'--collapsed': collapsed,
				'--preview': isPreview,
				'--editable': canModify,
			}"
			:data-id="id"
			:data-parent="id"
			@mouseover="isHovered = true"
			@mouseleave="isHovered = false"
			@keydown.tab="handlePanelEntryTab"
		>
			<div class="check-list-widget-parent-item-label-container">
				<div
					v-if="!readOnly"
					class="check-list-widget-item-drag"
					:class="{
						'check-list-drag-list': canDragItem,
					}"
				>
					<BIcon v-if="canDragItem" :name="Outline.DRAG_L"/>
				</div>
				<div class="check-list-widget-item-icon">
					<BIcon :name="itemIcon" aria-hidden="true"/>
				</div>
			</div>
			<div class="check-list-widget-parent-item-title-container">
				<CheckListFormattingLayer
					preserveShiftTab
					ref="growingTextArea"
					class="check-list-widget-parent-item-title"
					:data-check-list-id="'check-list-parent-item-title-' + id"
					:modelValue="item.title"
					:hasTitleOverride="editorTitle.trim() !== ''"
					:placeholder="loc('TASKS_V2_CHECK_LIST_LIST_PLACEHOLDER')"
					:readonly="textReadOnly"
					:fontColor="textColor"
					:linkColor
					:fontSize
					:lineHeight="20"
					:maxLines="6"
					:fontWeight="500"
					@click="handleTextClick"
					@linkClick="handleLinkClick"
					@update:modelValue="updateTitle"
					@input="handleInput"
					@focus="handleFocus"
					@emptyFocus="scrollToItem"
					@blur="handleBlur"
					@emptyBlur="handleEmptyBlur"
					@indent="handleIndent"
					@outdent="handleOutdent"
					@panelTab="handlePanelTab"
					@selectionChange="handleFormattingSelectionChange"
				/>
				<template v-if="hasAttachments">
					<div class="check-list-widget-item-attach --parent">
						<div v-if="hasUsers" class="check-list-widget-item-attach-users">
							<CheckListItemParticipants v-if="hasAccomplices" :item type="accomplices"/>
							<CheckListItemParticipants v-if="hasAuditors" :item type="auditors"/>
						</div>
						<div
							v-if="hasUsers"
							class="check-list-widget-item-attach-users-print"
							data-testid="tasks-check-list-item-participants-print"
						>
							<div v-if="hasAccomplices" class="check-list-widget-item-attach-users-print-group">{{ accomplicesLabel }}</div>
							<div v-if="hasAuditors" class="check-list-widget-item-attach-users-print-group">{{ auditorsLabel }}</div>
						</div>
					</div>
				</template>
				<div class="check-list-widget-parent-item-title-status">
					<div class="check-list-widget-parent-item-title-status-label">
						{{ checkListStatus }}
					</div>
					<ProgressBar
						:totalValue="totalCount"
						:completedValue="completedCount"
						:width="56"
						:height="5"
						color="var(--ui-color-accent-main-primary-alt)"
						bgColor="var(--ui-color-base-7)"
						:borderRadius="30"
						aria-hidden="true"
					/>
				</div>
			</div>
			<div class="check-list-widget-parent-item-action">
				<div class="check-list-widget-parent-item-main-action">
					<div
						ref="myFilter"
						class="check-list-widget-parent-item-main-action-filter"
						v-hint="myFilterTooltip"
					>
						<UserCheckbox
							v-if="!currentUserResponsible && numberMyItems > 0"
							:init-user="currentUser"
							:number="numberMyItems"
							data-testid="tasks-check-list-parent-item-my-filter"
							:aria-label="loc('TASKS_V2_CHECK_LIST_MY_FILTER_LABEL')"
							v-model:checked="item.myFilterActive"
						/>
					</div>
					<div class="check-list-widget-parent-item-main-action-actions print-ignore">
						<button
							ref="more"
							type="button"
							class="check-list-widget-parent-item-action-btn"
							aria-haspopup="menu"
							aria-expanded="false"
							data-testid="tasks-check-list-parent-item-menu-btn"
							:aria-label="loc('TASKS_V2_CHECK_LIST_ACTIONS_MENU_LABEL')"
							@click="showMenu"
						>
							<BIcon
								:name="Outline.MORE_L"
								:size="isPreview ? 20 : 24"
								color="var(--tasks-check-list-action-icon-color)"
								aria-hidden="true"
							/>
						</button>
						<button
							type="button"
							class="check-list-widget-parent-item-action-btn"
							:aria-expanded="collapsed ? 'false' : 'true'"
							:aria-label="collapsed
								? loc('TASKS_V2_CHECK_LIST_EXPAND_LABEL')
								: loc('TASKS_V2_CHECK_LIST_COLLAPSE_LABEL')"
							data-testid="tasks-check-list-parent-item-collapse-btn"
							@click="toggleCollapse()"
						>
							<BIcon
								:name="collapsed ? Outline.CHEVRON_DOWN_L : Outline.CHEVRON_TOP_L"
								:size="isPreview ? 20 : 24"
								color="var(--tasks-check-list-action-icon-color)"
								aria-hidden="true"
							/>
						</button>
						<button
							v-if="showCloseButton"
							type="button"
							class="check-list-widget-parent-item-action-btn --close"
							data-testid="task-check-list-close-btn"
							:aria-label="loc('TASKS_V2_CHECK_LIST_CLOSE_LABEL')"
							@click="$emit('close')"
						>
							<BIcon
								:name="Outline.CROSS_L"
								:size="isPreview ? 20 : 24"
								color="var(--tasks-check-list-action-icon-color)"
								data-testid="tasks-check-list-close-btn"
								aria-hidden="true"
							/>
						</button>
					</div>
				</div>
				<div
					v-if="isSticky && !isPreview && !showCloseButton"
					class="check-list-widget-parent-item-empty print-ignore"
				/>
			</div>
			<BMenu v-if="isMenuShown" :options="menuOptions" @close="isMenuShown = false"/>
			<CheckListCopyTarget
				v-if="isCopyTargetShown"
				:bindElement="$refs.more"
				:sourceEntityId="taskId"
				:sourceEntity="task"
				:checkListId="id"
				@select="handleCopyTargetSelect"
				@close="handleCopyTargetClose"
			/>
		</div>
	`,
};
