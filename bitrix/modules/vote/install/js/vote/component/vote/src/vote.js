import { Event, Extension, Runtime, Text, Type, type JsonObject } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import 'main.polyfill.intersectionobserver';

import { MessageComponent } from 'im.v2.const';
import { MessageMenuManager } from 'im.v2.lib.menu';

import { VoteApplication } from 'vote.application';
import { Loader } from 'vote.component.loader';
import { type ResumeChoice, type ResumeDialog } from 'vote.component.resume-dialog';
import { ImVoteService } from 'vote.provider.service';
import { type QuestionCollectionType, type VoteCollectionType, type VoteElementState } from 'vote.store.vote';

import { VoteMessageMenu } from './classes/message-menu/message-menu';
import { ButtonArea } from './components/button-area/button-area';
import {
	formatDeadline,
	getDeadlineHeaderLabel,
	getHeaderLabels,
	type HeaderLabel,
} from './components/helpers/deadline';
import { getMessage } from './components/helpers/helpers';
import { VotePopup } from './components/popup/popup';
import { VoteHeader } from './components/vote-header/vote-header';
import { VoteQuestion, normalizeOwnAnswerText } from './components/vote-question/vote-question';
import { type VoteInitQuestion, type FormattedQuestionType, type AnswersSelectedEvent } from './type';

import './vote.css';

const ANONYMOUS_VOTE = 2;
const ALLOW_REVOKING = 1;
const OWN_ANSWER_FIELD_TYPE = 4;
const VOTE_FINISHED_ERROR_CODE = 'VOTE_FINISHED';
const VOTE_COUNTED_ERROR_CODE = '32';
const NO_HEADER_LABELS: HeaderLabel[] = [];
const LifecycleAction = Object.freeze({
	stop: 'stop',
	resume: 'resume',
});
const DEADLINE_INVALID_ERROR_CODE = 'DEADLINE_INVALID';
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const RESUME_DIALOG_EXTENSION = 'vote.component.resume-dialog';

type ResumeDialogExtension = {
	ResumeDialog: Function,
	ResumeFailureReason: { [reason: string]: string },
	ResumeSubmitStatus: { [status: string]: string },
};

type VoteRequestErrorItem = {
	code?: string | number,
	message?: string,
};

type VoteRequestError = {
	errors?: VoteRequestErrorItem[],
};

type LifecyclePending = {
	operationId: string,
	action: string,
	deadlineType: ?string,
	customDate: ?Date,
	isOutcomeUnknown: boolean,
	isSuperseded: boolean,
};

type LifecycleFailure = VoteRequestError & {
	isOutcomeUnknown?: boolean,
	operation?: ?LifecyclePending,
};

