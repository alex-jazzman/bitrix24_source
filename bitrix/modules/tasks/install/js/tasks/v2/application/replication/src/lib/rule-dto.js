import { RegularityType } from 'tasks.v2.const';

/** Rule replication status (DTO-S1.repeatStatus). */
export const RepeatStatus = Object.freeze({
	Active: 'active',
	Paused: 'paused',
	Finished: 'finished',
});

/**
 * Rule row (DTO-S1) - backend source of truth, serialized into data-replication-row.
 *
 * @typedef {Object} RuleDto
 * @property {number} templateId
 * @property {string} name
 * @property {boolean} isImportant
 * @property {number} responsibleId
 * @property {number} regularityType - RegularityType (0 schedule / 1 deadline / 2 after_completion)
 * @property {Object} cadenceParams - replication parameters in the card-model dialect, as
 *   ReplicateRuleGenerator reads them (the "Repeat condition" and "Deadline" columns): the yearly
 *   month and weekday come one-based, not as stored
 * @property {boolean} matchesWorkTime - "skip weekends": the deadline falls within work time (affects the "Deadline" label)
 * @property {string} repeatStatus - active / paused / finished
 * @property {boolean} errorFlag
 * @property {{ canEdit: boolean }} rights
 * @property {{ id?: number, name?: string, avatar?: ?string }} [responsible] - assignee data for the avatar (null -> "By settings")
 */

/** Loc key for the regularity type name. */
export const RegularityTypeLocMessage = Object.freeze({
	[RegularityType.Schedule]: 'TASKS_V2_REPLICATION_TYPE_SCHEDULE',
	[RegularityType.Deadline]: 'TASKS_V2_REPLICATION_TYPE_DEADLINE',
	[RegularityType.AfterCompletion]: 'TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION',
});
