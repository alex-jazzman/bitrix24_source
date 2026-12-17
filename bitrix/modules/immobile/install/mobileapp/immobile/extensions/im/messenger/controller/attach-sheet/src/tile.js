/**
 * @module im/messenger/controller/attach-sheet/src/tile
 */
jn.define('im/messenger/controller/attach-sheet/src/tile', (require, exports, module) => {
	const { Color, Component, Indent } = require('tokens');
	const { PureComponent } = require('layout/pure-component');
	const { Text5 } = require('ui-system/typography/text');
	const { createTestIdGenerator } = require('utils/test');

	const { makeLibraryImagePath } = require('im/messenger/assets');

	const IMAGE_LIBRARY = 'attach-sheet';
	const IMAGE_SIZE = 64;

	/**
	 * @extends {PureComponent<AttachSheetTileProps>}
	 */
	class AttachSheetTile extends PureComponent
	{
		/**
		 * @param {AttachSheetTileProps} props
		 */
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({ context: this });
		}

		render()
		{
			const { image, title, style = {} } = this.props;

			return View(
				{
					testId: this.getTestId(),
					style: {
						alignItems: 'center',
						borderRadius: Component.cardCorner.toNumber(),
						// The tile has no backing of its own: the default half of the pair repeats the
						// surface behind it and stays invisible, the pressed half is what the tap shows.
						backgroundColor: Color.bgContentPrimary.withPressed(),
						...style,
					},
					onClick: this.#handleClick,
				},
				Image({
					testId: this.getTestId('image'),
					style: {
						width: IMAGE_SIZE,
						height: IMAGE_SIZE,
					},
					resizeMode: 'contain',
					uri: makeLibraryImagePath(image, IMAGE_LIBRARY),
				}),
				Text5({
					testId: this.getTestId('title'),
					text: title,
					color: Color.base1,
					numberOfLines: 1,
					style: {
						marginTop: Indent.XS.toNumber(),
					},
				}),
			);
		}

		#handleClick = () => {
			const { itemId, onClick } = this.props;

			onClick(itemId);
		};
	}

	module.exports = { AttachSheetTile, IMAGE_SIZE };
});
