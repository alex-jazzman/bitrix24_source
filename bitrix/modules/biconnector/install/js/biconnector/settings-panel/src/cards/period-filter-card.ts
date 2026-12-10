import { Dom, Tag, Event, Text, Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Menu, MenuManager, type MenuItemOptions } from 'main.popup';
import { LiveAnnouncer, RESTORE_FOCUS_EVENT } from 'ui.a11y';
import { DatePicker, DatePickerEvent } from 'ui.date-picker';

import { CollapsibleCard } from '../card/collapsible-card';
import { CardHint } from '../card/card-hint';
import { SettingsApi } from '../api/settings-api';
import { type PeriodFilterData, type CardConstructorOptions } from '../types';
import './period-filter-card.css';

declare const BX: any;

const RANGE_VALUE = 'range';
const SAVE_DEBOUNCE_MS = 500;
const LISTBOX_ID = 'biconnector-settings-period-listbox';
const START_INPUT_ID = 'biconnector-settings-period-date-from-input';
const END_INPUT_ID = 'biconnector-settings-period-date-to-input';
const START_ERROR_ID = 'biconnector-settings-period-date-from-error';
const END_ERROR_ID = 'biconnector-settings-period-date-to-error';

export class PeriodFilterCard
{
	#card: CollapsibleCard;
	#data: PeriodFilterData;
	#componentName: string;
	#signedParameters: string;

	#fieldElement: HTMLElement | null = null;
	#fieldValueElement: HTMLElement | null = null;
	#selectElement: HTMLElement | null = null;
	#menu: Menu | null = null;
	#rangeBlock: HTMLElement | null = null;
	#startInput: HTMLInputElement | null = null;
	#endInput: HTMLInputElement | null = null;
	#startError: HTMLElement | null = null;
	#endError: HTMLElement | null = null;
	#calendarInput: HTMLInputElement | null = null;
	#savedStart: string;
	#savedEnd: string;
	#contentContainer: HTMLElement | null = null;
	#currentPeriod: string;
	#datePicker: DatePicker | null = null;
	#saveTimerId: number | null = null;
	#focusLeaveTarget: HTMLElement | null = null;

