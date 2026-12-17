import { Event } from 'main.core';

import { resolvePortalCheckoutUrl } from './checkout-url';

const EMBED_CLOSE_MESSAGE_TYPE = 'vibe:embed-close';
const EMBED_TARIFF_MESSAGE_TYPE = 'vibe:open-tariff';
const EMBED_TARIFF_ACK_MESSAGE_TYPE = 'vibe:open-tariff-ack';
const TARIFF_SLIDER_URL = '/settings/license_all.php';
const EMBED_CAPABILITIES_MESSAGE_TYPE = 'vibe:capabilities';
const EMBED_CAPABILITIES_ACK_MESSAGE_TYPE = 'vibe:capabilities-ack';
// the frame detects the module version by this ack, so features are only ever appended
const EMBED_FEATURES = ['open-checkout'];
const EMBED_CHECKOUT_MESSAGE_TYPE = 'vibe:open-checkout';
const EMBED_CHECKOUT_RESULT_MESSAGE_TYPE = 'vibe:open-checkout-result';
const EMBED_CHECKOUT_CLOSED_MESSAGE_TYPE = 'vibe:checkout-closed';

export function listenEmbedMessages(
	sliderId: string,
	allowedOrigin: string | null,
	getFrameWindow: () => Window | null | undefined,
	portalOrigin: string = window.location.origin,
): () => void
{
	let disposed = false;

	const openCheckout = (href: string) => {
		BX.SidePanel.Instance.open(href, {
			cacheable: false,
			// the signed link must not reach the address bar, a reload would reopen the checkout without the embed
			allowChangeHistory: false,
			events: {
				onClose: () => {
					if (!disposed)
					{
						// the frame may have been remounted while the checkout was open
						getFrameWindow()?.postMessage({ type: EMBED_CHECKOUT_CLOSED_MESSAGE_TYPE }, allowedOrigin);
					}
				},
			},
		});
	};

	const handler = (event: MessageEvent) => {
		if (allowedOrigin === null || event.origin !== allowedOrigin)
		{
			return;
		}

		const frameWindow = getFrameWindow();
		if (!frameWindow || event.source !== frameWindow)
		{
			return;
		}

		const type = event.data?.type;
		if (type === EMBED_CLOSE_MESSAGE_TYPE)
		{
			BX.SidePanel.Instance.getSlider(sliderId)?.close();

			return;
		}

		if (type === EMBED_TARIFF_MESSAGE_TYPE)
		{
			BX.SidePanel.Instance.open(TARIFF_SLIDER_URL);
			// the frame falls back to a new tab unless it hears back, so an old module stays usable
			event.source?.postMessage({ type: EMBED_TARIFF_ACK_MESSAGE_TYPE }, allowedOrigin);

			return;
		}

		if (type === EMBED_CAPABILITIES_MESSAGE_TYPE)
		{
			event.source.postMessage(
				{ type: EMBED_CAPABILITIES_ACK_MESSAGE_TYPE, features: [...EMBED_FEATURES] },
				allowedOrigin,
			);

			return;
		}

		if (type === EMBED_CHECKOUT_MESSAGE_TYPE)
		{
			const href = resolvePortalCheckoutUrl(event.data.url, portalOrigin);
			if (href !== null)
			{
				// SidePanel itself refuses a second slider with the same url, so the reply does not depend on it
				openCheckout(href);
			}

			event.source.postMessage({ type: EMBED_CHECKOUT_RESULT_MESSAGE_TYPE, ok: href !== null }, allowedOrigin);
		}
	};

	Event.bind(window, 'message', handler);

	return () => {
		disposed = true;
		Event.unbind(window, 'message', handler);
	};
}
