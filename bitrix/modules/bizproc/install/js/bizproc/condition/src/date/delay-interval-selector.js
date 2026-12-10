import { Type, Loc, Event, Dom, Text, Tag } from 'main.core';
import { DelayInterval } from './delay-interval';
import { InlineTimeSelector } from './inline-time-selector';
import { MenuManager, Popup, type Menu } from 'main.popup';
import { Button } from 'ui.buttons';
import { DateTimeFormat } from 'main.date';

import 'ui.forms';
import 'ui.icon-set.actions';
import 'ui.hint';

const DELAY_TYPE_OPTION_SELECTOR = '.bizproc-automation-delay-interval-types input[type="radio"]';

export class DelayIntervalSelector
{
	basisFields: Array;
	onchange: () => void;
	labelNode;
	useAfterBasis;
	minLimitM;
	maxLimitD;

	delay;

	#labelHandle: ?HTMLElement = null;
	#isMenuOpenedByKeyboard: boolean = false;

	constructor(options)
	{
		this.basisFields = [];
		this.onchange = null;

		if (Type.isPlainObject(options))
		{
			this.labelNode = options.labelNode;
			this.useAfterBasis = options.useAfterBasis;

			if (Type.isArray(options.basisFields))
			{
				this.basisFields = options.basisFields;
			}
			this.onchange = options.onchange;
			this.minLimitM = options.minLimitM;
			this.maxLimitD = options.maxLimitD;
		}
	}

	init(delay)
	{
		this.delay = delay;
		this.setLabelText();
		this.bindLabelNode();
		this.prepareBasisFields();
	}

	setLabelText()
	{
		if (this.delay && this.labelNode)
		{
			this.labelNode.textContent = this.delay.format(
				Loc.getMessage('BIZPROC_AUTOMATION_CMP_AT_ONCE_2'),
				this.basisFields,
			);
			this.#updateLabelName();
		}
	}

	bindLabelNode()
	{
		if (this.labelNode)
		{
			Event.bind(this.labelNode, 'click', this.onLabelClick.bind(this));
			this.#makeLabelKeyboardAccessible();
		}
	}

