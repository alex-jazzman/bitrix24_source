export type VoteValueType = 'like' | 'dislike';

export const VoteValue: {[VoteValueType]: VoteValueType} = {
	like: 'like',
	dislike: 'dislike',
};

export type RegenerateDecisionType = 'accepted' | 'ignored' | 'error';

// API-01: the verdict the aiassistant subscriber returned for a single repeat attempt.
export const RegenerateDecision: {[RegenerateDecisionType]: RegenerateDecisionType} = {
	accepted: 'accepted',
	ignored: 'ignored',
	error: 'error',
};

// aiassistant notifies the user about a limit itself, so this reason stays silent on our side
export const RegenerateErrorReason = Object.freeze({
	limit: 'limit',
});
