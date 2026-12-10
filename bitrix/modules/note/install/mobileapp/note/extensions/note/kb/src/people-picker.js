/**
 * @module note/kb/src/people-picker
 */
jn.define('note/kb/src/people-picker', (require, exports, module) => {
	const { Type } = require('type');

	let EntitySelectorFactory = null;
	try
	{
		EntitySelectorFactory = require('selector/widget/factory').EntitySelectorFactory;
	}
	catch (error)
	{
		console.error('[note] kb: the picker of people is not there', error);
	}

	// A shorter start leaves the list two or three rows, too few to choose from.
	const LEAST_SCREEN_SHARE = 0.5;

	/**
	 * The picker starts as high as the menu it was asked from, and never lower than half of the screen.
	 *
	 * @param {number} menuHeight the height of the menu, as the menu declared it
	 * @return {?number} null when the screen is not known
	 */
	function getPickerHeight(menuHeight)
	{
		const screenHeight = typeof device === 'undefined' ? 0 : Number(device.screen?.height) || 0;
		if (screenHeight <= 0)
		{
			return null;
		}

		return Math.max(Math.ceil(Number(menuHeight) || 0), Math.round(screenHeight * LEAST_SCREEN_SHARE));
	}

	/**
	 * @return {boolean} whether the app has the picker the page may be told about
	 */
	function isPeoplePickerSupported()
	{
		return Boolean(EntitySelectorFactory);
	}

	/**
	 * @param {*} selected the people the picker closed with
	 * @return {?{id: number, name: string}} null when nobody was chosen
	 */
	function readPickedPerson(selected)
	{
		const item = Array.isArray(selected) ? selected[selected.length - 1] : null;
		if (!Type.isPlainObject(item))
		{
			return null;
		}

		// The picker keeps its ids bare or as `user/<id>`, as it draws them.
		const id = Number(String(item.id ?? '').split('/').pop());
		const name = Type.isStringFilled(item.title) ? item.title.trim() : '';

		return Number.isInteger(id) && id > 0 && name !== '' ? { id, name } : null;
	}

	/**
	 * One person, with the search of the picker and the reader among the people as the picker always has him.
	 *
	 * @param {{
	 *     selectedId: number,
	 *     parentWidget: ?Object,
	 *     menuHeight?: number,
	 *     onClose: function(?{id: number, name: string}),
	 * }} options
	 */
	function showPeoplePicker({ selectedId, parentWidget, menuHeight = 0, onClose })
	{
		if (!EntitySelectorFactory)
		{
			onClose(null);

			return;
		}

		// One answer, once the picker is gone from the screen: a new sheet opened before it would leave with it.
		// The choice comes before the picker closes; a swipe, a tap outside or Back close it with no choice.
		let picked = null;
		let answered = false;
		const answer = () => {
			if (!answered)
			{
				answered = true;
				onClose(picked);
			}
		};
		const height = getPickerHeight(menuHeight);
		const selector = EntitySelectorFactory.createByType(EntitySelectorFactory.Type.USER, {
			provider: {},
			createOptions: { enableCreation: false },
			allowMultipleSelection: false,
			closeOnSelect: true,
			initSelectedIds: selectedId > 0 ? [selectedId] : [],
			events: {
				onClose: (selected) => {
					picked = readPickedPerson(selected);
				},
				onWidgetClosed: answer,
				onViewRemoved: answer,
				// Hidden on its way to closing with a choice as well: only a hiding without one is the end.
				onViewHiddenStrict: () => {
					if (picked === null)
					{
						answer();
					}
				},
			},
			widgetParams: {
				backdrop: {
					...(height === null
						? { mediumPositionPercent: LEAST_SCREEN_SHARE * 100 }
						: { mediumPositionHeight: height }),
					horizontalSwipeAllowed: false,
				},
			},
		});

		const fail = (error) => {
			console.error('[note] kb: the picker of people did not open', error);
			picked = null;
			answer();
		};
		try
		{
			const shown = selector.show({}, parentWidget);
			if (typeof shown?.catch === 'function')
			{
				shown.catch(fail);
			}
		}
		catch (error)
		{
			fail(error);
		}
	}

	module.exports = { showPeoplePicker, isPeoplePickerSupported, readPickedPerson, getPickerHeight };
});
