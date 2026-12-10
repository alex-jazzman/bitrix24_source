export type Block = {
	items: Array<Item>;
};

export type ItemType = 'delimiter' | 'title' | 'description' | 'constant';
export type ConstantType = 'string' | 'int' | 'user' | 'file' | 'time' | 'date' | 'datetime' | 'bool';
export type DelimiterType = 'line';

export type ConstantValueRule = {
	Min?: number;
	Max?: number;
	MaxLength?: number;
};

// The value rule lives next to the settings the other constant types declare for themselves.
export type ConstantSettings = {
	ValueRule?: ConstantValueRule;
	visibleWhen?: VisibilityCondition;
	[key: string]: mixed;
};

/**
 * Condition under which the item is shown, authored in the template: the item appears once the leading
 * constant is filled, or filled with the exact value the condition names.
 */
export type VisibilityCondition = {
	constantId: string;
	state?: 'filled' | 'equals';
	value?: string | number;
};

export type Item = {
	itemType: ItemType;
};

export type DelimiterItem = Item & {
	delimiterType: DelimiterType;
};

export type TitleItem = Item & {
	text: string;
};

export type TitleIconItem = Item & {
	text: string;
	icon: string;
};

export type DescriptionItem = Item & {
	text: string;
};

export type ConstantItem = Item & {
	id: string;
	name: string;
	constantType: string;
	multiple: boolean;
	default: string;
	description: string;
	required: boolean;
	options: { [string]: string };
	settings: ConstantSettings;
};

export type SetupTemplateData = {
	templateName: ?string,
	templateDescription: ?string,
	templateId: number,
	instanceId: string,
	blocks: ?Array<Block>,
	userId: number,
};

/**
 * Repeated needs_review payload for the callback fill flow: the blocks to
 * re-render (already prefilled with the values the server echoed) plus the
 * constant codes the server still reports as missing (`requiredConstants`) or
 * invalid (`invalidConstants`), so the form can highlight fields and explain
 * why the panel stayed open.
 */
export type FieldsSubmitReview = {
	blocks: Array<Block>,
	requiredConstants?: Array<string>,
	invalidConstants?: Array<string>,
};
