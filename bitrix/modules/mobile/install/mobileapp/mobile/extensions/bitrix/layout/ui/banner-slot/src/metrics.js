/**
 * @module layout/ui/banner-slot/src/metrics
 */
jn.define('layout/ui/banner-slot/src/metrics', (require, exports, module) => {
	const { Indent } = require('tokens');
	const { BannerSlotKind } = require('layout/ui/banner-slot/src/normalizer');

	// The numbers of UniversalPromoCard (getUniversalPromoCardHeight): the slot reserves room for the card
	// before the view and the card are loaded, so they are repeated here and kept equal by the suite.
	const TEXT_CARD_HEIGHT = 136;
	const IMAGE_CARD_HEIGHT = 96;

	/**
	 * @param {BannerSlotKindValue} kind
	 * @return {number}
	 */
	const getBannerSlotCardHeight = (kind) => (kind === BannerSlotKind.TEXT ? TEXT_CARD_HEIGHT : IMAGE_CARD_HEIGHT);

	/**
	 * The frame of the slot around its card and around the shimmer standing in for it.
	 *
	 * @type {BannerSlotFrameIndents}
	 */
	const BannerSlotFrame = {
		horizontal: Indent.XL,
		bottom: Indent.M,
	};

	module.exports = { getBannerSlotCardHeight, BannerSlotFrame };
});
