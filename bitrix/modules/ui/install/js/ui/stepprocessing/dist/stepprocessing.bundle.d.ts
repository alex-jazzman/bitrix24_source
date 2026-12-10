/* eslint-disable */
declare global {
	namespace BX.UI.StepProcessing {
		type ProcessOptions = {
			id?: string;
			controller?: string;
			component?: string;
			componentMode?: 'class' | 'ajax';
			method?: 'GET' | 'POST';
			params?: RequestParams;
			messages?: Record<string, string>;
			optionsFields?: OptionsFields;
			handlers?: ProcessHandlers;
			showButtons?: ShowButtons;
			queue?: QueueAction[];
			dialogMinWidth?: number;
			dialogMaxWidth?: number;
			popupOptions?: BX.Main.PopupOptions;
		};

		type RequestParams = Record<string, unknown>;

		type OptionsField = {
			id?: string;
			name: string;
			type: 'checkbox' | 'select' | 'radio' | 'text' | 'file';
			title: string;
			value?: FieldValue;
			obligatory?: boolean;
			multiple?: boolean | 'Y' | 'N';
			emptyMessage?: string;
			textSize?: number;
			textLine?: number;
			list?: Record<string, string>;
			size?: number;
		};

		type FieldValue = string | string[] | boolean | File | FileList | null | undefined;

		type ProcessHandlers = ProcessEventHandlers & {
			dialogShown?: (this: Dialog) => void;
			dialogClosed?: (this: Dialog) => void;
		};

		type ProcessState = (typeof ProcessState)[keyof typeof ProcessState];

		type ProcessResult = {
			[key: string]: unknown;
			STATUS?: ProcessResultStatus;
			SUMMARY?: string;
			SUMMARY_HTML?: string;
			PROCESSED_ITEMS?: number;
			TOTAL_ITEMS?: number;
			WARNING?: string;
			FINALIZE?: boolean;
			NEXT_CONTROLLER?: string;
			NEXT_ACTION?: string;
			DOWNLOAD_LINK?: string;
			FILE_NAME?: string;
			DOWNLOAD_LINK_NAME?: string;
			CLEAR_LINK_NAME?: string;
		};

		type ProcessResultStatus = (typeof ProcessResultStatus)[keyof typeof ProcessResultStatus];

		type QueueAction = {
			action: string;
			title?: string;
			progressBarTitle?: string;
			method?: 'GET' | 'POST';
			controller?: string;
			params?: RequestParams;
			finalize?: boolean;
			handlers?: ProcessHandlers;
		};

		type DialogOptions = {
			id?: string;
			messages?: Record<string, string>;
			optionsFields?: OptionsFields;
			optionsFieldsValue?: FieldValues;
			showButtons?: ShowButtons;
			handlers?: Record<string, DialogHandler | null | undefined>;
			minWidth?: number;
			maxWidth?: number;
			popupOptions?: BX.Main.PopupOptions;
		};

		type FieldValues = Record<string, FieldValue>;

		/**
		 * @namespace {BX.UI.StepProcessing}
		 */
		type DialogHandler = (this: Dialog) => void;

		const ProcessState: {
			intermediate: string;
			running: string;
			completed: string;
			stopped: string;
			error: string;
			canceling: string;
		};

		const ProcessResultStatus: {
			readonly progress: 'PROGRESS';
			readonly completed: 'COMPLETED';
		};

		/**
		 * Long running process.
		 *
		 * @namespace {BX.UI.StepProcessing}
		 * @event BX.UI.StepProcessing.StateChanged
		 * @event BX.UI.StepProcessing.BeforeRequest
		 */
		class Process {
			options: ProcessOptions;
			id: string;
			endpointType: (typeof EndpointType)[keyof typeof EndpointType];
			controller: string;
			controllerDefault: string;
			component: string;
			componentMode: 'class' | 'ajax';
			hash: string;
			action: string;
			method: 'POST' | 'GET';
			params: RequestParams;
			/**
			 * @private
			 */
			xhr: XMLHttpRequest | null | undefined;
			ajaxPromise: Promise<unknown> | null | undefined;
			isRequestRunning: boolean;
			networkErrorCount: number;
			queue: Array<QueueAction>;
			currentStep: number;
			state: ProcessState;
			dialog: Dialog | null;
			initialOptionValues: FieldValues;
			optionsFields: {
				[id: string]: OptionsField;
			};
			handlers: ProcessHandlers;
			messages: Map<string, string>;
			constructor(options: ProcessOptions);
			destroy(): void;
			start(startStep?: number): this | undefined;
			stop(): this;
			startRequest(): Promise<unknown> | null | undefined;
			stopRequest(): Promise<unknown> | null | undefined;
			finalizeRequest(): Promise<unknown> | null | undefined;
			setId(id: string): this;
			getId(): string;
			setQueue(queue?: Array<QueueAction>): this;
			addQueueAction(action: QueueAction): this;
			getQueueLength(): number;
			setOption<K extends keyof ProcessOptions>(name: K, value: ProcessOptions[K]): this;
			getOption<K extends keyof ProcessOptions>(name: K): ProcessOptions[K] | null;
			getOption<K extends keyof ProcessOptions, D>(name: K, defaultValue: D): ProcessOptions[K] | D;
			setOptionsFields(optionsFields?: OptionsFields): this;
			addOptionsField(id: string, field: OptionsField): this;
			storeOptionFieldValues(values: FieldValues): this;
			restoreOptionFieldValues(): FieldValues;
			setParams(params?: RequestParams): this;
			getParams(): RequestParams;
			setParam(key: string, value: unknown): this;
			getParam(key: string): unknown;
			setState(state: ProcessState, result?: ProcessResult): this;
			getState(): ProcessState;
			setController(controller: string): this;
			getController(): string;
			setComponent(component: string, componentMode?: 'class' | 'ajax'): this;
			getComponent(): string;
			setAction(action: string): this;
			getAction(): string;
			callAction(action: string): Promise<unknown> | null | undefined;
			setHandlers(handlers?: ProcessHandlers): this;
			setHandler<K extends keyof ProcessHandlers>(type: K, handler: ProcessHandlers[K]): this;
			hasHandler(type: keyof ProcessEventHandlers): boolean;
			callHandler<K extends keyof ProcessHandlerArguments>(type: K, args: ProcessHandlerArguments[K]): void;
			hasActionHandler(type: keyof ProcessEventHandlers): boolean;
			callActionHandler<K extends keyof ProcessHandlerArguments>(type: K, args: ProcessHandlerArguments[K]): void;
			setMessages(messages?: Record<string, string | null | undefined>): this;
			setMessage(id: string, text: string | null | undefined): this;
			getMessage(id: string, placeholders?: Record<string, string> | null): string;
			getDialog(): Dialog;
			showDialog(): this;
			closeDialog(): this;
		}

		/**
		 * UI of process dialog
		 *
		 * @namespace {BX.UI.StepProcessing}
		 * @event BX.UI.StepProcessing.Dialog.Shown
		 * @event BX.UI.StepProcessing.Dialog.Closed
		 * @event BX.UI.StepProcessing.Dialog.Start
		 * @event BX.UI.StepProcessing.Dialog.Stop
		 */
		class Dialog {
			id: string;
			popupWindow: BX.Main.Popup | null;
			isShown: boolean;
			error: BX.UI.Alert;
			warning: BX.UI.Alert;
			progressBar: BX.UI.ProgressBar;
			buttons: Record<string, BX.UI.Button>;
			fields: {
				[name: string]: BaseField;
			};
			optionsFieldsBlock: HTMLElement;
			summaryBlock: HTMLElement | null;
			errorBlock: HTMLElement;
			warningBlock: HTMLElement;
			progressBarBlock: HTMLElement;
			/**
			 * @private
			 */
			isAdminPanel: boolean;
			constructor(settings?: DialogOptions);
			destroy(): void;
			getId(): string;
			getSetting<K extends keyof DialogOptions>(name: K): DialogOptions[K] | null;
			getSetting<K extends keyof DialogOptions, D>(name: K, defaultValue: D): DialogOptions[K] | D;
			setSetting<K extends keyof DialogOptions>(name: K, value: DialogOptions[K]): this;
			getMessage(name: string): string;
			setMessage(name: string, text: string): this;
			setHandler(type: string, handler: DialogHandler): this;
			callHandler(type: string, args?: []): void;
			start(): void;
			stop(): void;
			show(): this | undefined;
			close(): this | undefined;
			onDialogClose(): void;
			handleStartButtonClick(): void;
			handleStopButtonClick(): void;
			handleCloseButtonClick(): void;
			/**
			 * @param {String} downloadLink
			 * @param {String} fileName
			 * @param {function} purgeHandler
			 * @return self
			 */
			setDownloadButtons(downloadLink: string, fileName?: string, purgeHandler?: () => void): this;
			resetButtons(showButtons?: ShowButtons | null): this;
			getButton(bid: string): BX.UI.Button | null | undefined;
			lockButton(bid: string, lock: boolean, wait?: boolean): this;
			showButton(bid: string, show: boolean): this;
			setSummary(content: string | undefined, isHtml?: boolean): this;
			setErrors(errors: Array<string>, isHtml?: boolean): this;
			setError(content: string, isHtml?: boolean): this;
			clearErrors(): this;
			setWarning(err: string, isHtml?: boolean): this;
			clearWarnings(): this;
			setProgressBar(totalItems: number, processedItems: number, textBefore?: string): this;
			hideProgressBar(): this;
			getOptionField(name: string): BaseField | null | undefined;
			getOptionFieldValues(): FieldValues;
			checkOptionFields(): boolean;
			lockOptionFields(flag?: boolean): this;
		}

		/**
		 * @namespace {BX.UI.StepProcessing}
		 */
		class ProcessManager {
			static instances: Map<string, Process>;
			static create(props: ProcessOptions): Process;
			static get(id: string): Process | null | undefined;
			static has(id: string): boolean;
			static delete(id: string): void;
		}

		/**
		 * @namespace {BX.UI.StepProcessing}
		 */
		const ProcessEvent: {
			StateChanged: string;
			BeforeRequest: string;
		};

		/**
		 * @namespace {BX.UI.StepProcessing}
		 */
		const ProcessCallback: {
			readonly StateChanged: 'StateChanged';
			readonly RequestStart: 'RequestStart';
			readonly RequestStop: 'RequestStop';
			readonly RequestFinalize: 'RequestFinalize';
			readonly StepCompleted: 'StepCompleted';
		};

		const DialogEvent: {
			Shown: string;
			Closed: string;
			Start: string;
			Stop: string;
		};
	}
}

