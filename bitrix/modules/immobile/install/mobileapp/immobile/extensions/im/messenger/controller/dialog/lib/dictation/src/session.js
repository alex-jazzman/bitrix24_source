/**
 * @module im/messenger/controller/dialog/lib/dictation/src/session
 */
jn.define('im/messenger/controller/dialog/lib/dictation/src/session', (require, exports, module) => {
	const { Type } = require('type');
	const { getFile } = require('files/entry');
	const { EventType } = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { getLogger } = require('im/messenger/lib/logger');
	const { DictationRest } = require('im/messenger/provider/rest');
	const { DictationMode } = require('im/messenger/view/dialog/text-field');
	const {
		DictationErrorCode,
		resolveDictationError,
	} = require('im/messenger/controller/dialog/lib/dictation/src/error');
	const {
		MicrophoneAccess,
		requestMicrophoneAccess,
	} = require('im/messenger/controller/dialog/lib/dictation/src/microphone-access');

	const logger = getLogger('dialog--dictation');

	// the shortest record the recognition takes, the same floor as the web session has
	const MIN_RECORDING_MS = 800;
	// the wait for the recognised text, the same as on the web
	const TRANSCRIBE_TIMEOUT_MS = 90000;
	// the read and the upload of the record before the dictation id comes: a wide margin over a slow network
	const UPLOAD_TIMEOUT_MS = 300000;
	// pull reaches every device of the author, so foreign results may come before the transcribe answer
	const MAX_EARLY_RESULTS = 10;
	// DictationManager::MAX_RECORD_SIZE of im: a larger record is refused by the server anyway
	const MAX_RECORD_SIZE = 26214400;
	const RECORD_TOO_LARGE_CODE = 'RECORD_TOO_LARGE';

	const SUCCESS_STATUS = 'Success';

	const DictationState = Object.freeze({
		idle: 'idle',
		recording: 'recording',
		transcribing: 'transcribing',
	});

	const DictationSessionEvent = Object.freeze({
		onStateChange: 'onStateChange',
		onResult: 'onResult',
		onError: 'onError',
	});

	const NativeErrorReason = Object.freeze({
		permissionDenied: 'permissionDenied',
		interrupted: 'interrupted',
	});

	class RecordTooLargeError extends Error
	{
		constructor(size)
		{
			super(`the record of ${size} bytes exceeds ${MAX_RECORD_SIZE}`);
			this.name = 'RecordTooLargeError';
		}
	}

	/**
	 * @desc Reads the record the native mode left on the disk as base64 without the data URL prefix.
	 * A record over the server limit is not read at all.
	 * @param {string} filePath
	 * @param {object} [options]
	 * @param {(filePath: string) => Promise<object>} [options.getFileEntry]
	 * @return {Promise<string>}
	 * @throws {RecordTooLargeError}
	 */
	const readRecordAsBase64 = async (filePath, { getFileEntry = getFile } = {}) => {
		const file = await getFileEntry(filePath);
		const size = file.getSize();
		if (size > MAX_RECORD_SIZE)
		{
			throw new RecordTooLargeError(size);
		}

		file.readMode = 'readAsDataURL';
		const { content } = await file.readNext();
		if (!Type.isStringFilled(content))
		{
			return '';
		}

		const prefixIndex = content.indexOf('base64,');

		return prefixIndex === -1 ? content : content.slice(prefixIndex + 7);
	};

	const defaultTimers = {
		setTimeout: (handler, delay) => setTimeout(handler, delay),
		clearTimeout: (timerId) => clearTimeout(timerId),
	};

	const defaultCustomEvents = {
		on: (eventName, handler) => BX.addCustomEvent(eventName, handler),
		off: (eventName, handler) => BX.removeCustomEvent(eventName, handler),
	};

	/**
	 * @class DictationSession
	 * @desc One dictation at a time in one dialog: the native mode records, the session sends the record
	 * to the recognition and waits for its own result. The recognised text is never logged.
	 */
	class DictationSession
	{
		#dialogId;
		#textField;
		#rest;
		#readFile;
		#microphone;
		#canStart;
		#timers;
		#caption;
		#customEvents;

		#emitter = new JNEventEmitter();
		#state = DictationState.idle;
		#dictationId = '';
		#waitTimer = null;
		// bumped on every exit from a recognition, so late answers of an abandoned one are dropped
		#generation = 0;
		// results of the current generation that came before the transcribe answer named the own dictationId
		#earlyResults = new Map();
		#isDestroyed = false;

		/**
		 * @param {object} options
		 * @param {DialogId} options.dialogId
		 * @param {DialogTextField} options.textField
		 * @param {{transcribe: Function}} [options.rest]
		 * @param {(filePath: string) => Promise<string>} [options.readFile]
		 * @param {() => Promise<string>} [options.microphone] resolves one of MicrophoneAccess
		 * @param {() => boolean} [options.canStart]
		 * @param {{setTimeout: Function, clearTimeout: Function}} [options.timers]
		 * @param {string} [options.caption] shown by the native mode while the record is recognised
		 * @param {{on: Function, off: Function}} [options.customEvents] events of the messenger context
		 */
		constructor({
			dialogId,
			textField,
			rest = DictationRest,
			readFile = readRecordAsBase64,
			microphone = () => requestMicrophoneAccess(),
			canStart = () => true,
			timers = defaultTimers,
			caption = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_DICTATION_CAPTION_TRANSCRIBING'),
			customEvents = defaultCustomEvents,
		})
		{
			this.#dialogId = dialogId;
			this.#textField = textField;
			this.#rest = rest;
			this.#readFile = readFile;
			this.#microphone = microphone;
			this.#canStart = canStart;
			this.#timers = timers;
			this.#caption = caption;
			this.#customEvents = customEvents;

			this.#subscribe();
		}

		/**
		 * @return {string} one of DictationState
		 */
		get state()
		{
			return this.#state;
		}

		/**
		 * @param {string} eventName one of DictationSessionEvent
		 * @param {Function} handler
		 * @return {this}
		 */
		on(eventName, handler)
		{
			this.#emitter.on(eventName, handler);

			return this;
		}

		/**
		 * @param {string} eventName
		 * @param {Function} handler
		 * @return {this}
		 */
		off(eventName, handler)
		{
			this.#emitter.off(eventName, handler);

			return this;
		}

		async start()
		{
			if (this.#isDestroyed || this.#state !== DictationState.idle || !this.#canStart())
			{
				return;
			}

			const access = await this.#microphone();
			if (this.#isDestroyed || this.#state !== DictationState.idle || !this.#canStart())
			{
				return;
			}

			if (access === MicrophoneAccess.unsupported)
			{
				this.#emitError(DictationErrorCode.unavailable, { isNativeOff: true });

				return;
			}

			if (access !== MicrophoneAccess.granted)
			{
				this.#emitError(DictationErrorCode.microphone, {
					isNativeOff: true,
					justDenied: access === MicrophoneAccess.deniedInPrompt,
				});

				return;
			}

			this.#textField.setDictationState({ mode: DictationMode.recording });
			this.#setState(DictationState.recording);
		}

		/**
		 * @desc Abandons the session and turns off the native mode without changing the draft.
		 */
		destroy()
		{
			if (this.#isDestroyed)
			{
				return;
			}

			this.#isDestroyed = true;
			this.#unsubscribe();
			this.#endWait();
			if (this.#state !== DictationState.idle)
			{
				this.#textField.setDictationState({ mode: DictationMode.off });
				this.#setState(DictationState.idle);
			}
		}

		#subscribe()
		{
			this.#textField.on(EventType.dialog.textField.dictationStop, this.#onDictationStop);
			this.#textField.on(EventType.dialog.textField.dictationCancel, this.#onDictationCancel);
			this.#textField.on(EventType.dialog.textField.dictationError, this.#onDictationError);
			this.#customEvents.on(EventType.dialog.dictationResult, this.#onDictationResult);
			this.#customEvents.on(EventType.app.paused, this.#onAppPaused);
		}

		#unsubscribe()
		{
			this.#textField.off(EventType.dialog.textField.dictationStop, this.#onDictationStop);
			this.#textField.off(EventType.dialog.textField.dictationCancel, this.#onDictationCancel);
			this.#textField.off(EventType.dialog.textField.dictationError, this.#onDictationError);
			this.#customEvents.off(EventType.dialog.dictationResult, this.#onDictationResult);
			this.#customEvents.off(EventType.app.paused, this.#onAppPaused);
		}

		/**
		 * @param {{filePath: string, durationMs: number, reason: string}} params
		 */
		#onDictationStop = async ({ filePath, durationMs } = {}) => {
			if (this.#state !== DictationState.recording)
			{
				return;
			}

			// a stop by the length limit of the native mode is a stop like any other (ERR-010)
			if (!(durationMs >= MIN_RECORDING_MS))
			{
				logger.info('DictationSession: the record is too short and is dropped', durationMs);
				this.#textField.setDictationState({ mode: DictationMode.off });
				this.#setState(DictationState.idle);

				return;
			}

			this.#generation++;
			const generation = this.#generation;
			this.#earlyResults.clear();
			this.#setState(DictationState.transcribing);
			this.#textField.setDictationState({ mode: DictationMode.transcribing, caption: this.#caption });
			this.#restartWaitTimer(UPLOAD_TIMEOUT_MS);

			let content = '';
			try
			{
				content = await this.#readFile(filePath);
			}
			catch (error)
			{
				if (error instanceof RecordTooLargeError)
				{
					if (generation === this.#generation)
					{
						this.#emitError(DictationErrorCode.unavailable, { serverCode: RECORD_TOO_LARGE_CODE });
					}

					return;
				}

				logger.error('DictationSession: the record was not read', error);
			}

			if (generation !== this.#generation)
			{
				return;
			}

			if (!Type.isStringFilled(content))
			{
				this.#emitError(DictationErrorCode.recorder);

				return;
			}

			let dictationId = '';
			try
			{
				({ dictationId } = await this.#rest.transcribe({ dialogId: this.#dialogId, content }));
			}
			catch (errors)
			{
				if (generation === this.#generation)
				{
					this.#emitRequestError(errors);
				}

				return;
			}

			if (generation !== this.#generation)
			{
				return;
			}

			if (!Type.isStringFilled(dictationId))
			{
				this.#emitError(DictationErrorCode.unavailable);

				return;
			}

			this.#dictationId = dictationId;
			this.#restartWaitTimer(TRANSCRIBE_TIMEOUT_MS);
			this.#applyEarlyResult(dictationId);
		};

		#onDictationCancel = () => {
			if (this.#state !== DictationState.recording)
			{
				return;
			}

			this.#textField.setDictationState({ mode: DictationMode.off });
			this.#setState(DictationState.idle);
		};

		/**
		 * @desc The native mode is already off when it reports an error.
		 * @param {{reason: string}} params
		 */
		#onDictationError = ({ reason } = {}) => {
			if (this.#state === DictationState.idle)
			{
				return;
			}

			if (reason === NativeErrorReason.interrupted)
			{
				this.#endWait();
				this.#setState(DictationState.idle);

				return;
			}

			const code = reason === NativeErrorReason.permissionDenied
				? DictationErrorCode.microphone
				: DictationErrorCode.recorder;

			this.#emitError(code, { isNativeOff: true });
		};

		/**
		 * @param {{dictationId: string, status: string, text: ?string, errorCode: ?string}} params
		 */
		#onDictationResult = (params = {}) => {
			const { dictationId, status, text, errorCode, customData } = params;

			if (this.#dictationId === '')
			{
				this.#keepEarlyResult(params);

				return;
			}

			if (dictationId !== this.#dictationId)
			{
				return;
			}

			if (status !== SUCCESS_STATUS)
			{
				this.#emitError(resolveDictationError(errorCode), {
					serverCode: errorCode ?? null,
					customData: customData ?? null,
				});

				return;
			}

			const recognised = Type.isString(text) ? text.trim() : '';
			if (recognised === '')
			{
				this.#emitError(DictationErrorCode.empty);

				return;
			}

			this.#endWait();
			this.#textField.setDictationState({ mode: DictationMode.off });
			this.#setState(DictationState.idle);
			this.#emitter.emit(DictationSessionEvent.onResult, [recognised]);
		};

		#onAppPaused = () => {
			this.#abandonTranscribing();
		};

		/**
		 * @param {object} params
		 */
		#keepEarlyResult(params)
		{
			const { dictationId } = params;
			if (
				this.#state !== DictationState.transcribing
				|| !Type.isStringFilled(dictationId)
				|| this.#earlyResults.has(dictationId)
				|| this.#earlyResults.size >= MAX_EARLY_RESULTS
			)
			{
				return;
			}

			this.#earlyResults.set(dictationId, params);
		}

		/**
		 * @param {string} dictationId
		 */
		#applyEarlyResult(dictationId)
		{
			const params = this.#earlyResults.get(dictationId);
			this.#earlyResults.clear();

			if (params)
			{
				this.#onDictationResult(params);
			}
		}

		// ERR-008, ERR-011: no error, the draft stays as it is
		#abandonTranscribing()
		{
			if (this.#state !== DictationState.transcribing)
			{
				return;
			}

			this.#endWait();
			this.#textField.setDictationState({ mode: DictationMode.off });
			this.#setState(DictationState.idle);
		}

		/**
		 * @desc A request without an error code got no answer: the connection is lost (ERR-002).
		 * @param {*} errors
		 */
		#emitRequestError(errors)
		{
			const [error] = Type.isArray(errors) ? errors : [];
			const serverCode = Type.isStringFilled(error?.code) ? error.code : '';

			if (serverCode === '')
			{
				this.#emitError(DictationErrorCode.connectionLost);

				return;
			}

			this.#emitError(resolveDictationError(serverCode), {
				serverCode,
				customData: error.customData ?? null,
			});
		}

		/**
		 * @desc The timeout ends the generation, so a late dictation id or result is dropped.
		 * @param {number} delay
		 */
		#restartWaitTimer(delay)
		{
			this.#clearWaitTimer();
			this.#waitTimer = this.#timers.setTimeout(() => {
				this.#waitTimer = null;
				this.#emitError(DictationErrorCode.timeout);
			}, delay);
		}

		#clearWaitTimer()
		{
			if (this.#waitTimer !== null)
			{
				this.#timers.clearTimeout(this.#waitTimer);
				this.#waitTimer = null;
			}
		}

		#endWait()
		{
			this.#clearWaitTimer();
			this.#dictationId = '';
			this.#earlyResults.clear();
			this.#generation++;
		}

		/**
		 * @param {string} code one of DictationErrorCode
		 * @param {object} [options]
		 * @param {?string} [options.serverCode]
		 * @param {?object} [options.customData]
		 * @param {boolean} [options.isNativeOff] the native mode is already off
		 * @param {boolean} [options.justDenied] the system prompt was shown and refused now
		 */
		#emitError(code, { serverCode = null, customData = null, isNativeOff = false, justDenied = false } = {})
		{
			const wasActive = this.#state !== DictationState.idle;

			this.#endWait();
			if (wasActive && !isNativeOff)
			{
				this.#textField.setDictationState({ mode: DictationMode.off });
			}

			this.#setState(DictationState.idle);
			logger.warn('DictationSession: dictation failed', code, serverCode);
			const failure = { code, serverCode, customData };
			if (justDenied)
			{
				failure.justDenied = true;
			}
			this.#emitter.emit(DictationSessionEvent.onError, [failure]);
		}

		/**
		 * @param {string} state
		 */
		#setState(state)
		{
			if (this.#state === state)
			{
				return;
			}

			this.#state = state;
			this.#emitter.emit(DictationSessionEvent.onStateChange, [state]);
		}
	}

	module.exports = {
		DictationSession,
		DictationSessionEvent,
		DictationState,
		MIN_RECORDING_MS,
		MAX_RECORD_SIZE,
		TRANSCRIBE_TIMEOUT_MS,
		UPLOAD_TIMEOUT_MS,
		RecordTooLargeError,
		readRecordAsBase64,
	};
});
