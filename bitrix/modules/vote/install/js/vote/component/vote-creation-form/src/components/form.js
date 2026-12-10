import { Dom } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Switcher, SwitcherSize } from 'ui.switcher';
import { DeadlineSetting, DeadlineType } from 'vote.component.deadline-setting';
import { Question, type QuestionData } from './question';
import { Loc } from '../mixins/loc';
import 'ui.forms';
import '../style.css';

type FormData = {
	questions: { [questionId: string]: QuestionData; };
	validatedQuestions: { [questionId: string]: boolean; };
	settings: { [settingId: string]: boolean; };
	isValidationShown: boolean;
	deadlineType: string;
	deadlineCustomDate: ?Date;
	isDeadlineErrorShown: boolean;
};

const SETTING_ID_PREFIX = 'vote-creation-form-setting';

// @vue/component
export const VoteForm = {
	name: 'voteForm',
	components: { Question, DeadlineSetting },
	mixins: [Loc],
	props: {
		options: {
			type: Object,
			required: true,
		},
	},
	data(): FormData
	{
		const settings = this.options.isPollsLifecycleEnabled === true
			? { allowMultipleAnswers: false, allowOwnAnswer: false, anonymousVote: false, allowRevoking: true }
			: { anonymousVote: false, allowRevoking: true }
		;

		return {
			questions: {},
			validatedQuestions: {},
			settings,
			isValidationShown: false,
			deadlineType: DeadlineType.none,
			deadlineCustomDate: null,
			isDeadlineErrorShown: false,
		};
	},
	computed:
	{
		isPollsLifecycleEnabled(): boolean
		{
			return this.options.isPollsLifecycleEnabled === true;
		},
		isOwnAnswerWarningShown(): boolean
		{
			return this.settings.allowOwnAnswer === true && this.settings.anonymousVote === true;
		},
		ownAnswerWarningId(): string
		{
			return `${SETTING_ID_PREFIX}-allowOwnAnswer-warning`;
		},
		questionsCount(): number
		{
			return Object.keys(this.questions).length;
		},
		isFormValid(): boolean
		{
			const validationValues = Object.values(this.validatedQuestions);
			if (validationValues.length === 0)
			{
				return false;
			}

			return validationValues.every((value) => value);
		},
		canAddMoreQuestions(): boolean
		{
			return this.questionsCount < this.options.maxQuestionsCount;
		},
		firstQuestionId(): string | null
		{
			const [firstQuestionId] = Object.keys(this.questions);

			return firstQuestionId || null;
		},
	},
	watch:
	{
		isFormValid(): void
		{
			EventEmitter.emit('vote-creation-form-validate');
		},
	},
	created(): void
	{
		this.questionIdCounter = 1;
		this.answerIdCounter = 1;
		this.settingsLabels = this.isPollsLifecycleEnabled
			? {
				allowMultipleAnswers: this.loc('VOTE_SETTING_MULTIPLE_ANSWERS'),
				allowOwnAnswer: this.loc('VOTE_SETTING_OWN_ANSWER'),
				anonymousVote: this.loc('VOTE_SETTING_ANONYMOUS_POLL'),
				allowRevoking: this.loc('VOTE_SETTING_CAN_REVOTE'),
			}
			: {
				anonymousVote: this.loc('VOTE_SETTING_ANONYMOUS'),
				allowRevoking: this.loc('VOTE_SETTING_ALLOW_REVOTING'),
			}
		;
		this.settingsHints = this.isPollsLifecycleEnabled
			? {
				allowMultipleAnswers: this.loc('VOTE_SETTING_MULTIPLE_ANSWERS_HINT'),
				allowOwnAnswer: this.loc('VOTE_SETTING_OWN_ANSWER_HINT'),
			}
			: {}
		;
		this.initQuestions();
	},
	mounted(): void
	{
		Object.keys(this.settingsLabels).forEach((id) => {
			const switcher = new Switcher({
				node: this.$refs[id][0],
				size: SwitcherSize.small,
				checked: this.settings[id],
				accessible: this.isPollsLifecycleEnabled,
				ariaLabelledBy: this.isPollsLifecycleEnabled ? this.getSettingLabelId(id) : '',
				handlers: {
					toggled: () => {
						this.changeSetting(id, switcher.checked);
					},
				},
			});
			Dom.attr(switcher.node, 'data-test-id', `vote_creation_form_setting_${id}`);

			const describedBy = this.getSettingDescriptionIds(id);
			if (describedBy !== '')
			{
				Dom.attr(switcher.node, 'aria-describedby', describedBy);
			}
		});

		this.$nextTick(() => {
			this.focusFirstQuestion();
		});
	},
	methods:
	{
		initQuestions(): void
		{
			const { minQuestionsCount, minAnswersCount } = this.options;
			const answersCount = minQuestionsCount * minAnswersCount;
			let answerIndex = 1;
			let questionId = `question_${this.questionIdCounter}`;
			for (let i = 0; i < answersCount; i++)
			{
				if (answerIndex > minAnswersCount)
				{
					answerIndex = 1;
					questionId = `question_${++this.questionIdCounter}`;
				}

				if (!this.questions[questionId])
				{
					this.validatedQuestions[questionId] = false;
					this.questions[questionId] = { questionText: '', answers: {}, allowMultipleAnswers: false };
				}

				const answerId = `answer_${this.answerIdCounter++}`;
				this.questions[questionId].answers[answerId] = '';
				answerIndex += 1;
			}
		},
		addQuestion(): void
		{
			const answers = {};
			const { minAnswersCount } = this.options;
			for (let i = 0; i < minAnswersCount; i++)
			{
				answers[`answer_${this.answerIdCounter++}`] = '';
			}

			const questionId = `question_${++this.questionIdCounter}`;
			this.questions[questionId] = {
				questionText: '',
				answers,
				allowMultipleAnswers: this.settings.allowMultipleAnswers === true,
			};
			this.validatedQuestions[questionId] = false;
		},
		addAnswer(questionId: string): void
		{
			const question = this.questions[questionId];
			const { answers } = question;
			const newAnswerId = `answer_${this.answerIdCounter++}`;
			answers[newAnswerId] = '';

			this.$nextTick(() => {
				const questionRef = this.$refs[`question_${questionId}`]?.[0];
				questionRef?.focusNewAnswer(newAnswerId);
			});
		},
		removeAnswer(questionId: string, answerId: string): void
		{
			const question = this.questions[questionId];
			delete question.answers[answerId];
		},
		changeQuestion(questionId: string, data: FormData['questions']): void
		{
			this.questions[questionId] = data;
		},
		validate(questionId: string, value: boolean): void
		{
			this.validatedQuestions[questionId] = value;
		},
		focusFirstQuestion(): void
		{
			if (!this.firstQuestionId)
			{
				return;
			}

			const firstQuestionRef = this.$refs[`question_${this.firstQuestionId}`]?.[0];
			firstQuestionRef?.focusQuestionField();
		},
		changeSetting(id: string, value: boolean): void
		{
			this.settings = { ...this.settings, [id]: value };
			if (id !== 'allowMultipleAnswers')
			{
				return;
			}

			Object.keys(this.questions).forEach((questionId) => {
				this.changeQuestion(questionId, { ...this.questions[questionId], allowMultipleAnswers: value });
			});
		},
		getSettingLabelId(id: string): string
		{
			return `${SETTING_ID_PREFIX}-${id}-label`;
		},
		getSettingHintId(id: string): string
		{
			return `${SETTING_ID_PREFIX}-${id}-hint`;
		},
		getSettingDescriptionIds(id: string): string
		{
			const ids = [];
			if (this.settingsHints[id])
			{
				ids.push(this.getSettingHintId(id));
			}

			if (this.isPollsLifecycleEnabled && id === 'allowOwnAnswer')
			{
				ids.push(this.ownAnswerWarningId);
			}

			return ids.join(' ');
		},
		showValidation(): void
		{
			this.isValidationShown = true;
			this.$nextTick(() => {
				this.focusFirstInvalidField();
			});
		},
		showDeadlineError(): void
		{
			this.isDeadlineErrorShown = true;
			this.$nextTick(() => {
				this.$refs.deadlineSetting?.[0]?.focus();
			});
		},
		changeDeadlineType(type: string): void
		{
			this.deadlineType = type;
			this.isDeadlineErrorShown = false;
		},
		changeDeadlineCustomDate(date: ?Date): void
		{
			this.deadlineCustomDate = date;
			this.isDeadlineErrorShown = false;
		},
		focusFirstInvalidField(): void
		{
			const questionId = Object.keys(this.questions).find((id) => this.validatedQuestions[id] !== true);
			if (!questionId)
			{
				return;
			}

			const questionRef = this.$refs[`question_${questionId}`]?.[0];
			const { questionText, answers } = this.questions[questionId];
			if (questionText === '')
			{
				questionRef?.focusQuestionField();

				return;
			}

			const emptyAnswerIndex = Object.values(answers).indexOf('');
			if (emptyAnswerIndex !== -1)
			{
				questionRef?.focusByIndex(emptyAnswerIndex);
			}
		},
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
	`,
};
