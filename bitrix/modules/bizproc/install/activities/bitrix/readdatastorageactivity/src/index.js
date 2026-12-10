import { Type, Dom, Tag, Text, Runtime, ajax } from 'main.core';
import {
	Context,
	ConditionGroup,
	ConditionGroupSelector,
	Document,
	getGlobalContext,
	setGlobalContext,
} from 'bizproc.automation';
import { EventEmitter, BaseEvent } from 'main.core.events';

type PropertyOptions = {
	documentType: Array<string>;
	filteringFieldsPrefix: string;
	filterFieldsMap: Object;
	conditions: Object;
	headCaption?: string;
	requiredMark?: boolean;
	collapsedCaption: string;
};

type FieldProperty = {
	Name: string;
	FieldName: string;
	Type: string;
	Required: boolean;
	AllowSelection: boolean;
	CustomType: string;
	Options: PropertyOptions;
};

type Field = {
	controlId: string;
	fieldName: string;
	property: FieldProperty;
	value: ?Object;
};

type ControlRenderers = {
	filterFields: (field: Field) => HTMLElement;
};

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

const RETURN_FIELDS_FIELD = 'return_fields';

const GET_ACTIVITY_FIELDS_MAP_ACTION = 'bizproc.v2.StorageField.getActivityFieldsMap';

export class ReadDataStorageActivityRenderer
{
	#form: ?HTMLFormElement = null;
	#options: ?PropertyOptions = null;

	#dialog: ?Object = null;

	#documentType: Array<string>;
	#document: Document;

	#storageIdDependentElements: Array<HTMLElement> = [];

	#returnFieldsMap: Map<string, Map<string, Object>> = new Map();
	#returnFieldsIds: Array<string> = [];
	#systemReturnFields: Map<string, Object> = new Map();
	#renderedReturnFieldsMap: ?Map<string, Object> = null;
	#renderedReturnFieldsStorageId: string = '';

	#filterFieldsContainer: HTMLDivElement | null = null;
	#filteringFieldsPrefix: string = '';
	#filterFieldsMap: Map<string, Object> = new Map();
	#conditionGroup: ConditionGroup | null = null;
	#conditionGroupSelector: ?ConditionGroupSelector = null;

	#currentStorageId: string = '';
	#storageBlocks: Array<Object> = [];
	#visibilityController: ?Object = null;
	#hasActiveVisibility: boolean = false;
	#context: ?AfterFormRenderContext = null;

	getControlRenderers(): ControlRenderers
	{
		return {
			filterFields: (field: Object) => {
				this.#options = field.property.Options || {};
				this.#options.headCaption = field.property.Name || '';
				this.#options.requiredMark = Boolean(field.property.RequiredMark);

				return Tag.render`
					<div data-role="bpa-sra-storage-id-dependent">
						<div data-role="bpa-sra-filter-fields-container"></div>
					</div>
				`;
			},
		};
	}

	async afterFormRender(
		form: HTMLFormElement,
		activityFields: Object = {},
		context?: AfterFormRenderContext,
	): Promise<void>
	{
		this.#context = Type.isObject(context) ? context : null;
		const { StorageSelector, mapStorageBlocksToFilterFields, resolveCurrentStorageId } = await Runtime
			.loadExtension('bizproc.storage-selector');
		if (this.#isStale())
		{
			return;
		}

		this.#form = form;
		const fields = Type.isPlainObject(activityFields) ? Object.values(activityFields) : [];
		this.#hasActiveVisibility = fields.some((field) => field?.meta?.visibilityActive === true
			&& Object.hasOwn(field.property ?? {}, 'Visibility'));
		if (this.#hasActiveVisibility)
		{
			try
			{
				const { VisibilityController } = await Runtime.loadExtension('bizproc.feature.settings-visibility');
				this.#visibilityController = new VisibilityController({
					form,
					activityFields: fields,
					getCurrentValue: (propertyKey, fieldName) => this.#getVisibilityValue(propertyKey, fieldName),
					resolveElement: (settingKey) => {
						if (settingKey === 'DynamicFilterFields')
						{
							return form.querySelector('#row_filter_fields');
						}

						return settingKey === 'ReturnFields' ? form.querySelector('#row_return_fields') : null;
					},
					onKnownState: (settingKey, state) => {
						if (state === 'visible')
						{
							if (settingKey === 'DynamicFilterFields')
							{
								this.#renderFilterFields();
							}
							else if (settingKey === 'ReturnFields')
							{
								this.#renderReturnFields();
							}
						}
					},
				});
			}
			catch
			{
				this.#visibilityController = null;
			}

			if (this.#isStale())
			{
				this.#visibilityController?.destroy();
				this.#visibilityController = null;

				return;
			}
		}

		if (Type.isPlainObject(this.#options))
		{
			this.#documentType = this.#options.documentType;

			if (!Type.isNil(this.#form))
			{
				this.#currentStorageId = resolveCurrentStorageId(this.#form);

				this.#storageIdDependentElements = [...form.querySelectorAll(
					'#row_return_fields, #row_filter_fields',
				)];
			}

			this.#document = new Document({
				rawDocumentType: this.#documentType,
				documentFields: [],
				title: 'document',
			});

			EventEmitter.subscribeOnce('BX.Bizproc.CommonNodeSettings:onBlocksReady', (event: BaseEvent) => {
				if (this.#isStale())
				{
					return;
				}

				const { blocks } = event.getData();
				this.#storageBlocks = (blocks || []).filter(
					(block) => block.activity?.Type === 'CreateStorageNode',
				);

				this.#initFilterFields(this.#options, mapStorageBlocksToFilterFields);
				this.#initReturnFields(this.#options);
				this.#render();
			});

			this.#initAutomationContext();
			this.#initStorageSelector(StorageSelector);

			this.#render();
		}
	}

