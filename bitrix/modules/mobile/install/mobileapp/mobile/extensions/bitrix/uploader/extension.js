// noinspection NpmUsedModulesInstalled

(() => {
	const { ModernFileDataSender, DiskFileDataSender } = jn.require('uploader/sender');
	const { UploadIdleWatchdog, UploadErrorCode } = jn.require('uploader/watchdog');
	const {
		getMimeType,
		getNativeViewerMediaType,
		NativeViewerMediaTypes,
	} = jn.require('utils/file');
	const userId = BX.componentParameters.get('USER_ID', '0');

	/**
	 * The flag is a rollback switch: without a cached value, or when the flag module cannot be read,
	 * the watchdog stays on. The module is resolved here, under the guard, rather than on load,
	 * so that a failure to resolve it never stops the agent.
	 *
	 * @returns {boolean}
	 */
	const isUploadIdleWatchdogEnabled = () => {
		try
		{
			const { FeatureFlagType, getCachedFeatureFlag } = jn.require('feature-flag');

			return getCachedFeatureFlag(FeatureFlagType.UPLOAD_IDLE_WATCHDOG) !== false;
		}
		catch (error)
		{
			console.error('FileUploader: upload idle watchdog flag is not readable', error);

			return true;
		}
	};

	/**
	 * @param {unknown} code
	 * @returns {code is string|number}
	 */
	const isErrorCode = (code) => typeof code === 'string' || Number.isFinite(code);

	/**
	 * Copies the fields of a server error that the clients of the uploader read, each one only when it has
	 * the expected primitive type.
	 *
	 * @param {UploadServerErrorSource} item
	 * @returns {UploadTaskServerError}
	 */
	const buildServerError = ({ code, message, type, system, description, customData }) => {
		/** @type {UploadTaskServerError} */
		const error = { code, message: typeof message === 'string' ? message : '' };
		if (typeof type === 'string')
		{
			error.type = type;
		}

		if (typeof system === 'boolean')
		{
			error.system = system;
		}

		if (typeof description === 'string')
		{
			error.description = description;
		}

		const infoHelperCode = customData?.infoHelperCode;
		if (typeof infoHelperCode === 'string' && infoHelperCode !== '')
		{
			error.customData = { infoHelperCode };
		}

		return error;
	};

	/**
	 * Builds the error of FILE_CREATED_FAILED out of a failed chunk request. Only the listed fields of the expected
	 * types are copied: the rest of the failure, the data of the transport among them, may hold native objects,
	 * and the Android bridge silently drops a component event whose data holds one.
	 *
	 * @param {UploadChunkFailure|null} failure
	 * @returns {UploadTaskError|UploadTaskResponseError}
	 */
	const buildChunkFailedError = (failure) => {
		const requestError = { message: 'Ajax request error', code: 0 };
		try
		{
			if (!failure || typeof failure !== 'object' || failure.xhr)
			{
				return requestError;
			}

			if (Array.isArray(failure.errors))
			{
				const errors = failure.errors
					.filter((item) => item && isErrorCode(item.code))
					.map((item) => buildServerError(item))
				;

				return errors.length > 0 ? { status: 'error', errors } : requestError;
			}

			if (isErrorCode(failure.code))
			{
				return {
					code: failure.code,
					message: typeof failure.message === 'string' ? failure.message : '',
				};
			}
		}
		catch
		{
			// A throwing getter or a proxy in the failure must not keep the task from failing.
		}

		return requestError;
	};

	/**
	 *
	 * @param {Object} fileData
	 * @param defaultChunk
	 * @constructor
	 */
	BX.FileUploadTask = function(fileData, defaultChunk)
	{
		if (fileData)
		{
			this.applyData(fileData);
		}

		this.chunkSize = defaultChunk;
		this.fileEntry = null;
		this.listener = (_) => null;
		this.token = null;
		this.status = Statuses.PENDING;
		this.lastEventData = { event: TaskEventConsts.TASK_CREATED, data: {} };
	};

	BX.FileUploadTask.Statuses = {
		PENDING: 0,
		PROGRESS: 1,
		DONE: 2,
		CANCELLED: 3,
		FAILED: 4,
	};

	/**
	 * @readonly
	 * @typedef {number} TaskStatus
	 * @enum {TaskStatus}
	 */

	let Statuses = BX.FileUploadTask.Statuses;

	BX.FileUploadTask.prototype = {
		progress: { byteSent: 0, percent: 0 },
		/**
		 * @type {TaskStatus}
		 */
		status: Statuses.PROGRESS,
		lastEventData: {},
		wasProcessed: false,
		beforeCommitAction: null,
		afterCommitAction: null,
		beforeInitAction: null,
		applyData(fileData)
		{
			console.error(fileData);
			this.id = fileData.taskId || '';
			this.fileData = fileData;
		},

		async start()
		{
			this.status = Statuses.PROGRESS;
			this.startTime = Date.now();

			let url = null;
			if (this.fileData.url.startsWith('file://'))
			{
				url = this.fileData.url;
			}
			else
			{
				url = `file://${this.fileData.url}`;
			}

			try
			{
				await this.initFileData();
				if (!this.fileEntry.folderId && !this.fileEntry.controller)
				{
					this.status = Statuses.FAILED;
					this.callListener(TaskEventConsts.TASK_STARTED_FAILED, {
						error: { code: 4, message: "Property 'folderId' or 'controller' are not set" },
					});
				}
				else
				{
					this.callListener(TaskEventConsts.FILE_UPLOAD_START, {});
					this.onNext();
				}
			}
			catch (e)
			{
				this.status = Statuses.FAILED;
				this.callListener(TaskEventConsts.TASK_STARTED_FAILED, {
					error: { code: 0, message: 'Unknown error', error: e },
				});
			}
		},
		cancel()
		{
			this.idleWatchdog?.forget(this.chunkRequestId);
			this.callListener(TaskEventConsts.TASK_CANCELLED, {});
			this.status = Statuses.CANCELLED;
		},
		isCancelled()
		{
			return this.status == Statuses.CANCELLED;
		},
		isFinalStatus()
		{
			return (
				this.status == Statuses.CANCELLED
				|| this.status == Statuses.DONE
				|| this.status == Statuses.FAILED
			);
		},
		initFileData()
		{
			return new Promise((resolve, reject) => {
				const readError = (e) => {
					this.status = Statuses.FAILED;
					this.callListener(TaskEventConsts.FILE_READ_ERROR, { error: e, file: this.fileData });
					reject();
				};

				if (this.fileData)
				{
					this.beforeInit()
						.then(() => {
							let url = null;
							if (this.fileData.url.startsWith('file://'))
							{
								url = this.fileData.url;
							}
							else
							{
								url = `file://${this.fileData.url}`;
							}

							const name = this.fileData.name ? this.fileData.name : null;
							const mimeType = this.fileData.mimeType ? this.fileData.mimeType : null;

							return BX.FileUtils.fileForReading(url)
								.then((entry) => {
									entry.params = this.fileData.params;
									entry.controller = this.fileData.controller;
									entry.controllerOptions = this.fileData.controllerOptions;
									entry.folderId = this.fileData.folderId;
									entry.chunk = this.fileData.chunk || this.chunkSize;

									if (name)
									{
										entry.file.name = name;
									}

									if (mimeType)
									{
										entry.file.mimeType = mimeType;
									}

									this.fileEntry = entry;
									resolve();
								})
								.catch((e) => readError(e));
						});
				}
				else
				{
					readError();
				}
			});
		},
		onNext()
		{
			if (this.isCancelled())
			{
				this.currentChunk = null;
			}
			else
			{
				this.fileEntry.readNext()
					.then((data) => {
						this.currentChunk = data;
						this.sendChunk(data);
					})
					.catch((e) => {
						this.currentChunk = null;
						this.callListener(TaskEventConsts.FILE_UPLOAD_FAILED, { error: e });
					});
			}
		},
		callAction(actionName)
		{
			return new Promise((resolve) => {
				if (typeof this[actionName] === 'function' && this.hasOwnProperty(actionName))
				{
					const promise = this[actionName](this);
					if (promise instanceof Promise)
					{
						promise.then(() => resolve(), () => resolve());
					}
					else
					{
						resolve();
					}
				}
				else
				{
					resolve();
				}
			});
		},
		beforeInit()
		{
			return this.callAction('beforeInitAction');
		},
		beforeCommit()
		{
			return this.callAction('beforeCommitAction');
		},
		afterCommit()
		{
			return this.callAction('afterCommitAction');
		},
		getFileName()
		{
			if (this.fileData.name)
			{
				// replacing file extension by the real file extension
				return this.fileData.name.replaceAll(/\.(\w+)$/gi, `.${this.fileEntry.getExtension()}`);
			}

			return this.fileEntry.getName();
		},
		sendChunk(data)
		{
			const progress = (e) => {
				const currentTotalSent = data.start + e.loaded;
				this.progress.byteSent = currentTotalSent;
				this.progress.percent = Math.round((currentTotalSent / this.fileEntry.getSize()) * 100);
				this.callListener(TaskEventConsts.FILE_UPLOAD_PROGRESS, {
					percent: Math.round((currentTotalSent / this.fileEntry.getSize()) * 100),
					byteSent: currentTotalSent,
					byteTotal: this.fileEntry.getSize(),
				});
			};

			const error = (e) => {
				this.status = Statuses.FAILED;
				this.callListener(TaskEventConsts.FILE_CREATED_FAILED, { error: buildChunkFailedError(e) });
			};

			const failed = (data) => {
				if (data.error && data.error.code && data.error.code === -2 && data.error.code === 0) // offline
				{
					console.warn('Wait for online....');
					const sendChuckWhenOnline = () => {
						BX.removeCustomEvent('online', sendChuckWhenOnline);
						this.sendChunk(this.currentChunk);
					};
					BX.addCustomEvent('online', sendChuckWhenOnline);
				}
				else
				{
					error(data);
				}
			};

			const config = {
				name: this.getFileName(),
				token: this.token,
				type: this.fileEntry.getType(),
				content: data.content,
				start: data.start,
				end: data.end,
				size: this.fileEntry.getSize(),
				folderId: this.fileEntry.folderId,
				disableAutoCommit: this.fileEntry.params?.disableAutoCommit,
				controller: this.fileEntry.controller,
				controllerOptions: this.fileEntry.controllerOptions ? JSON.stringify(this.fileEntry.controllerOptions) : [],
			};

			const sender = this.createSender(config);
			// Kept so that a stall interrupts exactly the current request
			// and a late stall of a previous one is dropped.
			this.currentSender = sender;
			// The flag is read at every request: a switch takes effect from the next chunk.
			/** @type {UploadWatchRequestId|null|undefined} */
			const chunkRequestId = isUploadIdleWatchdogEnabled()
				? this.idleWatchdog?.watch({
					taskId: this.id,
					start: data.start,
					end: data.end,
					total: this.fileEntry.getSize(),
					onStall: (report) => this.onChunkRequestStalled(sender, report),
				})
				: null;
			this.chunkRequestId = chunkRequestId;

			sender
				.on('chunkUploaded', () => this.onNext())
				.on('newToken', (token) => this.token = token)
				.on('progress', (e) => {
					this.idleWatchdog?.progress(chunkRequestId, e.loaded);
					progress(e);
				})
				.on('chunkResponse', () => this.idleWatchdog?.respond(chunkRequestId))
				.on('error', (e) => error(e))
				.on('failed', (e) => failed(e))
				.on('committed', (result) => {
					this.status = Statuses.DONE;
					this.callListener(TaskEventConsts.FILE_CREATED, { result });
				})
				.send();
		},
		/**
		 * Fails the task with FILE_CREATED_FAILED, the payload is {@link UploadTaskFailedPayload}.
		 *
		 * @param {IFileDataSender} sender
		 * @param {UploadStallReport} report
		 */
		onChunkRequestStalled(sender, report)
		{
			if (this.isFinalStatus() || sender !== this.currentSender)
			{
				return;
			}

			sender.abort();
			this.status = Statuses.FAILED;
			this.callListener(TaskEventConsts.FILE_CREATED_FAILED, {
				error: { code: UploadErrorCode.NO_RESPONSE, message: 'Ajax request error' },
			});
		},
		/**
		 * @param config
		 * @returns {BaseFileDataSender}
		 */
		createSender: (config) => {
			if (config.controller)
			{
				return new ModernFileDataSender(config);
			}

			return new DiskFileDataSender(config);
		},
		/**
		 *
		 * @param {Events} event
		 * @param data
		 */
		callListener(event, data)
		{
			if (!this.isCancelled())
			{
				if (data && !data.file && this.fileEntry)
				{
					data.file = {
						attachToEntityController: this.fileData.attachToEntityController,
						params: this.fileEntry.params,
						folderId: this.fileEntry.folderId,
						controller: this.fileEntry.controller,
						controllerOptions: this.fileEntry.controllerOptions,
					};
				}
				this.lastEventData = { event, data };
				this.listener(event, data, this);
			}
		},
	};

	BX.FileUploader = function(listener, options)
	{
		/**
		 * file data format:
		 *   url - path to file
		 *   name - name of file
		 *   type - type of file (jpeg, png, pdf and etc.)
		 */

		const uploaderOptions = options || {};
		this.chunk = uploaderOptions.chunk || null;
		this.listener = listener;
		this.queue = [];
		this.idleWatchdog = new UploadIdleWatchdog();
	};

	BX.FileUploader.prototype = {
		/**
		 * @param taskId
		 * @returns {BX.FileUploadTask}
		 */
		getTask(taskId)
		{
			const tasks = this.queue.filter((task) => task.id === taskId);
			if (tasks.length > 0)
			{
				return tasks[0];
			}

			return null;
		},
		/**
		 * @param fileData
		 * @config {string} url path to file
		 * @config {string} name - name of file
		 * @config {string} taskId - task id
		 * @config {string} folderId - folder id
		 * @config {any} params object
		 */
		addTaskFromData(fileData)
		{
			if (!fileData.taskId)
			{
				console.error("Add task error: 'taskId' must be defined");

				return;
			}

			const task = new BX.FileUploadTask(fileData, this.chunk);
			this.addTask(task);
		},
		/**
		 * @param taskId
		 */
		cancelTask(taskId)
		{
			/**
			 * @type {BX.FileUploadTask}
			 */
			const task = this.queue.find((queueItem) => queueItem.id == taskId);

			if (task)
			{
				task.cancel();
			}
		},
		deleteTask(taskId)
		{
			this.queue = this.queue.filter((queueItem) => queueItem.id !== taskId);
		},
		/**
		 * @param {BX.FileUploadTask} taskEntry
		 */
		addTask(taskEntry)
		{
			taskEntry.status = Statuses.PENDING;
			taskEntry.listener = (event, data, task) => this.onTaskEvent(event, data, task);
			taskEntry.idleWatchdog = this.idleWatchdog;
			this.onTaskCreated(taskEntry);
		},
		onTaskEvent(event, data, task)
		{
			if (this.listener)
			{
				this.listener(event, data, task);
			}
			this.attemptToStartNextTask();
		},
		onTaskCreated(task)
		{
			this.onTaskEvent(TaskEventConsts.TASK_CREATED, {}, task);
			this.queue.push(task);
			this.attemptToStartNextTask();
		},
		attemptToStartNextTask()
		{
			const inProgressTasks = this.queue.filter((queueTask) => queueTask.status === Statuses.PROGRESS);
			if (inProgressTasks.length <= 10)
			{
				const pendingTasks = this.queue.filter((queueTask) => queueTask.status === Statuses.PENDING);
				if (pendingTasks.length > 0)
				{
					pendingTasks[0].start();
				}
			}
		},
	};

	const FileUploadAgent = {
		taskWriteTimeouts: {},
		taskLastTimeUpdate: {},
		taskInfoSaveInterval: 3000,
		db: new ReactDatabase('uploader_tasks', userId, 'en', {
			tasks: {
				name: 'tasks',
				fields: [
					{ name: 'id', unique: true, primary: true },
					{ name: 'value', class: 'BX.FileUploadTask' },
					'userId',
					'date_update',
				],
			},
		}),
		/**
		 * It must set in 5 MB or more because of AWS requirement
		 * @link https://docs.aws.amazon.com/AmazonS3/latest/dev/qfacts.html
		 */
		defaultChunk: 1024 * 1024 * 5,
		init()
		{
			this.FileUploader = new BX.FileUploader(
				(event, data, task) => this.eventHandler(event, data, task),
				{ chunk: this.defaultChunk },
			);
			BX.addCustomEvent(
				'onFileUploadTaskReceived',
				(data) => data.files.forEach((file) => this.FileUploader.addTaskFromData(file)),
			);
			BX.addCustomEvent('onFileUploadTaskRequest', (data) => this.taskRequestHandler(data));
			BX.addCustomEvent('onFileUploadTaskCancel', (data) => this.cancelTasks(data));
			// this.db.table("tasks").then(table => table.delete());
			this.refreshFeatureFlags();
		},
		/**
		 * Not awaited: uploads do not wait for the flags, and a failed request keeps the cached values.
		 */
		refreshFeatureFlags()
		{
			Promise.resolve()
				.then(() => jn.require('feature-flag').getFeatureFlags({ skipRequestIfCacheExists: false }))
				.catch((error) => console.warn('FileUploadAgent: feature flags are not refreshed', error));
		},
		postFileEvent: (event, data, taskId) => {
			console.info(event, data, taskId);
			BX.postComponentEvent('onFileUploadStatusChanged', [event, data, taskId]);
			BX.postWebEvent('onFileUploadStatusChanged', { event, data, taskId });
		},
		/**
		 *
		 * @param {String} event
		 * @param {Object} data
		 * @param {BX.FileUploadTask} task
		 */
		eventHandler(event, data, task)
		{
			if (task)
			{
				const isNewTask = event === BX.FileUploadEvents.TASK_CREATED;
				if (isNewTask)
				{
					task.beforeInitAction = () => this.resizeIfNeeded(task);
				}

				this.updateTaskInfoInDatabase(task, isNewTask);
			}

			if (event != BX.FileUploadEvents.ALL_TASK_COMPLETED)
			{
				this.postFileEvent(event, data, task.id);
			}
		},
		updateTaskInfoInDatabase(task, create)
		{
			if (create)
			{
				const time = Date.now();
				this.db.table('tasks')
					.then((table) => table.delete({ id: task.id })
						.then(() => table.add({ id: task.id, value: this.prepareTaskForDB(task), date_update: time })));

				this.taskLastTimeUpdate[task.id] = time;
			}
			else
			{
				clearTimeout(this.taskWriteTimeouts[task.id]);
				const update = () => {
					const time = Date.now();
					this.taskLastTimeUpdate[task.id] = time;
					this.db.table('tasks')
						.then((table) => table.update(task.id, { value: this.prepareTaskForDB(task), date_update: time }));
				};

				if (Date.now() - this.taskLastTimeUpdate[task.id] >= this.taskInfoSaveInterval)
				{
					update();
				}
				else
				{
					this.taskWriteTimeouts[task.id] = setTimeout(update, 500);
				}
			}
		},
		/**
		 *
		 * @param {BX.FileUploadTask} task
		 */
		prepareTaskForDB(task)
		{
			const preparedTask = { ...task };
			preparedTask.currentChunk = null;
			preparedTask.fileEntry = null;
			preparedTask.token = null;
			preparedTask.currentSender = null;
			preparedTask.idleWatchdog = null;
			preparedTask.chunkRequestId = null;

			return preparedTask;
		},
		taskRequestHandler(data)
		{
			data.files.forEach((file) => {
				/**
				 * @var  BX.FileUploadTask task
				 */
				const fireEvent = (task) => {
					if (task)
					{
						this.postFileEvent(task.lastEventData.event, task.lastEventData.data, file.taskId);
					}
					else
					{
						this.postFileEvent(BX.FileUploadEvents.TASK_NOT_FOUND, {}, file.taskId);
					}
				};

				const task = this.FileUploader.getTask(file.taskId);
				if (task)
				{
					fireEvent(task);
				}
				else
				{
					this.db.table('tasks')
						.then((table) => table.get({ id: file.taskId })
							.then((tasks) => {
								const task = tasks.length > 0 ? tasks[0].VALUE : null;
								if (task)
								{
									console.log('From db1');
									if (task.isFinalStatus())
									{
										console.log(task);
										fireEvent(task);
									}
									else
									{
										console.warn('restart task', task);
										this.FileUploader.addTask(task);
									}
								}
								else
								{
									fireEvent();
								}
							}));
				}
			});
		},
		resizeIfNeeded(task)
		{
			return new Promise((resolve) => {
				if (task.fileData.resize && task.wasProcessed === false)
				{
					const mimeType = getMimeType(task.fileData.type, task.fileData.name);
					const isVideo = getNativeViewerMediaType(mimeType) === NativeViewerMediaTypes.VIDEO;
					const resizeParams = {
						width: task.fileData.resize.width,
						height: task.fileData.resize.height,
						url: task.fileData.url,
						isVideo,
						quality: task.fileData.resize.quality,
					};
					const internalResolve = (path) => {
						if (path)
						{
							task.fileData.url = path;
							task.wasProcessed = true;
						}

						task.callListener('onfileprocessingdone', { url: task.fileData.url });
						resolve();
					};
					task.callListener('onfileprocessing', {});
					console.log(resizeParams);
					FileProcessing.resize(task.id, resizeParams, ({ percent }) => {
						this.postFileEvent(TaskEventConsts.FILE_PROCESSING_PROGRESS, { percent }, task.id);
					})
						.then((filePath) => internalResolve(filePath))
						.catch(() => internalResolve());
				}
				else
				{
					resolve();
				}
			});
		},
		cancelTasks(data)
		{
			data.taskIds.forEach((taskId) => {
				FileProcessing.cancel(taskId);
				this.FileUploader.cancelTask(taskId);
			});
		},
	};

	FileUploadAgent.init();

	this.FileUploadAgent = FileUploadAgent;
})();

/**
 * @module uploader
 */
jn.define('uploader', (require, exports, module) => {
	module.exports = { FileUploadAgent: this.FileUploadAgent };
});
