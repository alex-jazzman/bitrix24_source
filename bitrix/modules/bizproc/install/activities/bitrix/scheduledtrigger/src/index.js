// @flow
import { Dom, Event, Type, Runtime, Extension, ajax } from 'main.core';

const SCHEDULE_CONFIG = {
	weekly: { rows: ['Interval', 'WeekDays'], fields: ['Interval', 'WeekDays'] },
	monthly: { rows: ['Interval', 'MonthDay'], fields: ['Interval', 'MonthDay'] },
	yearly: { rows: ['Interval', 'YearMonth', 'MonthDay'], fields: ['Interval', 'YearMonth', 'MonthDay'] },
	daily: { rows: ['Interval'], fields: ['Interval'] },
	hourly: { rows: ['Interval'], fields: ['Interval'] },
	once: { rows: [], fields: [] },
};

const ALL_ROWS = ['Interval', 'WeekDays', 'MonthDay', 'YearMonth'];
const ALL_FIELDS = ['Interval', 'WeekDays', 'MonthDay', 'YearMonth'];

const SCHEDULE_TYPE_FIELD = 'ScheduleType';

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

type ScheduleState = { value: string, expression: string };

const TIMEZONE_OFFSET = /\s\[-?\d+]$/;
const TIME_WITH_MERIDIEM = /(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])\.?m\.?/i;
const TIME_PLAIN = /(\d{1,2}):(\d{2})(?::\d{2})?/;

const RUN_AT_FIELD = 'RunAt';
const FRAMEWORK_DATETIME_CONTROL = '.bizproc-fields-datetime';
const FRAMEWORK_DATETIME_ROOT = '.bizproc-fields-datetime-row';
const MIRRORED_ARIA = ['aria-required', 'aria-describedby', 'aria-invalid'];
const FRAMEWORK_TIMEZONE_SELECT = 'select.bizproc-type-control-date-lc';
const FRAMEWORK_TIMEZONE_SETTINGS = 'bizproc.fields.datetime';
const NUMERIC_OFFSET = /^-?\d+$/;

export class ScheduledTriggerRenderer
{
	#form: ?HTMLFormElement = null;
	#timePicker: any = null;
	#runAtInput: ?HTMLInputElement = null;
	#runAtHidden: ?HTMLInputElement = null;
	#isFrameworkRunAt: boolean = false;
	#runAtValue: string = '';
	#runAtZoneSelect: ?HTMLSelectElement = null;
	#openTimePickerBound: ?Function = null;
	#activityFields: {[string]: any} = {};
	#visibilityController: ?Object = null;
	#hasActiveVisibility: boolean = false;
	#context: ?AfterFormRenderContext = null;
	#scheduleState: ?ScheduleState = null;
	#knownStates: Map<string, string> = new Map();
	#onFormChangeBound: ?Function = null;
	#runAtAriaObserver: ?MutationObserver = null;

