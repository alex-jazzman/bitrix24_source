import { Type, Text, Loc, ajax, Runtime } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

import { ProcessResultStatus, ProcessState, type ProcessOptions, type OptionsField, type QueueAction, type ProcessResult, type ControllerResponse, type FieldValues, type OptionsFields, type RequestParams, type ProcessHandlers, type ProcessEventHandlers, type ProcessHandlerArguments } from './process-types';
import { Dialog } from './dialog';

/**
 * @namespace {BX.UI.StepProcessing}
 */
export const ProcessEvent = {
	StateChanged: 'BX.UI.StepProcessing.StateChanged',
	BeforeRequest: 'BX.UI.StepProcessing.BeforeRequest',
};

/**
 * @namespace {BX.UI.StepProcessing}
 */
export const ProcessCallback = {
	StateChanged: 'StateChanged',
	RequestStart: 'RequestStart',
	RequestStop: 'RequestStop',
	RequestFinalize: 'RequestFinalize',
	StepCompleted: 'StepCompleted',
} as const;

export const ProcessDefaultLabels = {
	AuthError: Loc.getMessage('UI_STEP_PROCESSING_AUTH_ERROR'),
	RequestError: Loc.getMessage('UI_STEP_PROCESSING_REQUEST_ERR'),
	DialogStartButton: Loc.getMessage('UI_STEP_PROCESSING_BTN_START'),
	DialogStopButton: Loc.getMessage('UI_STEP_PROCESSING_BTN_STOP'),
	DialogCloseButton: Loc.getMessage('UI_STEP_PROCESSING_BTN_CLOSE'),
	RequestCanceling: Loc.getMessage('UI_STEP_PROCESSING_CANCELING'),
	RequestCanceled: Loc.getMessage('UI_STEP_PROCESSING_CANCELED'),
	RequestCompleted: Loc.getMessage('UI_STEP_PROCESSING_COMPLETED'),
	DialogExportDownloadButton: Loc.getMessage('UI_STEP_PROCESSING_FILE_DOWNLOAD'),
	DialogExportClearButton: Loc.getMessage('UI_STEP_PROCESSING_FILE_DELETE'),
	WaitingResponse: Loc.getMessage('UI_STEP_PROCESSING_WAITING'),
};

const EndpointType = {
	Controller: 'controller',
	Component: 'component',
} as const;

/**
 * Long running process.
 *
 * @namespace {BX.UI.StepProcessing}
 * @event BX.UI.StepProcessing.StateChanged
 * @event BX.UI.StepProcessing.BeforeRequest
 */
export class Process
{
	options: ProcessOptions;

	id: string;

	// Ajax endpoint
	declare endpointType: (typeof EndpointType)[keyof typeof EndpointType];
	declare controller: string;
	declare controllerDefault: string;
	declare component: string;
	declare componentMode: 'class' | 'ajax';
	declare hash: string;
	action: string = '';
	method: 'POST' | 'GET' = 'POST';
	params: RequestParams = {};

	/**
	 * @private
	 */
	xhr: XMLHttpRequest | null | undefined;
	ajaxPromise: Promise<unknown> | null | undefined;
	isRequestRunning: boolean = false;
	declare networkErrorCount: number;
	#destroyed: boolean = false;
	#requestGeneration: number = 0;
	#pendingTimers: Set<ReturnType<typeof setTimeout>> = new Set();
	#sentOptionFiles: Set<File> = new Set();

	// Queue
	queue: Array<QueueAction> = [];
	currentStep: number = -1;
	state: ProcessState = ProcessState.intermediate;

	// Dialog
	dialog: Dialog | null = null;
	initialOptionValues: FieldValues = {};
	optionsFields: { [id: string]: OptionsField } = {};

	// Events
	handlers: ProcessHandlers = {};

	// Messages
	messages: Map<string, string> = new Map();

