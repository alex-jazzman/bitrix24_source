/**
 * @module note/kb/src/uploads
 */
jn.define('note/kb/src/uploads', (require, exports, module) => {
	const { Type } = require('type');
	const { UploaderClient } = require('uploader/client');
	const { getMimeType } = require('utils/file');

	// The queue of uploads is one for the whole app, and the prefix of the client is what tells our
	// tasks from the tasks of every other screen standing in it.
	const UPLOADER_CONTEXT = 'note/kb';

	// The receiver of the page, the very one the browser uploads into: the file lands where the
	// browser puts it, without a copy on the personal Disk of the reader.
	const UPLOAD_CONTROLLER = 'note.infrastructure.controller.editorUploaderController';

	function readText(value)
	{
		return Type.isStringFilled(value) ? value : '';
	}

	function readCount(value)
	{
		const count = Number(value);

		return Number.isFinite(count) && count > 0 ? count : 0;
	}

	/**
	 * The share of the upload as the page is told it: from zero to one. The uploader counts in
	 * percents, and a percent outside its own range is no share at all.
	 */
	function readFraction(data)
	{
		if (!Type.isPlainObject(data))
		{
			return 0;
		}

		const percent = Number(data.percent);
		if (!Number.isFinite(percent))
		{
			return 0;
		}

		return Math.min(1, Math.max(0, percent / 100));
	}

	/**
	 * The text of the refusal as the reader is shown it. A refusal of the receiver arrives as a list
	 * of errors, and a system one is a line for the log and not for the reader.
	 */
	function readErrorMessage(source)
	{
		if (!Type.isPlainObject(source))
		{
			return '';
		}

		const errors = Array.isArray(source.errors) ? source.errors : [];
		const readable = errors.find(
			(error) => Type.isPlainObject(error) && error.system !== true && readText(error.message) !== '',
		);

		return readText(readable?.message) || readText(source.message);
	}

	/**
	 * The fields the page builds the node of the attachment out of. The ones of the document live in
	 * the custom data of the receiver, the ones of the file itself lie beside them.
	 *
	 * @return {?object} null when the answer carries no file the page could build a node from
	 */
	function buildFilePayload(result)
	{
		const file = Type.isPlainObject(result.data) ? result.data.file : null;
		if (!Type.isPlainObject(file))
		{
			return null;
		}

		const customData = Type.isPlainObject(file.customData) ? file.customData : {};
		const showUrl = readText(customData.showUrl);

		return {
			fileId: readCount(customData.fileId),
			documentId: readCount(customData.documentId),
			collectionId: readCount(customData.collectionId),
			showUrl,
			downloadUrl: readText(file.downloadUrl) || showUrl,
			viewerAttrs: Type.isPlainObject(customData.viewerAttrs) ? customData.viewerAttrs : {},
			name: readText(file.name),
			size: readCount(file.size),
			mimeType: readText(file.type),
		};
	}

	/**
	 * Uploads of files of the device: one queue of the app, one label per file, and three events back
	 * to the page.
	 *
	 * A label the shell no longer knows is a label nobody hears about any more: a task taken off by
	 * the reader leaving the editing must not send a finished file into an editor that is gone.
	 */
	class NoteKbUploads
	{
		/**
		 * @param {object} handlers each receives the label of the upload first
		 * @param {function(string, number): void} handlers.onProgress
		 * @param {function(string, object): void} handlers.onDone
		 * @param {function(string, string): void} handlers.onFailed
		 */
		constructor({ onProgress, onDone, onFailed })
		{
			this.onProgress = onProgress;
			this.onDone = onDone;
			this.onFailed = onFailed;
			this.client = null;
			this.liveUploads = new Set();
			// Last whole percent reported to the page, by task: what the page has already drawn.
			this.sentProgress = new Map();
		}

		getClient()
		{
			if (!this.client)
			{
				this.client = new UploaderClient(UPLOADER_CONTEXT);
				this.client
					.on('progress', this.handleProgress)
					.on('done', this.handleDone)
					.on('error', this.handleError)
				;
			}

			return this.client;
		}

		/**
		 * @param {object} file as the picker left it: the label of the upload and the path on the device
		 * @param {object} options of the receiver, taken from the request of the choice
		 */
		start(file, options)
		{
			const uploadId = readText(file.uploadId);
			const url = readText(file.url);
			if (uploadId === '' || url === '')
			{
				return;
			}

			const name = readText(file.name);
			const type = readText(file.type);

			this.liveUploads.add(uploadId);
			this.getClient().addTask({
				taskId: uploadId,
				controller: UPLOAD_CONTROLLER,
				// An object, and deliberately not a string: the uploader encodes the options to JSON
				// itself on the way to the server, and a string of ours would arrive there encoded
				// twice — empty options, a document of zero and a silent refusal by rights.
				controllerOptions: options,
				name,
				type,
				mimeType: getMimeType(type, name),
				url,
			});
		}

		/**
		 * The reader left the editing before the file arrived. The task is taken off and the label is
		 * forgotten: whatever the app says about it afterwards is said to nobody.
		 */
		cancel(uploadId)
		{
			if (!this.liveUploads.has(uploadId))
			{
				return;
			}

			this.liveUploads.delete(uploadId);
			this.sentProgress.delete(uploadId);
			this.getClient().cancelTask(uploadId);
		}

		/**
		 * The screen is closing. Every task still in flight is taken off first: the queue belongs to the
		 * app and outlives the screen, so a task left in it finishes and attaches a file to a document
		 * whose text has no block for it — and nobody is left to be told.
		 */
		destroy()
		{
			for (const uploadId of this.liveUploads)
			{
				this.client?.cancelTask(uploadId);
			}

			this.liveUploads.clear();
			this.sentProgress.clear();
			this.client?.destroy();
			this.client = null;
		}

		handleProgress = (uploadId, data) => {
			if (!this.liveUploads.has(uploadId))
			{
				return;
			}

			// The page draws the share in whole percent, and every notification it gets costs it a walk
			// over the whole document and a redraw. What would not move the tile is not sent at all.
			const fraction = readFraction(data);
			const percent = Math.round(fraction * 100);
			if (this.sentProgress.get(uploadId) === percent)
			{
				return;
			}

			this.sentProgress.set(uploadId, percent);
			this.onProgress(uploadId, fraction);
		};

		handleDone = (uploadId, eventData) => {
			if (!this.liveUploads.has(uploadId))
			{
				return;
			}

			this.liveUploads.delete(uploadId);
			this.sentProgress.delete(uploadId);

			const result = Type.isPlainObject(eventData) ? eventData.result : null;
			if (!Type.isPlainObject(result) || result.status !== 'success')
			{
				this.onFailed(uploadId, readErrorMessage(result));

				return;
			}

			const file = buildFilePayload(result);
			if (file === null)
			{
				this.onFailed(uploadId, '');

				return;
			}

			this.onDone(uploadId, file);
		};

		handleError = (uploadId, eventData) => {
			if (!this.liveUploads.has(uploadId))
			{
				return;
			}

			this.liveUploads.delete(uploadId);
			this.sentProgress.delete(uploadId);
			this.onFailed(uploadId, readErrorMessage(Type.isPlainObject(eventData) ? eventData.error : null));
		};
	}

	module.exports = { NoteKbUploads };
});
