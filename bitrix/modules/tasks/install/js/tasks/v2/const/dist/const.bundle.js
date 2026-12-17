/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports) {
	'use strict';

	const AhaMoment = Object.freeze({
		AuditorsInCard: 'auditors_in_card'
	});

	const Tool = Object.freeze({
		Tasks: 'tasks'
	});
	const Category = Object.freeze({
		TaskOperations: 'task_operations',
		TimeTracking: 'time_tracking'
	});
	const Event = Object.freeze({
		DeadlineSet: 'deadline_set',
		AssigneeChange: 'assignee_change',
		TaskComplete: 'task_complete',
		TaskView: 'task_view',
		TaskCreate: 'task_create',
		TaskDelete: 'task_delete',
		AddChecklist: 'add_checklist',
		TaskCreateWithChecklist: 'task_create_with_checklist',
		AttachFile: 'attach_file',
		AddProject: 'add_project',
		DescriptionTask: 'description_task',
		FillTaskFormView: 'full_task_form_view',
		ClickCreate: 'click_create',
		RoleClick: 'role_click',
		RoleClickType: 'role_click_type',
		PatternTaskCreate: 'pattern_task_create',
		SubTaskAdd: 'subtask_add',
		AddCoexecutor: 'add_coexecutor',
		AddViewer: 'add_viewer',
		StatusSummaryAdd: 'status_summary_add',
		TimeEntryCreate: 'time_entry_create',
		DescriptionEdit: 'description_edit',
		DescriptionExpand: 'description_expand',
		LinkTaskClick: 'link_task_click',
		LinkRemove: 'link_remove',
		CloseSuggestBanner: 'close_suggest_banner',
		ClickSuggestBanner: 'click_suggest_banner',
		SaveAsTemplate: 'save_as_template',
		AddToFavourite: 'add_to_favourite',
		OpenSection: 'open_section',
		WindowTaskForm: 'window_task_form',
		SoundState: 'sound_state',
		CopyLink: 'copy_link',
		CopyClickCreate: 'copy_click_create',
		OpenMarket: 'open_market',
		StopViewing: 'stop_viewing',
		CheckListAdd: 'checklist_add',
		CheckListAutoNumbering: 'checklist_auto_numbering',
		AttachFileAnalytics: 'attach_file_analytics',
		FlowLink: 'flow_link',
		TagAdd: 'tag_add',
		ReminderAdd: 'reminder_add',
		CrmLink: 'crm_link',
		ParentLinked: 'parent_linked',
		SubTaskLinked: 'subtask_linked',
		RelatedLink: 'related_link',
		GanttAdd: 'gantt_add',
		TimelinePlanning: 'timeline_planning',
		TimeTrackingEnable: 'time_tracking_enable',
		RecurringSet: 'recurring_set'
	});
	const Type = Object.freeze({
		TaskMini: 'task_mini',
		Task: 'task',
		Auto: 'auto',
		Manual: 'manual',
		Notification: 'notification',
		ChatTask: 'chat_task'
	});
	const Section = Object.freeze({
		Tasks: 'tasks',
		Templates: 'templates'
	});
	const TaskState = Object.freeze({
		New: 'new',
		Existing: 'existing'
	});
	const SubSection = Object.freeze({
		FullTaskForm: 'full_task_form',
		TaskCard: 'task_card',
		ChatTaskCard: 'chat_task_card',
		Chat: 'chat',
		TemplatesCard: 'templates_card',
		MyFiles: 'my_files',
		Bitrix24Files: 'bitrix24_files',
		List: 'list',
		Deadline: 'deadline',
		Automation: 'automation'
	});
	const Element = Object.freeze({
		FullFormButton: 'full_form_button',
		ProjectButton: 'project_button',
		Calendar: 'calendar',
		DeadlinePreset: 'deadline_preset',
		DescriptionEditButton: 'description_edit_button',
		DescriptionExpandButton: 'description_expand_button',
		DescriptionExpandClick: 'description_expand_click',
		ChangeButton: 'change_button',
		UploadButton: 'upload_button',
		CheckListButton: 'checklist_button',
		RoleButton: 'role_button',
		RoleAllButton: 'role_all_button',
		RoleHelpButton: 'role_help_button',
		RoleDoingButton: 'role_doing_button',
		RoleAssignedButton: 'role_assigned_button',
		RoleWatchingButton: 'role_watching_button',
		CreateButton: 'create_button',
		ContextMenu: 'context_menu',
		ContextMenuSubtask: 'context_menu_subtask',
		ContextMenuTemplateTask: 'context_menu_template_task',
		CompleteButton: 'complete_button',
		DeadlineField: 'deadline_field',
		CoexecutorButton: 'coexecutor_button',
		ViewerButton: 'viewer_button',
		AddResult: 'add_result',
		ChatContextMenu: 'chat_context_menu',
		CheckListItemPanel: 'checklist_item_panel',
		CheckListItemChip: 'checklist_item_chip',
		TaskLink: 'task_link',
		Deadline: 'deadline',
		Executor: 'executor',
		Refresh: 'refresh',
		CheckListAddButton: 'checklist_add_button',
		AttachButton: 'attach_button',
		FlowLinkButton: 'flow_link_button',
		TagAddButton: 'tag_add_button',
		ReminderAddButton: 'reminder_add_button',
		CrmLinkButton: 'crm_link_button',
		ParentLinkButton: 'parent_link_button',
		SubTaskLinkButton: 'subtask_link_button',
		RelatedLinkButton: 'related_link_button',
		GanttAddedButton: 'gantt_added_button',
		TimelinePlanningButton: 'timeline_planning_button',
		TimeTrackingEnableButton: 'time_tracking_enable_button',
		RecurringSetButton: 'recurring_set_button'
	});
	const Status = Object.freeze({
		Success: 'success',
		Error: 'error',
		Attempt: 'attempt',
		Cancel: 'cancel'
	});
	const Params = Object.freeze({
		CollabId: collabId => `collabId_${collabId}`,
		ViewersCount: count => `viewersCount_${count}`,
		CoexecutorsCount: count => `coexecutorsCount_${count}`,
		ChecklistCount: (count, itemsCount) => `checklistCount_${count}-${itemsCount}`,
		ChecklistPointsCount: count => `checklistpointsCount_${count}`,
		HasDescription: has => `description_${has ? 'true' : 'false'}`,
		HasScroll: has => `scroll_${has ? 'true' : 'false'}`,
		FileSize: size => `size_${size}`,
		FilesCount: count => `filesCount_${count}`,
		FileExtension: extension => `ext_${extension}`,
		IsDemo: isDemo => `isDemo_${isDemo ? 'Y' : 'N'}`,
		FilterEnabled: enabled => `filter_${enabled ? 'on' : 'off'}`,
		TaskId: taskId => `taskId_${taskId}`,
		ProjectId: projectId => `projectId_${projectId}`
	});
	const Analytics = Object.freeze({
		Tool,
		Category,
		Event,
		Type,
		Section,
		SubSection,
		Element,
		Status,
		Params,
		TaskState
	});

	const CardType = Object.freeze({
		Compact: 'task_mini',
		Full: 'task'
	});

	const ChatActionParam = Object.freeze({
		ChatAction: 'chatAction',
		EntityId: 'entityId',
		ChildrenIds: 'childrenIds'
	});

	const ChatAction = Object.freeze({
		AddObserver: 'addObserver',
		ChangeDeadline: 'changeDeadline',
		CompleteTask: 'completeTask',
		OpenResult: 'openResult',
		ShowCheckList: 'showCheckList',
		ShowCheckListItems: 'showCheckListItems',
		HighlightCheckListItem: 'highlightCheckListItem',
		OpenGroup: 'openGroup',
		OpenTimeTracking: 'openTimeTracking'
	});

	const DurationUnit = Object.freeze({
		Minutes: 'minutes',
		Hours: 'hours',
		Days: 'days',
		Weeks: 'weeks',
		Months: 'months'
	});

	const EntitySelectorEntity = Object.freeze({
		Epic: 'epic-selector',
		Flow: 'flow',
		Project: 'project',
		Group: 'group',
		Tag: 'task-tag',
		TemplateTag: 'template-tag',
		User: 'user',
		Department: 'department',
		StructureNode: 'structure-node',
		Deal: 'deal',
		Contact: 'contact',
		Company: 'company',
		Lead: 'lead',
		SmartInvoice: 'smart_invoice',
		DynamicMultiple: 'dynamic_multiple',
		ReminderRecipient: 'reminder-recipient',
		Task: 'task-with-id',
		TemplateCommon: 'task-template',
		Template: 'task-template-with-id',
		MetaUser: 'meta-user',
		AllUser: 'all-users'
	});

	const EntityType = Object.freeze({
		Task: 'task',
		Template: 'template'
	});

	const EventName = Object.freeze({
		CloseCard: 'tasks:card:close',
		CloseFullCard: 'tasks:full-card:close',
		FullCardHasChanges: 'tasks:full-card:hasChanges',
		TryCloseFullCard: 'tasks:full-card:tryClose',
		OpenFullCard: 'tasks:card:openFullCard',
		OpenCompactCard: 'tasks:card:openCompactCard',
		CardClosed: 'tasks:card:closed',
		FullCardInit: 'tasks:full-card:init',
		// The card finished loading without task data: it is deleted or unreachable, and the card shows a placeholder.
		FullCardInitFailed: 'tasks:full-card:initFailed',
		FullCardClosed: 'tasks:full-card:closed',
		TaskAdded: 'tasks:card:taskAdded',
		TaskBeforeUpdate: 'tasks:card:taskBeforeUpdate',
		TaskAfterUpdate: 'tasks:card:taskAfterUpdate',
		TaskPullUpdated: 'tasks:card:taskPullUpdated',
		TaskDeleted: 'tasks:card:taskDeleted',
		TaskAccessRevoked: 'tasks:card:taskAccessRevoked',
		TemplateAdded: 'tasks:templateAdded',
		TemplateBeforeUpdate: 'tasks:templateBeforeUpdate',
		TemplateDeleted: 'tasks:templateDeleted',
		ReplicateTemplateAdded: 'tasks:replicateTemplateAdded',
		ReplicationTaskUpdated: 'tasks:replication:taskUpdated',
		TagDeleted: 'tasks:card:tagDeleted',
		UserMenuExternalItems: 'tasks:card:userMenuExternalItems',
		OpenSliderCard: 'tasks:card:openSliderCard',
		OpenGrid: 'tasks:card:openGrid',
		ShowOverlay: 'tasks:card:showOverlay',
		HideOverlay: 'tasks:card:hideOverlay',
		AdjustPosition: 'tasks:card:adjustPosition',
		// Payload: { text, anchor? }. Without anchor (the AI path) the receiver creates a new checklist.
		AddCheckListFromText: 'tasks:card:check-list:addFromText',
		// Fires when the action finished; not emitted when the picker is cancelled without a choice.
		CheckListAddFromTextResolved: 'tasks:card:check-list:addFromTextResolved',
		// Fires after a check list created from text is stored, so the sheet stops counting it as new.
		CheckListAddFromTextSaved: 'tasks:card:check-list:addFromTextSaved',
		CloseCheckList: 'tasks:card:check-list:close',
		CheckListCopyFailed: 'tasks:card:check-list:copyFailed',
		OpenDeadlinePicker: 'tasks:deadline:openPicker',
		OpenResultFromChat: 'task:card:open-result-from-chat',
		RequiredResultsMissing: 'task:card:required-results-missing',
		ResultAdded: 'task:card:result-added',
		ResultSuccessfulAdded: 'task:card:result-successful-added',
		ResultSuccessfulDeleted: 'task:card:result-successful-deleted',
		ResultUpdated: 'task:card:result-updated',
		ResultFromMessageAdded: 'task:card:result-from-message-added',
		OpenPrefilledResultForm: 'task:card:open-prefilled-result-form',
		TimeTrackingChange: 'task:card:timeTackingChange',
		LegacyTasksTaskEvent: 'tasksTaskEvent',
		DescriptionConflictDetected: 'tasks:description:conflictDetected',
		HighlightCheckListItem: 'tasks:card:check-list-item:highlight',
		ShowCheckList: 'tasks:card:check-list:show',
		ShowCheckListItems: 'tasks:card:check-list-items:show',
		RevealCheckListItems: 'tasks:card:check-list-items:reveal',
		OpenHistory: 'tasks:full-card:openHistory',
		OpenTemplateHistory: 'tasks:template:openHistory',
		UpdateReplicateParams: 'tasks:template:update-replicate-params',
		ChatActionBeforeExecute: 'tasks:chat-action:before-execute',
		NotifyTaskTemplateUpdated: 'tasks:full-card:task-template-updated',
		NotifyTemplateCreated: 'tasks:full-card:template-created',
		ToggleReplicate: 'tasks:template:toggle-replicate',
		OpenTimeTrackingPopup: 'task:card:open-time-tracking-popup',
		CloseAllBottomSheets: 'tasks:card:close-all-bottom-sheets',
		TaskLostAccess: 'tasks:card:taskLostAccess'
	});

	/**
	 * Names of the pull commands the card listens to. The value belongs to the push contract of the server, the client
	 * only spells it out in one place.
	 */
	const PullCommand = Object.freeze({
		CheckListLinkUpdated: 'checklist_link_update'
	});

	/**
	 * Normalizes the AddCheckListFromText payload to { text, anchor } (a string becomes { text, anchor: null }).
	 * Uses native typeof: const is a leaf module with no BX dependency.
	 */
	function normalizeAddCheckListFromTextPayload(data) {
		if (typeof data === 'string') {
			return {
				text: data,
				anchor: null
			};
		}
		return {
			text: data?.text ?? '',
			anchor: data?.anchor ?? null
		};
	}

	const GroupType = Object.freeze({
		Group: 'group',
		Project: 'project',
		Scrum: 'scrum',
		Collab: 'collab'
	});

	const Limit = Object.freeze({
		RelationList: 10,
		Results: 3
	});

	const Model = Object.freeze({
		Absences: 'absences',
		CheckList: 'check-list',
		CrmItems: 'crm-items',
		Epics: 'epics',
		Flows: 'flows',
		GanttLinks: 'gantt-links',
		Groups: 'groups',
		Interface: 'interface',
		Placements: 'placements',
		Results: 'results',
		Stages: 'stages',
		Tasks: 'tasks',
		Users: 'users',
		Reminders: 'reminders',
		ElapsedTimes: 'elapsed-times'
	});

	const Module = Object.freeze({
		Tasks: 'tasks'
	});

	const Option = Object.freeze({
		// AhaMoments
		AhaResponsibleMany: 'aha_responsible_many',
		AhaTaskSettingsMessagePopup: 'aha_task_settings_message',
		AhaAuditorsInCompactFormPopup: 'aha_auditors_compact_form',
		AhaRequiredResultCreatorPopup: 'aha_required_result_creator',
		AhaRequiredResultResponsiblePopup: 'aha_required_result_responsible',
		AhaResultFromMessagePopup: 'aha_result_from_message',
		AhaStartTimeTracking: 'aha_start_time_tracking',
		AhaTaskChatPopup: 'aha_task_chat',
		AhaTaskImportantMessagesPopup: 'aha_task_important_messages',
		AhaTasksAiPromo: 'aha_tasks_ai_promo',
		AhaRecurringRemindersWeb: 'aha_recurring_reminders_web',
		AhaRegularTaskTypes: 'aha_regular_task_types',
		AhaCheckListItemTaskPopup: 'aha_checklist_item_task',
		AhaFilesView: 'aha_files_view',
		// UserOptions
		FilesViewMode: 'files_view_mode'
	});

	const PlacementType = Object.freeze({
		taskViewTab: 'TASK_VIEW_TAB',
		taskViewSidebar: 'TASK_VIEW_SIDEBAR',
		taskViewTopPanel: 'TASK_VIEW_TOP_PANEL',
		taskUserListToolbar: 'TASK_USER_LIST_TOOLBAR',
		taskGroupListToolbar: 'TASK_GROUP_LIST_TOOLBAR',
		taskListContextMenu: 'TASK_LIST_CONTEXT_MENU',
		taskRobotDesignerToolbar: 'TASK_ROBOT_DESIGNER_TOOLBAR',
		taskViewSlider: 'TASK_VIEW_SLIDER',
		taskViewDrawer: 'TASK_VIEW_DRAWER'
	});

	// Mirrors the backend enum Bitrix\Tasks\V2\Internal\Service\Ranking\RelationKind:
	// the discriminator the relation selectors send so the server knows which kind of
	// link is being created and which task the ranking journal must credit.
	const RelationKind = Object.freeze({
		Parent: 'parent',
		Related: 'related',
		Subtask: 'subtask',
		Gantt: 'gantt'
	});

	const RemindTo = Object.freeze({
		Myself: 'myself',
		Creator: 'creator',
		Responsible: 'responsible',
		Accomplice: 'accomplice'
	});
	const RemindBy = Object.freeze({
		Deadline: 'deadline',
		Date: 'date'
	});
	const RemindVia = Object.freeze({
		Notification: 'notification',
		Email: 'email'
	});

	const RegularityType = Object.freeze({
		Schedule: 0,
		Deadline: 1,
		AfterCompletion: 2
	});
	const OffsetDayType = Object.freeze({
		Calendar: 'calendar',
		Workday: 'workday'
	});
	const ReplicationPeriod = Object.freeze({
		Daily: 'daily',
		Weekly: 'weekly',
		Monthly: 'monthly',
		Yearly: 'yearly'
	});
	const ReplicationDayType = Object.freeze({
		DayOfMonth: 1,
		DayOfWeek: 2
	});
	const ReplicationWeekDayNum = Object.freeze({
		First: 0,
		Second: 1,
		Third: 2,
		Fourth: 3,
		Last: 4
	});
	const ReplicationRepeatTill = Object.freeze({
		Endless: 'endless',
		Times: 'times',
		Date: 'date'
	});
	const ReplicationMonthlyType = Object.freeze({
		Absolute: 1,
		Relative: 2
	});
	const ReplicationYearlyType = Object.freeze({
		Absolute: 1,
		Relative: 2
	});
	const ReplicationWeekDayIndex = Object.freeze({
		Monday: 0,
		Tuesday: 1,
		Wednesday: 2,
		Thursday: 3,
		Friday: 4,
		Saturday: 5,
		Sunday: 6
	});
	const ReplicationYearlyWeekDayIndex = Object.freeze({
		Monday: 1,
		Tuesday: 2,
		Wednesday: 3,
		Thursday: 4,
		Friday: 5,
		Saturday: 6,
		Sunday: 7
	});

	// Section of the replication sheet an opener can point at (scrolled to and highlighted).
	// Cadence is the rhythm card, whose title depends on the regularity type.
	const ReplicationSheetSection = Object.freeze({
		Cadence: 'cadence',
		Common: 'common'
	});

	const TaskStatus = Object.freeze({
		Pending: 'pending',
		InProgress: 'in_progress',
		Completed: 'completed',
		SupposedlyCompleted: 'supposedly_completed',
		Deferred: 'deferred',
		Declined: 'declined'
	});

	const TaskField = Object.freeze({
		Accomplices: 'accomplicesIds',
		Auditors: 'auditorsIds',
		CheckList: 'checklist',
		CreatedDate: 'createdTs',
		Creator: 'creatorId',
		Crm: 'crmItemIds',
		DatePlan: 'datePlan',
		TimeTracking: 'allowsTimeTracking',
		Deadline: 'deadlineTs',
		Email: 'email',
		Files: 'fileIds',
		Flow: 'flowId',
		Gantt: 'gantt',
		Group: 'groupId',
		Parent: 'parentId',
		Placements: 'placements',
		RelatedTasks: 'relatedTasks',
		Reminders: 'reminders',
		Responsible: 'responsibleIds',
		Replication: 'replication',
		Results: 'results',
		Status: 'status',
		SubTasks: 'subTasks',
		Tags: 'tags',
		Title: 'title',
		UserFields: 'userFields'
	});

	const TemplateType = Object.freeze({
		NewUsers: 'new_users',
		Usual: 'usual'
	});

	const ResultStatus = Object.freeze({
		Open: 'open',
		Closed: 'closed'
	});

	const PermissionType = Object.freeze({
		Read: 41,
		Full: 42
	});

	const Endpoint = Object.freeze({
		CheckListCollapse: 'CheckList.collapse',
		CheckListComplete: 'CheckList.complete',
		CheckListCopy: 'Copy.CheckList.copy',
		CheckListExpand: 'CheckList.expand',
		CheckListGet: 'CheckList.get',
		CheckListLinkGetTaskDraft: 'CheckList.Link.getTaskDraft',
		CheckListLinkList: 'CheckList.Link.list',
		CheckListLinkUnlink: 'CheckList.Link.unlink',
		CheckListRenew: 'CheckList.renew',
		CheckListSave: 'CheckList.save',
		CheckListSetAutonumbering: 'CheckList.setAutonumbering',
		CheckListSetHideCompleted: 'CheckList.setHideCompleted',
		FileAttach: 'File.attach',
		FileDetach: 'File.detach',
		FileList: 'File.list',
		FileListObjects: 'File.listObjects',
		FlowGet: 'Flow.get',
		GroupGet: 'Group.get',
		GroupGetByTaskId: 'Group.getByTaskId',
		GroupStageList: 'Group.Stage.list',
		GroupUrlGet: 'Group.Url.get',
		LegacyCommentGet: 'LegacyComment.get',
		LegacyUserFieldGetTask: 'LegacyUserField.getTask',
		LegacyUserFieldGetTemplate: 'LegacyUserField.getTemplate',
		OptionSet: 'Option.set',
		OptionSetBool: 'Option.setBool',
		ScrumUpdateTask: 'Scrum.updateTask',
		ScrumGetTaskInfo: 'Scrum.getTaskInfo',
		ScrumGetEpicCreationRight: 'Scrum.getEpicCreationRight',
		ScrumMoveTaskToBacklog: 'Scrum.moveTaskToBacklog',
		ScrumMoveTaskToActiveSprint: 'Scrum.moveTaskToActiveSprint',
		TaskAdd: 'Task.add',
		TaskGet: 'Task.get',
		TaskCopy: 'Copy.Task.copy',
		TaskUpdate: 'Task.update',
		TaskDelete: 'Task.delete',
		TaskAccessGet: 'Task.Access.get',
		TaskAccessRequest: 'Task.Access.request',
		TaskAccessIsRequested: 'Task.Access.isRequested',
		TaskAccessAddObserver: 'Task.Access.addObserver',
		TaskAttentionMute: 'Task.Attention.mute',
		TaskAttentionUnmute: 'Task.Attention.unmute',
		TaskInteractionOpen: 'Task.Interaction.open',
		TaskCheckListFileList: 'Task.CheckList.File.list',
		TaskCrmItemAdd: 'Task.CRM.Item.add',
		TaskCrmItemDelete: 'Task.CRM.Item.delete',
		TaskCrmItemSet: 'Task.CRM.Item.set',
		TaskCrmItemList: 'Task.CRM.Item.list',
		TaskDeadlineGetDeadlineChangeCount: 'Task.Deadline.getDeadlineChangeCount',
		TaskDescriptionUpdate: 'Task.Description.update',
		TaskDescriptionForceUpdate: 'Task.Description.forceUpdate',
		TaskFavoriteAdd: 'Task.Favorite.add',
		TaskFavoriteDelete: 'Task.Favorite.delete',
		TaskFromTemplateAdd: 'Template.Task.add',
		TaskFromTemplateGet: 'Template.Task.get',
		TaskResultRequire: 'Task.Result.require',
		TaskResultGet: 'Task.Result.get',
		TaskResultTail: 'Task.Result.tail',
		TaskResultGetAll: 'Task.Result.getAll',
		TaskResultAdd: 'Task.Result.add',
		TaskResultUpdate: 'Task.Result.update',
		TaskResultDelete: 'Task.Result.delete',
		TaskResultMessageAdd: 'Task.Result.Message.add',
		TaskResultMessageGetCurrentUserMap: 'Task.Result.Message.getCurrentUserMap',
		TaskReminderList: 'Task.Reminder.list',
		TaskReminderSet: 'Task.Reminder.set',
		TaskReminderAdd: 'Task.Reminder.add',
		TaskReminderUpdate: 'Task.Reminder.update',
		TaskReminderDelete: 'Task.Reminder.delete',
		TaskStateSet: 'Task.State.set',
		TaskDeadlineUpdate: 'Task.Deadline.update',
		TaskPlanUpdate: 'Task.Plan.update',
		TaskStakeholderResponsibleDelegate: 'Task.Stakeholder.Responsible.delegate',
		TaskMarkSet: 'Task.Mark.set',
		TaskMultiTaskAdd: 'Task.Relation.Multi.Task.add',
		TaskRelationChildGetSubTaskIds: 'Task.Relation.Child.getSubTaskIds',
		TaskRelationChildListByIds: 'Task.Relation.Child.listByIds',
		TaskRelationGanttDependenceCheck: 'Task.Relation.Gantt.Dependence.check',
		TaskRelationGanttDependenceAdd: 'Task.Relation.Gantt.Dependence.add',
		TaskRelationGanttDependenceUpdate: 'Task.Relation.Gantt.Dependence.update',
		TaskRelationGanttDependenceDelete: 'Task.Relation.Gantt.Dependence.delete',
		TaskResultFileList: 'Task.Result.File.list',
		TaskStatusStart: 'Task.Status.start',
		TaskStatusTake: 'Task.Status.take',
		TaskStatusDisapprove: 'Task.Status.disapprove',
		TaskStatusDefer: 'Task.Status.defer',
		TaskStatusApprove: 'Task.Status.approve',
		TaskStatusPause: 'Task.Status.pause',
		TaskStatusComplete: 'Task.Status.complete',
		TaskStatusRenew: 'Task.Status.renew',
		TaskTimeTrackingAdd: 'Task.Tracking.ElapsedTime.add',
		TaskTimeTrackingDelete: 'Task.Tracking.ElapsedTime.delete',
		TaskTimeTrackingList: 'Task.Tracking.ElapsedTime.list',
		TaskTimeTrackingListParticipants: 'Task.Tracking.ElapsedTime.listParticipants',
		TaskTimeTrackingUpdate: 'Task.Tracking.ElapsedTime.update',
		TaskTrackingTimerStart: 'Task.Tracking.Timer.start',
		TaskTrackingTimerStop: 'Task.Tracking.Timer.stop',
		TaskTrackingTaskWithActiveTimer: 'Task.Tracking.Timer.getTaskWithActiveTimer',
		TaskViewUserCount: 'Task.View.User.count',
		TaskViewUserTail: 'Task.View.User.tail',
		TaskReplicationAdd: 'Task.Replication.add',
		TaskReplicationSetState: 'Task.Replication.setState',
		TemplateAdd: 'Template.add',
		TemplateAddFromExistingTask: 'Task.Template.add',
		TemplateAddFromTaskEntity: 'Task.Template.addFromData',
		TemplateCheckListCopy: 'Copy.Template.CheckList.copy',
		TemplateCheckListSetHideCompleted: 'Template.CheckList.setHideCompleted',
		TemplateCopy: 'Copy.Template.copy',
		TemplateDelete: 'Template.delete',
		TemplateGet: 'Template.get',
		TemplateHistoryGetCount: 'Template.History.getCount',
		TemplateHistoryGetGrid: 'Template.History.getGrid',
		ReplicationGridGetGrid: 'Replication.Grid.getGrid',
		ReplicationGridGetGridData: 'Replication.Grid.getGridData',
		ReplicationGridGetGridRows: 'Replication.Grid.getGridRows',
		ReplicationScheduleGet: 'Replication.Schedule.get',
		ReplicationScheduleGetLoad: 'Replication.Schedule.getLoad',
		ReplicationAgendaTail: 'Replication.Agenda.tail',
		ReplicationBatchSetReplicateState: 'Replication.Batch.setReplicateState',
		ReplicationBatchRun: 'Replication.Batch.run',
		TemplateReplicationSetState: 'Template.Replication.setState',
		TemplateRelationChildAdd: 'Template.Relation.Child.add',
		TemplateRelationChildDelete: 'Template.Relation.Child.delete',
		TemplateRelationChildGetSubTemplateIds: 'Template.Relation.Child.getSubTemplateIds',
		TemplateRelationChildList: 'Template.Relation.Child.list',
		TemplateRelationChildListByIds: 'Template.Relation.Child.listByIds',
		TemplateRelationRelatedAdd: 'Template.Relation.Related.add',
		TemplateRelationRelatedDelete: 'Template.Relation.Related.delete',
		TemplateRelationRelatedList: 'Template.Relation.Related.list',
		TemplateStateSet: 'Template.State.set',
		TemplateUpdate: 'Template.update',
		UserList: 'User.list',
		AbsenceGet: 'Absence.get',
		AbsenceView: 'Absence.view'
	});

	const UserFieldType = Object.freeze({
		String: 'string',
		Double: 'double',
		Boolean: 'boolean',
		Datetime: 'datetime'
	});

	const Mark = Object.freeze({
		Positive: 'positive',
		Negative: 'negative',
		None: 'none'
	});

	const DeadlineState = Object.freeze({
		None: 'none',
		Completed: 'completed',
		Deferred: 'deferred',
		SupposedlyCompleted: 'supposedlyCompleted',
		Expired: 'expired',
		Today: 'today',
		Tomorrow: 'tomorrow',
		ThisWeek: 'thisWeek',
		NextWeek: 'nextWeek',
		MoreThanTwoWeeks: 'moreThanTwoWeeks'
	});

	exports.AhaMoment = AhaMoment;
	exports.Analytics = Analytics;
	exports.CardType = CardType;
	exports.ChatAction = ChatAction;
	exports.ChatActionParam = ChatActionParam;
	exports.DeadlineState = DeadlineState;
	exports.DurationUnit = DurationUnit;
	exports.Endpoint = Endpoint;
	exports.EntitySelectorEntity = EntitySelectorEntity;
	exports.EntityType = EntityType;
	exports.EventName = EventName;
	exports.GroupType = GroupType;
	exports.Limit = Limit;
	exports.Mark = Mark;
	exports.Model = Model;
	exports.Module = Module;
	exports.OffsetDayType = OffsetDayType;
	exports.Option = Option;
	exports.PermissionType = PermissionType;
	exports.PlacementType = PlacementType;
	exports.PullCommand = PullCommand;
	exports.RegularityType = RegularityType;
	exports.RelationKind = RelationKind;
	exports.RemindBy = RemindBy;
	exports.RemindTo = RemindTo;
	exports.RemindVia = RemindVia;
	exports.ReplicationDayType = ReplicationDayType;
	exports.ReplicationMonthlyType = ReplicationMonthlyType;
	exports.ReplicationPeriod = ReplicationPeriod;
	exports.ReplicationRepeatTill = ReplicationRepeatTill;
	exports.ReplicationSheetSection = ReplicationSheetSection;
	exports.ReplicationWeekDayIndex = ReplicationWeekDayIndex;
	exports.ReplicationWeekDayNum = ReplicationWeekDayNum;
	exports.ReplicationYearlyType = ReplicationYearlyType;
	exports.ReplicationYearlyWeekDayIndex = ReplicationYearlyWeekDayIndex;
	exports.ResultStatus = ResultStatus;
	exports.TaskField = TaskField;
	exports.TaskStatus = TaskStatus;
	exports.TemplateType = TemplateType;
	exports.UserFieldType = UserFieldType;
	exports.normalizeAddCheckListFromTextPayload = normalizeAddCheckListFromTextPayload;

})(this.BX.Tasks.V2.Const = this.BX.Tasks.V2.Const || {});
//# sourceMappingURL=const.bundle.js.map
