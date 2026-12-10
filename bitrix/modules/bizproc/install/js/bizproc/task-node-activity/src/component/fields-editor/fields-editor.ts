import { Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
// namespace provider for ui.system.checkbox.vue
import 'ui.system.checkbox';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Text3Xs } from 'ui.system.typography.vue';
import { hint } from 'ui.vue3.directives.hint';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { nextTick } from 'ui.vue3';

import { RESPONSE_FIELD_TYPE_PHRASES } from '../../constants';
import { orderButtons } from '../../lib/buttons';
import {
	addResponseField,
	addResponseFieldOption,
	canAddResponseField,
	canAddResponseFieldOption,
	dependencyError,
	hasEmptyResponseFieldOptionTitles,
	isRequiredForButton,
	isResponseFieldOptionTitleEmpty,
	isSelectResponseField,
	moveResponseField,
	parentCandidates,
	removeResponseField,
	removeResponseFieldOption,
	type ResponseFieldPatch,
	setResponseFieldParent,
	toggleDependencyOption,
	toggleResponseFieldRequirement,
	updateResponseField,
	updateResponseFieldOption,
} from '../../lib/response-fields';
import {
	type TaskNodeButton,
	type TaskNodeResponseField,
	type TaskNodeResponseFieldOption,
	type TaskNodeSettings,
} from '../../types';

import './fields-editor.css';

const MOVE_UP = -1;
const MOVE_DOWN = 1;
const HINT_MAX_WIDTH = 320;
const DEPENDENCY_OPTIONS_PREVIEW_LIMIT = 10;
const NODE_SETTINGS_SAVING_EVENT = 'Bizproc.NodeSettings:nodeSettingsSaving';

type ComponentThis = {
	fields: TaskNodeResponseField[],
	buttons: TaskNodeButton[],
	settings: TaskNodeSettings,
	touchedIds: string[],
	validatedOptionIds: Set<string>,
	validationAnnouncement: string,
	expandedDependencyRows: Record<string, boolean>,
	orderedButtons: TaskNodeButton[],
	canAdd: boolean,
	hasTitleError: (field: TaskNodeResponseField) => boolean,
	optionError: (field: TaskNodeResponseField, option: TaskNodeResponseFieldOption) => string,
	hasListDefault: (field: TaskNodeResponseField) => boolean,
	isSelectField: (field: TaskNodeResponseField) => boolean,
	hasDependency: (field: TaskNodeResponseField) => boolean,
	parents: (field: TaskNodeResponseField) => TaskNodeResponseField[],
	isDependencyRowExpanded: (fieldId: string, parentOptionId: string) => boolean,
	loc: (code: string, replacements?: Record<string, string>) => string,
	$emit: (event: string, fields: TaskNodeResponseField[]) => void,
	$el: HTMLElement,
	onNodeSettingsSaving: (event: BaseEvent) => void,
};

/**
 * The response fields of the task and the matrix that says which answer cannot be given without which
 * field. The order of the cards is the order of the fields in the form the executor sees.
 */
