/**
 * @module im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/sticker
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/sticker', (require, exports, module) => {
	const { Type } = require('type');
	const { SafeImage } = require('layout/ui/safe-image');
	const {
		AnimatedStickerView,
	} = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/animated-sticker');
	const { StickerHelper } = require('im/messenger/lib/helper');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerView');

	const STICKER_SIZE = 72;

	/**
	 * @class StickerView
	 * @typedef {LayoutComponent<StickerViewProps, StickerViewState>} StickerView
	 */
	class StickerView extends LayoutComponent
	{
		/**
		 * @type {Partial<StickerViewProps>}
		 */
		static defaultProps = {
			ref: () => {},
			type: 'image',
			previewUri: null,
			canAnimate: false,
			onAnimationError: () => {},
		};

		/**
		 * @param {StickerViewProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				isUploading: this.props.isUploading,
				uploadProgress: 0,
			};
		}

		render()
		{
			return View(
				{
					style: {
						...this.#getContainerStyle(),
					},
					onClick: () => {
						const data = this.#getStickerClickData();
						logger.log('onClick', data);
						this.props.onClick(data, this.ref);
					},
					onLongClick: () => {
						const data = this.#getStickerClickData();
						logger.log('onLongClick', data);
						this.props.onLongClick(data, this.ref);
					},
					ref: (ref) => {
						this.ref = ref;
					},
				},
				this.#shouldPlayAnimation() ? null : SafeImage({
					withShimmer: true,
					uri: this.#getImageUri(),
					wrapperStyle: {
						width: STICKER_SIZE,
						height: STICKER_SIZE,
						borderRadius: 6,
					},
					style: {
						width: STICKER_SIZE,
						height: STICKER_SIZE,
						borderRadius: 4,
					},
					resizeMode: 'contain',
					clickable: false,
				}),
				this.#renderAnimation(),
			);
		}

		/**
		 * @return {string | null}
		 */
		#getImageUri()
		{
			return StickerHelper.getStillUri(this.props);
		}

		#renderAnimation()
		{
			if (!this.#shouldPlayAnimation())
			{
				return null;
			}

			return AnimatedStickerView({
				testId: `sticker-animation-${this.props.id}`,
				uri: this.props.uri,
				size: STICKER_SIZE,
				onError: () => {
					logger.warn('#renderAnimation: playback refused', this.props.id, this.props.uri);
					this.props.onAnimationError(this.props.uri);
				},
			});
		}

		#isAnimated()
		{
			return StickerHelper.isAnimated(this.props);
		}

		#shouldPlayAnimation()
		{
			return this.#isAnimated()
				&& this.props.canAnimate
				&& Type.isStringFilled(this.props.uri);
		}

		#getContainerStyle()
		{
			return {
				width: 82,
				height: 82,
				paddingLeft: 5,
				paddingRight: 5,
				paddingTop: 5,
				paddingBottom: 5,
				justifyContent: 'center',
				alignItems: 'center',
			};
		}

		/**
		 * @return {StickerViewClickData}
		 */
		#getStickerClickData()
		{
			return {
				id: this.props.id,
				packId: this.props.packId,
				packType: this.props.packType,
				uri: this.props.uri,
				// the surfaces the click leads to are static and draw the sticker by its still image
				previewUri: this.props.previewUri,
				type: this.props.type,
				width: this.props.width,
				height: this.props.height,
			};
		}
	}

	module.exports = { StickerView };
});
