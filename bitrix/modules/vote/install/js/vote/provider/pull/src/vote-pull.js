import { type Store } from 'ui.vue3.vuex';

type VotingParams = {
	VOTE_ID: number,
	AUTHOR_ID: number, // user who voted
	COUNTER: number | string,
	QUESTIONS: Questions,
};

type Questions = {
	[questionId: string]: {
		ANSWERS: {
			[answerId: string]: AnswerData
		}
	},
};

type UserVotingParams = {
	VOTE_ID: number,
	AUTHOR_ID: number,
	COUNTER: number | string,
	QUESTIONS: Questions,
	userAnswerMap: userVotes,
};

type userVotes = {
	[questionId: string]: {
		[answerId: string]: {
			ANSWER_ID: string,
			EVENT_ID: string,
			EVENT_QUESTION_ID: string,
			ID: string,
			MESSAGE: string
		}
	},
};

type AnswerData = {
	PERCENT: number,
	USERS: [], // always empty
	COUNTER: number | string,
};

type Versions = {
	cycleVersion?: number,
	stateVersion?: number,
};

type LifecycleParams = Versions & {
	voteId: number,
	entityId: number,
	actionUuid: string,
};

type RequestSnapshot = (entityId: number, voteId: number, stateVersion: ?number) => void;

type StoreHolder = {
	store: Store,
	requestSnapshot?: RequestSnapshot,
	isCardMounted?: (voteId: number) => boolean,
	markSnapshotStale?: RequestSnapshot,
};

const isVersion = (value: mixed): boolean => Number.isInteger(value) && value >= 0;

export class VotePullHandler
{
	#store: StoreHolder;
	#requestSnapshot: ?RequestSnapshot;

	constructor(store: StoreHolder)
	{
		this.#store = store;
		this.#requestSnapshot = store.requestSnapshot ?? null;
	}

	getModuleId(): string
	{
		return 'vote';
	}

	handleVoting(params: VotingParams & Versions): void
	{
		if (this.#requestFreshSnapshot(params.VOTE_ID, params.entityId, params))
		{
			return;
		}

		this.#updateQuestionTotalCounter(params);
		this.#updateAnswer(params);
	}

	#updateQuestionTotalCounter(params: VotingParams): void
	{
		const { QUESTIONS: questions, COUNTER: totalCounter } = params;

		Object.keys(questions).forEach((questionId) => {
			this.#store.store.dispatch('vote/updateQuestionTotalCounter', { questionId, totalCounter });
		});
	}

	#updateAnswer(params: VotingParams): void
	{
		const { QUESTIONS: questions } = params;

		Object.values(questions).forEach((questionData) => {
			Object.entries(questionData.ANSWERS).forEach(([answerId, answerData]) => {
				this.#store.store.dispatch('vote/updateAnswer', {
					answerId,
					counter: answerData.COUNTER,
					percent: answerData.PERCENT,
				});
			});
		});
	}

	handleUser_vote(params: UserVotingParams & Versions): void
	{
		if (this.#requestFreshSnapshot(params.VOTE_ID, params.entityId, params))
		{
			return;
		}

		this.updateCurrentUserVotes(params);
	}

	updateCurrentUserVotes(params: UserVotingParams): void
	{
		const { VOTE_ID: voteId, QUESTIONS: questions, userAnswerMap: currentUserVotes } = params;

		if (Object.keys(currentUserVotes).length === 0)
		{
			this.#store.store.dispatch('vote/resetUserVoted', {
				voteId,
			});

			Object.keys(questions).forEach((questionId) => {
				this.#store.store.dispatch('vote/clearVotes', {
					questionId,
					voteId,
				});
			});

			return;
		}

		Object.entries(currentUserVotes).forEach(([questionId, answers]) => {
			const answerIds = Object.keys(answers).map(Number);

			this.#store.store.dispatch('vote/updateCurrentUserVotes', {
				questionId,
				answerIds,
			});
		});

		this.#store.store.dispatch('vote/setUserVoted', {
			voteId,
		});
	}

	handleStop(params: LifecycleParams): void
	{
		if (this.#requestFreshSnapshot(params.voteId, params.entityId, params))
		{
			return;
		}

		this.#store.store.dispatch('vote/setVoteCompleted', {
			voteId: params.voteId,
		});
	}

	handleResume(params: LifecycleParams): void
	{
		this.#requestFreshSnapshot(params.voteId, params.entityId, params);
	}

	// The pull of a versioned card carries no whole state: the card is read again instead of being patched.
	// The versions of the pull and the card order the reads, so a read already on the way is not outdated:
	// it is applied if newer than the card, and the application reads once more if it is still behind the pull.
	// A pull that cannot be ordered by versions outdates the reads started before it.
	// A poll without a card in the store is not read: the read would only watch the poll longer.
	#requestFreshSnapshot(voteId: number, entityId: ?number, versions: Versions): boolean
	{
		const revision = this.#store.store.getters['vote/getRevision'](voteId) ?? null;
		const isVersionedPull = isVersion(versions.cycleVersion) && isVersion(versions.stateVersion);
		const isVersionedCard = isVersion(revision?.stateVersion);
		if (!isVersionedPull && !isVersionedCard)
		{
			return false;
		}

		if (isVersionedPull && isVersionedCard && this.#isOutdatedVersion(versions, revision))
		{
			return true;
		}

		if (!this.#hasCard(voteId))
		{
			return true;
		}

		const targetEntityId = Number(entityId) > 0 ? Number(entityId) : revision?.entityId;
		if (!targetEntityId || !this.#requestSnapshot)
		{
			return true;
		}

		const isOrdered = isVersionedPull && isVersionedCard;
		if (!isOrdered)
		{
			this.#store.store.dispatch('vote/invalidateReads', { voteId });
		}
		const stateVersion = isVersionedPull ? versions.stateVersion : null;
		if (this.#store.isCardMounted && !this.#store.isCardMounted(voteId))
		{
			this.#store.markSnapshotStale?.(targetEntityId, voteId, stateVersion);

			return true;
		}
		this.#requestSnapshot(targetEntityId, voteId, stateVersion);

		return true;
	}

	#isOutdatedVersion(versions: Versions, revision: Versions): boolean
	{
		return versions.cycleVersion < revision.cycleVersion
			|| (versions.cycleVersion === revision.cycleVersion && versions.stateVersion <= revision.stateVersion);
	}

	#hasCard(voteId: number): boolean
	{
		return Boolean(this.#store.store.getters['vote/getVoteCollection']?.[voteId]);
	}
}
