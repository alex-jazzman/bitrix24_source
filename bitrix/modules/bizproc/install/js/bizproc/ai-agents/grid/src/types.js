/* global $Values */

import { type SetupTemplateData } from '../../../setup-template/src/types';

import {
	ACCESS_STATE,
	ACTION_TYPE,
	AJAX_REQUEST_TYPE,
	CHANGE_OWNER_DIALOG_OUTCOME,
	EXISTING_RUNS_WARNING_OUTCOME,
	FILTER_HINT_STATE,
	GRID_API_ACTION,
	INITIAL_LAUNCH_STATE,
	VERSION_STATE,
} from './constants';

// The payload of the wizard of settings travels through this extension unchanged, so its type is
// passed on from here instead of being imported from the wizard in every file that carries it.
export type { SetupTemplateData };

export type AgentInfoFieldType = {
	name: string,
	description: ?string,
};

export type UserFieldType = {
	id: string,
	photoUrl: ?string,
	profileLink: ?string,
	fullName: ?string,
};

export type EmployeeFieldType = {
	user: UserFieldType,
};

export type AccessState = $Values<typeof ACCESS_STATE>;

/**
 * Render params of the action cell (DTO C1). The state of access comes from the server for every
 * row and says nothing about the other axes: a foreign launched copy carries a date of its launch
 * just like any other, and the cell shows the state instead of that date.
 *
 * The card of the confirmation leans on agentName, agentDescription and ownerName alone - the
 * neighbouring columns may be hidden in the settings of the grid. They are filled only for the two
 * states that ask for access.
 */
export type InitialLaunchState = $Values<typeof INITIAL_LAUNCH_STATE>;

export type LaunchControlFieldType = {
	agentId: number,
	canLaunchInitial: boolean,
	initialLaunchState: ?InitialLaunchState,
	launchedAt: ?number,
	ragFilesStatuses: ?RagFilesStatusesDataType,
	accessState: ?string,
	templateId: ?number,
	agentName: ?string,
	agentDescription: ?string,
	ownerName: ?string,
};

/**
 * Answer of both actions of access (C2, C3) - the state the row goes to, normalized to a state the
 * client knows.
 */
export type AccessStateResponse = {
	accessState: AccessState,
};

/**
 * What the card of the confirmation shows. It comes from the row of the grid and not from the
 * columns next to it: those may be hidden in the settings of the grid.
 */
export type AccessRequestSliderParams = {
	templateId: number,
	agentName: ?string,
	agentDescription: ?string,
	ownerName: ?string,
};

/**
 * One button of the access control of the action cell. resolveNextState carries the whole action of
 * the button and answers with the state the row goes to, or with nothing when the row stays as it is.
 */
export type AccessButtonOptions = {
	params: LaunchControlFieldType,
	phraseCode: string,
	style: string,
	testId: string,
	resolveNextState: (templateId: number) => Promise<?AccessState>,
};

export type VersionState = $Values<typeof VERSION_STATE>;

/**
 * Render params of the version cell (DTO-10). The state and date axes are independent: a date does
 * not imply a state and a state does not imply a date, and both empty means the cell renders a dash.
 *
 * canUpgrade is the server's own predicate and says nothing about the version itself - whether
 * there is a newer one to move to is what the state says. templateId is filled for every row the
 * predicate can be true for, and empty for the system row.
 */
export type VersionFieldType = {
	state: ?VersionState,
	date: ?number,
	templateId: ?number,
	canUpgrade: ?boolean,
};

export type DepartmentFieldType = {
	[key: number]: string,
};

export type UsedByFieldFieldType = {
	users?: UserFieldType[],
	chats?: ChatInfo[],
	departments?: DepartmentFieldType[],
};

export type ChatInfo = {
	chatId?: string,
	chatName?: string,
};

export type LoadIndicatorFieldType = {
	percentage: ?number,
};

export type SetSortType = {
	menuId: ?string,
	gridId: string,
	sortBy: string,
	order: 'ASC' | 'DESC',
}

export type SetFilterType = {
	gridId: string,
	filter: Object,
}

export type runActionConfig = {
	actionId: string,
	isGroupAction: ?boolean,
	params: BaseActionParams,
	filter: ?Object,
};

export type BaseActionParams = {
	showPopups: ?boolean,
	filter: ?Object,
};

export type AjaxRequestType = $Values<typeof AJAX_REQUEST_TYPE>;
export type ActionType = $Values<typeof ACTION_TYPE>;
export type GridApiAction = $Values<typeof GRID_API_ACTION>;

export type ActionConfig = {
	type: AjaxRequestType,
	name: GridApiAction,
	component?: string,
	options?: {
		[key: string]: any,
	},
};

export type EditActionParams = {
	editUri: string,
};

export type ViewActionParams = {
	templateId: string,
	viewUri: string,
};

