import { Dom, Type } from 'main.core';

const HIDDEN_CLASS = 'ui-button-panel-wrapper-hide';

/**
 * Keeps the buttons of a hidden ui.button.panel out of the tab order and the accessibility tree.
 *
 * BX.UI.ButtonPanel hides the panel by a class that only makes it transparent, so its buttons
 * stay focusable. The panel fires no event on show and hide, so the inert state follows
 * the class of the container through a MutationObserver.
 */
export function makeButtonPanelAccessible(container: ?HTMLElement): void
{
	if (!Type.isDomNode(container))
	{
		return;
	}

	const syncInert = () => {
		container.toggleAttribute('inert', Dom.hasClass(container, HIDDEN_CLASS));
	};
	syncInert();

	(new MutationObserver(syncInert)).observe(container, { attributes: true, attributeFilter: ['class'] });
}

export function getButtonPanelContainer(): ?HTMLElement
{
	const container = BX.UI?.ButtonPanel?.getContainer?.();
	if (Type.isDomNode(container))
	{
		return container;
	}

	return document.getElementById('ui-button-panel-save')?.closest('.ui-button-panel-wrapper') ?? null;
}
