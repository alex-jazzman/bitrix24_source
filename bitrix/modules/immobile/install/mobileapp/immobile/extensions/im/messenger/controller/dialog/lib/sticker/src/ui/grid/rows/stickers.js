/**
 * @module im/messenger/controller/dialog/lib/sticker/src/ui/grid/rows/stickers
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/ui/grid/rows/stickers', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	const {
		StickerEventType,
		GridSection,
		MenuActionType,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { emitter } = require('im/messenger/controller/dialog/lib/sticker/src/utils/emitter');
	const {
		StickerPlaybackRefusals,
	} = require('im/messenger/controller/dialog/lib/sticker/src/utils/playback-refusals');
	const { StickerMenu } = require('im/messenger/controller/dialog/lib/sticker/src/ui/menu/sticker');
	const { StickerAttachedMenu } = require('im/messenger/controller/dialog/lib/sticker/src/ui/menu/attached-sticker');

	const { StickerCreateView } = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/create');
	const { StickerView } = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/sticker');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('dialog--sticker', 'StickersRow');

	/**
	 * @class StickersRow
	 * @typedef {LayoutComponent<StickersRowProps, StickersRowState>} StickersRow
	 */
	class StickersRow extends LayoutComponent
	{
		static #currentUserId;

		static get currentUserId()
		{
			this.#currentUserId = this.#currentUserId ?? serviceLocator.get('core').getUserId();

			return this.#currentUserId;
		}

		#isAnimationAvailable;

		/**
		 * @param {StickersRowProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				playbackRefusals: StickerPlaybackRefusals.list(),
			};

			// the gate does not change while the app runs, so the row reads it once for all its cells
			this.#isAnimationAvailable = Feature.isAnimatedStickerPlaybackAvailable;
		}

		render()
		{
			return View(
				{
					style: {
						paddingLeft: 18,
						paddingRight: 18,
						paddingTop: this.props.isFirstPackRow ? 0 : 4,
						flexDirection: 'row',
						justifyContent: 'space-between',
						alignItems: 'center',
						height: this.props.isFirstPackRow ? 82 : 86,
					},
				},
				...this.#renderStickers(),
				...this.#renderFakeElements(),
			);
		}

		#renderStickers()
		{
			return this.props.stickers.map((sticker) => {
				return this.#createStickerElement(sticker);
			});
		}

		#renderFakeElements()
		{
			return Array.from({ length: this.props.fakeItemCount })
				.map(() => {
					return View({
						style: {
							width: 82,
							height: 82,
							paddingLeft: 5,
							paddingRight: 5,
							paddingTop: 5,
							paddingBottom: 5,
						},
					});
				});
		}

		#createStickerElement(sticker)
		{
			if (sticker.id === 'create')
			{
				return StickerCreateView({
					packId: sticker.packId,
					packType: sticker.packType,
				});
			}

			return new StickerView({
				uri: sticker.uri,
				previewUri: sticker.previewUri,
				type: sticker.type,
				canAnimate: this.#canAnimate(sticker),
				onAnimationError: this.#animationErrorHandler,
				width: sticker.width,
				height: sticker.height,
				isUploading: sticker.uploading,
				id: sticker.id,
				packId: sticker.packId,
				packType: sticker.packType,
				onClick: this.#clickStickerHandler,
				onLongClick: this.#longClickStickerHandler,
			});
		}

		/**
		 * @param {GridStickerState} sticker
		 * @return {boolean}
		 */
		#canAnimate(sticker)
		{
			return this.#isAnimationAvailable && !this.state.playbackRefusals.includes(sticker.uri);
		}

		/**
		 * @param {string} uri
		 */
		#animationErrorHandler = (uri) => {
			if (!StickerPlaybackRefusals.add(uri))
			{
				return;
			}

			this.setState({ playbackRefusals: StickerPlaybackRefusals.list() });
		};

		/**
		 * @return {Array<string>}
		 */
		#getMenuActions()
		{
			const result = [MenuActionType.send];

			if (this.props.sectionType === GridSection.recent)
			{
				result.push(MenuActionType.deleteFromRecent);

				return result;
			}

			return result;
		}

		/**
		 * @param {StickerViewClickData} stickerData
		 * @param ref
		 */
		#clickStickerHandler = (stickerData, ref) => {
			logger.log('#clickStickerHandler', stickerData, ref);
			const {
				id,
				packId,
				packType,
			} = stickerData;

			emitter.emit(StickerEventType.sticker.click, [id, packId, packType, ref]);
		};

		/**
		 * @param {StickerViewClickData} stickerData
		 * @param ref
		 */
		#longClickStickerHandler = (stickerData, ref) => {
			const menuData = {
				ui: ref,
				actions: this.#getMenuActions(),
				stickerData,
			};

			let menu = null;
			if (Feature.isMultilevelMessageMenuSupported)
			{
				menu = new StickerAttachedMenu(menuData);
			}
			else
			{
				menu = new StickerMenu(menuData);
			}

			menu.show();
		};
	}

	module.exports = { StickersRow };
});
