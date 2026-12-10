import { Loc } from 'main.core';
import { inject } from 'ui.vue3';

import {
	BUTTONS_PROPERTY,
	CHAIN_RULES_PROPERTY,
	DEADLINE_PROPERTY,
	FIELDS_MODE_CUSTOM,
	FIELDS_MODE_NONE,
	OVERDUE_ACTION_PROPERTY,
	REMINDERS_PROPERTY,
	RESPONSE_FIELDS_PROPERTY,
} from '../../constants';
import { pruneChainButtons } from '../../lib/chain-rules';
import { createFormState, FORM_STATE_KEY } from '../../lib/form-state';
import { pruneOverdueButton } from '../../lib/overdue-action';
import { pruneRequiredForButtons, withDefaultResponseField } from '../../lib/response-fields';
import {
	parseButtons,
	parseChainRules,
	parseDeadline,
	parseOverdueAction,
	parseReminders,
	parseResponseFields,
	serializeButtons,
	serializeChainRules,
	serializeDeadline,
	serializeOverdueAction,
	serializeReminders,
	serializeResponseFields,
} from '../../lib/wire-value';
import {
	type TaskNodeButton,
	type TaskNodeChainRules,
	type TaskNodeDeadline,
	type TaskNodeDuration,
	type TaskNodeFormState,
	type TaskNodeOverdueAction,
	type TaskNodeResponseField,
	type TaskNodeSettings,
} from '../../types';
import { ButtonsEditor } from '../buttons-editor/buttons-editor';
import { ChainEditor } from '../chain-editor/chain-editor';
import { DeadlineEditor } from '../deadline-editor/deadline-editor';
import { OverdueActionEditor } from '../deadline-editor/overdue-action-editor';
import { FieldsEditor } from '../fields-editor/fields-editor';
import { TaskNodePreviewSection } from '../preview-app/preview-section';
import { RemindersEditor } from '../reminders-editor/reminders-editor';

import './form-controls.css';

	type ComponentThis = {
	property: string,
	value: string,
	settings: TaskNodeSettings,
	state: TaskNodeFormState,
	fields: TaskNodeResponseField[],
	deadline: TaskNodeDeadline,
	overdueAction: TaskNodeOverdueAction,
	reminders: TaskNodeDuration[],
	chainRules: TaskNodeChainRules,
	buttons: TaskNodeButton[],
	isButtons: boolean,
	isResponseFields: boolean,
	isDeadline: boolean,
	isOverdueAction: boolean,
	isReminders: boolean,
	isChainRules: boolean,
	hasCustomFields: boolean,
	hasDeadline: boolean,
	hasChain: boolean,
};

/**
 * One structured property of the node (DTO-01) inside the ordinary settings form: the application owns
 * the hidden input the property travels through and the constructor that edits it. A property whose
 * constructor is not there yet gives the form back the value the dialog was opened with, so reopening
 * and saving the node changes nothing about it.
 */
