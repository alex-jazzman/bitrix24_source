import { ajax as Ajax, Dom, Type, Tag, Loc, Extension } from 'main.core';
import { Loader } from 'main.loader';
import { Popup, type PopupOptions } from 'main.popup';
import 'main.qrcode';
import 'ui.design-tokens';
import 'ui.fonts.opensans';
import 'ui.icon-set.main';

import { PullClient } from 'pull.client';

import {
	type QrAuthorizationOptions,
	type QrAuthorizationPayload,
	type QrAuthorizationPopupOptions,
	type QrAuthorizationRequestData,
	type QrAuthorizationText,
} from './types';

import './css/style.css';

export type {
	QrAuthorizationOptions,
	QrAuthorizationPayload,
	QrAuthorizationPopupOptions,
	QrAuthorizationRequestData,
	QrAuthorizationText,
} from './types';

const DEFAULT_TTL = 60;

// The scan event names the hash it consumed; the code that was on screen a moment before the last
// reissue may still be the one the person scanned.
const KEPT_ISSUED_LINKS = 2;

export class QrAuthorization
{
	declare title: QrAuthorizationText | null;
	declare content: string | null;
	declare bottomText: QrAuthorizationText | null | undefined;
	declare qr: string | null;
	declare popupParam: QrAuthorizationPopupOptions | null;
	declare showFishingWarning: boolean;
	declare showBottom: boolean;
	declare helpLink: string | null;
	declare helpCode: string | number | null;
	declare intent: string;
	declare payload: QrAuthorizationPayload | null;
	declare popup: Popup | null;
	declare loader: Loader | null;
	declare ttl: number;
	declare ttlInterval: ReturnType<typeof setInterval> | null;
	declare qrNode: HTMLElement | null;
	declare successNode: HTMLElement | null;
	declare loadingNode: HTMLElement | null;
	declare isSubscribe: boolean;
	declare isOpen: boolean;
	declare unsubscribe: (() => void) | null;
	declare issuedLinks: string[];
	declare isScanned: boolean;

	constructor(options: QrAuthorizationOptions = {})
	{
		this.title = options.title || null;
		this.content = options.content || null;
		this.bottomText = options.bottomText || Loc.getMessage('UI_QR_AUTHORIZE_TAKE_CODE');
		this.showFishingWarning = options.showFishingWarning ?? false;
		this.showBottom = options.showBottom ?? true;
		this.helpLink = options.helpLink || null;
		this.helpCode = options.helpCode || null;
		this.qr = options.qr || null;
		this.popupParam = options.popupParam || null;
		this.intent = options.intent || 'calendar';
		this.payload = options.payload || null;
		this.popup = null;
		this.loader = null;
		this.ttl = QrAuthorization.normalizeTtl(Extension.getSettings('ui.qrauthorization').get('ttl', 60));
		this.ttlInterval = null;

		this.qrNode = null;
		this.successNode = null;
		this.loadingNode = null;

		this.isSubscribe = false;
		this.isOpen = false;
		this.unsubscribe = null;
		this.issuedLinks = [];
		this.isScanned = false;
	}

	// The option comes from the portal settings as a string and may be empty or zero: a zero period
	// would turn the reissue timer into a flood of requests.
	static normalizeTtl(value: unknown): number
	{
		const ttl = Number.parseInt(String(value ?? ''), 10);

		return Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_TTL;
	}

	createQrCodeImage(): void
	{
		if (this.isScanned)
		{
			return;
		}

		Dom.clean(this.getQrNode());
		const QRCode = Reflect.get(window, 'QRCode');

		if (Type.isString(this.qr))
		{
			this.clean();
			new QRCode(this.getQrNode(), {
				text: this.qr,
				width: 180,
				height: 180,
			});

			return;
		}

		this.loading();
		Ajax.runAction('mobile.deeplink.get', {
			data: this.getRequestData(),
		})
			.then((response: { data?: { link?: string } }) => {
				// The scan may land while this request is on the wire. The code it brings back was issued
				// after the scan, so it carries the payload away from the code the person entered by.
				if (this.isScanned)
				{
					return;
				}

				const link = response.data?.link;
				if (link)
				{
					this.issuedLinks = [...this.issuedLinks, link].slice(-KEPT_ISSUED_LINKS);
					this.clean();
					new QRCode(this.getQrNode(), {
						text: link,
						width: 180,
						height: 180,
					});

					// A response that lands after the popup was closed must not listen again: nothing would
					// release that subscription until the next close.
					if (this.isOpen)
					{
						this.subscribe();
					}
				}
			})
			.catch(() => {});
	}