	/**
	 * The label is a node of its own only where the delay has its own handle. On a generic date field
	 * the selector is mounted on the value input, which already is a control and keeps its semantics.
	 */
	#makeLabelKeyboardAccessible(): void
	{
		if (this.labelNode.matches('input, textarea, select, button, a[href]'))
		{
			return;
		}

		this.#labelHandle = this.labelNode;
		Dom.attr(this.#labelHandle, {
			role: 'button',
			tabindex: '0',
			'aria-haspopup': 'dialog',
			'data-testid': 'bp-condition-delay-handle',
		});
		Event.bind(this.#labelHandle, 'keydown', (event: KeyboardEvent) => {
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			// The handle is a span with role="button": Space still scrolls the page unless stopped here.
			event.preventDefault();
			this.showDelayIntervalPopup({ takeFocus: true });
		});

		this.#updateLabelName();
	}

	#updateLabelName(): void
	{
		if (!this.#labelHandle)
		{
			return;
		}

		// A missing phrase leaves the handle named by the delay it shows.
		Dom.attr(
			this.#labelHandle,
			'aria-label',
			Loc.getMessage('BIZPROC_JS_AUTOMATION_DELAY_INTERVAL_LABEL_ARIA_LABEL', {
				'#DELAY#': this.#labelHandle.textContent.trim(),
			}),
		);
	}

	/**
	 * The dialog is named by the handle it was opened from, so the editor needs no phrase of its
	 * own. Where the selector is mounted on a value input there is no handle, and the dialog stays
	 * unnamed rather than named by the value it happens to hold.
	 */
	#getDialogNameOptions(): Object
	{
		if (!this.#labelHandle)
		{
			return {};
		}

		if (this.#labelHandle.id === '')
		{
			this.#labelHandle.id = `bp-delay-interval-handle-${Text.getRandom()}`;
		}

		return { ariaLabelledBy: this.#labelHandle.id };
	}

	onLabelClick(event)
	{
		// A click with no mouse clicks counted comes from the keyboard or a screen reader.
		this.showDelayIntervalPopup({ takeFocus: event.detail === 0 });
		event.preventDefault();
	}

	/**
	 * Opened from the keyboard, the popup takes the focus onto the chosen option; opened by the mouse,
	 * it leaves the focus on its opener. Closed with the focus inside it, the focus goes back to the opener.
	 */
	showDelayIntervalPopup(options: { takeFocus?: boolean } = {})
	{
		const uid = Text.getRandom();
		const takeFocus = options?.takeFocus === true;

		const { root: form, typeGroup } = Tag.render`
			 <form class="bizproc-automation-popup-select-block bizproc-automation-delay-interval-form">
				<input type="hidden" name="type" data-role="delay-type">
				<div ref="typeGroup" class="bizproc-automation-delay-interval-types" role="radiogroup">
					${this.#createNowControlNode(uid)}
					${this.createAfterControlNode()}
					${this.basisFields.length > 0 ? this.createBeforeControlNode() : ''}
					${this.basisFields.length > 0 ? this.createInControlNode() : ''}
				</div>
				${this.renderAdditionalSettings(uid)}
			</form>
		`;
		Dom.attr(
			typeGroup,
			'aria-label',
			Loc.getMessage('BIZPROC_JS_AUTOMATION_DELAY_INTERVAL_TYPE_GROUP_ARIA_LABEL'),
		);
		this.#bindDelayTypeOptions(form);
		const initialFormValues = JSON.stringify([...this.#readFormData(form)]);
		let delayTypeSelectedExplicitly = false;
		Event.bind(form, 'click', (event) => {
			if (event.target.matches(DELAY_TYPE_OPTION_SELECTOR))
			{
				delayTypeSelectedExplicitly = true;
			}
		});
		BX.UI.Hint.init(form);

		const popup = new Popup({
			id: Text.getRandom(),
			bindElement: this.labelNode,
			content: form,
			closeByEsc: true,
			...this.#getDialogNameOptions(),
			buttons: [
				new Button({
					color: Button.Color.PRIMARY,
					text: Loc.getMessage('BIZPROC_JS_AUTOMATION_CHOOSE_BUTTON_CAPS'),
					onclick: () => {
						const formData = this.#readFormData(form);
						if (
							!this.delay.hasSourceExpression
							|| JSON.stringify([...formData]) !== initialFormValues
							|| delayTypeSelectedExplicitly
						)
						{
							this.saveFormData(formData);
						}
						popup.close();
					},
				}),
				new Button({
					color: Button.Color.LINK,
					text: Loc.getMessage('BIZPROC_JS_AUTOMATION_CANCEL_BUTTON_CAPS'),
					onclick: () => {
						popup.close();
					},
				}),
			],
			width: 482,
			padding: 20,
			closeIcon: false,
			autoHide: true,
			events: {
				onAfterPopupShow: () => {
					if (takeFocus)
					{
						this.#focusChosenOption(popup, form);
					}
				},
				onPopupClose: () => {
					// Read before the menus close: each of them hands the focus back to its own button.
					const shouldReturnFocus = this.#isFocusLeftInDelayPopup(popup);

					if (this.fieldsMenu)
					{
						this.fieldsMenu.popupWindow.close();
					}

					if (this.valueTypeMenu)
					{
						this.valueTypeMenu.popupWindow.close();
					}

					popup.destroy();

					if (shouldReturnFocus)
					{
						this.labelNode.focus();
					}
				},
			},
			titleBar: false,
			angle: {
				offset: 40,
			},
			overlay: { backgroundColor: 'transparent' },
		});
		popup.show();
	}

	/**
	 * Every option is a radio group of its own, so that each of them is a stop of Tab and Space checks it:
	 * the options exclude each other here, and the hidden field carries the chosen type under its former name.
	 */
	#bindDelayTypeOptions(form: HTMLFormElement): void
	{
		const typeInput = form.querySelector('input[data-role="delay-type"]');
		const options = [...form.querySelectorAll(DELAY_TYPE_OPTION_SELECTOR)];
		const syncTypeInput = () => {
			const chosenOption = options.find((option) => option.checked);
			typeInput.value = chosenOption?.value ?? '';
			// with no option chosen the form sends no type, as the group of radios did
			typeInput.disabled = !chosenOption;
		};

		options.forEach((option) => {
			Event.bind(option, 'change', () => {
				if (!option.checked)
				{
					return;
				}

				for (const otherOption of options)
				{
					if (otherOption !== option)
					{
						otherOption.checked = false;
					}
				}
				syncTypeInput();
			});
		});
		syncTypeInput();
	}

	// The names of the options only set them apart and stay out of the data of the form.
	#readFormData(form: HTMLFormElement): FormData
	{
		const formData = new FormData(form);
		form.querySelectorAll(DELAY_TYPE_OPTION_SELECTOR).forEach((option) => {
			formData.delete(option.name);
		});

		return formData;
	}

	// A focus trap puts the focus into the popup by itself and keeps the one found inside.
	#focusChosenOption(popup: Popup, form: HTMLFormElement): void
	{
		const container = popup.getPopupContainer();
		const activeElement = document.activeElement;
		if (container.contains(activeElement) && activeElement !== container)
		{
			return;
		}

		const option = (
			form.querySelector(`${DELAY_TYPE_OPTION_SELECTOR}:checked`)
			?? form.querySelector(DELAY_TYPE_OPTION_SELECTOR)
		);
		option?.focus();
	}

	/**
	 * The focus left in the popup, in a menu of its basis or unit, or dropped to the page with them would
	 * be lost together with the popup. The focus a user has moved elsewhere stays where it is.
	 */
	#isFocusLeftInDelayPopup(popup: Popup): boolean
	{
		const menuContainers = [this.fieldsMenu, this.valueTypeMenu]
			.map((menu) => menu?.getPopupWindow())
			.filter((menuPopup) => menuPopup && !menuPopup.isDestroyed() && menuPopup.isShown())
			.map((menuPopup) => menuPopup.getPopupContainer())
		;

		return [popup.getPopupContainer(), ...menuContainers].some((container) => this.#isFocusLeftIn(container));
	}

	#createNowControlNode(uid: string): HTMLDivElement
	{
		const labelText = Loc.getMessage(
			this.useAfterBasis
				? 'BIZPROC_AUTOMATION_CMP_BASIS_NOW'
				: 'BIZPROC_AUTOMATION_CMP_AT_ONCE_2',
		);

		const hintText = Loc.getMessage(
			this.useAfterBasis
				? 'BIZPROC_AUTOMATION_CMP_DELAY_NOW_HELP_2'
				: 'BIZPROC_AUTOMATION_CMP_DELAY_NOW_HELP',
		);

		const { root, labelAfter, radioNow } = Tag.render`
			<div class="bizproc-automation-popup-select-item">
				<label
					ref="labelAfter"
					class="bizproc-automation-popup-select__wrapper --first ui-ctl ui-ctl-radio ui-ctl-w100"
					for="${uid}now"
					data-role="select-item"
				>
					<input
						ref="radioNow"
						class="bizproc-automation-popup-select__input ui-ctl-element"
						id="${uid}now"
						type="radio"
						value="now"
						name="delay_type_now"
					/>
					<span class="bizproc-automation-popup-settings__text --first">${labelText}</span>
					<span
						class="bizproc-automation-status__help"
						data-hint="${hintText}"
					></span>
				</label>
			</div>
		`;
		Event.bind(radioNow, 'change', this.#onChangeDelayIntervalType.bind(this, labelAfter));

		if (this.delay.isNow())
		{
			radioNow.setAttribute('checked', 'checked');
			Dom.addClass(labelAfter, '--active');
		}

		return root;
	}

	#onChangeDelayIntervalType(labelNode)
	{
		document.querySelectorAll('[data-role="select-item"]').forEach((node) => {
			Dom.removeClass(node, '--active');
		});
		Dom.addClass(labelNode, '--active');
	}

	saveFormData(formData: FormData)
	{
		this.#saveDelayIntervalTypeFromForm(formData);

		if (!this.delay.isNow())
		{
			const timeName = `basis_in_time_${Text.encode(this.delay.type)}`;
			this.delay.setInTime(this.#parseInTimeValue(formData.get(timeName)));
		}
		this.saveAdditionalSettings(formData);
		this.setLabelText();

		if (this.onchange)
		{
			this.onchange(this.delay);
		}
	}

	#saveDelayIntervalTypeFromForm(formData: FormData)
	{
		const type = formData.get('type');

		if (type === 'now')
		{
			this.delay.setNow();
		}
		else if (type === DelayInterval.DELAY_TYPE.In)
		{
			this.delay.setType(DelayInterval.DELAY_TYPE.In);
			this.delay.setValue(0);
			this.delay.setValueType('i');
			this.delay.setBasis(formData.get('basis_in'));
		}
		else
		{
			this.delay.setType(type);
			this.delay.setValue(formData.get(`value_${type}`));
			this.delay.setValueType(formData.get(`value_type_${type}`));

			if (type === DelayInterval.DELAY_TYPE.After)
			{
				if (this.useAfterBasis)
				{
					this.delay.setBasis(formData.get('basis_after'));
				}
				else
				{
					this.delay.setBasis(DelayInterval.BASIS_TYPE.CurrentDateTime);
				}

				if (
					this.minLimitM > 0
					&& this.delay.basis === DelayInterval.BASIS_TYPE.CurrentDateTime
					&& this.delay.valueType === 'i'
					&& this.delay.value < this.minLimitM
				)
				{
					BX.UI.Notification.Center.notify({
						content: Loc.getMessage('BIZPROC_AUTOMATION_DELAY_MIN_LIMIT_LABEL'),
					});
					this.delay.setValue(this.minLimitM);
				}

				if (
					this.maxLimitD > 0
					&& this.delay.basis === DelayInterval.BASIS_TYPE.CurrentDateTime
					&& this.delay.valueType === 'd'
					&& this.delay.value > this.maxLimitD
				)
				{
					BX.UI.Notification.Center.notify({
						content: Loc.getMessage('BIZPROC_AUTOMATION_DELAY_MAX_LIMIT_LABEL'),
					});
					this.delay.setValue(this.maxLimitD);
				}
			}
			else
			{
				this.delay.setBasis(formData.get('basis_before'));
			}
		}
	}

	#parseInTimeValue(value): ?[]
	{
		if (Type.isStringFilled(value))
		{
			const result: string = value.trim();

			if (/^\d{2}:\d{2}\s?[ap]?m?$/.test(result))
			{
				if (result.includes('am'))
				{
					return [
						String(Text.toInteger(result.slice(0, 2)) % 12).padStart(2, '0'),
						String(Text.toInteger(result.slice(3)) % 60).padStart(2, '0'),
					];
				}

				if (result.includes('pm'))
				{
					return [
						String((Text.toInteger(result.slice(0, 2)) % 12) + 12).padStart(2, '0'),
						String(Text.toInteger(result.slice(3)) % 60).padStart(2, '0'),
					];
				}

				return [
					String(Text.toInteger(result.slice(0, 2)) % 24).padStart(2, '0'),
					String(Text.toInteger(result.slice(3)) % 60).padStart(2, '0'),
				];
			}
		}

		return null;
	}

	createAfterControlNode(): HTMLElement
	{
		const delay = this.delay;
		const uid = Text.getRandom();

		// The outer label names only the radio button, so the number field is named by the option caption.
		const captionId = `bp-delay-interval-value-caption-${Text.getRandom()}`;

		const valueAfter = (
			delay.type === DelayInterval.DELAY_TYPE.After && delay.value
				? delay.value
				: (this.minLimitM || 5)
		);

		const hiddenRow = this.#createHiddenRow(DelayInterval.DELAY_TYPE.After, 'value_type_after');
		const chevron = this.#createShowHiddenRowChevron(hiddenRow, delay.valueType !== 'd', 'value_type_after');

		const { root, labelAfter, radioAfter } = Tag.render`
			<div class="bizproc-automation-popup-select-item">
				<label
					ref="labelAfter"
					class="bizproc-automation-popup-select__wrapper ui-ctl ui-ctl-radio ui-ctl-w100"
					for="${uid}"
					data-role="select-item"
				>
					<div class="bizproc-automation-popup-select__visible-row">
						<input
							ref="radioAfter"
							type="radio"
							id="${uid}"
							class="bizproc-automation-popup-select__input ui-ctl-element"
							value="${DelayInterval.DELAY_TYPE.After}"
							name="delay_type_${DelayInterval.DELAY_TYPE.After}"
						/>
						<span id="${captionId}" class="bizproc-automation-popup-settings__text --first">
							${Loc.getMessage('BIZPROC_AUTOMATION_CMP_THROUGH_3')}
						</span>
						<input
							type="text"
							name="value_after"
							class="bizproc-automation-popup-settings__input"
							value="${Text.encode(valueAfter)}"
							aria-labelledby="${captionId}"
						/>
						${this.createValueTypeSelector('value_type_after')}
						${this.#createAfterBasis()}
						${this.useAfterBasis ? chevron : ''}
					</div>
					${this.useAfterBasis ? hiddenRow : ''}
				</label>
			</div>
		`;
		Event.bind(radioAfter, 'change', this.#onChangeDelayIntervalType.bind(this, labelAfter));

		if (delay.type === DelayInterval.DELAY_TYPE.After && delay.value > 0)
		{
			radioAfter.setAttribute('checked', 'checked');
			Dom.addClass(labelAfter, '--active');

			if (delay.valueType === 'd' && this.delay.inTime)
			{
				this.#setTimeRowExpanded(chevron, hiddenRow, true);
			}
		}

		return root;
	}

	#createHiddenRow(delayIntervalType: string, role: string): HTMLDivElement
	{
		return Tag.render`
			<div
				class="bizproc-automation-popup-select__hidden-row"
				id="bp-delay-interval-time-row-${Text.getRandom()}"
				data-role="hidden_row_${role}"
			>
				${this.#createTimeSelector(delayIntervalType)}
			</div>
		`;
	}

	/**
	 * A native button inside the label of its option: the label does not activate on interactive content,
	 * so the button selects its option itself, as a click on the former icon did through the label.
	 */
	#createShowHiddenRowChevron(hiddenRow: HTMLElement, disabled: boolean, type: string): HTMLButtonElement
	{
		const label = Loc.getMessage('BIZPROC_JS_AUTOMATION_DELAY_INTERVAL_SET_TIME_LABEL') ?? '';
		const chevron = Tag.render`
			<button
				type="button"
				class="bizproc-automation-popup-select__chevron"
				data-role="chevron_${type}"
				aria-controls="${hiddenRow.id}"
				aria-label="${Text.encode(label)}"
			><span class="ui-icon-set --chevron-down" aria-hidden="true"></span></button>
		`;

		if (disabled)
		{
			this.#disableSetTimeRow(chevron, hiddenRow);
		}
		else
		{
			this.#setTimeRowExpanded(chevron, hiddenRow, Dom.hasClass(hiddenRow, '--visible'));
		}

		Event.bind(chevron, 'click', () => {
			if (Dom.hasClass(chevron, '--disabled'))
			{
				return;
			}

			this.#setTimeRowExpanded(chevron, hiddenRow, !Dom.hasClass(hiddenRow, '--visible'));
			chevron.closest('label')?.control?.click();
		});

		return chevron;
	}

	/**
	 * The collapsed row keeps its height animation, so it is taken out of the keyboard order and
	 * of the accessibility tree by inert rather than hidden.
	 */
	#setTimeRowExpanded(chevron: HTMLElement, hiddenRow: HTMLElement, isExpanded: boolean): void
	{
		if (isExpanded)
		{
			Dom.addClass(hiddenRow, '--visible');
			Dom.addClass(chevron, '--active');
		}
		else
		{
			Dom.removeClass(hiddenRow, '--visible');
			Dom.removeClass(chevron, '--active');
		}

		Dom.attr(chevron, 'aria-expanded', isExpanded ? 'true' : 'false');
		Dom.attr(hiddenRow, 'inert', isExpanded ? null : '');
	}

	#disableSetTimeRow(chevron, hiddenRow)
	{
		this.#setTimeRowExpanded(chevron, hiddenRow, false);
		Dom.addClass(chevron, '--disabled');
		Dom.attr(chevron, {
			disabled: '',
			'data-hint-html': 'Y',
			'data-hint-no-icon': 'Y',
			'data-hint': Loc.getMessage('BIZPROC_JS_AUTOMATION_DELAY_INTERVAL_CHEVRON_DISABLED'),
		});
		BX.UI.Hint.initNode(chevron);
	}

	#enableSetTimeRow(chevron, hiddenRow)
	{
		Dom.replace(
			chevron,
			this.#createShowHiddenRowChevron(
				hiddenRow,
				false,
				Dom.attr(chevron, 'data-role').replace('chevron_', ''),
			),
		);
	}

	#createAfterBasis()
	{
		if (!this.useAfterBasis)
		{
			return '';
		}

		const delay = this.delay;

		let basisField = this.getBasisField(delay.basis, true);
		let basisValue = delay.basis;
		if (!basisField)
		{
			basisField = this.getBasisField(DelayInterval.BASIS_TYPE.CurrentDateTime, true);
			basisValue = basisField.SystemExpression;
		}

		const beforeBasisNodeText = (
			basisField
				? Text.encode(basisField.Name)
				: Loc.getMessage('BIZPROC_AUTOMATION_CMP_CHOOSE_DATE_FIELD')
		);

		const captionId = `bp-delay-interval-basis-caption-${Text.getRandom()}`;
		const valueId = `bp-delay-interval-basis-value-${Text.getRandom()}`;
		const { root, beforeBasisValueNode, beforeBasisButton, beforeBasisNode } = Tag.render`
			<span
				id="${captionId}"
				class="bizproc-automation-popup-settings-title bizproc-automation-popup-settings-title-auto-width"
			>
				${Loc.getMessage('BIZPROC_AUTOMATION_CMP_AFTER')}
			</span>
			<input ref="beforeBasisValueNode" type="hidden" name="basis_after" value="${Text.encode(basisValue)}">
			<button
				ref="beforeBasisButton"
				type="button"
				class="bizproc-automation-popup-settings-link bizproc-automation-delay-interval-basis"
				aria-haspopup="menu"
				aria-expanded="false"
				aria-labelledby="${captionId} ${valueId}"
			>
				<span ref="beforeBasisNode" id="${valueId}">
					${Text.encode(beforeBasisNodeText)}
				</span>
			</button>
		`;
		const callback = (field) => {
			beforeBasisNode.textContent = Text.encode(field.Name);
			beforeBasisValueNode.value = field.SystemExpression;
		};
		this.#bindBasisButton(beforeBasisButton, callback, DelayInterval.DELAY_TYPE.After);

		return root;
	}

	createBeforeControlNode()
	{
		const delay = this.delay;
		const uid = Text.getRandom();

		const captionId = `bp-delay-interval-value-caption-${Text.getRandom()}`;

		const valueBefore = (
			delay.type === DelayInterval.DELAY_TYPE.Before && delay.value
				? delay.value
				: (this.minLimitM || 5)
		);

		const hiddenRow = this.#createHiddenRow(DelayInterval.DELAY_TYPE.Before, 'value_type_before');
		const chevron = this.#createShowHiddenRowChevron(hiddenRow, delay.valueType !== 'd', 'value_type_before');

		const { root, labelBefore, radioBefore } = Tag.render`
			<div class="bizproc-automation-popup-select-item">
				<label
					ref="labelBefore"
					class="bizproc-automation-popup-select__wrapper ui-ctl ui-ctl-radio ui-ctl-w100"
					for="${uid}"
					data-role="select-item"
				>
					<div class="bizproc-automation-popup-select__visible-row">
						<input
							ref="radioBefore"
							type="radio"
							id="${uid}"
							class="bizproc-automation-popup-select__input ui-ctl-element"
							value="${DelayInterval.DELAY_TYPE.Before}"
							name="delay_type_${DelayInterval.DELAY_TYPE.Before}"
						/>
						<span id="${captionId}" class="bizproc-automation-popup-settings__text --first">
							${Loc.getMessage('BIZPROC_AUTOMATION_CMP_FOR_TIME_3')}
						</span>
						<input
							type="text"
							name="value_before"
							class="bizproc-automation-popup-settings__input"
							value="${Text.encode(valueBefore)}"
							aria-labelledby="${captionId}"
						/>
						${this.createValueTypeSelector('value_type_before')}
						${this.#createBeforeBasis()}
						${chevron}
					</div>
					${hiddenRow}
				</label>
			</div>
		`;
		Event.bind(radioBefore, 'change', this.#onChangeDelayIntervalType.bind(this, labelBefore));

		if (delay.type === DelayInterval.DELAY_TYPE.Before)
		{
			radioBefore.setAttribute('checked', 'checked');
			Dom.addClass(labelBefore, '--active');

			if (delay.valueType === 'd' && this.delay.inTime)
			{
				this.#setTimeRowExpanded(chevron, hiddenRow, true);
			}
		}

		return root;
	}

	#createBeforeBasis()
	{
		const delay = this.delay;

		let basisField = this.getBasisField(delay.basis);
		let basisValue = delay.basis;
		if (!basisField)
		{
			basisField = this.basisFields[0];
			basisValue = basisField.SystemExpression;
		}

		const captionId = `bp-delay-interval-basis-caption-${Text.getRandom()}`;
		const valueId = `bp-delay-interval-basis-value-${Text.getRandom()}`;
		const { root, beforeBasisValueNode, beforeBasisButton, beforeBasisNode } = Tag.render`
			<span
				id="${captionId}"
				class="bizproc-automation-popup-settings-title bizproc-automation-popup-settings-title-auto-width"
			>
				${Loc.getMessage('BIZPROC_AUTOMATION_CMP_BEFORE_1')}
			</span>
			<input ref="beforeBasisValueNode" type="hidden" name="basis_before" value="${Text.encode(basisValue)}">
			<button
				ref="beforeBasisButton"
				type="button"
				class="bizproc-automation-popup-settings-link bizproc-automation-delay-interval-basis"
				aria-haspopup="menu"
				aria-expanded="false"
				aria-labelledby="${captionId} ${valueId}"
			>
				<span ref="beforeBasisNode" id="${valueId}">
					${basisField ? Text.encode(basisField.Name) : Loc.getMessage('BIZPROC_AUTOMATION_CMP_CHOOSE_DATE_FIELD')}
				</span>
			</button>
		`;
		const callback = (field) => {
			beforeBasisNode.textContent = Text.encode(field.Name);
			beforeBasisValueNode.value = Text.encode(field.SystemExpression);
		};
		this.#bindBasisButton(beforeBasisButton, callback, DelayInterval.DELAY_TYPE.Before);

		return root;
	}

	createInControlNode()
	{
		const delay = this.delay;
		const uid = Text.getRandom();

		const hiddenRow = this.#createHiddenRow(DelayInterval.DELAY_TYPE.In, 'value_type_in');
		const chevron = this.#createShowHiddenRowChevron(hiddenRow, false, 'value_type_in');

		const { root, labelIn, radioIn } = Tag.render`
			<div class="bizproc-automation-popup-select-item">
				<label
					ref="labelIn"
					class="bizproc-automation-popup-select__wrapper --last ui-ctl ui-ctl-radio ui-ctl-w100"
					for="${uid}"
					data-role="select-item"
				>
					<div class="bizproc-automation-popup-select__visible-row">
						<input
							ref="radioIn"
							class="bizproc-automation-popup-select__input ui-ctl-element"
							id="${uid}"
							type="radio"
							value="${DelayInterval.DELAY_TYPE.In}"
							name="delay_type_${DelayInterval.DELAY_TYPE.In}"
						>
						${this.#createInBasis()}
						${chevron}
					</div>
					${hiddenRow}
				</label>
			</div>
		`;
		Event.bind(radioIn, 'change', this.#onChangeDelayIntervalType.bind(this, labelIn));

		if (delay.type === DelayInterval.DELAY_TYPE.In)
		{
			radioIn.setAttribute('checked', 'checked');
			Dom.addClass(labelIn, '--active');

			if (this.delay.inTime)
			{
				this.#setTimeRowExpanded(chevron, hiddenRow, true);
			}
		}

		return root;
	}

	#createInBasis()
	{
		const delay = this.delay;

		let basisField = this.getBasisField(delay.basis, true);
		let basisValue = delay.basis;
		if (!basisField)
		{
			basisField = this.basisFields[0];
			basisValue = basisField.SystemExpression;
		}

		const captionId = `bp-delay-interval-basis-caption-${Text.getRandom()}`;
		const valueId = `bp-delay-interval-basis-value-${Text.getRandom()}`;
		const { root, inBasisValueNode, inBasisButton, inBasisNode } = Tag.render`
			<span id="${captionId}" class="bizproc-automation-popup-settings__text --first">
				${Loc.getMessage('BIZPROC_AUTOMATION_CMP_IN_TIME_2')}
			</span>
			<input ref="inBasisValueNode" type="hidden" name="basis_in" value="${Text.encode(basisValue)}"/>
			<button
				ref="inBasisButton"
				type="button"
				class="bizproc-automation-popup-settings-link bizproc-automation-delay-interval-basis"
				aria-haspopup="menu"
				aria-expanded="false"
				aria-labelledby="${captionId} ${valueId}"
			>
				<span ref="inBasisNode" id="${valueId}">
					${basisField ? Text.encode(basisField.Name) : Loc.getMessage('BIZPROC_AUTOMATION_CMP_CHOOSE_DATE_FIELD')}
				</span>
			</button>
		`;
		const callback = (field) => {
			inBasisNode.textContent = Text.encode(field.Name);
			inBasisValueNode.value = Text.encode(field.SystemExpression);
		};
		this.#bindBasisButton(inBasisButton, callback, DelayInterval.DELAY_TYPE.In);

		return root;
	}

	/**
	 * The basis is a button inside the label of its option: the label does not activate on interactive
	 * content, so the button selects its option itself, as a click on the former link did through the label.
	 */
	#bindBasisButton(button: HTMLButtonElement, callback: (field: Object) => void, delayType: string): void
	{
		Event.bind(button, 'click', (event) => {
			button.closest('label')?.control?.click();
			this.onBasisClick(event, button, callback, delayType);
		});
	}

	#createTimeSelector(delayType: string): HTMLSpanElement
	{
		const value: [] = delayType === this.delay.type ? this.delay.inTime : [];
		const formattedValue = this.#formatTimeToString(value ?? []);

		const { root, input } = Tag.render`
			<div class="bizproc-automation-popup-settings__text">
				<span style="margin-right: 10px">
					${Loc.getMessage('BIZPROC_JS_AUTOMATION_DELAY_INTERVAL_SET_TIME_LABEL')}
				</span>
				<input
					ref="input"
					type="text"
					name="basis_in_time_${Text.encode(delayType)}"
					class="bizproc-automation-delay-interval-set-time bizproc-automation-popup-settings__input"
					autocomplete="off"
					value="${Text.encode(formattedValue)}"
					aria-label="${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_DELAY_INTERVAL_SET_TIME_LABEL') ?? '')}"
				/>
			</div>
		`;

		(new InlineTimeSelector()).renderTo(input);

		return root;
	}

	#formatTimeToString(time: []): string
	{
		const dateFormat = (
			BX.Main.Date.convertBitrixFormat(Loc.getMessage('FORMAT_DATE'))
				.replace(/:?\s*s/, '')
		);
		const timeFormat = (
			BX.Main.Date.convertBitrixFormat(Loc.getMessage('FORMAT_DATETIME'))
				.replace(`${dateFormat} `, '')
				.replace(':s', '')
		);

		const date = new Date();
		date.setHours(time[0] ?? 0, time[1] ?? 0, 0, 0);

		return Type.isArrayFilled(time) ? DateTimeFormat.format(timeFormat, date) : '';
	}

	createValueTypeSelector(name)
	{
		const delay = this.delay;
		const labelTexts = {
			i: Loc.getMessage('BIZPROC_AUTOMATION_CMP_INTERVAL_M'),
			h: Loc.getMessage('BIZPROC_AUTOMATION_CMP_INTERVAL_H'),
			d: Loc.getMessage('BIZPROC_AUTOMATION_CMP_INTERVAL_D'),
		};

		// Named by its visible unit. Unlike the basis, it leaves the option as is, as the former nested label did.
		const { root, button, input } = Tag.render`
			<span>
				<button
					ref="button"
					type="button"
					class="bizproc-automation-popup-settings-link"
					aria-haspopup="menu"
					aria-expanded="false"
				>${Text.encode(labelTexts[delay.valueType])}</button>
				<input ref="input" type="hidden" name="${Text.encode(name)}" value="${Text.encode(delay.valueType)}"/>
			</span>
		`;

		Event.bind(button, 'click', this.onValueTypeSelectorClick.bind(this, button, input));

		return root;
	}

	onValueTypeSelectorClick(label, input, event)
	{
		const uid = Text.getRandom();

		const handler = (itemEvent, item) => {
			item.getMenuWindow().close();
			// eslint-disable-next-line no-param-reassign
			input.value = item.valueId;
			// eslint-disable-next-line no-param-reassign
			label.textContent = item.text;

			if (item.valueId === 'd')
			{
				this.#enableSetTimeRow(
					document.querySelector(`[data-role="chevron_${input.name}"]`),
					document.querySelector(`[data-role="hidden_row_${input.name}"]`),
				);
			}
			else
			{
				this.#disableSetTimeRow(
					document.querySelector(`[data-role="chevron_${input.name}"]`),
					document.querySelector(`[data-role="hidden_row_${input.name}"]`),
				);
			}
		};

		const menuItems = [
			{
				text: Loc.getMessage('BIZPROC_AUTOMATION_CMP_INTERVAL_M'),
				valueId: 'i',
				onclick: handler,
			},
			{
				text: Loc.getMessage('BIZPROC_AUTOMATION_CMP_INTERVAL_H'),
				valueId: 'h',
				onclick: handler,
			},
			{
				text: Loc.getMessage('BIZPROC_AUTOMATION_CMP_INTERVAL_D'),
				valueId: 'd',
				onclick: handler,
			},
		];

		this.#showButtonMenu(
			uid,
			label,
			menuItems,
			{
				autoHide: true,
				offsetLeft: 25,
				angle: { position: 'top' },
				overlay: { backgroundColor: 'transparent' },
			},
			{
				isKeyboard: event?.detail === 0,
				destroyOnClose: true,
			},
		);

		this.valueTypeMenu = MenuManager.currentItem;
	}

	onBasisClick(event, labelNode, callback, delayType)
	{
		const menuItems = [];

		const onMenuItemClick = (e, item) => {
			if (callback)
			{
				callback(item.field || item.options.field);
			}

			item.getMenuWindow().close();
		};

		if (delayType === DelayInterval.DELAY_TYPE.After || delayType === DelayInterval.DELAY_TYPE.In)
		{
			menuItems.push(
				{
					text: Loc.getMessage('BIZPROC_AUTOMATION_CMP_BASIS_NOW'),
					field: {
						Name: Loc.getMessage('BIZPROC_AUTOMATION_CMP_BASIS_NOW'),
						SystemExpression: DelayInterval.BASIS_TYPE.CurrentDateTime,
					},
					onclick: onMenuItemClick,
				},
				{
					text: Loc.getMessage('BIZPROC_AUTOMATION_CMP_BASIS_DATE'),
					field: {
						Name: Loc.getMessage('BIZPROC_AUTOMATION_CMP_BASIS_DATE'),
						SystemExpression: DelayInterval.BASIS_TYPE.CurrentDate,
					},
					onclick: onMenuItemClick,
				},
				{
					delimiter: true,
				},
			);
		}

		for (let i = 0; i < this.basisFields.length; ++i)
		{
			if (
				delayType !== DelayInterval.DELAY_TYPE.After
				&& this.basisFields[i].Id.includes('DATE_CREATE')
			)
			{
				continue;
			}

			menuItems.push({
				text: Text.encode(this.basisFields[i].Name),
				field: this.basisFields[i],
				onclick: onMenuItemClick,
			});
		}

		let menuId = labelNode.getAttribute('data-menu-id');
		if (!menuId)
		{
			menuId = Text.getRandom();
			labelNode.setAttribute('data-menu-id', menuId);
		}

		this.#showButtonMenu(
			menuId,
			labelNode,
			menuItems,
			{
				autoHide: true,
				offsetLeft: (Dom.getPosition(labelNode).width / 2),
				angle: { position: 'top', offset: 0 },
				overlay: { backgroundColor: 'transparent' },
			},
			{
				isKeyboard: event?.detail === 0,
				destroyOnClose: false,
			},
		);

		this.fieldsMenu = MenuManager.currentItem;
	}

	/**
	 * The menu of a basis or a unit: its button tells whether it is open, a menu opened from the keyboard
	 * takes the focus, and the focus left in the closing menu, or dropped to the page with it, goes back
	 * to the button. The menu of a basis is cached by its button, so the handlers of its first showing
	 * stay bound to the same button.
	 */
	#showButtonMenu(
		menuId: string,
		button: HTMLElement,
		menuItems: Array,
		params: Object,
		options: { isKeyboard: boolean, destroyOnClose: boolean },
	): void
	{
		const isNew = MenuManager.getMenuById(menuId) === null;
		this.#isMenuOpenedByKeyboard = options.isKeyboard;

		MenuManager.show(
			menuId,
			button,
			menuItems,
			{
				...params,
				events: {
					onPopupShow: () => {
						Dom.attr(button, 'aria-expanded', 'true');
					},
					// The navigation skips the items while the menu fades in, so the focus waits for the end.
					onAfterPopupShow: () => {
						if (this.#isMenuOpenedByKeyboard)
						{
							this.#focusFirstMenuItem(MenuManager.getMenuById(menuId));
						}
					},
					onPopupClose: () => {
						const menu = MenuManager.getMenuById(menuId);
						const shouldReturnFocus = this.#isFocusLeftIn(menu?.getPopupWindow().getPopupContainer());
						Dom.attr(button, 'aria-expanded', 'false');

						if (options.destroyOnClose)
						{
							menu?.destroy();
						}

						if (shouldReturnFocus)
						{
							button.focus();
						}
					},
				},
			},
		);

		if (isNew)
		{
			this.#keepFocusOnFocusedItem(MenuManager.getMenuById(menuId));
		}
	}

	// Without a focus trap the menu marks its first item but leaves the focus on the button.
	#focusFirstMenuItem(menu: ?Menu): void
	{
		const container = menu?.getPopupWindow().getPopupContainer();
		if (!container || container.contains(document.activeElement))
		{
			return;
		}

		menu.getNavigation().focusFirst()?.getContainer().focus();
	}

	// Without a focus trap the arrows move only the mark of the focused item; the focus follows it while
	// it is inside the menu, so a screen reader announces the item the arrows reach.
	#keepFocusOnFocusedItem(menu: ?Menu): void
	{
		menu?.subscribe('Item:onFocus', (event) => {
			const container = menu.getPopupWindow().getPopupContainer();
			if (menu.getFocusTrap() === null && container.contains(document.activeElement))
			{
				event.getData().item.getContainer().focus();
			}
		});
	}

	#isFocusLeftIn(container: ?HTMLElement): boolean
	{
		const activeElement = document.activeElement;

		return !activeElement || activeElement === document.body || Boolean(container?.contains(activeElement));
	}

	getBasisField(basis, system)
	{
		if (
			system
			&& (
				basis === DelayInterval.BASIS_TYPE.CurrentDateTime
				|| basis === DelayInterval.BASIS_TYPE.CurrentDateTimeLocal
			)
		)
		{
			return {
				Name: Loc.getMessage('BIZPROC_AUTOMATION_CMP_BASIS_NOW'),
				SystemExpression: DelayInterval.BASIS_TYPE.CurrentDateTime,
			};
		}

		if (system && basis === DelayInterval.BASIS_TYPE.CurrentDate)
		{
			return {
				Name: Loc.getMessage('BIZPROC_AUTOMATION_CMP_BASIS_DATE'),
				SystemExpression: DelayInterval.BASIS_TYPE.CurrentDate,
			};
		}

		let field = null;
		for (let i = 0; i < this.basisFields.length; ++i)
		{
			if (basis === this.basisFields[i].SystemExpression)
			{
				field = this.basisFields[i];
			}
		}

		return field;
	}

	prepareBasisFields()
	{
		const fields = [];
		for (let i = 0; i < this.basisFields.length; ++i)
		{
			const fld = this.basisFields[i];
			if (
				!fld.Id.includes('DATE_MODIFY')
				&& !fld.Id.includes('EVENT_DATE')
				&& !fld.Id.includes('BIRTHDATE')
			)
			{
				fields.push(fld);
			}
		}

		this.basisFields = fields;
	}

	renderAdditionalSettings(uid)
	{
		return '';
	}

	saveAdditionalSettings(formData)
	{}
}
