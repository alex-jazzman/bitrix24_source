import { ajax, Dom, Extension, Loc, Page, Text, Type, type AjaxResponse } from 'main.core';
import { Label, type Slider, type SliderEvent, type SliderManager } from 'main.sidepanel';

import { startCatalogLaunch, finishCatalogLaunch, type CatalogSource, type CatalogLaunch } from 'vibecodeconnector.catalog-analytics';

import 'vibecodeconnector.open-app-access-denied';

import { OpenAppView, type LoaderBrand } from './open-app-view';
import './style.css';

const SLIDER_ID_PREFIX = 'vibecodeconnector-open-app-';
const APP_PAGE_PATH_PREFIX = '/vibecode/app/';
const ERROR_EXTERNAL_ID_MISSING = 'EXTERNAL_ID_MISSING';
const ERROR_NOT_IN_CATALOG = 'NOT_IN_CATALOG';
const DENIED_ERROR_CODES = ['ACCESS_DENIED', 'ITEM_NOT_FOUND', ERROR_NOT_IN_CATALOG];
const LAUNCH_ACTION = 'vibecodeconnector.Catalog.launch';
const LAUNCH_KIND_APP = 'app';
const pendingLaunches = new Map<number, Promise<boolean>>();
const resolvedAppLinks = new Map<string, number>();
const LOADER_BRAND_ALAIO = 'alaio';

export type OpenAppTarget = {
	id: number,
	title: string,
	viewUrl: string | null,
	externalId: string | null,
	canOpenInIframe: boolean,
	ownerId: number,
	ownerName: string | null,
	isMine: boolean,
	iconUrl?: string | null,
	color?: string | null,
};

export type OpenAppLayout = {
	html: string,
	title: string,
	errorCode: string,
	iconUrl: string | null,
	color: string | null,
};

export type OpenAppPresentation = {
	title?: string,
	ownerId?: number,
	ownerName?: string | null,
	isMine?: boolean,
	iconUrl?: string | null,
	color?: string | null,
};

export type OpenUrl = (url: string | null) => void;

type LaunchResponse = {
	kind?: unknown,
	title?: unknown,
	viewUrl?: unknown,
	externalId?: unknown,
	ownerId?: unknown,
	ownerName?: unknown,
	isMine?: unknown,
};

type LayoutResponse = {
	html?: unknown,
	title?: unknown,
	errorCode?: unknown,
	iconUrl?: unknown,
	color?: unknown,
};

export function openUrl(url: string | null): void
{
	if (!Type.isStringFilled(url))
	{
		return;
	}

	window.open(url, '_blank', 'noopener,noreferrer');
}

export function hasCatalogAppOpenTarget(
	itemId: number,
	viewUrl: string | null,
	canOpenInIframe: boolean = true,
	externalId: string | null = null,
): boolean
{
	if (!isCatalogItemIdValid(itemId))
	{
		return false;
	}

	if (canOpenAppInIframe(itemId, canOpenInIframe, externalId))
	{
		return true;
	}

	return Type.isStringFilled(viewUrl);
}

export function openCatalogApp(
	target: OpenAppTarget,
	openFallback: OpenUrl = openUrl,
	source?: CatalogSource,
	launch?: CatalogLaunch,
): boolean
{
	const appPageUrl = buildAppPageUrl(target.id);
	if (appPageUrl === null)
	{
		return false;
	}

	if (!canOpenAppInIframe(target.id, target.canOpenInIframe, target.externalId))
	{
		if (Type.isStringFilled(target.viewUrl))
		{
			const currentLaunch = launch ?? startCatalogLaunch(target.id, source);
			let authorized: Promise<AjaxResponse<LaunchResponse>> | null = null;
			try
			{
				if (!launch)
				{
					authorized = ajax.runAction(LAUNCH_ACTION, { data: { catalogItemId: target.id } });
				}
				openFallback(appPageUrl);
				if (launch)
				{
					finishCatalogLaunch(currentLaunch, 'success');
				}
				else if (authorized !== null)
				{
					void authorized
						.then((response: AjaxResponse<LaunchResponse>) => {
							finishCatalogLaunch(currentLaunch, response?.data?.kind === LAUNCH_KIND_APP ? 'success' : 'error');
						})
						.catch(() => finishCatalogLaunch(currentLaunch, 'error'));
				}
			}
			catch
			{
				void authorized?.catch(() => {});
				finishCatalogLaunch(currentLaunch, 'error');
			}
		}

		return false;
	}

	return openAppSlider(target.id, {
		title: target.title,
		ownerId: target.ownerId,
		ownerName: target.ownerName,
		isMine: target.isMine,
		iconUrl: target.iconUrl,
		color: target.color,
	}, source, launch);
}

