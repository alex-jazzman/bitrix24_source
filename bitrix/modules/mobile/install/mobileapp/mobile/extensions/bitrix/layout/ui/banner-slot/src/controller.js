/**
 * @module layout/ui/banner-slot/src/controller
 */
jn.define('layout/ui/banner-slot/src/controller', (require, exports, module) => {
	const { DismissService } = require('utils/dismiss');
	const { Uuid } = require('utils/uuid');
	const { resolveAction } = require('layout/ui/banner-slot/src/actions');
	const { BannerSlotAnalytics, BannerSlotEvent } = require('layout/ui/banner-slot/src/analytics');
	const { BannerSlotApi } = require('layout/ui/banner-slot/src/api');
	const { normalizeBannerResponse } = require('layout/ui/banner-slot/src/normalizer');

	const DISMISS_FOREVER = 'forever';

	/**
	 * The scenario of one place of banners: what to show, when to report it and how to keep a refusal. It never
	 * shows an error: a place without a banner looks the same as a place whose banner failed.
	 *
	 * One controller is one issue of the place: the list makes a new one on every opening and refresh. The server
	 * alone decides what to show and how often, so the client keeps neither a counter nor a mark of the place.
	 */
	class BannerSlotController
	{
		#placement;

		#actions;

		#api;

		#analytics;

		#dismissService;

		#onChange;

		/** @type {BannerSlotBanner|null} */
		#banner = null;

		/** @type {(() => void)|null} */
		#action = null;

		/** @type {string|null} */
		#impressionId = null;

		#isShownReported = false;

		#isDestroyed = false;

		/**
		 * @param {BannerSlotControllerOptions} options
		 */
		constructor({
			placement,
			actions = {},
			api = new BannerSlotApi(),
			analytics = BannerSlotAnalytics,
			dismissService = DismissService,
			onChange = () => {},
		})
		{
			this.#placement = placement;
			this.#actions = actions;
			this.#api = api;
			this.#analytics = analytics;
			this.#dismissService = dismissService;
			this.#onChange = onChange;
		}

		/**
		 * Asks the server for its decision every time: nothing on the device answers in its place.
		 *
		 * @return {Promise<void>}
		 */
		async load()
		{
			if (this.#isDestroyed)
			{
				return;
			}

			let selected = null;
			try
			{
				selected = await this.#select(await this.#api.getBanner(this.#placement));
			}
			catch (error)
			{
				console.error(error);
			}

			if (this.#isDestroyed)
			{
				return;
			}

			this.#banner = selected?.banner ?? null;
			this.#action = selected?.action ?? null;
			this.#onChange(this.#banner);
		}

		/**
		 * The card was seen: reported once for the life of the controller, under the impression ID of this issue
		 * so the server counts a repeated report of it once. The server hears of it only when it counts the
		 * showings of the banner.
		 */
		handleShown()
		{
			const banner = this.#banner;
			if (this.#isDestroyed || banner === null || this.#isShownReported)
			{
				return;
			}

			this.#isShownReported = true;
			this.#analytics.send(BannerSlotEvent.SHOWN, banner);
			if (banner.countShows === false)
			{
				return;
			}

			if (this.#impressionId === null)
			{
				this.#impressionId = Uuid.getV4();
			}

			const impressionId = this.#impressionId;
			this.#write(() => this.#api.markShown(banner.code, impressionId));
		}

		/**
		 * The answer «Yes» to the question of the card. The refusal is written the way its mode demands, and the
		 * card hides whatever the write did.
		 *
		 * @return {Promise<boolean>}
		 */
		async handleDismissConfirmed()
		{
			const banner = this.#banner;
			if (this.#isDestroyed || banner === null)
			{
				return true;
			}

			this.#analytics.send(BannerSlotEvent.DISMISSED, banner);

			if (banner.dismiss === DISMISS_FOREVER)
			{
				this.#write(() => this.#dismissService.dismiss(banner.dismissCode));
			}
			else
			{
				this.#write(() => this.#api.dismiss(banner.code));
			}

			return true;
		}

		/**
		 * The card has played its hiding out: the place has no banner any more.
		 */
		handleHidden()
		{
			if (this.#isDestroyed || this.#banner === null)
			{
				return;
			}

			this.#banner = null;
			this.#action = null;
			this.#onChange(null);
		}

		/**
		 * The CTA of the card: reported first, then acted on. The banner stays.
		 */
		handleCta()
		{
			const banner = this.#banner;
			if (this.#isDestroyed || banner === null || this.#action === null)
			{
				return;
			}

			this.#analytics.send(BannerSlotEvent.CTA_CLICKED, banner);

			try
			{
				this.#action();
			}
			catch (error)
			{
				console.error(error);
			}
		}

		/**
		 * The place is gone: a late answer and a late tap of its card change, report and write nothing.
		 */
		destroy()
		{
			this.#isDestroyed = true;
		}

		/**
		 * @param {unknown} raw
		 * @return {Promise<{ banner: BannerSlotBanner, action: () => void }|null>}
		 */
		async #select(raw)
		{
			const { banner } = normalizeBannerResponse(raw);
			const action = banner === null ? null : resolveAction(banner.action, this.#actions);
			if (action === null)
			{
				return null;
			}

			// A refusal for good made on another device or in another context is checked before the banner shows.
			if (banner.dismiss === DISMISS_FOREVER && (await this.#dismissService.isDismissed(banner.dismissCode)))
			{
				return null;
			}

			return { banner, action };
		}

		/**
		 * Starts a write the card does not wait for: its failure is logged and goes no further.
		 *
		 * @param {() => Promise<unknown>} write
		 */
		#write(write)
		{
			try
			{
				void Promise.resolve(write()).catch((error) => console.error(error));
			}
			catch (error)
			{
				console.error(error);
			}
		}
	}

	module.exports = { BannerSlotController };
});
