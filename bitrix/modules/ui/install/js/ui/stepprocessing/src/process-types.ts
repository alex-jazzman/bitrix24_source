import { type PopupOptions } from 'main.popup';
import { type Process } from './process';
import { type Dialog } from './dialog';

export type FieldValue = string | string[] | boolean | File | FileList | null | undefined;
export type FieldValues = Record<string, FieldValue>;
export type RequestParams = Record<string, unknown>;

export type OptionsField = {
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

export type OptionsFields = OptionsField[] | Record<string, OptionsField>;
export type ShowButtons = { start?: boolean; stop?: boolean; close?: boolean };

export type ProcessHandlerArguments = {
	StateChanged: [state: ProcessState, result: ProcessResult];
	RequestStart: [data: FormData];
	RequestStop: [data: RequestParams];
	RequestFinalize: [data: RequestParams];
	StepCompleted: [status: string, result: ProcessResult];
};

export type ProcessEventHandlers = {
	[K in keyof ProcessHandlerArguments]?: (this: Process, ...args: ProcessHandlerArguments[K]) => void;
};

export type ProcessHandlers = ProcessEventHandlers & {
	dialogShown?: (this: Dialog) => void;
	dialogClosed?: (this: Dialog) => void;
};

export type QueueAction = {
	action: string;
	title?: string;
	progressBarTitle?: string;
	method?: 'GET' | 'POST';
	controller?: string;
	params?: RequestParams;
	finalize?: boolean;
	handlers?: ProcessHandlers;
};

export type ProcessOptions = {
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
	popupOptions?: PopupOptions;
};

export const ProcessResultStatus = {
	progress: 'PROGRESS',
	completed: 'COMPLETED',
} as const;

export type ProcessResultStatus = (typeof ProcessResultStatus)[keyof typeof ProcessResultStatus];

export type ProcessResult = {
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

export const ProcessState = {
	intermediate: 'INTERMEDIATE',
	running: 'RUNNING',
	completed: 'COMPLETED',
	stopped: 'STOPPED',
	error: 'ERROR',
	canceling: 'CANCELING',
};

export type ProcessState = (typeof ProcessState)[keyof typeof ProcessState];

export type ControllerResponse = {
	data: ProcessResult;
	errors?: Array<{ code?: string | number; message: string }>;
	status?: 'success' | 'error' | 'denied';
};
