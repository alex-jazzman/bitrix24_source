import { Event } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { defineStore, getActivePinia } from 'ui.vue3.pinia';
import 'ui.icon-set.outline';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import {
	CHAIN_RULES_PROPERTY,
	CHAIN_SOURCE_PROPERTY,
	EXECUTORS_PROPERTY,
	PREVIEW_PANEL_EVENT,
	PREVIEW_PANEL_ID,
	TASK_DESCRIPTION_PROPERTY,
	TASK_NAME_PROPERTY,
} from '../../constants';
import { readFormFieldValue } from '../../lib/form-control';
import { makeTaskPreview } from '../../lib/preview';
import { loadSetupTemplate } from '../../lib/setup-template';
import { parseChainRules } from '../../lib/wire-value';
import {
	type TaskNodeButton,
	type TaskNodeChainRules,
	type TaskNodePreview,
	type TaskNodePreviewDraft,
	type TaskNodePreviewLabels,
	type TaskNodeResponseField,
	type TaskNodeSettings,
} from '../../types';
import { TaskNodePreviewApp } from './preview-app';

import './preview-section.css';

const useDiagramStore = defineStore('bizprocdesigner-editor-diagram', {
	state: () => ({ template: { NAME: '' } }),
});

/**
 * Values of the fields of the form the preview shows the task by: the ordinary ones the dialog renders
 * itself, and the value of the constructor of the rules of the chain, which travels through a hidden
 * field of the same form (C2).
 */
type StandardFields = {
	taskName: string,
	taskDescription: string,
	executors: string,
	sequential: boolean,
	chainRules: string,
};

const EMPTY_STANDARD_FIELDS: StandardFields = {
	taskName: '',
	taskDescription: '',
	executors: '',
	sequential: false,
	chainRules: '',
};

const FORM_EVENTS: string[] = ['input', 'change'];

/**
 * The form is read on every keystroke in any of its fields, and the preview is rebuilt from what was
 * read - so a read that changed nothing must leave the values it was built from alone.
 */
function areStandardFieldsEqual(left: StandardFields, right: StandardFields): boolean
{
	return left.taskName === right.taskName
		&& left.taskDescription === right.taskDescription
		&& left.executors === right.executors
		&& left.sequential === right.sequential
		&& left.chainRules === right.chainRules
	;
}

type ComponentThis = {
	fields: TaskNodeResponseField[],
	buttons: TaskNodeButton[],
	fieldsMode: string,
	settings: TaskNodeSettings,
	isShown: boolean,
	isLoading: boolean,
	isReleased: boolean,
	hasPreviewPanel: boolean,
	standard: StandardFields,
	labels: TaskNodePreviewLabels,
	chainRules: TaskNodeChainRules | null,
	draft: TaskNodePreviewDraft,
	preview: TaskNodePreview,
	previewTarget: string,
	loc: (code: string, replacements?: Record<string, string>) => string,
	$nextTick: (callback?: () => void) => Promise<void>,
	readStandardFields: () => void,
	scheduleRead: () => void,
	showPanel: (isShown: boolean) => void,
	onToggle: () => Promise<void>,
	$refs: { container: HTMLElement },
};

/**
 * The switch of the preview of the task and the place the preview is drawn in. The preview belongs to the
 * whole node and not to one of its properties, so it is drawn where an activity of the editor draws one:
 * the panel of the editor to the left of the settings (`#preview-panel`). A settings form opened outside
 * the editor has no such panel, and the preview stays inside the form itself.
 */
