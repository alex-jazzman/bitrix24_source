/* eslint-disable */
type ColorSelectOptions = {
	container: HTMLElement;
	value?: string;
};

type RuleListOptions = {
	container: HTMLElement;
	labelId: number;
	onRulesLoaded?: (hasSavedRules: boolean) => void;
};

type ErrorResponse = {
	errors?: Array<{
		message?: string;
		code?: string;
		customData?: {
			ruleIndex?: number;
		} | null;
	}>;
};

declare namespace BX.Mail.Label.FormControls {
	class ColorSelect {
		constructor(options: ColorSelectOptions);
		getValue(): string;
		/**
		 * The palette popup lives outside the container the widget was given, so nobody but the widget
		 * can take it off the screen.
		 */
		destroy(): void;
	}

	/**
	 * The rule constructor of a label: reads the rules and the condition catalog of the server, keeps
	 * the rule rows and owns every request about them.
	 */
	class RuleList {
		constructor(options: RuleListOptions);
		/**
		 * The rules of a label that is being created: the form sends them together with the label, so
		 * they are read out of the rows rather than out of the server.
		 *
		 * @return Sets of conditions, one per rule.
		 */
		getDraftRules(): BX.Mail.Label.Core.RuleConditionDto[][];
		/**
		 * Whether the block holds a rule at all: the blank row the constructor opens with is not one.
		 * A form that hides the block behind a switch asks before turning it off, so rules already
		 * written do not stop being applied while the interface claims they are off.
		 */
		hasRules(): boolean;
		/**
		 * Resets unsaved rule rows unless the block contains rules already persisted on the server.
		 */
		resetDraftRules(): void;
		/**
		 * Checks every rule before the form sends them, and stops at the first one that fails so the
		 * user is sent to one place and not to a list of them.
		 */
		validateDraftRules(): boolean;
		/**
		 * The answer of the server about a label created together with its rules: it names the rule it is
		 * about, so the message lands on that rule and not on the form as a whole.
		 */
		showServerError(response: ErrorResponse): boolean;
		/**
		 * A rule is sent by its own button, so anything typed and not sent goes away with the form: the
		 * owner of the form asks this before it takes the constructor off the screen.
		 */
		hasUnsavedRules(): boolean;
		/**
		 * The slot for what concerns the whole constructor rather than a single rule.
		 */
		setError(message: string): void;
		clearError(): void;
		/**
		 * The rows carry menus whose popups live outside the container the widget was given, so nobody
		 * but the widget can take them off the screen.
		 */
		destroy(): void;
	}
}
