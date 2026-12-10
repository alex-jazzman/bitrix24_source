import { Event, Loc, Text, Type } from 'main.core';
import { EventEmitter, BaseEvent } from 'main.core.events';
import type { Popup } from 'main.popup';

import { computed } from 'ui.vue3';
import { mapActions, mapGetters } from 'ui.vue3.vuex';
import { Notifier } from 'ui.notification-manager';
import { DragOverMixin } from 'ui.uploader.tile-widget';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { TaskCard } from 'tasks.v2.application.task-card';
import { EventName, Model, CardType, GroupType, Analytics } from 'tasks.v2.const';
import { AddTaskButton } from 'tasks.v2.component.add-task-button';
import { Title as FieldTitle } from 'tasks.v2.component.fields.title';
import { Importance } from 'tasks.v2.component.fields.importance';
import { DescriptionInline } from 'tasks.v2.component.fields.description';
import { FieldList } from 'tasks.v2.component.elements.field-list';
import { DropZone } from 'tasks.v2.component.drop-zone';
import { Responsible, responsibleMeta } from 'tasks.v2.component.fields.responsible';
import { Deadline, deadlineMeta } from 'tasks.v2.component.fields.deadline';
import { CheckListChip, CheckList } from 'tasks.v2.component.fields.check-list';
import { FilesChip } from 'tasks.v2.component.fields.files';
import { GroupChip } from 'tasks.v2.component.fields.group';

import { idUtils } from 'tasks.v2.lib.id-utils';
import { analytics } from 'tasks.v2.lib.analytics';
import { interactionSignal } from 'tasks.v2.lib.interaction-signal';
import { fileService, EntityTypes } from 'tasks.v2.provider.service.file-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { checkListService } from 'tasks.v2.provider.service.check-list-service';
import { viewersService } from 'tasks.v2.provider.service.viewers-service';
import type { TaskModel } from 'tasks.v2.model.tasks';
import type { GroupModel } from 'tasks.v2.model.groups';
import type { CheckListModel } from 'tasks.v2.model.check-list';
import type { AppField, AppChip } from 'tasks.v2.application.task-card';

import { FullCardButton } from './full-card-button/full-card-button';
import './app.css';

