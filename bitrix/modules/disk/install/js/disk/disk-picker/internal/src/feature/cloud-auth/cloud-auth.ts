import { Event, Reflection, Type } from 'main.core';

// The portal's sign-in page of a drive returns to BACKURL `#external-auth-<result>` in the
// window that opened it. The hash is left in the address: other widgets of the page read it too.
const AUTH_SIGNAL = /external-auth-(\w+)/;
const POPUP_WIDTH = 1030;
const POPUP_HEIGHT = 700;
const CLOSED_POLL_MS = 500;

type PopupUtil = {
	popup?: (url: string, width: number, height: number) => Window | null,
};

let currentWatch: AuthWatch | null = null;

function openPopup(authUrl: string): Window | null
{
	const util = Reflection.getClass('BX.util') as PopupUtil | null;
	if (!util || !Type.isFunction(util.popup))
	{
		return null;
	}

	return util.popup(authUrl, POPUP_WIDTH, POPUP_HEIGHT) ?? null;
}

function hasSignal(hash: string): boolean
{
	return AUTH_SIGNAL.test(hash);
}

class AuthWatch
{
	#popup: Window;
	#onSuccess: () => void;
	#initialHash: string;
	#timer: ReturnType<typeof setInterval> | null = null;
	#onHashChange: () => void;

	constructor(popup: Window, onSuccess: () => void)
	{
		this.#popup = popup;
		this.#onSuccess = onSuccess;
		this.#initialHash = window.location.hash;
		this.#onHashChange = () => {
			if (hasSignal(window.location.hash))
			{
				this.#succeed();
			}
		};
		Event.bind(window, 'hashchange', this.#onHashChange);
		this.#timer = setInterval(() => this.#checkClosed(), CLOSED_POLL_MS);
	}

	dispose(): void
	{
		Event.unbind(window, 'hashchange', this.#onHashChange);
		if (this.#timer !== null)
		{
			clearInterval(this.#timer);
			this.#timer = null;
		}

		if (currentWatch === this)
		{
			currentWatch = null;
		}
	}

	#succeed(): void
	{
		this.dispose();
		this.#onSuccess();
	}

	// The window may close before its hashchange reaches this page, so the hash is
	// compared once more when it is gone.
	#checkClosed(): void
	{
		if (!this.#popup.closed)
		{
			return;
		}

		const hash = window.location.hash;
		if (hash !== this.#initialHash && hasSignal(hash))
		{
			this.#succeed();

			return;
		}

		this.dispose();
	}
}

export function disposeCloudAuth(): void
{
	currentWatch?.dispose();
	currentWatch = null;
}

// Opens the sign-in window of a drive and waits for its signal without closing the picker.
// A window closed with no signal, or one the browser blocked, leaves everything as it was.
export function startCloudAuth(authUrl: string, onSuccess: () => void): void
{
	disposeCloudAuth();

	const popup = openPopup(authUrl);
	if (popup === null)
	{
		return;
	}

	currentWatch = new AuthWatch(popup, onSuccess);
}
