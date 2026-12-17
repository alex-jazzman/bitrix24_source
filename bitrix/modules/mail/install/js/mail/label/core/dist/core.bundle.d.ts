/* eslint-disable */
type LabelDto = {
	id: number;
	name: string;
	mailboxId: number;
	sort: number;
	unread: number;
	color: string;
};

type RuleConditionDto = {
	type: string;
	value: string;
};

type LabelRuleDto = {
	id: number;
	labelId: number;
	conditions: RuleConditionDto[];
};

type RuleConditionTypeDto = {
	type: string;
	valueType: RuleConditionValueType;
	title: string;
	hint: string;
};

type RuleConditionValueType = 'email' | 'domain' | 'string' | 'bool';

type LabelCounters = {
	[labelId: string]: number;
};

declare namespace BX.Mail.Label.Core {
	const apiClient: ApiClient;

	class ApiClient {
		list(mailboxId?: number | null): Promise<LabelDto[]>;
		messageLabels(id: string): Promise<number[]>;
		commonMessageLabels(ids: string[]): Promise<number[]>;
		/**
		 * An empty color means the default one. A label may be created together with its rules: they are
		 * written with it in one go, so a label carrying rules never appears without them.
		 */
		add(name: string, mailboxId?: number, color?: string, rules?: RuleConditionDto[][]): Promise<LabelDto>;
		update(id: number, name: string, color?: string | null): Promise<LabelDto>;
		delete(id: number): Promise<void>;
		assign(labelIds: number[], ids: string[]): Promise<string[]>;
		unassign(labelIds: number[], ids: string[]): Promise<string[]>;
		rules(labelId: number): Promise<LabelRuleDto[]>;
		saveRule(labelId: number, conditions: RuleConditionDto[], id?: number): Promise<LabelRuleDto>;
		deleteRule(id: number): Promise<void>;
		ruleConditionTypes(): Promise<RuleConditionTypeDto[]>;
	}

	/**
	 * The one indicator every surface showing a label draws next to its name. Decorative on purpose:
	 * the name stays in place, so the color never becomes the only thing telling labels apart.
	 */
	function renderColorIndicator(code: string): HTMLElement;

	class LabelCollection {
		constructor(labels?: LabelDto[]);
		setAll(labels: LabelDto[]): void;
		getAll(): LabelDto[];
		getById(id: number): LabelDto | null;
		upsert(label: LabelDto): void;
		remove(id: number): void;
		updateCounters(counters: LabelCounters): void;
		isEmpty(): boolean;
	}

	const DEFAULT_LABEL_COLOR: string;

	function getLabelColorCodes(): string[];

	function getLabelColorPhraseKey(code: string): string;

	function resolveLabelColor(code: string): string;
}
