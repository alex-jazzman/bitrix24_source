import { Event } from 'main.core';

const EMBED_CLOSE_MESSAGE_TYPE = 'vibe:embed-close';
const EMBED_TARIFF_MESSAGE_TYPE = 'vibe:open-tariff';
const EMBED_TARIFF_ACK_MESSAGE_TYPE = 'vibe:open-tariff-ack';
const TARIFF_SLIDER_URL = '/settings/license_all.php';

export function listenEmbedMessages(
	sliderId: string,
	allowedOrigin: string | null,
	getFrameWindow: () => Window | null | undefined,
): () => void
{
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
		}
	};

	Event.bind(window, 'message', handler);

	return () => Event.unbind(window, 'message', handler);
}
