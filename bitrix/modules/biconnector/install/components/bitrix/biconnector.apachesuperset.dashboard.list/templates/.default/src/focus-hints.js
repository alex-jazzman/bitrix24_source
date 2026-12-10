import { Type } from 'main.core';

/**
 * Brings the focus to the opener of a menu that took it away when it closed.
 * The check of the focus comes from biconnector.focus-keeper through the caller: the test page of a template
 * loads no extensions.
 */
export function bindMenuFocusReturn(
	popup: BX.Main.Popup,
	getOpener: () => ?HTMLElement,
	isFocusLost: (container: ?HTMLElement) => boolean,
): void
{
	popup.subscribe('onAfterClose', () => {
		if (!isFocusLost(popup.getPopupContainer()))
		{
			return;
		}

		const opener = getOpener();
		if (Type.isDomNode(opener) && opener.isConnected)
		{
			opener.focus({ preventScroll: true });
		}
	});
}
