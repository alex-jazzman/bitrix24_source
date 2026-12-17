/**
 * @module im/messenger/controller/dialog/lib/sticker/src/dialogs
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/dialogs', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');
	const { createPromiseWithResolvers } = require('im/messenger/lib/utils');
	const { Feature } = require('im/messenger/lib/feature');
	const { Alert, ButtonType, ConfirmNavigator } = require('alert');

	const { MAX_STICKER_PACK_SIZE } = require('im/messenger/controller/dialog/lib/sticker/src/const');

	/**
	 * Values of the undocumented native picker setting resize.mediaType.
	 */
	const PickerMediaType = {
		image: 0,
		imageAndVideo: 2,
	};

	/**
	 * @class StickerDialogs
	 */
	class StickerDialogs
	{
		/**
		 * @param {(data: {title: string, files: Array<DeviceFile>} | null) => void} onComplete
		 */
		createPack(onComplete)
		{
			this.#selectFiles({
				maxSelectedItems: MAX_STICKER_PACK_SIZE,
				onFilesSelected: async (files) => {
					const title = await this.#createTitle();
					if (Type.isNil(title))
					{
						onComplete(null);

						return;
					}
					onComplete({ title, files });
				},
			});
		}

		/**
		 * @param {number} maxSelectedItems
		 * @param {(data: {files: Array<DeviceFile>}) => void} onComplete
		 */
		createStickers(maxSelectedItems, onComplete)
		{
			this.#selectFiles({
				maxSelectedItems,
				onFilesSelected: (files) => {
					onComplete({ files });
				},
			});
		}

		async renamePack(previousTitle)
		{
			const title = await this.#renameTitle(previousTitle);
			if (Type.isNil(title))
			{
				return null;
			}

			return {
				title,
			};
		}

		/**
		 * Names the files a created pack was left without. The form is about to close, so a tile
		 * has nowhere to carry the reason, and a toast tells reasons, never files: the alert is the
		 * only place left to say which of the picked files did not make it, and the form waits for
		 * the user to read it.
		 *
		 * @param {Array<string>} lines a line per reason, naming the files refused by it
		 * @param {() => void} onClose
		 */
		showRefusedFiles(lines, onClose)
		{
			Alert.alert(
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_CREATED_WITHOUT_FILES_TITLE'),
				lines.join('\n'),
				onClose,
			);
		}

		closeCreationWidget(onClose)
		{
			const confirm = new ConfirmNavigator({
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CLOSE_CREATE_CONFIRM_TITLE'),
				description: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CLOSE_CREATE_CONFIRM_DESCRIPTION'),
				buttons: [
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CONFIRM_CLOSE_BUTTON'),
						type: ButtonType.DESTRUCTIVE,
						onPress: onClose,
					},
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CONFIRM_CANCEL_BUTTON'),
						type: ButtonType.CANCEL,
						onPress: () => {},
					},
				],
			});

			confirm.open();
		}

		deletePack(onDelete)
		{
			const confirm = new ConfirmNavigator({
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_DELETE_PACK_CONFIRM_TITLE'),
				description: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_DELETE_PACK_CONFIRM_DESCRIPTION'),
				buttons: [
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CONFIRM_DELETE_BUTTON'),
						type: ButtonType.DESTRUCTIVE,
						onPress: onDelete,
					},
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CONFIRM_CANCEL_BUTTON'),
						type: ButtonType.CANCEL,
						onPress: () => {},
					},
				],
			});

			confirm.open();
		}

		unlinkPack(onUnlink)
		{
			const confirm = new ConfirmNavigator({
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_UNLINK_PACK_CONFIRM_TITLE'),
				description: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_UNLINK_PACK_CONFIRM_DESCRIPTION'),
				buttons: [
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CONFIRM_DELETE_BUTTON'),
						type: ButtonType.DESTRUCTIVE,
						onPress: onUnlink,
					},
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_CONFIRM_CANCEL_BUTTON'),
						type: ButtonType.CANCEL,
						onPress: () => {},
					},
				],
			});

			confirm.open();
		}

		/**
		 * @return {Promise<string | null>}
		 */
		async #createTitle()
		{
			const { promise, resolve } = createPromiseWithResolvers();

			const buttons = [
				{
					type: ButtonType.DEFAULT,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_CANCEL_BUTTON'),
				},
				{
					type: ButtonType.DEFAULT,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_CONTINUE_BUTTON'),
				},
			];

			navigator.notification.prompt(
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_DESCRIPTION'),
				({ input1: input, buttonIndex }) => {
					resolve(buttonIndex === 2 ? input ?? '' : null);
				},
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_TITLE'),
				buttons,
			);

			return promise;
		}

		async #renameTitle(previousTitle)
		{
			const { promise, resolve } = createPromiseWithResolvers();

			const buttons = [
				{
					type: ButtonType.CANCEL,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_CANCEL_BUTTON'),
				},
				{
					type: ButtonType.DEFAULT,
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_RENAME_BUTTON'),
				},
			];

			navigator.notification.prompt(
				'',
				({ input1: input, buttonIndex }) => {
					if (buttonIndex !== 2 || input === previousTitle)
					{
						resolve(null);
					}

					resolve(input ?? '');
				},
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PROMPT_RENAME_TITLE'),
				buttons,
				previousTitle,
			);

			return promise;
		}

		/**
		 * @param {(files: Array<DeviceFile>) => void} onFilesSelected
		 * @param {number} maxSelectedItems
		 */
		#selectFiles({ onFilesSelected, maxSelectedItems = 10 })
		{
			const items = [
				{ id: 'mediateka' },
				{ id: 'camera' },
			];

			const settings = {
				resize: {
					targetWidth: 512,
					targetHeight: 512,
					sourceType: 1,
					encodingType: 1,
					mediaType: this.#resolvePickerMediaType(),
					allowsEdit: true,
					saveToPhotoAlbum: 0,
					cameraDirection: 0,
					quality: 100,
				},
				maxAttachedFilesCount: maxSelectedItems,
				previewMaxWidth: 512,
				previewMaxHeight: 512,
				attachButton: { items },
				destinationType: 0,
			};

			dialogs.showImagePicker({ settings }, onFilesSelected, () => {});
		}

		/**
		 * The resize block itself is left as is: the native picker skips it for video, so the
		 * only setting that separates the animated form from the existing photo one is mediaType.
		 *
		 * A pack holds stickers of both kinds, so the choice is open to both as long as this
		 * build can make an animated sticker at all.
		 *
		 * @return {number}
		 */
		#resolvePickerMediaType()
		{
			return Feature.isAnimatedStickerUploadAvailable
				? PickerMediaType.imageAndVideo
				: PickerMediaType.image
			;
		}
	}

	module.exports = { StickerDialogs };
});
