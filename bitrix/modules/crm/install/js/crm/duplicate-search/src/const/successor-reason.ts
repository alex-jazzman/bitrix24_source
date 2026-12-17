// Which of the four ranked signals decided a group's proposed successor. The server sends the
// bare category and never a sentence: wording the explanation for the person using the tool is
// this side's job.
//
// The signals are weighed in this order and never re-ordered: fullness ("что потеряем"), history
// ("чем обросла"), freshness ("какой пользуются"), age (breaks any remaining tie). The reason that
// travels is the first signal on which the winner actually differs from its closest competitor,
// not merely whichever comparison ran last (`SuccessorPicker::decisiveReason()`).
export const SuccessorReason = Object.freeze({
	Fullness: 'fullness',
	History: 'history',
	Freshness: 'freshness',
	Age: 'age',
});

export type SuccessorReasonValue = typeof SuccessorReason[keyof typeof SuccessorReason];

// The wording is deliberately relative to the closest competitor rather than to the whole group,
// because that is what the server actually compared: only `Fullness` is a true superlative over
// every member (the ranking sorts by fullness first), the other three separate the winner from the
// runner-up alone.
export const SuccessorReasonLangKey: Readonly<Record<SuccessorReasonValue, string>> = Object.freeze({
	[SuccessorReason.Fullness]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FULLNESS',
	[SuccessorReason.History]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_HISTORY',
	[SuccessorReason.Freshness]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FRESHNESS',
	[SuccessorReason.Age]: 'CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_AGE',
});
