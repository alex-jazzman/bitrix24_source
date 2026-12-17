/**
 * @module layout/ui/simple-list/banner-slot/src/shimmer
 */
jn.define('layout/ui/simple-list/banner-slot/src/shimmer', (require, exports, module) => {
	const { ShimmerView } = require('layout/polyfill');
	const { Color, Component } = require('tokens');
	const { createTestIdGenerator } = require('utils/test');

	/**
	 * The place of a known banner while its view is loading: a block of the height of the card in the frame of
	 * the slot, so the card takes the place without moving the list.
	 *
	 * @param {{ testId: string, height: number, frame: { horizontal: Indent, bottom: Indent } }} props
	 * @return {View}
	 */
	const BannerSlotShimmer = ({ testId, height, frame }) => {
		const getTestId = createTestIdGenerator({ prefix: testId });

		return View(
			{
				testId: getTestId('banner-slot-shimmer'),
				style: {
					paddingHorizontal: frame.horizontal.toNumber(),
					paddingBottom: frame.bottom.toNumber(),
				},
			},
			ShimmerView(
				{
					testId: getTestId('banner-slot-shimmer-animation'),
					animating: true,
				},
				View({
					testId: getTestId('banner-slot-shimmer-card'),
					style: {
						height,
						borderRadius: Component.cardCornerXL.toNumber(),
						backgroundColor: Color.base6.toHex(),
					},
				}),
			),
		);
	};

	/**
	 * The item factory of the slot row while the shimmer stands in for the card.
	 *
	 * @param {{ height: number, frame: { horizontal: Indent, bottom: Indent } }} shimmer
	 * @return {{ create: (type: string, props: { testId: string }) => View }}
	 */
	const createBannerSlotShimmerRowFactory = ({ height, frame }) => ({
		create: (type, { testId }) => BannerSlotShimmer({ testId, height, frame }),
	});

	module.exports = { BannerSlotShimmer, createBannerSlotShimmerRowFactory };
});
