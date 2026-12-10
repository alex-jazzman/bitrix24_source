import { ajax } from 'main.core';

export const AiSearchEventType = Object.freeze({
	SearchResultClicked: 'search_result_clicked',
	AppDetailOpened: 'app_detail_opened',
	AppInstallStarted: 'app_install_started',
});

export function sendAiSearchEvent(eventType, appCode, searchContext, position = 0)
{
	if (!searchContext)
	{
		return null;
	}

	const data = { eventType, appCode, searchContext };
	if (position > 0)
	{
		data.position = position;
	}

	try
	{
		return ajax.runAction('market.AiSearch.sendEvent', { data }).then(() => {}, () => {});
	}
	catch
	{
		return null;
	}
}
