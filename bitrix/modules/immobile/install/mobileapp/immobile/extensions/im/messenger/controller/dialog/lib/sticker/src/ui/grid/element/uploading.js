/**
 * @module im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/uploading
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/uploading', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { SafeImage } = require('layout/ui/safe-image');
	const { IconView, Icon } = require('ui-system/blocks/icon');

	const { AsyncQueue, createPromiseWithResolvers } = require('im/messenger/lib/utils');

	const { emitter } = require('im/messenger/controller/dialog/lib/sticker/src/utils/emitter');
	const {
		StickerEventType,
		UploadStatus,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const {
		AnimatedStickerView,
	} = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/animated-sticker');

	const STICKER_SIZE = 72;
	const CORNER_RADIUS = 6;

	/** A file that is not in the pack yet is shown faded; the ring above says how far it got. */
	const PENDING_OPACITY = 0.6;

	/**
	 * The veil of a refusal lies over the file, so it has to be seen against a picture and against
	 * a video playing under it, and the file has to stay recognizable through it.
	 */
	const REFUSAL_VEIL_OPACITY = 0.4;

	/**
	 * @class UploadingStickerView
	 * @typedef {LayoutComponent<UploadingStickerViewProps, UploadingStickerViewState>} UploadingStickerView
	 */
	class UploadingStickerView extends LayoutComponent
	{
		/**
		 * @type {Partial<UploadingStickerViewProps>}
		 */
		static defaultProps = {
			uri: null,
			animatedUri: null,
			canAnimate: false,
			refusalCode: null,
			onAnimationError: () => {},
		};

		/**
		 * @param {UploadingStickerViewProps} props
		 */
		constructor(props)
		{
			super(props);
			this.state = {
				progress: 0,
				uploadStatus: UploadStatus.progress,
			};
			this.progressRef = null;
			this.ref = null;
			this.operationQueue = new AsyncQueue();
		}

		componentDidMount()
		{
			super.componentDidMount();
			emitter.on(StickerEventType.uploader.setProgress, this.#setProgressHandler);
			emitter.on(StickerEventType.uploader.complete, this.#completeHandler);
			emitter.on(StickerEventType.uploader.error, this.#errorHandler);
		}

		componentWillUnmount()
		{
			super.componentWillUnmount();
			emitter.off(StickerEventType.uploader.setProgress, this.#setProgressHandler);
			emitter.off(StickerEventType.uploader.complete, this.#completeHandler);
			emitter.off(StickerEventType.uploader.error, this.#errorHandler);
		}

		render()
		{
			const { uploadStatus, progress } = this.props.getUploadProgress(this.props.id);
			this.state.uploadStatus = uploadStatus;
			this.state.progress = progress;

			return View(
				{
					style: {
						...this.#getContainerStyle(),
					},
					onClick: this.clickHandler,
					onLongClick: () => this.props.onLongClick(this.props.id, this.ref),
					ref: (ref) => {
						this.ref = ref;
					},
				},
				this.#canPlay() ? null : this.#renderStillPicture(),
				this.#renderAnimation(),
				this.#renderRefusal(),
				this.#renderUploadProcess(),
			);
		}

		/**
		 * The still picture of the file: the frame of an animated one, the picture itself of a
		 * plain one. A file that has neither - a video the native layer could not read to the
		 * end - gets a square of its own: an empty tile in the grid reads as a hole in the form.
		 * The square carries the kind of the file only while nothing else is drawn on it; a
		 * refused tile wears the sign of a refusal, and two signs in 72 points is one too many.
		 *
		 * The dimming of a file waiting for its upload lies on a wrapper, never on the picture
		 * itself: SafeImage keeps its image hidden until the native layer reports the load, and
		 * every change of its props starts that wait anew - while the load of an address that has
		 * already been shown is never reported a second time. A picture dimmed through its own
		 * props would go out the moment the upload ends and stay out.
		 *
		 * @return {BaseMethods}
		 */
		#renderStillPicture()
		{
			if (Type.isStringFilled(this.props.uri))
			{
				return View(
					{
						style: {
							opacity: this.#getContentOpacity(),
						},
					},
					SafeImage({
						withShimmer: true,
						uri: this.props.uri,
						wrapperStyle: {
							width: STICKER_SIZE,
							height: STICKER_SIZE,
							borderRadius: CORNER_RADIUS,
						},
						style: {
							width: STICKER_SIZE,
							height: STICKER_SIZE,
							borderRadius: 4,
						},
						resizeMode: 'contain',
						clickable: false,
					}),
				);
			}

			return View(
				{
					style: {
						width: STICKER_SIZE,
						height: STICKER_SIZE,
						borderRadius: CORNER_RADIUS,
						backgroundColor: Color.base7.toHex(),
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				(this.#canPlay() || this.#isRefused()) ? null : IconView({
					icon: Icon.VIDEO_RECORD,
					size: 32,
					color: Color.base4,
					style: {
						width: 32,
						height: 32,
					},
				}),
			);
		}

		/**
		 * The form is the only place a file is seen before it becomes a sticker, so it is shown
		 * the way it will look in the pack - playing, and from the very first render rather than
		 * after the upload: the upload of a sticker is over in a moment, and waiting for it would
		 * turn the first sight of the pack into a still picture that then jumps into motion.
		 *
		 * @return {?BaseMethods}
		 */
		#renderAnimation()
		{
			if (!this.#canPlay())
			{
				return null;
			}

			return AnimatedStickerView({
				testId: `uploading-sticker-animation-${this.props.id}`,
				uri: this.props.animatedUri,
				size: STICKER_SIZE,
				opacity: this.#getContentOpacity(),
				onError: () => this.props.onAnimationError(this.props.animatedUri),
			});
		}

		/**
		 * @return {boolean}
		 */
		#canPlay()
		{
			return this.props.canAnimate && Type.isStringFilled(this.props.animatedUri);
		}

		/**
		 * A file this side refused for what it is: the reason cannot change, so the tile wears the
		 * sign of a refusal instead of the ring of an upload. The sign says that the file was not
		 * taken, and a tap says why: a reason of any length is either cut short in 72 points or
		 * buries the file under itself. The file stays visible under the veil - a video refused
		 * for being too heavy or too long plays just fine, and seeing which file was not taken is
		 * the whole point of leaving its tile in the form.
		 *
		 * @return {?BaseMethods}
		 */
		#renderRefusal()
		{
			if (!this.#isRefused())
			{
				return null;
			}

			return View(
				{
					style: {
						position: 'absolute',
						width: STICKER_SIZE,
						height: STICKER_SIZE,
						borderRadius: CORNER_RADIUS,
						borderWidth: 1,
						borderColor: Color.accentMainAlert.toHex(),
						backgroundColor: Color.accentMainAlert.toHex(REFUSAL_VEIL_OPACITY),
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				IconView({
					testId: `uploading-sticker-refusal-${this.props.id}`,
					icon: Icon.SOLID_ALERT,
					size: 28,
					color: Color.baseWhiteFixed,
					style: {
						width: 28,
						height: 28,
					},
				}),
			);
		}

		/**
		 * @return {boolean}
		 */
		#isRefused()
		{
			return this.state.uploadStatus === UploadStatus.error
				&& Type.isStringFilled(this.props.refusalCode)
			;
		}

		/**
		 * @return {number}
		 */
		#getContentOpacity()
		{
			if (this.#isRefused())
			{
				// the veil above is what says the file is not in the pack; dimming it twice only hides the file
				return 1;
			}

			return this.state.uploadStatus === UploadStatus.complete ? 1 : PENDING_OPACITY;
		}

		#renderUploadProcess()
		{
			if (this.state.uploadStatus === UploadStatus.complete || this.#isRefused())
			{
				return null;
			}

			return ProgressView(
				{
					style: {
						width: 28,
						height: 28,
						borderRadius: 14,
						alignItems: 'center',
						justifyContent: 'center',
						backgroundColor: Color.base7.toHex(),
						position: 'absolute',
					},
					params: {
						type: 'circle',
						currentPercent: this.state.uploadStatus === UploadStatus.progress
							? this.state.progress
							: 100,
						color: this.state.uploadStatus === UploadStatus.progress
							? Color.accentMainPrimaryalt.toHex()
							: Color.accentSoftRed1.toHex(),
					},
					ref: (ref) => {
						this.progressRef = ref;
					},
				},
				View(
					{
						style: {
							position: 'absolute',
							width: 24,
							height: 24,
							borderRadius: 12,
							backgroundColor: Color.base8.toHex(),
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					IconView(
						{
							style: {
								width: 18,
								height: 18,
							},
							size: 8,
							color: Color.base2,
							icon: this.#getStatusIcon(),
						},
					),
				),
			);
		}

		/**
		 * An upload in flight is cancelled, a failed one is retried. A file refused for what it
		 * is never reaches here - it wears the sign of a refusal instead of the ring.
		 *
		 * @return {Icon}
		 */
		#getStatusIcon()
		{
			return this.state.uploadStatus === UploadStatus.progress ? Icon.CROSS : Icon.REFRESH;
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

		clickHandler = () => {
			if (this.state.uploadStatus === UploadStatus.progress)
			{
				this.props.onUploadCancelClick(this.props.id);

				return;
			}

			if (this.state.uploadStatus === UploadStatus.error)
			{
				// the tile only signs that the file was refused; the tap is where the reason is told
				if (this.#isRefused())
				{
					this.props.onShowRefusal(this.props.id);

					return;
				}

				this.setState(
					{
						uploadStatus: UploadStatus.progress,
						progress: 0,
					},
					() => {
						this.props.onRetryUpload(this.props.id);
					},
				);

				return;
			}

			if (this.state.uploadStatus === UploadStatus.complete)
			{
				this.props.onClick(this.props.id, this.ref);
			}
		};

		#setProgressHandler = (id, percent) => {
			if (id !== this.props.id)
			{
				return;
			}

			this.operationQueue.enqueue(() => {
				const { promise, resolve } = createPromiseWithResolvers();

				this.progressRef.setProgress(percent, { duration: 0, style: 'easeInOut' }, resolve);

				return promise;
			});
		};

		#completeHandler = (id) => {
			if (id !== this.props.id)
			{
				return;
			}

			this.operationQueue.enqueue(() => {
				const { promise, resolve } = createPromiseWithResolvers();

				this.setState({ uploadStatus: UploadStatus.complete }, resolve);

				return promise;
			});
		};

		#errorHandler = (id) => {
			if (id !== this.props.id)
			{
				return;
			}

			this.operationQueue.enqueue(() => {
				const { promise, resolve } = createPromiseWithResolvers();

				this.setState({ uploadStatus: UploadStatus.complete }, () => {
					this.setState({ uploadStatus: UploadStatus.error }, resolve);
				});

				return promise;
			});
		};
	}

	module.exports = { UploadingStickerView };
});
