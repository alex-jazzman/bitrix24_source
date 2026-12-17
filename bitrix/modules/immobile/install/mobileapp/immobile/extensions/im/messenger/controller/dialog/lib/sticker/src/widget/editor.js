/**
 * @module im/messenger/controller/dialog/lib/sticker/src/widget/editor
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/widget/editor', (require, exports, module) => {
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
		DEVICE_WIDTH,
		MAX_STICKER_PACK_SIZE,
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
	const { StickerView } = require('im/messenger/controller/dialog/lib/sticker/src/ui/grid/element/sticker');
	const { UploadMenu } = require('im/messenger/controller/dialog/lib/sticker/src/ui/menu/upload');
	const { PackButton } = require('im/messenger/controller/dialog/lib/sticker/src/ui/button');
	const { StickerAttachedUploadMenu } = require('im/messenger/controller/dialog/lib/sticker/src/ui/menu/attached-upload');

	const { StickerDialogs } = require('im/messenger/controller/dialog/lib/sticker/src/dialogs');
	const { StickerNotifier } = require('im/messenger/controller/dialog/lib/sticker/src/notifier');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerPackEditor');

	/** The grid tells its rows apart by key, and the button of the form outlives every tile. */
	const CREATION_ROW_KEY = 'creation';

	/**
	 * @extends {LayoutComponent<StickerPackEditorProps, StickerPackEditorState>}
	 */
	class StickerPackEditor extends LayoutComponent
	{
		#isAnimationAvailable;
		#isPlaybackAvailable;
		#isMounted = false;
		/** Reasons of failed uploads told since the files were last sent: one reason, one toast. */
		#toldUploadFailures = new Set();
		/**
		 * Stickers taken off the grid, by the place they were taken from. A removal the server holds
		 * back has to be drawn again, and a tile is nothing without the sticker behind it.
		 *
		 * @type {Map<number, {sticker: StickerState, index: number}>}
		 */
		#removedStickers = new Map();

		/**
		 * @param {StickerPackEditorProps} props
		 */
		constructor(props)
		{
			super(props);
			this.state = {
				pack: props.pack,
				stickers: props.stickers,
				title: props.pack.name,
				uploadingFiles: [],
				// files the server did not take: they have no tile left, only a line naming them
				refusals: [],
				deletedStickers: [],
				isEditButtonEnabled: false,
			};
			this.state.isEditButtonEnabled = this.hasPackChanged();

			// the gates do not change while the app runs, so the widget reads them once for all its cells.
			// The two are apart: the pack of the form holds stickers taken long before this rollout, and
			// they play here by the very gate they play by in the messages and in the picker, while a new
			// file is prepared only where the preparation itself is allowed
			this.#isAnimationAvailable = Feature.isAnimatedStickerUploadAvailable;
			this.#isPlaybackAvailable = Feature.isAnimatedStickerPlaybackAvailable;

			this.service = new StickerService({
				dialogLocator: props.dialogLocator,
				isAnimationAvailable: this.#isAnimationAvailable,
			});
			this.errorCollection = {};
			this.dialogs = new StickerDialogs();

			this.uploadQueue = new StickerUploadQueue({
				onUploadProgress: (stickerId, percent) => {
					// a tile removed while its file was going up has nothing left to report to
					const stickerData = this.#getUploadingFile(stickerId);
					if (Type.isNil(stickerData))
					{
						return;
					}

					stickerData.status = UploadStatus.progress;
					stickerData.progress = percent;

					emitter.emit(StickerEventType.uploader.setProgress, [stickerId, percent]);
				},
				onUploadComplete: (stickerId, serverFileId) => {
					const stickerData = this.#getUploadingFile(stickerId);
					if (Type.isNil(stickerData))
					{
						return;
					}

					stickerData.status = UploadStatus.complete;
					stickerData.serverFileId = serverFileId;

					emitter.emit(StickerEventType.uploader.complete, [stickerId]);
					this.updateEditButton();
				},
				onUploadError: (stickerId, error) => {
					const stickerData = this.#getUploadingFile(stickerId);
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
					this.updateEditButton();
				},
			});
		}

		componentDidMount()
		{
			super.componentDidMount();
			this.#isMounted = true;
			this.subscribeEvents();

			this.uploadQueue.subscribeUploaderEvents();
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
								this.updateEditButton();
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

		renderGrid()
		{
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
				data: [{
					items: StickerPackEditor.getRows(this.state.stickers, this.state.uploadingFiles),
				}],
				showsVerticalScrollIndicator: false,
				renderItem: (item) => {
					if (item.type === EditableElementType.create)
					{
						return StickerCreateView({
							onClick: this.creationClickHandler,
						});
					}

					if (item.type === EditableElementType.sticker)
					{
						return new StickerView({
							...item,
							// the kind of the grid item occupies `type`, so the format comes under its own name
							type: item.stickerType,
							canAnimate: this.#canAnimate(item.uri),
							onAnimationError: this.#animationErrorHandler,
							onClick: this.showStickerMenu,
							onLongClick: this.showAttachedStickerMenu,
							ref: () => {},
						});
					}

					return new UploadingStickerView({
						...item,
						canAnimate: this.#canAnimate(item.animatedUri),
						onAnimationError: this.#animationErrorHandler,
						onClick: this.showUploadMenuSimple,
						onUploadCancelClick: this.deleteUploadingSticker,
						onRetryUpload: this.retryUploadHandler,
						onShowRefusal: this.#showRefusalOf,
						onLongClick: this.showUploadMenu,
						getUploadProgress: (id) => {
							// a tile removed while the grid was laying it out reads as the tile it was born as
							const uploadingFile = this.#getUploadingFile(id);
							if (Type.isNil(uploadingFile))
							{
								return {
									uploadStatus: UploadStatus.progress,
									progress: 0,
								};
							}

							return {
								uploadStatus: uploadingFile.status,
								progress: uploadingFile.progress,
							};
						},
					});
				},
			});
		}

		/**
		 * @param {?string} uri address the cell would play
		 * @return {boolean}
		 */
		#canAnimate(uri)
		{
			return this.#isPlaybackAvailable && !StickerPlaybackRefusals.has(uri);
		}

		/**
		 * Rebuild the cell without the playing layer so its still frame appears immediately.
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
					enabled: this.state.isEditButtonEnabled,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_SAVE_BUTTON'),
					ref: (ref) => {
						this.buttonRef = ref;
					},
					onClick: () => {
						const data = {};
						if (this.hasTitleChanged())
						{
							data.title = this.state.title;
						}

						const sentFiles = this.#getAcceptedFiles();
						const sentIds = sentFiles.map((sticker) => sticker.stickerId);
						const addedStickers = sentFiles.map((sticker) => ({
							uuid: sticker.serverFileId,
							previewUuid: sticker.previewServerFileId,
						}));
						if (Type.isArrayFilled(addedStickers))
						{
							data.addedStickers = addedStickers;
						}

						if (this.hasDeletedStickers())
						{
							data.deletedStickers = this.state.deletedStickers;
						}

						// the server answers for the files from here on: nothing on this side drops them until it does
						this.uploadQueue.lendStickers(sentIds);
						this.service.changePack(this.state.pack, data)
							.then((result) => {
								// the refusals are read while the form still holds the files they name
								this.refuseStickers(result.refusals);
								this.processChangeResult(result, sentFiles);
								// the files the pack took are let go of by now; the rest are the form's again
								this.uploadQueue.takeBackStickers(sentIds);

								if (result.isSaved)
								{
									// the applied part is real for every surface, closing or not
									emitter.emit(StickerEventType.widget.reload, []);
								}

								if (result.isFullyApplied)
								{
									this.props.onClose();

									return;
								}

								// the refused part stays on the form, with its reason and the name typed in;
								// the form itself can be gone by the time the answer comes, its button with it
								this.buttonRef?.setLoading(false);
								this.updateEditButton();
								this.#redrawGrid();
							})
							.catch((error) => {
								this.uploadQueue.takeBackStickers(sentIds);
								logger.error('changePack error', error);
								StickerNotifier.showUnknownError(this.props.parentWidget);
								this.buttonRef?.setLoading(false);
							})
						;
					},
				}),
			);
		}

		/**
		 * The rows of the grid are a reading of the stickers of the pack and of the files being
		 * uploaded, and of nothing else.
		 *
		 * @param {Array<StickerState>} stickers
		 * @param {Array<UploadingStickerData>} files
		 * @return {Array<object>}
		 */
		static getRows(stickers, files)
		{
			return [
				...StickerPackEditor.getStickersData(stickers),
				...StickerPackEditor.getUploadFilesData(files),
				{
					key: CREATION_ROW_KEY,
					type: EditableElementType.create,
				},
			];
		}

		/**
		 * @param {Array<StickerState>} stickers
		 * @return {Array<object>}
		 */
		static getStickersData(stickers)
		{
			if (!Type.isArrayFilled(stickers))
			{
				return [];
			}

			return stickers.map((sticker) => ({
				key: String(sticker.id),
				type: EditableElementType.sticker,
				uri: sticker.uri,
				// the cell of an animated sticker draws its frame: there is nothing to play a video with here
				stickerType: sticker.type,
				previewUri: sticker.previewUri,
				id: sticker.id,
				packId: sticker.packId,
				packType: sticker.packType,
				isUploading: true,
				height: sticker.height,
				width: sticker.width,
			}));
		}

		/**
		 * @param {Array<UploadingStickerData>} files
		 * @return {Array<object>}
		 */
		static getUploadFilesData(files)
		{
			return files.map((sticker) => ({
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
		}

		subscribeEvents()
		{
			emitter.on(StickerEventType.widget.preventDismiss, this.preventDismissHandler);
		}

		unsubscribeEvents()
		{
			emitter.off(StickerEventType.widget.preventDismiss, this.preventDismissHandler);
		}

		preventDismissHandler = () => {
			if (!this.hasPackChanged())
			{
				this.props.onClose();

				return;
			}

			this.dialogs.closeCreationWidget(() => {
				this.props.onClose();
			});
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
		 * Preparing the picked files is the only road to their tiles, so a failure on it leaves the
		 * pack as it was: the user is told about it instead of waiting for tiles that never come.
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
			if (!Type.isArrayFilled(stickers))
			{
				return;
			}

			this.state.uploadingFiles.push(...stickers);
			this.updateEditButton();
			this.#redrawGrid();

			StickerNotifier.showRefusals(StickerPackEditor.#collectRefusals(stickers), this.props.parentWidget);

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

		/**
		 * Tapping a tile that cannot be retried is the only way left to ask what is wrong
		 * with that very file, so the reason is told again for it alone.
		 *
		 * @param {string} id
		 */
		#showRefusalOf = (id) => {
			// a tile removed while its reason was being asked for has nothing left to tell
			const uploadingFile = this.#getUploadingFile(id);
			if (Type.isNil(uploadingFile))
			{
				return;
			}

			StickerNotifier.showRefusals([{ code: uploadingFile.errorCode }], this.props.parentWidget);
		};

		/**
		 * @param {string} id
		 * @return {?UploadingStickerData}
		 */
		#getUploadingFile(id)
		{
			return this.state.uploadingFiles.find((sticker) => sticker.stickerId === id);
		}

		showUploadMenu = (id, ref) => {
			const uploadingSticker = this.#getUploadingFile(id);
			// the enlarged view draws a still picture: a file that has none is left to the plain menu
			const uri = StickerService.getStillUrl(uploadingSticker);
			if (Feature.isMultilevelMessageMenuSupported && !Type.isNil(uri))
			{
				const menu = new StickerAttachedUploadMenu({
					stickerData: { id, uri },
					onDelete: () => this.deleteUploadingSticker(id),
				});
				menu.show();

				return;
			}

			const menu = new UploadMenu({
				ui: ref,
				actions: [{
					name: MenuActionType.delete,
					onItemSelected: () => this.deleteUploadingSticker(id),
				}],
			});

			menu.show();
		};

		showUploadMenuSimple = (id, ref) => {
			const menu = new UploadMenu({
				ui: ref,
				actions: [{
					name: MenuActionType.delete,
					onItemSelected: () => this.deleteUploadingSticker(id),
				}],
			});

			menu.show();
		};

		/**
		 * @param {StickerViewClickData} stickerData
		 * @param ref
		 */
		showAttachedStickerMenu = (stickerData, ref) => {
			logger.log('showAttachedStickerMenu', stickerData);

			if (Feature.isMultilevelMessageMenuSupported)
			{
				const menu = new StickerAttachedUploadMenu({
					stickerData,
					onDelete: () => this.deleteSticker(stickerData.id),
				});
				menu.show();

				return;
			}

			const menu = new UploadMenu({
				ui: ref,
				actions: [{
					name: MenuActionType.delete,
					onItemSelected: () => this.deleteSticker(stickerData.id),
				}],
			});

			menu.show();
		};

		/**
		 * @param {StickerViewClickData} stickerData
		 * @param ref
		 */
		showStickerMenu = (stickerData, ref) => {
			const menu = new UploadMenu({
				ui: ref,
				actions: [{
					name: MenuActionType.delete,
					onItemSelected: () => this.deleteSticker(stickerData.id),
				}],
			});

			menu.show();
		};

		deleteUploadingSticker = (id) => {
			const remaining = this.state.uploadingFiles.filter((sticker) => sticker.stickerId !== id);
			if (remaining.length === this.state.uploadingFiles.length)
			{
				return;
			}

			// the tile is gone, so is the reason to keep uploading its file
			this.uploadQueue.cancelSticker(id);

			this.state.uploadingFiles = remaining;
			this.updateEditButton();
			this.#redrawGrid();
		};

		deleteSticker = (id) => {
			const index = this.state.stickers.findIndex((sticker) => sticker.id === id);
			if (index === -1)
			{
				return;
			}

			this.#removedStickers.set(id, { sticker: this.state.stickers[index], index });
			this.state.stickers = this.state.stickers.filter((sticker) => sticker.id !== id);
			// a sticker drawn again after a removal the server did not apply is still awaiting that removal,
			// so a second press of the same tile asks for it once rather than twice
			if (!this.state.deletedStickers.includes(id))
			{
				this.state.deletedStickers.push(id);
			}
			this.updateEditButton();
			this.#redrawGrid();
		};

		/**
		 * The grid is redrawn from the stickers of the pack and the files being uploaded, never
		 * patched row by row: a row index counted aside from the data goes stale as soon as two
		 * changes meet, and a series of removals both leaves tiles the editor no longer knows
		 * about and sends the server stickers other than the ones the user saw leave.
		 */
		#redrawGrid()
		{
			this.setState({
				stickers: this.state.stickers,
				uploadingFiles: this.state.uploadingFiles,
			});
		}

		/**
		 * The flag is counted before the grid is redrawn, never after: the footer is built from the
		 * state, and a button built anew reads `enabled` once, at its own construction.
		 */
		updateEditButton()
		{
			if (this.hasAllCurrentStickersDeleted() && !this.hasUploadingFiles())
			{
				this.state.isEditButtonEnabled = false;
				this.buttonRef?.setEnabled(false);

				return;
			}

			if (this.getCurrentPackSize() > MAX_STICKER_PACK_SIZE)
			{
				this.state.isEditButtonEnabled = false;
				this.buttonRef?.setEnabled(false);

				return;
			}

			if (this.#checkTitleLength())
			{
				this.state.isEditButtonEnabled = false;
				this.buttonRef?.setEnabled(false);

				return;
			}

			const isEditButtonEnabled = this.hasPackChanged();
			if (this.state.isEditButtonEnabled !== isEditButtonEnabled)
			{
				this.state.isEditButtonEnabled = isEditButtonEnabled;

				this.buttonRef?.setEnabled(isEditButtonEnabled);
			}
		}

		hasPackChanged()
		{
			if (this.hasUploadingFiles())
			{
				return this.#isEveryFilesUploadComplete();
			}

			return this.hasDeletedStickers() || this.hasTitleChanged();
		}

		hasUploadingFiles()
		{
			return Type.isArrayFilled(this.#getAcceptedFiles());
		}

		/**
		 * A file refused on this side never reaches the uploader and never joins the pack, so it
		 * is neither waited for nor sent: the pack takes the files that were accepted. A file the
		 * upload itself failed on stands beside it: the pack cannot take a file the server never
		 * got, and a tile waited for forever would hold the button of the form down for good. Its
		 * own tile keeps the arrow that sends the file again, and a file sent again leaves this
		 * state.
		 *
		 * @return {Array<UploadingStickerData>}
		 */
		#getAcceptedFiles()
		{
			return this.state.uploadingFiles.filter(
				(sticker) => Type.isNil(sticker.errorCode) && sticker.status !== UploadStatus.error,
			);
		}

		#isEveryFilesUploadComplete()
		{
			return this.#getAcceptedFiles().every((sticker) => sticker.status === UploadStatus.complete);
		}

		hasDeletedStickers()
		{
			return Type.isArrayFilled(this.state.deletedStickers);
		}

		hasTitleChanged()
		{
			return this.state.pack.name !== this.state.title;
		}

		hasAllCurrentStickersDeleted()
		{
			return !Type.isArrayFilled(this.state.stickers);
		}

		#checkTitleLength()
		{
			if (!Type.isStringFilled(this.state.title))
			{
				return true;
			}

			return this.state.title.length > 255;
		}

		/**
		 * The pack is measured by its stickers and the files that can still join it. A file refused
		 * on this side never joins it, and a file whose upload failed is not in it either: the tile
		 * of the latter offers to send the file again, but the place is given away meanwhile rather
		 * than held for a retry that may never come - the retry is measured against the pack anew.
		 */
		getCurrentPackSize()
		{
			return this.state.stickers.length + this.#getAcceptedFiles().length;
		}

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
			this.updateEditButton();
		};

		/**
		 * The parts of the change are taken apart one by one: a part the server applied leaves the
		 * form with nothing to send again, a refused one is named to the user and stays pending.
		 *
		 * @param {{
		 *     rename?: {error: ?object},
		 *     deleteStickers?: {error: ?object},
		 *     addStickers?: {error: ?object, data: {stickers: Array<StickerState>}},
		 * }} result
		 * @param {Array<UploadingStickerData>} [sentFiles] the files this press sent to the pack
		 */
		processChangeResult(result, sentFiles = [])
		{
			// the addition is read before the removals: its answer predates them and still names them
			this.#processAdditionResult(result.addStickers, sentFiles);
			this.#processRenameResult(result.rename);
			this.#processDeleteResult(result.deleteStickers);
		}

		/**
		 * Files the pack took are stickers of the pack now: their tiles give way to the stickers the
		 * server answered with, so a form kept open by a refused part neither sends them a second
		 * time nor counts them twice. The answer names the whole pack, and the stickers of this very
		 * call are the ones the form did not know about yet.
		 *
		 * @param {?{error: ?object, data: {stickers: Array<StickerState>}}} addStickers
		 * @param {Array<UploadingStickerData>} sentFiles
		 */
		#processAdditionResult(addStickers, sentFiles)
		{
			if (Type.isNil(addStickers) || !Type.isNil(addStickers.error))
			{
				return;
			}

			const knownIds = new Set([
				...this.state.stickers.map((sticker) => sticker.id),
				...this.state.deletedStickers,
			]);
			const sentIds = new Set(sentFiles.map((sticker) => sticker.stickerId));

			this.state.stickers.push(
				...(addStickers.data?.stickers ?? []).filter((sticker) => !knownIds.has(sticker.id)),
			);
			this.state.uploadingFiles = this.state.uploadingFiles
				.filter((sticker) => !sentIds.has(sticker.stickerId))
			;
			// the pack answered for every file sent: a form closing later has nothing of them to drop
			this.uploadQueue.releaseStickers([...sentIds]);
		}

		/**
		 * @param {?{error: ?object}} rename outcome of the rename, absent when none was asked for
		 */
		#processRenameResult(rename)
		{
			if (Type.isNil(rename))
			{
				return;
			}

			if (!Type.isNil(rename.error))
			{
				StickerNotifier.showRenamePackError(this.props.parentWidget);

				return;
			}

			// the name of the pack is the saved one now, and the form has nothing left to rename
			this.state.pack = { ...this.state.pack, name: this.state.title };
		}

		/**
		 * The removals the server applied leave the form; a removal it holds back - the last sticker
		 * of a pack whose additions were refused - is drawn again, in the place it was taken from. Kept
		 * pending instead, it would be a change of a form that shows none: the tile is gone, so it can
		 * be neither brought back nor removed a second time, and a pack left with no tile at all takes
		 * the save button away with it.
		 *
		 * Drawn again, the sticker awaits nothing: it is the only one the pack has left, and a removal
		 * kept pending for it would arm the button with the very change the form refuses - a grid gone
		 * empty takes the button away, and a pack asked to part with its last sticker is deleted whole
		 * by the server. Removed again, it joins the pending ones as any other, and the press that
		 * carries it needs the files that take its place.
		 *
		 * A refusal is read by the very same answer: the removals reached the stickers it names before
		 * they stopped, and those are gone from the pack whatever the reason says about the rest. Only
		 * the stickers the answer leaves out stay pending, so the next press asks for them alone.
		 *
		 * @param {?{error: ?object, data?: {ids?: Array<number>}}} deleteStickers outcome of the removals,
		 *   absent when none were asked for
		 */
		#processDeleteResult(deleteStickers)
		{
			if (Type.isNil(deleteStickers))
			{
				return;
			}

			const isRefused = !Type.isNil(deleteStickers.error);
			if (isRefused)
			{
				StickerNotifier.showDeleteStickersError(this.props.parentWidget);
			}

			// an answer that names no stickers applied the removals as they were asked for, while a
			// refusal naming none reached nothing at all
			const unnamedIds = isRefused ? [] : this.state.deletedStickers;
			const removedIds = new Set(Type.isArray(deleteStickers.data?.ids) ? deleteStickers.data.ids : unnamedIds);
			const pendingIds = this.state.deletedStickers.filter((stickerId) => !removedIds.has(stickerId));

			// the answer is the whole word about the removals: what it applied leaves the grid whatever the
			// form drew before it, what it held back comes back to the place it was taken from
			this.state.stickers = this.state.stickers.filter((sticker) => !removedIds.has(sticker.id));

			if (isRefused)
			{
				// what the removal took is gone for good, and the rest are drawn again still awaiting
				// it: their places are kept for the answer the next press brings
				this.state.deletedStickers = pendingIds;
				removedIds.forEach((stickerId) => this.#removedStickers.delete(stickerId));
				this.#restoreRemovedStickers(this.state.deletedStickers);

				return;
			}

			this.#restoreRemovedStickers(pendingIds);

			this.state.deletedStickers = [];
			this.#removedStickers.clear();
		}

		/**
		 * Puts the stickers back where they were taken from. The place of each was written down against the
		 * grid as it stood at that moment, so the last one taken is the first one given back: undone in the
		 * order they were removed, the places would be counted against a grid shorter than the one they were
		 * written for.
		 *
		 * @param {Array<number>} stickerIds in the order the stickers were removed
		 */
		#restoreRemovedStickers(stickerIds)
		{
			[...stickerIds].reverse().forEach((stickerId) => {
				const removed = this.#removedStickers.get(stickerId);
				if (!removed || this.state.stickers.some((sticker) => sticker.id === stickerId))
				{
					return;
				}

				this.state.stickers.splice(Math.min(removed.index, this.state.stickers.length), 0, removed.sticker);
			});
		}

		/**
		 * A file the server refused leaves the form: it was taken here, uploaded and turned down
		 * for what it is, so sending it a second time would earn the same answer and its tile has
		 * nothing left to offer. The file is named by a line under the tiles instead. A refusal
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

			const matched = StickerService.matchRefusals(refusals, this.state.uploadingFiles);
			const refusedIds = new Set(matched.map(({ sticker }) => sticker.stickerId));
			// the files are read while the form still holds them: a refusal names the limits of its own kind
			const readRefusals = StickerService.readRefusals(refusals, this.state.uploadingFiles);

			this.state.refusals.push(...matched.map(({ sticker, code }) => ({
				name: sticker.name,
				reason: StickerRefusalText.getMessage(code),
			})));
			this.state.uploadingFiles = this.state.uploadingFiles
				.filter((sticker) => !refusedIds.has(sticker.stickerId))
			;

			this.updateEditButton();
			this.#redrawGrid();

			StickerNotifier.showRefusals(readRefusals, this.props.parentWidget);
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
					testId: 'sticker-pack-editor-refusals',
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
	}

	module.exports = { StickerPackEditor };
});