/**
 * Opens the app slider by catalog item id, taking the presentation of the card
 * from the caller. The layout carries the authoritative title and, when the app
 * has no external id yet, sends the viewer to the app page instead.
 */
export function openAppSlider(
	itemId: number,
	presentation: OpenAppPresentation = {},
	source?: CatalogSource,
	launch?: CatalogLaunch,
): boolean
{
	const appPageUrl = buildAppPageUrl(itemId);
	if (appPageUrl === null)
	{
		return false;
	}

	return openLayoutSlider(`${SLIDER_ID_PREFIX}${itemId}`, appPageUrl, presentation, (onItem) => {
		onItem(itemId);

		return loadOpenAppLayout(itemId);
	}, source, launch);
}

export function openAppSliderByUrl(url: string): boolean
{
	return openLayoutSlider(`${SLIDER_ID_PREFIX}url-${url}`, url, {}, (onItem) => (resolvedAppLinks.has(url)
		? Promise.resolve(resolvedAppLinks.get(url))
		: ajax
			.runAction('vibecodeconnector.Catalog.resolveAppLink', { data: { url } })
			.then((response: AjaxResponse<{ catalogItemId?: unknown }>) => {
				return Text.toInteger(response?.data?.catalogItemId);
			}))
		.then((itemId: number) => {
			if (itemId <= 0)
			{
				return notInCatalogLayout(url);
			}

			resolvedAppLinks.set(url, itemId);
			onItem(itemId);

			return loadOpenAppLayout(itemId);
		})
		.then((layout: OpenAppLayout) => {
			if (DENIED_ERROR_CODES.includes(layout.errorCode))
			{
				resolvedAppLinks.delete(url);
			}

			return layout;
		}), { section: 'link', subSection: 'direct' });
}