export type DeleteActionParams = {
	templateId: string,
};

export type DeleteActionDataType = {
	agentIds: number,
	deleteChatbots?: boolean,
};

export type RestartActionParams = {
	templateId: string,
};

export type RestartActionDataType = {
	templateId: number,
};

export type ChangeOwnerActionParams = {
	templateId: string,
	expectedOwnerId: string,
};

/**
 * Owner the copy ended up with. The transfer is the only action whose answer is a value and not a
 * row, so the new state of the row is read back separately.
 */
export type ChangeOwnerResponse = {
	ownerId: number,
};

export type UpgradeActionParams = {
	templateId: string,
	isCustomized: ?boolean,
};

export type UpgradeActionDataType = {
	templateId: number,
};

/**
 * Payload of the version changelog action (API-02) - the `data` of its answer and not the whole
 * envelope. The list is optional on purpose: ajax.runAction resolves on status 'success' even for
 * an answer that carries no list at all, and a refusal arrives as nothing - every such answer
 * degrades to an empty list on the client.
 */
export type VersionChangelogData = {
	items: ?Array<string>,
};

export type UpgradeAgentResponse = {
	data: {
		status: ?string,
		row: ?FetchAiAgentRowResponse,
		values: ?{ [key: string]: any },
		blocks: ?Array<Object>,
		requiredConstants: ?Array<string>,
		invalidConstants: ?Array<string>,
	},
};

export type AddRowOptions = {
	id: number | string,
	actions?: Array<{ [key: string]: any }>,
	columns?: { [key: string]: any },
	cellActions?: { [key: string]: any },
	append?: true,
	prepend?: true,
	insertBefore?: number | string,
	insertAfter?: number | string,
	animation?: boolean,
	counters?: {
		[colId: string]: {
			type: $Values<BX.Grid.Counters.Type>,
			color?: $Values<BX.Grid.Counters.Color>,
			secondaryColor?: $Values<BX.Grid.Counters.Color>,
			value: string | number,
			isDouble?: boolean,
		},
	},
};

export type FetchAiAgentRowResponse = {
	columns: GridColumns,
	actions: GridRowAction[],
	setupTemplateData: ?SetupTemplateData,
};

/**
 * setupTemplateData is present when the copy has a setup wizard (API-01): until the wizard is closed the
 * copy is not an agent of the grid, and whether it became one is decided by the server only.
 */
export type CopyAndStartActionResponse = FetchAiAgentRowResponse & {
	setupTemplateData?: ?SetupTemplateData,
};

export type GridColumns = {
	ID: string,
	LAUNCHED_BY: string,
	LAUNCH_CONTROL: string,
	NAME: string,
	USED_BY: string,
};

export type GridRowAction = {
	[key: string]: any,
};

export type BaseAjaxResponse = {
	status: string,
	data: Array,
	errors: BaseAjaxError[],
};

export type BaseAjaxError = {
	message: string,
	code: number | string | null,
	customData: ?Array<{ [key: string]: any }>,
};

export type ExtensionSettings = {
	tariffInfo: {
		isAiAgentsAvailable: boolean,
		aiAgentsTariffSliderCode: ?string,
		isBasicOrHigher: boolean,
	},
	filterHintState: ?string,
};

export type RagFilesStatusesDataType = {
	status: ?string,
	statusMessage: ?string,
	descriptionMessage: ?string,
	files: RagFileStatusDataType[],
	iconClass: string,
};

export type RagFileStatusDataType = {
	fileName: string,
	status: ?string,
	statusMessage: ?string,
	iconClass: string,
};

export type StartAgentResponse = {
	data: {
		setupTemplateData: ?SetupTemplateData,
	}
};

/**
 * Raw pre-flight answer (DTO-01). Every field is optional on purpose: ajax.runAction resolves
 * on status 'success' even with data === null, so an incomplete answer reaches the client as a
 * success and has to be normalized into ExistingRunsDecision.
 */
export type CheckExistingRunsResponse = {
	data: ?{
		showWarning: ?boolean,
		systemCode: ?string,
	},
};

/**
 * Normalized pre-flight decision: systemCode is a non-empty string whenever showWarning is true.
 */
export type ExistingRunsDecision = {
	showWarning: boolean,
	systemCode: ?string,
};

export type ExistingRunsWarningOutcome = $Values<typeof EXISTING_RUNS_WARNING_OUTCOME>;

export type ChangeOwnerDialogOutcome = $Values<typeof CHANGE_OWNER_DIALOG_OUTCOME>;

/**
 * userId is filled only for the confirmed outcome; a cancelled dialog carries none.
 */
export type ChangeOwnerDialogResult = {
	outcome: ChangeOwnerDialogOutcome,
	userId: ?number,
};

export type FilterHintState = $Values<typeof FILTER_HINT_STATE>;
