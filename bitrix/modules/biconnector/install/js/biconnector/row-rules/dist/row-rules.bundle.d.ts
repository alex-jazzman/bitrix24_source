/* eslint-disable */
declare global {
	namespace BX.BIConnector {
		/**
		 * The window of a rule over ui.system.dialog: it creates a rule or edits the one with the given ID.
		 * The dialog is shown once the rule and its tables are loaded; a failure of the save keeps the window and the input.
		 */
		class RowRulePopup {
			static open(params?: RowRulePopupParams): RowRulePopup;
			constructor(params: RowRulePopupParams);
			close(): void;
		}

		/**
		 * Actions of the main.ui.grid of the row rules: the create button and the row menu call it.
		 * The grid is reloaded after a rule is saved or deleted; there is no optimistic update.
		 */
		class RowRulesGrid {
			static Instance: RowRulesGrid | null;
			constructor(params: RowRulesGridParams);
			/**
			 * Without the right or the feature the page answers a request of the grid with its own state instead of the grid:
			 * then the whole page is shown anew, the same as on its load.
			 */
			bindGridEvents(): void;
			create(): RowRulePopup;
			open(id: number): RowRulePopup;
			copy(id: number): RowRulePopup;
			/**
			 * An unused rule is deleted at once. A used one is deleted after the user confirms the cells it is removed from:
			 * the server answers with them and a token, the token deletes it. A failure offers a retry unless it is a refusal.
			 */
			remove(id: number, confirmToken?: string): Promise<void>;
			/**
			 * The author cell puts its author into the filter or takes them out of it, as the other grids of the workplace do.
			 */
			handleCreatedByClick(user: UserCellPayload): void;
			/**
			 * The same for the user who changed a rule last.
			 */
			handleUpdatedByClick(user: UserCellPayload): void;
			reload(onUpdated?: () => void): void;
		}
	}
}

type RowRulePopupParams = {
	id?: number;
	tableCode?: string;
	copyOf?: number;
	onSaved?: (rule: Rule) => void;
	onGone?: () => void;
	onDenied?: () => void;
};

type Rule = {
	id: number;
	tableCode: string;
	tableName: string;
	fieldCode: string;
	fieldName: string;
	fieldType: FieldType | null;
	fieldKind: FieldKind | null;
	values: RuleValue[];
	description: string;
	isUsed: boolean;
	usageCount: number;
	isReadOnly: boolean;
	createdBy: RuleUser;
	updatedBy: RuleUser;
	dateCreate: string;
	dateModify: string;
};

type FieldType = 'int' | 'double' | 'string' | 'date' | 'datetime';

type FieldKind = '' | 'employee' | 'department' | 'dictionary';

type RuleValue = {
	type: 'token';
	code: string;
	title: string;
} | {
	type: 'constant';
	value: string;
	title: string;
} | {
	type: 'department';
	value: string;
	subtree: boolean;
	title: string;
};

type RuleUser = {
	id: number;
	name: string;
};

type RowRulesGridParams = {
	gridId: string;
	reloadPage?: () => void;
};

/**
 * The payload of a user cell of the grid: a click on a user marked in the filter takes them out of it.
 */
type UserCellPayload = {
	ID: number;
	TITLE: string;
	IS_FILTERED: boolean;
};

export {};
