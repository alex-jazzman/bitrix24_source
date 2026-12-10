import { ComboVerdict, getReservedCombos, normalizeCombo } from 'bizprocdesigner.block-diagram';

import { CANVAS_NAVIGATION_COMBOS, RESERVED_EDITOR_COMBOS } from './action-catalog.ts';

// OS session/window commands are not assignable. Backspace remains the canvas deletion alias.
const SYSTEM_COMBOS = new Set([
	'backspace',
]);

const WINDOWS_SYSTEM_COMBOS = new Set([
	'alt+tab', 'alt+f4', 'alt+space', 'ctrl+alt+delete',
]);

const MAC_SYSTEM_COMBOS = new Set([
	'meta+tab', 'meta+space', 'meta+keyh', 'meta+keym', 'meta+keyq',
]);

const WINDOWS_BROWSER_COMBOS = new Set([
	'ctrl+tab', 'ctrl+shift+tab', 'ctrl+f4', 'ctrl+pageup', 'ctrl+pagedown',
	'ctrl+shift+keyw', 'shift+escape',
]);

const MAC_BROWSER_COMBOS = new Set([
	'shift+meta+keyw', 'alt+meta+arrowleft', 'alt+meta+arrowright',
	'f1', 'f5', 'f6', 'f7', 'f12',
]);

// Chrome forwards these commands to the page before running its own action.
const WINDOWS_INTERCEPTABLE_BROWSER_COMBOS = new Set([
	'ctrl+keyd', 'ctrl+keye', 'ctrl+keyf', 'ctrl+keyg', 'ctrl+keyh', 'ctrl+keyj',
	'ctrl+keyk', 'ctrl+keyl', 'ctrl+keyo', 'ctrl+keyp', 'ctrl+keyr', 'ctrl+keys',
	'ctrl+keyu', 'ctrl+digit0', 'ctrl+minus', 'ctrl+equal', 'ctrl+shift+minus',
	'ctrl+shift+equal', 'ctrl+shift+keya', 'ctrl+shift+keyb', 'ctrl+shift+keyc',
	'ctrl+shift+keyd', 'ctrl+shift+keyg', 'ctrl+shift+keyi', 'ctrl+shift+keyj',
	'ctrl+shift+keym', 'ctrl+shift+keyo', 'ctrl+shift+keyp', 'ctrl+shift+keyr',
	'ctrl+shift+delete',
	'ctrl+shift+pageup', 'ctrl+shift+pagedown',
	'alt+home', 'alt+keyd', 'alt+keye', 'alt+keyf', 'alt+arrowleft', 'alt+arrowright',
	'f1', 'f5', 'f6', 'f7', 'f12',
]);

const MAC_INTERCEPTABLE_BROWSER_COMBOS = new Set([
	'meta+keyf', 'meta+minus', 'meta+equal', 'shift+meta+equal',
]);

// The shared registry also reserves editor and OS keys, plus Ctrl+Q; none are browser shortcuts.
const NOT_BROWSER_COMBOS = new Set([
	'ctrl+keyq', 'backspace', 'alt+tab', 'alt+f4', 'meta+tab', 'meta+space',
]);

export function isReservedEditorCombo(combo, isMac)
{
	const key = combo.split('+').at(-1);
	if (
		RESERVED_EDITOR_COMBOS.includes(combo)
		|| CANVAS_NAVIGATION_COMBOS.includes(combo)
		|| SYSTEM_COMBOS.has(combo)
		|| (isMac ? MAC_SYSTEM_COMBOS : WINDOWS_SYSTEM_COMBOS).has(combo)
		|| isBrowserReservedCombo(combo, isMac)
		|| key === 'tab'
		|| key === 'escape'
	)
	{
		return true;
	}

	// On Windows the Meta modifier belongs to OS shortcuts; on macOS it is the browser's Command key.
	return !isMac && combo.split('+').includes('meta');
}

export function validateEditorCombo(combo, actionId, bindings, isMac)
{
	if (normalizeCombo(combo, isMac) !== combo || isReservedEditorCombo(combo, isMac))
	{
		return ComboVerdict.RESERVED;
	}

	for (const [occupantId, boundCombo] of bindings)
	{
		if (boundCombo === combo && occupantId !== actionId)
		{
			return ComboVerdict.OCCUPIED;
		}
	}

	return ComboVerdict.FREE;
}

export function isBrowserReservedCombo(combo, isMac)
{
	if (NOT_BROWSER_COMBOS.has(combo) || isInterceptableBrowserCombo(combo, isMac))
	{
		return false;
	}

	return getReservedCombos(isMac).has(combo)
		|| (isMac ? MAC_BROWSER_COMBOS : WINDOWS_BROWSER_COMBOS).has(combo)
		|| (isMac && /^meta\+digit[1-9]$/.test(combo));
}

export function isInterceptableBrowserCombo(combo, isMac)
{
	return isMac
		? MAC_INTERCEPTABLE_BROWSER_COMBOS.has(combo)
		: WINDOWS_INTERCEPTABLE_BROWSER_COMBOS.has(combo) || /^ctrl\+digit[1-9]$/.test(combo)
	;
}
