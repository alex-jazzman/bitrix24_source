import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button, type ButtonOptions, ButtonState } from 'ui.buttons';

import { apiClient, type LabelRuleDto, type RuleConditionDto, type RuleConditionTypeDto } from 'mail.label.core';

import { type ConditionRow } from './condition-row';
import { formatRuleNumber } from './format-rule-number';
import { RuleRow } from './rule-row';

import './css/rule-list.css';

// The domain codes of mail.labelrule: the answer says which slot its message belongs to.
const ERROR_ACCESS_DENIED = 'ACCESS_DENIED';
const ERROR_CONDITION_UNKNOWN = 'RULE_CONDITION_UNKNOWN';
const ERROR_CONDITION_INVALID = 'RULE_CONDITION_INVALID';

type ErrorResponse = {
	errors?: Array<{ message?: string, code?: string, customData?: { ruleIndex?: number } | null }>,
};

export type RuleListOptions = {
	container: HTMLElement,
	// A label that does not exist yet has no id: rules become available once it is saved.
	labelId: number,
	// Reports saved rules after loading, saving or deleting so the form can keep its switch in sync.
	onRulesLoaded?: (hasSavedRules: boolean) => void,
};

/**
 * The rule constructor of a label: reads the rules and the condition catalog of the server, keeps
 * the rule rows and owns every request about them.
 */
export class RuleList
{
	#labelId: number;
	// A label that does not exist yet: its rules are kept here and travel with the label itself.
	#isDraft: boolean;
	#types: RuleConditionTypeDto[] = [];
	#rows: RuleRow[] = [];
	#isLoading: boolean = false;
	#isLoadFailed: boolean = false;
	#retryHeldFocus: boolean = false;
	#onRulesLoaded: ((hasSavedRules: boolean) => void) | null = null;

	#root: HTMLElement;
	#itemsContainer: HTMLElement;
	#logicElement: HTMLElement;
	#stateElement: HTMLElement;
	#errorElement: HTMLElement;
	#retryContainer: HTMLElement;
	#footer: HTMLElement;
	#addButton: Button;
	#retryButton: Button;

