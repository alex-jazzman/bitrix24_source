import { Event, Type } from 'main.core';

import { type EmbeddedHost } from './embedded-host';

export const EVENT_BEFORE_PUBLICATION = 'BX.Landing.MarkupEditor:beforePublication';

type HostLike = Pick<EmbeddedHost, 'writeBeforeStep' | 'write' | 'hasUnwritten'>;

type PublicationListener = () => Promise<boolean>;

type EmitterLike = {
	subscribe: (eventName: string, listener: PublicationListener) => void,
	unsubscribe: (eventName: string, listener: PublicationListener) => void,
};

type RootWindow = Window & {
	BX?: { Event?: { EventEmitter?: EmitterLike } },
};

export type WritePointsOptions = {
	rootWindow: Window,
	previewWindow: Window,
	host: HostLike,
};

const getEmitter = (view: RootWindow): EmitterLike | null => {
	const emitter = view?.BX?.Event?.EventEmitter;
	if (Type.isNil(emitter) || !Type.isFunction(emitter.subscribe) || !Type.isFunction(emitter.unsubscribe))
	{
		return null;
	}

	return emitter;
};

/**
 * The actions of the person, besides a step of the history, that write the queue of the retouch editor:
 * a publication in the top window, ⌘S/Ctrl+S and a leave of the page.
 *
 * Each window has a core of its own: the publication is emitted in the top window, so it is listened to
 * through the core of the root window, not through the own one of the preview.
 */
export class WritePoints
{
	#rootWindow: RootWindow;
	#previewWindow: Window;
	#host: HostLike;
	#emitter: EmitterLike | null = null;
	#windows: Window[] = [];

	constructor(options: WritePointsOptions)
	{
		this.#rootWindow = options.rootWindow as RootWindow;
		this.#previewWindow = options.previewWindow;
		this.#host = options.host;
	}

	attach(): void
	{
		this.detach();

		this.#emitter = getEmitter(this.#rootWindow);
		this.#emitter?.subscribe(EVENT_BEFORE_PUBLICATION, this.#handlePublication);

		this.#windows = [...new Set([this.#rootWindow, this.#previewWindow])].filter((view) => Type.isObject(view));
		this.#windows.forEach((view) => {
			Event.bind(view.document, 'keydown', this.#handleKeyDown);
			Event.bind(view, 'beforeunload', this.#handleBeforeUnload);
		});
	}

	detach(): void
	{
		this.#emitter?.unsubscribe(EVENT_BEFORE_PUBLICATION, this.#handlePublication);
		this.#emitter = null;

		this.#windows.forEach((view) => {
			Event.unbind(view.document, 'keydown', this.#handleKeyDown);
			Event.unbind(view, 'beforeunload', this.#handleBeforeUnload);
		});
		this.#windows = [];
	}

	// the answer of the emitAsync of the top window: false holds the publication back
	#handlePublication = async (): Promise<boolean> => {
		try
		{
			return (await this.#host.writeBeforeStep()).ok;
		}
		catch (error)
		{
			console.error('landing.markup-editor: the queue was not written before the publication', error);

			return false;
		}
	};

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (!this.#isSaveKey(event))
		{
			return;
		}

		event.preventDefault();
		this.#host.write();
	};

	// the browser asks the person before the leave; the write started here may finish before the answer
	#handleBeforeUnload = (event: BeforeUnloadEvent): void => {
		if (!this.#host.hasUnwritten())
		{
			return;
		}

		this.#host.write();
		event.preventDefault();
		// eslint-disable-next-line no-param-reassign
		event.returnValue = '';
	};

	// ⌘ on the platforms of Apple, Ctrl on all others (Windows, Linux); the code keeps the key of another layout.
	// With Shift or Alt it is another shortcut: it is left to the browser
	#isSaveKey(event: KeyboardEvent): boolean
	{
		const isSKey = event.code === 'KeyS' || String(event.key).toLowerCase() === 's';
		if (!isSKey || event.shiftKey || event.altKey)
		{
			return false;
		}

		const userAgent = String(this.#rootWindow?.navigator?.userAgent ?? '');

		return /mac|iphone|ipad|ipod/i.test(userAgent) ? event.metaKey : event.ctrlKey;
	}
}
