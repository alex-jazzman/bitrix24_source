import { createLazyLegalDocumentFacade } from './legal-documents-integration.ts';

const BEHAVIORS = {
	type1: { checked: true, required: true },
	type2: { checked: false, required: true },
	type3: { checked: true, required: false },
	type4: { checked: false, required: false },
};

function copyBindings(bindings)
{
	return {
		expectedSourceRevision: bindings.expectedSourceRevision,
		items: bindings.items
			.map((item) => ({
				documentId: item.documentId,
				versionId: item.versionId,
				checked: item.checked,
				required: item.required,
				order: item.order,
				notice: item.notice,
			}))
			.sort((left, right) => left.order - right.order)
			.map((item, order) => ({ ...item, order })),
	};
}

export class LegalDocumentsAdapter
{
	#formId;
	#bindings;
	#capabilities;
	#facade;
	#onChange;
	#onRefresh;
	#unsubscribe = null;
	#destroyed = false;
	#requestGeneration = 0;

	constructor(options)
	{
		this.#formId = options.formId;
		this.#bindings = copyBindings(options.bindings);
		this.#capabilities = {
			canRead: options.capabilities?.canRead === true,
			canEdit: options.capabilities?.canEdit === true,
			canBind: options.capabilities?.canBind === true,
		};
		this.#facade = options.facade
			?? (options.facadeOptions ? createLazyLegalDocumentFacade(options.facadeOptions) : null);
		this.#onChange = options.onChange ?? (() => {});
		this.#onRefresh = options.onRefresh ?? (() => {});
		if (this.#facade && this.#capabilities.canRead)
		{
			this.#unsubscribe = this.#facade.onDocumentSaved(() => {
				if (!this.#destroyed)
				{
					this.#onRefresh();
				}
			});
		}
	}

	getCapabilities()
	{
		return { ...this.#capabilities };
	}

	getValue()
	{
		return copyBindings(this.#bindings);
	}

	getBehaviorOptions()
	{
		return ['type1', 'type2', 'type3', 'type4'];
	}

	getBehavior(documentId)
	{
		const item = this.#bindings.items.find((binding) => binding.documentId === documentId);
		if (!item)
		{
			return null;
		}

		return this.getBehaviorOptions().find((behavior) => {
			const flags = BEHAVIORS[behavior];

			return flags.checked === item.checked && flags.required === item.required;
		}) ?? null;
	}

	openCatalog()
	{
		if (this.#destroyed || !this.#capabilities.canRead)
		{
			return null;
		}

		return this.#facade?.openCatalog();
	}

	openCard(documentId, versionId)
	{
		if (this.#destroyed || !this.#capabilities.canEdit)
		{
			return null;
		}

		return this.#facade?.openCard(documentId
			? { documentId, versionId, formId: this.#formId || undefined }
			: undefined);
	}

	async selectVersion()
	{
		if (this.#destroyed || !this.#capabilities.canBind || !this.#facade || this.#formId <= 0)
		{
			return null;
		}

		const requestGeneration = ++this.#requestGeneration;
		const selected = await this.#facade.selectVersion({
			formId: this.#formId,
			expectedSourceRevision: this.#bindings.expectedSourceRevision,
		});
		if (
			this.#destroyed
			|| requestGeneration !== this.#requestGeneration
			|| !selected
			|| selected.expectedSourceRevision !== this.#bindings.expectedSourceRevision
			|| !Number.isSafeInteger(selected.documentId)
			|| !Number.isSafeInteger(selected.versionId)
		)
		{
			return null;
		}

		const existing = this.#bindings.items.find((item) => item.documentId === selected.documentId);
		if (existing)
		{
			existing.versionId = selected.versionId;
		}
		else
		{
			this.#bindings.items.push({
				documentId: selected.documentId,
				versionId: selected.versionId,
				checked: false,
				required: true,
				order: this.#bindings.items.length,
				notice: '',
			});
		}

		this.#emit();

		return selected;
	}

	setBehavior(documentId, behavior)
	{
		if (!Object.prototype.hasOwnProperty.call(BEHAVIORS, behavior))
		{
			throw new RangeError('Unsupported legal document behavior');
		}

		const item = this.#getEditableItem(documentId);
		Object.assign(item, BEHAVIORS[behavior]);
		this.#emit();
	}

	setNotice(documentId, notice)
	{
		const item = this.#getEditableItem(documentId);
		item.notice = notice;
		this.#emit();
	}

	reorder(documentId, targetOrder)
	{
		this.#requireBinding();
		const items = this.#bindings.items;
		const currentOrder = items.findIndex((item) => item.documentId === documentId);
		if (currentOrder < 0)
		{
			return;
		}

		const nextOrder = Math.max(0, Math.min(items.length - 1, targetOrder));
		items.splice(nextOrder, 0, items.splice(currentOrder, 1)[0]);
		this.#bindings.items = items.map((item, order) => ({ ...item, order }));
		this.#emit();
	}

	remove(documentId)
	{
		this.#requireBinding();
		this.#bindings.items = this.#bindings.items
			.filter((item) => item.documentId !== documentId)
			.map((item, order) => ({ ...item, order }));
		this.#emit();
	}

	reload(bindings)
	{
		if (!this.#destroyed)
		{
			this.#requestGeneration++;
			this.#bindings = copyBindings(bindings);
		}
	}

	destroy()
	{
		this.#destroyed = true;
		this.#requestGeneration++;
		this.#unsubscribe?.();
		this.#unsubscribe = null;
	}

	#getEditableItem(documentId)
	{
		this.#requireBinding();
		const item = this.#bindings.items.find((binding) => binding.documentId === documentId);
		if (!item)
		{
			throw new RangeError('Legal document binding not found');
		}

		return item;
	}

	#requireBinding()
	{
		if (this.#destroyed || !this.#capabilities.canBind)
		{
			throw new Error('Legal document binding unavailable');
		}
	}

	#emit()
	{
		this.#onChange(this.getValue());
	}
}
