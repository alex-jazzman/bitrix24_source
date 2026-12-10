/**
 * @module vibecode/catalog/src/shelves-view
 */
jn.define('vibecode/catalog/src/shelves-view', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { CONTENT_BOTTOM_PADDING } = require('vibecode/catalog/src/const');
	const { VibeCodeCatalogShelfView } = require('vibecode/catalog/src/shelf-view');

	class VibeCodeCatalogShelvesView extends PureComponent
	{
		constructor(props)
		{
			super(props);
			this.scrollRef = null;
		}

		handleScroll = ({ contentOffset }) => {
			this.props.onScrollOffsetChange?.(contentOffset.y);
		};

		/**
		 * The saved offset is restored once per native scroll view, not on every render.
		 */
		bindScrollRef = (ref) => {
			if (!ref || ref === this.scrollRef)
			{
				return;
			}

			this.scrollRef = ref;
			if (this.props.initialOffset > 0)
			{
				ref.scrollTo({ y: this.props.initialOffset, animated: false });
			}
		};

		render()
		{
			const { renderer, shelves, height } = this.props;

			return ScrollView(
				{
					testId: renderer.getTestId('shelves-scroll'),
					horizontal: false,
					style: { height: Math.max(1, height ?? 1) },
					onScroll: this.handleScroll,
					ref: this.bindScrollRef,
				},
				View(
					{ style: { paddingBottom: CONTENT_BOTTOM_PADDING } },
					...shelves.filter((shelf) => shelf.count > 0).map((shelf) => new VibeCodeCatalogShelfView({
						key: shelf.key,
						renderer,
						shelf,
						pager: renderer.getShelfPager(shelf.key),
					})),
				),
			);
		}
	}

	module.exports = { VibeCodeCatalogShelvesView };
});
