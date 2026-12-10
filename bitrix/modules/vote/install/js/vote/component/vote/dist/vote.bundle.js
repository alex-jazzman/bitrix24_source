/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
(function (exports, main_core, main_core_events, ui_a11y, main_polyfill_intersectionobserver, im_v2_const, im_v2_lib_menu, vote_application, vote_component_loader, vote_provider_service, ui_iconSet_api_core, vote_analytics, ui_vue3_directives_hint, im_v2_lib_dateFormatter, main_popup, ui_vue3_components_popup) {
	'use strict';

	class VoteMessageMenu extends im_v2_lib_menu.MessageMenu {
		#app;
		constructor(applicationContext) {
			super(applicationContext);
			this.#app = vote_application.VoteApplication.getInstance();
		}
		getMenuItems() {
			return [this.getReplyItem(), this.getShowResultsItem(), this.getRevokeItem(), this.getCopyLinkItem(), ...this.getPinItems(), this.getFavoriteItem(), this.getCompleteItem(), this.getResumeItem(), this.getDeleteItem()];
		}
		getCopyLinkItem() {
			const copyLinkItem = super.getCopyLinkItem();
			const {
				onClick
			} = copyLinkItem;
			copyLinkItem.onClick = () => {
				onClick();
				vote_analytics.VoteAnalytics.copyLink(this.context.dialogId, this.context.id, 'message_link');
			};
			return copyLinkItem;
		}
		getRevokeItem() {
			if (!this.#canRevokeVote()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VOTE_REVOKE'),
				icon: ui_iconSet_api_core.Outline.UNDO,
				onClick: () => {
					main_core_events.EventEmitter.emit('vote:message-menu:revoke-vote', {
						entityId: this.context.id
					});
					this.close();
				}
			};
		}
		getCompleteItem() {
			if (!this.#canCompleteVote()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VOTE_POPUP_BTN_COMPLETE'),
				icon: ui_iconSet_api_core.Outline.CHATS_WITH_CHECK,
				onClick: () => {
					main_core_events.EventEmitter.emit('vote:message-menu:complete-vote', {
						entityId: this.context.id
					});
					this.close();
				}
			};
		}
		getResumeItem() {
			if (!this.#canResumeVote()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VOTE_RESUME'),
				icon: ui_iconSet_api_core.Outline.RESUME,
				onClick: () => {
					// The menu returns the focus to its opener first: the form takes it from there and gives it back.
					this.close();
					main_core_events.EventEmitter.emit('vote:message-menu:resume-vote', {
						entityId: this.context.id
					});
				}
			};
		}
		getShowResultsItem() {
			if (!this.#canShowResults()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VOTE_SHOW_RESULTS'),
				icon: ui_iconSet_api_core.Outline.POLL,
				onClick: () => {
					main_core_events.EventEmitter.emit('vote:message-menu:results-vote', {
						entityId: this.context.id
					});
					this.close();
				}
			};
		}
		#getCurrentVote() {
			const voteCollection = this.#app.getStore().getters['vote/getVoteCollection'];
			return voteCollection[this.context.componentParams.id];
		}
		#canCompleteVote() {
			const vote = this.#getCurrentVote();
			if (!vote) {
				return false;
			}
			return !vote.isCompleted && vote.canEdit;
		}

		// Only a card of the new mode with its cycle can be resumed: a legacy card keeps the old actions.
		#canResumeVote() {
			const vote = this.#getCurrentVote();
			if (!vote) {
				return false;
			}
			return vote.isCompleted && vote.canEdit && vote.lifecycleEnabled === true && main_core.Type.isNumber(vote.cycleVersion);
		}
		#canShowResults() {
			const vote = this.#getCurrentVote();
			const question = this.#getCurrentQuestion();
			if (!vote || !question) {
				return false;
			}
			return vote.canEdit && this.#getCurrentQuestion().totalCounter > 0;
		}
		#canRevokeVote() {
			const vote = this.#getCurrentVote();
			if (!vote) {
				return false;
			}
			return !vote.isCompleted && vote.canRevoke && vote.isVoted;
		}
		#getCurrentQuestion() {
			const questions = this.context.componentParams.data?.questions;
			if (!questions) {
				return null;
			}
			const [firstQuestionId] = Object.keys(questions);
			const questionCollection = this.#app.getStore().getters['vote/getQuestionCollection'];
			return questionCollection[firstQuestionId] ?? null;
		}
	}

	const getMessage = phraseCode => {
		return main_core.Loc.getMessage(phraseCode);
	};
	const getMessageWithCount = (phraseCode, counter) => {
		return main_core.Loc.getMessagePlural(phraseCode, counter, {
			'#COUNT#': counter
		});
	};

	const OWN_ANSWER_MAX_LENGTH = 250;

	// The same breaks the server turns into a space; the input itself would silently drop CR and LF.
	const OWN_ANSWER_BREAKS = /\r\n|[\t\n\r\u0085\u2028\u2029]/g;
	const OWN_ANSWER_INVISIBLE = /[\p{Cc}\u061C\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;
	const OWN_ANSWER_EDGE_SPACES = /^\p{Z}+|\p{Z}+$/gu;

	// The text the server keeps: a text the field shows as blank, such as a lone ZWSP, comes out empty.
	function normalizeOwnAnswerText(text) {
		return String(text).replaceAll(OWN_ANSWER_BREAKS, ' ').replaceAll(OWN_ANSWER_INVISIBLE, '').replaceAll(OWN_ANSWER_EDGE_SPACES, '');
	}

	// A code point of the result takes at most two UTF-16 units of the source (a surrogate pair or CRLF), and a cut
	// spoils at most one more unit, so the head of this size keeps every code point that fits into the limit.
	const getSourceHeadLength = maxLength => (maxLength + 1) * 2;
	function prepareOwnAnswerText(text, maxLength = OWN_ANSWER_MAX_LENGTH) {
		const head = String(text).slice(0, getSourceHeadLength(maxLength));
		const singleLine = head.replaceAll(OWN_ANSWER_BREAKS, ' ');
		const codePoints = [...singleLine];
		if (codePoints.length <= maxLength) {
			return singleLine;
		}
		return codePoints.slice(0, maxLength).join('');
	}
	const countCodePoints = text => [...text].length;
	const isLowSurrogate = (text, index) => {
		const code = text.codePointAt(index);
		return code >= 0xDC00 && code <= 0xDFFF;
	};

	// Text beyond the limit is dropped from the inserted part only: what is already typed is never cut.
	function insertOwnAnswerText(value, start, end, inserted) {
		const before = value.slice(0, start);
		const after = value.slice(end);
		const room = OWN_ANSWER_MAX_LENGTH - countCodePoints(before) - countCodePoints(after);
		const accepted = prepareOwnAnswerText(inserted, Math.max(room, 0));
		return {
			text: before + accepted + after,
			caret: before.length + accepted.length
		};
	}

	// The input event does not tell what was inserted: it is the part of the new value between the head and the tail
	// shared with the previous one. The tail starts at the caret, which the browser puts after the inserted text.
	function applyOwnAnswerInput(previous, value, caret) {
		const maxCommon = Math.min(previous.length, value.length);
		let tail = 0;
		const maxTail = Math.min(maxCommon, value.length - caret);
		while (tail < maxTail && previous[previous.length - 1 - tail] === value[value.length - 1 - tail]) {
			tail++;
		}
		if (tail > 0 && isLowSurrogate(value, value.length - tail)) {
			tail--;
		}
		let head = 0;
		const maxHead = maxCommon - tail;
		while (head < maxHead && previous[head] === value[head]) {
			head++;
		}
		if (head > 0 && isLowSurrogate(value, head)) {
			head--;
		}
		return insertOwnAnswerText(previous, head, previous.length - tail, value.slice(head, value.length - tail));
	}

	// @vue/component
	const VoteQuestion = {
		name: 'VoteQuestion',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			contextId: {
				type: String,
				required: true
			},
			isLoading: {
				type: Boolean,
				default: false
			},
			/** @type {FormattedQuestionType} */
			question: {
				type: Object,
				required: true
			},
			/** @type {FormattedAnswersType} */
			answers: {
				type: Object,
				required: true
			},
			showAuthorResults: {
				type: Boolean,
				default: false
			},
			isUserVoted: {
				type: Boolean,
				default: false
			},
			isCompleted: {
				type: Boolean,
				default: false
			},
			areAnswersDisabled: {
				type: Boolean,
				default: false
			},
			ownAnswerId: {
				type: Number,
				default: 0
			},
			ownAnswerText: {
				type: String,
				default: ''
			},
			// The card keeps the choice of a vote that has not been accepted yet: it can be sent again.
			keepsChoice: {
				type: Boolean,
				default: false
			}
		},
		emits: ['answersSelected', 'update:ownAnswerText', 'submitOwnAnswer'],
		data() {
			return {
				selectedRadioBtn: null,
				selectedCheckboxes: []
			};
		},
		computed: {
			getMessage: () => getMessage,
			answersCollection() {
				return this.app.getStore().getters['vote/getAnswerCollection'];
			},
			formattedAnswers() {
				const formattedAnswers = {};
				Object.keys(this.answers).forEach((key, index) => {
					const answer = this.answers[key];
					const storeAnswer = this.answersCollection[answer.id] || {};
					formattedAnswers[key] = {
						...answer,
						counter: storeAnswer.counter || 0,
						percent: this.question.isMultiple ? Math.round(storeAnswer.percent) : this.roundPercentages[index]
					};
				});
				return formattedAnswers;
			},
			getCurrentUserVotes() {
				return this.app.getStore().getters['vote/getCurrentUserVotes'][this.question.id] || [];
			},
			canShowResults() {
				return this.isUserVoted || this.isCompleted || this.showAuthorResults;
			},
			answerVotes() {
				return Object.values(this.answers).map(answer => {
					const counter = this.answersCollection[answer.id]?.counter;
					return counter || 0;
				});
			},
			roundPercentages() {
				const totalVotes = this.answerVotes.reduce((sum, count) => sum + count, 0);
				if (totalVotes === 0) {
					return this.answerVotes.map(() => 0);
				}
				const calculatedPercents = this.answerVotes.map(vote => vote / totalVotes * 100);
				const roundedPercents = calculatedPercents.map(percent => Math.floor(percent));
				const remainder = 100 - roundedPercents.reduce((sum, p) => sum + p, 0);
				const fractionalParts = calculatedPercents.map((percent, index) => ({
					index,
					fraction: percent % 1
				})).sort((a, b) => b.fraction - a.fraction);
				for (let i = 0; i < remainder; i++) {
					roundedPercents[fractionalParts[i].index] += 1;
				}
				return roundedPercents;
			},
			isOwnAnswerSelected() {
				if (this.ownAnswerId <= 0) {
					return false;
				}
				if (this.question.isMultiple) {
					return this.selectedCheckboxes.includes(this.ownAnswerId);
				}
				return this.selectedRadioBtn === this.ownAnswerId;
			},
			hasPendingOwnAnswer() {
				return this.isOwnAnswerSelected && this.ownAnswerText !== '';
			},
			isOwnAnswerFieldShown() {
				return this.isOwnAnswerSelected && !this.isLoading && !this.isUserVoted && !this.isCompleted;
			},
			ownAnswerLength() {
				return [...this.ownAnswerText].length;
			},
			ownAnswerCounterReplacements() {
				return {
					'#COUNT#': this.ownAnswerLength,
					'#MAX#': OWN_ANSWER_MAX_LENGTH
				};
			},
			ownAnswerCounterText() {
				return main_core.Loc.getMessage('VOTE_OWN_ANSWER_COUNTER', this.ownAnswerCounterReplacements);
			},
			ownAnswerCounterDescription() {
				return main_core.Loc.getMessage('VOTE_OWN_ANSWER_COUNTER_ARIA', this.ownAnswerCounterReplacements);
			},
			ownAnswerDescriptionId() {
				return `vote-own-answer-description-${this.question.id}-${this.contextId}`;
			}
		},
		watch: {
			isLoading(newValue) {
				if (newValue && !this.hasPendingOwnAnswer && !this.keepsChoice) {
					this.selectedCheckboxes = this.getCurrentUserVotes || [];
					this.selectedRadioBtn = this.getCurrentUserVotes[0];
				}
			},
			isUserVoted(voted) {
				if (voted || this.keepsChoice) {
					return;
				}
				this.clearChoice();
			}
		},
		created() {
			this.app = vote_application.VoteApplication.init();
		},
		methods: {
			radioChanged() {
				this.emitAnswersSelectedWithValue([this.selectedRadioBtn]);
			},
			// The browser fires no change for a radio that is already checked: a press on it sends the kept choice again.
			radioClicked(answerId) {
				if (this.isKeptChoice(answerId)) {
					this.emitAnswersSelectedWithValue([answerId]);
				}
			},
			// Chromium does not activate a checked radio by Space, and the activation in other browsers would vote twice.
			onRadioSpace(event, answerId) {
				if (!this.isKeptChoice(answerId)) {
					return;
				}
				event.preventDefault();
				if (!event.repeat) {
					this.emitAnswersSelectedWithValue([answerId]);
				}
			},
			isKeptChoice(answerId) {
				return this.keepsChoice && this.selectedRadioBtn === answerId;
			},
			clearChoice() {
				if (this.hasPendingOwnAnswer) {
					return;
				}
				this.selectedCheckboxes = [];
				this.selectedRadioBtn = null;
			},
			checkboxChanged() {
				this.emitAnswersSelectedWithValue(this.selectedCheckboxes);
			},
			emitAnswersSelectedWithValue(answerIds) {
				const eventData = {
					questionId: this.question.id,
					answerIds
				};
				this.$emit('answersSelected', eventData);
			},
			hasCurrentUserVote(answerId) {
				if (this.isUserVoted || this.isCompleted) {
					return this.app.getStore().getters['vote/hasCurrentUserVote'](this.question.id, answerId);
				}

				// The hidden radio shows nothing itself: the kept choice of a single answer is shown like a checkbox one.
				if ((this.keepsChoice || this.showAuthorResults) && !this.question.isMultiple) {
					return this.selectedRadioBtn === answerId;
				}
				return this.selectedCheckboxes.includes(answerId);
			},
			getUniqueAnswerId(answerId) {
				return `vote-answer-${answerId}-${this.contextId}`;
			},
			showHintCounter(counter) {
				return {
					text: this.countText(counter),
					popupOptions: {
						position: 'bottom',
						targetContainer: document.body,
						offsetLeft: 25,
						offsetTop: 5,
						autoHide: false,
						angle: {
							position: 'top'
						}
					}
				};
			},
			answerAccessibleName(answer) {
				if (!this.showAuthorResults) {
					return null;
				}
				return main_core.Loc.getMessagePlural('VOTE_ANSWER_ARIA_WITH_RESULTS', answer.counter, {
					'#ANSWER#': answer.message,
					'#PERCENT#': answer.percent,
					'#COUNT#': answer.counter
				});
			},
			countText(counter) {
				return getMessageWithCount('VOTE_RESULT_COUNT', counter);
			},
			onOwnAnswerInput(event) {
				const input = event.target;
				const {
					text,
					caret
				} = applyOwnAnswerInput(this.ownAnswerText, input.value, input.selectionEnd ?? input.value.length);
				if (text !== input.value) {
					input.value = text;
					input.setSelectionRange(caret, caret);
				}
				this.$emit('update:ownAnswerText', text);
			},
			onOwnAnswerPaste(event) {
				event.preventDefault();
				const input = event.target;
				const pasted = event.clipboardData?.getData('text/plain') ?? '';
				const selectionStart = input.selectionStart ?? input.value.length;
				const selectionEnd = input.selectionEnd ?? selectionStart;
				const {
					text,
					caret
				} = insertOwnAnswerText(input.value, selectionStart, selectionEnd, pasted);
				if (text === input.value) {
					return;
				}
				input.value = text;
				input.setSelectionRange(caret, caret);
				this.$emit('update:ownAnswerText', text);
			},
			onOwnAnswerEnter(event) {
				if (event.isComposing) {
					return;
				}

				// The card is a form: without this the browser submits it on Enter in its only text field.
				event.preventDefault();
				this.$emit('submitOwnAnswer');
			},
			hasOwnAnswerFocus() {
				return this.$refs.ownAnswer?.contains(document.activeElement) === true;
			},
			hasAnswerFocus() {
				const activeElement = document.activeElement;
				return main_core.Dom.hasClass(activeElement, 'vote__answer-select') && this.$refs.answerList?.contains(activeElement) === true;
			}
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
	`
	};

	const ButtonType = Object.freeze({
		vote: 'vote',
		disable: 'disable',
		showResults: 'show'
	});

	// @vue/component
	const ButtonArea = {
		name: 'ButtonArea',
		components: {
			VoteQuestion
		},
		props: {
			/** @type {FormattedQuestionType} */
			question: {
				type: Object,
				required: true
			},
			isLoading: {
				type: Boolean,
				required: true
			},
			isUserVoted: {
				type: Boolean,
				default: false
			},
			isCompleted: {
				type: Boolean,
				default: false
			},
			isBtnActive: {
				type: Boolean,
				default: false
			},
			isOwnAnswerSelected: {
				type: Boolean,
				default: false
			}
		},
		emits: ['onClickVoteButton', 'showResults'],
		computed: {
			isMultipleQuestion() {
				if (this.isLoading) {
					return false;
				}
				return this.app.getStore().getters['vote/getQuestionCollection'][this.question.id].isMultiple;
			},
			buttonType() {
				if ((this.isUserVoted || this.isCompleted) && this.question.totalCounter > 0) {
					return ButtonType.showResults;
				}
				if ((this.isMultipleQuestion || this.isOwnAnswerSelected) && !this.isCompleted) {
					return ButtonType.vote;
				}
				return ButtonType.disable;
			},
			isBtnAvailableToVote() {
				return this.isBtnActive && this.buttonType === ButtonType.vote;
			},
			isVoteButtonInactive() {
				return this.buttonType === ButtonType.vote && !this.isBtnActive;
			},
			buttonClass() {
				return `--${this.buttonType}`;
			},
			summaryText() {
				if (this.question.totalCounter > 0) {
					return getMessageWithCount('VOTE_RESULT_COUNT', this.question.totalCounter);
				}
				return getMessage('VOTE_SUMMARY_COUNT_NO_VOTES');
			},
			buttonText() {
				if (this.isUserVoted || this.isCompleted || !this.isMultipleQuestion && !this.isOwnAnswerSelected) {
					return this.summaryText;
				}
				return getMessage('VOTE_BUTTON');
			}
		},
		created() {
			this.app = vote_application.VoteApplication.init();
		},
		methods: {
			handleButtonClick() {
				if (this.buttonType === ButtonType.vote) {
					this.$emit('onClickVoteButton');
				} else if (this.buttonType === ButtonType.showResults) {
					this.$emit('showResults');
				}
			},
			focus() {
				this.$refs.button?.focus({
					preventScroll: true
				});
			}
		},
		template: `
		<div class="vote-display-btn-wrapper">
			<button class="vote-display-btn"
					ref="button"
					@click="handleButtonClick"
					:class="[buttonClass, { '--active': isBtnAvailableToVote }]"
					:aria-disabled="isVoteButtonInactive ? 'true' : null"
					type="button"
			>
				{{ buttonText }}
			</button>
		</div>
	`
	};

	const MINUTE_MS = 60 * 1000;
	const HOUR_MS = 60 * MINUTE_MS;
	const DAY_MS = 24 * HOUR_MS;
	const formatDeadline = (deadline, now) => {
		const remaining = deadline.getTime() - now.getTime();
		if (remaining > DAY_MS || remaining <= 0) {
			const date = im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(deadline, {
				year: `${im_v2_lib_dateFormatter.DateCode.dayMonthFormat}, ${im_v2_lib_dateFormatter.DateCode.shortTimeFormat}`,
				olderThanYear: `${im_v2_lib_dateFormatter.DateCode.longDateFormat}, ${im_v2_lib_dateFormatter.DateCode.shortTimeFormat}`
			}, now);
			return main_core.Loc.getMessage('VOTE_HEADER_DEADLINE_DATE', {
				'#DATE#': date
			});
		}
		if (remaining >= HOUR_MS) {
			return getMessageWithCount('VOTE_HEADER_DEADLINE_HOURS', Math.floor(remaining / HOUR_MS));
		}
		return getMessageWithCount('VOTE_HEADER_DEADLINE_MINUTES', Math.max(1, Math.floor(remaining / MINUTE_MS)));
	};
	const getDeadlineHeaderLabel = text => ({
		key: 'deadline',
		text,
		ariaLabel: main_core.Loc.getMessage('VOTE_HEADER_DEADLINE_ARIA', {
			'#DEADLINE#': text
		})
	});
	const getHeaderLabels = ({
		isCompleted,
		deadline
	}, now) => {
		{
			return [{
				key: 'completed',
				text: main_core.Loc.getMessage('VOTE_HEADER_COMPLETED'),
				ariaLabel: main_core.Loc.getMessage('VOTE_HEADER_COMPLETED_ARIA')
			}];
		}
	};

	// @vue/component
	const VotePopup = {
		name: 'VotePopup',
		components: {
			Popup: ui_vue3_components_popup.Popup
		},
		emits: ['confirm', 'cancel'],
		computed: {
			getMessage: () => getMessage,
			popupOptions() {
				return {
					width: 374,
					className: 'vote-display__popup'
				};
			}
		},
		template: `
		<Popup
			:options="popupOptions" @close="$emit('cancel')"
			id="vote-display-popup"
		>
			<div class="vote-display__popup-content">
				<div class="vote-display__popup-title">
					{{ getMessage('VOTE_POPUP_TITLE') }}
				</div>
				<div class="vote-display__popup-text">
					{{ getMessage('VOTE_POPUP_TEXT') }}
				</div>
			</div>
			<div class="vote-display__popup-footer">
				<button class="vote-display__popup-btn --complete" @click="$emit('confirm')">
					{{ getMessage('VOTE_POPUP_BTN_COMPLETE') }}
				</button>
				<button class="vote-display__popup-btn --cancel" @click="$emit('cancel')">
					{{ getMessage('VOTE_POPUP_BTN_CANCEL') }}
				</button>
			</div>
		</Popup>
	`
	};

	// @vue/component
	const VoteHeader = {
		name: 'VoteHeader',
		props: {
			/** @type {HeaderLabel[]} */
			labels: {
				type: Array,
				required: true
			}
		},
		template: `
		<div class="vote__header">
			<span
				v-for="label in labels"
				:key="label.key"
				class="vote__header-label"
			>
				<span aria-hidden="true">{{ label.text }}</span>
				<span class="vote__header-label-aria">{{ label.ariaLabel }}</span>
			</span>
		</div>
	`
	};

	const ANONYMOUS_VOTE = 2;
	const ALLOW_REVOKING = 1;
	const OWN_ANSWER_FIELD_TYPE = 4;
	const VOTE_FINISHED_ERROR_CODE = 'VOTE_FINISHED';
	const VOTE_COUNTED_ERROR_CODE = '32';
	const NO_HEADER_LABELS = [];
	const LifecycleAction = Object.freeze({
		stop: 'stop',
		resume: 'resume'
	});
	const DEADLINE_INVALID_ERROR_CODE = 'DEADLINE_INVALID';
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const RESUME_DIALOG_EXTENSION = 'vote.component.resume-dialog';
	// @vue/component
	const VoteDisplay = {
		name: 'VoteDisplay',
		components: {
			VoteHeader,
			VoteQuestion,
			ButtonArea,
			Loader: vote_component_loader.Loader,
			VotePopup
		},
		props: {
			voteItem: {
				type: Object,
				required: true
			},
			entityId: {
				type: Number,
				required: true
			},
			entityType: {
				type: String,
				required: true
			},
			contextId: {
				type: String,
				required: true
			}
		},
		emits: ['vote', 'revokeVote', 'copyLink', 'completeVote', 'resumeVote'],
		data() {
			return {
				isShowPopup: false,
				questionAnswers: {},
				ownAnswerText: '',
				isChoiceKept: false,
				isVoteSending: false,
				needsVoteReconciliation: false,
				isVoteReconciling: false,
				isPollsLifecycleEnabled: main_core.Extension.getSettings('vote.component.vote').get('isPollsLifecycleEnabled', false) === true
			};
		},
		computed: {
			getMessage: () => getMessage,
			firstQuestion() {
				const firstKey = Object.keys(this.voteItem.data?.questions)[0];
				return this.voteItem.data?.questions[firstKey];
			},
			questionCollection() {
				return this.app.getStore().getters['vote/getQuestionCollection'];
			},
			voteCollection() {
				return this.app.getStore().getters['vote/getVoteCollection'];
			},
			currentVote() {
				return this.voteCollection[this.voteItem.id];
			},
			formattedQuestion() {
				const storeQuestion = this.questionCollection[this.firstQuestion.id] || {};
				return {
					...this.firstQuestion,
					totalCounter: storeQuestion.totalCounter,
					isMultiple: storeQuestion.isMultiple
				};
			},
			isUserVoted() {
				if (this.isLoading) {
					return false;
				}
				return this.currentVote.isVoted;
			},
			canEdit() {
				if (this.isLoading) {
					return false;
				}
				return this.currentVote.canEdit;
			},
			isAnonymous() {
				return this.voteItem.data?.anonymity === ANONYMOUS_VOTE;
			},
			isCompleted() {
				if (this.isLoading) {
					return false;
				}
				return this.currentVote.isCompleted;
			},
			showAuthorResults() {
				return this.isPollsLifecycleEnabled && this.currentVote?.isAuthor === true && !this.currentVote.isVoted && !this.currentVote.isCompleted;
			},
			canSelect() {
				return !this.isLoading && !this.isVoteSending && !this.isVoteReconciling && this.currentVote?.canVote === true && !this.currentVote.isVoted && !this.currentVote.isCompleted;
			},
			areAnswersDisabled() {
				if (this.showAuthorResults) {
					return !this.canSelect;
				}
				return this.isPollsLifecycleEnabled && this.isCompleted;
			},
			hasSelectedAnswers() {
				return main_core.Type.isArrayFilled(this.questionAnswers[this.firstQuestion.id]);
			},
			ownAnswerId() {
				if (this.currentVote?.allowOwnAnswer !== true) {
					return 0;
				}
				const ownAnswer = Object.values(this.firstQuestion?.answers ?? {}).find(answer => {
					return Number(answer.fieldType) === OWN_ANSWER_FIELD_TYPE;
				});
				return ownAnswer ? Number(ownAnswer.id) : 0;
			},
			isOwnAnswerSelected() {
				if (this.ownAnswerId <= 0) {
					return false;
				}
				return (this.questionAnswers[this.firstQuestion.id] ?? []).includes(this.ownAnswerId);
			},
			canSubmitVote() {
				if (!this.hasSelectedAnswers || this.showAuthorResults && !this.canSelect) {
					return false;
				}
				return !this.isOwnAnswerSelected || normalizeOwnAnswerText(this.ownAnswerText) !== '';
			},
			voteTypeText() {
				return this.isAnonymous ? getMessage('VOTE_ANONYMOUS') : getMessage('VOTE_PUBLIC');
			},
			isLoading() {
				return this.currentVote?.isLoading ?? true;
			},
			showRevokeNotice() {
				if (!this.isLoading && this.currentVote.isCompleted) {
					return false;
				}
				return this.voteItem.data?.options !== ALLOW_REVOKING;
			},
			// Only the first load hides the header: while a vote is being sent, the labels and the timer stay.
			headerLabels() {
				if (!this.isPollsLifecycleEnabled) {
					return NO_HEADER_LABELS;
				}
				if (this.currentVote?.isCompleted) {
					return this.completedHeaderLabels;
				}
				if (this.deadlineText === '') {
					return NO_HEADER_LABELS;
				}
				return [getDeadlineHeaderLabel(this.deadlineText)];
			},
			// The current time is read only for an active deadline, so other cards do not rerender on each tick.
			// A string is compared by value, so the labels and the card are not rebuilt while the text is unchanged.
			deadlineText() {
				if (!this.hasActiveDeadline) {
					return '';
				}
				return formatDeadline(new Date(this.currentVote.deadline), new Date(this.app.getStore().getters['vote/getNow']));
			},
			hasActiveDeadline() {
				return this.isPollsLifecycleEnabled && Boolean(this.currentVote) && !this.currentVote.isCompleted && main_core.Type.isStringFilled(this.currentVote.deadline);
			},
			// The mode comes from the last accepted snapshot: the setting of the page is only its initial value.
			canUseLifecycleOperations() {
				return this.currentVote?.lifecycleEnabled === true && main_core.Type.isNumber(this.currentVote.cycleVersion);
			},
			lifecycleRevisionKey() {
				const vote = this.currentVote;
				return vote ? `${vote.cycleVersion}:${vote.lifecycleEnabled}:${vote.isCompleted}` : '';
			}
		},
		created() {
			this.app = vote_application.VoteApplication.init();
			this.voteService = vote_provider_service.ImVoteService.init();
			this.isDeadlineTimerStarted = false;
			this.isCompletionSending = false;
			this.retryNoticeId = null;
			this.voteRetryNoticeId = null;
			this.authorRightsNoticeId = null;
			this.isCardUnmounted = false;
			this.authorResultViewIds = new Set();
			this.authorResultObserver = null;
			this.completedHeaderLabels = getHeaderLabels({
				isCompleted: true,
				deadline: null
			});
			im_v2_lib_menu.MessageMenuManager.getInstance().registerMenuByMessageType(im_v2_const.MessageComponent.voteMessage, VoteMessageMenu);
			this.subscribeOnEvents();
			this.resumeDialog = null;
			this.resumeDialogCycleVersion = null;
			this.resumeExtension = null;
			this.isResumeDialogLoading = false;
			this.lifecycleRetry = null;
			this.$watch('lifecycleRevisionKey', this.onLifecycleRevisionChanged);
			// The watch option would run its immediate handler before created(), while the store is not set yet.
			this.$watch('hasActiveDeadline', this.toggleDeadlineTimer, {
				immediate: true
			});
			this.$watch('areAnswersDisabled', this.moveFocusFromDisabledAnswers);
			this.$watch(() => this.currentVote?.isVoted === true, this.onUserVoteShown);
			this.$watch(() => this.currentVote?.isCompleted === true, this.onCompletionShown);
			this.$watch(() => this.showAuthorResults && !this.isLoading ? this.currentVote?.id : null, this.observeAuthorResults);
		},
		mounted() {
			this.app.registerMountedVote(this.entityId, this.voteItem.id);
			void this.observeAuthorResults();
			if (!this.currentVote || this.currentVote?.isLoading !== false) {
				main_core_events.EventEmitter.emit('vote-message-batch', {
					messageId: this.entityId
				});
			}
		},
		beforeUnmount() {
			this.isCardUnmounted = true;
			this.app.unregisterMountedVote(this.entityId, this.voteItem.id);
			this.disconnectAuthorResultObserver();
			this.unsubscribeFromEvents();
			main_core.Event.unbind(window, 'online', this.reloadAuthorRights);
			this.toggleDeadlineTimer(false);
			this.closeRetryNotice();
			this.destroyResumeDialog();
		},
		methods: {
			disconnectAuthorResultObserver() {
				this.authorResultObserver?.disconnect();
				this.authorResultObserver = null;
			},
			async observeAuthorResults() {
				await this.$nextTick();
				this.disconnectAuthorResultObserver();
				const voteId = this.currentVote?.id;
				if (!this.showAuthorResults || this.isLoading || this.isCardUnmounted || !voteId || this.authorResultViewIds.has(voteId) || !main_core.Type.isFunction(window.IntersectionObserver)) {
					return;
				}

				// The percent nodes are recreated on each counter update: the list that holds them stays observed.
				const answerList = this.$refs.card?.querySelector('.vote__answers');
				if (!answerList) {
					return;
				}
				const observer = new IntersectionObserver(entries => {
					if (this.authorResultObserver !== observer || !this.showAuthorResults || this.isLoading || this.isCardUnmounted || this.currentVote?.id !== voteId || this.authorResultViewIds.has(voteId)) {
						return;
					}
					if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio > 0)) {
						this.authorResultViewIds.add(voteId);
						this.disconnectAuthorResultObserver();
						void this.voteService.recordAuthorResultView(this.entityId).catch(() => {});
					}
				});
				this.authorResultObserver = observer;
				observer.observe(answerList);
			},
			subscribeOnEvents() {
				main_core_events.EventEmitter.subscribe('vote:message-menu:complete-vote', this.isShowCompletePopup);
				main_core_events.EventEmitter.subscribe('vote:message-menu:revoke-vote', this.recallVote);
				main_core_events.EventEmitter.subscribe('vote:message-menu:results-vote', this.showResults);
				main_core_events.EventEmitter.subscribe('vote:message-menu:resume-vote', this.openResumeDialog);
			},
			unsubscribeFromEvents() {
				main_core_events.EventEmitter.unsubscribe('vote:message-menu:complete-vote', this.isShowCompletePopup);
				main_core_events.EventEmitter.unsubscribe('vote:message-menu:revoke-vote', this.recallVote);
				main_core_events.EventEmitter.unsubscribe('vote:message-menu:results-vote', this.showResults);
				main_core_events.EventEmitter.unsubscribe('vote:message-menu:resume-vote', this.openResumeDialog);
			},
			toggleDeadlineTimer(isActive) {
				if (isActive === this.isDeadlineTimerStarted) {
					return;
				}
				if (isActive) {
					this.app.startDeadlineTimer();
				} else {
					this.app.stopDeadlineTimer();
				}
				this.isDeadlineTimerStarted = isActive;
			},
			async answersSelected(event) {
				this.questionAnswers[event.questionId] = event.answerIds;
				const currentQuestion = this.questionCollection[event.questionId];
				if (currentQuestion.isMultiple || this.isUserVoted || this.areAnswersDisabled || this.isOwnAnswerSelected) {
					return;
				}
				void this.submitVote();
			},
			async submitVote() {
				if (this.isVoteSending || this.isVoteReconciling) {
					return;
				}
				if (this.needsVoteReconciliation) {
					if (!(await this.reconcileAuthorVote())) {
						this.showVoteRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT'), this.retryVote);
						return;
					}
					if (this.currentVote.isVoted || this.currentVote.isCompleted) {
						this.endKeptChoice();
						return;
					}
				}
				const isAuthorVote = this.showAuthorResults;
				const isOwnAnswer = this.isOwnAnswerSelected;
				const message = isOwnAnswer ? {
					[this.firstQuestion.id]: {
						[this.ownAnswerId]: normalizeOwnAnswerText(this.ownAnswerText)
					}
				} : {};
				// The vote unmounts the answers, the field and the button while loading: focus would fall to the body.
				const shouldRestoreFocus = this.$refs.question?.hasOwnAnswerFocus() === true;
				const isFocusInCard = this.$refs.card?.contains(document.activeElement) === true;
				let isFinishedRefusal = false;
				this.closeRetryNotice();
				this.isChoiceKept = this.isPollsLifecycleEnabled;
				this.isVoteSending = true;
				try {
					this.app.getStore().dispatch('vote/setUserVoted', {
						voteId: this.currentVote.id
					});
					await this.voteService.sendVote(this.questionAnswers, this.voteItem.id, this.entityId, message);
					this.$emit('vote', {
						isOwnAnswer
					});
					this.isChoiceKept = false;
					this.questionAnswers = {};
					this.ownAnswerText = '';
				} catch (e) {
					console.error('Vote: submit vote error', e);
					isFinishedRefusal = await this.handleVoteFailure(e, isAuthorVote, isOwnAnswer);
				} finally {
					this.isVoteSending = false;
					if (shouldRestoreFocus || isFinishedRefusal && isFocusInCard) {
						void this.restoreFocusAfterVote();
					}
				}
			},
			async handleVoteFailure(e, isAuthorVote, isOwnAnswer) {
				this.app.getStore().dispatch('vote/resetUserVoted', {
					voteId: this.currentVote.id
				});
				const [firstError] = main_core.Type.isArray(e?.errors) ? e.errors : [];
				if (this.isPollsLifecycleEnabled && firstError?.code === VOTE_FINISHED_ERROR_CODE) {
					this.app.getStore().dispatch('vote/setVoteCompleted', {
						voteId: this.currentVote.id
					});
					const content = main_core.Type.isStringFilled(firstError.message) ? main_core.Text.encode(firstError.message) : getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT');
					BX.UI.Notification.Center.notify({
						content,
						autoHideDelay: 4000
					});
					return true;
				}
				if (isAuthorVote && (!firstError || firstError.code === 'NETWORK_ERROR')) {
					this.needsVoteReconciliation = true;
					const reconciled = await this.reconcileAuthorVote();
					if (reconciled && (this.currentVote.isVoted || this.currentVote.isCompleted)) {
						this.endKeptChoice();
						if (this.currentVote.isVoted) {
							this.$emit('vote', {
								isOwnAnswer
							});
						}
						return false;
					}
				}
				this.notifyVoteError(e, isOwnAnswer);
				return false;
			},
			async reconcileAuthorVote() {
				this.isVoteReconciling = true;
				try {
					const loaded = await this.voteService.reloadVote(this.entityId, this.voteItem.id);
					this.needsVoteReconciliation = !loaded;
					return loaded;
				} finally {
					this.isVoteReconciling = false;
				}
			},
			// The focus goes to the button: the answers of a completed card are disabled.
			async restoreFocusAfterVote() {
				await this.$nextTick();
				const activeElement = document.activeElement;
				// Browsers differ in focus fixup: the focus may stay on the answer that has just been disabled.
				const isOnDisabledAnswer = activeElement?.disabled === true && this.$refs.question?.hasAnswerFocus() === true;
				if (activeElement && activeElement !== document.body && activeElement.isConnected && !isOnDisabledAnswer) {
					return;
				}
				this.$refs.buttonArea?.focus();
			},
			// Checked before the answers get disabled in the DOM: a pre-flush watcher runs before the render.
			moveFocusFromDisabledAnswers(areDisabled) {
				if (areDisabled && this.$refs.question?.hasAnswerFocus() === true) {
					void this.restoreFocusAfterVote();
				}
			},
			notifyOwnAnswerVoteError(error) {
				const errors = main_core.Type.isArray(error?.errors) ? error.errors : [];
				const [firstError] = errors;
				const content = main_core.Type.isStringFilled(firstError?.message) && firstError.code !== 'NETWORK_ERROR' ? main_core.Text.encode(firstError.message) : getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT');
				this.showVoteRetryNotice(content, this.isPollsLifecycleEnabled ? this.retryVote : this.submitOwnAnswer);
			},
			notifyVoteError(error, isOwnAnswer) {
				const [firstError] = main_core.Type.isArray(error?.errors) ? error.errors : [];
				if (this.isPollsLifecycleEnabled && String(firstError?.code) === VOTE_COUNTED_ERROR_CODE) {
					this.handleCountedVote(firstError);
					return;
				}
				if (isOwnAnswer) {
					this.notifyOwnAnswerVoteError(error);
					return;
				}
				if (this.isPollsLifecycleEnabled) {
					this.showVoteRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT'), this.retryVote);
					return;
				}
				BX.UI.Notification.Center.notify({
					content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT'),
					autoHideDelay: 4000
				});
			},
			// The vote has been counted earlier: the card shows the state of the server instead of a retry.
			handleCountedVote(error) {
				this.endKeptChoice();
				const message = main_core.Type.isString(error.message) ? error.message.trim() : '';
				const content = message === '' ? getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT') : main_core.Text.encode(message);
				BX.UI.Notification.Center.notify({
					content,
					autoHideDelay: 4000
				});
				this.app.emit('loadVotes', {
					entityIds: [this.entityId],
					voteIds: [this.voteItem.id]
				});
			},
			// With the flag on the card keeps a single notice with a retry: a new attempt closes the previous one.
			showRetryNotice(content, retry) {
				// An answer that comes after the card is gone has nobody to retry it or to close the notice.
				if (this.isPollsLifecycleEnabled && this.isCardUnmounted) {
					return;
				}
				const notice = {
					content,
					autoHide: false,
					actions: [{
						title: getMessage('VOTE_NOTICE_ACTION_RETRY'),
						events: {
							click: (event, balloon) => {
								balloon.close();
								if (this.retryNoticeId === notice.id) {
									this.retryNoticeId = null;
								}
								retry();
							}
						}
					}]
				};
				if (this.isPollsLifecycleEnabled) {
					this.closeRetryNotice();
					notice.id = `vote-retry-${this.entityId}-${main_core.Text.getRandom()}`;
					this.retryNoticeId = notice.id;
				}
				BX.UI.Notification.Center.notify(notice);
			},
			showVoteRetryNotice(content, retry) {
				this.showRetryNotice(content, retry);
				this.voteRetryNoticeId = this.retryNoticeId;
			},
			closeRetryNotice() {
				if (this.retryNoticeId === null) {
					return;
				}
				BX.UI.Notification.Center.getBalloonById(this.retryNoticeId)?.close();
				this.retryNoticeId = null;
			},
			retryVote() {
				if (this.currentVote?.isVoted || this.currentVote?.isCompleted || !this.canSubmitVote) {
					return;
				}
				void this.submitVote();
			},
			// The choice of a vote not accepted ends with a vote of the user or the completion confirmed by the server.
			onUserVoteShown(isVoted, wasVoted) {
				if (isVoted && !this.isVoteSending) {
					this.endKeptChoice();
				}
				if (!isVoted && wasVoted) {
					void this.reloadAuthorRights();
				}
			},
			// A vote revoked on another device comes by pull without the rights: the server tells whether the author can
			// vote again. The own vote and revoke are loading at this moment and get the rights from their answers.
			async reloadAuthorRights() {
				if (!this.showAuthorResults || this.currentVote.canVote === true || this.isLoading || this.isVoteSending || this.isVoteReconciling) {
					return;
				}
				if (await this.reconcileAuthorVote()) {
					this.stopAuthorRightsRetry();
					return;
				}
				if (this.isCardUnmounted) {
					return;
				}

				// The answers stay disabled without the rights: the notice and the restored network read them again.
				this.showRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_RELOAD'), this.reloadAuthorRights);
				this.authorRightsNoticeId = this.retryNoticeId;
				main_core.Event.bind(window, 'online', this.reloadAuthorRights);
			},
			stopAuthorRightsRetry() {
				main_core.Event.unbind(window, 'online', this.reloadAuthorRights);
				if (this.authorRightsNoticeId !== null && this.authorRightsNoticeId === this.retryNoticeId) {
					this.closeRetryNotice();
				}
				this.authorRightsNoticeId = null;
			},
			// A completed poll offers no retry of a vote: its notice and the attempt before the completion are dropped.
			onCompletionShown(isCompleted) {
				if (!isCompleted) {
					return;
				}
				this.stopAuthorRightsRetry();
				if (this.voteRetryNoticeId !== null && this.voteRetryNoticeId === this.retryNoticeId) {
					this.closeRetryNotice();
				}
				this.voteRetryNoticeId = null;
				this.needsVoteReconciliation = false;
				if (!this.isCompletionSending) {
					this.endKeptChoice();
				}
			},
			endKeptChoice() {
				if (!this.isChoiceKept) {
					return;
				}
				this.isChoiceKept = false;
				// A typed own answer is kept as before: the field shows it again once the card is active.
				if (this.isOwnAnswerSelected && this.ownAnswerText !== '') {
					return;
				}
				this.questionAnswers = {};
				this.$refs.question?.clearChoice();
			},
			onClickVoteButton() {
				if (this.canSubmitVote) {
					this.submitVote();
				}
			},
			submitOwnAnswer() {
				if (this.canSubmitVote) {
					void this.submitVote();
				}
			},
			async showResults(event) {
				if (event && event.data?.entityId !== this.entityId) {
					return;
				}
				BX.SidePanel.Instance.open(this.currentVote.resultUrl, {
					cacheable: false,
					width: 480,
					copyLinkLabel: true,
					events: {
						onOpen: ({
							slider
						}) => {
							const copyLink = slider.getCopyLinkLabel();
							copyLink.setOnclick(() => {
								this.$emit('copyLink');
							});
						}
					}
				});
			},
			async completeVote() {
				this.closeRetryNotice();
				// The card is completed before the answer: only the answer of the server ends the kept choice.
				this.isCompletionSending = true;
				try {
					this.app.getStore().dispatch('vote/setVoteCompleted', {
						voteId: this.currentVote.id
					});
					const result = await this.voteService.completeVote(this.entityId);
					if (result === true) {
						this.$emit('completeVote');
						this.endKeptChoice();
					}
				} catch (e) {
					console.error('Vote: complete vote error', e);
					this.app.getStore().dispatch('vote/resetVoteCompleted', {
						voteId: this.currentVote.id
					});
					if (this.isPollsLifecycleEnabled) {
						this.showRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE'), this.retryCompleteVote);
						return;
					}
					BX.UI.Notification.Center.notify({
						content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE'),
						autoHideDelay: 4000
					});
				} finally {
					this.isCompletionSending = false;
				}
			},
			retryCompleteVote() {
				if (!this.currentVote?.isCompleted) {
					void this.completeVote();
				}
			},
			isShowCompletePopup(event) {
				if (event.data?.entityId !== this.entityId) {
					return;
				}

				// In the new mode the completion is reversible: it is sent at once, the card waits for the server.
				if (this.canUseLifecycleOperations) {
					void this.stopVote();
					return;
				}
				this.isShowPopup = true;
			},
			onCompletePopupConfirm() {
				this.isShowPopup = false;
				this.completeVote();
			},
			onCompletePopupCancel() {
				this.isShowPopup = false;
			},
			async stopVote() {
				if (this.isCompletionSending) {
					return;
				}
				this.closeRetryNotice();
				this.isCompletionSending = true;
				try {
					const blocking = await this.reconcileOtherOperation(LifecycleAction.stop);
					if (blocking) {
						this.notifyLifecycleFailure(LifecycleAction.stop, blocking);
						return;
					}
					const result = await this.voteService.stopVote(this.entityId, this.currentVote.id);
					this.onOperationConfirmed(LifecycleAction.stop, result);
				} catch (error) {
					console.error('Vote: stop vote error', error);
					this.notifyLifecycleFailure(LifecycleAction.stop, error);
				} finally {
					this.isCompletionSending = false;
				}
			},
			async openResumeDialog(event) {
				if (!this.canOpenResumeDialog(event) || this.isResumeDialogLoading) {
					return;
				}
				this.isResumeDialogLoading = true;
				let extension = null;
				try {
					// The form is a rare action of the author: it is loaded on demand, not with the card of every chat.
					extension = await main_core.Runtime.loadExtension(RESUME_DIALOG_EXTENSION);
				} catch (error) {
					console.error('Vote: resume dialog load error', error);
					BX.UI.Notification.Center.notify({
						content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_RESUME'),
						autoHideDelay: 4000
					});
					return;
				} finally {
					this.isResumeDialogLoading = false;
				}

				// The card may have changed or gone while the form was loading.
				if (this.isCardUnmounted || !this.canOpenResumeDialog(event)) {
					return;
				}
				this.resumeExtension = extension;
				this.showResumeDialog();
			},
			canOpenResumeDialog(event) {
				return event.data?.entityId === this.entityId && this.canUseLifecycleOperations && this.isCompleted && !this.resumeDialog?.isShown();
			},
			showResumeDialog() {
				const {
					ResumeDialog: Dialog,
					ResumeFailureReason
				} = this.resumeExtension;
				this.destroyResumeDialog();
				// The provider keeps the sent operation: the form shows it again and lets only the same request be sent.
				const pending = this.getActivePending();
				const resumePending = pending?.action === LifecycleAction.resume ? pending : null;
				let failureReason = null;
				if (resumePending) {
					failureReason = resumePending.isOutcomeUnknown ? ResumeFailureReason.unknownOutcome : ResumeFailureReason.refused;
				}
				const dialog = new Dialog({
					choice: resumePending ? this.getPendingChoice(resumePending) : null,
					isChoiceLocked: resumePending !== null,
					failureReason,
					onSubmit: choice => this.submitResume(choice, dialog),
					onClose: () => {
						if (this.resumeDialog === dialog) {
							this.resumeDialog = null;
						}
					}
				});
				this.resumeDialog = dialog;
				this.resumeDialogCycleVersion = this.currentVote.cycleVersion;
				dialog.show();
			},
			destroyResumeDialog() {
				const dialog = this.resumeDialog;
				this.resumeDialog = null;
				dialog?.destroy();
			},
			async submitResume(choice, dialog) {
				this.closeRetryNotice();
				try {
					const blocking = await this.reconcileOtherOperation(LifecycleAction.resume);
					if (blocking) {
						return this.getResumeFailure(blocking, dialog);
					}
					const result = await this.voteService.resumeVote(this.entityId, this.currentVote.id, choice);
					this.onOperationConfirmed(LifecycleAction.resume, result, choice.type);
					return {
						status: this.resumeExtension.ResumeSubmitStatus.done
					};
				} catch (error) {
					console.error('Vote: resume vote error', error);
					return this.getResumeFailure(error, dialog);
				}
			},
			getResumeFailure(error, dialog) {
				const {
					ResumeFailureReason,
					ResumeSubmitStatus
				} = this.resumeExtension;
				const [firstError] = main_core.Type.isArray(error?.errors) ? error.errors : [];
				if (firstError?.code === DEADLINE_INVALID_ERROR_CODE) {
					return {
						status: ResumeSubmitStatus.deadlineInvalid
					};
				}
				const operation = this.getKeptOperation(error);
				// The form is closed or waits for another operation: the card offers to send that request again.
				if (!dialog.isShown() || operation && operation.action !== LifecycleAction.resume) {
					this.notifyLifecycleFailure(LifecycleAction.resume, error);
				}
				const isChoiceLocked = operation?.action === LifecycleAction.resume;
				return {
					status: ResumeSubmitStatus.failed,
					reason: error?.isOutcomeUnknown === true && isChoiceLocked ? ResumeFailureReason.unknownOutcome : ResumeFailureReason.refused,
					message: isChoiceLocked || !operation ? this.getServerErrorMessage(firstError) : '',
					isChoiceLocked,
					choice: isChoiceLocked ? this.getPendingChoice(operation) : null
				};
			},
			// An operation of the other action waits for its outcome: it is checked first, never turned into a new one.
			async reconcileOtherOperation(action) {
				const pending = this.getActivePending();
				if (!pending || pending.action === action) {
					return null;
				}
				try {
					const result = await this.voteService.retryOperation(this.entityId);
					this.onOperationConfirmed(pending.action, result, pending.deadlineType);
					return null;
				} catch (error) {
					return this.getKeptOperation(error) ? error : null;
				}
			},
			async retryLifecycleOperation(operationId, isOutdatedAllowed = false) {
				const pending = isOutdatedAllowed ? this.voteService.getPendingOperation(this.entityId) : this.getActivePending();
				if (pending?.operationId !== operationId || this.isCompletionSending) {
					return;
				}
				this.isCompletionSending = true;
				try {
					const result = await this.voteService.retryOperation(this.entityId);
					this.onOperationConfirmed(pending.action, result, pending.deadlineType);
				} catch (error) {
					console.error('Vote: retry of the poll operation error', error);
					this.notifyLifecycleFailure(pending.action, error, isOutdatedAllowed);
				} finally {
					this.isCompletionSending = false;
				}
			},
			// Only the first confirmation of the operation in this session is reported: a replay of it is not new.
			onOperationConfirmed(action, result, deadlineType = null) {
				if (action === LifecycleAction.resume) {
					if (result?.isFirstConfirmation === true) {
						this.$emit('resumeVote', {
							deadlineType
						});
						ui_a11y.LiveAnnouncer.announce(getMessage('VOTE_RESUMED_ARIA'), 'polite');
					}
					return;
				}
				if (result?.isFirstConfirmation === true) {
					if (result.isStoppedByDeadline !== true) {
						this.$emit('completeVote');
					}
					ui_a11y.LiveAnnouncer.announce(getMessage('VOTE_STOPPED_ARIA'), 'polite');
				}
				this.endKeptChoice();
			},
			notifyLifecycleFailure(action, error, isOutdatedAllowed = false) {
				const [firstError] = main_core.Type.isArray(error?.errors) ? error.errors : [];
				const operation = this.getKeptOperation(error, isOutdatedAllowed);
				if (!operation) {
					const serverMessage = this.getServerErrorMessage(firstError);
					const content = serverMessage === '' ? this.getLifecycleErrorText(action, false) : main_core.Text.encode(serverMessage);
					BX.UI.Notification.Center.notify({
						content,
						autoHideDelay: 4000
					});
					return;
				}
				const serverMessage = error?.isOutcomeUnknown === true ? '' : this.getServerErrorMessage(firstError);
				const content = serverMessage === '' ? this.getLifecycleErrorText(operation.action, error?.isOutcomeUnknown === true) : main_core.Text.encode(serverMessage);
				this.showRetryNotice(content, () => {
					void this.retryLifecycleOperation(operation.operationId, isOutdatedAllowed);
				});
				this.lifecycleRetry = {
					noticeId: this.retryNoticeId,
					operationId: operation.operationId,
					isOutdated: isOutdatedAllowed
				};
			},
			getLifecycleErrorText(action, isOutcomeUnknown) {
				if (action === LifecycleAction.resume) {
					return isOutcomeUnknown ? getMessage('VOTE_NOTICE_ERROR_MESSAGE_RESUME_UNKNOWN') : getMessage('VOTE_NOTICE_ERROR_MESSAGE_RESUME');
				}
				return isOutcomeUnknown ? getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE_UNKNOWN') : getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE');
			},
			getServerErrorMessage(error) {
				if (!error || error.code === NETWORK_ERROR_CODE || !main_core.Type.isStringFilled(error.message)) {
					return '';
				}
				return error.message.trim();
			},
			getActivePending() {
				const pending = this.voteService.getPendingOperation(this.entityId);
				return pending && !pending.isSuperseded ? pending : null;
			},
			// Only an operation of the current cycle and mode may be sent again: an outdated one is left to the journal,
			// unless its check has not got the outcome either.
			getKeptOperation(error, isOutdatedAllowed = false) {
				const operation = error?.operation;
				return operation && (isOutdatedAllowed || !operation.isSuperseded) ? operation : null;
			},
			getPendingChoice(operation) {
				return {
					type: operation.deadlineType,
					customDate: operation.customDate ?? null
				};
			},
			// A new cycle or mode outdates the retry offered for the previous one and the form opened before it.
			onLifecycleRevisionChanged() {
				const retry = this.lifecycleRetry;
				if (retry && this.retryNoticeId === retry.noticeId) {
					const pending = this.getActivePending();
					if (retry.isOutdated || pending?.operationId !== retry.operationId) {
						this.closeRetryNotice();
						this.lifecycleRetry = null;
					}
				}
				const isDialogOutdated = !this.canUseLifecycleOperations || !this.currentVote?.isCompleted || this.currentVote.cycleVersion !== this.resumeDialogCycleVersion;
				if (this.resumeDialog && isDialogOutdated) {
					this.resumeDialog.close();
					this.destroyResumeDialog();
				}
				void this.reconcileOutdatedOperation();
			},
			// The lost answer may hide the own operation behind the new cycle: it is checked by the same request,
			// without asking the author. Only an unknown outcome of the check offers to send it again.
			async reconcileOutdatedOperation() {
				const pending = this.voteService.getPendingOperation(this.entityId);
				const reconciling = pending ? this.voteService.reconcileOperation(this.entityId) : null;
				if (!reconciling) {
					return;
				}
				try {
					const result = await reconciling;
					this.onOperationConfirmed(pending.action, result, pending.deadlineType);
				} catch (error) {
					const isSameOperation = this.voteService.getPendingOperation(this.entityId)?.operationId === pending.operationId;
					if (error?.isOutcomeUnknown === true && isSameOperation) {
						this.notifyLifecycleFailure(pending.action, error, true);
					}
				}
			},
			async recallVote(event) {
				if (event.data?.entityId !== this.entityId) {
					return;
				}
				await this.revokeUserVote();
			},
			async revokeUserVote() {
				this.closeRetryNotice();
				const previousSelectedAnswers = this.app.getStore().getters['vote/getCurrentUserVotes'][this.firstQuestion.id];
				try {
					this.app.getStore().dispatch('vote/clearVotes', {
						questionId: this.firstQuestion.id,
						voteId: this.currentVote.id
					});
					this.app.getStore().dispatch('vote/resetUserVoted', {
						voteId: this.currentVote.id
					});
					await this.voteService.revokeVote(this.entityId, this.currentVote.id);
					this.$emit('revokeVote');
				} catch (e) {
					console.error('Vote: recall vote error', e);
					this.app.getStore().dispatch('vote/updateCurrentUserVotes', {
						questionId: this.firstQuestion.id,
						answerIds: previousSelectedAnswers
					});
					this.app.getStore().dispatch('vote/setUserVoted', {
						voteId: this.currentVote.id
					});
					if (this.isPollsLifecycleEnabled) {
						this.showRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_REVOKE'), this.retryRevokeVote);
						return;
					}
					BX.UI.Notification.Center.notify({
						content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_REVOKE'),
						autoHideDelay: 4000
					});
				}
			},
			retryRevokeVote() {
				if (this.currentVote?.isVoted && !this.currentVote.isCompleted) {
					void this.revokeUserVote();
				}
			}
		},
		template: `
		<form ref="card" class="vote-display">
			<div class="vote-display-inner">
				<VoteHeader v-if="headerLabels.length > 0" :labels="headerLabels" />
				<VoteQuestion
					ref="question"
					:key="formattedQuestion.id"
					:contextId="contextId"
					:isLoading="isLoading"
					:question="formattedQuestion"
					:isUserVoted="isUserVoted"
					:showAuthorResults="showAuthorResults"
					:isCompleted="isCompleted"
					:areAnswersDisabled="areAnswersDisabled"
					:answers="formattedQuestion.answers"
					:ownAnswerId="ownAnswerId"
					v-model:ownAnswerText="ownAnswerText"
					:keepsChoice="isChoiceKept"
					@answersSelected="answersSelected"
					@submitOwnAnswer="submitOwnAnswer"
				/>
				<div class="vote-display-bottom-container">
					<div v-if="isLoading" class="vote-display__loader">
						<Loader />
					</div>
					<ButtonArea v-else
						ref="buttonArea"
						:question="formattedQuestion"
						:isLoading="isLoading"
						:isUserVoted="isUserVoted"
						:isCompleted="isCompleted"
						:isBtnActive="canSubmitVote"
						:isOwnAnswerSelected="isOwnAnswerSelected"
						@onClickVoteButton="onClickVoteButton"
						@showResults="showResults"
					/>
					<div class="vote__notice">
						<span class="vote__notice-text">{{ voteTypeText }}</span>
						<span v-if="showRevokeNotice" class="vote__notice-text">{{ getMessage('VOTE_NOTICE_REVOKE_IS_NOT_AVAILABLE') }}</span>
						<span
							v-if="isCompleted && !isPollsLifecycleEnabled"
							class="vote__notice-text"
						>{{ getMessage('VOTE_NOTICE_COMPLETED') }}</span>
					</div>
				</div>
			</div>
		</form>
		<VotePopup
			v-if="isShowPopup"
			@confirm="onCompletePopupConfirm"
			@cancel="onCompletePopupCancel"
		/>
	`
	};

	exports.VoteDisplay = VoteDisplay;

})(this.BX.Vote.Component = this.BX.Vote.Component || {}, BX, BX.Event, BX.UI.Accessibility, BX, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Vote, BX.Vote.Component, BX.Vote.Service, BX.UI.IconSet, BX.Vote, BX.Vue3.Directives, BX.Messenger.v2.Lib, BX.Main, BX.UI.Vue3.Components);
//# sourceMappingURL=vote.bundle.js.map
