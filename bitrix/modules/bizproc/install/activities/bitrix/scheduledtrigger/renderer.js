/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const SCHEDULE_CONFIG = {
		weekly: {
			rows: ['Interval', 'WeekDays'],
			fields: ['Interval', 'WeekDays']
		},
		monthly: {
			rows: ['Interval', 'MonthDay'],
			fields: ['Interval', 'MonthDay']
		},
		yearly: {
			rows: ['Interval', 'YearMonth', 'MonthDay'],
			fields: ['Interval', 'YearMonth', 'MonthDay']
		},
		daily: {
			rows: ['Interval'],
			fields: ['Interval']
		},
		hourly: {
			rows: ['Interval'],
			fields: ['Interval']
		},
		once: {
			rows: [],
			fields: []
		}
	};
	const ALL_ROWS = ['Interval', 'WeekDays', 'MonthDay', 'YearMonth'];
	const ALL_FIELDS = ['Interval', 'WeekDays', 'MonthDay', 'YearMonth'];
	const SCHEDULE_TYPE_FIELD = 'ScheduleType';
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
	class ScheduledTriggerRenderer {
		#form = null;
		#timePicker = null;
		#runAtInput = null;
		#runAtHidden = null;
		#isFrameworkRunAt = false;
		#runAtValue = '';
		#runAtZoneSelect = null;
		#openTimePickerBound = null;
		#activityFields = {};
		#visibilityController = null;
		#hasActiveVisibility = false;
		#context = null;
		#scheduleState = null;
		#knownStates = new Map();
		#onFormChangeBound = null;
		#runAtAriaObserver = null;
		async afterFormRender(form, activityFields = {}, context) {
			this.#form = form;
			this.#context = main_core.Type.isObject(context) ? context : null;
			this.#activityFields = activityFields;
			const fields = main_core.Type.isPlainObject(activityFields) ? Object.values(activityFields) : [];
			this.#hasActiveVisibility = fields.some(field => field?.meta?.visibilityActive === true && Object.hasOwn(field.property ?? {}, 'Visibility'));
			this.#onFormChangeBound = this.#onFormChange.bind(this);
			this.#openTimePickerBound = this.#openTimePicker.bind(this);
			if (!this.#context) {
				// The server markup shows a date and time with a calendar until the libraries below load.
				this.#setupLegacyRunAtField();
			}
			await Promise.all([this.#ensureDateLib(), this.#loadVisibilityController(fields)]);
			if (this.#isStale()) {
				this.#visibilityController?.destroy();
				this.#visibilityController = null;
				return;
			}
			this.#setupRunAtField();
			this.#bindEvents();
			this.#scheduleState = this.#readScheduleState();
			this.#updateVisibility(false);
		}
		#isStale() {
			return this.#context !== null && !this.#context.isActive();
		}
		#onFormChange() {
			const state = this.#readScheduleState();
			const previous = this.#scheduleState;
			if (previous && previous.value === state.value && previous.expression === state.expression) {
				return;
			}
			this.#scheduleState = state;
			this.#updateVisibility(true);
		}
		#readScheduleState() {
			const value = this.#readValue(SCHEDULE_TYPE_FIELD);
			return {
				value: main_core.Type.isString(value) ? value : '',
				// The legacy markup keeps its former behaviour: the rows follow the value of the select only.
				expression: this.#context ? this.#readExpression(SCHEDULE_TYPE_FIELD) : ''
			};
		}
		#isExpressionMode() {
			return this.#scheduleState !== null && this.#scheduleState.expression.trim() !== '';
		}
		async #loadVisibilityController(fields) {
			if (!this.#hasActiveVisibility) {
				return;
			}
			try {
				const {
					VisibilityController
				} = await main_core.Runtime.loadExtension('bizproc.feature.settings-visibility');
				this.#visibilityController = new VisibilityController({
					form: this.#form,
					activityFields: fields,
					getCurrentValue: (_propertyKey, fieldName) => this.#readVisibilityValue(fieldName),
					resolveElement: settingKey => this.#getRow(settingKey),
					onKnownState: (settingKey, state) => this.#applyKnownVisibility(settingKey, state)
				});
			} catch {
				this.#visibilityController = null;
			}
		}
		#readVisibilityValue(fieldName) {
			if (!this.#context) {
				return this.#getField(fieldName)?.value;
			}
			const expression = this.#readExpression(fieldName);
			if (expression.trim() !== '') {
				// The value of an expression is unknown at setup: the controller keeps the rows as they are.
				return expression;
			}
			return this.#readValue(fieldName) ?? undefined;
		}
		#applyKnownVisibility(settingKey, state) {
			if (!ALL_FIELDS.includes(settingKey)) {
				return;
			}
			if (this.#context) {
				this.#knownStates.set(settingKey, state);
				return;
			}
			const field = this.#getField(settingKey);
			if (field) {
				field.disabled = state === 'hidden';
				if (state === 'hidden') {
					if (settingKey === 'WeekDays') {
						this.#clearWeekDays();
					} else {
						field.value = '';
					}
				}
			}
		}
		#ensureDateLib() {
			if (this.#getFormatter()) {
				return Promise.resolve();
			}
			if (BX?.Runtime?.loadExtension) {
				return BX.Runtime.loadExtension('main.date').catch(() => {});
			}
			return Promise.resolve();
		}
		#getFormatter() {
			return !main_core.Type.isUndefined(window.BX) && BX.Main && BX.Main.DateTimeFormat || null;
		}
		destroy() {
			this.#visibilityController?.destroy();
			this.#visibilityController = null;
			this.#runAtAriaObserver?.disconnect();
			this.#runAtAriaObserver = null;
			this.#runAtZoneSelect = null;
			if (this.#form && this.#onFormChangeBound) {
				main_core.Event.unbind(this.#form, 'change', this.#onFormChangeBound);
				main_core.Event.unbind(this.#form, 'input', this.#onFormChangeBound);
			}
			this.#onFormChangeBound = null;
			this.#knownStates.clear();
			this.#timePicker?.hide();
			this.#timePicker?.destroy();
			this.#timePicker = null;
		}
		#bindEvents() {
			// The fields of bizproc.fields sound their change from their root and without a name.
			main_core.Event.bind(this.#form, 'change', this.#onFormChangeBound);
			main_core.Event.bind(this.#form, 'input', this.#onFormChangeBound);
			const runAtField = this.#getField('RunAt');
			if (runAtField) {
				main_core.Event.bind(runAtField, 'click', this.#openTimePickerBound);
			}
			const runAtTextField = this.#isFrameworkRunAt ? null : this.#getField('RunAt_text');
			if (runAtTextField) {
				main_core.Event.bind(runAtTextField, 'input', () => this.#clearRunAt());
				main_core.Event.bind(runAtTextField, 'change', () => this.#clearRunAt());
			}
		}
		#openTimePicker() {
			const input = this.#getField('RunAt');
			if (!input) {
				return;
			}
			const openPicker = () => {
				if (!this.#timePicker) {
					const frameworkOptions = this.#isFrameworkRunAt
					// The focus stays in the field: the time is typed there while the picker is open.
					? {
						autoFocus: false
					} : {};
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
							}
						}
					});
				}
				this.#timePicker.show();
				if (this.#isFrameworkRunAt) {
					// The wheel takes the focus on show whatever autoFocus says; the time is typed in the field.
					input.focus({
						preventScroll: true
					});
				}
			};
			if (BX?.Runtime?.loadExtension) {
				BX.Runtime.loadExtension('ui.date-picker').then(openPicker).catch(() => {});
			} else {
				openPicker();
			}
		}
		#setupRunAtField() {
			if (this.#context && this.#setupFrameworkRunAtField()) {
				return;
			}
			this.#setupLegacyRunAtField();
		}
		#setupLegacyRunAtField() {
			if (this.#runAtInput && this.#runAtHidden) {
				// Set up before the libraries loaded: the time of the value can be read only now, and a time
				// typed meanwhile is stored only now. An untouched value keeps its zone suffix and seconds.
				const storedTime = this.#extractTimeValue(this.#runAtHidden.value);
				if (!this.#runAtInput.value) {
					this.#runAtInput.value = storedTime;
				} else if (this.#runAtInput.value !== storedTime) {
					this.#syncHidden();
				}
				return;
			}
			const field = this.#form?.querySelector('[name="RunAt"]');
			if (!field) {
				return;
			}
			if (field.tagName === 'INPUT') {
				const input = main_core.Dom.create('input', {
					props: {
						type: 'text',
						autocomplete: 'off',
						value: this.#extractTimeValue(field.value),
						style: 'cursor: pointer; margin-right: 5px;'
					}
				});
				const calendarInput = field.parentNode.querySelector('.calendar-icon');
				main_core.Dom.style(field, 'display', 'none');
				main_core.Dom.style(calendarInput, 'display', 'none');
				main_core.Dom.insertBefore(input, field);
				main_core.Event.bind(input, 'input', () => this.#syncHidden());
				main_core.Event.bind(input, 'change', () => this.#syncHidden());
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
		#setupFrameworkRunAtField() {
			const valueNode = this.#getRow(RUN_AT_FIELD)?.querySelector(`[name="${CSS.escape(RUN_AT_FIELD)}"]`);
			const control = valueNode?.closest(FRAMEWORK_DATETIME_CONTROL);
			if (!control) {
				return false;
			}
			const root = control.closest(FRAMEWORK_DATETIME_ROOT) ?? control;
			const initialValue = this.#activityFields?.[RUN_AT_FIELD]?.value;
			this.#runAtValue = main_core.Type.isStringFilled(initialValue) ? initialValue : valueNode.value ?? '';
			const input = main_core.Dom.create('input', {
				props: {
					type: 'text',
					autocomplete: 'off',
					value: this.#extractTimeValue(this.#runAtValue)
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
					cursor: 'pointer'
				}
			});
			main_core.Dom.attr(input, 'aria-label', this.#getRunAtAccessibleName());
			this.#mirrorRunAtAria(valueNode, input);
			const frame = main_core.Dom.create('div', {
				props: {
					className: control.className
				},
				children: [input]
			});
			main_core.Dom.style(control, 'display', 'none');
			main_core.Dom.insertBefore(frame, control);
			main_core.Event.bind(input, 'input', () => this.#syncHidden());
			main_core.Event.bind(input, 'change', () => this.#syncHidden());
			this.#runAtInput = input;
			this.#runAtZoneSelect = root.querySelector(FRAMEWORK_TIMEZONE_SELECT);
			this.#isFrameworkRunAt = true;
			return true;
		}

		/**
		 * The name the framework gives the field it renders: the caption of the row has no id to point at.
		 */
		#getRunAtAccessibleName() {
			const name = this.#activityFields?.[RUN_AT_FIELD]?.property?.Name;
			const trimmed = main_core.Type.isString(name) ? name.trim() : '';
			return main_core.Type.isStringFilled(trimmed) ? trimmed : RUN_AT_FIELD;
		}

		/**
		 * The framework puts the requirement, the description and the error of the field on its own
		 * input, which is hidden here, so they are carried over to the visible field as they change.
		 */
		#mirrorRunAtAria(valueNode, input) {
			const copy = () => {
				MIRRORED_ARIA.forEach(attribute => {
					main_core.Dom.attr(input, attribute, valueNode.getAttribute(attribute));
				});
			};
			copy();
			this.#runAtAriaObserver?.disconnect();
			this.#runAtAriaObserver = new MutationObserver(copy);
			this.#runAtAriaObserver.observe(valueNode, {
				attributes: true,
				attributeFilter: MIRRORED_ARIA
			});
		}

		/**
		 * Writes the typed or picked time into the field of the framework: the date of the value (or the
		 * default one) and its zone suffix stay, the format is the one the legacy markup stored.
		 */
		#writeFrameworkRunAt() {
			const context = this.#context;
			if (!context || !context.isActive() || !this.#runAtInput) {
				return;
			}
			let value = '';
			if (this.#runAtInput.value) {
				const time = this.#parseTimeToHM(this.#runAtInput.value);
				if (!time) {
					return;
				}
				const base = this.#getBaseDate();
				base.setHours(time.hours, time.minutes, 0, 0);
				value = `${this.#formatDateTime(base)}${this.#getFrameworkZoneSuffix()}`;
			}
			if (value === this.#runAtValue) {
				return;
			}
			this.#runAtValue = value;
			const pickedZone = this.#runAtZoneSelect?.value;
			const isWritten = context.writeFieldValue(RUN_AT_FIELD, value);
			// The framework seats the zone select by the offset of the value, and zones sharing one offset
			// are told apart only by the select: the zone the user picked stays shown and saved.
			if (this.#runAtZoneSelect && main_core.Type.isString(pickedZone)) {
				this.#runAtZoneSelect.value = pickedZone;
			}
			if (isWritten || !context.isActive()) {
				return;
			}
			const field = this.#form?.querySelector(`[name="${CSS.escape(RUN_AT_FIELD)}"]`);
			if (field && 'value' in field) {
				field.value = value;
			}
		}

		/**
		 * The zone suffix of the value is taken from the zone select of the framework as it stands now:
		 * the user may have picked a zone before typing the time. Without the select or its zone list,
		 * the suffix of the former value stays.
		 */
		#getFrameworkZoneSuffix() {
			const formerSuffix = this.#runAtValue.match(TIMEZONE_OFFSET)?.[0] ?? '';
			const select = this.#runAtZoneSelect;
			if (!select || !select.isConnected) {
				return formerSuffix;
			}
			const zone = this.#getFrameworkTimezones().find(item => String(item?.value) === select.value);
			if (!zone) {
				return formerSuffix;
			}

			// Only a numeric offset is stored: the current zone of the user travels without a suffix.
			const offset = String(zone.offset);
			return NUMERIC_OFFSET.test(offset) ? ` [${offset}]` : '';
		}
		#getFrameworkTimezones() {
			const fieldZones = this.#activityFields?.[RUN_AT_FIELD]?.property?.Settings?.timezones;
			if (main_core.Type.isArrayFilled(fieldZones)) {
				return fieldZones;
			}
			const extensionZones = main_core.Extension.getSettings(FRAMEWORK_TIMEZONE_SETTINGS).get('timezones');
			return main_core.Type.isArray(extensionZones) ? extensionZones : [];
		}
		#syncHidden() {
			if (this.#isFrameworkRunAt) {
				this.#writeFrameworkRunAt();
				return;
			}
			if (!this.#runAtInput || !this.#runAtHidden) {
				return;
			}
			const timeValue = this.#runAtInput.value;
			if (!timeValue) {
				this.#clearRunAt();
				return;
			}
			const time = this.#parseTimeToHM(timeValue);
			if (!time || !this.#getFormatter()) {
				return;
			}
			const base = this.#getBaseDate();
			base.setHours(time.hours, time.minutes, 0, 0);
			this.#runAtHidden.value = this.#formatDateTime(base);
		}
		#clearRunAt() {
			if (this.#runAtInput) {
				this.#runAtInput.value = '';
			}
			if (this.#runAtHidden) {
				this.#runAtHidden.value = '';
			}
		}
		#extractTimeValue(value) {
			const date = this.#parseDateTime(value);
			return date ? this.#formatTime(date) : '';
		}
		#getBaseDate() {
			return this.#parseDateTime(this.#isFrameworkRunAt ? this.#runAtValue : this.#runAtHidden?.value) || this.#parseDateTime(this.#getFieldSettings('RunAt')?.defaultDate) || new Date();
		}
		#parseDateTime(value) {
			if (!main_core.Type.isStringFilled(value)) {
				return null;
			}
			const formatter = this.#getFormatter();
			const clean = value.replace(TIMEZONE_OFFSET, '').trim();
			if (!clean || !formatter) {
				return null;
			}
			try {
				return formatter.parse(clean) || null;
			} catch {
				return null;
			}
		}
		#formatTime(date) {
			const formatter = this.#getFormatter();
			return formatter ? formatter.format(formatter.getFormat('SHORT_TIME_FORMAT'), date) : '';
		}
		#formatDateTime(date) {
			const formatter = this.#getFormatter();
			return formatter ? formatter.format(formatter.getFormat('FORMAT_DATETIME'), date) : '';
		}
		#parseTimeToHM(value) {
			if (!main_core.Type.isString(value)) {
				return null;
			}
			const meridiem = value.match(TIME_WITH_MERIDIEM);
			if (meridiem) {
				let hours = parseInt(meridiem[1], 10);
				const minutes = parseInt(meridiem[2], 10);
				const isPm = meridiem[3].toLowerCase() === 'p';
				if (isPm) {
					hours = hours === 12 ? 12 : hours + 12;
				} else {
					hours = hours === 12 ? 0 : hours;
				}
				return this.#normalizeHM(hours, minutes);
			}
			const plain = value.match(TIME_PLAIN);
			if (plain) {
				return this.#normalizeHM(parseInt(plain[1], 10), parseInt(plain[2], 10));
			}
			return null;
		}
		#normalizeHM(hours, minutes) {
			if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
				return null;
			}
			return {
				hours,
				minutes
			};
		}
		#updateVisibility(isUserChange) {
			if (this.#hasActiveVisibility) {
				this.#visibilityController?.refresh();
				if (this.#context && isUserChange && !this.#isExpressionMode()) {
					ALL_FIELDS.filter(fieldName => this.#knownStates.get(fieldName) === 'hidden').forEach(fieldName => this.#resetThroughContext(fieldName));
				}
				return;
			}
			const isExpression = this.#isExpressionMode();
			const type = this.#scheduleState?.value;
			const currentConfig = SCHEDULE_CONFIG[type] || SCHEDULE_CONFIG.once;
			const shownRows = isExpression ? ALL_ROWS : currentConfig.rows;
			ALL_ROWS.forEach(rowName => {
				const row = this.#getRow(rowName);
				if (row) {
					if (shownRows.includes(rowName)) {
						main_core.Dom.show(row);
					} else {
						main_core.Dom.hide(row);
					}
				}
			});
			if (this.#context) {
				if (isUserChange && !isExpression) {
					ALL_FIELDS.filter(fieldName => !currentConfig.fields.includes(fieldName)).forEach(fieldName => this.#resetThroughContext(fieldName));
				}
				return;
			}
			ALL_FIELDS.forEach(fieldName => {
				const field = this.#getField(fieldName);
				if (field) {
					const shouldEnable = currentConfig.fields.includes(fieldName);
					field.disabled = !shouldEnable;
					if (!shouldEnable) {
						if (fieldName === 'WeekDays') {
							this.#clearWeekDays();
						} else {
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
		#resetThroughContext(fieldName) {
			const context = this.#context;
			if (!context || !context.isActive()) {
				return;
			}
			const emptyValue = fieldName === 'WeekDays' ? [] : '';
			if (this.#isSameValue(this.#readValue(fieldName), emptyValue)) {
				return;
			}
			if (context.writeFieldValue(fieldName, emptyValue) || !context.isActive()) {
				return;
			}
			const field = this.#getField(fieldName);
			if (field?.options) {
				for (const option of field.options) {
					option.selected = false;
				}
			} else if (field && 'value' in field) {
				field.value = '';
			}
		}
		#isSameValue(current, next) {
			if (main_core.Type.isNil(current)) {
				return false;
			}
			const currentList = main_core.Type.isArray(current) ? current : [current].filter(value => value !== '');
			const nextList = main_core.Type.isArray(next) ? next : [next].filter(value => value !== '');
			return currentList.length === nextList.length && currentList.every((value, index) => value === nextList[index]);
		}

		/**
		 * The value of a field by its name in both markups: a native select, the checked options of
		 * a framework list, otherwise the named input (the hidden input of a framework dropdown).
		 */
		#readValue(name) {
			const form = this.#form;
			if (!form) {
				return null;
			}
			const single = CSS.escape(name);
			const multiple = CSS.escape(`${name}[]`);
			const select = form.querySelector(`select[name="${single}"], select[name="${multiple}"]`);
			if (select) {
				return select.multiple ? [...select.selectedOptions].map(option => option.value) : select.value;
			}
			const isMultiple = form.querySelector(`[name="${multiple}"]`) !== null;
			const inputs = [...form.querySelectorAll(`input[name="${single}"], input[name="${multiple}"]`)];
			if (inputs.length === 0) {
				return null;
			}
			const values = inputs.filter(input => !['radio', 'checkbox'].includes(input.type) || input.checked).map(input => input.value);
			if (isMultiple) {
				return values.filter(value => value !== '');
			}
			return values[0] ?? '';
		}
		#readExpression(name) {
			if (!this.#form) {
				return '';
			}
			const expression = main_core.ajax.prepareForm(this.#form).data?.[`${name}_text`];
			return main_core.Type.isString(expression) ? expression : '';
		}
		#getField(name) {
			if (name === 'RunAt' && this.#runAtInput) {
				return this.#runAtInput;
			}
			return this.#form?.[`id_${name}`] || this.#form?.elements?.[name] || this.#form?.querySelector(`[name="${CSS.escape(name)}"]`);
		}
		#getFieldSettings(name) {
			const field = this.#activityFields?.[name];
			return main_core.Type.isPlainObject(field?.property?.Settings) ? field.property.Settings : {};
		}
		#getRow(name) {
			return this.#form?.querySelector(`#row_${CSS.escape(name)}`);
		}
		#clearWeekDays() {
			const weekField = this.#getField('WeekDays');
			if (!weekField) {
				return;
			}
			weekField.disabled = true;
			if (!weekField.options) {
				weekField.value = '';
				return;
			}
			for (const option of weekField.options) {
				option.selected = false;
			}
		}
	}

	exports.ScheduledTriggerRenderer = ScheduledTriggerRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
