/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
(function (exports, main_core, main_core_events, ui_notification, ui_vue3, ui_switcher, vote_component_deadlineSetting, ui_forms, vote_analytics) {
	'use strict';

	const borderWidth = 2;
	const Resize = {
		mounted(el) {
			main_core.Event.bind(el, 'input', () => {
				main_core.Dom.style(el, 'height', 0);
				main_core.Dom.style(el, 'height', `${el.scrollHeight + borderWidth}px`);
			});
		}
	};

	// @vue/component
	const Answer = {
		name: 'voteAnswer',
		directives: {
			resize: Resize
		},
		props: {
			id: {
				type: String,
				required: true
			},
			removable: {
				type: Boolean,
				required: true
			},
			isInvalid: {
				type: Boolean,
				default: false
			},
			errorId: {
				type: String,
				default: ''
			}
		},
		emits: ['removeAnswer', 'changeAnswer', 'onKeyDownEnter'],
		data() {
			return {
				answerText: ''
			};
		},
		methods: {
			changeAnswer() {
				this.$emit('changeAnswer', this.answerText);
			},
			focus() {
				this.$refs.answerField.focus();
			},
			handleDeleteClick() {
				if (this.removable) {
					this.$emit('removeAnswer');
				} else {
					this.answerText = '';
					this.$emit('changeAnswer', this.answerText);
				}
			},
			handleEnterPress() {
				this.$emit('onKeyDownEnter');
			}
		},
		template: `
		<div class="vote-creation-form__answer" :data-id="id">
			<div class="vote-creation-form__answer_dnd-icon ui-icon-set --more-points"></div>
			<div class="ui-ctl ui-ctl-textarea ui-ctl-no-resize">
				<textarea
					maxlength="100"
					autocomplete="off"
					class="ui-ctl-element"
					:data-test-id="'vote_creation_form_' + id"
					:aria-invalid="isInvalid ? 'true' : null"
					:aria-describedby="isInvalid ? errorId : null"
					v-resize
					v-model.trim="answerText"
					@input="changeAnswer"
					@keydown.enter.prevent="handleEnterPress"
					ref="answerField"
				></textarea>
				<span
					:data-test-id="'vote_creation_form_delete_' + id"
					class="vote-creation-form__answer_delete"
					@click="handleDeleteClick"
				>
				</span>
			</div>
		</div>
	`
	};

	const Loc = {
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		}
	};

	const transform = (element, value) => {
		main_core.Dom.style(element, 'transform', `translate3d(0, ${value}px, 0)`);
	};
	const transformGhost = (draggedNode, dragContainer, ghost, transformY) => {
		const y = draggedNode.offsetTop + transformY;
		if (y < 0) {
			transform(ghost, 0);
		} else if (y + ghost.offsetHeight > dragContainer.offsetHeight) {
			transform(ghost, dragContainer.offsetHeight - ghost.offsetHeight);
		} else {
			transform(ghost, y);
		}
	};
	const createGhost = draggedNode => {
		const ghost = draggedNode.cloneNode(true);
		main_core.Dom.addClass(ghost, 'vote-creation-form__answer_ghost');
		transform(ghost, draggedNode.offsetTop);
		main_core.Dom.prepend(ghost, draggedNode.parentElement);
		return ghost;
	};
	const createPositionPointer = container => {
		const pointer = main_core.Tag.render`<div class="vote-creation-form__answer_position-pointer" hidden></div>`;
		main_core.Dom.prepend(pointer, container);
		return pointer;
	};
	const dragStartHandler = ({
		target,
		currentTarget: dragContainer
	}, order) => {
		if (!main_core.Dom.hasClass(target, 'vote-creation-form__answer_dnd-icon')) {
			return;
		}
		let transformY = 0;
		let targetNode = null;
		let prevScrollY = window.scrollY;
		const pointerOffset = 8;
		const borderWidth = 1;
		const draggedNode = target.closest('.vote-creation-form__answer');
		const ghost = createGhost(draggedNode);
		const positionPointer = createPositionPointer(dragContainer);
		const mouseMoveHandler = ({
			movementY
		}) => {
			main_core.Dom.style(document.body, 'userSelect', 'none');
			main_core.Dom.style(document.body, 'cursor', 'grabbing');
			main_core.Dom.addClass(dragContainer, '--pointer-events-disabled');
			transformY += movementY;
			transformGhost(draggedNode, dragContainer, ghost, transformY);
			main_core.Dom.removeClass(dragContainer, '--pointer-events-disabled');
			const {
				x,
				y
			} = ghost.getBoundingClientRect();
			const belowY = transformY > 0 ? y + ghost.offsetHeight - borderWidth : y;
			const belowNode = document.elementFromPoint(x, belowY);
			targetNode = belowNode?.closest('.vote-creation-form__answer');
			main_core.Dom.addClass(dragContainer, '--pointer-events-disabled');
			if (!targetNode || targetNode === draggedNode) {
				positionPointer.hidden = true;
				return;
			}
			const {
				offsetTop,
				offsetHeight
			} = targetNode;
			const pointerPosition = transformY > 0 ? offsetTop + offsetHeight + pointerOffset : offsetTop - pointerOffset;
			positionPointer.hidden = false;
			transform(positionPointer, pointerPosition);
		};
		const mouseUpHandler = () => {
			main_core.Dom.style(document.body, 'userSelect', '');
			main_core.Dom.style(document.body, 'cursor', '');
			main_core.Dom.removeClass(dragContainer, '--pointer-events-disabled');
			main_core.Event.unbind(document, 'mousemove', mouseMoveHandler);
			main_core.Event.unbind(document, 'mouseup', mouseUpHandler);
			main_core.Event.unbind(document, 'scroll', scrollHandler);
			main_core.Dom.remove(ghost);
			main_core.Dom.remove(positionPointer);
			if (targetNode && targetNode !== draggedNode) {
				order(draggedNode.dataset.id, targetNode.dataset.id, transformY > 0);
			}
		};
		const scrollHandler = () => {
			const shift = window.scrollY - prevScrollY;
			prevScrollY = window.scrollY;
			transformY += shift;
			transformGhost(draggedNode, dragContainer, ghost, transformY);
		};
		main_core.Event.bind(document, 'mousemove', mouseMoveHandler);
		main_core.Event.bind(document, 'mouseup', mouseUpHandler);
		main_core.Event.bind(document, 'scroll', scrollHandler);
	};
	const DragAndDrop = {
		mounted(el, binding) {
			main_core.Event.bind(el, 'mousedown', event => {
				dragStartHandler(event, binding.value);
			});
		}
	};

	// @vue/component
	const Question = {
		name: 'voteQuestion',
		directives: {
			dnd: DragAndDrop,
			resize: Resize
		},
		components: {
			Answer
		},
		mixins: [Loc],
		props: {
			id: {
				type: String,
				required: true
			},
			question: {
				type: Object,
				required: true
			},
			minAnswersCount: {
				type: Number,
				required: true
			},
			maxAnswersCount: {
				type: Number,
				required: true
			},
			isPollsLifecycleEnabled: {
				type: Boolean,
				default: false
			},
			isValidationShown: {
				type: Boolean,
				default: false
			}
		},
		emits: ['addAnswer', 'removeAnswer', 'changeQuestion', 'validate'],
		data() {
			return {
				questionText: ''
			};
		},
		computed: {
			answersCount() {
				return Object.keys(this.question.answers).length;
			},
			filledAnswersCount() {
				return Object.values(this.question.answers).filter(answer => answer !== '').length;
			},
			isValid() {
				return this.question.questionText !== '' && this.filledAnswersCount >= this.minAnswersCount;
			},
			questionError() {
				if (!this.isValidationShown || this.question.questionText !== '') {
					return '';
				}
				return this.loc('VOTE_QUESTION_ERROR_EMPTY');
			},
			answersError() {
				if (!this.isValidationShown || this.filledAnswersCount >= this.minAnswersCount) {
					return '';
				}
				return main_core.Loc.getMessagePlural('VOTE_QUESTION_ERROR_ANSWERS_MIN', this.minAnswersCount, {
					'#COUNT#': this.minAnswersCount
				});
			},
			questionErrorId() {
				return `vote-creation-form-${this.id}-question-error`;
			},
			answersErrorId() {
				return `vote-creation-form-${this.id}-answers-error`;
			},
			canAddMoreAnswers() {
				return this.answersCount < this.maxAnswersCount;
			},
			removable() {
				return this.answersCount > this.minAnswersCount;
			}
		},
		watch: {
			isValid() {
				this.$emit('validate', this.isValid);
			}
		},
		mounted() {
			if (!this.$refs.multipleAnswersSwitcher) {
				return;
			}
			const switcher = new ui_switcher.Switcher({
				node: this.$refs.multipleAnswersSwitcher,
				size: ui_switcher.SwitcherSize.small,
				checked: false,
				handlers: {
					toggled: () => {
						this.$emit('changeQuestion', {
							...this.question,
							allowMultipleAnswers: switcher.checked
						});
					}
				}
			});
			main_core.Dom.attr(switcher.node, 'data-test-id', `vote_creation_form_allow_multiple_answers_${this.id}`);
		},
		methods: {
			changeText() {
				const question = {
					...this.question,
					questionText: this.questionText
				};
				this.$emit('changeQuestion', question);
			},
			addAnswer() {
				this.$emit('addAnswer');
			},
			isAnswerInvalid(answerText) {
				return this.answersError !== '' && answerText === '';
			},
			removeAnswer(answerId) {
				this.$emit('removeAnswer', answerId);
			},
			changeAnswer(answerId, answerText) {
				const answers = this.question.answers;
				const question = {
					...this.question,
					answers: {
						...answers,
						[answerId]: answerText
					}
				};
				this.$emit('changeQuestion', question);
			},
			orderAnswer(draggedKey, targetKey, shouldInsertBelow) {
				const answers = this.question.answers;
				const newKeys = Object.keys(answers).filter(key => key !== draggedKey);
				const targetIndex = newKeys.indexOf(targetKey);
				const insertionIndex = shouldInsertBelow ? targetIndex + 1 : targetIndex;
				newKeys.splice(insertionIndex, 0, draggedKey);
				const newAnswers = newKeys.reduce((acc, key) => {
					acc[key] = answers[key];
					return acc;
				}, {});
				this.$emit('changeQuestion', {
					...this.question,
					answers: newAnswers
				});
			},
			focusQuestionField() {
				const textarea = this.$refs.questionField;
				textarea.focus();
			},
			getAnswerRefById(answerId) {
				return this.$refs[`answer_${answerId}`]?.[0];
			},
			getAnswerIdByIndex(index) {
				const answerIds = Object.keys(this.question.answers);
				return answerIds[index] ?? null;
			},
			async focusNewAnswer(newAnswerId) {
				const newAnswer = this.getAnswerRefById(newAnswerId);
				if (newAnswer) {
					await this.$nextTick();
					newAnswer.focus();
				}
			},
			focusNextAnswer(currentAnswerId) {
				const answerIds = Object.keys(this.question.answers);
				const currentIndex = answerIds.indexOf(currentAnswerId);
				if (currentIndex === -1) {
					return;
				}
				this.focusByIndex(currentIndex + 1);
			},
			handleQuestionEnter() {
				this.focusByIndex(0);
			},
			focusByIndex(index) {
				const targetAnswerId = this.getAnswerIdByIndex(index);
				const answerElement = this.getAnswerRefById(targetAnswerId);
				if (answerElement) {
					answerElement.focus();
				} else if (this.canAddMoreAnswers) {
					this.addAnswer();
				}
			}
		},
		template: `
		<div class="vote-creation-form__question" :data-id="id">
			<p class="vote-creation-form__question_label">
				{{loc('VOTE_QUESTION_LABEL')}}
			</p>
			<div class="ui-ctl ui-ctl-textarea ui-ctl-no-resize" :class="{'ui-ctl-warning': questionError}">
				<textarea
					maxlength="250"
					class="ui-ctl-element"
					:data-test-id="'vote_creation_form_' + id"
					:aria-invalid="questionError ? 'true' : null"
					:aria-describedby="questionError ? questionErrorId : null"
					v-model.trim="questionText"
					v-resize
					@input="changeText"
					@keydown.enter.prevent="handleQuestionEnter"
					ref="questionField"
				></textarea>
			</div>
			<p
				v-if="questionError"
				:id="questionErrorId"
				role="alert"
				class="vote-creation-form__error"
			>
				{{questionError}}
			</p>
			<p class="vote-creation-form__question_answer-options">
				{{loc('VOTE_QUESTION_ANSWER_OPTIONS')}}
			</p>
			<div
				class="vote-creation-form__answers"
				:class="{'--removable': removable}"
				v-dnd="orderAnswer"
			>
				<Answer
					v-for="(answer, id) in question.answers"
					:key="id"
					:id="id"
					:ref="'answer_' + id"
					:answer="answer"
					:removable="removable"
					:isInvalid="isAnswerInvalid(answer)"
					:errorId="answersErrorId"
					@removeAnswer="removeAnswer(id)"
					@changeAnswer="changeAnswer(id, $event)"
					@onKeyDownEnter="focusNextAnswer(id)"
				></Answer>
			</div>
			<p
				v-if="answersError"
				:id="answersErrorId"
				role="alert"
				class="vote-creation-form__error"
			>
				{{answersError}}
			</p>
			<div
				v-if="canAddMoreAnswers"
				:data-test-id="'vote_creation_form_add_answer_' + id"
				class="vote-creation-form__question_add-answer"
				@click="addAnswer"
			>
				<div class="vote-creation-form__question_plus"></div>
				<span>{{loc('VOTE_QUESTION_ADD_ANSWER')}}</span>
			</div>
			<div v-if="!isPollsLifecycleEnabled" class="vote-creation-form__question_multiple-answers">
				<span>{{loc('VOTE_QUESTION_MULTIPLE_ANSWERS')}}</span>
				<div ref="multipleAnswersSwitcher"></div>
			</div>
		</div>
	`
	};

	const SETTING_ID_PREFIX = 'vote-creation-form-setting';

	// @vue/component
	const VoteForm = {
		name: 'voteForm',
		components: {
			Question,
			DeadlineSetting: vote_component_deadlineSetting.DeadlineSetting
		},
		mixins: [Loc],
		props: {
			options: {
				type: Object,
				required: true
			}
		},
		data() {
			const settings = this.options.isPollsLifecycleEnabled === true ? {
				allowMultipleAnswers: false,
				allowOwnAnswer: false,
				anonymousVote: false,
				allowRevoking: true
			} : {
				anonymousVote: false,
				allowRevoking: true
			};
			return {
				questions: {},
				validatedQuestions: {},
				settings,
				isValidationShown: false,
				deadlineType: vote_component_deadlineSetting.DeadlineType.none,
				deadlineCustomDate: null,
				isDeadlineErrorShown: false
			};
		},
		computed: {
			isPollsLifecycleEnabled() {
				return this.options.isPollsLifecycleEnabled === true;
			},
			isOwnAnswerWarningShown() {
				return this.settings.allowOwnAnswer === true && this.settings.anonymousVote === true;
			},
			ownAnswerWarningId() {
				return `${SETTING_ID_PREFIX}-allowOwnAnswer-warning`;
			},
			questionsCount() {
				return Object.keys(this.questions).length;
			},
			isFormValid() {
				const validationValues = Object.values(this.validatedQuestions);
				if (validationValues.length === 0) {
					return false;
				}
				return validationValues.every(value => value);
			},
			canAddMoreQuestions() {
				return this.questionsCount < this.options.maxQuestionsCount;
			},
			firstQuestionId() {
				const [firstQuestionId] = Object.keys(this.questions);
				return firstQuestionId || null;
			}
		},
		watch: {
			isFormValid() {
				main_core_events.EventEmitter.emit('vote-creation-form-validate');
			}
		},
		created() {
			this.questionIdCounter = 1;
			this.answerIdCounter = 1;
			this.settingsLabels = this.isPollsLifecycleEnabled ? {
				allowMultipleAnswers: this.loc('VOTE_SETTING_MULTIPLE_ANSWERS'),
				allowOwnAnswer: this.loc('VOTE_SETTING_OWN_ANSWER'),
				anonymousVote: this.loc('VOTE_SETTING_ANONYMOUS_POLL'),
				allowRevoking: this.loc('VOTE_SETTING_CAN_REVOTE')
			} : {
				anonymousVote: this.loc('VOTE_SETTING_ANONYMOUS'),
				allowRevoking: this.loc('VOTE_SETTING_ALLOW_REVOTING')
			};
			this.settingsHints = this.isPollsLifecycleEnabled ? {
				allowMultipleAnswers: this.loc('VOTE_SETTING_MULTIPLE_ANSWERS_HINT'),
				allowOwnAnswer: this.loc('VOTE_SETTING_OWN_ANSWER_HINT')
			} : {};
			this.initQuestions();
		},
		mounted() {
			Object.keys(this.settingsLabels).forEach(id => {
				const switcher = new ui_switcher.Switcher({
					node: this.$refs[id][0],
					size: ui_switcher.SwitcherSize.small,
					checked: this.settings[id],
					accessible: this.isPollsLifecycleEnabled,
					ariaLabelledBy: this.isPollsLifecycleEnabled ? this.getSettingLabelId(id) : '',
					handlers: {
						toggled: () => {
							this.changeSetting(id, switcher.checked);
						}
					}
				});
				main_core.Dom.attr(switcher.node, 'data-test-id', `vote_creation_form_setting_${id}`);
				const describedBy = this.getSettingDescriptionIds(id);
				if (describedBy !== '') {
					main_core.Dom.attr(switcher.node, 'aria-describedby', describedBy);
				}
			});
			this.$nextTick(() => {
				this.focusFirstQuestion();
			});
		},
		methods: {
			initQuestions() {
				const {
					minQuestionsCount,
					minAnswersCount
				} = this.options;
				const answersCount = minQuestionsCount * minAnswersCount;
				let answerIndex = 1;
				let questionId = `question_${this.questionIdCounter}`;
				for (let i = 0; i < answersCount; i++) {
					if (answerIndex > minAnswersCount) {
						answerIndex = 1;
						questionId = `question_${++this.questionIdCounter}`;
					}
					if (!this.questions[questionId]) {
						this.validatedQuestions[questionId] = false;
						this.questions[questionId] = {
							questionText: '',
							answers: {},
							allowMultipleAnswers: false
						};
					}
					const answerId = `answer_${this.answerIdCounter++}`;
					this.questions[questionId].answers[answerId] = '';
					answerIndex += 1;
				}
			},
			addQuestion() {
				const answers = {};
				const {
					minAnswersCount
				} = this.options;
				for (let i = 0; i < minAnswersCount; i++) {
					answers[`answer_${this.answerIdCounter++}`] = '';
				}
				const questionId = `question_${++this.questionIdCounter}`;
				this.questions[questionId] = {
					questionText: '',
					answers,
					allowMultipleAnswers: this.settings.allowMultipleAnswers === true
				};
				this.validatedQuestions[questionId] = false;
			},
			addAnswer(questionId) {
				const question = this.questions[questionId];
				const {
					answers
				} = question;
				const newAnswerId = `answer_${this.answerIdCounter++}`;
				answers[newAnswerId] = '';
				this.$nextTick(() => {
					const questionRef = this.$refs[`question_${questionId}`]?.[0];
					questionRef?.focusNewAnswer(newAnswerId);
				});
			},
			removeAnswer(questionId, answerId) {
				const question = this.questions[questionId];
				delete question.answers[answerId];
			},
			changeQuestion(questionId, data) {
				this.questions[questionId] = data;
			},
			validate(questionId, value) {
				this.validatedQuestions[questionId] = value;
			},
			focusFirstQuestion() {
				if (!this.firstQuestionId) {
					return;
				}
				const firstQuestionRef = this.$refs[`question_${this.firstQuestionId}`]?.[0];
				firstQuestionRef?.focusQuestionField();
			},
			changeSetting(id, value) {
				this.settings = {
					...this.settings,
					[id]: value
				};
				if (id !== 'allowMultipleAnswers') {
					return;
				}
				Object.keys(this.questions).forEach(questionId => {
					this.changeQuestion(questionId, {
						...this.questions[questionId],
						allowMultipleAnswers: value
					});
				});
			},
			getSettingLabelId(id) {
				return `${SETTING_ID_PREFIX}-${id}-label`;
			},
			getSettingHintId(id) {
				return `${SETTING_ID_PREFIX}-${id}-hint`;
			},
			getSettingDescriptionIds(id) {
				const ids = [];
				if (this.settingsHints[id]) {
					ids.push(this.getSettingHintId(id));
				}
				if (this.isPollsLifecycleEnabled && id === 'allowOwnAnswer') {
					ids.push(this.ownAnswerWarningId);
				}
				return ids.join(' ');
			},
			showValidation() {
				this.isValidationShown = true;
				this.$nextTick(() => {
					this.focusFirstInvalidField();
				});
			},
			showDeadlineError() {
				this.isDeadlineErrorShown = true;
				this.$nextTick(() => {
					this.$refs.deadlineSetting?.[0]?.focus();
				});
			},
			changeDeadlineType(type) {
				this.deadlineType = type;
				this.isDeadlineErrorShown = false;
			},
			changeDeadlineCustomDate(date) {
				this.deadlineCustomDate = date;
				this.isDeadlineErrorShown = false;
			},
			focusFirstInvalidField() {
				const questionId = Object.keys(this.questions).find(id => this.validatedQuestions[id] !== true);
				if (!questionId) {
					return;
				}
				const questionRef = this.$refs[`question_${questionId}`]?.[0];
				const {
					questionText,
					answers
				} = this.questions[questionId];
				if (questionText === '') {
					questionRef?.focusQuestionField();
					return;
				}
				const emptyAnswerIndex = Object.values(answers).indexOf('');
				if (emptyAnswerIndex !== -1) {
					questionRef?.focusByIndex(emptyAnswerIndex);
				}
			}
		},
		template: `
		<div class="vote-creation-form">
			<div class="vote-creation-form__questions">
				<Question
					v-for="(question, id) in questions"
					:key="id"
					:id="id"
					:question="question"
					:maxAnswersCount="options.maxAnswersCount"
					:minAnswersCount="options.minAnswersCount"
					:isPollsLifecycleEnabled="isPollsLifecycleEnabled"
					:isValidationShown="isValidationShown"
					@addAnswer="addAnswer(id)"
					@removeAnswer="removeAnswer(id, $event)"
					@changeQuestion="changeQuestion(id, $event)"
					@validate="validate(id, $event)"
					:ref="'question_' + id"
				></Question>
				<button
					v-if="canAddMoreQuestions"
					class="ui-btn ui-btn-light-border ui-btn-sm ui-btn-no-caps ui-btn-round vote-creation-form__add-question-btn"
					@click="addQuestion"
				>
					{{loc('VOTE_ADD_QUESTION')}}
				</button>
			</div>
			<div class="vote-creation-form__settings">
				<p class="vote-creation-form__settings_title">
					{{loc('VOTE_SETTINGS_TITLE')}}
				</p>
				<template v-if="isPollsLifecycleEnabled">
					<template v-for="(label, id) in settingsLabels" :key="id">
						<div class="vote-creation-form__settings_setting">
							<div class="vote-creation-form__settings_text">
								<span :id="getSettingLabelId(id)">{{label}}</span>
								<p
									v-if="settingsHints[id]"
									:id="getSettingHintId(id)"
									class="vote-creation-form__settings_hint"
								>
									{{settingsHints[id]}}
								</p>
							</div>
							<div :ref="id"></div>
						</div>
						<div
							v-if="id === 'allowOwnAnswer'"
							:id="ownAnswerWarningId"
							role="status"
							class="vote-creation-form__settings_warning-region"
						>
							<p v-if="isOwnAnswerWarningShown" class="vote-creation-form__settings_warning">
								{{loc('VOTE_SETTING_OWN_ANSWER_ANONYMOUS_WARNING')}}
							</p>
						</div>
						<DeadlineSetting
							v-if="id === 'allowOwnAnswer'"
							idPrefix="vote-creation-form-deadline"
							:type="deadlineType"
							:isErrorShown="isDeadlineErrorShown"
							@update:type="changeDeadlineType"
							@update:customDate="changeDeadlineCustomDate"
							ref="deadlineSetting"
						></DeadlineSetting>
					</template>
				</template>
				<template v-else>
					<div
						v-for="(label, id) in settingsLabels"
						class="vote-creation-form__settings_setting"
					>
						<span>{{label}}</span>
						<div :ref="id"></div>
					</div>
				</template>
			</div>
		</div>
	`
	};

	const indexStep = 10;
	const DEADLINE_INVALID_ERROR_CODE = 'DEADLINE_INVALID';
	const calculateSortOrder = questionIndex => {
		return String(questionIndex * indexStep + indexStep);
	};
	const parseData = (chatId, isPollsLifecycleEnabled = false, deadline = null) => {
		const {
			questions,
			settings
		} = App.voteForm;
		const {
			anonymousVote,
			allowRevoking,
			allowOwnAnswer
		} = settings;
		const data = {
			chatId,
			'IM_MESSAGE_VOTE_DATA[ANONYMITY]': anonymousVote ? '2' : '1',
			'IM_MESSAGE_VOTE_DATA[OPTIONS]': allowRevoking ? '1' : '0'
		};
		if (isPollsLifecycleEnabled && allowOwnAnswer === true) {
			data['IM_MESSAGE_VOTE_DATA[ALLOW_OWN_ANSWER]'] = 'Y';
		}
		if (isPollsLifecycleEnabled && deadline) {
			data['IM_MESSAGE_VOTE_DATA[DEADLINE]'] = vote_component_deadlineSetting.toRfc3339(deadline);
		}
		return Object.values(questions).reduce((acc, question, questionIndex) => {
			const {
				questionText,
				allowMultipleAnswers,
				answers
			} = question;
			const questionKey = `IM_MESSAGE_VOTE_DATA[QUESTIONS][${questionIndex}]`;
			acc[`${questionKey}[QUESTION]`] = questionText;
			acc[`${questionKey}[C_SORT]`] = calculateSortOrder(questionIndex);
			acc[`${questionKey}[QUESTION_TYPE]`] = 'text';
			acc[`${questionKey}[FIELD_TYPE]`] = allowMultipleAnswers ? '1' : '0';
			Object.values(answers).forEach((answer, answerIndex) => {
				const answerKey = `${questionKey}[ANSWERS][${answerIndex}]`;
				acc[`${answerKey}[MESSAGE]`] = answer;
				acc[`${answerKey}[MESSAGE_TYPE]`] = 'text';
				acc[`${answerKey}[C_SORT]`] = String(answerIndex * 10 + 10);
				acc[`${answerKey}[FIELD_TYPE]`] = '0';
			});
			return acc;
		}, data);
	};
	const getPublishErrorText = response => {
		const [firstError] = response?.errors ?? [];
		if (firstError?.message && firstError.code !== 'NETWORK_ERROR') {
			return main_core.Text.encode(firstError.message);
		}
		return main_core.Loc.getMessage('VOTE_PUBLISH_ERROR');
	};
	const createVote = async (saveButton, chatId, isPollsLifecycleEnabled = false, deadline = null) => {
		const parsedData = parseData(chatId, isPollsLifecycleEnabled, deadline);
		let isPublished = false;
		try {
			const {
				settings,
				questions,
				deadlineType
			} = App.voteForm;
			const {
				anonymousVote,
				allowRevoking,
				allowOwnAnswer
			} = settings;
			const {
				data
			} = await main_core.ajax.runAction('bitrix:vote.Integration.Im.send', {
				data: parsedData
			});
			isPublished = true;
			const {
				messageId
			} = data;
			vote_analytics.VoteAnalytics.publishVote(anonymousVote, messageId);
			const [{
				answers,
				allowMultipleAnswers
			}] = Object.values(questions);
			const answersCount = Object.keys(answers).length;
			vote_analytics.VoteAnalytics.setupVote(answersCount, vote_analytics.AnalyticsEvents.setOptions, messageId);
			vote_analytics.VoteAnalytics.setupVote(allowMultipleAnswers, vote_analytics.AnalyticsEvents.isMultipleChoice, messageId);
			vote_analytics.VoteAnalytics.setupVote(allowRevoking, vote_analytics.AnalyticsEvents.setCancelVote, messageId);
			if (isPollsLifecycleEnabled) {
				vote_analytics.VoteAnalytics.setupVote(allowOwnAnswer === true, vote_analytics.AnalyticsEvents.setOwnAnswer, messageId);
				vote_analytics.VoteAnalytics.setupVote(deadlineType, vote_analytics.AnalyticsEvents.setTimeLimit, messageId);
			}
			BX.SidePanel.Instance.close();
		} catch (response) {
			main_core.Dom.removeClass(saveButton, 'ui-btn-wait');
			if (isPollsLifecycleEnabled && !isPublished) {
				if (response?.errors?.[0]?.code === DEADLINE_INVALID_ERROR_CODE) {
					App.voteForm.showDeadlineError();
					return;
				}
				ui_notification.UI.Notification.Center.notify({
					content: getPublishErrorText(response),
					autoHide: false,
					actions: [{
						title: main_core.Loc.getMessage('VOTE_PUBLISH_RETRY'),
						events: {
							click: (event, balloon) => {
								balloon.close();
								main_core.Dom.addClass(saveButton, 'ui-btn-wait');
								publishOrShowValidation(saveButton, chatId);
							}
						}
					}]
				});
				return;
			}
			const errors = response?.errors ?? [];
			const [firstError] = errors;
			if (firstError) {
				ui_notification.UI.Notification.Center.notify({
					content: firstError.message
				});
			}
		}
	};
	const publishOrShowValidation = (saveButton, chatId) => {
		const {
			isFormValid,
			deadlineType,
			deadlineCustomDate
		} = App.voteForm;
		const now = new Date();
		const isDeadlineValid = deadlineType !== vote_component_deadlineSetting.DeadlineType.custom || vote_component_deadlineSetting.isCustomDeadlineValid(deadlineCustomDate, now);
		if (isFormValid && isDeadlineValid) {
			void createVote(saveButton, chatId, true, vote_component_deadlineSetting.calculateDeadline(deadlineType, now, deadlineCustomDate));
			return;
		}

		// Both move the focus on the next tick, so the question field, which goes first in the form, is focused last.
		if (!isDeadlineValid) {
			App.voteForm.showDeadlineError();
		}
		if (!isFormValid) {
			App.voteForm.showValidation();
		}

		// The button panel may mark the button as waiting in its own click handler, after this one.
		setTimeout(() => {
			main_core.Dom.removeClass(saveButton, 'ui-btn-wait');
		});
	};
	const toggleSaveButton = saveButton => {
		main_core.Dom.toggleClass(saveButton, 'ui-btn-disabled');
	};
	const init = (chatId, isPollsLifecycleEnabled = false) => {
		const saveButton = document.getElementById('vote-im-edit-slider-button-create');
		if (isPollsLifecycleEnabled) {
			main_core.Event.bind(saveButton, 'click', () => publishOrShowValidation(saveButton, chatId));
			return;
		}
		toggleSaveButton(saveButton);
		main_core.Event.bind(saveButton, 'click', () => createVote(saveButton, chatId));
		const validateHandler = () => toggleSaveButton(saveButton);
		main_core_events.EventEmitter.subscribe('vote-creation-form-validate', validateHandler);
		main_core_events.EventEmitter.subscribeOnce('SidePanel.Slider:onDestroy', () => {
			main_core_events.EventEmitter.unsubscribe('vote-creation-form-validate', validateHandler);
		});
	};
	class App {
		static mount(formOptions) {
			const {
				containerId,
				chatId,
				...rest
			} = formOptions;
			const container = document.getElementById(containerId);
			const app = ui_vue3.BitrixVue.createApp(VoteForm, {
				options: {
					...rest,
					minQuestionsCount: 1
				}
			});
			App.voteForm = app.mount(container);
			main_core.ready(() => init(chatId, rest.isPollsLifecycleEnabled === true));
		}
	}

	exports.App = App;

})(this.BX.Vote.Component = this.BX.Vote.Component || {}, BX, BX.Event, BX.UI.Notification, BX.Vue3, BX.UI, BX.Vote.Component.Deadline, BX, BX.Vote);
