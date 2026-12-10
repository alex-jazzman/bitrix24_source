/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_loader, main_popup, main_qrcode, ui_designTokens, ui_fonts_opensans, ui_iconSet_main, pull_client) {
	'use strict';

	const DEFAULT_TTL = 60;
	class QrAuthorization {
		constructor(options = {}) {
			this.title = options.title || null;
			this.content = options.content || null;
			this.bottomText = options.bottomText || main_core.Loc.getMessage('UI_QR_AUTHORIZE_TAKE_CODE');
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
			this.ttl = QrAuthorization.normalizeTtl(main_core.Extension.getSettings('ui.qrauthorization').get('ttl', 60));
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
		static normalizeTtl(value) {
			const ttl = Number.parseInt(String(value ?? ''), 10);
			return Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_TTL;
		}
		createQrCodeImage() {
			if (this.isScanned) {
				return;
			}
			main_core.Dom.clean(this.getQrNode());
			const QRCode = Reflect.get(window, 'QRCode');
			if (main_core.Type.isString(this.qr)) {
				this.clean();
				new QRCode(this.getQrNode(), {
					text: this.qr,
					width: 180,
					height: 180
				});
				return;
			}
			this.loading();
			main_core.ajax.runAction('mobile.deeplink.get', {
				data: this.getRequestData()
			}).then(response => {
				if (this.isScanned) {
					return;
				}
				const link = response.data?.link;
				if (link) {
					this.issuedLinks = [...this.issuedLinks, link].slice(-2);
					this.clean();
					new QRCode(this.getQrNode(), {
						text: link,
						width: 180,
						height: 180
					});
					if (this.isOpen) {
						this.subscribe();
					}
				}
			}).catch(() => {});
		}
		getRequestData() {
			const data = {
				intent: this.intent,
				ttl: this.ttl
			};
			if (this.payload) {
				data.payload = this.payload;
			}
			return data;
		}
		subscribe() {
			if (this.isSubscribe) {
				return;
			}
			const PULL = Reflect.get(window, 'BX').PULL;
			if (PULL) {
				this.isSubscribe = true;
				const unsubscribe = PULL.subscribe({
					type: pull_client.PullClient.SubscriptionType.Server,
					moduleId: 'mobile',
					command: 'onDeeplinkShouldRefresh',
					callback: (params = {}) => {
						if (this.isOwnHash(params.previous_hash)) {
							this.success();
						}
					}
				});
				this.unsubscribe = () => {
					unsubscribe();
				};
			}
		}
		stopListening() {
			this.unsubscribe?.();
			this.unsubscribe = null;
			this.isSubscribe = false;
		}
		isOwnHash(hash) {
			if (main_core.Type.isNil(hash)) {
				return true;
			}
			if (!main_core.Type.isStringFilled(hash)) {
				return false;
			}
			return this.issuedLinks.some(link => decodeLink(link).includes(hash));
		}
		getQrNode() {
			if (!this.qrNode) {
				this.qrNode = main_core.Tag.render`
				<div class="ui-qr-authorization__popup-qr"></div>
			`;
			}
			return this.qrNode;
		}
		getPopup() {
			if (!this.popup) {
				const title = this.renderTitle();
				const container = main_core.Tag.render`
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
				const popupParam = {
					className: this.popupParam?.className ?? 'ui-qr-authorization__popup ui-qr-authorization__popup-scope',
					width: this.popupParam?.width ?? popupWidth,
					content: container,
					closeByEsc: this.popupParam?.closeByEsc ?? true,
					overlay: this.popupParam?.overlay ?? false,
					autoHide: this.popupParam?.autoHide ?? true,
					closeIcon: {
						top: '14px',
						right: '15px'
					},
					events: {
						onPopupShow: () => {
							this.isOpen = true;
							this.isScanned = false;
							this.createQrCodeImage();
							this.ttlInterval = setInterval(() => {
								this.createQrCodeImage();
							}, this.ttl * 1000);
							const qrTarget = this.getPopup().getContentContainer().querySelector('[data-role="ui-qr-authorization__qr-node"]');
							if (qrTarget) {
								main_core.Dom.append(this.getQrNode(), qrTarget);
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
						}
					},
					padding: 0,
					animation: 'fading-slide'
				};
				this.popup = new main_popup.Popup(popupParam);
			}
			return this.popup;
		}
		renderTitle() {
			const title = main_core.Type.isObject(this.title) ? this.title?.text : this.title;
			if (!title) {
				return '';
			}
			const titleSize = main_core.Type.isObject(this.title) ? this.title?.size : '';
			return `<div class="ui-qr-authorization__popup-title ${titleSize ? `--${titleSize}` : ''}">${title}</div>`;
		}
		renderFishingWarning() {
			if (!this.showFishingWarning) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-qr-authorization__popup-warning">
				<div class="ui-icon-set --shield-2-attention"></div>
				${main_core.Loc.getMessage('UI_QR_AUTHORIZE_DONT_SHARE_QR_WARNING')}
			</div>
		`;
		}
		renderBottom() {
			if (!this.showBottom) {
				return '';
			}
			const bottomText = main_core.Type.isObject(this.bottomText) ? this.bottomText?.text : this.bottomText;
			const bottomTextSize = main_core.Type.isObject(this.bottomText) ? this.bottomText?.size : '';
			return main_core.Tag.render`
			<div class="ui-qr-authorization__popup-bottom">
				<div class="ui-qr-authorization__popup-bottom--title ${bottomTextSize ? `--${bottomTextSize}` : ''}">
					${bottomText}
				</div>
				${this.renderHelpLink()}
			</div>
		`;
		}
		renderHelpLink() {
			if (this.helpCode) {
				const onclick = event => {
					event.preventDefault();
					Reflect.get(top, 'BX').Helper.show(`redirect=detail&code=${this.helpCode}`);
				};
				return main_core.Tag.render`
				<a onclick="${onclick}" class="ui-qr-authorization__popup-bottom--link">
					${main_core.Loc.getMessage('UI_QR_AUTHORIZE_HELP')}
				</a>
			`;
			}
			if (this.helpLink) {
				return main_core.Tag.render`
				<a href="${this.helpLink}" class="ui-qr-authorization__popup-bottom--link">
					${main_core.Loc.getMessage('UI_QR_AUTHORIZE_HELP')}
				</a>
			`;
			}
			return '';
		}
		success() {
			this.isScanned = true;
			this.stopReissue();
			this.clean();
			main_core.Dom.addClass(this.getQrNode(), '--success');
			main_core.Dom.append(this.getSuccessNode(), this.getQrNode());
		}
		stopReissue() {
			clearInterval(this.ttlInterval ?? undefined);
			this.ttlInterval = null;
		}
		getSuccessNode() {
			if (!this.successNode) {
				this.successNode = main_core.Tag.render`
				<div class="ui-qr-authorization__popup-qr-success"></div>
			`;
			}
			return this.successNode;
		}
		loading() {
			this.clean();
			main_core.Dom.addClass(this.getQrNode(), '--loading');
			main_core.Dom.append(this.getLoadingNode(), this.getQrNode());
			this.showLoader();
		}
		getLoadingNode() {
			if (!this.loadingNode) {
				this.loadingNode = main_core.Tag.render`
				<div class="ui-qr-authorization__popup-qr-loading"></div>
			`;
			}
			return this.loadingNode;
		}
		getLoader() {
			if (!this.loader) {
				this.loader = new main_loader.Loader({
					target: this.getLoadingNode(),
					size: 150
				});
			}
			return this.loader;
		}
		showLoader() {
			void this.getLoader().show();
		}
		hideLoader() {
			void this.getLoader().hide();
		}
		clean() {
			main_core.Dom.removeClass(this.getQrNode(), ['--loading', '--success']);
			main_core.Dom.remove(this.getLoadingNode());
			main_core.Dom.remove(this.getSuccessNode());
			main_core.Dom.clean(this.getQrNode());
			this.hideLoader();
		}
		show() {
			if (!this.getPopup().isShown()) {
				this.loading();
				this.getPopup().show();
			}
		}
		close() {
			if (this.getPopup().isShown()) {
				this.clean();
				this.getPopup().close();
			}
		}
		destroy() {
			this.isOpen = false;
			this.stopReissue();
			this.stopListening();
			this.popup?.destroy();
			this.popup = null;
		}
	}
	function decodeLink(link) {
		let decoded = link;
		for (let i = 0; i < 2; i++) {
			try {
				decoded = decodeURIComponent(decoded);
			} catch {
				break;
			}
		}
		return decoded;
	}

	exports.QrAuthorization = QrAuthorization;

})(this.BX.UI = this.BX.UI || {}, BX, BX, BX.Main, BX, window, BX, window, BX);
//# sourceMappingURL=qrauthorization.bundle.js.map
