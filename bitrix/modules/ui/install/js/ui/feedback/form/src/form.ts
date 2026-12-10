import { Event, ajax, Dom, Type, type AjaxResponse } from 'main.core';

export type FeedbackFormOptions = {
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
	zones: string[]; id: number; lang: string; sec: string; presets?: Record<string, unknown>;
};

type FormOptions = Partial<Omit<FeedbackFormOptions, 'form'>> & {
	map?: FeedbackFormOptions;
	portal?: string;
	form?: Partial<FeedbackForm>;
};

type LoadDataResponse = AjaxResponse<{
	params?: {
		id: string;
		title: string | null;
		form: Partial<FeedbackForm>;
		presets: Record<string, unknown>;
		portal: string;
	};
}>;

type SidePanelSlider = {
	layout: { content: HTMLElement };
	showLoader(): void;
	closeLoader(): void;
	isDestroyed?(): boolean;
};

type SidePanelEvent = {
	getSlider(): SidePanelSlider | null;
};

type FormLoader = ((options: Record<string, unknown>) => void) & { forms?: Array<Record<string, unknown>> };

type FormLoaderWindow = Window & { Bitrix24FormObject?: string; Bitrix24FormLoader?: { init(): void } };

type B24FormInitEvent = CustomEvent<{ object?: { node?: Node; design?: { setFont(font: string): void } } }>;

export class Form
{
	static #list: Form[] = [];
	static #loadedList: Map<string, Form> = new Map();
	static #opened = false;
	static #loaderScript: Promise<boolean> | null = null;
	static #pendingFormQueues: Set<string> = new Set();

	static getList(): Form[]
	{
		return Form.#list;
	}

