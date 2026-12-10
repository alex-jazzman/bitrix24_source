import { Tag, Dom, Text, Type, Event, Runtime, ajax } from 'main.core';
import { Context, Document, getGlobalContext, setGlobalContext } from 'bizproc.automation';
import { EventEmitter, BaseEvent } from 'main.core.events';

import { FilterFieldsManager } from './filter-fields-manager';
import { WriteFieldsManager } from './write-fields-manager';

import type { PropertyOptions, WriteFieldsOptions, ControlRenderers } from './types';

const REWRITE_MODE_FIELDS = ['RewriteMode', 'rewrite_mode'];

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

export class WriteDataStorageActivityRenderer
{
	#form: ?HTMLFormElement = null;
	#options: ?PropertyOptions = null;
	#writeFieldsOptions: ?WriteFieldsOptions = null;

	#documentType: Array<string> = [];
	#currentStorageId: string = '';
	#rewriteModeElement: ?HTMLElement = null;
	#rewriteModeFieldName: ?string = null;
	#currentRewriteMode: string = '';
	#rewriteModeExpression: string = '';
	#context: ?AfterFormRenderContext = null;
	#document: ?Document = null;
	#storageSelector: ?Object;
	#onFormChangeHandler: ?Function;
	#storageBlocks: Array<Object> = [];

	#filterFieldsManager: ?FilterFieldsManager = null;
	#writeFieldsManager: ?WriteFieldsManager = null;
	#visibilityController: ?Object = null;
	#hasActiveVisibility: boolean = false;

	constructor()
	{
		this.#onFormChangeHandler = this.#onFormChange.bind(this);
	}

	getControlRenderers(): ControlRenderers
	{
		return {
			filterFields: (field: Object) => {
				this.#options = field.property.Options || {};
				this.#options.headCaption = field.property.Name;

				return Tag.render`
					<div data-role="bpa-sra-storage-id-dependent">
						<div data-role="bpa-sra-filter-fields-container"></div>
					</div>
				`;
			},
			writeFields: (field: Object) => {
				this.#writeFieldsOptions = field.property.Options || {};
				const addFieldCaption = this.#writeFieldsOptions.addFieldCaption || '';
				const fieldsTitle = field.property.Name || '';
				const requiredClass = (field.property.Required || field.property.RequiredMark) ? ' --required' : '';

				return Tag.render`
					<div data-role="bpa-write-fields-block">
						<div data-role="bpa-write-fields-outer" class="bizproc-write-activity__outer-block">
							<div class="bizproc-write-activity__fields-title${requiredClass}" data-testid="bizproc-write-fields-title">${Text.encode(fieldsTitle)}</div>
							<div id="fieldsContainer" class="bizproc-write-activity__fields-container"></div>
							<div id="add_field" class="node-settings-add-field-button" data-testid="bizproc-write-fields-add-btn"><div class="ui-icon-set --plus-l bizproc-write-activity__icon-plus"></div><span>${addFieldCaption}</span></div>
						</div>
					</div>
				`;
			},
		};
	}

	async afterFormRender(form: HTMLFormElement, activityFields: Object, context?: AfterFormRenderContext): void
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
		const filterField = Type.isPlainObject(activityFields) ? activityFields.filter_fields : null;
		this.#hasActiveVisibility = filterField?.meta?.visibilityActive === true
			&& Object.hasOwn(filterField.property ?? {}, 'Visibility');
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

		if (Type.isPlainObject(this.#options))
		{
			this.#documentType = this.#options.documentType;

			if (!Type.isNil(this.#form))
			{
				this.#currentStorageId = resolveCurrentStorageId(this.#form, 'StorageCode');

				this.#rewriteModeElement = this.#form.querySelector(
					'[data-role="bpa-sra-storage-id-dependent"]',
				);

				this.#rewriteModeFieldName = REWRITE_MODE_FIELDS.find((name) => this.#hasField(name)) ?? null;
				this.#readRewriteMode();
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

				this.#filterFieldsManager = new FilterFieldsManager({
					form: this.#form,
					options: this.#options,
					currentStorageId: this.#currentStorageId,
					storageBlocks: this.#storageBlocks,
					mapStorageBlocksToFilterFields,
				});

				if (this.#writeFieldsManager)
				{
					this.#writeFieldsManager.setStorageBlocks(this.#storageBlocks);
				}

				this.#writeFieldsManager = new WriteFieldsManager({
					form: this.#form,
					writeFieldsOptions: this.#writeFieldsOptions,
					documentType: this.#documentType,
					currentStorageId: this.#currentStorageId,
					storageBlocks: this.#storageBlocks,
				});
				this.#writeFieldsManager.init();

				this.#render();
				const filterRow = this.#form.querySelector('#row_filter_fields') ?? this.#rewriteModeElement;
				if (this.#hasActiveVisibility && filterRow && !filterRow.hidden && Dom.style(filterRow, 'display') !== 'none')
				{
					this.#filterFieldsManager.render();
				}
			});

			this.#initAutomationContext();
			this.#initStorageSelector(StorageSelector);

			if (this.#form)
			{
				// The fields of bizproc.fields sound their change from their root and without a name.
				Event.bind(this.#form, 'change', this.#onFormChangeHandler);
				Event.bind(this.#form, 'input', this.#onFormChangeHandler);
			}

			this.#render();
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

		if (this.#writeFieldsManager)
		{
			this.#writeFieldsManager.destroy();
		}

		if (this.#storageSelector)
		{
			this.#storageSelector.destroy();
			this.#storageSelector = null;
		}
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
					return settingKey === 'DynamicFilterFields'
						? form.querySelector('#row_filter_fields') ?? this.#rewriteModeElement : null;
				},
				onKnownState: (settingKey, state) => {
					if (settingKey === 'DynamicFilterFields' && state === 'visible')
					{
						this.#filterFieldsManager?.render();
					}
				},
			});
		}
		catch
		{
			this.#visibilityController = null;
		}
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

	#initStorageSelector(StorageSelector): void
	{
		this.#storageSelector = new StorageSelector({
			dialogId: 'entityselector_storage_id',
			onStateChange: this.#onStorageStateChange.bind(this),
			initialValue: this.#currentStorageId,
			storageCodeInput: this.#form?.querySelector('[name="StorageCode"]'),
			footerOptions: {
				label: this.#writeFieldsOptions?.newStorageCaption || '',
				itemLink: '/bitrix/components/bitrix/bizproc.storage.item.list/?storageId=',
			},
		});
		this.#storageSelector.init();
	}

