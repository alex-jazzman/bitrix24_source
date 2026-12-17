import { Dom, Event, Loc, Tag, Text } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { AirButtonStyle, Button, type ButtonOptions, ButtonState } from 'ui.buttons';

import { type LabelRuleDto, type RuleConditionDto, type RuleConditionTypeDto } from 'mail.label.core';

import { ConditionRow } from './condition-row';
import { formatRuleNumber } from './format-rule-number';

let ruleCounter = 0;

export type RuleRowOptions = {
	types: RuleConditionTypeDto[],
	rule?: LabelRuleDto | null,
	position: number,
	// A rule of a label that is being created: it travels with the label itself, so it has no button
	// of its own and nothing to be saved separately.
	isDraft?: boolean,
	onSave: (row: RuleRow) => void,
	onRemove: (row: RuleRow) => void,
};

/**
 * One rule of the label: a set of conditions joined by AND. The rule owns its rows and its own
 * saved state; the list above it owns the transport.
 */
export class RuleRow
{
	#id: number;
	#types: RuleConditionTypeDto[];
	#rows: ConditionRow[] = [];
	#position: number;
	#isDirty: boolean;
	#isDraft: boolean;
	#domId: string;
	#heldFocus: boolean = false;

	#onSave: (row: RuleRow) => void;
	#onRemove: (row: RuleRow) => void;

	#root: HTMLElement;
	#title: HTMLElement;
	#dirtyMark: HTMLElement;
	#conditionsContainer: HTMLElement;
	#errorElement: HTMLElement;
	#addConditionButton: Button;
	#saveButton: Button | null = null;
	#removeButton: Button;

