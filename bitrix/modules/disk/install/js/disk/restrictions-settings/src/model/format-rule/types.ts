export type AddresseeType = 'user' | 'department' | 'team';

export type FormatRuleMode = 'append' | 'replace';

/**
 * Whom a rule is written for, as the list shows them. An addressee that left the portal or is of a
 * kind the portal no longer offers is kept with its rule but is not available.
 */
export type Addressee = {
	type: AddresseeType,
	id: number,
	title: string,
	avatar: string | null,
	isAvailable: boolean,
};

export type FormatRuleData = {
	id: number | null,
	addressee: Addressee | null,
	mode: FormatRuleMode,
	includeNested: boolean,
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
	savedAt: number,
};

/**
 * The rule as the editor offers it for the save. The addressee of a stored rule cannot be changed,
 * so it travels only to be matched with the stored one.
 */
export type FormatRuleDraft = {
	id: number | null,
	addressee: {
		type: AddresseeType,
		id: number,
	},
	includeNested: boolean,
	mode: FormatRuleMode,
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
	// An empty replacing rule lifts every restriction from the addressee and is saved only when asked.
	confirmEmptyReplace: boolean,
};

export type CanSaveReason = 'no-addressee' | 'empty-append';

export type CanSaveResult = {
	ok: boolean,
	reason?: CanSaveReason,
};

export type FormatRuleBreakdown = {
	fromGlobal: string[],
	own: string[],
	total: string[],
	noExtension: {
		fromGlobal: boolean,
		own: boolean,
		total: boolean,
	},
};

export type EffectivePolicyLevel = 'user' | 'team' | 'department' | 'global';

export type EffectivePolicySource = {
	kind: 'global',
} | {
	kind: 'rule',
	ruleId: number,
	addressee: Addressee,
	includeNested: boolean,
	mode: FormatRuleMode,
};

// The formats one employee may not write and the rules that decided it.
export type EffectivePolicy = {
	extensions: string[],
	blockNoExtension: boolean,
	level: EffectivePolicyLevel,
	usesGlobal: boolean,
	sources: EffectivePolicySource[],
};
