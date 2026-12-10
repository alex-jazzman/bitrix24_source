import { Loc, Runtime } from 'main.core';

/**
 * Opens the journal of the template by the entry contract of bizproc: the session and the entry flag travel
 * in the body of the request, never in the address, which would open a sampled journal to anyone it is
 * passed to. The slider is loaded only on the click: the list does not need it otherwise.
 */
export function openTemplateJournal(journalUrl: string, templateId: number, entryParam: string): Promise<void>
{
	const url = `${journalUrl}?TEMPLATE_ID=${encodeURIComponent(templateId)}`;

	return Runtime.loadExtension('main.sidepanel').then(({ SidePanel }) => {
		SidePanel.Instance.open(url, {
			requestMethod: 'post',
			requestParams: {
				sessid: Loc.getMessage('bitrix_sessid'),
				[entryParam]: 'Y',
			},
			cacheable: false,
		});
	});
}
