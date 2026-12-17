/**
 * @module im/messenger/controller/sidebar-v2/controller/openline/src/session-card
 */
jn.define('im/messenger/controller/sidebar-v2/controller/openline/src/session-card', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenlineStatus } = require('im/messenger/const');

	const SessionCardLocKey = Object.freeze({
		sessionTitle: 'IMMOBILE_SIDEBAR_OPENLINE_SESSION_TITLE',
		operator: 'IMMOBILE_SIDEBAR_OPENLINE_OPERATOR',
		line: 'IMMOBILE_SIDEBAR_OPENLINE_LINE',
		source: 'IMMOBILE_SIDEBAR_OPENLINE_SOURCE',
	});

	const StatusLocKey = Object.freeze({
		[OpenlineStatus.new]: 'IMMOBILE_SIDEBAR_OPENLINE_STATUS_NEW',
		[OpenlineStatus.work]: 'IMMOBILE_SIDEBAR_OPENLINE_STATUS_WORK',
		[OpenlineStatus.answered]: 'IMMOBILE_SIDEBAR_OPENLINE_STATUS_ANSWERED',
	});

	/**
	 * @param {unknown} value
	 * @return {string}
	 */
	const trim = (value) => (Type.isString(value) ? value.trim() : '');

	/**
	 * @param {OpenlinesSessionModelState} session
	 * @return {SidebarOpenlineSessionRow}
	 */
	const buildStatusRow = (session) => ({
		id: 'status',
		titleLocKey: SessionCardLocKey.sessionTitle,
		titleLocReplacements: { '#ID#': String(session.id) },
		valueLocKey: StatusLocKey[session.status] ?? StatusLocKey[OpenlineStatus.new],
		value: '',
	});

	/**
	 * @param {SidebarOpenlineSessionRowId} id
	 * @param {string} titleLocKey
	 * @param {string} value
	 * @return {SidebarOpenlineSessionRow}
	 */
	const buildValueRow = (id, titleLocKey, value) => ({
		id,
		titleLocKey,
		titleLocReplacements: null,
		valueLocKey: null,
		value,
	});

	/**
	 * Rows of the client session card in the openline sidebar: what to show, not how.
	 */
	class OpenlineSessionCard
	{
		/**
		 * @param {OpenlinesSessionModelState|null} session
		 * @param {string} operatorName
		 * @return {Array<SidebarOpenlineSessionRow>}
		 */
		static buildRows(session, operatorName)
		{
			if (!Type.isPlainObject(session) || !Type.isNumber(session.id) || session.id <= 0)
			{
				return [];
			}

			const rows = [buildStatusRow(session)];

			const operator = trim(operatorName);
			if (session.operatorId > 0 && operator !== '')
			{
				rows.push(buildValueRow('operator', SessionCardLocKey.operator, operator));
			}

			const line = trim(session.lineName);
			if (line !== '')
			{
				rows.push(buildValueRow('line', SessionCardLocKey.line, line));
			}

			const source = trim(session.connectorName) || trim(session.connectorId);
			if (source !== '')
			{
				rows.push(buildValueRow('source', SessionCardLocKey.source, source));
			}

			return rows;
		}
	}

	module.exports = { OpenlineSessionCard };
});
