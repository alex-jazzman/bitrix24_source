import { ajax, Dom, Event, Reflection, Runtime, Tag, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';

type DocumentType = string[];

type ParameterProperty = { Name: string, FieldName: string, Required?: boolean };

type TemplateParameter = {
	key: string,
	property: ParameterProperty,
	value: unknown,
	documentType: DocumentType,
};

type TemplateField = { value: string | null };

type ParametersField = {
	property: {
		Settings: {
			documentType: DocumentType,
			parameters: TemplateParameter[],
			warning: string | null,
			loadErrorMessage: string,
		},
	},
};

type AccessWarningField = { property: { Settings: { message: string } } };

type TriggerOption = { name: string, title: string };

type TriggerField = {
	value: string | null,
	property: {
		Name: string,
		Settings: {
			triggers: TriggerOption[],
			isRequired?: boolean,
			placeholder: string,
			loadErrorMessage: string,
			requiredErrorMessage?: string,
		},
	},
};

type ControlRenderers = {
	StartWorkflowTemplate: (field: TemplateField) => HTMLElement,
	StartWorkflowTrigger: (field: TriggerField) => HTMLElement,
	StartWorkflowParameters: (field: ParametersField) => HTMLElement,
	StartWorkflowAccessWarning: (field: AccessWarningField) => HTMLElement,
};

type ParametersAnswer = { parameters?: TemplateParameter[], warning?: string | null };

type TriggersAnswer = { triggers?: TriggerOption[], isRequired?: boolean };

type TemplateSelector = {
	renderTo: (node: HTMLElement) => void,
	getDialog: () => { destroy: () => void } | null,
	getTextBox: () => HTMLInputElement,
};

type EntitySelectorExports = { TagSelector: new (options: object) => TemplateSelector };

type EditorTemplateContext = { appendTo: <T extends object>(data: T) => T };

type RenderedControls = { [controlId: string]: HTMLElement };

type ShownParameters = { parameters: TemplateParameter[], controls: RenderedControls, warning: string | null };

const TEMPLATE_ENTITY_ID = 'bizproc-start-workflow-template';
const EDITOR_TEMPLATE_CONTEXT_CLASS = 'BX.Bizproc.EditorTemplateContext';
const PARAMETERS_ROW_SELECTOR = '#row_template_parameters';
const TRIGGER_ROW_SELECTOR = '#row_trigger_name';
const REQUEST_FORM_NAME = 'start_workflow_map_form';
// No form of the page has this id: the search box bound to it stays out of the data of the form.
const SEARCH_BOX_FORM_ID = 'bizproc-start-workflow-template-search';
const RENDER_MODE = 'designer';
const RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
const NODE_SETTINGS_SAVING_EVENT = 'Bizproc.NodeSettings:nodeSettingsSaving';
// The content of a node the engine hands back before it fills it in (bizproc/install/js/bizproc/fieldtype.js).
const ENGINE_PLACEHOLDER_TEXT = '...';

export class StartWorkflowActivityRenderer
{
	#templateInput: HTMLInputElement = Tag.render`<input type="hidden" name="template_id">`;
	#selector: TemplateSelector | null = null;
	#parametersBlock: HTMLElement = Tag.render`<div></div>`;
	#shownParameters: ShownParameters = { parameters: [], controls: {}, warning: null };
	#documentType: DocumentType = [];
	#loadErrorMessage: string = '';
	#form: HTMLFormElement | null = null;
	#renderings: Promise<void>[] = [];
	#stopWaitingForNodes: () => void = () => {};
	#isDestroyed: boolean = false;
	#parametersRequestId: number = 0;
	#triggerSelect: HTMLSelectElement | null = null;
	#triggerError: HTMLElement = Tag.render`
		<div id="bizproc-start-workflow-trigger-error-${Text.getRandom()}" role="alert"></div>
	`;

	#triggerControl: HTMLElement = Tag.render`<div></div>`;
	#triggerPlaceholder: string = '';
	#triggersLoadErrorMessage: string = '';
	#triggersRequestId: number = 0;
	#isTriggerRequired: boolean = false;
	#isSavedTriggerDropped: boolean = false;
	#hasTriggerError: boolean = false;
	#triggerRequiredErrorMessage: string = '';

	getControlRenderers(): ControlRenderers
	{
		return {
			StartWorkflowTemplate: (field: TemplateField) => this.#renderTemplate(field),
			StartWorkflowTrigger: (field: TriggerField) => this.#renderTrigger(field),
			StartWorkflowParameters: (field: ParametersField) => this.#renderParameters(field),
			StartWorkflowAccessWarning: (field: AccessWarningField) => this.#renderMessage(field.property.Settings.message),
		};
	}

	whenControlsRendered(): Promise<void>
	{
		return Promise.all(this.#renderings).then(() => {});
	}

	afterFormRender(form: HTMLFormElement): void
	{
		this.#form = form;
		this.#drawParametersBlock();
		this.#updateTriggerRow();
		if (this.#isSavedTriggerDropped && this.#triggerSelect)
		{
			this.#notifyInput(this.#triggerSelect);
		}
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#selector?.getDialog()?.destroy();
		this.#stopWaitingForNodes();
		Event.EventEmitter.unsubscribe(NODE_SETTINGS_SAVING_EVENT, this.#handleSettingsSaving);
	}

	#renderTemplate(field: TemplateField): HTMLElement
	{
		const templateId = Text.toInteger(field.value);
		const selectorNode = Tag.render`<div></div>`;
		this.#templateInput.value = field.value ?? '';

		this.#renderings.push(
			Runtime.loadExtension('ui.entity-selector')
				.then((exports) => {
					this.#selector = new (exports as unknown as EntitySelectorExports).TagSelector({
						dialogOptions: {
							entities: [{ id: TEMPLATE_ENTITY_ID, options: { anyManualTrigger: true } }],
							multiple: false,
							dropdownMode: true,
							enableSearch: true,
							hideOnSelect: true,
							hideOnDeselect: false,
							clearSearchOnSelect: true,
							showAvatars: false,
							compactView: true,
							height: 300,
							preselectedItems: templateId > 0 ? [[TEMPLATE_ENTITY_ID, templateId]] : [],
							events: {
								'Item:onSelect': this.#handleTemplateSelect,
								'Item:onDeselect': this.#handleTemplateDeselect,
							},
						},
						multiple: false,
						tagMaxWidth: 500,
						textBoxWidth: 100,
					});
					this.#selector.renderTo(selectorNode);
					Dom.attr(this.#selector.getTextBox(), 'form', SEARCH_BOX_FORM_ID);
				})
				.catch((error) => {
					console.error('StartWorkflowActivityRenderer: the template selector is not loaded', error);
				}),
		);

		return Tag.render`<div>${this.#templateInput}${selectorNode}</div>`;
	}

	#handleTemplateSelect = (event: BaseEvent): void => {
		const templateId = (event.getData().item as { getId: () => number | string }).getId();
		this.#templateInput.value = String(templateId);
		this.#requestParameters(String(templateId));
		this.#requestTriggers(String(templateId));
		this.#notifyInput(this.#templateInput);
	};

	#handleTemplateDeselect = (): void => {
		this.#parametersRequestId++;
		this.#templateInput.value = '';
		this.#showParameters([], null);
		this.#clearTriggers();
		this.#notifyInput(this.#templateInput);
	};

	#requestParameters(templateId: string): void
	{
		this.#showParameters([], null);
		this.#parametersRequestId++;
		const requestId = this.#parametersRequestId;

		const params = { template_parameters: templateId, document_type: this.#documentType };
		this.#runActivityRequest<ParametersAnswer>(params)
			.then(({ data }) => {
				if (!this.#isLatestRequest(requestId))
				{
					return;
				}

				if (Type.isPlainObject(data) && Type.isArray(data.parameters))
				{
					this.#showParameters(data.parameters, data.warning ?? null);
				}
				else
				{
					this.#showParameters([], this.#loadErrorMessage);
				}
			})
			.catch(() => {
				if (this.#isLatestRequest(requestId))
				{
					this.#showParameters([], this.#loadErrorMessage);
				}
			})
		;
	}

	#isLatestRequest(requestId: number): boolean
	{
		return !this.#isDestroyed && requestId === this.#parametersRequestId;
	}

	#runActivityRequest<T>(params: object): Promise<{ data: T | false }>
	{
		const requestData = {
			documentType: this.#documentType,
			activity: 'StartWorkflowActivity',
			params: { form_name: REQUEST_FORM_NAME, ...params },
		};
		const editorTemplateContext = Reflection.getClass(EDITOR_TEMPLATE_CONTEXT_CLASS) as EditorTemplateContext | null;

		return ajax.runAction('bizproc.activity.request', {
			data: editorTemplateContext?.appendTo(requestData) ?? requestData,
		}) as Promise<{ data: T | false }>;
	}

	#renderTrigger(field: TriggerField): HTMLElement
	{
		const { Name, Settings } = field.property;
		this.#triggerPlaceholder = Settings.placeholder ?? '';
		this.#triggersLoadErrorMessage = Settings.loadErrorMessage ?? '';
		this.#triggerRequiredErrorMessage = Settings.requiredErrorMessage ?? '';
		const select: HTMLSelectElement = Tag.render`
			<select class="ui-ctl-element" name="trigger_name" data-testid="bizproc-start-workflow-trigger"></select>
		`;
		this.#triggerSelect = select;
		Dom.attr(select, 'aria-label', Name || null);
		Event.bind(select, 'change', () => this.#clearTriggerRequiredError());
		Event.EventEmitter.subscribe(NODE_SETTINGS_SAVING_EVENT, this.#handleSettingsSaving);
		const savedName = field.value ?? '';
		this.#showTriggers(Settings.triggers ?? [], savedName, '', Settings.isRequired === true);
		this.#isSavedTriggerDropped = savedName !== '' && select.value !== savedName;

		Dom.append(Tag.render`
			<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				${this.#triggerSelect}
			</div>
		`, this.#triggerControl);
		Dom.append(this.#triggerError, this.#triggerControl);

		return this.#triggerControl;
	}

	// An untouched form never reaches the server check, and throwing is how a listener refuses the save.
	#handleSettingsSaving = (event: BaseEvent): void => {
		const select = this.#triggerSelect;
		const { formData } = event.getData() as { formData?: { activated?: string } };
		if (
			this.#isDestroyed
			|| !select?.isConnected
			|| !this.#isTriggerRequired
			|| select.value !== ''
			|| formData?.activated === 'N'
			|| !Type.isStringFilled(this.#triggerRequiredErrorMessage)
		)
		{
			return;
		}

		this.#setTriggerError(this.#triggerRequiredErrorMessage);
		Dom.attr(select, 'aria-invalid', 'true');
		select.focus();

		throw new Error('StartWorkflowActivity: the trigger of the template is required');
	};

	#clearTriggerRequiredError(): void
	{
		if (this.#triggerSelect?.getAttribute('aria-invalid') !== 'true')
		{
			return;
		}

		Dom.attr(this.#triggerSelect, 'aria-invalid', null);
		this.#setTriggerError('');
	}

	#setTriggerError(text: string): void
	{
		this.#hasTriggerError = text !== '';
		Dom.toggleClass(this.#triggerControl, 'ui-ctl-warning', this.#hasTriggerError);
		Dom.attr(this.#triggerSelect, 'aria-describedby', this.#hasTriggerError ? this.#triggerError.id : null);
		this.#updateTriggerRow();

		Dom.clean(this.#triggerError);
		if (this.#hasTriggerError)
		{
			const message = Tag.render`<div class="ui-ctl-bottom"></div>`;
			Dom.adjust(message, { text });
			Dom.append(message, this.#triggerError);
		}
	}

	#requestTriggers(templateId: string): void
	{
		this.#clearTriggers();
		const select = this.#triggerSelect;
		if (!select)
		{
			return;
		}

		const requestId = this.#triggersRequestId;
		const isLatest = () => !this.#isDestroyed && requestId === this.#triggersRequestId;

		this.#runActivityRequest<TriggersAnswer>({ template_triggers: templateId })
			.then(({ data }) => {
				if (!isLatest())
				{
					return;
				}

				if (Type.isPlainObject(data) && Type.isArray(data.triggers))
				{
					const onlyName = data.triggers.length === 1 ? data.triggers[0].name : '';
					this.#showTriggers(data.triggers, onlyName, '', data.isRequired === true);
					if (select.value !== '')
					{
						this.#notifyInput(select);
					}
				}
				else
				{
					this.#showTriggers([], '', this.#triggersLoadErrorMessage);
				}
			})
			.catch(() => {
				if (isLatest())
				{
					this.#showTriggers([], '', this.#triggersLoadErrorMessage);
				}
			})
		;
	}

	#clearTriggers(): void
	{
		this.#triggersRequestId++;
		this.#showTriggers([], '');
	}

	#showTriggers(triggers: TriggerOption[], value: string, error: string = '', isRequired: boolean = false): void
	{
		const select = this.#triggerSelect;
		if (!select)
		{
			return;
		}

		Dom.clean(select);
		Dom.append(renderOption('', this.#triggerPlaceholder), select);
		triggers.forEach(({ name, title }) => Dom.append(renderOption(name, title), select));

		select.value = triggers.some(({ name }) => name === value) ? value : '';

		this.#isTriggerRequired = isRequired;
		Dom.attr(select, 'aria-invalid', null);
		Dom.attr(select, 'aria-required', isRequired ? 'true' : null);
		this.#setTriggerError(error);
	}

	#updateTriggerRow(): void
	{
		const row = this.#form?.querySelector<HTMLElement>(TRIGGER_ROW_SELECTOR);
		if (!row || !this.#triggerSelect)
		{
			return;
		}

		if (this.#triggerSelect.options.length > 1 || this.#hasTriggerError)
		{
			Dom.show(row);
		}
		else
		{
			Dom.hide(row);
		}

		const caption = row.querySelector(':scope > .field-row')?.previousElementSibling;
		if (caption instanceof HTMLElement)
		{
			Dom.toggleClass(caption, '--required', this.#isTriggerRequired);
		}
	}

	#renderParameters(field: ParametersField): HTMLElement
	{
		const { documentType, parameters, warning, loadErrorMessage } = field.property.Settings;
		this.#documentType = documentType;
		this.#loadErrorMessage = loadErrorMessage;
		this.#renderings.push(this.#showParameters(parameters, warning));

		return this.#parametersBlock;
	}

	// The engine draws one document type per call: the parameters of the type user live under the type of
	// the form, the others under the type of the template.
	#showParameters(parameters: TemplateParameter[], warning: string | null): Promise<void>
	{
		this.#stopWaitingForNodes();
		const isOfForm = (parameter: TemplateParameter) => (
			parameter.documentType.length === this.#documentType.length
			&& parameter.documentType.every((part, index) => part === this.#documentType[index])
		);
		const templateParameters = parameters.filter((parameter) => !isOfForm(parameter));
		const controls: RenderedControls = {
			...renderControls(parameters.filter((parameter) => isOfForm(parameter)), this.#documentType),
			...renderControls(templateParameters, templateParameters[0]?.documentType),
		};

		this.#shownParameters = { parameters, controls, warning };
		this.#drawParametersBlock();
		this.#notifyInput(this.#parametersBlock);

		return this.#whenNodesRendered(Object.values(controls));
	}

	#drawParametersBlock(): void
	{
		const { parameters, controls, warning } = this.#shownParameters;
		const block = this.#parametersBlock;
		Dom.clean(block);

		if (Type.isStringFilled(warning))
		{
			Dom.append(this.#renderMessage(warning), block);
		}

		const captionSample = this.#findCaptionSample();
		parameters.forEach(({ property }) => {
			Dom.append(this.#renderParameterRow(property, controls[property.FieldName], captionSample), block);
		});

		this.#updateParametersRow();
	}

	// The caption of the own row of the parameters in the panel; the panel styles captions by its classes.
	#findCaptionSample(): Element | null
	{
		const fieldRow = this.#form?.querySelector(PARAMETERS_ROW_SELECTOR)?.querySelector(':scope > .field-row');

		return fieldRow?.previousElementSibling ?? null;
	}

	// A control in a field row of its own lets the expression buttons of the panel find their parameter.
	#renderParameterRow(property: ParameterProperty, control: HTMLElement, captionSample: Element | null): HTMLElement
	{
		const isRequired = property.Required === true;
		const caption = Tag.render`<div data-testid="bizproc-start-workflow-parameter-name"></div>`;

		if (!captionSample)
		{
			Dom.adjust(caption, { text: isRequired ? `${property.Name} *` : property.Name });

			return Tag.render`<div>${caption}${control}</div>`;
		}

		const classes = [...captionSample.classList].filter((name) => !name.startsWith('--'));
		Dom.addClass(caption, isRequired ? [...classes, '--required'] : classes);
		Dom.adjust(caption, { text: property.Name });

		return Tag.render`<div>${caption}<div class="field-row">${control}</div></div>`;
	}

	#renderMessage(text: string): HTMLElement
	{
		const message = Tag.render`<div></div>`;
		Dom.adjust(message, { text });

		return message;
	}

	#whenNodesRendered(nodes: HTMLElement[]): Promise<void>
	{
		if (nodes.length === 0)
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			const handler = () => {
				if (nodes.every((node) => node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT))
				{
					this.#stopWaitingForNodes();
				}
			};

			this.#stopWaitingForNodes = () => {
				Event.EventEmitter.unsubscribe(RENDER_FINISHED_EVENT, handler);
				this.#stopWaitingForNodes = () => {};
				resolve();
			};
			Event.EventEmitter.subscribe(RENDER_FINISHED_EVENT, handler);
		});
	}

	#updateParametersRow(): void
	{
		const row = this.#form?.querySelector<HTMLElement>(PARAMETERS_ROW_SELECTOR);
		if (!row)
		{
			return;
		}

		if (this.#parametersBlock.childElementCount > 0)
		{
			Dom.show(row);
		}
		else
		{
			Dom.hide(row);
		}
	}

	#notifyInput(node: HTMLElement): void
	{
		node.dispatchEvent(new window.Event('input', { bubbles: true }));
	}
}

function renderOption(value: string, text: string): HTMLOptionElement
{
	return Tag.render`<option value="${Text.encode(value)}">${Text.encode(text ?? '')}</option>`;
}

// An empty pack is not handed over: the engine sends no finish event for it.
function renderControls(parameters: TemplateParameter[], documentType: DocumentType): RenderedControls
{
	if (parameters.length === 0)
	{
		return {};
	}

	return BX.Bizproc.FieldType.renderControlCollection(
		documentType,
		parameters.map(({ property, value }) => ({
			controlId: property.FieldName,
			fieldName: property.FieldName,
			property,
			// The engine sends a falsy value as an empty string, so a saved zero goes as text.
			value: value === 0 ? '0' : value,
		})),
		RENDER_MODE,
	);
}
