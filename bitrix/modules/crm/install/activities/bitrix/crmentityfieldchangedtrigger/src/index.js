import { Tag, Event, ajax, Dom, Type, Runtime, Reflection } from 'main.core';
import type { BaseEvent } from 'main.core.events';

import { ReactionModeControl } from './reaction-mode-control';
import type { ActivityField, RadioButtonExports } from './reaction-mode-control';

const RADIO_BUTTON_EXTENSION = 'ui.system.radiobutton';
const DOCUMENT_ROW_ID = 'row_Document';
const CELL_MODE_LEGACY = 'legacy';
const CELL_MODE_FRAMEWORK = 'framework';

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

export class CrmEntityFieldChangedTriggerRenderer
{
	#documentType: string[] = ['bizproc', 'Bitrix\\Bizproc\\Public\\Entity\\Document\\Workflow', 'WORKFLOW'];
	#form: HTMLFormElement = null;
	#categoryRow: HTMLElement = null;
	#categoryCell: HTMLElement = null;
	#categoryControlMultiple: ?boolean = null;
	#categoryMode: ?string = null;
	#fieldsCell: ?HTMLElement = null;
	#fieldsMode: string = CELL_MODE_LEGACY;
	#activityFields: { [key: string]: ActivityField } = {};
	#fieldManager: ?Object = null;
	#fieldIds: { [fieldName: string]: string } = {};
	#reactionMode: ?ReactionModeControl = null;
	#radioButtonExtension: ?Promise<RadioButtonExports> = null;
	#onDocumentChangeHandler: Function = null;
	#onDocumentDeselectHandler: Function = null;

	constructor()
	{
		this.#onDocumentChangeHandler = this.#onDocumentChange.bind(this);
		this.#onDocumentDeselectHandler = this.#onDocumentDeselect.bind(this);
		// The editor builds the renderer before it renders the controls, so the primitive of the mode
		// switcher loads alongside them instead of once the form is already on screen. The editor builds
		// the renderer without a try/catch, so the call is deferred and its failure stays a rejection.
		this.#radioButtonExtension = Promise.resolve().then(() => Runtime.loadExtension(RADIO_BUTTON_EXTENSION));
		// A form without the mode control never awaits it, and the switcher reports its own failure.
		this.#radioButtonExtension.catch(() => null);
	}

