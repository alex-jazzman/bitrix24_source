/**
 * @module bizproc/workflow/details/src/observers-selector
 */
jn.define('bizproc/workflow/details/src/observers-selector', (require, exports, module) => {
	const { EntitySelectorFactory } = require('selector/widget/factory');

	/**
	 * @typedef {{ confirmed: boolean, selected: Array<{ id: number|string }> }} SelectorResult
	 */

	/**
	 * Opens the user selector with multiple selection and without preselected users.
	 * The choice is remembered on confirmation (onClose) and finished by the first close event,
	 * so any way of closing the selector settles the promise exactly once.
	 * onViewHidden is required for iOS, where onViewWillHidden comes instead of onViewRemoved.
	 * A rejected show() finishes the choice as not confirmed.
	 *
	 * @param {{ layout: object, title: string }} params
	 * @return {Promise<SelectorResult>}
	 */
	const openObserversSelector = ({ layout, title }) => new Promise((resolve) => {
		let confirmed = false;
		let selected = [];
		let finished = false;

		const finish = () => {
			if (finished)
			{
				return;
			}

			finished = true;
			resolve({ confirmed, selected });
		};

		const selector = EntitySelectorFactory.createByType(EntitySelectorFactory.Type.USER, {
			provider: {},
			createOptions: {
				enableCreation: false,
			},
			allowMultipleSelection: true,
			events: {
				onClose: (items) => {
					if (finished)
					{
						return;
					}

					confirmed = true;
					selected = Array.isArray(items) ? [...items] : [];
				},
				onViewHidden: finish,
				onViewRemoved: finish,
				onWidgetClosed: finish,
			},
			widgetParams: {
				title,
				backdrop: {
					mediumPositionPercent: 70,
					horizontalSwipeAllowed: false,
				},
			},
		});

		selector.show({}, layout).catch(finish);
	});

	module.exports = {
		openObserversSelector,
	};
});
