import type {History} from '../history';

/**
 * Calls on update history stack
 * @param {History} history
 * @param {{stepCancelled: boolean}} [details] - stepCancelled: the step ended and did not move the stack
 * @return {Promise<History>}
 */
export default function onUpdate(history: History, details: ?{stepCancelled: boolean}): Promise<History>
{
	const rootWindow = BX.Landing.PageObject.getRootWindow();
	BX.onCustomEvent(rootWindow.window, 'BX.Landing.History:update', [history, details]);

	return Promise.resolve(history);
}