// @vue/component
export const App = {
	name: 'TaskCompactCard',
	components: {
		BIcon,
		FieldTitle,
		DescriptionInline,
		Importance,
		FieldList,
		UiButton,
		AddTaskButton,
		CheckList,
		FullCardButton,
		DropZone,
	},
	mixins: [DragOverMixin],
	provide(): Object
	{
		return {
			settings: Core.getParams(),
			analytics: this.analytics,
			focusVisible: this.focusVisible,
			cardType: CardType.Compact,
			checkListItemId: this.checkListItemId,
			/** @type { TaskModel } */
			task: computed((): TaskModel => taskService.getStoreTask(this.taskId)),
			/** @type { number | string } */
			taskId: computed((): number | string => this.taskId),
			/** @type { boolean } */
			isEdit: computed((): boolean => false),
			/** @type { boolean } */
			isTemplate: computed((): boolean => idUtils.isTemplate(this.taskId)),
		};
	},
	props: {
		id: {
			type: [Number, String],
			required: true,
		},
		initialTask: {
			/**
			 * @type TaskModel
			 */
			type: Object,
			required: true,
		},
		checkListItemId: {
			type: Number,
			default: 0,
		},
		analytics: {
			type: Object,
			default: () => ({}),
		},
		focusVisible: {
			type: Boolean,
			default: true,
		},
	},
	setup(): Object
	{
		return {
			ButtonSize,
			AirButtonStyle,
			Outline,
			EntityTypes,
		};
	},
	data(): Object
	{
		return {
			taskId: this.id,
			openingFullCard: false,
			isCheckListPopupShown: false,
			checkListId: 0,
			creationError: false,
			popupCount: 0,
		};
	},
	computed: {
		...mapGetters({
			titleFieldOffsetHeight: `${Model.Interface}/titleFieldOffsetHeight`,
			currentUserId: `${Model.Interface}/currentUserId`,
			deadlineUserOption: `${Model.Interface}/deadlineUserOption`,
			defaultDeadlineTs: `${Model.Interface}/defaultDeadlineTs`,
			stateFlags: `${Model.Interface}/stateFlags`,
			templateStateFlags: `${Model.Interface}/templateStateFlags`,
		}),
		task(): TaskModel
		{
			return taskService.getStoreTask(this.taskId);
		},
		isTemplate(): boolean
		{
			return idUtils.isTemplate(this.taskId);
		},
		group(): GroupModel
		{
			return this.$store.getters[`${Model.Groups}/getById`](this.task.groupId);
		},
		checklist(): CheckListModel[]
		{
			if (!this.task.checklist)
			{
				return [];
			}

			return this.$store.getters[`${Model.CheckList}/getByIds`](this.task.checklist);
		},
		fields(): AppField[]
		{
			return [
				{
					title: responsibleMeta.getTitle(false),
					component: Responsible,
					props: {
						taskId: this.taskId,
						isSingle: true,
						isTemplate: this.isTemplate,
					},
				},
				{
					title: deadlineMeta.title,
					component: Deadline,
					props: {
						taskId: this.taskId,
						isTemplate: this.isTemplate,
						isAutonomous: true,
						isHovered: false,
					},
				},
				Core.getParams().features.disk && {
					chip: {
						component: FilesChip,
						props: {
							taskId: this.taskId,
						},
					},
				},
				{
					chip: {
						component: CheckListChip,
						props: {
							isAnySheetShown: this.isCheckListPopupShown,
						},
						events: {
							showCheckList: this.showCheckListPopup,
						},
					},
				},
				Core.getParams().features.isProjectsEnabled && {
					chip: {
						component: GroupChip,
					},
				},
			].filter((field) => field);
		},
		primaryFields(): AppField[]
		{
			return this.getFields(new WeakMap([
				[Responsible, true],
				[Deadline, true],
			]));
		},
		chips(): AppChip[]
		{
			return this.fields.filter(({ chip }) => chip).map(({ chip }) => chip);
		},
		isDiskModuleInstalled(): boolean
		{
			return Core.getParams().features.disk;
		},
	},
	created(): void
	{
		const flags = this.isTemplate ? this.templateStateFlags : this.stateFlags;
		this.insert({
			...this.initialTask,
			id: this.taskId,
			creator: {
				id: this.currentUserId,
				isDeleted: false,
			},
			responsibleIds: [this.currentUserId],
			deadlineTs: this.initialTask.deadlineTs ?? this.defaultDeadlineTs,
			// a deadline coming from outside is the user's own, the auto default is not
			deadlineManuallySet: !Type.isNil(this.initialTask.deadlineTs),
			needsControl: flags.needsControl ?? null,
			matchesWorkTime: flags.matchesWorkTime ?? null,
			allowsTimeTracking: flags.allowsTimeTracking ?? null,
			requireResult: Core.getParams().restrictions.requiredResult.available && (flags.defaultRequireResult ?? false),
			allowsChangeDeadline: this.deadlineUserOption.canChangeDeadline,
			requireDeadlineChangeReason: this.deadlineUserOption.requireDeadlineChangeReason,
			maxDeadlineChangeDate: this.deadlineUserOption.maxDeadlineChangeDate,
			maxDeadlineChanges: this.deadlineUserOption.maxDeadlineChanges,
		});

		void fileService.get(this.taskId).list(this.task.fileIds);

		analytics.sendClickCreate(this.analytics, {
			collabId: this.group?.type === GroupType.Collab ? this.group.id : null,
			cardType: CardType.Compact,
			viewersCount: this.initialTask?.auditorsIds?.length ?? 0,
			coexecutorsCount: this.initialTask?.accomplicesIds?.length ?? 0,
		});
	},
	mounted(): void
	{
		this.resizeObserver = new ResizeObserver(async (entries) => {
			const title = entries.find(({ target }) => target === this.$refs.title);
			if (title)
			{
				await this.updateTitleFieldOffsetHeight(title.contentRect.height);
			}
		});

		this.resizeObserver.observe(this.$refs.title);
		this.subscribeEvents();

		interactionSignal.start(this.taskId);
	},
	beforeUnmount(): void
	{
		this.resizeObserver?.disconnect();
		this.unsubscribeEvents();
	},
	unmounted(): void
	{
		if (this.openingFullCard === false)
		{
			this.destroy();
		}
	},
	methods: {
		...mapActions(Model.Tasks, [
			'insert',
			'delete',
		]),
		...mapActions(Model.Interface, [
			'updateTitleFieldOffsetHeight',
		]),
		getFields(map: WeakMap): boolean
		{
			return this.fields.filter(({ component }) => map.get(component));
		},
		close(): void
		{
			EventEmitter.emit(`${EventName.CloseCard}:${this.id}`);
		},
		async addTask(): void
		{
			const checklists = this.checklist;

			const [id, error] = await taskService.add({
				task: this.task,
				view: true,
				// SC-003 (AC-013): the server marker keeps its narrow meaning - the user
				// picked a non-empty deadline; the draft flag also covers a manual clear.
				deadlineManuallySet: this.task.deadlineManuallySet === true && this.task.deadlineTs > 0,
			});

			if (!id)
			{
				this.creationError = true;

				Notifier.notifyViaBrowserProvider({
					id: 'task-notify-add-error',
					text: error.message,
				});

				this.sendAddTaskAnalytics(false, checklists);

				return;
			}

			this.taskId = id;

			this.showTaskAddedNotification();

			this.sendAddTaskAnalytics(true, checklists);

			analytics.sendDescription(this.analytics, {
				hasDescription: Type.isStringFilled(this.task?.description),
				hasScroll: this.$refs?.description?.hasScroll(),
				cardType: CardType.Compact,
			});

			fileService.replace(this.id, id);

			EventEmitter.emit(EventName.LegacyTasksTaskEvent, new BaseEvent({
				data: id,
				compatData: [
					'ADD',
					{
						task: { ID: id },
						taskUgly: { id },
						options: {},
					},
				],
			}));

			if (!this.isTemplate)
			{
				viewersService.count(this.taskId);
			}

			this.close();
		},
		async createFromCheckListItem(): Promise<void>
		{
			const [id, error] = await checkListService.createTaskFromItem(
				this.checkListItemId,
				this.task,
			);

			if (!id)
			{
				this.creationError = true;

				Notifier.notifyViaBrowserProvider({
					id: 'task-notify-add-error',
					text: error?.message,
				});

				return;
			}

			this.taskId = id;

			// The task and the link are the server's already, so nothing below may keep the form open: a form left
			// open on a created task offers a repeat, and the repeat is refused as an item already linked.
			try
			{
				this.showTaskAddedNotification();

				fileService.replace(this.id, id);

				EventEmitter.emit(EventName.LegacyTasksTaskEvent, new BaseEvent({
					data: id,
					compatData: [
						'ADD',
						{
							task: { ID: id },
							taskUgly: { id },
							options: {},
						},
					],
				}));

				viewersService.count(this.taskId);

				// Last of the steps: the funnel is the one thing the form itself does not need.
				analytics.sendLinkTaskCreate(this.analytics, { taskId: id, itemId: this.checkListItemId });
			}
			catch (error)
			{
				console.error('TaskCompactCard: the created task is applied only in part', error);
			}

			this.close();
		},
		sendAddTaskAnalytics(isSuccess: boolean, checklists: CheckListModel[]): void
		{
			const collabId = this.group?.type === GroupType.Collab ? this.group.id : null;
			const viewersCount = this.task.auditorsIds.length;
			const coexecutorsCount = this.task.accomplicesIds.length;

			if (this.task.templateId)
			{
				analytics.sendAddTask(this.analytics, {
					isSuccess,
					collabId,
					viewersCount,
					coexecutorsCount,
					event: Analytics.Event.PatternTaskCreate,
					cardType: CardType.Compact,
					taskId: this.taskId,
					task: this.task,
				});
			}
			else if (this.task.parentId)
			{
				analytics.sendAddTask(this.analytics, {
					isSuccess,
					collabId,
					viewersCount,
					coexecutorsCount,
					event: Analytics.Event.SubTaskAdd,
					cardType: CardType.Compact,
					taskId: this.taskId,
					task: this.task,
				});
			}
			else if (checklists.length > 0)
			{
				const checklistCount = checklists.filter(({ parentId }) => parentId === 0).length;
				const checklistItemsCount = checklists.filter(({ parentId }) => parentId !== 0).length;
				analytics.sendAddTaskWithCheckList(this.analytics, {
					isSuccess,
					collabId,
					viewersCount: this.task.auditorsIds.length,
					checklistCount,
					checklistItemsCount,
					cardType: CardType.Compact,
					taskId: this.taskId,
					task: this.task,
				});
			}
			else
			{
				analytics.sendAddTask(this.analytics, {
					isSuccess,
					collabId,
					viewersCount,
					coexecutorsCount,
					event: Analytics.Event.TaskCreate,
					cardType: CardType.Compact,
					taskId: this.taskId,
					task: this.task,
				});
			}
		},
		showTaskAddedNotification(): void
		{
			const url = TaskCard.getUrl(this.taskId);

			BX.UI.Notification.Center.notify({
				id: Text.getRandom(),
				content: Loc.getMessage('TASKS_V2_TCC_NOTIFY_TASK_CREATED'),
				actions: [
					{
						title: Loc.getMessage('TASKS_V2_TCC_NOTIFY_TASK_DO_VIEW'),
						events: {
							click: (event, balloon) => {
								balloon.close();
								BX.SidePanel.Instance.open(url);
							},
						},
					},
				],
			});
		},
		handleShowingPopup(event: BaseEvent): void
		{
			EventEmitter.emit(`${EventName.ShowOverlay}:${this.taskId}`);
			EventEmitter.emit(`${EventName.AdjustPosition}:${this.taskId}`);
			this.externalPopup = event.popupInstance;
			this.adjustCardPopup(true);
		},
		handleHidingPopup(): void
		{
			EventEmitter.emit(`${EventName.HideOverlay}:${this.taskId}`);
			EventEmitter.emit(`${EventName.AdjustPosition}:${this.taskId}`);
			this.externalPopup = null;
		},
		handleResizingPopup(): void
		{
			this.adjustCardPopup();
		},
		adjustCardPopup(animate: boolean = false): void
		{
			if (!this.externalPopup)
			{
				EventEmitter.emit(`${EventName.AdjustPosition}:${this.taskId}`);

				return;
			}

			EventEmitter.emit(`${EventName.AdjustPosition}:${this.taskId}`, {
				titleFieldHeight: this.titleFieldOffsetHeight,
				innerPopup: this.externalPopup,
				animate,
			});
		},
		showCheckListPopup(checkListId: number | string = 0): void
		{
			this.checkListId = checkListId;
			this.isCheckListPopupShown = true;
		},
		closeCheckListPopup(): void
		{
			this.isCheckListPopupShown = false;
			this.checkListId = 0;
		},
		subscribeEvents(): void
		{
			EventEmitter.subscribe('BX.Main.Popup:onShow', this.handlePopupShow);
			Event.bind(document, 'keydown', this.handleKeyDown, { capture: true });
		},
		unsubscribeEvents(): void
		{
			EventEmitter.unsubscribe('BX.Main.Popup:onShow', this.handlePopupShow);
			Event.unbind(document, 'keydown', this.handleKeyDown, { capture: true });
		},
		handlePopupShow(event): void
		{
			const popup: Popup = event.getCompatData()[0];

			const onClose = (): void => {
				popup.unsubscribe('onClose', onClose);
				popup.unsubscribe('onDestroy', onClose);

				this.popupCount--;
			};

			popup.subscribe('onClose', onClose);
			popup.subscribe('onDestroy', onClose);

			this.popupCount++;
		},
		handleKeyDown(event: KeyboardEvent): void
		{
			if (this.popupCount > 0)
			{
				return;
			}

			if (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
			{
				void this.$refs.addTaskButton.handleClick();
			}
		},
		destroy(): void
		{
			this.delete(this.id);
			fileService.delete(this.id);
		},
	},
	template: `
		<div v-drop class="tasks-compact-card-container" ref="main">
			<div v-if="task" class="tasks-compact-card" :data-task-id="taskId" data-task-compact>
				<div class="tasks-compact-card-fields">
					<div
						class="tasks-compact-card-fields-title"
						:class="{'--no-gap': task.description.length > 0}"
						ref="title"
					>
						<FieldTitle :disabled="isCheckListPopupShown"/>
						<Importance/>
					</div>
					<DescriptionInline ref="description"/>
					<div class="tasks-compact-card-fields-list">
						<FieldList :fields="primaryFields"/>
					</div>
					<CheckList
						v-if="isCheckListPopupShown"
						isAutonomous
						:checkListId
						@show="handleShowingPopup"
						@close="handleHidingPopup(); closeCheckListPopup();"
						@resize="handleResizingPopup"
					/>
				</div>
				<div class="tasks-compact-card-footer">
					<div class="tasks-compact-card-chips">
						<template v-for="(chip, key) of chips" :key>
							<component
								:is="chip.component"
								v-bind="{ isAutonomous: true, ...chip.props }"
								v-on="chip.events ?? {}"
							/>
						</template>
					</div>
					<div class="tasks-compact-card-buttons">
						<div class="tasks-compact-card-main-buttons">
							<AddTaskButton
								ref="addTaskButton"
								:size="ButtonSize.LARGE"
								v-model:hasError="creationError"
								@addTask="addTask"
								@fromCheckListItem="createFromCheckListItem"
							/>
							<UiButton
								:text="loc('TASKS_V2_TCC_CANCEL_BTN')"
								:size="ButtonSize.LARGE"
								:style="AirButtonStyle.PLAIN"
								:dataset="{
									taskButtonId: 'cancel',
								}"
								@click="close"
							/>
						</div>
						<FullCardButton v-model:isOpening="openingFullCard"/>
					</div>
				</div>
				<button
					type="button"
					class="tasks-compact-card-fields-close"
					:aria-label="loc('TASKS_V2_TCC_CLOSE_BTN')"
					data-task-button-id="close"
					@click="close"
				>
					<BIcon :name="Outline.CROSS_L" aria-hidden="true"/>
				</button>
			</div>
			<DropZone
				v-if="isDiskModuleInstalled && !isCheckListPopupShown"
				:container="$refs.main || {}"
				:entityId="taskId"
				:entityType="EntityTypes.Task"
				:bottom="18"
			/>
		</div>
	`,
};