	async #onStorageStateChange(newStorageId: string): Promise<void>
	{
		if (this.#currentStorageId !== String(newStorageId))
		{
			this.#currentStorageId = String(newStorageId);

			if (this.#filterFieldsManager)
			{
				this.#filterFieldsManager.resetConditions();
				this.#filterFieldsManager.setCurrentStorageId(this.#currentStorageId);
			}

			this.#render();

			if (this.#writeFieldsManager)
			{
				await this.#writeFieldsManager.onStorageChange(this.#currentStorageId);
			}
		}
	}

	#isStale(): boolean
	{
		return this.#context !== null && !this.#context.isActive();
	}

	#onFormChange(): void
	{
		if (this.#isStale())
		{
			return;
		}

		const previousMode = this.#currentRewriteMode;
		const previousExpression = this.#rewriteModeExpression;
		this.#readRewriteMode();
		if (previousMode !== this.#currentRewriteMode || previousExpression !== this.#rewriteModeExpression)
		{
			this.#render();
		}
	}

	#readRewriteMode(): void
	{
		const name = this.#rewriteModeFieldName;
		const value = name ? this.#readValue(name) : null;
		this.#currentRewriteMode = Type.isString(value) ? value : '';
		// The legacy markup keeps its former behaviour: the block follows the value of the select only.
		this.#rewriteModeExpression = name && this.#context ? this.#readExpression(name) : '';
	}

	#isExpressionMode(): boolean
	{
		return this.#rewriteModeExpression.trim() !== '';
	}

	#render(): void
	{
		const hasStorage = this.#currentStorageId && this.#currentStorageId !== '0';

		if (this.#hasActiveVisibility)
		{
			this.#visibilityController?.refresh();
			// The mode of an expression is unknown to the declaration: the filter of a storage stays at hand.
			if (hasStorage && this.#isExpressionMode())
			{
				this.#showExpressionFilter();
			}

			return;
		}

		if (this.#isExpressionMode())
		{
			// The mode is unknown until run: the filter of a storage stays on screen and keeps its conditions.
			if (hasStorage)
			{
				this.#showExpressionFilter();
			}
			else
			{
				Dom.hide(this.#rewriteModeElement);
			}

			return;
		}

		const isMergeOrRewrite = ['mergeFields', 'rewriteFields'].includes(this.#currentRewriteMode);

		if (hasStorage && isMergeOrRewrite)
		{
			Dom.show(this.#rewriteModeElement);
			this.#filterFieldsManager?.render();
		}
		else
		{
			Dom.hide(this.#rewriteModeElement);
		}
	}

	#showExpressionFilter(): void
	{
		const filterRow = this.#form?.querySelector('#row_filter_fields');
		if (filterRow)
		{
			// The visibility controller hides the row by its style.
			Dom.style(filterRow, 'display', '');
			Dom.show(filterRow);
		}

		Dom.show(this.#rewriteModeElement);
		this.#filterFieldsManager?.render();
	}

	#getVisibilityValue(propertyKey: string, fieldName: string)
	{
		if (propertyKey === 'StorageId')
		{
			return /^\d+$/.test(this.#currentStorageId)
				? this.#currentStorageId : this.#form?.querySelector('input[name="storage_id"]')?.value;
		}

		if (propertyKey === 'RewriteMode')
		{
			return this.#rewriteModeFieldName ? this.#readValue(this.#rewriteModeFieldName) ?? undefined : undefined;
		}

		const control = this.#form?.elements.namedItem(fieldName);

		return control && 'value' in control ? control.value : undefined;
	}

	#hasField(name: string): boolean
	{
		return this.#form?.querySelector(`[name="${CSS.escape(name)}"]`) !== null;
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

		const input = inputs.find((item) => !['radio', 'checkbox'].includes(item.type) || item.checked);

		return input ? input.value : '';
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