	static getById(id: string | number): Form | null
	{
		return Form.#list.find((form) => {
			return String(form.id) === String(id);
		}) || null;
	}

	static open(formOptions: FeedbackFormOptions): void
	{
		if (Form.#opened)
		{
			return;
		}

		const formId = String(formOptions.id);
		const loadedForm = Form.#loadedList.get(formId);

		if (loadedForm)
		{
			loadedForm.openPanel();

			return;
		}

		const form = new Form({ map: formOptions });

		Form.#loadedList.set(formId, form);

		form.openPanel();
	}

	declare map: FeedbackFormOptions | undefined;
	declare id: string | number | undefined;
	declare portal: string | undefined;
	declare presets: Record<string, unknown> | undefined;
	declare form: Partial<FeedbackForm> | undefined;
	declare title: string | null | undefined;
	declare showTitle: boolean;
	declare button: HTMLElement | null | undefined;
	declare node: HTMLElement | null | undefined;
	declare formNode: HTMLElement | undefined;

	declare cached: boolean;
	#loadDataEvent: SidePanelEvent | null = null;

	/**
	 * @deprecated use static method open
	 * @param options
	 */
	constructor(options: FormOptions)
	{
		this.init(options);
		Form.#list.push(this);
	}

	init(options: FormOptions): void
	{
		const showTitle = options.map?.showTitle ?? options.showTitle;
		this.showTitle = Type.isBoolean(showTitle) ? showTitle : true;

		this.cached = false;
		if (options.map !== undefined)
		{
			this.map = options.map;

			return;
		}

		this.id = options.id;
		this.portal = options.portal;
		this.presets = options.presets || {};
		this.form = options.form || {};
		this.title = options.title || '';

		if (options.button)
		{
			this.button = BX(options.button);
			if (this.button)
			{
				Event.bind(this.button, 'click', this.openPanel.bind(this));
			}
		}
		else if (options.node)
		{
			this.node = BX(options.node);
			this.#loadInline();
		}
	}

	#loadInline(): void
	{
		if (!this.node)
		{
			return;
		}

		// todo: loader

		Dom.append(this.#getContainerNode(true), this.node);
		this.loadForm();
	}

	openPanel(): void
	{
		Form.#opened = true;

		BX.SidePanel.Instance.open(`ui:feedback-form-${this.id}`, {
			cacheable: false,
			contentCallback: () => {
				return Promise.resolve();
			},
			animationDuration: 200,
			events: {
				onLoad: this.checkSidePanelLoad.bind(this),
				onBeforeCloseComplete: this.checkSidePanelClosed.bind(this),
			},
			width: 600,
		});
	}

	checkSidePanelClosed(): void
	{
		Form.#opened = false;
	}

	checkSidePanelLoad(event: SidePanelEvent): void
	{
		if (this.map && this.cached === false)
		{
			const isLoading = this.#loadDataEvent !== null;
			this.#loadDataEvent = event;
			if (isLoading)
			{
				return;
			}

			ajax.runAction('ui.feedback.loadData', {
				json: {
					title: this.map.title || null,
					id: this.map.id || null,
					presets: this.map.presets || null,
					preserveBusiness: this.map.preserveBusiness === true,
					portalUri: this.map.portalUri || null,
					forms: this.map.forms || null,
					defaultForm: this.map.defaultForm || null,
				},
			}).then((response: LoadDataResponse) => {
				const loadEvent = this.#loadDataEvent as SidePanelEvent;
				this.#loadDataEvent = null;
				const params = response.data.params;
				if (!params)
				{
					console.error(response);

					return;
				}

				this.id = params.id;
				this.title = params.title;
				this.form = params.form;
				this.presets = params.presets;
				this.portal = params.portal;
				this.cached = true;

				this.onSidePanelLoad(loadEvent);
			}).catch((response: unknown) => {
				this.#loadDataEvent = null;
				console.error(response);
			});

			return;
		}

		this.onSidePanelLoad(event);
	}

	onSidePanelLoad(event: SidePanelEvent): void
	{
		const slider = event.getSlider();

		if (!slider || slider.isDestroyed?.())
		{
			return;
		}

		this.#appendFormToSlider(slider);

		setTimeout(() => {
			slider.showLoader();
		}, 0);

		this.loadForm(this.checkLoader.bind(this, slider));
	}

	#appendFormToSlider(slider: SidePanelSlider): void
	{
		if (!slider)
		{
			return;
		}

		Dom.append(this.#getContainerNode(), slider.layout.content);
	}

	#getContainerNode(inline: boolean = false): HTMLElement
	{
		this.formNode = Dom.create('div');
		const titleNode = Dom.create('div', {
			style: {
				marginBottom: '25px',
				font: '26px/26px var(--ui-font-family-primary, var(--ui-font-family-helvetica))',
				color: 'var(--ui-color-text-primary)',
			},
			text: this.title ?? undefined,
		});

		const style = inline ? undefined : {
			padding: '20px',
			overflowY: 'auto',
		};

		return Dom.create('div', {
			style,
			children: this.showTitle ? [titleNode, this.formNode] : [this.formNode],
		});
	}

	checkLoader(slider: SidePanelSlider): void
	{
		setTimeout(() => {
			slider.closeLoader();
		}, 100);
	}

	loadForm(callback: (() => void) | null = null): void
	{
		const form = this.form;
		if (!form || !form.id || !form.lang || !form.sec || !this.portal)
		{
			callback?.();

			return;
		}

		if (form.presets)
		{
			this.#appendPresets(form.presets);
		}

		const objectId = `b24form${this.id}`;

		this.#appendFormScript(`${this.portal}/bitrix/js/crm/form_loader.js`, objectId);

		Event.bind(top as Window, 'b24:form:init', this.#handleB24FormInit);

		this.#getFormLoaders()[objectId]({
			id: form.id,
			lang: form.lang,
			sec: form.sec,
			type: 'inline',
			node: this.formNode,
			presets: this.presets,
			handlers: {
				load: callback || (() => {}),
			},
		});
	}

	#appendPresets(presets: Record<string, unknown>): void
	{
		this.presets ??= {};
		Object.assign(this.presets, presets);
	}

	#getFormLoaders(): Record<string, FormLoader>
	{
		return top as unknown as Record<string, FormLoader>;
	}

	#appendFormScript(u: string, b: string): void
	{
		const topWindow = top as FormLoaderWindow;
		const loaders = this.#getFormLoaders();

		loaders[b] = loaders[b] || function() {
			// eslint-disable-next-line prefer-rest-params
			arguments[0].ref = u;
			// eslint-disable-next-line prefer-rest-params
			(loaders[b].forms = loaders[b].forms || []).push(arguments[0]);
		};

		if (loaders[b].forms)
		{
			return;
		}

		Form.#pendingFormQueues.add(b);

		// form_loader.js initializes only the queue named by Bitrix24FormObject,
		// so the queues of later forms are initialized one by one
		if (Form.#loaderScript)
		{
			Form.#loaderScript.then((isLoaded: boolean) => {
				if (!isLoaded)
				{
					return;
				}

				topWindow.Bitrix24FormObject = b;
				topWindow.Bitrix24FormLoader?.init();
			}).catch((error: unknown) => {
				console.error(error);
			});

			return;
		}

		topWindow.Bitrix24FormObject = b;
		const scriptElement = topWindow.document.createElement('script');
		const r = Date.now();
		scriptElement.async = true;
		scriptElement.src = `${u}?${r}`;
		Form.#loaderScript = new Promise((resolve) => {
			Event.bind(scriptElement, 'load', () => {
				Form.#pendingFormQueues.clear();
				resolve(true);
			});
			Event.bind(scriptElement, 'error', () => {
				// Uninitialized queues are dropped,
				// so the next loadForm() of any of these forms requests the script again
				Form.#pendingFormQueues.forEach((objectId) => {
					Reflect.deleteProperty(loaders, objectId);
				});
				Form.#pendingFormQueues.clear();
				Form.#loaderScript = null;
				resolve(false);
			});
		});
		const h = topWindow.document.getElementsByTagName('script')[0];
		Dom.insertBefore(scriptElement, h);
	}

	#handleB24FormInit(event: globalThis.Event): void
	{
		const eventForm = (event as B24FormInitEvent).detail?.object;
		const isOwnForm = Form.#list.some((form) => {
			return Boolean(form.formNode && eventForm?.node && form.formNode.contains(eventForm.node));
		});

		if (!isOwnForm || !eventForm?.design)
		{
			return;
		}

		eventForm.design.setFont('var(--ui-font-family-primary),var(--ui-font-family-helvetica)');
	}
}
