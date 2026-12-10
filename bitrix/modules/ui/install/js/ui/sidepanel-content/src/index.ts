import { Dom, Loc, Tag, Text, Event, Page } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { Layout } from 'ui.sidepanel.layout';

export const StubType = {
	notAvailable: 'notAvailable',
	noAccess: 'noAccess',
	noConnection: 'noConnection',
} as const;

export const StubLinkType = {
	helpdesk: 'helpdesk',
	href: 'href',
} as const;

const NOT_AVAILABLE_IMAGE = '/bitrix/components/bitrix/ui.sidepanel.content/templates/.default/images/'
	+ 'stub-not-available.svg';
const SLIDER_ID_PREFIX = 'ui:sidepanel-content-stub:';
// schemes that run code in the page instead of navigating
// eslint-disable-next-line no-script-url
const UNSAFE_HREF_PROTOCOLS = new Set(['javascript:', 'data:', 'vbscript:']);

export type StubTypeValue = typeof StubType[keyof typeof StubType];
export type StubLinkTypeValue = typeof StubLinkType[keyof typeof StubLinkType];

export type StubLinkOptions = {
	text: string;
	value: string;
	type: StubLinkTypeValue | null;
};

export type StubNotAvailableOptions = {
	title?: string | null;
	desc?: string | null;
	type?: StubTypeValue | '' | null;
	link?: StubLinkOptions | null;
};

const hashString = (value: string): string => {
	let hash = 5381;
	for (let i = 0; i < value.length; i++)
	{
		hash = Math.imul(hash, 33) + (value.codePointAt(i) ?? 0);
	}

	return (hash >>> 0).toString(36);
};

type LayoutOptions = Parameters<typeof Layout.createContent>[0];

type NormalizedOptions = {
	title: string;
	desc: string;
	type: StubTypeValue;
	link: StubLinkOptions | null;
};

export class StubNotAvailable
{
	#options: NormalizedOptions;

