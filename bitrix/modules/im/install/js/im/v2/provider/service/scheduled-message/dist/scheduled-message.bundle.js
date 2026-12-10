/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_const, im_v2_lib_logger, im_v2_lib_rest, im_v2_lib_uuid) {
	'use strict';

	class ScheduledMessageError extends Error {
		code;
		constructor(code) {
			super(`ScheduledMessage: ${code}`);
			this.code = code;
		}
	}

	const PAGE_LIMIT = 50;
	const PRESENCE_LIMIT = 1;
	const ISO_STRING_END_OF_SECONDS = 19;
	const RFC3339_UTC_OFFSET = '+00:00';
	const dropMillisecondsAndZuluSuffix = isoString => {
		return isoString.slice(0, ISO_STRING_END_OF_SECONDS);
	};
	const toRfc3339ExactlyAsServerParsesIt = utcSeconds => {
		const isoString = new Date(utcSeconds * 1000).toISOString();
		return `${dropMillisecondsAndZuluSuffix(isoString)}${RFC3339_UTC_OFFSET}`;
	};
	class ScheduledMessageService {
		#paginationByChatId = new Map();
		async create(draft) {
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: create', draft);
			const {
				scheduledMessage
			} = await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageCreate, {
				fields: {
					chatId: String(draft.chatId),
					uuid: draft.uuid,
					message: draft.message,
					sendAt: toRfc3339ExactlyAsServerParsesIt(draft.sendAt)
				},
				actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
			}, 'create');
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/add', {
				chatId: scheduledMessage.chatId,
				scheduledMessage
			});
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/setPresence', {
				chatId: scheduledMessage.chatId,
				hasScheduled: true
			});
			return scheduledMessage;
		}
		async refreshPresence(chatId) {
			try {
				const {
					scheduledMessages
				} = await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageGetList, {
					chatId,
					limit: PRESENCE_LIMIT
				}, 'refreshPresence');
				await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/setPresence', {
					chatId,
					hasScheduled: scheduledMessages.length > 0
				});
			} catch (error) {
				im_v2_lib_logger.Logger.warn('ScheduledMessageService: refreshPresence failed, the last known value stays', error);
			}
		}
		async refreshPresenceAfterRemoval(chatId) {
			const hasLoadedItems = im_v2_application_core.Core.getStore().getters['scheduledMessages/get'](chatId).length > 0;
			if (hasLoadedItems) {
				return;
			}
			await this.refreshPresence(chatId);
		}
		async loadFirstPage(chatId) {
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: loadFirstPage', chatId);
			const pagination = this.#getPagination(chatId);
			pagination.hasNextPage = true;
			pagination.nextCursor = null;
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/clearChat', {
				chatId
			});
			await this.#loadPage(chatId, null);
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/setPresence', {
				chatId,
				hasScheduled: im_v2_application_core.Core.getStore().getters['scheduledMessages/get'](chatId).length > 0
			});
		}
		async loadNextPage(chatId) {
			const pagination = this.#getPagination(chatId);
			if (!pagination.hasNextPage || pagination.isLoadingNextPage) {
				return;
			}
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: loadNextPage', chatId);
			pagination.isLoadingNextPage = true;
			try {
				await this.#loadPage(chatId, pagination.nextCursor);
			} finally {
				pagination.isLoadingNextPage = false;
			}
		}
		hasNextPage(chatId) {
			return this.#getPagination(chatId).hasNextPage;
		}
		async sendNow(chatId, id) {
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: sendNow', id);
			const {
				messageId
			} = await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageSendNow, {
				id,
				actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
			}, 'sendNow', chatId);
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/delete', {
				chatId,
				id
			});
			void this.refreshPresenceAfterRemoval(chatId);
			return messageId;
		}
		async updateText(chatId, id, message) {
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: updateText', id);
			const {
				scheduledMessage
			} = await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageUpdate, {
				id,
				fields: {
					message
				},
				actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
			}, 'updateText', chatId);
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/update', {
				chatId,
				scheduledMessage
			});
			return scheduledMessage;
		}
		async reschedule(chatId, id, sendAt) {
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: reschedule', id, sendAt);
			const {
				scheduledMessage
			} = await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageReschedule, {
				id,
				sendAt: toRfc3339ExactlyAsServerParsesIt(sendAt),
				actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
			}, 'reschedule', chatId);
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/update', {
				chatId,
				scheduledMessage
			});
			return scheduledMessage;
		}
		async delete(chatId, id) {
			im_v2_lib_logger.Logger.warn('ScheduledMessageService: delete', id);
			await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageDelete, {
				id,
				actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
			}, 'delete', chatId);
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/delete', {
				chatId,
				id
			});
			void this.refreshPresenceAfterRemoval(chatId);
		}
		async #loadPage(chatId, cursor) {
			const data = {
				chatId,
				limit: PAGE_LIMIT
			};
			if (cursor) {
				data.cursor = cursor;
			}
			const {
				lastCursor,
				scheduledMessages
			} = await this.#run(im_v2_const.RestMethod.imV2ScheduledMessageGetList, data, 'getList');
			const pagination = this.#getPagination(chatId);
			pagination.hasNextPage = lastCursor !== null;
			pagination.nextCursor = lastCursor ? {
				sendAt: lastCursor.sendAt,
				scheduledMessageId: String(lastCursor.scheduledMessageId)
			} : null;
			await im_v2_application_core.Core.getStore().dispatch('scheduledMessages/setPage', {
				chatId,
				scheduledMessages
			});
		}
		#getPagination(chatId) {
			const pagination = this.#paginationByChatId.get(chatId) ?? {
				hasNextPage: true,
				isLoadingNextPage: false,
				nextCursor: null
			};
			this.#paginationByChatId.set(chatId, pagination);
			return pagination;
		}
		async #run(method, data, operation, chatId = null) {
			try {
				return await im_v2_lib_rest.runAction(method, {
					data
				});
			} catch (errors) {
				const [error] = errors ?? [];
				const code = String(error?.code ?? '');
				console.error(`ScheduledMessageService: ${operation} error:`, error);
				if (code === im_v2_const.ErrorCode.scheduledMessage.notFound && chatId !== null) {
					await this.loadFirstPage(chatId).catch(() => {});
				}
				throw new ScheduledMessageError(code);
			}
		}
	}

	exports.ScheduledMessageError = ScheduledMessageError;
	exports.ScheduledMessageService = ScheduledMessageService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=scheduled-message.bundle.js.map
