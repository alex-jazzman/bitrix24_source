/**
 * @module im/messenger/controller/dialog/lib/sticker/src/widget/creator
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/widget/creator', (require, exports, module) => {
	const { Type } = require('type');
	const { Color, Component, Indent } = require('tokens');
	const { Text5 } = require('ui-system/typography/text');

	const { Loc } = require('im/messenger/loc');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { Feature } = require('im/messenger/lib/feature');

	const {
		StickerEventType,
		UploadStatus,
		EditableElementType,
		MAX_STICKER_PACK_SIZE,
		DEVICE_WIDTH,
		MenuActionType,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { GridUtils } = require('im/messenger/controller/dialog/lib/sticker/src/utils/grid');
	const { emitter } = require('im/messenger/controller/dialog/lib/sticker/src/utils/emitter');
	const {
		StickerPlaybackRefusals,
	} = require('im/messenger/controller/dialog/lib/sticker/src/utils/playback-refusals');
	const { StickerRefusalText } = require('im/messenger/controller/dialog/lib/sticker/src/utils/refusal');

	const { StickerService } = require('im/messenger/controller/dialog/lib/sticker/src/service/service');
	const { StickerUploadQueue } = require('im/messenger/controller/dialog/lib/sticker/src/service/upload-queue');

	const { StickerWidgetHeader } = require('im/messenger/controller/dialog/lib/sticker/src/ui/header');
	const { StickerCreateView } = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/create');
	const { UploadingStickerView } = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/uploading');
	const { UploadMenu } = require('im/messenger/controller/dialog/lib/sticker/src/ui/menu/upload');
	const { StickerAttachedMenu } = require('im/messenger/controller/dialog/lib/sticker/src/ui/menu/attached-sticker');
	const { PackButton } = require('im/messenger/controller/dialog/lib/sticker/src/ui/button');

	const { StickerDialogs } = require('im/messenger/controller/dialog/lib/sticker/src/dialogs');
	const { StickerNotifier } = require('im/messenger/controller/dialog/lib/sticker/src/notifier');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerPackCreator');

	/** The grid tells its rows apart by key, and the button of the form outlives every tile. */
	const CREATION_ROW_KEY = 'creation';

	/**
	 * @class StickerPackCreator
	 * @typedef {LayoutComponent<StickerPackCreatorProps, StickerPackCreatorState>} StickerPackCreator
	 */
	class StickerPackCreator extends LayoutComponent
	{
		#isAnimationAvailable;
		#isMounted = false;
		/** Reasons of failed uploads told since the files were last sent: one reason, one toast. */
		#toldUploadFailures = new Set();

		/**
		 * @param {StickerPackCreatorProps} props
		 */
		constructor(props)
		{
			super(props);
			this.state = {
				title: this.props.title.trim(),
				stickers: [],
				// files the server did not take: they have no tile left, only a line naming them
				refusals: [],
				isContentReady: false,
				isEnabledCreationButton: false,
			};
			// the gate does not change while the app runs, so the widget reads it once for all its tiles
			this.#isAnimationAvailable = Feature.isAnimatedStickerUploadAvailable;

			this.service = new StickerService({
				dialogLocator: props.dialogLocator,
				isAnimationAvailable: this.#isAnimationAvailable,
			});
			/** @type {PackButton} */
			this.buttonRef = null;

			this.errorCollection = {};
			this.dialogs = new StickerDialogs();

			this.uploadQueue = new StickerUploadQueue({
				onUploadProgress: (stickerId, percent) => {
					// a tile removed while its file was going up has nothing left to report to
					const stickerData = this.#getSticker(stickerId);
					if (Type.isNil(stickerData))
					{
						return;
					}

					stickerData.status = UploadStatus.progress;
					stickerData.progress = percent;

					emitter.emit(StickerEventType.uploader.setProgress, [stickerId, percent]);
				},
				onUploadComplete: (stickerId, serverFileId) => {
					const stickerData = this.#getSticker(stickerId);
					if (Type.isNil(stickerData))
					{
						return;
					}

					stickerData.status = UploadStatus.complete;
					stickerData.serverFileId = serverFileId;

					emitter.emit(StickerEventType.uploader.complete, [stickerId]);
					this.updateCreationButton();
				},
				onUploadError: (stickerId, error) => {
					const stickerData = this.#getSticker(stickerId);
					if (Type.isNil(stickerData))
					{
						return;
					}

					stickerData.status = UploadStatus.error;
					stickerData.progress = 100;
					// the reason is told once for a file: a second failure of it adds nothing
					if (!this.errorCollection[stickerId])
					{
						this.#tellUploadFailure(error);
					}
					this.errorCollection[stickerId] = error;

					emitter.emit(StickerEventType.uploader.error, [stickerId]);
					this.updateCreationButton();
				},
			});
		}

		componentDidMount()
		{
			super.componentDidMount();
			this.#isMounted = true;
			this.subscribeEvents();
			this.uploadQueue.subscribeUploaderEvents();

			this.addStickers(this.props.files).catch(this.#addStickersFailureHandler);
		}

		componentWillUnmount()
		{
			super.componentWillUnmount();
			this.#isMounted = false;
			this.unsubscribeEvents();

			this.uploadQueue.destroy();
		}

		render()
		{
			return View(
				{
					style: {
						flex: 1,
						backgroundColor: Color.bgSecondary.toHex(),
					},
				},
				this.renderHeader(),
				this.renderGrid(),
				this.#renderRefusalNotice(),
				this.renderFooter(),
			);
		}

		renderHeader()
		{
			return new StickerWidgetHeader({
				title: this.state.title,
				configurable: true,
				onClick: (ref) => {
					const menu = new UploadMenu({
						ui: ref,
						actions: [{
							name: MenuActionType.rename,
							onItemSelected: async () => {
								const params = await this.dialogs.renamePack(this.state.title);

								if (Type.isNil(params))
								{
									return;
								}

								this.state.title = params.title.trim();
								this.titleRef.setState({ title: this.state.title });
								this.updateCreationButton();
							},
						}],
					});

					menu.show();
				},
				ref: (ref) => {
					this.titleRef = ref;
				},
			});
		}

		/**
		 * The grid is born with its content. Its first batch is prepared asynchronously, and a
		 * grid created earlier than the batch would have to take it as an update - an update of
		 * a collection the native layer has not laid out yet aborts the application.
		 */
		renderGrid()
		{
			if (!this.state.isContentReady)
			{
				return View({
					style: { flex: 1 },
					testId: 'sticker-pack-creator-grid-placeholder',
				});
			}

			return GridView({
				style: {
					flex: 1,
					justifyContent: 'center',
					paddingHorizontal: 18,
				},
				params: {
					orientation: 'vertical',
					rows: GridUtils.calculateRowSize(DEVICE_WIDTH),
				},
				data: [{ items: StickerPackCreator.getRows(this.state.stickers) }],
				showsVerticalScrollIndicator: false,
				renderItem: (item) => {
					if (item.type === EditableElementType.create)
					{
						return StickerCreateView({
							onClick: this.creationClickHandler,
						});
					}

					return new UploadingStickerView({
						...item,
						canAnimate: this.#canAnimate(item.animatedUri),
						onAnimationError: this.#animationErrorHandler,
						onClick: (id, ref) => {},
						onUploadCancelClick: this.deleteUploadingSticker,
						onRetryUpload: this.retryUploadHandler,
						onShowRefusal: this.#showRefusalOf,
						onLongClick: this.showUploadMenu,
						getUploadProgress: (id) => {
							// a tile removed while the grid was laying it out reads as the tile it was born as
							const stickerData = this.#getSticker(id);
							if (Type.isNil(stickerData))
							{
								return {
									uploadStatus: UploadStatus.progress,
									progress: 0,
								};
							}

							return {
								uploadStatus: stickerData.status,
								progress: stickerData.progress,
							};
						},
					});
				},
			});
		}

		/**
		 * @param {?string} uri address the tile would play
		 * @return {boolean}
		 */
		#canAnimate(uri)
		{
			return this.#isAnimationAvailable && !StickerPlaybackRefusals.has(uri);
		}

		/**
		 * Rebuild the tile without the playing layer so its still frame appears immediately.
		 *
		 * @param {string} uri
		 */
		#animationErrorHandler = (uri) => {
			StickerPlaybackRefusals.add(uri);
			if (this.#isMounted)
			{
				this.#redrawGrid();
			}
		};

		renderFooter()
		{
			return View(
				{
					style: {
						height: 100,
						borderTopWidth: 1,
						borderTopColor: Color.base7.toHex(),
						paddingTop: Indent.XL.toNumber(),
						paddingHorizontal: Component.paddingLrMore.toNumber(),
						flexDirection: 'column',
						justifyContent: 'flex-start',
					},
				},
				new PackButton({
					enabled: this.state.isEnabledCreationButton,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CREATE_BUTTON'),
					ref: (ref) => {
						this.buttonRef = ref;
					},
					onClick: () => {
						const sentStickers = this.#getAcceptedStickers();
						const sentIds = sentStickers.map((sticker) => sticker.stickerId);
						const items = sentStickers.map((sticker) => ({
							uuid: sticker.serverFileId,
							previewUuid: sticker.previewServerFileId,
						}));

						// the server answers for the files from here on: nothing on this side drops them until it does
						this.uploadQueue.lendStickers(sentIds);
						this.service.createPack(this.state.title, items)
							.then(({ isSaved, refusals }) => {
								if (!isSaved)
								{
									// the pack took no file: they are the form's again, waiting for the next press
									this.uploadQueue.takeBackStickers(sentIds);
									this.refuseStickers(refusals);
									// the form can be gone by the time the answer comes: its button with it
									this.buttonRef?.setLoading(false);

									return;
								}

								// the pack answered for every file sent: the form has nothing left to drop
								this.uploadQueue.releaseStickers(sentIds);
								emitter.emit(StickerEventType.widget.reload, []);
								this.#closeNamingRefusedFiles(refusals);
							}).catch((error) => {
								this.uploadQueue.takeBackStickers(sentIds);
								logger.error('createPack error', error);
								StickerNotifier.showUnknownError(this.props.parentWidget);
								this.buttonRef?.setLoading(false);
							});
					},
				}),
			);
		}

		/**
		 * The rows of the grid are a reading of the stickers of the form and of nothing else.
		 *
		 * @param {Array<UploadingStickerData>} stickers
		 * @return {Array<object>}
		 */
		static getRows(stickers)
		{
			const rows = stickers.map((sticker) => ({
				key: String(sticker.stickerId),
				type: EditableElementType.uploadingSticker,
				// the still picture of the file: the frame of an animated one, the picture itself of a plain one
				uri: sticker.isAnimated ? sticker.previewLocalUrl : sticker.localUrl,
				// a refused file plays too, as long as the native layer could read it to the end
				animatedUri: sticker.isPlayable ? sticker.localUrl : null,
				refusalCode: sticker.errorCode,
				id: sticker.stickerId,
				progress: sticker.progress,
				status: sticker.status,
			}));

			rows.push({
				key: CREATION_ROW_KEY,
				type: EditableElementType.create,
			});

			return rows;
		}

		subscribeEvents()
		{
			emitter.on(StickerEventType.widget.preventDismiss, this.preventDismissHandler);
			emitter.on(StickerEventType.action.deleteSticker, this.#deleteStickerHandler);
		}

		unsubscribeEvents()
		{
			emitter.off(StickerEventType.widget.preventDismiss, this.preventDismissHandler);
			emitter.off(StickerEventType.action.deleteSticker, this.#deleteStickerHandler);
		}

		preventDismissHandler = () => {
			this.dialogs.closeCreationWidget(() => {
				this.props.onClose();
			});
		};

		#deleteStickerHandler = (id) => {
			this.deleteUploadingSticker(id);
		};

		/**
		 * A failed upload holds no place in the pack, so by the time it is sent again the pack may
		 * be full of the files picked meanwhile: the file is then refused the way a pick past the
		 * limit is, and the tile stays as it was.
		 *
		 * @param {string} id
		 */
		retryUploadHandler = (id) => {
			if (this.getCurrentPackSize() >= MAX_STICKER_PACK_SIZE)
			{
				StickerNotifier.showMaxPackSizeToast(this.props.parentWidget);

				return;
			}

			// the file is sent anew, and a reason told about its last attempt does not stand for
			// this one: told once and never again, a second failure of the very same file would
			// pass in silence, and the form no longer waits for that file in a way the user could see
			delete this.errorCollection[id];
			this.#toldUploadFailures.clear();

			this.uploadQueue.uploadErrorSticker(id);
			// the file is waited for again, so the pack is not ready while it is on its way
			this.updateCreationButton();
		};

		creationClickHandler = async () => {
			const currentPackSize = this.getCurrentPackSize();
			if (currentPackSize >= MAX_STICKER_PACK_SIZE)
			{
				StickerNotifier.showMaxPackSizeToast(this.props.parentWidget);

				return;
			}

			const maxSelectedItems = MAX_STICKER_PACK_SIZE - currentPackSize;

			this.dialogs.createStickers(maxSelectedItems, (stickerParams) => {
				if (Type.isNil(stickerParams))
				{
					return;
				}

				this.addStickers(stickerParams.files).catch(this.#addStickersFailureHandler);
			});
		};

		/**
		 * Preparing the picked files is the only road to the tiles, so a failure on it would leave
		 * the form an empty placeholder: the user is told about it and the form is drawn with what
		 * it has - the button to pick files again among it.
		 *
		 * @param {Error} error
		 */
		#addStickersFailureHandler = (error) => {
			logger.error('addStickers error', error);
			if (!this.#isMounted)
			{
				return;
			}

			StickerNotifier.showUnknownError(this.props.parentWidget);

			this.#redrawGrid();
		};

		/**
		 * Every picked file takes a tile, refused as well as accepted: a tile is the only place
		 * the user can see which file was not taken and the only one that can be removed.
		 *
		 * @param {Array<DeviceFile>} files
		 * @return {Promise<void>}
		 */
		async addStickers(files)
		{
			const stickers = await this.service.prepareStickers(files);
			if (!this.#isMounted)
			{
				return;
			}

			this.state.stickers.push(...stickers);
			this.updateCreationButton();
			this.#redrawGrid();

			StickerNotifier.showRefusals(StickerPackCreator.#collectRefusals(stickers), this.props.parentWidget);

			const accepted = stickers.filter((sticker) => sticker.status !== UploadStatus.error);
			if (Type.isArrayFilled(accepted))
			{
				// the files sent now answer for themselves: a reason told before does not stand for them
				this.#toldUploadFailures.clear();
				this.uploadQueue.uploadStickers(accepted);
			}
		}

		/**
		 * @param {Array<UploadingStickerData>} stickers
		 * @return {Array<StickerRefusal>}
		 */
		static #collectRefusals(stickers)
		{
			return stickers
				.filter((sticker) => !Type.isNil(sticker.errorCode))
				.map((sticker) => ({ code: sticker.errorCode }))
			;
		}

		/**
		 * The reason of a failed upload is told on the very first failure: a tile with an arrow
		 * says that the file did not make it, never why. The files sent together fail together and
		 * by one reason, so a reason repeated over them is told once.
		 *
		 * @param {{code?: string, message?: string}} error
		 */
		#tellUploadFailure(error)
		{
			const reason = error?.code ?? error?.message ?? '';
			if (this.#toldUploadFailures.has(reason))
			{
				return;
			}

			this.#toldUploadFailures.add(reason);
			StickerNotifier.showUploadError(error, this.props.parentWidget);
		}

		showUploadMenu = (id, ref) => {
			const stickerData = this.#getStickerData(id);

			let menu = null;
			// the enlarged view draws a still picture: a file that has none is left to the plain menu
			if (Feature.isMultilevelMessageMenuSupported && Type.isStringFilled(stickerData.uri))
			{
				menu = new StickerAttachedMenu({
					actions: [MenuActionType.delete],
					stickerData,
				});
			}
			else
			{
				menu = new UploadMenu({
					ui: ref,
					actions: [{
						name: MenuActionType.delete,
						onItemSelected: () => this.deleteUploadingSticker(id),
					}],
				});
			}

			menu.show();
		};

		/**
		 * Tapping a tile that cannot be retried is the only way left to ask what is wrong
		 * with that very file, so the reason is told again for it alone.
		 *
		 * @param {string} id
		 */
		#showRefusalOf = (id) => {
			// a tile removed while its reason was being asked for has nothing left to tell
			const sticker = this.#getSticker(id);
			if (Type.isNil(sticker))
			{
				return;
			}

			StickerNotifier.showRefusals([{ code: sticker.errorCode }], this.props.parentWidget);
		};

		/**
		 * @param {string} id
		 * @return {?UploadingStickerData}
		 */
		#getSticker(id)
		{
			return this.state.stickers.find((sticker) => sticker.stickerId === id);
		}

		/**
		 * @param {string} id
		 * @return {StickerViewClickData}
		 */
		#getStickerData(id)
		{
			const sticker = this.#getSticker(id);

			return {
				id,
				// an animated file shows its frame: the menu cannot play the video itself
				uri: StickerService.getStillUrl(sticker) ?? '',
				width: sticker?.width ?? 0,
				height: sticker?.height ?? 0,
			};
		}

		deleteUploadingSticker = (id) => {
			const remaining = this.state.stickers.filter((sticker) => sticker.stickerId !== id);
			if (remaining.length === this.state.stickers.length)
			{
				return;
			}

			// the tile is gone, so is the reason to keep uploading its file
			this.uploadQueue.cancelSticker(id);

			this.state.stickers = remaining;
			this.updateCreationButton();
			this.#redrawGrid();
		};

		/**
		 * The grid is redrawn from the stickers of the form, never patched row by row: a row
		 * index counted aside from the data goes stale as soon as two changes meet, and a series
		 * of removals leaves tiles the form no longer knows about.
		 */
		#redrawGrid()
		{
			this.setState({ isContentReady: true });
		}

		/**
		 * The flag is counted before the grid is redrawn, never after: the footer is built from the
		 * state, and a button built anew reads `enabled` once, at its own construction.
		 */
		updateCreationButton()
		{
			if (this.getCurrentPackSize() > MAX_STICKER_PACK_SIZE || this.#checkTitleLength())
			{
				this.state.isEnabledCreationButton = false;
				this.buttonRef?.setEnabled(false);

				return;
			}
			const isEveryFilesUploadComplete = this.#isEveryFilesUploadComplete();

			if (this.state.isEnabledCreationButton !== isEveryFilesUploadComplete)
			{
				this.state.isEnabledCreationButton = isEveryFilesUploadComplete;

				this.buttonRef?.setEnabled(isEveryFilesUploadComplete);
			}
		}

		/**
		 * The pack is measured by the files that can still join it. A file refused on this side
		 * never joins it, and a file whose upload failed is not in it either: the tile of the
		 * latter offers to send the file again, but the place is given away meanwhile rather than
		 * held for a retry that may never come - the retry is measured against the pack anew.
		 */
		getCurrentPackSize()
		{
			return this.#getAcceptedStickers().length;
		}

		/**
		 * A file the server refused leaves the form: it was taken here, uploaded and turned down
		 * for what it is, so sending it a second time would earn the same answer and its tile has
		 * nothing left to offer. The file is named by a line under the tiles instead - that is the
		 * only place left that can say which of the picked files did not make it and why. A refusal
		 * about the pack as a whole names no file and stays in the notification alone.
		 *
		 * @param {Array<StickerRefusal>} refusals
		 */
		refuseStickers(refusals)
		{
			if (!Type.isArrayFilled(refusals))
			{
				return;
			}

			const matched = StickerService.matchRefusals(refusals, this.state.stickers);
			const refusedIds = new Set(matched.map(({ sticker }) => sticker.stickerId));
			// the files are read while the form still holds them: a refusal names the limits of its own kind
			const readRefusals = StickerService.readRefusals(refusals, this.state.stickers);

			this.state.refusals.push(...matched.map(({ sticker, code }) => ({
				name: sticker.name,
				reason: StickerRefusalText.getMessage(code),
			})));
			this.state.stickers = this.state.stickers
				.filter((sticker) => !refusedIds.has(sticker.stickerId))
			;

			this.updateCreationButton();
			this.#redrawGrid();

			StickerNotifier.showRefusals(readRefusals, this.props.parentWidget);
		}

		/**
		 * The pack is created, and the form closes on it - but the files the server did not take
		 * have no tile left to carry the reason, and the toast names reasons, never files. So
		 * before the form goes, the files are named by an alert, and the form waits for the user
		 * to read it: nowhere else is left to say which of the picked files did not make it. A
		 * refusal about the pack as a whole names no file and is told the way it always is.
		 *
		 * @param {Array<StickerRefusal>} refusals
		 */
		#closeNamingRefusedFiles(refusals)
		{
			const packRefusals = refusals.filter((refusal) => Type.isNil(refusal?.customData?.uuid));
			if (Type.isArrayFilled(packRefusals))
			{
				StickerNotifier.showRefusals(StickerService.readRefusals(packRefusals, this.state.stickers), this.props.parentWidget);
			}

			const matched = StickerService.matchRefusals(refusals, this.state.stickers);
			if (!Type.isArrayFilled(matched))
			{
				this.props.onClose();

				return;
			}

			const lines = StickerRefusalText.getNoticeLines(matched.map(({ sticker, code }) => ({
				name: sticker.name,
				reason: StickerRefusalText.getMessage(code),
			})));
			this.dialogs.showRefusedFiles(lines, () => this.props.onClose());
		}

		/**
		 * @return {?BaseMethods}
		 */
		#renderRefusalNotice()
		{
			const lines = StickerRefusalText.getNoticeLines(this.state.refusals);
			if (!Type.isArrayFilled(lines))
			{
				return null;
			}

			return View(
				{
					testId: 'sticker-pack-creator-refusals',
					style: {
						paddingHorizontal: Component.paddingLrMore.toNumber(),
						paddingBottom: Indent.M.toNumber(),
					},
				},
				...lines.map((line) => Text5({
					text: line,
					color: Color.accentMainAlert,
					style: {
						marginTop: Indent.XS.toNumber(),
					},
				})),
			);
		}

		#checkTitleLength()
		{
			return this.state.title.length > 255;
		}

		/**
		 * A file refused on this side never reaches the uploader and never joins the pack, so it
		 * is neither waited for nor sent: the pack is made of the files that were accepted. A file
		 * the upload itself failed on stands beside it: the pack cannot carry a file the server
		 * never got, and a tile waited for forever would hold the button of the form down for good.
		 * Its own tile keeps the arrow that sends the file again, and a file sent again leaves this
		 * state on its own.
		 *
		 * @return {Array<UploadingStickerData>}
		 */
		#getAcceptedStickers()
		{
			return this.state.stickers.filter(
				(sticker) => Type.isNil(sticker.errorCode) && sticker.status !== UploadStatus.error,
			);
		}

		#isEveryFilesUploadComplete()
		{
			const accepted = this.#getAcceptedStickers();
			if (!Type.isArrayFilled(accepted))
			{
				return false;
			}

			return accepted.every((sticker) => sticker.status === UploadStatus.complete);
		}
	}

	module.exports = { StickerPackCreator };
});