	async afterFormRender(
		form: HTMLFormElement,
		activityFields: {[string]: any} = {},
		context?: AfterFormRenderContext,
	): Promise<void>
	{
		this.#form = form;
		this.#context = Type.isObject(context) ? context : null;
		this.#activityFields = activityFields;
		const fields = Type.isPlainObject(activityFields) ? Object.values(activityFields) : [];
		this.#hasActiveVisibility = fields.some((field) => field?.meta?.visibilityActive === true
			&& Object.hasOwn(field.property ?? {}, 'Visibility'));
		this.#onFormChangeBound = this.#onFormChange.bind(this);
		this.#openTimePickerBound = this.#openTimePicker.bind(this);
		if (!this.#context)
		{
			// The server markup shows a date and time with a calendar until the libraries below load.
			this.#setupLegacyRunAtField();
		}

		await Promise.all([this.#ensureDateLib(), this.#loadVisibilityController(fields)]);
		if (this.#isStale())
		{
			this.#visibilityController?.destroy();
			this.#visibilityController = null;

			return;
		}

		this.#setupRunAtField();
		this.#bindEvents();
		this.#scheduleState = this.#readScheduleState();
		this.#updateVisibility(false);
	}

	#isStale(): boolean
	{
		return this.#context !== null && !this.#context.isActive();
	}

	#onFormChange(): void
	{
		const state = this.#readScheduleState();
		const previous = this.#scheduleState;
		if (previous && previous.value === state.value && previous.expression === state.expression)
		{
			return;
		}

		this.#scheduleState = state;
		this.#updateVisibility(true);
	}

	#readScheduleState(): ScheduleState
	{
		const value = this.#readValue(SCHEDULE_TYPE_FIELD);

		return {
			value: Type.isString(value) ? value : '',
			// The legacy markup keeps its former behaviour: the rows follow the value of the select only.
			expression: this.#context ? this.#readExpression(SCHEDULE_TYPE_FIELD) : '',
		};
	}

	#isExpressionMode(): boolean
	{
		return this.#scheduleState !== null && this.#scheduleState.expression.trim() !== '';
	}

	async #loadVisibilityController(fields: Array<any>): Promise<void>
	{
		if (!this.#hasActiveVisibility)
		{
			return;
		}

		try
		{
			const { VisibilityController } = await Runtime.loadExtension('bizproc.feature.settings-visibility');
			this.#visibilityController = new VisibilityController({
				form: this.#form,
				activityFields: fields,
				getCurrentValue: (_propertyKey, fieldName) => this.#readVisibilityValue(fieldName),
				resolveElement: (settingKey) => this.#getRow(settingKey),
				onKnownState: (settingKey, state) => this.#applyKnownVisibility(settingKey, state),
			});
		}
		catch
		{
			this.#visibilityController = null;
		}
	}

	#readVisibilityValue(fieldName: string): any
	{
		if (!this.#context)
		{
			return this.#getField(fieldName)?.value;
		}

		const expression = this.#readExpression(fieldName);
		if (expression.trim() !== '')
		{
			// The value of an expression is unknown at setup: the controller keeps the rows as they are.
			return expression;
		}

		return this.#readValue(fieldName) ?? undefined;
	}

	#applyKnownVisibility(settingKey: string, state: string): void
	{
		if (!ALL_FIELDS.includes(settingKey))
		{
			return;
		}

		if (this.#context)
		{
			this.#knownStates.set(settingKey, state);

			return;
		}

		const field = this.#getField(settingKey);
		if (field)
		{
			field.disabled = state === 'hidden';
			if (state === 'hidden')
			{
				if (settingKey === 'WeekDays')
				{
					this.#clearWeekDays();
				}
				else
				{
					field.value = '';
				}
			}
		}
	}

	#ensureDateLib(): Promise<any>
	{
		if (this.#getFormatter())
		{
			return Promise.resolve();
		}

		if (BX?.Runtime?.loadExtension)
		{
			return BX.Runtime.loadExtension('main.date').catch(() => {});
		}

		return Promise.resolve();
	}

	#getFormatter(): ?any
	{
		return (!Type.isUndefined(window.BX) && BX.Main && BX.Main.DateTimeFormat) || null;
	}

	destroy(): void
	{
		this.#visibilityController?.destroy();
		this.#visibilityController = null;
		this.#runAtAriaObserver?.disconnect();
		this.#runAtAriaObserver = null;
		this.#runAtZoneSelect = null;
		if (this.#form && this.#onFormChangeBound)
		{
			Event.unbind(this.#form, 'change', this.#onFormChangeBound);
			Event.unbind(this.#form, 'input', this.#onFormChangeBound);
		}
		this.#onFormChangeBound = null;
		this.#knownStates.clear();
		this.#timePicker?.hide();
		this.#timePicker?.destroy();
		this.#timePicker = null;
	}

	#bindEvents(): void
	{
		// The fields of bizproc.fields sound their change from their root and without a name.
		Event.bind(this.#form, 'change', this.#onFormChangeBound);
		Event.bind(this.#form, 'input', this.#onFormChangeBound);

		const runAtField = this.#getField('RunAt');
		if (runAtField)
		{
			Event.bind(runAtField, 'click', this.#openTimePickerBound);
		}

		const runAtTextField = this.#isFrameworkRunAt ? null : this.#getField('RunAt_text');
		if (runAtTextField)
		{
			Event.bind(runAtTextField, 'input', () => this.#clearRunAt());
			Event.bind(runAtTextField, 'change', () => this.#clearRunAt());
		}
	}

	#openTimePicker(): void
	{
		const input = this.#getField('RunAt');
		if (!input)
		{
			return;
		}

		const openPicker = () => {
			if (!this.#timePicker)
			{
				const frameworkOptions = this.#isFrameworkRunAt
					// The focus stays in the field: the time is typed there while the picker is open.
					? { autoFocus: false }
					: {};
				this.#timePicker = new BX.UI.DatePicker.DatePicker({
					targetNode: input,
					inputField: input,
					type: 'time',
					timePickerStyle: 'wheel',
					minuteStep: 5,
					...frameworkOptions,
					events: {
						onSelectChange: () => {
							this.#syncHidden();
						},
					},
				});
			}

			this.#timePicker.show();
			if (this.#isFrameworkRunAt)
			{
				// The wheel takes the focus on show whatever autoFocus says; the time is typed in the field.
				input.focus({ preventScroll: true });
			}
		};

		if (BX?.Runtime?.loadExtension)
		{
			BX.Runtime.loadExtension('ui.date-picker')
				.then(openPicker)
				.catch(() => {});
		}
		else
		{
			openPicker();
		}
	}

	#setupRunAtField(): void
	{
		if (this.#context && this.#setupFrameworkRunAtField())
		{
			return;
		}

		this.#setupLegacyRunAtField();
	}

	#setupLegacyRunAtField(): void
	{
		if (this.#runAtInput && this.#runAtHidden)
		{
			// Set up before the libraries loaded: the time of the value can be read only now, and a time
			// typed meanwhile is stored only now. An untouched value keeps its zone suffix and seconds.
			const storedTime = this.#extractTimeValue(this.#runAtHidden.value);
			if (!this.#runAtInput.value)
			{
				this.#runAtInput.value = storedTime;
			}
			else if (this.#runAtInput.value !== storedTime)
			{
				this.#syncHidden();
			}

			return;
		}

		const field = this.#form?.querySelector('[name="RunAt"]');
		if (!field)
		{
			return;
		}

		if (field.tagName === 'INPUT')
		{
			const input = Dom.create('input', {
				props: {
					type: 'text',
					autocomplete: 'off',
					value: this.#extractTimeValue(field.value),
					style: 'cursor: pointer; margin-right: 5px;',
				},
			});

			const calendarInput = field.parentNode.querySelector('.calendar-icon');
			Dom.style(field, 'display', 'none');
			Dom.style(calendarInput, 'display', 'none');

			Dom.insertBefore(input, field);

			Event.bind(input, 'input', () => this.#syncHidden());
			Event.bind(input, 'change', () => this.#syncHidden());

			this.#runAtInput = input;
			this.#runAtHidden = field;
		}
	}

	/**
	 * The datetime control of the framework opens a date calendar from its own input and button and
	 * takes no typed text, so it is hidden as a whole and the own time field takes its place in the
	 * row, in a frame of the same class: the zone select and its chevron keep their layout. The own
	 * field carries none of the classes the triggers of the framework picker look for on the row.
	 */
	#setupFrameworkRunAtField(): boolean
	{
		const valueNode = this.#getRow(RUN_AT_FIELD)?.querySelector(`[name="${CSS.escape(RUN_AT_FIELD)}"]`);
		const control = valueNode?.closest(FRAMEWORK_DATETIME_CONTROL);
		if (!control)
		{
			return false;
		}

		const root = control.closest(FRAMEWORK_DATETIME_ROOT) ?? control;
		const initialValue = this.#activityFields?.[RUN_AT_FIELD]?.value;
		this.#runAtValue = Type.isStringFilled(initialValue) ? initialValue : (valueNode.value ?? '');

		const input = Dom.create('input', {
			props: {
				type: 'text',
				autocomplete: 'off',
				value: this.#extractTimeValue(this.#runAtValue),
			},
			// The value of the input of the framework control, drawn without its class (see above).
			style: {
				flex: '1 1 auto',
				minWidth: '0',
				padding: '0',
				border: 'none',
				outline: 'none',
				background: 'transparent',
				fontFamily: 'inherit',
				fontSize: 'var(--ui-font-size-md)',
				fontWeight: 'var(--ui-font-weight-normal)',
				lineHeight: 'var(--ui-font-line-height-sm)',
				color: 'var(--ui-color-base-1)',
				cursor: 'pointer',
			},
		});

		Dom.attr(input, 'aria-label', this.#getRunAtAccessibleName());
		this.#mirrorRunAtAria(valueNode, input);

		const frame = Dom.create('div', {
			props: { className: control.className },
			children: [input],
		});

		Dom.style(control, 'display', 'none');
		Dom.insertBefore(frame, control);

		Event.bind(input, 'input', () => this.#syncHidden());
		Event.bind(input, 'change', () => this.#syncHidden());

		this.#runAtInput = input;
		this.#runAtZoneSelect = root.querySelector(FRAMEWORK_TIMEZONE_SELECT);
		this.#isFrameworkRunAt = true;

		return true;
	}

	/**
	 * The name the framework gives the field it renders: the caption of the row has no id to point at.
	 */
	#getRunAtAccessibleName(): string
	{
		const name = this.#activityFields?.[RUN_AT_FIELD]?.property?.Name;
		const trimmed = Type.isString(name) ? name.trim() : '';

		return Type.isStringFilled(trimmed) ? trimmed : RUN_AT_FIELD;
	}

	/**
	 * The framework puts the requirement, the description and the error of the field on its own
	 * input, which is hidden here, so they are carried over to the visible field as they change.
	 */
	#mirrorRunAtAria(valueNode: HTMLElement, input: HTMLInputElement): void
	{
		const copy = () => {
			MIRRORED_ARIA.forEach((attribute) => {
				Dom.attr(input, attribute, valueNode.getAttribute(attribute));
			});
		};

		copy();
		this.#runAtAriaObserver?.disconnect();
		this.#runAtAriaObserver = new MutationObserver(copy);
		this.#runAtAriaObserver.observe(valueNode, { attributes: true, attributeFilter: MIRRORED_ARIA });
	}

	/**
	 * Writes the typed or picked time into the field of the framework: the date of the value (or the
	 * default one) and its zone suffix stay, the format is the one the legacy markup stored.
	 */
	#writeFrameworkRunAt(): void
	{
		const context = this.#context;
		if (!context || !context.isActive() || !this.#runAtInput)
		{
			return;
		}

		let value = '';
		if (this.#runAtInput.value)
		{
			const time = this.#parseTimeToHM(this.#runAtInput.value);
			if (!time)
			{
				return;
			}

			const base = this.#getBaseDate();
			base.setHours(time.hours, time.minutes, 0, 0);
			value = `${this.#formatDateTime(base)}${this.#getFrameworkZoneSuffix()}`;
		}

		if (value === this.#runAtValue)
		{
			return;
		}

		this.#runAtValue = value;
		const pickedZone = this.#runAtZoneSelect?.value;
		const isWritten = context.writeFieldValue(RUN_AT_FIELD, value);
		// The framework seats the zone select by the offset of the value, and zones sharing one offset
		// are told apart only by the select: the zone the user picked stays shown and saved.
		if (this.#runAtZoneSelect && Type.isString(pickedZone))
		{
			this.#runAtZoneSelect.value = pickedZone;
		}

		if (isWritten || !context.isActive())
		{
			return;
		}

		const field = this.#form?.querySelector(`[name="${CSS.escape(RUN_AT_FIELD)}"]`);
		if (field && 'value' in field)
		{
			field.value = value;
		}
	}

	/**
	 * The zone suffix of the value is taken from the zone select of the framework as it stands now:
	 * the user may have picked a zone before typing the time. Without the select or its zone list,
	 * the suffix of the former value stays.
	 */
	#getFrameworkZoneSuffix(): string
	{
		const formerSuffix = this.#runAtValue.match(TIMEZONE_OFFSET)?.[0] ?? '';
		const select = this.#runAtZoneSelect;
		if (!select || !select.isConnected)
		{
			return formerSuffix;
		}

		const zone = this.#getFrameworkTimezones().find((item) => String(item?.value) === select.value);
		if (!zone)
		{
			return formerSuffix;
		}

		// Only a numeric offset is stored: the current zone of the user travels without a suffix.
		const offset = String(zone.offset);

		return NUMERIC_OFFSET.test(offset) ? ` [${offset}]` : '';
	}

	#getFrameworkTimezones(): Array<Object>
	{
		const fieldZones = this.#activityFields?.[RUN_AT_FIELD]?.property?.Settings?.timezones;
		if (Type.isArrayFilled(fieldZones))
		{
			return fieldZones;
		}

		const extensionZones = Extension.getSettings(FRAMEWORK_TIMEZONE_SETTINGS).get('timezones');

		return Type.isArray(extensionZones) ? extensionZones : [];
	}

	#syncHidden(): void
	{
		if (this.#isFrameworkRunAt)
		{
			this.#writeFrameworkRunAt();

			return;
		}

		if (!this.#runAtInput || !this.#runAtHidden)
		{
			return;
		}

		const timeValue = this.#runAtInput.value;
		if (!timeValue)
		{
			this.#clearRunAt();

			return;
		}

		const time = this.#parseTimeToHM(timeValue);
		if (!time || !this.#getFormatter())
		{
			return;
		}

		const base = this.#getBaseDate();
		base.setHours(time.hours, time.minutes, 0, 0);

		this.#runAtHidden.value = this.#formatDateTime(base);
	}

	#clearRunAt(): void
	{
		if (this.#runAtInput)
		{
			this.#runAtInput.value = '';
		}

		if (this.#runAtHidden)
		{
			this.#runAtHidden.value = '';
		}
	}

	#extractTimeValue(value: any): string
	{
		const date = this.#parseDateTime(value);

		return date ? this.#formatTime(date) : '';
	}

	#getBaseDate(): Date
	{
		return (
			this.#parseDateTime(this.#isFrameworkRunAt ? this.#runAtValue : this.#runAtHidden?.value)
			|| this.#parseDateTime(this.#getFieldSettings('RunAt')?.defaultDate)
			|| new Date()
		);
	}

	#parseDateTime(value: any): ?Date
	{
		if (!Type.isStringFilled(value))
		{
			return null;
		}

		const formatter = this.#getFormatter();
		const clean = value.replace(TIMEZONE_OFFSET, '').trim();
		if (!clean || !formatter)
		{
			return null;
		}

		try
		{
			return formatter.parse(clean) || null;
		}
		catch
		{
			return null;
		}
	}

	#formatTime(date: Date): string
	{
		const formatter = this.#getFormatter();

		return formatter ? formatter.format(formatter.getFormat('SHORT_TIME_FORMAT'), date) : '';
	}

	#formatDateTime(date: Date): string
	{
		const formatter = this.#getFormatter();

		return formatter ? formatter.format(formatter.getFormat('FORMAT_DATETIME'), date) : '';
	}

	#parseTimeToHM(value: any): ?{ hours: number, minutes: number }
	{
		if (!Type.isString(value))
		{
			return null;
		}

		const meridiem = value.match(TIME_WITH_MERIDIEM);
		if (meridiem)
		{
			let hours = parseInt(meridiem[1], 10);
			const minutes = parseInt(meridiem[2], 10);
			const isPm = meridiem[3].toLowerCase() === 'p';

			if (isPm)
			{
				hours = hours === 12 ? 12 : hours + 12;
			}
			else
			{
				hours = hours === 12 ? 0 : hours;
			}

			return this.#normalizeHM(hours, minutes);
		}

		const plain = value.match(TIME_PLAIN);
		if (plain)
		{
			return this.#normalizeHM(parseInt(plain[1], 10), parseInt(plain[2], 10));
		}

		return null;
	}

	#normalizeHM(hours: number, minutes: number): ?{ hours: number, minutes: number }
	{
		if (
			Number.isNaN(hours)
			|| Number.isNaN(minutes)
			|| hours < 0 || hours > 23
			|| minutes < 0 || minutes > 59
		)
		{
			return null;
		}

		return { hours, minutes };
	}

	#updateVisibility(isUserChange: boolean): void
	{
		if (this.#hasActiveVisibility)
		{
			this.#visibilityController?.refresh();
			if (this.#context && isUserChange && !this.#isExpressionMode())
			{
				ALL_FIELDS
					.filter((fieldName) => this.#knownStates.get(fieldName) === 'hidden')
					.forEach((fieldName) => this.#resetThroughContext(fieldName))
				;
			}

			return;
		}

		const isExpression = this.#isExpressionMode();
		const type = this.#scheduleState?.value;
		const currentConfig = SCHEDULE_CONFIG[type] || SCHEDULE_CONFIG.once;
		const shownRows = isExpression ? ALL_ROWS : currentConfig.rows;

		ALL_ROWS.forEach((rowName) => {
			const row = this.#getRow(rowName);
			if (row)
			{
				if (shownRows.includes(rowName))
				{
					Dom.show(row);
				}
				else
				{
					Dom.hide(row);
				}
			}
		});

		if (this.#context)
		{
			if (isUserChange && !isExpression)
			{
				ALL_FIELDS
					.filter((fieldName) => !currentConfig.fields.includes(fieldName))
					.forEach((fieldName) => this.#resetThroughContext(fieldName))
				;
			}

			return;
		}

		ALL_FIELDS.forEach((fieldName) => {
			const field = this.#getField(fieldName);
			if (field)
			{
				const shouldEnable = currentConfig.fields.includes(fieldName);
				field.disabled = !shouldEnable;

				if (!shouldEnable)
				{
					if (fieldName === 'WeekDays')
					{
						this.#clearWeekDays();
					}
					else
					{
						field.value = '';
					}
				}
			}
		});
	}

	/**
	 * Resets a hidden field of the framework. A field the framework does not hold (a placeholder of the
	 * server) answers false while the context is alive and is cleared the legacy way, without disabling.
	 */
	#resetThroughContext(fieldName: string): void
	{
		const context = this.#context;
		if (!context || !context.isActive())
		{
			return;
		}

		const emptyValue = fieldName === 'WeekDays' ? [] : '';
		if (this.#isSameValue(this.#readValue(fieldName), emptyValue))
		{
			return;
		}

		if (context.writeFieldValue(fieldName, emptyValue) || !context.isActive())
		{
			return;
		}

		const field = this.#getField(fieldName);
		if (field?.options)
		{
			for (const option of field.options)
			{
				option.selected = false;
			}
		}
		else if (field && 'value' in field)
		{
			field.value = '';
		}
	}

	#isSameValue(current: ?(string | string[]), next: string | string[]): boolean
	{
		if (Type.isNil(current))
		{
			return false;
		}

		const currentList = Type.isArray(current) ? current : [current].filter((value) => value !== '');
		const nextList = Type.isArray(next) ? next : [next].filter((value) => value !== '');

		return currentList.length === nextList.length
			&& currentList.every((value, index) => value === nextList[index]);
	}

	/**
	 * The value of a field by its name in both markups: a native select, the checked options of
	 * a framework list, otherwise the named input (the hidden input of a framework dropdown).
	 */
	#readValue(name: string): ?(string | string[])
	{
		const form = this.#form;
		if (!form)
		{
			return null;
		}

		const single = CSS.escape(name);
		const multiple = CSS.escape(`${name}[]`);
		const select = form.querySelector(`select[name="${single}"], select[name="${multiple}"]`);
		if (select)
		{
			return select.multiple
				? [...select.selectedOptions].map((option) => option.value)
				: select.value
			;
		}

		const isMultiple = form.querySelector(`[name="${multiple}"]`) !== null;
		const inputs = [...form.querySelectorAll(`input[name="${single}"], input[name="${multiple}"]`)];
		if (inputs.length === 0)
		{
			return null;
		}

		const values = inputs
			.filter((input) => !['radio', 'checkbox'].includes(input.type) || input.checked)
			.map((input) => input.value)
		;
		if (isMultiple)
		{
			return values.filter((value) => value !== '');
		}

		return values[0] ?? '';
	}

	#readExpression(name: string): string
	{
		if (!this.#form)
		{
			return '';
		}

		const expression = ajax.prepareForm(this.#form).data?.[`${name}_text`];

		return Type.isString(expression) ? expression : '';
	}

	#getField(name: string): ?HTMLElement
	{
		if (name === 'RunAt' && this.#runAtInput)
		{
			return this.#runAtInput;
		}

		return (
			this.#form?.[`id_${name}`]
			|| this.#form?.elements?.[name]
			|| this.#form?.querySelector(`[name="${CSS.escape(name)}"]`)
		);
	}

	#getFieldSettings(name: string): {[string]: any}
	{
		const field = this.#activityFields?.[name];

		return Type.isPlainObject(field?.property?.Settings) ? field.property.Settings : {};
	}

	#getRow(name: string): ?HTMLElement
	{
		return this.#form?.querySelector(`#row_${CSS.escape(name)}`);
	}

	#clearWeekDays(): void
	{
		const weekField = this.#getField('WeekDays');
		if (!weekField)
		{
			return;
		}

		weekField.disabled = true;
		if (!weekField.options)
		{
			weekField.value = '';

			return;
		}

		for (const option of weekField.options)
		{
			option.selected = false;
		}
	}
}
