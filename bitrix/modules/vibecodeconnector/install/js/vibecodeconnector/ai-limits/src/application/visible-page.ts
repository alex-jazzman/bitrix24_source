import { Event, ready } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { SidePanel, type Slider } from 'main.sidepanel';

type Disposer = () => void;

export function getPageSlider(container: HTMLElement): Slider | null
{
	return SidePanel.Instance.getSliderByWindow(container.ownerDocument.defaultView ?? window);
}

export function observeVisiblePage(
	container: HTMLElement,
	slider: Slider | null,
	onVisible: () => void,
	onDispose: Disposer,
): { mount: (render: () => void) => void; dispose: Disposer }
{
	const pageDocument = container.ownerDocument;
	const pageWindow = pageDocument.defaultView ?? window;
	let mounted = false;
	let disposed = false;
	const show = () => {
		if (disposed || !mounted || !container.isConnected || pageDocument.visibilityState !== 'visible')
		{
			return;
		}

		if (slider)
		{
			// isOpen() becomes true before the opening animation completes.
			const overlayClasses = slider.getOverlay().classList;
			if (!slider.isOpen() || !overlayClasses.contains('--open') || overlayClasses.contains('--opening'))
			{
				return;
			}
		}

		onVisible();
	};

	const dispose = () => {
		if (disposed)
		{
			return;
		}

		disposed = true;
		Event.unbind(pageWindow, 'pagehide', dispose);
		Event.unbind(pageDocument, 'visibilitychange', show);
		if (slider)
		{
			EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onOpenComplete', show);
			EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onCloseComplete', dispose);
			EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onDestroy', dispose);
		}
		onDispose();
	};

	Event.bind(pageWindow, 'pagehide', dispose);
	Event.bind(pageDocument, 'visibilitychange', show);
	if (slider)
	{
		EventEmitter.subscribe(slider, 'SidePanel.Slider:onOpenComplete', show);
		EventEmitter.subscribe(slider, 'SidePanel.Slider:onCloseComplete', dispose);
		EventEmitter.subscribe(slider, 'SidePanel.Slider:onDestroy', dispose);
	}

	return {
		mount: (render) => {
			ready(() => {
				if (!disposed)
				{
					render();
					mounted = true;
					show();
				}
			});
		},
		dispose,
	};
}
