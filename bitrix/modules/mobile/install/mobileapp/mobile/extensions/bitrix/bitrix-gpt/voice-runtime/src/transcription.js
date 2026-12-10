/**
 * @module bitrix-gpt/voice-runtime/src/transcription
 */
jn.define('bitrix-gpt/voice-runtime/src/transcription', (require, exports, module) => {
	const { getFile: getFileFromEntry } = require('files/entry');
	const { runAction } = require('rest/transport');
	const { getVoiceErrorCode } = require('bitrix-gpt/voice-session');
	const TRANSCRIPTION_TIMEOUT_MS = 10 * 60 * 1000;
	const REQUEST_TIMEOUT_MS = 35 * 1000;
	const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
	const MAX_TRANSCRIPT_LENGTH = 65535;
	const MAX_EARLY_RESULTS = 20;
	const PULL_EVENT = 'onPullEvent-ai';
	const DEFAULT_CHUNK_BYTES = 5 * 1024 * 1024;
	const AUDIO_CONTENT_TYPE = 'audio/mp4';
	const AUDIO_FILE_NAME = 'recording.m4a';
	const UPLOAD_CONTROLLER = 'mobile.bitrixGpt.voice.audioUpload';
	// Rejections returned before the AI queue is contacted, or with no queued task left behind.
	// Any other code, AI_ERROR included, may follow a request the queue has already accepted.
	const RECOGNITION_NOT_STARTED_CODES = new Set([
		'FEATURE_DISABLED',
		'AI_UNAVAILABLE',
		'INVALID_UPLOAD_TOKEN',
		'INVALID_AUDIO',
		'STORAGE_UNAVAILABLE',
		'MUST_AGREE_WITH_AGREEMENT',
		'LIMIT_IS_EXCEEDED',
		'LIMIT_IS_EXCEEDED_DAILY',
		'LIMIT_IS_EXCEEDED_MONTHLY',
		'LIMIT_IS_EXCEEDED_BAAS',
		'LIMIT_IS_EXCEEDED_BAAS_RATE_LIMIT',
	]);

	class VoiceTranscription
	{
		/**
		 * @param {{ filePath: string, chunkSize?: number }} fragment
		 * @param {VoiceTranscriptionOptions} [deps]
		 */
		constructor(
			{ filePath, chunkSize },
			{ request = runAction, getFile = getFileFromEntry, timeout = TRANSCRIPTION_TIMEOUT_MS } = {},
		)
		{
			this.filePath = filePath;
			this.timeout = timeout;
			this.chunkSize = Number.isInteger(chunkSize) && chunkSize > 0 ? chunkSize : DEFAULT_CHUNK_BYTES;
			this.runAction = request;
			this.getFile = getFile;
			this.cancelled = false;
			this.attempt = null;
		}

		/**
		 * Starts a new AI request on each explicit retry; results arrive through PULL.
		 * @return {Promise<string>}
		 */
		transcribe()
		{
			if (this.cancelled)
			{
				return Promise.reject(new Error('CANCELLED'));
			}

			if (this.attempt)
			{
				return this.attempt.promise;
			}

			const attempt = this.createAttempt();
			this.attempt = attempt;
			BX.addCustomEvent(PULL_EVENT, attempt.onPull);
			if (this.timeout !== null)
			{
				attempt.timer = setTimeout(() => this.finish(attempt, null, new Error('TIMEOUT')), this.timeout);
			}
			void this.upload(attempt)
				.then((result) => this.onUploaded(attempt, result))
				.catch((error) => this.finish(attempt, null, error));

			return attempt.promise;
		}

		/** @return {VoiceTranscriptionAttempt} */
		createAttempt()
		{
			const attempt = {
				queue: null,
				uploadToken: null,
				xhr: null,
				recognitionRequested: false,
				stoppedWaiting: false,
				requestWaiters: new Set(),
				earlyResults: new Map(),
			};
			attempt.promise = new Promise((resolve, reject) => {
				attempt.resolve = resolve;
				attempt.reject = reject;
			});
			attempt.onPull = (command, params) => this.onPull(attempt, command, params);

			return attempt;
		}

		/** @param {VoiceTranscriptionAttempt} attempt */
		onUploaded(attempt, result)
		{
			if (this.attempt !== attempt)
			{
				return;
			}

			if (!result || typeof result.uploadToken !== 'string'
				|| (result.queue !== null && typeof result.queue !== 'string'))
			{
				this.finish(attempt, null, new Error('INVALID_AI_RESPONSE'));

				return;
			}

			Object.assign(attempt, { uploadToken: result.uploadToken, queue: result.queue });
			if (!result.queue)
			{
				this.complete(attempt, this.parseResult(result.text));

				return;
			}

			const earlyResult = attempt.earlyResults.get(result.queue);
			attempt.earlyResults.clear();
			if (earlyResult)
			{
				this.complete(attempt, earlyResult);
			}
		}

		onPull(attempt, command, params)
		{
			if (this.attempt !== attempt || !params?.hash
				|| !['onQueueJobExecute', 'onQueueJobFail'].includes(command))
			{
				return;
			}

			const error = params.error || (command === 'onQueueJobFail' ? { code: 'AI_ERROR' } : null);
			const result = this.parseResult(params.data?.result, error);
			if (attempt.queue === params.hash)
			{
				this.complete(attempt, result);
			}
			else if (!attempt.queue && !attempt.earlyResults.has(params.hash))
			{
				// AI can finish before the HTTP acknowledgement reveals this request's hash.
				if (attempt.earlyResults.size >= MAX_EARLY_RESULTS)
				{
					attempt.earlyResults.delete(attempt.earlyResults.keys().next().value);
				}
				attempt.earlyResults.set(params.hash, result);
			}
		}

		parseResult(text, error = null)
		{
			if (error)
			{
				return { text: null, error: new Error(typeof error.code === 'string' ? error.code : 'AI_ERROR') };
			}

			if (typeof text !== 'string' || text.length > MAX_TRANSCRIPT_LENGTH)
			{
				return { text: null, error: new Error('INVALID_AI_RESPONSE') };
			}

			return { text: text.trim(), error: null };
		}

		complete(attempt, result)
		{
			if (this.attempt !== attempt)
			{
				return;
			}

			void this.removeUpload(attempt.uploadToken);
			this.finish(attempt, result.text, result.error);
		}

		finish(attempt, text, error = null)
		{
			if (this.attempt !== attempt)
			{
				return;
			}

			this.attempt = null;
			clearTimeout(attempt.timer);
			BX.removeCustomEvent(PULL_EVENT, attempt.onPull);
			attempt.earlyResults.clear();
			if (error)
			{
				attempt.reject(error);
			}
			else
			{
				attempt.resolve(text);
			}
		}

		/**
		 * Reads the recording sequentially and uploads it through the UI FileUploader protocol,
		 * keeping only the chunk currently in flight; starts recognition once the upload is done.
		 * @param {VoiceTranscriptionAttempt} attempt
		 * @return {Promise<Object>}
		 */
		async upload(attempt)
		{
			const file = await this.openFile();
			if (this.attempt !== attempt)
			{
				throw new Error('CANCELLED');
			}

			file.chunk = this.chunkSize;
			const size = file.getSize();

			while (!file.isEOF())
			{
				// eslint-disable-next-line no-await-in-loop -- Only one chunk is kept in memory at a time.
				const chunk = await this.readChunk(file);
				if (this.attempt !== attempt)
				{
					throw new Error('CANCELLED');
				}

				const { start, end, content } = chunk;

				// eslint-disable-next-line no-await-in-loop -- Chunks must reach the server strictly in order.
				const response = await this.sendChunk(attempt, { content, start, end, size });
				if (this.attempt !== attempt)
				{
					throw new Error('CANCELLED');
				}

				if (!attempt.uploadToken && response?.token)
				{
					Object.assign(attempt, { uploadToken: response.token });
				}
			}

			// The AI task reads the uploaded file by URL later, so the upload must outlive a late cancel.
			Object.assign(attempt, { recognitionRequested: true });

			try
			{
				return await this.request('transcribeUpload', { data: { uploadToken: attempt.uploadToken } }, attempt);
			}
			catch (error)
			{
				this.releaseRejectedUpload(attempt, error);

				throw error;
			}
		}

		/** @return {Promise<Object>} a file entry sized between 1 byte and MAX_AUDIO_BYTES */
		async openFile()
		{
			try
			{
				const file = await this.getFile(this.filePath);
				if (!(file.getSize() > 0 && file.getSize() <= MAX_AUDIO_BYTES))
				{
					throw new Error('INVALID_AUDIO');
				}

				return file;
			}
			catch
			{
				throw new Error('INVALID_AUDIO');
			}
		}

		/**
		 * An unreadable recording stays on the INVALID_AUDIO path: retrying the same file cannot help.
		 * @param {Object} file
		 * @return {Promise<{ start: number, end: number, content: string }>}
		 */
		async readChunk(file)
		{
			try
			{
				return await file.readNext();
			}
			catch
			{
				throw new Error('INVALID_AUDIO');
			}
		}

		/**
		 * Uploads a single chunk through the standard UI FileUploader controller protocol.
		 * @param {VoiceTranscriptionAttempt} attempt
		 * @param {{ content: string, start: number, end: number, size: number }} chunk
		 * @return {Promise<Object>}
		 */
		sendChunk(attempt, { content, start, end, size })
		{
			return new Promise((resolve, reject) => {
				const timer = setTimeout(() => {
					reject(new Error('TIMEOUT'));
					attempt.xhr?.abort();
				}, REQUEST_TIMEOUT_MS);
				const releaseWaiter = this.trackRequestWaiter(attempt, timer, reject);
				this.runAction('ui.fileuploader.upload', {
					binary: true,
					prepareData: false,
					headers: {
						'Content-Type': AUDIO_CONTENT_TYPE,
						'X-Upload-Content-Name': AUDIO_FILE_NAME,
						'Content-Range': `bytes ${start}-${end - 1}/${size}`,
					},
					getParameters: { controller: UPLOAD_CONTROLLER, token: attempt.uploadToken },
					data: content,
					onCreate: (xhr) => {
						if (!attempt.stoppedWaiting)
						{
							Object.assign(attempt, { xhr });
						}
					},
				}).then(({ data }) => resolve(data)).catch(reject).finally(releaseWaiter);
			});
		}

		request(action, config = {}, attempt = null)
		{
			return new Promise((resolve, reject) => {
				let xhr = null;
				const timer = setTimeout(() => {
					reject(new Error('TIMEOUT'));
					xhr?.abort();
				}, REQUEST_TIMEOUT_MS);
				const releaseWaiter = this.trackRequestWaiter(attempt, timer, reject);
				this.runAction(`mobile.BitrixGptVoice.${action}`, {
					...config,
					onCreate: (request) => {
						xhr = request;
					},
				}).then(({ data }) => resolve(data)).catch(reject).finally(releaseWaiter);
			});
		}

		/**
		 * @param {VoiceTranscriptionAttempt|null} attempt
		 * @param {number} timer
		 * @param {(error: Error) => void} reject
		 * @return {() => void}
		 */
		trackRequestWaiter(attempt, timer, reject)
		{
			const stopWaiting = () => {
				clearTimeout(timer);
				reject(new Error('CANCELLED'));
			};
			attempt?.requestWaiters.add(stopWaiting);

			return () => {
				clearTimeout(timer);
				attempt?.requestWaiters.delete(stopWaiting);
			};
		}

		/**
		 * Releases the upload when recognition provably did not start. An unknown outcome is left to the
		 * TTL agent instead: removing the file would break a task that did start after all.
		 * @param {VoiceTranscriptionAttempt} attempt
		 * @param {Error|VoiceRequestError} error
		 */
		releaseRejectedUpload(attempt, error)
		{
			if (!attempt.stoppedWaiting && RECOGNITION_NOT_STARTED_CODES.has(getVoiceErrorCode(error)))
			{
				void this.removeUpload(attempt.uploadToken);
			}
		}

		/** Releases a finished upload; the standard UI agent expires abandoned ones. */
		async removeUpload(uploadToken)
		{
			if (!uploadToken)
			{
				return;
			}

			try
			{
				await this.request('removeUpload', { data: { uploadToken } });
			}
			catch
			{
				// The existing UI agent expires abandoned temporary uploads.
			}
		}

		/** Stops local waiting without aborting requests or deleting uploaded audio. */
		stopWaiting()
		{
			this.cancelled = true;
			const attempt = this.attempt;
			if (!attempt)
			{
				return;
			}

			attempt.stoppedWaiting = true;
			this.finish(attempt, null, new Error('CANCELLED'));
			for (const stopWaiting of attempt.requestWaiters)
			{
				stopWaiting();
			}
			attempt.requestWaiters.clear();
			attempt.xhr = null;
		}

		/**
		 * Stops waiting and the current request; a partial upload is left to expire by TTL.
		 * An upload already handed to recognition is kept: abort does not stop the started AI task,
		 * and removing the file would leave that task unable to read the audio.
		 */
		async cancel()
		{
			this.cancelled = true;
			const attempt = this.attempt;
			if (attempt)
			{
				attempt.xhr?.abort();
				const uploadToken = attempt.recognitionRequested ? null : attempt.uploadToken;
				this.finish(attempt, null, new Error('CANCELLED'));
				if (uploadToken)
				{
					void this.removeUpload(uploadToken);
				}
			}
		}
	}

	module.exports = { VoiceTranscription };
});
