/**
 * @module disk/destination-picker/src/path-bar
 */
jn.define('disk/destination-picker/src/path-bar', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { ScrollView } = require('layout/ui/scroll-view');
	const { Color, Indent } = require('tokens');
	const { Avatar } = require('ui-system/blocks/avatar');
	const {
		ChipButton,
		ChipButtonDesign,
		ChipButtonMode,
		ChipButtonSize,
	} = require('ui-system/blocks/chips/chip-button');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { createTestIdGenerator } = require('utils/test');

	const SEPARATOR_SIZE = 24;
	const CHIP_SIZE = ChipButtonSize.M;
	const CHIP_HEIGHT = CHIP_SIZE.getHeight();

	// The cap a chip of any size holds the avatar to; anything larger it refuses into the console
	const DISK_AVATAR_SIZE = 20;

	/**
	 * The path from the storage down to the level on screen: the chip of the storage first, a chip per
	 * level under it. The chip of the storage leads to the list of the disks, every chip under it back to
	 * its own level, so any level of the path is one press away instead of a walk back through all of them.
	 *
	 * The row keeps its tail in sight: at depth the name of the current level says where the object is
	 * going, while the storage stays one scroll away.
	 *
	 * @param {{
	 *   levels: Array<{ folderId: number, name: string }>,
	 *   diskAvatar: ?DestinationDiskAvatar,
	 *   testId: string,
	 *   onSelect: function(number): void,
	 * }} props
	 */
	class DestinationPathBar extends PureComponent
	{
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({ context: this });
			this.scrollRef = null;

			// A chip of a scrolling row is measured once: the text it is given later is drawn at the width of
			// the text it was first drawn with, so a level that changed its name ends up cut off. The row is
			// therefore mounted anew whenever the path changes, and the two places below are what makes the
			// mount new - the same row drawn in place is the very thing that is never measured again. A row that
			// was mounted anew has no width until it is laid out, so it is scrolled to its tail only then.
			this.drawnPath = this.#getPathSignature(props.levels);
			this.place = 0;
		}

		componentWillReceiveProps(nextProps)
		{
			const path = this.#getPathSignature(nextProps.levels);

			if (path !== this.drawnPath)
			{
				this.drawnPath = path;
				this.place = this.place === 0 ? 1 : 0;
			}
		}

		render()
		{
			const height = CHIP_HEIGHT + Indent.M.toNumber() * 2;
			const places = [null, null];

			places[this.place] = this.#renderRow(height);

			return View(
				{
					testId: this.getTestId('holder'),
					// a row inside a scrolling column has no height of its own to collapse to
					style: { height },
				},
				...places,
			);
		}

		/**
		 * @param {Array<{ folderId: number, name: string }>} levels
		 * @return {string} what the row draws, the names included: a renamed level is another row
		 */
		#getPathSignature(levels)
		{
			return levels.map(({ folderId, name }) => `${folderId}:${name}`).join('\n');
		}

		#renderRow(height)
		{
			const { levels } = this.props;
			const children = [];

			levels.forEach((level, index) => {
				if (index > 0)
				{
					children.push(this.#renderSeparator(index));
				}

				children.push(this.#renderChip(level, index));
			});

			return ScrollView(
				{
					testId: this.getTestId(),
					horizontal: true,
					showsHorizontalScrollIndicator: false,
					ref: this.#bindScrollRef,
					style: {
						flexDirection: 'row',
						width: '100%',
						height,
					},
					viewProps: {
						onLayout: this.#scrollToCurrent,
					},
				},
				...children,
			);
		}

		// the row that is leaving must not take away the reference to the one that replaced it
		#bindScrollRef = (ref) => {
			if (ref)
			{
				this.scrollRef = ref;
			}
		};

		#scrollToCurrent = () => {
			this.scrollRef?.scrollToEnd?.(false);
		};

		#renderChip(level, index)
		{
			const isFirst = index === 0;
			const isCurrent = index === this.props.levels.length - 1;

			return ChipButton({
				testId: this.getTestId(isFirst ? 'storage' : `segment-${index}`),
				text: level.name,
				size: CHIP_SIZE,
				// the path is a place and not a tag, so the chip keeps the corner of its size instead of
				// the capsule the component rounds itself into by default
				rounded: false,
				// the level on screen is the one the object is going into, so it is the only one accented;
				// the levels above it are the way back and stay grey
				design: isCurrent ? ChipButtonDesign.PRIMARY : ChipButtonDesign.GREY,
				// the path is read as the way to a place and not as a row of tags, so a chip is outlined
				// instead of filled: a light field with a thin border and the name on it
				mode: ChipButtonMode.OUTLINE,
				avatar: isFirst ? this.#renderDiskAvatar() : null,
				onClick: () => this.props.onSelect(index),
				style: {
					// the row scrolls, so a chip is as wide as its name and never squeezed by its neighbours
					flexShrink: 0,
					marginVertical: Indent.M.toNumber(),
					marginLeft: isFirst ? Indent.XL3.toNumber() : 0,
					marginRight: isCurrent ? Indent.XL3.toNumber() : 0,
				},
			});
		}

		/**
		 * The picture of the disk, on its chip alone: the path speaks about one disk, and the levels under it
		 * are told apart by their names.
		 *
		 * The picture, the name and the shape are all resolved by the drawer, which is the one that knows what
		 * kind of disk the path stands in. The store of the users is deliberately not asked here: it answers
		 * about a person and would draw the name of that person over the name of the disk.
		 *
		 * @return {?Avatar}
		 */
		#renderDiskAvatar()
		{
			const { diskAvatar } = this.props;

			if (!diskAvatar)
			{
				return null;
			}

			return Avatar({
				testId: this.getTestId('disk-avatar'),
				size: DISK_AVATAR_SIZE,
				uri: diskAvatar.uri,
				name: diskAvatar.name,
				shape: diskAvatar.shape,
				withRedux: false,
			});
		}

		#renderSeparator(index)
		{
			return IconView({
				testId: this.getTestId(`separator-${index}`),
				icon: Icon.CHEVRON_TO_THE_RIGHT_SIZE_S,
				size: SEPARATOR_SIZE,
				color: Color.base5,
				style: {
					alignSelf: 'center',
					marginHorizontal: Indent.XS.toNumber(),
				},
			});
		}
	}

	module.exports = {
		DestinationPathBar: (props) => new DestinationPathBar(props),
	};
});
