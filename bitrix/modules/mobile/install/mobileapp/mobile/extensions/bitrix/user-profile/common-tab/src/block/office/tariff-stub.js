/**
 * @module user-profile/common-tab/src/block/office/tariff-stub
 */
jn.define('user-profile/common-tab/src/block/office/tariff-stub', (require, exports, module) => {
	const { makeLibraryImagePath } = require('asset-manager');
	const { Loc } = require('loc');
	const { Color, Component, Indent } = require('tokens');
	const { Text4, Text5 } = require('ui-system/typography');

	const SNAPSHOT_HEIGHT = 132;
	const PLATE_CORNER = 8;

	const TestId = {
		STUB: 'office-card-tariff-stub',
		ILLUSTRATION: 'office-card-tariff-stub-illustration',
		EXAMPLE_LABEL: 'office-card-tariff-stub-example-label',
		DESCRIPTION: 'office-card-tariff-stub-description',
	};

	/**
	 * @extends {LayoutComponent}
	 */
	class OfficeTariffStub extends LayoutComponent
	{
		/**
		 * @returns {LayoutComponent}
		 */
		render()
		{
			return View(
				{
					testId: TestId.STUB,
					style: {
						flexDirection: 'column',
						paddingBottom: Component.cardPaddingB.toNumber(),
					},
				},
				this.#renderExampleArea(),
				Text5({
					testId: TestId.DESCRIPTION,
					text: Loc.getMessage('M_PROFILE_OFFICE_TARIFF_STUB_DESCRIPTION'),
					color: Color.base2,
					style: {
						marginHorizontal: Component.cardPaddingLr.toNumber(),
						marginTop: Indent.L.toNumber(),
					},
				}),
			);
		}

		#renderExampleArea()
		{
			return View(
				{
					style: {
						height: SNAPSHOT_HEIGHT,
						justifyContent: 'flex-end',
						alignItems: 'flex-start',
						overflow: 'hidden',
						backgroundColor: Color.bgContentSecondary.toHex(),
					},
				},
				Image({
					testId: TestId.ILLUSTRATION,
					uri: makeLibraryImagePath('map.png', 'onboarding', 'stafftrack', false),
					resizeMode: 'contain',
					accessibilityLabel: Loc.getMessage('M_PROFILE_OFFICE_TARIFF_STUB_ILLUSTRATION_ARIA'),
					style: {
						position: 'absolute',
						top: 0,
						left: 0,
						right: 0,
						bottom: 0,
					},
				}),
				View(
					{
						style: {
							marginHorizontal: Component.cardPaddingLr.toNumber(),
							marginBottom: Component.cardPaddingB.toNumber(),
							paddingHorizontal: Indent.L.toNumber(),
							paddingVertical: Indent.XS.toNumber(),
							borderRadius: PLATE_CORNER,
							backgroundColor: Color.bgContentPrimary.toHex(),
						},
					},
					Text4({
						testId: TestId.EXAMPLE_LABEL,
						accent: true,
						text: Loc.getMessage('M_PROFILE_OFFICE_TARIFF_STUB_EXAMPLE_LABEL'),
						color: Color.base1,
					}),
				),
			);
		}
	}

	module.exports = {
		/**
		 * @param {Object} props
		 * @returns {OfficeTariffStub}
		 */
		OfficeTariffStub: (props) => new OfficeTariffStub(props),
	};
});
