import { Dom, Loc, Tag } from 'main.core';
import { Loader } from 'main.loader';
import { Popup } from 'main.popup';
import 'main.qrcode';

type QrWindow = Window & {
	QRCode: new (element: HTMLElement, options: { text: string, width: number, height: number }) => object,
};

export class ProvisioningPopup
{
	#popup: Popup | null = null;
	#content: HTMLElement | null = null;
	#qr: HTMLElement | null = null;
	#loader: Loader | null = null;
	#onClose: () => void;

	constructor(onClose: () => void)
	{
		this.#onClose = onClose;
	}

	showLoading(): void
	{
		this.destroy();
		const content: HTMLElement = Tag.render`<div class="intranet-otp-provisioning-popup__content"></div>`;
		this.#content = content;
		this.#appendCloseButton();
		this.#appendLayout();
		this.#popup = new Popup({
			className: 'intranet-otp-provisioning-popup',
			width: Math.min(700, Math.max(1, window.innerWidth - 32)),
			padding: 0,
			content,
			contentBackground: 'transparent',
			ariaLabel: Loc.getMessage('INTRANET_OTP_EXPORT_DIALOG_ARIA') ?? undefined,
			role: 'dialog',
			overlay: true,
			closeIcon: false,
			closeByEsc: true,
			cacheable: false,
			focusTrap: { initialFocus: 'button', restoreFocus: false },
			events: { onPopupClose: () => this.#onClose() },
		});
		Dom.attr(this.#popup.getPopupContainer(), 'aria-busy', 'true');
		this.#popup.show();
		Dom.attr(this.#qr, 'role', 'status');
		Dom.attr(this.#qr, 'aria-label', Loc.getMessage('INTRANET_OTP_EXPORT_LOADING'));
		this.#loader = new Loader({ target: this.#qr, size: 120, mode: 'inline' });
		this.#loader.show();
	}

	showQr(uri: string): void
	{
		if (this.#qr === null || this.#popup === null)
		{
			return;
		}

		this.#clearQr();
		const qr = this.#qr;
		Dom.attr(qr, 'role', 'img');
		Dom.attr(qr, 'aria-label', Loc.getMessage('INTRANET_OTP_EXPORT_QR_ARIA'));
		try
		{
			new (window as unknown as QrWindow).QRCode(qr, { text: uri, width: 230, height: 230 });
		}
		catch
		{
			this.#clearQr();
			throw new Error('Unable to render current OTP provisioning.');
		}
		finally
		{
			// The platform renderer adds the encoded URI as a tooltip.
			qr.removeAttribute('title');
		}
	}

	#appendLayout(): void
	{
		this.#qr = Tag.render`<div class="intranet-otp-provisioning-popup__qr"></div>`;
		const title = Tag.render`<div class="intranet-otp-provisioning-popup__title"></div>`;
		title.textContent = Loc.getMessage('INTRANET_OTP_EXPORT_DIALOG_TITLE') ?? null;
		const description = Tag.render`<div class="intranet-otp-provisioning-popup__description"></div>`;
		description.textContent = Loc.getMessage('INTRANET_OTP_EXPORT_DESCRIPTION') ?? null;
		const guide = Tag.render`
			<ol class="intranet-otp-provisioning-popup__guide">
				<li>${Loc.getMessage('INTRANET_OTP_EXPORT_STEP_1')}</li>
				<li>${Loc.getMessage('INTRANET_OTP_EXPORT_STEP_2')}</li>
				<li>${Loc.getMessage('INTRANET_OTP_EXPORT_STEP_3')}</li>
				<li>${Loc.getMessage('INTRANET_OTP_EXPORT_STEP_4')}</li>
			</ol>
		`;
		const panel = Tag.render`
			<div class="intranet-otp-provisioning-popup__panel">
				<div class="intranet-otp-provisioning-popup__qr-frame">${this.#qr}</div>
				${guide}
			</div>
		`;
		Dom.append(title, this.#content);
		Dom.append(Tag.render`<div class="intranet-otp-provisioning-popup__progress" aria-hidden="true"></div>`, this.#content);
		Dom.append(description, this.#content);
		Dom.append(panel, this.#content);
	}

	showError(): void
	{
		this.#clearQr();
		if (this.#qr !== null)
		{
			const error = Tag.render`<div role="alert"></div>`;
			error.textContent = Loc.getMessage('INTRANET_OTP_EXPORT_ERROR') ?? null;
			Dom.append(error, this.#qr);
		}
	}

	destroy(): void
	{
		this.#clearQr();
		if (this.#content !== null)
		{
			Dom.clean(this.#content);
		}

		const popup = this.#popup;
		this.#popup = null;
		this.#content = null;
		this.#qr = null;
		popup?.destroy();
	}

	#clearQr(): void
	{
		this.#loader?.destroy();
		this.#loader = null;
		if (this.#qr !== null)
		{
			Dom.clean(this.#qr);
			this.#qr.removeAttribute('title');
			this.#qr.removeAttribute('role');
			this.#qr.removeAttribute('aria-label');
		}

		if (this.#popup !== null)
		{
			this.#popup.getPopupContainer().removeAttribute('aria-busy');
		}
	}

	#appendCloseButton(): void
	{
		if (this.#content === null)
		{
			return;
		}

		const closeButton = Tag.render`
			<button
				type="button"
				class="intranet-otp-provisioning-popup__close"
				aria-label="${Loc.getMessage('INTRANET_OTP_EXPORT_CLOSE')}"
				onclick="${() => this.#popup?.close()}"
			>
				<span aria-hidden="true">×</span>
			</button>
		`;
		Dom.append(closeButton, this.#content);
	}
}
