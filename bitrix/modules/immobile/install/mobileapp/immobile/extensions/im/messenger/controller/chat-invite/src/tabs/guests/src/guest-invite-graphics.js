/**
 * @module im/messenger/controller/chat-invite/tabs/guests/src/guest-invite-graphics
 */
jn.define('im/messenger/controller/chat-invite/tabs/guests/src/guest-invite-graphics', (require, exports, module) => {
	function resolveGuestInviteImageProps(graphics)
	{
		return graphics.deferRaster === true
			? null
			: { uri: graphics.rasterUri, resizeMode: 'contain' }
		;
	}

	module.exports = { resolveGuestInviteImageProps };
});