	constructor(options: ProcessOptions)
	{
		this.options = Type.isPlainObject(options) ? options : {};

		this.id = this.getOption('id', '') ?? '';
		if (!Type.isStringFilled(this.id))
		{
			this.id = `Process_${Text.getRandom().toLowerCase()}`;
		}

		const controller = this.getOption('controller', '');
		const component = this.getOption('component', '');
		if (Type.isStringFilled(controller))
		{
			this.controller = controller;
			this.controllerDefault = controller;
			this.endpointType = EndpointType.Controller;
		}
		else if (Type.isStringFilled(component))
		{
			this.component = component;
			this.endpointType = EndpointType.Component;
			this.componentMode = this.getOption('componentMode', 'class') ?? 'class';
		}

		if (!Type.isStringFilled(this.controller) && !Type.isStringFilled(this.component))
		{
			throw new TypeError('BX.UI.StepProcessing: There no any ajax endpoint was defined.');
		}

		this.setQueue(this.getOption('queue', []))
			.setParams(this.getOption('params', {}))
			.setOptionsFields(this.getOption('optionsFields', {}))
			.setHandlers(this.getOption('handlers', {}))
			.setMessages(ProcessDefaultLabels)
			.setMessages(this.getOption('messages', {}));
	}

	destroy()
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#closeConnection();

