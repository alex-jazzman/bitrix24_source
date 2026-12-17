import { Extension, Type } from 'main.core';
import { sendData, type AnalyticsOptions } from 'ui.analytics';
import { FileOrigin } from 'ui.uploader.core';

import { Analytics, CardType } from 'tasks.v2.const';
import type { AnalyticsParams } from 'tasks.v2.application.task-card';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { buildTaskSnapshot } from './snapshot';

const EXTENSION_NAME = 'tasks.v2.lib.analytics';

export const settings: AnalyticsSettings = Extension.getSettings(EXTENSION_NAME);

export type AnalyticsSettings = {
	userType: string,
	isDemo: boolean,
	p5Format: string,
};

const SNAPSHOT_FORMAT = 'snapshot';

// The format is re-read per event instead of being captured at import: the settings collection
// is frozen, so this is the only seam where the switch can be observed from the outside.
function getP5Format(): string
{
	return Extension.getSettings(EXTENSION_NAME).p5Format;
}

const SNAPSHOT_EVENTS = new Set([
	Analytics.Event.TaskCreate,
	Analytics.Event.TaskCreateWithChecklist,
	Analytics.Event.SubTaskAdd,
	Analytics.Event.PatternTaskCreate,
	Analytics.Event.TaskComplete,
	Analytics.Event.TaskDelete,
]);

export type ContextMenuActionOptions = {
	isSuccess: boolean,
	taskId: number,
	viewersCount?: number,
	projectId?: number,
	coexecutorsCount?: number,
	embedded?: boolean,
};

export type CardActionOptions = {
	cardType: string,
	embedded?: boolean,
	isSuccess: boolean,
	taskId: TaskId,
	viewersCount?: number,
	coexecutorsCount?: number,
	collabId?: number,
	subSection?: string,
};

// The card context of the opener: a singleton dialog has no injects of its own.
export type AnalyticsContext = {
	params: AnalyticsParams,
	cardType: string,
	embedded?: boolean,
};

export type DescriptionEventOptions = {
	taskId: TaskId,
	cardType?: string,
	embedded?: boolean,
	isSuccess?: boolean,
	element?: string,
};

export class AnalyticsSender
{
	sendClickCreate(params: AnalyticsParams, options: {
		collabId: number,
		cardType: string,
		viewersCount: number,
		coexecutorsCount: number,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.ClickCreate,
			type: this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			...(params.element ? { c_element: params.element } : {}),
			status: Analytics.Status.Success,
			p1: Analytics.Params.IsDemo(settings.isDemo),
			p2: settings.userType,
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			...(options.collabId ? { p4: Analytics.Params.CollabId(options.collabId) } : {}),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendTaskView(params: AnalyticsParams, options: {
		taskId: number,
		viewersCount: number,
		coexecutorsCount: number,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.TaskView,
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			...(params.element ? { c_element: params.element } : {}),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendTaskComplete(params: AnalyticsParams, options: {
		taskId: number,
		task?: TaskModel,
	}): void
	{
		const p5 = this.#resolveLifecycleP5(Analytics.Event.TaskComplete, options.task);

		this.#sendData({
			event: Analytics.Event.TaskComplete,
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			...(params.element ? { c_element: params.element } : {}),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
			...(p5 ? { p5 } : {}),
		});
	}

	sendOpenFullCard(params: AnalyticsParams): void
	{
		this.#sendData({
			event: Analytics.Event.FillTaskFormView,
			type: Analytics.Type.TaskMini,
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: Analytics.SubSection.FullTaskForm,
			c_element: Analytics.Element.FullFormButton,
			status: Analytics.Status.Success,
			p1: Analytics.Params.IsDemo(settings.isDemo),
		});
	}

