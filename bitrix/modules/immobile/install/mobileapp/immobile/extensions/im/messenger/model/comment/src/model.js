/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/comment/model
 */
jn.define('im/messenger/model/comment/model', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');

	const { validate } = require('im/messenger/model/comment/validator');
	const { commentDefaultElement } = require('im/messenger/model/comment/default-element');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('model--comment');

	const LAST_USERS_TO_SHOW = 3;

	/**
	 * @param {Object} store
	 * @param {RestCommentInfo | Array<RestCommentInfo>} payload
	 * @param {CommentsSetCommentsActions} actionName
	 */
	const commitCommentList = (store, payload, actionName) => {
		const rawList = Type.isArray(payload) ? payload : [payload];
		const commentList = rawList.map((comment) => validate(comment));
		if (commentList.length === 0)
		{
			return;
		}

		store.commit('setComments', {
			actionName,
			data: {
				commentList,
			},
		});
	};

	/**
	 *
	 * @type {CommentMessengerModel}
	 */
	const commentModel = {
		namespaced: true,
		state: () => ({
			commentCollection: {},
			countersCollection: {},
		}),

		getters: {
			/**
			 * @function commentModel/getByMessageId
			 * @return {CommentInfoModelState || undefined}
			 */
			getByMessageId: (state) => (messageId) => {
				return clone(state.commentCollection[messageId]);
			},

			/**
			 * @function commentModel/getByDialogId
			 * @return {CommentInfoModelState || undefined}
			 */
			getByDialogId: (state) => (dialogId) => {
				return Object.values(state.commentCollection).find((comment) => {
					return comment.dialogId === dialogId;
				});
			},

			/** @function commentModel/getCommentCounter */
			getCommentCounter: (state) => (payload) => {
				const { channelId, commentChatId } = payload;
				if (!state.countersCollection[channelId])
				{
					return 0;
				}

				return state.countersCollection[channelId][commentChatId] ?? 0;
			},

			/**
			 * @function commentModel/getCommentInfoByCommentChatId
			 * @return {CommentInfoModelState | undefined}
			 */
			getCommentInfoByCommentChatId: (state) => (commentChatId) => {
				return Object.values(state.commentCollection).find((comment) => {
					return comment.chatId === commentChatId;
				});
			},

			/**
			 * @function commentModel/getRelationCommentInfoByCommentChatIdList
			 * @return {Array<RelationCommentInfo>}
			 */
			getRelationCommentInfoByCommentChatIdList: (state, getters, rootState, rootGetters) => (commentChatIdList) => {
				if (!Type.isArrayFilled(commentChatIdList))
				{
					return [];
				}

				/**
				 * @param {number} commentChatId
				 * @return {RelationCommentInfo|null}
				 */
				const createRelationCommentInfoByCommentChatId = (commentChatId) => {
					// The chat of a discussion is created by the server, so an optimistic subscription
					// holds the default zero until the pull event brings the real id. Such an element is
					// the primary key of the row, and a zero one would sit beside the real relation of
					// the same message and win the cold start by the order the rows come out of SQLite.
					if (!Type.isNumber(commentChatId) || commentChatId <= 0)
					{
						return null;
					}

					/** @type {CommentInfoModelState | undefined} */
					const commentInfo = getters.getCommentInfoByCommentChatId(commentChatId);
					if (!commentInfo)
					{
						return null;
					}

					// The parent chat is known only while the post itself is in the messages model.
					// A relation without it would overwrite the stored row with a zero parent, and the
					// cold start would not find it anymore, so such an element is not given to the writer.
					const message = rootGetters['messagesModel/getById'](commentInfo.messageId);
					if (!Type.isNumber(message.chatId) || message.chatId <= 0)
					{
						return null;
					}

					/** @type {RelationCommentInfo} */
					const relationCommentInfo = {
						commentChatId: commentInfo.chatId,
						parentMessageId: commentInfo.messageId,
						parentChatId: message.chatId,
						// unlike the data of the plate, the false here is a state and not an absence of data:
						// leaving it out would keep the previous subscription in the row after unsubscribing
						isUserSubscribed: commentInfo.isUserSubscribed === true,
					};

					// The writer saves the row whole, and a field absent in the payload falls back to
					// the default value of the column. So the data of the plate the element already has
					// travels with the relation - otherwise any pass of the writer would wipe it.
					// A count of zero and an empty list are the default of the element itself, not data.
					if (commentInfo.messageCount > 0)
					{
						relationCommentInfo.messageCount = commentInfo.messageCount;
					}

					// a zero here is data and not a default: deleting the only reply lowers the number to it
					if (Type.isNumber(commentInfo.replyCount))
					{
						relationCommentInfo.replyCount = commentInfo.replyCount;
					}

					if (Type.isArrayFilled(commentInfo.lastUserIds))
					{
						relationCommentInfo.lastUserIds = commentInfo.lastUserIds;
					}

					return relationCommentInfo;
				};

				return commentChatIdList
					.map((commentChatId) => createRelationCommentInfoByCommentChatId(commentChatId))
					.filter((relationCommentInfo) => !Type.isNull(relationCommentInfo))
				;
			},

			/**
			 * @function commentModel/getAllCounters
			 * @param state
			 * @return {number}
			 */
			getAllCounters: (state) => () => {
				let result = 0;

				Object.values(state.countersCollection).forEach((counters) => {
					Object.values(counters).forEach((counter) => {
						result += counter;
					});
				});

				return result;
			},

			/**
			 * @function commentModel/getChannelCounters
			 * @param state
			 * @return {number}
			 */
			getChannelCounters: (state) => (channelId) => {
				let result = 0;
				if (!state.countersCollection[channelId])
				{
					return 0;
				}

				Object.values(state.countersCollection[channelId]).forEach((counters) => {
					result += counters;
				});

				return result;
			},

			/**
			 * @function commentModel/getUnreadPostsCount
			 * @param state
			 * @return {number}
			 */
			getUnreadPostsCount: (state) => (channelId) => {
				let result = 0;
				if (!state.countersCollection[channelId])
				{
					return 0;
				}

				Object.values(state.countersCollection[channelId]).forEach((counters) => {
					if (counters > 0)
					{
						result += 1;
					}
				});

				return result;
			},

			/**
			 * @function commentModel/getChannelCounterCollection
			 * @return {Record<number, number>}
			 */
			getChannelCounterCollection: (state) => (channelId) => {
				if (!state.countersCollection[channelId])
				{
					return {};
				}

				return state.countersCollection[channelId];
			},

			/**
			 * @function commentModel/getPostsCountWithCounters
			 * @return number
			 */
			getPostsCountWithCounters: (state, getters) => (channelId) => {
				const channelCounterCollection = getters.getChannelCounterCollection(channelId);

				if (!channelCounterCollection || !Type.isObject(channelCounterCollection))
				{
					return 0;
				}

				let commentsCounter = 0;

				Object.values(channelCounterCollection).forEach((counter) => {
					commentsCounter += counter > 0 ? 1 : 0;
				});

				return commentsCounter;
			},
		},
		actions: {
			/** @function commentModel/setFromLocalDatabase */
			setFromLocalDatabase: (store, payload) => {
				const { commentList } = payload;
				if (!Type.isArrayFilled(commentList))
				{
					return;
				}

				const normalizedList = commentList.map((comment) => {
					return validate(comment);
				});

				store.commit('setComments', {
					actionName: 'setFromLocalDatabase',
					data: {
						commentList: normalizedList,
					},
				});
			},

			/** @function commentModel/setComments */
			setComments: (store, payload) => {
				commitCommentList(store, payload, 'setComments');
			},

			/**
			 * The same merge as setComments, but for the section of the synchronization: its cells are
			 * written to the local base by the filler of the base, so the writer of the model must not
			 * repeat that write. The writer tells the paths apart by the name of the action.
			 *
			 * @function commentModel/setCommentsFromSync
			 */
			setCommentsFromSync: (store, payload) => {
				commitCommentList(store, payload, 'setCommentsFromSync');
			},

			/** @function commentModel/updateComment */
			updateComment: (store, payload) => {
				if (!store.state.commentCollection[payload.messageId])
				{
					return;
				}

				const commentInfo = clone(store.state.commentCollection[payload.messageId]);
				if (payload.messageCount)
				{
					commentInfo.messageCount = payload.messageCount;
				}

				// a zero is a value of its own here: deleting the only reply lowers the number to it
				if (Type.isNumber(payload.replyCount))
				{
					commentInfo.replyCount = payload.replyCount;
				}

				if (payload.isUserSubscribed)
				{
					commentInfo.isUserSubscribed = payload.isUserSubscribed;
				}

				store.commit('setComments', {
					actionName: 'updateComment',
					data: {
						commentList: [commentInfo],
					},
				});
			},

			/** @function commentModel/setCommentWithCounter */
			setCommentWithCounter: (store, payload) => {
				const comment = validate(payload);

				const { chatCounterMap } = payload;

				if (!store.state.commentCollection[comment.messageId])
				{
					store.commit('setCommentsWithCounters', {
						actionName: 'setCommentWithCounter',
						data: {
							commentList: [comment],
							chatCounterMap,
						},
					});

					return;
				}

				const { newUserId } = payload;
				let currentUsers = [];
				if (Type.isPlainObject(store.state.commentCollection[comment.messageId]))
				{
					currentUsers = clone(store.state.commentCollection[comment.messageId])
						.lastUserIds
					;
				}

				comment.lastUserIds = getNewLastUsers(newUserId, currentUsers);

				store.commit('setCommentsWithCounters', {
					actionName: 'setCommentWithCounter',
					data: {
						commentList: [comment],
						chatCounterMap,
					},
				});
			},

			/** @function commentModel/setComment */
			setComment: (store, payload) => {
				/** @type {CommentInfoModelState} */
				const comment = validate(payload);

				const { newUserId } = payload;

				let currentUsers = [];
				if (Type.isPlainObject(store.state.commentCollection[comment.messageId]))
				{
					currentUsers = clone(store.state.commentCollection[comment.messageId])
						.lastUserIds
					;
				}

				comment.lastUserIds = getNewLastUsers(newUserId, currentUsers);

				store.commit('setComments', {
					actionName: 'setComment',
					data: {
						commentList: [comment],
					},
				});
			},

			/** @function commentModel/setCounters */
			setCounters: (store, payload) => {
				if (!Type.isPlainObject(payload))
				{
					return;
				}

				store.commit('setCounters', {
					actionName: 'setCounters',
					data: {
						chatCounterMap: payload,
					},
				});
			},

			/** @function commentModel/clearAllCounters */
			clearAllCounters: (store, payload) => {
				const affectedChannels = [];
				const affectedComments = [];

				const countersMap = clone(store.state.countersCollection);
				Object.keys(countersMap).forEach((channelChatId) => {
					Object.keys(countersMap[channelChatId]).forEach((commentChatId) => {
						if (countersMap[channelChatId][commentChatId] !== 0)
						{
							affectedChannels.push(channelChatId);
							affectedComments.push(commentChatId);
							countersMap[channelChatId][commentChatId] = 0;
						}
					});
				});

				store.commit('setCounters', {
					actionName: 'clearAllCounters',
					data: {
						affectedComments,
						affectedChannels,
						chatCounterMap: countersMap,
					},
				});
			},

			/** @function commentModel/deleteComments */
			deleteComments: (store, payload) => {
				store.commit('deleteComments', {
					actionName: 'deleteComments',
					data: {},
				});
			},

			/** @function commentModel/deleteChannelCounters */
			deleteChannelCounters: (store, payload) => {
				const { channelId } = payload;
				if (
					!store.state.countersCollection[channelId]
					&& store.getters.getChannelCounters(channelId) === 0
				)
				{
					return;
				}
				const commentChatIdList = Object.keys(store.state.countersCollection[channelId])
					.map((id) => Number(id))
				;

				store.commit('deleteChannelCounters', {
					actionName: 'deleteChannelCounters',
					data: {
						channelId,
						commentChatIdList, // using in mutation handler
					},
				});
			},

			/** @function commentModel/deleteCommentByMessageId */
			deleteCommentByMessageId: (store, payload) => {
				const { messageId, channelChatId } = payload;

				const commentInfo = store.state.commentCollection[messageId];
				if (!commentInfo)
				{
					return;
				}

				store.commit('setCounters', {
					actionName: 'deleteCommentByMessageId',
					data: {
						chatCounterMap: {
							[channelChatId]: {
								[commentInfo.chatId]: 0,
							},
						},
					},
				});

				store.commit('deleteComment', {
					actionName: 'deleteCommentByMessageId',
					data: {
						messageId,
						channelChatId,
						commentDialogId: commentInfo.dialogId,
						commentChatId: commentInfo.chatId,
					},
				});
			},

			/** @function commentModel/subscribe */
			subscribe: (store, payload) => {
				const messageId = payload.messageId;
				const commentInfo = {
					...commentDefaultElement,
					...store.state.commentCollection[messageId],
					isUserSubscribed: true,
					messageId,
				};

				store.commit('setComments', {
					actionName: 'subscribe',
					data: {
						commentList: [commentInfo],
					},
				});
			},

			/** @function commentModel/unsubscribe */
			unsubscribe: (store, payload) => {
				const messageId = payload.messageId;
				const commentInfo = {
					...commentDefaultElement,
					...store.state.commentCollection[messageId],
					isUserSubscribed: false,
					messageId,
				};

				store.commit('setComments', {
					actionName: 'unsubscribe',
					data: {
						commentList: [commentInfo],
					},
				});
			},
			/** @function commentModel/showLoader */
			showLoader: (store, payload) => {
				const messageId = payload.messageId;
				const commentInfo = {
					...commentDefaultElement,
					...store.state.commentCollection[messageId],
					showLoader: true,
					messageId,
				};

				store.commit('setComments', {
					actionName: 'showLoader',
					data: {
						commentList: [commentInfo],
					},
				});
			},
			/** @function commentModel/hideLoader */
			hideLoader: (store, payload) => {
				const messageId = payload.messageId;
				const commentInfo = {
					...commentDefaultElement,
					...store.state.commentCollection[messageId],
					showLoader: false,
					messageId,
				};

				store.commit('setComments', {
					actionName: 'hideLoader',
					data: {
						commentList: [commentInfo],
					},
				});
			},
		},
		mutations: {
			/**
			 *
			 * @param state
			 * @param {MutationPayload<CommentsSetCommentsData, CommentsSetCommentsActions>} payload
			 */
			setComments: (state, payload) => {
				logger.log('commentModel setComments mutation', payload);

				payload.data.commentList.forEach((comment) => {
					state.commentCollection[comment.messageId] = {
						...commentDefaultElement,
						...state.commentCollection[comment.messageId],
						...comment,
					};
				});
			},

			/**
			 *
			 * @param state
			 * @param {MutationPayload<CommentsSetCountersData, CommentsSetCountersActions>} payload
			 */
			setCounters: (state, payload) => {
				logger.log('commentModel setCounters mutation', payload);

				Object.entries(payload.data.chatCounterMap).forEach(([channelChatId, countersMap]) => {
					if (!state.countersCollection[channelChatId])
					{
						state.countersCollection[channelChatId] = {};
					}

					const channelMap = state.countersCollection[channelChatId];
					Object.entries(countersMap).forEach(([commentChatId, counter]) => {
						if (counter === 0)
						{
							delete channelMap[commentChatId];

							return;
						}

						channelMap[commentChatId] = counter;
					});
				});
			},

			setCommentsWithCounters: (state, payload) => {
				logger.log('commentModel setCommentsWithCounters mutation', payload);
				payload.data.commentList.forEach((comment) => {
					state.commentCollection[comment.messageId] = {
						...commentDefaultElement,
						...state.commentCollection[comment.messageId],
						...comment,
					};
				});

				Object.entries(payload.data.chatCounterMap).forEach(([channelChatId, countersMap]) => {
					if (!state.countersCollection[channelChatId])
					{
						state.countersCollection[channelChatId] = {};
					}

					const channelMap = state.countersCollection[channelChatId];
					Object.entries(countersMap).forEach(([commentChatId, counter]) => {
						if (counter === 0)
						{
							delete channelMap[commentChatId];

							return;
						}

						channelMap[commentChatId] = counter;
					});
				});
			},

			deleteComments: (state, payload) => {
				logger.log('commentModel deleteComments mutation', payload);

				state.commentCollection = {};
			},

			/**
			 * @param state
			 * @param {MutationPayload<CommentsDeleteChannelCountersData, CommentsDeleteChannelCountersActions>} payload
			 */
			deleteChannelCounters: (state, payload) => {
				logger.log('commentModel deleteChannelCounters mutation', payload);
				const { channelId } = payload.data;

				state.countersCollection[channelId] = {};
			},

			deleteComment: (state, payload) => {
				logger.log('commentModel deleteComment mutation', payload);
				const { messageId } = payload.data;

				delete state.commentCollection[messageId];
			},
		},
	};

	function getNewLastUsers(newUserId, currentUsers)
	{
		if (currentUsers.includes(newUserId))
		{
			return currentUsers;
		}

		if (currentUsers.length < LAST_USERS_TO_SHOW)
		{
			currentUsers.unshift(newUserId);

			return currentUsers;
		}

		currentUsers.pop();
		currentUsers.unshift(newUserId);

		return currentUsers;
	}

	module.exports = { commentModel };
});
