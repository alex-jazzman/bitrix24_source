/**
 * @module im/messenger/controller/sidebar-v2/controller/openline/src/view
 */
jn.define('im/messenger/controller/sidebar-v2/controller/openline/src/view', (require, exports, module) => {
	const { Type } = require('type');
	const { Color, Indent } = require('tokens');
	const { Text4, Text5 } = require('ui-system/typography');
	const { OpenlineHelper } = require('im/messenger/lib/helper');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { SidebarBaseView } = require('im/messenger/controller/sidebar-v2/controller/base');
	const { PositionEnum } = require('im/messenger/controller/sidebar-v2/ui/sidebar-avatar');
	const { OpenlineSessionCard } = require('im/messenger/controller/sidebar-v2/controller/openline/src/session-card');
	const { OpenlineCrmBlock } = require('im/messenger/controller/sidebar-v2/controller/openline/src/crm-block');

	const INFO_TEST_ID = 'sidebar-openline-info';
	const CARD_TEST_ID = 'sidebar-openline-session';
	const CRM_TEST_ID = 'sidebar-openline-crm';

	class OpenlineSidebarView extends SidebarBaseView
	{
		/**
		 * @param {SidebarOpenlineViewProps} props
		 */
		constructor(props)
		{
			super(props);

			/** @type {(entity: OpenlinesCrmLinkKey) => void} */
			this.openCrmEntity = Type.isFunction(props.callbacks?.openCrmEntity)
				? props.callbacks.openCrmEntity
				: () => {}
			;
		}

		/**
		 * @return {OpenlinesSessionModelState|null}
		 */
		getSession()
		{
			const chatId = this.dialogHelper.dialogModel?.chatId;
			const session = this.store.getters['dialoguesModel/openlinesModel/getSession'](chatId);

			return session?.id > 0 ? session : null;
		}

		getAvatarStatusIcons()
		{
			const source = this.getConnectorSource();
			if (source === '')
			{
				return null;
			}

			return [{
				statusIcon: Image({
					style: {
						width: 26,
						height: 26,
						backgroundColor: Color.bgContentPrimary.toHex(),
						borderRadius: 13,
						overflow: 'hidden',
					},
					named: `status_${OpenlineHelper.getAvatarImageCode(source)}`,
				}),
				position: PositionEnum.BOTTOM_RIGHT,
			}];
		}

		/**
		 * @protected
		 * @return {string|null}
		 */
		getChatInfoDescriptionText()
		{
			const lineName = this.getSession()?.lineName;
			const trimmedLineName = Type.isString(lineName) ? lineName.trim() : '';
			if (trimmedLineName !== '')
			{
				return trimmedLineName;
			}

			return super.getChatInfoDescriptionText();
		}

		renderProjectInfoBeforeDescription()
		{
			const sessionCard = this.renderSessionCard();
			const crmBlock = this.renderCrmBlock();
			if (!sessionCard && !crmBlock)
			{
				return null;
			}

			return View(
				{
					testId: INFO_TEST_ID,
				},
				...[sessionCard, crmBlock].filter(Boolean),
			);
		}

		/**
		 * @return {object|null}
		 */
		renderSessionCard()
		{
			const session = this.getSession();
			if (!session)
			{
				return null;
			}

			const operatorName = this.store.getters['usersModel/getById'](session.operatorId)?.name ?? '';
			const rows = OpenlineSessionCard.buildRows(session, operatorName);
			if (rows.length === 0)
			{
				return null;
			}

			return View(
				{
					testId: CARD_TEST_ID,
					style: {
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingTop: Indent.XL.toNumber(),
					},
				},
				...rows.map((row, index) => this.renderSessionRow(row, index)),
			);
		}

		/**
		 * @return {object|null}
		 */
		renderCrmBlock()
		{
			const chatId = this.dialogHelper.dialogModel?.chatId;
			const rows = OpenlineCrmBlock.buildRows(this.store.getters['dialoguesModel/openlinesModel/getCrm'](chatId));
			if (rows.length === 0)
			{
				return null;
			}

			return View(
				{
					testId: CRM_TEST_ID,
					style: {
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingTop: Indent.XL.toNumber(),
					},
				},
				Text5({
					testId: `${CRM_TEST_ID}-title`,
					text: Loc.getMessage('IMMOBILE_SIDEBAR_OPENLINE_CRM_TITLE'),
					color: Color.base4,
				}),
				...rows.map((row, index) => this.renderCrmRow(row, index)),
			);
		}

		/**
		 * @private
		 * @param {SidebarOpenlineCrmRow} row
		 * @param {number} index
		 * @return {object}
		 */
		renderCrmRow(row, index)
		{
			const rowTestId = `${CRM_TEST_ID}-${row.id}`;

			// On iOS onClick of the text is not called in the sidebar, the tap is taken by the row view.
			return View(
				{
					testId: rowTestId,
					style: {
						marginTop: index === 0 ? Indent.XS2.toNumber() : Indent.L.toNumber(),
					},
					onClick: () => this.openCrmEntity(row.id),
				},
				Text4({
					testId: `${rowTestId}-title`,
					text: Loc.getMessage(row.titleLocKey, row.titleLocReplacements),
					color: Color.accentMainPrimary,
				}),
			);
		}

		/**
		 * @private
		 * @param {SidebarOpenlineSessionRow} row
		 * @param {number} index
		 * @return {object}
		 */
		renderSessionRow(row, index)
		{
			const rowTestId = `${CARD_TEST_ID}-${row.id}`;

			return View(
				{
					testId: rowTestId,
					style: {
						marginTop: index === 0 ? 0 : Indent.L.toNumber(),
					},
				},
				Text5({
					testId: `${rowTestId}-title`,
					text: Loc.getMessage(row.titleLocKey, row.titleLocReplacements),
					color: Color.base4,
				}),
				Text4({
					testId: `${rowTestId}-value`,
					text: row.valueLocKey ? Loc.getMessage(row.valueLocKey) : row.value,
					color: Color.base1,
					style: {
						marginTop: Indent.XS2.toNumber(),
					},
				}),
			);
		}

		/**
		 * @private
		 * @return {string}
		 */
		getConnectorSource()
		{
			const connectorId = this.getSession()?.connectorId;
			if (Type.isStringFilled(connectorId))
			{
				return connectorId;
			}

			const entityId = this.dialogHelper.dialogModel?.entityId;

			return Type.isStringFilled(entityId) ? entityId.split('|')[0] : '';
		}
	}

	module.exports = { OpenlineSidebarView };
});
