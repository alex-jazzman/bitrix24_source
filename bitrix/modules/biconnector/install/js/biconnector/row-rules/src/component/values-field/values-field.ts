import { Dom, Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { TagSelector, type DialogOptions, type TagItem, type TagSelectorOptions } from 'ui.entity-selector';
import type { BitrixVueComponentProps, PropType } from 'ui.vue3';
import { markRaw } from 'ui.vue3';

import { constantCanon, isConstantValid, normalizeConstant } from '../../feature/validate-rule/validate-rule';
import type { DraftError, Field, FieldKind, FieldType, RuleValue } from '../../model/rule/types';

import './values-field.css';

export const VALUES_TOKEN_ENTITY_ID = 'biconnector-row-rules-token';
export const VALUES_TOKEN_TAB_ID = 'biconnector-row-rules-tokens';
export const VALUES_CONSTANT_ENTITY_ID = 'biconnector-row-rules-constant';
export const VALUES_USER_ENTITY_ID = 'user';
export const VALUES_STRUCTURE_NODE_ENTITY_ID = 'structure-node';

const INVALID_TAG_CLASS = '--invalid';
const TAG_CONTENT_SELECTOR = '.ui-tag-selector-tag-content';

type TagItemOptions = NonNullable<TagSelectorOptions['items']>[number];
type EntityOptions = NonNullable<DialogOptions['entities']>[number];

const INVALID_PHRASES: Record<FieldType, string> = {
	int: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_INT',
	double: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_DOUBLE',
	date: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_DATE',
	datetime: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_DATETIME',
	string: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_STRING',
};

const KIND_ENTITIES: Partial<Record<FieldKind, EntityOptions>> = {
	employee: {
		id: VALUES_USER_ENTITY_ID,
		options: { inviteEmployeeLink: false, intranetUsersOnly: true },
	},
	// The constant of a department is the ID of an HR structure node, as the server expects it.
	department: {
		id: VALUES_STRUCTURE_NODE_ENTITY_ID,
		options: { selectMode: 'departmentsOnly', allowSelectRootDepartment: true },
	},
};

function constantEntityOf(field: Field): string
{
	return KIND_ENTITIES[field.kind]?.id ?? VALUES_CONSTANT_ENTITY_ID;
}

function valueKey(value: RuleValue): string
{
	return value.type === 'token' ? `token:${value.code}` : `constant:${value.value}`;
}

function tagToValue(tag: TagItem): RuleValue
{
	const id = String(tag.getId());
	const title = tag.getTitle() || id;

	return tag.getEntityId() === VALUES_TOKEN_ENTITY_ID
		? { type: 'token', code: id, title }
		: { type: 'constant', value: id, title };
}

// The entities of the portal keep numeric IDs: a tag of a stored constant has to match the item of the dialog.
function constantTagId(value: string, entityId: string): string | number
{
	if (entityId !== VALUES_CONSTANT_ENTITY_ID && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))
	{
		return Number(value);
	}

	return value;
}

/**
 * Constants and tokens of a rule in one TagSelector. Tokens come from the field description with the titles
 * of the server; employees and departments are chosen from the portal, the other kinds are typed by hand.
 */
