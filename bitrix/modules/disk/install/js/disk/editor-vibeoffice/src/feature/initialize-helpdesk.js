import { ajax, Runtime, Type } from 'main.core';

// The legacy helper owns its existing UI. Optional metadata and extension loading are
// detached from editor creation; the caller supplies the current session/lifecycle guard.
export async function initializeHelpdesk(
	documentSession: { id: number, hash: string },
	isCurrent: () => boolean,
): Promise<boolean>
{
	const response = await ajax.runComponentAction('bitrix:disk.file.editor-vibeoffice', 'getHelpdeskConfig', {
		mode: 'ajax',
		json: {
			documentSessionId: documentSession.id,
			documentSessionHash: documentSession.hash,
		},
	});
	if (!isCurrent())
	{
		return false;
	}

	const data = response?.data;
	if (
		response?.status !== 'success'
		|| !Type.isStringFilled(data?.frameOpenUrl)
		|| !Type.isStringFilled(data?.langId)
		|| !['Y', 'N'].includes(data?.isNewHelpdesk)
		|| !['https:', 'http:'].includes(new URL(data.frameOpenUrl).protocol)
	)
	{
		throw new TypeError('Invalid helpdesk configuration');
	}

	await Runtime.loadExtension('ui.info-helper');
	if (!isCurrent())
	{
		return false;
	}

	if (!Type.isFunction(window.BX?.Helper?.init))
	{
		if (!Type.isFunction(window.BX?.loadExt))
		{
			throw new TypeError('Legacy helpdesk loader is unavailable');
		}

		await window.BX.loadExt('helper');
	}

	if (!isCurrent())
	{
		return false;
	}

	if (!Type.isFunction(window.BX?.Helper?.init))
	{
		throw new TypeError('Legacy helpdesk is unavailable');
	}

	window.BX.Helper.init({ frameOpenUrl: data.frameOpenUrl, langId: data.langId, isNewHelpdesk: data.isNewHelpdesk });

	return true;
}
