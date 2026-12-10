type QuestionId = string;
type AnswerId = string;

export type BackendVote = {
	ID: number;
	COUNTER: number;
	QUESTIONS: { [key: string]: BackendVoteQuestion };
	userAnswerMap: {
		[questionId: QuestionId]: { [answerId: AnswerId]: BackendUserAnswer };
	}; // userAnswerMap[questionId][answerId]
	canEdit: boolean;
	canVote: boolean;
	canRevote: boolean;
	isVoted: boolean;
	allowOwnAnswer: boolean;
	entityId?: number;
	isFinished?: boolean;
	deadline?: ?string;
	cycleVersion?: number;
	stateVersion?: number;
	lifecycleEnabled?: boolean;
};

export type BackendVoteQuestion = {
	ID: number;
	QUESTION: string;
	COUNTER: number;
	ANSWERS: { [answerId: AnswerId]: BackendVoteAnswer };
};

export type BackendVoteAnswer = {
	ID: number;
	COUNTER: number;
	MESSAGE: string;
	PERCENT: number;
};

export type BackendUserAnswer = {
	EVENT_ID: string; // but number value
	EVENT_QUESTION_ID: string; // but number value
	ANSWER_ID: string; // but number value
};

export type LifecycleAction = 'stop' | 'resume';

export type ResumeDeadlineChoice = {
	type: string,
	customDate?: ?Date,
};

export type LifecycleOperation = {
	id: string,
	applied: boolean,
	replayed: boolean,
	resultCycleVersion: number,
	resultStateVersion: number,
	deliveryStatus: string,
};

// The tokens are fixed when the action is confirmed: a retry sends the same operation, deadline and cycle.
export type LifecyclePendingOperation = {
	operationId: string,
	expectedCycleVersion: number,
	action: LifecycleAction,
	deadline: ?string,
	deadlineType: ?string,
	customDate: ?Date,
	requestEpoch: number,
	lifecycleEnabled: ?boolean,
	isOutcomeUnknown: boolean,
	isSuperseded: boolean,
};

export type LifecycleResult = {
	operation: LifecycleOperation,
	isFirstConfirmation: boolean,
	isCurrentCycle: boolean,
	isStoppedByDeadline: boolean,
};

export type LifecycleError = {
	errors: Array<{ code: string, message?: string, customData?: any }>,
	isOutcomeUnknown: boolean,
	operation: ?LifecyclePendingOperation,
};
