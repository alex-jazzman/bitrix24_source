import { ajax } from 'main.core';

import { type PanelData } from '../../../types';

const ACTION = 'crm.v2.SystemFieldDescription.getLanguagePanelData';

export type PanelDataRequest = {
	entityTypeId: number,
	categoryId: number | null,
	fieldName: string,
};

type PanelDataResponse = {
	data?: Partial<PanelData>,
};

/**
 * Everything the panel shows, in one request (API-40). A refusal travels on as it came: its codes word
 * themselves, and the caller is the one that decides how to show them.
 */
class PanelDataService
{
	/**
	 * `ajax.runAction` answers with a `BX.Promise`, and that one fulfils with whatever the handler
	 * returned - a promise of its own included, instead of waiting for it. The answer is taken over by
	 * a native promise here, so a caller that builds its layout asynchronously gets the layout and not
	 * a promise of it.
	 */
	load(request: PanelDataRequest): Promise<PanelData>
	{
		return Promise
			.resolve(ajax.runAction(ACTION, { data: request }))
			.then((response: PanelDataResponse) => toPanelData(response?.data))
		;
	}
}

/**
 * `texts` and `defaultTexts` are sparse on purpose: a missing key is a language with no text of its
 * own, not a broken answer.
 */
function toPanelData(data?: Partial<PanelData>): PanelData
{
	return {
		languages: data?.languages ?? [],
		texts: data?.texts ?? {},
		defaultTexts: data?.defaultTexts ?? {},
		helpArticleCode: data?.helpArticleCode ?? null,
		maxLength: data?.maxLength ?? 0,
	};
}

export const panelData = new PanelDataService();