	// The code is reissued on a timer, and every reissue invalidates the previous one, so the payload
	// has to travel with each request - not only with the first one.
	getRequestData(): QrAuthorizationRequestData
	{
		const data: QrAuthorizationRequestData = {
			intent: this.intent,
			ttl: this.ttl,
		};

		if (this.payload)
		{
			data.payload = this.payload;
		}

		return data;
	}

	subscribe(): void
	{
		if (this.isSubscribe)
		{
			return;
		}

		const PULL = Reflect.get(window, 'BX').PULL as PullClient | undefined;
		if (PULL)
		{
			this.isSubscribe = true;
			const unsubscribe = PULL.subscribe({
				type: PullClient.SubscriptionType.Server,
				moduleId: 'mobile',
				command: 'onDeeplinkShouldRefresh',
				callback: (params: { previous_hash?: unknown } = {}) => {
					if (this.isOwnHash(params.previous_hash))
					{
						this.success();
					}
				},
			});
			this.unsubscribe = () => {
				unsubscribe();
			};
		}
	}

	stopListening(): void
	{
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.isSubscribe = false;
	}

	// The event comes for any one-time sign-in hash of the user - another QR code, a link from a
	// letter - so only the hash of a code issued here means this code was scanned. A server that does
	// not name the hash leaves nothing to compare, and the event is taken as before.
	isOwnHash(hash: unknown): boolean
	{
		if (Type.isNil(hash))
		{
			return true;
		}

		if (!Type.isStringFilled(hash))
		{
			return false;
		}

		return this.issuedLinks.some((link) => decodeLink(link).includes(hash));
	}

	getQrNode(): HTMLElement
	{
		if (!this.qrNode)
		{
			this.qrNode = Tag.render`
				<div class="ui-qr-authorization__popup-qr"></div>
			`;
		}

		return this.qrNode!;
	}

	getPopup(): Popup
	{
		if (!this.popup)
		{
			const title = this.renderTitle();

			const container = Tag.render`
				<div class="ui-qr-authorization__popup-wrapper">
					<div class="ui-qr-authorization__popup-top ${this.content ? '' : '--direction-column'}">
						<div class="ui-qr-authorization__popup-left ${title ? '' : '--flex'}">
							${title}
							${this.content ? `<div class="ui-qr-authorization__popup-text">${this.content}</div>` : ''}
						</div>
						<div
							class="ui-qr-authorization__popup-right ${title ? '' : '--no-margin'}"
							data-role="ui-qr-authorization__qr-node"
						></div>
					</div>
					${this.renderFishingWarning()}
					${this.renderBottom()}
				</div>
			`;

			const popupWidth = this.content ? 710 : 405;
			const popupParam: PopupOptions = {
				className: this.popupParam?.className ?? 'ui-qr-authorization__popup ui-qr-authorization__popup-scope',
				width: this.popupParam?.width ?? popupWidth,
				content: container,
				closeByEsc: this.popupParam?.closeByEsc ?? true,
				overlay: this.popupParam?.overlay ?? false,
				autoHide: this.popupParam?.autoHide ?? true,
				closeIcon: {
					top: '14px',
					right: '15px',
				},
				events: {
					onPopupShow: () => {
						this.isOpen = true;
						this.isScanned = false;
						this.createQrCodeImage();
						this.ttlInterval = setInterval(() => {
							this.createQrCodeImage();
						}, this.ttl * 1000);

						const qrTarget = this.getPopup()
							.getContentContainer()
							.querySelector<HTMLElement>('[data-role="ui-qr-authorization__qr-node"]');

						if (qrTarget)
						{
							Dom.append(this.getQrNode(), qrTarget);
						}
					},
					onPopupClose: () => {
						this.isOpen = false;
						this.stopReissue();
						this.stopListening();
					},
					onPopupDestroy: () => {
						this.isOpen = false;
						this.stopReissue();
						this.stopListening();
						this.popup = null;
					},
				},
				padding: 0,
				animation: 'fading-slide',
			};

			this.popup = new Popup(popupParam);
		}

		return this.popup;
	}

	renderTitle(): string
	{
		const title = Type.isObject(this.title) ? this.title?.text : this.title;
		if (!title)
		{
			return '';
		}

		const titleSize = Type.isObject(this.title) ? this.title?.size : '';

		return `<div class="ui-qr-authorization__popup-title ${titleSize ? `--${titleSize}` : ''}">${title}</div>`;
	}

