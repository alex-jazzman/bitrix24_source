/**
 * @module layout/ui/banner-slot
 */
jn.define('layout/ui/banner-slot', (require, exports, module) => {
	const { BannerSlotApi } = require('layout/ui/banner-slot/src/api');
	const { BannerSlotController } = require('layout/ui/banner-slot/src/controller');
	const { BannerSlotKind, normalizeBannerResponse } = require('layout/ui/banner-slot/src/normalizer');
	const { isBannerSlotEnabled } = require('layout/ui/banner-slot/feature');
	const { BannerSlotFrame, getBannerSlotCardHeight } = require('layout/ui/banner-slot/src/metrics');

	module.exports = {
		isBannerSlotEnabled,
		normalizeBannerResponse,
		BannerSlotKind,
		BannerSlotApi,
		BannerSlotController,
		getBannerSlotCardHeight,
		BannerSlotFrame,
	};
});
