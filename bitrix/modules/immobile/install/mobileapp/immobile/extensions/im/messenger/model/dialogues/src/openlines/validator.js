/**
 * @module im/messenger/model/dialogues/openlines/validator
 */

jn.define('im/messenger/model/dialogues/openlines/validator', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenlineStatus } = require('im/messenger/const');

	const crmIdFields = Object.freeze(['crmEntityId', 'leadId', 'companyId', 'contactId', 'dealId']);
	const crmLinkKeys = Object.freeze(['lead', 'deal', 'contact', 'company']);

	/**
	 * @param {OpenlinesSessionModelState} fields
	 * @return {Partial<OpenlinesSessionModelState>}
	 */
	function validate(fields)
	{
		return {
			...validateSessionFields(fields),
			...validateLineFields(fields),
		};
	}

	/**
	 * @param {OpenlinesSessionModelState} fields
	 * @return {Partial<OpenlinesSessionModelState>}
	 */
	function validateSessionFields(fields)
	{
		const result = {};

		if (Type.isNumber(fields.id))
		{
			result.id = fields.id;
		}

		if (Type.isNumber(fields.chatId))
		{
			result.chatId = fields.chatId;
		}

		if (Type.isNumber(fields.operatorId))
		{
			result.operatorId = fields.operatorId;
		}

		if (Type.isStringFilled(fields.status))
		{
			const status = fields.status.toLowerCase();
			if (Type.isStringFilled(OpenlineStatus[status]))
			{
				result.status = status;
			}
		}

		if (Type.isNumber(fields.queueId))
		{
			result.queueId = fields.queueId;
		}

		if (Type.isBoolean(fields.pinned))
		{
			result.pinned = fields.pinned;
		}

		if (Type.isBoolean(fields.isClosed))
		{
			result.isClosed = fields.isClosed;
		}

		if (Type.isBoolean(fields.operatorIsBot))
		{
			result.operatorIsBot = fields.operatorIsBot;
		}

		if (Type.isBoolean(fields.silentMode))
		{
			result.silentMode = fields.silentMode;
		}

		return result;
	}

	/**
	 * @param {OpenlinesSessionModelState} fields
	 * @return {Partial<OpenlinesSessionModelState>}
	 */
	function validateLineFields(fields)
	{
		const result = {};

		if (Type.isNumber(fields.lineId))
		{
			result.lineId = fields.lineId;
		}

		if (Type.isString(fields.lineName))
		{
			result.lineName = fields.lineName;
		}

		if (Type.isString(fields.connectorId))
		{
			result.connectorId = fields.connectorId;
		}

		if (Type.isString(fields.connectorName))
		{
			result.connectorName = fields.connectorName;
		}

		if (Type.isNumber(fields.blockDate))
		{
			result.blockDate = fields.blockDate;
		}

		if (Type.isString(fields.blockReason))
		{
			result.blockReason = fields.blockReason;
		}

		if (Type.isNull(fields.crm))
		{
			result.crm = null;
		}
		else if (Type.isPlainObject(fields.crm))
		{
			result.crm = validateCrm(fields.crm);
		}

		return result;
	}

	/**
	 * Builds a new object from the known keys only: the block is merged into the store later.
	 * @param {object} crm
	 * @return {Partial<OpenlinesCrm>}
	 */
	function validateCrm(crm)
	{
		const result = {};

		if (Type.isBoolean(crm.crmEnabled))
		{
			result.crmEnabled = crm.crmEnabled;
		}

		if (Type.isString(crm.crmEntityType))
		{
			result.crmEntityType = crm.crmEntityType;
		}
		else if (Type.isNull(crm.crmEntityType))
		{
			result.crmEntityType = '';
		}

		crmIdFields.forEach((field) => {
			if (Type.isNumber(crm[field]))
			{
				result[field] = crm[field];
			}
			// The server sends null for an unbound entity.
			else if (Type.isNull(crm[field]))
			{
				result[field] = 0;
			}
		});

		if ('links' in crm)
		{
			result.links = validateCrmLinks(crm.links);
		}

		return result;
	}

	/**
	 * An empty PHP array comes as [], so anything but a plain object gives no links.
	 * @param {unknown} links
	 * @return {OpenlinesCrmLinks}
	 */
	function validateCrmLinks(links)
	{
		const result = {};
		if (!Type.isPlainObject(links))
		{
			return result;
		}

		crmLinkKeys.forEach((key) => {
			if (Object.prototype.hasOwnProperty.call(links, key) && Type.isStringFilled(links[key]))
			{
				result[key] = links[key];
			}
		});

		return result;
	}

	module.exports = {
		validate,
	};
});
