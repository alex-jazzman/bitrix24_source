import { Dom, Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { DatePicker, type DatePickerBaseEvent } from 'ui.date-picker';
import { TagSelector, type DialogOptions, type TagItem, type TagSelectorOptions } from 'ui.entity-selector';
import { BHint } from 'ui.system.hint.vue';
import type { BitrixVueComponentProps, PropType } from 'ui.vue3';
import { markRaw } from 'ui.vue3';

import {
	constantCanon,
	holdsPersonId,
	isConstantValid,
	normalizeConstant,
} from '../../feature/validate-rule/validate-rule';
import type { DraftError, Field, FieldKind, FieldType, RuleValue } from '../../model/rule/types';

import './values-field.css';

export const VALUES_TOKEN_ENTITY_ID = 'biconnector-row-rules-token';
export const VALUES_TOKEN_TAB_ID = 'biconnector-row-rules-tokens';
export const VALUES_CONSTANT_ENTITY_ID = 'biconnector-row-rules-constant';
export const VALUES_USER_ENTITY_ID = 'user';
export const VALUES_STRUCTURE_NODE_ENTITY_ID = 'structure-node';

const INVALID_TAG_CLASS = '--invalid';
// The bubble waits a moment: a cursor that passes over the "?" on its way does not open it.
const HINT_OPTIONS = Object.freeze({ maxWidth: 300, showDelay: 600 });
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

// The text box tells the format a value of the column is typed in.
const PLACEHOLDER_PHRASES: Record<FieldType, string> = {
	int: 'BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER_INT',
	double: 'BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER_DOUBLE',
	date: 'BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER_DATE',
	datetime: 'BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER_DATETIME',
	string: 'BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER_STRING',
};

export const VALUES_RECENT_TAB_ID = 'recents';

const REQUESTER_TOKEN_CODE = 'ME';
// A department of the HR structure picked without its subdepartments: its own members only.
const FLAT_NODE_SUFFIX = ':F';

const USER_ENTITY: EntityOptions = {
	id: VALUES_USER_ENTITY_ID,
	options: { inviteEmployeeLink: false, intranetUsersOnly: true },
};

const KIND_ENTITIES: Partial<Record<FieldKind, EntityOptions[]>> = {
	// An employee column takes employees and departments with or without subdepartments.
	employee: [
		USER_ENTITY,
		{
			id: VALUES_STRUCTURE_NODE_ENTITY_ID,
			options: {
				selectMode: 'usersAndDepartments',
				allowFlatDepartments: true,
				allowSelectRootDepartment: true,
			},
		},
	],
	// The constant of a department is the ID of an HR structure node, as the server expects it.
	department: [
		{
			id: VALUES_STRUCTURE_NODE_ENTITY_ID,
			options: { selectMode: 'departmentsOnly', allowSelectRootDepartment: true },
		},
	],
};

function kindEntitiesOf(field: Field): EntityOptions[]
{
	return KIND_ENTITIES[field.kind] ?? [];
}

function isEmployeeField(field: Field): boolean
{
	return field.kind === 'employee';
}

// The entity of a stored constant: an ID of an employee or a department is a tag of the portal entity.
function constantEntityOf(field: Field): string
{
	if (!holdsPersonId(field))
	{
		return VALUES_CONSTANT_ENTITY_ID;
	}

	return isEmployeeField(field) ? VALUES_USER_ENTITY_ID : VALUES_STRUCTURE_NODE_ENTITY_ID;
}

function isDateField(field: Field | null): boolean
{
	return field !== null && !holdsPersonId(field) && (field.type === 'date' || field.type === 'datetime');
}

function pad(value: number, length: number = 2): string
{
	return String(value).padStart(length, '0');
}

/**
 * A date of the picker as the server takes it: the picker keeps the picked wall-clock time in the UTC parts.
 */
export function formatPickedDate(date: Date, withTime: boolean): string
{
	const day = `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
	if (!withTime)
	{
		return day;
	}

	return `${day} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

function valueKey(value: RuleValue): string
{
	switch (value.type)
	{
		case 'token':
			return `token:${value.code}`;
		case 'department':
			return `department:${value.value}:${value.subtree ? 'subtree' : 'node'}`;
		default:
			return `${value.type}:${value.value}`;
	}
}

/**
 * A node of an employee column is a department, the flat item of the node opens its own members only.
 * A picked user is the constant of its ID.
 */
function tagToValue(tag: TagItem, field: Field | null): RuleValue
{
	const id = String(tag.getId());
	const title = tag.getTitle() || id;
	const entityId = tag.getEntityId();

	if (entityId === VALUES_TOKEN_ENTITY_ID)
	{
		return { type: 'token', code: id, title };
	}

	if (field !== null && isEmployeeField(field))
	{
		if (entityId === VALUES_STRUCTURE_NODE_ENTITY_ID)
		{
			const isFlat = id.endsWith(FLAT_NODE_SUFFIX);

			return {
				type: 'department',
				value: isFlat ? id.slice(0, -FLAT_NODE_SUFFIX.length) : id,
				subtree: !isFlat,
				title,
			};
		}
	}

	return { type: 'constant', value: id, title };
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
 * A column of employee names takes both: a picked employee or department, and a name typed as it is in the column.
 */
export const ValuesField: BitrixVueComponentProps = {
	name: 'BIConnectorRowRulesValuesField',
	components: { BHint },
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
	emits: ['update:values', 'update:typed'],
	setup(): Object
	{
		return { hintOptions: HINT_OPTIONS };
	},
	data(): Object
	{
		return {
			selector: null,
			datePicker: null,
			pickedDate: null,
			inputError: '',
		};
	},
	computed: {
		idPrefix(): string
		{
			return `biconnector-row-rules-values-${this.$.uid}`;
		},
		hintAria(): string
		{
			return this.getMessage('BICONNECTOR_ROW_RULES_FORM_HINT_ARIA')
				.replace('#FIELD#', this.getMessage('BICONNECTOR_ROW_RULES_VALUES_LABEL'));
		},
		labelId(): string
		{
			return `${this.idPrefix}-label`;
		},
		errorId(): string
		{
			return `${this.idPrefix}-error`;
		},
		// Every column but one of IDs takes typed values.
		isManual(): boolean
		{
			const field: Field | null = this.field;

			return field !== null && !holdsPersonId(field);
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
				case 'invalid':
					return this.invalidMessage();
				case 'single_many':
					return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_SINGLE_MANY');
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
			const isChanged = next?.code !== previous?.code
				|| next?.kind !== previous?.kind
				|| next?.type !== previous?.type
				|| next?.isSingleValue !== previous?.isSingleValue;
			if (isChanged)
			{
				this.inputError = '';
				this.destroyDatePicker();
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
				this.pickedDate = null;
				this.datePicker?.hide();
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
		this.selector?.clearTextBox();
		this.selector?.getDialog()?.destroy();
		this.destroyDatePicker();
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

			const index = this.error?.index;
			const invalidValue: RuleValue | undefined = index === undefined ? undefined : this.values[index];
			if (holdsPersonId(field) || invalidValue?.type === 'department')
			{
				return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_ID');
			}

			return this.getMessage(INVALID_PHRASES[field.type] ?? INVALID_PHRASES.string);
		},
		/**
		 * The selector is rebuilt when the column or the values change from outside (a loaded rule, a reset):
		 * removing tags one by one would move the focus into the selector.
		 * A column of a 1C table takes one value: while it has one, a new one is refused with a hint, the user removes
		 * the current value first. A stored rule with more values stays multiple, so that none of them is lost before
		 * the user removes the extra ones.
		 */
		renderSelector(): void
		{
			const field: Field | null = this.field;
			// The old text box loses the focus when it leaves the page: its text must not come back as a tag.
			this.selector?.clearTextBox();
			this.selector?.getDialog()?.destroy();

			const isSingleValue = field?.isSingleValue === true;
			const options: TagSelectorOptions = {
				multiple: !(isSingleValue && this.values.length <= 1),
				items: field === null ? [] : this.values.map((value: RuleValue) => this.toTagOptions(value, field)),
				addButtonCaption: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ADD'),
				// A value of a 1C column is not replaced, so the caption of a replacement of the selector is not shown.
				addButtonCaptionMore: this.getMessage(
					isSingleValue ? 'BICONNECTOR_ROW_RULES_VALUES_ADD' : 'BICONNECTOR_ROW_RULES_VALUES_ADD_MORE',
				),
				events: {
					onTagAdd: (): void => {
						this.reportValues();
						this.reportTyped();
					},
					onTagRemove: (): void => {
						this.inputError = '';
						this.reportValues();
						this.reportTyped();
					},
					onEnter: (): void => this.addTypedValue(),
					// A value typed and left without Enter is not lost: leaving the box adds it as well.
					onBlur: (): void => {
						if (this.isManual)
						{
							this.addTypedValue();
						}
					},
					onInput: (): void => {
						this.inputError = '';
						this.reportTyped();
					},
					// The add button of a column of dates opens the calendar, as it opens the dropdown of other columns.
					onAddButtonClick: (): void => this.openDatePicker(),
				},
			};

			if (field !== null && this.isManual)
			{
				options.showTextBox = true;
				options.textBoxAutoHide = false;
				options.placeholder = this.getMessage(PLACEHOLDER_PHRASES[field.type] ?? PLACEHOLDER_PHRASES.string);
				options.showAddButton = field.tokens.length > 0 || isDateField(field);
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
			// The placeholder names the text box; without it the box takes the label of the field.
			if (selector.getPlaceholder() === '')
			{
				Dom.attr(selector.getTextBox(), 'aria-labelledby', this.labelId);
			}

			if (field !== null && isDateField(field))
			{
				Dom.attr(selector.getAddButtonLink(), {
					'aria-haspopup': 'dialog',
					'aria-expanded': this.datePicker?.isOpen() ? 'true' : 'false',
					'data-testid': 'biconnector-row-rules-values-date-picker',
				});
			}

			this.applyA11y();
		},
		// The target node is set by the selector itself.
		buildDialogOptions(field: Field): Omit<DialogOptions, 'targetNode'> | null
		{
			const kindEntities = kindEntitiesOf(field);
			const hasTokens = field.tokens.length > 0;
			if (!hasTokens && kindEntities.length === 0)
			{
				return null;
			}

			const entities: EntityOptions[] = [];
			if (hasTokens)
			{
				entities.push({ id: VALUES_TOKEN_ENTITY_ID, dynamicLoad: false, dynamicSearch: false });
			}

			kindEntities.forEach((entity) => entities.push({ ...entity, options: { ...entity.options } }));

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
				// The requester heads the recent items of an employee column, before the people of the portal.
				items: field.tokens.map((token) => {
					const isRequester = token.code === REQUESTER_TOKEN_CODE && isEmployeeField(field);

					return {
						id: token.code,
						entityId: VALUES_TOKEN_ENTITY_ID,
						tabs: isRequester ? [VALUES_RECENT_TAB_ID, VALUES_TOKEN_TAB_ID] : VALUES_TOKEN_TAB_ID,
						title: token.title || token.code,
						sort: isRequester ? 1 : undefined,
					};
				}),
				entities,
				events: {
					// Closed, the dialog clears its search without an input event: the typed text is gone.
					onHide: (): void => this.reportTyped(),
					'Item:onBeforeSelect': (event): void => {
						if (this.refuseExtraValue())
						{
							event.preventDefault();
							// The hint is under the field, which the dropdown covers.
							event.getTarget().hide();
						}
					},
				},
			};
		},
		/**
		 * A column of a 1C table takes one value: one more is neither added nor put in place of the current one.
		 */
		refuseExtraValue(): boolean
		{
			const isRefused = this.field?.isSingleValue === true && (this.selector?.getTags().length ?? 0) > 0;
			if (isRefused)
			{
				this.inputError = this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_SINGLE_MANY');
				// The focus stays where the value was tried, and a change of a description alone is not read out.
				LiveAnnouncer.announce(this.inputError, 'assertive');
			}

			return isRefused;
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

			if (value.type === 'department')
			{
				const nodeId = constantTagId(value.value, VALUES_STRUCTURE_NODE_ENTITY_ID);

				return {
					id: value.subtree ? nodeId : `${value.value}${FLAT_NODE_SUFFIX}`,
					entityId: VALUES_STRUCTURE_NODE_ENTITY_ID,
					title: value.title || value.value,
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
			return (this.selector?.getTags() ?? []).map((tag: TagItem) => tagToValue(tag, this.field));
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
			// Enter on a highlighted item of the dropdown picks that item, the typed text is only its search.
			const dialog = this.selector?.getDialog();
			if (dialog?.isOpen() && dialog.getFocusedNode() !== null)
			{
				return;
			}

			this.commitTyped();
		},
		/**
		 * Text left in the box becomes a value as by Enter, so that a save does not drop it.
		 * False when the text stays in the box: it is no valid value or one more than the column takes.
		 */
		commitTyped(): boolean
		{
			const field: Field | null = this.field;
			const selector: TagSelector | null = this.selector;
			if (field === null || selector === null || !this.isManual)
			{
				return true;
			}

			const typed = selector.getTextBoxValue();
			if (typed.trim() === '')
			{
				return true;
			}

			if (this.refuseExtraValue())
			{
				return false;
			}

			const value = normalizeConstant(typed, field);
			if (!isConstantValid(value, field))
			{
				this.inputError = this.invalidMessage();
				// The focus stays in the text box, and a change of its description alone is not read out.
				LiveAnnouncer.announce(this.inputError, 'assertive');

				return false;
			}

			this.inputError = '';
			selector.clearTextBox();
			this.reportTyped();
			this.addConstant(value);

			return true;
		},
		// Text left in the box without Enter is a change of the rule: a click outside must not drop it.
		reportTyped(): void
		{
			this.$emit('update:typed', this.selector?.getTextBoxValue() ?? '');
		},
		/**
		 * A valid constant becomes a tag unless the field already has the same value.
		 */
		addConstant(value: string): void
		{
			const field: Field | null = this.field;
			const selector: TagSelector | null = this.selector;
			if (field === null || selector === null)
			{
				return;
			}

			const canon = constantCanon(value, field);
			const isRepeated = selector.getTags().some((tag: TagItem) => {
				return tag.getEntityId() === VALUES_CONSTANT_ENTITY_ID && constantCanon(String(tag.getId()), field) === canon;
			});
			if (!isRepeated)
			{
				selector.addTag({ id: value, entityId: VALUES_CONSTANT_ENTITY_ID, title: value });
			}
		},
		/**
		 * The calendar is the standard date picker of the platform, opened by the add button; the typed value stays
		 * an option.
		 * A date picked while the calendar is open becomes a tag when it closes: on a column of date and time
		 * the time is set after the day.
		 */
		openDatePicker(): void
		{
			const field: Field | null = this.field;
			const selector: TagSelector | null = this.selector;
			if (field === null || selector === null || !isDateField(field) || this.disabled)
			{
				return;
			}

			// The selector hides the add button on a click and focuses its text box, which is always shown here.
			// The focus goes back to the button, so the calendar returns it there when it closes.
			selector.showAddButton();
			selector.getAddButtonLink().focus();
			if (this.refuseExtraValue())
			{
				return;
			}

			// A click on the button of an open calendar closes it and keeps the pick, as Esc or a click outside does
			if (this.datePicker?.isOpen())
			{
				this.datePicker.hide();

				return;
			}

			this.datePicker ??= markRaw(this.createDatePicker(field.type === 'datetime'));
			// The selector is rebuilt with a new button when its values change from outside.
			this.datePicker.setTargetNode(selector.getAddButtonLink());
			this.datePicker.deselectAll({ emitEvents: false });
			this.pickedDate = null;
			this.datePicker.show();
		},
		createDatePicker(withTime: boolean): DatePicker
		{
			return new DatePicker({
				selectionMode: 'single',
				enableTime: withTime,
				events: {
					// A pick is a change until the calendar closes: a click outside the window must not drop it.
					onSelect: (event: DatePickerBaseEvent<{ date: Date }>): void => {
						this.pickedDate = formatPickedDate(event.getData().date, withTime);
						this.$emit('update:typed', this.pickedDate);
					},
					onShow: (): void => {
						Dom.attr(this.selector?.getAddButtonLink(), 'aria-expanded', 'true');
					},
					onHide: (): void => this.commitPickedDate(),
				},
			});
		},
		commitPickedDate(): void
		{
			Dom.attr(this.selector?.getAddButtonLink(), 'aria-expanded', 'false');
			const value: string | null = this.pickedDate;
			this.pickedDate = null;
			this.reportTyped();

			const active = document.activeElement;
			const isFocusLost = active === null || active === document.body
				|| this.datePicker?.getPopup().getPopupContainer().contains(active) === true;

			const field: Field | null = this.field;
			if (value !== null && field !== null && !this.refuseExtraValue() && isConstantValid(value, field))
			{
				this.inputError = '';
				this.addConstant(value);
			}

			if (isFocusLost)
			{
				this.selector?.getAddButtonLink().focus();
			}
		},
		destroyDatePicker(): void
		{
			if (this.pickedDate !== null)
			{
				this.pickedDate = null;
				this.reportTyped();
			}

			this.datePicker?.destroy();
			this.datePicker = null;
		},
		/**
		 * The error is tied to the text box and, when the server points at a value, to the tag of that value.
		 * The add link gets the hint too: a refused choice in the dropdown hides the text box and moves the focus there.
		 */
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
			Dom.attr(selector.getAddButtonLink(), 'aria-describedby', hasError ? this.errorId : null);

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
			<div class="biconnector-row-rules-values__label-row">
				<span :id="labelId" class="biconnector-row-rules-values__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_VALUES_LABEL') }}
				</span>
				<BHint :tooltipOptions="hintOptions" :ariaLabel="hintAria">
					{{ getMessage('BICONNECTOR_ROW_RULES_VALUES_HINT') }}
				</BHint>
			</div>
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
