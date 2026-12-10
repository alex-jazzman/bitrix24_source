/**
 * Role slice identifiers of the section (value of the `roleId` field in API-S1/S2/S4/S5 requests).
 *
 * The backend (RoleFilterModifier, canonical block ALG-S3) maps them to
 * TemplateMemberTable::MEMBER_TYPE_*: All -> any TYPE, Originator -> ORIGINATOR (assigned),
 * Responsible -> RESPONSIBLE (doing), Accomplice -> ACCOMPLICE (helping), Auditor -> AUDITOR (watching).
 */
export const RoleId = Object.freeze({
	All: 'all',
	Originator: 'originator',
	Responsible: 'responsible',
	Accomplice: 'accomplice',
	Auditor: 'auditor',
});

export const RoleLocMessage = Object.freeze({
	[RoleId.All]: 'TASKS_V2_REPLICATION_ROLE_ALL',
	[RoleId.Originator]: 'TASKS_V2_REPLICATION_ROLE_ORIGINATOR',
	[RoleId.Responsible]: 'TASKS_V2_REPLICATION_ROLE_RESPONSIBLE',
	[RoleId.Accomplice]: 'TASKS_V2_REPLICATION_ROLE_ACCOMPLICE',
	[RoleId.Auditor]: 'TASKS_V2_REPLICATION_ROLE_AUDITOR',
});
