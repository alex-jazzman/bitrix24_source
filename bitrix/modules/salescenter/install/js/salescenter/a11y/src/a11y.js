import { Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import 'ui.design-tokens';

import './focus-ring.css';

type Politeness = 'polite' | 'assertive';

function getWindowAnnouncer(targetWindow: Window): ?typeof LiveAnnouncer
{
	const announcer = targetWindow.BX?.UI?.Accessibility?.LiveAnnouncer;

	return Type.isFunction(announcer?.announce) ? announcer : null;
}

export function getAnnouncerWindow(currentWindow: Window = window): Window
{
	try
	{
		const topWindow = currentWindow.top;
		if (topWindow && topWindow !== currentWindow && getWindowAnnouncer(topWindow))
		{
			return topWindow;
		}
	}
	catch
	{
		// Cross-origin top window is not accessible.
	}

	return currentWindow;
}

function announce(text: string, politeness: Politeness): void
{
	if (!Type.isStringFilled(text) || text.trim() === '')
	{
		return;
	}

	const targetWindow = getAnnouncerWindow();
	const announcer = getWindowAnnouncer(targetWindow) ?? LiveAnnouncer;

	announcer.announce(text, politeness);
}

export function announceValue(text: string): void
{
	announce(text, 'polite');
}

export function announceError(text: string): void
{
	if (!Type.isStringFilled(text) || text.trim() === '')
	{
		return;
	}

	announce(Loc.getMessage('SALESCENTER_A11Y_ERROR_ARIA', { '#ERROR#': text }), 'assertive');
}

export function announceResult(text: string): void
{
	announce(text, 'polite');
}

export { withDialogDefaults, withMenuDefaults, bindMenuButton } from './popup-defaults';
