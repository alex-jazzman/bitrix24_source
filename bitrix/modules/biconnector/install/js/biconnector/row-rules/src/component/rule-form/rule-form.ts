import { Dom, Loc } from 'main.core';
import { Loader } from 'main.loader';
import { TagSelector, type DialogOptions, type Item, type TagSelectorOptions } from 'ui.entity-selector';
import { RadioButton, RadioButtonSize } from 'ui.system.radiobutton.vue';
import 'ui.system.radiobutton';
import type { BitrixVueComponentProps, PropType } from 'ui.vue3';
import { markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';

import { isDraftComplete, validateDraft } from '../../feature/validate-rule/validate-rule';
import type { RuleDraftState } from '../../model/rule-draft/rule-draft';
import type { DraftError, DraftErrorField, DraftErrors, Field, RuleOperator } from '../../model/rule/types';
import { ValuesField } from '../values-field/values-field';

import './rule-form.css';

export const RULE_FORM_TABLE_ENTITY_ID = 'biconnector-table';
export const RULE_FORM_FIELD_ENTITY_ID = 'biconnector-table-field';
// Each dialog shows one list: the column of tabs is hidden by this class, as in the other dialogs of the module.
const RULE_FORM_DIALOG_CLASS = 'biconnector-row-rules-form-dialog';

const DESCRIPTION_MAX_LENGTH = 2000;

const OPERATORS: ReadonlyArray<{ id: RuleOperator, phrase: string }> = [
	{ id: 'equal', phrase: 'BICONNECTOR_ROW_RULES_OPERATOR_EQUAL' },
	{ id: 'in', phrase: 'BICONNECTOR_ROW_RULES_OPERATOR_IN' },
];

const REQUIRED_PHRASES: Partial<Record<DraftErrorField, string>> = {
	tableCode: 'BICONNECTOR_ROW_RULES_FORM_ERROR_TABLE',
	fieldCode: 'BICONNECTOR_ROW_RULES_FORM_ERROR_FIELD',
	operator: 'BICONNECTOR_ROW_RULES_FORM_ERROR_OPERATOR',
};

type SelectorKey = 'tableSelector' | 'fieldSelector';

/**
 * The form of a rule: a table, then a column of this table, the operator, the values and the description.
 * While the draft is incomplete "Save" stays in the Tab order with aria-disabled; pressing it marks what is missing.
 */
export const RuleForm: BitrixVueComponentProps = {
	name: 'BIConnectorRowRulesForm',
	components: {
		RadioButton,
		UiButton,
		ValuesField,
	},
	props: {
		draft: {
			type: Object as PropType<RuleDraftState>,
			required: true,
		},
		// The descriptor of the chosen column, taken from the item of the column provider.
		field: {
			type: Object as PropType<Field | null>,
			default: null,
		},
		saving: {
			type: Boolean,
			default: false,
		},
		// The table is given by the place the rule is made from and cannot be changed.
		isTableLocked: {
			type: Boolean,
			default: false,
		},
		// The rule is used: its table, column and operator do not change.
		isFieldLocked: {
			type: Boolean,
			default: false,
		},
		// The rule is used and the user may not edit table rights: it is shown with "Create a copy" instead of "Save".
		isReadOnly: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'table', 'field', 'operator', 'values', 'description', 'save', 'copy',
		'loading', 'loaded', 'loadError', 'reload', 'saveBlocked',
	],
	setup(): Object
	{
		return {
			operators: OPERATORS,
			descriptionMaxLength: DESCRIPTION_MAX_LENGTH,
			AirButtonStyle,
			ButtonSize,
			ButtonState,
			RadioButtonSize,
		};
	},
	data(): Object
	{
		return {
			tableSelector: null,
			fieldSelector: null,
			isMissingShown: false,
			// Selectors still loading the chosen item from the server: until then they show no choice.
			loadingSelectors: [],
			// Selectors whose chosen item the server did not give: the rule is not saved without it.
			failedSelectors: [],
		};
	},
	computed: {
		isLoading(): boolean
		{
			return this.loadingSelectors.length > 0;
		},
		isLoadFailed(): boolean
		{
			return this.failedSelectors.length > 0;
		},
		canSave(): boolean
		{
			return this.isComplete && !this.isLoadFailed;
		},
		idPrefix(): string
		{
			return `biconnector-row-rules-form-${this.$.uid}`;
		},
		isComplete(): boolean
		{
			return isDraftComplete(this.draft);
		},
		isOperatorDisabled(): boolean
		{
			return this.saving || this.isFieldLocked || this.isReadOnly;
		},
		selectedField(): Field | null
		{
			return this.field?.code === this.draft.fieldCode ? this.field : null;
		},
		shownErrors(): DraftErrors
		{
			const errors: DraftErrors = { ...this.draft.errors };
			if (!this.isMissingShown)
			{
				return errors;
			}

			const missing = validateDraft(this.draft, this.selectedField);
			(Object.keys(missing) as DraftErrorField[]).forEach((key) => {
				const error = missing[key];
				if (error?.code === 'required' && errors[key] === undefined)
				{
					errors[key] = error;
				}
			});

			return errors;
		},
	},
	watch: {
		'draft.tableCode': function(code: string): void {
			if (this.selectedCode(this.tableSelector) !== code)
			{
				this.queueRender('tableSelector');
			}

			this.queueRender('fieldSelector');
		},
		'draft.fieldCode': function(code: string): void {
			if (this.selectedCode(this.fieldSelector) !== code)
			{
				this.queueRender('fieldSelector');
			}
		},
		saving(saving: boolean): void
		{
			this.toggleLocked(saving);
		},
		isFieldLocked(): void
		{
			this.queueRender('tableSelector', 'fieldSelector');
		},
		isReadOnly(): void
		{
			this.queueRender('tableSelector', 'fieldSelector');
		},
		shownErrors(): void
		{
			this.$nextTick(() => this.applyA11y());
		},
		isComplete(): void
		{
			this.$nextTick(() => this.applyA11y());
		},
		isLoading(isLoading: boolean): void
		{
			if (isLoading)
			{
				this.$nextTick(() => this.showLoader());
				this.$emit('loading');

				return;
			}

			this.$nextTick(() => this.$emit('loaded'));
		},
		canSave(): void
		{
			this.$nextTick(() => this.applyA11y());
		},
	},
	created(): void
	{
		// A draft changes several of its parts at once: each selector is rendered, and loads, once for them.
		this.renderQueue = new Set();
	},
	mounted(): void
	{
		this.renderTableSelector();
		this.renderFieldSelector();
		this.applyA11y();
		if (this.isLoading)
		{
			this.$nextTick(() => this.showLoader());
		}
	},
	beforeUnmount(): void
	{
		this.tableSelector?.getDialog()?.destroy();
		this.fieldSelector?.getDialog()?.destroy();
	},
	methods: {
		getMessage(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		elementId(name: string): string
		{
			return `${this.idPrefix}-${name}`;
		},
		errorOf(key: DraftErrorField): DraftError | null
		{
			return this.shownErrors[key] ?? null;
		},
		errorText(key: DraftErrorField): string
		{
			const error: DraftError | null = this.errorOf(key);
			if (error === null)
			{
				return '';
			}

			if (error.code === 'server')
			{
				return error.message ?? '';
			}

			const phrase = REQUIRED_PHRASES[key];

			return phrase ? this.getMessage(phrase) : (error.message ?? '');
		},
		selectedCode(selector: TagSelector | null): string
		{
			const [tag] = selector?.getTags() ?? [];

			return tag ? String(tag.getId()) : '';
		},
		createSelector(
			key: SelectorKey,
			container: HTMLElement,
			entity: { id: string, options?: Record<string, string> },
			code: string,
			onChange: (code: string, item: Item | null) => void,
			isLocked: boolean,
			isReadonly: boolean = false,
		): void
		{
			this[key]?.getDialog()?.destroy();
			this.setSelectorLoading(key, code !== '');
			if (code === '')
			{
				this.setSelectorFailed(key, false);
			}

			const dialogOptions: Omit<DialogOptions, 'targetNode'> = {
				id: this.elementId(`${key}-dialog`),
				dropdownMode: true,
				enableSearch: true,
				width: 400,
				height: 300,
				popupOptions: { className: RULE_FORM_DIALOG_CLASS },
				preselectedItems: code === '' ? [] : [[entity.id, code]],
				entities: [{ ...entity, dynamicLoad: true, dynamicSearch: true }],
				events: {
					// A preselected item is selected without events: its descriptor is taken once the dialog loads it.
					onLoad: (event): void => {
						if (this[key] === selector)
						{
							this.setSelectorLoading(key, false);
							this.setSelectorFailed(key, false);
						}

						// The dialog unlocks its selector once loaded, whatever locked it.
						this.toggleLocked(this.saving);
						const [item] = event.getTarget().getSelectedItems();
						if (item)
						{
							onChange(String(item.getId()), item);
						}
					},
					onLoadError: (): void => {
						if (this[key] === selector)
						{
							this.setSelectorLoading(key, false);
							this.setSelectorFailed(key, code !== '');
							this.$emit('loadError');
						}
					},
					'Item:onSelect': (event): void => {
						const { item } = event.getData();
						onChange(String(item.getId()), item);
					},
					'Item:onDeselect': (): void => {
						// In the single mode a new choice deselects the previous item first.
						setTimeout(() => {
							if (this[key] === selector && (selector.getDialog()?.getSelectedItems().length ?? 0) === 0)
							{
								onChange('', null);
							}
						});
					},
				},
			};
			const options: TagSelectorOptions = {
				multiple: false,
				addButtonCaption: this.getMessage('BICONNECTOR_ROW_RULES_FORM_SELECT'),
				addButtonCaptionMore: this.getMessage('BICONNECTOR_ROW_RULES_FORM_CHANGE'),
				dialogOptions: dialogOptions as DialogOptions,
				// A fixed choice is read-only rather than locked: a locked selector is inert, unheard by a reader.
				readonly: isReadonly,
			};

			const selector = new TagSelector(options);
			// The option `locked` renders the button before the caption is set, so the selector is locked afterwards.
			if (isLocked)
			{
				selector.lock();
			}

			Dom.clean(container);
			selector.renderTo(container);

			// The selector stays out of the reactive state: its private fields break through the proxy of Vue.
			this[key] = markRaw(selector);
		},
		setSelectorLoading(key: SelectorKey, isLoading: boolean): void
		{
			const others = this.loadingSelectors.filter((loading: SelectorKey) => loading !== key);
			this.loadingSelectors = isLoading ? [...others, key] : others;
		},
		queueRender(...keys: SelectorKey[]): void
		{
			const isScheduled = this.renderQueue.size > 0;
			keys.forEach((key: SelectorKey) => this.renderQueue.add(key));
			if (isScheduled)
			{
				return;
			}

			this.$nextTick(() => {
				const queued: Set<SelectorKey> = this.renderQueue;
				this.renderQueue = new Set();
				if (this.$.isUnmounted)
				{
					return;
				}

				if (queued.has('tableSelector'))
				{
					this.renderTableSelector();
				}

				if (queued.has('fieldSelector'))
				{
					this.renderFieldSelector();
				}
			});
		},
		setSelectorFailed(key: SelectorKey, isFailed: boolean): void
		{
			const others = this.failedSelectors.filter((failed: SelectorKey) => failed !== key);
			this.failedSelectors = isFailed ? [...others, key] : others;
		},
		// Loads again the chosen items the server did not give.
		reloadFailed(): void
		{
			const failed = [...this.failedSelectors];
			if (failed.includes('tableSelector'))
			{
				this.renderTableSelector();
			}

			if (failed.includes('fieldSelector'))
			{
				this.renderFieldSelector();
			}
		},
		showLoader(): void
		{
			const target = this.$refs.loader;
			if (target instanceof HTMLElement && !target.hasChildNodes())
			{
				void new Loader({ target, size: 40 }).show();
			}
		},
		renderTableSelector(): void
		{
			this.createSelector(
				'tableSelector',
				this.$refs.tableSelector,
				{ id: RULE_FORM_TABLE_ENTITY_ID },
				this.draft.tableCode,
				(next: string) => {
					if (next !== this.draft.tableCode)
					{
						this.$emit('table', next);
					}
				},
				this.saving,
				this.isTableLocked || this.isFieldLocked || this.isReadOnly,
			);
			this.applyA11y();
		},
		renderFieldSelector(): void
		{
			const tableCode: string = this.draft.tableCode;
			this.createSelector(
				'fieldSelector',
				this.$refs.fieldSelector,
				{ id: RULE_FORM_FIELD_ENTITY_ID, options: { tableCode } },
				tableCode === '' ? '' : this.draft.fieldCode,
				(next: string, item: Item | null) => {
					// The column provider describes the column in the custom data of its item.
					const descriptor = item === null ? null : {
						...Object.fromEntries(item.getCustomData()),
						code: next,
						name: String(item.getTitle()),
					};
					this.$emit('field', next, descriptor);
				},
				this.saving || tableCode === '',
				this.isFieldLocked || this.isReadOnly,
			);
			this.applyA11y();
		},
		toggleLocked(isLocked: boolean): void
		{
			const lock = (selector: TagSelector | null, locked: boolean): void => {
				if (locked)
				{
					selector?.lock();
				}
				else
				{
					selector?.unlock();
				}
			};

			lock(this.tableSelector, isLocked);
			lock(this.fieldSelector, isLocked || this.draft.tableCode === '');
		},
		selectOperator(operator: RuleOperator): void
		{
			if (this.draft.operator !== operator && !this.isOperatorDisabled)
			{
				this.$emit('operator', operator);
			}
		},
		copy(): void
		{
			this.$emit('copy');
		},
		save(): void
		{
			if (this.saving || this.isReadOnly || this.isLoading)
			{
				return;
			}

			if (this.isLoadFailed)
			{
				this.$emit('saveBlocked', this.getMessage('BICONNECTOR_ROW_RULES_FORM_LOAD_ERROR'));

				return;
			}

			if (!this.isComplete)
			{
				this.isMissingShown = true;

				return;
			}

			this.$emit('save');
		},
		saveButtonNode(): HTMLElement | null
		{
			return this.$refs.saveButton?.button?.getContainer() ?? null;
		},
		// Selectors and the button of the platform render their own nodes, so the links to errors are set on them.
		applyA11y(): void
		{
			const describe = (nodes: Array<HTMLElement | null>, key: DraftErrorField): void => {
				const hasError = this.errorOf(key) !== null;
				nodes.forEach((node) => {
					Dom.attr(node, {
						'aria-invalid': hasError ? 'true' : null,
						'aria-describedby': hasError ? this.elementId(`${key}-error`) : null,
					});
				});
			};

			const selectorNodes = (selector: TagSelector | null): Array<HTMLElement | null> => {
				return selector === null ? [] : [selector.getTextBox(), selector.getAddButtonLink()];
			};

			describe(selectorNodes(this.tableSelector), 'tableCode');
			describe(selectorNodes(this.fieldSelector), 'fieldCode');

			let saveHint: string | null = null;
			if (this.isLoadFailed)
			{
				saveHint = this.elementId('load-error');
			}
			else if (!this.isComplete)
			{
				saveHint = this.elementId('save-hint');
			}

			Dom.attr(this.saveButtonNode(), {
				'aria-disabled': this.canSave ? null : 'true',
				'aria-describedby': saveHint,
			});
		},
	},
	// language=Vue
	template: `
		<div
			class="biconnector-row-rules-form"
			:class="{ '--loading': isLoading }"
			:aria-busy="isLoading ? 'true' : null"
			:inert="isLoading ? true : null"
			data-testid="biconnector-row-rules-form"
		>
			<div
				v-if="isLoading"
				ref="loader"
				class="biconnector-row-rules-form__loader"
				data-testid="biconnector-row-rules-form-loader"
			></div>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('tableCode') !== null }"
				role="group"
				:aria-labelledby="elementId('table-label')"
				data-testid="biconnector-row-rules-form-table"
			>
				<span :id="elementId('table-label')" class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_TABLE') }}
				</span>
				<div ref="tableSelector"></div>
				<div
					v-if="errorOf('tableCode') !== null"
					:id="elementId('tableCode-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-table-error"
				>{{ errorText('tableCode') }}</div>
			</div>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('fieldCode') !== null }"
				role="group"
				:aria-labelledby="elementId('field-label')"
				data-testid="biconnector-row-rules-form-field"
			>
				<span :id="elementId('field-label')" class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_FIELD') }}
				</span>
				<div ref="fieldSelector"></div>
				<div
					v-if="errorOf('fieldCode') !== null"
					:id="elementId('fieldCode-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-field-error"
				>{{ errorText('fieldCode') }}</div>
			</div>
			<fieldset
				class="biconnector-row-rules-form__field biconnector-row-rules-form__operators"
				:class="{ '--invalid': errorOf('operator') !== null }"
				data-testid="biconnector-row-rules-form-operator"
			>
				<legend class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_OPERATOR') }}
				</legend>
				<div class="biconnector-row-rules-form__options">
					<div v-for="operator in operators" :key="operator.id" class="biconnector-row-rules-form__option">
						<RadioButton
							:id="elementId('operator-' + operator.id)"
							:group="elementId('operator')"
							:modelValue="draft.operator === operator.id"
							:disabled="isOperatorDisabled"
							:size="RadioButtonSize.Md"
							:aria-invalid="errorOf('operator') === null ? null : 'true'"
							:aria-describedby="errorOf('operator') === null ? null : elementId('operator-error')"
							:data-operator="operator.id"
							@update:modelValue="selectOperator(operator.id)"
						/>
						<label :for="elementId('operator-' + operator.id)">{{ getMessage(operator.phrase) }}</label>
					</div>
				</div>
				<div
					v-if="errorOf('operator') !== null"
					:id="elementId('operator-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-operator-error"
				>{{ errorText('operator') }}</div>
			</fieldset>
			<ValuesField
				:field="selectedField"
				:values="draft.values"
				:error="errorOf('values')"
				:disabled="saving || isReadOnly"
				@update:values="$emit('values', $event)"
			/>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('description') !== null }"
			>
				<label :for="elementId('description')" class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_DESCRIPTION') }}
				</label>
				<textarea
					:id="elementId('description')"
					class="biconnector-row-rules-form__description"
					rows="3"
					:maxlength="descriptionMaxLength"
					:value="draft.description"
					:disabled="saving"
					:readonly="isReadOnly"
					:aria-invalid="errorOf('description') === null ? null : 'true'"
					:aria-describedby="errorOf('description') === null ? null : elementId('description-error')"
					data-testid="biconnector-row-rules-form-description"
					@input="$emit('description', $event.target.value)"
				></textarea>
				<div
					v-if="errorOf('description') !== null"
					:id="elementId('description-error')"
					class="biconnector-row-rules-form__error"
				>{{ errorText('description') }}</div>
			</div>
			<div
				v-if="isLoadFailed"
				class="biconnector-row-rules-form__load-error"
				data-testid="biconnector-row-rules-form-load-error"
			>
				<span
					:id="elementId('load-error')"
					class="biconnector-row-rules-form__error"
				>{{ getMessage('BICONNECTOR_ROW_RULES_FORM_LOAD_ERROR') }}</span>
				<UiButton
					:dataset="{ testid: 'biconnector-row-rules-form-reload' }"
					:text="getMessage('BICONNECTOR_ROW_RULES_STATE_RETRY')"
					:size="ButtonSize.SMALL"
					:style="AirButtonStyle.OUTLINE"
					@click="$emit('reload')"
				/>
			</div>
			<div class="biconnector-row-rules-form__footer">
				<UiButton
					v-if="isReadOnly"
					:dataset="{ testid: 'biconnector-row-rules-form-copy' }"
					:text="getMessage('BICONNECTOR_ROW_RULES_FORM_COPY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="copy"
				/>
				<UiButton
					v-else
					ref="saveButton"
					:dataset="{ testid: 'biconnector-row-rules-form-save' }"
					:text="getMessage('BICONNECTOR_ROW_RULES_FORM_SAVE')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					:state="canSave ? null : ButtonState.DISABLED"
					:loading="saving"
					@click="save"
				/>
				<span :id="elementId('save-hint')" class="biconnector-row-rules-form__hidden">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_SAVE_HINT_ARIA') }}
				</span>
			</div>
		</div>
	`,
};
