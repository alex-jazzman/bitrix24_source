/**
 * @module im/messenger/controller/chat-invite/tabs/guests/src/name-checker-compatibility
 */
jn.define('im/messenger/controller/chat-invite/tabs/guests/src/name-checker-compatibility', (require, exports, module) => {
	function openGuestNameChecker(nameChecker, params, graphics)
	{
		return nameChecker.openNameChecker({
			...params,
			infoAreaGraphicsUri: graphics.rasterUri,
			infoAreaGraphicsType: nameChecker.NameCheckerImageType.RASTER,
		});
	}

	module.exports = { openGuestNameChecker };
});
