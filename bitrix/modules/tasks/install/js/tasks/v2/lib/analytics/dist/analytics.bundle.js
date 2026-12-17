/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, ui_analytics, ui_uploader_core, tasks_v2_const, tasks_v2_lib_idUtils) {
	'use strict';

	const Tier = Object.freeze({
		Mini: 'mini',
		Full: 'full_form'
	});

	// Mini-tier keys also ship in the full_form snapshot (mini is a subset of full_form).
	const miniTiers = [Tier.Mini, Tier.Full];
	const fullTiers = [Tier.Full];
	// Single source of truth: key -> source field(s) -> _-safe primitive.
	// Order of entries defines the order of keys in the p5 JSON snapshot.
	const REGISTRY = [{
		key: 'viewersCount',
		tiers: miniTiers,
		transform: task => task.auditorsIds.length
	}, {
		key: 'coexecutorsCount',
		tiers: miniTiers,
		transform: task => task.accomplicesIds.length
	}, {
		key: 'attachFile',
		tiers: miniTiers,
		transform: task => task.fileIds.length > 0 || task.containsCommentFiles ? 1 : 0
	}, {
		key: 'deadlineState',
		tiers: miniTiers,
		transform: task => task.deadlineTs > 0 ? 1 : 0
	}, {
		key: 'flowState',
		tiers: miniTiers,
		transform: task => task.flowId > 0 ? 1 : 0
	}, {
		key: 'CRMElementState',
		tiers: miniTiers,
		transform: task => main_core.Type.isArrayFilled(task.crmItemIds) ? 1 : 0
	}, {
		key: 'scrumState',
		tiers: miniTiers,
		transform: task => task.epicId > 0 || task.stageId > 0 || main_core.Type.isStringFilled(task.storyPoints) ? 1 : 0
	}, {
		key: 'timeTrackingState',
		tiers: miniTiers,
		transform: task => task.allowsTimeTracking ? 1 : 0
	}, {
		key: 'timeLinePlanningState',
		tiers: miniTiers,
		transform: task => task.startPlanTs > 0 || task.endPlanTs > 0 ? 1 : 0
	}, {
		key: 'TagsCount',
		tiers: miniTiers,
		transform: task => task.tags.length
	}, {
		key: 'CheckListCount',
		tiers: miniTiers,
		transform: task => task.containsChecklist ? task.checklist.length : 0
	}, {
		key: 'DescriptionState',
		tiers: miniTiers,
		transform: task => main_core.Type.isStringFilled(task.description) ? 1 : 0
	}, {
		key: 'hightPriorityState',
		tiers: miniTiers,
		transform: task => task.isImportant ? 1 : 0
	}, {
		key: 'ProjectId',
		tiers: miniTiers,
		transform: task => task.groupId > 0 ? task.groupId : 0
	}, {
		key: 'regularTaskState',
		tiers: miniTiers,
		transform: task => task.replicate ? 1 : 0
	}, {
		key: 'reminderState',
		tiers: fullTiers,
		transform: task => task.numberOfReminders > 0 ? 1 : 0
	}, {
		key: 'linkedTaskCount',
		tiers: fullTiers,
		transform: task => task.relatedTaskIds.length
	}, {
		key: 'GanttState',
		tiers: fullTiers,
		transform: task => task.containsGanttLinks || task.ganttTaskIds.length > 0 ? 1 : 0
	}];

	// Snapshot keys no longer introduce any '_', but the guard still mirrors the analytics
	// transport limit: it drops the whole event when a p1..p5 value carries more than one underscore.
	const MAX_ALLOWED_UNDERSCORES = 1;
	function buildTaskSnapshot(task, cardType) {
		const tier = cardType === tasks_v2_const.CardType.Full ? Tier.Full : Tier.Mini;
		const snapshot = {};
		try {
			for (const rule of REGISTRY) {
				if (!rule.tiers.includes(tier)) {
					continue;
				}
				const value = rule.transform(task);
				if (value === null) {
					continue;
				}
				snapshot[rule.key] = value;
			}
		} catch (error) {
			// eslint-disable-next-line no-console
			console.error('Tasks.V2.Analytics: p5 snapshot build failed', error);
			return null;
		}
		const json = JSON.stringify(snapshot);
		if (countUnderscores(json) > MAX_ALLOWED_UNDERSCORES) {
			// eslint-disable-next-line no-console
			console.error('Tasks.V2.Analytics: p5 snapshot broke the single-underscore invariant', json);
			return null;
		}
		return json;
	}
	function countUnderscores(value) {
		return value.split('_').length - 1;
	}

	const EXTENSION_NAME = 'tasks.v2.lib.analytics';
	const settings = main_core.Extension.getSettings(EXTENSION_NAME);
	const SNAPSHOT_FORMAT = 'snapshot';

	// The format is re-read per event instead of being captured at import: the settings collection
	// is frozen, so this is the only seam where the switch can be observed from the outside.
	function getP5Format() {
		return main_core.Extension.getSettings(EXTENSION_NAME).p5Format;
	}
	const SNAPSHOT_EVENTS = new Set([tasks_v2_const.Analytics.Event.TaskCreate, tasks_v2_const.Analytics.Event.TaskCreateWithChecklist, tasks_v2_const.Analytics.Event.SubTaskAdd, tasks_v2_const.Analytics.Event.PatternTaskCreate, tasks_v2_const.Analytics.Event.TaskComplete, tasks_v2_const.Analytics.Event.TaskDelete]);

	// The card context of the opener: a singleton dialog has no injects of its own.

	class AnalyticsSender {
		sendClickCreate(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.ClickCreate,
				type: this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.IsDemo(settings.isDemo),
				p2: settings.userType,
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				...(options.collabId ? {
					p4: tasks_v2_const.Analytics.Params.CollabId(options.collabId)
				} : {}),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendTaskView(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.TaskView,
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId),
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendTaskComplete(params, options) {
			const p5 = this.#resolveLifecycleP5(tasks_v2_const.Analytics.Event.TaskComplete, options.task);
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.TaskComplete,
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId),
				...(p5 ? {
					p5
				} : {})
			});
		}
		sendOpenFullCard(params) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.FillTaskFormView,
				type: tasks_v2_const.Analytics.Type.TaskMini,
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: tasks_v2_const.Analytics.SubSection.FullTaskForm,
				c_element: tasks_v2_const.Analytics.Element.FullFormButton,
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.IsDemo(settings.isDemo)
			});
		}
		sendAddTask(params, options) {
			const event = options.event ?? tasks_v2_const.Analytics.Event.TaskCreate;
			this.#sendData({
				event,
				type: this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: options.isSuccess ? tasks_v2_const.Analytics.Status.Success : tasks_v2_const.Analytics.Status.Error,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId),
				p2: settings.userType,
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				...(options.collabId ? {
					p4: tasks_v2_const.Analytics.Params.CollabId(options.collabId)
				} : {}),
				p5: this.#resolveSnapshotP5({
					event,
					task: options.task,
					cardType: options.cardType,
					legacyValue: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
				})
			});
		}
		sendAddTaskWithCheckList(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.TaskCreateWithChecklist,
				type: this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId),
				p2: settings.userType,
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				...(options.collabId ? {
					p4: tasks_v2_const.Analytics.Params.CollabId(options.collabId)
				} : {}),
				p5: this.#resolveSnapshotP5({
					event: tasks_v2_const.Analytics.Event.TaskCreateWithChecklist,
					task: options.task,
					cardType: options.cardType,
					legacyValue: tasks_v2_const.Analytics.Params.ChecklistCount(options.checklistCount, options.checklistItemsCount)
				})
			});
		}
		sendDeleteTask(params, options) {
			const p5 = this.#resolveLifecycleP5(tasks_v2_const.Analytics.Event.TaskDelete, options.task);
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.TaskDelete,
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId),
				...(p5 ? {
					p5
				} : {})
			});
		}
		sendDescription(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.DescriptionTask,
				type: this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params),
				status: tasks_v2_const.Analytics.Status.Success,
				p2: tasks_v2_const.Analytics.Params.HasDescription(options.hasDescription),
				p3: tasks_v2_const.Analytics.Params.HasScroll(options.hasScroll)
			});
		}
		sendDescriptionEdit(params, options) {
			this.#sendData({
				category: tasks_v2_const.Analytics.Category.TaskOperations,
				event: tasks_v2_const.Analytics.Event.DescriptionEdit,
				type: this.#resolveType(options.cardType ?? tasks_v2_const.CardType.Full, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				// The element belongs to the event, not to the opener: a card opened from the context
				// menu carries `context_menu` in its params and must not overwrite it.
				c_element: tasks_v2_const.Analytics.Element.DescriptionEditButton,
				c_sub_section: this.#resolveSubSection(params, null, options.embedded),
				status: options.isSuccess === false ? tasks_v2_const.Analytics.Status.Error : tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
			});
		}
		sendDescriptionExpand(params, options) {
			this.#sendData({
				category: tasks_v2_const.Analytics.Category.TaskOperations,
				event: tasks_v2_const.Analytics.Event.DescriptionExpand,
				type: this.#resolveType(options.cardType ?? tasks_v2_const.CardType.Full, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				// The two ways to expand a description report different elements, so the caller names it.
				...(options.element ? {
					c_element: options.element
				} : {}),
				c_sub_section: this.#resolveSubSection(params, null, options.embedded),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
			});
		}
		sendAddProject(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.AddProject,
				type: this.#resolveType(options.cardType, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, null, options.embedded),
				c_element: tasks_v2_const.Analytics.Element.ProjectButton,
				status: tasks_v2_const.Analytics.Status.Success,
				...(options.taskId ? {
					p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
				} : {}),
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendDeadlineSet(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.DeadlineSet,
				type: this.#resolveType(options.cardType, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, options?.subSection, options.embedded),
				c_element: options.element,
				status: tasks_v2_const.Analytics.Status.Success,
				...(options.taskId ? {
					p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
				} : {}),
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendBannerInteraction(params, options) {
			this.#sendData({
				event: options.event,
				// Card banners (events 3-8) derive the type from the card. The notification hint
				// (events 1-2) has no card, so it passes a fixed `type` that wins over the derivation.
				type: options.type ?? this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				// The notification hint carries no element, so `c_element` is omitted when unset.
				...(options.element ? {
					c_element: options.element
				} : {}),
				...(options.status ? {
					status: options.status
				} : {})
			});
		}
		#sendRoleChange(params, options) {
			this.#sendData({
				event: options.event,
				type: this.#resolveType(options.cardType, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, null, options.embedded),
				c_element: options.element,
				status: tasks_v2_const.Analytics.Status.Success,
				...(options.taskId ? {
					p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
				} : {}),
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendAssigneeChange(params, options) {
			this.#sendRoleChange(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.AssigneeChange,
				element: tasks_v2_const.Analytics.Element.ChangeButton
			});
		}
		sendAddCoexecutor(params, options) {
			this.#sendRoleChange(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.AddCoexecutor,
				element: tasks_v2_const.Analytics.Element.CoexecutorButton
			});
		}
		sendAddViewer(params, options) {
			this.#sendRoleChange(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.AddViewer,
				element: tasks_v2_const.Analytics.Element.ViewerButton
			});
		}

		// The single builder of a card action event: every chip owns the fact of the action and its
		// counters, while the shape of the payload stays here.
		#sendCardAction(params, options) {
			this.#sendData({
				event: options.event,
				type: this.#resolveType(options.cardType, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, options.subSection, options.embedded),
				c_element: options.element,
				status: options.isSuccess ? tasks_v2_const.Analytics.Status.Success : tasks_v2_const.Analytics.Status.Error,
				// A card in the create flow carries a draft string id, so only a real task reports p1.
				...(tasks_v2_lib_idUtils.idUtils.isReal(options.taskId) ? {
					p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
				} : {}),
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				...(options.collabId ? {
					p4: tasks_v2_const.Analytics.Params.CollabId(options.collabId)
				} : {}),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendCheckListAdd(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.CheckListAdd,
				element: tasks_v2_const.Analytics.Element.CheckListAddButton
			});
		}
		sendCheckListAutoNumbering(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.CheckListAutoNumbering,
				type: this.#resolveType(options.cardType, options.embedded),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, options.subSection, options.embedded),
				c_element: options.enabled ? 'on' : 'off',
				status: options.isSuccess ? tasks_v2_const.Analytics.Status.Success : tasks_v2_const.Analytics.Status.Error,
				...(tasks_v2_lib_idUtils.idUtils.isReal(options.taskId) && !tasks_v2_lib_idUtils.idUtils.isTemplate(options.taskId) ? {
					p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
				} : {}),
				p2: settings.userType,
				p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount),
				...(main_core.Type.isNumber(options.projectId) ? {
					p4: tasks_v2_const.Analytics.Params.ProjectId(options.projectId)
				} : {}),
				p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
			});
		}
		sendAttachFileAnalytics(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.AttachFileAnalytics,
				element: tasks_v2_const.Analytics.Element.AttachButton
			});
		}
		sendFlowLink(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.FlowLink,
				element: tasks_v2_const.Analytics.Element.FlowLinkButton
			});
		}
		sendTagAdd(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.TagAdd,
				element: tasks_v2_const.Analytics.Element.TagAddButton
			});
		}
		sendReminderAdd(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.ReminderAdd,
				element: tasks_v2_const.Analytics.Element.ReminderAddButton
			});
		}
		sendCrmLink(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.CrmLink,
				element: tasks_v2_const.Analytics.Element.CrmLinkButton
			});
		}
		sendParentLinked(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.ParentLinked,
				element: tasks_v2_const.Analytics.Element.ParentLinkButton
			});
		}
		sendSubTaskLinked(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.SubTaskLinked,
				element: tasks_v2_const.Analytics.Element.SubTaskLinkButton
			});
		}
		sendRelatedLink(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.RelatedLink,
				element: tasks_v2_const.Analytics.Element.RelatedLinkButton
			});
		}
		sendGanttAdd(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.GanttAdd,
				element: tasks_v2_const.Analytics.Element.GanttAddedButton
			});
		}
		sendTimelinePlanning(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.TimelinePlanning,
				element: tasks_v2_const.Analytics.Element.TimelinePlanningButton
			});
		}
		sendTimeTrackingEnable(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.TimeTrackingEnable,
				element: tasks_v2_const.Analytics.Element.TimeTrackingEnableButton
			});
		}
		sendRecurringSet(params, options) {
			this.#sendCardAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.RecurringSet,
				element: tasks_v2_const.Analytics.Element.RecurringSetButton
			});
		}
		sendAttachFile(params, options) {
			const subSection = {
				[ui_uploader_core.FileOrigin.CLIENT]: tasks_v2_const.Analytics.SubSection.MyFiles
			}[options.fileOrigin] ?? tasks_v2_const.Analytics.SubSection.Bitrix24Files;
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.AttachFile,
				type: this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: subSection,
				c_element: tasks_v2_const.Analytics.Element.UploadButton,
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.FileSize(options.fileSize),
				p2: settings.userType,
				p3: tasks_v2_const.Analytics.Params.FilesCount(options.filesCount),
				...(options.collabId ? {
					p4: tasks_v2_const.Analytics.Params.CollabId(options.collabId)
				} : {}),
				p5: tasks_v2_const.Analytics.Params.FileExtension(options.fileExtension)
			});
		}
		sendStatusSummaryAdd(params, options) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.StatusSummaryAdd,
				type: this.#getTypeFromCardType(options.cardType),
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, options?.subSection),
				c_element: options?.element ?? tasks_v2_const.Analytics.Element.AddResult,
				status: options.isSuccess ? tasks_v2_const.Analytics.Status.Success : tasks_v2_const.Analytics.Status.Error,
				...(options.taskId ? {
					p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
				} : {})
			});
		}
		sendRoleClick(params) {
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.RoleClick,
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				c_element: tasks_v2_const.Analytics.Element.RoleButton,
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.IsDemo(settings.isDemo)
			});
		}
		sendRoleClickType(params, options) {
			const element = {
				view_all: tasks_v2_const.Analytics.Element.RoleAllButton,
				view_role_responsible: tasks_v2_const.Analytics.Element.RoleDoingButton,
				view_role_accomplice: tasks_v2_const.Analytics.Element.RoleHelpButton,
				view_role_auditor: tasks_v2_const.Analytics.Element.RoleWatchingButton,
				view_role_originator: tasks_v2_const.Analytics.Element.RoleAssignedButton
			}[options.role];
			this.#sendData({
				event: tasks_v2_const.Analytics.Event.RoleClickType,
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				...(params.additionalContext ? {
					c_sub_section: params.additionalContext
				} : {}),
				c_element: element,
				p1: tasks_v2_const.Analytics.Params.IsDemo(settings.isDemo),
				p2: tasks_v2_const.Analytics.Params.FilterEnabled(options.isFilterEnabled)
			});
		}
		sendManualTimeTracking(params, options) {
			this.#sendData({
				category: tasks_v2_const.Analytics.Category.TimeTracking,
				event: tasks_v2_const.Analytics.Event.TimeEntryCreate,
				type: tasks_v2_const.Analytics.Type.Manual,
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
			});
		}
		sendAutoTimeTracking(params, options) {
			this.#sendData({
				category: tasks_v2_const.Analytics.Category.TimeTracking,
				event: tasks_v2_const.Analytics.Event.TimeEntryCreate,
				type: tasks_v2_const.Analytics.Type.Auto,
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params),
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
			});
		}
		#sendContextMenuAction(params, options) {
			this.#sendData({
				event: options.event,
				// Menu events keep reporting the full card type: the chat card type belongs to the
				// card action family and changing it here would rewrite the existing menu reports.
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: this.#resolveSubSection(params, options.subSection, options.embedded),
				...(params.element ? {
					c_element: params.element
				} : {}),
				status: options.isSuccess ? tasks_v2_const.Analytics.Status.Success : tasks_v2_const.Analytics.Status.Error,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId),
				p2: settings.userType,
				...(main_core.Type.isNumber(options.viewersCount) ? {
					p3: tasks_v2_const.Analytics.Params.ViewersCount(options.viewersCount)
				} : {}),
				...(main_core.Type.isNumber(options.projectId) ? {
					p4: tasks_v2_const.Analytics.Params.ProjectId(options.projectId)
				} : {}),
				...(main_core.Type.isNumber(options.coexecutorsCount) ? {
					p5: tasks_v2_const.Analytics.Params.CoexecutorsCount(options.coexecutorsCount)
				} : {})
			});
		}
		sendSaveAsTemplate(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.SaveAsTemplate
			});
		}
		sendAddToFavourite(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.AddToFavourite
			});
		}
		sendOpenAutomation(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.OpenSection,
				subSection: tasks_v2_const.Analytics.SubSection.Automation
			});
		}
		sendOpenInNewTab(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.WindowTaskForm
			});
		}
		sendSoundState(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.SoundState
			});
		}
		sendCopyLink(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.CopyLink
			});
		}
		sendCopyClickCreate(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.CopyClickCreate
			});
		}
		sendOpenMarket(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.OpenMarket
			});
		}
		sendStopViewing(params, options) {
			this.#sendContextMenuAction(params, {
				...options,
				event: tasks_v2_const.Analytics.Event.StopViewing
			});
		}

		/**
		 * The funnel of the link between a checklist item and its derived task. Only the explicit steps of the user are
		 * here: the automatic mark of an item is reported by the server, which is the one that writes it. Creation is
		 * not among them — a task born from an item is created by the plain path and counted by its own funnel.
		 */
		sendLinkTaskClick(params, options) {
			this.#sendLinkEvent(params, {
				event: tasks_v2_const.Analytics.Event.LinkTaskClick,
				element: tasks_v2_const.Analytics.Element.CheckListItemChip,
				taskId: options.taskId
			});
		}
		sendLinkRemove(params, options) {
			this.#sendLinkEvent(params, {
				event: tasks_v2_const.Analytics.Event.LinkRemove,
				element: options.element,
				taskId: options.taskId
			});
		}
		#sendLinkEvent(params, options) {
			this.#sendData({
				event: options.event,
				type: tasks_v2_const.Analytics.Type.Task,
				...(params.context ? {
					c_section: params.context
				} : {}),
				c_sub_section: params.additionalContext ?? tasks_v2_const.Analytics.SubSection.TaskCard,
				c_element: options.element,
				status: tasks_v2_const.Analytics.Status.Success,
				p1: tasks_v2_const.Analytics.Params.TaskId(options.taskId)
			});
		}

		// Events that always carry a sub section fall back to the card only when the opener
		// passed no context: an explicit `subSection` wins, then the embedded chat card,
		// then `params.additionalContext`.
		#resolveSubSection(params, subSection, embedded) {
			if (subSection) {
				return subSection;
			}
			if (embedded === true) {
				return tasks_v2_const.Analytics.SubSection.ChatTaskCard;
			}
			return params.additionalContext || tasks_v2_const.Analytics.SubSection.TaskCard;
		}

		// The card embedded into a chat reports itself as a separate type: the opener there is `im`,
		// which passes no analytics context, so the type can only be derived from the card state.
		#resolveType(cardType, embedded) {
			if (embedded === true) {
				return tasks_v2_const.Analytics.Type.ChatTask;
			}
			return this.#getTypeFromCardType(cardType);
		}
		#resolveSnapshotP5(options) {
			if (getP5Format() !== SNAPSHOT_FORMAT || !SNAPSHOT_EVENTS.has(options.event) || !options.task) {
				return options.legacyValue;
			}
			return buildTaskSnapshot(options.task, options.cardType) ?? options.legacyValue;
		}
		#resolveLifecycleP5(event, task) {
			// Complete and delete are always reported as type=task no matter where the action came from
			// (card, list row, chat action), so their snapshot tier is full_form as well.
			return this.#resolveSnapshotP5({
				event,
				task,
				cardType: tasks_v2_const.CardType.Full,
				legacyValue: null
			});
		}
		#sendData(data) {
			try {
				ui_analytics.sendData({
					tool: tasks_v2_const.Analytics.Tool.Tasks,
					category: tasks_v2_const.Analytics.Category.TaskOperations,
					...data
				});
			} catch (error) {
				// A failed event must never interrupt the action it reports.
				console.error('Tasks: failed to send an analytics event', error);
			}
		}
		#getTypeFromCardType(cardType) {
			return {
				[tasks_v2_const.CardType.Compact]: tasks_v2_const.Analytics.Type.TaskMini,
				[tasks_v2_const.CardType.Full]: tasks_v2_const.Analytics.Type.Task
			}[cardType];
		}
	}
	const analytics = new AnalyticsSender();

	exports.AnalyticsSender = AnalyticsSender;
	exports.analytics = analytics;
	exports.settings = settings;

})(this.BX.Tasks.V2.Lib = this.BX.Tasks.V2.Lib || {}, BX, BX.UI.Analytics, BX.UI.Uploader, BX.Tasks.V2.Const, BX.Tasks.V2.Lib);
//# sourceMappingURL=analytics.bundle.js.map
