/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_buttons, ui_draganddrop_draggable, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_input_vue, ui_system_typography_vue, ui_vue3_directives_hint, ui_vue3_mixins_locMixin, ui_datePicker, ui_system_checkbox, ui_system_checkbox_vue, ui_vue3_pinia, bizproc_task_dependentFields) {
	'use strict';

	const BUTTONS_PROPERTY = 'Buttons';
	const RESPONSE_FIELDS_PROPERTY = 'ResponseFields';
	const FIELDS_MODE_PROPERTY = 'FieldsMode';
	const FIELDS_MODE_NONE = 'none';
	const FIELDS_MODE_CUSTOM = 'custom';
	const DEADLINE_PROPERTY = 'Deadline';
	const OVERDUE_ACTION_PROPERTY = 'OverdueAction';
	const OVERDUE_RECIPIENTS_CONTROL = 'overdueRecipients';
	const REMINDERS_PROPERTY = 'Reminders';
	const CHAIN_RULES_PROPERTY = 'ChainRules';
	const FORM_ROW_TESTID_PREFIX = 'bizproc-task-node-row-';
	const DEADLINE_ENABLED_PROPERTY = 'DeadlineEnabled';
	const DEADLINE_ENABLED_VALUE = 'Y';
	const DEFAULT_SEQUENTIAL_PROPERTY = 'Sequential';
	const DEFAULT_SEQUENTIAL_ENABLED_VALUE = 'Y';
	const CHAIN_SOURCE_PROPERTY = 'ChainSource';
	const DEADLINE_MODE_DURATION = 'duration';
	const DEADLINE_MODE_DATE = 'date';
	const DEADLINE_MODE_PHRASES = Object.freeze({
		duration: 'BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_MODE_DURATION',
		date: 'BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_MODE_DATE'
	});
	const OVERDUE_ACTION_AUTO_REJECT = 'autoReject';
	const OVERDUE_ACTION_REASSIGN = 'reassign';
	const OVERDUE_ACTION_PHRASES = Object.freeze({
		autoReject: 'BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_AUTO_REJECT',
		reassign: 'BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_REASSIGN'
	});
	const DURATION_TYPE_SECONDS = Object.freeze({
		s: 1,
		m: 60,
		h: 3600,
		d: 86400
	});
	const DURATION_TYPE_PHRASES = Object.freeze({
		s: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_SECOND',
		m: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_MINUTE',
		h: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_HOUR',
		d: 'BIZPROC_TASK_NODE_ACTIVITY_DURATION_TYPE_DAY'
	});
	const REMINDER_SEQUENCE_PHRASES = Object.freeze({
		s: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_SECOND',
		m: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_MINUTE',
		h: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_HOUR',
		d: 'BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_DAY'
	});
	const DEFAULT_DURATION_TYPE = 'd';
	const DEFAULT_DURATION_VALUE = 1;
	const SORT_STEP = 10;
	const DEFAULT_BUTTONS_LIMIT = 3;
	const DEFAULT_RESPONSE_FIELDS_LIMIT = 20;
	const DEFAULT_REMINDERS_LIMIT = 10;
	const DEFAULT_RESPONSE_FIELD_OPTIONS_LIMIT = 50;
	const FALLBACK_BUTTON_STYLE = 'ui-btn-primary';
	const FALLBACK_RESPONSE_FIELD_TYPE = 'text';
	const RESPONSE_FIELD_TYPE_SELECT = 'select';
	const RESPONSE_FIELD_TYPE_PHRASES = Object.freeze({
		string: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_STRING',
		text: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_TEXT',
		int: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_INT',
		double: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_DOUBLE',
		bool: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_BOOL',
		date: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_DATE',
		datetime: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_DATETIME',
		user: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_USER',
		select: 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE_SELECT'
	});
	const BUTTON_STYLE_PHRASES = Object.freeze({
		'ui-btn-primary': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_PRIMARY',
		'ui-btn-primary-dark': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_PRIMARY_DARK',
		'ui-btn-secondary': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_SECONDARY',
		'ui-btn-success': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_SUCCESS',
		'ui-btn-success-light': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_SUCCESS_LIGHT',
		'ui-btn-danger': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_DANGER',
		'ui-btn-danger-dark': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_DANGER_DARK',
		'ui-btn-danger-light': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_DANGER_LIGHT',
		'ui-btn-light': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_LIGHT',
		'ui-btn-light-border': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_LIGHT_BORDER',
		'ui-btn-link': 'BIZPROC_TASK_NODE_ACTIVITY_STYLE_LINK'
	});
	const TASK_NAME_PROPERTY = 'TaskName';
	const TASK_DESCRIPTION_PROPERTY = 'TaskDescription';
	const EXECUTORS_PROPERTY = 'Users';
	const PREVIEW_PANEL_ID = 'preview-panel';
	const PREVIEW_PANEL_EVENT = 'BX.Bizproc:setuptemplateactivity:preview';
	const PREVIEW_CONSTANT_TYPES = Object.freeze({
		string: 'string',
		text: 'text',
		int: 'int',
		bool: 'bool',
		date: 'date',
		datetime: 'datetime',
		user: 'user',
		select: 'select'
	});

	function decodeStructure(value) {
		if (!main_core.Type.isString(value)) {
			return value;
		}
		if (value === '') {
			return null;
		}
		try {
			return JSON.parse(value);
		} catch {
			return null;
		}
	}
	function toItemList(value) {
		const items = decodeStructure(value);
		if (!main_core.Type.isArray(items)) {
			return [];
		}
		return items.filter(item => main_core.Type.isPlainObject(item));
	}
	function toStructure(value) {
		const structure = decodeStructure(value);
		return main_core.Type.isPlainObject(structure) ? structure : null;
	}
	function toStringValue(value) {
		return main_core.Type.isStringFilled(value) || main_core.Type.isNumber(value) ? String(value) : '';
	}
	function toNumberValue(value, fallback) {
		const parsed = Number.parseInt(String(value), 10);
		return Number.isNaN(parsed) ? fallback : parsed;
	}

	function createChainRules() {
		return {
			continueButtonId: '',
			emptyChainButtonId: ''
		};
	}
	function parseChainRules(value) {
		const raw = toStructure(value);
		if (raw === null) {
			return createChainRules();
		}
		return {
			continueButtonId: toStringValue(raw.ContinueButtonId),
			emptyChainButtonId: toStringValue(raw.EmptyChainButtonId)
		};
	}
	function serializeChainRules(rules) {
		if (rules.continueButtonId === '' && rules.emptyChainButtonId === '') {
			return '';
		}
		return JSON.stringify({
			ContinueButtonId: rules.continueButtonId,
			EmptyChainButtonId: rules.emptyChainButtonId
		});
	}
	function keepKnownButton(buttonId, buttons) {
		return buttonId === '' || buttons.some(button => button.id === buttonId) ? buttonId : '';
	}
	function pruneChainButtons(rules, buttons) {
		const continueButtonId = keepKnownButton(rules.continueButtonId, buttons);
		const emptyChainButtonId = keepKnownButton(rules.emptyChainButtonId, buttons);
		if (continueButtonId === rules.continueButtonId && emptyChainButtonId === rules.emptyChainButtonId) {
			return rules;
		}
		return {
			continueButtonId,
			emptyChainButtonId
		};
	}
	function isContinueButtonMissing(rules, buttons) {
		return !buttons.some(button => button.id === rules.continueButtonId);
	}
	function isEmptyChainButtonMissing(rules, buttons) {
		return !buttons.some(button => button.id === rules.emptyChainButtonId);
	}

	const FORM_STATE_KEY = 'bizprocTaskNodeFormState';
	function createFormState(buttons, fieldsMode, deadlineEnabled = false, sequential = false) {
		return ui_vue3.reactive({
			buttons,
			fieldsMode: fieldsMode === '' ? FIELDS_MODE_NONE : fieldsMode,
			deadlineEnabled,
			sequential
		});
	}

	function durationTypes() {
		return Object.keys(DURATION_TYPE_PHRASES);
	}
	function isAllowedDurationType(type) {
		return durationTypes().includes(type);
	}
	function createDuration() {
		return {
			value: DEFAULT_DURATION_VALUE,
			type: DEFAULT_DURATION_TYPE
		};
	}
	function createEmptyDuration() {
		return {
			value: 0,
			type: DEFAULT_DURATION_TYPE
		};
	}
	function durationSeconds(duration) {
		return duration.value * (DURATION_TYPE_SECONDS[duration.type] ?? 0);
	}
	function isFilledDuration(duration) {
		return durationSeconds(duration) > 0;
	}
	function patchDuration(duration, patch) {
		if (patch.type !== undefined && !isAllowedDurationType(patch.type)) {
			return duration;
		}
		return {
			...duration,
			...patch
		};
	}

	function isDateDeadline(deadline) {
		return deadline.mode === DEADLINE_MODE_DATE;
	}
	function createDeadline() {
		return {
			mode: DEADLINE_MODE_DURATION,
			duration: createEmptyDuration(),
			date: ''
		};
	}
	function setDeadlineMode(deadline, mode) {
		if (mode !== DEADLINE_MODE_DURATION && mode !== DEADLINE_MODE_DATE) {
			return deadline;
		}
		return {
			...deadline,
			mode
		};
	}
	function setDeadlineDuration(deadline, duration) {
		return {
			...deadline,
			duration
		};
	}
	function setDeadlineDate(deadline, date) {
		return {
			...deadline,
			date
		};
	}
	function isFilledDeadline(deadline) {
		return isDateDeadline(deadline) ? deadline.date.trim() !== '' : isFilledDuration(deadline.duration);
	}

	function isReassignAction(action) {
		return action.type === OVERDUE_ACTION_REASSIGN;
	}
	function isAutoRejectAction(action) {
		return action.type === OVERDUE_ACTION_AUTO_REJECT;
	}
	function createOverdueAction() {
		return {
			type: '',
			buttonId: '',
			newDeadline: null
		};
	}
	function setOverdueActionType(action, type) {
		if (type !== OVERDUE_ACTION_AUTO_REJECT && type !== OVERDUE_ACTION_REASSIGN) {
			return action;
		}
		return {
			...action,
			type
		};
	}
	function setOverdueButton(action, buttonId) {
		return {
			...action,
			buttonId
		};
	}
	function setOverdueNewDeadlineEnabled(action, enabled) {
		if (enabled === (action.newDeadline !== null)) {
			return action;
		}
		return {
			...action,
			newDeadline: enabled ? createDeadline() : null
		};
	}
	function setOverdueNewDeadline(action, newDeadline) {
		return action.newDeadline === null ? action : {
			...action,
			newDeadline
		};
	}
	function isOverdueExitMissing(action, buttons) {
		return isAutoRejectAction(action) && !buttons.some(button => button.id === action.buttonId);
	}
	function areOverdueRecipientsMissing(action, hasRecipients) {
		return isReassignAction(action) && !hasRecipients;
	}
	function pruneOverdueButton(action, buttons) {
		if (action.buttonId === '' || buttons.some(button => button.id === action.buttonId)) {
			return action;
		}
		return {
			...action,
			buttonId: ''
		};
	}

	const ID_LENGTH$1 = 9;
	const DEPENDENCY_ERROR_PHRASE = 'BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_INVALID';
	function isAllowedResponseFieldType(type, settings) {
		return settings.responseFieldTypes.includes(type);
	}
	function defaultResponseFieldType(settings) {
		if (isAllowedResponseFieldType(FALLBACK_RESPONSE_FIELD_TYPE, settings)) {
			return FALLBACK_RESPONSE_FIELD_TYPE;
		}
		return settings.responseFieldTypes[0] ?? FALLBACK_RESPONSE_FIELD_TYPE;
	}
	function createResponseFieldId(fields) {
		const usedIds = new Set(fields.map(field => field.id));
		let id = `fld${main_core.Text.getRandom(ID_LENGTH$1)}`;
		while (usedIds.has(id)) {
			id = `fld${main_core.Text.getRandom(ID_LENGTH$1)}`;
		}
		return id;
	}
	function createResponseField(fields, settings, title = '') {
		return {
			id: createResponseFieldId(fields),
			title,
			type: defaultResponseFieldType(settings),
			multiple: false,
			defaultValue: '',
			defaultValueList: null,
			description: '',
			requiredForButtons: [],
			options: [],
			dependency: null
		};
	}
	function canAddResponseField(fields, settings) {
		return fields.length < settings.responseFieldsLimit;
	}
	function addResponseField(fields, settings) {
		if (!canAddResponseField(fields, settings)) {
			return fields;
		}
		return [...fields, createResponseField(fields, settings)];
	}
	function withDefaultResponseField(fields, settings, title) {
		return fields.length > 0 ? fields : [createResponseField(fields, settings, title)];
	}
	function updateResponseField(fields, fieldId, patch, settings) {
		if (patch.type !== undefined && !isAllowedResponseFieldType(patch.type, settings)) {
			return fields;
		}
		return fields.map(field => {
			if (field.id !== fieldId) {
				return field;
			}
			const patched = {
				...field,
				...patch
			};
			const typed = isSelectResponseField(patched) ? patched : {
				...patched,
				options: [],
				dependency: null
			};
			return patch.defaultValue === undefined ? typed : {
				...typed,
				defaultValueList: null
			};
		});
	}
	function removeResponseField(fields, fieldId) {
		return fields.filter(field => field.id !== fieldId);
	}
	function moveResponseField(fields, fieldId, offset) {
		const index = fields.findIndex(field => field.id === fieldId);
		const targetIndex = index + offset;
		if (index === -1 || targetIndex < 0 || targetIndex >= fields.length) {
			return fields;
		}
		const reordered = [...fields];
		const [moved] = reordered.splice(index, 1);
		reordered.splice(targetIndex, 0, moved);
		return reordered;
	}
	function isRequiredForButton(field, buttonId) {
		return field.requiredForButtons.includes(buttonId);
	}
	function toggleResponseFieldRequirement(fields, fieldId, buttonId) {
		return fields.map(field => {
			if (field.id !== fieldId) {
				return field;
			}
			return {
				...field,
				requiredForButtons: isRequiredForButton(field, buttonId) ? field.requiredForButtons.filter(id => id !== buttonId) : [...field.requiredForButtons, buttonId]
			};
		});
	}
	function pruneRequiredForButtons(fields, buttons) {
		const buttonIds = new Set(buttons.map(button => button.id));
		return fields.map(field => field.requiredForButtons.every(buttonId => buttonIds.has(buttonId)) ? field : {
			...field,
			requiredForButtons: field.requiredForButtons.filter(id => buttonIds.has(id))
		});
	}
	function isSelectResponseField(field) {
		return field.type === RESPONSE_FIELD_TYPE_SELECT;
	}
	function isResponseFieldOptionTitleEmpty(option) {
		return option.title.trim() === '';
	}
	function hasEmptyResponseFieldOptionTitles(fields) {
		return fields.some(field => isSelectResponseField(field) && field.options.some(option => isResponseFieldOptionTitleEmpty(option)));
	}
	function changeResponseField(fields, fieldId, change) {
		return fields.map(field => field.id === fieldId ? change(field) : field);
	}
	function createOptionId(options) {
		const usedIds = new Set(options.map(option => option.id));
		let id = `opt${main_core.Text.getRandom(ID_LENGTH$1)}`;
		while (usedIds.has(id)) {
			id = `opt${main_core.Text.getRandom(ID_LENGTH$1)}`;
		}
		return id;
	}
	function canAddResponseFieldOption(field, settings) {
		return field.options.length < settings.responseFieldOptionsLimit;
	}
	function addResponseFieldOption(fields, fieldId, settings) {
		const field = fields.find(item => item.id === fieldId);
		if (!field || !canAddResponseFieldOption(field, settings)) {
			return fields;
		}
		return changeResponseField(fields, fieldId, item => ({
			...item,
			options: [...item.options, {
				id: createOptionId(item.options),
				title: ''
			}]
		}));
	}
	function updateResponseFieldOption(fields, fieldId, optionId, title) {
		return changeResponseField(fields, fieldId, field => ({
			...field,
			options: field.options.map(option => option.id === optionId ? {
				...option,
				title
			} : option)
		}));
	}
	function removeResponseFieldOption(fields, fieldId, optionId) {
		return changeResponseField(fields, fieldId, field => ({
			...field,
			options: field.options.filter(option => option.id !== optionId)
		}));
	}
	function parentCandidates(fields, field) {
		return fields.filter(candidate => candidate.id !== field.id && isSelectResponseField(candidate) && candidate.dependency === null);
	}
	function setResponseFieldParent(fields, fieldId, parentId) {
		return changeResponseField(fields, fieldId, field => ({
			...field,
			dependency: parentId === null ? null : {
				fieldId: parentId,
				map: {}
			}
		}));
	}
	function toggleDependencyOption(fields, fieldId, parentOptionId, optionId) {
		return changeResponseField(fields, fieldId, field => {
			const dependency = field.dependency;
			if (dependency === null) {
				return field;
			}
			const allowed = dependency.map[parentOptionId] ?? [];
			return {
				...field,
				dependency: {
					...dependency,
					map: {
						...dependency.map,
						[parentOptionId]: allowed.includes(optionId) ? allowed.filter(id => id !== optionId) : [...allowed, optionId]
					}
				}
			};
		});
	}
	function toDependencyRule(field) {
		if (field.dependency === null) {
			return null;
		}
		return {
			fieldId: field.id,
			parentFieldId: field.dependency.fieldId,
			map: field.dependency.map
		};
	}
	function pruneDependencies(fields) {
		const byId = new Map(fields.map(field => [field.id, field]));
		return fields.map(field => {
			const dependency = field.dependency;
			if (dependency === null) {
				return field;
			}
			const parent = byId.get(dependency.fieldId);
			if (parent === undefined || parent.id === field.id || !isSelectResponseField(parent)) {
				return field;
			}
			const parentOptionIds = new Set(parent.options.map(option => option.id));
			const ownOptionIds = new Set(field.options.map(option => option.id));
			const map = {};
			Object.keys(dependency.map).forEach(parentOptionId => {
				if (!parentOptionIds.has(parentOptionId)) {
					return;
				}
				map[parentOptionId] = dependency.map[parentOptionId].filter(id => ownOptionIds.has(id));
			});
			return {
				...field,
				dependency: {
					...dependency,
					map
				}
			};
		});
	}
	function dependencyError(field, fields) {
		const dependency = field.dependency;
		if (dependency === null) {
			return '';
		}
		const parent = fields.find(candidate => candidate.id === dependency.fieldId);
		if (parent === undefined || parent.id === field.id || !isSelectResponseField(parent) || parent.dependency !== null) {
			return DEPENDENCY_ERROR_PHRASE;
		}
		return '';
	}

	const ID_LENGTH = 9;
	function isAllowedButtonStyle(style, settings) {
		return settings.buttonStyles.includes(style);
	}
	function defaultButtonStyle(settings) {
		return settings.buttonStyles[0] ?? FALLBACK_BUTTON_STYLE;
	}
	function orderButtons(buttons) {
		return [...buttons].sort((first, second) => first.sort - second.sort);
	}
	function canAddButton(buttons, settings) {
		return buttons.length < settings.buttonsLimit && findFreeButtonSlot(buttons, settings) !== null;
	}
	function findFreeButtonSlot(buttons, settings) {
		const usedSlots = new Set(buttons.map(button => button.slot));
		for (let slot = 0; slot < settings.buttonsLimit; slot++) {
			if (!usedSlots.has(slot)) {
				return slot;
			}
		}
		return null;
	}
	function createButtonId(buttons) {
		const usedIds = new Set(buttons.map(button => button.id));
		let id = `btn${main_core.Text.getRandom(ID_LENGTH)}`;
		while (usedIds.has(id)) {
			id = `btn${main_core.Text.getRandom(ID_LENGTH)}`;
		}
		return id;
	}
	function addButton(buttons, settings) {
		const slot = findFreeButtonSlot(buttons, settings);
		if (slot === null || buttons.length >= settings.buttonsLimit) {
			return buttons;
		}
		const lastSort = buttons.reduce((maxSort, button) => Math.max(maxSort, button.sort), 0);
		return [...buttons, {
			id: createButtonId(buttons),
			slot,
			title: '',
			style: defaultButtonStyle(settings),
			sort: lastSort + SORT_STEP
		}];
	}
	function removeButton(buttons, buttonId) {
		return buttons.filter(button => button.id !== buttonId);
	}
	function setButtonTitle(buttons, buttonId, title) {
		return buttons.map(button => button.id === buttonId ? {
			...button,
			title
		} : button);
	}
	function setButtonStyle(buttons, buttonId, style, settings) {
		if (!isAllowedButtonStyle(style, settings)) {
			return buttons;
		}
		return buttons.map(button => button.id === buttonId ? {
			...button,
			style
		} : button);
	}
	function withSortOfOrder(ordered) {
		return ordered.map((button, position) => ({
			...button,
			sort: (position + 1) * SORT_STEP
		}));
	}
	function moveButton(buttons, buttonId, offset) {
		const ordered = orderButtons(buttons);
		const index = ordered.findIndex(button => button.id === buttonId);
		const targetIndex = index + offset;
		if (index === -1 || targetIndex < 0 || targetIndex >= ordered.length) {
			return buttons;
		}
		const [moved] = ordered.splice(index, 1);
		ordered.splice(targetIndex, 0, moved);
		return withSortOfOrder(ordered);
	}
	function reorderButtons(buttons, orderedIds) {
		const ordered = orderedIds.map(id => buttons.find(button => button.id === id)).filter(button => button !== undefined);
		if (ordered.length !== buttons.length || new Set(orderedIds).size !== orderedIds.length) {
			return buttons;
		}
		return withSortOfOrder(ordered);
	}

	function toButtonStyle(value, settings) {
		const style = toStringValue(value);
		return isAllowedButtonStyle(style, settings) ? style : defaultButtonStyle(settings);
	}
	function parseButtons(value, settings) {
		return toItemList(value).map(raw => ({
			id: toStringValue(raw.Id),
			slot: toNumberValue(raw.Slot, 0),
			title: toStringValue(raw.Title),
			style: toButtonStyle(raw.Style, settings),
			sort: toNumberValue(raw.Sort, 0)
		})).sort((first, second) => first.sort - second.sort);
	}
	function serializeButtons(buttons) {
		if (buttons.length === 0) {
			return '';
		}
		return JSON.stringify(buttons.map(button => ({
			Id: button.id,
			Slot: button.slot,
			Title: button.title,
			Style: button.style,
			Sort: button.sort
		})));
	}
	function toResponseFieldType(value, settings) {
		const type = toStringValue(value);
		return isAllowedResponseFieldType(type, settings) ? type : defaultResponseFieldType(settings);
	}
	function toOptions(value) {
		if (!main_core.Type.isArray(value)) {
			return [];
		}
		const options = [];
		value.forEach(raw => {
			if (!main_core.Type.isArray(raw) || raw.length !== 2) {
				return;
			}
			const id = toStringValue(raw[0]);
			const title = toStringValue(raw[1]);
			if (id !== '' && title !== '') {
				options.push({
					id,
					title
				});
			}
		});
		return options;
	}
	function toDependency(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const fieldId = toStringValue(value.FieldId);
		if (fieldId === '') {
			return null;
		}
		const rawMap = main_core.Type.isPlainObject(value.Map) ? value.Map : {};
		const map = {};
		Object.keys(rawMap).forEach(parentOptionId => {
			const optionIds = rawMap[parentOptionId];
			if (parentOptionId === '' || !main_core.Type.isArray(optionIds)) {
				return;
			}
			map[parentOptionId] = optionIds.map(id => toStringValue(id)).filter(id => id !== '');
		});
		return {
			fieldId,
			map
		};
	}
	function parseResponseFields(value, settings) {
		return toItemList(value).map(raw => {
			const defaultValueList = main_core.Type.isArray(raw.Default) ? raw.Default : null;
			return {
				id: toStringValue(raw.Id),
				title: toStringValue(raw.Title),
				type: toResponseFieldType(raw.Type, settings),
				multiple: raw.Multiple === true,
				defaultValue: defaultValueList === null ? toStringValue(raw.Default) : '',
				defaultValueList,
				description: toStringValue(raw.Description),
				requiredForButtons: main_core.Type.isArray(raw.RequiredForButtons) ? raw.RequiredForButtons.map(buttonId => toStringValue(buttonId)).filter(id => id !== '') : [],
				options: toOptions(raw.Options),
				dependency: toDependency(raw.DependsOn)
			};
		});
	}
	function serializeResponseFields(fields) {
		if (fields.length === 0) {
			return '';
		}
		return JSON.stringify(pruneDependencies(fields).map(field => ({
			Id: field.id,
			Title: field.title,
			Type: field.type,
			Multiple: field.multiple,
			Default: field.defaultValueList ?? field.defaultValue,
			Description: field.description,
			RequiredForButtons: field.requiredForButtons,
			Options: field.options.map(option => [option.id, option.title]),
			...(field.dependency === null ? {} : {
				DependsOn: {
					FieldId: field.dependency.fieldId,
					Map: field.dependency.map
				}
			})
		})));
	}
	function toDurationType(value) {
		const type = toStringValue(value);
		return isAllowedDurationType(type) ? type : DEFAULT_DURATION_TYPE;
	}
	function toDuration(value, unit) {
		return {
			value: toNumberValue(value, 0),
			type: toDurationType(unit)
		};
	}
	function parseDeadline(value) {
		const raw = toStructure(value);
		if (raw === null) {
			return createDeadline();
		}
		const date = toStringValue(raw.Date);
		return {
			mode: date === '' ? DEADLINE_MODE_DURATION : DEADLINE_MODE_DATE,
			duration: toDuration(raw.Duration, raw.DurationType),
			date
		};
	}
	function fromDeadline(deadline) {
		if (!isFilledDeadline(deadline)) {
			return null;
		}
		if (isDateDeadline(deadline)) {
			return {
				Date: deadline.date
			};
		}
		return {
			Duration: deadline.duration.value,
			DurationType: deadline.duration.type
		};
	}
	function serializeDeadline(deadline) {
		const raw = fromDeadline(deadline);
		return raw === null ? '' : JSON.stringify(raw);
	}
	function parseOverdueAction(value) {
		const raw = toStructure(value);
		if (raw === null) {
			return createOverdueAction();
		}
		const newDeadline = toStructure(raw.NewDeadline);
		return {
			...setOverdueActionType(createOverdueAction(), toStringValue(raw.Type)),
			buttonId: toStringValue(raw.ButtonId),
			newDeadline: newDeadline === null ? null : parseDeadline(newDeadline)
		};
	}
	function serializeOverdueAction(action) {
		if (isAutoRejectAction(action)) {
			return JSON.stringify({
				Type: action.type,
				ButtonId: action.buttonId
			});
		}
		if (!isReassignAction(action)) {
			return '';
		}
		const newDeadline = action.newDeadline === null ? null : fromDeadline(action.newDeadline);
		return JSON.stringify({
			Type: action.type,
			...(newDeadline === null ? {} : {
				NewDeadline: newDeadline
			})
		});
	}
	function parseReminders(value) {
		return toItemList(value).map(raw => toDuration(raw.Offset, raw.OffsetType));
	}
	function serializeReminders(reminders) {
		const filled = reminders.filter(reminder => isFilledDuration(reminder));
		if (filled.length === 0) {
			return '';
		}
		return JSON.stringify(filled.map(reminder => ({
			Offset: reminder.value,
			OffsetType: reminder.type
		})));
	}

	const MOVE_UP$1 = -1;
	const MOVE_DOWN$1 = 1;
	const HINT_MAX_WIDTH$2 = 320;
	const CARD_SELECTOR = '.bizproc-task-node-buttons__card';
	const DRAG_HANDLE_SELECTOR = '.bizproc-task-node-buttons__drag-handle';
	const DRAG_TRANSITION_DURATION = 150;
	const CARD_OVER_CLASS = '--over';
	const ButtonsEditor = {
		name: 'BizprocTaskNodeButtonsEditor',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			buttons: {
				type: Array,
				required: true
			},
			settings: {
				type: Object,
				required: true
			}
		},
		emits: ['update:buttons'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				MOVE_UP: MOVE_UP$1,
				MOVE_DOWN: MOVE_DOWN$1
			};
		},
		data() {
			return {
				touchedIds: []
			};
		},
		computed: {
			orderedButtons() {
				return orderButtons(this.buttons);
			},
			canAdd() {
				return canAddButton(this.buttons, this.settings);
			},
			styles() {
				return this.settings.buttonStyles;
			},
			addHintOptions() {
				return this.canAdd ? null : {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_ADD_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.buttonsLimit)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH$2,
						offsetTop: 4
					}
				};
			},
			dragHintOptions() {
				return {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_DRAG_HINT'),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH$2,
						offsetTop: 4
					}
				};
			}
		},
		mounted() {
			const container = this.$refs.list;
			if (!container) {
				return;
			}
			const dragList = new ui_draganddrop_draggable.Draggable({
				container,
				draggable: CARD_SELECTOR,
				dragElement: DRAG_HANDLE_SELECTOR,
				type: ui_draganddrop_draggable.Draggable.MOVE,
				dropzone: [],
				transitionDuration: DRAG_TRANSITION_DURATION
			});
			dragList.subscribe('enter', this.onDragEnter);
			dragList.subscribe('out', this.onDragOut);
			dragList.subscribe('end', this.onDragEnd);
			this.dragList = dragList;
			this.overCard = null;
		},
		beforeUnmount() {
			this.dragList?.destroy();
			this.dragList = null;
			this.overCard = null;
		},
		methods: {
			styleTitle(style) {
				const phraseCode = Object.hasOwn(BUTTON_STYLE_PHRASES, style) ? BUTTON_STYLE_PHRASES[style] : '';
				return phraseCode ? this.loc(phraseCode) : style;
			},
			isSelectedStyle(button, style) {
				return button.style === style;
			},
			hasTitleError(button) {
				return this.touchedIds.includes(button.id) && button.title.trim() === '';
			},
			titleError(button) {
				return this.hasTitleError(button) ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE_REQUIRED') : '';
			},
			onTitleInput(buttonId, title) {
				this.$emit('update:buttons', setButtonTitle(this.buttons, buttonId, title));
			},
			onTitleBlur(buttonId) {
				if (!this.touchedIds.includes(buttonId)) {
					this.touchedIds.push(buttonId);
				}
			},
			onStyleSelect(buttonId, style) {
				this.$emit('update:buttons', setButtonStyle(this.buttons, buttonId, style, this.settings));
			},
			onMove(buttonId, offset) {
				this.$emit('update:buttons', moveButton(this.buttons, buttonId, offset));
			},
			cardOrder() {
				const container = this.$refs.list;
				return container ? [...container.children].map(card => card.dataset.buttonId).filter(buttonId => Boolean(buttonId)) : [];
			},
			onDragEnter(event) {
				const card = event.getData()?.enter ?? null;
				if (card !== null) {
					main_core.Dom.addClass(card, CARD_OVER_CLASS);
					this.overCard = card;
				}
			},
			onDragOut(event) {
				const card = event.getData()?.out ?? null;
				if (card !== null) {
					main_core.Dom.removeClass(card, CARD_OVER_CLASS);
				}
				if (this.overCard === card) {
					this.overCard = null;
				}
			},
			onDragEnd() {
				if (this.overCard) {
					main_core.Dom.removeClass(this.overCard, CARD_OVER_CLASS);
					this.overCard = null;
				}
				this.$emit('update:buttons', reorderButtons(this.buttons, this.cardOrder()));
			},
			onAdd() {
				this.$emit('update:buttons', addButton(this.buttons, this.settings));
			},
			onRemove(buttonId) {
				this.touchedIds = this.touchedIds.filter(id => id !== buttonId);
				this.$emit('update:buttons', removeButton(this.buttons, buttonId));
			}
		},
		template: `
		<div class="bizproc-task-node-buttons" data-testid="bizproc-task-node-buttons">
			<BxText3Xs class="bizproc-task-node-buttons__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTONS_HINT') }}
			</BxText3Xs>

			<div ref="list" class="bizproc-task-node-buttons__list" data-testid="bizproc-task-node-button-list">
				<div
					v-for="(button, index) in orderedButtons"
					:key="button.id"
					class="bizproc-task-node-buttons__card"
					:data-button-id="button.id"
					:data-testid="'bizproc-task-node-button-card-' + button.slot"
				>
					<div class="bizproc-task-node-buttons__row">
						<div
							v-hint="dragHintOptions"
							class="bizproc-task-node-buttons__drag-handle"
							:data-testid="'bizproc-task-node-button-drag-' + button.slot"
							aria-hidden="true"
						>
							<BIcon :name="Outline.DRAG_M" :size="20"/>
						</div>
						<BInput
							class="bizproc-task-node-buttons__title bizproc-task-node-field"
							:modelValue="button.title"
							:size="InputSize.Sm"
							:design="InputDesign.Grey"
							stretched
							required
							:label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE')"
							:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE')"
							:placeholder="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE_PLACEHOLDER')"
							:error="titleError(button)"
							:data-testid="'bizproc-task-node-button-title-' + button.slot"
							@update:modelValue="onTitleInput(button.id, $event)"
							@blur="onTitleBlur(button.id)"
						/>
						<div class="bizproc-task-node-buttons__actions">
							<button
								type="button"
								class="bizproc-task-node-buttons__action"
								:class="{ '--disabled': index === 0 }"
								:aria-disabled="index === 0"
								:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_MOVE_UP')"
								:data-testid="'bizproc-task-node-button-move-up-' + button.slot"
								@click="onMove(button.id, MOVE_UP)"
							>
								<BIcon :name="Outline.CHEVRON_TOP_M" :size="18" aria-hidden="true"/>
							</button>
							<button
								type="button"
								class="bizproc-task-node-buttons__action"
								:class="{ '--disabled': index === orderedButtons.length - 1 }"
								:aria-disabled="index === orderedButtons.length - 1"
								:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_MOVE_DOWN')"
								:data-testid="'bizproc-task-node-button-move-down-' + button.slot"
								@click="onMove(button.id, MOVE_DOWN)"
							>
								<BIcon :name="Outline.CHEVRON_DOWN_M" :size="18" aria-hidden="true"/>
							</button>
							<button
								type="button"
								class="bizproc-task-node-buttons__action"
								:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_DELETE')"
								:data-testid="'bizproc-task-node-button-delete-' + button.slot"
								@click="onRemove(button.id)"
							>
								<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
							</button>
						</div>
					</div>

					<div
						class="bizproc-task-node-buttons__styles"
						role="radiogroup"
						:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_STYLE_LABEL')"
					>
						<button
							v-for="style in styles"
							:key="style"
							type="button"
							role="radio"
							class="bizproc-task-node-buttons__style ui-btn ui-btn-sm ui-btn-no-caps"
							:class="[style, { '--selected': isSelectedStyle(button, style) }]"
							:aria-checked="isSelectedStyle(button, style)"
							:data-testid="'bizproc-task-node-button-style-' + button.slot + '-' + style"
							@click="onStyleSelect(button.id, style)"
						>
							{{ styleTitle(style) }}
						</button>
					</div>
				</div>
			</div>

			<button
				v-hint="addHintOptions"
				type="button"
				class="bizproc-task-node-buttons__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-task-node-button-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_ADD') }}</span>
			</button>
		</div>
	`
	};

	const ChainEditor = {
		name: 'BizprocTaskNodeChainEditor',
		components: {
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			rules: {
				type: Object,
				required: true
			},
			buttons: {
				type: Array,
				required: true
			}
		},
		emits: ['update:rules'],
		computed: {
			orderedButtons() {
				return orderButtons(this.buttons);
			},
			isContinueMissing() {
				return isContinueButtonMissing(this.rules, this.buttons);
			},
			isEmptyChainMissing() {
				return isEmptyChainButtonMissing(this.rules, this.buttons);
			}
		},
		methods: {
			buttonTitle(button) {
				return button.title.trim() === '' ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_BUTTON_UNNAMED') : button.title;
			},
			onContinueChange(buttonId) {
				this.$emit('update:rules', {
					...this.rules,
					continueButtonId: buttonId
				});
			},
			onEmptyChainChange(buttonId) {
				this.$emit('update:rules', {
					...this.rules,
					emptyChainButtonId: buttonId
				});
			}
		},
		template: `
		<div class="bizproc-task-node-chain" data-testid="bizproc-task-node-chain">
			<div class="bizproc-task-node-chain__field">
				<BxText3Xs class="bizproc-task-node-chain__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE') }}
				</BxText3Xs>
				<select
					class="bizproc-task-node-control"
					:value="rules.continueButtonId"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE')"
					data-testid="bizproc-task-node-chain-continue"
					@change="onContinueChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_BUTTON_PLACEHOLDER') }}
					</option>
					<option v-for="button in orderedButtons" :key="button.id" :value="button.id">
						{{ buttonTitle(button) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isContinueMissing"
					class="bizproc-task-node-chain__hint --required"
					data-testid="bizproc-task-node-chain-continue-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE_REQUIRED') }}
				</BxText3Xs>
				<BxText3Xs class="bizproc-task-node-chain__hint">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE_HINT') }}
				</BxText3Xs>
			</div>

			<div class="bizproc-task-node-chain__field">
				<BxText3Xs class="bizproc-task-node-chain__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_EMPTY') }}
				</BxText3Xs>
				<select
					class="bizproc-task-node-control"
					:value="rules.emptyChainButtonId"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_EMPTY')"
					data-testid="bizproc-task-node-chain-empty"
					@change="onEmptyChainChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_BUTTON_PLACEHOLDER') }}
					</option>
					<option v-for="button in orderedButtons" :key="button.id" :value="button.id">
						{{ buttonTitle(button) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isEmptyChainMissing"
					class="bizproc-task-node-chain__hint --required"
					data-testid="bizproc-task-node-chain-empty-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_EMPTY_REQUIRED') }}
				</BxText3Xs>
			</div>
		</div>
	`
	};

	const DurationField = {
		name: 'BizprocTaskNodeDurationField',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			duration: {
				type: Object,
				required: true
			},
			label: {
				type: String,
				required: true
			},
			unitLabel: {
				type: String,
				required: true
			},
			testId: {
				type: String,
				required: true
			}
		},
		emits: ['update:duration'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		computed: {
			units() {
				return durationTypes();
			}
		},
		methods: {
			unitTitle(unit) {
				return this.loc(DURATION_TYPE_PHRASES[unit]);
			},
			onValueInput(value) {
				const parsed = Number.parseInt(value, 10) || 0;
				this.$emit('update:duration', patchDuration(this.duration, {
					value: Math.max(parsed, 0)
				}));
			},
			onUnitChange(unit) {
				this.$emit('update:duration', patchDuration(this.duration, {
					type: unit
				}));
			}
		},
		template: `
		<div class="bizproc-task-node-duration">
			<BInput
				class="bizproc-task-node-duration__value bizproc-task-node-field"
				:modelValue="duration.value > 0 ? String(duration.value) : ''"
				type="number"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				stretched
				:label="label"
				:ariaLabel="label"
				:data-testid="testId"
				@update:modelValue="onValueInput"
			/>
			<select
				class="bizproc-task-node-control"
				:value="duration.type"
				:aria-label="unitLabel"
				:data-testid="testId + '-unit'"
				@change="onUnitChange($event.target.value)"
			>
				<option v-for="unit in units" :key="unit" :value="unit">{{ unitTitle(unit) }}</option>
			</select>
		</div>
	`
	};

	const DateField = {
		name: 'BizprocTaskNodeDateField',
		props: {
			date: {
				type: String,
				required: true
			},
			ariaLabel: {
				type: String,
				required: true
			},
			placeholder: {
				type: String,
				required: true
			},
			testId: {
				type: String,
				required: true
			}
		},
		emits: ['update:date'],
		data() {
			return {
				isOpen: false
			};
		},
		watch: {
			date(value) {
				if (this.picker !== null && value !== this.$refs.input.value) {
					this.applyValue(value);
				}
			}
		},
		created() {
			this.picker = null;
		},
		mounted() {
			this.picker = new ui_datePicker.DatePicker({
				targetNode: this.$refs.input,
				selectionMode: 'single',
				enableTime: true,
				cutZeroTime: false,
				hideOnSelect: true,
				events: {
					onSelectChange: event => {
						const date = event.getTarget().getSelectedDate();
						this.$emit('update:date', main_core.Type.isDate(date) ? this.picker?.formatDate(date) ?? '' : '');
					},
					onShow: () => {
						this.isOpen = true;
					},
					onHide: () => {
						this.isOpen = false;
					}
				}
			});
			this.applyValue(this.date);
		},
		beforeUnmount() {
			this.picker?.destroy();
			this.picker = null;
		},
		methods: {
			applyValue(value) {
				this.$refs.input.value = value;
				const date = this.picker?.createDate(value) ?? null;
				const selected = this.picker?.getSelectedDate() ?? null;
				if (main_core.Type.isDate(date)) {
					this.picker?.selectDate(date);
					this.$refs.input.value = value;
				} else if (selected !== null) {
					this.picker?.deselectDate(selected);
				}
			},
			onInput(value) {
				this.$emit('update:date', value);
			},
			openPicker() {
				this.picker?.show();
			}
		},
		template: `
		<input
			ref="input"
			type="text"
			class="bizproc-task-node-control"
			autocomplete="off"
			aria-haspopup="dialog"
			:aria-label="ariaLabel"
			:placeholder="placeholder"
			:data-testid="testId"
			@click="openPicker"
			@input="onInput($event.target.value)"
		>
	`
	};

	const DeadlineField = {
		name: 'BizprocTaskNodeDeadlineField',
		components: {
			DateField,
			DurationField,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			deadline: {
				type: Object,
				required: true
			},
			required: {
				type: Boolean,
				default: false
			},
			testId: {
				type: String,
				required: true
			}
		},
		emits: ['update:deadline'],
		computed: {
			modes() {
				return Object.keys(DEADLINE_MODE_PHRASES);
			},
			isDate() {
				return isDateDeadline(this.deadline);
			},
			isMissing() {
				return this.required && !isFilledDeadline(this.deadline);
			}
		},
		methods: {
			modeTitle(mode) {
				return this.loc(DEADLINE_MODE_PHRASES[mode]);
			},
			isSelectedMode(mode) {
				return this.deadline.mode === mode;
			},
			onModeSelect(mode) {
				this.$emit('update:deadline', setDeadlineMode(this.deadline, mode));
			},
			onDurationUpdate(duration) {
				this.$emit('update:deadline', setDeadlineDuration(this.deadline, duration));
			},
			onDateUpdate(date) {
				this.$emit('update:deadline', setDeadlineDate(this.deadline, date));
			}
		},
		template: `
		<div class="bizproc-task-node-deadline__field">
			<div
				class="bizproc-task-node-deadline__modes"
				role="radiogroup"
				:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_MODE_LABEL')"
			>
				<button
					v-for="mode in modes"
					:key="mode"
					type="button"
					role="radio"
					class="bizproc-task-node-deadline__mode"
					:class="{ '--selected': isSelectedMode(mode) }"
					:aria-checked="isSelectedMode(mode)"
					:data-testid="testId + '-mode-' + mode"
					@click="onModeSelect(mode)"
				>
					{{ modeTitle(mode) }}
				</button>
			</div>

			<DurationField
				v-if="!isDate"
				:duration="deadline.duration"
				:label="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DURATION')"
				:unitLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DURATION_TYPE')"
				:testId="testId + '-duration'"
				@update:duration="onDurationUpdate"
			/>
			<div v-else class="bizproc-task-node-deadline__row">
				<BxText3Xs class="bizproc-task-node-deadline__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DATE') }}
				</BxText3Xs>
				<DateField
					:date="deadline.date"
					:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DATE')"
					:placeholder="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DATE_PLACEHOLDER')"
					:testId="testId + '-date'"
					@update:date="onDateUpdate"
				/>
			</div>

			<BxText3Xs
				v-if="isMissing"
				class="bizproc-task-node-deadline__hint --required"
				:data-testid="testId + '-missing'"
			>
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_REQUIRED') }}
			</BxText3Xs>
		</div>
	`
	};

	const DeadlineEditor = {
		name: 'BizprocTaskNodeDeadlineEditor',
		components: {
			DeadlineField,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			deadline: {
				type: Object,
				required: true
			}
		},
		emits: ['update:deadline'],
		template: `
		<div class="bizproc-task-node-deadline" data-testid="bizproc-task-node-deadline">
			<BxText3Xs class="bizproc-task-node-deadline__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_HINT') }}
			</BxText3Xs>
			<DeadlineField
				:deadline="deadline"
				required
				testId="bizproc-task-node-deadline"
				@update:deadline="$emit('update:deadline', $event)"
			/>
		</div>
	`
	};

	function findFormControl(container, name) {
		const form = container?.closest('form') ?? null;
		return form === null ? null : form.querySelector(`select[name="${name}"]`);
	}
	function readFormFieldValue(container, name) {
		const control = container?.closest('form')?.querySelector(`[name="${name}"]`);
		return control?.value ?? '';
	}
	const FORM_CONTROLS_KEY = 'bizprocTaskNodeFormControls';
	function resolveFormControls(controlIds) {
		const controls = {};
		Object.entries(controlIds).forEach(([name, elementId]) => {
			const control = document.getElementById(elementId);
			if (control !== null) {
				controls[name] = control;
			}
		});
		return controls;
	}

	const CONTROL_EVENTS = ['input', 'change'];
	const RecipientsField = {
		name: 'BizprocTaskNodeRecipientsField',
		emits: ['update:recipients'],
		setup() {
			const controls = ui_vue3.inject(FORM_CONTROLS_KEY, {});
			return {
				control: controls[OVERDUE_RECIPIENTS_CONTROL] ?? null
			};
		},
		created() {
			this.field = null;
		},
		mounted() {
			if (this.control === null) {
				return;
			}
			main_core.Dom.append(this.control, this.$refs.container);
			main_core.Dom.style(this.control, 'display', null);
			const field = this.control.querySelector('textarea');
			if (field !== null) {
				CONTROL_EVENTS.forEach(eventName => {
					main_core.Event.bind(field, eventName, this.onControlChange);
				});
			}
			this.field = field;
			this.onControlChange();
		},
		beforeUnmount() {
			const field = this.field;
			if (field !== null) {
				CONTROL_EVENTS.forEach(eventName => {
					main_core.Event.unbind(field, eventName, this.onControlChange);
				});
				this.field = null;
			}
			main_core.Dom.remove(this.control);
		},
		methods: {
			onControlChange() {
				this.$emit('update:recipients', this.field?.value ?? '');
			}
		},
		template: `
		<div ref="container" data-testid="bizproc-task-node-overdue-recipients"></div>
	`
	};

	const NEW_DEADLINE_ID = 'bizproc-task-node-overdue-new-deadline-checkbox';
	const OverdueActionEditor = {
		name: 'BizprocTaskNodeOverdueActionEditor',
		components: {
			Checkbox: ui_system_checkbox_vue.Checkbox,
			DeadlineField,
			RecipientsField,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			action: {
				type: Object,
				required: true
			},
			buttons: {
				type: Array,
				required: true
			}
		},
		emits: ['update:action'],
		setup() {
			return {
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				NEW_DEADLINE_ID
			};
		},
		data() {
			return {
				recipients: ''
			};
		},
		computed: {
			actionTypes() {
				return Object.keys(OVERDUE_ACTION_PHRASES);
			},
			orderedButtons() {
				return orderButtons(this.buttons);
			},
			isReassign() {
				return isReassignAction(this.action);
			},
			hasNewDeadline() {
				return this.action.newDeadline !== null;
			},
			isTypeMissing() {
				return this.action.type === '';
			},
			isExitMissing() {
				return isOverdueExitMissing(this.action, this.buttons);
			},
			areRecipientsMissing() {
				return areOverdueRecipientsMissing(this.action, this.recipients.trim() !== '');
			}
		},
		methods: {
			actionTitle(type) {
				return this.loc(OVERDUE_ACTION_PHRASES[type]);
			},
			buttonTitle(button) {
				return button.title.trim() === '' ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT_UNNAMED') : button.title;
			},
			onTypeChange(type) {
				this.$emit('update:action', setOverdueActionType(this.action, type));
			},
			onExitChange(buttonId) {
				this.$emit('update:action', setOverdueButton(this.action, buttonId));
			},
			onRecipientsUpdate(recipients) {
				this.recipients = recipients;
			},
			onNewDeadlineToggle(enabled) {
				this.$emit('update:action', setOverdueNewDeadlineEnabled(this.action, enabled));
			},
			onNewDeadlineUpdate(newDeadline) {
				this.$emit('update:action', setOverdueNewDeadline(this.action, newDeadline));
			}
		},
		template: `
		<div class="bizproc-task-node-deadline" data-testid="bizproc-task-node-overdue">
			<div class="bizproc-task-node-deadline__field">
				<select
					class="bizproc-task-node-control"
					:value="action.type"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_LABEL')"
					data-testid="bizproc-task-node-overdue-type"
					@change="onTypeChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_PLACEHOLDER') }}
					</option>
					<option v-for="type in actionTypes" :key="type" :value="type">
						{{ actionTitle(type) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isTypeMissing"
					class="bizproc-task-node-deadline__hint --required"
					data-testid="bizproc-task-node-overdue-type-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_REQUIRED') }}
				</BxText3Xs>
			</div>

			<div v-if="isReassign" class="bizproc-task-node-deadline__field">
				<BxText3Xs class="bizproc-task-node-deadline__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_RECIPIENTS') }}
				</BxText3Xs>
				<RecipientsField @update:recipients="onRecipientsUpdate"/>
				<BxText3Xs
					v-if="areRecipientsMissing"
					class="bizproc-task-node-deadline__hint --required"
					data-testid="bizproc-task-node-overdue-recipients-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_RECIPIENTS_REQUIRED') }}
				</BxText3Xs>

				<div
					class="bizproc-task-node-deadline__checkbox"
					data-testid="bizproc-task-node-overdue-new-deadline-toggle"
				>
					<Checkbox
						:id="NEW_DEADLINE_ID"
						:size="CheckboxSize.Sm"
						:modelValue="hasNewDeadline"
						@update:modelValue="onNewDeadlineToggle"
					/>
					<BxText3Xs
						tag="label"
						class="bizproc-task-node-deadline__checkbox-label"
						:for="NEW_DEADLINE_ID"
					>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_NEW_DEADLINE') }}
					</BxText3Xs>
				</div>
				<DeadlineField
					v-if="hasNewDeadline"
					:deadline="action.newDeadline"
					testId="bizproc-task-node-overdue-new-deadline"
					@update:deadline="onNewDeadlineUpdate"
				/>
			</div>

			<div v-else-if="!isTypeMissing" class="bizproc-task-node-deadline__field">
				<BxText3Xs class="bizproc-task-node-deadline__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT') }}
				</BxText3Xs>
				<select
					class="bizproc-task-node-control"
					:value="action.buttonId"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT')"
					data-testid="bizproc-task-node-overdue-exit"
					@change="onExitChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT_PLACEHOLDER') }}
					</option>
					<option v-for="button in orderedButtons" :key="button.id" :value="button.id">
						{{ buttonTitle(button) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isExitMissing"
					class="bizproc-task-node-deadline__hint --required"
					data-testid="bizproc-task-node-overdue-exit-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT_REQUIRED') }}
				</BxText3Xs>
			</div>
		</div>
	`
	};

	const MOVE_UP = -1;
	const MOVE_DOWN = 1;
	const HINT_MAX_WIDTH$1 = 320;
	const DEPENDENCY_OPTIONS_PREVIEW_LIMIT = 10;
	const NODE_SETTINGS_SAVING_EVENT = 'Bizproc.NodeSettings:nodeSettingsSaving';
	const FieldsEditor = {
		name: 'BizprocTaskNodeFieldsEditor',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			fields: {
				type: Array,
				required: true
			},
			buttons: {
				type: Array,
				required: true
			},
			settings: {
				type: Object,
				required: true
			}
		},
		emits: ['update:fields'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				MOVE_UP,
				MOVE_DOWN
			};
		},
		data() {
			return {
				touchedIds: [],
				validatedOptionIds: new Set(),
				validationAnnouncement: '',
				expandedDependencyRows: {}
			};
		},
		computed: {
			orderedButtons() {
				return orderButtons(this.buttons);
			},
			fieldTypes() {
				return this.settings.responseFieldTypes;
			},
			canAdd() {
				return canAddResponseField(this.fields, this.settings);
			},
			addHintOptions() {
				return this.canAdd ? null : {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_ADD_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.responseFieldsLimit)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH$1,
						offsetTop: 4
					}
				};
			}
		},
		mounted() {
			main_core_events.EventEmitter.subscribe(NODE_SETTINGS_SAVING_EVENT, this.onNodeSettingsSaving);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(NODE_SETTINGS_SAVING_EVENT, this.onNodeSettingsSaving);
		},
		methods: {
			onNodeSettingsSaving(event) {
				const form = this.$el.closest('form');
				if (!form?.isConnected) {
					return;
				}
				const activityId = form.querySelector('[name="activity_id"]')?.value ?? '';
				const data = event.getData();
				const formData = main_core.Type.isPlainObject(data) ? data.formData : null;
				if (activityId.trim() === '' || !main_core.Type.isPlainObject(formData) || !main_core.Type.isStringFilled(formData.activity_id) || formData.activity_id !== activityId) {
					return;
				}
				this.validatedOptionIds = new Set(this.fields.flatMap(field => isSelectResponseField(field) ? field.options.map(option => `${field.id}:${option.id}`) : []));
				if (hasEmptyResponseFieldOptionTitles(this.fields)) {
					this.validationAnnouncement = '';
					ui_vue3.nextTick(() => {
						this.validationAnnouncement = this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE_REQUIRED');
					});
					throw new Error('Empty response field option title.');
				}
				this.validationAnnouncement = '';
			},
			typeTitle(type) {
				const phraseCode = Object.hasOwn(RESPONSE_FIELD_TYPE_PHRASES, type) ? RESPONSE_FIELD_TYPE_PHRASES[type] : '';
				return phraseCode ? this.loc(phraseCode) : type;
			},
			hasTitleError(field) {
				return this.touchedIds.includes(field.id) && field.title.trim() === '';
			},
			titleError(field) {
				return this.hasTitleError(field) ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_TITLE_REQUIRED') : '';
			},
			hasListDefault(field) {
				return field.defaultValueList !== null;
			},
			isRequired(field, buttonId) {
				return isRequiredForButton(field, buttonId);
			},
			requirementLabel(button) {
				if (button.title.trim() === '') {
					return this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_REQUIRED_FOR_UNNAMED');
				}
				return this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_REQUIRED_FOR', {
					'#BUTTON#': button.title
				});
			},
			typeId(field) {
				return `bizproc-task-node-field-type-${field.id}`;
			},
			multipleId(field) {
				return `bizproc-task-node-field-multiple-${field.id}`;
			},
			requirementId(field, buttonId) {
				return `bizproc-task-node-field-${field.id}-${buttonId}`;
			},
			isSelectField(field) {
				return isSelectResponseField(field);
			},
			canAddOption(field) {
				return canAddResponseFieldOption(field, this.settings);
			},
			optionAddHint(field) {
				return canAddResponseFieldOption(field, this.settings) ? null : {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTIONS_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.responseFieldOptionsLimit)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH$1,
						offsetTop: 4
					}
				};
			},
			optionsError(field) {
				return isSelectResponseField(field) && field.options.length === 0 ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTIONS_REQUIRED') : '';
			},
			optionError(field, option) {
				return this.validatedOptionIds.has(`${field.id}:${option.id}`) && isResponseFieldOptionTitleEmpty(option) ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE_REQUIRED') : '';
			},
			optionAriaLabel(field, option) {
				const label = this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE');
				const error = this.optionError(field, option);
				return error === '' ? label : `${label}. ${error}`;
			},
			optionLabel(option) {
				return option.title.trim() === '' ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE_REQUIRED') : option.title;
			},
			fieldLabel(field) {
				return field.title.trim() === '' ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELD_UNNAMED') : field.title;
			},
			hasDependency(field) {
				return field.dependency !== null;
			},
			parents(field) {
				return parentCandidates(this.fields, field);
			},
			hasParentCandidates(field) {
				return parentCandidates(this.fields, field).length > 0;
			},
			parentOptions(field) {
				const dependency = field.dependency;
				if (dependency === null) {
					return [];
				}
				const parent = this.fields.find(candidate => candidate.id === dependency.fieldId);
				return parent ? parent.options : [];
			},
			isLinked(field, parentOptionId, optionId) {
				return (field.dependency?.map[parentOptionId] ?? []).includes(optionId);
			},
			dependencyOptions(field, parentOptionId) {
				const options = field.options;
				return this.isDependencyRowExpanded(field.id, parentOptionId) ? options : options.slice(0, DEPENDENCY_OPTIONS_PREVIEW_LIMIT);
			},
			hasHiddenDependencyOptions(field, parentOptionId) {
				return field.options.length > DEPENDENCY_OPTIONS_PREVIEW_LIMIT && !this.isDependencyRowExpanded(field.id, parentOptionId);
			},
			isDependencyRowExpanded(fieldId, parentOptionId) {
				return this.expandedDependencyRows[`${fieldId}:${parentOptionId}`] === true;
			},
			toggleDependencyRow(fieldId, parentOptionId) {
				const key = `${fieldId}:${parentOptionId}`;
				this.expandedDependencyRows[key] = !this.isDependencyRowExpanded(fieldId, parentOptionId);
			},
			dependencyErrorText(field) {
				const phraseCode = dependencyError(field, this.fields);
				return phraseCode === '' ? '' : this.loc(phraseCode);
			},
			onAddOption(fieldId) {
				this.validationAnnouncement = '';
				this.$emit('update:fields', addResponseFieldOption(this.fields, fieldId, this.settings));
			},
			onOptionTitle(fieldId, optionId, title) {
				this.validationAnnouncement = '';
				this.$emit('update:fields', updateResponseFieldOption(this.fields, fieldId, optionId, title));
			},
			onRemoveOption(fieldId, optionId) {
				this.validationAnnouncement = '';
				const key = `${fieldId}:${optionId}`;
				this.validatedOptionIds.delete(key);
				this.$emit('update:fields', removeResponseFieldOption(this.fields, fieldId, optionId));
			},
			onToggleDependency(fieldId, enabled) {
				const field = this.fields.find(candidate => candidate.id === fieldId);
				if (!field) {
					return;
				}
				const parentId = enabled ? parentCandidates(this.fields, field)[0]?.id ?? null : null;
				this.$emit('update:fields', setResponseFieldParent(this.fields, fieldId, parentId));
			},
			onParent(fieldId, parentId) {
				this.$emit('update:fields', setResponseFieldParent(this.fields, fieldId, parentId === '' ? null : parentId));
			},
			onToggleDependencyOption(fieldId, parentOptionId, optionId) {
				this.$emit('update:fields', toggleDependencyOption(this.fields, fieldId, parentOptionId, optionId));
			},
			optionId(field, optionId) {
				return `bizproc-task-node-field-option-${field.id}-${optionId}`;
			},
			defaultId(field) {
				return `bizproc-task-node-field-default-${field.id}`;
			},
			dependsOnId(field) {
				return `bizproc-task-node-field-depends-on-${field.id}`;
			},
			parentSelectId(field) {
				return `bizproc-task-node-field-parent-${field.id}`;
			},
			dependencyId(field, parentOptionId, optionId) {
				return `bizproc-task-node-field-dependency-${field.id}-${parentOptionId}-${optionId}`;
			},
			onPatch(fieldId, patch) {
				this.$emit('update:fields', updateResponseField(this.fields, fieldId, patch, this.settings));
			},
			onTitleBlur(fieldId) {
				if (!this.touchedIds.includes(fieldId)) {
					this.touchedIds.push(fieldId);
				}
			},
			onToggleRequirement(fieldId, buttonId) {
				this.$emit('update:fields', toggleResponseFieldRequirement(this.fields, fieldId, buttonId));
			},
			onMove(fieldId, offset) {
				this.$emit('update:fields', moveResponseField(this.fields, fieldId, offset));
			},
			onAdd() {
				this.validationAnnouncement = '';
				this.$emit('update:fields', addResponseField(this.fields, this.settings));
			},
			onRemove(fieldId) {
				this.validationAnnouncement = '';
				this.touchedIds = this.touchedIds.filter(id => id !== fieldId);
				for (const id of this.validatedOptionIds) {
					if (id.startsWith(`${fieldId}:`)) {
						this.validatedOptionIds.delete(id);
					}
				}
				this.$emit('update:fields', removeResponseField(this.fields, fieldId));
			}
		},
		template: `
		<div class="bizproc-task-node-fields" data-testid="bizproc-task-node-fields">
			<span class="bizproc-task-node-fields__sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="bizproc-task-node-fields-validation-status">{{ validationAnnouncement }}</span>
			<BxText3Xs class="bizproc-task-node-fields__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELDS_HINT') }}
			</BxText3Xs>

			<div
				v-for="(field, index) in fields"
				:key="field.id"
				class="bizproc-task-node-fields__card"
				:data-testid="'bizproc-task-node-field-card-' + field.id"
			>
				<div class="bizproc-task-node-fields__row">
					<BInput
						class="bizproc-task-node-fields__title bizproc-task-node-field"
						:modelValue="field.title"
						:size="InputSize.Sm"
						:design="InputDesign.Grey"
						stretched
						required
						:label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_TITLE')"
						:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_TITLE')"
						:placeholder="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_TITLE_PLACEHOLDER')"
						:error="titleError(field)"
						:data-testid="'bizproc-task-node-field-title-' + field.id"
						@update:modelValue="onPatch(field.id, { title: $event })"
						@blur="onTitleBlur(field.id)"
					/>
					<div class="bizproc-task-node-fields__actions">
						<button
							type="button"
							class="bizproc-task-node-fields__action"
							:class="{ '--disabled': index === 0 }"
							:aria-disabled="index === 0"
							:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_MOVE_UP')"
							:data-testid="'bizproc-task-node-field-move-up-' + field.id"
							@click="onMove(field.id, MOVE_UP)"
						>
							<BIcon :name="Outline.CHEVRON_TOP_M" :size="18" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-task-node-fields__action"
							:class="{ '--disabled': index === fields.length - 1 }"
							:aria-disabled="index === fields.length - 1"
							:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_MOVE_DOWN')"
							:data-testid="'bizproc-task-node-field-move-down-' + field.id"
							@click="onMove(field.id, MOVE_DOWN)"
						>
							<BIcon :name="Outline.CHEVRON_DOWN_M" :size="18" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-task-node-fields__action"
							:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DELETE')"
							:data-testid="'bizproc-task-node-field-delete-' + field.id"
							@click="onRemove(field.id)"
						>
							<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
						</button>
					</div>
				</div>

				<div class="bizproc-task-node-fields__row">
					<div class="bizproc-task-node-fields__type">
						<label class="bizproc-task-node-fields__label" :for="typeId(field)">
							<BxText3Xs tag="span">{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_TYPE') }}</BxText3Xs>
						</label>
						<select
							:id="typeId(field)"
							class="bizproc-task-node-control"
							:value="field.type"
							:data-testid="'bizproc-task-node-field-type-' + field.id"
							@change="onPatch(field.id, { type: $event.target.value })"
						>
							<option v-for="type in fieldTypes" :key="type" :value="type">
								{{ typeTitle(type) }}
							</option>
						</select>
					</div>
					<div
						class="bizproc-task-node-fields__checkbox"
						:data-testid="'bizproc-task-node-field-multiple-' + field.id"
					>
						<Checkbox
							:id="multipleId(field)"
							:size="CheckboxSize.Sm"
							:modelValue="field.multiple"
							@update:modelValue="onPatch(field.id, { multiple: $event })"
						/>
						<BxText3Xs
							tag="label"
							class="bizproc-task-node-fields__checkbox-label"
							:for="multipleId(field)"
						>
							{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_MULTIPLE') }}
						</BxText3Xs>
					</div>
				</div>

				<div
					v-if="isSelectField(field)"
					class="bizproc-task-node-fields__options"
					role="group"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTIONS')"
					:data-testid="'bizproc-task-node-field-options-' + field.id"
				>
					<BxText3Xs class="bizproc-task-node-fields__label">
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTIONS') }}
					</BxText3Xs>
					<div
						v-for="option in field.options"
						:key="option.id"
						class="bizproc-task-node-fields__row bizproc-task-node-fields__option-row"
					>
						<BInput
							class="bizproc-task-node-fields__title bizproc-task-node-field bizproc-task-node-fields__option"
							:modelValue="option.title"
							:size="InputSize.Sm"
							:design="InputDesign.Grey"
							stretched
							required
							:ariaLabel="optionAriaLabel(field, option)"
							:placeholder="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE')"
							:error="optionError(field, option)"
							:data-testid="'bizproc-task-node-field-option-' + field.id + '-' + option.id"
							@update:modelValue="onOptionTitle(field.id, option.id, $event)"
						/>
						<button
							type="button"
							class="bizproc-task-node-fields__action"
							:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_DELETE')"
							:data-testid="'bizproc-task-node-field-option-delete-' + field.id + '-' + option.id"
							@click="onRemoveOption(field.id, option.id)"
						>
							<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
						</button>
					</div>
					<BxText3Xs
						v-if="optionsError(field) !== ''"
						class="bizproc-task-node-fields__error"
						:data-testid="'bizproc-task-node-field-options-error-' + field.id"
					>
						{{ optionsError(field) }}
					</BxText3Xs>
					<button
						v-hint="optionAddHint(field)"
						type="button"
						class="bizproc-task-node-fields__add"
						:class="{ '--disabled': !canAddOption(field) }"
						:aria-disabled="!canAddOption(field)"
						:data-testid="'bizproc-task-node-field-option-add-' + field.id"
						@click="onAddOption(field.id)"
					>
						<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
						<span>{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_ADD') }}</span>
					</button>
				</div>

				<!-- A list answers by one of its options, so its default is chosen and not typed. -->
				<div v-if="isSelectField(field)" class="bizproc-task-node-fields__type">
					<label class="bizproc-task-node-fields__label" :for="defaultId(field)">
						<BxText3Xs tag="span">{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEFAULT') }}</BxText3Xs>
					</label>
					<select
						:id="defaultId(field)"
						class="bizproc-task-node-control"
						:value="field.defaultValue"
						:data-testid="'bizproc-task-node-field-default-' + field.id"
						@change="onPatch(field.id, { defaultValue: $event.target.value })"
					>
						<option value=""></option>
						<option v-for="option in field.options" :key="option.id" :value="option.id">
							{{ optionLabel(option) }}
						</option>
					</select>
				</div>
				<BInput
					v-else
					class="bizproc-task-node-field"
					:modelValue="field.defaultValue"
					:size="InputSize.Sm"
					:design="InputDesign.Grey"
					stretched
					:label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEFAULT')"
					:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEFAULT')"
					:data-testid="'bizproc-task-node-field-default-' + field.id"
					@update:modelValue="onPatch(field.id, { defaultValue: $event })"
				/>
				<BxText3Xs
					v-if="hasListDefault(field)"
					class="bizproc-task-node-fields__hint"
					:data-testid="'bizproc-task-node-field-default-list-' + field.id"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEFAULT_LIST') }}
				</BxText3Xs>
				<BInput
					class="bizproc-task-node-field"
					:modelValue="field.description"
					:size="InputSize.Sm"
					:design="InputDesign.Grey"
					stretched
					:label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DESCRIPTION')"
					:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DESCRIPTION')"
					:data-testid="'bizproc-task-node-field-description-' + field.id"
					@update:modelValue="onPatch(field.id, { description: $event })"
				/>

				<div
					v-if="isSelectField(field)"
					class="bizproc-task-node-fields__dependency"
					:data-testid="'bizproc-task-node-field-dependency-' + field.id"
				>
					<div class="bizproc-task-node-fields__checkbox">
						<Checkbox
							:id="dependsOnId(field)"
							:size="CheckboxSize.Sm"
							:modelValue="hasDependency(field)"
							:disabled="!hasParentCandidates(field) && !hasDependency(field)"
							@update:modelValue="onToggleDependency(field.id, $event)"
						/>
						<BxText3Xs
							tag="label"
							class="bizproc-task-node-fields__checkbox-label"
							:for="dependsOnId(field)"
							:data-testid="'bizproc-task-node-field-dependency-toggle-' + field.id"
						>
							{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON') }}
						</BxText3Xs>
					</div>
					<BxText3Xs
						v-if="!hasParentCandidates(field)"
						class="bizproc-task-node-fields__hint"
						:data-testid="'bizproc-task-node-field-dependency-empty-' + field.id"
					>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_NO_PARENTS') }}
					</BxText3Xs>

					<template v-if="hasDependency(field)">
						<div class="bizproc-task-node-fields__type">
							<label class="bizproc-task-node-fields__label" :for="parentSelectId(field)">
								<BxText3Xs tag="span">
									{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_PARENT') }}
								</BxText3Xs>
							</label>
							<select
								:id="parentSelectId(field)"
								class="bizproc-task-node-control"
								:value="field.dependency.fieldId"
								:data-testid="'bizproc-task-node-field-dependency-parent-' + field.id"
								@change="onParent(field.id, $event.target.value)"
							>
								<option value="">
									{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_PARENT_PLACEHOLDER') }}
								</option>
								<option
									v-for="candidate in parents(field)"
									:key="candidate.id"
									:value="candidate.id"
								>
									{{ fieldLabel(candidate) }}
								</option>
							</select>
						</div>

						<BxText3Xs
							v-if="dependencyErrorText(field) !== ''"
							class="bizproc-task-node-fields__error"
							:data-testid="'bizproc-task-node-field-dependency-error-' + field.id"
						>
							{{ dependencyErrorText(field) }}
						</BxText3Xs>

						<div
							v-if="parentOptions(field).length > 0"
							class="bizproc-task-node-fields__map"
							role="group"
							:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_MAP')"
						>
							<BxText3Xs class="bizproc-task-node-fields__label">
								{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_MAP') }}
							</BxText3Xs>
							<div
								v-for="parentOption in parentOptions(field)"
								:key="parentOption.id"
								class="bizproc-task-node-fields__map-row"
							>
								<BxText3Xs tag="span" class="bizproc-task-node-fields__map-title">
									{{ optionLabel(parentOption) }}
								</BxText3Xs>
								<div
									v-for="option in dependencyOptions(field, parentOption.id)"
									:key="option.id"
									class="bizproc-task-node-fields__checkbox"
								>
									<Checkbox
										:id="dependencyId(field, parentOption.id, option.id)"
										:size="CheckboxSize.Sm"
										:modelValue="isLinked(field, parentOption.id, option.id)"
										:data-testid="dependencyId(field, parentOption.id, option.id)"
										@update:modelValue="
											onToggleDependencyOption(field.id, parentOption.id, option.id)
										"
									/>
									<BxText3Xs
										tag="label"
										class="bizproc-task-node-fields__checkbox-label"
										:for="dependencyId(field, parentOption.id, option.id)"
									>
										{{ optionLabel(option) }}
									</BxText3Xs>
								</div>
								<button
									v-if="hasHiddenDependencyOptions(field, parentOption.id)"
									type="button"
									class="bizproc-task-node-fields__map-more"
									:data-testid="'bizproc-task-node-field-dependency-more-' + field.id + '-' + parentOption.id"
									@click="toggleDependencyRow(field.id, parentOption.id)"
								>
									{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEPENDS_ON_SHOW_MORE') }}
								</button>
							</div>
						</div>
					</template>
				</div>

				<div
					v-if="orderedButtons.length > 0"
					class="bizproc-task-node-fields__matrix"
					role="group"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_REQUIRED_LABEL')"
					:data-testid="'bizproc-task-node-field-matrix-' + field.id"
				>
					<BxText3Xs class="bizproc-task-node-fields__label">
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_REQUIRED_LABEL') }}
					</BxText3Xs>
					<div
						v-for="button in orderedButtons"
						:key="button.id"
						class="bizproc-task-node-fields__checkbox"
						:data-testid="'bizproc-task-node-field-required-' + field.id + '-' + button.slot"
					>
						<Checkbox
							:id="requirementId(field, button.id)"
							:size="CheckboxSize.Sm"
							:modelValue="isRequired(field, button.id)"
							@update:modelValue="onToggleRequirement(field.id, button.id)"
						/>
						<BxText3Xs
							tag="label"
							class="bizproc-task-node-fields__checkbox-label"
							:for="requirementId(field, button.id)"
						>
							{{ requirementLabel(button) }}
						</BxText3Xs>
					</div>
				</div>
			</div>

			<button
				v-hint="addHintOptions"
				type="button"
				class="bizproc-task-node-fields__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-task-node-field-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_ADD') }}</span>
			</button>
		</div>
	`
	};

	const EXPRESSION_PATTERN = /{{=[\S\s]*?}}|{=[^{}]*}/g;
	function replaceExpressions(text, placeholder) {
		if (!main_core.Type.isStringFilled(text)) {
			return {
				text: '',
				hasTestValues: false
			};
		}
		const source = text;
		const replaced = source.replaceAll(EXPRESSION_PATTERN, placeholder);
		return {
			text: replaced,
			hasTestValues: replaced !== source
		};
	}
	function toPreviewField(field, labels) {
		const isTitleMissing = field.title.trim() === '';
		const title = isTitleMissing ? labels.unnamedField : field.title;
		const constantType = Object.hasOwn(PREVIEW_CONSTANT_TYPES, field.type) ? PREVIEW_CONSTANT_TYPES[field.type] : null;
		const description = replaceExpressions(field.description, labels.testValue).text;
		const defaultValue = replaceExpressions(field.defaultValue, labels.testValue).text;
		const isEmptyList = field.type === RESPONSE_FIELD_TYPE_SELECT && field.options.length === 0;
		return {
			id: field.id,
			title,
			isTitleMissing,
			isRenderable: constantType !== null && !isEmptyList,
			defaultValue,
			description,
			requiredForButtons: [...field.requiredForButtons],
			item: {
				itemType: 'constant',
				id: field.id,
				name: title,
				constantType: constantType ?? field.type,
				multiple: field.multiple,
				default: defaultValue,
				description,
				required: field.requiredForButtons.length > 0,
				options: Object.fromEntries(field.options.map(option => [option.id, option.title]))
			},
			rule: toDependencyRule(field),
			isInteractive: false,
			isUnavailable: false,
			stateMessage: ''
		};
	}
	function toPreviewButton(button, labels, chainRules) {
		const isTitleMissing = button.title.trim() === '';
		return {
			id: button.id,
			slot: button.slot,
			title: isTitleMissing ? labels.unnamedButton : button.title,
			isTitleMissing,
			style: button.style,
			isChainContinue: chainRules !== null && chainRules.continueButtonId === button.id
		};
	}
	function makeTaskPreview(draft, labels, chainRules = null) {
		const title = replaceExpressions(draft.taskName, labels.testValue);
		const description = replaceExpressions(draft.taskDescription, labels.testValue);
		const fields = draft.fieldsMode === FIELDS_MODE_CUSTOM ? draft.responseFields.map(field => toPreviewField(field, labels)) : [];
		return {
			title: title.text,
			isTitleMissing: title.text.trim() === '',
			description: description.text,
			hasDescription: description.text.trim() !== '',
			hasTestValues: title.hasTestValues || description.hasTestValues,
			hasExecutors: draft.executors.trim() !== '',
			areFieldsMissing: draft.fieldsMode === FIELDS_MODE_CUSTOM && fields.length === 0,
			fields,
			formData: Object.fromEntries(fields.map(field => [field.id, field.defaultValue])),
			buttons: orderButtons(draft.buttons).map(button => toPreviewButton(button, labels, chainRules))
		};
	}
	function linkedOptions(options, optionIds) {
		return Object.fromEntries(Object.entries(options).filter(([id]) => optionIds.includes(id)));
	}
	function applyDependencies(preview, formData) {
		const rules = preview.fields.map(field => field.rule).filter(rule => rule !== null);
		if (rules.length === 0) {
			return preview;
		}
		const parentIds = new Set(rules.map(rule => rule.parentFieldId));
		const titles = new Map(preview.fields.map(field => [field.id, field.title]));
		const values = {
			...formData
		};
		const fields = preview.fields.map(field => {
			const rule = field.rule;
			if (rule === null) {
				return parentIds.has(field.id) ? {
					...field,
					isInteractive: true
				} : field;
			}
			const state = bizproc_task_dependentFields.resolveDependencyState(rule, dependencyValues(values[rule.parentFieldId]), dependencyValues(values[field.id]), titles.get(rule.parentFieldId) ?? '');
			values[field.id] = field.item.multiple ? state.values : state.values[0] ?? '';
			return {
				...field,
				isInteractive: true,
				isUnavailable: state.status !== 'ready',
				stateMessage: state.message,
				item: {
					...field.item,
					options: linkedOptions(field.item.options, state.optionIds)
				}
			};
		});
		return {
			...preview,
			fields,
			formData: values
		};
	}
	function dependencyValues(value) {
		return Array.isArray(value) ? value : [value ?? ''];
	}

	const EXTENSION = 'bizproc.setup-template';
	let api = null;
	let loading = null;
	function loadSetupTemplate() {
		if (api !== null) {
			return Promise.resolve(api);
		}
		if (loading === null) {
			loading = main_core.Runtime.loadExtension(EXTENSION).then(exports => {
				const candidate = exports;
				if (!main_core.Type.isObjectLike(candidate?.FormElement) || !main_core.Type.isFunction(candidate?.isPickerOpenKey) || !main_core.Type.isStringFilled(candidate?.PICKER_ROW_SELECTOR)) {
					throw new Error(`TaskNodeActivity: ${EXTENSION} is missing the fields of the executor form`);
				}
				const loaded = candidate;
				api = loaded;
				return loaded;
			}).catch(error => {
				loading = null;
				throw error;
			});
		}
		return loading;
	}
	function getSetupTemplate() {
		return api;
	}

	const NO_ERRORS = Object.freeze({});
	const TaskNodePreviewApp = {
		name: 'BizprocTaskNodePreviewApp',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BxText3Xs: ui_system_typography_vue.Text3Xs,
			BxTextSm: ui_system_typography_vue.TextSm
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			preview: {
				type: Object,
				required: true
			},
			templateName: {
				type: String,
				default: ''
			}
		},
		emits: ['close'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				errors: NO_ERRORS,
				setupTemplate: getSetupTemplate()
			};
		},
		data() {
			return {
				highlightedButtonId: '',
				formValues: {
					...this.preview.formData
				}
			};
		},
		computed: {
			chainContinueTitle() {
				return this.preview.buttons.find(button => button.isChainContinue)?.title ?? '';
			},
			livePreview() {
				return applyDependencies(this.preview, this.formValues);
			}
		},
		watch: {
			preview(rebuilt) {
				this.formValues = {
					...rebuilt.formData
				};
			}
		},
		methods: {
			onConstantUpdate(fieldId, value) {
				const field = this.livePreview.fields.find(item => item.id === fieldId);
				if (field?.isInteractive !== true) {
					return;
				}
				this.formValues = {
					...this.livePreview.formData,
					[fieldId]: Array.isArray(value) ? value.map(String) : String(value)
				};
			},
			isFieldHighlighted(field) {
				return this.highlightedButtonId !== '' && field.requiredForButtons.includes(this.highlightedButtonId);
			},
			selectValue(field) {
				const value = this.livePreview.formData[field.id];
				if (field.item.multiple) {
					return Array.isArray(value) ? value : value ? [value] : [];
				}
				return Array.isArray(value) ? value[0] ?? '' : value ?? '';
			},
			onSelectChange(field, event) {
				const select = event.target;
				const value = field.item.multiple ? [...select.selectedOptions].map(option => option.value) : select.value;
				this.onConstantUpdate(field.id, value);
			},
			fieldClassNames(field) {
				return {
					'bizproc-task-node-preview__field': true,
					'--highlighted': this.isFieldHighlighted(field),
					'--unnamed': field.isTitleMissing
				};
			},
			highlightButton(buttonId) {
				this.highlightedButtonId = buttonId;
			},
			clearHighlight() {
				this.highlightedButtonId = '';
			},
			onClose() {
				this.$emit('close');
			},
			isPickerRow(event) {
				const rowSelector = this.setupTemplate?.PICKER_ROW_SELECTOR ?? '';
				return rowSelector !== '' && main_core.Type.isElementNode(event.target) && main_core.Type.isDomNode(event.target.closest(rowSelector));
			},
			suppressActivation(event) {
				if (!this.isPickerRow(event)) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
			},
			suppressKeyActivation(event) {
				if (this.setupTemplate?.isPickerOpenKey(event) === true) {
					this.suppressActivation(event);
				}
			}
		},
		template: `
		<div
			class="bizproc-task-node-preview bizproc-setup-template__form"
			data-testid="bizproc-task-node-preview"
		>
			<div class="bizproc-task-node-preview__scroll">
				<div class="bizproc-task-node-preview__head">
					<button
						type="button"
						class="bizproc-task-node-preview__close"
						:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_CLOSE')"
						data-testid="bizproc-task-node-preview-close"
						@click="onClose"
					>
						<BIcon :name="Outline.CROSS_L" :size="20" aria-hidden="true"/>
					</button>
				</div>

				<div class="bizproc-task-node-preview__summary-card">
					<div class="bizproc-task-node-preview__summary-row">
						<div class="bizproc-task-node-preview__summary-label">
							{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_NAME_LABEL') }}
						</div>
						<div
							class="bizproc-task-node-preview__summary-value"
							:class="{ '--unnamed': livePreview.isTitleMissing }"
							data-testid="bizproc-task-node-preview-title"
						>
							{{
								livePreview.isTitleMissing
									? loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_TITLE_MISSING')
									: livePreview.title
							}}
						</div>
					</div>
					<div class="bizproc-task-node-preview__summary-row">
						<div class="bizproc-task-node-preview__summary-label">
							{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_TYPE_LABEL') }}
						</div>
						<div class="bizproc-task-node-preview__summary-value">
							{{ templateName || loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_TYPE_MISSING') }}
						</div>
					</div>
				</div>

				<div
					v-if="livePreview.hasTestValues"
					class="bizproc-task-node-preview__note"
					data-testid="bizproc-task-node-preview-test-values"
				>
					<BIcon :name="Outline.INFO_CIRCLE" :size="16" aria-hidden="true"/>
					<BxText3Xs tag="span">
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_TEST_VALUES_NOTE') }}
					</BxText3Xs>
				</div>

				<BxTextSm
					v-if="livePreview.hasDescription"
					class="bizproc-task-node-preview__description"
					data-testid="bizproc-task-node-preview-description"
				>
					{{ livePreview.description }}
				</BxTextSm>

				<p
					v-if="!livePreview.hasExecutors"
					class="bizproc-task-node-preview__missing"
					data-testid="bizproc-task-node-preview-executors-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_EXECUTORS_MISSING') }}
				</p>

				<p
					v-if="livePreview.areFieldsMissing"
					class="bizproc-task-node-preview__missing"
					data-testid="bizproc-task-node-preview-fields-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELDS_MISSING') }}
				</p>

				<div v-if="livePreview.fields.length > 0" class="bizproc-task-node-preview__fields-card">
					<div class="bizproc-task-node-preview__fields-title">
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELDS_TITLE') }}
					</div>
					<div class="bizproc-task-node-preview__fields">
						<div
							v-for="field in livePreview.fields"
							:key="field.id"
							:class="fieldClassNames(field)"
							:data-testid="'bizproc-task-node-preview-field-' + field.id"
						>
							<div v-if="field.item.constantType === 'select'" class="bizproc-task-node-preview__select-field">
								<label class="bizproc-task-node-preview__select-label" :for="'preview-select-' + field.id">
									{{ field.title }}
								</label>
								<select
									:id="'preview-select-' + field.id"
									class="bizproc-task-node-preview__select ui-ctl-element"
									:multiple="field.item.multiple"
									:disabled="!field.isInteractive || field.isUnavailable"
									:value="selectValue(field)"
									@change="onSelectChange(field, $event)"
								>
									<option v-if="!field.item.multiple" value="">
										{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_UNSET_OPTION') }}
									</option>
									<option v-for="(title, id) in field.item.options" :key="id" :value="id">
										{{ title }}
									</option>
								</select>
							</div>
							<component
								v-else-if="field.isRenderable && setupTemplate"
								:is="setupTemplate.FormElement"
								:item="field.item"
								:formData="livePreview.formData"
								:disabled="!field.isInteractive"
								:errors="errors"
								@constantUpdate="onConstantUpdate"
								@click.capture="suppressActivation"
								@keydown.capture="suppressKeyActivation"
							/>
							<!-- A type the executor form has no control for: shown as a read-only value. -->
							<label v-else class="bizproc-task-node-preview__plain">
								<BxText3Xs tag="span" class="bizproc-task-node-preview__plain-label">
									{{ field.title }}
								</BxText3Xs>
								<input
									type="text"
									class="bizproc-task-node-preview__plain-input"
									disabled
									:value="field.defaultValue"
									:data-testid="'bizproc-task-node-preview-field-value-' + field.id"
								>
								<BxText3Xs
									v-if="field.description !== ''"
									tag="span"
									class="bizproc-task-node-preview__plain-hint"
								>
									{{ field.description }}
								</BxText3Xs>
							</label>

							<BxText3Xs
								v-if="field.stateMessage !== ''"
								class="bizproc-task-node-preview__state"
								:data-testid="'bizproc-task-node-preview-field-state-' + field.id"
							>
								{{ field.stateMessage }}
							</BxText3Xs>

							<BxText3Xs
								v-if="isFieldHighlighted(field)"
								class="bizproc-task-node-preview__required-mark"
								:data-testid="'bizproc-task-node-preview-field-required-' + field.id"
							>
								{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELD_REQUIRED') }}
							</BxText3Xs>
						</div>
					</div>
				</div>
			</div>

			<div class="bizproc-task-node-preview__footer">
				<!--
					The answers are inert (AC-042). They stay focusable through aria-disabled instead of
					the disabled attribute: a disabled button receives neither hover nor focus, and the
					mandatory fields of an answer are shown exactly on those (AC-046).
				-->
				<button
					v-for="button in livePreview.buttons"
					:key="button.id"
					type="button"
					class="bizproc-task-node-preview__button ui-btn ui-btn-md ui-btn-no-caps"
					:class="[button.style, { '--unnamed': button.isTitleMissing }]"
					aria-disabled="true"
					:data-testid="'bizproc-task-node-preview-button-' + button.slot"
					@click.prevent
					@mouseenter="highlightButton(button.id)"
					@mouseleave="clearHighlight"
					@focus="highlightButton(button.id)"
					@blur="clearHighlight"
				>
					{{ button.title }}
				</button>

				<BxText3Xs
					v-if="livePreview.buttons.length === 0"
					class="bizproc-task-node-preview__missing"
					data-testid="bizproc-task-node-preview-buttons-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_BUTTONS_MISSING') }}
				</BxText3Xs>

				<BxText3Xs
					v-else-if="livePreview.fields.length > 0"
					class="bizproc-task-node-preview__hint"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_REQUIRED_HINT') }}
				</BxText3Xs>

				<BxText3Xs
					v-if="chainContinueTitle !== ''"
					class="bizproc-task-node-preview__hint"
					data-testid="bizproc-task-node-preview-chain-continue"
				>
					{{
						loc(
							'BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_CHAIN_CONTINUE',
							{ '#BUTTON#': chainContinueTitle },
						)
					}}
				</BxText3Xs>
			</div>
		</div>
	`
	};

	const useDiagramStore = ui_vue3_pinia.defineStore('bizprocdesigner-editor-diagram', {
		state: () => ({
			template: {
				NAME: ''
			}
		})
	});
	const EMPTY_STANDARD_FIELDS = {
		taskName: '',
		taskDescription: '',
		executors: '',
		sequential: false,
		chainRules: ''
	};
	const FORM_EVENTS = ['input', 'change'];
	function areStandardFieldsEqual(left, right) {
		return left.taskName === right.taskName && left.taskDescription === right.taskDescription && left.executors === right.executors && left.sequential === right.sequential && left.chainRules === right.chainRules;
	}
	const TaskNodePreviewSection = {
		name: 'BizprocTaskNodePreviewSection',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TaskNodePreviewApp
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			fields: {
				type: Array,
				required: true
			},
			buttons: {
				type: Array,
				required: true
			},
			fieldsMode: {
				type: String,
				required: true
			},
			settings: {
				type: Object,
				required: true
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				isShown: false,
				hasPreviewPanel: false,
				standard: {
					...EMPTY_STANDARD_FIELDS
				}
			};
		},
		computed: {
			labels() {
				return {
					testValue: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_TEST_VALUE'),
					unnamedField: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELD_UNNAMED'),
					unnamedButton: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_BUTTON_UNNAMED')
				};
			},
			draft() {
				return {
					taskName: this.standard.taskName,
					taskDescription: this.standard.taskDescription,
					executors: this.standard.executors,
					fieldsMode: this.fieldsMode,
					responseFields: this.fields,
					buttons: this.buttons
				};
			},
			chainRules() {
				return this.standard.sequential ? parseChainRules(this.standard.chainRules) : null;
			},
			preview() {
				return makeTaskPreview(this.draft, this.labels, this.chainRules);
			},
			switchLabel() {
				return this.isShown ? this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_HIDE') : this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_SHOW');
			},
			switchIcon() {
				return this.isShown ? ui_iconSet_api_vue.Outline.CROSSED_EYE : ui_iconSet_api_vue.Outline.OBSERVER;
			},
			previewTarget() {
				return `#${PREVIEW_PANEL_ID}`;
			},
			templateName() {
				const pinia = ui_vue3_pinia.getActivePinia();
				if (!pinia) {
					return '';
				}
				return useDiagramStore(pinia).template?.NAME ?? '';
			}
		},
		created() {
			this.isLoading = false;
			this.isReleased = false;
		},
		mounted() {
			const form = this.$refs.container.closest('form');
			if (form === null) {
				return;
			}
			FORM_EVENTS.forEach(eventName => {
				main_core.Event.bind(form, eventName, this.scheduleRead);
			});
		},
		beforeUnmount() {
			this.isReleased = true;
			const form = this.$refs.container.closest('form');
			if (form !== null) {
				FORM_EVENTS.forEach(eventName => {
					main_core.Event.unbind(form, eventName, this.scheduleRead);
				});
			}
			this.showPanel(false);
		},
		methods: {
			scheduleRead() {
				this.$nextTick(this.readStandardFields);
			},
			readStandardFields() {
				if (!this.isShown) {
					return;
				}
				const container = this.$refs.container;
				const sequential = readFormFieldValue(container, this.settings.sequentialProperty) === this.settings.sequentialEnabledValue;
				const standard = {
					taskName: readFormFieldValue(container, TASK_NAME_PROPERTY),
					taskDescription: readFormFieldValue(container, TASK_DESCRIPTION_PROPERTY),
					executors: readFormFieldValue(container, sequential ? CHAIN_SOURCE_PROPERTY : EXECUTORS_PROPERTY),
					sequential,
					chainRules: readFormFieldValue(container, CHAIN_RULES_PROPERTY)
				};
				if (!areStandardFieldsEqual(this.standard, standard)) {
					this.standard = standard;
				}
			},
			showPanel(isShown) {
				main_core_events.EventEmitter.emit(PREVIEW_PANEL_EVENT, isShown);
			},
			async onToggle() {
				if (this.isShown) {
					this.isShown = false;
					this.standard = {
						...EMPTY_STANDARD_FIELDS
					};
					this.showPanel(false);
					return;
				}
				if (this.isLoading) {
					return;
				}
				this.isLoading = true;
				loadSetupTemplate().then(async () => {
					if (this.isReleased) {
						return;
					}
					this.showPanel(true);
					await this.$nextTick();
					this.hasPreviewPanel = document.getElementById(PREVIEW_PANEL_ID) !== null;
					this.isShown = true;
					this.readStandardFields();
				}).catch(() => {
				}).finally(() => {
					this.isLoading = false;
				});
			},
			onClose() {
				if (this.isShown) {
					this.onToggle();
				}
			}
		},
		template: `
		<div class="bizproc-task-node-preview-switch" ref="container">
			<button
				type="button"
				class="bizproc-task-node-preview-switch__button"
				data-testid="bizproc-task-node-preview-switch"
				@click="onToggle"
			>
				<BIcon :name="switchIcon" :size="20" aria-hidden="true"/>
				<span>{{ switchLabel }}</span>
			</button>
		</div>

		<Teleport v-if="isShown && hasPreviewPanel" :to="previewTarget">
			<TaskNodePreviewApp :preview="preview" :templateName="templateName" @close="onClose"/>
		</Teleport>
		<div
			v-else-if="isShown"
			class="bizproc-task-node-preview-inline"
			data-testid="bizproc-task-node-preview-inline"
		>
			<TaskNodePreviewApp :preview="preview" :templateName="templateName" @close="onClose"/>
		</div>
	`
	};

	function canAddReminder(reminders, settings) {
		return reminders.length < settings.remindersLimit;
	}
	function addReminder(reminders, settings) {
		if (!canAddReminder(reminders, settings)) {
			return reminders;
		}
		return [...reminders, createDuration()];
	}
	function updateReminder(reminders, index, patch) {
		return reminders.map((reminder, position) => position === index ? patchDuration(reminder, patch) : reminder);
	}
	function removeReminder(reminders, index) {
		return reminders.filter((reminder, position) => position !== index);
	}
	function reminderSequence(reminders) {
		const bySeconds = new Map();
		reminders.forEach(reminder => {
			const seconds = durationSeconds(reminder);
			if (seconds > 0 && !bySeconds.has(seconds)) {
				bySeconds.set(seconds, reminder);
			}
		});
		return [...bySeconds.keys()].sort((first, second) => second - first).map(seconds => bySeconds.get(seconds));
	}

	const ROW_KEY_LENGTH = 9;
	const HINT_MAX_WIDTH = 320;
	function createRowKey() {
		return `rmd${main_core.Text.getRandom(ROW_KEY_LENGTH)}`;
	}
	const RemindersEditor = {
		name: 'BizprocTaskNodeRemindersEditor',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			DurationField,
			BxText3Xs: ui_system_typography_vue.Text3Xs
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			reminders: {
				type: Array,
				required: true
			},
			settings: {
				type: Object,
				required: true
			},
			deadlineEnabled: {
				type: Boolean,
				required: true
			}
		},
		emits: ['update:reminders'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				rowKeys: this.reminders.map(() => createRowKey())
			};
		},
		computed: {
			sequence() {
				return reminderSequence(this.reminders);
			},
			canAdd() {
				return canAddReminder(this.reminders, this.settings);
			},
			addHintOptions() {
				return this.canAdd ? null : {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_ADD_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.remindersLimit)
					}),
					popupOptions: {
						maxWidth: HINT_MAX_WIDTH,
						offsetTop: 4
					}
				};
			}
		},
		methods: {
			sequenceItem(reminder) {
				return this.loc(REMINDER_SEQUENCE_PHRASES[reminder.type], {
					'#VALUE#': String(reminder.value)
				});
			},
			onOffsetUpdate(index, offset) {
				this.$emit('update:reminders', updateReminder(this.reminders, index, offset));
			},
			onAdd() {
				if (!this.canAdd) {
					return;
				}
				this.rowKeys.push(createRowKey());
				this.$emit('update:reminders', addReminder(this.reminders, this.settings));
			},
			onRemove(index) {
				this.rowKeys.splice(index, 1);
				this.$emit('update:reminders', removeReminder(this.reminders, index));
			}
		},
		template: `
		<div class="bizproc-task-node-reminders" data-testid="bizproc-task-node-reminders">
			<BxText3Xs v-if="!deadlineEnabled" class="bizproc-task-node-reminders__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDERS_NEED_DEADLINE') }}
			</BxText3Xs>

			<div
				v-for="(reminder, index) in reminders"
				:key="rowKeys[index]"
				class="bizproc-task-node-reminders__row"
			>
				<DurationField
					class="bizproc-task-node-reminders__offset"
					:duration="reminder"
					:label="loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_OFFSET')"
					:unitLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_OFFSET_TYPE')"
					:testId="'bizproc-task-node-reminder-' + index"
					@update:duration="onOffsetUpdate(index, $event)"
				/>
				<button
					type="button"
					class="bizproc-task-node-reminders__action"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_DELETE')"
					:data-testid="'bizproc-task-node-reminder-delete-' + index"
					@click="onRemove(index)"
				>
					<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
				</button>
			</div>

			<button
				v-hint="addHintOptions"
				type="button"
				class="bizproc-task-node-reminders__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-task-node-reminder-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_ADD') }}</span>
			</button>

			<div
				v-if="sequence.length > 0"
				class="bizproc-task-node-reminders__sequence"
				data-testid="bizproc-task-node-reminder-sequence"
			>
				<BxText3Xs class="bizproc-task-node-reminders__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_LABEL') }}
				</BxText3Xs>
				<BxText3Xs
					v-for="(reminder, index) in sequence"
					:key="index"
					class="bizproc-task-node-reminders__sequence-item"
				>
					{{ sequenceItem(reminder) }}
				</BxText3Xs>
			</div>
		</div>
	`
	};

	const TaskNodeActivityApp = {
		name: 'BizprocTaskNodeActivityApp',
		components: {
			ButtonsEditor,
			ChainEditor,
			DeadlineEditor,
			FieldsEditor,
			OverdueActionEditor,
			RemindersEditor,
			TaskNodePreviewSection
		},
		props: {
			property: {
				type: String,
				required: true
			},
			value: {
				type: String,
				default: ''
			},
			settings: {
				type: Object,
				required: true
			},
			templateName: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				state: ui_vue3.inject(FORM_STATE_KEY, () => createFormState([], FIELDS_MODE_NONE), true)
			};
		},
		data() {
			return {
				fields: this.property === RESPONSE_FIELDS_PROPERTY ? parseResponseFields(this.value, this.settings) : [],
				deadline: parseDeadline(this.property === DEADLINE_PROPERTY ? this.value : ''),
				overdueAction: parseOverdueAction(this.property === OVERDUE_ACTION_PROPERTY ? this.value : ''),
				reminders: this.property === REMINDERS_PROPERTY ? parseReminders(this.value) : [],
				chainRules: parseChainRules(this.property === CHAIN_RULES_PROPERTY ? this.value : '')
			};
		},
		computed: {
			isButtons() {
				return this.property === BUTTONS_PROPERTY;
			},
			isResponseFields() {
				return this.property === RESPONSE_FIELDS_PROPERTY;
			},
			isDeadline() {
				return this.property === DEADLINE_PROPERTY;
			},
			isOverdueAction() {
				return this.property === OVERDUE_ACTION_PROPERTY;
			},
			isReminders() {
				return this.property === REMINDERS_PROPERTY;
			},
			isChainRules() {
				return this.property === CHAIN_RULES_PROPERTY;
			},
			buttons() {
				return this.state.buttons;
			},
			hasCustomFields() {
				return this.state.fieldsMode === FIELDS_MODE_CUSTOM;
			},
			hasDeadline() {
				return this.state.deadlineEnabled;
			},
			hasChain() {
				return this.state.sequential;
			},
			formValue() {
				if (this.isButtons) {
					return serializeButtons(this.buttons);
				}
				if (this.isResponseFields) {
					return serializeResponseFields(pruneRequiredForButtons(this.fields, this.buttons));
				}
				if (this.isDeadline) {
					return serializeDeadline(this.deadline);
				}
				if (this.isOverdueAction) {
					return serializeOverdueAction(pruneOverdueButton(this.overdueAction, this.buttons));
				}
				if (this.isReminders) {
					return serializeReminders(this.reminders);
				}
				if (this.isChainRules) {
					return serializeChainRules(pruneChainButtons(this.chainRules, this.buttons));
				}
				return this.value;
			}
		},
		watch: {
			hasCustomFields: {
				immediate: true,
				handler: 'onCustomFieldsSwitch'
			}
		},
		methods: {
			onUpdateButtons(buttons) {
				this.state.buttons = buttons;
			},
			onUpdateFields(fields) {
				this.fields = fields;
			},
			onUpdateDeadline(deadline) {
				this.deadline = deadline;
			},
			onUpdateOverdueAction(action) {
				this.overdueAction = action;
			},
			onUpdateReminders(reminders) {
				this.reminders = reminders;
			},
			onUpdateChainRules(rules) {
				this.chainRules = rules;
			},
			onCustomFieldsSwitch(hasCustomFields) {
				if (!hasCustomFields || !this.isResponseFields) {
					return;
				}
				this.fields = withDefaultResponseField(this.fields, this.settings, main_core.Loc.getMessage('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEFAULT_TITLE') ?? '');
			}
		},
		template: `
		<div class="bizproc-task-node-activity" :data-testid="'bizproc-task-node-app-' + property">
			<input
				type="hidden"
				:name="property"
				:value="formValue"
			>
			<ButtonsEditor
				v-if="isButtons"
				:buttons="buttons"
				:settings="settings"
				@update:buttons="onUpdateButtons"
			/>
			<FieldsEditor
				v-if="isResponseFields && hasCustomFields"
				:fields="fields"
				:buttons="buttons"
				:settings="settings"
				@update:fields="onUpdateFields"
			/>
			<!--
				The preview belongs to the whole node, and every property is edited by an application of
				its own, so it hangs off the one that already holds everything it draws the task from: the
				response fields of this application and the buttons of the shared state.
			-->
			<TaskNodePreviewSection
				v-if="isResponseFields"
				:fields="fields"
				:buttons="buttons"
				:fieldsMode="state.fieldsMode"
				:settings="settings"
			/>
			<DeadlineEditor
				v-if="isDeadline && hasDeadline"
				:deadline="deadline"
				@update:deadline="onUpdateDeadline"
			/>
			<OverdueActionEditor
				v-if="isOverdueAction && hasDeadline"
				:action="overdueAction"
				:buttons="buttons"
				@update:action="onUpdateOverdueAction"
			/>
			<!--
				The rules of the chain are asked for only while the node walks the steps one by one: in the
				ordinary mode the node has no chain, and the property keeps the value it was saved with.
			-->
			<ChainEditor
				v-if="isChainRules && hasChain"
				:rules="chainRules"
				:buttons="buttons"
				@update:rules="onUpdateChainRules"
			/>
			<RemindersEditor
				v-if="isReminders"
				:reminders="reminders"
				:settings="settings"
				:deadlineEnabled="hasDeadline"
				@update:reminders="onUpdateReminders"
			/>
		</div>
	`
	};

	function limit(value, fallback) {
		return main_core.Type.isNumber(value) && value > 0 ? value : fallback;
	}
	function name(value, fallback) {
		return main_core.Type.isStringFilled(value) ? value : fallback;
	}
	function stringList(value) {
		return main_core.Type.isArray(value) ? value.filter(item => main_core.Type.isStringFilled(item)) : [];
	}
	function normalizeSettings(raw) {
		const settings = main_core.Type.isPlainObject(raw) ? raw : {};
		const styles = stringList(settings.buttonStyles);
		const fieldTypes = stringList(settings.responseFieldTypes);
		return {
			buttonsLimit: limit(settings.buttonsLimit, DEFAULT_BUTTONS_LIMIT),
			responseFieldsLimit: limit(settings.responseFieldsLimit, DEFAULT_RESPONSE_FIELDS_LIMIT),
			responseFieldOptionsLimit: limit(settings.responseFieldOptionsLimit, DEFAULT_RESPONSE_FIELD_OPTIONS_LIMIT),
			remindersLimit: limit(settings.remindersLimit, DEFAULT_REMINDERS_LIMIT),
			buttonStyles: styles.length > 0 ? styles : [FALLBACK_BUTTON_STYLE],
			responseFieldTypes: fieldTypes.length > 0 ? fieldTypes : [FALLBACK_RESPONSE_FIELD_TYPE],
			sequentialProperty: name(settings.sequentialProperty, DEFAULT_SEQUENTIAL_PROPERTY),
			sequentialEnabledValue: name(settings.sequentialEnabledValue, DEFAULT_SEQUENTIAL_ENABLED_VALUE)
		};
	}

	const UNMOUNT_EVENT = 'BX.Bizproc.Activity.unmount';
	const CONTROL_EVENT = 'change';
	class TaskNodeActivity {
		#currentValues;
		#domElementIds;
		#controlIds;
		#settings;
		#state;
		#apps = [];
		#watchedControls = [];
		#hiddenRows = [];
		#isMounted = false;
		#onUnmountRequest = () => this.unmount();
		constructor(parameters) {
			this.#currentValues = main_core.Type.isPlainObject(parameters?.currentValues) ? parameters.currentValues : {};
			this.#domElementIds = main_core.Type.isPlainObject(parameters?.domElementIds) ? parameters.domElementIds : {};
			this.#controlIds = main_core.Type.isPlainObject(parameters?.controlIds) ? parameters.controlIds : {};
			this.#settings = normalizeSettings(main_core.Type.isPlainObject(parameters?.runtimeData) ? parameters.runtimeData.taskNodeSettings : null);
			this.#state = createFormState(parseButtons(this.#formValue(BUTTONS_PROPERTY), this.#settings), this.#formValue(FIELDS_MODE_PROPERTY), this.#savedSwitch(DEADLINE_ENABLED_PROPERTY, DEADLINE_ENABLED_VALUE), this.#savedSwitch(this.#settings.sequentialProperty, this.#settings.sequentialEnabledValue));
		}
		init() {
			this.#watchFormControls();
			this.#applyModeRows();
			const controls = resolveFormControls(this.#controlIds);
			Object.entries(this.#domElementIds).forEach(([property, elementId]) => {
				const container = document.getElementById(elementId);
				if (container === null) {
					return;
				}
				const app = ui_vue3.BitrixVue.createApp(TaskNodeActivityApp, {
					property,
					value: this.#formValue(property),
					settings: this.#settings
				});
				app.provide(FORM_STATE_KEY, this.#state);
				app.provide(FORM_CONTROLS_KEY, controls);
				app.mount(container);
				this.#apps.push(app);
			});
			main_core_events.EventEmitter.subscribe(UNMOUNT_EVENT, this.#onUnmountRequest);
			this.#isMounted = true;
		}
		unmount() {
			if (!this.#isMounted) {
				return;
			}
			this.#isMounted = false;
			main_core_events.EventEmitter.unsubscribe(UNMOUNT_EVENT, this.#onUnmountRequest);
			this.#watchedControls.forEach(({
				control,
				handler
			}) => {
				main_core.Event.unbind(control, CONTROL_EVENT, handler);
			});
			this.#watchedControls = [];
			this.#restoreHiddenRows();
			this.#apps.forEach(app => app.unmount());
			this.#apps = [];
		}
		#watchFormControls() {
			this.#watchControl(FIELDS_MODE_PROPERTY, RESPONSE_FIELDS_PROPERTY, value => {
				this.#state.fieldsMode = value;
			});
			this.#watchControl(DEADLINE_ENABLED_PROPERTY, DEADLINE_PROPERTY, value => {
				this.#state.deadlineEnabled = value === DEADLINE_ENABLED_VALUE;
			});
			this.#watchControl(this.#settings.sequentialProperty, CHAIN_RULES_PROPERTY, value => {
				this.#state.sequential = value === this.#settings.sequentialEnabledValue;
				this.#applyModeRows();
			});
		}
		#watchControl(property, container, apply) {
			const control = findFormControl(document.getElementById(this.#domElementIds[container] ?? ''), property);
			if (control === null) {
				return;
			}
			const handler = () => apply(control.value);
			apply(control.value);
			main_core.Event.bind(control, CONTROL_EVENT, handler);
			this.#watchedControls.push({
				control,
				handler
			});
		}
		#applyModeRows() {
			this.#restoreHiddenRows();
			const form = this.#formElement();
			if (form === null) {
				return;
			}
			const hiddenProperties = this.#state.sequential ? [EXECUTORS_PROPERTY] : [CHAIN_SOURCE_PROPERTY, CHAIN_RULES_PROPERTY];
			hiddenProperties.forEach(property => {
				const row = form.querySelector(`[data-testid="${FORM_ROW_TESTID_PREFIX}${property}"]`);
				if (row === null) {
					return;
				}
				main_core.Dom.style(row, 'display', 'none');
				this.#hiddenRows.push(row);
			});
		}
		#restoreHiddenRows() {
			this.#hiddenRows.forEach(row => main_core.Dom.style(row, 'display', null));
			this.#hiddenRows = [];
		}
		#formElement() {
			const container = document.getElementById(this.#domElementIds[CHAIN_RULES_PROPERTY] ?? '');
			return container?.closest('form') ?? null;
		}
		#savedSwitch(property, enabledValue) {
			const value = this.#currentValues[property];
			return value === true || value === enabledValue;
		}
		#formValue(property) {
			return main_core.Type.isStringFilled(this.#currentValues[property]) ? this.#currentValues[property] : '';
		}
	}

	exports.TaskNodeActivity = TaskNodeActivity;

})(this.BX.Bizproc = this.BX.Bizproc || {}, BX, BX.Event, BX.Vue3, BX.UI, BX.UI.DragAndDrop, BX.UI.IconSet, window, BX.UI.System.Input.Vue, BX.UI.System.Typography.Vue, BX.Vue3.Directives, BX.Vue3.Mixins, BX.UI.DatePicker, BX.UI.System.Checkbox, BX.UI.System.Checkbox.Vue, BX.Vue3.Pinia, BX.Bizproc.Task);
//# sourceMappingURL=task-node-activity.bundle.js.map