	renderFishingWarning(): HTMLElement | string
	{
		if (!this.showFishingWarning)
		{
			return '';
		}

		return Tag.render`
			<div class="ui-qr-authorization__popup-warning">
				<div class="ui-icon-set --shield-2-attention"></div>
				${Loc.getMessage('UI_QR_AUTHORIZE_DONT_SHARE_QR_WARNING')}
			</div>
		`;
	}

	renderBottom(): HTMLElement | string
	{
		if (!this.showBottom)
		{
			return '';
		}

		const bottomText = Type.isObject(this.bottomText) ? this.bottomText?.text : this.bottomText;
		const bottomTextSize = Type.isObject(this.bottomText) ? this.bottomText?.size : '';

		return Tag.render`
			<div class="ui-qr-authorization__popup-bottom">
				<div class="ui-qr-authorization__popup-bottom--title ${bottomTextSize ? `--${bottomTextSize}` : ''}">
					${bottomText}
				</div>
				${this.renderHelpLink()}
			</div>
		`;
	}

	renderHelpLink(): HTMLElement | string
	{
		if (this.helpCode)
		{
			const onclick = (event: MouseEvent): void => {
				event.preventDefault();
				Reflect.get(top!, 'BX').Helper.show(`redirect=detail&code=${this.helpCode}`);
			};

			return Tag.render`
				<a onclick="${onclick}" class="ui-qr-authorization__popup-bottom--link">
					${Loc.getMessage('UI_QR_AUTHORIZE_HELP')}
				</a>
			`;
		}

		if (this.helpLink)
		{
			return Tag.render`
				<a href="${this.helpLink}" class="ui-qr-authorization__popup-bottom--link">
					${Loc.getMessage('UI_QR_AUTHORIZE_HELP')}
				</a>
			`;
		}

		return '';
	}

	success(): void
	{
		this.isScanned = true;
		this.stopReissue();
		this.clean();
		Dom.addClass(this.getQrNode(), '--success');
		Dom.append(this.getSuccessNode(), this.getQrNode());
	}

	// Every reissue invalidates the previous code and carries the payload over to the new one, so past
	// the scan the timer must stay silent: a code issued after the scan would take the payload away
	// from the code the person actually entered by.
	stopReissue(): void
	{
		clearInterval(this.ttlInterval ?? undefined);
		this.ttlInterval = null;
	}

	getSuccessNode(): HTMLElement
	{
		if (!this.successNode)
		{
			this.successNode = Tag.render`
				<div class="ui-qr-authorization__popup-qr-success"></div>
			`;
		}

		return this.successNode!;
	}

	loading(): void
	{
		this.clean();
		Dom.addClass(this.getQrNode(), '--loading');
		Dom.append(this.getLoadingNode(), this.getQrNode());
		this.showLoader();
	}

	getLoadingNode(): HTMLElement
	{
		if (!this.loadingNode)
		{
			this.loadingNode = Tag.render`
				<div class="ui-qr-authorization__popup-qr-loading"></div>
			`;
		}

		return this.loadingNode!;
	}

	getLoader(): Loader
	{
		if (!this.loader)
		{
			this.loader = new Loader({
				target: this.getLoadingNode(),
				size: 150,
			});
		}

		return this.loader;
	}

	showLoader(): void
	{
		void this.getLoader().show();
	}

	hideLoader(): void
	{
		void this.getLoader().hide();
	}

	clean(): void
	{
		Dom.removeClass(this.getQrNode(), ['--loading', '--success']);
		Dom.remove(this.getLoadingNode());
		Dom.remove(this.getSuccessNode());
		Dom.clean(this.getQrNode());
		this.hideLoader();
	}

	show(): void
	{
		if (!this.getPopup().isShown())
		{
			this.loading();
			this.getPopup().show();
		}
	}

	close(): void
	{
		if (this.getPopup().isShown())
		{
			this.clean();
			this.getPopup().close();
		}
	}

	destroy(): void
	{
		this.isOpen = false;
		this.stopReissue();
		this.stopListening();
		this.popup?.destroy();
		this.popup = null;
	}
}

// The hash sits in the portal address, which is itself a parameter of the service address,
// so it may be encoded once or twice.
function decodeLink(link: string): string
{
	let decoded = link;
	for (let i = 0; i < 2; i++)
	{
		try
		{
			decoded = decodeURIComponent(decoded);
		}
		catch
		{
			break;
		}
	}

	return decoded;
}
