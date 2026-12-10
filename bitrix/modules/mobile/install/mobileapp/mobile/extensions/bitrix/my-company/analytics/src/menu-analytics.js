/**
 * @module my-company/analytics/src/menu-analytics
 */
jn.define('my-company/analytics/src/menu-analytics', (require, exports, module) => {
	const {
		Section,
		Element,
		buildViewInviteBanner,
		buildClickInviteBanner,
		buildClickTariff,
	} = require('my-company/analytics/src/events');

	const BANNER_VIEW_RETRY_DELAY = 100;
	const BANNER_VIEW_RETRY_LIMIT = 20;
	const globalTimer = {
		setTimeout: (callback, delay) => setTimeout(callback, delay),
		clearTimeout: (id) => clearTimeout(id),
	};

	/**
	 * @param {?object} navigator
	 * @return {boolean}
	 */
	const isMenuOnScreen = (navigator) => Boolean(navigator?.isVisible() && navigator?.isActiveTab());

	/**
	 * The events of the More menu. The invite banner floats over the menu and is mounted once per life of
	 * the menu, not once per opening of the tab, so its view is counted per visit: it goes out once the
	 * banner is mounted while the menu is on screen, and not again until the next visit.
	 *
	 * The tab reports an opening before the menu is on screen, so a visit keeps checking the visibility
	 * for a while, the same way the aha moment of the menu does.
	 *
	 * @class MenuAnalytics
	 */
	class MenuAnalytics
	{
		/**
		 * @param {object} params
		 * @param {function(?AnalyticsDTO): void} params.send
		 * @param {function(): boolean} params.isMenuVisible
		 * @param {{ setTimeout: Function, clearTimeout: Function }} [params.timer]
		 */
		constructor({ send, isMenuVisible, timer = globalTimer })
		{
			this.send = send;
			this.isMenuVisible = isMenuVisible;
			this.timer = timer;
			this.isBannerMounted = false;
			this.isBannerViewSent = false;
			this.visibilityRetryTimer = null;
		}

		startVisit()
		{
			this.isBannerViewSent = false;
			this.#clearVisibilityRetry();
			if (!this.#sendBannerViewIfDue())
			{
				this.#scheduleVisibilityRetry(0);
			}
		}

		endVisit()
		{
			this.#clearVisibilityRetry();
		}

		handleInviteBannerMounted()
		{
			this.isBannerMounted = true;
			this.#sendBannerViewIfDue();
		}

		handleInviteBannerUnmounted()
		{
			this.isBannerMounted = false;
		}

		handleInviteBannerClick()
		{
			this.send(buildClickInviteBanner());
		}

		handleTariffPromoClick()
		{
			this.send(buildClickTariff(Section.MORE_MENU, Element.TARIFF_PROMO));
		}

		/**
		 * @return {boolean} whether the view went out
		 */
		#sendBannerViewIfDue()
		{
			if (!this.isBannerMounted || this.isBannerViewSent || !this.isMenuVisible())
			{
				return false;
			}

			this.isBannerViewSent = true;
			this.#clearVisibilityRetry();
			this.send(buildViewInviteBanner());

			return true;
		}

		#scheduleVisibilityRetry(attempt)
		{
			if (attempt >= BANNER_VIEW_RETRY_LIMIT)
			{
				return;
			}

			this.visibilityRetryTimer = this.timer.setTimeout(() => {
				this.visibilityRetryTimer = null;
				if (!this.isBannerViewSent && !this.#sendBannerViewIfDue())
				{
					this.#scheduleVisibilityRetry(attempt + 1);
				}
			}, BANNER_VIEW_RETRY_DELAY);
		}

		#clearVisibilityRetry()
		{
			if (this.visibilityRetryTimer !== null)
			{
				this.timer.clearTimeout(this.visibilityRetryTimer);
				this.visibilityRetryTimer = null;
			}
		}
	}

	module.exports = {
		MenuAnalytics,
		isMenuOnScreen,
		BANNER_VIEW_RETRY_DELAY,
		BANNER_VIEW_RETRY_LIMIT,
	};
});
