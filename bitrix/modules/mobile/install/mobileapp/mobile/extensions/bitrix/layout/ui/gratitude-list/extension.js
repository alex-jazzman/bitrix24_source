/**
 * @module layout/ui/gratitude-list
 */
jn.define('layout/ui/gratitude-list', (require, exports, module) => {
	const { GratitudeList } = require('layout/ui/gratitude-list/src/list');
	const { Loc } = require('loc');
	const { Uuid } = require('utils/uuid');

	/**
	 * @class GratitudeListManager
	 */
	class GratitudeListManager
	{
		/**
		 * @param {Object} props
		 * @param {Object} props.parentWidget
		 * @param {number} props.ownerId
		 * @returns {void}
		 */
		static openList(props)
		{
			if (!props.ownerId)
			{
				return;
			}

			const parentWidget = props.parentWidget ?? PageManager;
			const widgetCode = `gratitude-list-${Uuid.getV4()}`;

			const config = {
				code: widgetCode,
				enableNavigationBarBorder: false,
				titleParams: {
					text: Loc.getMessage('M_UI_GRATITUDE_LIST_TITLE'),
					type: 'dialog',
				},
				onReady: (readyLayout) => {
					readyLayout.showComponent(new GratitudeList({
						layout: readyLayout,
						widgetCode,
						ownerId: props.ownerId,
					}));
				},
			};

			void parentWidget.openWidget('layout', config);
		}
	}

	module.exports = {
		GratitudeListManager,
	};
});
