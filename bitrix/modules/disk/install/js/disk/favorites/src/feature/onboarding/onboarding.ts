import { Type } from 'main.core';

import {
	OnboardingHint,
	type HintAnnouncer,
	type HintPopupManager,
} from '../../component/onboarding-hint/onboarding-hint';

export type OnboardingService = {
	completeOnboarding(): Promise<void>,
};

/**
 * BX.UI.BannerDispatcher.normal of ui.banner-dispatcher; the application passes it in.
 */
export type OnboardingQueue = {
	toQueue(launch: (onDone: () => void) => Object): void,
};

export type ShowOnboardingOptions = {
	anchorSelector: string,
	service: OnboardingService,
	queue: OnboardingQueue,
	popupManager: HintPopupManager,
	announcer: HintAnnouncer,
};

const FILTER_SEARCH_SELECTOR = '.main-ui-filter-search-filter';

// The body is where the focus rests when nothing has it: there is nothing to return to there.
function capturePreviousFocus(): HTMLElement | null
{
	const active = document.activeElement;
	if (!(active instanceof HTMLElement) || active === document.body || active === document.documentElement)
	{
		return null;
	}

	return active;
}

function tryFocus(element: HTMLElement | null): boolean
{
	if (!element || !element.isConnected)
	{
		return false;
	}

	element.focus();

	return document.activeElement === element;
}

function restoreFocus(previous: HTMLElement | null): void
{
	if (!tryFocus(previous))
	{
		tryFocus(document.querySelector<HTMLElement>(FILTER_SEARCH_SELECTOR));
	}
}

/**
 * The hint of the favorites, put into the queue of banners. The fact of the hint is kept only when it is closed:
 * a hint shown and left open comes back on the next entry.
 */
export function showOnboarding(options: ShowOnboardingOptions): void
{
	options.queue.toQueue((onDone: () => void): Object => {
		const anchor = document.querySelector<HTMLElement>(options.anchorSelector);
		if (!Type.isDomNode(anchor))
		{
			onDone();

			// ui.auto-launch types the callback as `(done) => {}` and discards what it returns.
			return {};
		}

		const previousFocus = capturePreviousFocus();
		let isClosed = false;

		const hint = new OnboardingHint({
			bindElement: anchor,
			popupManager: options.popupManager,
			announcer: options.announcer,
			onClose: (): void => {
				if (isClosed)
				{
					return;
				}

				isClosed = true;
				restoreFocus(previousFocus);
				// A fact the server has not kept only brings the hint back on the next entry.
				options.service.completeOnboarding().catch(() => {});
				onDone();
			},
		});

		hint.show();

		return {};
	});
}
