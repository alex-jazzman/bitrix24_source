/**
 * @module layout/ui/product-grid/components/sku-selector/elements/scrollable
 */
jn.define('layout/ui/product-grid/components/sku-selector/elements/scrollable', (require, exports, module) => {
	const { Color } = require('tokens');
	function Scrollable(...children)
	{
		return ScrollView(
			{
				style: {
					backgroundColor: Color.bgPrimary.toHex(),
					flexDirection: 'column',
					flexGrow: 1,
				},
			},
			View(
				{
					style: {
						backgroundColor: Color.bgContentPrimary.toHex(),
						borderRadius: 12,
						padding: 16,
						paddingBottom: 195,
						flexDirection: 'column',
						flexGrow: 1,
					},
				},
				...children,
			),
		);
	}

	module.exports = { Scrollable };
});
