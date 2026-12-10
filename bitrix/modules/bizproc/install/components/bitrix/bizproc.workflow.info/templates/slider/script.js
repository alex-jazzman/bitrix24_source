/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core, main_core_events, bizproc_task_dependentFields, bizproc_a11y, ui_dialogs_messagebox, ui_buttons, bizproc_task) {
	'use strict';

	class ValidateHelper {
		static #NEED_PATTERN = new Set(['S:HTML', 'email', 'phone', 'web', 'im', 'E:EList']);
		static #MULTIPLE_WITH_NO_BRACKETS = new Set([...ValidateHelper.#NEED_PATTERN, 'user', 'S:employee', 'sms_sender', 'mail_sender']);
		static checkRequiredFieldsFilled(formData, requiredFields) {
			const errors = [];
			for (const requiredField of requiredFields) {
				const fieldId = this.#getFieldId(requiredField);
				const values = this.#getFieldValues(formData, requiredField, fieldId);
				if (!main_core.Type.isArrayFilled(values)) {
					const originalFieldId = requiredField.FieldId ?? requiredField.Id;
					if (!formData.keys().every(key => !key.includes(originalFieldId))) {
						continue;
					}
				}
				if (this.#isFieldEmpty(requiredField, values)) {
					errors.push({
						message: main_core.Loc.getMessage('BPWFI_SLIDER_ARGUMENT_NULL', {
							'#PARAM#': requiredField.Name
						}),
						fieldId: requiredField.Id
					});
				}
			}
			return errors;
		}
		static validateFields(formData, fields, options = {}) {
			const errors = [];
			const required = new Set((options.requiredFields ?? fields.filter(field => field.Required)).map(field => field.Id));
			const aliases = {
				B: 'bool',
				'UF:boolean': 'bool',
				'UF:date': 'date',
				'S:Date': 'date',
				'S:DateTime': 'datetime',
				L: 'select',
				T: 'text',
				N: 'double',
				S: 'string',
				F: 'file',
				'S:DiskFile': 'file',
				'UF:iblock_element': 'int',
				'E:EList': 'int',
				'S:HTML': 'text',
				'S:employee': 'user',
				sms_sender: 'string',
				mail_sender: 'string',
				email: 'string',
				phone: 'string',
				web: 'string',
				im: 'string'
			};
			let canFastClose = !options.isBulk;
			for (const field of fields ?? []) {
				const type = aliases[field.Type] ?? field.Type;
				const filled = this.#getValidationValues(formData, field, type);
				const supported = ['bool', 'date', 'datetime', 'double', 'file', 'int', 'select', 'string', 'text', 'user', 'internalselect', 'entityselector', 'conditiongroup', 'time', 'document_type', 'nodereference'].includes(type);
				canFastClose = canFastClose && supported && type !== 'file';
				let message = null;
				if (required.has(field.Id) && (supported ? filled.length === 0 : this.checkRequiredFieldsFilled(formData, [field]).length > 0)) {
					message = 'BPWFI_SLIDER_ARGUMENT_NULL';
				} else if (supported && (options.validateValues !== false || field.Id === 'task_comment') && filled.some(value => !this.#isValidValue(value, type, field, options))) {
					message = 'BPWFI_SLIDER_ARGUMENT_INVALID_FORMAT';
				}
				if (message) {
					errors.push({
						fieldId: field.Id,
						message: main_core.Loc.getMessage(message, {
							'#PARAM#': field.Name
						})
					});
				}
			}
			return {
				errors,
				canFastClose: canFastClose && errors.length === 0
			};
		}
		static #getValidationValues(formData, field, type) {
			const id = field.FieldId ?? field.Id;
			let values = this.#getFieldValues(formData, field, this.#getFieldId(field));
			const expressions = formData.getAll(`${id}_text`).filter(value => value !== '');
			values = [...values, ...expressions];
			if (type === 'entityselector' || type === 'document_type') {
				const pairs = new Map();
				for (const [key, value] of formData.entries()) {
					if (!key.startsWith(`${id}[`)) {
						continue;
					}
					const match = key.slice(id.length).match(/^(\[\d+])?\[(id|entityId)]$/);
					if (match) {
						const row = pairs.get(match[1] ?? '') ?? {};
						row[match[2]] = value;
						pairs.set(match[1] ?? '', row);
					}
				}
				values = [...values, ...pairs.values()];
			}
			if (type === 'user') {
				values = values.flatMap(value => this.#isExpression(String(value)) ? [value] : String(value).split(/[,;]/).map(part => part.trim()));
			}
			return values.filter(value => main_core.Type.isFile(value) ? value.name !== '' : value !== '' && !main_core.Type.isNil(value));
		}
		static #isValidValue(value, type, field, options) {
			if (main_core.Type.isString(value) && this.#isExpression(value)) {
				return type !== 'nodereference';
			}
			const rule = field.Settings?.ValueRule ?? {};
			const text = String(value);
			switch (type) {
				case 'int':
					{
						const number = text.replaceAll(' ', '');
						if (!/^[\d-]+$/.test(number)) {
							return false;
						}
						const integer = BigInt(number.match(/^-?\d+/)?.[0] ?? '0');
						return (main_core.Type.isNil(rule.Min) || integer >= BigInt(rule.Min)) && (main_core.Type.isNil(rule.Max) || integer <= BigInt(rule.Max));
					}
				case 'double':
					return /^[\t\n\v\f\r]*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?[\t\n\v\f\r]*$/.test(text.replaceAll(' ', '').replaceAll(',', '.'));
				case 'bool':
					return /^(?:y|n|yes|no|true|false|1|0)$/i.test(text);
				case 'string':
				case 'text':
					return main_core.Type.isNil(rule.MaxLength) || [...text].length <= Number(rule.MaxLength);
				case 'date':
				case 'datetime':
					return this.#isValidDate(text, type, options);
				case 'time':
					return this.#isValidTime(text, options.shortTimeFormat);
				case 'select':
				case 'internalselect':
					{
						let choices = field.Options;
						if (!choices || !main_core.Type.isPlainObject(choices)) {
							choices = {};
							for (const control of options.formElement?.elements ?? []) {
								if (control.name === this.#getFieldId(field)) {
									for (const option of control.options ?? [control]) {
										choices[option.value] = option.text;
									}
								}
							}
						}
						return Object.hasOwn(choices, text) || Object.values(choices).includes(text);
					}
				case 'user':
					return /^(?:\d+|user_\d+|group_[\da-z]+)$/i.test(text) || /\[\d+]/.test(text) || /\[([a-z]+\w+)]$/i.test(text) || Object.entries(options.userGroups ?? field.Options ?? {}).some(([key, label]) => text.toLowerCase() === key.toLowerCase() || text.toLowerCase() === String(label).toLowerCase());
				case 'entityselector':
				case 'document_type':
					return main_core.Type.isString(value) || Boolean(value.id && value.entityId);
				case 'nodereference':
					return !field.SourceUnavailable;
				default:
					return true;
			}
		}
		static #isExpression(value) {
			return /{[=~][^}]+}/.test(value) || /^\s*(?:=[\S\s]*|{{.*?}})\s*$/.test(value);
		}
		static #isValidTime(value, shortTimeFormat) {
			const format = shortTimeFormat ?? 'H:i';
			const tokens = [];
			const pattern = format.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&').replaceAll(/[AGHag-i]/g, token => {
				tokens.push(token);
				return /[Aa]/.test(token) ? '(am|pm)' : '(\\d{1,2})';
			});
			const culture = value.trim().match(new RegExp(`^${pattern}$`, 'i'));
			if (culture) {
				const parts = {};
				tokens.forEach((token, index) => {
					parts[token] = culture[index + 1];
				});
				const hour = Number(parts.H ?? parts.G ?? parts.h ?? parts.g);
				return Number(parts.i) < 60 && (parts.a || parts.A ? hour >= 1 && hour <= 12 : hour < 24);
			}
			const native = value.trim().match(/^(\d{1,2}):(\d{2})(?: \[-?\d+])?$/);
			return native !== null && Number(native[1]) < 24 && Number(native[2]) < 60;
		}
		static #isValidDate(value, type, options) {
			if (type === 'datetime' && this.#isValidDate(value, 'date', options)) {
				return true;
			}
			const mask = type === 'date' ? options.dateFormat ?? main_core.Loc.getMessage('FORMAT_DATE') : options.dateTimeFormat ?? main_core.Loc.getMessage('FORMAT_DATETIME');
			const tokens = [];
			const pattern = String(mask).replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&').replaceAll(/YYYY|MMMM|DD|MI|MM|HH|SS|TT|GG|M|H|T|G/g, token => {
				tokens.push(token);
				return token === 'M' || token === 'MMMM' ? '(.+?)' : token === 'T' || token === 'TT' ? '(am|pm|AM|PM)' : '(\\d{1,4})';
			});
			const datePattern = mask.endsWith(':SS') ? `${pattern.slice(0, -10)}(?::(\\d{1,4}))?` : pattern;
			const match = value.match(new RegExp(`^${datePattern}$`));
			if (!match) {
				return false;
			}
			const parts = {};
			tokens.forEach((token, index) => {
				parts[token] = match[index + 1];
			});
			const month = parts.MM ? Number(parts.MM) - 1 : Number(main_core.getNumMonth(parts.M ?? parts.MMMM)) - 1;
			const year = Number(parts.YYYY);
			const day = Number(parts.DD);
			const hours = Number(parts.HH ?? parts.GG ?? parts.H ?? parts.G ?? 0);
			const minute = Number(parts.MI ?? 0);
			const second = Number(parts.SS ?? 0);
			if (minute > 59 || second > 59 || hours > 24) {
				return false;
			}
			const marker = parts.T ?? parts.TT;
			if ((parts.H || parts.G) && (hours < 1 || hours > 12 || !marker)) {
				return false;
			}
			const hour = marker ? hours % 12 + (marker.toLowerCase() === 'pm' ? 12 : 0) : hours;
			const validationValue = `${day}.${month + 1}.${year} ${hour}:${minute}:${second}`;
			const date = main_core.parseDate(validationValue, true, 'DD.MM.YYYY', 'DD.MM.YYYY HH:MI:SS');
			const calendar = new Date(Date.UTC(year, month, day));
			return date !== null && Number.isFinite(date.getTime()) && calendar.getUTCFullYear() === year && calendar.getUTCMonth() === month && calendar.getUTCDate() === day;
		}
		static #getFieldId(field) {
			let fieldId = main_core.Type.isNil(field.FieldId) ? field.Id : field.FieldId;
			if (field.Multiple || field.Type === 'S:DiskFile') {
				fieldId = ValidateHelper.#MULTIPLE_WITH_NO_BRACKETS.has(field.Type) ? fieldId : `${fieldId}[]`;
			}
			return fieldId;
		}
		static #getFieldValues(formData, field, fieldId) {
			if (field.Type === 'conditiongroup') {
				const prefix = String(field.Settings?.Prefix ?? '');
				return formData.getAll(`${prefix === '' ? 'condition_' : prefix}field[]`).filter(value => value !== '');
			}
			return ValidateHelper.#NEED_PATTERN.has(field.Type) ? this.#getPatternValues(formData, this.#getPattern(field, fieldId)) : formData.getAll(fieldId);
		}
		static #isFieldEmpty(field, values) {
			if (field.Multiple || field.Type === 'S:DiskFile' || ValidateHelper.#NEED_PATTERN.has(field.Type)) {
				return !main_core.Type.isArrayFilled(values) || values.every(value => this.#isValueEmpty(field, value));
			}
			return this.#isValueEmpty(field, values[0]);
		}

		/**
		 * A file field carries its value as a string: the uploader submits the identifier of every attached
		 * file in a hidden input, and an upload still running has no input yet. A File object comes from the
		 * legacy control, drawn where the card has no uploader to mount; there an empty name means no pick.
		 */
		static #isValueEmpty(field, value) {
			if (field.Type === 'file' && main_core.Type.isFile(value)) {
				return value.name === '';
			}
			return !main_core.Type.isStringFilled(value);
		}
		static #getPattern(field, fieldId) {
			if (field.Type === 'S:HTML') {
				return field.Multiple ? `${fieldId}\\[n\\d+\\]\\[TEXT\\]` : `${fieldId}\\[TEXT\\]`;
			}
			if (field.Type === 'E:EList') {
				return `${fieldId}(?:\\[n?\\d+\\]\\[VALUE\\])?$`;
			}
			if (field.Type === 'email' || field.Type === 'phone' || field.Type === 'web' || field.Type === 'im') {
				return `${fieldId}\\[[^\\]]+\\]\\[n\\d+\\]\\[VALUE\\]`;
			}
			return '';
		}
		static #getPatternValues(formData, pattern) {
			const values = [];
			for (const [key, value] of formData.entries()) {
				if (new RegExp(pattern).test(key)) {
					values.push(value);
				}
			}
			return values;
		}
	}

	const TASK_DECISION_EVENT = 'bp-performer-task-decision';

	// Appended to the form for this very task, so they say nothing about the decision itself.
	const SERVICE_FIELD_NAMES = new Set(['taskId', 'workflowId', 'taskName']);

	// The key the values of the fields travel under, and so a name the decision itself cannot carry.
	const FIELDS_KEY = 'fields';

	// The base types whose control comes with a companion of its own - see {@see companionNames}.
	const DATE_BASE_TYPES = new Set(['date', 'datetime']);

	// The base type of a field asking for a file - see {@see hasFileField}.
	const FILE_BASE_TYPE = 'file';

	// The identifiers a value cannot travel to the server under: `hasOwnProperty` shadows the very method
	// `BX.ajax.prepareData` walks the object of the values by, and `__proto__` is not kept as a value at all -
	// it sets the prototype of that object instead.
	const UNSENDABLE_FIELD_IDS = new Set(['__proto__', 'hasOwnProperty']);
	function doTaskAction(data, slider, isLast, taskFields = null) {
		BX.SidePanel.Instance.postMessage(window, 'try-do-bp-task-event', {
			workflowId: data.get('workflowId')
		});
		return new Promise((resolve, reject) => {
			main_core.ajax.runAction('bizproc.task.do', {
				data
			}).then(response => {
				if (isLast) {
					BX.SidePanel.Instance.postMessage(slider, 'success-do-bp-task-event', {
						taskName: data.get('taskName')
					});
				}
				try {
					publishTaskDecision(data, slider, taskFields);
				} catch {
					// a decision nobody could read out of the form is not repeated for a group: the pass
					// hears the step out either way, and the buttons of the task do not stay dead
					publishDecision(data, slider, {
						taskRequest: null,
						hasFileFields: false
					});
				}
				resolve(response);
			}).catch(response => {
				BX.SidePanel.Instance.postMessage(slider, 'error-do-bp-task-event', {
					workflowId: data.get('workflowId')
				});
				reject(response);
			});
		});
	}

	/**
	 * EVENT-02: the decision just made, in the shape a group call reads it, so a group pass can repeat it
	 * for the tasks like this one.
	 */
	function publishTaskDecision(data, slider, taskFields) {
		publishDecision(data, slider, buildTaskDecision(data, taskFields));
	}

	/** The decision of the task on the bus of the side panels, whatever it turned out to be. */
	function publishDecision(data, slider, decision) {
		BX.SidePanel.Instance.postMessage(slider, TASK_DECISION_EVENT, {
			taskId: main_core.Text.toInteger(data.get('taskId')),
			taskRequest: decision.taskRequest,
			hasFileFields: decision.hasFileFields
		});
	}
	/**
	 * The decision the form of a single task holds, read out of it: the request a group call may repeat,
	 * and whether the form carried a file.
	 *
	 * The values of the form travel under `fields`, keyed by the identifiers of the fields - that is where
	 * the task reads them from when the decision comes for a set of tasks at once. The names of the
	 * controls of this form are not those identifiers (a field asking for information is rendered as
	 * `bpriact_<id>`), and this very form has them only because the request of a single task carries its
	 * whole body: the task then reads the values out of the request of the page. A group call has no such
	 * body - its request is about many tasks - so a decision that keeps control names arrives without
	 * values at all, and every task of the group is refused for a required field nobody filled.
	 *
	 * A control the type of a field renders next to the value ({@see companionNames}) has nowhere of its
	 * own to travel either, so its value goes inside the value of its field, as `{ value, tz }` - the form
	 * `Bitrix\Bizproc\BaseType\Date::internalizeValue` reads. A field of several values carries a record
	 * per value, paired by the order the form holds them in. Nothing is computed here: the timezone
	 * travels exactly as the form holds it, sentinels (`''` for the time of the server, `current` for the
	 * time of the person) included.
	 *
	 * Files stay in this window: a task that asks for one is not repeated for a group anyway. The base
	 * type of the field is what says the task asks for one ({@see hasFileField}) - the value of such a
	 * field travels as a string, so the object of a file no longer marks it. Staying here as well is a
	 * decision made on a control of a type nobody described here - repeating it would decide the group
	 * by another value than the very task the decision was made on ({@see isFieldCompanion}).
	 * And so does a decision on a field whose identifier no value can travel to the server under
	 * ({@see UNSENDABLE_FIELD_IDS}): the request of the group would lose that field, or never leave the page.
	 */
	function buildTaskDecision(formData, taskFields) {
		const controls = fieldControls(taskFields);
		const companions = companionControls(taskFields);
		const decision = {};
		const fields = {};
		const values = new Map();
		const listFields = new Set();
		const companionValues = new Map();
		let hasFileFields = hasFileField(taskFields);
		let hasUnknown = false;
		for (const [name, value] of formData.entries()) {
			if (value instanceof File) {
				hasFileFields = true;
				continue;
			}
			if (SERVICE_FIELD_NAMES.has(name)) {
				continue;
			}
			const control = controls.get(name);
			if (control) {
				if (control.isFile) {
					continue;
				}
				if (UNSENDABLE_FIELD_IDS.has(control.id)) {
					hasUnknown = true;
					continue;
				}
				pushValue(values, control.id, value);
				if (control.isList) {
					listFields.add(control.id);
				}
				continue;
			}

			// a control of the reserved name fills no field of the task, and it must not shadow the values
			if (name === FIELDS_KEY) {
				continue;
			}
			const companionId = companions.get(name);
			if (companionId !== undefined) {
				if (UNSENDABLE_FIELD_IDS.has(companionId)) {
					hasUnknown = true;
					continue;
				}
				pushValue(companionValues, companionId, value);
				continue;
			}
			if (isFieldCompanion(name, controls)) {
				hasUnknown = true;
				continue;
			}

			// the button of the decision, and anything else the form carries on its own
			decision[name] = nextValue(decision, name, value);
		}

		// a companion whose field brought no value at all is the same mismatch as a count that differs
		for (const id of companionValues.keys()) {
			if (!values.has(id)) {
				hasUnknown = true;
			}
		}
		for (const [id, collected] of values) {
			const companion = companionValues.get(id);
			if (companion === undefined) {
				fields[id] = listFields.has(id) ? collected : collected[0];
				continue;
			}

			// guessing which value lost its companion would shift a date without a word; the group falls apart instead
			if (companion.length !== collected.length) {
				hasUnknown = true;
				continue;
			}
			const paired = collected.map((value, index) => ({
				value,
				tz: companion[index]
			}));
			fields[id] = listFields.has(id) ? paired : paired[0];
		}
		if (Object.keys(fields).length > 0) {
			decision[FIELDS_KEY] = fields;
		}
		return {
			taskRequest: hasUnknown ? null : decision,
			hasFileFields
		};
	}
	/**
	 * The identifier, the name of the control and the multiplicity of a field, as the task and the form
	 * know them. A multi-value field is posted under the name with `[]` appended, and its identifier
	 * carries that suffix as well - neither belongs to the identifier the task knows the field by.
	 */
	function fieldControl(field) {
		const fullId = String(field?.Id ?? '');
		const id = fullId.replace('[]', '');
		const name = String(field?.FieldId ?? fullId).replace('[]', '');
		if (id === '' || name === '') {
			return null;
		}
		return {
			id,
			name,
			isList: field?.Multiple === true || fullId.endsWith('[]')
		};
	}

	/** The controls of the form by name, each pointing at the field it fills. */
	function fieldControls(taskFields) {
		const controls = new Map();
		if (!main_core.Type.isArrayFilled(taskFields)) {
			return controls;
		}
		taskFields.forEach(field => {
			const control = fieldControl(field);
			if (!control) {
				return;
			}
			const isFile = fieldBaseType(field) === FILE_BASE_TYPE;
			controls.set(control.name, {
				id: control.id,
				isList: control.isList,
				isFile
			});
			controls.set(`${control.name}[]`, {
				id: control.id,
				isList: true,
				isFile
			});
		});
		return controls;
	}

	/**
	 * The type of `Bitrix\Bizproc\BaseType` the server drew the control of a field by, which is what
	 * decides the companion controls: an alias of a date (`S:DateTime` of a list, `UF:date` of a custom
	 * field) draws the very same select of the timezone. A field assembled without that type - a slider
	 * opened before this travelled from the server, or a set built by hand - is read by its own type,
	 * as it was read before.
	 */
	function fieldBaseType(field) {
		const baseType = String(field?.BaseType ?? '');
		return baseType === '' ? String(field?.Type ?? '') : baseType;
	}

	/**
	 * Whether the task asks for a file at all, by the base type of its fields. An empty field carries no
	 * value of the form and a filled one carries a string - a token of an upload or an identifier of an
	 * attached file - so the values of the form no longer tell such a field apart.
	 */
	function hasFileField(taskFields) {
		return main_core.Type.isArrayFilled(taskFields) && taskFields.some(field => fieldBaseType(field) === FILE_BASE_TYPE);
	}

	/**
	 * The controls the type of a field renders next to the value and names after it. One record today: a
	 * date carries the timezone of its value in a select of its own (`tz_<control>` of
	 * `Bitrix\Bizproc\BaseType\Date::renderControl`, with `[]` appended for a field of several values).
	 * A new base type answering the same way is a new record here.
	 */
	function companionNames(field) {
		if (!DATE_BASE_TYPES.has(fieldBaseType(field))) {
			return [];
		}
		const control = fieldControl(field);
		if (!control) {
			return [];
		}
		return [control.isList ? `tz_${control.name}[]` : `tz_${control.name}`];
	}

	/** The companion controls of the form by name, each pointing at the identifier of the field its value goes inside. */
	function companionControls(taskFields) {
		const companions = new Map();
		if (!main_core.Type.isArrayFilled(taskFields)) {
			return companions;
		}
		taskFields.forEach(field => {
			const control = fieldControl(field);
			if (!control) {
				return;
			}
			companionNames(field).forEach(name => companions.set(name, control.id));
		});
		return companions;
	}

	/**
	 * Whether a control of the form carries the name of a field without being the control of it - the
	 * control of a type nobody described here. What such a type calls its controls is unknown by
	 * definition: a companion is named after the field by a prefix (`tz_<control>`) or a suffix
	 * (`<control>_tz`), and a type drawing a value of its own per row of a multiple field numbers them
	 * inside the name (`<control>[n0]`, `<control>[n0][VALUE]`). Carrying the name is therefore all this
	 * asks for, and a decision made with such a control is not repeated for a group at all: the value it
	 * carries has nowhere to travel, and the field it belongs to would reach the group empty.
	 *
	 * The controls of the described fields never reach here - `fieldControls` answers for the value and
	 * `companionControls` for the timezone next to it, both earlier - so the price of asking that little
	 * is a decision refused for a group over a control of the form that merely happens to be named after
	 * a field.
	 */
	function isFieldCompanion(name, controls) {
		for (const controlName of controls.keys()) {
			if (name.includes(controlName)) {
				return true;
			}
		}
		return false;
	}

	/** A value appended to the list its key collects, in the order the form holds them. */
	function pushValue(collected, key, value) {
		const list = collected.get(key) ?? [];
		list.push(value);
		collected.set(key, list);
	}

	/** A value under its key, and a key met more than once holds all of them. */
	function nextValue(target, key, value, isList) {
		const isKnownKey = Object.hasOwn(target, key);
		if (!isKnownKey) {
			return value;
		}
		const collected = target[key];
		if (Array.isArray(collected)) {
			return [...collected, value];
		}
		return isKnownKey ? [collected, value] : [value];
	}

	/**
	 * CTL-01: the link of a child list as the task describes it - the name of the control of the parent in
	 * the DOM and the map "option of the parent -> options of the child".
	 */

	/** RULE-01 as the adapter of `bizproc.task.dependent-fields` reads it. */

	/** The adapter the form is bound by - `DependentSelectBinding` of `bizproc.task.dependent-fields`. */

	/**
	 * The links of the form as RULE-01 spells them, out of what the task says of its fields (CTL-01).
	 * `DependsOn` names the control of the parent, while a row of the form is marked by the identifier of
	 * the field, so the name of the control is read back into that identifier here. A link naming a field
	 * the task does not carry is left out: the answer is checked by the server anyway.
	 */
	function describeFieldDependencies(taskFields) {
		const rules = [];
		const titles = {};
		if (!main_core.Type.isArrayFilled(taskFields)) {
			return {
				rules,
				titles
			};
		}
		const fieldsByControlName = new Map(taskFields.map(field => [field.FieldId ?? field.Id, field]));
		taskFields.forEach(field => {
			const dependency = field.DependsOn;
			const parent = dependency ? fieldsByControlName.get(dependency.FieldId) : null;
			if (!dependency || !parent) {
				return;
			}
			rules.push({
				fieldId: field.Id,
				parentFieldId: parent.Id,
				map: dependency.Map ?? {}
			});
			titles[parent.Id] = parent.Name;
		});
		return {
			rules,
			titles
		};
	}

	/**
	 * Holds the link of the dependent lists of the form for exactly one task: rules of their own live
	 * nowhere here, the data of the task is only fed to the adapter of `bizproc.task.dependent-fields`
	 * (RULE-01), which is handed in so that this module stays free of the extension. A group pass draws
	 * task after task in one and the same window, so the link of the previous task is let go before the
	 * rows it was made of are.
	 */
	class DependentFieldsBinder {
		#form;
		#createBinding;
		#binding = null;
		constructor(form, createBinding) {
			this.#form = form;
			this.#createBinding = createBinding;
		}
		apply(taskFields) {
			this.destroy();
			const {
				rules,
				titles
			} = describeFieldDependencies(taskFields);
			if (rules.length === 0) {
				return;
			}
			this.#binding = this.#createBinding(this.#form, rules, titles);
			this.#binding.apply();
		}
		destroy() {
			this.#binding?.destroy();
			this.#binding = null;
		}
	}

	/**
	 * The discussion of a process as the card receives it. The card publishes it only while the chat is the
	 * mechanism of the discussion; without the payload the block keeps the forum comments it always had.
	 */

	// the embedded application of the messenger the discussion of a process is drawn by
	const CHAT_APPLICATION_NAME = 'workflow';
	// The name carries the case of the controller class, and that is load-bearing: a segment written in
	// lower case is looked up as a lower-case namespace, which only the aliases of bizproc/autoload.php
	// answer to - and a new controller is not added to them, so `bizproc.workflow.chat.get` reaches nothing.
	const CHAT_ACTION = 'bizproc.Workflow.Chat.get';
	const CHAT_CONTAINER_SELECTOR = '[data-role="workflow-chat"]';
	// The block also holds the panel of the decision of a task, and a click on it is no turn to the discussion:
	// only the banner of the empty state and the container of the chat are.
	const DISCUSSION_AREA_SELECTOR = `.bp-workflow-info__comment-block, ${CHAT_CONTAINER_SELECTOR}`;
	// the invitation of the chat leads into the accumulated comments, and inside the card they open in a slider
	const LEGACY_COMMENTS_EXTENSION = 'bizproc.workflow.legacy-comments';
	// while it is on the block, the banner of the empty state stands in front of the discussion
	const EMPTY_CLASS = '--empty';
	const ERROR_CLASS = 'bp-workflow-info__discussion-error';

	/** The turn to the discussion that is in flight, with the leave to create the chat it was started with. */

	/**
	 * The chat of a process inside the card of a task: it appears on the first turn to the discussion.
	 *
	 * One card shows the discussion of one process and never of another. A group pass that reaches a task of
	 * another process closes this panel and opens a new one for it - see the guard in `src/index.js:884`,
	 * `if (fastClose || nextWorkflowId !== this.workflowId)`, put there by the group pass itself, since
	 * everything the server drew around the form belongs to the process of this panel.
	 */
	class WorkflowChatBlock {
		#commentsBlock;
		#container;
		#workflowId;
		#chatId;
		// Launch registers an embedded application under a new name on every call, so the one the card got is
		// kept for the whole life of the slider - see im.v2.application.launch/prepareApplicationName
		#application = null;
		// The three things a turn to the discussion sets going, each kept as the promise it is: parallel turns
		// wait for the one that started first instead of asking, registering and drawing anew beside it.
		#applicationRequest = null;
		#chatRequest = null;
		#mountRequest = null;
		#isMounted = false;
		// takes off the catching of the links into the accumulated comments, which lives as long as the chat
		#releaseLegacyCommentLinks = null;
		// the card is taken down by a person and not by the discussion, so every wait of a mount can end after it
		#isDestroyed = false;
		#visibility = null;
		// what the last turn to the discussion started, so a test and a second click wait for the same thing
		#pending = Promise.resolve();

		/**
		 * The block of a card that carries no payload of the chat builds nothing: the feature is off, and the
		 * discussion is the forum comments the template drew instead.
		 */
		static create(options) {
			if (!options.payload || !options.commentsBlock) {
				return null;
			}
			const container = options.commentsBlock.querySelector(CHAT_CONTAINER_SELECTOR);
			return container ? new WorkflowChatBlock(options, container) : null;
		}
		constructor(options, container) {
			this.#commentsBlock = options.commentsBlock;
			this.#container = container;
			this.#workflowId = options.workflowId;
			this.#chatId = this.#readChatId(options.payload?.chatId);
		}

		/**
		 * The listener of the block is bound here for the whole life of the card, and the chat of a process
		 * that has one waits for the discussion to come into sight: the card is opened for the form of the
		 * task, which stands above the discussion, so the messenger is not loaded over its shoulder.
		 */
		mount() {
			main_core.Event.bind(this.#commentsBlock, 'click', this.#onInteraction);
			if (!this.#chatId) {
				return Promise.resolve();
			}
			this.#pending = this.#whenSeen().then(() => this.#openDiscussion(false)).catch(this.#onFailure);
			return this.#pending;
		}

		/**
		 * Passes the discussion to another process: the one on screen goes down and the chat of the new one is
		 * looked up, never created.
		 *
		 * NOT REACHED TODAY, and the card is what decides that. `#renderNextTask` redraws the form in place
		 * only for a task of the process this panel already shows; a task of another process closes the panel
		 * (`src/index.js:884`, `if (fastClose || nextWorkflowId !== this.workflowId)`), and the group pass
		 * opens a panel of its own for it. So the identifier that arrives here is always the one already held,
		 * and the early return below is what actually runs. Kept because it is the card, and not this widget,
		 * that holds the rule - a reader looking for the behaviour of a group pass should find it named here
		 * rather than guess from silence.
		 *
		 * The banner of the empty state is not touched here: the template draws it by the number of messages,
		 * and a turn to the discussion takes it away.
		 */
		async switchWorkflow(workflowId) {
			if (workflowId === this.#workflowId) {
				return;
			}
			this.#unmountChat();
			this.#workflowId = workflowId;
			this.#chatId = null;
			this.#chatRequest = null;
			this.#mountRequest = null;
			this.#pending = this.#whenSeen().then(() => this.#openDiscussion(false)).catch(this.#onFailure);
			await this.#pending;
		}
		destroy() {
			this.#isDestroyed = true;
			main_core.Event.unbind(this.#commentsBlock, 'click', this.#onInteraction);
			this.#stopWatching();
			this.#unmountChat();
		}

		/** What the last turn to the discussion started: the card waits for it before it is taken down. */
		whenSettled() {
			return this.#pending;
		}
		#onInteraction = event => {
			if (!this.#isDiscussionArea(event.target)) {
				return;
			}
			main_core.Dom.removeClass(this.#commentsBlock, EMPTY_CLASS);

			// the chat is already standing, and every click inside it reaches the block as well
			if (this.#isMounted) {
				return;
			}
			this.#pending = this.#openDiscussion(true).catch(this.#onFailure);
		};
		#isDiscussionArea(target) {
			const area = main_core.Type.isElementNode(target) ? target.closest(DISCUSSION_AREA_SELECTOR) : null;
			return Boolean(area) && this.#commentsBlock.contains(area);
		}

		/**
		 * The turn to the discussion, wherever it came from - a click or the block coming into sight: the chat
		 * of the process is asked for once and drawn once, so a second turn joins the first instead of adding
		 * another request and another application over the same container.
		 */
		#openDiscussion(createIfNotExists) {
			if (this.#chatId) {
				return this.#ensureMounted();
			}

			// A request started without the leave to create answers "no chat yet" for a process that has none,
			// so a turn of a person joins it only while it carries that leave already: joining the other kind
			// would leave the click with nothing made and the chat to the click after it.
			const started = this.#chatRequest;
			if (started && (!createIfNotExists || started.creates)) {
				return started.promise;
			}
			const request = {
				creates: createIfNotExists,
				promise: Promise.resolve()
			};
			request.promise = (started?.promise ?? Promise.resolve()).catch(() => {}).then(() => this.#chatId ? this.#ensureMounted() : this.#requestChat(createIfNotExists)).finally(() => {
				if (this.#chatRequest === request) {
					this.#chatRequest = null;
				}
			});
			this.#chatRequest = request;
			return request.promise;
		}
		async #requestChat(createIfNotExists) {
			let chatId = null;
			try {
				const response = await main_core.ajax.runAction(CHAT_ACTION, {
					data: {
						workflowId: this.#workflowId,
						createIfNotExists
					}
				});
				chatId = this.#readChatId(response?.data?.chatId);
			} catch {
				// the answer never came, so the discussion stays as it was and the next turn to it asks again
				return;
			}
			if (!chatId) {
				return;
			}
			this.#chatId = chatId;
			await this.#ensureMounted();
		}
		#ensureMounted() {
			this.#mountRequest ??= this.#mountChat().catch(error => {
				this.#mountRequest = null;
				throw error;
			});
			return this.#mountRequest;
		}
		async #mountChat() {
			// The registry of the embedded applications is what `initApplication` looks the name up in, and
			// `im.public` does not carry it: on a page that has not opened the messenger otherwise the call
			// rejects with no reason at all, and the discussion stays empty. So the card asks for both - at the
			// turn to the discussion and not at the drawing of the card, which is what keeps the load lazy.
			const {
				Messenger,
				interceptLegacyCommentLinks
			} = await main_core.Runtime.loadExtension('im.public', 'im.v2.application.launch', LEGACY_COMMENTS_EXTENSION);

			// A refusal is not kept: the registry answers anew at the next turn to the discussion, so one
			// refusal does not leave the open card without a discussion for good.
			this.#applicationRequest ??= Messenger.initApplication(CHAT_APPLICATION_NAME).catch(error => {
				this.#applicationRequest = null;
				throw error;
			});
			const application = await this.#applicationRequest;

			// The card could have been closed over the waits above: `destroy()` took down what stood at the time
			// and comes back for nothing, so a chat drawn now would stand in a card nobody sees, with every
			// subscription of it left to the page.
			if (this.#isDestroyed) {
				return;
			}
			this.#application = application;
			await this.#application.mount({
				rootContainer: this.#container,
				chatId: this.#chatId,
				onError: this.#onFailure
			});
			this.#isMounted = true;
			this.#releaseLegacyCommentLinks = interceptLegacyCommentLinks(this.#container);

			// the drawing itself is a wait of the same kind, and what it leaves behind is taken down here
			if (this.#isDestroyed) {
				this.#unmountChat();
			}
		}
		#unmountChat() {
			this.#isMounted = false;
			this.#releaseLegacyCommentLinks?.();
			this.#releaseLegacyCommentLinks = null;
			this.#application?.unmount();
		}

		/**
		 * The discussion could not be raised - the extension, the application of the messenger or the drawing
		 * of the chat failed. A person is told so instead of being left in front of an area that stays empty
		 * with no reason given.
		 *
		 * A chat that already stands is left alone: the same handler is what the application answers every
		 * error of every component of the chat with, and one of those is no reason to take the discussion of
		 * the card away.
		 */
		#onFailure = () => {
			if (this.#isMounted) {
				return;
			}
			main_core.Dom.removeClass(this.#commentsBlock, EMPTY_CLASS);
			main_core.Dom.clean(this.#container);
			main_core.Dom.append(main_core.Tag.render`<div class="${ERROR_CLASS}">${main_core.Loc.getMessage('BPWFI_SLIDER_DISCUSSION_ERROR') ?? ''}</div>`, this.#container);
		};

		/**
		 * The discussion stands below the form of the task, so what it needs is loaded when it comes into
		 * sight - or when a person turns to it, which brings it into sight as well.
		 *
		 * Watched is the block and not the container of the chat: while the banner of the empty state stands,
		 * the container is hidden altogether (`style.css`), and a hidden node is never reported as seen - an
		 * observer set on it would wait for a crossing that cannot happen.
		 */
		#whenSeen() {
			this.#stopWatching();
			return new Promise(resolve => {
				// every browser the repository supports has it of its own, so no polyfill is asked for
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-io-without-polyfill
				this.#visibility = new IntersectionObserver(entries => {
					if (entries.some(entry => entry.isIntersecting)) {
						this.#stopWatching();
						resolve();
					}
				});
				this.#visibility.observe(this.#commentsBlock);
			});
		}
		#stopWatching() {
			this.#visibility?.disconnect();
			this.#visibility = null;
		}
		#readChatId(value) {
			const chatId = main_core.Type.isNumber(value) ? value : Number.parseInt(value, 10);
			return Number.isInteger(chatId) && chatId > 0 ? chatId : null;
		}
	}

	const READ_EVENT = 'OnUCCommentWasRead';
	const XML_ID_PREFIX = 'WF_';
	const MARK_AS_READ_ACTION = 'bizproc.workflow.comment.markAsRead';
	// the forum announces the reading of a page of comments message by message
	const MARK_AS_READ_DELAY = 100;

	/**
	 * The reading of the comments the forum holds, written down by the action of the module.
	 *
	 * The block that announces one is the slider over the accumulated comments while the chat is the discussion,
	 * and the block of the card itself while it is not. The chat keeps the reading of its own messages, so an
	 * open card of a process whose discussion has moved there marks nothing: the history stays as unread as it
	 * was until a person opens it.
	 */
	class MarkAsReadBridge {
		#workflowId;
		#userId;
		// while it holds, the discussion of the card is the chat and the old counter is none of its business
		#isChatDiscussion;
		#send;
		static create(options) {
			const bridge = new MarkAsReadBridge(options);
			main_core_events.EventEmitter.subscribe(READ_EVENT, bridge.onCommentWasRead);
			return bridge;
		}
		constructor(options) {
			this.#workflowId = options.workflowId;
			this.#userId = options.userId;
			this.#isChatDiscussion = Boolean(options.payload);
			this.#send = main_core.Runtime.debounce(this.#sendMarkAsRead, MARK_AS_READ_DELAY, this);
		}

		/** The card is on screen: what it shows of the comments of the forum is read by the showing. */
		markCardShown() {
			if (this.#isChatDiscussion) {
				return;
			}
			this.#send();
		}

		/**
		 * Follows the card to another process.
		 *
		 * NOT REACHED TODAY: a task of another process closes the card instead of redrawing it in place
		 * (`src/index.js:884`, `if (fastClose || nextWorkflowId !== this.workflowId)`), so the identifier that
		 * arrives here is always the one already held.
		 */
		switchWorkflow(workflowId) {
			this.#workflowId = workflowId;
		}
		destroy() {
			main_core_events.EventEmitter.unsubscribe(READ_EVENT, this.onCommentWasRead);
		}
		onCommentWasRead = event => {
			const [xmlId] = event.getData();
			// the bus carries the reading of every topic there is, and only one of them belongs to this process
			if (xmlId === `${XML_ID_PREFIX}${this.#workflowId}`) {
				this.#send();
			}
		};
		#sendMarkAsRead() {
			main_core.ajax.runAction(MARK_AS_READ_ACTION, {
				data: {
					workflowId: this.#workflowId,
					userId: this.#userId,
					// whatever announces the reading here shows the forum alone, never the live chat
					chatIncluded: 'N'
				}
			});
		}
	}

	/** A tab as the server describes it in `data-tabs`; its texts are texts, not markup. */

	const TABS_SELECTOR = '[data-role="bp-air-tabs"]';
	const ALERT_SELECTOR = '[data-role="bp-air-alert"]';

	// the tab of the card itself (a task or a process) is the one open
	const CURRENT_TAB_ID = 'main';
	const TIMELINE_TAB_ID = 'timeline';
	const DOCUMENT_TAB_ID = 'document';

	/**
	 * Mounts the navigation and the warning of the design system into the Air skeleton of the card (contract C2).
	 * The item of «Протокол» gets the hooks the legacy tab carried, so the script and the tests find it as before;
	 * a node the skeleton lacks is passed by. The components are loaded first, and only when there is something to
	 * mount: the promise settles once the skeleton is drawn, so whatever reads the hooks waits for it.
	 */
	function mountAirLayout(root, loadViews) {
		const tabsNode = root?.querySelector(TABS_SELECTOR) ?? null;
		const tabs = tabsNode ? readTabs(tabsNode) : null;
		const alertNode = root?.querySelector(ALERT_SELECTOR) ?? null;
		const message = alertNode?.dataset.message ?? '';
		if (!tabs && message === '') {
			return Promise.resolve();
		}
		return loadViews().then(views => {
			if (tabsNode && tabs) {
				mountTabs(tabsNode, tabs, views);
			}
			if (alertNode && message !== '') {
				mountAlert(alertNode, message, views);
			}
		});
	}
	function mountTabs(node, tabs, views) {
		const panel = new views.NavigationPanel({
			target: node,
			ariaLabel: tabs.label,
			items: tabs.items.map(item => toNavigationItem(item, views))
		});
		panel.init();

		// the landmark the legacy tabs were announced by
		main_core.Dom.attr(node, {
			role: 'navigation',
			'aria-label': tabs.label
		});
		const timelineTab = panel.getItemById(TIMELINE_TAB_ID)?.getContainer();
		if (timelineTab) {
			main_core.Dom.attr(timelineTab, {
				'data-role': 'wfi-timeline-tab',
				'data-testid': 'workflow-info-timeline-tab',
				'aria-haspopup': 'dialog',
				// the role bizproc.a11y gave the legacy tab
				role: 'button'
			});
		}
	}
	function toNavigationItem(item, views) {
		const navigationItem = {
			id: item.id,
			title: item.text,
			active: item.id === CURRENT_TAB_ID
		};
		if (item.id === TIMELINE_TAB_ID) {
			const workflowId = main_core.Type.isString(item.workflowId) ? item.workflowId : '';
			navigationItem.events = {
				click: () => views.openTimeline(workflowId)
			};
		}
		if (item.id === DOCUMENT_TAB_ID && main_core.Type.isStringFilled(item.href)) {
			navigationItem.link = {
				href: item.href,
				target: '_blank'
			};
		}
		return navigationItem;
	}
	function readTabs(node) {
		let tabs = null;
		try {
			tabs = JSON.parse(node.dataset.tabs ?? '');
		} catch {
			return null;
		}
		if (!main_core.Type.isPlainObject(tabs) || !main_core.Type.isArray(tabs.items)) {
			return null;
		}
		return {
			label: main_core.Type.isString(tabs.label) ? tabs.label : '',
			items: tabs.items.filter(item => main_core.Type.isPlainObject(item) && main_core.Type.isString(item.id) && main_core.Type.isString(item.text))
		};
	}
	function mountAlert(node, message, views) {
		// a string is put into the alert as a text
		const alert = new views.Alert({
			design: views.AlertDesign.tinted,
			content: message
		});
		main_core.Dom.clean(node);
		main_core.Dom.append(alert.render(), node);
	}

	// the markers the tests find the controls of the card by, the same in the legacy and in the Air view
	const TEST_ID = {
		decision: 'workflow-info-task-decision-',
		delegate: 'workflow-info-task-delegate',
		field: 'workflow-info-task-field-',
		fieldError: 'task-field-error'
	};

	/**
	 * Draws the decisions of the task and «Делегировать» into the panel as Air buttons and returns them in the order
	 * drawn: the card takes the panel out of reach and back through them. The style of a decision is the one the
	 * table of `bizproc.task` gives - the same the row of the grid draws it with.
	 */
	function renderAirButtons(panel, options, views) {
		const buttons = [];
		if (options.taskButtons) {
			main_core.Dom.clean(panel);
			options.taskButtons.forEach(taskButton => {
				const button = new views.Button({
					useAirDesign: true,
					...views.taskButtonAirAppearance(taskButton),
					size: views.ButtonSize.MEDIUM,
					text: taskButton.TEXT,
					onclick: btn => options.onDecision(taskButton, btn)
				});
				fitWidth(button);
				main_core.Dom.attr(button.getContainer(), 'title', taskButton.TEXT);
				main_core.Dom.attr(button.getContainer(), 'data-testid', `${TEST_ID.decision}${taskButton.NAME}`);
				main_core.Dom.append(button.getContainer(), panel);
				buttons.push(button);
			});
		}
		if (options.canDelegateTask) {
			const button = new views.Button({
				useAirDesign: true,
				style: views.DELEGATE_AIR_STYLE,
				size: views.ButtonSize.MEDIUM,
				text: main_core.Loc.getMessage('BPWFI_SLIDER_BUTTON_DELEGATE'),
				onclick: btn => options.onDelegate(btn)
			});
			fitWidth(button);
			main_core.Dom.attr(button.getContainer(), 'data-testid', TEST_ID.delegate);
			main_core.Dom.append(button.getContainer(), panel);
			buttons.push(button);
		}
		return buttons;
	}

	// the width of a button of the panel, the same as in the legacy view
	function fitWidth(button) {
		main_core.Dom.style(button.getContainer(), 'minWidth', '160px');
		main_core.Dom.style(button.getContainer(), 'maxWidth', '200px');
	}

	/**
	 * Draws the decisions of the task and «Делегировать» into the panel in the view the server chose for the card
	 * and returns them in the order drawn: the card takes the panel out of reach and back through them.
	 */
	function renderTaskButtons(panel, options, useAirDesign, views) {
		if (useAirDesign) {
			return renderAirButtons(panel, options, views);
		}
		return renderLegacyButtons(panel, options, views);
	}
	function renderLegacyButtons(panel, options, views) {
		const buttons = [];
		if (options.taskButtons) {
			main_core.Dom.clean(panel);
			options.taskButtons.forEach(taskButton => {
				const button = new views.Button({
					color: buttonColor(taskButton, views),
					round: true,
					size: views.ButtonSize.MEDIUM,
					text: taskButton.TEXT,
					onclick: btn => options.onDecision(taskButton, btn)
				});
				main_core.Dom.style(button.getContainer(), 'minWidth', '160px');
				main_core.Dom.style(button.getContainer(), 'maxWidth', '200px');
				main_core.Dom.attr(button.getContainer(), 'title', taskButton.TEXT);
				// the decision is named by the field of the task, the same name the list of processes
				// offers a group decision by - so a test says which decision it takes, not which caption
				main_core.Dom.attr(button.getContainer(), 'data-testid', `${TEST_ID.decision}${taskButton.NAME}`);
				main_core.Dom.append(button.getContainer(), panel);
				buttons.push(button);
			});
		}
		if (options.canDelegateTask) {
			const button = new views.Button({
				color: views.ButtonColor.LINK,
				size: views.ButtonSize.MEDIUM,
				text: main_core.Loc.getMessage('BPWFI_SLIDER_BUTTON_DELEGATE'),
				onclick: btn => options.onDelegate(btn)
			});
			main_core.Dom.style(button.getContainer(), 'minWidth', '160px');
			main_core.Dom.style(button.getContainer(), 'maxWidth', '200px');
			main_core.Dom.attr(button.getContainer(), 'data-testid', TEST_ID.delegate);
			main_core.Dom.append(button.getContainer(), panel);
			buttons.push(button);
		}
		return buttons;
	}

	/**
	 * The palette of an answer. An activity that lets its author pick one names it in the contract of the
	 * button; everywhere else - every legacy task of the module - the colour still follows the status the
	 * answer leads to.
	 */
	function buttonColor(taskButton, views) {
		if (main_core.Type.isStringFilled(taskButton.STYLE)) {
			return taskButton.STYLE;
		}
		const targetStatus = new views.UserStatus(taskButton.TARGET_USER_STATUS);
		const isDecline = targetStatus.isNo() || targetStatus.isCancel();
		return isDecline ? views.ButtonColor.LIGHT_BORDER : views.ButtonColor.SUCCESS;
	}

	/**
	 * The components the Air view of the card is drawn with. The card is handed them rather than importing them
	 * where they are used: the harness of the unit tests of a template cannot reach the namespaces of extensions,
	 * so a case gives the card views of its own.
	 */

	/** The components the decisions of the card are drawn with in either view (see `renderTaskButtons`). */

	/**
	 * The components the Air skeleton of the card (the navigation and the warning) is mounted with. Their extensions
	 * are not imported: a card without the Air view would pay for them on every opening. The server loads them with
	 * the Air template, so the load answers without a request.
	 */

	function getAirViews() {
		return {
			Button: ui_buttons.Button,
			ButtonSize: ui_buttons.ButtonSize,
			taskButtonAirAppearance: bizproc_task.taskButtonAirAppearance,
			DELEGATE_AIR_STYLE: bizproc_task.DELEGATE_AIR_STYLE
		};
	}
	function getTaskButtonViews() {
		return {
			...getAirViews(),
			ButtonColor: ui_buttons.ButtonColor,
			UserStatus: bizproc_task.UserStatus
		};
	}
	function loadAirLayoutViews() {
		return Promise.all([main_core.Runtime.loadExtension('ui.navigationpanel'), main_core.Runtime.loadExtension('ui.system.alert')]).then(([navigation, alert]) => ({
			NavigationPanel: navigation.NavigationPanel,
			Alert: alert.Alert,
			AlertDesign: alert.AlertDesign,
			// read off the page at the click, as the inline handler of the legacy tab does
			openTimeline: workflowId => {
				BX.Bizproc.Workflow.Timeline.open({
					workflowId
				});
			}
		}));
	}

	/**
	 * Writes the name and the description of the next task into the skeleton of the card and returns the node of the
	 * description, if there is one. Both views of the card keep the same hooks, so the next task is drawn without
	 * asking which view is on screen: the name goes into the first subject (the status of a process is a later one).
	 */
	function renderNextTaskHeader(workflowContent, taskName, description) {
		const subject = workflowContent.querySelector('.bp-workflow-info__subject');
		if (subject) {
			subject.innerText = taskName;
		}
		const desc = workflowContent.querySelector('.bp-workflow-info__desc-inner');
		if (desc) {
			const descWrap = desc.closest('.bp-workflow-info__tabs-block');
			if (description.length > 0) {
				main_core.Dom.removeClass(descWrap, 'block-hidden');
			} else {
				main_core.Dom.addClass(descWrap, 'block-hidden');
			}
			desc.innerHTML = description;
		}
		return desc;
	}

	/**
	 * Draws the rows of the fields of the next task into the form, or hides the block of the fields when the task has
	 * none. The widgets of the rows of the previous task are destroyed by the card before the call.
	 */
	function renderNextTaskFields(workflowContent, taskForm, data) {
		const taskFields = workflowContent.querySelector('.bp-workflow-info__editor');
		if (main_core.Type.isArray(data.html) && data.html.length > 0) {
			main_core.Dom.removeClass(taskFields, 'block-hidden');
			main_core.Dom.clean(taskForm);
			data.html.forEach((renderedControl, controlId) => {
				const fieldData = data.additionalParams?.FIELDS?.[controlId];
				if (fieldData) {
					const labelClass = fieldData.Required ? 'ui-form-label --required' : 'ui-form-label';
					const description = main_core.Type.isStringFilled(fieldData.Description) ? fieldData.Description.trim() : '';
					const hintNode = description === '' ? '' : main_core.Tag.render`
						<span
							class="bp-workflow-info__field-hint"
							data-testid="task-field-hint"
							data-hint="${main_core.Text.encode(description)}"
						></span>
					`;
					// the marker of a row drops the `[]` of a multi-value field, so the row of a field
					// is reached by one and the same marker in both renders of the form
					const testId = TEST_ID.field + String(fieldData.Id).replace('[]', '');
					const node = main_core.Tag.render`
					<div
						class="ui-form-row"
						data-cid="${main_core.Text.encode(fieldData.Id)}"
						data-testid="${main_core.Text.encode(testId)}"
					>
						<div class="${labelClass}">
							<div class="ui-ctl-label-text">${main_core.Text.encode(fieldData.Name)}${hintNode}</div>
						</div>
						<div class="ui-form-content"></div>
					</div>
				`;
					main_core.Runtime.html(node.querySelector('.ui-form-content'), renderedControl);
					taskForm.append(node);
				}
			});
		} else {
			main_core.Dom.addClass(taskFields, 'block-hidden');
		}
	}

	/** A refusal of the point: the codes of the errors of the answer, none for a failure of the network. */
	class ObserversFailure extends Error {
		constructor(codes) {
			super(codes.length > 0 ? codes.join(', ') : 'Observers request failed');
			this.name = 'ObserversFailure';
			this.codes = codes;
		}
	}
	const ACTIONS = Object.freeze({
		add: 'bizproc.Workflow.Observer.add',
		delete: 'bizproc.Workflow.Observer.delete',
		list: 'bizproc.Workflow.Observer.list'
	});
	function getCodes$1(response) {
		if (!main_core.Type.isArray(response?.errors)) {
			return [];
		}
		return response.errors.filter(error => !main_core.Type.isNil(error?.code)).map(error => String(error.code));
	}
	function createObserversApi(runAction = (action, config) => main_core.ajax.runAction(action, config)) {
		const request = (action, data) => {
			return new Promise(resolve => {
				resolve(runAction(action, {
					method: 'POST',
					data
				}));
			}).then(response => {
				const payload = response?.data;
				if (!main_core.Type.isArray(payload?.items)) {
					throw new ObserversFailure([]);
				}
				return payload;
			}, response => {
				throw new ObserversFailure(getCodes$1(response));
			});
		};
		return {
			add: (workflowId, userIds) => request(ACTIONS.add, {
				workflowId,
				userIds
			}),
			remove: (workflowId, observerId) => request(ACTIONS.delete, {
				workflowId,
				observerId
			}),
			list: (workflowId, viewedUserId) => request(ACTIONS.list, {
				workflowId,
				viewedUserId
			})
		};
	}

	/**
	 * The dialog is passed in rather than imported: `ui.entity-selector` is loaded on the first «Add» only, and the
	 * harness of the unit tests of a template cannot reach the namespaces of extensions.
	 */
	function createSelectUsers(Dialog) {
		return ({
			target,
			selectedIds
		}) => new Promise(resolve => {
			const known = new Set(selectedIds.map(id => Number(id)));
			const dialog = new Dialog({
				targetNode: target,
				context: 'bp-workflow-observers',
				entities: [{
					id: 'user'
				}],
				multiple: true,
				enableSearch: true,
				preselectedItems: selectedIds.map(id => ['user', id]),
				events: {
					onHide: event => {
						const picked = dialog.getSelectedItems().filter(item => item.getEntityId() === 'user').map(item => Number(item.getId())).filter(id => Number.isInteger(id) && id > 0 && !known.has(id));
						event.getTarget().destroy();
						// the popup of the dialog does not give the focus back without a tag selector of its own
						if (target.isConnected) {
							target.focus();
						}
						resolve([...new Set(picked)]);
					}
				}
			});
			dialog.show();
		});
	}
	function loadSelectUsers() {
		return main_core.Runtime.loadExtension('ui.entity-selector').then(({
			Dialog
		}) => createSelectUsers(Dialog));
	}

	// Full keys keep the phrases findable by the localization tools.
	const ERROR_PHRASES = Object.freeze({
		ACCESS_DENIED: 'BPWFI_SLIDER_OBSERVERS_ERROR_ACCESS_DENIED',
		USER_NOT_FOUND: 'BPWFI_SLIDER_OBSERVERS_ERROR_USER_NOT_FOUND',
		WORKFLOW_NOT_FOUND: 'BPWFI_SLIDER_OBSERVERS_ERROR_WORKFLOW_NOT_FOUND',
		LIMIT_EXCEEDED: 'BPWFI_SLIDER_OBSERVERS_ERROR_LIMIT_EXCEEDED'
	});
	const OWN_ERROR_CODES = Object.keys(ERROR_PHRASES);
	/** The phrase follows the first code only: an own phrase for an own code, the common one for anything else. */
	function getErrorPhrase(codes) {
		const code = main_core.Type.isArray(codes) ? codes[0] : null;
		if (OWN_ERROR_CODES.includes(code)) {
			return main_core.Loc.getMessage(ERROR_PHRASES[code]);
		}
		return main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_ERROR_COMMON');
	}
	function getCodes(failure) {
		return main_core.Type.isArray(failure?.codes) ? failure.codes : [];
	}
	function uniqueItems(items) {
		const seen = new Set();
		return items.filter(item => {
			if (seen.has(item.id)) {
				return false;
			}
			seen.add(item.id);
			return true;
		});
	}
	class ObserversScenario {
		#workflowId;
		#viewedUserId;
		#api;
		#selectUsers;
		#onChange;
		#state;
		// Covers the selection too, which does not show as busy: a redraw would take the target of the dialog away.
		#isPending = false;
		constructor(options) {
			this.#workflowId = options.workflowId;
			this.#viewedUserId = options.viewedUserId;
			this.#api = options.api;
			this.#selectUsers = options.selectUsers;
			this.#onChange = options.onChange;
			this.#state = {
				items: uniqueItems(options.initial.items),
				canEdit: options.initial.canEdit === true,
				busy: false,
				error: null,
				notice: null
			};
		}
		getState() {
			return {
				...this.#state,
				items: [...this.#state.items]
			};
		}
		async add(target) {
			if (this.#isPending) {
				return;
			}
			this.#isPending = true;
			try {
				const userIds = await this.#selectUsers({
					target,
					selectedIds: this.#state.items.map(item => item.id)
				});
				if (main_core.Type.isArrayFilled(userIds)) {
					await this.#write(() => this.#api.add(this.#workflowId, userIds), main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_ADDED_ARIA'));
				}
			} finally {
				this.#isPending = false;
			}
		}
		async remove(userId) {
			if (this.#isPending) {
				return;
			}
			this.#isPending = true;
			try {
				await this.#write(() => this.#api.remove(this.#workflowId, userId), main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_REMOVED_ARIA'));
			} finally {
				this.#isPending = false;
			}
		}
		async #write(request, notice) {
			this.#update({
				busy: true,
				error: null,
				notice: null
			});
			try {
				this.#update({
					...this.#fromPayload(await request()),
					busy: false,
					error: null,
					notice
				});
			} catch (failure) {
				const error = getErrorPhrase(getCodes(failure));
				try {
					const actual = await this.#api.list(this.#workflowId, this.#viewedUserId);
					this.#update({
						...this.#fromPayload(actual),
						busy: false,
						error
					});
				} catch {
					this.#update({
						busy: false,
						error: getErrorPhrase([])
					});
				}
			}
		}
		#fromPayload(payload) {
			return {
				items: uniqueItems(payload.items),
				canEdit: payload.canEdit === true
			};
		}
		#update(changes) {
			this.#state = {
				...this.#state,
				...changes
			};
			this.#onChange(this.getState());
		}
	}

	const BLOCK_CLASS = 'bp-workflow-info__observers';
	const CONTROL_ATTRIBUTE = 'data-observers-control';
	const ADD_CONTROL = 'add';
	const TITLE_CONTROL = 'title';
	const BUSY_CLASS_OF_ADD = 'ui-btn-disabled';

	/**
	 * The parts of the block that live as long as the container: the live regions are never replaced, or a screen
	 * reader may miss a text put into a node it has not seen yet. Kept per container with the last drawn rows and the
	 * handlers of the last call, since a redraw that keeps the rows only patches the busy sign of the buttons.
	 */

	const parts = new WeakMap();
	let titleCounter = 0;
	function getParts(container, handlers) {
		const known = parts.get(container);
		if (known) {
			known.handlers = handlers;
			return known;
		}
		main_core.Dom.clean(container);
		main_core.Dom.addClass(container, BLOCK_CLASS);
		const content = main_core.Dom.create('div', {
			props: {
				className: `${BLOCK_CLASS}-content`
			}
		});
		const alert = main_core.Dom.create('div', {
			props: {
				className: `${BLOCK_CLASS}-error`
			}
		});
		alert.setAttribute('role', 'alert');
		const status = main_core.Dom.create('div', {
			props: {
				className: `${BLOCK_CLASS}-status`
			}
		});
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		main_core.Dom.append(content, container);
		main_core.Dom.append(alert, container);
		main_core.Dom.append(status, container);
		titleCounter += 1;
		const created = {
			content,
			alert,
			status,
			titleId: `bp-workflow-info-observers-title-${titleCounter}`,
			handlers,
			signature: null,
			order: []
		};
		parts.set(container, created);
		return created;
	}
	function textOf(text) {
		return main_core.Type.isStringFilled(text) ? text : '';
	}
	function isBusyControl(control) {
		return control.getAttribute('aria-disabled') === 'true';
	}
	function renderAvatar(item) {
		if (main_core.Type.isStringFilled(item.avatar)) {
			const image = main_core.Dom.create('img', {
				props: {
					className: `${BLOCK_CLASS}-avatar`,
					alt: ''
				}
			});
			image.src = item.avatar;
			return image;
		}
		const placeholder = main_core.Dom.create('span', {
			props: {
				className: `${BLOCK_CLASS}-avatar --empty`
			}
		});
		placeholder.setAttribute('aria-hidden', 'true');
		return placeholder;
	}
	function renderRow(item, state, block) {
		const link = main_core.Dom.create('a', {
			props: {
				className: `${BLOCK_CLASS}-name`
			}
		});
		link.href = item.profileUrl;
		link.textContent = item.name;
		link.setAttribute(CONTROL_ATTRIBUTE, `link:${item.id}`);
		const row = main_core.Dom.create('li', {
			props: {
				className: `${BLOCK_CLASS}-item`
			}
		});
		main_core.Dom.append(renderAvatar(item), row);
		main_core.Dom.append(link, row);
		if (state.canEdit) {
			const remove = main_core.Dom.create('button', {
				props: {
					className: `${BLOCK_CLASS}-remove`
				}
			});
			remove.type = 'button';
			remove.setAttribute(CONTROL_ATTRIBUTE, `remove:${item.id}`);
			remove.setAttribute('aria-label', main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_REMOVE_ARIA', {
				'#NAME#': item.name
			}));
			main_core.Event.bind(remove, 'click', () => {
				if (!isBusyControl(remove)) {
					block.handlers.onRemove(item.id);
				}
			});
			main_core.Dom.append(remove, row);
		}
		return row;
	}
	function renderContent(state, block) {
		const content = block.content;
		main_core.Dom.clean(content);
		const title = main_core.Dom.create('div', {
			props: {
				className: `bp-workflow-info__label ${BLOCK_CLASS}-title`
			}
		});
		title.id = block.titleId;
		// a last resort of the focus when the control in it is gone and the block has no other
		title.tabIndex = -1;
		title.setAttribute(CONTROL_ATTRIBUTE, TITLE_CONTROL);
		title.textContent = main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_TITLE');
		main_core.Dom.append(title, content);
		if (main_core.Type.isArrayFilled(state.items)) {
			const list = main_core.Dom.create('ul', {
				props: {
					className: `${BLOCK_CLASS}-list`
				}
			});
			list.setAttribute('aria-labelledby', block.titleId);
			state.items.forEach(item => main_core.Dom.append(renderRow(item, state, block), list));
			main_core.Dom.append(list, content);
		} else {
			const empty = main_core.Dom.create('div', {
				props: {
					className: `${BLOCK_CLASS}-empty`
				}
			});
			empty.textContent = main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_EMPTY');
			main_core.Dom.append(empty, content);
		}
		if (state.canEdit) {
			const add = main_core.Dom.create('button', {
				props: {
					className: `ui-btn ui-btn-xs ui-btn-light-border ${BLOCK_CLASS}-add`
				}
			});
			add.type = 'button';
			add.setAttribute(CONTROL_ATTRIBUTE, ADD_CONTROL);
			add.setAttribute('aria-haspopup', 'dialog');
			// the name «Add» alone says not what is added: the title of the block describes it
			add.setAttribute('aria-describedby', block.titleId);
			add.textContent = main_core.Loc.getMessage('BPWFI_SLIDER_OBSERVERS_ADD');
			main_core.Event.bind(add, 'click', () => {
				if (!isBusyControl(add)) {
					block.handlers.onAdd(add);
				}
			});
			main_core.Dom.append(add, content);
		}
	}

	/**
	 * The busy sign keeps the buttons in the tab order: a disabled button would drop the focus the person holds. A
	 * click on a busy button is ignored here, and the scenario ignores a second request anyway.
	 */
	function applyBusy(content, busy) {
		if (busy) {
			content.setAttribute('aria-busy', 'true');
		} else {
			content.removeAttribute('aria-busy');
		}
		content.querySelectorAll('button').forEach(button => {
			if (busy) {
				button.setAttribute('aria-disabled', 'true');
			} else {
				button.removeAttribute('aria-disabled');
			}
			if (button.getAttribute(CONTROL_ATTRIBUTE) === ADD_CONTROL) {
				if (busy) {
					main_core.Dom.addClass(button, BUSY_CLASS_OF_ADD);
				} else {
					main_core.Dom.removeClass(button, BUSY_CLASS_OF_ADD);
				}
			}
		});
	}
	function signatureOf(state) {
		return JSON.stringify([state.canEdit === true, state.items.map(item => [item.id, item.name, item.avatar, item.profileUrl])]);
	}
	function parseKey(value) {
		if (value === ADD_CONTROL || value === TITLE_CONTROL) {
			return {
				kind: value,
				id: 0
			};
		}
		const [kind, id] = String(value ?? '').split(':');
		if ((kind === 'remove' || kind === 'link') && Number(id) > 0) {
			return {
				kind,
				id: Number(id)
			};
		}
		return null;
	}
	function findControl(content, value) {
		return content.querySelector(`[${CONTROL_ATTRIBUTE}="${value}"]`);
	}
	function focusedKey(content) {
		const active = document.activeElement;
		if (!active || !content.contains(active)) {
			return null;
		}
		return parseKey(active.closest(`[${CONTROL_ATTRIBUTE}]`)?.getAttribute(CONTROL_ATTRIBUTE));
	}

	/**
	 * The control that takes the focus after a redraw: the same one if it is still there; for a removal that is gone
	 * from a row still there, the link of the row; for a row that is gone, the same control of the next row, else of the
	 * previous one, else «Add», else the title.
	 */
	function focusTarget(content, key, order) {
		if (key.kind === ADD_CONTROL || key.kind === TITLE_CONTROL) {
			return findControl(content, key.kind) ?? findControl(content, ADD_CONTROL) ?? findControl(content, TITLE_CONTROL);
		}
		const same = findControl(content, `${key.kind}:${key.id}`);
		if (same) {
			return same;
		}

		// the row is still there but its removal is gone (the right is lost): its link keeps the place
		const ownLink = key.kind === 'remove' ? findControl(content, `link:${key.id}`) : null;
		if (ownLink) {
			return ownLink;
		}
		const index = order.indexOf(key.id);
		const neighbours = index < 0 ? [] : [...order.slice(index + 1), ...order.slice(0, index).reverse()];
		const kinds = key.kind === 'remove' ? ['remove', 'link'] : ['link'];
		for (const kind of kinds) {
			for (const id of neighbours) {
				const control = findControl(content, `${kind}:${id}`);
				if (control) {
					return control;
				}
			}
		}
		return findControl(content, ADD_CONTROL) ?? findControl(content, TITLE_CONTROL);
	}

	/**
	 * Draws the block from the state; it knows nothing of the network, the handlers do. The rows are drawn anew only
	 * when they change, and the focus held inside the block is put back after that.
	 */
	function renderObservers(container, state, handlers) {
		const block = getParts(container, handlers);
		const signature = signatureOf(state);
		if (signature !== block.signature) {
			const key = focusedKey(block.content);
			renderContent(state, block);
			const target = key ? focusTarget(block.content, key, block.order) : null;
			target?.focus();
			block.signature = signature;
			block.order = state.items.map(item => item.id);
		}
		applyBusy(block.content, state.busy === true);

		// only a changed text goes into a live region, so the same text is not read out again on a redraw
		const error = textOf(state.error);
		if (block.alert.textContent !== error) {
			block.alert.textContent = error;
		}
		const notice = textOf(state.notice);
		if (block.status.textContent !== notice) {
			block.status.textContent = notice;
		}
	}

	/** The container of the block the template puts into the markup of the card (air/observers.php). */
	const OBSERVERS_CONTAINER_SELECTOR = '[data-role="bp-air-observers"]';
	function isPayload(observers) {
		return main_core.Type.isPlainObject(observers) && main_core.Type.isArray(observers.items);
	}

	/** The selector is loaded on the first «Add» only; a failed load is asked again on the next one. */
	function lazySelectUsers(loadSelectUsers) {
		let loading = null;
		return options => {
			if (!loading) {
				loading = loadSelectUsers().catch(error => {
					loading = null;
					throw error;
				});
			}
			return loading.then(selectUsers => selectUsers(options));
		};
	}

	/** Mounts the block into its container; without the container or the observers of the server it does nothing. */
	function mountObserversBlock(options) {
		const {
			container,
			observers,
			workflowId,
			viewedUserId,
			api,
			loadSelectUsers
		} = options;
		if (!main_core.Type.isDomNode(container) || !isPayload(observers)) {
			return null;
		}
		let scenario = null;
		const report = error => console.error(error);
		const handlers = {
			onAdd: target => {
				scenario.add(target).catch(report);
			},
			onRemove: userId => {
				scenario.remove(userId).catch(report);
			}
		};
		scenario = new ObserversScenario({
			workflowId,
			viewedUserId,
			initial: {
				items: observers.items,
				canEdit: observers.canEdit === true
			},
			api,
			selectUsers: lazySelectUsers(loadSelectUsers),
			onChange: state => renderObservers(container, state, handlers)
		});
		renderObservers(container, scenario.getState(), handlers);
		return scenario;
	}

	/**
	 * The mount as the card asks for it on every `init()`: in Air with the observers of the server only, and once, since a
	 * group pass draws the tasks of one and the same process through `init()` again and again.
	 */
	function createObserversMount(options) {
		let isMounted = false;
		let scenario = null;
		return () => {
			if (isMounted || options.useAirDesign !== true || !isPayload(options.observers)) {
				return scenario;
			}
			isMounted = true;
			scenario = mountObserversBlock({
				container: options.findContainer(),
				workflowId: options.workflowId,
				viewedUserId: options.viewedUserId,
				observers: options.observers,
				api: options.createApi(),
				loadSelectUsers: options.loadSelectUsers
			});
			return scenario;
		};
	}

	/**
	 * The mounted control of a file field, as much of it as the card speaks to. Its extension is loaded on
	 * demand (see #mountFileControls), so the real type is out of reach for an import here.
	 */

	// the extension the control of a file field is drawn by, loaded only by a card that holds such a field
	const FILE_FIELD_EXTENSION = 'bizproc.task.file-field';

	// EVENT-01: the exchange the slider asks the owner of a group pass what to open next by.
	const NEXT_TASK_REQUEST_EVENT = 'bp-performer-next-task-request';
	const NEXT_TASK_RESPONSE_EVENT = 'bp-performer-next-task-response';
	const SIDE_PANEL_MESSAGE_EVENT = 'SidePanel.Slider:onMessage';
	const VISUALLY_HIDDEN_STYLE = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;' + 'clip:rect(0 0 0 0);white-space:nowrap;border:0;';
	const FOCUSABLE_CONTROL_SELECTOR = 'input:not([type="hidden"]), select, textarea, button, [tabindex]';
	const FILE_FIELD_SELECTOR = '[data-role="bp-task-file"]';
	// An internal class of `ui.uploader.tile-widget` that no contract of that module declares, spelled the
	// same way in `bizproc.task.file-field`: the extension is loaded on demand, so neither can import it
	// from the other. A node missing under it is reported (see #reportMissingDropInputs).
	const FILE_DROP_INPUT_SELECTOR = 'input.ui-tile-uploader-drop-input';
	const FILE_FAILURE_SELECTOR = '[data-role="bp-task-file-error"]';
	let fieldDescriptionSeq = 0;
	let a11yNodeSeq = 0;
	const nextA11yId = prefix => {
		a11yNodeSeq += 1;
		return `${prefix}-${a11yNodeSeq}`;
	};

	// A node referenced by an aria attribute needs an id; one the markup already carries is kept.
	const ensureId = (node, prefix) => {
		if (node.id === '') {
			main_core.Dom.attr(node, 'id', nextA11yId(prefix));
		}
		return node.id;
	};
	const describeControl = (control, descriptionId) => {
		const describedBy = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id !== '');
		if (describedBy.includes(descriptionId)) {
			return;
		}
		describedBy.push(descriptionId);
		control.setAttribute('aria-describedby', describedBy.join(' '));
	};

	// Takes one description off a control, leaving every other one it carries in place.
	const undescribeControl = (control, descriptionId) => {
		const describedBy = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id !== '' && id !== descriptionId);
		if (describedBy.length > 0) {
			control.setAttribute('aria-describedby', describedBy.join(' '));
			return;
		}
		control.removeAttribute('aria-describedby');
	};
	class WorkflowInfo {
		#isChanged = false;
		#messageBox;
		#canClose = false;
		#validationOptions;
		#workflowResult = null;
		commentRequired = 'N';
		#canUseHumanResources;
		#uiButtons = [];
		// the controls of the file fields the form currently holds - see #mountFileControls
		#fileControls = [];
		// the link of the dependent lists of the form - see DependentFieldsBinder
		#dependentFields = null;
		// counts the forms drawn: a mount awaiting its extension belongs to the form that asked for it
		#fileControlsGeneration = 0;
		#isSendingDecision = false;
		// the panel of decisions is out of reach while a file is uploading - see #announceDecisions
		#areDecisionsBusy = false;
		// the discussion of the process as a chat; absent while the feature is off, since the card then
		// publishes no payload of the chat at all
		#workflowChat = null;
		// what writes down the reading of the comments the forum holds - see MarkAsReadBridge
		#markAsReadBridge = null;
		// the button the focus stood on when the panel went out of reach - see #setButtonsBusy
		#busyFocusedButton = null;
		// the view the server chose for the card (the Air site template); the next task is drawn in it too
		#useAirDesign = false;
		// mounts the block of the observers of the process at most once - see createObserversMount
		#mountObservers = () => {};
		constructor(options) {
			this.currentUserId = options.currentUserId;
			this.workflowId = options.workflowId;
			this.taskId = options.taskId;
			this.taskUserId = options.taskUserId;
			this.taskButtons = options.taskButtons;
			this.taskForm = options.taskForm;
			this.taskFields = options.taskFields;
			this.#validationOptions = options.validationOptions ?? {};
			this.taskName = options.taskName;
			this.buttonsPanel = options.buttonsPanel;
			this.workflowContent = options.workflowContent;
			this.canDelegateTask = options.canDelegateTask;
			this.fastClose = options.fastClose && !this.#hasFileFields();
			this.saveVariables = options.saveVariables;
			this.commentRequired = options.commentRequired;
			this.#canUseHumanResources = main_core.Text.toBoolean(options.canUseHumanResources);
			if (this.taskForm) {
				this.#dependentFields = new DependentFieldsBinder(this.taskForm, (form, rules, titles) => new bizproc_task_dependentFields.DependentSelectBinding(form, rules, titles));
			}
			this.#workflowResult = main_core.Type.isNil(options.workflowResult) ? null : options.workflowResult;
			this.#useAirDesign = options.useAirDesign === true;
			this.#mountObservers = createObserversMount({
				useAirDesign: this.#useAirDesign,
				workflowId: options.workflowId,
				viewedUserId: Number(options.viewedUserId ?? 0),
				observers: options.observers ?? null,
				findContainer: () => document.querySelector(OBSERVERS_CONTAINER_SELECTOR),
				createApi: () => createObserversApi(),
				loadSelectUsers
			});
			if (this.#useAirDesign) {
				// the tab of the timeline is an item of the navigation, so its accessibility waits for the mount;
				// a failed load leaves the skeleton without the tabs and the warning, the rest of the card works on
				mountAirLayout(this.workflowContent, loadAirLayoutViews).then(() => this.#setupTabsAccessibility()).catch(error => console.error(error));
			} else {
				this.#setupTabsAccessibility();
			}
			this.#workflowChat = WorkflowChatBlock.create({
				commentsBlock: options.commentsBlock,
				workflowId: this.workflowId,
				payload: options.workflowChat
			});
			this.#markAsReadBridge = MarkAsReadBridge.create({
				workflowId: this.workflowId,
				userId: this.currentUserId,
				payload: options.workflowChat
			});
			this.#subscribeToChanges();
			this.#renderWorkflowResult();
			void this.#workflowChat?.mount();
		}

		/**
		 * One-time setup of everything that outlives a single task: the bus subscriptions and the listeners
		 * of the form node. A group pass draws task after task through `init()` in one and the same window,
		 * so anything bound here must not be bound there.
		 */
		#subscribeToChanges() {
			if (!this.taskForm) {
				return;
			}
			main_core.Event.bind(this.taskForm, 'change', () => {
				this.#isChanged = true;
			});
			main_core.Event.bind(this.taskForm, 'input', event => {
				const target = event.target;
				if (target.matches('input, textarea, select')) {
					const formRow = target.closest('.ui-form-content');
					if (formRow) {
						this.#clearError(formRow);
					}
				}
				this.#isChanged = true;
			});

			// rows of the form are drawn anew for every task, so the click is caught on the form itself
			main_core.Event.bind(this.taskForm, 'click', event => {
				const formRow = event.target?.closest?.('.ui-form-content');
				if (formRow) {
					this.#clearError(formRow);
				}
			});
			main_core_events.EventEmitter.subscribe('BX.UI.Selector:onChange', event => {
				const box = BX(`crm-${event.data[0].selectorId}-box`);
				const formRow = box.closest('.ui-form-content');
				if (formRow) {
					this.#clearError(formRow);
					this.#isChanged = true;
				}
			});
			main_core_events.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', event => {
				if (event.target.context === 'BIZPROC') {
					this.#isChanged = true;
				}
			});
			main_core_events.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', event => {
				if (event.target.context === 'BIZPROC') {
					this.#isChanged = true;
				}
			});
			main_core_events.EventEmitter.subscribe('OnIframeKeyup', event => {
				const box = event.target.dom.cont;
				const formRow = box.closest('.ui-form-content');
				if (formRow) {
					this.#clearError(formRow);
				}
			});
			main_core_events.EventEmitter.subscribe('OnContentChanged', event => {
				if (event.target.dom.cont.closest('.ui-form-content')) {
					this.#isChanged = true;
				}
			});
			main_core_events.EventEmitter.subscribe('BX.Disk.Uploader.Integration:Item:onAdd', event => {
				if (event.target.getUploader().getHiddenFieldsContainer().closest('.ui-form-content')) {
					this.#isChanged = true;
				}
			});
			main_core_events.EventEmitter.subscribe('BX.Disk.Uploader.Integration:Item:onRemove', event => {
				if (event.target.getUploader().getHiddenFieldsContainer().closest('.ui-form-content')) {
					this.#isChanged = true;
				}
			});
			this.#subscribeToSliderClose();
		}
		#subscribeToSliderClose() {
			// the panel is gone for good, so the widgets of the form and the discussion go with it
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onCloseComplete', event => {
				if (event.getTarget().getWindow() === window) {
					this.#destroyFileControls();
					this.#dependentFields?.destroy();
					this.#workflowChat?.destroy();
					this.#markAsReadBridge?.destroy();
				}
			});
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onClose', event => {
				if (event.getTarget().getWindow() === window && this.#isChanged && !this.#canClose) {
					event.getCompatData()[0].denyAction();
					if (!this.#messageBox?.getPopupWindow().isShown()) {
						this.#showConfirmDialog();
					}
				}
			});
		}
		#renderWorkflowResult() {
			const resultNode = this.workflowContent?.querySelector('[data-role="bp-workflow-result"]');
			if (!resultNode || !this.#workflowResult) {
				return;
			}
			main_core.Runtime.loadExtension('bizproc.workflow.result').then(exports => {
				if (exports?.WorkflowResult) {
					const options = {
						useAirDesign: this.#useAirDesign
					};
					new exports.WorkflowResult(this.#workflowResult, options).renderTo(resultNode);
				}
			}).catch(() => {});
		}
		#setupTabsAccessibility() {
			const timelineTab = this.workflowContent?.querySelector('[data-role="wfi-timeline-tab"]');
			if (timelineTab) {
				// inline onclick opens Timeline; empty handler adds keyboard-only
				// activation (mouse works even if this extension fails to load)
				bizproc_a11y.makeActivatable(timelineTab, () => {});
			}
		}
		#setupTaskFormA11y() {
			if (!this.taskForm) {
				return;
			}
			this.taskForm.querySelectorAll('.ui-form-row').forEach(row => {
				const labelNode = row.querySelector('.ui-ctl-label-text');
				if (!labelNode) {
					return;
				}
				const label = labelNode.textContent.replaceAll('*', '').replace(/:\s*$/, '').trim();
				if (label === '') {
					return;
				}
				const content = row.querySelector('.ui-form-content');
				if (!content) {
					return;
				}
				this.#nameFileControl(content, labelNode);
				content.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(control => {
					const hasName = control.getAttribute('aria-label') || control.getAttribute('aria-labelledby') || control.labels && control.labels.length > 0;
					if (!hasName) {
						control.setAttribute('aria-label', label);
					}
				});
			});
		}

		/**
		 * Names the drop zone of a file field. The zone carries a label of its own - the invitation to drop a
		 * file here - so the naming above passes it by. Both are referenced instead, the name of the row ahead
		 * of the label of the zone: the text seen on screen has to stay part of the accessible name (2.5.3).
		 */
		#nameFileControl(content, labelNode) {
			content.querySelectorAll(FILE_FIELD_SELECTOR).forEach(container => {
				const control = container.querySelector(FILE_DROP_INPUT_SELECTOR);
				if (!control || control.getAttribute('aria-labelledby')) {
					return;
				}
				const ownLabels = [...(control.labels ?? [])].map(node => ensureId(node, 'bp-wfi-file-label'));
				control.setAttribute('aria-labelledby', [ensureId(labelNode, 'bp-wfi-field-label'), ...ownLabels].join(' '));
			});
		}

		// Draws the task the form currently holds. A group pass calls it for every task of its queue.
		init() {
			this.#isSendingDecision = false;
			for (const field of this.taskFields ?? []) {
				if (field.Type === 'nodereference') {
					const control = this.taskForm?.elements.namedItem(field.FieldId ?? field.Id);
					field.SourceUnavailable = control?.getAttribute('aria-invalid') === 'true';
				}
			}
			if (this.buttonsPanel) {
				this.#renderButtons();
			}
			this.#markAsReadBridge?.markCardShown();
			if (this.taskForm) {
				// the drop zone of a file field reaches the markup only with the mounted widget, so a form
				// holding one wires its accessibility a second time once the mount is over
				this.#mountFileControls();
				this.#dependentFields?.apply(this.taskFields);
				BX.UI.Hint.init(this.taskForm);
				this.#applyFieldDescriptions();
			}
			this.#setupTaskFormA11y();
			const desc = this.workflowContent.querySelector('.bp-workflow-info__desc-inner');
			if (desc) {
				BX.UI.Hint.init(desc);
			}
			this.#mountObservers();
		}

		/**
		 * Mounts a control into every container of a file field the form holds (TPL-01). The extension carries
		 * the uploader and Vue behind it, so a card of a task without a file field - the common one - pays
		 * neither the bytes nor the evaluation. The lifetime of a widget belongs to the card: a group pass
		 * draws task after task in one window, so a mount always follows the destroy of what the previous
		 * task left, or a mounted application would stay on a node torn off the document.
		 */
		#mountFileControls() {
			this.#destroyFileControls();
			const nodes = [...this.taskForm.querySelectorAll(FILE_FIELD_SELECTOR)];
			if (nodes.length === 0) {
				this.#applyUploadingState();
				return;
			}
			const generation = this.#fileControlsGeneration;
			main_core.Runtime.loadExtension(FILE_FIELD_EXTENSION).then(exports => {
				// the next task of a group pass may already be on screen by the time the extension answers
				if (generation !== this.#fileControlsGeneration) {
					return;
				}
				if (!main_core.Type.isFunction(exports?.mountTaskFileControl)) {
					this.#reportFileControlsFailure(nodes, `${FILE_FIELD_EXTENSION} draws no control of a file field`);
					return;
				}
				const mounted = [];
				nodes.forEach(node => {
					// dropping a file fires neither input nor click, so what the form does on those
					// events - forgetting the error of the row, remembering the change - is done off the
					// announcement of the control instead
					const formRow = node.closest('.ui-form-content');
					const control = exports.mountTaskFileControl(node, {
						onChange: () => {
							this.#isChanged = true;
							if (formRow) {
								this.#clearError(formRow);
							}
						},
						onUploadingChange: () => this.#applyUploadingState()
					});
					if (control) {
						this.#fileControls.push(control);
						mounted.push(node);
					}
				});
				this.#applyUploadingState();
				// the drop zone the row is named and described by exists only now; both passes skip what
				// already carries a name and a description, so the rows wired above are left alone
				this.#setupTaskFormA11y();
				this.#applyFieldDescriptions();
				this.#reportMissingDropInputs(mounted);
			}).catch(error => {
				if (generation === this.#fileControlsGeneration) {
					this.#reportFileControlsFailure(nodes, error);
				}
			});
			this.#applyUploadingState();
		}

		/**
		 * Says of a container left without its control. Nothing else on the card would: a container with no
		 * widget holds no element of the form at all, so a required field fails validation with a message
		 * nothing on screen can answer, and an optional one lets the task go without the file.
		 */
		#reportFileControlsFailure(nodes, reason) {
			console.error(`${FILE_FIELD_EXTENSION}: the control of a file field is not drawn`, reason);

			// the phrase has to stand in the BX.message list of template.php
			const message = main_core.Loc.getMessage('BPWFI_SLIDER_FILE_CONTROL_ERROR') ?? '';
			nodes.forEach(node => {
				if (node.querySelector(FILE_FAILURE_SELECTOR)) {
					return;
				}
				main_core.Dom.append(main_core.Tag.render`
					<div
						class="ui-form-notice"
						data-role="bp-task-file-error"
						role="alert"
					>${main_core.Text.encode(message)}</div>
				`, node);
			});
		}

		/**
		 * Says of a mounted file field whose drop zone is not there. That node carries the name of the field,
		 * its description and the binding of its error message, and it is found by a class no contract
		 * declares (FILE_DROP_INPUT_SELECTOR): a rename would leave the field silent on all three while the
		 * tiles go on working.
		 */
		#reportMissingDropInputs(nodes) {
			nodes.filter(node => !node.querySelector(FILE_DROP_INPUT_SELECTOR)).forEach(node => {
				console.error(`bizproc.workflow.info: no ${FILE_DROP_INPUT_SELECTOR} in a mounted file field,` + ' so the field goes without a name, a description and a binding for its error', node);
			});
		}
		#destroyFileControls() {
			this.#fileControlsGeneration += 1;
			this.#fileControls.forEach(control => control.destroy());
			this.#fileControls = [];
		}

		/**
		 * A file still on its way to the server is no value yet: a required field would fail validation and an
		 * optional one would send the task without the file. The panel of decisions holds until the upload is
		 * over, and stays out of the way while a decision is being sent - there the busy state is its own.
		 */
		#applyUploadingState() {
			if (this.#isSendingDecision) {
				return;
			}
			const uploading = this.#fileControls.some(control => control.isUploading());
			this.#announceDecisions(uploading);
			this.#setButtonsBusy(uploading);
		}

		/**
		 * A disabled button leaves the Tab order without a word of why, so the panel says of itself when it
		 * goes out of reach and when it comes back. Only a turn of the state is spoken: it is applied on
		 * every step of an upload, and a card mounted with nothing uploading says nothing at all.
		 */
		#announceDecisions(busy) {
			if (busy === this.#areDecisionsBusy) {
				return;
			}

			// both phrases have to stand in the BX.message list of template.php
			const message = busy ? main_core.Loc.getMessage('BPWFI_SLIDER_DECISIONS_BUSY') : main_core.Loc.getMessage('BPWFI_SLIDER_DECISIONS_READY');
			this.#areDecisionsBusy = busy;
			bizproc_a11y.announce(message);
		}

		// Links each field's description to the control of its row via aria-describedby so screen readers
		// announce it on focus. The visual ui.hint stays mouse-only, so this is the AT-facing channel.
		#applyFieldDescriptions() {
			if (!this.taskForm || !main_core.Type.isArrayFilled(this.taskFields)) {
				return;
			}
			const fieldRows = [...this.taskForm.querySelectorAll('.ui-form-row[data-cid]')];
			this.taskFields.forEach(field => {
				const description = main_core.Type.isStringFilled(field.Description) ? field.Description.trim() : '';
				if (description === '') {
					return;
				}

				// The server template renders data-cid without the `[]` suffix, but the client re-render
				// (#renderTaskFields) keeps the full Id, so multi-value rows may use either form.
				const fullId = String(field.Id);
				const cid = fullId.replace('[]', '');
				const row = fieldRows.find(candidate => candidate.getAttribute('data-cid') === cid) ?? (cid === fullId ? null : fieldRows.find(candidate => candidate.getAttribute('data-cid') === fullId));
				const content = row?.querySelector('.ui-form-content');
				if (!content) {
					return;
				}
				const control = this.#getRowControl(content);
				if (!control) {
					return;
				}
				let descNode = content.querySelector('[data-role="field-description"]');
				if (!descNode) {
					fieldDescriptionSeq += 1;
					const descId = `bp-wfi-field-desc-${fieldDescriptionSeq}`;
					descNode = main_core.Tag.render`
					<span
						id="${descId}"
						data-role="field-description"
						style="${VISUALLY_HIDDEN_STYLE}"
					>${main_core.Text.encode(description)}</span>
				`;
					main_core.Dom.append(descNode, content);
				}
				describeControl(control, descNode.id);
			});
		}

		/**
		 * The control the row is named and described by. Where a file field is drawn by a widget, the first
		 * focusable node of the cell is a button of an attached tile, while the control of the field itself
		 * is the drop zone of that widget.
		 */
		#getRowControl(content) {
			const fileField = content.querySelector(FILE_FIELD_SELECTOR);
			return fileField?.querySelector(FILE_DROP_INPUT_SELECTOR) ?? content.querySelector(FOCUSABLE_CONTROL_SELECTOR);
		}
		#renderButtons() {
			this.#busyFocusedButton = null;
			this.#uiButtons = renderTaskButtons(this.buttonsPanel, {
				taskButtons: this.taskButtons,
				canDelegateTask: this.canDelegateTask,
				onDecision: (taskButton, btn) => this.#handleTaskButtonClick(taskButton, btn),
				onDelegate: btn => this.#handleDelegateButtonClick(btn)
			}, this.#useAirDesign, getTaskButtonViews());
		}

		/**
		 * Takes the panel of decisions out of reach and gives it back. A disabled node leaves the Tab order
		 * with the focus on it, and the focus then falls to the document with nothing to bring it back
		 * (2.4.3), so the button it stood on is remembered and takes it back once the panel is at hand again -
		 * but only while the focus is still nowhere: whoever went on to another control is left there.
		 */
		#setButtonsBusy(busy, clocking = null) {
			if (busy) {
				// a step of an upload applies the state anew; the focus was taken by the first of them
				this.#busyFocusedButton = this.#focusedButton() ?? this.#busyFocusedButton;
			}
			this.#uiButtons.forEach(button => {
				if (button === clocking) {
					button.setClocking(busy);
				} else {
					button.setDisabled(busy);
				}
			});
			if (!busy) {
				this.#restoreButtonsFocus();
			}
		}
		#focusedButton() {
			const focused = document.activeElement;
			if (!focused) {
				return null;
			}
			return this.#uiButtons.find(button => button.getContainer().contains(focused)) ?? null;
		}
		#restoreButtonsFocus() {
			const button = this.#busyFocusedButton;
			this.#busyFocusedButton = null;
			if (button && this.#isFocusNowhere()) {
				button.getContainer().focus();
			}
		}

		// The focus is nowhere when it stands on the document itself - where a disabled node leaves it.
		#isFocusNowhere() {
			const focused = document.activeElement;
			return !focused || focused === document.body || focused === document.documentElement;
		}
		#handleTaskButtonClick(taskButton, uiButton) {
			const formData = new FormData(this.taskForm);
			const {
				errors,
				canFastClose
			} = ValidateHelper.validateFields(formData, this.taskFields ?? [], {
				...this.#validationOptions,
				requiredFields: this.#getRequiredFields(taskButton),
				validateValues: this.#isNeedValidate(taskButton.NAME),
				formElement: this.taskForm
			});
			if (main_core.Type.isArrayFilled(errors)) {
				this.#showErrors(errors);
				return;
			}
			formData.append('taskId', this.taskId);
			formData.append('workflowId', this.workflowId);
			formData.append('taskName', this.taskName);
			formData.append(taskButton.NAME, taskButton.VALUE);
			const slider = BX.SidePanel.Instance.getSliderByWindow(window);

			// EVENT-01 is asked before the decision goes out, while the form is still open: the answer comes
			// back within the request itself, so both the process of the next task and the very presence of a
			// group pass behind the form are known here. A form a pass owns never closes itself AHEAD of the
			// decision - the record of the decision (EVENT-02) would then reach the pass after the close of
			// the form, which is what made a performed task count as skipped.
			const nextTaskAnswer = this.#requestNextQueueAnswer();
			const nextWorkflowId = this.#nextWorkflowId(nextTaskAnswer);
			const fastClose = this.fastClose && canFastClose && nextTaskAnswer === null;
			this.#isSendingDecision = true;
			this.#setButtonsBusy(true, uiButton);
			let closeCompleted = false;
			const request = doTaskAction(formData, slider, fastClose, this.taskFields);
			if (fastClose) {
				slider?.setCacheable(true);
				this.#canClose = true;
				slider?.close(false, () => {
					closeCompleted = true;
				});
			}
			request.then(() => {
				if (fastClose) {
					return;
				}
				slider?.setCacheable(false);

				// The form is drawn anew in place within its own process only. Everything around the form
				// - the type of the document, the tab of the timeline, the link to the document, the
				// discussion - the server drew for the process of this panel, and none of it follows a
				// task of another process. Such a task is left to the pass: it opens the form of the next
				// task of its queue in a panel of its own, once this one is gone.
				if (nextWorkflowId !== this.workflowId) {
					this.#canClose = true;
					slider?.close();
					return;
				}
				main_core.Dom.addClass(this.workflowContent, 'fade-out');
				this.#getNextTaskOrClose(nextWorkflowId);
			}).catch(async response => {
				if (fastClose) {
					const parent = window.parent.BX;
					const content = response.errors.map(error => main_core.Text.encode(error.message)).join(', ');
					await parent.Runtime.loadExtension('ui.notification');
					parent.UI.Notification.Center.notify({
						content
					});
					return;
				}

				// the panel goes back to whatever the uploaders say and not straight to reachable: a file
				// put into the field while the decision was on its way is uploading still, and the control
				// speaks only of a TURN of that state - it would say nothing more of it here
				this.#isSendingDecision = false;
				uiButton.setClocking(false);
				this.#applyUploadingState();
				this.#showErrors(this.#prepareErrors(response.errors));
			}).finally(() => {
				if (fastClose) {
					slider?.setCacheable(false);
					if (closeCompleted) {
						slider?.destroy();
					}
				}
			});
		}
		#isNeedValidate(buttonName) {
			return !(this.#isCanceled(buttonName) && !this.saveVariables);
		}
		#isCanceled(buttonName) {
			return buttonName === 'cancel' || buttonName === 'nonapprove';
		}
		#hasFileFields() {
			return main_core.Type.isArrayFilled(this.taskFields) && this.taskFields.some(field => ['file', 'F', 'S:DiskFile'].includes(field.Type));
		}

		/**
		 * The fields the answer cannot be given without. An activity that decides it per answer names them in
		 * the contract of the button, and its verdict is taken as it is; a task that names none - every legacy
		 * one - is judged as before, by the fields marked mandatory for the form and by the name of the answer.
		 */
		#getRequiredFields(taskButton) {
			if (main_core.Type.isNil(this.taskFields)) {
				return [];
			}
			if (main_core.Type.isArray(taskButton.REQUIRED_FIELDS)) {
				const requiredNames = new Set(taskButton.REQUIRED_FIELDS);
				return this.taskFields.filter(field => requiredNames.has(field.FieldId ?? field.Id));
			}
			const buttonName = taskButton.NAME;
			const fields = this.#isNeedValidate(buttonName) ? this.taskFields.filter(field => field.Required) : [];
			if (this.commentRequired === 'YA' && !this.#isCanceled(buttonName) || this.commentRequired === 'YR' && this.#isCanceled(buttonName)) {
				const comment = this.taskFields.find(field => field.Id === 'task_comment');
				if (comment) {
					fields.push(comment);
				}
			}
			return fields;
		}

		/**
		 * Which process the next form is read by. The owner of a group pass names the process of the next
		 * task of its queue (EVENT-01); with no pass behind the slider - and once the queue is over - the
		 * process of the task just performed is taken, as before.
		 */
		#nextWorkflowId(answer) {
			return main_core.Text.toInteger(answer?.taskId) > 0 && main_core.Type.isStringFilled(answer?.workflowId) ? answer.workflowId : this.workflowId;
		}

		/**
		 * Asks the window that opened the slider what goes next (EVENT-01) and returns the answer, or null
		 * when nobody answered. The owner of the queue answers on the same bus while the request is being
		 * delivered - `SliderManager.postMessage` emits the message synchronously - so the answer is at hand
		 * the moment the request returns, and the slider never waits for a window that is not there.
		 *
		 * An answer, even one naming no task, means a group pass owns this form; no answer at all means the
		 * slider is on its own and keeps to its own behaviour.
		 *
		 * A process is what the answer addresses, and the server gives out the task awaiting a decision in
		 * it, so the form that opens may belong to another task of that process than the one the person
		 * picked. The pass then goes on with the task that opened.
		 */
		#requestNextQueueAnswer() {
			const emitter = main_core.Page.getRootWindow()?.BX?.Event?.EventEmitter;
			if (!emitter) {
				return null;
			}

			// The answer is addressed to the panel that asked, and a form outside a panel asks nobody.
			const ownSlider = BX.SidePanel.Instance.getSliderByWindow(window);
			if (!ownSlider) {
				return null;
			}
			let answer = null;
			const handleResponse = event => {
				// The bus hands over a wrapper; the message of the side panel is inside it.
				const [message] = event.getCompatData() ?? [];
				if (message?.getEventId() !== NEXT_TASK_RESPONSE_EVENT) {
					return;
				}

				// the answer of the request of this very form, and not one of another panel of the person
				if (!main_core.Type.isFunction(message.getSender) || message.getSender() !== ownSlider) {
					return;
				}
				answer = message.getData() ?? {};
			};
			emitter.subscribe(SIDE_PANEL_MESSAGE_EVENT, handleResponse);
			try {
				BX.SidePanel.Instance.postMessage(window, NEXT_TASK_REQUEST_EVENT, {
					finishedTaskId: this.taskId
				});
			} finally {
				emitter.unsubscribe(SIDE_PANEL_MESSAGE_EVENT, handleResponse);
			}
			return answer;
		}
		#getNextTaskOrClose(workflowId) {
			main_core.ajax.runAction('bizproc.task.getUserTaskByWorkflowId', {
				data: {
					workflowId
				}
			}).then(res => {
				if (BX.type.isArray(res.data.additionalParams) && res.data.additionalParams.length === 0) {
					this.#canClose = true;
					BX.SidePanel.Instance.getSliderByWindow(window)?.close();
				} else {
					this.#renderNextTask(res.data, workflowId);
				}
			}).catch(response => {
				main_core.Dom.toggleClass(this.workflowContent, 'fade-out fade-in');
				ui_dialogs_messagebox.MessageBox.alert(response.errors.pop().message);
			});
		}
		#prepareErrors(responseErrors) {
			const errors = [];
			for (const error of responseErrors) {
				errors.push({
					fieldId: error.customData ?? null,
					message: error.message
				});
			}
			return errors;
		}
		#handleDelegateButtonClick(uiButton) {
			uiButton.setDisabled(true);
			main_core.Runtime.loadExtension('ui.entity-selector').then(exports => {
				const {
					Dialog
				} = exports;
				uiButton.setDisabled(false);
				const dialog = new Dialog({
					targetNode: uiButton.getContainer(),
					context: 'bp-task-delegation',
					entities: [{
						id: 'user',
						options: {
							intranetUsersOnly: true,
							emailUsers: false,
							inviteEmployeeLink: false,
							inviteGuestLink: false
						}
					}, {
						id: this.#canUseHumanResources ? 'structure-node' : 'department',
						options: {
							selectMode: 'usersOnly'
						}
					}],
					popupOptions: {
						bindOptions: {
							forceBindPosition: true
						}
					},
					enableSearch: true,
					events: {
						'Item:onSelect': event => {
							const item = event.getData().item;
							this.#delegateTask(item.getId());
						},
						onHide: event => {
							event.getTarget().destroy();
						}
					},
					hideOnSelect: true,
					offsetTop: 3,
					clearUnavailableItems: true,
					multiple: false
				});
				dialog.show();
			}).catch(e => {
				console.error(e);
				uiButton.setDisabled(false);
			});
		}
		#delegateTask(toUserId) {
			const actionData = {
				taskIds: [this.taskId],
				fromUserId: this.taskUserId || this.currentUserId,
				toUserId
			};
			this.#setButtonsBusy(true);
			main_core.ajax.runAction('bizproc.task.delegate', {
				data: actionData
			}).then(response => {
				this.#canClose = true;
				BX.SidePanel.Instance.getSliderByWindow(window)?.close();
			}).catch(response => {
				this.#setButtonsBusy(false);
				ui_dialogs_messagebox.MessageBox.alert(response.errors.pop().message);
			});
		}
		#clearError(target) {
			// the notice of a container left without its control is not an error of an attempt: the mount
			// happens once per task, and a click on the row would take the message away for good
			const errorContainer = target.querySelector(`.ui-form-notice:not(${FILE_FAILURE_SELECTOR})`);
			if (errorContainer) {
				this.#unlinkError(target, errorContainer.id);
				BX.Dom.remove(errorContainer);
			}
		}

		/**
		 * The message goes, and with it every mark it left on the control: a description pointing at a node
		 * that is gone announces nothing, and the field is not invalid any more.
		 */
		#unlinkError(content, errorId) {
			content.querySelectorAll('[aria-invalid]').forEach(control => {
				control.removeAttribute('aria-invalid');
				undescribeControl(control, errorId);
			});
		}
		#showErrors(errors) {
			if (BX.type.isArray(errors)) {
				const popupErrors = [];
				errors.forEach(error => {
					const fieldName = error.fieldId;
					if (this.taskForm && fieldName) {
						this.#showError(error.message, fieldName);
					} else {
						popupErrors.push(error.message);
					}
				});
				if (popupErrors.length > 0) {
					ui_dialogs_messagebox.MessageBox.alert(popupErrors.join(', '));
				}
			}
		}
		#showError(message, id) {
			const description = this.taskFields?.find(item => item.FieldId === id);
			const fieldId = description?.Id ?? id;
			const field = this.taskForm.querySelector(`[data-cid="${CSS.escape(fieldId)}"]`);
			if (!field) {
				return;
			}
			const parentContainer = field.querySelector('.ui-form-content');
			if (!parentContainer) {
				return;
			}

			// the message of the previous attempt goes first, marks on the control included: a live region
			// announces what appears in it, so a message already on screen leaves the next attempt silent
			this.#clearError(parentContainer);

			// the role lives on the node carrying the text, the way the start form of a process does it
			const errorContainer = BX.Dom.create('div', {
				attrs: {
					className: 'ui-form-notice',
					id: nextA11yId('bp-wfi-field-error'),
					role: 'alert',
					'data-testid': TEST_ID.fieldError
				}
			});
			errorContainer.innerText = message;
			BX.Dom.append(errorContainer, parentContainer);
			this.#linkError(parentContainer, errorContainer.id);
		}

		/**
		 * Binds the control of the row to the message drawn for it: a screen reader reads the error with the
		 * name of the field, and the field reports that it is invalid.
		 */
		#linkError(content, errorId) {
			const control = this.#getRowControl(content);
			if (!control) {
				return;
			}
			describeControl(control, errorId);
			control.setAttribute('aria-invalid', 'true');
		}
		#renderNextTask(data, workflowId) {
			this.#isChanged = false;
			this.#renderTaskFields(data);
			if (data.additionalParams) {
				// What the form is about travels with the task it draws: the process it belongs to and its
				// name. Everything the form says of itself afterwards - the comments it marks as read, the
				// messages it publishes on the bus, the task it names in them - is about the task on screen.
				this.workflowId = workflowId;
				// The identifier is the one this panel already holds, and these two calls therefore do
				// nothing: a task of another process never reaches here at all, it closes the panel instead
				// (:884 above, `if (fastClose || nextWorkflowId !== this.workflowId)`). They stay because the
				// widgets are what would have to follow the card if that guard were ever lifted, and a silent
				// gap here would read as an oversight rather than as the rule it is.
				void this.#workflowChat?.switchWorkflow(workflowId);
				this.#markAsReadBridge?.switchWorkflow(workflowId);
				this.taskId = data.additionalParams.ID;
				// the server draws the name of a task decoded (`WorkflowUserDetailView::prepareTasks`), and the
				// answer of the action gives it as it lies in the base: decoded here, both renders of the form
				// name the task alike, and the name stays a text - it is written to a text node and encoded
				// wherever it travels on
				this.taskName = main_core.Text.decode(data.additionalParams.NAME);
				this.saveVariables = data.additionalParams.saveVariables;
				this.commentRequired = data.additionalParams.commentRequired;
				this.taskFields = data.additionalParams.FIELDS;
				this.fastClose = data.additionalParams.IS_LAST_TASK_FOR_USER && !this.#hasFileFields();
				const desc = renderNextTaskHeader(this.workflowContent, this.taskName, data.additionalParams.DESCRIPTION);
				if (desc) {
					BX.UI.Hint.init(desc);
				}
				const slider = BX.SidePanel.Instance.getSliderByWindow(window);
				if (slider) {
					const currentUrl = slider.getUrl();
					const newUrl = currentUrl.replace(/\/bizproc\/\d+\//, `/bizproc/${this.taskId}/`);
					slider.setUrl(newUrl);
					top.history.replaceState({}, '', newUrl);
				}
			}
			if (data.additionalParams && data.additionalParams.BUTTONS) {
				this.taskButtons = data.additionalParams.BUTTONS;
			}
			this.init();
			main_core.Dom.removeClass(this.workflowContent, 'fade-out');
			main_core.Dom.addClass(this.workflowContent, 'fade-in');
			main_core.Event.bindOnce(this.workflowContent, 'animationend', () => {
				main_core.Dom.removeClass(this.workflowContent, 'fade-in');
			});
		}
		#renderTaskFields(data) {
			// before the rows of the form are dropped: past the clean the widgets would sit on torn-off nodes
			this.#destroyFileControls();
			this.#dependentFields?.destroy();
			renderNextTaskFields(this.workflowContent, this.taskForm, data);
		}
		#showConfirmDialog() {
			this.#messageBox = ui_dialogs_messagebox.MessageBox.confirm(main_core.Loc.getMessage('BPWFI_SLIDER_CONFIRM_DESCRIPTION'), main_core.Loc.getMessage('BPWFI_SLIDER_CONFIRM_TITLE'), () => {
				this.#canClose = true;
				BX.SidePanel.Instance.getSliderByWindow(window)?.close();
			}, main_core.Loc.getMessage('BPWFI_SLIDER_CONFIRM_ACCEPT'), () => {
				this.#messageBox.close();
				this.#messageBox = null;
			}, main_core.Loc.getMessage('BPWFI_SLIDER_CONFIRM_CANCEL'));
		}
	}

	exports.WorkflowInfo = WorkflowInfo;

})(this.BX.Bizproc.Component = this.BX.Bizproc.Component || {}, BX, BX.Event, BX.Bizproc.Task, BX.Bizproc.A11y, BX.UI.Dialogs, BX.UI, BX.Bizproc);
//# sourceMappingURL=script.js.map
