import { Event } from 'main.core';
import { FocusMonitor } from 'ui.a11y';

const focusVisibleAttribute = 'data-focus-visible';

type FocusVisibleHandlers = {
	focusIn: () => void,
	focusOut: () => void,
};

type FocusVisibleDirective = {
	mounted: (element: HTMLElement) => void,
	beforeUnmount: (element: HTMLElement) => void,
};

const handlersByElement: WeakMap<HTMLElement, FocusVisibleHandlers> = new WeakMap();

export const focusVisible: FocusVisibleDirective = {
	mounted(element: HTMLElement): void
	{
		const handlers: FocusVisibleHandlers = {
			focusIn: (): void => {
				if (FocusMonitor.Instance.getLastInputModality() === 'keyboard')
				{
					element.removeAttribute(focusVisibleAttribute);
				}
				else
				{
					element.setAttribute(focusVisibleAttribute, 'false');
				}
			},
			focusOut: (): void => element.removeAttribute(focusVisibleAttribute),
		};

		handlersByElement.set(element, handlers);
		Event.bind(element, 'focusin', handlers.focusIn);
		Event.bind(element, 'focusout', handlers.focusOut);
	},
	beforeUnmount(element: HTMLElement): void
	{
		const handlers = handlersByElement.get(element);
		if (handlers)
		{
			Event.unbind(element, 'focusin', handlers.focusIn);
			Event.unbind(element, 'focusout', handlers.focusOut);
			handlersByElement.delete(element);
		}

		element.removeAttribute(focusVisibleAttribute);
	},
};
