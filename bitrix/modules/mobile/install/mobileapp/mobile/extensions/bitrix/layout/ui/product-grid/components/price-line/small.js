/**
 * @module layout/ui/product-grid/components/price-line/small
 */
jn.define('layout/ui/product-grid/components/price-line/small', (require, exports, module) => {
	const { merge } = require('utils/object');
	const { PriceLine } = require('layout/ui/product-grid/components/price-line/default');
	const { Styles } = require('layout/ui/product-grid/components/price-line/styles');
	const AppTheme = require('apptheme');
	const { Typography } = require('tokens');

	class SmallPriceLine extends PriceLine
	{
		styles()
		{
			return merge({}, Styles, {
				titleText: {
					fontSize: Typography.text4.getValue().fontSize,
					color: AppTheme.colors.base5,
				},
				amount: {
					fontSize: Typography.text4.getValue().fontSize,
					color: AppTheme.colors.base4,
				},
				currency: {
					fontSize: Typography.text4.getValue().fontSize,
					color: AppTheme.colors.base5,
				},
			});
		}
	}

	module.exports = { SmallPriceLine };
});
