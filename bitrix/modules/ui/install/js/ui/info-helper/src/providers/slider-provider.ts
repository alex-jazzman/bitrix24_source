import { Type, Uri } from 'main.core';
import { Loader } from 'main.loader';
import { type Slider } from 'main.sidepanel';
import { FeaturePromotersRegistry } from 'ui.info-helper';

import { Actions } from '../actions';
import { ProviderRequestFactory } from '../provider-request-factory';
import {
	type FeaturePromoterShowOptions,
	type InitParamsData,
	type InfoHelperFrameMessage,
	type InitParamsResponse,
	type SliderProviderOptions,
} from '../types/configurations';
import { ProvidersType } from '../types/providers-type';
import { BaseProvider } from './base-provider';

type SliderContentCallback = (slider?: Slider) => Promise<HTMLElement>;

type OpenSliderParams = {
	id: string;
	contentCallback: SliderContentCallback;
	width: number;
	events: Record<string, () => void>;
};

export class SliderProvider extends BaseProvider
{
	private declare frameUrlTemplate: string;
	private declare frameUrl: string;
	private declare width: number;
	private declare constructorParams: SliderProviderOptions;
	private declare dataSource: Promise<InitParamsResponse>;
	private declare frameNode?: HTMLIFrameElement;
	private declare content?: HTMLElement;
	private declare contentCallback?: SliderContentCallback;
	private declare hasOpen?: boolean;
	private declare popupLoader?: HTMLElement;
	private declare availableDomainList?: string[];
	#messageHandler: ((event: MessageEvent<InfoHelperFrameMessage>) => void) | null = null;
	// The side panel writes the rejection reason into the slider as HTML: an empty one shows no technical text.
	static #contentError: string = '';
	#isClosed: boolean = false;

	constructor(params: SliderProviderOptions = {})
	{
		super();
		this.frameUrlTemplate = params.frameUrlTemplate || '';
		this.frameUrl = Type.isStringFilled(params.frameUrl) ? params.frameUrl : '';
		this.width = Type.isNumber(params.width) ? params.width : 700;
		this.constructorParams = params;

		if (params.dataSource && params.dataSource instanceof Promise)
		{
			this.dataSource = params.dataSource;
		}
		else
		{
			const providerRequestFactoryConfiguration = {
				type: ProvidersType.SLIDER,
				code: null,
				featureId: params.featureId,
			};
			this.dataSource = new ProviderRequestFactory(providerRequestFactoryConfiguration).getRequest();
		}
	}

