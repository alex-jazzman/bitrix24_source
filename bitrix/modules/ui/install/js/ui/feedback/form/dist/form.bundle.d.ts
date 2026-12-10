/* eslint-disable */
type FeedbackFormOptions = {
	id: string | number;
	form?: FeedbackForm[];
	forms?: FeedbackForm[];
	presets?: Record<string, unknown>;
	preserveBusiness?: boolean;
	title?: string;
	showTitle?: boolean;
	defaultForm?: FeedbackForm;
	portalUri?: string;
	button?: string | HTMLElement;
	node?: string | HTMLElement;
};

type FeedbackForm = {
	zones: string[];
	id: number;
	lang: string;
	sec: string;
	presets?: Record<string, unknown>;
};

type FormOptions = Partial<Omit<FeedbackFormOptions, 'form'>> & {
	map?: FeedbackFormOptions;
	portal?: string;
	form?: Partial<FeedbackForm>;
};

type SidePanelEvent = {
	getSlider(): SidePanelSlider | null;
};

type SidePanelSlider = {
	layout: {
		content: HTMLElement;
	};
	showLoader(): void;
	closeLoader(): void;
	isDestroyed?(): boolean;
};

declare namespace BX.UI.Feedback {
	class Form {
		static getList(): Form[];
		static getById(id: string | number): Form | null;
		static open(formOptions: FeedbackFormOptions): void;
		map: FeedbackFormOptions | undefined;
		id: string | number | undefined;
		portal: string | undefined;
		presets: Record<string, unknown> | undefined;
		form: Partial<FeedbackForm> | undefined;
		title: string | null | undefined;
		showTitle: boolean;
		button: HTMLElement | null | undefined;
		node: HTMLElement | null | undefined;
		formNode: HTMLElement | undefined;
		cached: boolean;
		/**
		 * @deprecated use static method open
		 * @param options
		 */
		constructor(options: FormOptions);
		init(options: FormOptions): void;
		openPanel(): void;
		checkSidePanelClosed(): void;
		checkSidePanelLoad(event: SidePanelEvent): void;
		onSidePanelLoad(event: SidePanelEvent): void;
		checkLoader(slider: SidePanelSlider): void;
		loadForm(callback?: (() => void) | null): void;
	}
}
