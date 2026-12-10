/**
 * The set as it travels: exactly what the actions of `bizproc.ApprovalRules` answer with and accept.
 * Nothing of the editor leaks in here - the `clientId` of a rule lives on the client only.
 */

export type ConditionDto = {
	kind?: string,
	field?: string,
	operator?: string,
	value?: string,
	question?: string,
	scope?: string,
	fields?: string[],
};

export type ConditionGroupDto = {
	sort?: number,
	logic?: string,
	conditions?: ConditionDto[],
};

export type RuleDto = {
	id?: number | null,
	sort?: number,
	logic?: string,
	outcome?: string,
	documentType?: string | null,
	groups?: ConditionGroupDto[],
};

export type AssignmentDto = {
	userId?: number,
	isSubordinate?: boolean,
};

export type RuleSetDto = {
	id?: number | null,
	ownerId?: number | null,
	name?: string,
	isActive?: boolean,
	assignedBy?: number | null,
	rules?: RuleDto[],
	/** how many rules the write sends; the server counts the arrived ones against it */
	ruleCount?: number,
	assignedTo?: AssignmentDto[],
};

export type DocumentFieldDto = {
	id?: string,
	name?: string,
	type?: string,
	multiple?: boolean,
	operators?: string[],
};

export type ApprovalRulesStateDto = {
	set?: RuleSetDto | null,
	isAiEnabled?: boolean,
	userSwitch?: boolean,
	notifySwitch?: boolean,
	assignedSets?: RuleSetDto[],
	fields?: DocumentFieldDto[],
};

export type SaveResponseDto = {
	setId?: number,
};

/** Who the set may be handed to, and who it was just handed to or taken from. */
export type UserIdsDto = {
	setId?: number,
	userIds?: Array<number | string>,
};

export type SwitchResponseDto = {
	enabled?: boolean,
};

/** The question went into the queue: the answer of the model comes on the pull channel with this hash. */
export type DraftHashDto = {
	hash?: string,
};

/** The answer of the model read into a set, in the very shape the save accepts. */
export type DraftResponseDto = {
	draft?: RuleSetDto | null,
};

/** A suggested rule in the shape of the save, with no name or switch of a set around it. */
export type SuggestionDto = {
	rule?: RuleDto,
	/** how many decisions back the rule */
	basis?: number | string,
};

/** The answer of `suggest`: the contract approval.controller.suggest. */
export type SuggestResponseDto = {
	status?: string,
	rules?: SuggestionDto[],
	package?: string | null,
	hash?: string | null,
};

/** The answer of `reconcileSuggestions`: an empty list means the answer of the model reduced to nothing. */
export type ReconcileResponseDto = {
	rules?: SuggestionDto[],
};

export type ServerError = {
	code: string,
	message: string,
	customData?: unknown,
};
