import { Type } from 'main.core';

/** Isolates the site template's undeclared right-panel API. */
const PANEL_GETTER = 'getRightPanelAiChat';

const EXPAND_EVENT = 'onExpand';
const COLLAPSE_EVENT = 'onCollapse';

const EXPAND_TIMEOUT = 3000;

export const PanelOutcome = Object.freeze({
	NoSurface: 'no_surface',
	Shown: 'shown',
	PanelFailed: 'panel_failed',
});

export type RightPanelSurface = {
	isExpanded: () => boolean,
	preload: () => Promise<unknown>,
	expand: (params: { chatId: number }) => void,
	subscribeOnce: (eventName: string, listener: () => void) => unknown,
	unsubscribe: (eventName: string, listener: () => void) => unknown,
};

const isSurface = (candidate: unknown): boolean => {
	if (!Type.isObject(candidate))
	{
		return false;
	}

	const surface = candidate as { [key: string]: unknown };

	return Type.isFunction(surface.isExpanded)
		&& Type.isFunction(surface.preload)
		&& Type.isFunction(surface.expand)
		&& Type.isFunction(surface.subscribeOnce)
		&& Type.isFunction(surface.unsubscribe)
	;
};

type TemplateHost = {
	BX?: { Intranet?: { Bitrix24?: { Template?: unknown } } },
};

const readSurface = (host: TemplateHost): RightPanelSurface | null => {
	try
	{
		const template = host.BX?.Intranet?.Bitrix24?.Template as { [key: string]: unknown } | undefined;
		if (!Type.isObject(template) || !Type.isFunction(template[PANEL_GETTER]))
		{
			return null;
		}

		const surface = (template[PANEL_GETTER] as () => unknown).call(template);

		return isSurface(surface) ? surface as RightPanelSurface : null;
	}
	catch
	{
		return null;
	}
};

const readTop = (host: Window): TemplateHost | null => {
	try
	{
		return host.top as TemplateHost | null;
	}
	catch
	{
		return null;
	}
};

/**
 * The section opens in a slider frame, where the site template is absent:
 * the chat column belongs to the portal page around it.
 */
export const resolveSurface = (host: Window = window): RightPanelSurface | null => {
	const top = readTop(host);
	const fromTop = top === null ? null : readSurface(top);

	return fromTop ?? readSurface(host as TemplateHost);
};

export class RightPanel
{
	#surface: RightPanelSurface | null;
	#preloadPromise: Promise<unknown> | null = null;

	constructor(surface: RightPanelSurface | null = resolveSurface())
	{
		this.#surface = surface;
	}

	hasSurface(): boolean
	{
		return this.#surface !== null;
	}

	/** Returns the release of the listener. */
	onCollapse(listener: () => void): () => void
	{
		const surface = this.#surface;
		if (surface === null)
		{
			return (): void => {};
		}

		try
		{
			surface.subscribeOnce(COLLAPSE_EVENT, listener);
		}
		catch
		{
			return (): void => {};
		}

		return (): void => {
			try
			{
				surface.unsubscribe(COLLAPSE_EVENT, listener);
			}
			catch
			{
				// A foreign surface may already be gone with the page around the slider.
			}
		};
	}

	preload(): void
	{
		if (this.#surface === null)
		{
			return;
		}

		try
		{
			this.#preloadPromise = Promise.resolve(this.#surface.preload());
		}
		catch (error)
		{
			this.#preloadPromise = Promise.reject(error);
		}

		// Handle rejection until show() consumes the preload result.
		this.#preloadPromise.catch((): void => {});
	}

	async show(chatId: number): Promise<string>
	{
		const surface = this.#surface;
		if (surface === null)
		{
			return PanelOutcome.NoSurface;
		}

		try
		{
			if (surface.isExpanded())
			{
				await this.#preloadPromise;

				if (surface.isExpanded())
				{
					// An expanded panel switches dialogs without emitting onExpand.
					surface.expand({ chatId });

					return PanelOutcome.Shown;
				}
			}

			return await this.#waitForExpand(surface, chatId);
		}
		catch
		{
			return PanelOutcome.PanelFailed;
		}
	}

	#waitForExpand(surface: RightPanelSurface, chatId: number): Promise<string>
	{
		return new Promise((resolve): void => {
			let listener: (() => void) | null = null;
			let timeoutId: number | null = null;

			const finish = (outcome: string): void => {
				if (timeoutId !== null)
				{
					clearTimeout(timeoutId);
					timeoutId = null;
				}

				if (listener !== null)
				{
					try
					{
						surface.unsubscribe(EXPAND_EVENT, listener);
					}
					catch
					{
						// The outcome must not depend on cleanup of a foreign surface.
					}
					listener = null;
				}

				resolve(outcome);
			};

			listener = (): void => {
				finish(PanelOutcome.Shown);
			};

			try
			{
				// Subscribe before expand(): the event may be synchronous.
				surface.subscribeOnce(EXPAND_EVENT, listener);
				timeoutId = setTimeout((): void => {
					finish(PanelOutcome.PanelFailed);
				}, EXPAND_TIMEOUT);

				surface.expand({ chatId });
			}
			catch
			{
				finish(PanelOutcome.PanelFailed);
			}
		});
	}
}
