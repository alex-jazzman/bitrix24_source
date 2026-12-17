/**
 * @module bitrix-gpt/voice-runtime/src/recording
 */
jn.define('bitrix-gpt/voice-runtime/src/recording', (require, exports, module) => {
	const { getVoiceErrorCode, isVoiceServiceUnavailable, VoiceSessionProtocol } = require('bitrix-gpt/voice-session');

	const { createInitialState, createSnapshot } = require('bitrix-gpt/voice-runtime/src/state');
	const { Uuid } = require('utils/uuid');
	const { RecognitionChatIntent } = VoiceSessionProtocol;
	const RECOGNITION_WARNING_MS = 30000;
	const RECOGNITION_EXPIRY_MS = 180_000;

	// Normalize speech above the recent noise floor without amplifying room noise.
	const LEVEL_PEAK_DECAY = 0.98;
	const LEVEL_FLOOR_WINDOW = 15;
	const LEVEL_MIN_SPAN = 0.25;
	const LEVEL_GATE = 0.12;
	const LEVEL_CURVE = 1.3;

	/**
	 * A turn is one question: from the start of its recording to its sending or cancellation.
	 * @return {VoiceRecordingTurn}
	 */
	const createTurn = () => ({
		started: false,
		suggestion: false,
		afterStop: false,
		cancelled: false,
		transcriptSent: false,
		pausesCount: 0,
		length: 0,
		runningSince: null,
	});

	class VoiceRecording
	{
		/** @param {VoiceRecordingOptions} options */
		constructor({ recorder, context, enabled, checkRecording, createTranscription, createChat, onSent, analytics })
		{
			this.recorder = recorder;
			this.analytics = analytics;
			this.checkRecording = checkRecording;
			this.availabilityRevision = 0;
			this.createTranscription = createTranscription;
			this.createChat = createChat;
			this.onSent = onSent;
			this.chat = null;
			this.boundChat = null;
			this.chatOpening = null;
			this.lastDialogId = null;
			this.transcription = null;
			this.recognitionAttempt = null;
			this.recognitionCleanup = Promise.resolve();
			RecognitionChatIntent.reset();
			this.fragment = null;
			this.uploadChunkSize = undefined;
			this.context = { ...context };
			this.enabled = enabled && Boolean(recorder);
			this.listeners = new Set();
			this.levelListeners = new Set();
			this.levelPeak = LEVEL_MIN_SPAN;
			this.recentLevels = [];
			this.sessionId = null;
			this.pending = Promise.resolve();
			this.closing = false;
			this.disposed = false;
			this.answerViewed = false;
			this.followupAnswer = null;
			this.sendAttempt = null;
			this.cancelResetRequested = false;
			this.visibilityRevision = 0;
			this.resetting = null;
			this.turn = createTurn();
			this.collapsingForChat = false;
			this.state = createInitialState();
			this.onAmplitude = ({ sessionId, level }) => {
				if (this.sessionId && sessionId === this.sessionId && this.state.phase === 'recording'
					&& !this.closing && !this.disposed && Number.isFinite(level))
				{
					this.setLevel(this.trackLevel(level));
				}
			};

			this.onInterrupted = ({ sessionId, reason }) => {
				if (this.state.recognitionFallback && !this.recognitionAttempt)
				{
					return;
				}

				if (sessionId === this.sessionId && this.state.phase === 'paused'
					&& ['audio_input_lost', 'route_changed', 'app_background'].includes(reason))
				{
					// The finalized fragment belongs to the consumer after pause releases the microphone.
					this.sessionId = null;
					this.update({ level: null });

					return;
				}

				if (sessionId === this.sessionId || this.state.busy)
				{
					if (reason === 'app_background' && this.state.phase === 'recording' && !this.state.sending)
					{
						this.trackCancel('interrupt_background');
					}
					void this.cancel('interrupted');
				}
			};

			if (this.enabled)
			{
				recorder.on(recorder.Events.Amplitude, this.onAmplitude);
				recorder.on(recorder.Events.Interrupted, this.onInterrupted);
			}
		}

		/** @return {VoiceRecordingState} */
		getSnapshot()
		{
			return createSnapshot(this.state, {
				context: this.context,
				answerViewed: this.answerViewed,
				busy: this.state.busy || this.closing
					|| Boolean(this.collapsing) || this.state.sending || Boolean(this.chatOpening),
				enabled: this.enabled,
				canTranscribe: Boolean(this.createTranscription),
				canSend: Boolean(this.createChat),
				canStop: Boolean(this.chat) && !this.state.busy && !this.closing && !this.disposed
					&& !this.collapsing && !this.chatOpening && !this.state.recognitionFallback
					&& (this.state.phase === 'thinking' || (this.state.sending && this.state.transcribing)),
				dialogId: this.lastDialogId,
			});
		}

		canOpenIdle()
		{
			const snapshot = this.getSnapshot();

			return !this.disposed && snapshot.phase === 'idle' && !snapshot.busy && !snapshot.visible
				&& !snapshot.chatOnly && !snapshot.error && !snapshot.availabilityError && !snapshot.dialogId;
		}

		/**
		 * @param {function(VoiceRecordingState): void} listener
		 * @return {function(): void}
		 */
		subscribe(listener)
		{
			this.listeners.add(listener);

			return () => this.listeners.delete(listener);
		}

		getLevel()
		{
			return this.state.level;
		}

		subscribeLevel(listener)
		{
			this.levelListeners.add(listener);

			return () => this.levelListeners.delete(listener);
		}

		trackLevel(level)
		{
			const measured = Math.min(1, Math.max(0, level));
			this.recentLevels.push(measured);
			if (this.recentLevels.length > LEVEL_FLOOR_WINDOW)
			{
				this.recentLevels.shift();
			}

			const floor = Math.min(...this.recentLevels);
			this.levelPeak = Math.max(measured, this.levelPeak * LEVEL_PEAK_DECAY, floor + LEVEL_MIN_SPAN);
			const rise = measured - floor;
			if (rise < LEVEL_GATE)
			{
				return 0;
			}

			return Math.min(1, ((rise - LEVEL_GATE) / (this.levelPeak - floor - LEVEL_GATE)) ** LEVEL_CURVE);
		}

		setLevel(level)
		{
			if (level === null)
			{
				this.levelPeak = LEVEL_MIN_SPAN;
				this.recentLevels = [];
			}

			if (this.state.level !== level)
			{
				this.state.level = level;
				this.levelListeners.forEach((listener) => listener(level));
			}
		}

		update(values)
		{
			const previousPhase = this.state.phase;
			const previousLevel = this.state.level;
			Object.assign(this.state, values);
			const level = this.state.phase === 'recording' && previousPhase === 'recording' ? this.state.level : null;
			this.state.level = previousLevel;
			this.setLevel(level);
			if (this.state.phase !== 'answer')
			{
				this.answerViewed = false;
			}
			this.listeners.forEach((listener) => listener(this.getSnapshot()));
		}

		/** Shows the widget without starting the microphone. */
		async open(context = this.context)
		{
			const revision = ++this.visibilityRevision;
			const openType = this.getOpenType(this.getSnapshot());
			// The widget was hidden for the chat, but the chat has not been opened yet: that show ends here.
			if (this.chatOpening && !this.state.visible)
			{
				this.analytics?.hide();
			}
			this.chatOpening = null;
			if (!this.state.visible && this.answerViewed && !this.getSnapshot().busy && !this.resetting)
			{
				this.resetting = this.cancel(null, true).then(() => {
					this.lastDialogId = null;
				}).finally(() => {
					this.resetting = null;
				});
			}
			if (this.resetting)
			{
				await this.resetting;
				if (revision !== this.visibilityRevision || this.disposed)
				{
					return;
				}
				this.context = { ...context };
			}
			const shown = !this.state.visible;
			const staleDenial = shown && this.state.error === 'permission_denied';
			this.update(staleDenial ? { visible: true, error: null } : { visible: true });
			if (shown)
			{
				this.analytics?.show({
					context, snapshot: this.getSnapshot(), type: openType, dialogId: this.getBoundDialogId(),
				});
			}
			if (this.state.chatOnly && !this.state.recognitionFallback && this.checkRecording)
			{
				await this.prepareRecording();
			}
		}

		markAnswerViewed(answerRevision)
		{
			if (!this.answerViewed && this.state.visible && this.state.phase === 'answer' && this.state.answer
				&& !this.state.answerError && answerRevision === this.state.answerRevision)
			{
				this.answerViewed = true;
				this.update({});
			}
		}

		/**
		 * Hides the widget and retains the completed fragment and pending server work.
		 * @param {?('gesture'|'background'|'navigation')} [reason] a user or system action that hides the sheet
		 */
		collapse(reason = null)
		{
			this.visibilityRevision++;
			this.chatOpening = null;
			if (this.state.visible && !this.collapsingForChat)
			{
				this.trackCollapse(reason);
				this.analytics?.hide();
			}
			this.update({ visible: false });

			if (this.state.recognitionFallback || this.state.sending || ['thinking', 'answer'].includes(this.state.phase))
			{
				return Promise.resolve();
			}

			if (!this.createTranscription)
			{
				return this.cancel(null, true);
			}

			this.availabilityRevision++;
			this.collapsing ??= this.retainRecording().finally(() => {
				this.collapsing = null;
				this.update({});
			});
			this.update({});

			return this.collapsing;
		}

		async retainRecording()
		{
			await this.pending;
			if (this.state.phase === 'recording')
			{
				await this.pause();
			}
			try
			{
				await this.releaseRecorder();
			}
			catch
			{
				this.update({ error: 'recorder_failed' });
			}
		}

		/**
		 * Serializes native commands and restores the phase after native errors.
		 * @param {function(): Promise<void>} command
		 * @param {function(): void} [onPermissionDenied]
		 * @return {Promise<void>}
		 */
		runRecorderCommand(command, onPermissionDenied = null)
		{
			if (!this.enabled || this.state.chatOnly || this.state.busy || this.closing || this.disposed)
			{
				return this.pending;
			}

			const phase = this.state.phase;
			this.update({ busy: true, error: null });
			this.pending = command().catch((error) => {
				const state = this.recorder.getState();
				const isSessionOwner = this.sessionId && state.isOwner && state.sessionId === this.sessionId;
				if (!isSessionOwner || ['idle', 'unavailable'].includes(state.state))
				{
					this.sessionId = null;
				}

				this.update({
					phase: phase === 'answer' && !isSessionOwner ? 'answer' : this.getRecorderPhase(state.state),
					error: error?.error?.code || 'recorder_failed',
					level: null,
				});

				if (error?.error?.code === 'permission_denied')
				{
					onPermissionDenied?.();
				}

				if (this.state.phase === 'idle')
				{
					// The native failure dropped the question: its turn is over.
					this.turn = createTurn();
				}
			}).finally(() => {
				if (phase === 'answer' && this.state.phase === 'answer' && !this.closing)
				{
					this.followupAnswer = null;
				}
				this.update({ busy: false });
			});

			return this.pending;
		}

		getRecorderPhase(nativeState)
		{
			if (!this.sessionId)
			{
				return 'idle';
			}

			return nativeState === 'paused' ? 'paused' : 'recording';
		}

		/** @return {Promise<void>} */
		record(context = this.context)
		{
			if (this.sessionId && !['idle', 'answer'].includes(this.state.phase))
			{
				return this.pending;
			}

			if (this.state.recognitionFallback)
			{
				this.clearRecognitionFallback();
				this.update({ chatOnly: false });
			}

			return this.startRecording(context);
		}

		/**
		 * @param {object} context
		 * @param {{ afterStop?: boolean, resumeTurn?: boolean }} [options]
		 * @return {Promise<void>}
		 */
		startRecording(context, { afterStop = false, resumeTurn = false } = {})
		{
			const startEvent = {
				snapshot: this.getSnapshot(),
				// After "Stop" the sheet goes on listening by itself: the action belongs to the thinking state.
				state: afterStop || this.turn.afterStop ? 'thinking' : undefined,
				dialogId: this.getBoundDialogId(),
			};
			if (this.state.phase === 'answer' && this.chat)
			{
				this.followupAnswer = {
					context: { ...this.context },
					transcript: this.state.transcript,
					answer: this.state.answer,
					answerError: this.state.answerError,
					answerRevision: this.state.answerRevision,
					answerViewed: this.answerViewed,
					dialogId: this.lastDialogId,
				};
			}

			return this.runRecorderCommand(async () => {
				await this.recognitionCleanup;
				if (this.closing || this.disposed)
				{
					return;
				}
				if (this.checkRecording && !await this.prepareRecording())
				{
					return;
				}

				if (this.sessionId)
				{
					await this.releaseRecorder();
				}

				if (this.recorder.getState().state === 'unavailable')
				{
					await this.recorder.recover();
				}

				const { sessionId } = await this.recorder.start();
				this.sessionId = sessionId;
				if (['idle', 'answer'].includes(this.state.phase))
				{
					this.context = { ...context };
				}
				if (this.state.phase === 'answer')
				{
					this.update({ transcript: '', answer: '', answerError: false });
				}
				this.update({ phase: 'recording' });

				if (this.closing)
				{
					// The recording is being cancelled: the turn is over, its start is not reported.
					return;
				}

				if (!this.turn.started)
				{
					this.turn = { ...createTurn(), started: true };
					this.analytics?.track('start_record', { ...startEvent, status: 'success' });
				}
				else if (resumeTurn)
				{
					this.trackResume();
				}
				this.startTimer();
			}, () => {
				if (!this.turn.started)
				{
					this.analytics?.track('start_record', { ...startEvent, status: 'error_no_permission' });
				}
			});
		}

		async prepareRecording()
		{
			const revision = ++this.availabilityRevision;
			if (!this.state.chatOnly)
			{
				this.update({ availabilityError: null });
			}
			try
			{
				const response = await this.checkRecording();

				if (this.closing || this.disposed || revision !== this.availabilityRevision)
				{
					return false;
				}

				const uploadChunkSize = Number(response?.data?.uploadChunkSize);
				if (Number.isFinite(uploadChunkSize) && uploadChunkSize > 0)
				{
					this.uploadChunkSize = uploadChunkSize;
				}

				this.update({ chatOnly: false, availabilityError: null });

				return true;
			}
			catch (error)
			{
				if (!this.closing && !this.disposed && revision === this.availabilityRevision)
				{
					this.update({
						availabilityError: getVoiceErrorCode(error), chatOnly: isVoiceServiceUnavailable(error),
					});
				}

				return false;
			}
		}

		/**
		 * Stops the current fragment and starts its transcription.
		 * @param {?'user'} [source] the pause button; other pauses are internal
		 */
		pause(source = null)
		{
			if (!this.createTranscription || this.state.phase !== 'recording')
			{
				return this.pending;
			}

			return this.runRecorderCommand(async () => {
				const fragment = await this.recorder.pause(this.sessionId);
				this.stopTimer();
				if (source === 'user')
				{
					this.turn.pausesCount++;
					this.analytics?.track('pause_record', {
						state: 'listening', recordLength: this.getRecordLength(), dialogId: this.getBoundDialogId(),
					});
				}
				this.update({ phase: 'paused', level: null });
				if (!this.closing && fragment.filePath)
				{
					this.fragment = { filePath: fragment.filePath, chunkSize: this.uploadChunkSize };
					this.transcriptionPromise = this.transcribe();
				}
			});
		}

		/** Finalizes speech before sending the accumulated transcript to BitrixGPT. */
		async send()
		{
			// A chip stays the source of its question on a retry, until the question is sent or cancelled.
			const source = this.turn.suggestion ? 'suggestion' : 'voice';
			if (!this.createChat || this.state.chatOnly || this.getSnapshot().busy || this.state.transcribing)
			{
				return;
			}

			const transcriptEvent = {
				snapshot: this.getSnapshot(),
				dialogId: this.getBoundDialogId(),
			};
			const chat = this.chat || this.createChat(this.context);
			const followupAnswer = this.followupAnswer;
			const sendAttempt = {};
			this.sendAttempt = sendAttempt;
			this.chat = chat;
			this.update({ sending: true, sendError: false });
			try
			{
				if (this.state.phase === 'recording')
				{
					await this.pause();
					await this.transcriptionPromise;
				}

				if (this.chat !== chat || this.sendAttempt !== sendAttempt
					|| (followupAnswer && this.followupAnswer !== followupAnswer)
					|| this.closing
					|| this.state.chatOnly || this.state.error
					|| this.state.transcriptionError || !this.state.transcript.trim())
				{
					return;
				}

				if (this.checkRecording && !await this.prepareRecording())
				{
					return;
				}

				if (this.chat !== chat || this.sendAttempt !== sendAttempt
					|| (followupAnswer && this.followupAnswer !== followupAnswer)
					|| this.closing)
				{
					return;
				}

				if (followupAnswer)
				{
					chat.prepareNextMessage();
					this.followupAnswer = null;
				}

				if (source === 'voice' && !this.turn.transcriptSent)
				{
					this.turn.transcriptSent = true;
					this.analytics?.track('send_transcript', {
						...transcriptEvent, recordLength: this.getRecordLength(), pausesCount: this.turn.pausesCount,
					});
				}
				const dialogId = await chat.send(
					this.state.transcript,
					this.context,
					this.analytics?.getRequestLabels(source === 'suggestion' ? 'suggest' : 'voice') ?? null,
				);
				if (this.chat === chat && this.sendAttempt === sendAttempt)
				{
					this.lastDialogId = dialogId;
					this.boundChat = chat;
					this.turn = createTurn();
					await this.releaseRecorder().catch(() => {
						if (this.chat === chat && this.sendAttempt === sendAttempt)
						{
							this.update({ error: 'recorder_failed' });
						}
					});
					if (this.chat === chat && this.sendAttempt === sendAttempt)
					{
						this.update({ phase: 'thinking', sending: false, answer: '', answerError: false });
						this.answerPromise = this.waitForAnswer(chat);
					}
				}
			}
			catch (error)
			{
				if (this.chat === chat && this.sendAttempt === sendAttempt)
				{
					this.update({ sendError: true, chatOnly: isVoiceServiceUnavailable(error) });
				}
			}
			finally
			{
				if (this.chat === chat && this.sendAttempt === sendAttempt)
				{
					this.update({ sending: false });
				}
			}
		}

		async releaseRecorder()
		{
			const sessionId = this.sessionId;
			const state = this.recorder?.getState();
			if (sessionId && state.isOwner && state.sessionId === sessionId)
			{
				await this.recorder.cancel(sessionId);
			}

			if (this.sessionId === sessionId)
			{
				this.sessionId = null;
			}
		}

		async waitForAnswer(chat)
		{
			try
			{
				const answer = await chat.waitForAnswer();
				if (this.chat === chat)
				{
					this.update({
						phase: 'answer', answer, answerError: false, answerRevision: this.state.answerRevision + 1,
					});
				}
			}
			catch (error)
			{
				if (this.chat === chat)
				{
					this.update({ phase: 'answer', answerError: true, chatOnly: isVoiceServiceUnavailable(error) });
				}
			}
		}

		/**
		 * Sends an explicit quick request without starting the microphone.
		 * @param {string} text
		 * @param {object} [context]
		 * @param {?string} [key] the key of the chip
		 */
		sendSuggestion(text, context = this.context, key = null)
		{
			if (this.state.phase !== 'idle' || this.state.chatOnly || this.getSnapshot().busy || !text.trim())
			{
				return Promise.resolve();
			}

			this.analytics?.track('click_suggest', {
				suggestKey: key, snapshot: this.getSnapshot(), suggestSet: 'default',
			});
			this.context = { ...context };
			this.turn = { ...createTurn(), suggestion: true };
			this.update({ phase: 'paused', transcript: text, error: null });

			return this.send();
		}

		/** Starts another turn in the same chat. */
		askAgain(context = this.context)
		{
			if (this.state.phase !== 'answer' || this.getSnapshot().busy)
			{
				return Promise.resolve();
			}

			return this.record(context);
		}

		async stop(context = this.context)
		{
			const chat = this.chat;
			if (!this.getSnapshot().canStop)
			{
				return;
			}

			this.analytics?.track('generation_stop', { state: 'thinking', dialogId: this.getBoundDialogId() });
			this.turn = { ...createTurn(), afterStop: true };
			this.chat = chat.createNextTurn();
			if (this.boundChat === chat)
			{
				this.boundChat = this.chat;
			}
			chat.cancel();
			this.clearRecognitionAttempt();
			this.clearRecognitionFallback();
			const transcription = this.transcription;
			this.transcription = null;
			this.fragment = null;
			if (transcription)
			{
				void transcription.cancel().catch(() => {});
			}
			else
			{
				void Promise.resolve().then(() => chat.stop()).catch(() => {});
			}
			this.context = { ...context };
			this.update({
				phase: 'paused',
				transcript: '',
				answer: '',
				answerError: false,
				error: null,
				sending: false,
				sendError: false,
				transcribing: false,
				transcriptionError: null,
			});
			await this.startRecording(context, { afterStop: true });
		}

		async newChat(context = this.context)
		{
			if (this.getSnapshot().busy || this.disposed)
			{
				return;
			}

			this.analytics?.track('click_new_chat', { snapshot: this.getSnapshot(), dialogId: this.lastDialogId });
			const revision = ++this.visibilityRevision;
			this.context = { ...context };
			this.lastDialogId = null;
			await this.cancel(null, true);
			if (revision === this.visibilityRevision && !this.disposed)
			{
				this.update({ visible: true });
			}
		}

		/** Opens the current dialogue, or a draft, after the sheet closes. */
		async openChat({ recognition = false } = {})
		{
			const busy = recognition ? this.closing || this.disposed || this.chatOpening : this.getSnapshot().busy;
			if (busy || (!this.lastDialogId && !this.createChat))
			{
				return;
			}

			const opening = {};
			const wasVisible = this.state.visible;
			const openLabels = this.analytics?.getChatOpenLabels(this.getSnapshot()) ?? null;
			const requestSource = this.state.transcriptionError || this.state.recognitionFallback
				? 'chatAfterError' : 'chat';
			this.chatOpening = opening;
			this.update({ error: null });
			try
			{
				const dialogId = await this.getDialogId(requestSource);
				if (!dialogId || this.chatOpening !== opening)
				{
					return;
				}

				let closing = null;
				this.collapsingForChat = true;
				try
				{
					closing = this.collapse();
				}
				finally
				{
					this.collapsingForChat = false;
				}
				this.chatOpening = opening;
				await closing;
				if (this.chatOpening === opening)
				{
					await this.onSent?.(dialogId, openLabels);
					if (recognition && this.chatOpening === opening)
					{
						this.clearRecognitionFallback();
						this.update({ chatOnly: false });
					}
				}
			}
			catch
			{
				if (!this.disposed && this.chatOpening === opening)
				{
					this.update({ visible: recognition ? wasVisible : true, error: 'chat_open_failed' });
				}
			}
			finally
			{
				if (this.chatOpening === opening)
				{
					this.chatOpening = null;
					this.update({});
				}
			}
		}

		/**
		 * The chat the widget is bound to: the question of the next turn goes there.
		 * @return {?string}
		 */
		getBoundDialogId()
		{
			// `lastDialogId` outlives its chat (it still opens by "To chat"), so the chat itself is compared.
			return this.chat && this.chat === this.boundChat && this.lastDialogId ? this.lastDialogId : null;
		}

		/**
		 * How the sheet is opened, by the badge the button shows (the same rules as the button broker).
		 * @param {VoiceRecordingState} snapshot
		 * @return {string}
		 */
		getOpenType(snapshot)
		{
			if (snapshot.error || snapshot.availabilityError || snapshot.transcriptionError
				|| snapshot.sendError || snapshot.answerError)
			{
				return 'button';
			}

			if (snapshot.sending || snapshot.transcribing || snapshot.phase === 'thinking')
			{
				return 'badge_thinking';
			}

			return snapshot.phase === 'answer' && snapshot.answer && !snapshot.answerViewed ? 'badge_ready' : 'button';
		}

		startTimer()
		{
			this.turn.runningSince ??= Date.now();
		}

		stopTimer()
		{
			if (this.turn.runningSince !== null)
			{
				this.turn.length += Date.now() - this.turn.runningSince;
				this.turn.runningSince = null;
			}
		}

		/** @return {number} seconds recorded in the current turn */
		getRecordLength()
		{
			const running = this.turn.runningSince === null ? 0 : Date.now() - this.turn.runningSince;

			return Math.round((this.turn.length + running) / 1000);
		}

		trackResume()
		{
			// The question goes on, so its next cancellation is a new one.
			this.turn.cancelled = false;
			this.analytics?.track('resume_record', {
				state: 'paused', recordLength: this.getRecordLength(), dialogId: this.getBoundDialogId(),
			});
		}

		/**
		 * A turn is cancelled once, whatever way comes first.
		 * @param {string} type
		 */
		trackCancel(type)
		{
			if (!this.turn.started || this.turn.cancelled)
			{
				return;
			}

			this.turn.cancelled = true;
			this.analytics?.track('cancel_record', {
				type,
				state: this.state.phase === 'recording' ? 'listening' : 'paused',
				recordLength: this.getRecordLength(),
				pausesCount: this.turn.pausesCount,
				dialogId: this.getBoundDialogId(),
			});
		}

		/**
		 * A swipe during a question cancels it for the analytics (the fragment is still kept), otherwise it
		 * minimizes the sheet; leaving the app or the tab interrupts the recording.
		 * @param {?string} reason
		 */
		trackCollapse(reason)
		{
			const isRecordingTurn = ['recording', 'paused'].includes(this.state.phase)
				&& !this.state.sending && !this.state.transcriptionError;
			if (reason === 'gesture')
			{
				if (isRecordingTurn && this.turn.started)
				{
					this.trackCancel('gesture');

					return;
				}

				this.analytics?.track('minimize_widget', {
					snapshot: this.getSnapshot(),
					chatDetached: this.state.phase === 'answer' && !this.state.sending && this.answerViewed,
					dialogId: this.getBoundDialogId(),
				});

				return;
			}

			if (['background', 'navigation'].includes(reason) && this.state.phase === 'recording' && !this.state.sending)
			{
				this.trackCancel(reason === 'background' ? 'interrupt_background' : 'interrupt_navigation');
			}
		}

		/**
		 * @param {string} [requestSource] how the chat would be created for the widget analytics
		 * @return {Promise<string|null>}
		 */
		async getDialogId(requestSource = 'chat')
		{
			if (this.lastDialogId)
			{
				return this.lastDialogId;
			}

			const chat = this.chat || this.createChat(this.context);
			this.chat = chat;
			const chatId = await chat.getChatId(this.analytics?.getRequestLabels(requestSource) ?? null);
			if (this.chat !== chat)
			{
				return null;
			}

			this.lastDialogId = `chat${chatId}`;
			this.boundChat = chat;

			return this.lastDialogId;
		}

		/**
		 * Resumes recording only after the current fragment has been processed.
		 * @param {?'user'} [source] the continue button; other resumes are internal
		 */
		resume(source = null)
		{
			if (this.state.phase !== 'paused' || this.state.transcribing || this.state.sendError || this.fragment)
			{
				return this.pending;
			}

			if (!this.sessionId)
			{
				return this.startRecording(this.context, { resumeTurn: source === 'user' });
			}

			return this.runRecorderCommand(async () => {
				if (this.checkRecording && !await this.prepareRecording())
				{
					return;
				}

				await this.recorder.resume(this.sessionId);
				if (source === 'user')
				{
					this.trackResume();
				}
				this.startTimer();
				this.update({ phase: 'recording', level: null });
			});
		}

		/** Reports a link of the answer opened by the user. */
		trackElementOpen(url)
		{
			this.analytics?.trackElementOpen(url, { snapshot: this.getSnapshot(), dialogId: this.getBoundDialogId() });
		}

		clearRecognitionAttempt()
		{
			const attempt = this.recognitionAttempt;
			this.recognitionAttempt = null;
			if (attempt)
			{
				clearTimeout(attempt.warningTimer);
				clearTimeout(attempt.expiryTimer);
			}
		}

		clearRecognitionFallback()
		{
			const fallback = this.state.recognitionFallback;
			if (fallback)
			{
				RecognitionChatIntent.revoke(fallback.attemptId);
				this.update({ recognitionFallback: null });
			}
		}

		hasRecognitionChatIntent(attemptId)
		{
			return RecognitionChatIntent.has(attemptId);
		}

		refreshRecognitionStage()
		{
			const attempt = this.recognitionAttempt;
			if (!attempt)
			{
				return;
			}
			if (this.hasRecognitionChatIntent(attempt.id))
			{
				this.endRecognition(attempt, 'chatSelected');
			}
			else if (Date.now() >= attempt.expiresAt)
			{
				this.endRecognition(attempt, 'unavailable', 'RECOGNITION_DEADLINE');
			}
			else if (Date.now() >= attempt.warningAt && !this.state.recognitionFallback)
			{
				RecognitionChatIntent.allow(attempt.id);
				this.update({ recognitionFallback: { attemptId: attempt.id, stage: 'delayed', code: null } });
			}
		}

		endRecognition(attempt, stage, code = null)
		{
			if (this.recognitionAttempt !== attempt)
			{
				return;
			}
			this.clearRecognitionAttempt();
			this.availabilityRevision++;
			this.sendAttempt = null;
			this.transcription = null;
			this.fragment = null;
			if (this.followupAnswer && this.chat)
			{
				this.chat.prepareNextMessage();
			}
			this.followupAnswer = null;
			attempt.transcription.stopWaiting();
			this.stopTimer();
			this.turn = createTurn();
			RecognitionChatIntent.allow(attempt.id);
			this.update({
				phase: 'idle', busy: false, transcribing: false, sending: false, transcript: '',
				transcriptionError: null, sendError: false, error: null, chatOnly: true,
				recognitionFallback: { attemptId: attempt.id, stage, code },
			});
			const pending = this.pending;
			this.recognitionCleanup = this.recognitionCleanup
				.then(() => pending)
				.then(() => this.releaseRecorder())
				.catch(() => {})
			;
		}

		openRecognitionChat({ attemptId } = {})
		{
			const fallback = this.state.recognitionFallback;
			if (!fallback || fallback.attemptId !== attemptId || this.disposed || this.closing)
			{
				return Promise.resolve();
			}
			if (this.recognitionAttempt)
			{
				this.endRecognition(this.recognitionAttempt, 'chatSelected');
			}
			else if (fallback.stage !== 'chatSelected')
			{
				this.update({ recognitionFallback: { ...fallback, stage: 'chatSelected' } });
			}

			return this.openChat({ recognition: true });
		}

		/** Transcribes or retries the retained fragment without recording again. */
		async transcribe()
		{
			if (!this.fragment || this.state.chatOnly || this.state.transcribing || this.closing || this.disposed)
			{
				return;
			}

			const transcription = this.transcription || this.createTranscription(this.fragment);
			this.transcription = transcription;
			const startedAt = Date.now();
			const attempt = {
				id: Uuid.getV4(), transcription,
				warningAt: startedAt + RECOGNITION_WARNING_MS, expiresAt: startedAt + RECOGNITION_EXPIRY_MS,
			};
			RecognitionChatIntent.beginAttempt();
			this.clearRecognitionFallback();
			this.recognitionAttempt = attempt;
			attempt.warningTimer = setTimeout(() => this.refreshRecognitionStage(), RECOGNITION_WARNING_MS);
			attempt.expiryTimer = setTimeout(() => this.refreshRecognitionStage(), RECOGNITION_EXPIRY_MS);
			this.update({ transcribing: true, transcriptionError: null });
			try
			{
				const text = await transcription.transcribe();
				this.refreshRecognitionStage();
				if (this.recognitionAttempt === attempt && this.transcription === transcription)
				{
					// This read decides whether the transcript or the published chat intent wins.
					if (this.hasRecognitionChatIntent(attempt.id))
					{
						this.endRecognition(attempt, 'chatSelected');

						return;
					}
					RecognitionChatIntent.revoke(attempt.id);
					this.clearRecognitionAttempt();
					this.fragment = null;
					this.transcription = null;
					this.update({
						transcribing: false, recognitionFallback: null,
						transcript: [this.state.transcript, text.trim()].filter(Boolean).join(' '),
					});
				}
			}
			catch (error)
			{
				if (this.recognitionAttempt !== attempt || this.transcription !== transcription)
				{
					return;
				}
				const code = getVoiceErrorCode(error);
				if (this.hasRecognitionChatIntent(attempt.id))
				{
					this.endRecognition(attempt, 'chatSelected');
				}
				else if (code === 'CANCELLED' || code.startsWith('LIMIT_IS_EXCEEDED')
					|| ['MUST_AGREE_WITH_AGREEMENT', 'INVALID_AUDIO', 'EXPIRED', 'FEATURE_DISABLED'].includes(code))
				{
					this.clearRecognitionAttempt();
					this.clearRecognitionFallback();
					this.update({
						transcribing: false, transcriptionError: code, chatOnly: isVoiceServiceUnavailable(error),
					});
				}
				else
				{
					this.endRecognition(attempt, 'unavailable', code);
				}
			}
		}

		/**
		 * Records a replacement fragment while preserving previously recognized text.
		 * @return {Promise<void>}
		 */
		replaceFragment()
		{
			if (!this.state.transcriptionError || this.state.chatOnly || this.getSnapshot().busy || this.state.transcribing)
			{
				return this.pending;
			}

			const transcription = this.transcription;
			this.transcription = null;
			this.fragment = null;
			void transcription?.cancel().catch(() => {});
			this.update({ transcriptionError: null });
			// The question goes on, so its next cancellation is a new one.
			this.turn.cancelled = false;

			return this.resume();
		}

		/**
		 * Cancels native recording and pending server work; resets the transcript.
		 * @param {string|null} [error]
		 * @param {boolean} [reset]
		 * @return {Promise<void>}
		 */
		async cancel(error = null, reset = false)
		{
			if (this.closing)
			{
				this.cancelResetRequested ||= reset;

				return this.cancellation;
			}

			// Only the user command comes without a reason and a reset; internal cancellations pass one of them.
			if (error === null && !reset && ['recording', 'paused'].includes(this.state.phase))
			{
				this.trackCancel('button');
			}
			this.cancellation = this.cancelRecording(error, reset);

			return this.cancellation;
		}

		async cancelRecording(reasonCode, reset)
		{
			this.clearRecognitionAttempt();
			this.clearRecognitionFallback();
			this.availabilityRevision++;
			let errorCode = reasonCode;
			const followupAnswer = !reset && !reasonCode ? this.followupAnswer : null;
			this.followupAnswer = null;
			this.sendAttempt = null;
			this.turn = createTurn();
			this.closing = true;
			this.setLevel(null);
			this.chatOpening = null;
			if (!followupAnswer)
			{
				this.chat?.cancel?.();
				this.chat = null;
			}
			const transcription = this.transcription;
			this.transcription = null;
			if (transcription)
			{
				void transcription.cancel().catch(() => {});
			}
			await this.pending;
			try
			{
				await this.releaseRecorder();
			}
			catch (failure)
			{
				errorCode = failure?.error?.code || 'recorder_failed';
			}
			finally
			{
				this.fragment = null;
				this.turn = createTurn();
				const restoreAnswer = followupAnswer && !this.cancelResetRequested && !this.disposed;
				this.cancelResetRequested = false;
				this.closing = false;
				if (restoreAnswer)
				{
					this.context = followupAnswer.context;
					this.lastDialogId = followupAnswer.dialogId;
					this.answerViewed = followupAnswer.answerViewed;
					this.update({
						phase: 'answer',
						level: null,
						error: errorCode,
						availabilityError: null,
						chatOnly: false,
						transcript: followupAnswer.transcript,
						transcribing: false,
						transcriptionError: null,
						sending: false,
						sendError: false,
						answer: followupAnswer.answer,
						answerError: followupAnswer.answerError,
						answerRevision: followupAnswer.answerRevision,
					});
				}
				else
				{
					if (followupAnswer)
					{
						this.chat?.cancel?.();
						this.chat = null;
					}
					this.update({
						phase: 'idle',
						level: null,
						error: errorCode,
						availabilityError: null,
						chatOnly: false,
						transcript: '',
						transcribing: false,
						transcriptionError: null,
						sending: false,
						sendError: false,
						answer: '',
						answerError: false,
					});
				}
			}
		}

		/** Cancels pending work and removes native event listeners. */
		async dispose()
		{
			this.disposed = true;
			this.update({ visible: false });
			await this.cancel(null, true);
			if (this.enabled)
			{
				this.recorder.off(this.recorder.Events.Amplitude, this.onAmplitude);
				this.recorder.off(this.recorder.Events.Interrupted, this.onInterrupted);
			}

			this.listeners.clear();
			this.levelListeners.clear();
		}
	}

	module.exports = { VoiceRecording };
});