// @vue/component
export const TaskNodePreviewSection = {
	name: 'BizprocTaskNodePreviewSection',
	components: {
		BIcon,
		TaskNodePreviewApp,
	},
	mixins: [locMixin],
	props: {
		fields: {
			/** @type TaskNodeResponseField[] */
			type: Array,
			required: true,
		},
		buttons: {
			/** @type TaskNodeButton[] */
			type: Array,
			required: true,
		},
		fieldsMode: {
			type: String,
			required: true,
		},
		settings: {
			/** @type TaskNodeSettings */
			type: Object,
			required: true,
		},
	},
	setup(): Record<string, unknown>
	{
		return { Outline };
	},
	data(): { isShown: boolean, hasPreviewPanel: boolean, standard: StandardFields }
	{
		return {
			isShown: false,
			hasPreviewPanel: false,
			standard: { ...EMPTY_STANDARD_FIELDS },
		};
	},
	computed:
	{
		labels(this: ComponentThis): TaskNodePreviewLabels
		{
			return {
				testValue: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_TEST_VALUE'),
				unnamedField: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELD_UNNAMED'),
				unnamedButton: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_BUTTON_UNNAMED'),
			};
		},
		/**
		 * The structured properties come from the constructors of the open form, the ordinary fields from
		 * the form itself: the preview shows the node as it is configured right now (AC-043).
		 */
		draft(this: ComponentThis): TaskNodePreviewDraft
		{
			return {
				taskName: this.standard.taskName,
				taskDescription: this.standard.taskDescription,
				executors: this.standard.executors,
				fieldsMode: this.fieldsMode,
				responseFields: this.fields,
				buttons: this.buttons,
			};
		},
		/** Outside the sequential mode the node has no chain, and the preview marks no answer. */
		chainRules(this: ComponentThis): TaskNodeChainRules | null
		{
			return this.standard.sequential ? parseChainRules(this.standard.chainRules) : null;
		},
		preview(this: ComponentThis): TaskNodePreview
		{
			return makeTaskPreview(this.draft, this.labels, this.chainRules);
		},
		switchLabel(this: ComponentThis): string
		{
			return this.isShown
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_HIDE')
				: this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_SHOW')
			;
		},
		switchIcon(this: ComponentThis): string
		{
			return this.isShown ? Outline.CROSSED_EYE : Outline.OBSERVER;
		},
		previewTarget(): string
		{
			return `#${PREVIEW_PANEL_ID}`;
		},
		templateName(this: ComponentThis): string
		{
			const pinia = getActivePinia();
			if (!pinia)
			{
				return '';
			}

			return useDiagramStore(pinia).template?.NAME ?? '';
		},
	},
	created(this: ComponentThis): void
	{
		// Guards of the load of the extension of the preview, non-reactive: nothing is drawn by them.
		this.isLoading = false;
		this.isReleased = false;
	},
	mounted(this: ComponentThis): void
	{
		const form = this.$refs.container.closest('form');
		if (form === null)
		{
			return;
		}

		FORM_EVENTS.forEach((eventName: string) => {
			Event.bind(form, eventName, this.scheduleRead);
		});
	},
	beforeUnmount(this: ComponentThis): void
	{
		this.isReleased = true;

		const form = this.$refs.container.closest('form');
		if (form !== null)
		{
			FORM_EVENTS.forEach((eventName: string) => {
				Event.unbind(form, eventName, this.scheduleRead);
			});
		}

		// the panel of the editor belongs to the editor: a form that leaves gives it back closed
		this.showPanel(false);
	},
	methods:
	{
		/**
		 * The hidden field of a constructor is written by its application, so a change of the form reaches
		 * this listener before the new value is in the field: the form is read once the applications of the
		 * form have rendered.
		 */
		scheduleRead(this: ComponentThis): void
		{
			this.$nextTick(this.readStandardFields);
		},
		/**
		 * The name, the description and the executors are ordinary fields the dialog renders itself, so
		 * they are read from the form. The settings panel stays open next to the preview, so they are read
		 * again on every change of the form while the preview is shown.
		 */
		readStandardFields(this: ComponentThis): void
		{
			if (!this.isShown)
			{
				return;
			}

			const container = this.$refs.container;
			// the sequential node takes the executors of every step from the chain and not from the list,
			// and which field of the form says so is named by the dialog itself (C3)
			const sequential = readFormFieldValue(container, this.settings.sequentialProperty)
				=== this.settings.sequentialEnabledValue;

			const standard: StandardFields = {
				taskName: readFormFieldValue(container, TASK_NAME_PROPERTY),
				taskDescription: readFormFieldValue(container, TASK_DESCRIPTION_PROPERTY),
				executors: readFormFieldValue(
					container,
					sequential ? CHAIN_SOURCE_PROPERTY : EXECUTORS_PROPERTY,
				),
				sequential,
				chainRules: readFormFieldValue(container, CHAIN_RULES_PROPERTY),
			};

			if (!areStandardFieldsEqual(this.standard, standard))
			{
				this.standard = standard;
			}
		},
		/** Nothing but the preview is asked for: the editor owns the panel and its geometry. */
		showPanel(this: ComponentThis, isShown: boolean): void
		{
			EventEmitter.emit(PREVIEW_PANEL_EVENT, isShown);
		},
		async onToggle(this: ComponentThis): Promise<void>
		{
			if (this.isShown)
			{
				this.isShown = false;
				this.standard = { ...EMPTY_STANDARD_FIELDS };
				this.showPanel(false);

				return;
			}

			if (this.isLoading)
			{
				return;
			}

			// The fields of the preview come from an extension of their own, fetched on the first open:
			// the settings form opens without it, and the preview is shown whole rather than empty first.
			this.isLoading = true;
			loadSetupTemplate()
				.then(async () => {
					if (this.isReleased)
					{
						return;
					}

					// The editor creates the target panel in response to the event. Wait for that render before
					// mounting the Teleport, just as the setup-template wizard does.
					this.showPanel(true);
					await this.$nextTick();
					this.hasPreviewPanel = document.getElementById(PREVIEW_PANEL_ID) !== null;
					this.isShown = true;
					this.readStandardFields();
				})
				.catch(() => {
					// An extension that did not arrive leaves the preview closed; the form stays usable.
				})
				.finally(() => {
					this.isLoading = false;
				})
			;
		},
		onClose(this: ComponentThis): void
		{
			if (this.isShown)
			{
				this.onToggle();
			}
		},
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
	`,
};
