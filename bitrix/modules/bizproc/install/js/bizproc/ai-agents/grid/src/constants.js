export const AJAX_REQUEST_TYPE = {
	COMPONENT: 'component',
	CONTROLLER: 'controller',
};

export const ACTION_TYPE = {
	DELETE: 'delete',
	GROUP_DELETE: 'group-delete',
	EDIT: 'edit',
	VIEW: 'view',
	RESTART: 'restart',
	UPGRADE: 'upgrade',
	CHANGE_OWNER: 'change-owner',
	LEAVE_AGENT: 'leave-agent',
};

export const UPGRADE_STATUS = {
	UPDATED: 'updated',
	NEEDS_REVIEW: 'needs_review',
};

// State codes of the version cell (DTO-10). The server owns the values; the client only matches
// the code it was sent against this list.
export const VERSION_STATE = {
	UP_TO_DATE: 'upToDate',
	UPGRADE_AVAILABLE: 'upgradeAvailable',
	CUSTOMIZED: 'customized',
	CUSTOMIZED_UPGRADE_AVAILABLE: 'customizedUpgradeAvailable',
	UNDETERMINED: 'undetermined',
	MANUAL_BUILD: 'manualBuild',
};

// States of access of the current user to a foreign launched copy (DTO C1). The server is the only
// one who counts them; the client matches the state it was sent against this list and knows no
// other way to get one.
export const ACCESS_STATE = {
	NONE: 'none',
	REQUESTABLE: 'requestable',
	REQUESTED: 'requested',
	DECLINED: 'declined',
	JOINED: 'joined',
};

export const INITIAL_LAUNCH_STATE = {
	ALLOWED: 'allowed',
	DENIED: 'denied',
	NONE: 'none',
};

export const UPGRADABLE_VERSION_STATES: Set<string> = new Set([
	VERSION_STATE.UPGRADE_AVAILABLE,
	VERSION_STATE.CUSTOMIZED_UPGRADE_AVAILABLE,
]);

export const TEMPLATE_SETUP_EVENT_NAME = {
	SUCCESS: 'Bizproc.AiAgentsGrid.TemplateSetup:success',
};

export const USER_MINI_PROFILE_ATTRIBUTES = {
	USER_ID: 'bx-tooltip-user-id',
	CONTEXT: 'bx-tooltip-context',
};

export const USER_MINI_PROFILE_CONTEXT = {
	B24: 'b24',
};

export const GRID_API_ACTION = {
	START_TEMPLATE: 'Integration.AiAgent.Template.start',
	COPY_AND_START_TEMPLATE: 'Integration.AiAgent.Template.copyAndStart',
	FETCH_ROW: 'Integration.AiAgent.Template.fetchRow',
	DELETE: 'Integration.AiAgent.Template.delete',
	RESTART: 'Integration.AiAgent.Template.start',
	UPGRADE: 'Integration.AiAgent.Template.upgrade',
	FETCH_VERSION_CHANGELOG: 'Integration.AiAgent.Template.fetchVersionChangelog',
	CHECK_EXISTING_RUNS: 'Integration.AiAgent.Template.checkExistingRuns',
	CHANGE_OWNER: 'Integration.AiAgent.Template.changeOwner',
	ABANDON_LAUNCH: 'Integration.AiAgent.Template.abandonLaunch',
	REQUEST_ACCESS: 'Integration.AiAgent.Template.requestAccess',
	LEAVE_AGENT: 'Integration.AiAgent.Membership.leave',
	FETCH_SETUP_DATA: 'Integration.AiAgent.Template.fetchSetupData',
};

export const EXISTING_RUNS_WARNING_OUTCOME = {
	VIEW_LAUNCHED: 'view-launched',
	LAUNCH_NEW: 'launch-new',
	CANCELLED: 'cancelled',
};

export const CHANGE_OWNER_DIALOG_OUTCOME = {
	CONFIRMED: 'confirmed',
	CANCELLED: 'cancelled',
};

// The toolbar container of the grid filter: main.ui.filter builds its id from the filter id, which
// is the grid id here. Both the focus target after a narrowing and the hint anchor resolve through it.
export const FILTER_SEARCH_CONTAINER_ID_SUFFIX = '_search_container';

// none: never scheduled, pending: scheduled but not closed yet, shown: the hint was closed by the user.
export const FILTER_HINT_STATE = {
	NONE: 'none',
	PENDING: 'pending',
	SHOWN: 'shown',
};
