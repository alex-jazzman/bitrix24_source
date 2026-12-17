/**
 * @module im/messenger/controller/dialog/lib/attach-preview/src/link
 */
jn.define('im/messenger/controller/dialog/lib/attach-preview/src/link', (require, exports, module) => {
	const { Type } = require('type');

	const { AttachPickerId } = require('im/messenger/const');
	const { LoggerManager } = require('im/messenger/lib/logger');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { Loc } = require('im/messenger/loc');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { PreviewSession } = require('im/messenger/controller/dialog/lib/attach-preview/src/session');

	const logger = LoggerManager.getInstance().getLogger('dialog--attach-preview');

	const SEND_MODE = 'send';
	const SEND_MAX_COUNT = 100;
	const DISK_MAX_COUNT = 1;
	const MEDIA_TYPE_ANY = 'any';
	const SHEET_CONTEXT_FULL = 'full';
	const SHEET_CONTEXT_DEVICE = 'device';

	/**
	 * The sources of the paperclip sheet opened through the shared native picker.
	 * @type {Record<string, 'gallery' | 'disk'>}
	 */
	const PICKER_SOURCES = Object.freeze({
		[AttachPickerId.mediateka]: 'gallery',
		[AttachPickerId.disk]: 'disk',
	});

	/**
	 * The sources of the paperclip sheet opened as a system screen (`AttachmentPreviewEntrySource`).
	 * @type {Record<string, AttachmentPreviewEntrySource>}
	 */
	const SYSTEM_SOURCES = Object.freeze({
		[AttachPickerId.camera]: 'camera',
		[AttachPickerId.files]: 'files',
	});

	/**
	 * LINK-01: the link between the chat and the native attachment preview, one per dialog.
	 *
	 * The only JS caller of `dialogs.openAttachmentPicker`, `dialogs.openSystemSource` and
	 * `chat.dialog.openAttachmentPreview` (types: `mobile/dev/janative/types/dialogs/attachment.d.ts`).
	 * The link neither publishes nor edits: every `open*` resolves with the outcome of the opening and the owner
	 * decides what to do with it.
	 * - `PreviewResult` - `completed` of the preview plus the `mode` the path was opened in;
	 * - `null` - the path ended without a preview: `closedEmpty` of the picker, `cancelled` of the system screen,
	 *   a repeated call while a path is open, an integration error (logged, nothing is shown instead).
	 *
	 * @class AttachPreviewLink
	 */
	class AttachPreviewLink
	{
		/** @type {DialogId} */
		#dialogId;
		/** @type {AttachPreviewNativeApi} */
		#nativeApi;
		/** @type {() => string} */
		#getText;
		/** @type {AttachPreviewChatContext} */
		#chatContext;
		/** @type {(context: AttachSheetContext, onItemSelected?: (itemId: AttachSheetItemId) => void) => void} */
		#onAttachRequested;
		/** @type {PreviewSession | null} */
		#session = null;

		/**
		 * @param {AttachPreviewLinkOptions} options
		 * `chatContext` (`{ dialogType, background? }`) is built by the owner from the settings of `chat.dialog`;
		 * `onAttachRequested(context, onItemSelected?)` raises the paperclip sheet of the given context:
		 * `full` after a picker closed empty - its tiles go to `openFromSheet`; `device` over the live preview -
		 * the tile chosen there goes to `onItemSelected`.
		 */
		constructor({ dialogId, nativeApi, getText, chatContext, onAttachRequested })
		{
			this.#dialogId = dialogId;
			this.#nativeApi = nativeApi;
			this.#getText = getText;
			this.#chatContext = chatContext;
			this.#onAttachRequested = onAttachRequested;
		}

		/**
		 * Whether a path is open: from the native call until `completed` (or the end without a preview).
		 *
		 * @return {boolean}
		 */
		get active()
		{
			return Boolean(this.#session?.isOpen);
		}

		/**
		 * Opens the path of a tile of the paperclip sheet: the gallery and the Drive go through the shared picker
		 * that opens the preview itself, the camera and the files open the preview after the system screen.
		 *
		 * @param {AttachSheetItemId} sourceId `AttachPickerId.mediateka | disk | camera | files`
		 * @return {Promise<PreviewResult | null>}
		 */
		openFromSheet(sourceId)
		{
			if (this.active)
			{
				return Promise.resolve(null);
			}

			if (PICKER_SOURCES[sourceId])
			{
				return this.#openPicker(PICKER_SOURCES[sourceId]);
			}

			if (SYSTEM_SOURCES[sourceId])
			{
				return this.#openSystemSource(SYSTEM_SOURCES[sourceId]);
			}

			logger.error(`${this.constructor.name}.openFromSheet: unknown source`, sourceId, this.#dialogId);

			return Promise.resolve(null);
		}

		/**
		 * Edits the attachments of a sent message in the preview (S8).
		 *
		 * @param {{ items: Array<MessageImage | MessageVideo | MessageFile>, text: string }} edit
		 * `items` - a flat list of the attachments of the message from `toMessageFormat()`
		 * @return {Promise<PreviewResult | null>}
		 */
		openForEdit(edit)
		{
			throw new Error('not implemented');
		}

		/**
		 * Edits the attachments of a sent message starting from a source of the paperclip sheet (S8).
		 *
		 * @param {AttachSheetItemId} sourceId
		 * @param {{ items: Array<MessageImage | MessageVideo | MessageFile>, text: string }} edit
		 * `items` - `[]`: the message has no attachments yet
		 * @return {Promise<PreviewResult | null>}
		 */
		openEditFromAttach(sourceId, edit)
		{
			throw new Error('not implemented');
		}

		/**
		 * A request to close the live native object. The opening is resolved by the `completed` of the preview
		 * or by the `cancelled` of the system screen the native side sends in reply; the picker before its preview
		 * closes without an event, so the opening is resolved with `null` at once.
		 */
		close()
		{
			this.#session?.close();
		}

		/**
		 * The dialog is gone: the opening ends with a synthesized `dismiss`, the live picker or system screen
		 * is asked to close, and their late answers open nothing.
		 */
		dispose()
		{
			this.#session?.dispose();
		}

		/**
		 * @param {'gallery' | 'disk'} source
		 * @return {Promise<PreviewResult | null>}
		 */
		#openPicker(source)
		{
			const isDisk = source === 'disk';
			const params = { source };

			if (isDisk)
			{
				params.dataSource = this.#getDiskDataSource();
				if (!Type.isStringFilled(params.dataSource.url))
				{
					logger.error(`${this.constructor.name}.openFromSheet: the Drive has no url`, this.#dialogId);

					return Promise.resolve(null);
				}
			}

			const text = this.#getInputText();
			const maxCount = isDisk ? DISK_MAX_COUNT : SEND_MAX_COUNT;
			params.maxCount = maxCount;
			params.preview = {
				mode: SEND_MODE,
				text,
				maxCount,
				showAttachButton: !isDisk,
				chatContext: this.#chatContext,
			};

			const session = this.#startSession(text);
			const picker = this.#callNative('openAttachmentPicker', params);
			if (!picker)
			{
				session.settle(null);

				return session.promise;
			}

			session.attachPicker(picker);

			picker.on('previewOpened', (preview) => {
				this.#bindPreview(session, preview, {
					sheetContext: isDisk ? null : SHEET_CONTEXT_DEVICE,
					maxCount,
				});
			});
			picker.on('closedEmpty', () => {
				if (!session.isOpen)
				{
					return;
				}

				session.settle(null);
				this.#onAttachRequested(SHEET_CONTEXT_FULL);
			});
			picker.on('selected', () => {
				if (!session.isOpen)
				{
					return;
				}

				// with `preview` the picker must continue into the preview instead of giving the files away
				logger.error(`${this.constructor.name}.openFromSheet: selected of a picker with preview`, source);
				if (!session.preview)
				{
					session.settle(null);
				}
			});

			return session.promise;
		}

		/**
		 * @param {AttachmentPreviewEntrySource} entrySource
		 * @return {Promise<PreviewResult | null>}
		 */
		#openSystemSource(entrySource)
		{
			const text = this.#getInputText();
			const session = this.#startSession(text);

			const isOpened = this.#listenSystemSource(session, entrySource, {
				onSelected: (items) => {
					if (!session.isOpen)
					{
						return;
					}

					if (session.isCloseRequested)
					{
						session.settle(null);

						return;
					}

					// the native side keeps the first `maxCount` and reports the rest with `sendBlocked` after the show
					const preview = this.#callNative('openAttachmentPreview', {
						mode: SEND_MODE,
						entrySource,
						backHandling: 'parent',
						items,
						text,
						maxCount: SEND_MAX_COUNT,
						showAttachButton: true,
						chatContext: this.#chatContext,
					});
					if (!preview)
					{
						session.settle(null);

						return;
					}

					this.#bindPreview(session, preview, {
						sheetContext: SHEET_CONTEXT_DEVICE,
						maxCount: SEND_MAX_COUNT,
					});
				},
				onCancelled: () => session.settle(null),
			});

			if (!isOpened)
			{
				session.settle(null);
			}

			return session.promise;
		}

		/**
		 * Opens the camera or the files of the device, keeps the screen in the session while it is open
		 * and gives the first answer to one of the handlers.
		 *
		 * @param {PreviewSession} session
		 * @param {AttachmentPreviewEntrySource} source
		 * @param {{ onSelected: (items: AttachmentPickedItem[]) => void, onCancelled: () => void }} handlers
		 * @return {boolean} false when the screen could not be opened
		 */
		#listenSystemSource(session, source, { onSelected, onCancelled })
		{
			/** @type {AttachmentSystemSource | null} */
			const systemSource = this.#callNative('openSystemSource', { source, mediaType: MEDIA_TYPE_ANY });
			if (!systemSource)
			{
				return false;
			}

			session.attachSource(systemSource);

			const unsubscribe = () => {
				systemSource.off('selected', handleSelected);
				systemSource.off('cancelled', handleCancelled);
				session.detachSource();
			};

			const handleSelected = (items) => {
				unsubscribe();
				if (session.isDisposed)
				{
					return;
				}

				onSelected(items);
			};

			const handleCancelled = () => {
				unsubscribe();
				onCancelled();
			};

			systemSource.on('selected', handleSelected);
			systemSource.on('cancelled', handleCancelled);

			return true;
		}

		/**
		 * The service signals of the live preview. The sheet context is fixed by the source of the first show:
		 * a set from the device gets the truncated sheet, a set from the Drive has no paperclip (`null`).
		 *
		 * @param {PreviewSession} session
		 * @param {AttachmentPreview} preview
		 * @param {{ sheetContext: AttachSheetContext | null, maxCount: number }} options
		 */
		#bindPreview(session, preview, { sheetContext, maxCount })
		{
			session.attachPreview(preview);
			if (session.preview !== preview)
			{
				// nobody would publish its `completed`: the screen is not left to the user
				preview.close();

				return;
			}

			preview.on('attachRequested', () => {
				if (!session.isOpen)
				{
					return;
				}

				if (!sheetContext)
				{
					logger.error(`${this.constructor.name}.attachRequested: the set has no paperclip`, this.#dialogId);

					return;
				}

				this.#onAttachRequested(sheetContext, (sourceId) => this.#addOverPreview(session, sourceId));
			});

			preview.on('backRequested', (event) => {
				if (!session.isOpen)
				{
					return;
				}

				const entrySource = event?.entrySource;
				if (!Object.values(SYSTEM_SOURCES).includes(entrySource))
				{
					logger.error(`${this.constructor.name}.backRequested: unknown entrySource`, entrySource);

					return;
				}

				this.#appendFromSystemSource(session, entrySource);
			});

			preview.on('sendBlocked', (event) => {
				const isCutByLimit = event?.reason === 'limit' && Type.isNumber(event.dropped) && event.dropped > 0;
				if (!session.isOpen || !isCutByLimit)
				{
					return;
				}

				// the native side shows the limit toast; the event keeps the analytics of today's one
				AnalyticsService.getInstance().sendToastShownGalleryLimitExceeded({
					dialogId: this.#dialogId,
					filesCount: maxCount,
				});
			});
		}

		/**
		 * A choice in the truncated sheet; the sheet calls it after its `close(callback)`.
		 *
		 * @param {PreviewSession} session
		 * @param {AttachSheetItemId} sourceId
		 */
		#addOverPreview(session, sourceId)
		{
			const preview = session.preview;
			if (!session.isOpen || !preview)
			{
				return;
			}

			if (sourceId === AttachPickerId.mediateka)
			{
				preview.openPicker({ source: 'gallery' });

				return;
			}

			if (sourceId === AttachPickerId.disk)
			{
				const dataSource = this.#getDiskDataSource();
				if (!Type.isStringFilled(dataSource.url))
				{
					logger.error(`${this.constructor.name}.addOverPreview: the Drive has no url`, this.#dialogId);

					return;
				}

				preview.openPicker({ source: 'disk', dataSource });

				return;
			}

			if (SYSTEM_SOURCES[sourceId])
			{
				this.#appendFromSystemSource(session, SYSTEM_SOURCES[sourceId]);

				return;
			}

			logger.error(`${this.constructor.name}.addOverPreview: unknown source`, sourceId, this.#dialogId);
		}

		/**
		 * The system screen opens over the live preview and its answer goes to the end of the set as is.
		 * While a screen is open it is not opened again: the native side would return the same object
		 * and its answer would be appended twice.
		 * A `selected` that comes after the preview was closed is not dropped: when the closed preview accepts
		 * nothing, the user is told the files were not added. A cut off by the live preview is explained by it.
		 *
		 * @param {PreviewSession} session
		 * @param {AttachmentPreviewEntrySource} source
		 */
		#appendFromSystemSource(session, source)
		{
			if (session.source)
			{
				return;
			}

			this.#listenSystemSource(session, source, {
				onSelected: (items) => {
					const result = session.preview.appendItems(items);
					if (result?.accepted === 0 && !session.isOpen)
					{
						Notification.showToastWithParams({
							message: Loc.getMessage('IMMOBILE_MESSENGER_ATTACH_PREVIEW_FILES_NOT_ADDED'),
						});
					}
				},
				onCancelled: () => {},
			});
		}

		/**
		 * An integration error of the native side: the call is logged and gives no object, so the caller
		 * ends its path instead of leaving the link busy until the chat is reopened.
		 *
		 * @param {'openAttachmentPicker' | 'openSystemSource' | 'openAttachmentPreview'} methodName
		 * @param {object} params
		 * @return {AttachmentPicker | AttachmentSystemSource | AttachmentPreview | null}
		 */
		#callNative(methodName, params)
		{
			let nativeObject = null;
			try
			{
				nativeObject = this.#nativeApi[methodName](params);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.${methodName}: the native call failed`, error, this.#dialogId);

				return null;
			}

			if (!nativeObject)
			{
				logger.error(`${this.constructor.name}.${methodName}: no native object`, this.#dialogId);

				return null;
			}

			return nativeObject;
		}

		/**
		 * @param {string} text
		 * @return {PreviewSession}
		 */
		#startSession(text)
		{
			this.#session = new PreviewSession({ mode: SEND_MODE, text });

			return this.#session;
		}

		/**
		 * @return {string}
		 */
		#getInputText()
		{
			const text = this.#getText();

			return Type.isString(text) ? text : '';
		}

		/**
		 * The keys of today's Drive call without `multiple` and without the old restrictions in `url`.
		 *
		 * @return {AttachmentDiskDataSource}
		 */
		#getDiskDataSource()
		{
			const userId = MessengerParams.getUserId();
			const url = userId > 0
				? `${MessengerParams.getSiteDir()}mobile/?mobile_action=disk_folder_list`
					+ `&type=user&path=%2F&entityId=${userId}`
				: '';

			return {
				url,
				TABLE_SETTINGS: {
					searchField: true,
					showtitle: true,
					modal: true,
					name: Loc.getMessage('IMMOBILE_MESSENGER_ATTACH_PREVIEW_DISK_TITLE'),
				},
			};
		}
	}

	module.exports = { AttachPreviewLink };
});
