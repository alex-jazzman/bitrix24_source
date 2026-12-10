// Budget shared by text format converters, named after the unit it counts and the side it bounds.

export type ConversionBudget = {
	maxCharactersRead: number,
	maxCharactersWritten: number,
	maxTreeNodes: number,
	maxNestingLevels: number,
};

export const conversionBudget: ConversionBudget = {
	maxCharactersRead: 100_000,
	// Larger than the read budget: one source node becomes markup plus its text.
	maxCharactersWritten: 500_000,
	maxTreeNodes: 10000,
	maxNestingLevels: 64,
};
