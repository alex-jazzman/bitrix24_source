import { Event } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Utils } from 'im.v2.lib.utils';

import { DictationSession } from './classes/dictation-session';
import { DictationState } from './const/dictation';

import './css/dictation.css';

const MILLISECONDS_IN_SECOND = 1000;

// the geometry of the wave is the `DotWave` of the mobile app: a bar of 3 with a gap of 4, so every
// bar takes 7 of the width. A dot is what a bar is when there is nothing to show
const DOT_PITCH = 7;
const DOT_MIN_HEIGHT = 3;
const DOT_MAX_HEIGHT = 18;
const DOT_MIN_COUNT = 9;
// the bell the wave is drawn into: the middle of the line answers the voice in full, the ends barely
// move
const WAVE_BELL = 2.3;
const WAVE_WOBBLE_MIN = 0.6;
const WAVE_DIM = 0.32;
// the height the bell stands at while the recognition goes on: the wave does not leave, it freezes at
// a little over half of its reach and a light runs along it
const WAVE_THINK_LEVEL = 0.62;
// the wave of the recognition is a third of the one of the recording: nothing is being measured any
// more, and a run across the whole field would promise a reading it no longer has
const WAVE_THINK_SHARE = 3;
const THINK_MIN_COUNT = 7;
// the bell of the recognition is the flatter one: over a third of the width the steep bell of the
// recording would leave the ends dead, and the light has to run along something
const THINK_BELL = 1.2;

// how long before the limit of the portal the line starts saying it: the same lead the panel of a
// voice message gives, and the same phrases - one recording, one warning, whatever it is recorded for
const LIMIT_WARNING_MS = 10000;

/**
 * The line of a dictation: it lies over the row of the field and says what is happening there while
 * the field itself has nothing to show. The cancel stands at the left end, the wave answers the voice
 * across the width, and the timer closes the line at the right edge.
 *
 * In the recognition the wave stays and only stops measuring - the cancel and the timer leave, the
 * loader takes the place of the cancel, and the word changes. Nothing in the line is swapped for
 * something else: every part of it either stays or closes up where it stands.
 */
