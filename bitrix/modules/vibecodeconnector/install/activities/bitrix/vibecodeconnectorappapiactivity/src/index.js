import { Dom, Event, Loc, Runtime, Tag, Text, Type, ajax } from 'main.core';
import { Button, ButtonColor, ButtonSize } from 'ui.buttons';
import { InputSize, PasswordInput } from 'ui.system.input';

const ACTIVITY = 'VibecodeconnectorAppApiActivity';
const FORM_NAME = 'vibecode_app_api_activity';
const ROW_SELECTOR = '.node-settings-edit-box';
const RENDER_MODE = 'designer';
const RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
const ENGINE_PLACEHOLDER_TEXT = '...';
const DEFAULT_TIMEOUT = 60;
const MAX_ASYNC_TIMEOUT = 86400;
const WAIT_RESULT = 'WaitResult';
const WAIT_RESULT_SELECTOR = `[name="${WAIT_RESULT}"]`;

type InputField = {
	name: string,
	property: { FieldName: string, Name: string, Type: string, AllowSelection: boolean },
};

type Method = {
	id: string,
	title: string,
	parameters: Object,
	response: Object,
	inputFields: Array<InputField>,
	responseFields: Array<string>,
	async?: boolean,
	idempotent?: boolean,
	timeoutSeconds?: number,
};

type TokenInfo = {
	apiKeyId: number,
	lastChars: string,
	savedBy: string,
	savedAt: string,
};

type TimeoutProperty = {
	Default?: mixed,
	DelayLimits?: { minSeconds?: mixed, info?: mixed },
};

type Field = {
	value: mixed,
	property: {
		Settings: {
			documentType: Array<string>,
			messages: { [key: string]: string },
			appId: number,
			inputFields: Array<InputField>,
			values: { [name: string]: mixed },
			responseFields: Array<string>,
		},
	},
};

export class VibecodeconnectorAppApiActivityRenderer
{
	#documentType: Array<string> = [];
	#appId: number = 0;
	#methods: Array<Method> = [];
	#methodId: string = '';
	#methodSchema: ?{ parameters: Object, response: Object, idempotent?: boolean } = null;
	#savedInputFields: Array<InputField> = [];
	#inputValues: { [name: string]: mixed } = {};
	#inputRendered: Promise<void> = Promise.resolve();
	#stopWaitingForNodes: () => void = () => {};
	#requestSeq: number = 0;
	#substitutedTimeout: ?number = null;
	#delayMinLimit: number = 0;
	#startTimeout: ?number = null;

	#tokenInput: ?PasswordInput = null;
	#apiKeyIdInput: ?HTMLInputElement = null;
	#tokenInfoNode: ?HTMLElement = null;
	#tokenErrorNode: ?HTMLElement = null;
	#methodSelect: ?HTMLSelectElement = null;
	#schemaInput: ?HTMLInputElement = null;
	#inputList: ?HTMLElement = null;
	#resultList: ?HTMLElement = null;
	#form: ?HTMLFormElement = null;

	getControlRenderers(): { [customType: string]: (field: Field) => HTMLElement }
	{
		return {
			ApiKeyId: (field: Field) => this.#renderToken(field),
			Method: (field: Field) => this.#renderMethod(field),
			Input: (field: Field) => this.#renderInput(field),
			MethodSchema: (field: Field) => this.#renderResult(field),
		};
	}

	whenControlsRendered(): Promise<void>
	{
		return this.#inputRendered;
	}

