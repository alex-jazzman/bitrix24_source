/**
 * @module im/messenger/controller/sidebar-v2/controller/openline/src/crm-block
 */
jn.define('im/messenger/controller/sidebar-v2/controller/openline/src/crm-block', (require, exports, module) => {
	const { Type } = require('type');

	/** @type {ReadonlyArray<OpenlinesCrmLinkKey>} */
	const OpenlineCrmRowOrder = Object.freeze(['deal', 'lead', 'contact', 'company']);

	const CrmRowLocKey = Object.freeze({
		deal: 'IMMOBILE_SIDEBAR_OPENLINE_CRM_DEAL',
		lead: 'IMMOBILE_SIDEBAR_OPENLINE_CRM_LEAD',
		contact: 'IMMOBILE_SIDEBAR_OPENLINE_CRM_CONTACT',
		company: 'IMMOBILE_SIDEBAR_OPENLINE_CRM_COMPANY',
	});

	/**
	 * Rows of the crm entities bound to the openline session: what to show, not how.
	 */
	class OpenlineCrmBlock
	{
		/**
		 * @param {OpenlinesCrm|null} crm
		 * @return {Array<SidebarOpenlineCrmRow>}
		 */
		static buildRows(crm)
		{
			if (!Type.isPlainObject(crm) || crm.crmEnabled !== true)
			{
				return [];
			}

			return OpenlineCrmRowOrder
				.filter((entity) => OpenlineCrmBlock.#isPositiveId(crm[`${entity}Id`]))
				.map((entity) => OpenlineCrmBlock.#buildRow(entity, crm[`${entity}Id`]))
			;
		}

		/**
		 * @param {OpenlinesCrmLinkKey} entity
		 * @param {number} entityId
		 * @return {SidebarOpenlineCrmRow}
		 */
		static #buildRow(entity, entityId)
		{
			return {
				id: entity,
				entityId,
				titleLocKey: CrmRowLocKey[entity],
				titleLocReplacements: { '#ID#': String(entityId) },
			};
		}

		/**
		 * @param {unknown} id
		 * @return {boolean}
		 */
		static #isPositiveId(id)
		{
			return Type.isNumber(id) && id > 0;
		}
	}

	module.exports = {
		OpenlineCrmBlock,
		OpenlineCrmRowOrder,
	};
});
