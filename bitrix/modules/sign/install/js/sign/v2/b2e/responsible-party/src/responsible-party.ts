import { Dom, Loc, Tag, Text, Type } from 'main.core';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox';
import { Input, InputSize } from 'ui.system.input';

import { RepresentativeSelector } from 'sign.v2.b2e.representative-selector';
import { EntityType } from 'sign.type';

import { type ResponsiblePartyOptions, type ResponsiblePartyValue } from './types';

import './style.css';

const errorClass = '--error';
const requiredClass = '--required';

/**
 * The responsible does the work after the decision of the representative, so a role is allowed here
 * and is resolved into a person when the document is sent. The task term is counted in days.
 */
export class ResponsibleParty
{
	#selector: RepresentativeSelector;
	#taskCheckbox: Checkbox;
	#deadlineInput: Input;
	#taskEnabled: boolean = false;
	#container: HTMLElement;
	#title: HTMLElement;
	#selectorContainer: HTMLElement;
	#deadline: HTMLElement;
	#error: HTMLElement | null = null;

	constructor(options: ResponsiblePartyOptions = {})
	{
		this.#selector = new RepresentativeSelector({
			roleEnabled: true,
			isDescriptionVisible: false,
			isMenuButtonVisible: false,
			excludedEntityList: [],
			context: options.context ?? 'sign_b2e_responsible_party_selector',
			onSelect: () => this.#hideError(),
			onDelete: () => {},
			onHide: () => {},
		});
		this.#taskCheckbox = new Checkbox({
			size: CheckboxSize.Md,
			attributes: { id: `sign-b2e-responsible-party-task-${Text.getRandom()}` },
			onChange: ({ checked }: { checked: boolean }) => this.#setTaskEnabled(checked),
		});
		this.#deadlineInput = new Input({
			type: 'number',
			size: InputSize.Md,
			label: Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_DEADLINE_LABEL') ?? '',
			dataTestId: 'sign-b2e-responsible-party-deadline-input',
		});

		this.#title = Tag.render`
			<p class="sign-b2e-settings__item_title sign-b2e-responsible-party__title">
				${Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_TITLE')}
			</p>
		`;
		this.#selectorContainer = Tag.render`
			<div class="sign-b2e-responsible-party__selector">
				${this.#selector.getLayout()}
			</div>
		`;
		this.#deadline = this.#renderDeadline();
		this.#container = this.#render();
		this.#refreshTaskState();
	}

	getLayout(): HTMLElement
	{
		return this.#container;
	}

	#render(): HTMLElement
	{
		return Tag.render`
			<div class="sign-b2e-settings__item --responsible" data-testid="sign-b2e-responsible-party">
				${this.#title}
				${this.#selectorContainer}
				<p class="sign-b2e-responsible-party__description">
					${Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_DESCRIPTION')}
				</p>
				${this.#renderTask()}
				${this.#deadline}
			</div>
		`;
	}

	load(value: ResponsiblePartyValue): void
	{
		if (Type.isInteger(value.entityId) && value.entityId > 0)
		{
			this.#selector.load(value.entityId, value.entityType ?? EntityType.USER);
		}

		const taskDeadlineDays = this.#normalizeDeadline(value.taskDeadlineDays);
		this.#deadlineInput.setValue(Type.isNull(taskDeadlineDays) ? '' : String(taskDeadlineDays));
		this.#taskCheckbox.setChecked(value.taskEnabled === true);
		this.#setTaskEnabled(value.taskEnabled === true);
	}

	reset(): void
	{
		this.#selector.onSelectorItemDeselectedHandler();
		this.#deadlineInput.setValue('');
		this.#taskCheckbox.setChecked(false);
		this.#setTaskEnabled(false);
	}

	getValue(): ResponsiblePartyValue
	{
		const entityId = this.#selector.getRepresentativeId();
		const isSelected = Type.isInteger(entityId) && entityId > 0;

		return {
			entityType: isSelected ? this.#selector.getRepresentativeItemType() : null,
			entityId: isSelected ? entityId : null,
			taskEnabled: this.#taskEnabled,
			taskDeadlineDays: this.#normalizeDeadline(this.#deadlineInput.getValue()),
		};
	}

	validate(): boolean
	{
		const isValid = !this.#taskEnabled || Type.isInteger(this.getValue().entityId);
		if (isValid)
		{
			this.#hideError();
		}
		else
		{
			this.#showError();
		}

		return isValid;
	}

	#renderTask(): HTMLElement
	{
		const checkboxLayout = this.#taskCheckbox.render();
		const checkboxId = checkboxLayout.querySelector('input')?.id ?? '';

		return Tag.render`
			<div class="sign-b2e-responsible-party__task" data-testid="sign-b2e-responsible-party-task">
				<div class="sign-b2e-responsible-party__task-control">
					${checkboxLayout}
					<label class="sign-b2e-responsible-party__task-label" for="${checkboxId}">
						${Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_TASK_LABEL')}
					</label>
				</div>
				<p class="sign-b2e-responsible-party__description">
					${Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_TASK_DESCRIPTION')}
				</p>
			</div>
		`;
	}

	#renderDeadline(): HTMLElement
	{
		return Tag.render`
			<div class="sign-b2e-responsible-party__deadline" data-testid="sign-b2e-responsible-party-deadline">
				<div class="sign-b2e-responsible-party__deadline-field">
					${this.#deadlineInput.render()}
				</div>
				<p class="sign-b2e-responsible-party__description">
					${Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_DEADLINE_HINT')}
				</p>
			</div>
		`;
	}

	#setTaskEnabled(taskEnabled: boolean): void
	{
		this.#taskEnabled = taskEnabled;
		if (!taskEnabled)
		{
			this.#hideError();
		}

		this.#refreshTaskState();
	}

	#refreshTaskState(): void
	{
		this.#deadline.hidden = !this.#taskEnabled;
		if (this.#taskEnabled)
		{
			Dom.addClass(this.#title, requiredClass);
		}
		else
		{
			Dom.removeClass(this.#title, requiredClass);
		}
	}

	#showError(): void
	{
		if (this.#error)
		{
			return;
		}

		this.#error = Tag.render`
			<p class="sign-b2e-responsible-party__error" data-testid="sign-b2e-responsible-party-error">
				${Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_ERROR_EMPTY')}
			</p>
		`;
		Dom.addClass(this.#selectorContainer, errorClass);
		Dom.insertAfter(this.#error, this.#selectorContainer);
	}

	#hideError(): void
	{
		if (!this.#error)
		{
			return;
		}

		Dom.removeClass(this.#selectorContainer, errorClass);
		Dom.remove(this.#error);
		this.#error = null;
	}

	#normalizeDeadline(value: number | string | null | undefined): number | null
	{
		const days = Number.parseInt(String(value ?? ''), 10);

		return Number.isInteger(days) && days > 0 ? days : null;
	}
}
