/**
 * @module layout/ui/banner-slot/view/src/view
 */
jn.define('layout/ui/banner-slot/view/src/view', (require, exports, module) => {
	const { BannerSlotFrame } = require('layout/ui/banner-slot');
	const { UniversalPromoCard } = require('layout/ui/banners/universal-promo');
	const { Loc } = require('loc');
	const { createTestIdGenerator } = require('utils/test');

	/**
	 * The banner of a slot: the promo card in the frame of the slot. The wording is read at render time, the
	 * callbacks of the card lead to the controller; the cross and «No» stay inside the card.
	 *
	 * @param {BannerSlotViewProps} props
	 * @return {View}
	 */
	const BannerSlotView = ({
		testId,
		banner,
		controller,
		horizontalInset = BannerSlotFrame.horizontal.toNumber(),
		bottomInset = BannerSlotFrame.bottom.toNumber(),
	}) => {
		const getTestId = createTestIdGenerator({ prefix: testId });

		return View(
			{
				testId: getTestId('banner-slot'),
				style: {
					paddingHorizontal: horizontalInset,
					paddingBottom: bottomInset,
				},
			},
			UniversalPromoCard({
				testId: getTestId('banner-slot-card'),
				kind: banner.kind,
				content: banner.content,
				// Another banner in the same card is shown as a new one; the same banner after a refresh is not.
				campaignKey: banner.code,
				texts: {
					open: Loc.getMessage('M_BANNER_SLOT_OPEN'),
					hide: Loc.getMessage('M_BANNER_SLOT_HIDE'),
					confirmation: Loc.getMessage('M_BANNER_SLOT_CONFIRMATION'),
				},
				onOpen: () => controller.handleCta(),
				onDismiss: () => controller.handleDismissConfirmed(),
				onViewed: () => controller.handleShown(),
				onHidden: () => controller.handleHidden(),
			}),
		);
	};

	/**
	 * The item factory of the slot row of a list: the slot of the list hands it the banner and its controller.
	 */
	class BannerSlotRowFactory
	{
		/**
		 * @param {string} type
		 * @param {BannerSlotRowProps} props
		 * @return {View}
		 */
		static create(type, props)
		{
			const { testId, item } = props;

			return BannerSlotView({ testId, banner: item.banner, controller: item.controller });
		}
	}

	module.exports = { BannerSlotView, BannerSlotRowFactory };
});
