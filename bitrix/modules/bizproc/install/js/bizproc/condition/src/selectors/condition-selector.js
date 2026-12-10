import { Dom, Type, Event, Loc, Runtime, Tag, Text } from 'main.core';
import { Popup, Menu } from 'main.popup';
import { Button, CancelButton } from 'ui.buttons';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { labelControls } from 'bizproc.a11y';

import { Condition } from '../condition/condition';
import { ConditionGroup } from '../condition/condition-group';
import { Operator } from '../operator/operator';
import { ConditionContext, SimpleConditionContext } from '../context/condition-context';
import {
	adaptValueToOperator,
	isMultiValueOperator,
	isValuelessOperator,
	serializeConditionValue,
} from '../condition/condition-value-serializer';
import { ConditionFieldSelector } from './condition-field-selector';
import { ConditionViewMode, normalizeConditionViewMode, renderRemoveIcon } from './condition-view-renderer';
import type { ConditionSelectorOptions } from './types';

import 'ui.icon-set.main';
import 'ui.icon-set.actions';

const OPERATOR_MENU_MAX_HEIGHT = 320;
// The field-type registry draws a value it has no client renderer for on the server and reports it here.
const VALUE_RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCustomRenderControlFinished';
const VALUE_CONTROL_SELECTOR = (
	'input:not([type="hidden"], [type="button"], [type="submit"], [type="reset"], [type="image"]), select, textarea'
);
const VALUE_GROUP_SELECTOR = (
	'[data-role="user-selector"], [data-role="file-selector"], [data-role="bp-entity-selector"]'
);

export class ConditionSelector extends EventEmitter
{
	#condition: ?Condition;
	#fields: Array<Object>;
	#joiner: string;
	#fieldPrefix: string;
	#rootGroupTitle: ?string;
	#onOpenFieldMenu: ?(BaseEvent) => void;
	#onOpenMenu: ?(BaseEvent) => void;
	#showValuesSelector: boolean;
	#context: ConditionContext;

	node: ?HTMLElement;
	objectNode: ?HTMLElement;
	fieldNode: ?HTMLElement;
	joinerNode: ?HTMLElement;
	labelNode: ?HTMLElement;
	fieldEditorNode: ?HTMLElement;
	operatorEditorNode: ?HTMLElement;
	valueEditorNode: ?HTMLElement;
	valueNode: ?HTMLElement;
	#valueNode2: ?HTMLElement = null;

	popup: Popup;
	fieldDialog: ?Object;
	#selectedField;
	#customSelectorFn: ?Function = null;
	#viewMode: string = ConditionViewMode.Legacy;
	#fieldSelector: ?ConditionFieldSelector = null;
	#operatorMenu: ?Menu = null;
	#printableLabelRequestId: number = 0;
	#onValueRendered: ?(BaseEvent) => void = null;

	constructor(condition, options: ?ConditionSelectorOptions)
	{
		super();
		this.setEventNamespace('BX.Bizproc.Condition');

		this.#condition = condition;
		this.#fields = [];
		this.#joiner = ConditionGroup.JOINER.And;
		this.#fieldPrefix = 'condition_';

		if (Type.isPlainObject(options))
		{
			if (Type.isArray(options.fields))
			{
				// Shallow-clone each field so tagging ObjectId doesn't mutate the caller's array.
				this.#fields = options.fields.map((field) => ({ ...field, ObjectId: 'Document' }));
			}

			if (options.joiner && options.joiner === ConditionGroup.JOINER.Or)
			{
				this.#joiner = ConditionGroup.JOINER.Or;
			}

			if (options.fieldPrefix)
			{
				this.#fieldPrefix = options.fieldPrefix;
			}

			this.#rootGroupTitle = options.rootGroupTitle;
			this.#onOpenFieldMenu = options.onOpenFieldMenu;
			this.#onOpenMenu = options.onOpenMenu;
			this.#showValuesSelector = options.showValuesSelector ?? true;
			this.#customSelectorFn = options.customSelectorFn;
			this.#context = options.context;
			this.#viewMode = normalizeConditionViewMode(options.viewMode);
		}

		if (!(this.#context instanceof ConditionContext))
		{
			this.#context = new SimpleConditionContext({
				fields: this.#fields,
				documentType: options?.documentType,
			});
		}
	}

	getCondition(): ?Condition
	{
		return this.#condition;
	}

	getJoiner(): string
	{
		return this.#joiner;
	}

	setJoiner(joiner: string)
	{
		if (joiner !== ConditionGroup.JOINER.And && joiner !== ConditionGroup.JOINER.Or)
		{
			return;
		}

		this.#joiner = joiner;
		if (this.joinerNode)
		{
			this.joinerNode.value = this.#joiner;
		}

		this.emit('onChange', new BaseEvent({ data: { conditionSelector: this } }));
	}