function openLayoutSlider(
	sliderId: string,
	newWindowUrl: string,
	presentation: OpenAppPresentation,
	loadLayout: (onItem: (itemId: number) => void) => Promise<OpenAppLayout>,
	source?: CatalogSource,
	launch?: CatalogLaunch,
): boolean
{
	const title = resolveInitialTitle(presentation.title);

	const sidePanel = getSidePanel();
	if (sidePanel.Instance.getSlider(sliderId) !== null)
	{
		// the slider is already open (for example, a double click on the item):
		// a second layout request would be orphaned, the core keeps the open instance
		return true;
	}

	let itemId = 0;
	let activeLaunch: CatalogLaunch | null = launch ?? null;
	let slider: Slider | null = null;
	let layoutPromise: Promise<OpenAppLayout> | null = null;
	let latestRequestId = 0;
	let layoutRequestId = 0;
	let sliderClosed = false;
	let closingForRedirect = false;
	let layoutState = { accessDenied: false, title };
	let view: OpenAppView | null = null;

	const isRequestCurrent = (requestId: number): boolean => {
		return requestId === latestRequestId && !sliderClosed;
	};

	const finishLaunch = (status: 'success' | 'error'): void => {
		if (activeLaunch !== null)
		{
			finishCatalogLaunch(activeLaunch, status);
		}
	};

	const applyLayout = (promise: Promise<OpenAppLayout>, requestId: number): void => {
		promise
			.then(async (layout: OpenAppLayout) => {
				if (!isRequestCurrent(requestId) || view === null)
				{
					return;
				}

				if (layout.errorCode === ERROR_EXTERNAL_ID_MISSING)
				{
					closingForRedirect = true;
					openAppPage(slider, buildAppPageUrl(itemId) ?? newWindowUrl);
					finishLaunch('success');

					return;
				}

				layoutState = applyLayoutPresentation(slider, view, layout, layoutState);
				view.setIconColor(layout.color);
				view.setIconUrl(layout.iconUrl);

				if (layout.html === '')
				{
					throw new Error('App transition was not authorized');
				}

				await view.mountLayout(layout.html);
				if (isRequestCurrent(requestId))
				{
					finishLaunch(layout.errorCode !== '' ? 'error' : 'success');
					if (layoutState.accessDenied)
					{
						applyDeniedDialogTitle(slider, view);
					}
				}
			})
			.catch(() => {
				if (isRequestCurrent(requestId) && view !== null)
				{
					closingForRedirect = false;
					finishLaunch('error');
					resetDeniedPresentation(slider, view, layoutState);
					layoutState = { ...layoutState, accessDenied: false };
				}
			});
	};

	const requestAndMountLayout = (isRestart: boolean = false): void => {
		if (isRestart)
		{
			finishLaunch('error');
			activeLaunch = null;
		}

		const requestId = ++latestRequestId;
		layoutRequestId = requestId;
		layoutPromise = loadLayout((id: number) => {
			if (isRequestCurrent(requestId))
			{
				itemId = id;
				activeLaunch ??= startCatalogLaunch(id, source);
			}
		});
		layoutPromise.catch(() => {});
		if (slider !== null)
		{
			applyLayout(layoutPromise, layoutRequestId);
		}
	};

	view = new OpenAppView({
		title,
		ownerId: presentation.ownerId ?? 0,
		ownerName: presentation.ownerName ?? null,
		isMine: presentation.isMine === true,
		onRestart: () => requestAndMountLayout(true),
		loaderBrand: getLoaderBrand(),
		iconColor: presentation.color,
	});
	view.setIconUrl(presentation.iconUrl ?? null);
	requestAndMountLayout();

	sidePanel.Instance.open(sliderId, {
		// the slider container is a role="dialog": the title becomes its accessible name
		title: title || undefined,
		cacheable: false,
		allowChangeHistory: false,
		copyLinkLabel: true,
		newWindowUrl,
		contentCallback: () => view.getContainer(),
		events: {
			onCloseStart: () => {
				if (!closingForRedirect)
				{
					finishLaunch('error');
				}
				sliderClosed = true;
				latestRequestId += 1;
			},
			// the layout is mounted after the slider appends the container to the document:
			// the inline script submits the POST form into the iframe, and a detached iframe
			// has no browsing context to receive it
			onLoad: (event: SliderEvent) => {
				slider = event.getSlider();
				if (layoutPromise !== null)
				{
					applyLayout(layoutPromise, layoutRequestId);
				}
			},
			onOpenComplete: createFullscreenControlsHandler(view),
		},
	});

	return true;
}

/**
 * Opens a catalog item known only by its id: the launch action resolves what the
 * card actually is, and anything that is not an app falls back to the app page.
 */
