/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const ACTION_SELECTOR = 'button[data-role="marketplace-banner-action"]';
	const BANNER_SELECTOR = '[data-role="marketplace-banner"]';
	const SUBSCRIPTION_PROMOTER_CODE = 'limit_benefit_market';
	const TEXT_COLOR_PROPERTY = '--intranet-marketplace-banner-text-color';
	const BUTTON_BACKGROUND_COLOR_PROPERTY = '--intranet-marketplace-banner-button-background-color';
	const BUTTON_TEXT_COLOR_PROPERTY = '--intranet-marketplace-banner-button-text-color';
	const initializedButtons = new WeakSet();
	const refreshedContainers = new WeakSet();
	const initializedImages = new WeakSet();
	class MarketplaceBanner {
		#root;
		#options;
		#isActivationInProgress = false;
		constructor(root = document, options = {}) {
			this.#root = root;
			this.#options = options;
		}
		init(root = this.#root) {
			const banner = root.querySelector(BANNER_SELECTOR);
			this.#applyColors(banner);
			const image = banner?.querySelector('.intranet-marketplace-banner__remote-background');
			if (image) {
				this.#prepareRemoteImage(image, banner.dataset.source === 'managed' ? image.getAttribute('src') : null);
			}
			void this.#refresh(root);
			const button = root.querySelector(ACTION_SELECTOR);
			if (!button || initializedButtons.has(button)) {
				return;
			}
			const bind = globalThis.BX?.bind;
			if (!bind) {
				return;
			}
			const handler = {
				activate_trial: this.#handleActivation,
				show_subscription: this.#handleSubscription
			}[button.dataset.action];
			if (!handler) {
				return;
			}
			bind.call(globalThis.BX, button, 'click', handler);
			initializedButtons.add(button);
		}
		async #refresh(root) {
			if (this.#options.refreshRequired !== true || !main_core.Type.isDomNode(root) || refreshedContainers.has(root)) {
				return;
			}
			refreshedContainers.add(root);
			try {
				const response = await BX.ajax.runComponentAction('bitrix:intranet.marketplace.banner', 'refresh', {
					mode: 'class'
				});
				const projection = response?.data?.projection;
				if (!this.#isManagedProjection(projection)) {
					return;
				}
				await Promise.all([main_core.Runtime.loadExtension('ui.design-tokens'), main_core.Runtime.loadExtension('ui.buttons')]);
				const container = root;
				main_core.Dom.clean(container);
				main_core.Dom.append(this.#renderManagedProjection(projection), container);
				container.hidden = false;
			} catch {
				// Keep the current banner on refresh failure.
			}
		}
		#isManagedProjection(projection) {
			if (!main_core.Type.isPlainObject(projection)) {
				return false;
			}
			const action = projection.action;
			return main_core.Type.isStringFilled(projection.id) && projection.source === 'managed' && projection.state === 'managed' && main_core.Type.isString(projection.title) && main_core.Type.isString(projection.description) && main_core.Type.isPlainObject(action) && Object.keys(action).length === 3 && action.type === 'link' && main_core.Type.isString(action.label) && this.#isManagedActionUrl(action.url);
		}
		#isManagedActionUrl(actionUrl) {
			if (!main_core.Type.isStringFilled(actionUrl)) {
				return false;
			}
			if ([...actionUrl].some(character => character.codePointAt(0) <= 0x20 || character === '\\')) {
				return false;
			}
			if (/^\/(?![/\\])/.test(actionUrl)) {
				return true;
			}
			if (!main_core.Type.isStringFilled(this.#options.helpdeskOrigin)) {
				return false;
			}
			try {
				const url = new URL(actionUrl);
				const helpdeskOrigin = new URL(this.#options.helpdeskOrigin);
				return url.protocol === 'https:' && url.origin === helpdeskOrigin.origin && url.username === '' && url.password === '' && (url.port === '' || url.port === '443');
			} catch {
				return false;
			}
		}
		#renderManagedProjection(projection) {
			const imageUrl = this.#normalizeImageUrl(projection.backgroundImageUrl);
			const hasRemoteBackground = imageUrl !== null;
			const imageClass = hasRemoteBackground ? 'intranet-marketplace-banner__remote-background' : 'intranet-marketplace-banner__illustration';
			const imageWidth = hasRemoteBackground ? 262 : 192;
			const imageHeight = hasRemoteBackground ? 128 : 120;
			const banner = main_core.Tag.render`
			<section
				class="intranet-marketplace-banner intranet-marketplace-banner--managed"
				data-role="marketplace-banner"
				data-testid="intranet-marketplace-banner"
				data-banner-id="${main_core.Text.encode(projection.id)}"
				data-source="${projection.source}"
				data-state="${projection.state}"
				data-text-color="${this.#normalizeColor(projection.textColor) ?? ''}"
				data-button-background-color="${this.#normalizeColor(projection.buttonBackgroundColor) ?? ''}"
				data-button-text-color="${this.#normalizeColor(projection.buttonTextColor) ?? ''}"
				aria-labelledby="intranet-marketplace-banner-container-title"
			>
				<div class="intranet-marketplace-banner__content">
					<h2
						id="intranet-marketplace-banner-container-title"
						class="intranet-marketplace-banner__title"
						data-testid="intranet-marketplace-banner-title"
					>${main_core.Text.encode(projection.title)}</h2>
					<p
						class="intranet-marketplace-banner__description"
						data-testid="intranet-marketplace-banner-description"
					>${main_core.Text.encode(projection.description)}</p>
					<div class="intranet-marketplace-banner__footer">
						<a
							class="ui-btn ui-btn-primary intranet-marketplace-banner__action"
							data-testid="intranet-marketplace-banner-action"
							href="${main_core.Text.encode(projection.action.url)}"
						>${main_core.Text.encode(projection.action.label)}</a>
					</div>
				</div>
				<img
					class="${imageClass}"
					width="${imageWidth}"
					height="${imageHeight}"
					alt=""
					aria-hidden="true"
				>
			</section>
		`;
			this.#applyColors(banner);
			const image = banner.querySelector('img');
			if (hasRemoteBackground) {
				this.#prepareRemoteImage(image, imageUrl);
			} else {
				image.src = this.#options.illustrationUrl;
			}
			return banner;
		}
		#applyColors(banner) {
			if (!(banner instanceof HTMLElement)) {
				return;
			}
			const colors = [[banner.dataset.textColor, TEXT_COLOR_PROPERTY], [banner.dataset.buttonBackgroundColor, BUTTON_BACKGROUND_COLOR_PROPERTY], [banner.dataset.buttonTextColor, BUTTON_TEXT_COLOR_PROPERTY]];
			for (const [color, property] of colors) {
				const normalized = banner.dataset.source === 'managed' ? this.#normalizeColor(color) : null;
				if (normalized === null) {
					main_core.Dom.style(banner, property, null);
				} else {
					main_core.Dom.style(banner, property, normalized);
				}
			}
		}
		#normalizeColor(value) {
			return main_core.Type.isString(value) && value.length === 7 && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null;
		}
		#normalizeImageUrl(value) {
			if (!main_core.Type.isStringFilled(value) || value.length > 2048 || /[^\x21-\x7E]|["'<>\\]/.test(value)) {
				return null;
			}
			const authority = value.match(/^https:\/\/([^#/?]+)(?:[#/?]|$)/i)?.[1];
			const parts = authority?.match(/^([^:]+)(?::(\d+))?$/);
			if (!parts || parts[2] !== undefined && Number(parts[2]) !== 443) {
				return null;
			}
			const host = parts[1].replace(/\.$/, '');
			if (host.length > 253 || !/^(?:[\da-z](?:[\da-z-]{0,61}[\da-z])?\.)*[\da-z](?:[\da-z-]{0,61}[\da-z])?$/i.test(host) || /(?:^|\.)(?:\d+|0x[\da-f]*)$/i.test(host)) {
				return null;
			}
			try {
				const url = new URL(value);
				return url.protocol === 'https:' && url.username === '' && url.password === '' && url.port === '' ? value : null;
			} catch {
				return null;
			}
		}
		#prepareRemoteImage(image, value) {
			const imageUrl = this.#normalizeImageUrl(value);
			if (imageUrl === null) {
				this.#useLocalIllustration(image);
				return;
			}
			if (!initializedImages.has(image)) {
				const fallback = () => {
					main_core.Event.unbind(image, 'error', fallback);
					this.#useLocalIllustration(image);
				};
				main_core.Event.bind(image, 'error', fallback);
				initializedImages.add(image);
				image.setAttribute('referrerpolicy', 'no-referrer');
				const hasSource = image.getAttribute('src') === imageUrl;
				if (!hasSource) {
					image.setAttribute('src', imageUrl);
				}
				if (hasSource && image.complete && image.naturalWidth === 0) {
					fallback();
				}
			}
		}
		#useLocalIllustration(image) {
			if (!main_core.Dom.hasClass(image, 'intranet-marketplace-banner__remote-background')) {
				return;
			}
			main_core.Dom.removeClass(image, 'intranet-marketplace-banner__remote-background');
			main_core.Dom.addClass(image, 'intranet-marketplace-banner__illustration');
			image.setAttribute('width', '192');
			image.setAttribute('height', '120');
			image.setAttribute('src', this.#options.illustrationUrl);
		}
		#handleActivation = async () => {
			if (this.#isActivationInProgress) {
				return;
			}
			this.#isActivationInProgress = true;
			try {
				await main_core.Runtime.loadExtension('marketplace');
				const marketplace = globalThis.BX?.rest?.Marketplace;
				const activateTrial = marketplace?.openDemoSubscription;
				if (!activateTrial) {
					return;
				}
				activateTrial.call(marketplace);
			} catch {
				return;
			} finally {
				this.#isActivationInProgress = false;
			}
		};
		#handleSubscription = async () => {
			try {
				await main_core.Runtime.loadExtension('ui.info-helper');
				globalThis.BX.UI.FeaturePromotersRegistry.getPromoter({
					code: SUBSCRIPTION_PROMOTER_CODE
				}).show();
			} catch {
				// Keep the banner usable if the subscription dialog cannot be loaded.
			}
		};
	}

	exports.MarketplaceBanner = MarketplaceBanner;

})(this.BX.Intranet = this.BX.Intranet || {}, BX);
//# sourceMappingURL=script.js.map
