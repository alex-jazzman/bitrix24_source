/**
 * @module layout/ui/simple-list/banner-slot
 */
jn.define('layout/ui/simple-list/banner-slot', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const {
		BannerSlotShimmer,
		createBannerSlotShimmerRowFactory,
	} = require('layout/ui/simple-list/banner-slot/src/shimmer');
	const { ViewMode } = require('layout/ui/simple-list/view-mode');
	const { createTestIdGenerator } = require('utils/test');

	const FEATURE_EXTENSION = 'layout/ui/banner-slot/feature';
	const CORE_EXTENSION = 'layout/ui/banner-slot';
	const VIEW_EXTENSION = 'layout/ui/banner-slot/view';
	const ROW_KEY = 'banner_slot_top';
	const ROW_TYPE = 'BannerSlot';
	const ROW_STAGE_SHIMMER = 'shimmer';
	const ROW_STAGE_CARD = 'card';

	/**
	 * The core and the view of the slot are loaded only when a list really needs them, and without a loader:
	 * the list is never covered for the sake of a banner.
	 *
	 * @param {string} extension
	 * @return {Promise<SimpleListBannerSlotCore|SimpleListBannerSlotView|undefined>}
	 */
	const loadExtension = (extension) => requireLazy(extension, false);

	/**
	 * The flag is loaded only by a slot that has the prop: the flag brings its request executor along. A flag that
	 * is not loaded keeps the slot off.
	 *
	 * @return {Promise<boolean>}
	 */
	const isBannerSlotEnabled = async () => {
		const { isBannerSlotEnabled: isEnabled } = (await loadExtension(FEATURE_EXTENSION)) ?? {};

		return typeof isEnabled === 'function' && (await isEnabled()) === true;
	};

	/**
	 * The slot of a banner a list leads with. Nothing happens without the prop of the list; the flag is asked
	 * first, and only while it is on the core is loaded and asked for a banner. A known banner takes its place at
	 * once as a shimmer of the height of its card; the card replaces the shimmer on the same place once the view is
	 * loaded. The shown banner is reported by the card itself, never by the list.
	 *
	 * The slot follows the prop: one that appears starts the slot, one that goes away stops it and takes the banner
	 * away. Each start is a generation of its own, and what a stopped generation still loads or answers is ignored.
	 * Only the controller of the card and the one a refresh is waiting for are heard.
	 *
	 * While the list searches, the slot is hidden: it puts no row and no inset, and keeps its banner, view and
	 * controller to show them again once the search is over.
	 */
	class SimpleListBannerSlot
	{
		/** @type {SimpleListBannerSlotProp|undefined} */
		#bannerSlot;

		#testId;

		/** @type {function(string): string} */
		#getTestId;

		#onChange;

		#loadCore;

		/** @type {SimpleListBannerSlotCore|null} */
		#core = null;

		/** @type {ISimpleListBannerSlotController|null} */
		#controller = null;

		/** @type {ISimpleListBannerSlotController|null} the controller of a refresh until it answers */
		#nextController = null;

		/** @type {BannerSlotBanner|null} */
		#banner = null;

		/** @type {SimpleListBannerSlotShimmerParams|null} */
		#shimmer = null;

		/** @type {{ create: (type: string, props: { testId: string }) => View }|null} */
		#shimmerRowFactory = null;

		/** @type {SimpleListBannerSlotView|null} */
		#view = null;

		#revision = 0;

		#generation = 0;

		#isMounted = false;

		#isUnmounted = false;

		#isSearchActive = false;

		/**
		 * @param {SimpleListBannerSlotOptions} options
		 */
		constructor({ bannerSlot, testId, onChange = () => {}, loadCore = () => loadExtension(CORE_EXTENSION) })
		{
			this.#bannerSlot = bannerSlot;
			this.#testId = testId;
			this.#getTestId = createTestIdGenerator({ prefix: testId });
			this.#onChange = onChange;
			this.#loadCore = loadCore;
		}

		/**
		 * The list does not wait for it: the promise never rejects and is only for those who want to know the
		 * attempt is over.
		 *
		 * @return {Promise<void>}
		 */
		async mount()
		{
			if (this.#isMounted || this.#isUnmounted)
			{
				return;
			}

			this.#isMounted = true;

			await this.#start();
		}

		/**
		 * A different placement restarts selection and drops the previous banner. A new prop object for the same
		 * placement keeps the running controller.
		 *
		 * @param {SimpleListBannerSlotProp|undefined} bannerSlot
		 */
		update(bannerSlot)
		{
			if (this.#isUnmounted || bannerSlot?.placement === this.#bannerSlot?.placement)
			{
				return;
			}

			this.#bannerSlot = bannerSlot;
			this.#stop();

			if (bannerSlot && this.#isMounted)
			{
				void this.#start();
			}
		}

		/**
		 * The list is refreshed by the user: the place is asked anew, as on opening. The shown card keeps working
		 * on its controller until the next one answers and takes its place; a refresh that brings no controller
		 * leaves the card as it is. An empty answer still waits for its retryAt in the cache of the API.
		 */
		refresh()
		{
			if (!this.#isMounted || this.#isUnmounted || !this.#bannerSlot)
			{
				return;
			}

			this.#generation += 1;
			this.#dropNextController();
			void this.#start();
		}

		unmount()
		{
			this.#isUnmounted = true;
			this.#controller?.destroy();
			this.#dropNextController();
		}

		/**
		 * Hiding is all the search does: nothing is loaded or asked anew, and a banner that comes during the search
		 * shows once it is over. Only a known banner makes the list render anew.
		 *
		 * @param {boolean} isActive
		 */
		setSearchActive(isActive)
		{
			const isSearchActive = (isActive === true);
			if (isSearchActive === this.#isSearchActive)
			{
				return;
			}

			this.#isSearchActive = isSearchActive;

			if (this.#banner !== null)
			{
				this.#onChange();
			}
		}

		/**
		 * The rows the slot puts at the head of a list in the given view mode. A row is plain data: the list view
		 * may hand it back as a copy, so what the row draws comes from renderRow. The list view renders a row anew
		 * only when its data changes, so the data carries what the row draws: the stage, the shimmer or the card,
		 * and the revision of the banner the controller answered with.
		 *
		 * @param {string} mode
		 * @return {SimpleListBannerSlotRow[]}
		 */
		getRows(mode)
		{
			if (mode !== ViewMode.list || !this.#isVisible())
			{
				return [];
			}

			return [{
				key: ROW_KEY,
				type: ROW_TYPE,
				stage: this.#view ? ROW_STAGE_CARD : ROW_STAGE_SHIMMER,
				revision: this.#revision,
			}];
		}

		/**
		 * The slot row as the list draws it: the card once the view is loaded, the shimmer until then. A row the
		 * list view still holds after the banner went away or while the slot is hidden draws an empty place.
		 *
		 * @return {View}
		 */
		renderRow()
		{
			if (!this.#isVisible())
			{
				return View({ testId: this.#getTestId('banner-slot-empty') });
			}

			if (this.#view)
			{
				return this.#withTopInset(this.#view.BannerSlotRowFactory.create(ROW_TYPE, {
					testId: this.#testId,
					item: { banner: this.#banner, controller: this.#controller },
				}));
			}

			return this.#withTopInset(this.#shimmerRowFactory.create(ROW_TYPE, { testId: this.#testId }));
		}

		/**
		 * The rows of a list that stand before its items: the slot row and the top empty space.
		 *
		 * @param {{ showEmptySpaceItem?: boolean }} [options]
		 * @return {number}
		 */
		getLeadingRowsCount({ showEmptySpaceItem = false } = {})
		{
			return this.getRows(ViewMode.list).length + (showEmptySpaceItem ? 1 : 0);
		}

		/**
		 * The row of the list view an item of the list stands at. The slot may come and go between the moment an
		 * operation of the list is queued and the moment it reaches the list view, so the operation asks for the
		 * index when it runs.
		 *
		 * @param {number} itemIndex
		 * @param {{ showEmptySpaceItem?: boolean }} [options]
		 * @return {number}
		 */
		getListViewIndex(itemIndex, options = {})
		{
			return itemIndex + this.getLeadingRowsCount(options);
		}

		/**
		 * @param {{ key?: string, type?: string }|null} item an item of the list view
		 * @return {boolean}
		 */
		isSlotRow(item)
		{
			return item?.key === ROW_KEY && item?.type === ROW_TYPE;
		}

		/**
		 * The indexes of rows a list reports, without the slot row and counted from the row after it, so they
		 * index what follows the slot exactly as they did before there was one.
		 *
		 * @param {number[]} rowIndexes
		 * @return {number[]}
		 */
		excludeSlotRows(rowIndexes)
		{
			const slotRowsCount = this.getRows(ViewMode.list).length;
			if (slotRowsCount === 0)
			{
				return rowIndexes;
			}

			return rowIndexes
				.filter((index) => index >= slotRowsCount)
				.map((index) => index - slotRowsCount);
		}

		/**
		 * The inset over the empty state of a list: the shimmer, the card or nothing.
		 *
		 * @return {View|null}
		 */
		renderEmptyState()
		{
			if (!this.#isVisible())
			{
				return null;
			}

			if (this.#view)
			{
				return this.#withTopInset(this.#view.BannerSlotView({
					testId: this.#testId,
					banner: this.#banner,
					controller: this.#controller,
				}));
			}

			return this.#withTopInset(BannerSlotShimmer({ testId: this.#testId, ...this.#shimmer }));
		}

		/**
		 * @param {View} view the banner or its shimmer
		 * @return {View}
		 */
		#withTopInset(view)
		{
			const paddingTop = this.#bannerSlot?.paddingTop ?? 0;

			return paddingTop > 0
				? View({ style: { paddingTop }, testId: this.#getTestId('banner-slot-inset') }, view)
				: view;
		}

		/**
		 * @return {Promise<void>}
		 */
		async #start()
		{
			const bannerSlot = this.#bannerSlot;
			if (!bannerSlot)
			{
				return;
			}

			const generation = this.#generation;

			try
			{
				const prepared = bannerSlot.prepare ? await bannerSlot.prepare() : undefined;
				if (!this.#isCurrent(generation) || (bannerSlot.prepare && !prepared))
				{
					return;
				}
				const isEnabled = prepared ? () => true : (bannerSlot.isEnabled ?? isBannerSlotEnabled);
				if ((await isEnabled()) !== true || !this.#isCurrent(generation))
				{
					return;
				}

				const core = prepared?.core ?? await this.#loadCore();
				if (!core?.BannerSlotController || !this.#isCurrent(generation))
				{
					return;
				}

				this.#core = core;
				const controller = new core.BannerSlotController({
					placement: bannerSlot.placement,
					actions: bannerSlot.actions,
					api: prepared ? {
						getBanner: () => Promise.resolve(prepared.response),
						markShown: (...args) => prepared.api.markShown(...args),
						dismiss: (...args) => prepared.api.dismiss(...args),
					} : bannerSlot.api,
					onChange: (banner) => this.#handleControllerChange(controller, banner),
				});
				this.#takeController(controller);

				await controller.load();
			}
			catch (error)
			{
				console.error(error);
			}
		}

		#stop()
		{
			this.#generation += 1;
			this.#controller?.destroy();
			this.#controller = null;
			this.#dropNextController();
			this.#core = null;
			this.#view = null;
			this.#shimmer = null;
			this.#shimmerRowFactory = null;
			this.#setBanner(null);
		}

		/**
		 * @return {boolean}
		 */
		#isVisible()
		{
			return this.#banner !== null && !this.#isSearchActive;
		}

		/**
		 * @param {number} generation
		 * @return {boolean}
		 */
		#isCurrent(generation)
		{
			return !this.#isUnmounted && generation === this.#generation;
		}

		/**
		 * A slot with a card keeps the controller of a refresh aside until it answers.
		 *
		 * @param {ISimpleListBannerSlotController} controller
		 */
		#takeController(controller)
		{
			if (this.#controller)
			{
				this.#nextController = controller;
			}
			else
			{
				this.#controller = controller;
			}
		}

		#dropNextController()
		{
			this.#nextController?.destroy();
			this.#nextController = null;
		}

		/**
		 * The answer of the controller a refresh waits for replaces the controller of the card. A card that goes
		 * away meanwhile takes no answer of the refresh: it was asked before the refusal was written.
		 *
		 * @param {ISimpleListBannerSlotController} controller
		 * @param {BannerSlotBanner|null} banner
		 */
		#handleControllerChange(controller, banner)
		{
			if (this.#isUnmounted)
			{
				return;
			}

			if (controller === this.#nextController)
			{
				this.#nextController = null;
				this.#controller?.destroy();
				this.#controller = controller;
			}
			else if (controller !== this.#controller)
			{
				return;
			}
			else if (banner === null)
			{
				// A refresh still being prepared has no controller yet: a new generation leaves its answer unheard.
				this.#generation += 1;
				this.#dropNextController();
			}

			void this.#handleBanner(controller, banner);
		}

		/**
		 * A banner that comes while the card is drawn, as the answer of a refresh, is drawn by that card at once:
		 * no shimmer comes between, so the card on the screen is not made anew.
		 *
		 * @param {ISimpleListBannerSlotController} controller the controller of the card that answered
		 * @param {BannerSlotBanner|null} banner
		 * @return {Promise<void>}
		 */
		async #handleBanner(controller, banner)
		{
			this.#revision += 1;
			const revision = this.#revision;

			if (!banner)
			{
				this.#view = null;
				this.#setBanner(null);

				return;
			}

			this.#shimmer = {
				height: this.#core.getBannerSlotCardHeight(banner.kind),
				frame: this.#core.BannerSlotFrame,
			};
			this.#shimmerRowFactory = createBannerSlotShimmerRowFactory(this.#shimmer);
			if (this.#view)
			{
				this.#setBanner(banner);

				return;
			}

			this.#setBanner(banner);

			const view = await this.#loadView();
			if (this.#isUnmounted || controller !== this.#controller || revision !== this.#revision)
			{
				return;
			}

			if (!view?.BannerSlotView || !view?.BannerSlotRowFactory)
			{
				this.#setBanner(null);

				return;
			}

			this.#view = view;
			this.#onChange();
		}

		/**
		 * @return {Promise<SimpleListBannerSlotView|null|undefined>}
		 */
		async #loadView()
		{
			const load = this.#bannerSlot.loadView ?? (() => loadExtension(VIEW_EXTENSION));

			try
			{
				return await load();
			}
			catch (error)
			{
				console.error(error);

				return null;
			}
		}

		/**
		 * @param {BannerSlotBanner|null} banner
		 */
		#setBanner(banner)
		{
			if (banner === null && this.#banner === null)
			{
				return;
			}

			this.#banner = banner;
			this.#onChange();
		}
	}

	module.exports = { SimpleListBannerSlot };
});
