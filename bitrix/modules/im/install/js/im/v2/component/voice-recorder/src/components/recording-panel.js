import { Event } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Main as MainIcons, Outline as OutlineIcons, Solid as SolidIcons } from 'ui.icon-set.api.vue';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { markRaw, toRaw } from 'ui.vue3';

import { Timeline } from 'im.v2.component.elements.player';
import { VoiceRecorderButton } from 'im.v2.component.textarea';
import { Analytics } from 'im.v2.lib.analytics';
import { type VoiceRecord } from 'im.v2.lib.voice-recorder';
import { VoiceSendFailure } from 'im.v2.provider.service.uploading';

import { RecordingSession } from '../classes/recording-session';
import { formatDurationText } from '../helpers/duration';
import { MIN_RECORDING_MS } from '../const/recording-limits';
import { RecordingState, RecordingStopReason } from '../const/recording-state';
import { AccessState, ANNOUNCEMENT_SEPARATOR, getAccessStateAnnouncement } from './access-state';
import { LockIndicator } from './lock-indicator';
import { RecordingPreview } from './recording-preview';

import './css/recording-panel.css';

// the wrapper the composer puts around the field; unlike the field itself it does not clip, and the
// lock standing above the panel is rendered into it
const COMPOSER_WRAPPER_CLASS = 'bx-im-send-panel__container';
const ACTION_ICON_SIZE = 24;
const MAIN_ACTION_ICON_SIZE = 22;
const MILLISECONDS_IN_SECOND = 1000;
// how long the wave of a running recording takes to fill the width before it starts running past the
// left edge. It is a look and not a limit: the recording keeps its own, and this number only sets how
// fast the wave travels
const WAVE_WINDOW_SECONDS = 10;

// only the warning lead time: the duration limit itself comes from the portal
const LIMIT_WARNING_MS = 10000;

// how long the hold is told what its release will do. Past it the instruction has been read and it
// stops teaching, so the one line of the panel is given back to the state of the recording
const HOLD_INSTRUCTION_MS = 5000;

const StopReasonAnnouncement = {
	[RecordingStopReason.durationLimit]: 'IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_LIMIT_REACHED',
	[RecordingStopReason.callStarted]: 'IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_CALL_STOP',
	[RecordingStopReason.otherTab]: 'IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_OTHER_TAB_STOP',
};

const SendFailureText = {
	[VoiceSendFailure.noSpace]: 'IM_TEXTAREA_VOICE_RECORDER_SEND_ERROR_NO_SPACE',
	[VoiceSendFailure.tooLarge]: 'IM_TEXTAREA_VOICE_RECORDER_SEND_ERROR_TOO_LARGE',
	[VoiceSendFailure.network]: 'IM_TEXTAREA_VOICE_RECORDER_SEND_ERROR_NETWORK',
	[VoiceSendFailure.unknown]: 'IM_TEXTAREA_VOICE_RECORDER_SEND_ERROR_COMMON',
};

