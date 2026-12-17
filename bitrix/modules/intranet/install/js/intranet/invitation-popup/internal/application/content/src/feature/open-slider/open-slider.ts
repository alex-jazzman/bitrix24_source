import { Loc, Type, Uri } from 'main.core';

import { type InvitationPopupOwner } from '../../const/types';

const SLIDER_PATH = '/bitrix/services/main/ajax.php';

export function openFullInvitationSlider(
	popup: InvitationPopupOwner,
	restoreFocus?: HTMLElement,
	configuredUrl?: string,
	departmentIds: number[] = [],
	source: string = 'headerPopup',
): boolean
{
	const sidePanel = BX?.SidePanel?.Instance;
	if (!Type.isFunction(sidePanel?.open))
	{
		return false;
	}

	const link = getCanonicalSliderUrl(departmentIds, configuredUrl, source);
	const isOpened = sidePanel.open(link, {
		cacheable: false,
		allowChangeHistory: false,
		width: 1100,
		focusTrap: {
			restoreFocus,
		},
	}) === true;

	if (isOpened)
	{
		popup.close('slider');
	}

	return isOpened;
}

function getCanonicalSliderUrl(departmentIds: number[], configuredUrl: string | undefined, source: string): string
{
	const url = new Uri(Type.isStringFilled(configuredUrl) ? configuredUrl : SLIDER_PATH);
	url.removeQueryParam('action', 'c', 'mode', 'analyticsLabel[source]', 'SITE_ID', 'departments[]', 'departments');
	url.setQueryParams({
		action: 'getSliderContent',
		c: 'bitrix:intranet.invitation',
		mode: 'ajax',
		'analyticsLabel[source]': source,
	});

	const siteId = Loc.getMessage('SITE_ID');
	if (Type.isStringFilled(siteId))
	{
		url.setQueryParam('SITE_ID', siteId);
	}

	const selectedDepartmentIds = departmentIds
		.map((id) => Number(id))
		.filter((id) => Number.isInteger(id) && id > 0)
	;
	const departmentsQuery = selectedDepartmentIds
		.map((id) => `departments[]=${encodeURIComponent(String(id))}`)
		.join('&')
	;

	if (!Type.isStringFilled(departmentsQuery))
	{
		return url.toString();
	}

	const [baseUrl, fragment = ''] = url.toString().split('#');
	const separator = url.getQuery() === '' ? '?' : '&';

	const hash = fragment === '' ? '' : `#${fragment}`;

	return `${baseUrl}${separator}${departmentsQuery}${hash}`;
}