	#initStorageSelector(StorageSelector): void
	{
		this.#dialog = new StorageSelector({
			dialogId: 'entityselector_storage_id',
			onStateChange: this.#onStorageStateChange.bind(this),
			initialValue: this.#currentStorageId,
			storageCodeInput: this.#form?.querySelector('[name="storage_code"]'),
		});
		this.#dialog.init();
	}

	#initFilterFields(options: Object, mapStorageBlocksToFilterFields: Function): void
	{
		this.#filterFieldsContainer = this.#form.querySelector('[data-role="bpa-sra-filter-fields-container"]');
		this.#filteringFieldsPrefix = options.filteringFieldsPrefix;
		this.#filterFieldsMap = new Map(
			Object.entries(options.filterFieldsMap)
				.map(([storageId, fieldsMap]) => [String(storageId), fieldsMap]),
		);

		this.#filterFieldsMap = mapStorageBlocksToFilterFields(this.#storageBlocks, this.#filterFieldsMap);

		this.#conditionGroup = new ConditionGroup(options.conditions);
		this.#conditionGroupSelector = null;
	}

	#initReturnFields(options: Object): void
	{
		this.#returnFieldsIds = Type.isArray(options.returnFieldsIds) ? options.returnFieldsIds : [];

		const storageInput = this.#form.querySelector('input[name="storage_id"]');
		const storageIdValue = storageInput?.value || '';
		if (!storageIdValue || storageIdValue === '0')
		{
			const inputs = this.#form.querySelectorAll('[name="return_fields_by_storage_code[]"]');
			let values = [...inputs]
				.map((input) => input.value)
				.filter(Boolean)
			;
			const singleInput = this.#form.querySelector('[name="return_fields_by_storage_code"]');
			if (inputs.length === 0 && singleInput)
			{
				values = singleInput.value.split(',').map((key) => key.trim()).filter(Boolean);
			}

			if (values.length > 0)
			{
				this.#returnFieldsIds = values;
			}
		}

		this.#returnFieldsMap = new Map();
		Object.entries(options.returnFieldsMap).forEach(([storageId, fieldsMap]) => {
			this.#returnFieldsMap.set(String(storageId), new Map(Object.entries(fieldsMap)));
		});

		this.#systemReturnFields = new Map();
		if (Type.isPlainObject(options.systemReturnFields))
		{
			Object.entries(options.systemReturnFields).forEach(([fieldId, field]) => {
				this.#systemReturnFields.set(String(fieldId), { Name: field.Name });
			});
		}

		this.#populateDynamicStorageReturnFields();
	}

	#initAutomationContext(): void
	{
		try
		{
			getGlobalContext();
		}
		catch
		{
			setGlobalContext(new Context({ document: this.#document }));
		}
	}

	#populateDynamicStorageReturnFields(): void
	{
		for (const block of this.#storageBlocks)
		{
			const properties = block.activity?.Properties;
			if (!properties?.StorageCode || !Type.isArrayFilled(properties.SelectedFields))
			{
				continue;
			}

			const fieldsMap = new Map(this.#systemReturnFields);
			for (const field of properties.SelectedFields)
			{
				fieldsMap.set(String(field.code), { Name: field.name });
			}

			this.#returnFieldsMap.set(String(properties.StorageCode), fieldsMap);
		}
	}

	async #onStorageStateChange(newStorageId: string): Promise<void>
	{
		const storageId = String(newStorageId ?? '');
		if (this.#context && this.#renderedReturnFieldsMap !== null)
		{
			this.#returnFieldsIds = this.#readReturnFieldsValue();
		}

		if (this.#currentStorageId !== storageId)
		{
			this.#currentStorageId = storageId;
			this.#conditionGroupSelector = null;
			this.#conditionGroup = new ConditionGroup();
			this.#returnFieldsIds = [];
		}

		await this.#loadStorageFieldsMaps(storageId);
		if (this.#isStale() || this.#currentStorageId !== storageId)
		{
			return;
		}

		this.#render();
	}

	async #loadStorageFieldsMaps(storageId: string): Promise<void>
	{
		const numericStorageId = Text.toInteger(storageId);
		const isPersistedStorage = numericStorageId > 0 && String(numericStorageId) === storageId;
		if (!isPersistedStorage || (this.#filterFieldsMap.has(storageId) && this.#returnFieldsMap.has(storageId)))
		{
			return;
		}

		try
		{
			const response = await ajax.runAction(GET_ACTIVITY_FIELDS_MAP_ACTION, {
				data: { storageId: numericStorageId },
			});

			if (response.status !== 'success')
			{
				return;
			}

			this.#filterFieldsMap.set(storageId, response.data.filterFields ?? []);
			this.#returnFieldsMap.set(storageId, new Map(Object.entries(response.data.returnFields ?? {})));
		}
		catch (error)
		{
			console.error('Failed to load storage fields', error);
		}
	}

	#render(): void
	{
		if (this.#hasActiveVisibility)
		{
			this.#visibilityController?.refresh();
			const filterRow = this.#form?.querySelector('#row_filter_fields');
			if (filterRow && !filterRow.hidden && Dom.style(filterRow, 'display') !== 'none')
			{
				this.#renderFilterFields();
			}
			const returnRow = this.#form?.querySelector('#row_return_fields');
			if (returnRow && !returnRow.hidden && Dom.style(returnRow, 'display') !== 'none')
			{
				this.#renderReturnFields();
			}

			return;
		}

		if (!this.#currentStorageId || this.#currentStorageId === '0')
		{
			this.#storageIdDependentElements?.forEach((element) => Dom.hide(element));
		}
		else
		{
			this.#storageIdDependentElements?.forEach((element) => Dom.show(element));
			this.#renderFilterFields();
			this.#renderReturnFields();
		}
	}

	#showFieldSelector(targetInputId: string): void
	{
		window.BPAShowSelector(targetInputId, 'string', '');
	}

	#renderFilterFields(): void
	{
		if (!Type.isNil(this.#conditionGroup) && Type.isNil(this.#conditionGroupSelector))
		{
			this.#conditionGroupSelector = new ConditionGroupSelector(this.#conditionGroup, {
				fields: Object.values(this.#filterFieldsMap.get(this.#currentStorageId) || {}),
				fieldPrefix: this.#filteringFieldsPrefix,
				customSelector: Type.isFunction(window.BPAShowSelector) ? this.#showFieldSelector : null,
				caption: {
					head: this.#options.headCaption,
					collapsed: this.#options.collapsedCaption,
				},
				isExpanded: this.#getFilterExpandedState(),
			});

			this.#conditionGroupSelector.subscribe('onToggleGroupViewClick', (event: BaseEvent) => {
				const data = event.getData();
				this.#saveFilterExpandedState(data.isExpanded);
			});

			const selectorNode = this.#conditionGroupSelector.createNode();
			if (this.#options.requiredMark)
			{
				const titleNode = selectorNode.querySelector(
					'.bizproc-automation-popup-settings__condition-header > .bizproc-automation-popup-settings-title',
				);
				if (titleNode)
				{
					Dom.addClass(titleNode, '--required');
				}
			}

			Dom.clean(this.#filterFieldsContainer);
			Dom.append(selectorNode, this.#filterFieldsContainer);
		}
	}

	#getFilterExpandedState(): boolean
	{
		return this.#getNamedInput('is_expanded')?.value === 'Y';
	}

	#saveFilterExpandedState(isExpanded: boolean): void
	{
		const value = isExpanded ? 'Y' : 'N';
		if (this.#context?.writeFieldValue('is_expanded', value))
		{
			return;
		}

		const input = this.#getNamedInput('is_expanded');
		if (input)
		{
			input.value = value;
		}
	}

	#getNamedInput(name: string): ?HTMLInputElement
	{
		return this.#form?.querySelector(`[name="${CSS.escape(name)}"]`) ?? null;
	}

	#isStale(): boolean
	{
		return this.#context !== null && !this.#context.isActive();
	}

	destroy(): void
	{
		this.#visibilityController?.destroy();
		this.#visibilityController = null;
		if (this.#dialog)
		{
			this.#dialog.destroy();
			this.#dialog = null;
		}
	}

	#getVisibilityValue(propertyKey: string, fieldName: string)
	{
		if (propertyKey === 'StorageId')
		{
			return /^\d+$/.test(this.#currentStorageId)
				? this.#currentStorageId : this.#getNamedInput('storage_id')?.value;
		}

		if (propertyKey === 'StorageCode')
		{
			return this.#getNamedInput('storage_code')?.value;
		}

		const control = this.#form?.elements.namedItem(fieldName);

		return control && 'value' in control ? control.value : undefined;
	}

	#renderReturnFields(): void
	{
		const storageId = this.#currentStorageId;
		const fieldsMap = this.#returnFieldsMap?.get(storageId);
		if (fieldsMap === this.#renderedReturnFieldsMap && storageId === this.#renderedReturnFieldsStorageId)
		{
			return;
		}

		if (!Type.isNil(fieldsMap))
		{
			const fieldOptions = {};
			fieldsMap.forEach((field, fieldId) => {
				fieldOptions[fieldId] = field.Name;
			});

			if (this.#context)
			{
				const isApplied = this.#renderReturnFieldsThroughContext(fieldOptions);
				if (isApplied)
				{
					this.#renderedReturnFieldsMap = fieldsMap;
					this.#renderedReturnFieldsStorageId = storageId;
				}

				if (isApplied || !this.#context.isActive())
				{
					return;
				}
			}

			if (!this.#fillReturnFieldsSelect(fieldOptions))
			{
				return;
			}

			this.#renderedReturnFieldsMap = fieldsMap;
			this.#renderedReturnFieldsStorageId = storageId;
		}
	}

	#fillReturnFieldsSelect(fieldOptions: {[string]: string}): boolean
	{
		const selectElement = this.#form.id_return_fields;
		if (!selectElement)
		{
			return false;
		}

		Dom.clean(selectElement);
		for (const [value, text] of Object.entries(fieldOptions))
		{
			const isSelected = this.#returnFieldsIds?.includes(value)
				|| this.#returnFieldsIds?.includes(Number(value))
			;
			selectElement.add(
				Tag.render`
					<option value="${Text.encode(value)}" ${isSelected ? 'selected' : ''}>
						${Text.encode(text)}
					</option>
				`,
			);
		}

		return true;
	}

	/**
	 * Writes the value of the framework field explicitly, then replaces its options. The value goes
	 * first: a multiple list keeps a row for every key it holds outside its options until it is drawn
	 * again, so ids of another storage are dropped before the options redraw the list. False means the
	 * framework does not hold the field (a placeholder of the server).
	 */
	#renderReturnFieldsThroughContext(fieldOptions: {[string]: string}): boolean
	{
		const context = this.#context;
		if (!context.isActive())
		{
			return false;
		}

		const current = this.#readReturnFieldsValue();
		const next = [...new Set((this.#returnFieldsIds ?? []).map(String))]
			.filter((fieldId) => Object.hasOwn(fieldOptions, fieldId))
		;
		const isSame = current.length === next.length && current.every((value, index) => value === next[index]);
		if (!isSame)
		{
			context.writeFieldValue(RETURN_FIELDS_FIELD, next);
		}

		return context.applyFieldProperty(RETURN_FIELDS_FIELD, { Options: fieldOptions });
	}

	/**
	 * The chosen return fields by the field name in both markups: a native select or the checked options
	 * of a framework list.
	 */
	#readReturnFieldsValue(): Array<string>
	{
		const form = this.#form;
		if (!form)
		{
			return [];
		}

		const single = CSS.escape(RETURN_FIELDS_FIELD);
		const multiple = CSS.escape(`${RETURN_FIELDS_FIELD}[]`);
		const select = form.querySelector(`select[name="${single}"], select[name="${multiple}"]`);
		if (select)
		{
			return [...select.selectedOptions].map((option) => option.value);
		}

		return [...form.querySelectorAll(`input[name="${single}"], input[name="${multiple}"]`)]
			.filter((input) => !['radio', 'checkbox'].includes(input.type) || input.checked)
			.map((input) => input.value)
			.filter((value) => value !== '')
		;
	}
}