	afterFormRender(form: HTMLFormElement, fields: { [fieldName: string]: { property?: TimeoutProperty } } = {}): void
	{
		const { Default: startTimeout, DelayLimits: delayLimits } = fields.Timeout?.property ?? {};
		const minSeconds = delayLimits?.minSeconds;
		this.#delayMinLimit = Number.isInteger(minSeconds) && minSeconds > 0 ? minSeconds : 0;
		this.#startTimeout = Number.isInteger(startTimeout) && startTimeout > 0 ? startTimeout : null;

		this.#form = form;
		Event.bind(form, 'change', this.#onFormChange);
		this.#showDelayLimits(delayLimits?.info);
		this.#syncTimeoutRow();
		this.#syncMethodRows();
	}

	destroy(): void
	{
		if (this.#form)
		{
			Event.unbind(this.#form, 'change', this.#onFormChange);
		}
		this.#form = null;
		this.#tokenInput?.destroy();
		this.#stopWaitingForNodes();
	}

	#renderToken(field: Field): HTMLElement
	{
		this.#documentType = field.property.Settings.documentType;
		Loc.setMessage(field.property.Settings.messages);
		this.#appId = field.property.Settings.appId;

		const apiKeyId = Number(field.value) || 0;
		this.#tokenInput = new PasswordInput({
			placeholder: Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_TOKEN_PLACEHOLDER'),
			size: InputSize.Sm,
		});
		const tokenField = this.#tokenInput.render();
		Dom.attr(tokenField.querySelector('input'), {
			autocomplete: 'new-password',
			'data-testid': 'vibecode-app-api-activity-token-input',
		});
		const saveButton = new Button({
			text: Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_TOKEN_SAVE'),
			size: ButtonSize.EXTRA_SMALL,
			color: ButtonColor.LIGHT_BORDER,
			className: 'vibecode-app-api-activity__token-save',
			props: { type: 'button', 'data-testid': 'vibecode-app-api-activity-token-save' },
			onclick: (button: Button) => this.#saveToken(button),
		}).render();
		const { root, tokenInfoNode, tokenErrorNode, apiKeyIdInput } = Tag.render`
			<div class="vibecode-app-api-activity__field" data-testid="vibecode-app-api-activity-token">
				<div
					ref="tokenInfoNode"
					class="vibecode-app-api-activity__token-info"
					data-testid="vibecode-app-api-activity-token-info"
				></div>
				${tokenField}
				${saveButton}
				<div
					ref="tokenErrorNode"
					class="vibecode-app-api-activity-error"
					data-testid="vibecode-app-api-activity-token-error"
				></div>
				<input ref="apiKeyIdInput" type="hidden" name="ApiKeyId" value="${apiKeyId || ''}">
			</div>
		`;
		this.#tokenInfoNode = tokenInfoNode;
		this.#tokenErrorNode = tokenErrorNode;
		this.#apiKeyIdInput = apiKeyIdInput;

		if (apiKeyId > 0)
		{
			const isCurrent = this.#startRequest();
			this.#request({ command: 'tokenInfo', apiKeyId })
				.then((info: TokenInfo) => {
					if (isCurrent())
					{
						this.#showTokenInfo(info);
					}
				})
				.catch((error: Error) => {
					if (isCurrent())
					{
						this.#tokenErrorNode.textContent = error.message;
					}
				})
			;
		}

		return root;
	}

	#renderMethod(field: Field): HTMLElement
	{
		this.#methodId = Type.isStringFilled(field.value) ? field.value : '';
		this.#methodSelect = Tag.render`
			<select
				name="Method"
				class="bizproc-type-control bizproc-type-control-select"
				onchange="${() => this.#onMethodChange()}"
			></select>
		`;

		return this.#methodSelect;
	}

	#renderInput(field: Field): HTMLElement
	{
		this.#savedInputFields = field.property.Settings.inputFields;
		this.#inputValues = field.property.Settings.values;
		this.#inputList = Tag.render`
			<div class="vibecode-app-api-activity__field" data-testid="vibecode-app-api-activity-input"></div>
		`;

		return this.#inputList;
	}

	#renderResult(field: Field): HTMLElement
	{
		this.#methodSchema = Type.isPlainObject(field.value) ? field.value : null;
		if (this.#methodSchema && this.#methodId !== '')
		{
			this.#methods = [{
				id: this.#methodId,
				title: this.#methodId,
				...this.#methodSchema,
				inputFields: this.#savedInputFields,
				responseFields: field.property.Settings.responseFields,
			}];
		}

		const { root, resultList, schemaInput } = Tag.render`
			<div>
				<div
					ref="resultList"
					class="vibecode-app-api-activity__field"
					data-testid="vibecode-app-api-activity-result"
				></div>
				<input ref="schemaInput" type="hidden" name="MethodSchema">
			</div>
		`;
		this.#resultList = resultList;
		this.#schemaInput = schemaInput;
		this.#fillMethods();

		return root;
	}

	#onFormChange = (event: Event): void => {
		// The designer switcher announces a change from the root of its field, not from the hidden input inside it.
		if (event.target?.name === WAIT_RESULT || event.target?.querySelector?.(WAIT_RESULT_SELECTOR))
		{
			this.#syncTimeoutRow();

			return;
		}

		if (event.target?.name !== 'AppId')
		{
			return;
		}

		const appId = Number(event.target.value) || 0;
		if (appId > 0 && appId !== this.#appId)
		{
			this.#appId = appId;
			this.#onAppChange();
		}
	};

	#onAppChange(): void
	{
		this.#apiKeyIdInput.value = '';
		this.#showTokenInfo(null);
		this.#resetMethods();
	}

	#resetMethods(): void
	{
		this.#methods = [];
		this.#methodId = '';
		this.#fillMethods();
	}

	#saveToken(saveButton: Button): void
	{
		this.#tokenErrorNode.textContent = '';
		saveButton.setWaiting(true);

		const isCurrent = this.#startRequest();
		this.#request({ command: 'saveToken', catalogItemId: this.#appId, token: this.#tokenInput.getValue() })
			.then((answer: TokenInfo & { methods: Array<Method> }) => {
				saveButton.setWaiting(false);
				if (!isCurrent())
				{
					return;
				}
				this.#tokenInput.setValue('');
				this.#apiKeyIdInput.value = String(answer.apiKeyId);
				this.#showTokenInfo(answer);
				this.#methods = answer.methods;
				this.#fillMethods();
			})
			.catch((error: Error) => {
				saveButton.setWaiting(false);
				if (!isCurrent())
				{
					return;
				}
				this.#tokenErrorNode.textContent = error.message;
				this.#resetMethods();
			})
		;
	}

	#showTokenInfo(info: ?TokenInfo): void
	{
		this.#tokenInfoNode.textContent = info
			? Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_TOKEN_SAVED', {
				'#LAST_CHARS#': info.lastChars,
				'#USER#': info.savedBy,
				'#DATE#': info.savedAt,
			})
			: ''
		;
	}

	#fillMethods(): void
	{
		const options = [this.#renderOption('', Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_METHOD_EMPTY'))];
		this.#methods.forEach(({ id, title }) => options.push(this.#renderOption(id, title)));

		Dom.clean(this.#methodSelect);
		options.forEach((option) => Dom.append(option, this.#methodSelect));
		this.#methodSelect.value = this.#methods.some(({ id }) => id === this.#methodId) ? this.#methodId : '';
		this.#onMethodChange();
	}

	#onMethodChange(): void
	{
		if (this.#methodSelect.value !== this.#methodId)
		{
			this.#inputValues = {};
		}
		this.#methodId = this.#methodSelect.value;
		const method = this.#methods.find(({ id }) => id === this.#methodId);
		this.#methodSchema = method ? { parameters: method.parameters, response: method.response } : null;
		if (this.#methodSchema && Type.isBoolean(method.idempotent))
		{
			this.#methodSchema.idempotent = method.idempotent;
		}
		this.#schemaInput.value = this.#methodSchema ? JSON.stringify(this.#methodSchema) : '';

		this.#fillInput();
		this.#fillResult();
		this.#syncMethodRows();
		this.#substituteTimeout(method);
	}

	#substituteTimeout(method: ?Method): void
	{
		const timeout = method?.timeoutSeconds;
		const field = this.#form?.querySelector('[name="Timeout"]');
		if (method?.async !== true || !Number.isInteger(timeout) || timeout <= 0 || !field)
		{
			return;
		}

		const isExpression = Type.isStringFilled(this.#form.querySelector('[name="Timeout_text"]')?.value);
		const replaceable = [DEFAULT_TIMEOUT, this.#startTimeout, this.#substitutedTimeout]
			.filter((value) => value !== null)
			.map(String)
		;
		if (isExpression || !replaceable.includes(field.value))
		{
			return;
		}

		this.#substitutedTimeout = Math.max(Math.min(timeout, MAX_ASYNC_TIMEOUT), this.#delayMinLimit);
		field.value = String(this.#substitutedTimeout);
		field.dispatchEvent(new window.Event('change'));
	}

	#fillInput(): void
	{
		this.#stopWaitingForNodes();
		Dom.clean(this.#inputList);
		const fields = this.#methods.find(({ id }) => id === this.#methodId)?.inputFields ?? [];
		if (fields.length === 0)
		{
			const message = Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_INPUT_EMPTY');
			Dom.append(Tag.render`<div>${Text.encode(message)}</div>`, this.#inputList);

			return;
		}

		const controls = BX.Bizproc.FieldType.renderControlCollection(
			this.#documentType,
			fields.map(({ name, property }) => ({
				controlId: property.FieldName,
				fieldName: property.FieldName,
				property,
				value: this.#inputValues[name] === 0 ? '0' : this.#inputValues[name],
			})),
			RENDER_MODE,
		);
		fields.forEach(({ property }) => {
			Dom.append(Tag.render`
				<div data-testid="vibecode-app-api-activity-input-parameter">
					<div class="vibecode-app-api-activity__caption" data-testid="vibecode-app-api-activity-input-caption">
						${Text.encode(property.Name)}
					</div>
					<div class="field-row">${controls[property.FieldName]}</div>
				</div>
			`, this.#inputList);
		});
		this.#inputRendered = this.#whenNodesRendered(Object.values(controls));
	}

	#whenNodesRendered(nodes: Array<HTMLElement>): Promise<void>
	{
		return new Promise((resolve) => {
			const isFilled = (node) => (
				node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT
			);
			const handler = () => {
				if (nodes.every((node) => isFilled(node)))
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

	#fillResult(): void
	{
		Dom.clean(this.#resultList);
		const paths = this.#methods.find(({ id }) => id === this.#methodId)?.responseFields ?? [];
		const text = paths.length > 0
			? paths.join(', ')
			: Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_RESULT_EMPTY')
		;

		Dom.append(Tag.render`<div>${Text.encode(text)}</div>`, this.#resultList);
	}

	#showDelayLimits(info: mixed): void
	{
		if (!Type.isStringFilled(info))
		{
			return;
		}

		const wrapper = Tag.render`<div data-testid="vibecode-app-api-activity-delay-limits"></div>`;
		Dom.adjust(wrapper, { html: info });
		Dom.append(wrapper, this.#form.querySelector('#row_Timeout'));
		// The plate markup relies on ui.alerts styles, which the designer page does not always bring.
		Runtime.loadExtension('ui.alerts').catch(() => {});
	}

	#syncTimeoutRow(): void
	{
		const controls = [...this.#form.querySelectorAll(WAIT_RESULT_SELECTOR)];
		const isWaiting = controls.some((control) => {
			return control.type === 'checkbox' ? control.checked : control.value === 'Y';
		});
		setRowShown(this.#form.querySelector('#row_Timeout'), isWaiting);
	}

	#syncMethodRows(): void
	{
		const isShown = this.#methods.length > 0;
		[this.#methodSelect, this.#inputList, this.#resultList].forEach((control) => {
			setRowShown(control?.closest(ROW_SELECTOR), isShown);
		});
	}

	#startRequest(): () => boolean
	{
		this.#requestSeq++;
		const seq = this.#requestSeq;
		const appId = this.#appId;

		return () => seq === this.#requestSeq && appId === this.#appId;
	}

	#request(params: { [key: string]: mixed }): Promise<Object>
	{
		return ajax.runAction('bizproc.activity.request', {
			data: {
				documentType: this.#documentType,
				activity: ACTIVITY,
				params: { ...params, form_name: FORM_NAME },
			},
		}).then(
			({ data }) => {
				if (Type.isStringFilled(data?.error))
				{
					throw new Error(data.error);
				}

				return data;
			},
			() => {
				throw new Error(Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_REQUEST_FAILED'));
			},
		);
	}

	#renderOption(value: string, title: string): HTMLOptionElement
	{
		const option = Tag.render`<option value="${Text.encode(value)}"></option>`;
		option.textContent = title;

		return option;
	}
}

function setRowShown(row: ?HTMLElement, isShown: boolean): void
{
	if (isShown)
	{
		Dom.show(row);
	}
	else
	{
		Dom.hide(row);
	}
}
