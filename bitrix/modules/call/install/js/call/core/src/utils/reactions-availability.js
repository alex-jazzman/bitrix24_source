import { Type } from 'main.core';

import { BitrixCall } from '../engine/bitrix_call';
import { BitrixCallLegacy } from '../engine/bitrix_call_legacy';
import { Provider } from '../engine/engine';
import { PlainCall } from '../engine/plain_call';
import { ServerPlainCall } from '../engine/server_plain_call';

/**
 * The engine class a new call of this provider gets, mirroring the call factories of both engines.
 * Null for a provider neither engine creates.
 */
export function resolveCallEngineClass(provider, isLegacyCall)
{
	if (provider === Provider.Plain)
	{
		return isLegacyCall ? PlainCall : ServerPlainCall;
	}

	if (provider === Provider.Bitrix)
	{
		return isLegacyCall ? BitrixCallLegacy : BitrixCall;
	}

	return null;
}

/**
 * Reactions need the flag and an engine that implements `sendReaction`. The call is asked first; before it
 * exists, the class of the engine it is going to get. Knowing neither, the click path asks again.
 */
export function areReactionsAvailable({ enabled, call = null, engineClass = null })
{
	if (enabled !== true)
	{
		return false;
	}

	if (call)
	{
		return Type.isFunction(call.sendReaction);
	}

	if (engineClass)
	{
		return Type.isFunction(engineClass.prototype?.sendReaction);
	}

	return true;
}

/**
 * Brings the reactions button of a window that outlived a change of its call in line with the new engine.
 * The bundle is loaded before the button is shown: it also carries the display side of incoming reactions.
 */
export async function syncReactionsButton({ getViewPort, isAvailable, loadExtension })
{
	const viewPort = getViewPort();
	if (!viewPort)
	{
		return;
	}

	if (!isAvailable())
	{
		viewPort.hideButtons(['reactions']);

		return;
	}

	const extension = await loadExtension();

	// the window or its call may have changed while the bundle was loading
	if (!extension || getViewPort() !== viewPort || !isAvailable())
	{
		return;
	}

	viewPort.showButtons(['reactions']);
}

/**
 * The click path of the reactions button. The very first opening waits for the preloaded quick list, and
 * the window can leave while it waits: a picker opened afterwards hangs over the portal with the panel
 * that owns it already gone, and nothing left to close it. The window is checked again on the way back,
 * the way the button sync checks it.
 */
export async function openReactionsPicker({ getViewPort, waitForQuickList = null, getPicker })
{
	const viewPort = getViewPort();
	if (!viewPort)
	{
		return;
	}

	if (waitForQuickList)
	{
		await waitForQuickList();

		if (getViewPort() !== viewPort)
		{
			return;
		}
	}

	getPicker()?.toggle();
}