type OptionsFields = BX.UI.StepProcessing.OptionsField[] | Record<string, BX.UI.StepProcessing.OptionsField>;

type ProcessEventHandlers = {
	[K in keyof ProcessHandlerArguments]?: (this: BX.UI.StepProcessing.Process, ...args: ProcessHandlerArguments[K]) => void;
};

type ProcessHandlerArguments = {
	StateChanged: [state: BX.UI.StepProcessing.ProcessState, result: BX.UI.StepProcessing.ProcessResult];
	RequestStart: [data: FormData];
	RequestStop: [data: BX.UI.StepProcessing.RequestParams];
	RequestFinalize: [data: BX.UI.StepProcessing.RequestParams];
	StepCompleted: [status: string, result: BX.UI.StepProcessing.ProcessResult];
};

type ShowButtons = {
	start?: boolean;
	stop?: boolean;
	close?: boolean;
};

declare const EndpointType: {
	readonly Controller: 'controller';
	readonly Component: 'component';
};

declare class BaseField {
	id: string;
	type: 'checkbox' | 'select' | 'radio' | 'text' | 'file';
	name: string;
	title: string;
	obligatory: boolean;
	emptyMessage: string;
	className: string;
	disabled: boolean;
	value: BX.UI.StepProcessing.FieldValue;
	container: HTMLElement;
	field: HTMLElement;
	constructor(options: BX.UI.StepProcessing.OptionsField);
	setValue(value: BX.UI.StepProcessing.FieldValue | undefined): void;
	getValue(): BX.UI.StepProcessing.FieldValue;
	render(): HTMLElement;
	lock(flag?: boolean): void;
	isFilled(): boolean;
	getInput(): HTMLElement | NodeListOf<HTMLInputElement> | null;
	getContainer(): HTMLElement;
	showWarning(message?: string): this;
	hideWarning(): this;
}

export {};
