import { loadEmbedLayout } from './embed-layout';
import { listenEmbedMessages } from './embed-messages';
import { EmbedView } from './embed-view';

export type EmbedSliderParams = {
	view: string,
	sliderId: string,
	title: string,
	loadErrorMessage: string,
	allowedOrigin?: string | null,
	initialPrompt?: string,
	onOpened?: () => void,
	onClose?: () => void,
};

export function openEmbedSlider(params: EmbedSliderParams): boolean
{
	const { view, sliderId, title, loadErrorMessage, allowedOrigin, initialPrompt, onOpened, onClose } = params;

	if (BX.SidePanel.Instance.getSlider(sliderId) !== null)
	{
		return true;
	}

	const embedView = new EmbedView(loadErrorMessage);
	const layoutPromise = loadEmbedLayout(view, initialPrompt);
	layoutPromise.catch(() => {});

	let hasOpened = false;
	let isClosed = false;
	let unlisten = null;

	const listen = (origin: string | null) => {
		unlisten = listenEmbedMessages(sliderId, origin, () => embedView.getFrameWindow());
	};

	if (allowedOrigin === undefined)
	{
		layoutPromise
			.then((layout) => {
				if (!isClosed && layout.origin !== '')
				{
					listen(layout.origin);
				}
			})
			.catch(() => {});
	}
	else
	{
		listen(allowedOrigin);
	}

	const opened = BX.SidePanel.Instance.open(sliderId, {
		title,
		cacheable: false,
		allowChangeHistory: false,
		contentCallback: () => embedView.getContainer(),
		events: {
			onOpenComplete: () => {
				if (!isClosed && !hasOpened)
				{
					hasOpened = true;
					onOpened?.();
				}
			},
			onLoad: () => {
				layoutPromise
					.then(({ html }) => embedView.mountLayout(html))
					.catch(() => embedView.showLoadError());
			},
			onClose: () => {
				isClosed = true;
				unlisten?.();
				onClose?.();
			},
		},
	});

	if (!opened)
	{
		isClosed = true;
		unlisten?.();

		return false;
	}

	return true;
}
