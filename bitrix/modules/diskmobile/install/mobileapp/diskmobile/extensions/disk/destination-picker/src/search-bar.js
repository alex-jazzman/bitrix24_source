/**
 * @module disk/destination-picker/src/search-bar
 */
jn.define('disk/destination-picker/src/search-bar', (require, exports, module) => {
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { Indent } = require('tokens');
	const { Type } = require('type');
	const { Icon } = require('ui-system/blocks/icon');
	const { InputDesign, InputMode, InputSize, StringInput } = require('ui-system/form/inputs/string');
	const { createTestIdGenerator } = require('utils/test');

	/**
	 * The search row in the header of the drawer: the field the query is typed into and nothing else.
	 *
	 * It keeps no query of its own and knows nothing of what is being searched for, of the level under it or
	 * of the drawer it stands in. Typing and the cross are reported as two different events, because they
	 * ask two different things: typing is not finished yet, while the cross is an answer already given.
	 *
	 * The query it draws is the one the drawer holds. A field drawn with a value it was not given would show
	 * a query nobody is searching for - and the drawer clears the search from places the field knows nothing
	 * about, the pick of a found row and the change of the disk among them.
	 *
	 * @extends {PureComponent<DestinationSearchBarProps>}
	 */
	class DestinationSearchBar extends PureComponent
	{
		/**
		 * @param {DestinationSearchBarProps} props
		 */
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({ context: this });
		}

		render()
		{
			const { query, onChange, onClear } = this.props;

			return View(
				{
					testId: this.getTestId('holder'),
					style: {
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingTop: Indent.M.toNumber(),
					},
				},
				StringInput({
					testId: this.getTestId(),
					value: query,
					placeholder: Loc.getMessage('M_DISK_DESTINATION_PICKER_SEARCH_PLACEHOLDER'),
					size: InputSize.M,
					mode: InputMode.STROKE,
					design: InputDesign.GREY,
					leftContent: Icon.SEARCH,
					// the cross takes the query away, so it appears with the query and not before it
					erase: Type.isStringFilled(query),
					onChange,
					onErase: onClear,
					onSubmit: this.#handleSubmit,
				}),
			);
		}

		// The query is on its way by the time the keyboard offers to send it, so there is nothing left to
		// submit - only the keyboard to take off the list of the answer
		#handleSubmit = () => {
			Keyboard.dismiss();
		};
	}

	module.exports = {
		DestinationSearchBar: (props) => new DestinationSearchBar(props),
	};
});