	constructor(options: RuleListOptions)
	{
		this.#labelId = options.labelId;
		this.#isDraft = options.labelId <= 0;
		this.#onRulesLoaded = Type.isFunction(options.onRulesLoaded) ? options.onRulesLoaded : null;

		this.#logicElement = Tag.render`<div class="mail-label-rule-list__logic"></div>`;
		this.#stateElement = Tag.render`
			<div class="mail-label-rule-list__state" data-testid="label-form-rules-state"></div>
		`;
		this.#itemsContainer = Tag.render`<div class="mail-label-rule-list__items"></div>`;
		this.#errorElement = Tag.render`
			<div class="mail-label-rule-list__error" role="alert" data-testid="label-form-rules-error"></div>
		`;
		this.#retryContainer = Tag.render`<div class="mail-label-rule-list__retry"></div>`;

		// The button option types declare every field required, so a partial set needs the cast.
		this.#addButton = new Button({
			useAirDesign: true,
			// A whole new rule is the heavier of the two additions, and outline says so next to the
			// plain link that adds a condition inside a card. The plus stays with that link alone.
			style: AirButtonStyle.OUTLINE,
			text: Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_ADD') ?? '',
			dataset: { testid: 'label-form-rules-add' },
		} as unknown as ButtonOptions);
		// A rule cannot be built before the condition catalog arrives; the state line says so meanwhile.
		this.#addButton.setDisabled(true);
		Event.bind(this.#addButton.getContainer(), 'click', (): void => this.#addRule());

		this.#retryButton = new Button({
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE_ACCENT_1,
			text: Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_RETRY') ?? '',
			dataset: { testid: 'label-form-rules-retry' },
		} as unknown as ButtonOptions);
		Event.bind(this.#retryButton.getContainer(), 'click', (): void => this.#load(true));

		this.#footer = Tag.render`
			<div class="mail-label-rule-list__footer">
				${this.#addButton.render()}
			</div>
		`;

		this.#root = Tag.render`
			<div class="mail-label-rule-list" data-testid="label-form-rules">
				<h3 class="mail-label-rule-list__title">
					${Text.encode(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_TITLE') ?? '')}
				</h3>
				${this.#logicElement}
				${this.#stateElement}
				${this.#errorElement}
				${this.#retryContainer}
				${this.#itemsContainer}
			</div>
		`;

		Dom.append(this.#root, options.container);
		Dom.append(this.#footer, this.#root);
		this.#load();
	}

	/**
	 * The rules of a label that is being created: the form sends them together with the label, so
	 * they are read out of the rows rather than out of the server.
	 *
	 * @return Sets of conditions, one per rule.
	 */
	getDraftRules(): RuleConditionDto[][]
	{
		return this.#sentRows().map((row: RuleRow): RuleConditionDto[] => row.getConditions());
	}

	/**
	 * Whether the block holds a rule at all: the blank row the constructor opens with is not one.
	 * A form that hides the block behind a switch asks before turning it off, so rules already
	 * written do not stop being applied while the interface claims they are off.
	 */
	hasRules(): boolean
	{
		return this.#sentRows().length > 0;
	}

	/**
	 * Resets unsaved rule rows unless the block contains rules already persisted on the server.
	 */
	resetDraftRules(): void
	{
		if (this.#hasSavedRules())
		{
			return;
		}

		this.clearError();
		this.#rows.forEach((row: RuleRow): void => {
			row.destroy();
		});
		this.#rows = [];
		this.#ensureRow();
		this.#renderRows();
		this.#syncState();
	}

	/**
	 * Checks every rule before the form sends them, and stops at the first one that fails so the
	 * user is sent to one place and not to a list of them.
	 */
	validateDraftRules(): boolean
	{
		this.clearError();

		return this.#rows.every((row: RuleRow): boolean => {
			row.clearError();

			return row.isEmptyDraft() || row.validate();
		});
	}

	/**
	 * The answer of the server about a label created together with its rules: it names the rule it is
	 * about, so the message lands on that rule and not on the form as a whole.
	 */
	showServerError(response: ErrorResponse): boolean
	{
		const index = response?.errors?.[0]?.customData?.ruleIndex;
		// The number is a place in the set that was sent, and the blank rules were left out of it.
		const row = Type.isNumber(index) ? this.#sentRows()[index] : undefined;
		if (!row)
		{
			return false;
		}

		this.#showError(row, response);

		return true;
	}

	/**
	 * A rule is sent by its own button, so anything typed and not sent goes away with the form: the
	 * owner of the form asks this before it takes the constructor off the screen.
	 */
	hasUnsavedRules(): boolean
	{
		return this.#rows.some((row: RuleRow): boolean => row.isDirty());
	}

	/**
	 * The rules the form has anything to say about: the blank one the constructor opens with is not
	 * one of them.
	 */
	#sentRows(): RuleRow[]
	{
		return this.#rows.filter((row: RuleRow): boolean => !row.isEmptyDraft());
	}

	#hasSavedRules(): boolean
	{
		return this.#rows.some((row: RuleRow): boolean => row.getRuleId() > 0);
	}

	/**
	 * The slot for what concerns the whole constructor rather than a single rule.
	 */
	setError(message: string): void
	{
		// The reason a load did not go through, and the way back into it, belong to that load and stay
		// until the block is read. Everything else said here is about an action - saving a rule, removing
		// one, the form checking itself before it saves - and none of those have anything to reload. A
		// message about an action must not take the last way into the block with it.
		if (this.#isLoadFailed)
		{
			return;
		}

		this.#setErrorText(message);
	}

	clearError(): void
	{
		this.setError('');
	}

	/**
	 * The rows carry menus whose popups live outside the container the widget was given, so nobody
	 * but the widget can take them off the screen.
	 */
	destroy(): void
	{
		this.#rows.forEach((row: RuleRow): void => row.destroy());
		this.#rows = [];
		Dom.remove(this.#root);
	}

	/**
	 * Reads what the block is built out of. A second call while the first one is still on its way is
	 * dropped: two answers would append the rules of the label twice.
	 */
	#load(isRetry: boolean = false): void
	{
		if (this.#isLoading)
		{
			return;
		}

		this.#isLoading = true;
		this.#isLoadFailed = false;
		// The reason goes away while the block is being read again, so the next one is announced even
		// when it repeats the previous one word for word.
		this.#setErrorText('');
		// Read before the button goes out: disabling the control the user stands on hands the focus back
		// to the document.
		this.#retryHeldFocus = isRetry && this.#retryButton.getContainer().contains(document.activeElement);
		this.#retryButton.setState(isRetry ? ButtonState.WAITING : null);
		this.#retryButton.setDisabled(isRetry);
		this.#stateElement.textContent = Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOADING') ?? '';

		if (isRetry)
		{
			LiveAnnouncer.announce(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOADING') ?? '');
		}

		// A label that does not exist yet has no rules to ask about, but the catalog of conditions is
		// the same for it as for any other.
		const rulesRequest: Promise<LabelRuleDto[]> = this.#isDraft
			? Promise.resolve([])
			: apiClient.rules(this.#labelId);

		Promise.all([apiClient.ruleConditionTypes(), rulesRequest])
			.then(([types, rules]: [RuleConditionTypeDto[], LabelRuleDto[]]): void => {
				this.#types = types;
				rules.forEach((rule: LabelRuleDto): void => {
					this.#appendRow(rule);
				});
				this.#ensureRow();
				this.#showRetry(false);
				this.#onRulesLoaded?.(this.#hasSavedRules());

				if (isRetry)
				{
					LiveAnnouncer.announce(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOADED') ?? '');
				}
			})
			.catch((response: ErrorResponse): void => {
				this.#isLoadFailed = true;
				this.#setErrorText(this.#extractError(response));
				this.#showRetry(true);
			})
			.finally((): void => {
				this.#isLoading = false;
				this.#retryButton.setState(null);
				this.#retryButton.setDisabled(false);
				this.#syncState();

				if (isRetry)
				{
					this.#focusAfterRetry();
				}
			});
	}

	#setErrorText(message: string): void
	{
		this.#errorElement.textContent = message;
		Dom.toggleClass(this.#root, '--error', message !== '');
	}

	#showRetry(isVisible: boolean): void
	{
		if (isVisible)
		{
			Dom.append(this.#retryButton.getContainer(), this.#retryContainer);

			return;
		}

		Dom.remove(this.#retryButton.getContainer());
	}

	/**
	 * The button was disabled while the request was on its way, so the focus it held went back to the
	 * document. It is taken back only if it is still there: a user who moved on to another field of the
	 * form meanwhile keeps the place they chose. A load that went through takes the focus to the way
	 * into the block, a load that did not puts it back on the button the user pressed.
	 */
	#focusAfterRetry(): void
	{
		const active = document.activeElement;
		if (!this.#retryHeldFocus || (active !== null && active !== document.body))
		{
			return;
		}

		const retry = this.#retryButton.getContainer();

		if (retry.isConnected)
		{
			retry.focus();

			return;
		}

		this.#addButton.getContainer().focus();
	}

	/**
	 * A label with no rules opens on a blank one instead of on a line saying there are none: the user
	 * came here to build a rule, and an empty block says nothing about how.
	 */
	#ensureRow(): void
	{
		if (this.#rows.length === 0)
		{
			this.#appendRow(null);
		}
	}

	#addRule(): void
	{
		this.clearError();

		const row = this.#appendRow(null);
		this.#syncState();
		row.getConditionRows()[0]?.focus();

		LiveAnnouncer.announce(
			Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_ADDED', {
				'#NUMBER#': formatRuleNumber(this.#rows.length),
			}) ?? '',
		);
	}

	#appendRow(rule: LabelRuleDto | null): RuleRow
	{
		const row = new RuleRow({
			types: this.#types,
			rule,
			position: this.#rows.length,
			isDraft: this.#isDraft,
			onSave: this.#handleSave,
			onRemove: this.#handleRemove,
		});

		this.#rows.push(row);
		this.#renderRows();

		return row;
	}

	#handleSave = (row: RuleRow): void => {
		this.clearError();
		row.clearError();

		if (!row.validate())
		{
			return;
		}

		row.setBusy(true);

		const sent = row.getConditions();

		apiClient.saveRule(this.#labelId, sent, row.getRuleId())
			.then((rule: LabelRuleDto): void => {
				row.markSaved(rule.id, sent);
				this.#onRulesLoaded?.(this.#hasSavedRules());
				LiveAnnouncer.announce(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_SAVED') ?? '');
			})
			.catch((response: ErrorResponse): void => {
				this.#showError(row, response);
			})
			.finally((): void => {
				row.setBusy(false);
			});
	};

	#handleRemove = (row: RuleRow): void => {
		this.clearError();
		row.clearError();

		const ruleId = row.getRuleId();
		if (ruleId === 0)
		{
			this.#dropRow(row);

			return;
		}

		row.setBusy(true);

		apiClient.deleteRule(ruleId)
			.then((): void => {
				this.#dropRow(row);
			})
			.catch((response: ErrorResponse): void => {
				this.#showError(row, response);
				row.setBusy(false);
			});
	};

	#dropRow(row: RuleRow): void
	{
		const index = this.#rows.indexOf(row);
		if (index === -1)
		{
			return;
		}

		this.#rows.splice(index, 1);
		row.destroy();
		this.#rows.forEach((rest: RuleRow, position: number): void => rest.setPosition(position));

		const wasLast = this.#rows.length === 0;
		this.#ensureRow();
		this.#renderRows();

		if (wasLast)
		{
			this.#rows[0]?.getConditionRows()[0]?.focus();
		}
		else
		{
			this.#focusAfterRemoval(index);
		}

		this.#syncState();
		this.#onRulesLoaded?.(this.#hasSavedRules());

		LiveAnnouncer.announce(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_REMOVED') ?? '');
	}

	/**
	 * The focus stays on the neighbouring control instead of falling back to the document.
	 */
	#focusAfterRemoval(index: number): void
	{
		const neighbour = this.#rows[index] ?? this.#rows[index - 1] ?? null;

		if (neighbour)
		{
			neighbour.getRemoveButtonNode().focus();

			return;
		}

		this.#addButton.getContainer().focus();
	}

	/**
	 * Rules are joined by OR, and nothing but this separator says so: a form that shows two rules and
	 * no relation between them reads as one rule broken in half.
	 */
	#renderRows(): void
	{
		Dom.clean(this.#itemsContainer);

		this.#rows.forEach((row: RuleRow, index: number): void => {
			Dom.append(row.getElement(), this.#itemsContainer);
		});

		this.#syncLogic();
	}

	#syncLogic(): void
	{
		const lines = [];
		if (this.#rows.length > 0)
		{
			const allLogic = Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOGIC_ALL') ?? '';
			const needsSeparator = this.#rows.length > 1 && !/[.!?…]$/u.test(allLogic);

			lines.push(needsSeparator ? `${allLogic}.` : allLogic);
		}

		if (this.#rows.length > 1)
		{
			lines.push(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOGIC_ANY') ?? '');
		}

		this.#logicElement.textContent = lines.join(' ');
	}

	#syncState(): void
	{
		// Without a condition catalog there is nothing to build a rule out of, and the load error
		// right above the button says why.
		const hasTypes = this.#types.length > 0;
		this.#addButton.setDisabled(!hasTypes);

		// The line carried the load and, before that, the absence of rules; the block now opens on a
		// blank rule, so there is nothing left for it to say once the load is over.
		this.#stateElement.textContent = '';

		this.#syncLogic();
	}

	/**
	 * The answer of the server lands where the user can act on it. A condition gets the message only
	 * when it is beyond doubt the one the server means: the answer carries no number of its own, and
	 * a wrongly marked row sends the user to fix a value that is fine.
	 */
	#showError(row: RuleRow, response: ErrorResponse): void
	{
		const message = this.#extractError(response);
		const code = response?.errors?.[0]?.code ?? '';

		// Nothing said about the label as a whole belongs to a single rule.
		if (code === ERROR_ACCESS_DENIED)
		{
			this.setError(message);

			return;
		}

		const suspect = this.#suspectCondition(row, code);
		if (suspect === null)
		{
			row.setError(message);

			return;
		}

		if (code === ERROR_CONDITION_UNKNOWN)
		{
			suspect.setTypeError(message);
			suspect.focus();

			return;
		}

		suspect.setError(message);
		suspect.focusValue();
	}

	/**
	 * The server checks the conditions in the order they were sent and stops at the first one it
	 * rejects, so a type outside the catalog is exactly the condition it named. A rejected value
	 * cannot be told apart the same way - the client would have to repeat the checks of the server -
	 * so it is claimed only by a rule that has nowhere else to point.
	 */
	#suspectCondition(row: RuleRow, code: string): ConditionRow | null
	{
		const rows = row.getConditionRows();

		if (code === ERROR_CONDITION_UNKNOWN)
		{
			return rows.find((condition: ConditionRow): boolean => !this.#isKnownType(condition)) ?? null;
		}

		return code === ERROR_CONDITION_INVALID && rows.length === 1 ? rows[0] : null;
	}

	#isKnownType(condition: ConditionRow): boolean
	{
		const code = condition.getCondition().type;

		return this.#types.some((type: RuleConditionTypeDto): boolean => type.type === code);
	}

	#extractError(response: ErrorResponse): string
	{
		return response?.errors?.[0]?.message
			|| (Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_ERROR_GENERIC') ?? '');
	}
}