	constructor(options: RuleRowOptions)
	{
		this.#types = options.types;
		this.#id = options.rule?.id ?? 0;
		this.#position = options.position;
		this.#isDraft = options.isDraft === true;
		this.#onSave = options.onSave;
		this.#onRemove = options.onRemove;
		// A rule opened from the server is saved as it stands; a rule just added is not.
		this.#isDirty = !options.rule;
		this.#domId = `mail-label-rule-${++ruleCounter}`;

		this.#title = Tag.render`<h4 class="mail-label-rule__title" id="${this.#domId}-title"></h4>`;
		this.#dirtyMark = Tag.render`<span class="mail-label-rule__dirty"></span>`;
		this.#conditionsContainer = Tag.render`<div class="mail-label-rule__conditions"></div>`;
		this.#errorElement = Tag.render`
			<div class="mail-label-rule__error" id="${this.#domId}-error" role="alert"></div>
		`;

		// The button option types declare every field required, so a partial set needs the cast.
		this.#removeButton = new Button({
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			text: Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_REMOVE') ?? '',
		} as unknown as ButtonOptions);
		Event.bind(this.#removeButton.getContainer(), 'click', (): void => this.#onRemove(this));

		this.#addConditionButton = new Button({
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			// The icon carries the action on its own: a button whose text failed to arrive still reads.
			icon: Outline.PLUS_M,
			text: Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_ADD') ?? '',
		} as unknown as ButtonOptions);
		Event.bind(this.#addConditionButton.getContainer(), 'click', (): void => this.#addCondition());

		if (!this.#isDraft)
		{
			this.#saveButton = new Button({
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE_ACCENT_1,
				text: Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_SAVE') ?? '',
			} as unknown as ButtonOptions);
			Event.bind(this.#saveButton.getContainer(), 'click', (): void => this.#onSave(this));
		}

		this.#root = Tag.render`
			<div class="mail-label-rule" role="group" aria-labelledby="${this.#domId}-title">
				<div class="mail-label-rule__header">
					${this.#title}
					${this.#dirtyMark}
				</div>
				${this.#conditionsContainer}
				${this.#errorElement}
				<div class="mail-label-rule__footer">
					${this.#addConditionButton.render()}
					${this.#saveButton ? this.#saveButton.render() : ''}
					${this.#removeButton.render()}
				</div>
			</div>
		`;

		// A rule just added opens with one blank condition: an empty rule cannot be saved anyway.
		const conditions: Array<RuleConditionDto | null> = options.rule ? options.rule.conditions : [null];
		for (const condition of conditions)
		{
			this.#rows.push(this.#createConditionRow(condition));
		}

		this.#renderConditions();
		this.#syncHeader();
	}

	getElement(): HTMLElement
	{
		return this.#root;
	}

	getRuleId(): number
	{
		return this.#id;
	}

	getConditions(): RuleConditionDto[]
	{
		return this.#rows.map((row: ConditionRow): RuleConditionDto => row.getCondition());
	}

	getConditionRows(): ConditionRow[]
	{
		return [...this.#rows];
	}

	setPosition(position: number): void
	{
		this.#position = position;
		this.#syncHeader();
		this.#applyTestIds();
	}

	/**
	 * Whether the rule holds anything the server has not been told about yet. A rule nobody has
	 * filled in holds nothing, so the blank one the constructor opens with is not a loss.
	 */
	isDirty(): boolean
	{
		return this.#isDirty && !this.isEmptyDraft();
	}

	/**
	 * A rule the server never saw and nobody filled in. The constructor opens with one so the user
	 * can start typing at once; it is neither sent nor counted as unsaved while it stays this way.
	 * A saved rule emptied by the user is not this: that is a change waiting to be sent.
	 */
	isEmptyDraft(): boolean
	{
		return this.#id === 0 && this.#rows.every((row: ConditionRow): boolean => row.isBlank());
	}

	/**
	 * The answer of the server is about the set that was sent, so the mark comes off only while the
	 * rule still holds that set: an edit made during the wait never reached the server.
	 */
	markSaved(id: number, sent: RuleConditionDto[]): void
	{
		this.#id = id;
		this.#isDirty = !this.#holdsConditions(sent);
		this.#syncHeader();
		// The rule has an id of its own from now on, so it stops being addressed by its place.
		this.#applyTestIds();
	}

	setBusy(isBusy: boolean): void
	{
		if (isBusy)
		{
			this.#heldFocus = this.#root.contains(document.activeElement);
		}

		this.#saveButton?.setState(isBusy ? ButtonState.WAITING : null);
		this.#saveButton?.setDisabled(isBusy);
		this.#removeButton.setDisabled(isBusy);

		// Disabling the button the user stands on hands the focus back to the document, so the rule
		// takes it back once the wait is over. An answer that moved the focus itself keeps it.
		if (!isBusy && this.#heldFocus && !this.#root.contains(document.activeElement))
		{
			this.#saveButton?.getContainer().focus();
		}
	}

	/**
	 * The slot for everything said about the rule as a whole: the client check before sending and
	 * the answer of the server.
	 */
	setError(message: string): void
	{
		this.#errorElement.textContent = message;
		Dom.toggleClass(this.#root, '--error', message !== '');
	}

	clearError(): void
	{
		this.setError('');
		this.#rows.forEach((row: ConditionRow): void => row.clearError());
	}

	getRemoveButtonNode(): HTMLElement
	{
		return this.#removeButton.getContainer();
	}

	/**
	 * A rule with no conditions or with an empty value is not sent: the server would only answer
	 * with what the client already knows. Everything else is left to the server check.
	 */
	validate(): boolean
	{
		if (this.#rows.length === 0)
		{
			this.setError(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_ERROR_EMPTY') ?? '');
			this.#addConditionButton.getContainer().focus();

			return false;
		}

		const empty = this.#rows.find((row: ConditionRow): boolean => row.getCondition().value === '');
		if (empty)
		{
			empty.setError(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_ERROR_EMPTY') ?? '');
			empty.focusValue();

			return false;
		}

		return true;
	}

	destroy(): void
	{
		this.#rows.forEach((row: ConditionRow): void => row.destroy());
		this.#rows = [];
		Dom.remove(this.#root);
	}

	#addCondition(): void
	{
		const row = this.#createConditionRow(null);
		this.#rows.push(row);
		this.#renderConditions();
		this.#markDirty();
		row.focus();

		LiveAnnouncer.announce(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_ADDED') ?? '');
	}

	#createConditionRow(condition: RuleConditionDto | null): ConditionRow
	{
		return new ConditionRow({
			types: this.#types,
			condition,
			ruleKey: this.#testKey(),
			position: this.#rows.length,
			onChange: (): void => this.#markDirty(),
			onEnter: this.#focusNextCondition,
			onRemove: this.#handleConditionRemove,
		});
	}

	/**
	 * Enter inside a condition goes to the next one and adds one on the last: a rule is usually built
	 * in a single run of the keyboard.
	 */
	#focusNextCondition = (row: ConditionRow): void => {
		const index = this.#rows.indexOf(row);
		if (index === -1)
		{
			return;
		}

		const next = this.#rows[index + 1];
		if (next)
		{
			next.focusValue();

			return;
		}

		this.#addCondition();
	};

	#handleConditionRemove = (row: ConditionRow): void => {
		const index = this.#rows.indexOf(row);
		if (index === -1)
		{
			return;
		}

		// The only condition is emptied instead of being taken out: a rule with no conditions cannot be
		// saved, and the row going away would move everything under it.
		if (this.#rows.length === 1)
		{
			row.clearValue();
			row.focusValue();
			LiveAnnouncer.announce(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_CLEARED') ?? '');

			return;
		}

		const title = row.getTypeTitle();
		this.#rows.splice(index, 1);
		row.destroy();
		this.#renderConditions();
		this.#markDirty();
		this.#focusAfterConditionRemoval(index);

		LiveAnnouncer.announce(
			Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_REMOVED', { '#TYPE#': title }) ?? '',
		);
	};

	/**
	 * The focus stays on the neighbouring control instead of falling back to the document.
	 */
	#focusAfterConditionRemoval(index: number): void
	{
		const neighbour = this.#rows[index] ?? this.#rows[index - 1] ?? null;

		if (neighbour)
		{
			neighbour.getRemoveButtonNode().focus();

			return;
		}

		this.#addConditionButton.getContainer().focus();
	}

	/**
	 * The rows keep their nodes, so a rebuild only re-hangs the AND separators between them.
	 */
	#renderConditions(): void
	{
		Dom.clean(this.#conditionsContainer);

		this.#rows.forEach((row: ConditionRow, index: number): void => {
			if (index > 0)
			{
				Dom.append(this.#renderSeparator(), this.#conditionsContainer);
			}

			Dom.append(row.getElement(), this.#conditionsContainer);
		});

		this.#syncRemoveMode();
		this.#applyTestIds();
	}

	/**
	 * With one condition left its cross empties the row, with more it takes the row out.
	 */
	#syncRemoveMode(): void
	{
		const isClear = this.#rows.length === 1;

		this.#rows.forEach((row: ConditionRow): void => row.setRemoveMode(isClear));
	}

	#renderSeparator(): HTMLElement
	{
		return Tag.render`
			<div class="mail-label-rule__separator" aria-hidden="true">
				${Text.encode(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_AND') ?? '')}
			</div>
		`;
	}

	#holdsConditions(conditions: RuleConditionDto[]): boolean
	{
		const current = this.getConditions();

		return current.length === conditions.length
			&& current.every((condition: RuleConditionDto, index: number): boolean => {
				return condition.type === conditions[index].type && condition.value === conditions[index].value;
			});
	}

	#markDirty(): void
	{
		this.#isDirty = true;
		this.#syncHeader();
	}

	#syncHeader(): void
	{
		this.#title.textContent = Loc.getMessage(
			'MAIL_LABEL_FORM_CONTROLS_RULE_TITLE',
			{ '#NUMBER#': formatRuleNumber(this.#position + 1) },
		) ?? '';
		// In a label being created every rule is unsaved, so the mark says nothing there: it belongs to
		// the form where a rule is saved by a button of its own.
		// The same notion the form asks about: a rule nobody filled in has nothing to be unsaved, so the
		// blank rule the block opens with must not claim otherwise.
		this.#dirtyMark.textContent = this.isDirty() && !this.#isDraft
			? Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_UNSAVED') ?? ''
			: '';
	}

	/**
	 * A rule the server already knows is addressed by its id: removing a neighbour renumbers the list,
	 * and a stamp built from the place would then point at another rule. A rule never saved has nothing
	 * but its place to be addressed by.
	 */
	#testKey(): string
	{
		return this.#id > 0 ? `id-${this.#id}` : String(this.#position);
	}

	#applyTestIds(): void
	{
		const key = this.#testKey();

		Dom.attr(this.#root, 'data-testid', `label-form-rule-${key}`);
		Dom.attr(this.#title, 'data-testid', `label-form-rule-${key}-title`);
		Dom.attr(this.#dirtyMark, 'data-testid', `label-form-rule-${key}-unsaved`);
		Dom.attr(this.#errorElement, 'data-testid', `label-form-rule-${key}-error`);
		Dom.attr(this.#removeButton.getContainer(), 'data-testid', `label-form-rule-${key}-remove`);
		if (this.#saveButton)
		{
			Dom.attr(this.#saveButton.getContainer(), 'data-testid', `label-form-rule-${key}-save`);
		}
		Dom.attr(
			this.#addConditionButton.getContainer(),
			'data-testid',
			`label-form-rule-${key}-condition-add`,
		);

		// The rows of the rule are addressed inside its key, so a rule that changed key re-keys them.
		this.#rows.forEach((row: ConditionRow, index: number): void => row.setKey(key, index));
	}
}
