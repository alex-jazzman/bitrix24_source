import { ready, Event, Dom, Loc, Text, ajax } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { UI } from 'ui.notification';
import { BitrixVue } from 'ui.vue3';
import { VoteForm } from './components/form';
import { DeadlineType, calculateDeadline, isCustomDeadlineValid, toRfc3339 } from 'vote.component.deadline-setting';
import { VoteAnalytics, AnalyticsEvents } from 'vote.analytics';

type FormOptions = {
	chatId: number;
	containerId: string;
	maxQuestionsCount: number;
	minAnswersCount: number;
	maxAnswersCount: number;
	isPollsLifecycleEnabled?: boolean;
};

const indexStep = 10;
const DEADLINE_INVALID_ERROR_CODE = 'DEADLINE_INVALID';

const calculateSortOrder = (questionIndex: number): string => {
	return String(questionIndex * indexStep + indexStep);
};

const parseData = (
	chatId: number,
	isPollsLifecycleEnabled: boolean = false,
	deadline: ?Date = null,
): { [key: string]: string } => {
	const { questions, settings } = App.voteForm;
	const { anonymousVote, allowRevoking, allowOwnAnswer } = settings;
	const data = {
		chatId,
		'IM_MESSAGE_VOTE_DATA[ANONYMITY]': anonymousVote ? '2' : '1',
		'IM_MESSAGE_VOTE_DATA[OPTIONS]': allowRevoking ? '1' : '0',
	};
	if (isPollsLifecycleEnabled && allowOwnAnswer === true)
	{
		data['IM_MESSAGE_VOTE_DATA[ALLOW_OWN_ANSWER]'] = 'Y';
	}

	if (isPollsLifecycleEnabled && deadline)
	{
		data['IM_MESSAGE_VOTE_DATA[DEADLINE]'] = toRfc3339(deadline);
	}

	return Object.values(questions).reduce((acc, question, questionIndex) => {
		const { questionText, allowMultipleAnswers, answers } = question;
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

const getPublishErrorText = (response: Object): string => {
	const [firstError] = response?.errors ?? [];
	if (firstError?.message && firstError.code !== 'NETWORK_ERROR')
	{
		return Text.encode(firstError.message);
	}

	return Loc.getMessage('VOTE_PUBLISH_ERROR');
};

const createVote = async (
	saveButton: HTMLElement,
	chatId: number,
	isPollsLifecycleEnabled: boolean = false,
	deadline: ?Date = null,
): Promise<void> => {
	const parsedData = parseData(chatId, isPollsLifecycleEnabled, deadline);
	let isPublished = false;
	try
	{
		const { settings, questions, deadlineType } = App.voteForm;
		const { anonymousVote, allowRevoking, allowOwnAnswer } = settings;
		const { data } = await ajax.runAction('bitrix:vote.Integration.Im.send', { data: parsedData });
		isPublished = true;
		const { messageId } = data;
		VoteAnalytics.publishVote(anonymousVote, messageId);
		const [{ answers, allowMultipleAnswers }] = Object.values(questions);
		const answersCount = Object.keys(answers).length;
		VoteAnalytics.setupVote(answersCount, AnalyticsEvents.setOptions, messageId);
		VoteAnalytics.setupVote(allowMultipleAnswers, AnalyticsEvents.isMultipleChoice, messageId);
		VoteAnalytics.setupVote(allowRevoking, AnalyticsEvents.setCancelVote, messageId);
		if (isPollsLifecycleEnabled)
		{
			VoteAnalytics.setupVote(allowOwnAnswer === true, AnalyticsEvents.setOwnAnswer, messageId);
			VoteAnalytics.setupVote(deadlineType, AnalyticsEvents.setTimeLimit, messageId);
		}
		BX.SidePanel.Instance.close();
	}
	catch (response)
	{
		Dom.removeClass(saveButton, 'ui-btn-wait');
		if (isPollsLifecycleEnabled && !isPublished)
		{
			if (response?.errors?.[0]?.code === DEADLINE_INVALID_ERROR_CODE)
			{
				App.voteForm.showDeadlineError();

				return;
			}

			UI.Notification.Center.notify({
				content: getPublishErrorText(response),
				autoHide: false,
				actions: [{
					title: Loc.getMessage('VOTE_PUBLISH_RETRY'),
					events: {
						click: (event, balloon) => {
							balloon.close();
							Dom.addClass(saveButton, 'ui-btn-wait');
							publishOrShowValidation(saveButton, chatId);
						},
					},
				}],
			});

			return;
		}

		const errors = response?.errors ?? [];
		const [firstError] = errors;
		if (firstError)
		{
			UI.Notification.Center.notify({ content: firstError.message });
		}
	}
};

const publishOrShowValidation = (saveButton: HTMLElement, chatId: number): void => {
	const { isFormValid, deadlineType, deadlineCustomDate } = App.voteForm;
	const now = new Date();
	const isDeadlineValid = deadlineType !== DeadlineType.custom || isCustomDeadlineValid(deadlineCustomDate, now);
	if (isFormValid && isDeadlineValid)
	{
		void createVote(saveButton, chatId, true, calculateDeadline(deadlineType, now, deadlineCustomDate));

		return;
	}

	// Both move the focus on the next tick, so the question field, which goes first in the form, is focused last.
	if (!isDeadlineValid)
	{
		App.voteForm.showDeadlineError();
	}

	if (!isFormValid)
	{
		App.voteForm.showValidation();
	}

	// The button panel may mark the button as waiting in its own click handler, after this one.
	setTimeout(() => {
		Dom.removeClass(saveButton, 'ui-btn-wait');
	});
};

const toggleSaveButton = (saveButton: HTMLElement): void => {
	Dom.toggleClass(saveButton, 'ui-btn-disabled');
};

const init = (chatId: number, isPollsLifecycleEnabled: boolean = false): void => {
	const saveButton = document.getElementById('vote-im-edit-slider-button-create');
	if (isPollsLifecycleEnabled)
	{
		Event.bind(saveButton, 'click', () => publishOrShowValidation(saveButton, chatId));

		return;
	}

	toggleSaveButton(saveButton);
	Event.bind(saveButton, 'click', () => createVote(saveButton, chatId));
	const validateHandler = () => toggleSaveButton(saveButton);
	EventEmitter.subscribe('vote-creation-form-validate', validateHandler);
	EventEmitter.subscribeOnce('SidePanel.Slider:onDestroy', () => {
		EventEmitter.unsubscribe('vote-creation-form-validate', validateHandler);
	});
};

export class App
{
	static voteForm: Object;

	static mount(formOptions: FormOptions): void
	{
		const { containerId, chatId, ...rest } = formOptions;
		const container = document.getElementById(containerId);
		const app = BitrixVue.createApp(VoteForm, { options: { ...rest, minQuestionsCount: 1 } });
		App.voteForm = app.mount(container);
		ready(() => init(chatId, rest.isPollsLifecycleEnabled === true));
	}
}