// @vue/component
export const FieldsEditor = {
	name: 'BizprocTaskNodeFieldsEditor',
	components: {
		BIcon,
		BInput,
		Checkbox,
		BxText3Xs: Text3Xs,
	},
	directives: { hint },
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
		settings: {
			/** @type TaskNodeSettings */
			type: Object,
			required: true,
		},
	},
	emits: ['update:fields'],
	setup(): Record<string, unknown>
	{
		return { Outline, CheckboxSize, InputDesign, InputSize, MOVE_UP, MOVE_DOWN };
	},
	data(): {
		touchedIds: string[],
		validatedOptionIds: Set<string>,
		validationAnnouncement: string,
		expandedDependencyRows: Record<string, boolean>,
		}
	{
		return {
			touchedIds: [],
			validatedOptionIds: new Set(),
			validationAnnouncement: '',
			expandedDependencyRows: {},
		};
	},
	computed:
	{
		/** Columns of the matrix follow the order of the buttons in the task, not the order of creation. */
		orderedButtons(this: ComponentThis): TaskNodeButton[]
		{
			return orderButtons(this.buttons);
		},
		fieldTypes(this: ComponentThis): string[]
		{
			return this.settings.responseFieldTypes;
		},
		canAdd(this: ComponentThis): boolean
		{
			return canAddResponseField(this.fields, this.settings);
		},
		addHintOptions(this: ComponentThis): Record<string, unknown> | null
		{
			return this.canAdd
				? null
				: {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_ADD_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.responseFieldsLimit),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
	},
	mounted(this: ComponentThis): void
	{
		EventEmitter.subscribe(NODE_SETTINGS_SAVING_EVENT, this.onNodeSettingsSaving);
	},
	beforeUnmount(this: ComponentThis): void
	{
		EventEmitter.unsubscribe(NODE_SETTINGS_SAVING_EVENT, this.onNodeSettingsSaving);
	},
	methods:
	{
		onNodeSettingsSaving(this: ComponentThis, event: BaseEvent): void
		{
			const form = this.$el.closest('form');
			if (!form?.isConnected)
			{
				return;
			}

			const activityId = form.querySelector<HTMLInputElement>('[name="activity_id"]')?.value ?? '';
			const data = event.getData();
			const formData = Type.isPlainObject(data) ? data.formData : null;
			if (activityId.trim() === ''
				|| !Type.isPlainObject(formData)
				|| !Type.isStringFilled(formData.activity_id)
				|| formData.activity_id !== activityId)
			{
				return;
			}

			this.validatedOptionIds = new Set(this.fields.flatMap((field) => (
				isSelectResponseField(field)
					? field.options.map((option) => `${field.id}:${option.id}`)
					: []
			)));
			if (hasEmptyResponseFieldOptionTitles(this.fields))
			{
				this.validationAnnouncement = '';
				nextTick(() => {
					this.validationAnnouncement = this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE_REQUIRED');
				});
				throw new Error('Empty response field option title.');
			}
			this.validationAnnouncement = '';
		},
		typeTitle(this: ComponentThis, type: string): string
		{
			// Own key only: a type named after a member of `Object.prototype` carries no phrase.
			const phraseCode = Object.hasOwn(RESPONSE_FIELD_TYPE_PHRASES, type)
				? RESPONSE_FIELD_TYPE_PHRASES[type]
				: ''
			;

			return phraseCode ? this.loc(phraseCode) : type;
		},
		/**
		 * A field without a title is refused by the save, so the card says it before the save does. A
		 * freshly added card stays silent until the author leaves the field.
		 */
		hasTitleError(this: ComponentThis, field: TaskNodeResponseField): boolean
		{
			return this.touchedIds.includes(field.id) && field.title.trim() === '';
		},
		titleError(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return this.hasTitleError(field)
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_TITLE_REQUIRED')
				: ''
			;
		},
		/**
		 * A default the card cannot edit: the field was saved with a list of values, which the activity
		 * accepts and the single line of the card does not show. It is kept until the author types their
		 * own value in its place.
		 */
		hasListDefault(this: ComponentThis, field: TaskNodeResponseField): boolean
		{
			return field.defaultValueList !== null;
		},
		isRequired(this: ComponentThis, field: TaskNodeResponseField, buttonId: string): boolean
		{
			return isRequiredForButton(field, buttonId);
		},
		/** A row of the matrix names its button; a button the author has not named yet says so. */
		requirementLabel(this: ComponentThis, button: TaskNodeButton): string
		{
			if (button.title.trim() === '')
			{
				return this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_REQUIRED_FOR_UNNAMED');
			}

			return this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_REQUIRED_FOR', { '#BUTTON#': button.title });
		},
		typeId(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return `bizproc-task-node-field-type-${field.id}`;
		},
		multipleId(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return `bizproc-task-node-field-multiple-${field.id}`;
		},
		requirementId(this: ComponentThis, field: TaskNodeResponseField, buttonId: string): string
		{
			return `bizproc-task-node-field-${field.id}-${buttonId}`;
		},
		isSelectField(this: ComponentThis, field: TaskNodeResponseField): boolean
		{
			return isSelectResponseField(field);
		},
		canAddOption(this: ComponentThis, field: TaskNodeResponseField): boolean
		{
			return canAddResponseFieldOption(field, this.settings);
		},
		optionAddHint(this: ComponentThis, field: TaskNodeResponseField): Record<string, unknown> | null
		{
			return canAddResponseFieldOption(field, this.settings)
				? null
				: {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTIONS_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.responseFieldOptionsLimit),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
		/** A list with no option at all is refused by the save, so the card says it before the save does. */
		optionsError(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return isSelectResponseField(field) && field.options.length === 0
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTIONS_REQUIRED')
				: ''
			;
		},
		optionError(
			this: ComponentThis,
			field: TaskNodeResponseField,
			option: TaskNodeResponseFieldOption,
		): string
		{
			return this.validatedOptionIds.has(`${field.id}:${option.id}`)
				&& isResponseFieldOptionTitleEmpty(option)
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE_REQUIRED')
				: ''
			;
		},
		optionAriaLabel(
			this: ComponentThis,
			field: TaskNodeResponseField,
			option: TaskNodeResponseFieldOption,
		): string
		{
			const label = this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE');
			const error = this.optionError(field, option);

			return error === '' ? label : `${label}. ${error}`;
		},
		/** An option with no title yet is named by the ask for a title: the matrix row has to say something. */
		optionLabel(this: ComponentThis, option: TaskNodeResponseFieldOption): string
		{
			return option.title.trim() === ''
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_FIELD_OPTION_TITLE_REQUIRED')
				: option.title
			;
		},
		/** A field with no title yet is named the way the preview names it. */
		fieldLabel(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return field.title.trim() === ''
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_PREVIEW_FIELD_UNNAMED')
				: field.title
			;
		},
		hasDependency(this: ComponentThis, field: TaskNodeResponseField): boolean
		{
			return field.dependency !== null;
		},
		parents(this: ComponentThis, field: TaskNodeResponseField): TaskNodeResponseField[]
		{
			return parentCandidates(this.fields, field);
		},
		hasParentCandidates(this: ComponentThis, field: TaskNodeResponseField): boolean
		{
			return parentCandidates(this.fields, field).length > 0;
		},
		/** Rows of the matrix: one per option of the parent, in the order the parent holds them. */
		parentOptions(this: ComponentThis, field: TaskNodeResponseField): TaskNodeResponseFieldOption[]
		{
			const dependency = field.dependency;
			if (dependency === null)
			{
				return [];
			}

			const parent = this.fields.find((candidate) => candidate.id === dependency.fieldId);

			return parent ? parent.options : [];
		},
		isLinked(
			this: ComponentThis,
			field: TaskNodeResponseField,
			parentOptionId: string,
			optionId: string,
		): boolean
		{
			return (field.dependency?.map[parentOptionId] ?? []).includes(optionId);
		},
		dependencyOptions(
			this: ComponentThis,
			field: TaskNodeResponseField,
			parentOptionId: string,
		): TaskNodeResponseFieldOption[]
		{
			const options = field.options;

			return this.isDependencyRowExpanded(field.id, parentOptionId)
				? options
				: options.slice(0, DEPENDENCY_OPTIONS_PREVIEW_LIMIT)
			;
		},
		hasHiddenDependencyOptions(
			this: ComponentThis,
			field: TaskNodeResponseField,
			parentOptionId: string,
		): boolean
		{
			return field.options.length > DEPENDENCY_OPTIONS_PREVIEW_LIMIT
				&& !this.isDependencyRowExpanded(field.id, parentOptionId)
			;
		},
		isDependencyRowExpanded(this: ComponentThis, fieldId: string, parentOptionId: string): boolean
		{
			return this.expandedDependencyRows[`${fieldId}:${parentOptionId}`] === true;
		},
		toggleDependencyRow(this: ComponentThis, fieldId: string, parentOptionId: string): void
		{
			const key = `${fieldId}:${parentOptionId}`;
			this.expandedDependencyRows[key] = !this.isDependencyRowExpanded(fieldId, parentOptionId);
		},
		dependencyErrorText(this: ComponentThis, field: TaskNodeResponseField): string
		{
			const phraseCode = dependencyError(field, this.fields);

			return phraseCode === '' ? '' : this.loc(phraseCode);
		},
		onAddOption(this: ComponentThis, fieldId: string): void
		{
			this.validationAnnouncement = '';
			this.$emit('update:fields', addResponseFieldOption(this.fields, fieldId, this.settings));
		},
		onOptionTitle(this: ComponentThis, fieldId: string, optionId: string, title: string): void
		{
			this.validationAnnouncement = '';
			this.$emit('update:fields', updateResponseFieldOption(this.fields, fieldId, optionId, title));
		},
		onRemoveOption(this: ComponentThis, fieldId: string, optionId: string): void
		{
			this.validationAnnouncement = '';
			const key = `${fieldId}:${optionId}`;
			this.validatedOptionIds.delete(key);
			this.$emit('update:fields', removeResponseFieldOption(this.fields, fieldId, optionId));
		},
		/** The link starts on the first candidate: the author changes the parent right below the switch. */
		onToggleDependency(this: ComponentThis, fieldId: string, enabled: boolean): void
		{
			const field = this.fields.find((candidate) => candidate.id === fieldId);
			if (!field)
			{
				return;
			}

			const parentId = enabled ? (parentCandidates(this.fields, field)[0]?.id ?? null) : null;

			this.$emit('update:fields', setResponseFieldParent(this.fields, fieldId, parentId));
		},
		onParent(this: ComponentThis, fieldId: string, parentId: string): void
		{
			this.$emit(
				'update:fields',
				setResponseFieldParent(this.fields, fieldId, parentId === '' ? null : parentId),
			);
		},
		onToggleDependencyOption(
			this: ComponentThis,
			fieldId: string,
			parentOptionId: string,
			optionId: string,
		): void
		{
			this.$emit(
				'update:fields',
				toggleDependencyOption(this.fields, fieldId, parentOptionId, optionId),
			);
		},
		optionId(this: ComponentThis, field: TaskNodeResponseField, optionId: string): string
		{
			return `bizproc-task-node-field-option-${field.id}-${optionId}`;
		},
		defaultId(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return `bizproc-task-node-field-default-${field.id}`;
		},
		dependsOnId(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return `bizproc-task-node-field-depends-on-${field.id}`;
		},
		parentSelectId(this: ComponentThis, field: TaskNodeResponseField): string
		{
			return `bizproc-task-node-field-parent-${field.id}`;
		},
		dependencyId(
			this: ComponentThis,
			field: TaskNodeResponseField,
			parentOptionId: string,
			optionId: string,
		): string
		{
			return `bizproc-task-node-field-dependency-${field.id}-${parentOptionId}-${optionId}`;
		},
		onPatch(this: ComponentThis, fieldId: string, patch: ResponseFieldPatch): void
		{
			this.$emit('update:fields', updateResponseField(this.fields, fieldId, patch, this.settings));
		},
		onTitleBlur(this: ComponentThis, fieldId: string): void
		{
			if (!this.touchedIds.includes(fieldId))
			{
				this.touchedIds.push(fieldId);
			}
		},
		onToggleRequirement(this: ComponentThis, fieldId: string, buttonId: string): void
		{
			this.$emit('update:fields', toggleResponseFieldRequirement(this.fields, fieldId, buttonId));
		},
		onMove(this: ComponentThis, fieldId: string, offset: number): void
		{
			this.$emit('update:fields', moveResponseField(this.fields, fieldId, offset));
		},
		onAdd(this: ComponentThis): void
		{
			this.validationAnnouncement = '';
			this.$emit('update:fields', addResponseField(this.fields, this.settings));
		},
		onRemove(this: ComponentThis, fieldId: string): void
		{
			this.validationAnnouncement = '';
			this.touchedIds = this.touchedIds.filter((id) => id !== fieldId);
			for (const id of this.validatedOptionIds)
			{
				if (id.startsWith(`${fieldId}:`))
				{
					this.validatedOptionIds.delete(id);
				}
			}
			this.$emit('update:fields', removeResponseField(this.fields, fieldId));
		},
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
	`,
};