	constructor(
		data: PeriodFilterData,
		componentName: string,
		signedParameters: string,
		options: CardConstructorOptions = {},
	)
	{
		this.#data = data;
		this.#currentPeriod = data.currentPeriod;
		this.#savedStart = data.dateStart;
		this.#savedEnd = data.dateEnd;
		this.#componentName = componentName;
		this.#signedParameters = signedParameters;

		this.#card = new CollapsibleCard({
			id: 'period-filter',
			title: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_TITLE') ?? '',
			iconClass: '--o-calendar-with-slots',
			collapsed: options.collapsed,
		});
	}

	getLayout(): HTMLElement
	{
		const layout = this.#card.getLayout();
		this.#contentContainer = this.#card.getContentContainer();

		const hint = new CardHint({
			text: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_HINT_MSGVER_1') ?? '',
			link: {
				text: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LINK_MORE') ?? '',
				helpCode: '20337242',
			},
		});
		Dom.append(hint.getLayout(), this.#contentContainer);

		this.#buildSelect();
		this.#buildRangeFields();

		return layout;
	}

	#buildSelect(): void
	{
		this.#fieldValueElement = Tag.render`
			<span
				class="biconnector-settings-period__select-text"
				data-testid="biconnector-settings-period-value"
			></span>
		`;
		this.#updateFieldLabel();

		const control: HTMLElement = Tag.render`
			<div
				class="biconnector-settings-period__select"
				tabindex="0"
				role="combobox"
				aria-haspopup="listbox"
				aria-expanded="false"
				aria-labelledby="${this.#card.getTitleId()}"
			>
				${this.#fieldValueElement}
			</div>
		`;
		this.#selectElement = control;

		this.#fieldElement = Tag.render`
			<div
				class="biconnector-settings-period__select-wrapper"
				data-testid="biconnector-settings-period-field"
			>
				${control}
				<div
					class="ui-icon-set --chevron-down-s biconnector-settings-period__select-arrow"
					aria-hidden="true"
				></div>
			</div>
		`;

		Event.bind(this.#fieldElement!, 'click', () => {
			this.#toggleMenu();
		});

		Event.bind(control, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ')
			{
				event.preventDefault();
				this.#toggleMenu();
			}
			else if (event.key === 'ArrowDown')
			{
				event.preventDefault();
				this.#openMenuOrFocusList();
			}
		});

		Dom.append(this.#fieldElement, this.#contentContainer);
	}

	#updateFieldLabel(): void
	{
		if (!this.#fieldValueElement)
		{
			return;
		}

		const current = this.#data.items.find((item) => item.value === this.#currentPeriod);
		if (!current)
		{
			this.#fieldValueElement.textContent = '';

			return;
		}

		if (current.isHtml)
		{
			this.#fieldValueElement.innerHTML = current.name;
		}
		else
		{
			this.#fieldValueElement.textContent = current.name;
		}
	}

	#toggleMenu(): void
	{
		if (this.#menu && this.#menu.getPopupWindow().isShown())
		{
			this.#menu.close();

			return;
		}

		this.#openMenu();
	}

	#isMenuShown(): boolean
	{
		return Boolean(this.#menu?.getPopupWindow().isShown());
	}

	// The menu listens to the arrows only inside itself, and without a focus trap it does not take the focus.
	#openMenuOrFocusList(): void
	{
		if (this.#isMenuShown())
		{
			this.#menu!.getNavigation().focusFirst();

			return;
		}

		this.#openMenu();
	}

	#openMenu(): void
	{
		if (this.#menu)
		{
			this.#menu.destroy();
			this.#menu = null;
		}

		const items: MenuItemOptions[] = this.#data.items.map((item) => {
			const itemOptions: MenuItemOptions = {
				attrs: {
					'data-testid': 'biconnector-settings-period-menu-item',
					'data-period-value': item.value,
				},
				className: item.value === this.#currentPeriod
					? 'menu-popup-no-icon biconnector-settings-period__menu-item --selected'
					: 'menu-popup-no-icon biconnector-settings-period__menu-item',
				onclick: (): {} => {
					this.#selectPeriod(item.value);
					this.#menu?.close();

					return {};
				},
			};

			if (item.isHtml)
			{
				itemOptions.html = item.name;
			}
			else
			{
				itemOptions.text = item.name;
			}

			return itemOptions;
		});

		const menu = MenuManager.create({
			id: `biconnector-settings-period-menu-${this.#componentName}`,
			bindElement: this.#fieldElement,
			items,
			minWidth: this.#fieldElement ? this.#fieldElement.offsetWidth : 0,
			closeByEsc: true,
			angle: false,
			cacheable: false,
			navigationOptions: { initialFocusPosition: 'first' },
			events: {
				onPopupShow: () => {
					this.#markMenuAsListbox(menu);
				},
				onPopupClose: () => {
					this.#handleMenuClose(menu);
				},
			},
		});

		// Without a focus trap the menu only marks the item it walks to: the focus is moved there by hand.
		menu.subscribe('Item:onFocus', (event: BaseEvent) => {
			const node: HTMLElement = event.getData().item.getContainer();
			if (node.ownerDocument.activeElement !== node)
			{
				node.focus({ preventScroll: true });
			}
		});

		this.#menu = menu;
		menu.show();
	}

	#markMenuAsListbox(menu: Menu): void
	{
		const listbox = menu.getPopupWindow().getPopupContainer();
		Dom.attr(listbox, {
			role: 'listbox',
			id: LISTBOX_ID,
			'aria-labelledby': this.#card.getTitleId(),
		});
		listbox.removeAttribute('aria-modal');

		menu.getMenuItems().forEach((item) => {
			const node: HTMLElement = item.getLayout().item;
			Dom.attr(node, {
				role: 'option',
				'aria-selected': node.dataset.periodValue === this.#currentPeriod ? 'true' : 'false',
			});
		});

		if (this.#selectElement)
		{
			Dom.attr(this.#selectElement, {
				'aria-expanded': 'true',
				'aria-controls': LISTBOX_ID,
			});
		}
	}

	#handleMenuClose(menu: Menu): void
	{
		const select = this.#selectElement;
		if (!select)
		{
			return;
		}

		Dom.attr(select, 'aria-expanded', 'false');
		select.removeAttribute('aria-controls');

		const active = select.ownerDocument.activeElement;
		const focusLost = !active || active === select.ownerDocument.body;
		if (focusLost || menu.getPopupWindow().getPopupContainer().contains(active))
		{
			select.focus({ preventScroll: true });
		}
	}

	#selectPeriod(value: string): void
	{
		if (value === this.#currentPeriod)
		{
			return;
		}

		this.#currentPeriod = value;
		this.#updateFieldLabel();
		this.#toggleRange();
		this.#scheduleSave();
	}

	#buildRangeFields(): void
	{
		this.#startInput = Tag.render`
			<input
				type="text"
				id="${START_INPUT_ID}"
				class="biconnector-settings-period__date-input"
				data-testid="biconnector-settings-period-date-from"
				value="${Text.encode(this.#data.dateStart)}"
			>
		`;
		this.#endInput = Tag.render`
			<input
				type="text"
				id="${END_INPUT_ID}"
				class="biconnector-settings-period__date-input"
				data-testid="biconnector-settings-period-date-to"
				value="${Text.encode(this.#data.dateEnd)}"
			>
		`;

		const initialDates: string[] = [];
		if (this.#data.dateStart)
		{
			initialDates.push(this.#data.dateStart);
		}

		if (this.#data.dateEnd)
		{
			initialDates.push(this.#data.dateEnd);
		}

		this.#datePicker = new DatePicker({
			targetNode: this.#startInput!,
			selectionMode: 'range',
			rangeStartInput: this.#startInput!,
			rangeEndInput: this.#endInput!,
			selectedDates: initialDates,
			events: {
				onShow: () => {
					this.#bindCalendarEscape();
				},
				onHide: () => {
					this.#handleCalendarHide();
				},
			},
		});

		this.#bindDateInputs();

		this.#datePicker.subscribe(DatePickerEvent.BEFORE_DAY_SELECT, (event: any) => {
			const picker = this.#datePicker;
			if (!picker)
			{
				return;
			}

			if (picker.getSelectedDates().length === 2)
			{
				event.preventDefault();
				picker.deselectAll();
				picker.selectRange(event.getData().date);
			}
		});

		this.#datePicker.subscribe(DatePickerEvent.SELECT_CHANGE, () => {
			if (this.#datePicker!.getSelectedDates().length === 2)
			{
				this.#clearDateErrors();
				this.#rememberSavedDates();
				this.#datePicker!.hide();
				this.#scheduleSave();
			}
		});

		const startError: HTMLElement = Tag.render`<visually-hidden id="${START_ERROR_ID}"></visually-hidden>`;
		const endError: HTMLElement = Tag.render`<visually-hidden id="${END_ERROR_ID}"></visually-hidden>`;
		this.#startError = startError;
		this.#endError = endError;

		const startField = this.#renderRangeField(
			'BICONNECTOR_SETTINGS_PANEL_PERIOD_FROM',
			this.#startInput!,
			startError,
		);
		const endField = this.#renderRangeField('BICONNECTOR_SETTINGS_PANEL_PERIOD_TO', this.#endInput!, endError);

		this.#rangeBlock = Tag.render`
			<div
				class="biconnector-settings-period__range"
				data-testid="biconnector-settings-period-range"
			>
				${startField}
				<div class="biconnector-settings-period__range-divider"></div>
				${endField}
			</div>
		`;

		this.#keepFocusLeavingDates(this.#rangeBlock!);

		Dom.append(this.#rangeBlock, this.#contentContainer);
		this.#toggleRange();
	}

	// The calendar closes when the user moves the focus from a date field to another control, and its focus trap
	// would put the focus back into the field: the trap is told to leave it where the user moved it.
	#keepFocusLeavingDates(root: HTMLElement): void
	{
		Event.bind(root, 'focusout', (event: FocusEvent) => {
			this.#rememberFocusLeaveTarget(event.relatedTarget);
		}, { capture: true });

		Event.bind(root, RESTORE_FOCUS_EVENT, (event: globalThis.Event) => {
			if (this.#focusLeaveTarget !== null)
			{
				event.preventDefault();
			}
		});
	}

	// The calendar closes and gives the focus back within the focusout itself, so the target lives one task.
	#rememberFocusLeaveTarget(target: EventTarget | null): void
	{
		const picker = this.#datePicker;
		if (
			!Type.isElementNode(target)
			|| !picker?.isOpen()
			|| picker.getPopup().getPopupContainer().contains(target as Node)
		)
		{
			return;
		}

		this.#focusLeaveTarget = target as HTMLElement;
		window.setTimeout(() => {
			this.#focusLeaveTarget = null;
		}, 0);
	}

	#renderRangeField(labelCode: string, input: HTMLInputElement, errorNode: HTMLElement): HTMLElement
	{
		return Tag.render`
			<div class="biconnector-settings-period__range-field">
				<label class="biconnector-settings-period__range-label" for="${input.id}">
					${Loc.getMessage(labelCode) ?? ''}
				</label>
				<div class="biconnector-settings-period__date-wrapper">
					<div
						class="ui-icon-set --o-calendar-empty biconnector-settings-period__date-icon"
						aria-hidden="true"
					></div>
					${input}
				</div>
				${errorNode}
			</div>
		`;
	}

	#bindDateInputs(): void
	{
		[this.#startInput!, this.#endInput!].forEach((input: HTMLInputElement) => {
			Event.bind(input, 'click', () => {
				this.#calendarInput = input;
				this.#datePicker!.setTargetNode(input);
				this.#datePicker!.show();
			});
			Event.bind(input, 'keydown', (event: KeyboardEvent) => {
				this.#handleDateKeyDown(event, input);
			});
			Event.bind(input, 'change', () => {
				this.#handleDateChange(input);
			});
			Event.bind(input, 'input', () => {
				this.#clearDateError(input);
			});
		});
	}

	#handleDateKeyDown(event: KeyboardEvent, input: HTMLInputElement): void
	{
		if (event.key === 'Escape' && this.#datePicker?.isOpen())
		{
			event.stopPropagation();

			return;
		}

		if (event.key === 'Enter' || (event.key === 'ArrowDown' && event.altKey))
		{
			event.preventDefault();
			this.#openCalendar(input);
		}
	}

	#openCalendar(input: HTMLInputElement): void
	{
		const picker = this.#datePicker!;
		this.#calendarInput = input;
		picker.setTargetNode(input);
		picker.show();
		picker.focus();

		const selected = input === this.#startInput ? picker.getRangeStart() : picker.getRangeEnd();
		picker.setFocusDate(selected ?? picker.getInitialFocusDate(), { inputModality: 'keyboard' });
	}

	#bindCalendarEscape(): void
	{
		const container = this.#datePicker!.getPopup().getPopupContainer();
		if (container.dataset.periodEscapeBound === 'Y')
		{
			return;
		}

		container.dataset.periodEscapeBound = 'Y';
		Event.bind(container, 'keydown', (event: KeyboardEvent) => {
			// The calendar closes by Esc itself; the key must not reach the slider and close it too.
			if (event.key === 'Escape' && this.#datePicker?.isOpen())
			{
				event.stopPropagation();
			}
		});
	}

	#handleCalendarHide(): void
	{
		const input = this.#calendarInput;
		if (!input || this.#focusLeaveTarget !== null)
		{
			return;
		}

		const doc = input.ownerDocument;
		const active = doc.activeElement;
		const otherInput = input === this.#startInput ? this.#endInput : this.#startInput;
		const focusLost = (
			!active
			|| active === doc.body
			|| active === otherInput
			|| this.#datePicker!.getPopup().getPopupContainer().contains(active)
		);

		if (focusLost)
		{
			input.focus({ preventScroll: true });
			// Leaving the other field for this one is not a move of the user.
			this.#focusLeaveTarget = null;
		}
	}

	#handleDateChange(input: HTMLInputElement): void
	{
		const picker = this.#datePicker!;
		const start = picker.createDate(this.#startInput!.value.trim());
		const end = picker.createDate(this.#endInput!.value.trim());

		if (start !== null && end !== null && start.getTime() <= end.getTime())
		{
			picker.selectRange(start, end, { emitEvents: false });
			if (
				picker.getRangeStart()?.getTime() === start.getTime()
				&& picker.getRangeEnd()?.getTime() === end.getTime()
			)
			{
				picker.updateInputFields();
				this.#clearDateErrors();
				this.#rememberSavedDates();
				this.#scheduleSave();

				return;
			}
		}

		this.#rejectDate(input);
	}

	#rejectDate(input: HTMLInputElement): void
	{
		const isStart = input === this.#startInput;
		const field = isStart ? this.#startInput! : this.#endInput!;
		const errorNode = isStart ? this.#startError! : this.#endError!;
		const message = Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_DATE_INVALID_ARIA') ?? '';

		field.value = isStart ? this.#savedStart : this.#savedEnd;
		this.#restoreSavedSelection();
		errorNode.textContent = message;
		Dom.attr(field, {
			'aria-invalid': 'true',
			'aria-describedby': errorNode.id,
		});
		LiveAnnouncer.announce(message);
	}

	// The calendar may have taken the rejected text already: its selection goes back to the saved range.
	#restoreSavedSelection(): void
	{
		const picker = this.#datePicker!;
		const start = this.#savedStart ? picker.createDate(this.#savedStart) : null;
		const end = this.#savedEnd ? picker.createDate(this.#savedEnd) : null;
		const options = { emitEvents: false, updateInputs: false };

		if (start === null)
		{
			picker.deselectAll(options);

			return;
		}

		picker.selectRange(start, end, options);
	}

	#clearDateErrors(): void
	{
		this.#clearDateError(this.#startInput);
		this.#clearDateError(this.#endInput);
	}

	#clearDateError(input: HTMLInputElement | null): void
	{
		if (!input)
		{
			return;
		}

		input.removeAttribute('aria-invalid');
		input.removeAttribute('aria-describedby');
		Dom.clean(input === this.#startInput ? this.#startError : this.#endError);
	}

	#rememberSavedDates(): void
	{
		this.#savedStart = this.#startInput?.value ?? '';
		this.#savedEnd = this.#endInput?.value ?? '';
	}

	#toggleRange(): void
	{
		if (!this.#rangeBlock)
		{
			return;
		}

		if (this.#currentPeriod === RANGE_VALUE)
		{
			Dom.removeClass(this.#rangeBlock, '--hidden');
		}
		else
		{
			Dom.addClass(this.#rangeBlock, '--hidden');
		}
	}

	#scheduleSave(): void
	{
		if (this.#saveTimerId !== null)
		{
			window.clearTimeout(this.#saveTimerId);
		}

		this.#saveTimerId = window.setTimeout(() => {
			this.#saveTimerId = null;
			void this.#save();
		}, SAVE_DEBOUNCE_MS);
	}

	async #save(): Promise<void>
	{
		const data: Record<string, string> = {
			FILTER_PERIOD: this.#currentPeriod,
		};

		if (this.#currentPeriod === RANGE_VALUE)
		{
			const startFieldName = this.#data.dateStartFieldName ?? 'DATE_FILTER_START';
			const endFieldName = this.#data.dateEndFieldName ?? 'DATE_FILTER_END';
			data[startFieldName] = this.#startInput?.value ?? '';
			data[endFieldName] = this.#endInput?.value ?? '';
		}

		try
		{
			await SettingsApi.savePeriodFilter(
				this.#componentName,
				this.#signedParameters,
				data,
			);
			BX.UI?.SidePanel?.Wrapper?.reloadGridOnParentPage?.();
			BX.UI.Notification.Center.notify({
				content: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_SAVED'),
				autoHideDelay: 2000,
			});
		}
		catch
		{
			BX.UI.Notification.Center.notify({
				content: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_SAVE_ERROR'),
				autoHideDelay: 2000,
			});
		}
	}
}
