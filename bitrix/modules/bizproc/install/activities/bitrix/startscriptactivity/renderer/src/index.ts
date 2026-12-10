import { ajax, Dom, Event, Reflection, Runtime, Tag, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { type DialogOptions, type TagSelector } from 'ui.entity-selector';

type DocumentType = string[];

type ParameterDescription = {
	fieldName: string,
	documentType: DocumentType,
	property: { Name?: string, Required?: unknown },
	value: unknown,
};

type ParametersDescription = { hiddenMessage: string | null, fields: ParameterDescription[] };

type TemplateField = { value: unknown, property: { Settings?: { documentType?: DocumentType } } };

type ParametersField = { property: { Settings?: unknown } };

type EngineItem = { controlId: string, fieldName: string, value: unknown, property: object };

type FieldTypeEngine = {
	renderControlCollection: (
		documentType: DocumentType,
		items: EngineItem[],
		renderMode: string,
	) => { [controlId: string]: HTMLElement },
};

declare global
{
	namespace BX.Bizproc
	{
		const FieldType: FieldTypeEngine;
	}
}

type EntitySelectorExports = { TagSelector: typeof TagSelector };

// The template of the editor the form is opened in, set by the designer; absent outside of it.
type EditorTemplateContext = { appendTo: <T extends object>(data: T) => T };

const SCRIPT_TEMPLATE_ENTITY = 'bizproc-script-template';
const ENGINE_RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
const ENGINE_PLACEHOLDER_TEXT = '...';
const NO_TEMPLATE = '';

export class StartScriptActivityRenderer
{
	#documentType: DocumentType = [];
	#templateInput: HTMLInputElement = Tag.render`<input type="hidden" name="template_id">` as HTMLInputElement;
	#selector: TagSelector | null = null;
	#parametersNode: HTMLElement = Tag.render`<div class="bizproc-startscript-parameters"></div>`;
	#parametersRow: HTMLElement | null = null;
	#hasParameters: boolean = false;
	#lastRequestId: number = 0;
	#isDestroyed: boolean = false;
	#renderings: Promise<void>[] = [];
	#engineHandlers: Set<() => void> = new Set();

	getControlRenderers(): {
		StartScriptTemplate: (field: TemplateField) => HTMLElement,
		StartScriptParameters: (field: ParametersField) => HTMLElement,
		}
	{
		return {
			StartScriptTemplate: (field: TemplateField) => this.#renderTemplate(field),
			StartScriptParameters: (field: ParametersField) => this.#renderParameters(field),
		};
	}

	whenControlsRendered(): Promise<void>
	{
		return Promise.all(this.#renderings).then(() => {});
	}

	afterFormRender(form: HTMLFormElement): void
	{
		this.#parametersRow = form.querySelector('#row_template_parameters');
		this.#updateParametersRow();
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#selector?.getDialog()?.destroy();
		this.#engineHandlers.forEach((handler) => Event.EventEmitter.unsubscribe(ENGINE_RENDER_FINISHED_EVENT, handler));
		this.#engineHandlers.clear();
	}

	#renderTemplate(field: TemplateField): HTMLElement
	{
		const templateId = Text.toInteger(field.value);
		this.#documentType = field.property.Settings?.documentType ?? [];
		this.#templateInput.value = templateId > 0 ? String(templateId) : NO_TEMPLATE;
		const container = Tag.render`<div>${this.#templateInput}</div>`;

		this.#renderings.push(
			Runtime.loadExtension('ui.entity-selector')
				.then((exports) => {
					if (!this.#isDestroyed)
					{
						this.#renderSelector((exports as unknown as EntitySelectorExports).TagSelector, container, templateId);
					}
				})
				.catch((error) => {
					console.error('StartScriptActivityRenderer: the script selector is not loaded', error);
				}),
		);

		return container;
	}

	#renderSelector(TagSelectorClass: typeof TagSelector, container: HTMLElement, templateId: number): void
	{
		const dialogOptions: Omit<DialogOptions, 'targetNode'> = {
			entities: [{ id: SCRIPT_TEMPLATE_ENTITY }],
			multiple: false,
			dropdownMode: true,
			enableSearch: true,
			hideOnSelect: true,
			hideOnDeselect: false,
			clearSearchOnSelect: true,
			showAvatars: false,
			compactView: true,
			height: 300,
			preselectedItems: templateId > 0 ? [[SCRIPT_TEMPLATE_ENTITY, templateId]] : [],
			events: {
				'Item:onSelect': (event: BaseEvent) => this.#changeTemplate(String(event.getData().item.getId())),
				'Item:onDeselect': () => this.#changeTemplate(NO_TEMPLATE),
			},
		};

		// The tag selector points its dialog at itself, so the dialog takes no target of its own.
		this.#selector = new TagSelectorClass({
			dialogOptions: dialogOptions as DialogOptions,
			multiple: false,
			tagMaxWidth: 500,
		});
		this.#selector.renderTo(container);
	}

	#renderParameters(field: ParametersField): HTMLElement
	{
		this.#renderings.push(this.#showParameters(StartScriptActivityRenderer.#toDescription(field.property.Settings)));

		return this.#parametersNode;
	}

	#changeTemplate(templateId: string): void
	{
		this.#templateInput.value = templateId;
		StartScriptActivityRenderer.#notifyInput(this.#templateInput);

		this.#lastRequestId++;
		const requestId = this.#lastRequestId;
		this.#redrawParameters(StartScriptActivityRenderer.#toDescription(null));
		if (templateId === NO_TEMPLATE)
		{
			return;
		}

		const data = {
			documentType: this.#documentType,
			activity: 'StartScriptActivity',
			params: {
				template_id: templateId,
				form_name: 'sfa_form',
				document_type: this.#documentType,
				map_form: 'Y',
			},
		};
		const editorTemplateContext = Reflection.getClass('BX.Bizproc.EditorTemplateContext') as EditorTemplateContext | null;

		ajax.runAction('bizproc.activity.request', {
			data: editorTemplateContext?.appendTo(data) ?? data,
		})
			.then((response: { data: unknown }) => {
				const isCurrent = requestId === this.#lastRequestId && templateId === this.#templateInput.value;
				if (isCurrent && !this.#isDestroyed)
				{
					this.#redrawParameters(StartScriptActivityRenderer.#toDescription(response.data));
				}
			})
			// A failed request leaves the block empty and silent, as the legacy dialog does.
			.catch(() => {})
		;
	}

	#redrawParameters(description: ParametersDescription): void
	{
		void this.#showParameters(description);
		StartScriptActivityRenderer.#notifyInput(this.#parametersNode);
	}

	#showParameters(description: ParametersDescription): Promise<void>
	{
		Dom.clean(this.#parametersNode);
		this.#hasParameters = description.fields.length > 0 || Type.isStringFilled(description.hiddenMessage);
		this.#updateParametersRow();

		if (Type.isStringFilled(description.hiddenMessage))
		{
			Dom.append(
				Tag.render`<div class="bizproc-startscript-parameters__message">${Text.encode(description.hiddenMessage)}</div>`,
				this.#parametersNode,
			);

			return Promise.resolve();
		}

		return this.#renderFields(description.fields);
	}

	#renderFields(fields: ParameterDescription[]): Promise<void>
	{
		const cells: Map<string, HTMLElement> = new Map();
		const groups: Map<string, { documentType: DocumentType, items: EngineItem[] }> = new Map();

		fields.forEach((field: ParameterDescription) => {
			const cell = Tag.render`<div class="bizproc-startscript-parameters__control"></div>`;
			cells.set(field.fieldName, cell);
			Dom.append(StartScriptActivityRenderer.#renderFieldRow(field, cell), this.#parametersNode);

			const groupKey = JSON.stringify(field.documentType);
			let group = groups.get(groupKey);
			if (!group)
			{
				group = { documentType: field.documentType, items: [] };
				groups.set(groupKey, group);
			}
			group.items.push({
				controlId: field.fieldName,
				fieldName: field.fieldName,
				value: StartScriptActivityRenderer.#toEngineValue(field.value),
				property: field.property,
			});
		});

		const nodes = [...groups.values()].flatMap((group) => {
			const rendered = BX.Bizproc.FieldType.renderControlCollection(group.documentType, group.items, 'designer');

			return group.items
				.map((item: EngineItem) => {
					const node = rendered[item.controlId];
					const cell = cells.get(item.controlId);
					if (node && cell)
					{
						Dom.append(node, cell);
					}

					return node;
				})
				.filter(Boolean)
			;
		});

		return this.#whenEngineRendered(nodes);
	}

	// The finish event of the engine is global and carries no payload: the own nodes tell whether it is done.
	#whenEngineRendered(nodes: HTMLElement[]): Promise<void>
	{
		const isRendered = (): boolean => nodes.every(
			(node: HTMLElement) => node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT,
		);
		if (isRendered())
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			const handler = (): void => {
				if (isRendered())
				{
					Event.EventEmitter.unsubscribe(ENGINE_RENDER_FINISHED_EVENT, handler);
					this.#engineHandlers.delete(handler);
					resolve();
				}
			};
			this.#engineHandlers.add(handler);
			Event.EventEmitter.subscribe(ENGINE_RENDER_FINISHED_EVENT, handler);
		});
	}

	#updateParametersRow(): void
	{
		if (this.#parametersRow)
		{
			Dom.style(this.#parametersRow, 'display', this.#hasParameters ? '' : 'none');
		}
	}

	static #renderFieldRow(field: ParameterDescription, cell: HTMLElement): HTMLElement
	{
		const requiredMark = Text.toBoolean(field.property.Required)
			? Tag.render`<span class="bizproc-startscript-parameters__required">*</span>`
			: ''
		;

		return Tag.render`
			<div class="bizproc-startscript-parameters__field">
				<div class="bizproc-startscript-parameters__label">${Text.encode(field.property.Name ?? '')}${requiredMark}</div>
				${cell}
			</div>
		`;
	}

	static #toDescription(data: unknown): ParametersDescription
	{
		if (!Type.isPlainObject(data) || !Type.isArray(data.fields))
		{
			return { hiddenMessage: null, fields: [] };
		}

		return {
			hiddenMessage: Type.isStringFilled(data.hiddenMessage) ? data.hiddenMessage : null,
			fields: data.fields as ParameterDescription[],
		};
	}

	// The engine replaces a falsy value with an empty one, and a saved zero would be lost.
	static #toEngineValue(value: unknown): unknown
	{
		if (Type.isNil(value))
		{
			return '';
		}

		return Type.isObject(value) ? value : String(value);
	}

	static #notifyInput(node: HTMLElement): void
	{
		node.dispatchEvent(new window.Event('input', { bubbles: true }));
	}
}
