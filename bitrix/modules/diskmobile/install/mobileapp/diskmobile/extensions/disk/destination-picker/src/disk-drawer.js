/**
 * @module disk/destination-picker/src/disk-drawer
 */
jn.define('disk/destination-picker/src/disk-drawer', (require, exports, module) => {
	const { BottomSheet } = require('bottom-sheet');
	const { PerfPoint } = require('debug/prism');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { Color, Indent } = require('tokens');
	const { Type } = require('type');
	const { Avatar } = require('ui-system/blocks/avatar');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { AreaTop } = require('ui-system/layout/area');
	const { Box } = require('ui-system/layout/box');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { Line } = require('utils/skeleton');
	const { createTestIdGenerator } = require('utils/test');

	const { getDestinationStorages } = require('disk/destination-picker/src/api');
	const {
		DestinationNoticeCard,
		DestinationNoticeGraphic,
		DestinationNoticeTone,
	} = require('disk/destination-picker/src/notice-card');
	const {
		resolveStorageAvatarShape,
		resolveStorageName,
	} = require('disk/destination-picker/src/storage-name');

	const SHEET_HEIGHT_PERCENT = 70;

	// The section of the personal disk: it opens the list as a single row, and a title above it would repeat
	// that row word for word
	const PERSONAL_SECTION = 'user';

	const AVATAR_SIZE = 40;
	const MARK_SIZE = 24;
	const NAME_LINES = 2;

	const SKELETON_ROWS = 7;
	const SKELETON_AVATAR_CORNER = 10;
	const SKELETON_NAME_WIDTH = 180;
	const SKELETON_NAME_HEIGHT = 14;

	/**
	 * The drawer where the disk of the destination is picked.
	 *
	 * It stands over the drawer of the place and replaces nothing in it: the place keeps its path and its
	 * level until a disk is picked, and a drawer closed with nothing picked leaves the pick untouched.
	 *
	 * The list is the answer of the server drawn as it came: the sections, their order and the disks inside
	 * them are the server's, and a disk the person cannot write into is already absent from it. The one thing
	 * the interface decides here is what a disk closed by the tariff looks like - it stays in its section,
	 * carries the reason as a note and is not picked. Offering the tariff from this row is the web's
	 * behaviour and not yet the mobile one, so the note is the whole answer the row gives.
	 *
	 * @extends {PureComponent<DestinationDiskDrawerProps, DestinationDiskDrawerState>}
	 */
	class DestinationDiskDrawer extends PureComponent
	{
		/**
		 * @param {DestinationDiskDrawerProps} props
		 */
		constructor(props)
		{
			super(props);

			const groups = Type.isArrayFilled(props.groups) ? props.groups : [];

			this.state = {
				// the list of the previous opening stands at once and is refreshed under the person; the
				// skeleton belongs to the opening that has nothing to show
				groups,
				loading: groups.length === 0,
				failed: false,
			};

			this.layoutWidget = null;

			this.getTestId = createTestIdGenerator({ prefix: 'disk-move-copy', context: this });
		}

		/**
		 * @public
		 * @param {DestinationDiskDrawerProps} props
		 * @param {LayoutWidget} [parentWidget] the drawer of the place this one rises over
		 */
		static open(props, parentWidget = PageManager)
		{
			new this(props).show(parentWidget);
		}

		/**
		 * @public
		 * @param {LayoutWidget} parentWidget
		 */
		show(parentWidget)
		{
			new BottomSheet({ component: this })
				.setParentWidget(parentWidget)
				.setBackgroundColor(Color.bgSecondary)
				.setNavigationBarColor(Color.bgSecondary)
				.setTitleParams({
					text: Loc.getMessage('M_DISK_DESTINATION_PICKER_DISKS_TITLE'),
					type: 'dialog',
				})
				.disableShowOnTop()
				.disableOnlyMediumPosition()
				.setMediumPositionPercent(SHEET_HEIGHT_PERCENT)
				.enableBounce()
				.enableSwipe()
				.disableHorizontalSwipe()
				.enableResizeContent()
				.open()
				.then((layoutWidget) => {
					this.layoutWidget = layoutWidget ?? null;
				})
				.catch((error) => console.error('DestinationPicker: failed to open the drawer of the disks', error))
			;
		}

		componentDidMount()
		{
			super.componentDidMount();

			void this.#loadDisks();
		}

		/**
		 * Asks the server for the disks the object may go into. The answer is never reduced here: an empty
		 * list is as much a dead end for the person as a broken call, and both end up in the same card with
		 * the same way out.
		 *
		 * A call that broke is the one thing that leaves a list already on screen standing: nothing is acted
		 * upon by this list - the disk that is picked is judged by the level of its root and by the pre-check
		 * of it, both asked anew. An empty answer is not a call that broke but the answer itself, so it
		 * replaces the list: a disk the server no longer offers must not stay there to be picked.
		 */
		async #loadDisks()
		{
			const point = new PerfPoint('Disk Destination Storages', 'loadDisks').start();
			const { objectId, operation, onLoad } = this.props;

			point.startPoint('Storages Load');

			const { groups, outcome } = await getDestinationStorages({ objectId, operation });
			const callFailed = outcome.status !== 'allowed';
			const failed = callFailed || groups.length === 0;

			point.endPoint('Storages Load', { groupsCount: groups.length, failed });

			if (callFailed && this.state.groups.length > 0)
			{
				this.setState({ loading: false });
				point.end();

				return;
			}

			this.setState({ groups, loading: false, failed });

			if (!failed)
			{
				onLoad?.(groups);
			}

			point.end();
		}

		#handleRetry = () => {
			this.setState({ loading: true, failed: false }, () => {
				void this.#loadDisks();
			});
		};

		#handleSelect = (storage) => {
			if (this.#isRestricted(storage))
			{
				return;
			}

			this.layoutWidget?.close();
			this.props.onSelect(storage);
		};

		/**
		 * @param {DestinationStorage} storage
		 * @return {boolean}
		 */
		#isRestricted(storage)
		{
			return Type.isPlainObject(storage.restriction);
		}

		render()
		{
			return Box(
				{
					testId: this.getTestId('disks'),
					backgroundColor: Color.bgSecondary,
					withScroll: true,
					safeArea: { bottom: true },
				},
				...this.#renderContent(),
			);
		}

		/**
		 * @return {Array<Object>}
		 */
		#renderContent()
		{
			const { loading, failed, groups } = this.state;

			if (loading)
			{
				return [this.#renderSkeleton()];
			}

			if (failed)
			{
				return [this.#renderFailureCard()];
			}

			return groups.map((group) => this.#renderGroup(group));
		}

		/**
		 * @param {DestinationStorageGroup} group
		 */
		#renderGroup(group)
		{
			return View(
				{
					key: group.type,
					testId: this.getTestId(`disk-group-${group.type}`),
				},
				this.#renderGroupTitle(group),
				...group.storages.map((storage) => this.#renderDisk(storage)),
			);
		}

		/**
		 * The title of a section as the server wrote it. The personal disk is the one section shown without a
		 * title: it is a single row named the same way, and the title would only say it twice.
		 *
		 * @param {DestinationStorageGroup} group
		 */
		#renderGroupTitle(group)
		{
			if (group.type === PERSONAL_SECTION || !Type.isStringFilled(group.title))
			{
				return null;
			}

			return AreaTop({
				testId: this.getTestId(`disk-group-${group.type}-title`),
				title: group.title,
			});
		}

		/**
		 * One disk of a section: its picture, its name and the note a restriction asks for.
		 *
		 * The avatar of a group disk comes with the answer; every other disk has none, and the letters of its
		 * name stand in for it. That is also what keeps the row out of the cell of the design system, which
		 * would tint a picture of its own.
		 *
		 * @param {DestinationStorage} storage
		 */
		#renderDisk(storage)
		{
			const restricted = this.#isRestricted(storage);
			const name = resolveStorageName(storage);

			return View(
				{
					key: String(storage.id),
					testId: this.getTestId(`disk-row-${storage.id}`),
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingVertical: Indent.L.toNumber(),
					},
					onClick: () => this.#handleSelect(storage),
				},
				Avatar({
					testId: this.getTestId(`disk-row-${storage.id}-avatar`),
					size: AVATAR_SIZE,
					uri: storage.avatar?.url,
					name,
					shape: resolveStorageAvatarShape(storage),
					withRedux: false,
					style: {
						marginRight: Indent.XL2.toNumber(),
					},
				}),
				this.#renderText(storage, name, restricted),
				this.#renderMark(storage),
			);
		}

		/**
		 * @param {DestinationStorage} storage
		 * @param {string} name as the picker shows it
		 * @param {boolean} restricted
		 */
		#renderText(storage, name, restricted)
		{
			return View(
				{
					style: {
						flex: 1,
						flexDirection: 'column',
						marginRight: Indent.XL2.toNumber(),
					},
				},
				Text3({
					testId: this.getTestId(`disk-row-${storage.id}-name`),
					text: name,
					color: restricted ? Color.base3 : Color.base1,
					numberOfLines: NAME_LINES,
				}),
				restricted && Text5({
					testId: this.getTestId(`disk-row-${storage.id}-note`),
					text: Loc.getMessage('M_DISK_DESTINATION_PICKER_DISK_NOTE_RESTRICTED'),
					color: Color.base4,
					numberOfLines: 1,
					style: {
						marginTop: Indent.XS2.toNumber(),
					},
				}),
			);
		}

		/**
		 * The disk the path of the drawer stands in is marked: the list is the one place where the person sees
		 * where they are choosing from.
		 *
		 * @param {DestinationStorage} storage
		 */
		#renderMark(storage)
		{
			if (Number(storage.id) !== Number(this.props.selectedStorageId))
			{
				return null;
			}

			return IconView({
				testId: this.getTestId(`disk-row-${storage.id}-selected`),
				icon: Icon.CHECK,
				size: MARK_SIZE,
				color: Color.accentMainPrimary,
			});
		}

		/**
		 * The list of disks arrives by a request of its own, so the drawer waits for it with a skeleton of its
		 * own: a row per disk the list usually holds.
		 */
		#renderSkeleton()
		{
			return View(
				{ testId: this.getTestId('skeleton-disk-rows') },
				...Array.from({ length: SKELETON_ROWS }, (ignored, index) => View(
					{
						key: String(index),
						style: {
							flexDirection: 'row',
							alignItems: 'center',
							paddingHorizontal: Indent.XL3.toNumber(),
							paddingVertical: Indent.L.toNumber(),
						},
					},
					View(
						{ style: { marginRight: Indent.XL2.toNumber() } },
						Line(AVATAR_SIZE, AVATAR_SIZE, 0, 0, SKELETON_AVATAR_CORNER),
					),
					Line(SKELETON_NAME_WIDTH, SKELETON_NAME_HEIGHT),
				)),
			);
		}

		#renderFailureCard()
		{
			return DestinationNoticeCard({
				testId: this.getTestId('disks-notice'),
				text: Loc.getMessage('M_DISK_DESTINATION_PICKER_DISKS_FAILED'),
				graphic: DestinationNoticeGraphic.CONNECTION_ERROR,
				tone: DestinationNoticeTone.WARNING,
				onRetry: this.#handleRetry,
			});
		}
	}

	module.exports = { DestinationDiskDrawer };
});
