/**
 * @module bizproc/task/buttons/src/more
 */
jn.define('bizproc/task/buttons/src/more', (require, exports, module) => {
	const MAX_INLINE_BUTTONS = 3;
	const SHOWN_BEFORE_MORE = 2;

	/**
	 * A row holds three buttons at most: with more of them the first two stay in the row in the order of
	 * the task, and the rest go to the menu behind the third button.
	 *
	 * @param {object[]} buttons
	 * @return {{ shown: object[], more: object[] }}
	 */
	function splitTaskButtons(buttons)
	{
		const list = Array.isArray(buttons) ? buttons : [];
		if (list.length <= MAX_INLINE_BUTTONS)
		{
			return { shown: list, more: [] };
		}

		return {
			shown: list.slice(0, SHOWN_BEFORE_MORE),
			more: list.slice(SHOWN_BEFORE_MORE),
		};
	}

	/**
	 * Items of the context menu, one per button: an item answers the task the same way its button would.
	 *
	 * @param {object[]} buttons
	 * @param {function(object): void} onSelect
	 * @return {object[]}
	 */
	function buildMoreMenuActions(buttons, onSelect)
	{
		return buttons.map((button, index) => ({
			id: `task-button-${index}`,
			title: button.TEXT,
			onClickCallback: (actionId, parentId, { ensureMenuClosed, parentWidget } = {}) => {
				const select = () => onSelect(button);

				if (typeof ensureMenuClosed === 'function')
				{
					ensureMenuClosed(select);
				}
				else if (parentWidget)
				{
					parentWidget.close(select);
				}
				else
				{
					select();
				}
			},
		}));
	}

	module.exports = {
		splitTaskButtons,
		buildMoreMenuActions,
	};
});
