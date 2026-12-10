export const GrantLevel = Object.freeze({
	View: 'view',
	Edit: 'edit',
	Manage: 'manage',
	Moderate: 'moderate',
});

export type GrantLevelValue = (typeof GrantLevel)[keyof typeof GrantLevel];

// The policy of a collection is a level too, and 'none' is how the server says there is no policy.
export const POLICY_LEVEL_NONE = 'none';

export type PolicyLevel = GrantLevelValue | typeof POLICY_LEVEL_NONE;

/**
 * Grant scope (mirrors backend DocumentAccessService): a grant applies to this document only, or to
 * this document and its whole subtree. `subtree` is valid only with a positive level (view/edit) and
 * gated by the availability flag of the answer.
 */
export const GrantScope = Object.freeze({
	Document: 'document',
	Subtree: 'subtree',
});

export type GrantScopeValue = (typeof GrantScope)[keyof typeof GrantScope];

export const SUBTREE_CAPABLE_LEVELS: GrantLevelValue[] = [GrantLevel.View, GrantLevel.Edit];

export const EntityType = Object.freeze({
	User: 'user',
	Department: 'department',
	Project: 'project',
	MetaUser: 'meta-user',
});

export type EntityTypeValue = (typeof EntityType)[keyof typeof EntityType];

export const META_USER_ALL_USERS = 'all-users';

export const ALL_USERS_SUBJECT_CODE = '*';

export const PermissionsKind = Object.freeze({
	Collection: 'collection',
	Document: 'document',
});

export type PermissionsKindValue = (typeof PermissionsKind)[keyof typeof PermissionsKind];

export const PermissionsMode = Object.freeze({
	Create: 'create',
	Edit: 'edit',
});

export type PermissionsModeValue = (typeof PermissionsMode)[keyof typeof PermissionsMode];

// Every level a grant can be filed under, strongest first.
export const GRANT_LEVELS: GrantLevelValue[] = [
	GrantLevel.Moderate,
	GrantLevel.Manage,
	GrantLevel.Edit,
	GrantLevel.View,
];

export type SectionLayout = {
	level: GrantLevelValue,
	required: boolean,
};

/**
 * Which sections the window shows and in which order. A collection never offers EDIT (its backend
 * levels are none/view/manage/moderate) and cannot be left without a moderator; an article offers
 * the two levels a document knows and demands nothing.
 */
export const SECTION_LAYOUT: Readonly<Record<PermissionsKindValue, readonly SectionLayout[]>> = Object.freeze({
	[PermissionsKind.Collection]: Object.freeze([
		Object.freeze({ level: GrantLevel.Moderate, required: true }),
		Object.freeze({ level: GrantLevel.Manage, required: false }),
		Object.freeze({ level: GrantLevel.View, required: false }),
	]),
	[PermissionsKind.Document]: Object.freeze([
		Object.freeze({ level: GrantLevel.Edit, required: false }),
		Object.freeze({ level: GrantLevel.View, required: false }),
	]),
});

export const ENTITY_ICON: Readonly<Record<EntityTypeValue, string>> = Object.freeze({
	[EntityType.User]: 'o-person',
	[EntityType.Department]: 'o-department',
	[EntityType.Project]: 'o-group',
	[EntityType.MetaUser]: 'o-globe-extranet',
});

/**
 * The two pages of the settings window. The public one exists only while the feature flag of
 * external access is on; without it the window has no tab bar at all.
 */
export const PermissionsTab = Object.freeze({
	Members: 'members',
	Public: 'public',
});

export type PermissionsTabValue = (typeof PermissionsTab)[keyof typeof PermissionsTab];

/**
 * The tab bar and the panels it switches between refer to each other by id: `ui.vue3.components.button`
 * drops attributes written in a template, so the ids live here rather than beside the markup.
 */
export const PERMISSIONS_TAB_ID: Readonly<Record<PermissionsTabValue, string>> = Object.freeze({
	[PermissionsTab.Members]: 'note-permissions-tab-members',
	[PermissionsTab.Public]: 'note-permissions-tab-public',
});

export const PERMISSIONS_PANEL_ID: Readonly<Record<PermissionsTabValue, string>> = Object.freeze({
	[PermissionsTab.Members]: 'note-permissions-panel-members',
	[PermissionsTab.Public]: 'note-permissions-panel-public',
});
