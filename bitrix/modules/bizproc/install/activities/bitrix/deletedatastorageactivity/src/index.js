import { Type, Dom, Event, Runtime, ajax } from 'main.core';
import { EventEmitter } from 'main.core.events';
import './style.css';

type Settings = {
	documentType: Array<string>;
	Prefix: string;
	Fields: Array<Object>;
	filterFieldsMap: Object;
};

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

type DeleteModeState = {
	value: string,
	expression: string,
};

const DELETE_MODE_FIELD = 'delete_mode';

/**
 * The "filter by fields" control is a standard `conditiongroup` field now: it renders
 * itself server-side and mounts via the field pipeline (self-bootstrap → initControl →
 * decorateConditionGroupField). This renderer keeps only the activity-specific wiring
 * around it — the delete-mode dependency, per-storage dynamic fields (API-02 setFields)
 * and the value selector (API-02 setValueSelector). No robot global context anymore.
 */
export class DeleteDataStorageActivityRenderer
{
	#form: ?HTMLFormElement = null;
	#settings: Settings = ({}: any);

	#currentStorageId: string = '';
	#deleteModeState: DeleteModeState = { value: '', expression: '' };
	#onFormChangeHandler: ?Function;
	#dialog: ?Object = null;

	#filterFieldRow: ?HTMLElement = null;
	#conditionGroupControl: ?Object = null;
	#filterFieldsMap: Map<string, any> = new Map();
	#storageBlocks: Array<Object> = [];
	#visibilityController: ?Object = null;
	#hasActiveVisibility: boolean = false;
	#context: ?AfterFormRenderContext = null;

	constructor()
	{
		this.#onFormChangeHandler = this.#onFormChange.bind(this);
	}

