import { Event, Extension, Loc, Runtime, Type } from 'main.core';
import { sendData } from 'ui.analytics';
import { Center as NotificationCenter } from 'ui.notification';
import { openUrl } from 'vibecodeconnector.open-app';

export type AppCreationMode = 'create' | 'fallback';

export type AppCreationAnalytics = {
	tool: string,
	category: string,
	[key: string]: string,
};

export type AppCreationOptions = {
	analytics?: AppCreationAnalytics,
	getInitialPrompt?: () => string | undefined,
	onOpen?: (mode: AppCreationMode) => void,
	onClose?: () => void,
};

type Settings = {
	available: boolean,
	createInIframe: boolean,
	vibecodeUrl: string,
	fallbackUrl: string,
	cabinetUrl: string,
};

type EmbedCreateExports = {
	openVibecodeCreate?: (
		view: string,
		options: { vibecodeUrl: string, initialPrompt?: string, onClose?: () => void },
	) => boolean,
};

const CREATE_HUB_VIEW = 'create';
const EMBED_CREATE_EXTENSION = 'vibecodeconnector.embed-create';

const ANALYTICS_EVENT: { [key in AppCreationMode]: string } = {
	create: 'click_create',
	fallback: 'click_vibecode',
};

const boundNodes: WeakMap<Element, () => void> = new WeakMap();

function getSettings(): Settings
{
	const settings = Extension.getSettings('vibecodeconnector.app-creation');

	return {
		available: settings.get('available', false) === true,
		createInIframe: settings.get('createInIframe', false) === true,
		vibecodeUrl: settings.get('vibecodeUrl', ''),
		fallbackUrl: settings.get('fallbackUrl', ''),
		cabinetUrl: settings.get('cabinetUrl', ''),
	};
}

function sendAnalytics(mode: AppCreationMode, options: AppCreationOptions): void
{
	const analytics = options.analytics;
	if (!Type.isPlainObject(analytics))
	{
		return;
	}

	sendData({ ...analytics, event: analytics.event ?? ANALYTICS_EVENT[mode] });
}

export function isAppCreationAvailable(): boolean
{
	return getSettings().available;
}

export function openAppCreation(options: AppCreationOptions = {}): Promise<void>
{
	return openAppCreationInternal(options, () => true);
}

async function openAppCreationInternal(
	options: AppCreationOptions,
	isCurrent: () => boolean,
): Promise<void>
{
	const settings = getSettings();
	if (!settings.available)
	{
		return;
	}

	if (!settings.createInIframe)
	{
		sendAnalytics('fallback', options);
		options.onOpen?.('fallback');
		openUrl(settings.fallbackUrl);

		return;
	}

	sendAnalytics('create', options);
	options.onOpen?.('create');

	try
	{
		const extension = await Runtime.loadExtension(EMBED_CREATE_EXTENSION) as EmbedCreateExports;
		if (!isCurrent())
		{
			return;
		}

		const opened = extension.openVibecodeCreate?.(CREATE_HUB_VIEW, {
			vibecodeUrl: settings.vibecodeUrl,
			initialPrompt: options.getInitialPrompt?.(),
			onClose: () => options.onClose?.(),
		});

		if (!opened)
		{
			fallBack(settings.fallbackUrl);
		}
	}
	catch
	{
		if (isCurrent())
		{
			fallBack(settings.fallbackUrl);
		}
	}
}

export function openVibecodeCabinet(): boolean
{
	const cabinetUrl = getSettings().cabinetUrl;
	if (!Type.isStringFilled(cabinetUrl))
	{
		return false;
	}

	const cabinetWindow = window.open(cabinetUrl, '_blank');
	if (!cabinetWindow)
	{
		return false;
	}

	cabinetWindow.opener = null;

	return true;
}

function fallBack(fallbackUrl: string): void
{
	NotificationCenter.notify({
		content: Loc.getMessage('VIBECODECONNECTOR_APP_CREATION_UNAVAILABLE') ?? '',
	});

	openUrl(fallbackUrl);
}

export function bindAppCreation(node: Element, options: AppCreationOptions = {}): (() => void) | null
{
	if (!Type.isElementNode(node) || !isAppCreationAvailable())
	{
		return null;
	}

	const bound = boundNodes.get(node);
	if (bound)
	{
		return bound;
	}

	let pending = false;
	let active = true;

	const handler = (event: MouseEvent) => {
		event.preventDefault();

		if (pending)
		{
			return;
		}

		pending = true;
		void openAppCreationInternal(options, () => active && node.isConnected)
			.finally(() => {
				pending = false;
			});
	};

	Event.bind(node, 'click', handler);

	const unbind = () => {
		active = false;
		Event.unbind(node, 'click', handler);
		boundNodes.delete(node);
	};

	boundNodes.set(node, unbind);

	return unbind;
}
