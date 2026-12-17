// Wire action names, one entry per controller action. Segments after the `v2` alias repeat the
// controller namespace verbatim: the engine's resolver appends them to the aliased namespace as
// written, and the V2 tree is PSR-4, so only the exact case resolves.
export const Action = Object.freeze({
	StartRun: 'crm.v2.Duplicate.Search.startRun',
	GetRunState: 'crm.v2.Duplicate.Search.getRunState',
	StopRun: 'crm.v2.Duplicate.Search.stopRun',
	GetResult: 'crm.v2.Duplicate.Search.getResult',
	DismissItem: 'crm.v2.Duplicate.Search.dismissItem',
	GetRuleFields: 'crm.v2.Duplicate.Search.getRuleFields',
	GetDefaultRule: 'crm.v2.Duplicate.Search.getDefaultRule',
	GetTemplates: 'crm.v2.Duplicate.Search.getTemplates',
	SaveTemplate: 'crm.v2.Duplicate.Search.saveTemplate',
	DeleteTemplate: 'crm.v2.Duplicate.Search.deleteTemplate',
	GetGroupItems: 'crm.v2.Duplicate.Search.getGroupItems',
	GetGroupFields: 'crm.v2.Duplicate.Search.getGroupFields',
	RefreshGroup: 'crm.v2.Duplicate.Search.refreshGroup',
	GetExclusions: 'crm.v2.Duplicate.Search.getExclusions',
	GetExclusionGridUrl: 'crm.v2.Duplicate.Search.getExclusionGridUrl',
	GetExclusionCount: 'crm.v2.Duplicate.Search.getExclusionCount',
	RestoreExclusion: 'crm.v2.Duplicate.Search.restoreExclusion',
});

export type ActionValue = typeof Action[keyof typeof Action];
