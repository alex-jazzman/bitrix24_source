import { Runtime, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { EventType, RestMethod } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { runAction, type RunActionError } from 'im.v2.lib.rest';
import { Utils } from 'im.v2.lib.utils';

import { DictationError, DictationState, TRANSCRIBE_TIMEOUT_MS, type DictationLimitData } from '../const/dictation';

const EVENT_NAMESPACE = 'BX.Messenger.v2.DictationSession';

// the recorder arrives with the first press and not with the chat: only the user who dictates needs it
const VOICE_RECORDING_EXTENSION = 'im.v2.component.voice-recorder';

// the outcome of a dictation as the server spells it (`Im\V2\Integration\AI\Dictation\DictationStatus`)
const SUCCESS_STATUS = 'Success';
const MAX_EARLY_RESULTS = 10;

// the reasons of the recorder that are not a dictation: a call or another tab took the microphone, and
// the fragment recorded up to there is dropped instead of being recognized (ERR-008). The values are
// spelled out because the extension that owns them is loaded lazily - importing them would bring the
// whole recorder in with the chat
const INTERRUPTED_STOP_REASONS = new Set(['callStarted', 'otherTab']);

// the shortest record the recognition takes, spelled out here for the same reason as the stop reasons
// above. It is the minimum length of a voice message, @see MIN_RECORDING_MS of the recorder: the floor
// of the recognition sits below it, so a record long enough to be a voice message is long enough to be
// recognized
const MINIMUM_RECORD_MS = 800;

// an exhausted limit is told by the prefix of the code and not by a list: the engine spells four kinds
// of it and the last one is built out of the code of a promo, so the list would never be full
const LIMIT_ERROR_PREFIX = 'LIMIT_IS_EXCEEDED';

// the rest of the refusals the engine and the transcribe method name by codes of their own. What is
// not listed here is a service that did not answer for the record
const ERROR_BY_CODE = {
	TRANSCRIPTION_TEXT_ERROR: DictationError.empty,
	EMPTY_RECORD: DictationError.empty,
};

// how often the level of the microphone is read. One reading is one bar of the wave, so the step sets
// how fast the wave runs: at 35 ms the whole width of a composer holds about four seconds of speech
const METER_INTERVAL_MS = 35;
// speech sits at a root mean square of about 0.05-0.2, and the wave takes the whole of its height:
// the raw value is lifted and cut at one
const METER_GAIN = 9;
// the ear hears loudness as a curve, not as a straight line: without this the quiet half of speech
// stays a row of dots and only the shouting shows
const METER_CURVE = 0.7;
// a light hold on the previous reading: the wave keeps the shape of the voice and loses the flicker
const METER_SMOOTHING = 0.35;
const METER_FFT_SIZE = 512;

/**
 * One dictation from the press to the text: the record is made by the session of the voice recorder,
 * goes to the server as base64, and the recognized text comes back later by a pull event of its own.
 *
 * The answer of the method names the dictation, and the name is the only thing that ties the two
 * halves together: the pull event of another dictation - another tab of the same user, a wait that
 * has already run out - belongs to somebody else. The wait has no manual way out and is ended by its
 * own bound alone (AC-026): whatever arrives after it is dropped.
 */
export class DictationSession extends EventEmitter
{
	static events = {
		onStateChange: 'onStateChange',
		onTick: 'onTick',
		onLevel: 'onLevel',
		onResult: 'onResult',
		onError: 'onError',
	};

	#state: string = DictationState.idle;
	#dialogId: string = '';
	// the chat a dictation is started in is not always the one the record is sent to: the empty state of
	// a new chat and the widget of the copilot open on a temp id and hold the promise of the real one
	#deferredDialogPromise: ?Promise<?string> = null;
	#recording = null;
	#dictationId: string = '';
	#earlyResults = new Map();
	#waitTimer: ?number = null;
	// which press a start belongs to. The way in is two awaits long - the extension and the microphone -
	// and a cancel with a second press behind it lands in the middle of them: without this the first
	// start would come back into the recording of the second one and leave its own recorder with the
	// device still held
	#startGeneration: number = 0;
	// whether the recording has grown long enough to be recognized. The recorder measures that itself
	// and says so by a tick published apart from the whole seconds, so the length the recognition is
	// held by is the very one a voice message is held by, counted in one place
	#hasReachedMinimum: boolean = false;
	// which recognition a request belongs to. The way from the stop to the text is two awaits long - the
	// conversion of the record and the answer of the method - and neither of them can be called back:
	// the watchdog ends the wait, but the request it gave up on stays on its way. Without this the
	// answer of an abandoned one would take the microphone of the recording that is running by then,
	// and its refusal would free the panel of somebody else
	#transcribeGeneration: number = 0;

	#audioContext = null;
	#meterSource = null;
	#analyser = null;
	#meterData = null;
	#meterTimer: ?number = null;
	#meterLevel: number = 0;

	constructor()
	{
		super();
		this.setEventNamespace(EVENT_NAMESPACE);
	}

	getState(): string
	{
		return this.#state;
	}

	getDurationMs(): number
	{
		return this.#recording?.getDurationMs() ?? 0;
	}

	async start(dialogId: string, deferredDialogPromise: ?Promise<?string> = null): Promise<void>
	{
		if (this.#state !== DictationState.idle)
		{
			return;
		}

		this.#dialogId = dialogId;
		this.#deferredDialogPromise = deferredDialogPromise;
		this.#hasReachedMinimum = false;
		this.#startGeneration++;
		const generation = this.#startGeneration;
		this.#setState(DictationState.starting);

		const recording = await this.#loadRecordingSession();

		// abandoned while the recorder was on its way: the device it may already hold is given back
		// here, and the session it was started for is somebody else's business by now
		if (this.#isStartAbandoned(generation))
		{
			this.#dropRecording(recording);

			return;
		}

		if (!recording)
		{
			this.#emitError(DictationError.unavailable);

			return;
		}

		this.#recording = recording;
		this.#bindRecordingEvents();

		await recording.start();

		if (this.#isStartAbandoned(generation))
		{
			this.#dropRecording(recording);

			return;
		}

		// a refusal of the device says so by an event of its own and is already handled by then; a
		// browser that cannot record at all returns from `start` without a word, and only the stream
		// tells the two apart. Taken for a success, it would leave the panel in a recording that never
		// began: the line says "listening", the timer stands at zero, and nothing is written
		if (!recording.getStream())
		{
			this.#emitError(DictationError.microphone);

			return;
		}

		this.#startMetering();
		this.#setState(DictationState.recording);
	}

	/**
	 * The press that ends a recording that has not begun ends the whole of it: the composer draws the
	 * wait for the microphone as a recording already running, so the stop is offered there and has to
	 * answer. Left to do nothing, it would let go of the button and the recording would start anyway.
	 *
	 * A recording that has begun but is still shorter than the minimum length of a record is not ended
	 * at all: the press does nothing and the recording goes on, the way a hold released below that
	 * minimum leaves the panel of a voice message recording (SC-003). The recognition refuses a record
	 * below a floor of its own by a code that names no length, and the user would read that as a
	 * recognition that is down.
	 */
	stop(): void
	{
		if (this.#state === DictationState.starting)
		{
			this.cancel();

			return;
		}

		if (this.#state !== DictationState.recording || !this.#hasReachedMinimum)
		{
			return;
		}

		this.#beginTranscribing();
		this.#recording.stop();
	}

	/**
	 * The record is dropped and nothing reaches the field; the draft the user already had stays.
	 * A recognition is not cancelled: there is no way out of the wait but its own bound (AC-026).
	 */
	cancel(): void
	{
		if (this.#state !== DictationState.starting && this.#state !== DictationState.recording)
		{
			return;
		}

		this.#releaseRecording();
		this.#setState(DictationState.idle);
	}

	// A chat can lose dictation while the composer stays mounted. Unlike a user cancellation, this
	// also abandons recognition so its late result cannot write into a chat that no longer offers it.
	abandon(): void
	{
		if (this.#state === DictationState.idle)
		{
			return;
		}

		this.#endWait();
		this.#releaseRecording();
		this.#setState(DictationState.idle);
	}

	destroy(): void
	{
		this.#endWait();
		this.#releaseRecording();
		// the owner is going away with the session, so the last state is announced to nobody
		this.#state = DictationState.idle;
		this.unsubscribeAll();
	}

	// a start is abandoned both by a cancel that left it alone and by a press that started a new one
	// over it: the first is told by the state, the second by the generation of the press
	#isStartAbandoned(generation: number): boolean
	{
		return this.#startGeneration !== generation || this.#state !== DictationState.starting;
	}

	#dropRecording(recording: ?Object): void
	{
		if (!recording)
		{
			return;
		}

		recording.unsubscribeAll();
		recording.cancel();

		if (this.#recording === recording)
		{
			this.#recording = null;
		}
	}

	async #loadRecordingSession(): Promise<?Object>
	{
		try
		{
			const { RecordingSession } = await Runtime.loadExtension(VOICE_RECORDING_EXTENSION);

			return new RecordingSession();
		}
		catch (error)
		{
			Logger.error('DictationSession: the recorder did not load', error);

			return null;
		}
	}

	#bindRecordingEvents(): void
	{
		const { events } = this.#recording.constructor;

		this.#recording.subscribe(events.onTick, (event: BaseEvent) => {
			const { durationMs, remainingMs } = event.getData();
			// the length is read off the tick itself and not off the fact that a tick came: the recorder
			// publishes the crossing of the minimum apart from the whole seconds, so today that crossing
			// is the first tick of a recording - but a rule of its publishing is a poor thing to hold a
			// refusal by
			this.#hasReachedMinimum = this.#hasReachedMinimum || durationMs >= MINIMUM_RECORD_MS;
			this.emit(DictationSession.events.onTick, { durationMs, remainingMs });
		});
		this.#recording.subscribe(events.onStopped, (event: BaseEvent) => {
			this.#onRecordingStopped(event.getData());
		});
		this.#recording.subscribe(events.onError, (event: BaseEvent) => {
			this.#emitError(DictationError.microphone, null, null, event.getData().code);
		});
	}

	/**
	 * The recorder stops for three reasons and two of them are still a dictation: the user ended it, or
	 * the duration limit of the portal did - the fragment recorded up to the limit goes for recognition
	 * all the same (ERR-010).
	 */
	#onRecordingStopped(record: Object): void
	{
		if (INTERRUPTED_STOP_REASONS.has(this.#recording?.getState()?.stopReason))
		{
			// a call that took the microphone at the very moment of the stop finds the dictation past
			// the recording already, and there is no way back out of the recognition (AC-026): the
			// record is gone and nothing will come for it, so the panel is freed by a refusal
			if (this.#state === DictationState.recording)
			{
				this.cancel();
			}
			else
			{
				this.#emitError(DictationError.unavailable);
			}

			return;
		}

		if (this.#state === DictationState.recording)
		{
			this.#beginTranscribing();
		}

		if (this.#state !== DictationState.transcribing)
		{
			return;
		}

		void this.#transcribe(record);
	}

	async #transcribe(record: Object): Promise<void>
	{
		const generation = this.#transcribeGeneration;
		const content = await this.#encodeRecord(record?.blob);

		if (this.#isTranscribeAbandoned(generation))
		{
			return;
		}

		if (content === '')
		{
			this.#emitError(DictationError.empty);

			return;
		}

		const dialogId = await this.#resolveDialogId();

		if (this.#isTranscribeAbandoned(generation))
		{
			return;
		}

		// the draft chat never opened and the dictation was started in a temp one: there is no chat to
		// send the record to, and nothing will come for it
		if (dialogId === '')
		{
			this.#emitError(DictationError.unavailable);

			return;
		}

		// the action and not the rest bridge: a refusal is needed whole, and the bridge leaves of it the
		// code and the text alone - the `customData` that names the slider of the subscription is lost
		try
		{
			const response = await runAction(RestMethod.imV2ChatDictationTranscribe, {
				data: { dialogId, fields: { content } },
			});

			if (this.#isTranscribeAbandoned(generation))
			{
				return;
			}

			if (!response?.dictationId)
			{
				this.#emitError(DictationError.unavailable);

				return;
			}

			this.#beginWait(response.dictationId);
		}
		catch (errors)
		{
			if (this.#isTranscribeAbandoned(generation))
			{
				return;
			}

			Logger.error('DictationSession: the record did not reach the recognition', errors);
			this.#emitRequestError(errors);
		}
	}

	/**
	 * The chat the record goes to. A dictation started in the empty state of a new chat or in the
	 * widget is started in a draft whose real identifier is still on its way, and the record belongs to
	 * the chat that identifier names. The wait for it lies inside the wait for the recognition and is
	 * bounded by it: a dictation abandoned in the middle of it sends nothing, because the generation of
	 * the recognition is checked again on the way back.
	 */
	async #resolveDialogId(): Promise<string>
	{
		if (!this.#deferredDialogPromise)
		{
			return this.#dialogId;
		}

		let realDialogId: ?string = null;
		try
		{
			realDialogId = await this.#deferredDialogPromise;
		}
		catch (error)
		{
			Logger.error('DictationSession: the chat of the dictation did not open', error);
		}

		if (Type.isStringFilled(realDialogId))
		{
			return realDialogId;
		}

		// the promise brought nothing back: a chat that was real from the start is still there to send
		// the record to, a temp one is not
		return Utils.dialog.isTempAiAssistantDialogId(this.#dialogId) ? '' : this.#dialogId;
	}

	// a recognition is abandoned both by the bound of its wait and by the dictation that was started
	// over it: either way this session has left the recognition the request was sent for, and the
	// request has nothing left to tell anybody
	#isTranscribeAbandoned(generation: number): boolean
	{
		return this.#transcribeGeneration !== generation || this.#state !== DictationState.transcribing;
	}

	async #encodeRecord(blob: ?Blob): Promise<string>
	{
		if (!blob || blob.size === 0)
		{
			return '';
		}

		try
		{
			return await Utils.file.getBase64(blob);
		}
		catch (error)
		{
			Logger.error('DictationSession: the record did not convert', error);

			return '';
		}
	}

	/**
	 * The bound is set here and not at the pull event, because the way from the stop to the name of the
	 * dictation is a wait of its own: the record is encoded and the method answers, and neither of the
	 * two is quick or certain. Without a bound over them the panel would stay in "recognising" with
	 * nothing left to end it.
	 */
	#beginTranscribing(): void
	{
		this.#stopMetering();
		this.#transcribeGeneration++;
		this.#earlyResults.clear();
		this.#setState(DictationState.transcribing);
		EventEmitter.subscribe(EventType.textarea.dictationResult, this.#onDictationResult);
		this.#restartWaitTimer();
	}

	// the name of the dictation is the halfway mark: the engine is given the whole of the wait from
	// there, and what the record spent on its way to the method is not counted against it
	#beginWait(dictationId: string): void
	{
		this.#dictationId = dictationId;
		this.#restartWaitTimer();
		this.#applyEarlyResult(dictationId);
	}

	#restartWaitTimer(): void
	{
		clearTimeout(this.#waitTimer);

		this.#waitTimer = setTimeout(() => {
			this.#waitTimer = null;
			this.#emitError(DictationError.timeout);
		}, TRANSCRIBE_TIMEOUT_MS);
	}

	// every way out of a recognition leads here, so the generation of it is turned over here as well:
	// what the abandoned request brings back later belongs to a recognition that is over
	#endWait(): void
	{
		clearTimeout(this.#waitTimer);
		this.#waitTimer = null;
		this.#dictationId = '';
		this.#earlyResults.clear();
		this.#transcribeGeneration++;
		EventEmitter.unsubscribe(EventType.textarea.dictationResult, this.#onDictationResult);
	}

	#onDictationResult = (event: BaseEvent): void => {
		this.#processDictationResult(event.getData());
	};

	#processDictationResult(params: Object): void
	{
		const { dictationId, status, text, errorCode, customData } = params;

		if (this.#dictationId === '')
		{
			this.#keepEarlyResult(params);

			return;
		}

		// the dictation of another tab, or one whose wait has already run out: the name of this session
		// is dropped the moment it stops waiting, so a late result matches nothing
		if (this.#dictationId === '' || dictationId !== this.#dictationId)
		{
			return;
		}

		this.#endWait();

		if (status !== SUCCESS_STATUS)
		{
			this.#emitError(this.#resolveErrorCode(errorCode), errorCode ?? null, customData ?? null);

			return;
		}

		const recognized = (text ?? '').trim();
		if (recognized === '')
		{
			this.#emitError(DictationError.empty);

			return;
		}

		this.#releaseRecording();
		this.#setState(DictationState.idle);
		this.emit(DictationSession.events.onResult, { text: recognized });
	}

	#keepEarlyResult(params: Object): void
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

	#applyEarlyResult(dictationId: string): void
	{
		const params = this.#earlyResults.get(dictationId);
		this.#earlyResults.clear();

		if (params)
		{
			this.#processDictationResult(params);
		}
	}

	/**
	 * A refusal of the server names itself and carries with it the data of the offer the user is to be
	 * shown; a request that never got an answer names nothing at all, and that is the connection and
	 * not the recognition (ERR-002).
	 */
	#emitRequestError(errors: ?Array<RunActionError>): void
	{
		const [error] = Type.isArray(errors) ? errors : [];
		const serverCode = Type.isStringFilled(error?.code) ? error.code : '';

		if (serverCode === '')
		{
			this.#emitError(DictationError.connectionLost);

			return;
		}

		this.#emitError(this.#resolveErrorCode(serverCode), serverCode, error.customData ?? null);
	}

	#resolveErrorCode(code: ?string): string
	{
		const serverCode = code ?? '';

		if (serverCode.startsWith(LIMIT_ERROR_PREFIX))
		{
			return DictationError.limit;
		}

		return ERROR_BY_CODE[serverCode] ?? DictationError.unavailable;
	}

	/**
	 * The server refusal keeps its code and data for limit notifications. A recorder refusal also keeps
	 * its code so the composer can distinguish blocked access from a service failure.
	 */
	#emitError(
		code: string,
		serverCode: ?string = null,
		customData: ?DictationLimitData = null,
		recordingCode: ?string = null,
	): void
	{
		this.#endWait();
		this.#releaseRecording();
		this.#setState(DictationState.idle);
		const failure = { code, serverCode, customData };
		if (recordingCode)
		{
			failure.recordingCode = recordingCode;
		}
		this.emit(DictationSession.events.onError, failure);
	}

	/**
	 * The level of the microphone, read off the very stream that is being recorded: a second
	 * `getUserMedia` would take the microphone twice over. The analyser is connected to nothing but
	 * itself - a source wired to the destination would play the voice back into the room.
	 */
	#startMetering(): void
	{
		const stream = this.#recording?.getStream?.();
		const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
		if (!stream || !AudioContextClass)
		{
			return;
		}

		try
		{
			this.#audioContext = new AudioContextClass();
			this.#meterSource = this.#audioContext.createMediaStreamSource(stream);
			this.#analyser = this.#audioContext.createAnalyser();
			this.#analyser.fftSize = METER_FFT_SIZE;
			this.#meterSource.connect(this.#analyser);
			this.#meterData = new Uint8Array(this.#analyser.fftSize);
			// a context born outside a gesture starts suspended, and a suspended one reads silence:
			// the press on the button is the gesture, so the resume goes through
			void this.#audioContext.resume().catch(() => {});
		}
		catch (error)
		{
			Logger.warn('DictationSession: the level of the microphone is not available', error);
			this.#stopMetering();

			return;
		}

		// an interval and not a frame: the wave is worth nothing in a hidden tab, and the reading has
		// to keep its own pace rather than the pace of the screen
		this.#meterTimer = setInterval(() => this.#readLevel(), METER_INTERVAL_MS);
	}

	#readLevel(): void
	{
		if (!this.#analyser || !this.#meterData)
		{
			return;
		}

		this.#analyser.getByteTimeDomainData(this.#meterData);

		let sum = 0;
		for (let index = 0; index < this.#meterData.length; index++)
		{
			const value = (this.#meterData[index] - 128) / 128;
			sum += value * value;
		}

		const rms = Math.sqrt(sum / this.#meterData.length);
		const loudness = Math.min(1, (rms * METER_GAIN) ** METER_CURVE);

		this.#meterLevel = (this.#meterLevel * METER_SMOOTHING) + (loudness * (1 - METER_SMOOTHING));

		this.emit(DictationSession.events.onLevel, { level: this.#meterLevel });
	}

	#stopMetering(): void
	{
		this.#meterLevel = 0;
		clearInterval(this.#meterTimer);
		this.#meterTimer = null;
		this.#meterSource?.disconnect();
		this.#meterSource = null;
		this.#analyser = null;
		this.#meterData = null;
		void this.#audioContext?.close().catch(() => {});
		this.#audioContext = null;
	}

	#releaseRecording(): void
	{
		this.#stopMetering();

		if (!this.#recording)
		{
			return;
		}

		this.#recording.unsubscribeAll();
		this.#recording.cancel();
		this.#recording = null;
	}

	#setState(state: string): void
	{
		this.#state = state;
		this.emit(DictationSession.events.onStateChange, { state });
	}
}