	constructor(options?: StubNotAvailableOptions)
	{
		let title: string | null = options?.title || null;
		let desc: string | null = options?.desc || null;

		if (options?.type === StubType.noAccess)
		{
			if (!title)
			{
				title = Loc.getMessage('UI_SIDEPANEL_CONTENT_NO_ACCESS_TITLE') ?? null;
			}

			if (!desc)
			{
				desc = Loc.getMessage('UI_SIDEPANEL_CONTENT_NO_ACCESS_DESC') ?? null;
			}
		}

		this.#options = {
			title: Text.encode(title || (Loc.getMessage('UI_SIDEPANEL_CONTENT_TITLE') ?? '')),
			desc: Text.encode(desc || (Loc.getMessage('UI_SIDEPANEL_CONTENT_DESC') ?? '')),
			type: options?.type || StubType.notAvailable,
			link: options?.link || null,
		};
	}

	openSlider(): void
	{
		if (!Object.hasOwn(this.#getRenderers(), this.#options.type))
		{
			// render() would reject inside Layout and leave an empty slider loading forever
			// eslint-disable-next-line no-console
			console.warn(`ui.sidepanel-content: unknown stub type "${this.#options.type}", the slider is not opened`);

			return;
		}

		SidePanel.Instance.open(this.#getSliderId(), {
			width: 590,
			cacheable: false,
			contentCallback: () => {
				const section = this.#options.type !== StubType.noAccess;
				// the Flow types of ui.sidepanel.layout mark every option as required, so the options are partial
				const layoutOptions: Partial<LayoutOptions> = {
					// Layout adds these styles by itself only for a section design; a repeated name is loaded once
					extensions: ['ui.sidepanel-content'],
					design: {
						margin: true,
						section,
						alignButtonsLeft: false,
					},
					content: () => this.render(),
				};

				return Layout.createContent(layoutOptions as LayoutOptions);
			},
		});
	}

	// equal stubs share a slider id: the slider manager does not open an url that is already on top
	#getSliderId(): string
	{
		const { title, desc, type, link } = this.#options;
		const identity = [title, desc, type, link?.text ?? null, link?.value ?? null, link?.type ?? null];

		return `${SLIDER_ID_PREFIX}${hashString(JSON.stringify(identity))}`;
	}

	render(): HTMLElement
	{
		const renderers = this.#getRenderers();
		if (!Object.hasOwn(renderers, this.#options.type))
		{
			throw new Error('wrong stub type');
		}

		return renderers[this.#options.type]();
	}

	// one list of stub types for render() and openSlider(): a type without a renderer fails typecheck
	#getRenderers(): Record<StubTypeValue, () => HTMLElement>
	{
		return {
			[StubType.noAccess]: () => this.#renderNoAccess(),
			[StubType.notAvailable]: () => this.#renderNotAvailable(),
			[StubType.noConnection]: () => this.#renderNoConection(),
		};
	}

	#renderNoAccess(): HTMLElement
	{
		return Tag.render`
			<div class="ui-slider-no-access">
				<div class="ui-slider-no-access-inner">
					<div class="ui-slider-no-access-title">${this.#options.title}</div>
					<div class="ui-slider-no-access-subtitle">${this.#options.desc}</div>
					<div class="ui-slider-no-access-img">
						<div class="ui-slider-no-access-img-inner"></div>
					</div>
					${this.#renderLinkElement()}
				</div>
			</div>
		`;
	}

	#renderNotAvailable(): HTMLElement
	{
		return Tag.render`
			<div class="ui-sidepanel-content-404-container">
				<div class="ui-sidepanel-content-404-image">
					<img alt="" src="${NOT_AVAILABLE_IMAGE}">
				</div>
				<div class="ui-sidepanel-content-404-title">${this.#options.title}</div>
				<div class="ui-sidepanel-content-404-description">
					<p>${this.#options.desc}</p>
				</div>
			</div>
		`;
	}

	#renderNoConection(): HTMLElement
	{
		return Tag.render`
			<div class="ui-slider-no-connection">
				<div class="ui-slider-no-connection-inner">
					<div class="ui-slider-no-connection-title">${this.#options.title}</div>
					<div class="ui-slider-no-connection-subtitle">${this.#options.desc}</div>
					<div class="ui-sidepanel-content-no-connection-image"></div>
					${this.#renderLinkElement()}
				</div>
			</div>
		`;
	}

	renderTo(container: HTMLElement): void
	{
		Dom.append(this.render(), container);
	}

	#renderLinkElement(): HTMLElement | null
	{
		const link = this.#options.link;
		if (!link)
		{
			return null;
		}

		if (link.type === StubLinkType.href && !this.#isSafeHref(link.value))
		{
			// eslint-disable-next-line no-console
			console.warn('ui.sidepanel-content: the link is skipped, its address scheme is not allowed');

			return null;
		}

		const linkElement = Tag.render`
			<a href="javascript:void(0);" class="ui-sidepanel-content-link-href">${Text.encode(link.text)}</a>
		`;

		if (link.type === StubLinkType.helpdesk)
		{
			Event.bind(linkElement, 'click', (event) => {
				event.preventDefault();
				const rootWindow = Page.getRootWindow() as Window & { BX?: typeof BX };
				const helper = rootWindow.BX?.Helper;
				if (!helper)
				{
					// eslint-disable-next-line no-console
					console.warn('ui.sidepanel-content: BX.Helper is not available in the root window');

					return;
				}

				helper.show(`redirect=detail&code=${encodeURIComponent(link.value)}`);
			});
		}

		if (link.type === StubLinkType.href)
		{
			Dom.attr(linkElement, 'href', link.value);
		}

		return linkElement;
	}

	#isSafeHref(value: string): boolean
	{
		try
		{
			return !UNSAFE_HREF_PROTOCOLS.has(new URL(value, document.baseURI).protocol);
		}
		catch
		{
			// an address the browser cannot resolve does not navigate anywhere, so nothing runs
			return true;
		}
	}
}
