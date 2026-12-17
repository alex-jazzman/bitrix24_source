import { Popup } from 'main.popup';

import { WebViewer, type WebViewerOptions } from './feature/web-viewer';
import { type RawCard } from './model/web-contract';

import { Analytic } from './analytic';

export class AnnualSummary
{
	#analytic: Analytic | null = null;
	#webViewer: WebViewer | null = null;
	#webPopup: Popup | null = null;
	#initiator: HTMLElement | null = null;
	#requestedInitiator: HTMLElement | null = null;

	constructor(
		cards: RawCard[],
		options: WebViewerOptions & { initiator?: HTMLElement; section?: string; showOverlay?: boolean } = {},
	)
	{
		this.#requestedInitiator = options.initiator ?? null;
		if (!Array.isArray(cards) || cards.length === 0)
		{
			return;
		}

		this.#analytic = new Analytic({ section: options.section ?? 'auto' });
		this.#webViewer = new WebViewer(cards, {
			...options,
			analytic: this.#analytic,
			onCloseRequested: () => this.close(),
		});
		this.#webPopup = new Popup({
			content: this.#webViewer.getContent(),
			padding: 0,
			contentPadding: 0,
			className: 'intranet-annual-summary-web-popup',
			fixed: true,
			role: 'presentation',
			focusTrap: false,
			closeByEsc: false,
			overlay: options.showOverlay === false ? false : { opacity: 100, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
			events: {
				onShow: () => this.#webViewer?.open(this.#initiator),
				onClose: () => this.#webViewer?.close(),
			},
		});
	}

	close(): void
	{
		this.#webPopup?.close();
	}

	show(): void
	{
		if (this.#webPopup && !this.#webPopup.isShown())
		{
			this.#initiator = this.#requestedInitiator
				?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
			;
			this.#webPopup.show();
		}
	}

	subscribe(eventName: string, callback: Parameters<Popup['subscribe']>[1]): void
	{
		this.#webPopup?.subscribe(eventName, callback);
	}

	next(): void
	{
		this.#webViewer?.next();
	}

	previous(): void
	{
		this.#webViewer?.previous();
	}
}