// @vue/component
export const VoteDisplay = {
	name: 'VoteDisplay',
	components:
	{
		VoteHeader,
		VoteQuestion,
		ButtonArea,
		Loader,
		VotePopup,
	},
	props:
	{
		voteItem: {
			type: Object,
			required: true,
		},
		entityId: {
			type: Number,
			required: true,
		},
		entityType: {
			type: String,
			required: true,
		},
		contextId: {
			type: String,
			required: true,
		},
	},
	emits: ['vote', 'revokeVote', 'copyLink', 'completeVote', 'resumeVote'],
	data(): JsonObject
	{
		return {
			isShowPopup: false,
			questionAnswers: {},
			ownAnswerText: '',
			isChoiceKept: false,
			isVoteSending: false,
			needsVoteReconciliation: false,
			isVoteReconciling: false,
			isPollsLifecycleEnabled: Extension.getSettings('vote.component.vote')
				.get('isPollsLifecycleEnabled', false) === true,
		};
	},
	computed:
	{
		getMessage: () => getMessage,
		firstQuestion(): { [key: string]: VoteInitQuestion }
		{
			const firstKey = Object.keys(this.voteItem.data?.questions)[0];

			return this.voteItem.data?.questions[firstKey];
		},
		questionCollection(): QuestionCollectionType
		{
			return this.app.getStore().getters['vote/getQuestionCollection'];
		},
		voteCollection(): VoteCollectionType
		{
			return this.app.getStore().getters['vote/getVoteCollection'];
		},
		currentVote(): VoteElementState
		{
			return this.voteCollection[this.voteItem.id];
		},
		formattedQuestion(): FormattedQuestionType
		{
			const storeQuestion = this.questionCollection[this.firstQuestion.id] || {};

			return {
				...this.firstQuestion,
				totalCounter: storeQuestion.totalCounter,
				isMultiple: storeQuestion.isMultiple,
			};
		},
		isUserVoted(): boolean
		{
			if (this.isLoading)
			{
				return false;
			}

			return this.currentVote.isVoted;
		},
		canEdit(): boolean
		{
			if (this.isLoading)
			{
				return false;
			}

			return this.currentVote.canEdit;
		},
		isAnonymous(): boolean
		{
			return this.voteItem.data?.anonymity === ANONYMOUS_VOTE;
		},
		isCompleted(): boolean
		{
			if (this.isLoading)
			{
				return false;
			}

			return this.currentVote.isCompleted;
		},
		showAuthorResults(): boolean
		{
			return this.isPollsLifecycleEnabled
				&& this.currentVote?.isAuthor === true
				&& !this.currentVote.isVoted
				&& !this.currentVote.isCompleted
			;
		},
		canSelect(): boolean
		{
			return !this.isLoading
				&& !this.isVoteSending
				&& !this.isVoteReconciling
				&& this.currentVote?.canVote === true
				&& !this.currentVote.isVoted
				&& !this.currentVote.isCompleted
			;
		},
		areAnswersDisabled(): boolean
		{
			if (this.showAuthorResults)
			{
				return !this.canSelect;
			}

			return this.isPollsLifecycleEnabled && this.isCompleted;
		},
		hasSelectedAnswers(): boolean
		{
			return Type.isArrayFilled(this.questionAnswers[this.firstQuestion.id]);
		},
		ownAnswerId(): number
		{
			if (this.currentVote?.allowOwnAnswer !== true)
			{
				return 0;
			}

			const ownAnswer = Object.values(this.firstQuestion?.answers ?? {}).find((answer) => {
				return Number(answer.fieldType) === OWN_ANSWER_FIELD_TYPE;
			});

			return ownAnswer ? Number(ownAnswer.id) : 0;
		},
		isOwnAnswerSelected(): boolean
		{
			if (this.ownAnswerId <= 0)
			{
				return false;
			}

			return (this.questionAnswers[this.firstQuestion.id] ?? []).includes(this.ownAnswerId);
		},
		canSubmitVote(): boolean
		{
			if (!this.hasSelectedAnswers || (this.showAuthorResults && !this.canSelect))
			{
				return false;
			}

			return !this.isOwnAnswerSelected || normalizeOwnAnswerText(this.ownAnswerText) !== '';
		},
		voteTypeText(): string
		{
			return this.isAnonymous ? getMessage('VOTE_ANONYMOUS') : getMessage('VOTE_PUBLIC');
		},
		isLoading(): boolean
		{
			return this.currentVote?.isLoading ?? true;
		},
		showRevokeNotice(): boolean
		{
			if (!this.isLoading && this.currentVote.isCompleted)
			{
				return false;
			}

			return this.voteItem.data?.options !== ALLOW_REVOKING;
		},
		// Only the first load hides the header: while a vote is being sent, the labels and the timer stay.
		headerLabels(): HeaderLabel[]
		{
			if (!this.isPollsLifecycleEnabled)
			{
				return NO_HEADER_LABELS;
			}

			if (this.currentVote?.isCompleted)
			{
				return this.completedHeaderLabels;
			}

			if (this.deadlineText === '')
			{
				return NO_HEADER_LABELS;
			}

			return [getDeadlineHeaderLabel(this.deadlineText)];
		},
		// The current time is read only for an active deadline, so other cards do not rerender on each tick.
		// A string is compared by value, so the labels and the card are not rebuilt while the text is unchanged.
		deadlineText(): string
		{
			if (!this.hasActiveDeadline)
			{
				return '';
			}

			return formatDeadline(
				new Date(this.currentVote.deadline),
				new Date(this.app.getStore().getters['vote/getNow']),
			);
		},
		hasActiveDeadline(): boolean
		{
			return this.isPollsLifecycleEnabled
				&& Boolean(this.currentVote)
				&& !this.currentVote.isCompleted
				&& Type.isStringFilled(this.currentVote.deadline)
			;
		},
		// The mode comes from the last accepted snapshot: the setting of the page is only its initial value.
		canUseLifecycleOperations(): boolean
		{
			return this.currentVote?.lifecycleEnabled === true && Type.isNumber(this.currentVote.cycleVersion);
		},
		lifecycleRevisionKey(): string
		{
			const vote = this.currentVote;

			return vote ? `${vote.cycleVersion}:${vote.lifecycleEnabled}:${vote.isCompleted}` : '';
		},
	},
	created(): void
	{
		this.app = VoteApplication.init();
		this.voteService = ImVoteService.init();
		this.isDeadlineTimerStarted = false;
		this.isCompletionSending = false;
		this.retryNoticeId = null;
		this.voteRetryNoticeId = null;
		this.authorRightsNoticeId = null;
		this.isCardUnmounted = false;
		this.authorResultViewIds = new Set();
		this.authorResultObserver = null;
		this.completedHeaderLabels = getHeaderLabels({ isCompleted: true, deadline: null }, 0);

		MessageMenuManager.getInstance().registerMenuByMessageType(MessageComponent.voteMessage, VoteMessageMenu);
		this.subscribeOnEvents();
		this.resumeDialog = null;
		this.resumeDialogCycleVersion = null;
		this.resumeExtension = null;
		this.isResumeDialogLoading = false;
		this.lifecycleRetry = null;
		this.$watch('lifecycleRevisionKey', this.onLifecycleRevisionChanged);
		// The watch option would run its immediate handler before created(), while the store is not set yet.
		this.$watch('hasActiveDeadline', this.toggleDeadlineTimer, { immediate: true });
		this.$watch('areAnswersDisabled', this.moveFocusFromDisabledAnswers);
		this.$watch(() => this.currentVote?.isVoted === true, this.onUserVoteShown);
		this.$watch(() => this.currentVote?.isCompleted === true, this.onCompletionShown);
		this.$watch(
			() => (this.showAuthorResults && !this.isLoading ? this.currentVote?.id : null),
			this.observeAuthorResults,
		);
	},
	mounted(): void
	{
		this.app.registerMountedVote(this.entityId, this.voteItem.id);
		void this.observeAuthorResults();
		if (!this.currentVote || this.currentVote?.isLoading !== false)
		{
			EventEmitter.emit('vote-message-batch', { messageId: this.entityId });
		}
	},
	beforeUnmount(): void
	{
		this.isCardUnmounted = true;
		this.app.unregisterMountedVote(this.entityId, this.voteItem.id);
		this.disconnectAuthorResultObserver();
		this.unsubscribeFromEvents();
		Event.unbind(window, 'online', this.reloadAuthorRights);
		this.toggleDeadlineTimer(false);
		this.closeRetryNotice();
		this.destroyResumeDialog();
	},
	methods:
	{
		disconnectAuthorResultObserver(): void
		{
			this.authorResultObserver?.disconnect();
			this.authorResultObserver = null;
		},
		async observeAuthorResults(): Promise<void>
		{
			await this.$nextTick();
			this.disconnectAuthorResultObserver();
			const voteId = this.currentVote?.id;
			if (!this.showAuthorResults || this.isLoading || this.isCardUnmounted
				|| !voteId || this.authorResultViewIds.has(voteId) || !Type.isFunction(window.IntersectionObserver))
			{
				return;
			}

			// The percent nodes are recreated on each counter update: the list that holds them stays observed.
			const answerList = this.$refs.card?.querySelector('.vote__answers');
			if (!answerList)
			{
				return;
			}

			const observer = new IntersectionObserver((entries) => {
				if (this.authorResultObserver !== observer || !this.showAuthorResults || this.isLoading || this.isCardUnmounted
					|| this.currentVote?.id !== voteId || this.authorResultViewIds.has(voteId))
				{
					return;
				}

				if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0))
				{
					this.authorResultViewIds.add(voteId);
					this.disconnectAuthorResultObserver();
					void this.voteService.recordAuthorResultView(this.entityId).catch(() => {});
				}
			});
			this.authorResultObserver = observer;
			observer.observe(answerList);
		},
		subscribeOnEvents(): void
		{
			EventEmitter.subscribe('vote:message-menu:complete-vote', this.isShowCompletePopup);
			EventEmitter.subscribe('vote:message-menu:revoke-vote', this.recallVote);
			EventEmitter.subscribe('vote:message-menu:results-vote', this.showResults);
			EventEmitter.subscribe('vote:message-menu:resume-vote', this.openResumeDialog);
		},
		unsubscribeFromEvents(): void
		{
			EventEmitter.unsubscribe('vote:message-menu:complete-vote', this.isShowCompletePopup);
			EventEmitter.unsubscribe('vote:message-menu:revoke-vote', this.recallVote);
			EventEmitter.unsubscribe('vote:message-menu:results-vote', this.showResults);
			EventEmitter.unsubscribe('vote:message-menu:resume-vote', this.openResumeDialog);
		},
		toggleDeadlineTimer(isActive: boolean): void
		{
			if (isActive === this.isDeadlineTimerStarted)
			{
				return;
			}

			if (isActive)
			{
				this.app.startDeadlineTimer();
			}
			else
			{
				this.app.stopDeadlineTimer();
			}

			this.isDeadlineTimerStarted = isActive;
		},
		async answersSelected(event: AnswersSelectedEvent): void
		{
			this.questionAnswers[event.questionId] = event.answerIds;
			const currentQuestion = this.questionCollection[event.questionId];
			if (currentQuestion.isMultiple || this.isUserVoted || this.areAnswersDisabled || this.isOwnAnswerSelected)
			{
				return;
			}

			void this.submitVote();
		},
		async submitVote(): Promise<void>
		{
			if (this.isVoteSending || this.isVoteReconciling)
			{
				return;
			}

			if (this.needsVoteReconciliation)
			{
				if (!await this.reconcileAuthorVote())
				{
					this.showVoteRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT'), this.retryVote);

					return;
				}

				if (this.currentVote.isVoted || this.currentVote.isCompleted)
				{
					this.endKeptChoice();

					return;
				}
			}

			const isAuthorVote = this.showAuthorResults;
			const isOwnAnswer = this.isOwnAnswerSelected;
			const message = isOwnAnswer
				? { [this.firstQuestion.id]: { [this.ownAnswerId]: normalizeOwnAnswerText(this.ownAnswerText) } }
				: {}
			;
			// The vote unmounts the answers, the field and the button while loading: focus would fall to the body.
			const shouldRestoreFocus = this.$refs.question?.hasOwnAnswerFocus() === true;
			const isFocusInCard = this.$refs.card?.contains(document.activeElement) === true;
			let isFinishedRefusal = false;
			this.closeRetryNotice();
			this.isChoiceKept = this.isPollsLifecycleEnabled;
			this.isVoteSending = true;

			try
			{
				this.app.getStore().dispatch('vote/setUserVoted', {
					voteId: this.currentVote.id,
				});
				await this.voteService.sendVote(this.questionAnswers, this.voteItem.id, this.entityId, message);
				this.$emit('vote', { isOwnAnswer });
				this.isChoiceKept = false;
				this.questionAnswers = {};
				this.ownAnswerText = '';
			}
			catch (e)
			{
				console.error('Vote: submit vote error', e);
				isFinishedRefusal = await this.handleVoteFailure(e, isAuthorVote, isOwnAnswer);
			}
			finally
			{
				this.isVoteSending = false;
				if (shouldRestoreFocus || (isFinishedRefusal && isFocusInCard))
				{
					void this.restoreFocusAfterVote();
				}
			}
		},
		async handleVoteFailure(e: VoteRequestError, isAuthorVote: boolean, isOwnAnswer: boolean): Promise<boolean>
		{
			this.app.getStore().dispatch('vote/resetUserVoted', {
				voteId: this.currentVote.id,
			});
			const [firstError] = Type.isArray(e?.errors) ? e.errors : [];
			if (this.isPollsLifecycleEnabled && firstError?.code === VOTE_FINISHED_ERROR_CODE)
			{
				this.app.getStore().dispatch('vote/setVoteCompleted', {
					voteId: this.currentVote.id,
				});
				const content = Type.isStringFilled(firstError.message)
					? Text.encode(firstError.message)
					: getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT')
				;
				BX.UI.Notification.Center.notify({ content, autoHideDelay: 4000 });

				return true;
			}

			if (isAuthorVote && (!firstError || firstError.code === 'NETWORK_ERROR'))
			{
				this.needsVoteReconciliation = true;
				const reconciled = await this.reconcileAuthorVote();
				if (reconciled && (this.currentVote.isVoted || this.currentVote.isCompleted))
				{
					this.endKeptChoice();
					if (this.currentVote.isVoted)
					{
						this.$emit('vote', { isOwnAnswer });
					}

					return false;
				}
			}

			this.notifyVoteError(e, isOwnAnswer);

			return false;
		},
		async reconcileAuthorVote(): Promise<boolean>
		{
			this.isVoteReconciling = true;
			try
			{
				const loaded = await this.voteService.reloadVote(this.entityId, this.voteItem.id);
				this.needsVoteReconciliation = !loaded;

				return loaded;
			}
			finally
			{
				this.isVoteReconciling = false;
			}
		},
		// The focus goes to the button: the answers of a completed card are disabled.
		async restoreFocusAfterVote(): Promise<void>
		{
			await this.$nextTick();

			const activeElement = document.activeElement;
			// Browsers differ in focus fixup: the focus may stay on the answer that has just been disabled.
			const isOnDisabledAnswer = activeElement?.disabled === true
				&& this.$refs.question?.hasAnswerFocus() === true
			;
			if (activeElement && activeElement !== document.body && activeElement.isConnected && !isOnDisabledAnswer)
			{
				return;
			}

			this.$refs.buttonArea?.focus();
		},
		// Checked before the answers get disabled in the DOM: a pre-flush watcher runs before the render.
		moveFocusFromDisabledAnswers(areDisabled: boolean): void
		{
			if (areDisabled && this.$refs.question?.hasAnswerFocus() === true)
			{
				void this.restoreFocusAfterVote();
			}
		},
		notifyOwnAnswerVoteError(error: Object): void
		{
			const errors = Type.isArray(error?.errors) ? error.errors : [];
			const [firstError] = errors;
			const content = Type.isStringFilled(firstError?.message) && firstError.code !== 'NETWORK_ERROR'
				? Text.encode(firstError.message)
				: getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT')
			;

			this.showVoteRetryNotice(content, this.isPollsLifecycleEnabled ? this.retryVote : this.submitOwnAnswer);
		},
		notifyVoteError(error: VoteRequestError, isOwnAnswer: boolean): void
		{
			const [firstError] = Type.isArray(error?.errors) ? error.errors : [];
			if (this.isPollsLifecycleEnabled && String(firstError?.code) === VOTE_COUNTED_ERROR_CODE)
			{
				this.handleCountedVote(firstError);

				return;
			}

			if (isOwnAnswer)
			{
				this.notifyOwnAnswerVoteError(error);

				return;
			}

			if (this.isPollsLifecycleEnabled)
			{
				this.showVoteRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT'), this.retryVote);

				return;
			}

			BX.UI.Notification.Center.notify({
				content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT'),
				autoHideDelay: 4000,
			});
		},
		// The vote has been counted earlier: the card shows the state of the server instead of a retry.
		handleCountedVote(error: VoteRequestErrorItem): void
		{
			this.endKeptChoice();
			const message = Type.isString(error.message) ? error.message.trim() : '';
			const content = message === '' ? getMessage('VOTE_NOTICE_ERROR_MESSAGE_SUBMIT') : Text.encode(message);
			BX.UI.Notification.Center.notify({ content, autoHideDelay: 4000 });
			this.app.emit('loadVotes', { entityIds: [this.entityId], voteIds: [this.voteItem.id] });
		},
		// With the flag on the card keeps a single notice with a retry: a new attempt closes the previous one.
		showRetryNotice(content: string, retry: () => void): void
		{
			// An answer that comes after the card is gone has nobody to retry it or to close the notice.
			if (this.isPollsLifecycleEnabled && this.isCardUnmounted)
			{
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
							if (this.retryNoticeId === notice.id)
							{
								this.retryNoticeId = null;
							}
							retry();
						},
					},
				}],
			};

			if (this.isPollsLifecycleEnabled)
			{
				this.closeRetryNotice();
				notice.id = `vote-retry-${this.entityId}-${Text.getRandom()}`;
				this.retryNoticeId = notice.id;
			}

			BX.UI.Notification.Center.notify(notice);
		},
		showVoteRetryNotice(content: string, retry: () => void): void
		{
			this.showRetryNotice(content, retry);
			this.voteRetryNoticeId = this.retryNoticeId;
		},
		closeRetryNotice(): void
		{
			if (this.retryNoticeId === null)
			{
				return;
			}

			BX.UI.Notification.Center.getBalloonById(this.retryNoticeId)?.close();
			this.retryNoticeId = null;
		},
		retryVote(): void
		{
			if (this.currentVote?.isVoted || this.currentVote?.isCompleted || !this.canSubmitVote)
			{
				return;
			}

			void this.submitVote();
		},
		// The choice of a vote not accepted ends with a vote of the user or the completion confirmed by the server.
		onUserVoteShown(isVoted: boolean, wasVoted: boolean): void
		{
			if (isVoted && !this.isVoteSending)
			{
				this.endKeptChoice();
			}

			if (!isVoted && wasVoted)
			{
				void this.reloadAuthorRights();
			}
		},
		// A vote revoked on another device comes by pull without the rights: the server tells whether the author can
		// vote again. The own vote and revoke are loading at this moment and get the rights from their answers.
		async reloadAuthorRights(): Promise<void>
		{
			if (!this.showAuthorResults || this.currentVote.canVote === true
				|| this.isLoading || this.isVoteSending || this.isVoteReconciling)
			{
				return;
			}

			if (await this.reconcileAuthorVote())
			{
				this.stopAuthorRightsRetry();

				return;
			}

			if (this.isCardUnmounted)
			{
				return;
			}

			// The answers stay disabled without the rights: the notice and the restored network read them again.
			this.showRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_RELOAD'), this.reloadAuthorRights);
			this.authorRightsNoticeId = this.retryNoticeId;
			Event.bind(window, 'online', this.reloadAuthorRights);
		},
		stopAuthorRightsRetry(): void
		{
			Event.unbind(window, 'online', this.reloadAuthorRights);
			if (this.authorRightsNoticeId !== null && this.authorRightsNoticeId === this.retryNoticeId)
			{
				this.closeRetryNotice();
			}

			this.authorRightsNoticeId = null;
		},
		// A completed poll offers no retry of a vote: its notice and the attempt before the completion are dropped.
		onCompletionShown(isCompleted: boolean): void
		{
			if (!isCompleted)
			{
				return;
			}

			this.stopAuthorRightsRetry();
			if (this.voteRetryNoticeId !== null && this.voteRetryNoticeId === this.retryNoticeId)
			{
				this.closeRetryNotice();
			}

			this.voteRetryNoticeId = null;
			this.needsVoteReconciliation = false;
			if (!this.isCompletionSending)
			{
				this.endKeptChoice();
			}
		},
		endKeptChoice(): void
		{
			if (!this.isChoiceKept)
			{
				return;
			}

			this.isChoiceKept = false;
			// A typed own answer is kept as before: the field shows it again once the card is active.
			if (this.isOwnAnswerSelected && this.ownAnswerText !== '')
			{
				return;
			}

			this.questionAnswers = {};
			this.$refs.question?.clearChoice();
		},
		onClickVoteButton(): void
		{
			if (this.canSubmitVote)
			{
				this.submitVote();
			}
		},
		submitOwnAnswer(): void
		{
			if (this.canSubmitVote)
			{
				void this.submitVote();
			}
		},
		async showResults(event: BaseEvent): void
		{
			if (event && event.data?.entityId !== this.entityId)
			{
				return;
			}
			BX.SidePanel.Instance.open(this.currentVote.resultUrl, {
				cacheable: false,
				width: 480,
				copyLinkLabel: true,
				events: {
					onOpen: ({ slider }: BX.SidePanel.Event) => {
						const copyLink = slider.getCopyLinkLabel();
						copyLink.setOnclick(() => {
							this.$emit('copyLink');
						});
					},
				},
			});
		},
		async completeVote(): void
		{
			this.closeRetryNotice();
			// The card is completed before the answer: only the answer of the server ends the kept choice.
			this.isCompletionSending = true;
			try
			{
				this.app.getStore().dispatch('vote/setVoteCompleted', {
					voteId: this.currentVote.id,
				});
				const result = await this.voteService.completeVote(this.entityId);
				if (result === true)
				{
					this.$emit('completeVote');
					this.endKeptChoice();
				}
			}
			catch (e)
			{
				console.error('Vote: complete vote error', e);

				this.app.getStore().dispatch('vote/resetVoteCompleted', {
					voteId: this.currentVote.id,
				});

				if (this.isPollsLifecycleEnabled)
				{
					this.showRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE'), this.retryCompleteVote);

					return;
				}

				BX.UI.Notification.Center.notify({
					content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE'),
					autoHideDelay: 4000,
				});
			}
			finally
			{
				this.isCompletionSending = false;
			}
		},
		retryCompleteVote(): void
		{
			if (!this.currentVote?.isCompleted)
			{
				void this.completeVote();
			}
		},
		isShowCompletePopup(event: BaseEvent): void
		{
			if (event.data?.entityId !== this.entityId)
			{
				return;
			}

			// In the new mode the completion is reversible: it is sent at once, the card waits for the server.
			if (this.canUseLifecycleOperations)
			{
				void this.stopVote();

				return;
			}
			this.isShowPopup = true;
		},
		onCompletePopupConfirm(): void
		{
			this.isShowPopup = false;
			this.completeVote();
		},
		onCompletePopupCancel(): void
		{
			this.isShowPopup = false;
		},
		async stopVote(): Promise<void>
		{
			if (this.isCompletionSending)
			{
				return;
			}

			this.closeRetryNotice();
			this.isCompletionSending = true;
			try
			{
				const blocking = await this.reconcileOtherOperation(LifecycleAction.stop);
				if (blocking)
				{
					this.notifyLifecycleFailure(LifecycleAction.stop, blocking);

					return;
				}

				const result = await this.voteService.stopVote(this.entityId, this.currentVote.id);
				this.onOperationConfirmed(LifecycleAction.stop, result);
			}
			catch (error)
			{
				console.error('Vote: stop vote error', error);
				this.notifyLifecycleFailure(LifecycleAction.stop, error);
			}
			finally
			{
				this.isCompletionSending = false;
			}
		},
		async openResumeDialog(event: BaseEvent): Promise<void>
		{
			if (!this.canOpenResumeDialog(event) || this.isResumeDialogLoading)
			{
				return;
			}

			this.isResumeDialogLoading = true;
			let extension: ?ResumeDialogExtension = null;
			try
			{
				// The form is a rare action of the author: it is loaded on demand, not with the card of every chat.
				extension = await Runtime.loadExtension(RESUME_DIALOG_EXTENSION);
			}
			catch (error)
			{
				console.error('Vote: resume dialog load error', error);
				BX.UI.Notification.Center.notify({
					content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_RESUME'),
					autoHideDelay: 4000,
				});

				return;
			}
			finally
			{
				this.isResumeDialogLoading = false;
			}

			// The card may have changed or gone while the form was loading.
			if (this.isCardUnmounted || !this.canOpenResumeDialog(event))
			{
				return;
			}

			this.resumeExtension = extension;
			this.showResumeDialog();
		},
		canOpenResumeDialog(event: BaseEvent): boolean
		{
			return event.data?.entityId === this.entityId
				&& this.canUseLifecycleOperations
				&& this.isCompleted
				&& !this.resumeDialog?.isShown()
			;
		},
		showResumeDialog(): void
		{
			const { ResumeDialog: Dialog, ResumeFailureReason } = this.resumeExtension;
			this.destroyResumeDialog();
			// The provider keeps the sent operation: the form shows it again and lets only the same request be sent.
			const pending = this.getActivePending();
			const resumePending = pending?.action === LifecycleAction.resume ? pending : null;
			let failureReason = null;
			if (resumePending)
			{
				failureReason = resumePending.isOutcomeUnknown
					? ResumeFailureReason.unknownOutcome
					: ResumeFailureReason.refused
				;
			}

			const dialog = new Dialog({
				choice: resumePending ? this.getPendingChoice(resumePending) : null,
				isChoiceLocked: resumePending !== null,
				failureReason,
				onSubmit: (choice: ResumeChoice) => this.submitResume(choice, dialog),
				onClose: () => {
					if (this.resumeDialog === dialog)
					{
						this.resumeDialog = null;
					}
				},
			});
			this.resumeDialog = dialog;
			this.resumeDialogCycleVersion = this.currentVote.cycleVersion;
			dialog.show();
		},
		destroyResumeDialog(): void
		{
			const dialog = this.resumeDialog;
			this.resumeDialog = null;
			dialog?.destroy();
		},
		async submitResume(choice: ResumeChoice, dialog: ResumeDialog): Promise<Object>
		{
			this.closeRetryNotice();
			try
			{
				const blocking = await this.reconcileOtherOperation(LifecycleAction.resume);
				if (blocking)
				{
					return this.getResumeFailure(blocking, dialog);
				}

				const result = await this.voteService.resumeVote(this.entityId, this.currentVote.id, choice);
				this.onOperationConfirmed(LifecycleAction.resume, result, choice.type);

				return { status: this.resumeExtension.ResumeSubmitStatus.done };
			}
			catch (error)
			{
				console.error('Vote: resume vote error', error);

				return this.getResumeFailure(error, dialog);
			}
		},
		getResumeFailure(error: LifecycleFailure, dialog: ResumeDialog): Object
		{
			const { ResumeFailureReason, ResumeSubmitStatus } = this.resumeExtension;
			const [firstError] = Type.isArray(error?.errors) ? error.errors : [];
			if (firstError?.code === DEADLINE_INVALID_ERROR_CODE)
			{
				return { status: ResumeSubmitStatus.deadlineInvalid };
			}

			const operation = this.getKeptOperation(error);
			// The form is closed or waits for another operation: the card offers to send that request again.
			if (!dialog.isShown() || (operation && operation.action !== LifecycleAction.resume))
			{
				this.notifyLifecycleFailure(LifecycleAction.resume, error);
			}

			const isChoiceLocked = operation?.action === LifecycleAction.resume;

			return {
				status: ResumeSubmitStatus.failed,
				reason: error?.isOutcomeUnknown === true && isChoiceLocked
					? ResumeFailureReason.unknownOutcome
					: ResumeFailureReason.refused,
				message: isChoiceLocked || !operation ? this.getServerErrorMessage(firstError) : '',
				isChoiceLocked,
				choice: isChoiceLocked ? this.getPendingChoice(operation) : null,
			};
		},
		// An operation of the other action waits for its outcome: it is checked first, never turned into a new one.
		async reconcileOtherOperation(action: string): Promise<?LifecycleFailure>
		{
			const pending = this.getActivePending();
			if (!pending || pending.action === action)
			{
				return null;
			}

			try
			{
				const result = await this.voteService.retryOperation(this.entityId);
				this.onOperationConfirmed(pending.action, result, pending.deadlineType);

				return null;
			}
			catch (error)
			{
				return this.getKeptOperation(error) ? error : null;
			}
		},
		async retryLifecycleOperation(operationId: string, isOutdatedAllowed: boolean = false): Promise<void>
		{
			const pending = isOutdatedAllowed
				? this.voteService.getPendingOperation(this.entityId)
				: this.getActivePending()
			;
			if (pending?.operationId !== operationId || this.isCompletionSending)
			{
				return;
			}

			this.isCompletionSending = true;
			try
			{
				const result = await this.voteService.retryOperation(this.entityId);
				this.onOperationConfirmed(pending.action, result, pending.deadlineType);
			}
			catch (error)
			{
				console.error('Vote: retry of the poll operation error', error);
				this.notifyLifecycleFailure(pending.action, error, isOutdatedAllowed);
			}
			finally
			{
				this.isCompletionSending = false;
			}
		},
		// Only the first confirmation of the operation in this session is reported: a replay of it is not new.
		onOperationConfirmed(action: string, result: Object, deadlineType: ?string = null): void
		{
			if (action === LifecycleAction.resume)
			{
				if (result?.isFirstConfirmation === true)
				{
					this.$emit('resumeVote', { deadlineType });
					LiveAnnouncer.announce(getMessage('VOTE_RESUMED_ARIA'), 'polite');
				}

				return;
			}

			if (result?.isFirstConfirmation === true)
			{
				if (result.isStoppedByDeadline !== true)
				{
					this.$emit('completeVote');
				}
				LiveAnnouncer.announce(getMessage('VOTE_STOPPED_ARIA'), 'polite');
			}
			this.endKeptChoice();
		},
		notifyLifecycleFailure(action: string, error: LifecycleFailure, isOutdatedAllowed: boolean = false): void
		{
			const [firstError] = Type.isArray(error?.errors) ? error.errors : [];
			const operation = this.getKeptOperation(error, isOutdatedAllowed);
			if (!operation)
			{
				const serverMessage = this.getServerErrorMessage(firstError);
				const content = serverMessage === ''
					? this.getLifecycleErrorText(action, false)
					: Text.encode(serverMessage)
				;
				BX.UI.Notification.Center.notify({ content, autoHideDelay: 4000 });

				return;
			}

			const serverMessage = error?.isOutcomeUnknown === true ? '' : this.getServerErrorMessage(firstError);
			const content = serverMessage === ''
				? this.getLifecycleErrorText(operation.action, error?.isOutcomeUnknown === true)
				: Text.encode(serverMessage)
			;
			this.showRetryNotice(content, () => {
				void this.retryLifecycleOperation(operation.operationId, isOutdatedAllowed);
			});
			this.lifecycleRetry = {
				noticeId: this.retryNoticeId,
				operationId: operation.operationId,
				isOutdated: isOutdatedAllowed,
			};
		},
		getLifecycleErrorText(action: string, isOutcomeUnknown: boolean): string
		{
			if (action === LifecycleAction.resume)
			{
				return isOutcomeUnknown
					? getMessage('VOTE_NOTICE_ERROR_MESSAGE_RESUME_UNKNOWN')
					: getMessage('VOTE_NOTICE_ERROR_MESSAGE_RESUME')
				;
			}

			return isOutcomeUnknown
				? getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE_UNKNOWN')
				: getMessage('VOTE_NOTICE_ERROR_MESSAGE_COMPLETE')
			;
		},
		getServerErrorMessage(error: ?VoteRequestErrorItem): string
		{
			if (!error || error.code === NETWORK_ERROR_CODE || !Type.isStringFilled(error.message))
			{
				return '';
			}

			return error.message.trim();
		},
		getActivePending(): ?LifecyclePending
		{
			const pending = this.voteService.getPendingOperation(this.entityId);

			return pending && !pending.isSuperseded ? pending : null;
		},
		// Only an operation of the current cycle and mode may be sent again: an outdated one is left to the journal,
		// unless its check has not got the outcome either.
		getKeptOperation(error: LifecycleFailure, isOutdatedAllowed: boolean = false): ?LifecyclePending
		{
			const operation = error?.operation;

			return operation && (isOutdatedAllowed || !operation.isSuperseded) ? operation : null;
		},
		getPendingChoice(operation: LifecyclePending): ResumeChoice
		{
			return { type: operation.deadlineType, customDate: operation.customDate ?? null };
		},
		// A new cycle or mode outdates the retry offered for the previous one and the form opened before it.
		onLifecycleRevisionChanged(): void
		{
			const retry = this.lifecycleRetry;
			if (retry && this.retryNoticeId === retry.noticeId)
			{
				const pending = this.getActivePending();
				if (retry.isOutdated || pending?.operationId !== retry.operationId)
				{
					this.closeRetryNotice();
					this.lifecycleRetry = null;
				}
			}

			const isDialogOutdated = !this.canUseLifecycleOperations
				|| !this.currentVote?.isCompleted
				|| this.currentVote.cycleVersion !== this.resumeDialogCycleVersion
			;
			if (this.resumeDialog && isDialogOutdated)
			{
				this.resumeDialog.close();
				this.destroyResumeDialog();
			}

			void this.reconcileOutdatedOperation();
		},
		// The lost answer may hide the own operation behind the new cycle: it is checked by the same request,
		// without asking the author. Only an unknown outcome of the check offers to send it again.
		async reconcileOutdatedOperation(): Promise<void>
		{
			const pending = this.voteService.getPendingOperation(this.entityId);
			const reconciling = pending ? this.voteService.reconcileOperation(this.entityId) : null;
			if (!reconciling)
			{
				return;
			}

			try
			{
				const result = await reconciling;
				this.onOperationConfirmed(pending.action, result, pending.deadlineType);
			}
			catch (error)
			{
				const isSameOperation = this.voteService.getPendingOperation(this.entityId)?.operationId
					=== pending.operationId
				;
				if (error?.isOutcomeUnknown === true && isSameOperation)
				{
					this.notifyLifecycleFailure(pending.action, error, true);
				}
			}
		},
		async recallVote(event: BaseEvent): Promise<void>
		{
			if (event.data?.entityId !== this.entityId)
			{
				return;
			}

			await this.revokeUserVote();
		},
		async revokeUserVote(): Promise<void>
		{
			this.closeRetryNotice();
			const previousSelectedAnswers = this.app.getStore().getters['vote/getCurrentUserVotes'][this.firstQuestion.id];
			try
			{
				this.app.getStore().dispatch('vote/clearVotes', {
					questionId: this.firstQuestion.id,
					voteId: this.currentVote.id,
				});
				this.app.getStore().dispatch('vote/resetUserVoted', {
					voteId: this.currentVote.id,
				});
				await this.voteService.revokeVote(this.entityId, this.currentVote.id);
				this.$emit('revokeVote');
			}
			catch (e)
			{
				console.error('Vote: recall vote error', e);
				this.app.getStore().dispatch('vote/updateCurrentUserVotes', {
					questionId: this.firstQuestion.id,
					answerIds: previousSelectedAnswers,
				});
				this.app.getStore().dispatch('vote/setUserVoted', {
					voteId: this.currentVote.id,
				});
				if (this.isPollsLifecycleEnabled)
				{
					this.showRetryNotice(getMessage('VOTE_NOTICE_ERROR_MESSAGE_REVOKE'), this.retryRevokeVote);

					return;
				}

				BX.UI.Notification.Center.notify({
					content: getMessage('VOTE_NOTICE_ERROR_MESSAGE_REVOKE'),
					autoHideDelay: 4000,
				});
			}
		},
		retryRevokeVote(): void
		{
			if (this.currentVote?.isVoted && !this.currentVote.isCompleted)
			{
				void this.revokeUserVote();
			}
		},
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
	`,
};
