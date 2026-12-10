/**
 * The shapes of the private rules controller as they travel. They stop at the mapping of this
 * service: what the section holds is the model.
 */
export type AddresseeDto = {
	type: string,
	id: number,
	includeNested: boolean,
	title: string,
	avatar: string | null,
	isAvailable: boolean,
};

export type RuleDto = {
	id: number,
	addressee: AddresseeDto,
	mode: string,
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
	savedAt: number,
};

export type RuleListResponseDto = {
	items: RuleDto[],
	total: number,
};

export type RuleResponseDto = {
	rule: RuleDto,
};

// The id travels only for a stored rule: a rule without one is created.
export type RuleDraftDto = {
	id?: number,
	addressee: {
		type: string,
		id: number,
		includeNested: boolean,
	},
	mode: string,
	extensions: string[],
	presets: string[],
	blockNoExtension: boolean,
	confirmEmptyReplace: boolean,
};

export type EffectivePolicySourceDto = {
	kind: string,
	ruleId?: number,
	addressee?: AddresseeDto,
	mode?: string,
};

export type EffectivePolicyResponseDto = {
	extensions: string[],
	blockNoExtension: boolean,
	level: string,
	usesGlobal: boolean,
	sources: EffectivePolicySourceDto[],
};

/**
 * What a refusal names besides its own text: the rule it ran into, the items the server did not
 * take, why the addressee was refused and the limit the portal reached.
 */
export type FormatRuleErrorDto = {
	ruleId?: number,
	reason?: string,
	limit?: number,
	extensions?: string[],
	presets?: string[],
	availability?: string,
};
