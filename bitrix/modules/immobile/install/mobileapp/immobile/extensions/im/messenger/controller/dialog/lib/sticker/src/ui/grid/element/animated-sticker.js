/**
 * @module im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/animated-sticker
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/animated-sticker', (require, exports, module) => {
	/* global AnimatedSticker */

	/**
	 * The playing layer of a sticker cell replaces the static frame while it plays. The native
	 * element stays transparent until its first decoded frame.
	 *
	 * Playback is not driven from here - the native side pauses the element when the cell leaves
	 * the screen and releases it when the layout drops the element.
	 *
	 * @param {AnimatedStickerViewProps} props
	 * @return {BaseMethods}
	 */
	function AnimatedStickerView(props)
	{
		return AnimatedSticker({
			testId: props.testId,
			uri: props.uri,
			style: {
				position: 'absolute',
				left: 5,
				top: 5,
				width: props.size,
				height: props.size,
				// an uploading sticker dims the playing layer while the upload is in progress
				opacity: props.opacity ?? 1,
			},
			autoPlay: true,
			loop: true,
			scaleMode: 'fit',
			onError: props.onError,
		});
	}

	module.exports = { AnimatedStickerView };
});
