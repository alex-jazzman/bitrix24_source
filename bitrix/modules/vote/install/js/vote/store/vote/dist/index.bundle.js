/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
(function (exports, im_v2_model, main_core) {
	'use strict';

	const isVersion = value => Number.isInteger(value) && value >= 0;
	const voteFieldsConfig = [{
		fieldName: 'voteId',
		targetFieldName: 'id',
		checkFunction: main_core.Type.isNumber
	}, {
		fieldName: 'questions',
		targetFieldName: 'questions',
		checkFunction: main_core.Type.isObject,
		formatFunction: target => {
			return Object.keys(target).map(id => im_v2_model.convertToNumber(id));
		}
	}, {
		fieldName: 'anonymity',
		targetFieldName: 'isAnonymous',
		checkFunction: main_core.Type.isNumber,
		formatFunction: target => {
			return target === 2;
		}
	}, {
		fieldName: 'canEdit',
		targetFieldName: 'canEdit',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'isAuthor',
		targetFieldName: 'isAuthor',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'isVoted',
		targetFieldName: 'isVoted',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'canVote',
		targetFieldName: 'canVote',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'canRevote',
		targetFieldName: 'canRevoke',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'isFinished',
		targetFieldName: 'isCompleted',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'resultUrl',
		targetFieldName: 'resultUrl',
		checkFunction: main_core.Type.isString
	}, {
		fieldName: 'allowOwnAnswer',
		targetFieldName: 'allowOwnAnswer',
		checkFunction: main_core.Type.isBoolean
	}, {
		fieldName: 'deadline',
		targetFieldName: 'deadline',
		checkFunction: main_core.Type.isStringFilled
	}, {
		fieldName: 'cycleVersion',
		targetFieldName: 'cycleVersion',
		checkFunction: isVersion
	}, {
		fieldName: 'stateVersion',
		targetFieldName: 'stateVersion',
		checkFunction: isVersion
	}, {
		fieldName: 'lifecycleEnabled',
		targetFieldName: 'lifecycleEnabled',
		checkFunction: main_core.Type.isBoolean
	}];
	const questionFieldsConfig = [{
		fieldName: 'id',
		targetFieldName: 'id',
		checkFunction: main_core.Type.isString,
		formatFunction: im_v2_model.convertToNumber
	}, {
		fieldName: 'answers',
		targetFieldName: 'answers',
		checkFunction: main_core.Type.isObject,
		formatFunction: target => {
			return Object.keys(target).map(id => im_v2_model.convertToNumber(id));
		}
	}, {
		fieldName: 'question',
		targetFieldName: 'text',
		checkFunction: main_core.Type.isString
	}, {
		fieldName: 'fieldType',
		targetFieldName: 'isMultiple',
		checkFunction: main_core.Type.isString,
		formatFunction: target => target === '1'
	}, {
		fieldName: 'counter',
		targetFieldName: 'totalCounter',
		checkFunction: im_v2_model.isNumberOrString,
		formatFunction: im_v2_model.convertToNumber
	}];
	const answerFieldsConfig = [{
		fieldName: 'id',
		targetFieldName: 'id',
		checkFunction: main_core.Type.isString,
		formatFunction: im_v2_model.convertToNumber
	}, {
		fieldName: 'message',
		targetFieldName: 'text',
		checkFunction: main_core.Type.isString
	}, {
		fieldName: 'counter',
		targetFieldName: 'counter',
		checkFunction: im_v2_model.isNumberOrString,
		formatFunction: im_v2_model.convertToNumber
	}, {
		fieldName: 'percent',
		targetFieldName: 'percent',
		checkFunction: main_core.Type.isNumber
	}];

	const SnapshotKind = Object.freeze({
		read: 'read',
		mutation: 'mutation'
	});
	const SnapshotStatus = Object.freeze({
		applied: 'applied',
		dropped: 'dropped',
		reload: 'reload'
	});
	const getSnapshotVersions = attach => {
		const {
			cycleVersion,
			stateVersion,
			lifecycleEnabled
		} = attach;
		if (!isVersion(cycleVersion) || !isVersion(stateVersion)) {
			return null;
		}
		return {
			cycleVersion,
			stateVersion,
			lifecycleEnabled: lifecycleEnabled === true
		};
	};
	const isVersionedRevision = revision => isVersion(revision?.stateVersion);
	// A mode switch and a committed change start a new epoch: the reads started before them are outdated.
	const acceptRevision = source => {
		const {
			attach,
			revision,
			versions,
			requestEpoch,
			requestId,
			epochShift
		} = source;
		const entityId = Number(attach.entityId);
		return {
			entityId: entityId > 0 ? entityId : revision?.entityId ?? 0,
			cycleVersion: versions?.cycleVersion ?? null,
			stateVersion: versions?.stateVersion ?? null,
			lifecycleEnabled: versions?.lifecycleEnabled ?? null,
			requestEpoch: Math.max(revision?.requestEpoch ?? 0, requestEpoch) + epochShift,
			requestId: Math.max(revision?.requestId ?? 0, requestId)
		};
	};
	// A read only gives the lower bound of its data, so a read started before a barrier is never trusted.
	const checkSnapshot = check => {
		const {
			revision,
			versions,
			requestEpoch,
			requestId,
			kind,
			isStoredCompleted,
			isFinished
		} = check;
		if (!versions) {
			return isVersionedRevision(revision) ? SnapshotStatus.reload : SnapshotStatus.applied;
		}
		if (!revision) {
			return SnapshotStatus.applied;
		}
		const isOldEpoch = requestEpoch < revision.requestEpoch;
		if (kind === SnapshotKind.read && isOldEpoch) {
			return SnapshotStatus.dropped;
		}
		if (!isVersionedRevision(revision)) {
			return SnapshotStatus.applied;
		}
		if (versions.stateVersion < revision.stateVersion || versions.cycleVersion < revision.cycleVersion) {
			return SnapshotStatus.dropped;
		}
		if (versions.stateVersion > revision.stateVersion) {
			return SnapshotStatus.applied;
		}

		// The same revision cannot reopen a poll whose deadline has passed meanwhile.
		const isReopening = isStoredCompleted && !isFinished;
		if (isOldEpoch || requestId <= revision.requestId || isReopening) {
			return SnapshotStatus.dropped;
		}
		return SnapshotStatus.applied;
	};

	/* eslint-disable no-param-reassign */
	const VoteModel = {
		state: {
			currentUserVotes: {},
			voteCollection: {},
			questionCollection: {},
			answerCollection: {},
			revisionCollection: {},
			now: 0
		},
		getVoteState() {
			return {
				id: '',
				questions: [],
				isAnonymous: false,
				isAuthor: false,
				isVoted: false,
				isLoading: false,
				canEdit: false,
				canVote: false,
				canRevoke: false,
				isCompleted: false,
				resultUrl: '',
				allowOwnAnswer: false,
				deadline: null,
				cycleVersion: null,
				stateVersion: null,
				lifecycleEnabled: null
			};
		},
		getQuestionState() {
			return {
				id: '',
				text: '',
				answers: [],
				isMultiple: false,
				totalCounter: 0
			};
		},
		getAnswerState() {
			return {
				id: '',
				text: '',
				counter: 0,
				percent: 0
			};
		},
		getters: {
			/** @function vote/hasCurrentUserVote */
			hasCurrentUserVote: state => (questionId, answerId) => {
				return state.currentUserVotes[questionId] && state.currentUserVotes[questionId].includes(answerId);
			},
			/** @function vote/getCurrentUserVotes */
			getCurrentUserVotes: state => {
				return state.currentUserVotes;
			},
			/** @function vote/getVoteCollection */
			getVoteCollection: state => {
				return state.voteCollection;
			},
			/** @function vote/getQuestionCollection */
			getQuestionCollection: state => {
				return state.questionCollection;
			},
			/** @function vote/getAnswerCollection */
			getAnswerCollection: state => {
				return state.answerCollection;
			},
			/** @function vote/getNow */
			getNow: state => {
				return state.now;
			},
			/** @function vote/getRevision */
			getRevision: state => voteId => {
				return state.revisionCollection?.[voteId] ?? null;
			},
			/** @function vote/getRequestEpoch */
			getRequestEpoch: state => voteId => {
				return state.revisionCollection?.[voteId]?.requestEpoch ?? 0;
			}
		},
		actions: {
			/** @function vote/setCurrentUserVotes */
			setCurrentUserVotes: (store, payload) => {
				const formattedVotes = {};
				Object.entries(payload).forEach(([questionId, answers]) => {
					formattedVotes[questionId] = Object.keys(answers).map(answerId => Number(answerId));
				});
				store.commit('setCurrentUserVotes', formattedVotes);
			},
			/** @function vote/clearVotes */
			clearVotes: (store, {
				questionId,
				voteId
			}) => {
				if (store.state.currentUserVotes[questionId]) {
					store.commit('clearVotes', {
						questionId,
						voteId
					});
				}
			},
			/** @function vote/resetUserVoted */
			resetUserVoted: (store, {
				voteId
			}) => {
				if (store.state.voteCollection[voteId]) {
					store.commit('resetUserVoted', {
						voteId
					});
				}
			},
			/** @function vote/addVote */
			addVote: (store, payload) => {
				store.commit('addVote', {
					...VoteModel.getVoteState(),
					...VoteModel.formatVoteFields(payload)
				});
			},
			/** @function vote/addQuestion */
			addQuestion: (store, payload) => {
				const question = Object.values(payload)[0];
				store.commit('addQuestion', {
					...VoteModel.getQuestionState(),
					...VoteModel.formatQuestionFields(question)
				});
			},
			/** @function vote/updateQuestionTotalCounter */
			updateQuestionTotalCounter: (store, payload) => {
				if (!store.state.questionCollection[payload.questionId]) {
					return;
				}
				store.commit('updateQuestionTotalCounter', payload);
			},
			/** @function vote/addAnswer */
			addAnswer: (store, payload) => {
				const question = Object.values(payload)[0];
				Object.values(question.ANSWERS).forEach(answer => {
					store.commit('addAnswer', {
						...VoteModel.getAnswerState(),
						...VoteModel.formatAnswerFields(answer)
					});
				});
			},
			/** @function vote/updateAnswer */
			updateAnswer: (store, payload) => {
				store.commit('updateAnswer', payload);
			},
			/** @function vote/updateCurrentUserVotes */
			updateCurrentUserVotes: (store, payload) => {
				store.commit('updateCurrentUserVotes', payload);
			},
			/** @function vote/setUserVoted */
			setUserVoted: (store, payload) => {
				store.commit('setUserVoted', payload);
			},
			/** @function vote/setVoteCompleted */
			setVoteCompleted: (store, payload) => {
				store.commit('setVoteCompleted', payload);
			},
			/** @function vote/resetVoteCompleted */
			resetVoteCompleted: (store, payload) => {
				store.commit('resetVoteCompleted', payload);
			},
			/** @function vote/setLoadingStatus */
			setLoadingStatus: (store, payload) => {
				store.commit('setLoadingStatus', payload);
			},
			/** @function vote/setNow */
			setNow: (store, now) => {
				store.commit('setNow', now);
			},
			/** @function vote/applySnapshot */
			applySnapshot: (store, payload) => {
				const {
					attach,
					requestEpoch = 0,
					requestId = 0,
					kind = SnapshotKind.read,
					barrier = false
				} = payload;
				const vote = {
					...VoteModel.getVoteState(),
					...VoteModel.formatVoteFields(attach)
				};
				const voteId = vote.id === '' ? null : vote.id;
				const revision = voteId === null ? null : store.state.revisionCollection?.[voteId] ?? null;
				const versions = getSnapshotVersions(attach);
				const status = checkSnapshot({
					revision,
					versions,
					isStoredCompleted: store.state.voteCollection[voteId]?.isCompleted === true,
					isFinished: vote.isCompleted,
					requestEpoch,
					requestId,
					kind
				});
				if (status !== SnapshotStatus.applied) {
					if (barrier && voteId !== null) {
						store.commit('invalidateReads', voteId);
					}
					return {
						status,
						voteId,
						isModeChanged: false
					};
				}
				const isModeChanged = Boolean(versions) && isVersionedRevision(revision) && revision.lifecycleEnabled !== versions.lifecycleEnabled;
				store.commit('applySnapshot', {
					vote,
					...VoteModel.formatSnapshotQuestions(attach, Boolean(versions)),
					revision: voteId === null ? null : acceptRevision({
						attach,
						revision,
						versions,
						requestEpoch,
						requestId,
						epochShift: Number(isModeChanged) + Number(barrier)
					})
				});
				return {
					status,
					voteId,
					isModeChanged
				};
			},
			/** @function vote/invalidateReads */
			invalidateReads: (store, {
				voteId
			}) => {
				store.commit('invalidateReads', voteId);
			}
		},
		mutations: {
			setCurrentUserVotes: (state, payload) => {
				Object.entries(payload).forEach(([questionId, answerIds]) => {
					state.currentUserVotes[questionId] = answerIds;
				});
			},
			updateCurrentUserVotes: (state, {
				questionId,
				answerIds
			}) => {
				state.currentUserVotes[questionId] = answerIds;
			},
			addVote: (state, payload) => {
				state.voteCollection[payload.id] = payload;
			},
			addQuestion: (state, payload) => {
				state.questionCollection[payload.id] = payload;
			},
			updateQuestionTotalCounter: (state, {
				questionId,
				totalCounter
			}) => {
				state.questionCollection[questionId].totalCounter = totalCounter;
			},
			addAnswer: (state, payload) => {
				state.answerCollection[payload.id] = payload;
			},
			updateAnswer: (state, payload) => {
				if (state.answerCollection[payload.answerId]) {
					state.answerCollection[payload.answerId].percent = payload.percent;
					state.answerCollection[payload.answerId].counter = payload.counter;
				}
			},
			clearVotes: (state, payload) => {
				state.currentUserVotes[payload.questionId] = [];
			},
			setUserVoted: (state, payload) => {
				state.voteCollection[payload.voteId].isVoted = true;
			},
			resetUserVoted: (state, payload) => {
				state.voteCollection[payload.voteId].isVoted = false;
			},
			setVoteCompleted: (state, payload) => {
				state.voteCollection[payload.voteId].isCompleted = true;
			},
			resetVoteCompleted: (state, payload) => {
				state.voteCollection[payload.voteId].isCompleted = false;
			},
			setLoadingStatus: (state, payload) => {
				const {
					voteId,
					isLoading
				} = payload;
				if (state.voteCollection[voteId]) {
					state.voteCollection[voteId].isLoading = isLoading;
				}
			},
			setNow: (state, now) => {
				state.now = now;
			},
			applySnapshot: (state, {
				vote,
				questions,
				answers,
				userVotes,
				revision
			}) => {
				state.voteCollection[vote.id] = vote;
				questions.forEach(question => {
					state.questionCollection[question.id] = question;
				});
				answers.forEach(answer => {
					state.answerCollection[answer.id] = answer;
				});
				Object.entries(userVotes).forEach(([questionId, answerIds]) => {
					state.currentUserVotes[questionId] = answerIds;
				});
				if (revision) {
					VoteModel.getRevisionCollection(state)[vote.id] = revision;
				}
			},
			invalidateReads: (state, voteId) => {
				const revisions = VoteModel.getRevisionCollection(state);
				revisions[voteId] = {
					entityId: 0,
					cycleVersion: null,
					stateVersion: null,
					lifecycleEnabled: null,
					requestId: 0,
					...revisions[voteId],
					requestEpoch: (revisions[voteId]?.requestEpoch ?? 0) + 1
				};
			}
		},
		// A store may be created with a state of its own, made before the revisions.
		getRevisionCollection(state) {
			if (!state.revisionCollection) {
				state.revisionCollection = {};
			}
			return state.revisionCollection;
		},
		// A versioned card holds the whole personal map: a question without an answer of the user is cleared.
		formatSnapshotQuestions(attach, isVersioned) {
			const questions = [];
			const answers = [];
			const userVotes = {};
			const userAnswerMap = attach.userAnswerMap ?? {};
			Object.entries(userAnswerMap).forEach(([questionId, userAnswers]) => {
				userVotes[questionId] = Object.keys(userAnswers).map(answerId => Number(answerId));
			});
			Object.entries(attach.QUESTIONS ?? {}).forEach(([questionId, question]) => {
				questions.push({
					...VoteModel.getQuestionState(),
					...VoteModel.formatQuestionFields(question)
				});
				Object.values(question.ANSWERS ?? {}).forEach(answer => {
					answers.push({
						...VoteModel.getAnswerState(),
						...VoteModel.formatAnswerFields(answer)
					});
				});
				if (isVersioned && !userVotes[questionId]) {
					userVotes[questionId] = [];
				}
			});
			return {
				questions,
				answers,
				userVotes
			};
		},
		formatVoteFields(fields) {
			return im_v2_model.formatFieldsWithConfig(fields, voteFieldsConfig);
		},
		formatQuestionFields(fields) {
			return im_v2_model.formatFieldsWithConfig(fields, questionFieldsConfig);
		},
		formatAnswerFields(fields) {
			return im_v2_model.formatFieldsWithConfig(fields, answerFieldsConfig);
		}
	};

	exports.SnapshotKind = SnapshotKind;
	exports.SnapshotStatus = SnapshotStatus;
	exports.VoteModel = VoteModel;

})(this.BX.Vote.Store = this.BX.Vote.Store || {}, BX.Messenger.v2.Model, BX);
//# sourceMappingURL=index.bundle.js.map
