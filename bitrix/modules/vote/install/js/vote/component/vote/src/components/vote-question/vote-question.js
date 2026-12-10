import { Dom, Loc, type JsonObject } from 'main.core';
import { hint, type HintParams } from 'ui.vue3.directives.hint';

import { VoteApplication } from 'vote.application';
import { type AnswerCollectionType } from 'vote.store.vote';

import { getMessage, getMessageWithCount } from '../helpers/helpers';
import { type AnswersSelectedEvent, type FormattedAnswersType } from '../../type';

import './style.css';

export const OWN_ANSWER_MAX_LENGTH = 250;

// The same breaks the server turns into a space; the input itself would silently drop CR and LF.
const OWN_ANSWER_BREAKS = /\r\n|[\t\n\r\u0085\u2028\u2029]/g;
const OWN_ANSWER_INVISIBLE = /[\p{Cc}\u061C\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;
const OWN_ANSWER_EDGE_SPACES = /^\p{Z}+|\p{Z}+$/gu;

// The text the server keeps: a text the field shows as blank, such as a lone ZWSP, comes out empty.
export function normalizeOwnAnswerText(text: string): string
{
	return String(text)
		.replaceAll(OWN_ANSWER_BREAKS, ' ')
		.replaceAll(OWN_ANSWER_INVISIBLE, '')
		.replaceAll(OWN_ANSWER_EDGE_SPACES, '')
	;
}

// A code point of the result takes at most two UTF-16 units of the source (a surrogate pair or CRLF), and a cut
// spoils at most one more unit, so the head of this size keeps every code point that fits into the limit.
const getSourceHeadLength = (maxLength: number): number => (maxLength + 1) * 2;

export function prepareOwnAnswerText(text: string, maxLength: number = OWN_ANSWER_MAX_LENGTH): string
{
	const head = String(text).slice(0, getSourceHeadLength(maxLength));
	const singleLine = head.replaceAll(OWN_ANSWER_BREAKS, ' ');
	const codePoints = [...singleLine];
	if (codePoints.length <= maxLength)
	{
		return singleLine;
	}

	return codePoints.slice(0, maxLength).join('');
}

type CounterHintParams = {
	text?: HintParams['text'],
	html?: HintParams['html'],
	popupOptions?: HintParams['popupOptions'],
	position?: HintParams['position'],
	timeout?: HintParams['timeout'],
	interactivity?: HintParams['interactivity'],
};

type OwnAnswerEdit = {
	text: string,
	caret: number,
};

const countCodePoints = (text: string): number => [...text].length;

const isLowSurrogate = (text: string, index: number): boolean => {
	const code = text.codePointAt(index);

	return code >= 0xDC00 && code <= 0xDFFF;
};

// Text beyond the limit is dropped from the inserted part only: what is already typed is never cut.
function insertOwnAnswerText(value: string, start: number, end: number, inserted: string): OwnAnswerEdit
{
	const before = value.slice(0, start);
	const after = value.slice(end);
	const room = OWN_ANSWER_MAX_LENGTH - countCodePoints(before) - countCodePoints(after);
	const accepted = prepareOwnAnswerText(inserted, Math.max(room, 0));

	return {
		text: before + accepted + after,
		caret: before.length + accepted.length,
	};
}

// The input event does not tell what was inserted: it is the part of the new value between the head and the tail
// shared with the previous one. The tail starts at the caret, which the browser puts after the inserted text.
function applyOwnAnswerInput(previous: string, value: string, caret: number): OwnAnswerEdit
{
	const maxCommon = Math.min(previous.length, value.length);

	let tail = 0;
	const maxTail = Math.min(maxCommon, value.length - caret);
	while (tail < maxTail && previous[previous.length - 1 - tail] === value[value.length - 1 - tail])
	{
		tail++;
	}

	if (tail > 0 && isLowSurrogate(value, value.length - tail))
	{
		tail--;
	}

	let head = 0;
	const maxHead = maxCommon - tail;
	while (head < maxHead && previous[head] === value[head])
	{
		head++;
	}

	if (head > 0 && isLowSurrogate(value, head))
	{
		head--;
	}

	return insertOwnAnswerText(previous, head, previous.length - tail, value.slice(head, value.length - tail));
}

// @vue/component
export const VoteQuestion = {
	name: 'VoteQuestion',
	directives: { hint },
	props: {
		contextId: {
			type: String,
			required: true,
		},
		isLoading: {
			type: Boolean,
			default: false,
		},
		/** @type {FormattedQuestionType} */
		question: {
			type: Object,
			required: true,
		},
		/** @type {FormattedAnswersType} */
		answers: {
			type: Object,
			required: true,
		},
		showAuthorResults: {
			type: Boolean,
			default: false,
		},
		isUserVoted: {
			type: Boolean,
			default: false,
		},
		isCompleted: {
			type: Boolean,
			default: false,
		},
		areAnswersDisabled: {
			type: Boolean,
			default: false,
		},
		ownAnswerId: {
			type: Number,
			default: 0,
		},
		ownAnswerText: {
			type: String,
			default: '',
		},
		// The card keeps the choice of a vote that has not been accepted yet: it can be sent again.
		keepsChoice: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['answersSelected', 'update:ownAnswerText', 'submitOwnAnswer'],
	data(): JsonObject
	{
		return {
			selectedRadioBtn: null,
			selectedCheckboxes: [],
		};
	},
	computed: {
		getMessage: () => getMessage,
		answersCollection(): AnswerCollectionType
		{
			return this.app.getStore().getters['vote/getAnswerCollection'];
		},
		formattedAnswers(): FormattedAnswersType
		{
			const formattedAnswers = {};

			Object.keys(this.answers).forEach((key, index) => {
				const answer = this.answers[key];
				const storeAnswer = this.answersCollection[answer.id] || {};

				formattedAnswers[key] = {
					...answer,
					counter: storeAnswer.counter || 0,
					percent: this.question.isMultiple ? Math.round(storeAnswer.percent) : this.roundPercentages[index],
				};
			});

			return formattedAnswers;
		},
		getCurrentUserVotes(): number[]
		{
			return this.app.getStore().getters['vote/getCurrentUserVotes'][this.question.id] || [];
		},
		canShowResults(): boolean
		{
			return this.isUserVoted || this.isCompleted || this.showAuthorResults;
		},
		answerVotes(): number[]
		{
			return Object.values(this.answers).map((answer) => {
				const counter = this.answersCollection[answer.id]?.counter;

				return counter || 0;
			});
		},
		roundPercentages(): number[]
		{
			const totalVotes = this.answerVotes.reduce((sum, count) => sum + count, 0);
			if (totalVotes === 0)
			{
				return this.answerVotes.map(() => 0);
			}

			const calculatedPercents = this.answerVotes.map((vote) => (vote / totalVotes) * 100);
			const roundedPercents = calculatedPercents.map((percent) => Math.floor(percent));
			const remainder = 100 - roundedPercents.reduce((sum, p) => sum + p, 0);

			const fractionalParts = calculatedPercents
				.map((percent, index) => ({ index, fraction: percent % 1 }))
				.sort((a, b) => b.fraction - a.fraction);

			for (let i = 0; i < remainder; i++)
			{
				roundedPercents[fractionalParts[i].index] += 1;
			}

			return roundedPercents;
		},
		isOwnAnswerSelected(): boolean
		{
			if (this.ownAnswerId <= 0)
			{
				return false;
			}

			if (this.question.isMultiple)
			{
				return this.selectedCheckboxes.includes(this.ownAnswerId);
			}

			return this.selectedRadioBtn === this.ownAnswerId;
		},
		hasPendingOwnAnswer(): boolean
		{
			return this.isOwnAnswerSelected && this.ownAnswerText !== '';
		},
		isOwnAnswerFieldShown(): boolean
		{
			return this.isOwnAnswerSelected && !this.isLoading && !this.isUserVoted && !this.isCompleted;
		},
		ownAnswerLength(): number
		{
			return [...this.ownAnswerText].length;
		},
		ownAnswerCounterReplacements(): { [key: string]: number }
		{
			return {
				'#COUNT#': this.ownAnswerLength,
				'#MAX#': OWN_ANSWER_MAX_LENGTH,
			};
		},
		ownAnswerCounterText(): string
		{
			return Loc.getMessage('VOTE_OWN_ANSWER_COUNTER', this.ownAnswerCounterReplacements);
		},
		ownAnswerCounterDescription(): string
		{
			return Loc.getMessage('VOTE_OWN_ANSWER_COUNTER_ARIA', this.ownAnswerCounterReplacements);
		},
		ownAnswerDescriptionId(): string
		{
			return `vote-own-answer-description-${this.question.id}-${this.contextId}`;
		},
	},
	watch: {
		isLoading(newValue): void
		{
			if (newValue && !this.hasPendingOwnAnswer && !this.keepsChoice)
			{
				this.selectedCheckboxes = this.getCurrentUserVotes || [];
				this.selectedRadioBtn = this.getCurrentUserVotes[0];
			}
		},
		isUserVoted(voted: boolean): void
		{
			if (voted || this.keepsChoice)
			{
				return;
			}

			this.clearChoice();
		},
	},
	created()
	{
		this.app = VoteApplication.init();
	},
	methods:
	{
		radioChanged(): void
		{
			this.emitAnswersSelectedWithValue([this.selectedRadioBtn]);
		},
		// The browser fires no change for a radio that is already checked: a press on it sends the kept choice again.
		radioClicked(answerId: number): void
		{
			if (this.isKeptChoice(answerId))
			{
				this.emitAnswersSelectedWithValue([answerId]);
			}
		},
		// Chromium does not activate a checked radio by Space, and the activation in other browsers would vote twice.
		onRadioSpace(event: KeyboardEvent, answerId: number): void
		{
			if (!this.isKeptChoice(answerId))
			{
				return;
			}

			event.preventDefault();
			if (!event.repeat)
			{
				this.emitAnswersSelectedWithValue([answerId]);
			}
		},
		isKeptChoice(answerId: number): boolean
		{
			return this.keepsChoice && this.selectedRadioBtn === answerId;
		},
		clearChoice(): void
		{
			if (this.hasPendingOwnAnswer)
			{
				return;
			}

			this.selectedCheckboxes = [];
			this.selectedRadioBtn = null;
		},
		checkboxChanged(): void
		{
			this.emitAnswersSelectedWithValue(this.selectedCheckboxes);
		},
		emitAnswersSelectedWithValue(answerIds: number[]): void
		{
			const eventData: AnswersSelectedEvent = {
				questionId: this.question.id,
				answerIds,
			};
			this.$emit('answersSelected', eventData);
		},
		hasCurrentUserVote(answerId: number): boolean
		{
			if (this.isUserVoted || this.isCompleted)
			{
				return this.app.getStore().getters['vote/hasCurrentUserVote'](this.question.id, answerId);
			}

			// The hidden radio shows nothing itself: the kept choice of a single answer is shown like a checkbox one.
			if ((this.keepsChoice || this.showAuthorResults) && !this.question.isMultiple)
			{
				return this.selectedRadioBtn === answerId;
			}

			return this.selectedCheckboxes.includes(answerId);
		},
		getUniqueAnswerId(answerId: number): string
		{
			return `vote-answer-${answerId}-${this.contextId}`;
		},
		showHintCounter(counter: number): CounterHintParams | null
		{
			return {
				text: this.countText(counter),
				popupOptions: {
					position: 'bottom',
					targetContainer: document.body,
					offsetLeft: 25,
					offsetTop: 5,
					autoHide: false,
					angle: {
						position: 'top',
					},
				},
			};
		},
		answerAccessibleName(answer: FormattedAnswersType[string]): ?string
		{
			if (!this.showAuthorResults)
			{
				return null;
			}

			return Loc.getMessagePlural('VOTE_ANSWER_ARIA_WITH_RESULTS', answer.counter, {
				'#ANSWER#': answer.message,
				'#PERCENT#': answer.percent,
				'#COUNT#': answer.counter,
			});
		},
		countText(counter: number): string
		{
			return getMessageWithCount('VOTE_RESULT_COUNT', counter);
		},
		onOwnAnswerInput(event: InputEvent): void
		{
			const input: HTMLInputElement = event.target;
			const { text, caret } = applyOwnAnswerInput(
				this.ownAnswerText,
				input.value,
				input.selectionEnd ?? input.value.length,
			);
			if (text !== input.value)
			{
				input.value = text;
				input.setSelectionRange(caret, caret);
			}

			this.$emit('update:ownAnswerText', text);
		},
		onOwnAnswerPaste(event: ClipboardEvent): void
		{
			event.preventDefault();

			const input: HTMLInputElement = event.target;
			const pasted = event.clipboardData?.getData('text/plain') ?? '';
			const selectionStart = input.selectionStart ?? input.value.length;
			const selectionEnd = input.selectionEnd ?? selectionStart;
			const { text, caret } = insertOwnAnswerText(input.value, selectionStart, selectionEnd, pasted);
			if (text === input.value)
			{
				return;
			}

			input.value = text;
			input.setSelectionRange(caret, caret);
			this.$emit('update:ownAnswerText', text);
		},
		onOwnAnswerEnter(event: KeyboardEvent): void
		{
			if (event.isComposing)
			{
				return;
			}

			// The card is a form: without this the browser submits it on Enter in its only text field.
			event.preventDefault();
			this.$emit('submitOwnAnswer');
		},
		hasOwnAnswerFocus(): boolean
		{
			return this.$refs.ownAnswer?.contains(document.activeElement) === true;
		},
		hasAnswerFocus(): boolean
		{
			const activeElement = document.activeElement;

			return Dom.hasClass(activeElement, 'vote__answer-select')
				&& this.$refs.answerList?.contains(activeElement) === true
			;
		},
	},
	template: `
		<div class="vote__question">
			<div class="vote__question-text">{{ question.question }}</div>
		</div>
		<div
			ref="answerList"
			:class="['vote__answers', {
				'--voted': isUserVoted || isCompleted,
				'--author-results': showAuthorResults,
			}]"
		>
			<div v-for="(answer, answerKey) in formattedAnswers" 
				 :key="answerKey"
				 :data-testid="'vote-answer-' + answer.id"
				 :class="['vote__answer', { '--selected': hasCurrentUserVote(answer.id) }]"
			>
				<input
					class="vote__answer-select"
					v-if="!isLoading && !question.isMultiple"
					type="radio"
					v-model="selectedRadioBtn"
					:value="answer.id"
					:id="getUniqueAnswerId(answer.id)"
					:disabled="areAnswersDisabled"
					:aria-label="answerAccessibleName(answer)"
					@change="radioChanged"
					@click="radioClicked(answer.id)"
					@keydown.space="onRadioSpace($event, answer.id)"
				/>
				<input
					class="vote__answer-select --checkbox"
					v-if="!isLoading && question.isMultiple"
					type="checkbox"
					v-model="selectedCheckboxes"
					:value="answer.id"
					:id="getUniqueAnswerId(answer.id)"
					:key="answer.id"
					:disabled="areAnswersDisabled"
					:aria-label="answerAccessibleName(answer)"
					@change="checkboxChanged"
				/>
				<div class="vote__progress-bar">
					<label class='vote__answer-text' :for="getUniqueAnswerId(answer.id)">{{ answer.message }}</label>
					<transition name="vote__answer-percent-show">
						<div
							v-if="canShowResults"
							v-hint="answer.counter > 0 ? (() => showHintCounter(answer.counter)) : null"
							class="vote__answer-percent"
							:data-testid="'vote-answer-percent-' + answer.id"
							:key="'percent-' + answerKey + '-' + answer.counter">
							<span>{{ answer.percent }}</span>
							%
						</div>
					</transition>
					<transition name="vote__progress-bar-filled">
						<div v-if="canShowResults" class="vote__progress-bar-fill"
							 :key="'fill-' + answerKey"
							 :style="{ '--target-width': answer.percent + '%' }"
						></div>
					</transition>
				</div>
			</div>
			<div v-if="isOwnAnswerFieldShown" ref="ownAnswer" class="vote__own-answer">
				<input
					class="vote__own-answer-input"
					type="text"
					autocomplete="off"
					:value="ownAnswerText"
					:placeholder="getMessage('VOTE_OWN_ANSWER_PLACEHOLDER')"
					:aria-label="getMessage('VOTE_OWN_ANSWER_INPUT_ARIA')"
					:aria-describedby="ownAnswerDescriptionId"
					@input="onOwnAnswerInput"
					@paste="onOwnAnswerPaste"
					@keydown.enter="onOwnAnswerEnter"
				/>
				<span class="vote__own-answer-counter" aria-hidden="true">{{ ownAnswerCounterText }}</span>
				<span :id="ownAnswerDescriptionId" class="vote__own-answer-description">
					{{ ownAnswerCounterDescription }}
				</span>
			</div>
		</div>
	`,
};