export function openCatalogAppById(
	catalogItemId: number,
	openFallback: OpenUrl = openUrl,
	source?: CatalogSource,
): Promise<boolean>
{
	const appPageUrl = buildAppPageUrl(catalogItemId);
	if (appPageUrl === null)
	{
		return Promise.resolve(false);
	}

	const pending = pendingLaunches.get(catalogItemId);
	if (pending)
	{
		return pending;
	}

	if (getSidePanel().Instance.getSlider(`${SLIDER_ID_PREFIX}${catalogItemId}`) !== null)
	{
		return Promise.resolve(true);
	}

	const launch = startCatalogLaunch(catalogItemId, source);
	let fallbackAttempted = false;
	const openFallbackOnce = (url: string | null): void => {
		fallbackAttempted = true;
		openFallback(url);
	};

	const request = ajax.runAction(LAUNCH_ACTION, { data: { catalogItemId } })
		.then((response: AjaxResponse<LaunchResponse>) => {
			const data = response?.data ?? {};
			if (data.kind !== LAUNCH_KIND_APP)
			{
				finishCatalogLaunch(launch, 'error');
				openFallbackOnce(appPageUrl);

				return false;
			}

			const target: OpenAppTarget = {
				id: catalogItemId,
				title: Type.isString(data.title) ? data.title : '',
				viewUrl: Type.isString(data.viewUrl) ? data.viewUrl : null,
				externalId: Type.isString(data.externalId) ? data.externalId : null,
				canOpenInIframe: true,
				ownerId: Type.isNumber(data.ownerId) ? data.ownerId : 0,
				ownerName: Type.isString(data.ownerName) ? data.ownerName : null,
				isMine: data.isMine === true,
			};

			const opened = openCatalogApp(target, openFallbackOnce, source, launch);
			if (!opened && !Type.isStringFilled(target.viewUrl))
			{
				finishCatalogLaunch(launch, 'error');
				openFallbackOnce(appPageUrl);
			}

			return opened;
		})
		.catch(() => {
			finishCatalogLaunch(launch, 'error');
			if (!fallbackAttempted)
			{
				try
				{
					openFallbackOnce(appPageUrl);
				}
				catch
				{
					return false;
				}
			}

			return false;
		})
		.finally(() => pendingLaunches.delete(catalogItemId));
	pendingLaunches.set(catalogItemId, request);

	return request;
}

type LayoutPresentationState = {
	accessDenied: boolean,
	title: string,
};

function applyLayoutPresentation(
	slider: Slider | null,
	view: OpenAppView,
	layout: OpenAppLayout,
	state: LayoutPresentationState,
): LayoutPresentationState
{
	const denied = DENIED_ERROR_CODES.includes(layout.errorCode);
	view.setAccessDenied(denied);
	if (!denied)
	{
		applyAppTitle(slider, view, state.accessDenied ? (layout.title || state.title) : layout.title);
	}

	return {
		accessDenied: denied,
		title: !denied && Type.isStringFilled(layout.title) ? layout.title : state.title,
	};
}

function resetDeniedPresentation(slider: Slider | null, view: OpenAppView, state: LayoutPresentationState): void
{
	view.setAccessDenied(false);
	if (state.accessDenied)
	{
		applyAppTitle(slider, view, state.title);
	}
	view.showLoadError();
}

function applyDeniedDialogTitle(slider: Slider | null, view: OpenAppView): void
{
	const heading = view.getContainer().querySelector(
		DENIED_ERROR_CODES
			.map((code) => `[data-error-code="${code}"] .vibecodeconnector-open-app-error__title`)
			.join(', '),
	)?.textContent?.trim();
	if (slider !== null && Type.isStringFilled(heading))
	{
		Dom.attr(slider.getContainer(), 'aria-label', heading);
	}
}

function resolveInitialTitle(title: string | null | void): string
{
	if (Type.isStringFilled(title))
	{
		return title;
	}

	const defaultTitle = Loc.getMessage('VIBECODECONNECTOR_CATALOG_OPEN_APP_DEFAULT_TITLE');

	return Type.isStringFilled(defaultTitle) ? defaultTitle : '';
}

function applyAppTitle(slider: Slider | null, view: OpenAppView, title: string | null): void
{
	if (!Type.isStringFilled(title))
	{
		return;
	}

	view.setTitle(title);

	if (slider)
	{
		slider.setTitle(title);
		Dom.attr(slider.getContainer(), 'aria-label', title);
	}
}

function openAppPage(slider: Slider | null, appPageUrl: string): void
{
	slider?.close();
	Page.redirect(appPageUrl);
}

function createFullscreenControlsHandler(view: OpenAppView): (event: SliderEvent) => void
{
	let fullscreenLabel: Label | null = null;

	return (event: SliderEvent) => {
		const slider = event.getSlider();
		if (slider !== null)
		{
			fullscreenLabel ??= addFullscreenLabel(slider, view);
		}
	};
}

function addFullscreenLabel(slider: Slider, view: OpenAppView): Label
{
	const fullscreenLabel = new Label(slider, {
		className: '--ui-hoverable',
		onclick: () => view.toggleFullscreen(),
	});
	Dom.attr(fullscreenLabel.getContainer(), 'data-testid', 'vibecode-open-app-fullscreen-toggle');

	view.setFullscreenControls(slider, fullscreenLabel);
	Dom.append(fullscreenLabel.getContainer(), slider.getExtraLabelsContainer());

	return fullscreenLabel;
}