// @vue/component
export const TaskNodeActivityApp = {
	name: 'BizprocTaskNodeActivityApp',
	components: {
		ButtonsEditor,
		ChainEditor,
		DeadlineEditor,
		FieldsEditor,
		OverdueActionEditor,
		RemindersEditor,
		TaskNodePreviewSection,
	},
	props: {
		property: {
			type: String,
			required: true,
		},
		value: {
			type: String,
			default: '',
		},
		settings: {
			/** @type TaskNodeSettings */
			type: Object,
			required: true,
		},
		templateName: {
			type: String,
			default: '',
		},
	},
	/**
	 * The buttons, the mode of the fields and the deadline switch are shared by the applications of the
	 * form: they are provided by the class that mounted them, so a change of the buttons reaches the matrix
	 * of the response fields and the exit of an automatic rejection without one application knowing about
	 * the other.
	 */
	setup(): { state: TaskNodeFormState }
	{
		return {
			state: inject<TaskNodeFormState>(
				FORM_STATE_KEY,
				() => createFormState([], FIELDS_MODE_NONE),
				true,
			),
		};
	},
	data(this: ComponentThis): {
		fields: TaskNodeResponseField[],
		deadline: TaskNodeDeadline,
		overdueAction: TaskNodeOverdueAction,
		reminders: TaskNodeDuration[],
		chainRules: TaskNodeChainRules,
	}
	{
		return {
			fields: this.property === RESPONSE_FIELDS_PROPERTY
				? parseResponseFields(this.value, this.settings)
				: [],
			deadline: parseDeadline(this.property === DEADLINE_PROPERTY ? this.value : ''),
			overdueAction: parseOverdueAction(
				this.property === OVERDUE_ACTION_PROPERTY ? this.value : '',
			),
			reminders: this.property === REMINDERS_PROPERTY ? parseReminders(this.value) : [],
			chainRules: parseChainRules(this.property === CHAIN_RULES_PROPERTY ? this.value : ''),
		};
	},
	computed:
	{
		isButtons(this: ComponentThis): boolean
		{
			return this.property === BUTTONS_PROPERTY;
		},
		isResponseFields(this: ComponentThis): boolean
		{
			return this.property === RESPONSE_FIELDS_PROPERTY;
		},
		isDeadline(this: ComponentThis): boolean
		{
			return this.property === DEADLINE_PROPERTY;
		},
		isOverdueAction(this: ComponentThis): boolean
		{
			return this.property === OVERDUE_ACTION_PROPERTY;
		},
		isReminders(this: ComponentThis): boolean
		{
			return this.property === REMINDERS_PROPERTY;
		},
		isChainRules(this: ComponentThis): boolean
		{
			return this.property === CHAIN_RULES_PROPERTY;
		},
		/** The buttons are shared: they are named by the matrix of the fields and by the overdue exit. */
		buttons(this: ComponentThis): TaskNodeButton[]
		{
			return this.state.buttons;
		},
		/** The mode of the fields is an ordinary SELECT of the form, and the constructor follows it. */
		hasCustomFields(this: ComponentThis): boolean
		{
			return this.state.fieldsMode === FIELDS_MODE_CUSTOM;
		},
		/** The deadline switch is an ordinary BOOL field of the form, and its constructors follow it. */
		hasDeadline(this: ComponentThis): boolean
		{
			return this.state.deadlineEnabled;
		},
		/** The switch of the sequential mode is such a field as well, and the rules of the chain follow it. */
		hasChain(this: ComponentThis): boolean
		{
			return this.state.sequential;
		},
		formValue(this: ComponentThis): string
		{
			if (this.isButtons)
			{
				return serializeButtons(this.buttons);
			}

			// a button that left the node cannot keep making an answer mandatory (ERR-012)
			if (this.isResponseFields)
			{
				return serializeResponseFields(pruneRequiredForButtons(this.fields, this.buttons));
			}

			if (this.isDeadline)
			{
				return serializeDeadline(this.deadline);
			}

			// nor can it stay the exit of an automatic rejection (ERR-012)
			if (this.isOverdueAction)
			{
				return serializeOverdueAction(pruneOverdueButton(this.overdueAction, this.buttons));
			}

			if (this.isReminders)
			{
				return serializeReminders(this.reminders);
			}

			// a button that left the node cannot keep driving the chain either (ERR-012)
			if (this.isChainRules)
			{
				return serializeChainRules(pruneChainButtons(this.chainRules, this.buttons));
			}

			return this.value;
		},
	},
	watch:
	{
		hasCustomFields: {
			immediate: true,
			handler: 'onCustomFieldsSwitch',
		},
	},
	methods:
	{
		onUpdateButtons(this: ComponentThis, buttons: TaskNodeButton[]): void
		{
			this.state.buttons = buttons;
		},
		onUpdateFields(this: ComponentThis, fields: TaskNodeResponseField[]): void
		{
			this.fields = fields;
		},
		onUpdateDeadline(this: ComponentThis, deadline: TaskNodeDeadline): void
		{
			this.deadline = deadline;
		},
		onUpdateOverdueAction(this: ComponentThis, action: TaskNodeOverdueAction): void
		{
			this.overdueAction = action;
		},
		onUpdateReminders(this: ComponentThis, reminders: TaskNodeDuration[]): void
		{
			this.reminders = reminders;
		},
		onUpdateChainRules(this: ComponentThis, rules: TaskNodeChainRules): void
		{
			this.chainRules = rules;
		},
		/**
		 * Asking for fields of their own with nothing in the list creates the field the author would have
		 * created anyway (AC-015); switching the mode off keeps the list, so the choice can be taken back
		 * without losing the work.
		 */
		onCustomFieldsSwitch(this: ComponentThis, hasCustomFields: boolean): void
		{
			if (!hasCustomFields || !this.isResponseFields)
			{
				return;
			}

			this.fields = withDefaultResponseField(
				this.fields,
				this.settings,
				Loc.getMessage('BIZPROC_TASK_NODE_ACTIVITY_FIELD_DEFAULT_TITLE') ?? '',
			);
		},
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
	`,
};
