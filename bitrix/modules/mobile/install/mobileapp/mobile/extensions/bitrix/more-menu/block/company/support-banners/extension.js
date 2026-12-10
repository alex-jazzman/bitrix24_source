/**
 * @module more-menu/block/company/support-banners
 */
jn.define('more-menu/block/company/support-banners', (require, exports, module) => {
	const { CardList } = require('ui-system/layout/card-list');
	const { Card } = require('ui-system/layout/card');
	const { Component, Color } = require('tokens');
	const { Loc } = require('loc');
	const { makeLibraryImagePath } = require('asset-manager');
	const { FeedbackForm } = require('layout/ui/feedback-form-opener');
	const { MoreMenuAnalytics, SupportBannerEvent } = require('more-menu/analytics');
	const { RefRegistry } = require('more-menu/ref-registry');

	/**
	 * The name the campaign document calls the banner of the meetup by; the navigator of the
	 * menu asks the registry for it when a final push of the campaign is tapped.
	 */
	const MEETUP_BANNER_REF_KEY = 'freeMeetupBanner';
	const HIGHLIGHT_WIDTH = 2;
	const BANNER_HEIGHT = 90;

	class SupportBanners extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.state = { isHighlighted: false };
			this.bindMeetupRef = this.bindMeetupRef.bind(this);
		}

		componentDidMount()
		{
			RefRegistry.register(`${MEETUP_BANNER_REF_KEY}_component`, this);
		}

		componentWillUnmount()
		{
			RefRegistry.unregister(`${MEETUP_BANNER_REF_KEY}_component`, this);
			RefRegistry.unregister(MEETUP_BANNER_REF_KEY, this.meetupRef);
		}

		/**
		 * The reveal measures the frame and the highlight is drawn on it, so the frame goes into
		 * the registry rather than the card inside it.
		 *
		 * @param {object} ref
		 */
		bindMeetupRef(ref)
		{
			this.meetupRef = ref;
			RefRegistry.register(MEETUP_BANNER_REF_KEY, ref);
		}

		showHighlight()
		{
			return new Promise((resolve) => {
				this.setState({ isHighlighted: true }, resolve);
			});
		}

		hideHighlight()
		{
			return new Promise((resolve) => {
				this.setState({ isHighlighted: false }, resolve);
			});
		}

		render()
		{
			return CardList(
				{
					horizontal: true,
					withScroll: false,
					divided: false,
					style: {
						flexDirection: 'row',
						justifyContent: 'space-between',
						maxWidth: 400,
						// the pair closes the block and belongs to it less than the cards above do, so it
						// stands a little further from them than they stand from each other
						marginTop: Component.cardListGap.toNumber(),
					},
				},
				this.#renderMeetupBanner(),
				Spacer(),
				this.#renderConsultBanner(),
			);
		}

		#renderMeetupBanner()
		{
			return this.#renderFrame(
				Card(
					{
						testId: 'free-meetup-banner',
						onClick: () => {
							MoreMenuAnalytics.sendSupportBannerClickEvent(SupportBannerEvent.MEETUP);
							Application.openUrl('https://meetup.bitrix24.events/start/');
						},
						excludePaddingSide: { all: true },
						style: {
							backgroundImage: makeLibraryImagePath('free-meetup-banner.png', 'more-menu'),
							backgroundResizeMode: 'cover',
							height: BANNER_HEIGHT,
						},
					},
				),
				{
					ref: this.bindMeetupRef,
					highlighted: this.state.isHighlighted,
				},
			);
		}

		#renderConsultBanner()
		{
			return this.#renderFrame(
				Card(
					{
						testId: 'free-integration-consult-banner',
						onClick: () => {
							MoreMenuAnalytics.sendSupportBannerClickEvent(SupportBannerEvent.SETUP_CONSULTATION);
							new FeedbackForm({
								formId: this.props.formCode,
								senderPage: 'more_menu',
							}).openInBackdrop(null, {
								title: Loc.getMessage('MORE_MENU_COMPANY_SUPPORT_BANNERS_FREE_INTEGRATION_CONSULT'),
							});
						},
						excludePaddingSide: { all: true },
						style: {
							backgroundImage: makeLibraryImagePath('free-integration-consult-banner.png', 'more-menu'),
							backgroundResizeMode: 'cover',
							height: BANNER_HEIGHT,
						},
					},
				),
			);
		}

		/**
		 * Both banners are framed alike: the frame holds the room the highlight is drawn in, so
		 * lighting one of them up does not move the row.
		 *
		 * @param {object} card
		 * @param {object} [options]
		 * @param {function} [options.ref]
		 * @param {boolean} [options.highlighted]
		 */
		#renderFrame(card, { ref, highlighted = false } = {})
		{
			return View(
				{
					...(ref ? { ref } : {}),
					style: {
						flexGrow: 1,
						padding: HIGHLIGHT_WIDTH,
						borderRadius: Component.cardCornerL.toNumber() + HIGHLIGHT_WIDTH,
						backgroundColorGradient: highlighted
							? {
								start: Color.accentMainPrimary.toHex(),
								end: Color.accentSoftGreen1.toHex(),
								angle: 90,
							}
							: {},
					},
				},
				card,
			);
		}
	}

	const Spacer = () => View(
		{
			style: {
				width: Component.cardListGap.toNumber(),
				opacity: 0,
			},
		},
	);

	module.exports = { SupportBanners };
});
