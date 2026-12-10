export const restoreFocus = (element: ?Element, fallback: ?HTMLElement): void => {
	if (element && element !== document.body && element.isConnected)
	{
		element.focus();

		return;
	}

	fallback?.focus();
};
