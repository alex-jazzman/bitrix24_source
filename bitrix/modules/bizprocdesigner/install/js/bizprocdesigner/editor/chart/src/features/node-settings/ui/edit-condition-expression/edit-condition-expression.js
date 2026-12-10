import { Type } from 'main.core';
import { MenuManager } from 'main.popup';
import { mapState, mapActions } from 'ui.vue3.pinia';

import { diagramStore } from '../../../../entities/blocks';
import { ValueSelector } from '../../../../entities/common-node-settings';
import { type Block } from '../../../../shared/types';

import { useLoc } from '../../../../shared/composables';

import {
	useNodeSettingsStore,
	CONSTRUCTION_OPERATORS,
	UnresolvedFieldHint,
	conditionDocumentReadContext,
	evaluateConditionExpressionFieldTitle,
	getConditionFieldTitleSignature,
	getConnectedBlocksContextForConstruction,
	getFixedDocumentType,
	getVisibleConditionFieldUnresolvedReason,
	resolveRuleCollection, type ConditionExpressionField,
} from '../../../../entities/node-settings';
import { ConditionValueControl } from './condition-value-control';
import { OperatorPhraseCodes, OperatorRequiresValue } from './const';
import { FieldSelector } from './field-selector';

import './style.css';

// @vue/component
export const EditConditionExpression = {
	name: 'EditConditionExpression',
	components: { ConditionValueControl, UnresolvedFieldHint },
	props:
	{
		/** @type ConditionConstruction */
		construction:
		{
			type: Object,
			required: true,
		},
		ruleCard:
		{
			type: [Object, null],
			required: false,
			default: null,
		},
		/**
		 * @type Port | PortlessRule
		 * Rule of the row this condition belongs to. Without it the condition works on the single rule
		 * the panel shows: only the all-rules mode has no single one, and there every row names its own.
		 */
		rulePort:
		{
			type: [Object, null],
			default: null,
		},
		/**
		 * True while the rule of the row has been reached (see isSectionLive). The value control renders
		 * a legacy control synchronously and registers global handlers, so it waits for that; until then
		 * the committed value is shown as plain text.
		 */
		isLive:
		{
			type: Boolean,
			default: true,
		},
	},
	setup(): { getMessage: () => string; }
	{
		const { getMessage } = useLoc();

		return { getMessage };
	},
	data(): Object
	{
		return {
			fieldTitle: '',
			fieldUnresolved: null,
			isUnmounted: false,
		};
	},
	computed:
	{
		...mapState(useNodeSettingsStore, ['nodeSettings', 'block', 'currentRule', 'conditionDocumentType']),
		...mapState(diagramStore, { workflowDocumentType: 'documentType' }),
		/** Rule this condition works on: the one of its own row, or the single rule the panel shows. */
		targetRulePort(): Object | null
		{
			return this.rulePort ?? this.currentRule;
		},
		/** Id of that rule, as the context builder and the selectors of the panel take it. */
		targetRulePortId(): string | null
		{
			return this.targetRulePort?.id ?? null;
		},
		/** Rules collection the target rule lives in - relation rules are the ones kept apart. */
		targetSettingsItems(): Map | null
		{
			return resolveRuleCollection(this.nodeSettings, this.targetRulePort);
		},
		connectedBlocksContext(): Object
		{
			return getConnectedBlocksContextForConstruction(
				this.block,
				this.targetRulePortId,
				this.ruleCard,
				this.construction,
				this.targetSettingsItems,
			);
		},
		connectedBlocks(): Array<Block>
		{
			return this.connectedBlocksContext.allBlocks;
		},
		availableOperators(): Array<{ id: string, code: string, title: string }>
		{
			// `code` is the readable name of the operator (`equal`, `notEmpty`), kept apart from the
			// stored `id` (`=`, `!empty`) so a test label does not have to spell the symbols out.
			return Object.entries(CONSTRUCTION_OPERATORS).map(([code, operator]) => ({
				id: operator,
				code,
				title: this.getMessage(OperatorPhraseCodes[operator] ?? ''),
			}));
		},
		fixedDocumentType(): Array<string> | null
		{
			return getFixedDocumentType(this.nodeSettings);
		},
		/**
		 * Type the value control of the condition is built for. The document of the condition is the
		 * closest answer, and the chain behind it stays as it was: a node publishing a type of its own
		 * keeps its value control built against that type, and the document of the template answers for
		 * everyone else.
		 */
		effectiveDocumentType(): Array<string>
		{
			return this.conditionDocumentType ?? this.fixedDocumentType ?? this.workflowDocumentType;
		},
		fieldProperty(): Object | null
		{
			if (!this.selectedField)
			{
				return null;
			}

			const result = { Type: this.selectedField.type ?? 'string', Multiple: Boolean(this.selectedField.multiple) };
			if (this.selectedField.options)
			{
				result.Options = this.selectedField.options;
			}

			if (this.selectedField.settings)
			{
				result.Settings = this.selectedField.settings;
			}

			return result;
		},
		valueFieldName(): string
		{
			return `bp_cond_value_${this.construction.id}`;
		},
		valueControlKey(): string
		{
			return `${this.selectedField?.object ?? ''}:${this.selectedField?.fieldId ?? ''}`;
		},
		selectedField:
		{
			get(): ?ConditionExpressionField
			{
				return this.construction.expression.field;
			},
			set(field: ConditionExpressionField): void
			{
				this.changeRuleExpression(this.construction, {
					field,
					value: '',
					operator: '',
				});
			},
		},
		// A field picked but left without an object and an id of its own builds no caption at all, and an
		// empty control says even less than the phrase does.
		selectedFieldTitle(): string
		{
			return Type.isStringFilled(this.fieldTitle)
				? this.fieldTitle
				: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_EXPRESSION_ITEM_NOT_SELECTED')
			;
		},
		// Built inside a computed on purpose: this is where the record of the template data and the title
		// of the source block become tracked dependencies of the caption.
		fieldTitleSignature(): string
		{
			return getConditionFieldTitleSignature(this.connectedBlocks, [this.selectedField]);
		},
		selectedValue:
		{
			get(): string
			{
				return this.construction.expression.value;
			},
			set(value: string): void
			{
				this.changeRuleExpression(this.construction, {
					value,
				});
			},
		},
		/**
		 * Committed value as plain text, for a row whose value control is not mounted yet. A value the
		 * control has written back is an object keyed by the very field name the control renders under
		 * (`<fieldName>` and `<fieldName>_text`, see ConditionValueControl), so it is read by those keys
		 * and not printed as the object it is stored as.
		 */
		committedValueText(): string
		{
			return this.stringifyCommittedValue(this.selectedValue);
		},
		selectedOperatorTitle(): string
		{
			return this.availableOperators.find(({ id }) => id === this.selectedOperator)?.title
				?? this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_EXPRESSION_ITEM_NOT_SELECTED')
			;
		},
		selectedOperator:
		{
			get(): string
			{
				return this.construction.expression.operator;
			},
			set(operator: string): void
			{
				this.changeRuleExpression(this.construction, {
					operator,
				});
			},
		},
		isShowValueEditor(): boolean
		{
			if (!this.selectedOperator)
			{
				return false;
			}

			return OperatorRequiresValue(this.selectedOperator);
		},
	},
	watch:
	{
		// Sources of the condition change while the node is open — an action added to the same card
		// brings its document along, a source gets renamed, a constant of the template is edited from
		// another surface. The caption follows all of that, and follows nothing else: the signature holds
		// the picked field and the names of its source, so a value being typed rebuilds nothing.
		fieldTitleSignature:
		{
			immediate: true,
			handler: 'rebuildFieldTitle',
		},
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
	},
	methods:
	{
		...mapActions(useNodeSettingsStore, [
			'changeRuleExpression',
			'ensureConditionDocumentType',
			'flushBaseSettingsForm',
		]),
		rebuildFieldTitle(): void
		{
			const field = this.selectedField;
			if (!field)
			{
				this.fieldTitle = '';
				this.fieldUnresolved = null;

				return;
			}

			const { title, pending, unresolved } = evaluateConditionExpressionFieldTitle(
				this.connectedBlocks,
				field,
				this.conditionDocumentType,
			);
			const signature = this.fieldTitleSignature;

			this.fieldTitle = title;
			this.fieldUnresolved = this.visibleUnresolvedReason(unresolved, field);
			pending?.then(() => this.applyResolvedFieldTitle(signature));
		},
		visibleUnresolvedReason(unresolved: ?string, field: ?ConditionExpressionField): string | null
		{
			return getVisibleConditionFieldUnresolvedReason(unresolved, {
				field,
				nodeSettings: this.nodeSettings,
				...conditionDocumentReadContext(this.conditionDocumentType),
			});
		},
		// Fields of a document arrive after a request: a field replaced meanwhile and a component
		// already gone leave the state alone. The signature tells them apart rather than the object of
		// the field — the same field picked again is a new object, and its caption is the same. The
		// second pass is taken as is — waiting for its own promise would loop over a request that came
		// back without the fields.
		applyResolvedFieldTitle(signature: string): void
		{
			if (this.isUnmounted || this.fieldTitleSignature !== signature)
			{
				return;
			}

			const { title, unresolved } = evaluateConditionExpressionFieldTitle(
				this.connectedBlocks,
				this.selectedField,
				this.conditionDocumentType,
			);

			this.fieldTitle = title;
			this.fieldUnresolved = this.visibleUnresolvedReason(unresolved, this.selectedField);
		},
		/**
		 * One value of the condition as text. The readable half the control fills in for the selectable
		 * types (a user, a document, a list item) is preferred over the stored one, which is the id
		 * behind it; a multiple value is a list of such values, and a plain value is shown as it is.
		 */
		stringifyCommittedValue(value: mixed): string
		{
			if (Type.isArray(value))
			{
				return value
					.map((item) => this.stringifyCommittedValue(item))
					.filter((text: string) => text !== '')
					.join(', ')
				;
			}

			if (Type.isObject(value))
			{
				const text = value[`${this.valueFieldName}_text`];

				return Type.isStringFilled(text)
					? text
					: this.stringifyCommittedValue(value[this.valueFieldName] ?? '')
				;
			}

			return Type.isNil(value) ? '' : String(value);
		},
		async onShowFieldChooseMenu(event: Event): Promise<void>
		{
			// A document picked a moment ago may still live in the settings form alone, which commits with
			// a debounce. The flush hands that pick over, and the wait keeps the selector from opening on
			// the sources of the previous document.
			this.flushBaseSettingsForm();
			await this.ensureConditionDocumentType();
			// The answer this very wait is for takes the conditions of the node down when the document has
			// changed (deleteConditionConstructions), the row of this one included. A selector built past
			// that binds to a detached node, and the field picked in it goes into a construction the node
			// no longer holds.
			if (this.isUnmounted)
			{
				return;
			}

			const fieldSelector = new FieldSelector(
				this.block,
				this.targetRulePortId,
				this.connectedBlocks,
				this.conditionDocumentType,
				this.selectedField,
				this.connectedBlocksContext.sourceContext,
			);

			void fieldSelector.show(event.target).then((field: ConditionExpressionField) => {
				this.selectedField = field;
			});
		},
		onShowValueMenu(event: Event): void
		{
			if (!this.block)
			{
				return;
			}

			const valueSelector = new ValueSelector(
				diagramStore(),
				this.block,
				this.targetRulePortId,
				this.connectedBlocks,
				undefined,
				this.connectedBlocksContext.sourceContext,
			);
			void valueSelector.show(event.target).then((value: string) => {
				this.selectedValue += value;
			});
		},
		onShowOperatorMenu(event: Event): void
		{
			const items = this.availableOperators.map(({ id, code, title }) => {
				return {
					id,
					text: title,
					// main.popup renders `dataset` onto the item element, which is the only stable
					// anchor a menu of a foreign component offers.
					dataset: { testid: `bizprocdesigner-condition-operator-item-${code}` },
					onclick: () => {
						this.selectedOperator = id;
						this.operatorMenu?.close();
					},
				};
			});
			this.operatorMenu = MenuManager.create({
				id: 'operator-menu',
				bindElement: event.target,
				items,
				closeByEsc: true,
				autoHide: true,
				cacheable: false,
				maxHeight: 200,
			});

			this.operatorMenu.show();
		},
	},
	template: `
		<div>
			<div class="editor-chart-node-settings-edit-condition-expression-form__item">
				<span class="editor-chart-node-settings-edit-condition-expression-form__label">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_CONDITION_EXPRESSION_FIELD') }}
				</span>
				<div
					class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown editor-chart-node-settings-edit-condition-expression-form__dropdown"
					:class="{ '--unresolved': Boolean(fieldUnresolved) }"
				>
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					<div
						ref="fieldChooseMenu"
						class="ui-ctl-element"
						data-testid="bizprocdesigner-condition-field-select"
						:title="selectedFieldTitle"
						:data-test-id="$testId('complexNodeSettingsConditionField')"
						@click="onShowFieldChooseMenu"
					>
						{{ selectedFieldTitle }}
					</div>
					<!-- After the caption: the warning belongs to it and has to be read after it. -->
					<UnresolvedFieldHint
						:unresolved="fieldUnresolved"
						:fieldTitle="fieldTitle"
						:testId="$testId('complexNodeSettingsConditionField', 'unresolved')"
					/>
				</div>
			</div>
			<div class="editor-chart-node-settings-edit-condition-expression-form__item">
				<span class="editor-chart-node-settings-edit-condition-expression-form__label">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_CONDITION_EXPRESSION_OPERATOR') }}
				</span>
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown editor-chart-node-settings-edit-condition-expression-form__dropdown"
					 data-testid="bizprocdesigner-condition-operator-select"
					 :data-test-id="$testId('complexNodeSettingsConditionOperator')"
					 @click="onShowOperatorMenu"
				>
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					<div
						class="ui-ctl-element"
					>
						{{ selectedOperatorTitle }}
					</div>
				</div>
			</div>
			<div v-if="isShowValueEditor && selectedField"
				class="editor-chart-node-settings-edit-condition-expression-form__item"
			>
				<span class="editor-chart-node-settings-edit-condition-expression-form__label">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_EXPRESSION_VALUE') }}
				</span>
				<ConditionValueControl
					v-if="isLive"
					:key="valueControlKey"
					data-testid="bizprocdesigner-condition-value"
					:property="fieldProperty"
					:document-type="effectiveDocumentType"
					:model-value="selectedValue"
					:field-name="valueFieldName"
					:rule-port="targetRulePort"
					@update:model-value="selectedValue = $event"
				/>
				<div
					v-else
					class="ui-ctl ui-ctl-textbox"
					data-testid="bizprocdesigner-condition-value"
				>
					<div class="ui-ctl-element">{{ committedValueText }}</div>
				</div>
			</div>
		</div>
	`,
};
