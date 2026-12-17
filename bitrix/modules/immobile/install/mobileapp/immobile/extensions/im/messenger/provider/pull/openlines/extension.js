/**
 * @module im/messenger/provider/pull/openlines
 */
jn.define('im/messenger/provider/pull/openlines', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenlineStatus } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { Feature } = require('im/messenger/lib/feature');
	const { OpenlineHelper } = require('im/messenger/lib/helper');
	const { BasePullHandler } = require('im/messenger/provider/pull/base');

	const CrmLinkKeyByIdField = Object.freeze({
		leadId: 'lead',
		dealId: 'deal',
		contactId: 'contact',
		companyId: 'company',
	});

	/** @type {OpenlinesCrm} */
	const CrmDefaultBlock = Object.freeze({
		crmEnabled: false,
		crmEntityType: '',
		crmEntityId: 0,
		leadId: 0,
		companyId: 0,
		contactId: 0,
		dealId: 0,
		links: Object.freeze({}),
	});

	/**
	 * @class OpenlinesPullHandler
	 */
	class OpenlinesPullHandler extends BasePullHandler
	{
		constructor()
		{
			super({ logger: getLoggerWithContext('pull-handler--openlines', OpenlinesPullHandler) });
		}

		getModuleId()
		{
			return 'imopenlines';
		}

		/**
		 * @param {UpdateSessionStatusPullHandlerParams} params
		 * @param {PullExtraParams} extra
		 * @return {Promise<void>}
		 */
		async handleUpdateSessionStatus(params, extra)
		{
			if (this.interceptEvent(extra) || !Feature.isOpenlinesInMessengerAvailable)
			{
				return;
			}

			this.logger.info('handleUpdateSessionStatus params:', params, extra);

			// The session of the legacy WebView chat is written as the server sends it.
			if (!Feature.isOpenlinesNativeDialogAvailable)
			{
				await this.store.dispatch('dialoguesModel/openlinesModel/set', [params.session]);

				return;
			}

			// The server sends an empty array instead of an absent session.
			const { session } = params;
			if (!Type.isPlainObject(session))
			{
				return;
			}

			const chatId = Number(session.chatId ?? params.chatId);
			if (Number.isNaN(chatId) || chatId <= 0)
			{
				return;
			}

			// The finalizer takes the session out before the chat: the event must not bring it back in between.
			if (serviceLocator.get('openline-service')?.isLateFinalizedChatEvent(chatId, session) === true)
			{
				return;
			}

			// A late event must not bring back the session of a chat already taken out of the store.
			const local = this.store.getters['dialoguesModel/openlinesModel/getSession'](chatId);
			if (!local && !this.store.getters['dialoguesModel/getByChatId'](chatId))
			{
				return;
			}

			const { isClosed, isDerived } = OpenlineHelper.resolveSessionClosed(session, local);
			const confirmedFields = Object.keys(session).filter((field) => {
				return field !== 'isClosedForOperator' && field !== 'isClosed';
			});
			// A closing kept from the local state is not the server value and must stay open to the rollback.
			const isClosedFromServer = 'isClosed' in session || session.isClosedForOperator === true;
			if (isClosedFromServer && !isDerived)
			{
				confirmedFields.push('isClosed');
			}

			this.#markServerConfirmed(chatId, confirmedFields);

			await this.store.dispatch('dialoguesModel/openlinesModel/set', [{ ...session, chatId, isClosed }]);
		}

		/**
		 * @param {UpdateSilentModePullHandlerParams} params
		 * @param {PullExtraParams} extra
		 * @return {Promise<void>}
		 */
		async handleUpdateSilentMode(params, extra)
		{
			if (!this.#canHandle(extra))
			{
				return;
			}

			this.logger.info('handleUpdateSilentMode params:', params, extra);

			const silentMode = this.#normalizeSilentMode(params.silentMode);
			if (silentMode === null)
			{
				return;
			}

			const chatId = this.#resolveChatId(params);
			if (chatId === 0)
			{
				return;
			}

			await this.store.dispatch('dialoguesModel/openlinesModel/update', {
				chatId,
				fields: { silentMode },
			});
		}

		/**
		 * @param {UpdateCrmPullHandlerParams} params
		 * @param {PullExtraParams} extra
		 * @return {Promise<void>}
		 */
		async handleUpdateCrm(params, extra)
		{
			if (!this.#canHandle(extra))
			{
				return;
			}

			this.logger.info('handleUpdateCrm params:', params, extra);

			if (!Type.isPlainObject(params.crm))
			{
				return;
			}

			const chatId = this.#resolveChatId(params);
			if (chatId === 0)
			{
				return;
			}

			const currentCrm = this.store.getters['dialoguesModel/openlinesModel/getCrm'](chatId);

			// The model replaces crm as a whole, and the event carries only the changed keys.
			await this.store.dispatch('dialoguesModel/openlinesModel/update', {
				chatId,
				fields: { crm: this.#mergeCrm(currentCrm, params.crm) },
			});
		}

		/**
		 * @param {UpdateConnectorPullHandlerParams} params
		 * @param {PullExtraParams} extra
		 * @return {Promise<void>}
		 */
		async handleUpdateConnector(params, extra)
		{
			if (!this.#canHandle(extra))
			{
				return;
			}

			this.logger.info('handleUpdateConnector params:', params, extra);

			const lineId = Number(params.connector?.lineId ?? 0);
			if (Number.isNaN(lineId) || lineId <= 0)
			{
				return;
			}

			const chatId = this.#resolveChatId(params);
			if (chatId === 0)
			{
				return;
			}

			if (serviceLocator.get('openline-service')?.isLateFinalizedChatEvent(chatId, null) === true)
			{
				return;
			}

			// The line of an unknown session comes with the next load of the chat.
			const session = this.store.getters['dialoguesModel/openlinesModel/getSession'](chatId);
			if (!session || session.lineId === lineId)
			{
				return;
			}

			// The event has no line name: a name unknown here is cleared, so the previous line is not shown.
			await this.store.dispatch('dialoguesModel/openlinesModel/update', {
				chatId,
				fields: {
					lineId,
					queueId: lineId,
					lineName: this.store.getters['dialoguesModel/openlinesModel/findLineName'](lineId),
				},
			});
		}

		/**
		 * @param {LinesAnswerPullHandlerParams} params
		 * @param {PullExtraParams} extra
		 * @return {Promise<void>}
		 */
		async handleLinesAnswer(params, extra)
		{
			if (!this.#canHandle(extra))
			{
				return;
			}

			this.logger.info('handleLinesAnswer params:', params, extra);

			const chatId = this.#resolveChatId(params);
			if (chatId === 0)
			{
				return;
			}

			this.#markServerConfirmed(chatId, ['status', 'operatorId']);

			// The event is sent only to the operator who answered.
			await this.store.dispatch('dialoguesModel/openlinesModel/update', {
				chatId,
				fields: {
					status: OpenlineStatus.work,
					operatorId: serviceLocator.get('core').getUserId(),
				},
			});
		}

		/**
		 * @param {number} chatId
		 * @param {Array<OpenlineServerConfirmedField>} fields
		 */
		#markServerConfirmed(chatId, fields)
		{
			// The service registers itself when its extension is loaded, so it may be absent here.
			serviceLocator.get('openline-service')?.markServerConfirmed(chatId, fields);
		}

		/**
		 * The events of the session state are taken only by the native chat: the legacy WebView chat
		 * reads them itself.
		 *
		 * @param {PullExtraParams} extra
		 * @return {boolean}
		 */
		#canHandle(extra)
		{
			return !this.interceptEvent(extra)
				&& Feature.isOpenlinesInMessengerAvailable
				&& Feature.isOpenlinesNativeDialogAvailable
			;
		}

		/**
		 * @param {{ chatId?: number | string, dialogId?: string }} params
		 * @return {number}
		 */
		#resolveChatId(params)
		{
			const chatId = Number(params.chatId);
			if (chatId > 0)
			{
				return chatId;
			}

			return this.store.getters['dialoguesModel/getById'](params.dialogId)?.chatId ?? 0;
		}

		/**
		 * @param {OpenlinesCrm | null} current
		 * @param {Partial<OpenlinesCrm>} patch
		 * @return {OpenlinesCrm}
		 */
		#mergeCrm(current, patch)
		{
			const base = current ?? CrmDefaultBlock;
			const crmEnabled = patch.crmEnabled ?? base.crmEnabled;
			// CRM disabled by the event or already disabled keeps no links.
			const links = crmEnabled !== false && Type.isPlainObject(base.links) ? { ...base.links } : {};
			Object.entries(CrmLinkKeyByIdField).forEach(([idField, linkKey]) => {
				if (idField in patch && patch[idField] !== base[idField])
				{
					delete links[linkKey];
				}
			});

			if (crmEnabled !== false && Type.isPlainObject(patch.links))
			{
				Object.assign(links, patch.links);
			}

			return {
				...base,
				...patch,
				links,
			};
		}

		/**
		 * @param {boolean | 'Y' | 'N' | unknown} value
		 * @return {boolean | null}
		 */
		#normalizeSilentMode(value)
		{
			if (value === true || value === 'Y')
			{
				return true;
			}

			if (value === false || value === 'N')
			{
				return false;
			}

			return null;
		}
	}

	module.exports = {
		OpenlinesPullHandler,
	};
});