export const ValuesField: BitrixVueComponentProps = {
	name: 'BIConnectorRowRulesValuesField',
	props: {
		field: {
			type: Object as PropType<Field | null>,
			default: null,
		},
		values: {
			type: Array as PropType<RuleValue[]>,
			required: true,
		},
		error: {
			type: Object as PropType<DraftError | null>,
			default: null,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:values'],
	data(): Object
	{
		return {
			selector: null,
			inputError: '',
		};
	},
	computed: {
		idPrefix(): string
		{
			return `biconnector-row-rules-values-${this.$.uid}`;
		},
		labelId(): string
		{
			return `${this.idPrefix}-label`;
		},
		errorId(): string
		{
			return `${this.idPrefix}-error`;
		},
		isManual(): boolean
		{
			const field: Field | null = this.field;

			return field !== null && KIND_ENTITIES[field.kind] === undefined;
		},
		errorText(): string
		{
			if (this.inputError !== '')
			{
				return this.inputError;
			}

			const error: DraftError | null = this.error;
			if (error === null)
			{
				return '';
			}

			switch (error.code)
			{
				case 'required':
					return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_REQUIRED');
				case 'equal_many':
					return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_EQUAL_MANY');
				case 'in_few':
					return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_IN_USE_FEW');
				case 'invalid':
					return this.invalidMessage();
				default:
					return error.message ?? '';
			}
		},
		invalidIndex(): number | null
		{
			const error: DraftError | null = this.error;

			return this.inputError === '' && error !== null && error.index !== undefined ? error.index : null;
		},
	},
	watch: {
		field(next: Field | null, previous: Field | null): void
		{
			if (next?.code !== previous?.code || next?.kind !== previous?.kind || next?.type !== previous?.type)
			{
				this.inputError = '';
				this.renderSelector();
			}
		},
		values(values: RuleValue[]): void
		{
			if (!this.isSameValues(values))
			{
				this.renderSelector();
			}
		},
		disabled(disabled: boolean): void
		{
			if (disabled)
			{
				this.selector?.lock();
			}
			else if (this.field !== null)
			{
				this.selector?.unlock();
			}
		},
		errorText(): void
		{
			this.applyA11y();
		},
		invalidIndex(): void
		{
			this.applyA11y();
		},
	},
	mounted(): void
	{
		this.renderSelector();
	},
	beforeUnmount(): void
	{
		this.selector?.getDialog()?.destroy();
	},
	methods: {
		getMessage(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		invalidMessage(): string
		{
			const field: Field | null = this.field;
			if (field === null)
			{
				return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_STRING');
			}

			if (field.kind === 'employee' || field.kind === 'department')
			{
				return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_ID');
			}

			return this.getMessage(INVALID_PHRASES[field.type] ?? INVALID_PHRASES.string);
		},
		/**
		 * The selector is rebuilt when the column or the values change from outside (a loaded rule, a reset):
		 * removing tags one by one would move the focus into the selector.
		 */
		renderSelector(): void
		{
			const field: Field | null = this.field;
			this.selector?.getDialog()?.destroy();

			const options: TagSelectorOptions = {
				multiple: true,
				items: field === null ? [] : this.values.map((value: RuleValue) => this.toTagOptions(value, field)),
				addButtonCaption: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ADD'),
				addButtonCaptionMore: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ADD_MORE'),
				events: {
					onTagAdd: (): void => this.reportValues(),
					onTagRemove: (): void => this.reportValues(),
					onEnter: (): void => this.addTypedValue(),
					onInput: (): void => {
						this.inputError = '';
					},
				},
			};

			if (field !== null && this.isManual)
			{
				options.showTextBox = true;
				options.textBoxAutoHide = false;
				options.placeholder = this.getMessage('BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER');
				options.showAddButton = field.tokens.length > 0;
			}

			const dialogOptions = field === null ? null : this.buildDialogOptions(field);
			if (dialogOptions !== null)
			{
				options.dialogOptions = dialogOptions as DialogOptions;
			}

			const selector = new TagSelector(options);
			// The option `locked` renders the selector before its captions and placeholder are set.
			if (field === null || this.disabled)
			{
				selector.lock();
			}

			const container: HTMLElement = this.$refs.selector;
			Dom.clean(container);
			selector.renderTo(container);

			// The selector stays out of the reactive state: its private fields break through the proxy of Vue.
			this.selector = markRaw(selector);
			this.applyA11y();
		},
		// The target node is set by the selector itself.
		buildDialogOptions(field: Field): Omit<DialogOptions, 'targetNode'> | null
		{
			const kindEntity = KIND_ENTITIES[field.kind];
			const hasTokens = field.tokens.length > 0;
			if (!hasTokens && kindEntity === undefined)
			{
				return null;
			}

			const entities: EntityOptions[] = [];
			if (hasTokens)
			{
				entities.push({ id: VALUES_TOKEN_ENTITY_ID, dynamicLoad: false, dynamicSearch: false });
			}

			if (kindEntity !== undefined)
			{
				entities.push({ ...kindEntity, options: { ...kindEntity.options } });
			}

			return {
				id: `${this.idPrefix}-dialog`,
				context: 'BICONNECTOR_ROW_RULES_VALUES',
				dropdownMode: true,
				enableSearch: true,
				width: 400,
				height: 300,
				tabs: hasTokens
					? [{ id: VALUES_TOKEN_TAB_ID, title: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_TOKENS_TAB') }]
					: [],
				items: field.tokens.map((token) => ({
					id: token.code,
					entityId: VALUES_TOKEN_ENTITY_ID,
					tabs: VALUES_TOKEN_TAB_ID,
					title: token.title || token.code,
				})),
				entities,
			};
		},
		toTagOptions(value: RuleValue, field: Field): TagItemOptions
		{
			if (value.type === 'token')
			{
				const token = field.tokens.find((item) => item.code === value.code);

				return {
					id: value.code,
					entityId: VALUES_TOKEN_ENTITY_ID,
					title: token?.title || value.title || value.code,
				};
			}

			const entityId = constantEntityOf(field);

			return {
				id: constantTagId(value.value, entityId),
				entityId,
				title: value.title || value.value,
			};
		},
		currentValues(): RuleValue[]
		{
			return (this.selector?.getTags() ?? []).map((tag: TagItem) => tagToValue(tag));
		},
		isSameValues(values: RuleValue[]): boolean
		{
			const current = this.currentValues().map(valueKey);

			return current.length === values.length && values.every((value, index) => valueKey(value) === current[index]);
		},
		reportValues(): void
		{
			if (!this.isSameValues(this.values))
			{
				this.$emit('update:values', this.currentValues());
			}

			this.$nextTick(() => this.applyA11y());
		},
		addTypedValue(): void
		{
			const field: Field | null = this.field;
			const selector: TagSelector | null = this.selector;
			if (field === null || selector === null || !this.isManual)
			{
				return;
			}

			const typed = selector.getTextBoxValue();
			if (typed.trim() === '')
			{
				return;
			}

			const value = normalizeConstant(typed, field);
			if (!isConstantValid(value, field))
			{
				this.inputError = this.invalidMessage();
				// The focus stays in the text box, and a change of its description alone is not read out.
				LiveAnnouncer.announce(this.inputError, 'assertive');

				return;
			}

			this.inputError = '';
			selector.clearTextBox();
			const canon = constantCanon(value, field);
			const isRepeated = selector.getTags().some((tag: TagItem) => {
				return tag.getEntityId() === VALUES_CONSTANT_ENTITY_ID && constantCanon(String(tag.getId()), field) === canon;
			});
			if (!isRepeated)
			{
				selector.addTag({ id: value, entityId: VALUES_CONSTANT_ENTITY_ID, title: value });
			}
		},
		// The error is tied to the text box and, when the server points at a value, to the tag of that value.
		applyA11y(): void
		{
			const selector: TagSelector | null = this.selector;
			if (selector === null)
			{
				return;
			}

			const hasError = this.errorText !== '';
			Dom.attr(selector.getTextBox(), {
				'aria-invalid': hasError ? 'true' : null,
				'aria-describedby': hasError ? this.errorId : null,
			});

			selector.getTags().forEach((tag: TagItem, index: number) => {
				const isInvalid = hasError && index === this.invalidIndex;
				const container = tag.getContainer();
				Dom.toggleClass(container, INVALID_TAG_CLASS, isInvalid);
				Dom.attr(container.querySelector<HTMLElement>(TAG_CONTENT_SELECTOR), {
					'aria-invalid': isInvalid ? 'true' : null,
					'aria-describedby': isInvalid ? this.errorId : null,
				});
			});
		},
	},
	// language=Vue
	template: `
		<div
			class="biconnector-row-rules-values"
			:class="{ '--invalid': errorText !== '' }"
			role="group"
			:aria-labelledby="labelId"
			data-testid="biconnector-row-rules-values"
		>
			<span :id="labelId" class="biconnector-row-rules-values__label">
				{{ getMessage('BICONNECTOR_ROW_RULES_VALUES_LABEL') }}
			</span>
			<div ref="selector" class="biconnector-row-rules-values__selector"></div>
			<div
				v-if="errorText !== ''"
				:id="errorId"
				class="biconnector-row-rules-values__error"
				data-testid="biconnector-row-rules-values-error"
			>{{ errorText }}</div>
		</div>
	`,
};
