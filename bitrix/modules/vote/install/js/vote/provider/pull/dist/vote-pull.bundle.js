/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
(function (exports) {
	'use strict';

	const isVersion = value => Number.isInteger(value) && value >= 0;
	class VotePullHandler {
		#store;
		#requestSnapshot;
		constructor(store) {
			this.#store = store;
			this.#requestSnapshot = store.requestSnapshot ?? null;
		}
		getModuleId() {
			return 'vote';
		}
		handleVoting(params) {
			if (this.#requestFreshSnapshot(params.VOTE_ID, params.entityId, params)) {
				return;
			}
			this.#updateQuestionTotalCounter(params);
			this.#updateAnswer(params);
		}
		#updateQuestionTotalCounter(params) {
			const {
				QUESTIONS: questions,
				COUNTER: totalCounter
			} = params;
			Object.keys(questions).forEach(questionId => {
				this.#store.store.dispatch('vote/updateQuestionTotalCounter', {
					questionId,
					totalCounter
				});
			});
		}
		#updateAnswer(params) {
			const {
				QUESTIONS: questions
			} = params;
			Object.values(questions).forEach(questionData => {
				Object.entries(questionData.ANSWERS).forEach(([answerId, answerData]) => {
					this.#store.store.dispatch('vote/updateAnswer', {
						answerId,
						counter: answerData.COUNTER,
						percent: answerData.PERCENT
					});
				});
			});
		}
		handleUser_vote(params) {
			if (this.#requestFreshSnapshot(params.VOTE_ID, params.entityId, params)) {
				return;
			}
			this.updateCurrentUserVotes(params);
		}
		updateCurrentUserVotes(params) {
			const {
				VOTE_ID: voteId,
				QUESTIONS: questions,
				userAnswerMap: currentUserVotes
			} = params;
			if (Object.keys(currentUserVotes).length === 0) {
				this.#store.store.dispatch('vote/resetUserVoted', {
					voteId
				});
				Object.keys(questions).forEach(questionId => {
					this.#store.store.dispatch('vote/clearVotes', {
						questionId,
						voteId
					});
				});
				return;
			}
			Object.entries(currentUserVotes).forEach(([questionId, answers]) => {
				const answerIds = Object.keys(answers).map(Number);
				this.#store.store.dispatch('vote/updateCurrentUserVotes', {
					questionId,
					answerIds
				});
			});
			this.#store.store.dispatch('vote/setUserVoted', {
				voteId
			});
		}
		handleStop(params) {
			if (this.#requestFreshSnapshot(params.voteId, params.entityId, params)) {
				return;
			}
			this.#store.store.dispatch('vote/setVoteCompleted', {
				voteId: params.voteId
			});
		}
		handleResume(params) {
			this.#requestFreshSnapshot(params.voteId, params.entityId, params);
		}

		// The pull of a versioned card carries no whole state: the card is read again instead of being patched.
		// The versions of the pull and the card order the reads, so a read already on the way is not outdated:
		// it is applied if newer than the card, and the application reads once more if it is still behind the pull.
		// A pull that cannot be ordered by versions outdates the reads started before it.
		// A poll without a card in the store is not read: the read would only watch the poll longer.
		#requestFreshSnapshot(voteId, entityId, versions) {
			const revision = this.#store.store.getters['vote/getRevision'](voteId) ?? null;
			const isVersionedPull = isVersion(versions.cycleVersion) && isVersion(versions.stateVersion);
			const isVersionedCard = isVersion(revision?.stateVersion);
			if (!isVersionedPull && !isVersionedCard) {
				return false;
			}
			if (isVersionedPull && isVersionedCard && this.#isOutdatedVersion(versions, revision)) {
				return true;
			}
			if (!this.#hasCard(voteId)) {
				return true;
			}
			const targetEntityId = Number(entityId) > 0 ? Number(entityId) : revision?.entityId;
			if (!targetEntityId || !this.#requestSnapshot) {
				return true;
			}
			const isOrdered = isVersionedPull && isVersionedCard;
			if (!isOrdered) {
				this.#store.store.dispatch('vote/invalidateReads', {
					voteId
				});
			}
			const stateVersion = isVersionedPull ? versions.stateVersion : null;
			if (this.#store.isCardMounted && !this.#store.isCardMounted(voteId)) {
				this.#store.markSnapshotStale?.(targetEntityId, voteId, stateVersion);
				return true;
			}
			this.#requestSnapshot(targetEntityId, voteId, stateVersion);
			return true;
		}
		#isOutdatedVersion(versions, revision) {
			return versions.cycleVersion < revision.cycleVersion || versions.cycleVersion === revision.cycleVersion && versions.stateVersion <= revision.stateVersion;
		}
		#hasCard(voteId) {
			return Boolean(this.#store.store.getters['vote/getVoteCollection']?.[voteId]);
		}
	}

	exports.VotePullHandler = VotePullHandler;

})(this.BX.Vote.Service = this.BX.Vote.Service || {});
//# sourceMappingURL=vote-pull.bundle.js.map
