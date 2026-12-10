import { Type } from 'main.core';

import type { TaskModel } from 'tasks.v2.model.tasks';

export const Tier = Object.freeze({
	Mini: 'mini',
	Full: 'full_form',
});

// Mini-tier keys also ship in the full_form snapshot (mini is a subset of full_form).
const miniTiers = [Tier.Mini, Tier.Full];
const fullTiers = [Tier.Full];

export type SnapshotValue = number | string | null;

export type SnapshotRule = {
	key: string,
	tiers: string[],
	transform: (task: TaskModel) => SnapshotValue,
};

// Single source of truth: key -> source field(s) -> _-safe primitive.
// Order of entries defines the order of keys in the p5 JSON snapshot.
export const REGISTRY: SnapshotRule[] = [
	{
		key: 'viewersCount',
		tiers: miniTiers,
		transform: (task) => task.auditorsIds.length,
	},
	{
		key: 'coexecutorsCount',
		tiers: miniTiers,
		transform: (task) => task.accomplicesIds.length,
	},
	{
		key: 'attachFile',
		tiers: miniTiers,
		transform: (task) => (task.fileIds.length > 0 || task.containsCommentFiles ? 1 : 0),
	},
	{
		key: 'deadlineState',
		tiers: miniTiers,
		transform: (task) => (task.deadlineTs > 0 ? 1 : 0),
	},
	{
		key: 'flowState',
		tiers: miniTiers,
		transform: (task) => (task.flowId > 0 ? 1 : 0),
	},
	{
		key: 'CRMElementState',
		tiers: miniTiers,
		transform: (task) => (Type.isArrayFilled(task.crmItemIds) ? 1 : 0),
	},
	{
		key: 'scrumState',
		tiers: miniTiers,
		transform: (task) => (
			task.epicId > 0 || task.stageId > 0 || Type.isStringFilled(task.storyPoints) ? 1 : 0
		),
	},
	{
		key: 'timeTrackingState',
		tiers: miniTiers,
		transform: (task) => (task.allowsTimeTracking ? 1 : 0),
	},
	{
		key: 'timeLinePlanningState',
		tiers: miniTiers,
		transform: (task) => (task.startPlanTs > 0 || task.endPlanTs > 0 ? 1 : 0),
	},
	{
		key: 'TagsCount',
		tiers: miniTiers,
		transform: (task) => task.tags.length,
	},
	{
		key: 'CheckListCount',
		tiers: miniTiers,
		transform: (task) => (task.containsChecklist ? task.checklist.length : 0),
	},
	{
		key: 'DescriptionState',
		tiers: miniTiers,
		transform: (task) => (Type.isStringFilled(task.description) ? 1 : 0),
	},
	{
		key: 'hightPriorityState',
		tiers: miniTiers,
		transform: (task) => (task.isImportant ? 1 : 0),
	},
	{
		key: 'ProjectId',
		tiers: miniTiers,
		transform: (task) => (task.groupId > 0 ? task.groupId : 0),
	},
	{
		key: 'regularTaskState',
		tiers: miniTiers,
		transform: (task) => (task.replicate ? 1 : 0),
	},
	{
		key: 'reminderState',
		tiers: fullTiers,
		transform: (task) => (task.numberOfReminders > 0 ? 1 : 0),
	},
	{
		key: 'linkedTaskCount',
		tiers: fullTiers,
		transform: (task) => task.relatedTaskIds.length,
	},
	{
		key: 'GanttState',
		tiers: fullTiers,
		transform: (task) => (task.containsGanttLinks || task.ganttTaskIds.length > 0 ? 1 : 0),
	},
];