	__showExternal(code: string, option?: FeaturePromoterShowOptions): void
	{
		let width = 700;
		const sliderId = `${this.getId()}:${code}`;
		const frame = this.#createFrameNode();
		if (!!option && !!option.width && option.width > 0)
		{
			width = option.width;
		}

		const contentCallback = (slider?: Slider): Promise<HTMLElement> => {
			return new Promise((resolve, reject) => {
				const providerRequestFactoryConfiguration = {
					type: ProvidersType.SLIDER,
				};
				new ProviderRequestFactory(providerRequestFactoryConfiguration)
					.getRequest()
					.then((response: InitParamsResponse) => {
						if (!Type.isStringFilled(this.frameUrlTemplate))
						{
							this.frameUrlTemplate = response.data?.frameUrlTemplate ?? '';
						}

						if (!Type.isStringFilled(this.frameUrlTemplate))
						{
							reject(SliderProvider.#contentError);

							return;
						}

						frame.src = this.#buildUrl(code);

						resolve(this.#createContainerNode(this.getLoader(), frame));
					})
					.catch(() => reject(SliderProvider.#contentError));
			});
		};

		// The registry returns a slider provider here: the promoter is created without a bind element.
		const provider = FeaturePromotersRegistry.getPromoter({ code }).getProvider() as SliderProvider;

		this.#openSlider({
			id: sliderId,
			contentCallback: contentCallback.bind(this),
			width,
			events: {
				onLoad: () => {
					provider.frameNode = frame;
					provider.frameUrl = frame.src;
					this.showFrame(frame);
				},
			},
		});
	}

	show(code: string, params?: FeaturePromoterShowOptions): void
	{
		if (this.isOpen())
		{
			return;
		}

		if (!Type.isPlainObject(params))
		{
			params = {};
		}

		const width = Type.isNumber(params.width) && params.width > 0 ? params.width : this.width;

		if (!code && !params.featureId && !this.constructorParams.featureId && !this.constructorParams.dataSource)
		{
			return;
		}

		this.contentCallback = (slider?: Slider): Promise<HTMLElement> => {
			this.#isClosed = false;

			return new Promise((resolve, reject) => {
				if (this.hasOpen)
				{
					this.bindEvent(this.availableDomainList as string[]);
					resolve(this.getContent());
				}
				else
				{
					this.dataSource.then((response: InitParamsResponse) => {
						const { data } = response;
						if (data.code)
						{
							code = data.code;
						}

						if (!Type.isStringFilled(data.frameUrlTemplate))
						{
							reject(SliderProvider.#contentError);

							return;
						}

						this.frameUrlTemplate = data.frameUrlTemplate;
						this.frameUrl = this.#buildUrl(code, params, data);

						if (this.getFrame().src !== this.frameUrl)
						{
							this.getFrame().src = this.frameUrl;
						}

						// Closed while loading: onClose has already run and would never unbind the listener.
						if (!this.#isClosed)
						{
							this.bindEvent(data.availableDomainList as string[]);
						}
						this.availableDomainList = data.availableDomainList as string[];
						this.hasOpen = true;

						resolve(this.getContent());
					}).catch(() => reject(SliderProvider.#contentError));
				}
			});
		};

		this.#openSlider({
			id: this.getId(),
			contentCallback: this.contentCallback,
			width,
			events: {
				onLoad: () => this.showFrame(),
				onClose: () => {
					this.#isClosed = true;
					this.unbindEvent();
					if (this.frameNode)
					{
						this.frameNode.contentWindow?.postMessage({ action: 'onCloseWidget' }, '*');
					}
				},
			},
		});
	}

	bindEvent(availableDomainList: string[]): void
	{
		this.unbindEvent();
		this.availableDomainList = availableDomainList;
		this.#messageHandler = (event: MessageEvent<InfoHelperFrameMessage>): void => {
			if (!event.origin || (!!event.origin && !availableDomainList.includes(event.origin)))
			{
				return;
			}

			if (!event.data || !Type.isObject(event.data))
			{
				return;
			}

			const action = (Actions as unknown as Record<string, unknown>)[event.data.action];

			if (Type.isFunction(action))
			{
				action(event.data, { source: event.source, origin: event.origin });
			}
		};

		BX.bind((top as Window).window, 'message', this.#messageHandler);
	}

	unbindEvent(): void
	{
		if (this.#messageHandler)
		{
			BX.unbind((top as Window).window, 'message', this.#messageHandler);
			this.#messageHandler = null;
		}
	}

	#openSlider(params: OpenSliderParams): void
	{
		BX.SidePanel.Instance.open(params.id, {
			contentCallback: params.contentCallback,
			width: params.width,
			loader: 'default-loader',
			cacheable: false,
			customRightBoundary: 0,
			events: params.events,
		});
	}

	#buildUrl(code: string, params: FeaturePromoterShowOptions = {}, data: InitParamsData | null = null): string
	{
		let url = this.frameUrlTemplate.replace(/code/, code);

		const trialableFeatureList = data?.trialableFeatureList;
		if (params.featureId && Type.isArray(trialableFeatureList))
		{
			url = Uri.addParam(url, {
				featureId: params.featureId,
				trialableFeatureList: trialableFeatureList.join(','),
			});
		}

		return url;
	}

	close(): void
	{
		const slider = this.getSlider();
		if (slider && slider.isOpen())
		{
			slider.close();
		}
	}

	getContent(): HTMLElement
	{
		if (this.content)
		{
			return this.content;
		}
		this.content = this.#createContainerNode(this.getLoader(), this.getFrame());

		return this.content;
	}

	#createContainerNode(loader: HTMLElement, frame: HTMLIFrameElement): HTMLElement
	{
		return BX.create('div', {
			attrs: {
				className: 'info-helper-container',
				id: 'info-helper-container',
			},
			children: [loader, frame],
		});
	}

	getId(): string
	{
		return 'ui:info_helper';
	}

	getFrame(): HTMLIFrameElement
	{
		if (this.frameNode)
		{
			return this.frameNode;
		}

		this.frameNode = this.#createFrameNode();

		return this.frameNode;
	}

	hasFrameNode(): boolean
	{
		return Type.isElementNode(this.frameNode);
	}

	#createFrameNode(): HTMLIFrameElement
	{
		return BX.create('iframe', {
			attrs: {
				className: 'info-helper-panel-iframe',
				src: 'about:blank',
			},
		});
	}

	showFrame(frame?: HTMLIFrameElement): void
	{
		if (!frame)
		{
			frame = this.getFrame();
		}

		setTimeout(() => {
			frame.classList.add('info-helper-panel-iframe-show');
		}, 600);
	}

	getSlider(): Slider | null
	{
		return BX.SidePanel.Instance.getSlider(this.getId());
	}

	isOpen(): boolean | null
	{
		return this.getSlider()?.isOpen() ?? null;
	}

	// Legacy: returns the loader container node, not the Loader instance.
	getLoader(): HTMLElement
	{
		if (this.popupLoader)
		{
			return this.popupLoader;
		}

		const loader = new Loader({
			target: BX('info-helper-container'),
			size: 100,
		});

		loader.show();
		this.popupLoader = loader.data.container;

		return this.popupLoader;
	}
}
