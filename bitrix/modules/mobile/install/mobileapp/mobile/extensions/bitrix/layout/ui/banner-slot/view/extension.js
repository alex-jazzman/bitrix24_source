/**
 * @module layout/ui/banner-slot/view
 */
jn.define('layout/ui/banner-slot/view', (require, exports, module) => {
	const { BannerSlotRowFactory, BannerSlotView } = require('layout/ui/banner-slot/view/src/view');

	module.exports = {
		BannerSlotView,
		BannerSlotRowFactory,
	};
});