// @vue/component
export const RecordingPanel = {
	name: 'VoiceRecordingPanel',
	components: { AccessState, BIcon, LockIndicator, RecordingPreview, TextSm, TextXs, Timeline, VoiceRecorderButton },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		isLockedOnStart: {
			type: Boolean,
			default: false,
		},
		// whether a pointer stood behind the start; the panel answers by it where the initial focus
		// goes and nothing else, and the length of the recording is measured by the session
		isStartedFromPointer: {
			type: Boolean,
			default: false,
		},
		// a record handed back by a failed send: the panel opens on it and starts no session of its own
		initialRecord: {
			type: Object,
			default: null,
		},
		sendFailure: {
			type: String,
			default: '',
		},
	},
	emits: ['recorded', 'close'],
	data(): Object
	{
		return {
			session: null,
			durationMs: 0,
			remainingMs: null,
			isCancelArmed: false,
			isLockArmed: false,
			isLocked: this.isLockedOnStart,
			record: this.initialRecord,
			isSendingOnRelease: false,
			lockTarget: null,
			waveMs: 0,
		};
	},
	computed:
	{
		MainIcons: () => MainIcons,
		OutlineIcons: () => OutlineIcons,
		SolidIcons: () => SolidIcons,
		ACTION_ICON_SIZE: () => ACTION_ICON_SIZE,
		MAIN_ACTION_ICON_SIZE: () => MAIN_ACTION_ICON_SIZE,
		recordingState(): string
		{
			return this.session?.getState().recordingState ?? RecordingState.idle;
		},
		stopReason(): ?string
		{
			return this.session?.getState().stopReason ?? null;
		},
		errorCode(): ?string
		{
			return this.session?.getState().errorCode ?? null;
		},
		hasAccessError(): boolean
		{
			return this.errorCode !== null;
		},
		hasRecord(): boolean
		{
			return this.record !== null;
		},
		hasSendFailure(): boolean
		{
			return this.sendFailure !== '';
		},
		sendFailureText(): string
		{
			return this.loc(SendFailureText[this.sendFailure] ?? SendFailureText[VoiceSendFailure.unknown]);
		},
		isRecordingOver(): boolean
		{
			return this.recordingState === RecordingState.stopped;
		},
		isHoldGesture(): boolean
		{
			return !this.isLocked && !this.hasRecord;
		},
		// the keyboard and the accessibility API both open the panel already locked and with no
		// pointer behind it: there is no hold to release and no hand on a pointer to work around
		isStartWithoutPointer(): boolean
		{
			return this.isLockedOnStart && !this.hasRecord && !this.isStartedFromPointer;
		},
		// counted by the same duration the timer of the panel shows, so the states of the actions
		// never disagree with the time the user reads; the session publishes that duration at the
		// minimum as well as on every whole second
		isTooShortToKeep(): boolean
		{
			if (this.hasRecord)
			{
				return this.record.durationMs < MIN_RECORDING_MS;
			}

			// a recording the browser has not started yet is not a short one: there is nothing for the
			// minimum to measure until the first fragment is written
			if (this.recordingState !== RecordingState.recording && !this.isPaused)
			{
				return false;
			}

			return this.durationMs < MIN_RECORDING_MS;
		},
		isPaused(): boolean
		{
			return this.recordingState === RecordingState.paused;
		},
		isRecordingRunning(): boolean
		{
			return this.recordingState === RecordingState.recording;
		},
		isLockedRecording(): boolean
		{
			return this.isLocked && this.recordingState === RecordingState.recording;
		},
		duration(): string
		{
			return formatDurationText(this.durationMs / MILLISECONDS_IN_SECOND);
		},
		// a portal with no limit reports no remainder, so the warning never comes
		isLimitApproaching(): boolean
		{
			return !this.hasRecord && this.remainingMs !== null && this.remainingMs <= LIMIT_WARNING_MS;
		},
		WAVE_WINDOW_SECONDS: () => WAVE_WINDOW_SECONDS,
		// the wave of a running recording is drawn by the length said so far, not by the limit: a
		// recording measured against a limit would stand still on a portal that names none.
		// The length here is the one the wave counts frame by frame, not the one the ticks report: at
		// five ticks a second the wave moved in steps of eleven pixels and the steps were visible
		waveSeconds(): number
		{
			return this.waveMs / MILLISECONDS_IN_SECOND;
		},
		// nothing is drawn until there is something to draw: at zero the track of the player reads the
		// length as unknown and paints the whole width
		hasWave(): boolean
		{
			return this.waveSeconds > 0;
		},
		waveTimeCurrent(): number
		{
			return Math.min(this.waveSeconds, WAVE_WINDOW_SECONDS);
		},
		// past the window the wave has nowhere left to grow, and it travels instead
		waveShift(): number
		{
			const overflow = this.waveSeconds - WAVE_WINDOW_SECONDS;

			return overflow > 0 ? overflow / WAVE_WINDOW_SECONDS : 0;
		},
		// what the hold has left to say, and the empty string once it has nothing: the line is held by
		// the hold only while it is being told something
		holdHint(): string
		{
			return this.isHoldGesture ? this.releaseHint : '';
		},
		hasHoldHint(): boolean
		{
			return this.holdHint !== '';
		},
		// the limit speaks last of the three: a hold still naming what its release will do keeps the
		// line, and a paused recording says so - the ticks are stopped with it, and a remainder that
		// stands still would name a time that is no longer running out
		isLimitHintShown(): boolean
		{
			return this.isLimitApproaching && !this.hasHoldHint && !this.isPaused;
		},
		// the words of the panel in the order they push each other out
		hintText(): string
		{
			if (this.hasHoldHint)
			{
				return this.holdHint;
			}

			if (this.isPaused)
			{
				return this.pausedLabel;
			}

			return this.isLimitHintShown ? this.limitLeftText : '';
		},
		// the words keep the identifier of the state they belong to: one place in the panel is not one
		// meaning, and a test that asks for the pause must not be answered by the limit. The branches
		// here are the branches of the text, so the identifier cannot name a state the text has left
		hintTestId(): string
		{
			if (this.hasHoldHint)
			{
				return 'im-textarea-recording-hint';
			}

			return this.isLimitHintShown ? 'im-textarea-recording-limit' : 'im-textarea-recording-state';
		},
		// the notice is spelled out and not left to the colour of the timer alone, and it spells the
		// time the way the timer does: one panel does not write a length in two manners
		limitLeftText(): string
		{
			const remainingSeconds = Math.ceil(this.remainingMs / MILLISECONDS_IN_SECOND);

			return this.loc('IM_TEXTAREA_VOICE_RECORDER_LIMIT_LEFT', {
				'#TIME#': formatDurationText(remainingSeconds),
			});
		},
		panelLabel(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_PANEL');
		},
		pausedLabel(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_PAUSED');
		},
		// the timer is left out on purpose: a text that changes on every tick makes a screen reader unusable
		stateAnnouncement(): string
		{
			if (this.hasAccessError)
			{
				return getAccessStateAnnouncement(this.errorCode);
			}

			if (this.hasSendFailure)
			{
				return `${this.sendFailureText}. ${this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_READY')}`;
			}

			if (this.hasRecord)
			{
				// a record below the minimum is offered no sending, so the announcement names that
				// instead of the record ready to be sent
				if (this.isTooShortToKeep)
				{
					return this.tooShortText;
				}

				return this.loc(
					StopReasonAnnouncement[this.stopReason] ?? 'IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_READY',
				);
			}

			if (this.isPaused)
			{
				return this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_PAUSED');
			}

			// the wait for the answer of the browser is as long as the user makes it, so it is named
			if (this.recordingState === RecordingState.requesting)
			{
				return this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_REQUESTING');
			}

			if (this.recordingState !== RecordingState.recording)
			{
				return '';
			}

			if (this.isLimitApproaching)
			{
				return this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_LIMIT_SOON');
			}

			return this.isLocked
				? this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_LOCKED')
				: this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_RECORDING');
		},
		// a refusal is read out at once: it has to be repaired before anything else goes on
		isAnnouncementUrgent(): boolean
		{
			return this.hasAccessError || this.hasSendFailure;
		},
		// the hint names what the release will actually do, and its branches stand in the order the
		// release itself runs them: the cancel, then the minimum, then the send.
		// The cancel and the minimum are states of the hold and are named for as long as they last;
		// the send is an instruction, and it falls silent once it has been read - counted by the same
		// duration the panel shows, so no second clock of the hint can disagree with the timer
		releaseHint(): string
		{
			if (this.isCancelArmed)
			{
				return this.loc('IM_TEXTAREA_VOICE_RECORDER_HINT_CANCEL');
			}

			if (this.isTooShortToKeep)
			{
				return this.loc('IM_TEXTAREA_VOICE_RECORDER_HINT_LOCK');
			}

			return this.durationMs >= HOLD_INSTRUCTION_MS ? '' : this.loc('IM_TEXTAREA_VOICE_RECORDER_HINT_SEND');
		},
		cancelHint(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_CANCEL');
		},
		pauseHint(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_PAUSE');
		},
		resumeHint(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_RESUME');
		},
		// the stop, the send and the announcement of a record are refused by one and the same
		// minimum, so all three name it with one text and none of them names an action
		tooShortText(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_TOO_SHORT');
		},
		// a refused action names the reason in its own accessible name instead of only greying out
		stopHint(): string
		{
			return this.isTooShortToKeep ? this.tooShortText : this.loc('IM_TEXTAREA_VOICE_RECORDER_STOP');
		},
		sendHint(): string
		{
			return this.isTooShortToKeep ? this.tooShortText : this.loc('IM_TEXTAREA_VOICE_RECORDER_SEND');
		},
	},
	watch:
	{
		isRecordingRunning: {
			handler(isRunning: boolean)
			{
				if (isRunning)
				{
					this.startWaveClock();

					return;
				}

				this.stopWaveClock();
			},
			immediate: true,
		},
		// immediate on purpose: the announcer region outlives the panel, so a panel that opens with a
		// text already in it is read out all the same
		stateAnnouncement: {
			handler(announcement: string)
			{
				if (announcement === '')
				{
					return;
				}

				this.announce(announcement, this.isAnnouncementUrgent ? 'assertive' : 'polite');
			},
			immediate: true,
		},
		recordingState(state: string)
		{
			// every end of a session passes through idle, so the panel asks for its way out here alone
			if (state === RecordingState.idle)
			{
				this.$emit('close');

				return;
			}

			// the panel stays to name the refusal, and the hold behind it decides nothing any more
			if (state === RecordingState.error)
			{
				this.stopWaitingForRelease();
			}
		},
		hasRecord(hasRecord: boolean)
		{
			// the stop button leaves with the recording: focus standing on it moves to the send button
			if (!hasRecord || !this.holdsFocus())
			{
				return;
			}

			void this.$nextTick(() => this.$refs.send?.focus());
		},
		// the notice adds a row and moves everything above it, so the cached boxes are read again
		isLimitApproaching()
		{
			void this.$nextTick(this.readGestureBounds);
		},
		// the actions of the recording leave with it: focus standing on one of them moves to the panel
		hasAccessError(hasError: boolean)
		{
			if (!hasError || !this.holdsFocus())
			{
				return;
			}

			void this.$nextTick(() => this.$el.focus());
		},
	},
	created()
	{
		this.waveFrame = null;
		// the frames only fill the gaps between the ticks: a tick is the truth about the length, and a
		// tab left in the background stops the frames while the recording goes on
		this.waveBaseMs = 0;
		this.waveBaseAt = 0;

		// read for the pointer alone and never rendered, so it stays out of the reactive state
		this.cancelBounds = null;

		// compared by identity and never rendered, so it stays out of the reactive state as well
		this.recordOfOwnSession = null;

		// a session started over a record that came back would ask for the microphone a second time
		if (this.hasRecord)
		{
			return;
		}

		// markRaw keeps the private fields of the session reachable: a reactive proxy would break them
		this.session = markRaw(new RecordingSession());
		this.session.subscribe(RecordingSession.events.onTick, this.onTick);
		this.session.subscribe(RecordingSession.events.onStopped, this.onStopped);

		void this.session.start();
	},
	mounted()
	{
		this.lockTarget = this.$el.closest(`.${COMPOSER_WRAPPER_CLASS}`);
		this.takeInitialFocus();

		// a panel that opens locked, or on a record that came back, has no hold standing behind it
		if (this.isLocked || this.hasRecord)
		{
			return;
		}

		// the release ends the recording wherever the pointer is by then, and the button it started on
		// is hidden with the field, so the document is listened to and not the button
		Event.bind(document, 'pointerup', this.onPointerUp);
		Event.bind(document, 'pointercancel', this.onPointerCancel);
		Event.bind(document, 'pointermove', this.onPointerMove);
		Event.bind(window, 'resize', this.readGestureBounds);
	},
	beforeUnmount()
	{
		this.stopWaveClock();
		this.stopWaitingForRelease();

		if (!this.session)
		{
			return;
		}

		this.session.unsubscribe(RecordingSession.events.onTick, this.onTick);
		this.session.unsubscribe(RecordingSession.events.onStopped, this.onStopped);
		// frees the microphone stream whatever state the recording is left in
		this.session.cancel();
	},
	methods:
	{
		// the announcer cuts a message at its own limit, so a state that comes in parts is read part by
		// part; the priority is named by the caller and belongs to the opening part alone, because an
		// urgent one drops whatever is being read
		announce(announcement: string, priority: string = 'polite')
		{
			const [opening, ...rest] = announcement.split(ANNOUNCEMENT_SEPARATOR);

			LiveAnnouncer.announce(opening, priority);
			rest.forEach((part) => LiveAnnouncer.announce(part, 'polite'));
		},
		onTick(event: BaseEvent<{ durationMs: number, remainingMs: ?number }>)
		{
			const { durationMs, remainingMs } = event.getData();

			this.durationMs = durationMs;
			this.remainingMs = remainingMs;
			this.rebaseWaveClock();
		},
		onStopped(event: BaseEvent<VoiceRecord>)
		{
			const record = event.getData();

			this.recordOfOwnSession = record;

			if (this.isSendingOnRelease)
			{
				this.handOverRecord(record);

				return;
			}

			// every other end keeps the record in the panel: what is sent is decided by the user
			this.stopWaitingForRelease();
			this.record = record;
		},
		onPointerUp(event: PointerEvent)
		{
			if (this.isRecordingOver)
			{
				this.stopWaitingForRelease();

				return;
			}

			// dropping a record is irreversible, so the release answers by the box of the moment and
			// not by the cached one, which the panel may have outgrown while the hold was running
			this.readGestureBounds();

			if (this.isPointerOverCancel(event))
			{
				this.session.cancel();

				return;
			}

			if (this.isPointerOverLock(event) || this.isReleaseTooEarlyToSend())
			{
				this.onLock();

				return;
			}

			// the release is the send itself, and the panel closes on the answer of the session
			this.isSendingOnRelease = true;
			this.session.stop();
		},
		// the gesture ended before there was anything to send, so it counts as a click on the
		// microphone and the recording goes on with nothing to hold
		isReleaseTooEarlyToSend(): boolean
		{
			// the browser is still asking for the microphone, and it takes as long as the user makes
			// it: the length of such a gesture says nothing about the length of the record
			if (this.recordingState !== RecordingState.recording)
			{
				return true;
			}

			// one check of the threshold covers both cases, a short click of the microphone and a hold
			// that recorded too little, and it is the same one the actions of the panel are held by
			return this.isTooShortToKeep;
		},
		onPointerCancel()
		{
			if (this.isRecordingOver)
			{
				this.stopWaitingForRelease();

				return;
			}

			// an interrupted gesture is not a release: nothing was recorded on purpose, nothing is sent
			this.session.cancel();
		},
		// the pointer of the hold stays captured by the button it went down on, so the trash button gets
		// no enter event of its own: its coordinates are what answers where the pointer is
		onPointerMove(event: PointerEvent)
		{
			if (event.buttons === 0)
			{
				return;
			}

			// the panel takes the place of the field only once the field is hidden, which happens after
			// this panel is mounted: the first move is the earliest moment the box is worth reading,
			// and it is read there once and not on every move that follows
			if (!this.cancelBounds)
			{
				this.readGestureBounds();
			}

			this.isCancelArmed = this.isPointerOverCancel(event);
			this.isLockArmed = this.isPointerOverLock(event);
		},
		// the wave is moved by the frames of the browser and not by the ticks of the recording: the ticks
		// are five a second, and the eye reads every one of them as a jump
		startWaveClock()
		{
			if (this.waveFrame !== null)
			{
				return;
			}

			this.rebaseWaveClock();
			this.waveFrame = requestAnimationFrame(this.onWaveFrame);
		},
		rebaseWaveClock()
		{
			this.waveBaseMs = this.durationMs;
			this.waveBaseAt = performance.now();
		},
		stopWaveClock()
		{
			if (this.waveFrame === null)
			{
				return;
			}

			cancelAnimationFrame(this.waveFrame);
			this.waveFrame = null;
		},
		onWaveFrame(now: number)
		{
			this.waveMs = this.waveBaseMs + (now - this.waveBaseAt);
			this.waveFrame = requestAnimationFrame(this.onWaveFrame);
		},
		readGestureBounds()
		{
			this.readCancelBounds();
			this.$refs.lock?.readBounds();
		},
		// the box lights the button up on the way to it; what the release does is decided by a box of
		// its own, so a cache the panel outgrew costs a highlight and never a record
		readCancelBounds()
		{
			this.cancelBounds = this.$refs.cancel?.getBoundingClientRect() ?? null;
		},
		isPointerOverCancel(event: PointerEvent): boolean
		{
			if (!this.cancelBounds)
			{
				return false;
			}

			const { top, right, bottom, left } = this.cancelBounds;

			return event.clientX >= left && event.clientX <= right
				&& event.clientY >= top && event.clientY <= bottom;
		},
		isPointerOverLock(event: PointerEvent): boolean
		{
			return this.$refs.lock?.containsPointer(event) ?? false;
		},
		// the lock stands above the panel and is rendered into the wrapper of the composer, outside the
		// box of the panel: the focus that reached it is the focus of the panel all the same
		holdsFocus(): boolean
		{
			const focused = document.activeElement;

			return this.$el.contains(focused) || (this.$refs.lock?.$el.contains(focused) ?? false);
		},
		onLock()
		{
			if (this.isLocked)
			{
				return;
			}

			// the recording is no longer tied to the gesture, so the release stops meaning anything
			this.stopWaitingForRelease();

			// the indicator leaves with the hold: focus that reached it moves to the panel and not nowhere
			const keepsFocus = this.holdsFocus();
			this.isLocked = true;

			if (keepsFocus)
			{
				void this.$nextTick(() => this.$el.focus());
			}
		},
		pauseRecording()
		{
			this.session.pause();
		},
		resumeRecording()
		{
			this.session.resume();
		},
		// the guard and not the `disabled` attribute: a refused action stays reachable to name its own
		// reason, and a screen reader announces nothing about a disabled button
		stopRecording()
		{
			// the name and the state of the button under the focus are not read again when they change,
			// so a refusal is named at the press itself
			if (this.isTooShortToKeep)
			{
				this.announce(this.tooShortText);

				return;
			}

			this.session.stop();
		},
		// the trash button of the panel and the Esc of the composer, which reaches this very method
		cancelRecording()
		{
			// assertive: the cancel makes every announcement about the recording still waiting in the
			// queue untrue, and an urgent one both drops what is being read and goes first
			this.announce(this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_CANCELLED'), 'assertive');

			// a panel opened on a record that came back has no session to end, so it asks for the way out
			if (!this.session)
			{
				this.$emit('close');

				return;
			}

			this.session.cancel();
		},
		sendRecord()
		{
			if (this.isTooShortToKeep)
			{
				this.announce(this.tooShortText);

				return;
			}

			this.handOverRecord(this.record);
		},
		handOverRecord(record: VoiceRecord)
		{
			this.$emit('recorded', record);
			this.$emit('close');
			// counted last: nothing about analytics stands between the record and the chat
			this.countRecord(record);
		},
		// the record of its own session is the only one this panel counts, and counting takes it: a
		// record that came back from a failed send was counted by the panel that recorded it
		countRecord(record: VoiceRecord)
		{
			// the panel keeps its record in the reactive state: identity is compared behind that view
			if (toRaw(record) !== this.recordOfOwnSession)
			{
				return;
			}

			this.recordOfOwnSession = null;

			Analytics.getInstance().voiceRecorder.onRecordSent({
				dialogId: this.dialogId,
				durationSeconds: record.durationSeconds,
				isLocked: this.isLocked,
			});
		},
		hasFocusFallenToPage(): boolean
		{
			const { activeElement, body } = document;

			return !activeElement || activeElement === body;
		},
		hasFocusOnCoveredField(): boolean
		{
			return this.hasFocusFallenToPage()
				|| Boolean(this.$el.parentElement?.contains(document.activeElement));
		},
		takeInitialFocus()
		{
			// a start with no pointer has no hold to release: focus goes on to the action that ends
			// the recording. A start from the pointer leaves focus on the panel instead - the user is
			// working with the pointer, and the stop button must not come under their hand. A panel
			// rendered without that button takes the focus the way every other path does
			if (this.isStartWithoutPointer && this.$refs.stop)
			{
				this.$refs.stop.focus();

				return;
			}

			this.takeFocusFromCoveredField();
		},
		// the field is merely hidden, so focus left on it would strand the user off the screen; focus
		// the user put anywhere else is left alone. The root of the panel takes no action of its own,
		// so a space bar meant for the text of the field sends nothing from here
		takeFocusFromCoveredField()
		{
			if (this.hasFocusOnCoveredField())
			{
				this.$el.focus();
			}
		},
		stopWaitingForRelease()
		{
			Event.unbind(document, 'pointerup', this.onPointerUp);
			Event.unbind(document, 'pointercancel', this.onPointerCancel);
			Event.unbind(document, 'pointermove', this.onPointerMove);
			Event.unbind(window, 'resize', this.readGestureBounds);
			this.isCancelArmed = false;
			this.isLockArmed = false;
		},
		loc(phraseCode: string, replacements: {[string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			:aria-label="panelLabel"
			class="bx-im-voice-recording-panel"
			data-testid="im-textarea-recording-panel"
			role="group"
			tabindex="-1"
		>
			<AccessState v-if="hasAccessError" :code="errorCode" @close="$emit('close')" />
			<template v-else>
				<div class="bx-im-voice-recording-panel__main">
					<RecordingPreview
						v-if="hasRecord"
						:blob="record.blob"
						:durationSeconds="record.durationSeconds"
					/>
					<div
						v-else
						class="bx-im-voice-recording-panel__row"
						data-testid="im-textarea-recording-status"
					>
						<div class="bx-im-voice-recording-panel__lead">
							<!-- the recording mark has no design system component of its own -->
							<div
								:class="{ '--paused': isPaused }"
								class="bx-im-voice-recording-panel__dot"
							></div>
						</div>
						<div class="bx-im-voice-recording-panel__wave">
							<Timeline
								v-if="hasWave"
								:loaded="hasWave"
								:timeCurrent="waveTimeCurrent"
								:timeTotal="WAVE_WINDOW_SECONDS"
								:shift="waveShift"
								:withSeeking="false"
								:withRest="false"
								stretched
							/>
						</div>
						<TextXs
							class="bx-im-voice-recording-panel__meta"
							data-testid="im-textarea-recording-timer"
						>{{ duration }}</TextXs>
					</div>
					<!-- the lock is a sister of the panel, not a row of it: standing in the flow it
						 stretched the content row to its own height and the composer jumped with it.
						 The field clips its own bounds, so the lock is rendered into the wrapper around
						 the field, which does not clip -->
					<Teleport v-if="isHoldGesture && lockTarget" :to="lockTarget">
						<div class="bx-im-voice-recording-lock-slot">
							<LockIndicator :isArmed="isLockArmed" ref="lock" @lock="onLock" />
						</div>
					</Teleport>
				</div>
				<TextSm
					v-if="hasSendFailure"
					class="bx-im-voice-recording-panel__failure"
					data-testid="im-textarea-recording-send-failure"
				>{{ sendFailureText }}</TextSm>
				<div class="bx-im-voice-recording-panel__actions">
					<button
						:title="cancelHint"
						:aria-label="cancelHint"
						:class="{ '--armed': isCancelArmed }"
						ref="cancel"
						class="bx-im-voice-recording-panel__cancel"
						type="button"
						tabindex="0"
						data-testid="im-textarea-recording-cancel"
						@click="cancelRecording"
					>
						<BIcon :name="OutlineIcons.TRASHCAN" :size="ACTION_ICON_SIZE" />
					</button>
					<!-- one place holds every word of the panel: the release of the hold, the pause and what
						 is left of the limit never stand next to each other, and a second line would grow
						 the panel the composer has to match -->
					<TextSm
						v-if="hintText"
						:class="{ '--warning': isLimitHintShown }"
						:data-testid="hintTestId"
						class="bx-im-voice-recording-panel__hint"
						wrap="truncate"
					>{{ hintText }}</TextSm>
					<!-- pause and resume share one place: the button under the pointer must not move on every press -->
					<button
						v-if="isLockedRecording"
						:title="pauseHint"
						:aria-label="pauseHint"
						class="bx-im-voice-recording-panel__action"
						type="button"
						tabindex="0"
						data-testid="im-textarea-recording-pause"
						@click="pauseRecording"
					>
						<BIcon :name="OutlineIcons.PAUSE_M" :size="ACTION_ICON_SIZE" />
					</button>
					<button
						v-else-if="isPaused"
						:title="resumeHint"
						:aria-label="resumeHint"
						class="bx-im-voice-recording-panel__action"
						type="button"
						tabindex="0"
						data-testid="im-textarea-recording-resume"
						@click="resumeRecording"
					>
						<BIcon :name="OutlineIcons.RECORD_ON" :size="ACTION_ICON_SIZE" />
					</button>
					<!-- the place of the microphone holds the main action through all states of the panel -->
					<VoiceRecorderButton v-if="isHoldGesture" isRecording />
					<!-- the plane is the filled one of the icon set and not the outline one: the send of the
						 field is a filled plane, and two planes of different weight next to each other
						 read as two different actions.
						 aria-disabled and not disabled: a refused action stays reachable and names its
						 reason through the title and the label, and a screen reader announces nothing
						 about a disabled button -->
					<button
						v-else-if="hasRecord"
						:title="sendHint"
						:aria-label="sendHint"
						:aria-disabled="isTooShortToKeep ? 'true' : undefined"
						:class="{ '--disabled': isTooShortToKeep }"
						ref="send"
						class="bx-im-voice-round-button"
						type="button"
						tabindex="0"
						data-testid="im-textarea-recording-send"
						@click="sendRecord"
					>
						<BIcon :name="MainIcons.SEND" :size="MAIN_ACTION_ICON_SIZE" />
					</button>
					<button
						v-else
						:title="stopHint"
						:aria-label="stopHint"
						:aria-disabled="isTooShortToKeep ? 'true' : undefined"
						:class="{ '--disabled': isTooShortToKeep }"
						ref="stop"
						class="bx-im-voice-round-button"
						type="button"
						tabindex="0"
						data-testid="im-textarea-recording-stop"
						@click="stopRecording"
					>
						<BIcon :name="SolidIcons.STOP" :size="MAIN_ACTION_ICON_SIZE" />
					</button>
				</div>
			</template>
		</div>
	`,
};