function getSidePanel(): { Instance: SliderManager }
{
	return (BX as typeof BX & { SidePanel: { Instance: SliderManager } }).SidePanel;
}

function canOpenAppInIframe(itemId: number, canOpenInIframe: boolean, externalId: string | null): boolean
{
	return isOpenAppInIframeEnabled()
		&& canOpenInIframe
		&& isCatalogItemIdValid(itemId)
		&& Type.isStringFilled(externalId);
}

function isCatalogItemIdValid(itemId: number): boolean
{
	return Type.isNumber(itemId) && itemId > 0;
}

export function buildAppPageUrl(itemId: number): string | null
{
	if (!isCatalogItemIdValid(itemId))
	{
		return null;
	}

	return `${APP_PAGE_PATH_PREFIX}${encodeURIComponent(itemId)}/`;
}

function isOpenAppInIframeEnabled(): boolean
{
	return Extension.getSettings('vibecodeconnector.open-app').get('openAppInIframe', false) === true;
}

function getLoaderBrand(): LoaderBrand
{
	return Extension.getSettings('vibecodeconnector.open-app').get('loaderBrand') === LOADER_BRAND_ALAIO
		? LOADER_BRAND_ALAIO
		: 'bitrix24';
}

function loadOpenAppLayout(catalogItemId: number): Promise<OpenAppLayout>
{
	return ajax.runAction('vibecodeconnector.Catalog.openAppLayout', { data: { catalogItemId } })
		.then((response: AjaxResponse<LayoutResponse>) => {
			const html = response?.data?.html;
			const title = response?.data?.title;
			const errorCode = response?.data?.errorCode;
			const iconUrl = response?.data?.iconUrl;
			const color = response?.data?.color;

			return {
				html: Type.isString(html) ? html : '',
				title: Type.isString(title) ? title : '',
				errorCode: Type.isString(errorCode) ? errorCode : '',
				iconUrl: Type.isStringFilled(iconUrl) ? iconUrl : null,
				color: Type.isStringFilled(color) ? color : null,
			};
		});
}

function notInCatalogLayout(url: string): OpenAppLayout
{
	const isAlaio = getLoaderBrand() === LOADER_BRAND_ALAIO;
	const link = Text.encode(url);

	return {
		html: `<div class="vibecodeconnector-open-app-error" data-error-code="${ERROR_NOT_IN_CATALOG}">`
			+ '<div class="vibecodeconnector-open-app-error__composition">'
			+ '<img class="vibecodeconnector-open-app-error__logo"'
			+ ` src="/bitrix/js/vibecodeconnector/open-app-loader/images/${isAlaio ? 'logo-alaio.svg' : 'logo.svg'}"`
			+ ' alt="" aria-hidden="true" width="120" height="32">'
			+ '<img class="vibecodeconnector-open-app-error__illustration"'
			+ ' src="/bitrix/js/vibecodeconnector/open-app-access-denied/images/error-state-alert-access-denied'
			+ `${isAlaio ? '-intl' : ''}.webp" alt="" aria-hidden="true" width="120" height="120">`
			+ '<h3 class="vibecodeconnector-open-app-error__title">'
			+ `${Text.encode(Loc.getMessage('VIBECODECONNECTOR_CATALOG_OPEN_APP_NOT_IN_CATALOG_TITLE') ?? '')}</h3>`
			+ '<p class="vibecodeconnector-open-app-error__message">'
			+ `${Text.encode(Loc.getMessage('VIBECODECONNECTOR_CATALOG_OPEN_APP_NOT_IN_CATALOG_TEXT') ?? '')}</p>`
			+ `<a class="vibecodeconnector-open-app-error__link" href="${link}" target="_blank"`
			+ ` rel="noopener noreferrer" data-slider-ignore-autobinding="true">${link}</a>`
			+ '</div></div>',
		title: '',
		errorCode: ERROR_NOT_IN_CATALOG,
		iconUrl: null,
		color: null,
	};
}
