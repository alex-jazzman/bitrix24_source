import { Extension, Runtime } from 'main.core';
import { type LinkOptions, type RuleOptions } from 'main.sidepanel';
import { type AiLimits } from 'vibecodeconnector.ai-limits';
import { SELF_EXTENSION } from './app-page-rule';

let aiLimits: AiLimits;

function openAiLimits(event: MouseEvent, link: LinkOptions, scope: 'personal' | 'company'): boolean
{
	if (event.defaultPrevented || event.shiftKey || event.altKey
		|| link.anchor?.closest('[data-slider-ignore-autobinding]'))
	{
		return false;
	}

	event.preventDefault();
	void Runtime.loadExtension('vibecodeconnector.ai-limits').then((extension) => {
		const api = extension as unknown as { AiLimits: typeof AiLimits };
		aiLimits ??= new api.AiLimits({
			personalUrl: '/?AI_LIMITS_POPUP=Y',
			companyUrl: '/ai-limits/company/',
			source: 'link',
		});
		if (scope === 'personal')
		{
			aiLimits.openPersonalPopup();
		}
		else
		{
			aiLimits.openCompany();
		}
	});

	return true;
}

export function isLocalNavigation(link: LinkOptions): boolean
{
	return !link.anchor?.hasAttribute('download')
		&& new URL(link.url, link.anchor?.ownerDocument.baseURI ?? window.location.href).origin === window.location.origin;
}

export function createAiLimitsRules(): RuleOptions[]
{
	const settings = Extension.getSettings(SELF_EXTENSION);
	const rules: RuleOptions[] = [];
	if (settings.get('personalAiLimitsEnabled', false) === true)
	{
		rules.push({
			condition: [/^[^#]*[?&]AI_LIMITS_POPUP=Y(?:[&#]|$)/],
			validate: (link: LinkOptions) => isLocalNavigation(link)
				&& new URL(link.url, window.location.href).searchParams.get('AI_LIMITS_POPUP') === 'Y',
			handler: (event, link) => openAiLimits(event, link, 'personal'),
		});
	}
	if (settings.get('companyAiLimitsEnabled', false) === true)
	{
		rules.push({
			condition: [/^(?:https?:\/\/[^/]+)?\/ai-limits\/company\/(?:[?#]|$)/],
			validate: (link: LinkOptions) => {
				const target = link.target ?? link.anchor?.ownerDocument.querySelector('base[target]')?.getAttribute('target');

				return (!target || target.toLowerCase() === '_self') && isLocalNavigation(link);
			},
			handler: (event, link) => openAiLimits(event, link, 'company'),
		});
	}

	return rules;
}
