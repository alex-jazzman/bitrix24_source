/**
 * Hint Vue directive
 *
 * @package bitrix
 * @subpackage ui
 * @copyright 2001-2025 Bitrix
 */

/*
	<span v-hint="$Bitrix.Loc.getMessage('HINT_HTML')" data-hint-html>Html code</span>
	<span v-hint="{text: 'Text node'}">Plain text</span>
	<span v-hint="{html: '<b>Html</b> code'}">Html code</span>
	<span v-hint="{text: 'Custom position top and light mode', position: 'top', popupOptions: {darkMode: false}}">
		Text top on light panel
	</span>
	<span v-hint="{text: 'Hint text <a>More</a>', interactivity: true}">Hint with clickable link</span>
*/

import { Event, Type } from 'main.core';
import 'ui.hint';

import { tooltip, type HintParams } from './tooltip';
export type { HintParams };

// A falsy value removes the hint from the element
export type HintValue = string | HintParams | (() => string | HintParams) | false | null | undefined;

type HintSource = Exclude<HintValue, false | null | undefined>;

type HintState = {
	params: HintSource,
	hovered: boolean,
	focused: boolean,
};

type HintBinding = {
	params: HintSource,
	handlers: Record<string, () => void>,
	state: HintState,
};

const handlersMap: WeakMap<HTMLElement, HintBinding> = new WeakMap();
let activeElement: HTMLElement | null = null;
let showTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingElement: HTMLElement | null = null;

export const hint = {
	mounted(element: HTMLElement, { value }: { value: HintValue }): void
	{
		updateEvents(element, value);
	},
	updated(element: HTMLElement, { value }: { value: HintValue }): void
	{
		updateEvents(element, value);
	},
	beforeUnmount(element: HTMLElement): void
	{
		unbindEvents(element);
	},
};

function updateEvents(element: HTMLElement, params: HintValue): void
{
	const binding = handlersMap.get(element);
	if (binding?.params === params)
	{
		return;
	}

	if (binding && params)
	{
		binding.params = params;
		binding.state.params = params;
		const isShown = activeElement === element || pendingElement === element;
		if (isShown && !hasContent(getParams(params)))
		{
			hideTooltip(element);
		}

		return;
	}

	if (binding)
	{
		unbindEvents(element);
	}

	if (params)
	{
		const state: HintState = { params, hovered: false, focused: false };
		const handlers: Record<string, () => void> = {
			mouseenter: () => {
				state.hovered = true;
				scheduleTooltip(element, getParams(state.params));
			},
			mouseleave: () => {
				state.hovered = false;
				if (!state.focused)
				{
					hideTooltip(element, hasInteractivity(getParams(state.params)));
				}
			},
			focus: () => {
				state.focused = true;
				scheduleTooltip(element, getParams(state.params));
			},
			blur: () => {
				state.focused = false;
				if (!state.hovered)
				{
					hideTooltip(element);
				}
			},
			click: () => hideTooltip(element),
		};
		handlersMap.set(element, { params, handlers, state });

		Object.entries(handlers).forEach(([event, handler]) => Event.bind(element, event, handler));
	}
}

function unbindEvents(element: HTMLElement): void
{
	if (pendingElement === element)
	{
		clearTimeouts();
	}

	if (activeElement === element)
	{
		hideTooltip(element);
	}

	Object.entries(handlersMap.get(element)?.handlers ?? {})
		.forEach(([event, handler]) => Event.unbind(element, event, handler));
	handlersMap.delete(element);
}

function scheduleTooltip(element: HTMLElement, params: HintParams | string): void
{
	if (activeElement === element || pendingElement === element || !hasContent(params))
	{
		return;
	}

	clearTimeouts();
	pendingElement = element;
	showTimeout = setTimeout(() => {
		if (pendingElement === element && handlersMap.has(element))
		{
			showTooltip(element, params);
		}
	}, (Type.isString(params) ? undefined : params.timeout) ?? 0);
}

function showTooltip(element: HTMLElement, params: HintParams | string): void
{
	clearTimeouts();
	activeElement = element;
	tooltip.show(element, params, () => {
		if (activeElement === element)
		{
			activeElement = null;
		}
	});
}

function hideTooltip(element: HTMLElement, isInteractive: boolean = false): void
{
	if (pendingElement === element)
	{
		clearTimeouts();
	}

	if (activeElement !== element)
	{
		return;
	}

	activeElement = null;
	tooltip.hide(isInteractive);
}

function clearTimeouts(): void
{
	clearTimeout(showTimeout ?? undefined);
	showTimeout = null;
	pendingElement = null;
}

function getParams(value: HintSource): HintParams | string
{
	return Type.isFunction(value) ? value() : value;
}

// The tooltip shows text, html, popupOptions.content or a DOM node given as the value itself;
// params without any of them would open an empty popup
function hasContent(params: HintParams | string): boolean
{
	if (Type.isString(params) || Type.isDomNode(params))
	{
		return Boolean(params);
	}

	return Boolean(params.text || params.html || params.popupOptions?.content);
}

function hasInteractivity(params: HintParams | string): boolean
{
	return !Type.isString(params) && Boolean(params.interactivity);
}