	// Not an async method: parts of the editor call it without awaiting the result, so the form is left
	// ready once the call returns. Only the mode switcher is rendered later, through the promise.
	afterFormRender(
		form: HTMLFormElement,
		activityFields: { [key: string]: ActivityField } = {},
		context?: AfterFormRenderContext,
	): Promise<void>
	{
		this.#form = form;
		this.#activityFields = activityFields ?? {};
		this.#categoryRow = form.querySelector('#row_categoryId');
		this.#categoryCell = this.#categoryRow?.querySelector('.field-row > div') ?? this.#categoryRow?.querySelector('td:last-child');
		this.#categoryMode = this.#detectCellMode(this.#categoryCell);
		const fieldsRow = form.querySelector('#row_Fields');
		this.#fieldsCell = fieldsRow?.querySelector('.field-row > div') ?? fieldsRow?.querySelector('td:last-child');
		// Without a cell the tracked fields keep the path of a server-rendered select addressed by id_Fields.
		this.#fieldsMode = this.#detectCellMode(this.#fieldsCell) ?? CELL_MODE_LEGACY;
		this.#rememberCategoryControlMode();
		this.#applyListCategoryOptions(context);
		this.#bindEvents();
		this.#syncCategoryRowVisibility();
		setTimeout(() => this.#syncCategoryRowVisibility());

		this.#reactionMode = ReactionModeControl.find(form, activityFields, this.#radioButtonExtension);

		return this.#reactionMode?.apply() ?? Promise.resolve();
	}

	/**
	 * The server draws a <select> into the cell, the fields framework draws its own markup: whoever drew
	 * the field redraws it for a new document.
	 */
	#detectCellMode(cell: ?HTMLElement): ?string
	{
		if (!cell)
		{
			return null;
		}

		return cell.querySelector('select') ? CELL_MODE_LEGACY : CELL_MODE_FRAMEWORK;
	}

	#bindEvents(): void
	{
		Event.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', this.#onDocumentChangeHandler);
		Event.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', this.#onDocumentDeselectHandler);
	}

	#getFieldsSelect(): ?HTMLSelectElement
	{
		return this.#form?.id_Fields ?? null;
	}

	#renderFieldsControl(options: {[key: string]: string}): void
	{
		const selectElement = this.#getFieldsSelect();
		if (!selectElement)
		{
			return;
		}

		Dom.clean(selectElement);
		for (const [value, text] of Object.entries(options))
		{
			const option = Tag.render`<option value="${value}"></option>`;
			option.textContent = text;
			selectElement.add(option);
		}
	}

	#getCurrentCategorySelect(): ?HTMLSelectElement
	{
		return this.#categoryCell?.querySelector('select[name="categoryId"], select[name="categoryId[]"]');
	}

	#resetCategorySelection(): void
	{
		const selectElement = this.#getCurrentCategorySelect();
		if (!selectElement)
		{
			return;
		}

		selectElement.value = '';
		selectElement.selectedIndex = 0;
	}

	#hasCategoryOptions(): boolean
	{
		const selectElement = this.#getCurrentCategorySelect();
		if (!selectElement)
		{
			return false;
		}

		return Array.from(selectElement.options).some((option) => option.value !== '');
	}

	#syncCategoryRowVisibility(): void
	{
		if (this.#categoryMode === CELL_MODE_FRAMEWORK)
		{
			const options = this.#activityFields.categoryId?.property?.Options ?? {};
			this.#toggleCategoryRow(Object.keys(options).some((key) => key !== ''));

			return;
		}

		this.#toggleCategoryRow(this.#hasCategoryOptions());
	}

	#toggleCategoryRow(isVisible: boolean): void
	{
		if (!this.#categoryRow)
		{
			return;
		}

		if (isVisible)
		{
			Dom.show(this.#categoryRow);
		}
		else
		{
			Dom.hide(this.#categoryRow);
		}
	}

	#createCategoryProperty(options: {[key: string]: string}): Object
	{
		this.#rememberCategoryControlMode();

		return {
			Type: 'select',
			FieldName: 'categoryId',
			Multiple: this.#categoryControlMultiple === true,
			Options: options,
			Required: false,
			AllowSelection: false,
		};
	}

	#rememberCategoryControlMode(): void
	{
		if (Type.isBoolean(this.#categoryControlMultiple))
		{
			return;
		}

		const select = this.#getCurrentCategorySelect();
		if (!select)
		{
			return;
		}

		this.#categoryControlMultiple = select.multiple || select.name === 'categoryId[]';
	}

	#renderCategoryControl(options: {[key: string]: string}): void
	{
		if (!this.#categoryCell)
		{
			return;
		}

		const control = BX.Bizproc.FieldType.renderControl(
			this.#documentType,
			this.#createCategoryProperty(options),
			'categoryId',
			'',
		);

		Dom.clean(this.#categoryCell);
		Dom.append(control, this.#categoryCell);
		this.#resetCategorySelection();
		this.#toggleCategoryRow(Object.keys(options).length > 0);
	}

	#renderCategoryField(options: {[key: string]: string}): void
	{
		this.#renderFrameworkField(this.#categoryCell, 'categoryId', options);
		this.#toggleCategoryRow(Object.keys(options).length > 0);
	}

	#renderFieldsField(options: {[key: string]: string}): void
	{
		this.#renderFrameworkField(this.#fieldsCell, 'Fields', options);
		this.#reactionMode?.refreshFieldsError();
	}

	/**
	 * The property keeps the multiplicity and the view of the field; only the options come from the document.
	 * Without the fields framework on the page the field is drawn by the server control renderer, so the
	 * form still carries a value to save.
	 */
	#renderFrameworkField(cell: HTMLElement, fieldName: string, options: {[key: string]: string}): void
	{
		const property = {
			...this.#activityFields[fieldName]?.property,
			FieldName: fieldName,
			Options: this.#toFrameworkOptions(options),
		};

		const FieldManager = Reflection.getClass('BX.Bizproc.Fields.FieldManager');
		if (!FieldManager)
		{
			const control = BX.Bizproc.FieldType.renderControl(this.#documentType, property, fieldName, '');
			Dom.clean(cell);
			Dom.append(control, cell);

			return;
		}

		if (!this.#fieldManager)
		{
			const RenderMode = Reflection.getClass('BX.Bizproc.Fields.RenderMode');
			this.#fieldManager = new FieldManager({
				documentType: this.#documentType,
				renderMode: RenderMode?.NewDesigner ?? 'new-designer',
				showLabels: false,
			});
		}

		if (this.#fieldIds[fieldName])
		{
			this.#fieldManager.releaseField(this.#fieldIds[fieldName]);
		}

		const { fieldId, node } = this.#fieldManager.renderField({ property, fieldName, value: null });
		this.#fieldIds[fieldName] = fieldId;
		Dom.clean(cell);
		Dom.append(node, cell);
	}

	/**
	 * A map with the keys 0, 1, ... arrives from JSON as a list of names, while the framework reads a list
	 * as [{ value, name }] and would draw it empty.
	 */
	#toFrameworkOptions(options: {[key: string]: string} | string[]): {[key: string]: string} | Object[]
	{
		if (!Type.isArray(options))
		{
			return options;
		}

		return Object.entries(options).map(([value, name]) => ({ value, name }));
	}

	/**
	 * The funnels of a deal (ids 0, 1, ...) reach the framework as a list of names and are drawn empty, while
	 * the "Document" row of a deal is hidden and never sends them again: they are handed over in the shape
	 * the framework reads, and the saved choice is picked again among them.
	 */
	#applyListCategoryOptions(context: ?AfterFormRenderContext): void
	{
		const field = this.#activityFields.categoryId;
		if (!Type.isObject(context) || !context.isActive() || !Type.isArray(field?.property?.Options))
		{
			return;
		}

		// An empty list has nothing to apply, while applying it redraws the field and detaches the category cell
		if (field.property.Options.length === 0)
		{
			return;
		}

		const options = this.#toFrameworkOptions(field.property.Options);
		if (!context.applyFieldProperty('categoryId', { Options: options }))
		{
			return;
		}

		const values = (Type.isArray(field.value) ? field.value : [field.value])
			.filter((value) => !Type.isNil(value) && value !== '')
			.map(String)
		;
		if (values.length > 0 && context.isActive())
		{
			context.writeFieldValue('categoryId', field.property.Multiple === true ? values : values[0]);
		}
	}

	/**
	 * The dialog events are global: the selectors of "Funnels", "Fields" and of other forms reach the handlers
	 * too. Only the dialog of the own "Document" row changes the document, and without the row there is none.
	 */
	#isOwnDocumentEvent(event: BaseEvent): boolean
	{
		const { item } = event.getData();
		const targetNode = item?.getDialog?.()?.getTargetNode?.();
		const documentRow = this.#form?.querySelector(`#${DOCUMENT_ROW_ID}`);

		if (!Type.isDomNode(documentRow) || !Type.isDomNode(targetNode))
		{
			return false;
		}

		return documentRow.contains(targetNode);
	}

	#applyDocumentData(categories: {[key: string]: string}, fields: {[key: string]: string}): void
	{
		if (this.#categoryMode === CELL_MODE_FRAMEWORK)
		{
			this.#renderCategoryField(categories);
		}
		else
		{
			this.#renderCategoryControl(categories);
		}

		if (this.#fieldsMode === CELL_MODE_FRAMEWORK)
		{
			this.#renderFieldsField(fields);
		}
		else
		{
			this.#renderFieldsControl(fields);
		}
	}

	#onDocumentChange(event: BaseEvent): void
	{
		if (!this.#isOwnDocumentEvent(event))
		{
			return;
		}

		const { item } = event.getData();
		const requestData = {
			documentType: this.#documentType,
			activity: 'CrmEntityFieldChangedTrigger',
			params: { document: item.id, form_name: 'document' },
		};

		ajax.runAction(
			'bizproc.activity.request',
			{
				// The Nodes editor names its template: the server grants the request by the right on it.
				data: Reflection.getClass('BX.Bizproc.EditorTemplateContext')?.appendTo(requestData) ?? requestData,
			},
		).then((response) => {
			const data = response.data;
			if (!Type.isPlainObject(data))
			{
				return;
			}

			this.#applyDocumentData(data.categories ?? {}, data.fields ?? {});
		}).catch((e) => console.error(e));
	}

	#onDocumentDeselect(event: BaseEvent): void
	{
		if (!this.#isOwnDocumentEvent(event))
		{
			return;
		}

		this.#applyDocumentData({}, {});
	}

	destroy(): void
	{
		this.#form = null;
		this.#categoryRow = null;
		this.#categoryCell = null;
		this.#categoryControlMultiple = null;
		this.#categoryMode = null;
		this.#fieldsCell = null;
		this.#fieldsMode = CELL_MODE_LEGACY;
		this.#activityFields = {};
		this.#fieldManager?.destroy();
		this.#fieldManager = null;
		this.#fieldIds = {};
		this.#reactionMode?.destroy();
		this.#reactionMode = null;
		Event.EventEmitter.unsubscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', this.#onDocumentChangeHandler);
		Event.EventEmitter.unsubscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', this.#onDocumentDeselectHandler);
	}
}
