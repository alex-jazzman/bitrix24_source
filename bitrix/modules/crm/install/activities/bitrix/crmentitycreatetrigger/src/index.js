import { Event, ajax, Dom, Type, Reflection } from 'main.core';
import type { BaseEvent } from 'main.core.events';

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

export class CrmEntityCreateTriggerRenderer
{
	#documentType: string[] = ['bizproc', 'Bitrix\\Bizproc\\Public\\Entity\\Document\\Workflow', 'WORKFLOW'];
	#form: HTMLFormElement = null;
	#categoryRow: HTMLElement = null;
	#categoryCell: HTMLElement = null;
	#categoryControlMultiple: ?boolean = null;
	#activityFields: Object = {};
	#isFrameworkCell: boolean = false;
	#fieldManager: ?Object = null;
	#categoryFieldId: ?string = null;
	#onDocumentChangeHandler: Function = null;
	#onDocumentDeselectHandler: Function = null;

	constructor()
	{
		this.#onDocumentChangeHandler = this.#onDocumentChange.bind(this);
		this.#onDocumentDeselectHandler = this.#onDocumentDeselect.bind(this);
	}

	afterFormRender(form: HTMLFormElement, activityFields: Object = {}, context?: AfterFormRenderContext): void
	{
		this.#form = form;
		this.#activityFields = activityFields;
		this.#categoryRow = form.querySelector('#row_categoryId');
		this.#categoryCell = this.#categoryRow?.querySelector('.field-row > div') ?? this.#categoryRow?.querySelector('td:last-child');
		// The fields framework of the new designer leaves no <select> in the cell.
		this.#isFrameworkCell = Boolean(this.#categoryCell) && !this.#categoryCell.querySelector('select');
		this.#rememberCategoryControlMode();
		this.#applyListCategoryOptions(context);
		this.#bindEvents();
		this.#syncCategoryRowVisibility();
		setTimeout(() => this.#syncCategoryRowVisibility());
	}

	#bindEvents(): void
	{
		Event.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', this.#onDocumentChangeHandler);
		Event.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', this.#onDocumentDeselectHandler);
	}

	#getCurrentCategorySelect(): ?HTMLSelectElement
	{
		return this.#categoryCell?.querySelector('select[name="categoryId"], select[name="categoryId[]"]');
	}

	#getCurrentDocumentValue(): string
	{
		return this.#form?.querySelector('[name="Document"]')?.value ?? '';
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
		if (this.#isFrameworkCell)
		{
			return Object.keys(this.#getCategoryProperty()?.Options ?? {}).length > 0;
		}

		const selectElement = this.#getCurrentCategorySelect();
		if (!selectElement)
		{
			return false;
		}

		return Array.from(selectElement.options).some((option) => option.value !== '');
	}

	#syncCategoryRowVisibility(): void
	{
		this.#toggleCategoryRow(this.#hasCategoryOptions() || Type.isStringFilled(this.#getCurrentDocumentValue()));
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
		this.#toggleCategoryRow(Object.keys(options).length > 0 || Type.isStringFilled(this.#getCurrentDocumentValue()));
	}

	#getCategoryProperty(): ?Object
	{
		return this.#activityFields?.categoryId?.property;
	}

	#getFieldManager(): ?Object
	{
		if (!this.#fieldManager)
		{
			const FieldManager = Reflection.getClass('BX.Bizproc.Fields.FieldManager');
			if (!FieldManager)
			{
				return null;
			}

			this.#fieldManager = new FieldManager({
				documentType: this.#documentType,
				renderMode: Reflection.getClass('BX.Bizproc.Fields.RenderMode')?.NewDesigner ?? 'new-designer',
				showLabels: false,
			});
		}

		return this.#fieldManager;
	}

	#renderCategoryField(options: {[key: string]: string}): void
	{
		const fieldManager = this.#getFieldManager();
		if (!fieldManager)
		{
			this.#renderCategoryControl(options);

			return;
		}

		if (this.#categoryFieldId)
		{
			fieldManager.releaseField(this.#categoryFieldId);
		}

		const { fieldId, node } = fieldManager.renderField({
			property: { ...this.#getCategoryProperty(), Options: options },
			fieldName: 'categoryId',
			value: null,
		});
		this.#categoryFieldId = fieldId;

		Dom.clean(this.#categoryCell);
		Dom.append(node, this.#categoryCell);
		this.#toggleCategoryRow(
			Object.keys(options).length > 0 || Type.isStringFilled(this.#getCurrentDocumentValue()),
		);
	}

	/**
	 * The funnels of a deal (ids 0, 1, ...) reach the framework as a list of names and are drawn empty, while
	 * the "Document" row of a deal is hidden and never sends them again: they are handed over in the shape
	 * the framework reads, and the saved choice is picked again among them.
	 */
	#applyListCategoryOptions(context: ?AfterFormRenderContext): void
	{
		const field = this.#activityFields?.categoryId;
		if (!Type.isObject(context) || !context.isActive() || !Type.isArray(field?.property?.Options))
		{
			return;
		}

		// An empty list has nothing to apply, while applying it redraws the field and detaches the category cell
		if (field.property.Options.length === 0)
		{
			return;
		}

		const options = Object.entries(field.property.Options).map(([value, name]) => ({ value, name }));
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

	#renderCategory(options: {[key: string]: string}): void
	{
		if (this.#isFrameworkCell)
		{
			this.#renderCategoryField(options);
		}
		else
		{
			this.#renderCategoryControl(options);
		}
	}

	/**
	 * The dialog events of `ui.entity-selector` are global: the own event is the one whose dialog
	 * is anchored inside the row of "Document" of this form, so the dialog of "Funnels" is not taken
	 * for a new document.
	 */
	#isOwnDocumentEvent(event: BaseEvent): boolean
	{
		const { item } = event.getData();
		const targetNode = item?.getDialog?.()?.getTargetNode?.();
		const documentRow = this.#form?.querySelector('#row_Document');

		if (!Type.isDomNode(documentRow) || !Type.isDomNode(targetNode))
		{
			return false;
		}

		return documentRow.contains(targetNode);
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
			activity: 'CrmEntityCreateTrigger',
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
			// The funnels keyed 0, 1, ... (a deal) come as a JSON list; the framework takes an object of them.
			if (this.#isFrameworkCell && Type.isArray(data))
			{
				this.#renderCategoryField({ ...data });

				return;
			}

			if (!Type.isPlainObject(data))
			{
				return;
			}

			this.#renderCategory(data);
		}).catch((e) => console.error(e));
	}

	#onDocumentDeselect(event: BaseEvent): void
	{
		if (!this.#isOwnDocumentEvent(event))
		{
			return;
		}

		this.#renderCategory({});
	}

	destroy(): void
	{
		this.#form = null;
		this.#categoryRow = null;
		this.#categoryCell = null;
		this.#categoryControlMultiple = null;
		this.#activityFields = {};
		this.#fieldManager?.destroy();
		this.#fieldManager = null;
		this.#categoryFieldId = null;
		Event.EventEmitter.unsubscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', this.#onDocumentChangeHandler);
		Event.EventEmitter.unsubscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', this.#onDocumentDeselectHandler);
	}
}