// @vue/component
export const DictationLine = {
	name: 'DictationLine',
	components: { BIcon },
	props:
	{
		state: {
			type: String,
			required: true,
		},
		durationMs: {
			type: Number,
			default: 0,
		},
		// the ceiling the portal sets for a record; zero where it sets none, and then nothing is warned about
		maxDurationMs: {
			type: Number,
			default: 0,
		},
		// the line takes the level of the microphone off the session itself and not off a property of
		// the composer: the reading comes twenty nine times a second, and through a property every one
		// of them would re-draw the whole of the input panel
		session: {
			type: Object,
			default: null,
		},
	},
	emits: ['cancel'],
	data(): { dotCount: number, dotsMeasured: boolean, level: number }
	{
		return {
			dotCount: DOT_MIN_COUNT,
			dotsMeasured: false,
			// the last level read off the stream: the wave lays this one reading into a bell across all
			// of its bars, so a history of them would be kept for nothing
			level: 0,
		};
	},
	computed:
	{
		OutlineIcons: () => OutlineIcons,
		// the wait for the microphone is drawn as the recording it is about to become
		isRecording(): boolean
		{
			return this.state === DictationState.starting || this.state === DictationState.recording;
		},
		// the run of the recognition: a third of the bars of the recording, never fewer than enough to
		// read as a wave
		thinkCount(): number
		{
			return Math.max(THINK_MIN_COUNT, Math.round(this.dotCount / WAVE_THINK_SHARE));
		},
		barCount(): number
		{
			return this.isRecording ? this.dotCount : this.thinkCount;
		},
		waveWidth(): number
		{
			return this.barCount * DOT_PITCH;
		},
		/**
		 * The wave answers the voice as a whole rather than scrolling a history through itself: the last
		 * level read off the stream is laid into a bell, so the middle of the line breathes and the ends
		 * stay a thin dotted rule. Every bar gets a wobble of its own, or the wave would rise and fall as
		 * one flat arc and read as a drawing, not as a voice.
		 *
		 * In the recognition the very same wave stays on the screen and only stops measuring: the bars
		 * stand up in the bell at a fixed height, evenly, and the light runs along them from the CSS.
		 */
		dotBars(): Array<{ height: string, opacity: string, collapsed: boolean }>
		{
			const level = this.isRecording ? this.level : WAVE_THINK_LEVEL;
			const bell = this.isRecording ? WAVE_BELL : THINK_BELL;
			const count = this.barCount;
			const bars = [];

			// the bars are never taken out of the line and never put back into it: the run of the
			// recognition is a third of the one of the recording, and the rest close up to nothing where
			// they stand. Cut away instead, they would take the wave off the screen in one frame and put
			// another one in its place
			for (let index = 0; index < this.dotCount; index++)
			{
				if (index >= count)
				{
					bars.push({ height: `${DOT_MIN_HEIGHT}px`, opacity: '0', collapsed: true });

					continue;
				}

				const position = count === 1 ? 0 : ((index / (count - 1)) * 2) - 1;
				const envelope = Math.exp(-((bell * position) ** 2));
				const wobble = this.isRecording
					? WAVE_WOBBLE_MIN + (Math.random() * (1 - WAVE_WOBBLE_MIN))
					: 1;
				const height = DOT_MIN_HEIGHT
					+ ((DOT_MAX_HEIGHT - DOT_MIN_HEIGHT) * level * envelope * wobble);

				bars.push({
					height: `${Math.max(DOT_MIN_HEIGHT, height).toFixed(1)}px`,
					opacity: (WAVE_DIM + ((1 - WAVE_DIM) * envelope)).toFixed(3),
					collapsed: false,
				});
			}

			return bars;
		},
		// a portal with no limit sets no remainder, so the warning never comes
		remainingMs(): ?number
		{
			return this.maxDurationMs > 0 ? Math.max(this.maxDurationMs - this.durationMs, 0) : null;
		},
		isLimitApproaching(): boolean
		{
			return this.isRecording && this.remainingMs !== null && this.remainingMs <= LIMIT_WARNING_MS;
		},
		duration(): string
		{
			return this.formatTime(this.durationMs / MILLISECONDS_IN_SECOND);
		},
		// the notice is spelled out and not left to the colour of the timer alone, the way the panel of
		// a voice message says it
		limitLeftText(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_LIMIT_LEFT', {
				'#TIME#': this.formatTime(Math.ceil(this.remainingMs / MILLISECONDS_IN_SECOND)),
			});
		},
		text(): string
		{
			if (this.isLimitApproaching)
			{
				return this.limitLeftText;
			}

			return this.isRecording
				? this.loc('IM_TEXTAREA_DICTATION_RECORDING')
				: this.loc('IM_TEXTAREA_DICTATION_TRANSCRIBING');
		},
		cancelHint(): string
		{
			return this.loc('IM_TEXTAREA_DICTATION_CANCEL');
		},
	},
	watch:
	{
		state(state: string)
		{
			if (state === DictationState.transcribing)
			{
				LiveAnnouncer.announce(this.loc('IM_TEXTAREA_DICTATION_TRANSCRIBING'));
			}
		},
		// the end of the record is announced once, at its crossing: the remaining seconds themselves are
		// left out, or a screen reader would read the line out on every tick
		isLimitApproaching(isApproaching: boolean)
		{
			if (isApproaching)
			{
				LiveAnnouncer.announce(this.loc('IM_TEXTAREA_VOICE_RECORDER_ANNOUNCE_LIMIT_SOON'));
			}
		},
	},
	mounted()
	{
		LiveAnnouncer.announce(this.loc('IM_TEXTAREA_DICTATION_RECORDING'));

		// the box is measured before the first paint, or the wave shows its nine bars of default for a
		// frame and then jumps to the full run. On the very first mount the row around it can still be
		// laid out, and the box answers zero - then the reading is taken again on the next tick, when
		// there is something to read
		this.measureDots();
		if (!this.dotsMeasured)
		{
			void this.$nextTick(() => this.measureDots());
		}

		Event.bind(window, 'resize', this.measureDots);
		this.session?.subscribe(DictationSession.events.onLevel, this.onLevel);
	},
	beforeUnmount()
	{
		Event.unbind(window, 'resize', this.measureDots);
		this.session?.unsubscribe(DictationSession.events.onLevel, this.onLevel);
	},
	methods:
	{
		onLevel(event: BaseEvent): void
		{
			this.level = event.getData().level;
		},
		// how many bars the line has room for: the wave takes what is left of the width, and the step of
		// a bar is fixed - the count follows the place, not the other way round
		measureDots(): void
		{
			// the place is read off the box of the mark and not off the wave inside it: the wave of the
			// recognition is a third of that box, and measuring itself it would shrink every time
			const width = this.$refs.mark?.offsetWidth ?? 0;
			if (width === 0)
			{
				return;
			}

			this.dotsMeasured = true;
			this.dotCount = Math.max(DOT_MIN_COUNT, Math.floor(width / DOT_PITCH));
		},
		// the format of the layout: minutes without a leading zero, unlike the messenger's own `00:34`
		// of a voice message. The count of the record and the count to the limit are written alike -
		// they stand in the one line and are read one after the other
		formatTime(seconds: number): string
		{
			return Utils.date.formatMediaDurationTime(seconds).replace(/^0(\d:)/, '$1');
		},
		loc(phraseCode: string, replacements: {[string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div class="bx-im-dictation-line" data-testid="im-textarea-dictation-line">
			<!-- one box at the left end of the line: the cancel while the record is taken, the loader
				 while it is recognised. They swap inside it and nothing collapses, so the word beside them
				 stands in the very same place from the first second to the last -->
			<div class="bx-im-dictation-line__lead">
				<Transition name="bx-im-dictation-line-mark" mode="out-in">
					<button
						v-if="isRecording"
						type="button"
						tabindex="0"
						class="bx-im-dictation-line__cancel"
						:aria-label="cancelHint"
						data-testid="im-textarea-dictation-cancel"
						@click="$emit('cancel')"
					>
						<BIcon :name="OutlineIcons.CROSS_M" :size="26" />
					</button>
					<div v-else class="bx-im-dictation-line__loader" aria-hidden="true"><i></i></div>
				</Transition>
			</div>
			<!-- the word says the state, so the wave and the timer are kept out of the accessibility
				 tree: neither of them means anything read out on its own -->
			<Transition name="bx-im-dictation-line-word" mode="out-in">
				<div
					:key="text"
					class="bx-im-dictation-line__text"
					data-testid="im-textarea-dictation-status"
				>{{ text }}</div>
			</Transition>
			<!-- the place of the wave is a box of its own, and the wave inside it draws the level of the
				 microphone: one bar per reading of the bell, the widest in the middle -->
			<div ref="mark" class="bx-im-dictation-line__mark">
				<div
					class="bx-im-dictation-line__dotwave"
					:class="{ '--think': !isRecording }"
					:style="{
						width: waveWidth + 'px',
						'--im-dictation-wave__width': waveWidth + 'px',
					}"
					aria-hidden="true"
				>
					<!-- every bar carries its own slice of one gradient laid across the whole wave, so the
						 run of bars reads as one stroke and not as a row of sticks -->
					<i
						v-for="(bar, index) in dotBars"
						:key="index"
						:class="{ '--collapsed': bar.collapsed }"
						:style="{
							height: bar.height,
							opacity: bar.opacity,
							backgroundPosition: (index * -7) + 'px center',
							'--im-dictation-wave__index': index,
							'--im-dictation-wave__count': barCount,
							backgroundSize: waveWidth + 'px 100%',
						}"
					></i>
				</div>
			</div>
			<!-- the dot of a recording, the one the panel of a voice message lights: it says the record
				 is being taken right now, and the count next to it says for how long -->
			<div v-if="isRecording" class="bx-im-dictation-line__rec" aria-hidden="true"></div>
			<Transition name="bx-im-dictation-line-side">
				<div
					v-if="isRecording"
					class="bx-im-dictation-line__timer"
					:class="{ '--limit': isLimitApproaching }"
					aria-hidden="true"
					data-testid="im-textarea-dictation-timer"
				>{{ duration }}</div>
			</Transition>
		</div>
	`,
};
