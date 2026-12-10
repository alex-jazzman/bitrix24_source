/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_qrcode, ui_buttons, pull_client, main_loader) {
	'use strict';

	class ShortQrAuth {
		#cache = new main_core.Cache.MemoryCache();
		#intent;
		#ttl;
		#ttlInterval;
		#small;
		#stub;
		#issuedLinks = [];
		#unsubscribe = null;
		constructor(options = {}) {
			this.#intent = main_core.Type.isString(options.intent) ? options.intent : 'default';
			this.#small = main_core.Type.isBoolean(options.small) ? options.small : false;
			this.#ttl = main_core.Type.isNumber(options.ttl) ? options.ttl : 60;
			this.#stub = main_core.Type.isBoolean(options.stub) ? options.stub : true;
		}
		render() {
			return this.#getContainer();
		}
		#getContainer() {
			return this.#cache.remember('container', () => {
				const qrNode = this.#getQrNode();
				if (!this.#stub) {
					this.#addQrCodeImage();
				}
				return main_core.Tag.render`
				<div class="ui-short-qr-auth__container ${this.#small ? '--small' : ''}">
					<div class="ui-short-qr-auth__corner --top-left"></div>
					<div class="ui-short-qr-auth__corner --top-right"></div>
					<div class="ui-short-qr-auth__corner --bottom-left"></div>
					<div class="ui-short-qr-auth__corner --bottom-right"></div>
					${qrNode}
				</div>
			`;
			});
		}
		#getQrNode() {
			return this.#cache.remember('qrNode', () => {
				return main_core.Tag.render`
				<div class="ui-short-qr-auth__qr">
					${this.#stub ? this.#getQrStub() : null}
				</div>
			`;
			});
		}
		#getQrStub() {
			return this.#cache.remember('qrStub', () => {
				return main_core.Tag.render`
				<div class="ui-short-qr-auth__qr-stub">
					<i class="ui-icon-set --o-qr-code ui-short-qr-auth__qr-stub-icon"></i>
					${this.#getShowQrButton().render()}
				</div>
			`;
			});
		}
		#getShowQrButton() {
			return this.#cache.remember('showQrButton', () => {
				return new ui_buttons.Button({
					size: ui_buttons.Button.Size.EXTRA_SMALL,
					text: main_core.Loc.getMessage('UI_SHORT_QR_AUTH_BUTTON_TITLE'),
					useAirDesign: true,
					maxWidth: 117,
					style: ui_buttons.AirButtonStyle.TINTED,
					noCaps: true,
					wide: true,
					onclick: () => {
						this.#addQrCodeImage();
					}
				});
			});
		}
		#addQrCodeImage() {
			this.#createQrCodeImage();
			if (!this.#ttlInterval) {
				this.#ttlInterval = setInterval(() => {
					this.#createQrCodeImage();
				}, this.#ttl * 1000);
			}
		}
		#clean() {
			main_core.Dom.clean(this.#getQrNode());
		}
		#loading() {
			this.#clean();
			new main_loader.Loader({
				size: 60
			}).show(this.#getQrNode());
		}
		#createQrCodeImage() {
			this.#loading();
			main_core.ajax.runAction('mobile.deeplink.get', {
				data: {
					intent: this.#intent,
					ttl: this.#ttl
				}
			}).then(response => {
				const link = response.data?.link;
				if (link) {
					this.#issuedLinks = [...this.#issuedLinks, link].slice(-2);
					this.#clean();
					// eslint-disable-next-line no-undef
					new QRCode(this.#getQrNode(), {
						text: link,
						width: this.#getQrSize(),
						height: this.#getQrSize()
					});
					if (!this.isSubscribe) {
						this.isSubscribe = true;
						this.#subscribeEventRefresh();
					}
				}
			}).catch(() => {});
		}
		#getQrSize() {
			return this.#small ? 98 : 300;
		}
		#subscribeEventRefresh() {
			if (pull_client.PULL) {
				this.#unsubscribe = pull_client.PULL.subscribe({
					type: pull_client.PullClient.SubscriptionType.Server,
					moduleId: 'mobile',
					command: 'onDeeplinkShouldRefresh',
					callback: (params = {}) => {
						if (this.#isOwnHash(params.previous_hash)) {
							this.#createQrCodeImage();
						}
					}
				});
			}
		}

		// The event comes for any one-time sign-in hash of the user - another QR code, a link from a
		// letter - so only the hash of a code issued here means this code was used. A server that does
		// not name the hash leaves nothing to compare, and the event is taken as before.
		#isOwnHash(hash) {
			if (main_core.Type.isNil(hash)) {
				return true;
			}
			if (!main_core.Type.isStringFilled(hash)) {
				return false;
			}
			return this.#issuedLinks.some(link => decodeLink(link).includes(hash));
		}
		destroy() {
			clearInterval(this.#ttlInterval);
			this.#ttlInterval = null;
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			this.isSubscribe = false;
		}
	}

	// The hash sits in the portal address, which is itself a parameter of the service address,
	// so it may be encoded once or twice.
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

	exports.ShortQrAuth = ShortQrAuth;

})(this.BX.UI = this.BX.UI || {}, BX, BX, BX.UI, BX, BX);
//# sourceMappingURL=short-qr-auth.bundle.js.map