	async afterFormRender(
		form: HTMLFormElement,
		activityFields: Object = {},
		context?: AfterFormRenderContext,
	): Promise<void>
	{
		this.#context = Type.isObject(context) ? context : null;
		this.#form = form;
		const fields = Type.isPlainObject(activityFields) ? Object.values(activityFields) : [];
		const field = Type.isPlainObject(activityFields) ? activityFields.filter_fields : null;
		this.#hasActiveVisibility = field?.meta?.visibilityActive === true
			&& Object.hasOwn(field.property ?? {}, 'Visibility');
		this.#settings = (field && Type.isPlainObject(field.property?.Settings)) ? field.property.Settings : ({}: any);

		const { StorageSelector, mapStorageBlocksToFilterFields, resolveCurrentStorageId } = await Runtime
			.loadExtension('bizproc.storage-selector');
		const { decorateConditionGroupField } = await Runtime.loadExtension('bizproc.condition');
		if (this.#isStale())
		{
			return;
		}

		this.#currentStorageId = resolveCurrentStorageId(this.#form);
		this.#deleteModeState = this.#readDeleteModeState();

		// The control is mounted by the field pipeline; decorate again is idempotent and
		// returns the same instance, which also covers a mount/afterFormRender race.
		this.#filterFieldRow = this.#form.querySelector('#row_filter_fields');
		const controlNode = this.#form.querySelector('[data-role="bp-condition-group"]');
		this.#conditionGroupControl = controlNode ? decorateConditionGroupField(controlNode) : null;
		if (this.#hasActiveVisibility)
		{
			await this.#loadVisibilityController(form, fields);
			if (this.#isStale())
			{
				this.#visibilityController?.destroy();
				this.#visibilityController = null;

				return;
			}
		}

		if (this.#conditionGroupControl && Type.isFunction(window.BPAShowSelector))
		{
			this.#conditionGroupControl.setValueSelector(
				(targetInputId: string) => window.BPAShowSelector(targetInputId, 'string', ''),
			);
		}

		// Full per-storage field map arrives via the activity-private Settings channel;
		// canvas storage nodes augment it once the blocks are ready.
		this.#filterFieldsMap = new Map(
			Object.entries(Type.isPlainObject(this.#settings.filterFieldsMap) ? this.#settings.filterFieldsMap : {})
				.map(([storageId, fieldsMap]) => [String(storageId), fieldsMap]),
		);

		EventEmitter.subscribeOnce('BX.Bizproc.CommonNodeSettings:onBlocksReady', (event) => {
			if (this.#isStale())
			{
				return;
			}

			const { blocks } = event.getData();
			this.#storageBlocks = (blocks || []).filter((block) => block.activity?.Type === 'CreateStorageNode');
			this.#filterFieldsMap = mapStorageBlocksToFilterFields(this.#storageBlocks, this.#filterFieldsMap);
			this.#applyFields();
		});

		this.#initStorageSelector(StorageSelector);

		// The fields of bizproc.fields sound their change from their root and without a name.
		Event.bind(this.#form, 'change', this.#onFormChangeHandler);
		Event.bind(this.#form, 'input', this.#onFormChangeHandler);

		this.#applyFields();
		this.#render();
	}

	async #loadVisibilityController(form: HTMLFormElement, fields: Array<Object>): Promise<void>
	{
		try
		{
			const { VisibilityController } = await Runtime.loadExtension('bizproc.feature.settings-visibility');
			this.#visibilityController = new VisibilityController({
				form,
				activityFields: fields,
				getCurrentValue: (propertyKey, fieldName) => this.#getVisibilityValue(propertyKey, fieldName),
				resolveElement: (settingKey) => {
					return settingKey === 'DynamicFilterFields' ? this.#filterFieldRow : null;
				},
			});
		}
		catch
		{
			this.#visibilityController = null;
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

	#onStorageStateChange(newStorageId: string): void
	{
		if (this.#isStale())
		{
			return;
		}

		if (this.#currentStorageId !== String(newStorageId))
		{
			this.#currentStorageId = String(newStorageId);
			// Conditions built for the previous storage reference its fields; those fields are
			// invalid for the new storage (backend drops them and the activity errors out), so
			// reset the group before feeding the new field set.
			if (this.#conditionGroupControl && Type.isFunction(this.#conditionGroupControl.clear))
			{
				this.#conditionGroupControl.clear();
			}
			this.#applyFields();
		}

		this.#render();
	}

	#onFormChange(): void
	{
		if (this.#isStale())
		{
			return;
		}

		const state = this.#readDeleteModeState();
		const previous = this.#deleteModeState;
		if (previous.value === state.value && previous.expression === state.expression)
		{
			return;
		}

		this.#deleteModeState = state;
		this.#render();
	}

	#readDeleteModeState(): DeleteModeState
	{
		if (!this.#context)
		{
			return { value: this.#form?.delete_mode?.value || '', expression: '' };
		}

		const value = this.#readValue(DELETE_MODE_FIELD);

		return {
			value: Type.isString(value) ? value : '',
			expression: this.#readExpression(DELETE_MODE_FIELD),
		};
	}

	#isExpressionMode(): boolean
	{
		return this.#deleteModeState.expression.trim() !== '';
	}

	#isStale(): boolean
	{
		return this.#context !== null && !this.#context.isActive();
	}

	#applyFields(): void
	{
		if (!this.#conditionGroupControl)
		{
			return;
		}

		// Editors that call afterFormRender without activityFields (edit-base-settings,
		// edit-extended-action) leave the per-storage map empty. When there is no entry for
		// the current storage, keep the server-rendered fields (DTO-01) instead of wiping them
		// with an empty set. An explicit map entry (even an empty one) is still applied.
		if (!this.#filterFieldsMap.has(this.#currentStorageId))
		{
			return;
		}

		const storageFields = this.#filterFieldsMap.get(this.#currentStorageId) || {};
		this.#conditionGroupControl.setFields(Object.values(storageFields));
	}

	#render(): void
	{
		if (this.#hasActiveVisibility)
		{
			this.#visibilityController?.refresh();
			// The mode of an expression is unknown to the declaration: the filter stays at hand.
			if (this.#filterFieldRow && this.#currentStorageId && this.#isExpressionMode())
			{
				// The controller hides the row by its style.
				Dom.style(this.#filterFieldRow, 'display', '');
				Dom.show(this.#filterFieldRow);
			}

			return;
		}

		if (!this.#filterFieldRow)
		{
			return;
		}

		const isFilterMode = this.#deleteModeState.value === 'multiple' || this.#isExpressionMode();
		if (this.#currentStorageId && isFilterMode)
		{
			Dom.show(this.#filterFieldRow);
		}
		else
		{
			Dom.hide(this.#filterFieldRow);
		}
	}

	destroy(): void
	{
		this.#visibilityController?.destroy();
		this.#visibilityController = null;
		if (this.#form)
		{
			Event.unbind(this.#form, 'change', this.#onFormChangeHandler);
			Event.unbind(this.#form, 'input', this.#onFormChangeHandler);
		}

		if (this.#dialog)
		{
			this.#dialog.destroy();
			this.#dialog = null;
		}

		if (this.#conditionGroupControl && Type.isFunction(this.#conditionGroupControl.destroy))
		{
			this.#conditionGroupControl.destroy();
			this.#conditionGroupControl = null;
		}
	}

	#getVisibilityValue(propertyKey: string, fieldName: string)
	{
		if (propertyKey === 'StorageId')
		{
			return /^\d+$/.test(this.#currentStorageId)
				? this.#currentStorageId : this.#form?.querySelector('input[name="storage_id"]')?.value;
		}

		if (propertyKey === 'DeleteMode')
		{
			if (!this.#context)
			{
				return this.#form?.delete_mode?.value;
			}

			const expression = this.#readExpression(DELETE_MODE_FIELD);
			if (expression.trim() !== '')
			{
				// The value of an expression is unknown at setup: the declaration keeps the filter as it is.
				return expression;
			}

			return this.#readValue(DELETE_MODE_FIELD) ?? undefined;
		}

		const control = this.#form?.elements.namedItem(fieldName);

		return control && 'value' in control ? control.value : undefined;
	}

	/**
	 * The value of a field by its name in both markups: a native select, the checked option of
	 * a framework list, otherwise the named input (the hidden input of a framework dropdown).
	 */
	#readValue(name: string): ?string
	{
		const form = this.#form;
		if (!form)
		{
			return null;
		}

		const escaped = CSS.escape(name);
		const select = form.querySelector(`select[name="${escaped}"]`);
		if (select)
		{
			return select.value;
		}

		const inputs = [...form.querySelectorAll(`input[name="${escaped}"]`)];
		if (inputs.length === 0)
		{
			return null;
		}

		const values = inputs
			.filter((input) => !['radio', 'checkbox'].includes(input.type) || input.checked)
			.map((input) => input.value)
		;

		return values[0] ?? '';
	}

	#readExpression(name: string): string
	{
		if (!this.#form)
		{
			return '';
		}

		const expression = ajax.prepareForm(this.#form).data?.[`${name}_text`];

		return Type.isString(expression) ? expression : '';
	}
}
