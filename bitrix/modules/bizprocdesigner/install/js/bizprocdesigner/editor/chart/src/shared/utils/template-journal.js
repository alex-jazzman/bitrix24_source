import { Loc, Runtime } from 'main.core';

// The entry flag of the journal of bizproc: with it in the body of the request the journal comes up
// already sampled for the template.
export const JOURNAL_ENTRY_PARAM = 'journal_entry';

// The flag travels in the body and never in the address: an address with it would open a sampled
// journal to anyone it is passed to. The session is read the way the api of the editor reads it.
// The slider is loaded only on the click: the editor does not need it otherwise.
export function openTemplateJournal(url: string): Promise<void>
{
	return Runtime.loadExtension('main.sidepanel').then(({ SidePanel }) => {
		SidePanel.Instance.open(url, {
			requestMethod: 'post',
			requestParams: {
				sessid: Loc.getMessage('bitrix_sessid'),
				[JOURNAL_ENTRY_PARAM]: 'Y',
			},
			cacheable: false,
		});
	});
}
