/**
 * @module layout/ui/banners/universal-promo
 */
jn.define('layout/ui/banners/universal-promo', (require, exports, module) => {
	const { FloatingPromo, getFloatingPromoReserve } = require('layout/ui/floating-promo');
	const { PropTypes } = require('utils/validation');

	const {
		UniversalPromoCard,
		UniversalPromoCardComponent,
		UniversalPromoCardKind,
		UniversalPromoCardMode,
		getUniversalPromoCardHeight,
	} = require('layout/ui/banners/universal-promo/src/card');
	const {
		normalizeCampaign,
		normalizeTargetUrl,
	} = require('layout/ui/banners/universal-promo/src/campaign-normalizer');
	const {
		DismissalStorage,
	} = require('layout/ui/banners/universal-promo/src/dismissal-storage');
	const {
		UniversalPromoBannerAnalytics,
	} = require('layout/ui/banners/universal-promo/src/analytics');

	const BANNER_HEIGHT = getUniversalPromoCardHeight(UniversalPromoCardKind.IMAGE);
	// The layer works its frame out of the height the banner names, so the height is stated rather than
	// measured on the device: the card states it for its kind, and the layer takes the same number.
	const FLOATING_PROMO_PARAMS = { expandedHeight: BANNER_HEIGHT };

	/**
	 * The campaign card of the menu: the image card in a permanent floating layer, its refusal kept on the
	 * device and its events sent to the analytics of the menu. The card itself keeps and reports nothing,
	 * so the banner maps its own props into the props of the card and adapts each callback.
	 *
	 * @extends {UniversalPromoCardComponent}
	 */
	class UniversalPromoBannerComponent extends UniversalPromoCardComponent
	{
		/**
		 * @param {UniversalPromoBannerProps} props
		 */
		constructor(props)
		{
			super(props);

			this.lastViewedVisibilitySessionId = null;
			this.dismissalStorage = new DismissalStorage();

			this.openTarget = this.openTarget.bind(this);
		}

		/**
		 * @protected
		 * @param {UniversalPromoBannerProps} [props]
		 * @returns {UniversalPromoCardProps}
		 */
		getCardProps(props = this.props)
		{
			const { testId, campaign, texts } = props;

			return {
				testId,
				kind: UniversalPromoCardKind.IMAGE,
				content: {
					imageUrl: campaign.imageUrl,
					accessibilityDescription: campaign.accessibilityDescription,
				},
				texts,
				onOpen: this.openTarget,
				// The campaign is bound as the props hold it when the person answers: the refusal belongs to
				// the campaign that was on the screen, whatever replaces it while the refusal is being saved.
				onDismiss: () => this.dismissCampaign(campaign),
				onViewed: () => this.#sendViewIfVisible(),
				onConfirmationShown: () => UniversalPromoBannerAnalytics.sendOpenHideConfirmation(this.props.campaign),
				onConfirmationCancelled: () => UniversalPromoBannerAnalytics.sendCancelHide(this.props.campaign),
				onError: (category) => UniversalPromoBannerAnalytics.sendError(category, this.props.campaign),
				onHidden: () => this.props.onHide(),
			};
		}

		render()
		{
			const { testId } = this.props;

			return FloatingPromo({
				testId,
				expandedOnly: true,
				expandedHeight: BANNER_HEIGHT,
				expanded: () => this.renderCard(),
			});
		}

		/**
		 * The room the banner takes of the content is stated, not measured, so the consumer hears it once
		 * and holds it from the very first frame - the layer reports no layout of its own.
		 */
		componentDidMount()
		{
			super.componentDidMount();
			this.props.onLayout({ height: getFloatingPromoReserve(FLOATING_PROMO_PARAMS).expanded });
		}

		componentWillReceiveProps(props)
		{
			const campaignChanged = props.campaign.id !== this.props.campaign.id;
			const imageChanged = props.campaign.imageUrl !== this.props.campaign.imageUrl;

			if (campaignChanged || imageChanged)
			{
				// Another campaign is another impression: the session the previous one was seen in
				// must not suppress the view of the campaign replacing it.
				this.lastViewedVisibilitySessionId = null;
			}

			// The card resets the readiness of a replaced picture, which then reports the impression itself.
			super.componentWillReceiveProps(props);

			if (!imageChanged && (campaignChanged || props.visibilitySessionId !== this.props.visibilitySessionId))
			{
				this.#sendViewIfVisible(props.campaign, props.visibilitySessionId);
			}
		}

		/**
		 * @returns {boolean} whether the target was opened
		 */
		openTarget()
		{
			const { campaign, layout } = this.props;
			// One gate for a valid target: the same normalizer the campaign itself went through.
			const targetUrl = normalizeTargetUrl(campaign.targetUrl);
			if (targetUrl === null)
			{
				return false;
			}

			try
			{
				UniversalPromoBannerAnalytics.sendClick(campaign);
				const navigation = PageManager.openPage({
					bx24ModernStyle: true,
					parentWidget: layout,
					url: targetUrl,
				});
				navigation?.catch?.(() => {
					UniversalPromoBannerAnalytics.sendError('navigation', campaign);
				});

				return true;
			}
			catch
			{
				UniversalPromoBannerAnalytics.sendError('navigation', campaign);

				return false;
			}
		}

		/**
		 * @param {UniversalPromoBannerCampaign} campaign
		 * @returns {Promise<boolean>} whether the refusal is stored for good
		 */
		async dismissCampaign(campaign)
		{
			try
			{
				const dismissed = await Promise.resolve(this.dismissalStorage.dismiss(campaign.id));
				if (dismissed !== true)
				{
					throw new Error('Dismissal storage verification failed');
				}

				// The refusal is already stored for good, so the event must not be lost to a surface that
				// closed meanwhile.
				UniversalPromoBannerAnalytics.sendHide(campaign);

				return true;
			}
			catch
			{
				UniversalPromoBannerAnalytics.sendError('storage', campaign);

				return false;
			}
		}

		#sendViewIfVisible(campaign = this.props.campaign, visibilitySessionId = this.props.visibilitySessionId)
		{
			if (
				!this.state.imageReady
				|| this.isHidden
				|| this.isUnmounted
				|| this.state.mode !== UniversalPromoCardMode.CAMPAIGN
				|| this.lastViewedVisibilitySessionId === visibilitySessionId
			)
			{
				return false;
			}

			this.lastViewedVisibilitySessionId = visibilitySessionId;
			UniversalPromoBannerAnalytics.sendView(campaign);

			return true;
		}
	}

	UniversalPromoBannerComponent.propTypes = {
		testId: PropTypes.string.isRequired,
		campaign: PropTypes.shape({
			id: PropTypes.string.isRequired,
			imageUrl: PropTypes.string.isRequired,
			accessibilityDescription: PropTypes.string.isRequired,
			targetUrl: PropTypes.string.isRequired,
			analytics: PropTypes.shape({
				region: PropTypes.string.isRequired,
				portalType: PropTypes.string.isRequired,
				ageSegment: PropTypes.string.isRequired,
				targetScenario: PropTypes.string.isRequired,
			}).isRequired,
		}).isRequired,
		// The banner owns no wording of a campaign: the consumer knows in which surface the card is shown
		// and brings the phrases of that surface. Its own lang file keeps only the two answers.
		texts: PropTypes.shape({
			open: PropTypes.string.isRequired,
			hide: PropTypes.string.isRequired,
			confirmation: PropTypes.string.isRequired,
		}).isRequired,
		layout: PropTypes.object.isRequired,
		visibilitySessionId: PropTypes.number.isRequired,
		onLayout: PropTypes.func.isRequired,
		onHide: PropTypes.func.isRequired,
	};

	module.exports = {
		/**
		 * @param {UniversalPromoBannerProps} props
		 * @returns {UniversalPromoBannerComponent}
		 */
		UniversalPromoBanner: (props) => new UniversalPromoBannerComponent(props),
		UniversalPromoCard,
		getUniversalPromoCardHeight,
		normalizeCampaign,
		DismissalStorage,
		UniversalPromoBannerAnalytics,
	};
});
