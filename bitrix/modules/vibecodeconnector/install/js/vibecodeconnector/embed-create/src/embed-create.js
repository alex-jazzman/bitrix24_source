import { Loc } from 'main.core';
import { openEmbedSlider } from 'vibecodeconnector.embed';

const EMBED_CREATE_SLIDER_ID_PREFIX = 'vibecodeconnector-embed-create-';
const EMBED_CREATE_LOAD_ERROR = 'VIBECODECONNECTOR_CATALOG_EMBED_CREATE_LOAD_ERROR';

export const EmbedCreateTarget = Object.freeze({
	Hub: 'create',
	Application: 'applications-create',
	Agent: 'agents-create',
});

const EMBED_CREATE_TITLES: { [string]: string } = Object.freeze({
	[EmbedCreateTarget.Hub]: 'VIBECODECONNECTOR_CATALOG_CREATE_TITLE',
	[EmbedCreateTarget.Application]: 'VIBECODECONNECTOR_CATALOG_CREATE_APPLICATION',
	[EmbedCreateTarget.Agent]: 'VIBECODECONNECTOR_CATALOG_CREATE_AGENT',
});

function resolveOrigin(url: string): string | null
{
	try
	{
		return new URL(url).origin;
	}
	catch
	{
		return null;
	}
}

export function openVibecodeCreate(
	view: string,
	options: { vibecodeUrl: string, initialPrompt?: string, onClose?: () => void },
): boolean
{
	const titleCode = EMBED_CREATE_TITLES[view];
	if (titleCode === undefined)
	{
		return false;
	}

	return openEmbedSlider({
		view,
		sliderId: `${EMBED_CREATE_SLIDER_ID_PREFIX}${view}`,
		title: Loc.getMessage(titleCode),
		loadErrorMessage: Loc.getMessage(EMBED_CREATE_LOAD_ERROR),
		allowedOrigin: resolveOrigin(options.vibecodeUrl),
		initialPrompt: options.initialPrompt,
		onClose: options.onClose,
	});
}
