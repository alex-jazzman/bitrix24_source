import { Dom, Loc } from 'main.core';
import { Loader } from 'main.loader';
import { type DialogOptions, type Item } from 'ui.entity-selector';
import { BHint } from 'ui.system.hint.vue';
import type { BitrixVueComponentProps, PropType } from 'ui.vue3';
import { markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';

import { isDraftComplete, validateDraft } from '../../feature/validate-rule/validate-rule';
import type { RuleDraftState } from '../../model/rule-draft/rule-draft';
import type { DraftError, DraftErrorField, DraftErrors, Field } from '../../model/rule/types';
import { SelectField } from '../select-field/select-field';
import { ValuesField } from '../values-field/values-field';

import './rule-form.css';

export const RULE_FORM_TABLE_ENTITY_ID = 'biconnector-table';
export const RULE_FORM_FIELD_ENTITY_ID = 'biconnector-table-field';
// Each dialog shows one list: the column of tabs is hidden by this class, as in the other dialogs of the module.
const RULE_FORM_DIALOG_CLASS = 'biconnector-row-rules-form-dialog';

const DESCRIPTION_MAX_LENGTH = 2000;

// One object for every hint: a new object each render would build the hints anew.
// The bubble waits a moment: a cursor that passes over the "?" on its way does not open it.
const HINT_OPTIONS = Object.freeze({ maxWidth: 300, showDelay: 600 });

const REQUIRED_PHRASES: Partial<Record<DraftErrorField, string>> = {
	tableCode: 'BICONNECTOR_ROW_RULES_FORM_ERROR_TABLE',
	fieldCode: 'BICONNECTOR_ROW_RULES_FORM_ERROR_FIELD',
};

type SelectorKey = 'tableSelector' | 'fieldSelector';

/**
 * The form of a rule: a table, then a column of this table, the values and the description.
 * While the draft is incomplete "Save" stays in the Tab order with aria-disabled; pressing it marks what is missing.
 */
export const RuleForm: BitrixVueComponentProps = {
	name: 'BIConnectorRowRulesForm',
	components: {
		BHint,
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
		// The rule is used: its table and column do not change.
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
		'table', 'field', 'values', 'typed', 'description', 'save', 'copy',
		'loading', 'loaded', 'loadError', 'reload', 'saveBlocked',
	],
	setup(): Object
	{
		return {
			descriptionMaxLength: DESCRIPTION_MAX_LENGTH,
			hintOptions: HINT_OPTIONS,
			AirButtonStyle,
			ButtonSize,
			ButtonState,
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
		selectedField(): Field | null
		{
			return this.field?.code === this.draft.fieldCode ? this.field : null;
		},
		isPersonField(): boolean
		{
			return this.selectedField?.isPerson === true;
		},
		shownErrors(): DraftErrors
		{
			const errors: DraftErrors = { ...this.draft.errors };
			const found = validateDraft(this.draft, this.selectedField);
			(Object.keys(found) as DraftErrorField[]).forEach((key) => {
				const error = found[key];
				// Several values on a column of one value come with a stored rule: they are told at once,
				// a missing input only after an attempt to save.
				const isShown = error?.code === 'single_many' || (error?.code === 'required' && this.isMissingShown);
				if (isShown && errors[key] === undefined)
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
		isPersonField(): void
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
		hintAria(labelCode: string): string
		{
			return this.getMessage('BICONNECTOR_ROW_RULES_FORM_HINT_ARIA').replace('#FIELD#', this.getMessage(labelCode));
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
		selectedCode(selector: SelectField | null): string
		{
			const item = selector?.getSelectedItem() ?? null;

			return item ? String(item.getId()) : '';
		},
		createSelector(
			key: SelectorKey,
			container: HTMLElement,
			entity: { id: string, options?: Record<string, string> },
			code: string,
			onChange: (code: string, item: Item | null) => void,
			isLocked: boolean,
			labelId: string,
			isReadonly: boolean = false,
		): void
		{
			this[key]?.destroy();
			this.setSelectorLoading(key, code !== '');
			if (code === '')
			{
				this.setSelectorFailed(key, false);
			}

			const dialogOptions: Omit<DialogOptions, 'targetNode' | 'multiple'> = {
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
							if (this[key] === selector && selector.getSelectedItem() === null)
							{
								onChange('', null);
							}
						});
					},
				},
			};

			const selector = new SelectField({
				dialogOptions,
				placeholder: this.getMessage('BICONNECTOR_ROW_RULES_FORM_SELECT'),
				labelId,
				dataTestId: `biconnector-row-rules-form-${key}`,
				// A fixed choice is read-only rather than locked: a locked field is inert, unheard by a reader.
				readonly: isReadonly,
			});

			Dom.clean(container);
			selector.renderTo(container);
			if (isLocked)
			{
				selector.lock();
			}

			// The field stays out of the reactive state: its private fields break through the proxy of Vue.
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
				this.elementId('table-label'),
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
				this.elementId('field-label'),
				this.isFieldLocked || this.isReadOnly,
			);
			this.applyA11y();
		},
		toggleLocked(isLocked: boolean): void
		{
			const lock = (selector: SelectField | null, locked: boolean): void => {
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

			if (this.$refs.values?.commitTyped() === false)
			{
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
			const describe = (nodes: Array<HTMLElement | null>, key: DraftErrorField, hints: string[] = []): void => {
				const hasError = this.errorOf(key) !== null;
				const describedBy = [...(hasError ? [this.elementId(`${key}-error`)] : []), ...hints].join(' ');
				nodes.forEach((node) => {
					Dom.attr(node, {
						'aria-invalid': hasError ? 'true' : null,
						'aria-describedby': describedBy === '' ? null : describedBy,
					});
				});
			};

			const selectorNodes = (selector: SelectField | null): Array<HTMLElement | null> => {
				return selector === null ? [] : [selector.getControl()];
			};

			describe(selectorNodes(this.tableSelector), 'tableCode');
			const fieldHints: string[] = this.isPersonField ? [this.elementId('field-hint')] : [];
			describe(selectorNodes(this.fieldSelector), 'fieldCode', fieldHints);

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
			<p
				v-if="draft.id === null"
				class="biconnector-row-rules-form__intro"
				data-testid="biconnector-row-rules-form-intro"
			>{{ getMessage('BICONNECTOR_ROW_RULES_FORM_INTRO') }}</p>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('tableCode') !== null }"
				role="group"
				:aria-labelledby="elementId('table-label')"
				data-testid="biconnector-row-rules-form-table"
			>
				<div class="biconnector-row-rules-form__label-row">
					<span :id="elementId('table-label')" class="biconnector-row-rules-form__label">
						{{ getMessage('BICONNECTOR_ROW_RULES_FORM_TABLE') }}
					</span>
					<BHint :tooltipOptions="hintOptions" :ariaLabel="hintAria('BICONNECTOR_ROW_RULES_FORM_TABLE')">
						{{ getMessage('BICONNECTOR_ROW_RULES_FORM_TABLE_HINT') }}
					</BHint>
				</div>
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
				<div class="biconnector-row-rules-form__label-row">
					<span :id="elementId('field-label')" class="biconnector-row-rules-form__label">
						{{ getMessage('BICONNECTOR_ROW_RULES_FORM_FIELD') }}
					</span>
					<BHint :tooltipOptions="hintOptions" :ariaLabel="hintAria('BICONNECTOR_ROW_RULES_FORM_FIELD')">
						{{ getMessage('BICONNECTOR_ROW_RULES_FORM_FIELD_HINT') }}
					</BHint>
				</div>
				<div ref="fieldSelector"></div>
				<div
					v-if="isPersonField"
					:id="elementId('field-hint')"
					class="biconnector-row-rules-form__hint"
				>
					<div data-testid="biconnector-row-rules-form-field-person-hint">
						{{ getMessage('BICONNECTOR_ROW_RULES_FIELD_PERSON_HINT') }}
					</div>
				</div>
				<div
					v-if="errorOf('fieldCode') !== null"
					:id="elementId('fieldCode-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-field-error"
				>{{ errorText('fieldCode') }}</div>
			</div>
			<ValuesField
				ref="values"
				:field="selectedField"
				:values="draft.values"
				:error="errorOf('values')"
				:disabled="saving || isReadOnly"
				@update:values="$emit('values', $event)"
				@update:typed="$emit('typed', $event)"
			/>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('description') !== null }"
			>
				<div class="biconnector-row-rules-form__label-row">
					<label :for="elementId('description')" class="biconnector-row-rules-form__label">
						{{ getMessage('BICONNECTOR_ROW_RULES_FORM_DESCRIPTION') }}
					</label>
					<BHint :tooltipOptions="hintOptions" :ariaLabel="hintAria('BICONNECTOR_ROW_RULES_FORM_DESCRIPTION')">
						{{ getMessage('BICONNECTOR_ROW_RULES_FORM_DESCRIPTION_HINT') }}
					</BHint>
				</div>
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
