import { Type } from 'main.core';

import { getEditorActionCatalog } from './action-catalog.ts';
import { isInterceptableBrowserCombo } from './combo-policy';

export function registerBrowserOverrideGuard(inputState, hotkeysStore)
{
	return getEditorActionCatalog(hotkeysStore.isMac)
		.filter((action) => action.isReassignable)
		.map((action) => inputState.onAction(action.id, (event: KeyboardEvent): void => {
			const combo = hotkeysStore.effectiveOverrides[action.id];
			if (Type.isStringFilled(combo) && isInterceptableBrowserCombo(combo, hotkeysStore.isMac))
			{
				event.preventDefault();
			}
		}, { allowInInputs: true, preventDefault: false }));
}