	createNode()
	{
		if (this.#viewMode === ConditionViewMode.New)
		{
			return this.#createNewNode();
		}

		return this.#createLegacyNode();
	}

	#createLegacyNode()
	{
		const conditionValueNode = this.#createValueNode(
			serializeConditionValue(this.#condition.operator, this.#condition.value),
		);
		const conditionValueNode2 = this.#createSecondValueNode();
		// `setLabelText()` cleans the label on every repaint, so the prefix of its name lives beside it.
		const uid = Text.getRandom();
		const labelId = `bp-condition-label-${uid}`;
		const labelPrefixId = `bp-condition-label-prefix-${uid}`;
		const labelPrefix = Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_TITLE');

		const {
			root,
			conditionObjectNode,
			conditionFieldNode,
			conditionOperatorNode,
			labelNode,
		} = Tag.render`
			<div class="bizproc-automation-popup-settings__condition-selector ui-draggable--item" data-testid="bp-condition-row">
				<div class="bizproc-automation-popup-settings__condition-item">
					<input
						ref="conditionObjectNode"
						type="hidden"
						name="${Text.encode(`${this.#fieldPrefix}object[]`)}"
						value="${Text.encode(this.#condition.object)}"
					/>
					<input
						ref="conditionFieldNode"
						type="hidden"
						name="${Text.encode(`${this.#fieldPrefix}field[]`)}"
						value="${Text.encode(this.#condition.field)}"
					/>
					<input
						ref="conditionOperatorNode"
						type="hidden"
						name="${Text.encode(`${this.#fieldPrefix}operator[]`)}"
						value="${Text.encode(this.#condition.operator)}"
					/>
					${conditionValueNode}
					${conditionValueNode2}
					<div
						class="bizproc-automation-popup-settings__condition-item_draggable"
						data-testid="bp-condition-drag"
						aria-hidden="true"
					>
						<div class="ui-icon-set --more-points"></div>
					</div>
					<span id="${labelPrefixId}" hidden>${Text.encode(labelPrefix)}</span>
					<button
						ref="labelNode"
						type="button"
						id="${labelId}"
						class="bizproc-automation-popup-settings__condition-item_content"
						data-testid="bp-condition-row-label"
						aria-haspopup="dialog"
						aria-labelledby="${labelPrefixId} ${labelId}"
					></button>
					${this.#createRemoveButton(labelId)}
				</div>
				${this.#createJoinerSwitcher()}
			</div>
		`;

		this.node = root;
		this.objectNode = conditionObjectNode;
		this.fieldNode = conditionFieldNode;
		this.operatorNode = conditionOperatorNode;
		this.valueNode = conditionValueNode;
		this.#valueNode2 = conditionValueNode2 === '' ? null : conditionValueNode2;
		this.labelNode = labelNode;

		this.setLabelText();
		this.bindLabelNode();

		return this.node;
	}

	#createNewNode()
	{
		const conditionValueNode = this.#createValueNode(
			serializeConditionValue(this.#condition.operator, this.#condition.value),
		);
		const conditionValueNode2 = this.#createSecondValueNode();
		const valueRow = this.#createNewValueRow();
		const {
			root,
			conditionObjectNode,
			conditionFieldNode,
			conditionOperatorNode,
			conditionJoinerNode,
			fieldEditorNode,
			operatorEditorNode,
			labelNode,
			removeButtonNode,
		} = Tag.render`
			<div class="bizproc-condition-row ui-draggable--item" data-testid="bp-condition-row">
				<input ref="conditionObjectNode" type="hidden" name="${Text.encode(`${this.#fieldPrefix}object[]`)}" value="${Text.encode(this.#condition.object)}" />
				<input ref="conditionFieldNode" type="hidden" name="${Text.encode(`${this.#fieldPrefix}field[]`)}" value="${Text.encode(this.#condition.field)}" />
				<input ref="conditionOperatorNode" type="hidden" name="${Text.encode(`${this.#fieldPrefix}operator[]`)}" value="${Text.encode(this.#condition.operator)}" />
				<input ref="conditionJoinerNode" type="hidden" name="${Text.encode(`${this.#fieldPrefix}joiner[]`)}" value="${Text.encode(this.#joiner)}" />
				${conditionValueNode}
				${conditionValueNode2}
				<div class="bizproc-condition-row__field">
					<span class="bizproc-condition-row__field-label" data-testid="bp-condition-field-label">
						${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_FIELD'))}
					</span>
					<div ref="fieldEditorNode" class="bizproc-condition-row__field-control ui-ctl ui-ctl-after-icon ui-ctl-dropdown" data-testid="bp-condition-field-control"></div>
				</div>
				<div class="bizproc-condition-row__operator">
					<span class="bizproc-condition-row__operator-label" data-testid="bp-condition-operator-label">
						${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_OPERATOR'))}
					</span>
					<button ref="operatorEditorNode" type="button" class="bizproc-condition-row__operator-control" data-testid="bp-condition-operator-control"></button>
				</div>
				${valueRow}
				<button ref="labelNode" type="button" class="bizproc-condition-row__editor" data-testid="bp-condition-row-label"></button>
				<button ref="removeButtonNode" type="button" class="bizproc-condition-row__remove" data-testid="bp-condition-remove" aria-label="${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_REMOVE_ARIA_LABEL'))}">${renderRemoveIcon()}</button>
			</div>
		`;
		this.node = root;
		this.objectNode = conditionObjectNode;
		this.fieldNode = conditionFieldNode;
		this.operatorNode = conditionOperatorNode;
		this.joinerNode = conditionJoinerNode;
		this.valueNode = conditionValueNode;
		this.#valueNode2 = conditionValueNode2 === '' ? null : conditionValueNode2;
		this.fieldEditorNode = fieldEditorNode;
		this.operatorEditorNode = operatorEditorNode;
		this.labelNode = labelNode;
		this.setLabelText();
		this.bindLabelNode();
		Event.bind(fieldEditorNode, 'click', this.onInlineFieldClick.bind(this));
		Event.bind(operatorEditorNode, 'click', this.onInlineOperatorClick.bind(this));
		Event.bind(removeButtonNode, 'click', this.removeCondition.bind(this));

		return this.node;
	}

	#createNewValueRow(): HTMLElement | string
	{
		if (isValuelessOperator(this.#condition.operator))
		{
			return '';
		}

		const { root, valueEditorNode } = Tag.render`
			<div class="bizproc-condition-row__value">
				<span class="bizproc-condition-row__value-label" data-testid="bp-condition-value-label">
					${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_VALUE'))}
				</span>
				<div ref="valueEditorNode" class="bizproc-condition-row__value-control" data-testid="bp-condition-value-control"></div>
			</div>
		`;
		this.valueEditorNode = valueEditorNode;

		// A control the registry has no local renderer for is drawn by the server and lands here
		// after the row is built, so the row - not the inputs - carries the handlers, and the
		// inputs are read at event time. Capture: `blur` does not bubble, and the host writes its
		// own value with a `change` that does not bubble either.
		const saveValue = () => this.#saveValue(valueEditorNode);
		Event.bind(valueEditorNode, 'change', saveValue, true);
		Event.bind(valueEditorNode, 'blur', saveValue, true);

		return root;
	}

	// Only the fields the control was asked to name carry the value. Everything else it renders -
	// the "..." button of the value selector, printable `_text` companions, the timezone of a
	// datetime - must stay out, or the last node in the container becomes the saved value.
	#getValueInputs(valueEditorNode: HTMLElement): Array<HTMLElement>
	{
		const name = `${this.#fieldPrefix}value`;

		return [...valueEditorNode.querySelectorAll(`[name="${name}"], [name="${name}[]"]`)];
	}

	#saveValue(valueEditorNode: HTMLElement)
	{
		// A row replaced by an operator change keeps its handlers until it is dropped.
		if (!this.#condition || valueEditorNode !== this.valueEditorNode)
		{
			return;
		}

		const valueInputs = this.#getValueInputs(valueEditorNode);
		if (valueInputs.length === 0)
		{
			return;
		}

		const lastInput = valueInputs[valueInputs.length - 1];
		let value = lastInput.value;
		if (this.#condition.operator === Operator.BETWEEN && valueInputs.length > 1)
		{
			value = [valueInputs[0].value, valueInputs[1].value];
		}
		else if (isMultiValueOperator(this.#condition.operator) && lastInput.multiple)
		{
			value = [...lastInput.selectedOptions].map((option) => option.value);
		}

		// Bound to both `change` and `blur`, so one edit gets here more than once; each pass
		// re-serializes the whole group for the host, so a pass without a new value is skipped.
		if (this.#isCurrentValue(value))
		{
			return;
		}

		// setValue('') collapses '=' / '!=' into the empty operators: keep the chosen one.
		const currentOperator = this.#condition.operator;
		this.#condition.setValue(value);
		this.#condition.setOperator(currentOperator);
		this.updateValueNode();
		this.emit('onChange', new BaseEvent({ data: { conditionSelector: this } }));
	}

	// Compared as read from the control: a BETWEEN pair and a multi-select list have to differ
	// element by element, which the single-slot serialization of the transport cannot express.
	#isCurrentValue(value): boolean
	{
		return JSON.stringify(value ?? '') === JSON.stringify(this.#condition.value ?? '');
	}

	// BETWEEN is transported as two consecutive value slots (see ConditionGroup.createFromForm),
	// so a row that carries it renders both from the start - one slot would take the value of the
	// next row for its second end.
	#createSecondValueNode(): HTMLElement | string
	{
		if (this.#condition.operator !== Operator.BETWEEN)
		{
			return '';
		}

		return this.#createValueNode(this.#getSecondValue());
	}

	// Only a pair carries a second end: until both ends are filled the value is a plain string,
	// and indexing that puts its second character into the slot.
	#getSecondValue(): string
	{
		const value = this.#condition.value;

		return Type.isArrayFilled(value) && value.length > 1 ? value[1] : '';
	}

	#createValueNode(value: string): HTMLElement
	{
		return Tag.render`
			<input
				type="hidden"
				name="${Text.encode(`${this.#fieldPrefix}value[]`)}"
				value="${Text.encode(value)}"
			>
		`;
	}

	#getPopupValueInputs(valueWrapper: HTMLElement): Array<HTMLElement>
	{
		const name = `${this.#fieldPrefix}value`;

		return [...valueWrapper.querySelectorAll(`[name="${name}"], [name="${name}[]"]`)];
	}

	// The cross is named after the condition it removes: the prefix and the text of the row label.
	#createRemoveButton(labelId: string): HTMLButtonElement
	{
		const prefixId = `bp-condition-remove-prefix-${Text.getRandom()}`;
		const prefix = Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_REMOVE_ARIA_LABEL');
		const button = Tag.render`
			<button
				type="button"
				class="bizproc-automation-popup-settings__condition-item_close"
				data-testid="bp-condition-remove"
				aria-labelledby="${prefixId} ${labelId}"
			>
				<span id="${prefixId}" hidden>${Text.encode(prefix)}</span>
				<span class="ui-icon-set --cross-20" aria-hidden="true"></span>
			</button>
		`;
		Event.bind(button, 'click', this.removeCondition.bind(this));

		return button;
	}

	#createJoinerSwitcher(): HTMLDivElement
	{
		const isAnd = this.#joiner === ConditionGroup.JOINER.And;
		const groupLabel = Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_JOINER_GROUP_ARIA_LABEL');
		const { root, switcherBtnAnd, switcherBtnOr, inputNode } = Tag.render`
			<div
				class="bizproc-automation-popup-settings__condition-switcher"
				data-testid="bp-condition-logic-toggle"
				role="group"
				aria-label="${Text.encode(groupLabel)}"
			>
				<div class="bizproc-automation-popup-settings__condition-switcher_wrapper">
					<button
						ref="switcherBtnAnd"
						type="button"
						class="bizproc-automation-popup-settings__condition-switcher_btn ${this.#joiner === 'AND' ? '--active' : ''}"
						data-testid="bp-condition-logic-and"
						aria-pressed="${isAnd ? 'true' : 'false'}"
					>
						${Loc.getMessage('BIZPROC_AUTOMATION_ROBOT_CONDITION_AND')}
					</button>
					<button
						ref="switcherBtnOr"
						type="button"
						class="bizproc-automation-popup-settings__condition-switcher_btn ${this.#joiner === 'OR' ? '--active' : ''}"
						data-testid="bp-condition-logic-or"
						aria-pressed="${isAnd ? 'false' : 'true'}"
					>
						${Loc.getMessage('BIZPROC_AUTOMATION_ROBOT_CONDITION_OR')}
					</button>
				</div>
				<input
					ref="inputNode"
					type="hidden"
					name="${Text.encode(`${this.#fieldPrefix}joiner[]`)}"
					value="${Text.encode(this.#joiner)}"
				/>
			</div>
		`;
		this.joinerNode = inputNode;

		Event.bind(root, 'click', () => {
			this.#joiner = (this.#joiner === ConditionGroup.JOINER.Or ? ConditionGroup.JOINER.And : ConditionGroup.JOINER.Or);
			if (this.joinerNode)
			{
				this.joinerNode.value = this.#joiner;
			}

			Dom.toggleClass(switcherBtnOr, '--active');
			Dom.toggleClass(switcherBtnAnd, '--active');
			[switcherBtnAnd, switcherBtnOr].forEach((button) => {
				Dom.attr(button, 'aria-pressed', String(Dom.hasClass(button, '--active')));
			});
		});

		return root;
	}

	init(condition: Condition)
	{
		this.#condition = condition;
		this.setLabelText();
		this.bindLabelNode();
	}

	getEditButton(): ?HTMLElement
	{
		return this.labelNode ?? null;
	}

	setLabelText()
	{
		if (!this.labelNode || !this.#condition)
		{
			return;
		}

		Dom.clean(this.labelNode);
		if (this.#viewMode === ConditionViewMode.New)
		{
			const field = this.getField(this.#condition.object, this.#condition.field);
			Dom.clean(this.fieldEditorNode);
			Dom.append(
				Tag.render`
					<div class="ui-ctl-element bizproc-condition-row__field-control-text">
						${Text.encode(field?.Name || this.#condition.field || Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_FIELD_NOT_SELECTED'))}
					</div>
				`,
				this.fieldEditorNode,
			);
			Dom.append(Tag.render`<span class="ui-ctl-after ui-ctl-icon-angle" aria-hidden="true"></span>`, this.fieldEditorNode);
			Dom.clean(this.operatorEditorNode);
			Dom.append(
				Tag.render`<span class="bizproc-condition-row__operator-control-text">${Text.encode(this.getOperatorLabel(this.#condition.operator))}</span>`,
				this.operatorEditorNode,
			);
			Dom.append(Tag.render`<span class="bizproc-condition-row__control-chevron" aria-hidden="true"></span>`, this.operatorEditorNode);
			this.#renderValueEditor(field);

			return;
		}

		const textClass = 'bizproc-automation-popup-settings__condition-text';

		if (this.#condition.field === '')
		{
			Dom.append(
				Tag.render`
					<span class="${textClass}">
						${Text.encode(this.getOperatorLabel(Operator.EMPTY))}
					</span>
				`,
				this.labelNode,
			);
		}
		else
		{
			const field = this.getField(this.#condition.object, this.#condition.field) || '?';
			const valueLabel = this.#getValueLabel(field, this.labelNode);

			Dom.append(
				Tag.render`<span class="${textClass}">${Text.encode(field.Name)}</span>`,
				this.labelNode,
			);
			Dom.append(
				Tag.render`
					<span class="${textClass}">
						${Text.encode(this.getOperatorLabel(this.#condition.operator))}
					</span>
				`,
				this.labelNode,
			);

			if (valueLabel)
			{
				Dom.append(
					Tag.render`<span data-role="value-label" class="${textClass}">${Text.encode(valueLabel)}</span>`,
					this.labelNode,
				);
			}
		}
	}

	#getValueLabel(field, labelNode): ?string
	{
		const operator = this.#condition.operator;
		const value = this.#condition.value;
		const requestId = ++this.#printableLabelRequestId;
		const onLabelLoaded = (label) => {
			if (
				this.#condition
				&& requestId === this.#printableLabelRequestId
				&& labelNode === this.labelNode
			)
			{
				const valueLabel = labelNode.querySelector('[data-role="value-label"]');
				if (valueLabel)
				{
					valueLabel.textContent = label;
				}
			}
		};
		const options = {
			documentType: this.#context.getDocumentType(),
			onLabelLoaded,
		};

		if (operator === 'between')
		{
			return (
				Loc.getMessage(
					'BIZPROC_AUTOMATION_ROBOT_CONDITION_BETWEEN_VALUE_1',
					{
						'#VALUE_1#': BX.Bizproc.FieldType.formatValuePrintable(
							field,
							Type.isArrayFilled(value) ? value[0] : value,
							null,
							options,
						),
						'#VALUE_2#': BX.Bizproc.FieldType.formatValuePrintable(
							field,
							Type.isArrayFilled(value) ? value[1] : '',
							null,
							options,
						),
					},
				)
			);
		}

		if (!operator.includes('empty'))
		{
			return BX.Bizproc.FieldType.formatValuePrintable(field, value, labelNode, options);
		}

		return null;
	}

	bindLabelNode()
	{
		if (this.labelNode)
		{
			Event.bind(this.labelNode, 'click', this.onLabelClick.bind(this));
		}
	}

	onLabelClick()
	{
		this.showPopup();
	}

	onInlineFieldClick()
	{
		if (this.#fieldSelector?.isOpen())
		{
			this.#fieldSelector.destroy();
			this.#fieldSelector = null;

			return;
		}

		const fields = this.filterFields();
		this.#fieldSelector?.destroy();

		const fieldSelector = new ConditionFieldSelector(fields, this.fieldEditorNode, (field) => {
			if (
				this.#fieldSelector !== fieldSelector
				|| !field
				|| !this.#condition
				|| !this.fieldEditorNode?.isConnected
			)
			{
				return;
			}

			this.#fieldSelector = null;
			this.#condition.setObject(field.ObjectId);
			this.#condition.setField(field.Id);
			const operators = this.getOperators(field.Type, field.Multiple);
			const nextOperator = operators[this.#condition.operator] ? this.#condition.operator : Operator.EQUAL;
			this.#condition.setValue('');
			// setValue('') collapses '=' / '!=' into the empty operators, so restore the intended one.
			this.#condition.setOperator(nextOperator);
			// Data first, painting last: the value control belongs to the host and may fail to
			// render, and a failed repaint must not leave the transport on the previous field.
			this.updateValueNode();
			this.emit('onChange', new BaseEvent({ data: { conditionSelector: this } }));
			this.#refreshNewValueRow();
			this.setLabelText();
		});
		this.#fieldSelector = fieldSelector;
		fieldSelector.show().catch((error) => console.error(error));
	}

	onInlineOperatorClick()
	{
		const field = this.getField(this.#condition.object, this.#condition.field);
		if (!field || !this.operatorEditorNode)
		{
			return;
		}

		const operatorList = this.getOperators(field.Type, field.Multiple);
		// Esc, a click outside or a repeated click on the control only close the popup, and a
		// closed popup stays in the manager registry holding this row - so the previous menu
		// goes before a new one is built.
		this.#destroyOperatorMenu();
		this.#operatorMenu = new Menu({
			id: `bp-condition-operator-menu-${Text.getRandom()}`,
			bindElement: this.operatorEditorNode,
			maxHeight: OPERATOR_MENU_MAX_HEIGHT,
			items: Object.entries(operatorList).map(([operator, label]) => ({
				// MenuItem escapes only ["'<>] for the `text` option and leaves `&` alone on purpose
				// (`encodeSafe` in main/install/js/main/popup/src/menu/menu-item.ts), then renders the
				// result as html - so the two encoders compose instead of escaping twice, and an
				// entity sequence written inside the label survives to the user.
				text: Text.encode(label),
				dataset: { testid: `bp-condition-operator-item-${operator}` },
				onclick: () => {
					this.#destroyOperatorMenu();
					// The value was entered under the previous operator: the new one gets it in its own
					// shape, or none at all. setValue() collapses '=' / '!=' into the empty operators,
					// so the picked operator is set after it.
					this.#condition.setValue(adaptValueToOperator(operator, this.#condition.value));
					this.#condition.setOperator(operator);
					if (this.operatorNode)
					{
						this.operatorNode.value = operator;
					}

					// Same order as on a field change: transport and consumer before the repaint.
					this.updateValueNode();
					this.emit('onChange', new BaseEvent({ data: { conditionSelector: this } }));
					this.#refreshNewValueRow();
					this.setLabelText();
				},
			})),
		});
		this.#operatorMenu.show();
	}

	#destroyOperatorMenu()
	{
		if (this.#operatorMenu)
		{
			this.#operatorMenu.close();
			this.#operatorMenu.destroy();
			this.#operatorMenu = null;
		}
	}

	// The value is a live control, like the fields of an action construction: it is rendered at once,
	// keeps its own value selector working and never swaps between a caption and an editor.
	#renderValueEditor(field: ?Object)
	{
		if (!this.valueEditorNode)
		{
			return;
		}

		Dom.clean(this.valueEditorNode);
		if (!field)
		{
			return;
		}

		Dom.append(
			this.#getValueNode(field, this.#condition.value, this.#condition.operator),
			this.valueEditorNode,
		);
	}

	#refreshNewValueRow()
	{
		if (this.#viewMode !== ConditionViewMode.New || !this.node)
		{
			return;
		}

		const currentRow = this.node.querySelector('.bizproc-condition-row__value');
		const nextRow = this.#createNewValueRow();
		if (currentRow && nextRow === '')
		{
			Dom.remove(currentRow);
			this.valueEditorNode = null;

			return;
		}
		if (!currentRow && nextRow !== '')
		{
			this.operatorEditorNode.parentNode.after(nextRow);

			return;
		}
		if (currentRow && nextRow !== '')
		{
			Dom.replace(currentRow, nextRow);
		}
	}

	showPopup()
	{
		if (this.popup)
		{
			this.popup.show();

			return;
		}

		const fields = this.filterFields();

		const objectSelect = Tag.render`<input type="hidden" class="bizproc-automation-popup-settings-dropdown"/>`;
		const { root: fieldTriggerWrapper, fieldSelectLabel, fieldSelect } = this.#createFieldTrigger();

		Event.bind(
			fieldSelectLabel,
			'click',
			this.onFieldSelectorClick.bind(this, fieldSelectLabel, fieldSelect, fields, objectSelect),
		);

		let selectedField = this.getField(this.#condition.object, this.#condition.field);
		if (!this.#condition.field)
		{
			selectedField = fields[0];
		}

		this.#selectedField = selectedField;

		fieldSelect.value = selectedField.Id;
		objectSelect.value = selectedField.ObjectId ?? this.#condition.object;
		fieldSelectLabel.textContent = selectedField.Name;

		const valueInput = this.#getValueNode(selectedField, this.#condition.value, this.#condition.operator);
		const valueWrapper = Tag.render`<div class="bizproc-automation-popup-settings" data-testid="bp-condition-value">${valueInput}</div>`;
		this.#nameValueControls(valueWrapper);

		const operatorSelect = this.createOperatorNode(selectedField, valueWrapper);
		if (this.#condition.field !== '')
		{
			operatorSelect.value = this.#condition.operator;
		}

		const { root: form, operatorWrapper } = Tag.render`
			<form
				class="bizproc-automation-popup-select-block bizproc-automation-condition-form"
				data-testid="bp-condition-form"
			>
				${fieldTriggerWrapper}
				<div ref="operatorWrapper" class="bizproc-automation-popup-settings">${operatorSelect}</div>
				${valueWrapper}
			</form>
		`;
		Event.bind(fieldSelect, 'change', this.onFieldChange.bind(
			this,
			fieldSelect,
			operatorWrapper,
			valueWrapper,
			objectSelect,
		));

		this.popup = new Popup({
			id: 'bizproc-automation-popup-set',
			bindElement: this.labelNode,
			content: form,
			closeByEsc: true,
			ariaLabel: Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_TITLE'),
			buttons: [
				new Button({
					color: Button.Color.PRIMARY,
					text: Loc.getMessage('BIZPROC_JS_AUTOMATION_CHOOSE_BUTTON_CAPS'),
					dataset: { testid: 'bp-condition-choose' },
					onclick: () => {
						this.#applyPopupChoice(objectSelect, fieldSelect, operatorWrapper, valueWrapper);
						this.popup.close();
					},
				}),
				new CancelButton({
					text: Loc.getMessage('BIZPROC_JS_AUTOMATION_CANCEL_BUTTON_CAPS'),
					dataset: { testid: 'bp-condition-cancel' },
					onclick: () => {
						this.popup.close();
					},
				}),
			],
			className: 'bizproc-automation-popup-set',
			closeIcon: false,
			autoHide: false,
			events: this.#createPopupEvents(fieldSelectLabel),
			titleBar: false,
			angle: true,
			overlay: { backgroundColor: 'transparent' },
			offsetLeft: 45,
		});

		this.#subscribeValueRender(valueWrapper);
		this.popup.show();
	}

	#createPopupEvents(firstControl: HTMLElement): Object
	{
		return {
			// Runs before a focus trap activates, and the trap keeps a focus it finds on a control inside.
			onAfterShow: () => {
				if (this.#shouldTakeFocus(this.popup.getPopupContainer()))
				{
					firstControl.focus();
				}
			},
			onClose: () => {
				const shouldReturnFocus = this.#shouldReturnFocus(this.popup.getPopupContainer());
				this.#unsubscribeValueRender();
				this.popup.destroy();
				if (this.fieldDialog)
				{
					this.fieldDialog.destroy();
					delete this.fieldDialog;
				}

				delete this.popup;
				if (shouldReturnFocus)
				{
					this.labelNode?.focus();
				}
			},
		};
	}

	// The window opened from the row takes the focus onto its first control, unless one inside has it.
	#shouldTakeFocus(popupContainer: HTMLElement): boolean
	{
		if (this.#viewMode !== ConditionViewMode.Legacy)
		{
			return false;
		}

		const activeElement = document.activeElement;

		return !activeElement || activeElement === popupContainer || !popupContainer.contains(activeElement);
	}

	// The caption of the trigger is overwritten with the name of the picked field, so the prefix
	// of its accessible name is a node of its own beside it.
	#createFieldTrigger(): { root: HTMLElement, fieldSelectLabel: HTMLButtonElement, fieldSelect: HTMLInputElement }
	{
		const uid = Text.getRandom();
		const triggerId = `bp-condition-field-trigger-${uid}`;
		const prefixId = `bp-condition-field-prefix-${uid}`;
		const prefix = Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_FIELD');

		return Tag.render`
			<div class="bizproc-automation-popup-settings">
				<span id="${prefixId}" hidden>${Text.encode(prefix)}</span>
				<button
					ref="fieldSelectLabel"
					type="button"
					id="${triggerId}"
					class="bizproc-automation-popup-settings-dropdown"
					data-testid="bp-condition-field-trigger"
					aria-haspopup="dialog"
					aria-labelledby="${prefixId} ${triggerId}"
				>
					<input ref="fieldSelect" type="hidden" class="bizproc-automation-popup-settings-dropdown"/>
				</button>
			</div>
		`;
	}

	#applyPopupChoice(objectSelect, fieldSelect, operatorWrapper, valueWrapper)
	{
		this.#condition.setObject(objectSelect.value);
		this.#condition.setField(fieldSelect.value);
		const selectedOperator = operatorWrapper.firstChild.value;
		this.#condition.setOperator(selectedOperator);

		const valueInputs = this.#getPopupValueInputs(valueWrapper);
		let value = '';

		if (valueInputs.length > 0)
		{
			const lastInput = valueInputs[valueInputs.length - 1];
			value = lastInput.value;

			if (this.#condition.operator === Operator.BETWEEN && valueInputs.length > 1)
			{
				value = [valueInputs[0].value, valueInputs[1].value];
			}
			else if (
				isMultiValueOperator(this.#condition.operator)
				&& lastInput.multiple
			)
			{
				value = [...lastInput.selectedOptions].map((option) => option.value);
			}

			this.#condition.setValue(value);
		}
		else
		{
			this.#condition.setValue('');
		}
		if (this.#shouldRestoreOperatorAfterValueSet(selectedOperator, value))
		{
			this.#condition.setOperator(selectedOperator);
		}

		this.setLabelText();

		const field = this.getField(this.#condition.object, this.#condition.field);
		if (field && field.Type === 'UF:address')
		{
			const input = valueWrapper.querySelector(`[name="${this.#fieldPrefix}value"]`);
			this.#condition.setValue(input ? input.value : '');
			this.#condition.setOperator(selectedOperator);
		}
		this.updateValueNode();
		this.emit('onChange', new BaseEvent({ data: { conditionSelector: this } }));
	}

	// The focus left inside the closing window, or dropped to the page with it, goes back to the row.
	// A focus already moved elsewhere - by the user or by a focus trap - stays where it is.
	#shouldReturnFocus(popupContainer: HTMLElement): boolean
	{
		if (this.#viewMode !== ConditionViewMode.Legacy)
		{
			return false;
		}

		const activeElement = document.activeElement;

		return !activeElement || activeElement === document.body || popupContainer.contains(activeElement);
	}

	// The value is drawn by the field-type registry, whose controls carry no name of their own.
	#nameValueControls(valueWrapper: HTMLElement)
	{
		labelControls(valueWrapper, Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_VALUE'), {
			controlSelector: VALUE_CONTROL_SELECTOR,
			groupSelector: VALUE_GROUP_SELECTOR,
		});
	}

	// A control drawn on the server replaces its placeholder after the window has named the value,
	// so the value is named again each time one arrives while the window is open.
	#subscribeValueRender(valueWrapper: HTMLElement)
	{
		this.#unsubscribeValueRender();
		if (this.#viewMode !== ConditionViewMode.Legacy)
		{
			return;
		}

		const fieldName = `${this.#fieldPrefix}value`;
		this.#onValueRendered = (event: BaseEvent) => {
			if (event.getData()?.fieldName === fieldName)
			{
				this.#nameValueControls(valueWrapper);
			}
		};
		EventEmitter.subscribe(VALUE_RENDER_FINISHED_EVENT, this.#onValueRendered);
	}

	#unsubscribeValueRender()
	{
		if (this.#onValueRendered)
		{
			EventEmitter.unsubscribe(VALUE_RENDER_FINISHED_EVENT, this.#onValueRendered);
			this.#onValueRendered = null;
		}
	}

	onFieldSelectorClick(fieldSelectLabel, fieldSelect, fields, objectSelect, event)
	{
		if (!this.fieldDialog)
		{
			this.fieldDialog = this.#context.createFieldMenu(this.#condition, {
				fields: this.#fields,
				rootGroupTitle: this.#rootGroupTitle,
				onOpenFieldMenu: this.#onOpenFieldMenu,
				target: fieldSelectLabel,
				onFieldChange: (property) => {
					fieldSelectLabel.textContent = property.Name;
					fieldSelect.value = property.Id;
					objectSelect.value = property.ObjectId;
					BX.fireEvent(fieldSelect, 'change');
				},
			});
		}

		if (this.fieldDialog)
		{
			this.fieldDialog.openMenu(event);
		}
	}

	updateValueNode()
	{
		if (this.#condition)
		{
			if (this.objectNode)
			{
				this.objectNode.value = this.#condition.object;
			}

			if (this.fieldNode)
			{
				this.fieldNode.value = this.#condition.field;
			}

			if (this.operatorNode)
			{
				this.operatorNode.value = this.#condition.operator;
			}

			if (this.valueNode)
			{
				this.valueNode.value = serializeConditionValue(this.#condition.operator, this.#condition.value);
			}

			if (this.#condition.operator === Operator.BETWEEN)
			{
				const value2 = this.#getSecondValue();
				if (this.#valueNode2)
				{
					this.#valueNode2.value = value2;
				}
				else
				{
					this.#valueNode2 = this.#createValueNode(value2);
					Dom.append(this.#valueNode2, this.node);
				}
			}
			else if (Type.isDomNode(this.#valueNode2))
			{
				Dom.remove(this.#valueNode2);
				this.#valueNode2 = null;
			}
		}
	}

	onFieldChange(selectNode: Node, conditionWrapper: Node, valueWrapper: Node, objectSelect)
	{
		const field = this.getField(objectSelect.value, selectNode.value);
		const operatorNode = this.createOperatorNode(field, valueWrapper);
		const value = this.#shouldResetValueAfterFieldChange(this.#selectedField, field)
			? ''
			: this.#getCurrentPopupValue(valueWrapper, this.#condition.value)
		;

		this.#selectedField = field;

		// keep selected operator if possible
		if (this.getOperators(field.Type, field.Multiple)[conditionWrapper.firstChild.value])
		{
			operatorNode.value = conditionWrapper.firstChild.value;
		}

		conditionWrapper.replaceChild(operatorNode, conditionWrapper.firstChild);
		this.onOperatorChange(operatorNode, field, valueWrapper, value);
	}

	#shouldRestoreOperatorAfterValueSet(operator: string, value): boolean
	{
		return !(
			(operator === Operator.IN || operator === Operator.NOT_IN)
			&& Type.isArray(value)
			&& value.every((item) => item === '')
		);
	}

	#shouldResetValueAfterFieldChange(previousField: ?Object, field: Object): boolean
	{
		return Boolean(
			previousField
			&& (
				field.Type !== previousField.Type
				|| Boolean(field.Multiple) !== Boolean(previousField.Multiple)
			),
		);
	}

	#getCurrentPopupValue(valueWrapper: HTMLElement, fallback): mixed
	{
		const valueInputs = this.#getPopupValueInputs(valueWrapper);
		if (valueInputs.length === 0)
		{
			return fallback;
		}

		const lastInput = valueInputs[valueInputs.length - 1];
		if (valueInputs.length > 1)
		{
			return [valueInputs[0].value, valueInputs[1].value];
		}

		if (lastInput.multiple)
		{
			return [...lastInput.selectedOptions].map((option) => option.value);
		}

		return lastInput.value;
	}

	onOperatorChange(selectNode: Node, field: Object, valueWrapper: HTMLElement, value: mixed)
	{
		const isDomEvent = Type.isObjectLike(value) && value.target === selectNode;
		const currentValue = arguments.length > 3 && !isDomEvent
			? value
			: this.#getCurrentPopupValue(valueWrapper, this.#condition.value)
		;

		Dom.clean(valueWrapper);

		Dom.append(
			this.#getValueNode(field, adaptValueToOperator(selectNode.value, currentValue), selectNode.value),
			valueWrapper,
		);
		this.#nameValueControls(valueWrapper);
	}

	#getValueNode(field: {}, value, operator: string): any
	{
		if (operator === Operator.BETWEEN)
		{
			return Tag.render`
				<div>
					${this.createValueNode(field, Type.isArrayFilled(value) ? value[0] : value)}
					<div style="height: 8px;"></div>
					${this.createValueNode(field, Type.isArrayFilled(value) ? value[1] : '')}
				</div>
			`;
		}

		if (!operator.includes('empty'))
		{
			const multiValueSelect = (
				field.Type === 'select'
				&& isMultiValueOperator(operator)
			);

			return this.createValueNode(field, value, multiValueSelect);
		}

		return '';
	}

	getField(object, id)
	{
		return this.#context.resolveField(object, id);
	}

	getOperators(fieldType, multiple): {}
	{
		const allLabels = Operator.getAllLabels();

		let list = {
			'!empty': allLabels[Operator.NOT_EMPTY],
			'empty': allLabels[Operator.EMPTY],
			'=': allLabels[Operator.EQUAL],
			'!=': allLabels[Operator.NOT_EQUAL],
		};
		switch (fieldType)
		{
			case 'file':
			case 'UF:crm':
			case 'UF:resourcebooking':
			case 'email':
			case 'phone':
			case 'web':
			case 'im':
				list = {
					'!empty': allLabels[Operator.NOT_EMPTY],
					'empty': allLabels[Operator.EMPTY],
				};
				break;
			case 'bool':
			case 'entityselector':
				if (multiple)
				{
					list[Operator.CONTAIN] = allLabels[Operator.CONTAIN];
					list[Operator.NOT_CONTAIN] = allLabels[Operator.NOT_CONTAIN];
				}
				break;
			case 'select':
				list[Operator.IN] = allLabels[Operator.IN];
				list[Operator.NOT_IN] = allLabels[Operator.NOT_IN];
				if (multiple)
				{
					list[Operator.CONTAIN] = allLabels[Operator.CONTAIN];
					list[Operator.NOT_CONTAIN] = allLabels[Operator.NOT_CONTAIN];
				}
				break;
			case 'user':
				list[Operator.IN] = allLabels[Operator.IN];
				list[Operator.NOT_IN] = allLabels[Operator.NOT_IN];
				list[Operator.CONTAIN] = allLabels[Operator.CONTAIN];
				list[Operator.NOT_CONTAIN] = allLabels[Operator.NOT_CONTAIN];
				break;
			default:
				list[Operator.IN] = allLabels[Operator.IN];
				list[Operator.NOT_IN] = allLabels[Operator.NOT_IN];
				list[Operator.CONTAIN] = allLabels[Operator.CONTAIN];
				list[Operator.NOT_CONTAIN] = allLabels[Operator.NOT_CONTAIN];
				list[Operator.GREATER_THEN] = allLabels[Operator.GREATER_THEN];
				list[Operator.GREATER_THEN_OR_EQUAL] = allLabels[Operator.GREATER_THEN_OR_EQUAL];
				list[Operator.LESS_THEN] = allLabels[Operator.LESS_THEN];
				list[Operator.LESS_THEN_OR_EQUAL] = allLabels[Operator.LESS_THEN_OR_EQUAL];
		}

		if (['time', 'date', 'datetime', 'int', 'double'].includes(fieldType) || Type.isUndefined(fieldType))
		{
			list[Operator.BETWEEN] = allLabels[Operator.BETWEEN];
		}

		return list;
	}

	getOperatorLabel(id): string
	{
		return Operator.getOperatorLabel(id);
	}

	filterFields()
	{
		const filtered = [];
		for (let i = 0; i < this.#fields.length; ++i)
		{
			const type = this.#fields[i].Type;

			if (
				type === 'bool'
				|| type === 'date'
				|| type === 'datetime'
				|| type === 'double'
				|| type === 'file'
				|| type === 'int'
				|| type === 'select'
				|| type === 'string'
				|| type === 'text'
				|| type === 'user'
				|| type === 'UF:money'
				|| type === 'UF:crm'
				|| type === 'UF:resourcebooking'
				|| type === 'UF:url'
				|| type === 'UF:iblock_element'
				|| type === 'E:EList'
			)
			{
				filtered.push(this.#fields[i]);
			}
			else
			{
				// TODO add support of custom types
			}
		}

		return filtered;
	}

	createValueNode(docField, value, multiple: boolean = false)
	{
		const docType = this.#context.getDocumentType();

		const field = Runtime.clone(docField);
		field.Multiple = multiple;

		let valueNodes;
		if (this.#customSelectorFn && field.Type === 'user')
		{
			valueNodes = BX.Bizproc.FieldType.renderControlDesigner(
				docType,
				field,
				`${this.#fieldPrefix}value`,
				value,
				false,
			);
		}
		else
		{
			valueNodes = BX.Bizproc.FieldType.renderControlPublic(
				docType,
				field,
				`${this.#fieldPrefix}value`,
				value,
				false,
			);
		}

		valueNodes.querySelectorAll('[data-role]').forEach((node) => {
			const selector = this.#context.createValueSelector(node, {
				rootGroupTitle: this.#rootGroupTitle,
				customSelectorFn: this.#customSelectorFn,
			});

			if (selector)
			{
				if (this.#showValuesSelector === true)
				{
					if (Type.isFunction(this.#onOpenMenu))
					{
						selector.subscribe('onOpenMenu', this.#onOpenMenu);
					}
					if (
						['date', 'datetime'].includes(node.getAttribute('data-selector-type'))
						&& node.nextElementSibling?.classList.contains('calendar-icon')
					)
					{
						Dom.remove(node.nextElementSibling);
					}
					selector.renderTo(node);
				}
				else
				{
					selector.targetInput = node;
					selector.parseTargetProperties();
				}
			}
		});

		return valueNodes;
	}

	createOperatorNode(field, valueWrapper)
	{
		const select = Dom.create('select', {
			attrs: { className: 'bizproc-automation-popup-settings-dropdown' },
			dataset: { testid: 'bp-condition-operator' },
		});
		Dom.attr(select, 'aria-label', Loc.getMessage('BIZPROC_JS_AUTOMATION_CONDITION_OPERATOR'));

		const operatorList = this.getOperators(field.Type, field.Multiple);
		for (const operatorId in operatorList)
		{
			if (!operatorList.hasOwnProperty(operatorId))
			{
				continue;
			}

			Dom.append(
				Tag.render`
					<option value="${Text.encode(operatorId)}">${Text.encode(operatorList[operatorId])}</option>
				`,
				select,
			);
		}

		Event.bind(select, 'change', this.onOperatorChange.bind(
			this,
			select,
			field,
			valueWrapper,
		));

		return select;
	}

	removeCondition(event: Event)
	{
		this.emit('onRemoveConditionClick', new BaseEvent({ data: { conditionSelector: this } }));
		this.#fieldSelector?.destroy();
		this.#fieldSelector = null;
		this.#destroyOperatorMenu();

		this.#condition = null;
		Dom.remove(this.node);

		this.labelNode = null;
		this.fieldEditorNode = null;
		this.operatorEditorNode = null;
		this.valueEditorNode = null;
		this.fieldNode = null;
		this.operatorNode = null;
		this.valueNode = null;
		this.#valueNode2 = null;
		this.node = null;

		event.stopPropagation();
	}

	changeJoiner(btn: Element, event: Event)
	{}

	destroy()
	{
		this.#fieldSelector?.destroy();
		this.#fieldSelector = null;
		this.#destroyOperatorMenu();

		if (this.popup)
		{
			this.popup.close();
		}
	}
}
