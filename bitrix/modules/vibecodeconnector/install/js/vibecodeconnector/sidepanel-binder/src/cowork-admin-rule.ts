import { Extension, Runtime } from 'main.core';
import { type LinkOptions, type RuleOptions } from 'main.sidepanel';
import { isLocalNavigation } from './ai-limits-rule';
import { SELF_EXTENSION } from './app-page-rule';

function openCoworkAdmin(event: MouseEvent, link: LinkOptions): boolean
{
	if (event.defaultPrevented || event.shiftKey || event.altKey
		|| link.anchor?.closest('[data-slider-ignore-autobinding]'))
	{
		return false;
	}

	event.preventDefault();
	Runtime.loadExtension('vibecodeconnector.cowork-admin').then((extension: any) => {
		extension.openCoworkAdmin();
	});

	return true;
}

export function createCoworkAdminRules(): RuleOptions[]
{
	const settings = Extension.getSettings(SELF_EXTENSION);
	if (settings.get('coworkAdminLinkEnabled', false) !== true)
	{
		return [];
	}

	return [{
		condition: [/^[^#]*[?&]COWORK_ADMIN=Y(?:[&#]|$)/],
		validate: (link: LinkOptions) => isLocalNavigation(link)
			&& new URL(link.url, window.location.href).searchParams.get('COWORK_ADMIN') === 'Y',
		handler: openCoworkAdmin,
	}];
}
