import { HighContrastContext } from './context';

// The server hook is checked before main.core helpers are guaranteed to exist.
/* eslint-disable @bitrix24/bitrix24-rules/no-classlist */
// The full document carries the hook on <html>; the slider wrapper needs an
// explicit server marker. A late API load has neither until POST is confirmed.
if (document.currentScript?.dataset.hcServerEnabled === 'true'
	|| document.documentElement.classList.contains('--ui-context-high-contrast'))
{
	HighContrastContext.apply();
}

export { HighContrastContext };
