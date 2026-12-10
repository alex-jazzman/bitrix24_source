import { Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Text3Xs, TextSm } from 'ui.system.typography.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { applyDependencies } from '../../lib/preview';
import { getSetupTemplate, type SetupTemplateApi } from '../../lib/setup-template';
import { type TaskNodePreview, type TaskNodePreviewField } from '../../types';

import './preview-app.css';

/** The fields of the preview are shown by nothing but their own values, so nothing is invalid. */
const NO_ERRORS: Readonly<Record<string, string>> = Object.freeze({});

type ComponentThis = {
	preview: TaskNodePreview,
	templateName: string,
	chainContinueTitle: string,
	livePreview: TaskNodePreview,
	formValues: Record<string, string | string[]>,
	highlightedButtonId: string,
	setupTemplate: SetupTemplateApi | null,
	loc: (code: string, replacements?: Record<string, string>) => string,
	onConstantUpdate: (fieldId: string, value: unknown) => void,
	$emit: (event: string) => void,
	isFieldHighlighted: (field: TaskNodePreviewField) => boolean,
	isPickerRow: (event: Event) => boolean,
	suppressActivation: (event: Event) => void,
};

/**
 * The task as its executor would see it, drawn from the draft of the open settings form - the settings
 * not saved yet included (AC-043). It is a picture and not the form: nothing here reads or writes the
 * server (AC-041), the answers are inert (AC-042) and the data of the document is replaced by test
 * values (AC-044). A configuration that is not finished shows the part that exists, and the part that is
 * missing is named as missing (ERR-013).
 */
// @vue/component
export const TaskNodePreviewApp = {
	name: 'BizprocTaskNodePreviewApp',
	components: {
		BIcon,
		BxText3Xs: Text3Xs,
		BxTextSm: TextSm,
	},
	mixins: [locMixin],
	props: {
		preview: {
			/** @type TaskNodePreview */
			type: Object,
			required: true,
		},
		templateName: {
			type: String,
			default: '',
		},
	},
	emits: ['close'],
	setup(): Record<string, unknown>
	{
		// The fields are rendered by the executor form of `bizproc.setup-template`: the section that
		// opens the preview loads it first, so it is here by the time the preview is drawn.
		return { Outline, errors: NO_ERRORS, setupTemplate: getSetupTemplate() };
	},
	data(this: ComponentThis): { highlightedButtonId: string, formValues: Record<string, string | string[]> }
	{
		return {
			// Answer the author is pointing at: the fields it cannot be given without are marked while
			// it is hovered or focused (AC-046).
			highlightedButtonId: '',
			// Values the fields are shown with: the defaults of the configuration until the author
			// answers a field of a link right here.
			formValues: { ...this.preview.formData },
		};
	},
	computed:
	{
		/**
		 * The answer that hands the task to the next step of the chain (C2). Named under the answers and
		 * not on the button itself: the answers of the task are a row of buttons, and a caption inside one
		 * of them would read as a part of its title.
		 */
		chainContinueTitle(this: ComponentThis): string
		{
			return this.preview.buttons.find((button) => button.isChainContinue)?.title ?? '';
		},
		/**
		 * The same preview with the links applied (RULE-01): it is rebuilt on every answer, so a value
		 * chosen in a parent list reaches its child at once.
		 */
		livePreview(this: ComponentThis): TaskNodePreview
		{
			return applyDependencies(this.preview, this.formValues);
		},
	},
	watch:
	{
		// the preview is rebuilt on every keystroke of the settings form, and the values follow it
		preview(this: ComponentThis, rebuilt: TaskNodePreview): void
		{
			this.formValues = { ...rebuilt.formData };
		},
	},
	methods:
	{
		/**
		 * An answer given in the preview: only a field of a link takes it, everything else stays a
		 * picture. The value is written over the state the links left, so a value dropped by a change of
		 * the parent does not come back.
		 */
		onConstantUpdate(this: ComponentThis, fieldId: string, value: unknown): void
		{
			const field = this.livePreview.fields.find((item) => item.id === fieldId);
			if (field?.isInteractive !== true)
			{
				return;
			}

			this.formValues = {
				...this.livePreview.formData,
				[fieldId]: Array.isArray(value) ? value.map(String) : String(value),
			};
		},
		isFieldHighlighted(this: ComponentThis, field: TaskNodePreviewField): boolean
		{
			return this.highlightedButtonId !== ''
				&& field.requiredForButtons.includes(this.highlightedButtonId)
			;
		},
		selectValue(this: ComponentThis, field: TaskNodePreviewField): string | string[]
		{
			const value = this.livePreview.formData[field.id];

			if (field.item.multiple)
			{
				return Array.isArray(value) ? value : (value ? [value] : []);
			}

			return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
		},
		onSelectChange(this: ComponentThis, field: TaskNodePreviewField, event: Event): void
		{
			const select = event.target as HTMLSelectElement;
			const value = field.item.multiple
				? [...select.selectedOptions].map((option) => option.value)
				: select.value
			;

			this.onConstantUpdate(field.id, value);
		},
		fieldClassNames(this: ComponentThis, field: TaskNodePreviewField): Record<string, boolean>
		{
			return {
				'bizproc-task-node-preview__field': true,
				'--highlighted': this.isFieldHighlighted(field),
				'--unnamed': field.isTitleMissing,
			};
		},
		highlightButton(this: ComponentThis, buttonId: string): void
		{
			this.highlightedButtonId = buttonId;
		},
		clearHighlight(this: ComponentThis): void
		{
			this.highlightedButtonId = '';
		},
		onClose(this: ComponentThis): void
		{
			this.$emit('close');
		},
		/**
		 * The preview is a picture of the form, not the form itself, but `disabled` is not declared by the
		 * field chain of `FormElement` and only lands on the row element. A date or time field carries a
		 * real picker, so activating its row would open the picker and change the shown value. Only such a
		 * row is caught - the same reasoning as in the preview of `bizproc.setup-template-activity`, whose
		 * fields these are.
		 */
		isPickerRow(this: ComponentThis, event: Event): boolean
		{
			const rowSelector = this.setupTemplate?.PICKER_ROW_SELECTOR ?? '';

			return rowSelector !== ''
				&& Type.isElementNode(event.target)
				&& Type.isDomNode((event.target as HTMLElement).closest(rowSelector))
			;
		},
		suppressActivation(this: ComponentThis, event: Event): void
		{
			if (!this.isPickerRow(event))
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
		},
		suppressKeyActivation(this: ComponentThis, event: KeyboardEvent): void
		{
			if (this.setupTemplate?.isPickerOpenKey(event) === true)
			{
				this.suppressActivation(event);
			}
		},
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
	`,
};
