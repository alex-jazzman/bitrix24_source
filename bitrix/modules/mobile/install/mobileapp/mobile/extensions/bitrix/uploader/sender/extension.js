/**
 * @module uploader/sender
 */
jn.define('uploader/sender', (require, exports, module) => {
	/**
	 * Emits the events of FileDataSenderEvents.
	 *
	 * @implements {IFileDataSender}
	 */
	class BaseFileDataSender
	{
		constructor({ content, size, name, start, end, token, type }) {
			this.token = token || '';
			this.isLastChunk = end === size;
			this.config = {
				binary: true,
				prepareData: false,
				headers: {
					'Content-Type': type,
					'X-Upload-Content-Name': encodeURI(name),
					'Content-Range': `bytes ${start}-${end - 1}/${size}`,
				},
				getParameters: {
					token,
				},
				onprogressupload: (data) => this.onProgress(data),
				onCreate: (xhr) => {
					// Kept while the sender lives: abort() interrupts the request left without a response.
					this.xhr = xhr;
				},
				data: content,
			};
			/** @type {FileDataSenderXhr|null} */
			this.xhr = null;
			this.hasResponse = false;
			this.isStale = false;
			this.emmiter = new JNEventEmitter();
		}

		/**
		 * Stays silent once the request is aborted.
		 *
		 * @param {keyof FileDataSenderEvents} eventName
		 * @param {FileDataSenderEvents[keyof FileDataSenderEvents]} [args]
		 */
		emit(eventName, args = [])
		{
			if (!this.isStale)
			{
				this.emmiter.emit(eventName, args);
			}
		}

		/**
		 * @param {UploadProgressEvent} event
		 */
		onProgress(event) {
			this.emit('progress', [event]);
		}

		/**
		 * Emits chunkResponse once, at the first response of the request, a success or a failure.
		 */
		onResponse()
		{
			if (!this.hasResponse)
			{
				this.hasResponse = true;
				this.emit('chunkResponse');
			}
		}

		chunkUploaded(result) {
			const eventName = this.isLastChunk ? 'committed' : 'chunkUploaded';
			console.error(eventName);
			this.emit(eventName, [result]);
		}

		on(event, func) {
			this.emmiter.on(event, func);

			return this;
		}

		send() {
			BX.ajax.runAction(this.methodName(), this.config)
				.then(
					(result) => {
						this.onResponse();
						if (!result.status || result.status !== 'success')
						{
							this.emit('error', [{ code: 0, message: 'wrong response', response: result }]);
						}
						else
						{
							if (result.data.token && (!this.token || this.token === ''))
							{
								this.token = result.data.token;
								this.emit('newToken', [result.data.token]);
							}

							this.chunkUploaded(result);
						}
					},
				)
				.catch((data) => {
					this.onResponse();
					this.emit('failed', [data]);
				});
		}

		/**
		 * Interrupts the request left without a response; the sender goes silent after it.
		 *
		 * @returns {boolean} false when the request has already got a response
		 */
		abort()
		{
			if (this.hasResponse)
			{
				return false;
			}

			this.isStale = true;
			try
			{
				this.xhr?.abort();
			}
			catch (error)
			{
				console.error('BaseFileDataSender: abort failed', error);
			}

			return true;
		}

		methodName() {
			throw new Error('methodName() must be override in subclass');
		}
	}

	/**
	 * @class ModernFileDataSender
	 */
	class ModernFileDataSender extends BaseFileDataSender
	{
		constructor(data)
		{
			super(data);
			this.controller = data.controller;
			this.controllerOptions = data.controllerOptions;
			this.config.getParameters.controller = data.controller;
			this.config.getParameters.controllerOptions = data.controllerOptions;
		}

		methodName() {
			return 'ui.fileuploader.upload';
		}
	}

	class DiskFileDataSender extends BaseFileDataSender
	{
		constructor(data)
		{
			super(data);
			this.folderId = data.folderId;
			this.filename = data.name;
			this.type = data.type;
			this.disableAutoCommit = data.disableAutoCommit;
			this.config.getParameters.filename = data.name;
			this.config.getParameters.folderId = data.folderId;
			// this.config.url = `/bitrix/services/main/ajax.php?action=${this.methodName()}&filename=${data.name}&token=${this.token}`
		}

		methodName() {
			return 'disk.api.content.upload';
		}

		chunkUploaded(result) {
			if (this.isLastChunk)
			{
				const body = '';
				const headers = { 'X-Upload-Content-Type': this.type };
				const commitConfig = {
					method: 'POST',
					dataType: 'json',
					prepareData: false,
					headers,
					data: body,
					uploadBinary: true,
					url: `/bitrix/services/main/ajax.php?action=disk.api.file.createByContent&filename=${
						this.filename
					}&folderId=${this.folderId
					}&contentId=${this.token
					}&generateUniqueName=Y`,
				};

				const rollbackConfig = {
					method: 'POST',
					dataType: 'json',
					prepareData: false,
					data: body,
					url: `/bitrix/services/main/ajax.php?action=disk.api.content.rollbackUpload&token=${this.token}`,
				};

				if (this.disableAutoCommit)
				{
					this.emit('committed', [{
						commitConfig,
						rollbackConfig,
						token: this.token,
					}]);
				}
				else
				{
					BX.ajax(commitConfig).then((res) => {
						this.emit('committed', [res]);
					}).catch((error) => {
						// this.status = Statuses.FAILED;
						// this.callListener(TaskEventConsts.FILE_CREATED_FAILED, {error: error});
						// resolve();
					});
				}
			}
			else
			{
				this.emit('chunkUploaded', [result]);
			}
		}
	}

	module.exports = { ModernFileDataSender, DiskFileDataSender };
});