	sendAddTask(params: AnalyticsParams, options: {
		event: string,
		isSuccess: boolean,
		collabId: number,
		viewersCount: number,
		coexecutorsCount: number,
		cardType: string,
		taskId: number,
		task?: TaskModel,
	}): void
	{
		const event = options.event ?? Analytics.Event.TaskCreate;

		this.#sendData({
			event,
			type: this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			...(params.element ? { c_element: params.element } : {}),
			status: options.isSuccess ? Analytics.Status.Success : Analytics.Status.Error,
			p1: Analytics.Params.TaskId(options.taskId),
			p2: settings.userType,
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			...(options.collabId ? { p4: Analytics.Params.CollabId(options.collabId) } : {}),
			p5: this.#resolveSnapshotP5({
				event,
				task: options.task,
				cardType: options.cardType,
				legacyValue: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
			}),
		});
	}

	sendAddTaskWithCheckList(params: AnalyticsParams, options: {
		isSuccess: boolean,
		collabId: number,
		viewersCount: number,
		checklistCount: number,
		checklistItemsCount: number,
		taskId: number,
		cardType: string,
		task?: TaskModel,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.TaskCreateWithChecklist,
			type: this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			...(params.element ? { c_element: params.element } : {}),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
			p2: settings.userType,
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			...(options.collabId ? { p4: Analytics.Params.CollabId(options.collabId) } : {}),
			p5: this.#resolveSnapshotP5({
				event: Analytics.Event.TaskCreateWithChecklist,
				task: options.task,
				cardType: options.cardType,
				legacyValue: Analytics.Params.ChecklistCount(options.checklistCount, options.checklistItemsCount),
			}),
		});
	}

	sendDeleteTask(params: AnalyticsParams, options: {
		isSuccess: boolean,
		collabId: number,
		viewersCount: number,
		checklistCount: number,
		checklistItemsCount: number,
		taskId: number,
		cardType: string,
		task?: TaskModel,
	}): void
	{
		const p5 = this.#resolveLifecycleP5(Analytics.Event.TaskDelete, options.task);

		this.#sendData({
			event: Analytics.Event.TaskDelete,
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			...(params.element ? { c_element: params.element } : {}),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
			...(p5 ? { p5 } : {}),
		});
	}

	sendDescription(params: AnalyticsParams, options: {
		hasDescription: boolean,
		hasScroll: boolean,
		cardType: string,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.DescriptionTask,
			type: this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params),
			status: Analytics.Status.Success,
			p2: Analytics.Params.HasDescription(options.hasDescription),
			p3: Analytics.Params.HasScroll(options.hasScroll),
		});
	}

	sendDescriptionEdit(params: AnalyticsParams, options: DescriptionEventOptions): void
	{
		this.#sendData({
			category: Analytics.Category.TaskOperations,
			event: Analytics.Event.DescriptionEdit,
			type: this.#resolveType(options.cardType ?? CardType.Full, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			// The element belongs to the event, not to the opener: a card opened from the context
			// menu carries `context_menu` in its params and must not overwrite it.
			c_element: Analytics.Element.DescriptionEditButton,
			c_sub_section: this.#resolveSubSection(params, null, options.embedded),
			status: options.isSuccess === false ? Analytics.Status.Error : Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
		});
	}

	sendDescriptionExpand(params: AnalyticsParams, options: DescriptionEventOptions): void
	{
		this.#sendData({
			category: Analytics.Category.TaskOperations,
			event: Analytics.Event.DescriptionExpand,
			type: this.#resolveType(options.cardType ?? CardType.Full, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			// The two ways to expand a description report different elements, so the caller names it.
			...(options.element ? { c_element: options.element } : {}),
			c_sub_section: this.#resolveSubSection(params, null, options.embedded),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
		});
	}

	sendAddProject(params: AnalyticsParams, options: {
		taskId: number,
		cardType: string,
		viewersCount: number,
		coexecutorsCount: number,
		embedded?: boolean,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.AddProject,
			type: this.#resolveType(options.cardType, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, null, options.embedded),
			c_element: Analytics.Element.ProjectButton,
			status: Analytics.Status.Success,
			...(options.taskId ? { p1: Analytics.Params.TaskId(options.taskId) } : {}),
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendDeadlineSet(params: AnalyticsParams, options: {
		cardType: string,
		element: string,
		taskId: number,
		viewersCount: number,
		coexecutorsCount: number,
		subSection?: string,
		embedded?: boolean,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.DeadlineSet,
			type: this.#resolveType(options.cardType, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, options?.subSection, options.embedded),
			c_element: options.element,
			status: Analytics.Status.Success,
			...(options.taskId ? { p1: Analytics.Params.TaskId(options.taskId) } : {}),
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendBannerInteraction(params: AnalyticsParams, options: {
		event: string,
		element?: string,
		cardType?: string,
		type?: string,
		status?: string,
	}): void
	{
		this.#sendData({
			event: options.event,
			// Card banners (events 3-8) derive the type from the card. The notification hint
			// (events 1-2) has no card, so it passes a fixed `type` that wins over the derivation.
			type: options.type ?? this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			// The notification hint carries no element, so `c_element` is omitted when unset.
			...(options.element ? { c_element: options.element } : {}),
			...(options.status ? { status: options.status } : {}),
		});
	}

	#sendRoleChange(params: AnalyticsParams, options: {
		cardType: string,
		taskId: number,
		viewersCount: number,
		coexecutorsCount: number,
		event: string,
		element: string,
		embedded?: boolean,
	})
	{
		this.#sendData({
			event: options.event,
			type: this.#resolveType(options.cardType, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, null, options.embedded),
			c_element: options.element,
			status: Analytics.Status.Success,
			...(options.taskId ? { p1: Analytics.Params.TaskId(options.taskId) } : {}),
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendAssigneeChange(params: AnalyticsParams, options: {
		cardType: string,
		taskId: number,
		viewersCount: number,
		coexecutorsCount: number,
		embedded?: boolean,
	}): void
	{
		this.#sendRoleChange(params, {
			...options,
			event: Analytics.Event.AssigneeChange,
			element: Analytics.Element.ChangeButton,
		});
	}

	sendAddCoexecutor(params: AnalyticsParams, options: {
		cardType: string,
		taskId: number,
		viewersCount: number,
		coexecutorsCount: number,
		embedded?: boolean,
	}): void
	{
		this.#sendRoleChange(params, {
			...options,
			event: Analytics.Event.AddCoexecutor,
			element: Analytics.Element.CoexecutorButton,
		});
	}

	sendAddViewer(params: AnalyticsParams, options: {
		cardType: string,
		taskId: number,
		viewersCount: number,
		coexecutorsCount: number,
		embedded?: boolean,
	}): void
	{
		this.#sendRoleChange(params, {
			...options,
			event: Analytics.Event.AddViewer,
			element: Analytics.Element.ViewerButton,
		});
	}

	// The single builder of a card action event: every chip owns the fact of the action and its
	// counters, while the shape of the payload stays here.
	#sendCardAction(params: AnalyticsParams, options: CardActionOptions & {
		event: string,
		element: string,
	}): void
	{
		this.#sendData({
			event: options.event,
			type: this.#resolveType(options.cardType, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, options.subSection, options.embedded),
			c_element: options.element,
			status: options.isSuccess ? Analytics.Status.Success : Analytics.Status.Error,
			// A card in the create flow carries a draft string id, so only a real task reports p1.
			...(idUtils.isReal(options.taskId) ? { p1: Analytics.Params.TaskId(options.taskId) } : {}),
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			...(options.collabId ? { p4: Analytics.Params.CollabId(options.collabId) } : {}),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendCheckListAdd(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.CheckListAdd,
			element: Analytics.Element.CheckListAddButton,
		});
	}

	sendCheckListAutoNumbering(params: AnalyticsParams, options: CardActionOptions & {
		enabled: boolean,
		projectId?: number,
	}): void
	{
		this.#sendData({
			event: Analytics.Event.CheckListAutoNumbering,
			type: this.#resolveType(options.cardType, options.embedded),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, options.subSection, options.embedded),
			c_element: options.enabled ? 'on' : 'off',
			status: options.isSuccess ? Analytics.Status.Success : Analytics.Status.Error,
			...(idUtils.isReal(options.taskId) && !idUtils.isTemplate(options.taskId)
				? { p1: Analytics.Params.TaskId(options.taskId) }
				: {}),
			p2: settings.userType,
			p3: Analytics.Params.ViewersCount(options.viewersCount),
			...(Type.isNumber(options.projectId) ? { p4: Analytics.Params.ProjectId(options.projectId) } : {}),
			p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount),
		});
	}

	sendAttachFileAnalytics(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.AttachFileAnalytics,
			element: Analytics.Element.AttachButton,
		});
	}

	sendFlowLink(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.FlowLink,
			element: Analytics.Element.FlowLinkButton,
		});
	}

	sendTagAdd(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.TagAdd,
			element: Analytics.Element.TagAddButton,
		});
	}

	sendReminderAdd(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.ReminderAdd,
			element: Analytics.Element.ReminderAddButton,
		});
	}

	sendCrmLink(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.CrmLink,
			element: Analytics.Element.CrmLinkButton,
		});
	}

	sendParentLinked(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.ParentLinked,
			element: Analytics.Element.ParentLinkButton,
		});
	}

	sendSubTaskLinked(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.SubTaskLinked,
			element: Analytics.Element.SubTaskLinkButton,
		});
	}

	sendRelatedLink(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.RelatedLink,
			element: Analytics.Element.RelatedLinkButton,
		});
	}

	sendGanttAdd(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.GanttAdd,
			element: Analytics.Element.GanttAddedButton,
		});
	}

	sendTimelinePlanning(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.TimelinePlanning,
			element: Analytics.Element.TimelinePlanningButton,
		});
	}

	sendTimeTrackingEnable(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.TimeTrackingEnable,
			element: Analytics.Element.TimeTrackingEnableButton,
		});
	}

	sendRecurringSet(params: AnalyticsParams, options: CardActionOptions): void
	{
		this.#sendCardAction(params, {
			...options,
			event: Analytics.Event.RecurringSet,
			element: Analytics.Element.RecurringSetButton,
		});
	}

	sendAttachFile(params: AnalyticsParams, options: {
		cardType: string,
		collabId: number,
		fileOrigin: string,
		fileSize: number,
		fileExtension: string,
		filesCount: number,
	}): void
	{
		const subSection = {
			[FileOrigin.CLIENT]: Analytics.SubSection.MyFiles,
		}[options.fileOrigin] ?? Analytics.SubSection.Bitrix24Files;

		this.#sendData({
			event: Analytics.Event.AttachFile,
			type: this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: subSection,
			c_element: Analytics.Element.UploadButton,
			status: Analytics.Status.Success,
			p1: Analytics.Params.FileSize(options.fileSize),
			p2: settings.userType,
			p3: Analytics.Params.FilesCount(options.filesCount),
			...(options.collabId ? { p4: Analytics.Params.CollabId(options.collabId) } : {}),
			p5: Analytics.Params.FileExtension(options.fileExtension),
		});
	}

	sendStatusSummaryAdd(params: AnalyticsParams, options: {
		cardType: string,
		taskId: number,
		element: string,
		subSection: string,
		isSuccess?: boolean,
	})
	{
		this.#sendData({
			event: Analytics.Event.StatusSummaryAdd,
			type: this.#getTypeFromCardType(options.cardType),
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, options?.subSection),
			c_element: options?.element ?? Analytics.Element.AddResult,
			status: options.isSuccess ? Analytics.Status.Success : Analytics.Status.Error,
			...(options.taskId ? { p1: Analytics.Params.TaskId(options.taskId) } : {}),
		});
	}

	sendRoleClick(params: AnalyticsParams): void
	{
		this.#sendData({
			event: Analytics.Event.RoleClick,
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			c_element: Analytics.Element.RoleButton,
			status: Analytics.Status.Success,
			p1: Analytics.Params.IsDemo(settings.isDemo),
		});
	}

	sendRoleClickType(params: AnalyticsParams, options: {
		role: string,
		isFilterEnabled: boolean,
	}): void
	{
		const element = {
			view_all: Analytics.Element.RoleAllButton,
			view_role_responsible: Analytics.Element.RoleDoingButton,
			view_role_accomplice: Analytics.Element.RoleHelpButton,
			view_role_auditor: Analytics.Element.RoleWatchingButton,
			view_role_originator: Analytics.Element.RoleAssignedButton,
		}[options.role];

		this.#sendData({
			event: Analytics.Event.RoleClickType,
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			...(params.additionalContext ? { c_sub_section: params.additionalContext } : {}),
			c_element: element,
			p1: Analytics.Params.IsDemo(settings.isDemo),
			p2: Analytics.Params.FilterEnabled(options.isFilterEnabled),
		});
	}

	sendManualTimeTracking(params: AnalyticsParams, options: { taskId: number }): void
	{
		this.#sendData({
			category: Analytics.Category.TimeTracking,
			event: Analytics.Event.TimeEntryCreate,
			type: Analytics.Type.Manual,
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
		});
	}

	sendAutoTimeTracking(params: AnalyticsParams, options: { taskId: number }): void
	{
		this.#sendData({
			category: Analytics.Category.TimeTracking,
			event: Analytics.Event.TimeEntryCreate,
			type: Analytics.Type.Auto,
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params),
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
		});
	}

	#sendContextMenuAction(params: AnalyticsParams, options: ContextMenuActionOptions & {
		event: string,
		subSection?: string,
	}): void
	{
		this.#sendData({
			event: options.event,
			// Menu events keep reporting the full card type: the chat card type belongs to the
			// card action family and changing it here would rewrite the existing menu reports.
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: this.#resolveSubSection(params, options.subSection, options.embedded),
			...(params.element ? { c_element: params.element } : {}),
			status: options.isSuccess ? Analytics.Status.Success : Analytics.Status.Error,
			p1: Analytics.Params.TaskId(options.taskId),
			p2: settings.userType,
			...(Type.isNumber(options.viewersCount) ? { p3: Analytics.Params.ViewersCount(options.viewersCount) } : {}),
			...(Type.isNumber(options.projectId) ? { p4: Analytics.Params.ProjectId(options.projectId) } : {}),
			...(Type.isNumber(options.coexecutorsCount)
				? { p5: Analytics.Params.CoexecutorsCount(options.coexecutorsCount) }
				: {}),
		});
	}

	sendSaveAsTemplate(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.SaveAsTemplate,
		});
	}

	sendAddToFavourite(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.AddToFavourite,
		});
	}

	sendOpenAutomation(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.OpenSection,
			subSection: Analytics.SubSection.Automation,
		});
	}

	sendOpenInNewTab(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.WindowTaskForm,
		});
	}

	sendSoundState(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.SoundState,
		});
	}

	sendCopyLink(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.CopyLink,
		});
	}

	sendCopyClickCreate(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.CopyClickCreate,
		});
	}

	sendOpenMarket(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.OpenMarket,
		});
	}

	sendStopViewing(params: AnalyticsParams, options: ContextMenuActionOptions): void
	{
		this.#sendContextMenuAction(params, {
			...options,
			event: Analytics.Event.StopViewing,
		});
	}

	/**
	 * The funnel of the link between a checklist item and its derived task. Only the explicit steps of the user are
	 * here: the automatic mark of an item is reported by the server, which is the one that writes it. Creation is
	 * not among them — a task born from an item is created by the plain path and counted by its own funnel.
	 */
	sendLinkTaskClick(params: AnalyticsParams, options: {
		taskId: number,
	}): void
	{
		this.#sendLinkEvent(params, {
			event: Analytics.Event.LinkTaskClick,
			element: Analytics.Element.CheckListItemChip,
			taskId: options.taskId,
		});
	}

	sendLinkRemove(params: AnalyticsParams, options: {
		taskId: number,
		element: string,
	}): void
	{
		this.#sendLinkEvent(params, {
			event: Analytics.Event.LinkRemove,
			element: options.element,
			taskId: options.taskId,
		});
	}

	#sendLinkEvent(params: AnalyticsParams, options: {
		event: string,
		element: string,
		taskId: number,
	}): void
	{
		this.#sendData({
			event: options.event,
			type: Analytics.Type.Task,
			...(params.context ? { c_section: params.context } : {}),
			c_sub_section: params.additionalContext ?? Analytics.SubSection.TaskCard,
			c_element: options.element,
			status: Analytics.Status.Success,
			p1: Analytics.Params.TaskId(options.taskId),
		});
	}

	// Events that always carry a sub section fall back to the card only when the opener
	// passed no context: an explicit `subSection` wins, then the embedded chat card,
	// then `params.additionalContext`.
	#resolveSubSection(params: AnalyticsParams, subSection: ?string, embedded: ?boolean): string
	{
		if (subSection)
		{
			return subSection;
		}

		if (embedded === true)
		{
			return Analytics.SubSection.ChatTaskCard;
		}

		return params.additionalContext || Analytics.SubSection.TaskCard;
	}

	// The card embedded into a chat reports itself as a separate type: the opener there is `im`,
	// which passes no analytics context, so the type can only be derived from the card state.
	#resolveType(cardType: ?string, embedded: ?boolean): string
	{
		if (embedded === true)
		{
			return Analytics.Type.ChatTask;
		}

		return this.#getTypeFromCardType(cardType);
	}

	#resolveSnapshotP5(options: {
		event: string,
		task: ?TaskModel,
		cardType: string,
		legacyValue: ?string,
	}): ?string
	{
		if (getP5Format() !== SNAPSHOT_FORMAT || !SNAPSHOT_EVENTS.has(options.event) || !options.task)
		{
			return options.legacyValue;
		}

		return buildTaskSnapshot(options.task, options.cardType) ?? options.legacyValue;
	}

	#resolveLifecycleP5(event: string, task: ?TaskModel): ?string
	{
		// Complete and delete are always reported as type=task no matter where the action came from
		// (card, list row, chat action), so their snapshot tier is full_form as well.
		return this.#resolveSnapshotP5({
			event,
			task,
			cardType: CardType.Full,
			legacyValue: null,
		});
	}

	#sendData(data: AnalyticsOptions): void
	{
		try
		{
			sendData({
				tool: Analytics.Tool.Tasks,
				category: Analytics.Category.TaskOperations,
				...data,
			});
		}
		catch (error)
		{
			// A failed event must never interrupt the action it reports.
			console.error('Tasks: failed to send an analytics event', error);
		}
	}

	#getTypeFromCardType(cardType: string): string
	{
		return {
			[CardType.Compact]: Analytics.Type.TaskMini,
			[CardType.Full]: Analytics.Type.Task,
		}[cardType];
	}
}

export const analytics = new AnalyticsSender();
