/**
 * @module call/calls/reaction-picker
 */
jn.define('call/calls/reaction-picker', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Color } = require('tokens');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { ReactionIcon, ReactionIconView } = require('ui-system/blocks/reaction/icon');
	const { ReactionPack } = require('layout/ui/reaction/pack');
	const { OrderType } = require('layout/ui/reaction/const');
	const { ReactionQuickList } = require('call/calls/reaction-picker/src/quick-list');

	/**
	 * Mirrors the backend `ReactionEvent::SOURCE_*` constants.
	 */
	const ReactionSource = {
		QuickSet: 'quick_set',
		ExtendedList: 'extended_list',
	};

	const GRID_COLUMNS = 7;
	const GRID_VISIBLE_ROWS = 4;
	const SIDE_MARGIN = 16;
	const QUICK_SLOTS = 7; // six reactions plus the expand chevron
	const MAX_QUICK_CELL = 44;
	const ICON_INSET = 12;
	const GRID_PADDING_HORIZONTAL = 4;
	const GRID_PADDING_VERTICAL = 6;

	let fullPack = null;

	/**
	 * Built once: the catalog does not change while the app runs.
	 *
	 * @return {Array<object>}
	 */
	function getFullPack()
	{
		if (fullPack === null)
		{
			const allIds = ReactionIcon.getPackForReactionPicker().map((reaction) => reaction.id);
			fullPack = ReactionPack.getPackByReactionIds(allIds, OrderType.DEFAULT);
		}

		return fullPack;
	}

	const styles = {
		container: {
			position: 'absolute',
			left: 0,
			right: 0,
			alignItems: 'center',
			zIndex: 14,
		},
		quickRow: {
			flexDirection: 'row',
			alignItems: 'center',
			borderRadius: 24,
			paddingHorizontal: 6,
			paddingVertical: 4,
			marginTop: 8,
			backgroundColor: '#CC000000',
		},
		grid: {
			borderRadius: 16,
			paddingHorizontal: GRID_PADDING_HORIZONTAL,
			paddingVertical: GRID_PADDING_VERTICAL,
			backgroundColor: '#CC000000',
		},
		gridRow: {
			flexDirection: 'row',
		},
	};

	/**
	 * Quick row in the server order plus the full visible catalog.
	 *
	 * Not layout/ui/reaction/picker: it records every tap in the chat favorites, and call reactions must not reorder them.
	 */
	class ReactionPicker extends PureComponent
	{
		static preloadQuickList()
		{
			ReactionQuickList.preload();
		}

		/**
		 * @param {string} reactionId - a reaction that has actually been sent
		 */
		static noteSent(reactionId)
		{
			ReactionQuickList.noteSent(reactionId);
		}

		/**
		 * @param {object} props
		 * @param {number} props.bottomMargin - distance from the bottom of the call UI to sit above
		 * @param {function(string, string): void} props.onSelect - (reactionId, source)
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				quickIds: ReactionQuickList.getKnown(),
				expanded: false,
			};
		}

		componentWillUnmount()
		{
			// Asked after every closing: the server order changes as the user reacts.
			void ReactionQuickList.refresh();
		}

		render()
		{
			return View(
				{
					testId: 'callsReactionPicker',
					clickable: false,
					style: {
						...styles.container,
						bottom: this.props.bottomMargin,
					},
				},
				this.state.expanded && this.renderExpandedGrid(),
				this.renderQuickRow(),
			);
		}

		renderQuickRow()
		{
			const cell = this.getQuickCellSize();

			return View(
				{
					testId: 'callsReactionPickerQuickRow',
					style: styles.quickRow,
				},
				...this.getQuickPack().map(
					(reaction) => this.renderReaction(reaction.id, ReactionSource.QuickSet, cell),
				),
				this.renderExpandToggle(cell),
			);
		}

		renderExpandedGrid()
		{
			const cell = this.getGridCellSize();
			const rows = [];

			const pack = getFullPack();
			const visibleRows = Math.min(Math.ceil(pack.length / GRID_COLUMNS), GRID_VISIBLE_ROWS);

			for (let index = 0; index < pack.length; index += GRID_COLUMNS)
			{
				rows.push(View(
					{ style: styles.gridRow },
					...pack
						.slice(index, index + GRID_COLUMNS)
						.map((reaction) => this.renderReaction(reaction.id, ReactionSource.ExtendedList, cell)),
				));
			}

			return ScrollView(
				{
					testId: 'callsReactionPickerGrid',
					showsVerticalScrollIndicator: false,
					style: {
						...styles.grid,
						width: (cell * GRID_COLUMNS) + (GRID_PADDING_HORIZONTAL * 2),
						// Explicit height, not maxHeight: the picker sits in an absolutely positioned container
						// sized by its content, and iOS collapses a ScrollView that gets no height of its own.
						height: (cell * visibleRows) + (GRID_PADDING_VERTICAL * 2),
					},
				},
				View({}, ...rows),
			);
		}

		renderReaction(reactionId, source, cell)
		{
			const icon = ReactionIcon.getIconByReactionId(reactionId);
			if (!icon)
			{
				return null;
			}

			return View(
				{
					testId: `callsReactionPickerItem_${reactionId}`,
					onClick: () => this.props.onSelect?.(reactionId, source),
					style: {
						width: cell,
						height: cell,
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				ReactionIconView({
					icon,
					// Static svg, not lottie: up to 46 animated players is too heavy for a call screen.
					size: cell - ICON_INSET,
					testId: `callsReactionPickerIcon_${reactionId}`,
				}),
			);
		}

		renderExpandToggle(cell)
		{
			const { expanded } = this.state;

			return View(
				{
					testId: `callsReactionPickerToggle_${expanded ? 'up' : 'down'}`,
					onClick: () => this.setState({ expanded: !expanded }),
					style: {
						width: cell,
						height: cell,
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				IconView({
					icon: expanded ? Icon.CHEVRON_UP : Icon.CHEVRON_DOWN,
					color: Color.baseWhiteFixed,
					size: cell - ICON_INSET,
				}),
			);
		}

		/**
		 * PRESERVE keeps the server order; CURRENT_USER_FAVORITES would involve the chat favorites.
		 *
		 * @return {Array<object>}
		 */
		getQuickPack()
		{
			return ReactionPack.getPackByReactionIds(this.state.quickIds, OrderType.PRESERVE);
		}

		getQuickCellSize()
		{
			const available = device.screen.width - (SIDE_MARGIN * 2) - 12;

			return Math.min(MAX_QUICK_CELL, Math.floor(available / QUICK_SLOTS));
		}

		getGridCellSize()
		{
			const available = device.screen.width - (SIDE_MARGIN * 2) - 8;

			return Math.floor(available / GRID_COLUMNS);
		}
	}

	module.exports = { ReactionPicker, ReactionSource };
});