		const dialog = this.dialog;
		if (dialog instanceof Dialog)
		{
			dialog.close();
			dialog.destroy();
			this.dialog = null;
		}
	}

	// region Run

	start(startStep: number = 1): this | undefined
	{
		this.#refreshHash();
		const canStart = this.state === ProcessState.intermediate
			|| this.state === ProcessState.stopped
			|| this.state === ProcessState.completed;

		return canStart && !this.getDialog().checkOptionFields() ? undefined : this.#start(startStep);
	}

	#start(startStep: number)
	{
		const firstStep = startStep || 1;
		if (
			this.state === ProcessState.intermediate
			|| this.state === ProcessState.stopped
			|| this.state === ProcessState.completed
		)
		{
			this.getDialog().clearErrors().clearWarnings();

			this.networkErrorCount = 0;
			this.#sentOptionFiles.clear();

			if (this.getQueueLength() > 0)
			{
				this.currentStep = 0;
				if (firstStep > 1)
				{
					this.currentStep = firstStep - 1;
				}

				if (
					this.endpointType === EndpointType.Controller
					&& Type.isStringFilled(this.queue[this.currentStep].controller)
				)
				{
					this.setController(this.queue[this.currentStep].controller!);
				}

				if (!Type.isStringFilled(this.queue[this.currentStep].action))
				{
					throw new Error('BX.UI.StepProcessing: Could not find controller action at the queue position.');
				}
				this.setAction(this.queue[this.currentStep].action);

				this.startRequest();

				if (this.queue[this.currentStep].title)
				{
					this.getDialog().setSummary(this.queue[this.currentStep].title ?? '');
				}
				else
				{
					this.getDialog().setSummary(this.getMessage('WaitingResponse'));
				}
			}
			else
			{
				this.startRequest();
			}
		}

		return this;
	}

	stop()
	{
		if (this.state === ProcessState.running)
		{
			this.stopRequest();
			this.currentStep = -1;
		}

		return this;
	}

	// endregion

	// region Request

	startRequest(): Promise<unknown> | null | undefined
	{
		if (this.#destroyed || this.isRequestRunning || this.state === ProcessState.canceling)
		{
			return this.ajaxPromise;
		}
		this.isRequestRunning = true;
		this.ajaxPromise = null;
		const generation = this.#requestGeneration;

		const actionData = new FormData();

		const appendData = (data: unknown, prefix?: string) => {
			if (Type.isPlainObject(data))
			{
				Object.keys(data).forEach((name) => {
					let id = name;
					if (prefix)
					{
						id = `${prefix}[${name}]`;
					}

					if (Type.isArray(data[name]) || Type.isPlainObject(data[name]))
					{
						appendData(data[name], id);
					}
					else
					{
						const value = data[name];
						actionData.append(id, value instanceof Blob ? value : String(value));
					}
				});
			}
			else if (Type.isArray(data))
			{
				data.forEach((element) => actionData.append(`${prefix}[]`, element instanceof Blob ? element : String(element)));
			}
		};

		appendData(this.params);
		if (this.queue[this.currentStep]?.params)
		{
			appendData(this.queue[this.currentStep].params);
		}

		const initialOptions = this.#excludeSentOptionFiles(this.getDialog().getOptionFieldValues());
		if (Object.keys(initialOptions).length > 0)
		{
			appendData(initialOptions);
			this.initialOptionValues = initialOptions;
			this.storeOptionFieldValues(initialOptions);
		}
		else
		{
			Object.keys(this.initialOptionValues).forEach((name) => {
				// don't repeat file uploading
				if (this.initialOptionValues[name] instanceof File)
				{
					delete this.initialOptionValues[name];
				}
			});
			appendData(this.initialOptionValues);
		}

		this.setState(ProcessState.running);

		if (this.hasActionHandler(ProcessCallback.RequestStart))
		{
			this.callActionHandler(ProcessCallback.RequestStart, [actionData]);
		}
		else if (this.hasHandler(ProcessCallback.RequestStart))
		{
			this.callHandler(ProcessCallback.RequestStart, [actionData]);
		}

		EventEmitter.emit(ProcessEvent.BeforeRequest, new BaseEvent({ data: { process: this, actionData } }));

		const params: {
			data: typeof actionData;
			method: 'GET' | 'POST';
			onrequeststart: (xhr: XMLHttpRequest) => void;
			mode?: 'class' | 'ajax';
			signedParameters?: unknown;
		} = {
			data: actionData,
			method: this.method,
			onrequeststart: this.#onRequestStart.bind(this, generation),
		};
		if (this.endpointType === EndpointType.Controller)
		{
			this.ajaxPromise = ajax
				.runAction(`${this.controller}.${this.getAction()}`, params)
				.then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
		}
		else if (this.endpointType === EndpointType.Component)
		{
			params.mode = this.componentMode;
			if ('signedParameters' in params.data)
			{
				params.signedParameters = params.data.signedParameters;
				delete params.data.signedParameters;
			}
			this.ajaxPromise = ajax
				.runComponentAction(this.component, this.getAction(), params)
				.then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
		}

		return this.ajaxPromise;
	}

	#excludeSentOptionFiles(options: FieldValues): FieldValues
	{
		const result: FieldValues = {};
		Object.keys(options).forEach((name) => {
			const value = options[name];
			if (value instanceof File)
			{
				// upload a file only once per run
				if (this.#sentOptionFiles.has(value))
				{
					return;
				}
				this.#sentOptionFiles.add(value);
			}
			result[name] = value;
		});

		return result;
	}

	stopRequest(): Promise<unknown> | null | undefined
	{
		if (this.#destroyed || this.state === ProcessState.canceling)
		{
			return this.ajaxPromise;
		}

		this.setState(ProcessState.canceling);

		this.#closeConnection();
		const generation = this.#requestGeneration;

		const actionData = Runtime.clone(this.params);

		actionData.cancelingAction = this.getAction();

		this.getDialog().setSummary(this.getMessage('RequestCanceling'));

		let proceedAction = true;
		if (this.hasActionHandler(ProcessCallback.RequestStop))
		{
			proceedAction = false;
			this.callActionHandler(ProcessCallback.RequestStop, [actionData]);
		}
		else if (this.hasHandler(ProcessCallback.RequestStop))
		{
			proceedAction = false;
			this.callHandler(ProcessCallback.RequestStop, [actionData]);
		}

		EventEmitter.emit(ProcessEvent.BeforeRequest, new BaseEvent({ data: { process: this, actionData } }));

		this.ajaxPromise = null;

		if (proceedAction)
		{
			const params: {
				data: typeof actionData;
				method: 'GET' | 'POST';
				onrequeststart: (xhr: XMLHttpRequest) => void;
				mode?: 'class' | 'ajax';
				signedParameters?: unknown;
			} = {
				data: actionData,
				method: this.method,
				onrequeststart: this.#onRequestStart.bind(this, generation),
			};
			if (this.endpointType === EndpointType.Controller)
			{
				this.setController(this.controllerDefault);
				this.ajaxPromise = ajax
					.runAction(`${this.controller}.cancel`, params)
					.then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
			}
			else if (this.endpointType === EndpointType.Component)
			{
				params.mode = this.componentMode;
				if ('signedParameters' in params.data)
				{
					params.signedParameters = params.data.signedParameters;
					delete params.data.signedParameters;
				}
				this.ajaxPromise = ajax
					.runComponentAction(this.component, 'cancel', params)
					.then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
			}
		}

		return this.ajaxPromise;
	}

	finalizeRequest(): Promise<unknown> | null | undefined
	{
		const generation = this.#requestGeneration;
		if (this.#destroyed || this.state === ProcessState.canceling)
		{
			return this.ajaxPromise;
		}

		const actionData = Runtime.clone(this.params);

		let proceedAction = true;
		if (this.hasActionHandler(ProcessCallback.RequestFinalize))
		{
			proceedAction = false;
			this.callActionHandler(ProcessCallback.RequestFinalize, [actionData]);
		}
		else if (this.hasHandler(ProcessCallback.RequestFinalize))
		{
			proceedAction = false;
			this.callHandler(ProcessCallback.RequestFinalize, [actionData]);
		}

		EventEmitter.emit(ProcessEvent.BeforeRequest, new BaseEvent({ data: { process: this, actionData } }));

		this.ajaxPromise = null;

		if (proceedAction)
		{
			const params: {
				data: typeof actionData;
				method: 'GET' | 'POST';
				onrequeststart: (xhr: XMLHttpRequest) => void;
				mode?: 'class' | 'ajax';
				signedParameters?: unknown;
			} = {
				data: actionData,
				method: this.method,
				onrequeststart: this.#onRequestStart.bind(this, generation),
			};
			if (this.endpointType === EndpointType.Controller)
			{
				this.setController(this.controllerDefault);
				this.ajaxPromise = ajax.runAction(`${this.controller}.finalize`, params);
			}
			else if (this.endpointType === EndpointType.Component)
			{
				params.mode = this.componentMode;
				if ('signedParameters' in params.data)
				{
					params.signedParameters = params.data.signedParameters;
					delete params.data.signedParameters;
				}
				this.ajaxPromise = ajax.runComponentAction(this.component, 'finalize', params);
			}
		}

		return this.ajaxPromise;
	}

	/**
	 * @private
	 */
	#refreshHash()
	{
		this.hash = this.id + Date.now();
		this.setParam('PROCESS_TOKEN', this.hash);

		return this;
	}

	/**
	 * @private
	 */
	#onRequestSuccess(generation: number, response: ControllerResponse)
	{
		if (this.#destroyed || generation !== this.#requestGeneration)
		{
			return;
		}

		this.isRequestRunning = false;
		this.xhr = null;
		this.ajaxPromise = null;

		if (!response)
		{
			this.getDialog().setError(this.getMessage('RequestError'));
			this.setState(ProcessState.error);

			return;
		}

		if (Type.isArrayFilled(response.errors))
		{
			const errors = response.errors.slice(-10);
			const errMessages: string[] = [];
			errors.forEach((err) => errMessages.push(err.message));

			this.getDialog().setErrors(errMessages, true);
			this.setState(ProcessState.error);

			return;
		}

		this.networkErrorCount = 0;

		const result = response.data;

		const status = Type.isStringFilled(result.STATUS) ? result.STATUS : '';
		let summary = '';
		if (Type.isStringFilled(result.SUMMARY))
		{
			summary = result.SUMMARY;
		}
		else if (Type.isStringFilled(result.SUMMARY_HTML))
		{
			summary = result.SUMMARY_HTML;
		}
		const processedItems = Type.isNumber(result.PROCESSED_ITEMS) ? result.PROCESSED_ITEMS : 0;
		const totalItems = Type.isNumber(result.TOTAL_ITEMS) ? result.TOTAL_ITEMS : 0;
		const finalize = Boolean(result.FINALIZE);

		if (this.hasActionHandler(ProcessCallback.StepCompleted))
		{
			this.callActionHandler(ProcessCallback.StepCompleted, [status, result]);
		}

		if (Type.isStringFilled(result.WARNING))
		{
			this.getDialog().setWarning(result.WARNING);
		}

		if (status === ProcessResultStatus.progress || status === ProcessResultStatus.completed)
		{
			if (totalItems > 0)
			{
				if (this.queue[this.currentStep]?.progressBarTitle)
				{
					this.getDialog().setProgressBar(totalItems, processedItems, this.queue[this.currentStep].progressBarTitle);
				}
				else
				{
					this.getDialog().setProgressBar(totalItems, processedItems);
				}
			}
			else
			{
				this.getDialog().hideProgressBar();
			}
		}

		if (status === ProcessResultStatus.progress)
		{
			this.#continueStep(result, summary);

			return;
		}

		if (this.state === ProcessState.canceling)
		{
			this.getDialog().setSummary(this.getMessage('RequestCanceled'));
			this.setState(ProcessState.completed);
		}
		else if (status === ProcessResultStatus.completed)
		{
			this.#completeStep(result, summary, finalize);
		}
		else
		{
			this.getDialog().setSummary('').setError(this.getMessage('RequestError'));
			this.setState(ProcessState.error);
		}
	}

	#continueStep(result: ProcessResult, summary: string)
	{
		if (summary !== '')
		{
			this.getDialog().setSummary(summary, true);
		}

		if (this.state === ProcessState.canceling)
		{
			this.setState(ProcessState.stopped);
		}
		else
		{
			if (this.endpointType === EndpointType.Controller)
			{
				const nextController = Type.isStringFilled(result.NEXT_CONTROLLER) ? result.NEXT_CONTROLLER : '';
				if (nextController !== '')
				{
					this.setController(nextController);
				}
				else if (Type.isStringFilled(this.queue[this.currentStep]?.controller))
				{
					this.setController(this.queue[this.currentStep].controller!);
				}
				else
				{
					this.setController(this.controllerDefault);
				}
			}

			const nextAction = Type.isStringFilled(result.NEXT_ACTION) ? result.NEXT_ACTION : '';
			if (nextAction !== '')
			{
				this.setAction(nextAction);
			}

			this.#schedule(this.startRequest.bind(this), 100);
		}
	}

	#completeStep(result: ProcessResult, summary: string, shouldFinalize: boolean)
	{
		let finalize = shouldFinalize;

		if (this.getQueueLength() > 0 && this.currentStep + 1 < this.getQueueLength())
		{
			// next
			this.currentStep++;

			if (this.endpointType === EndpointType.Controller)
			{
				if (Type.isStringFilled(this.queue[this.currentStep].controller))
				{
					this.setController(this.queue[this.currentStep].controller!);
				}
				else
				{
					this.setController(this.controllerDefault);
				}
			}

			if (!Type.isStringFilled(this.queue[this.currentStep].action))
			{
				throw new Error('BX.UI.StepProcessing: Could not find controller action at the queue position.');
			}

			if ('finalize' in this.queue[this.currentStep])
			{
				finalize = true;
				this.setAction(this.queue[this.currentStep].action);
			}
			else
			{
				this.setAction(this.queue[this.currentStep].action);

				this.getDialog().setSummary(this.queue[this.currentStep].title ?? '');

				this.#schedule(this.startRequest.bind(this), 100);

				return;
			}
		}

		if (summary === '')
		{
			this.getDialog().setSummary(this.getMessage('RequestCompleted'));
		}
		else
		{
			this.getDialog().setSummary(summary, true);
		}

		if (Type.isStringFilled(result.DOWNLOAD_LINK))
		{
			if (Type.isStringFilled(result.DOWNLOAD_LINK_NAME))
			{
				this.getDialog().setMessage('downloadButton', result.DOWNLOAD_LINK_NAME);
			}

			if (Type.isStringFilled(result.CLEAR_LINK_NAME))
			{
				this.getDialog().setMessage('clearButton', result.CLEAR_LINK_NAME);
			}
			this.getDialog().setDownloadButtons(
				result.DOWNLOAD_LINK,
				result.FILE_NAME,
				() => {
					this.getDialog().resetButtons({ stop: true, close: true });
					this.callAction('clear'); // .then
					this.#schedule(
						() => {
							this.getDialog().resetButtons({ close: true });
						},
						1000,
					);
				},
			);
		}

		this.setState(ProcessState.completed, result);

		if (finalize)
		{
			this.#schedule(this.finalizeRequest.bind(this), 100);
		}
	}

	/**
	 * @private
	 */
	#onRequestFailure(generation: number, response: ControllerResponse)
	{
		if (this.#destroyed || generation !== this.#requestGeneration)
		{
			return;
		}

		this.isRequestRunning = false;
		this.ajaxPromise = null;

		// check non auth
		if (
			Type.isPlainObject(response)
			&& 'data' in response
			&& Type.isPlainObject(response.data)
			&& 'ajaxRejectData' in response.data
			&& Type.isPlainObject(response.data.ajaxRejectData)
			&& 'reason' in response.data.ajaxRejectData
			&& response.data.ajaxRejectData.reason === 'status'
			&& 'data' in response.data.ajaxRejectData
			&& response.data.ajaxRejectData.data === 401
		)
		{
			this.getDialog().setError(this.getMessage('AuthError'));
		}
		// check errors
		else if (Type.isPlainObject(response) && 'errors' in response && Type.isArrayFilled(response.errors))
		{
			let abortingState = false;
			let networkError = false;
			response.errors.forEach((err) => {
				if (err.code === 'NETWORK_ERROR')
				{
					if (this.state === ProcessState.canceling)
					{
						abortingState = true;
					}
					else
					{
						networkError = true;
					}
				}
			});

			// ignoring error of manual aborting
			if (abortingState)
			{
				return;
			}

			if (networkError)
			{
				this.networkErrorCount++;
				// Let's give it more chance to complete
				if (this.networkErrorCount <= 2)
				{
					this.#schedule(this.startRequest.bind(this), 15000);

					return;
				}
			}

			const errors = response.errors.slice(-10);
			const errMessages: string[] = [];
			errors.forEach((err) => {
				if (err.code === 'NETWORK_ERROR')
				{
					errMessages.push(this.getMessage('RequestError'));
				}
				else
				{
					errMessages.push(err.message);
				}
			});

			this.getDialog().setErrors(errMessages, true);
		}
		else
		{
			this.getDialog().setError(this.getMessage('RequestError'));
		}

		this.xhr = null;
		this.currentStep = -1;

		this.setState(ProcessState.error);
	}

	// endregion

	// region Connection

	#schedule(callback: () => void, delay: number): void
	{
		const generation = this.#requestGeneration;
		const timer = setTimeout(() => {
			this.#pendingTimers.delete(timer);
			if (!this.#destroyed && generation === this.#requestGeneration)
			{
				callback();
			}
		}, delay);
		this.#pendingTimers.add(timer);
	}

	/**
	 * @private
	 */
	#closeConnection()
	{
		this.#requestGeneration++;
		this.#pendingTimers.forEach((timer) => clearTimeout(timer));
		this.#pendingTimers.clear();
		this.isRequestRunning = false;
		this.ajaxPromise = null;
		if (this.xhr instanceof XMLHttpRequest)
		{
			try
			{
				this.xhr.abort();
				this.xhr = null;
			}
			catch
			{
				// Aborting a completed connection must not interrupt cleanup.
			}
		}
	}

	/**
	 * @private
	 */
	#onRequestStart(generation: number, xhr: XMLHttpRequest)
	{
		if (this.#destroyed || generation !== this.#requestGeneration)
		{
			xhr.abort();

			return;
		}
		this.xhr = xhr;
	}

	// endregion

	// region Set & Get

	setId(id: string)
	{
		this.id = id;

		return this;
	}

	getId(): string
	{
		return this.id;
	}

	// region Queue actions

	setQueue(queue: Array<QueueAction> = [])
	{
		queue.forEach((action: QueueAction) => this.addQueueAction(action));

		return this;
	}

	addQueueAction(action: QueueAction)
	{
		this.queue.push(action);

		return this;
	}

	getQueueLength(): number
	{
		return this.queue.length;
	}

	// endregion

	// region Process options

	setOption<K extends keyof ProcessOptions>(name: K, value: ProcessOptions[K])
	{
		this.options[name] = value;

		return this;
	}

	getOption<K extends keyof ProcessOptions>(name: K): ProcessOptions[K] | null;
	getOption<K extends keyof ProcessOptions, D>(name: K, defaultValue: D): ProcessOptions[K] | D;
	getOption<K extends keyof ProcessOptions, D = null>(
		name: K,
		defaultValue: D | null = null,
	): ProcessOptions[K] | D | null
	{
		return Object.prototype.hasOwnProperty.call(this.options, name) ? this.options[name] : defaultValue;
	}

	// endregion

	// region Initial fields

	setOptionsFields(optionsFields: OptionsFields = {})
	{
		Object.entries(optionsFields).forEach(([id, field]) => this.addOptionsField(id, field));

		return this;
	}

	addOptionsField(id: string, field: OptionsField)
	{
		this.optionsFields[id] = field;

		return this;
	}

	storeOptionFieldValues(values: FieldValues)
	{
		if ('sessionStorage' in window)
		{
			const valuesToStore: FieldValues = {};
			Object.keys(this.optionsFields).forEach((name: string) => {
				const field: OptionsField = this.optionsFields[name];
				switch (field.type)
				{
					case 'checkbox':
					case 'select':
					case 'radio':
						if (field.name in values)
						{
							valuesToStore[field.name] = values[field.name];
						}
						break;
					default:
						break;
				}
			});
			window.sessionStorage.setItem(`bx.${this.getId()}`, JSON.stringify(valuesToStore));
		}

		return this;
	}

	restoreOptionFieldValues()
	{
		let values: FieldValues = {};
		if ('sessionStorage' in window)
		{
			values = JSON.parse(window.sessionStorage.getItem(`bx.${this.getId()}`) ?? 'null');
			if (!Type.isPlainObject(values))
			{
				values = {};
			}
		}

		return values;
	}

	// endregion

	// region Request parameters

	setParams(params: RequestParams = {})
	{
		this.params = {};
		Object.keys(params).forEach((name) => this.setParam(name, params[name]));

		return this;
	}

	getParams(): RequestParams
	{
		return this.params;
	}

	setParam(key: string, value: unknown)
	{
		this.params[key] = value;

		return this;
	}

	getParam(key: string): unknown
	{
		return this.params[key] || null;
	}

	// endregion

	// region Process state

	setState(state: ProcessState, result: ProcessResult = {})
	{
		if (this.state === state)
		{
			return this;
		}

		this.state = state;
		this.#updateDialogState();

		if (this.hasActionHandler(ProcessCallback.StateChanged))
		{
			this.callActionHandler(ProcessCallback.StateChanged, [state, result]);
		}
		else if (this.hasHandler(ProcessCallback.StateChanged))
		{
			this.callHandler(ProcessCallback.StateChanged, [state, result]);
		}

		EventEmitter.emit(ProcessEvent.StateChanged, new BaseEvent({ data: { state, result } }));

		return this;
	}

	#updateDialogState(): void
	{
		switch (this.state)
		{
			case ProcessState.intermediate:
			case ProcessState.stopped: {
				this.getDialog().lockButton('start', false).lockButton('stop', true).showButton('close', true);

				break;
			}

			case ProcessState.running: {
				this.getDialog().lockButton('start', true, true).lockButton('stop', false).showButton('close', false);

				break;
			}

			case ProcessState.canceling: {
				this.getDialog()
					.lockButton('start', true)
					.lockButton('stop', true, true)
					.showButton('close', false)
					.hideProgressBar();

				break;
			}

			case ProcessState.error: {
				this.getDialog().lockButton('start', true).lockButton('stop', true).showButton('close', true);

				break;
			}

			case ProcessState.completed: {
				this.getDialog().lockButton('start', true).lockButton('stop', true).showButton('close', true)
					.hideProgressBar();

				break;
			}
		// No default
		}
	}

	getState(): ProcessState
	{
		return this.state;
	}

	// endregion

	// region Controller

	setController(controller: string)
	{
		this.controller = controller;

		return this;
	}

	getController(): string
	{
		return this.controller;
	}

	setComponent(component: string, componentMode: 'class' | 'ajax' = 'class')
	{
		this.component = component;
		this.componentMode = componentMode;

		return this;
	}

	getComponent(): string
	{
		return this.component;
	}

	setAction(action: string)
	{
		this.action = action;

		return this;
	}

	getAction(): string
	{
		return this.action;
	}

	callAction(action: string): Promise<unknown> | null | undefined
	{
		this.setAction(action).#refreshHash();

		return this.startRequest();
	}

	// endregion

	// region Event handlers

	setHandlers(handlers: ProcessHandlers = {})
	{
		Object.entries(handlers).forEach(([type, handler]) => this.setHandler(type as keyof ProcessHandlers, handler));

		return this;
	}

	setHandler<K extends keyof ProcessHandlers>(type: K, handler: ProcessHandlers[K])
	{
		if (Type.isFunction(handler))
		{
			this.handlers[type] = handler;
		}

		return this;
	}

	hasHandler(type: keyof ProcessEventHandlers): boolean
	{
		return Type.isFunction(this.handlers[type]);
	}

	callHandler<K extends keyof ProcessHandlerArguments>(type: K, args: ProcessHandlerArguments[K])
	{
		const handler = this.handlers[type];
		if (Type.isFunction(handler))
		{
			const callback = handler as (this: Process, ...values: ProcessHandlerArguments[K]) => void;
			callback.apply(this, args);
		}
	}

	hasActionHandler(type: keyof ProcessEventHandlers): boolean
	{
		return Type.isFunction(this.queue[this.currentStep]?.handlers?.[type]);
	}

	callActionHandler<K extends keyof ProcessHandlerArguments>(type: K, args: ProcessHandlerArguments[K])
	{
		const handler = this.queue[this.currentStep]?.handlers?.[type];
		if (Type.isFunction(handler))
		{
			const callback = handler as (this: Process, ...values: ProcessHandlerArguments[K]) => void;
			callback.apply(this, args);
		}
	}

	// endregion

	// region lang messages
	setMessages(messages: Record<string, string | null | undefined> = {})
	{
		Object.keys(messages).forEach((id) => this.setMessage(id, messages[id]));

		return this;
	}

	setMessage(id: string, text: string | null | undefined)
	{
		this.messages.set(id, text ?? '');

		return this;
	}

	getMessage(id: string, placeholders: Record<string, string> | null = null): string
	{
		let phrase = this.messages.get(id) ?? '';
		if (Type.isStringFilled(phrase) && Type.isPlainObject(placeholders))
		{
			Object.keys(placeholders).forEach((placeholder: string) => {
				phrase = phrase.replace(`#${placeholder}#`, placeholders[placeholder]);
			});
		}

		return phrase;
	}

	// endregion
	// endregion

	// region Dialog

	getDialog(): Dialog
	{
		if (!this.dialog)
		{
			this.dialog = new Dialog({
				id: this.id,
				optionsFields: this.getOption('optionsFields', {}),
				minWidth: Number.parseInt(String(this.getOption('dialogMinWidth', 500)), 10),
				maxWidth: Number.parseInt(String(this.getOption('dialogMaxWidth', 1000)), 10),
				optionsFieldsValue: this.restoreOptionFieldValues(),
				messages: {
					title: this.getMessage('DialogTitle'),
					summary: this.getMessage('DialogSummary'),
					startButton: this.getMessage('DialogStartButton'),
					stopButton: this.getMessage('DialogStopButton'),
					closeButton: this.getMessage('DialogCloseButton'),
					downloadButton: this.getMessage('DialogExportDownloadButton'),
					clearButton: this.getMessage('DialogExportClearButton'),
				},
				showButtons: this.getOption('showButtons') ?? undefined,
				handlers: {
					start: this.start.bind(this),
					stop: this.stop.bind(this),
					dialogShown: Type.isFunction(this.handlers.dialogShown) ? this.handlers.dialogShown : null,
					dialogClosed: Type.isFunction(this.handlers.dialogClosed) ? this.handlers.dialogClosed : null,
				},
				popupOptions: this.options.popupOptions,
			});
		}

		return this.dialog;
	}

	showDialog()
	{
		const dialog = this.getDialog().setSetting('optionsFieldsValue', this.restoreOptionFieldValues());
		const isProcessing = this.state === ProcessState.running || this.state === ProcessState.canceling;
		if (!isProcessing)
		{
			dialog.resetButtons(this.getOption('showButtons'));
		}
		dialog.show();

		if (isProcessing)
		{
			this.#updateDialogState();
		}
		else
		{
			this.setState(ProcessState.intermediate);
		}

		return this;
	}

	closeDialog()
	{
		if (this.isRequestRunning)
		{
			this.stop();
		}
		this.getDialog().close();

		return this;
	}

	// endregion
}
