import { type JsonObject } from 'main.core';

export type VoteElementState = {
	id: number,
	questions: number[],
	isAnonymous: boolean,
	isAuthor: boolean,
	isVoted: boolean,
	isLoading: boolean,
	canEdit: boolean,
	canVote: boolean,
	canRevoke: boolean,
	isCompleted: boolean,
	resultUrl: string,
	allowOwnAnswer: boolean,
	deadline: ?string,
	cycleVersion: ?number,
	stateVersion: ?number,
	lifecycleEnabled: ?boolean,
}

export type QuestionElementState = {
	id: number,
	text: string,
	answers: number[],
	isMultiple: boolean,
	totalCounter: number,
}

export type AnswerElementState = {
	id: number,
	text: string,
	counter: number,
	percent: number,
}

export type CurrentUserVotesType = Record<number, number[]>;
export type VoteCollectionType = Record<number, VoteElementState>;
export type QuestionCollectionType = Record<number, QuestionElementState>;
export type AnswerCollectionType = Record<number, AnswerElementState>;

// The revision is accepted with the snapshot; the request epoch outdates the reads started before a barrier.
export type VoteRevision = {
	entityId: number,
	cycleVersion: ?number,
	stateVersion: ?number,
	lifecycleEnabled: ?boolean,
	requestEpoch: number,
	requestId: number,
}

export type RevisionCollectionType = { [voteId: number]: VoteRevision };

export type SnapshotKindType = 'read' | 'mutation';

export type SnapshotPayload = {
	attach: JsonObject,
	requestEpoch: number,
	requestId: number,
	kind?: SnapshotKindType,
	barrier?: boolean,
}

export type SnapshotStatusType = 'applied' | 'dropped' | 'reload';

export type SnapshotResult = {
	status: SnapshotStatusType,
	voteId: ?number,
	isModeChanged: boolean,
}
