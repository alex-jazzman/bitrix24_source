/**
 * @module disk/destination-picker/src/picker-drawer
 */
jn.define('disk/destination-picker/src/picker-drawer', (require, exports, module) => {
	const { resolveFolderIcon } = require('assets/icons/disk');
	const { BottomSheet } = require('bottom-sheet');
	const { PerfPoint } = require('debug/prism');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { showErrorToast, showToast } = require('toast');
	const { Color, Indent } = require('tokens');
	const { Type } = require('type');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { last } = require('utils/array');
	const { debounce } = require('utils/function');
	const { Line } = require('utils/skeleton');
	const { createTestIdGenerator } = require('utils/test');

	const store = require('statemanager/redux/store');
	const { openFolder } = require('disk/opener/folder');
	const { fetchObjectWithRights } = require('disk/rights');
	const { filesRemoved, filesUpserted } = require('disk/statemanager/redux/slices/files');
	const { selectById } = require('disk/statemanager/redux/slices/files/selector');
	const { selectById: selectUserById } = require('statemanager/redux/slices/users/selector');
	const { selectById: selectStorageById } = require('disk/statemanager/redux/slices/storages');

	const {
		applyDestination,
		checkDestination,
		getDestinationStorages,
		listDestinationFolders,
		searchDestinationFolders,
	} = require('disk/destination-picker/src/api');
	const { DestinationCreateFolderDrawer } = require('disk/destination-picker/src/create-folder-drawer');
	const { DestinationDiskDrawer } = require('disk/destination-picker/src/disk-drawer');
	const { DestinationFolderRow } = require('disk/destination-picker/src/folder-row');
	const { DestinationNameConflictDrawer } = require('disk/destination-picker/src/name-conflict-drawer');
	const {
		DestinationNoticeCard,
		DestinationNoticeGraphic,
		DestinationNoticeTone,
		preloadNoticeGraphics,
	} = require('disk/destination-picker/src/notice-card');
	const { DestinationPathBar } = require('disk/destination-picker/src/path-bar');
	const { DestinationSearchBar } = require('disk/destination-picker/src/search-bar');
	const {
		isPersonalStorage,
		resolveStorageAvatarShape,
		resolveStorageName,
	} = require('disk/destination-picker/src/storage-name');

	const SHEET_HEIGHT_PERCENT = 88;

	// The level is waited for from nothing on screen, and from a live path when going deeper
	const FIRST_LOAD = 'first';
	const DRILL_LOAD = 'drill';

	// ...and from the rows of the previous visit, which stand on screen until the fresh answer arrives
	const CACHED_LOAD = 'cached';

	const FIRST_LOAD_ROWS = 7;
	const DRILL_LOAD_ROWS = 5;

	// How long the typing is given to settle before the search is asked for. The same delay the search of
	// the file list of the module waits (`layout/ui/search-bar`), so that one pause feels like every other.
	const SEARCH_DELAY = 500;

	const SKELETON_PATH_WIDTH = 120;
	const SKELETON_PATH_HEIGHT = 22;
	const SKELETON_ICON_SIZE = 40;
	const SKELETON_ICON_CORNER = 10;
	const SKELETON_NAME_WIDTH = 180;
	const SKELETON_NAME_HEIGHT = 14;
	const SKELETON_BUTTON_HEIGHT = 42;
	const SKELETON_BUTTON_CORNER = 10;

	const EMPTY_LEVEL_ICON_SIZE = 112;

	// A path longer than this is a broken tree, not a deep one: the walk stops instead of looping
	const MAX_PATH_DEPTH = 32;

	// Nothing is renamed behind the person's back: a name the target folder already holds comes back as a
	// refusal, and keeping both copies is a separate decision of the person
	const CONFLICT_POLICY_REPORT = 'report';

	// That decision, once it is made: the server gives the arriving object a name of its own, and the namesake
	// already lying in the place keeps the one it has
	const CONFLICT_POLICY_KEEP_BOTH = 'keep_both';

	// A folder the server has just created holds nothing, so its level is known without asking for it
	const CREATED_LEVEL_OUTCOME = Object.freeze({ status: 'allowed', nameConflict: false });

	/**
	 * The one place where a denied verdict of the current folder becomes a card. A reason the server names
	 * picks the wording, the tone and the graphic here and nowhere else, so that the same refusal cannot be
	 * drawn two different ways.
	 */
	const PLACE_NOTICES = new Map([
		['no_rights', {
			graphic: DestinationNoticeGraphic.LOCK_WARNING,
			tone: DestinationNoticeTone.WARNING,
			getText: () => Loc.getMessage('M_DISK_DESTINATION_PICKER_NOTICE_NO_RIGHTS'),
		}],
		['no_space', {
			graphic: DestinationNoticeGraphic.STORAGE_ALERT,
			tone: DestinationNoticeTone.ALERT,
			getText: () => Loc.getMessage('M_DISK_DESTINATION_PICKER_NOTICE_NO_SPACE'),
		}],
		['storage_restricted', {
			graphic: DestinationNoticeGraphic.LOCK_WARNING,
			tone: DestinationNoticeTone.WARNING,
			getText: () => Loc.getMessage('M_DISK_DESTINATION_PICKER_NOTICE_STORAGE_RESTRICTED'),
		}],
		['already_here', {
			graphic: DestinationNoticeGraphic.DOCUMENT,
			tone: DestinationNoticeTone.WARNING,
			getText: ({ objectIsFolder }) => Loc.getMessage(
				objectIsFolder
					? 'M_DISK_DESTINATION_PICKER_NOTICE_ALREADY_HERE_FOLDER'
					: 'M_DISK_DESTINATION_PICKER_NOTICE_ALREADY_HERE_FILE',
			),
		}],
		['source_subtree', {
			graphic: DestinationNoticeGraphic.WARNING_GENERIC,
			tone: DestinationNoticeTone.WARNING,
			getText: () => Loc.getMessage('M_DISK_DESTINATION_PICKER_NOTICE_SOURCE_SUBTREE'),
		}],
	]);

	// Whatever the closed list of reasons does not name: the place could not be judged at all, and the only
	// honest offer is to ask again
	const FAILED_NOTICE = {
		graphic: DestinationNoticeGraphic.CONNECTION_ERROR,
		tone: DestinationNoticeTone.WARNING,
		getText: () => Loc.getMessage('M_DISK_DESTINATION_PICKER_NOTICE_FAILED'),
		withRetry: true,
	};

	// The run itself broke: the place is fine, so the wording speaks about the object and says where it
	// stayed, and repeating the run is the way out
	const OPERATION_FAILED_NOTICE = {
		graphic: DestinationNoticeGraphic.CONNECTION_ERROR,
		tone: DestinationNoticeTone.WARNING,
		getText: ({ operation, objectIsFolder }) => {
			if (operation === 'copy')
			{
				return Loc.getMessage(
					objectIsFolder
						? 'M_DISK_DESTINATION_PICKER_NOTICE_COPY_FAILED_FOLDER'
						: 'M_DISK_DESTINATION_PICKER_NOTICE_COPY_FAILED_FILE',
				);
			}

			return Loc.getMessage(
				objectIsFolder
					? 'M_DISK_DESTINATION_PICKER_NOTICE_MOVE_FAILED_FOLDER'
					: 'M_DISK_DESTINATION_PICKER_NOTICE_MOVE_FAILED_FILE',
			);
		},
		withRetry: true,
	};

	/**
	 * The drawer where the destination of the operation is picked.
	 *
	 * It is one screen with navigation of its own, not a stack: the path, the title and the level are
	 * replaced in place, and the drawer is opened and closed once. Everything the pick consists of - the
	 * storage, the accumulated path and the level on screen - lives here and nowhere else: it is worth
	 * exactly as long as the drawer is open, and the store of the disk keeps objects, not destinations.
	 *
	 * Nothing here decides whether a folder suits the object. The verdict arrives with every row of the
	 * level and the interface only draws it, so that the client and the server cannot disagree about the
	 * same folder.
	 *
	 * The current folder is asked about separately, because a row of a level and the place the drawer
	 * stands in are two different questions. That answer alone turns the confirmation on, and while it is
	 * on its way the confirmation is off: the previous folder's verdict says nothing about this one.
	 *
	 * The search of the header is the one thing here that is not a level. It replaces the list while there
	 * is a query, and the place the drawer stands in does not move for it: the accumulated path grows only
	 * when a row is chosen, and until then an empty query brings the level right back.
	 */
	class DestinationPickerDrawer extends PureComponent
	{
		/**
		 * @param {{ objectId: number, operation: DestinationOperation, context: ?Object }} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				path: [],
				folders: [],
				loading: FIRST_LOAD,
				canCreateFolder: false,
				placeOutcome: null,
				levelOutcome: null,
				pending: false,
				operationNotice: null,
				// the query the field shows, kept as it is typed: the field is redrawn with it, so a value lagging
				// behind the typing would take back the letters typed since
				typedQuery: '',
				// the query the typing settled on; blank while the list answers about the level and not the disk
				searchQuery: '',
				// rows the search answered with, null while none have arrived for the query in the field
				searchItems: null,
				searchFailed: false,
			};

			this.layoutWidget = null;
			this.levelToken = 0;
			this.searchToken = 0;

			// What the last run was launched with. The level stays live while a run is on its way, so a repeat
			// and the answer about a name already taken belong to the place of that run and not to the one on
			// screen when the answer arrives.
			this.appliedConflictPolicy = CONFLICT_POLICY_REPORT;
			/** @type {?Array<{ folderId: number, name: string }>} */
			this.appliedPath = null;
			this.appliedLevelToken = 0;

			// Rows of every level already loaded, so that a step back and a second visit draw the level at once
			// instead of a skeleton. They are safe to keep because nothing is ever acted upon by them: the
			// confirmation listens to the pre-check of the current place, which is asked anew on every step and
			// is never remembered here. Both this and the list of the disks below live exactly as long as the
			// drawer does - no store of the application holds them and nothing of them reaches the device.
			/** @type {Map<string, Array<DestinationFolder>>} */
			this.levelCache = new Map();

			/** @type {?Array<DestinationStorageGroup>} */
			this.diskGroups = null;

			// The delay reads the text at the moment it fires instead of the one it was called with: a query
			// that was taken away in the meantime - by the cross, by a step into a level, by another disk -
			// must not come back on its own.
			this.searchLater = debounce(() => this.#search(this.state.typedQuery), SEARCH_DELAY, this);

			// The disk the path belongs to: it changes only when the person picks another one or when the walk
			// of the parents resolves the disk of the object, and nothing on screen is drawn from it
			/** @type {?DestinationPickedDisk} */
			this.pickedDisk = null;
			this.objectIsFolder = selectById(store.getState(), props.objectId)?.isFolder === true;

			this.getTestId = createTestIdGenerator({ prefix: 'disk-move-copy', context: this });
		}

		/**
		 * @public
		 * @param {{ objectId: number, operation: DestinationOperation, context: ?Object }} props
		 * @param {LayoutWidget} [parentWidget]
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
				.setTitleParams({ text: this.#getTitle(), type: 'dialog' })
				.disableShowOnTop()
				.disableOnlyMediumPosition()
				.setMediumPositionPercent(SHEET_HEIGHT_PERCENT)
				.enableBounce()
				.enableSwipe()
				.disableHorizontalSwipe()
				.enableResizeContent()
				.open()
				.then((layoutWidget) => {
					if (!layoutWidget)
					{
						return;
					}

					this.layoutWidget = layoutWidget;
					this.layoutWidget.setBackButtonHandler?.(this.#handleSystemBack);
					this.#applyNavigation();
				})
				.catch((error) => console.error('DestinationPicker: failed to open the drawer', error))
			;
		}

		componentDidMount()
		{
			super.componentDidMount();

			void preloadNoticeGraphics();
			void this.#start();
		}

		/**
		 * Opens the drawer where the object lies: the folder it came from is the place most picks start
		 * from, and the path above it is what makes the neighbouring branches reachable.
		 */
		async #start()
		{
			const point = new PerfPoint('Disk Destination Picker Open', 'start').start();
			const token = ++this.levelToken;
			const object = await fetchObjectWithRights(this.props.objectId);

			if (!object)
			{
				console.error('DestinationPicker: the object of the operation is unreachable');
				this.layoutWidget?.close();
				point.end();

				return;
			}

			this.objectIsFolder = object.isFolder === true;

			const { path, disk } = await this.#resolvePath(object, point);

			this.pickedDisk = disk;

			if (path.length === 0)
			{
				console.error('DestinationPicker: the storage of the object is unreachable');
				this.layoutWidget?.close();
				point.end();

				return;
			}

			const place = await this.#fetchPlace(last(path).folderId, point);

			if (token !== this.levelToken)
			{
				point.end();

				return;
			}

			this.#showPlace(path, place);
			point.end();
		}

		/**
		 * Walks the parents of the object up to the root of its storage.
		 *
		 * The domain of destinations answers with levels and knows nothing of the way to them, so the path
		 * of the opening level is collected here. The storage is taken from the folder the walk ended on
		 * rather than from the object: a shortcut and a list of recent files both name a storage of their
		 * own, and neither is the one the object really lies in.
		 *
		 * @param {Object} object of the operation
		 * @param {?PerfPoint} [point] the measurement of the opening the walk is a phase of
		 * @return {Promise<{
		 *   path: Array<{ folderId: number, name: string }>,
		 *   disk: ?DestinationPickedDisk,
		 * }>} the path is empty when the tree leads nowhere
		 */
		async #resolvePath(object, point = null)
		{
			point?.startPoint('Resolve Path');

			const path = [];
			let folderId = Number(object.parentId);
			let storageId = Number(object.storageId);

			while (folderId > 0 && path.length < MAX_PATH_DEPTH)
			{
				// the walk is sequential by nature: the next parent is named by the answer about this one
				// eslint-disable-next-line no-await-in-loop
				const folder = await fetchObjectWithRights(folderId);

				if (!folder)
				{
					break;
				}

				path.unshift({ folderId: Number(folder.id), name: folder.name });
				storageId = Number(folder.storageId);
				folderId = Number(folder.parentId);
			}

			point?.endPoint('Resolve Path', { depth: path.length });

			const storage = await this.#resolveStorage(storageId, point);
			// the store of the module and the destination domain name the root of a disk differently, and
			// either of the two shapes may be the one that answered
			const rootFolderId = Number(storage?.rootObjectId ?? storage?.rootFolderId);
			const storageName = resolveStorageName(storage, path[0]?.name);
			const disk = Number(storage?.id) > 0 && rootFolderId > 0
				? {
					id: Number(storage.id),
					rootFolderId,
					avatar: this.#resolveDiskAvatar(storage, storageName),
				}
				: null;

			if (path.length === 0)
			{
				return {
					disk,
					path: rootFolderId > 0 ? [{ folderId: rootFolderId, name: storageName }] : [],
				};
			}

			const reachedRoot = folderId === 0;
			if (reachedRoot)
			{
				path[0] = { ...path[0], name: storageName };
			}

			return { path, disk };
		}

		/**
		 * The disk the walk of the parents ended in.
		 *
		 * The store of the module holds it whenever a list of that disk has been seen, and holds nothing of
		 * it otherwise: a screen of recent files and a link both lead to an object of a disk that was never
		 * listed. The list of the destinations answers for such a disk - it names the disks without knowing
		 * where the object lies - and its answer is what the name of the disk, its picture and the search
		 * over it are drawn from. Without it the path would call the disk by its root folder, which for a
		 * personal disk is the name of its owner, and the search would have no disk to run over at all.
		 *
		 * The list is the very one the drawer of the disks shows, so it is kept for that drawer as well.
		 *
		 * @param {number} storageId
		 * @param {?PerfPoint} [point] the measurement of the opening the request is a phase of
		 * @return {Promise<?Object>} storage of the slice or of the destination domain, null when neither
		 *   knows of it
		 */
		async #resolveStorage(storageId, point = null)
		{
			if (!(storageId > 0))
			{
				return null;
			}

			const storage = selectStorageById(store.getState(), storageId);
			if (storage)
			{
				return storage;
			}

			const { objectId, operation } = this.props;

			point?.startPoint('Storages Load');
			const { groups, outcome } = await getDestinationStorages({ objectId, operation });
			point?.endPoint('Storages Load', { groupsCount: groups.length });

			if (outcome.status !== 'allowed')
			{
				return null;
			}

			this.diskGroups = groups;

			return groups
				.flatMap(({ storages }) => storages)
				.find(({ id }) => Number(id) === storageId) ?? null;
		}

		/**
		 * Everything about one place at once: the folders inside it and the verdict for the pair
		 * "object -> this folder". The verdict is asked for the folder itself and never for the level: the
		 * rows of a level arrive with verdicts of their own, and one place needs one question.
		 *
		 * @param {number} folderId
		 * @param {?PerfPoint} [point] the measurement the three answers are timed under
		 * @return {Promise<{
		 *   folders: Array<DestinationFolder>,
		 *   levelOutcome: DestinationOutcome,
		 *   placeOutcome: DestinationOutcome,
		 *   canCreateFolder: boolean,
		 * }>}
		 */
		async #fetchPlace(folderId, point = null)
		{
			const { objectId, operation } = this.props;

			// the three are asked at once, so each one is timed apart: together they would all read as the
			// slowest of them
			const measure = (key, request) => {
				point?.startPoint(key);

				return request().finally(() => point?.endPoint(key));
			};

			const [level, placeOutcome, folder] = await Promise.all([
				measure('Level Load', () => listDestinationFolders({ objectId, folderId, operation })),
				measure('Place Check', () => checkDestination({ objectId, folderId, operation })),
				measure('Folder Rights', () => fetchObjectWithRights(folderId)),
			]);

			return {
				folders: level.items,
				levelOutcome: level.outcome,
				placeOutcome,
				canCreateFolder: folder?.rights?.canAdd === true,
			};
		}

		/**
		 * Puts the loaded place on screen and answers the one outcome that is an event rather than a state of
		 * the place.
		 *
		 * What the last run reported is taken away here: that card speaks about the place the run was made on,
		 * and a place that arrives - the next level, a folder just created, the same level read again - is no
		 * longer the one it spoke about.
		 *
		 * @param {Array<{ folderId: number, name: string }>} path
		 * @param {Object} place as `#fetchPlace` answered it
		 */
		#showPlace(path, place)
		{
			const { folders, placeOutcome, levelOutcome } = place;

			if (levelOutcome.status === 'allowed' && folders.length > 0)
			{
				// a level that did not arrive is not remembered as an empty one, and a level that is really
				// empty has nothing to show anyway: both are waited for with the skeleton the next time
				this.levelCache.set(this.#getLevelKey(last(path).folderId), folders);
			}

			this.setState({ path, ...place, operationNotice: null, loading: null }, this.#applyNavigation);

			this.#reportGone(path, placeOutcome.status === 'gone' ? placeOutcome : levelOutcome);
		}

		/**
		 * @param {number} folderId of the level
		 * @return {string} what the rows of a level are remembered under: a folder of another disk is another
		 *   level, and a disk that was changed must not show the level of the one before it
		 */
		#getLevelKey(folderId)
		{
			return `${this.pickedDisk?.id ?? 0}:${folderId}`;
		}

		/**
		 * Something that is gone is told by a toast and never by a card: it happened outside the drawer while
		 * it was open, and a card would keep claiming it about a place the person has already left. Which of
		 * the three disappeared the answer says itself, and only that decides - walking the path up on an
		 * object that no longer exists would name every level above as gone in turn.
		 *
		 * A gone folder leaves the drawer open on the level one step above it: the folder it showed is gone.
		 * A gone disk has nowhere to step back to, and a gone object leaves nothing to move at all, so the
		 * drawer closes - the same as when the object is already unreachable at opening.
		 *
		 * The run of the operation reports the very same three disappearances, so it is told here as well
		 * and not in a second wording of its own.
		 *
		 * @param {Array<{ folderId: number, name: string }>} path the drawer stood on when the answer came
		 * @param {DestinationOutcome} outcome anything but a gone one leaves the screen alone
		 */
		#reportGone(path, outcome)
		{
			if (outcome.status !== 'gone')
			{
				return;
			}

			const { target } = outcome;

			if (target === 'object')
			{
				// the drawer is leaving, so the message is left to the screen under it and not to the drawer
				showErrorToast({
					message: Loc.getMessage(
						this.objectIsFolder
							? 'M_DISK_DESTINATION_PICKER_TOAST_OBJECT_GONE_FOLDER'
							: 'M_DISK_DESTINATION_PICKER_TOAST_OBJECT_GONE_FILE',
					),
				});
				this.layoutWidget?.close();

				return;
			}

			// A disk that is gone the server reports as its root folder being gone, so the folder the answer is
			// about being the root of the picked disk is what tells the two apart.
			const diskIsGone = target === 'storage' || this.#isPickedDiskRoot(last(path).folderId, path);

			showErrorToast(
				{
					message: Loc.getMessage(
						diskIsGone
							? 'M_DISK_DESTINATION_PICKER_TOAST_DISK_GONE'
							: 'M_DISK_DESTINATION_PICKER_TOAST_FOLDER_GONE',
						{ '#NAME#': last(path).name },
					),
				},
				this.layoutWidget,
			);

			// The level above is where a gone folder leaves the drawer; the top of the path has none, and from
			// there the way on is another disk - which is why the chip of the disk leads to the list of them.
			if (path.length > 1)
			{
				void this.#openLevel(path.slice(0, -1));
			}
		}

		/**
		 * Whether the folder the answer speaks about is the root of the disk the path belongs to.
		 *
		 * The disk is known from the pick in the list of the disks and from the walk of the parents at
		 * opening. It stays unknown only while neither the store nor the list of the destinations names the
		 * storage of the object, and then the top of the path is the only evidence left - the same guess the
		 * drawer lived by before the pick of the disk became explicit.
		 *
		 * @param {number} folderId the answer is about
		 * @param {Array<{ folderId: number, name: string }>} path the drawer stood on
		 * @return {boolean}
		 */
		#isPickedDiskRoot(folderId, path)
		{
			const rootFolderId = Number(this.pickedDisk?.rootFolderId);

			return rootFolderId > 0 ? folderId === rootFolderId : folderId === path[0]?.folderId;
		}

		/**
		 * Replaces the level on screen with the one the path now ends on. The path is shown at once and the
		 * level is waited for under it: the person sees where they arrived without waiting for its contents,
		 * and can leave before they come.
		 *
		 * A step ends whatever was being searched for: the question was asked about the place that is being
		 * left behind, and the list now answers about the place the drawer arrives in.
		 *
		 * A level that has been here before is drawn from what it showed last time and refreshed under the
		 * person: the rows, their notes and the verdict of the place are all replaced by the fresh answer when
		 * it comes. Nothing is confirmable in the meantime - the verdict of the place is asked anew with every
		 * step and is never taken from anywhere else.
		 *
		 * @param {Array<{ folderId: number, name: string }>} path
		 */
		async #openLevel(path)
		{
			const point = new PerfPoint('Disk Destination Level', 'openLevel').start();
			const token = ++this.levelToken;
			const cached = this.levelCache.get(this.#getLevelKey(last(path).folderId));

			this.setState(
				{
					path,
					folders: cached ?? [],
					loading: cached ? CACHED_LOAD : DRILL_LOAD,
					canCreateFolder: false,
					placeOutcome: null,
					levelOutcome: null,
					operationNotice: null,
					...this.#clearSearch(),
				},
				this.#applyNavigation,
			);

			point.startPoint('Place Load');

			const place = await this.#fetchPlace(last(path).folderId);

			point.endPoint('Place Load', {
				source: cached ? 'cache' : 'server',
				itemsCount: place.folders.length,
			});

			if (token !== this.levelToken)
			{
				point.end();

				return;
			}

			this.#showPlace(path, place);
			point.end();
		}

		#handleEnterFolder = (folder) => {
			void this.#openLevel([
				...this.state.path,
				{ folderId: Number(folder.id), name: folder.name },
			]);
		};

		#handleGoBack = () => {
			const { path } = this.state;

			if (path.length > 1)
			{
				void this.#openLevel(path.slice(0, -1));
			}
		};

		/**
		 * The system "back" of Android walks the drawer the way its own controls do instead of closing it from
		 * any depth: a search is taken away first, as the cross of the field would, and a level below the root
		 * of the disk steps one level up, as the arrow of the header does. From the root, and while the first
		 * level is still on its way, there is nowhere to step back to, and the drawer closes.
		 *
		 * A run under way holds the drawer the same way it holds both buttons of the footer: the outcome is
		 * told by the drawer, and the drawer has to be there to tell it.
		 *
		 * @return {boolean} whether the press was answered here; the platform closes the drawer otherwise
		 */
		#handleSystemBack = () => {
			const { pending, path, loading, typedQuery, searchQuery } = this.state;

			if (pending)
			{
				return true;
			}

			// a field erased by hand still shows the rows of the search until the typing settles
			if (Type.isStringFilled(typedQuery) || Type.isStringFilled(searchQuery))
			{
				this.#handleClearQuery();

				return true;
			}

			if (loading !== FIRST_LOAD && path.length > 1)
			{
				this.#handleGoBack();

				return true;
			}

			return false;
		};

		#handleSelectPathLevel = (index) => {
			const { path } = this.state;

			// the chip of the disk is the way to another disk, every chip under it the way back to its level
			if (index === 0)
			{
				this.#openDisks();

				return;
			}

			if (index < path.length - 1)
			{
				void this.#openLevel(path.slice(0, index + 1));
			}
		};

		#openDisks()
		{
			const { objectId, operation } = this.props;

			DestinationDiskDrawer.open(
				{
					objectId,
					operation,
					selectedStorageId: this.pickedDisk?.id ?? null,
					groups: this.diskGroups,
					onLoad: this.#handleDisksLoaded,
					onSelect: this.#handleSelectDisk,
				},
				this.layoutWidget ?? PageManager,
			);
		}

		// The list of the disks outlives the drawer that shows it: that one is opened anew every time, while
		// the life of the pick is the life of this drawer
		#handleDisksLoaded = (groups) => {
			this.diskGroups = groups;
		};

		/**
		 * Another disk is picked: the path of the previous one is dropped whole - a folder of that disk is no
		 * place in this one - and the drawer opens the root of the new disk as its only level.
		 *
		 * @param {DestinationStorage} storage the list of the disks answered with
		 */
		#handleSelectDisk = (storage) => {
			const rootFolderId = Number(storage.rootFolderId);
			const name = resolveStorageName(storage);

			this.pickedDisk = {
				id: Number(storage.id),
				rootFolderId,
				avatar: this.#resolveDiskAvatar(storage, name),
			};

			void this.#openLevel([{ folderId: rootFolderId, name }]);
		};

		/**
		 * What the chip of the disk is drawn with: a picture when there is one, and the letters of the name of
		 * the disk when there is none.
		 *
		 * The picture of a disk of one person is the photo of that person, and the application already holds
		 * it: the store of the users is where every screen of the module takes it from, so the list of the
		 * disks is not waited for. A disk of a group carries a picture of its own, and that one arrives with
		 * the list of the disks alone.
		 *
		 * The letters are always the letters of the disk and never of its owner: the list of the disks draws
		 * the same disk by the same letters, and one disk must not look like two on two surfaces. The shape
		 * follows the same rule and is taken from the kind of the disk alone.
		 *
		 * @param {Object} storage of the slice or of the list of the disks
		 * @param {string} name as the picker shows it
		 * @return {DestinationDiskAvatar}
		 */
		#resolveDiskAvatar(storage, name)
		{
			const shape = resolveStorageAvatarShape(storage);

			if (!isPersonalStorage(storage))
			{
				return { uri: storage?.avatar?.url ?? null, name, shape };
			}

			const ownerId = Number(storage?.entityId) || Number(env.userId);

			return { uri: selectUserById(store.getState(), ownerId)?.avatarSize100 ?? null, name, shape };
		}

		/**
		 * A folder for the destination is created in the place the drawer stands in, and the drawer of the
		 * creation is told nothing else about that place.
		 */
		#handleCreateFolder = () => {
			const { objectId, operation } = this.props;
			const parentFolderId = last(this.state.path).folderId;

			DestinationCreateFolderDrawer.open(
				{
					objectId,
					operation,
					parentFolderId,
					onCreate: (folder, placeOutcome) => {
						this.#handleFolderCreated(parentFolderId, folder, placeOutcome);
					},
				},
				this.layoutWidget ?? PageManager,
			);
		};

		/**
		 * Steps into the folder that was just created, asking the server nothing about it.
		 *
		 * Everything a place on screen is made of arrives with the answer of the creation: the verdict for the
		 * pair "object -> this folder" comes reduced by the access layer, a folder that has only just appeared
		 * holds no folders, and the right to create inside it is the right of the folder it was made in - the
		 * very right that put the icon of the creation on the screen.
		 *
		 * @param {number} parentFolderId the creation was asked in
		 * @param {DestinationFolder} folder the creation answered with
		 * @param {DestinationOutcome} placeOutcome the verdict of that folder as the access layer read it
		 */
		#handleFolderCreated(parentFolderId, folder, placeOutcome)
		{
			if (last(this.state.path)?.folderId !== parentFolderId)
			{
				// the drawer stands elsewhere: a folder made in a place it has left is no step of this one
				return;
			}

			// the counter moves on as on any other step: a level still on its way must not land on top of this one
			++this.levelToken;

			// the creation was reached from the navigation bar, which answers while a search is on screen -
			// and the place it leads into is no answer to that search
			this.setState(this.#clearSearch());

			// the level the folder was made in is not what it was any more, and where the server puts the new
			// row among the others the answer of the creation does not say
			this.levelCache.delete(this.#getLevelKey(last(this.state.path).folderId));

			const path = [
				...this.state.path,
				{ folderId: Number(folder.id), name: folder.name },
			];

			this.#showPlace(path, {
				folders: [],
				levelOutcome: CREATED_LEVEL_OUTCOME,
				placeOutcome,
				canCreateFolder: true,
			});
		}

		/**
		 * Everything the search holds, taken away at once. The place the drawer stands in is not touched: a
		 * search is a look around the disk and never a step, so the level it replaced is still the level.
		 *
		 * @return {Object} the part of the state that holds no search
		 */
		#clearSearch()
		{
			return { ...this.#dropSearchResults(), typedQuery: '', searchQuery: '' };
		}

		/**
		 * @return {Object} the part of the state that shows no rows of a search, the query left alone
		 */
		#dropSearchResults()
		{
			// an answer on its way speaks about a query nobody is waiting for any more
			++this.searchToken;

			return { searchItems: null, searchFailed: false };
		}

		#handleChangeQuery = (query) => {
			this.setState({ typedQuery: query });
			this.searchLater();
		};

		#handleClearQuery = () => {
			this.setState(this.#clearSearch());
		};

		/**
		 * Asks the disk about the query the typing has settled on.
		 *
		 * A query of blanks alone is no search: the server refuses it as such, and a refusal is not what the
		 * person asked for. What was typed stays in the field - taking it away would erase the beginning of a
		 * query that is still being written.
		 *
		 * @param {string} query as it was typed
		 */
		#search(query)
		{
			const term = query.trim();

			this.setState({ ...this.#dropSearchResults(), searchQuery: query });

			if (Type.isStringFilled(term))
			{
				void this.#fetchSearch(term);
			}
		}

		/**
		 * The rows the query names, replacing the level in the list while the query is in the field.
		 *
		 * The counter here is the one of the levels in kind but not in name: a person types faster than the
		 * portal answers, and the answer to the query before last must not be drawn over the one being waited
		 * for. A disappearance goes to the one delivery of events, the same as on every other call.
		 *
		 * @param {string} query trimmed, as the server is asked it
		 */
		async #fetchSearch(query)
		{
			const point = new PerfPoint('Disk Destination Search', 'fetchSearch').start();
			const token = ++this.searchToken;
			const { objectId, operation } = this.props;

			point.startPoint('Search Request');

			const { outcome, items } = await searchDestinationFolders({
				objectId,
				storageId: Number(this.pickedDisk?.id),
				operation,
				query,
			});

			point.endPoint('Search Request', { itemsCount: items.length, status: outcome.status });

			if (token !== this.searchToken)
			{
				point.end();

				return;
			}

			if (outcome.status === 'gone')
			{
				this.#reportGone(this.state.path, outcome);
				point.end();

				return;
			}

			// nothing found and the search having broken are two different answers, and the list tells them
			// apart: an empty list on its own would read as "nothing found" whatever happened
			this.setState(
				outcome.status === 'allowed'
					? { searchItems: items, searchFailed: false }
					: { searchItems: null, searchFailed: true },
			);

			point.end();
		}

		// The same query once more: what broke is the call and not what was asked
		#handleRetrySearch = () => {
			const query = this.#getSearchTerm();

			this.setState(this.#dropSearchResults());
			void this.#fetchSearch(query);
		};

		/**
		 * A found folder becomes the place the drawer stands in, and the search is over: it answered where the
		 * folder lies, and from here on the folder is an ordinary place - its level is asked for and the
		 * pre-check runs exactly as after a step into a row of a level. There is nothing to come back to any
		 * more, which is why an empty query after this leads nowhere.
		 *
		 * @param {DestinationFoundFolder} folder the search answered with
		 */
		#handleSelectFoundFolder = (folder) => {
			const path = this.#readFoundPath(folder);

			if (path.length === 0)
			{
				// the answer named no path for the row: an ancestor of the folder is gone, and with it the way
				// to the folder itself
				showErrorToast(
					{
						message: Loc.getMessage(
							'M_DISK_DESTINATION_PICKER_TOAST_FOLDER_GONE',
							{ '#NAME#': folder.name },
						),
					},
					this.layoutWidget,
				);

				return;
			}

			// the search is over, and the list under the keyboard is about to be read
			Keyboard.dismiss();

			void this.#openLevel(path);
		};

		/**
		 * The path of a found folder as the answer tells it. The client builds none of it: it knows no
		 * ancestors of a folder it has not walked to, and a guessed one would draw a place that does not exist.
		 *
		 * @param {DestinationFoundFolder} folder the search answered with
		 * @return {Array<{ folderId: number, name: string }>} empty when the answer named no path
		 */
		#readFoundPath(folder)
		{
			const segments = Type.isArray(folder.path) ? folder.path : [];
			const storage = selectStorageById(store.getState(), Number(this.pickedDisk?.id));

			return segments.map(({ id, name }, index) => ({
				folderId: Number(id),
				// the tree calls the root of a disk by its folder - the personal one by the name of its owner -
				// while the drawer calls it by the disk everywhere else
				name: index === 0 ? resolveStorageName(storage, name) : name,
			}));
		}

		/**
		 * @return {string} what is being searched for, empty while the list answers about the level
		 */
		#getSearchTerm()
		{
			return this.state.searchQuery.trim();
		}

		/**
		 * @return {boolean} whether the list shows the answer of a search instead of the level
		 */
		#isSearching()
		{
			return Type.isStringFilled(this.#getSearchTerm());
		}

		#handleCancel = () => {
			this.layoutWidget?.close();
		};

		// The place is asked about again, the same way the person would get here by walking
		#handleRetryPlace = () => {
			void this.#openLevel(this.state.path);
		};

		#handleConfirm = () => {
			void this.#applyOperation();
		};

		// The same run once more: the same object, the same place, the same policy of the name
		#handleRetryApply = () => {
			void this.#applyOperation(this.appliedConflictPolicy, this.appliedPath, this.appliedLevelToken);
		};

		/**
		 * Runs the operation on the place the drawer stands in and answers for what came back (ALG-01).
		 *
		 * The verdict of the pre-check turned the confirmation on, but it does not decide anything here: the
		 * server resolves rights, space and the name again, and the place may have changed while the person
		 * was choosing. So a refusal of the run is shown exactly the way a refusal of the place is, a
		 * disappearance goes to the one delivery of events, and only a run that went through closes the
		 * drawer.
		 *
		 * The run belongs to the place it was started on and carries it along: only the two buttons of the
		 * footer wait for the outcome, while the level under them stays live. Whatever comes back - a name
		 * the place already holds, a refusal, the outcome itself - is answered about that place, and never
		 * about the one the person has walked to in the meantime. The level the run was started on is
		 * carried along with the path, because a refusal can only be drawn while that level is still there
		 * (`#reportRefusedRun`).
		 *
		 * @param {DestinationConflictPolicy} [conflictPolicy] what to do with a name the folder already holds
		 * @param {?Array<{ folderId: number, name: string }>} [path] the place to run on; the one on screen
		 *   when the run is started from it
		 * @param {?number} [levelToken] the level of that place; the one on screen together with the path
		 */
		async #applyOperation(conflictPolicy = CONFLICT_POLICY_REPORT, path = null, levelToken = null)
		{
			if (this.state.pending)
			{
				return;
			}

			const { objectId, operation } = this.props;
			const runPath = path ?? this.state.path;
			const runToken = levelToken ?? this.levelToken;
			const point = new PerfPoint('Disk Destination Apply', operation).start();

			this.appliedConflictPolicy = conflictPolicy;
			this.appliedPath = runPath;
			this.appliedLevelToken = runToken;
			this.setState({ pending: true, operationNotice: null });

			point.startPoint('Apply');

			const { outcome, object, destination } = await applyDestination({
				objectId,
				folderId: last(runPath).folderId,
				operation,
				conflictPolicy,
			});

			point.endPoint('Apply', { status: outcome.status });

			if (outcome.status === 'name_conflict')
			{
				this.setState({ pending: false }, () => this.#openNameConflict(runPath, runToken));
				point.end();

				return;
			}

			if (outcome.status === 'gone')
			{
				this.setState({ pending: false });
				this.#reportGone(runPath, outcome);
				point.end();

				return;
			}

			if (outcome.status !== 'allowed' || !object || !destination)
			{
				this.#reportRefusedRun(outcome, runToken);
				point.end();

				return;
			}

			if (operation === 'move')
			{
				await this.#followMovedObject(object, destination, point);
			}
			else
			{
				// a copy is a new object of the server, and it enters the store the way the server describes
				// it - which row of which list it becomes is the screen's own decision
				point.startPoint('Fetch Copy');
				await fetchObjectWithRights(object.id);
				point.endPoint('Fetch Copy');
			}

			this.layoutWidget?.close();
			this.#showOutcomeToast(object, destination, runPath);
			point.end();
		}

		/**
		 * The place already holds the name of the object, and the run is what said so. What to do about it is
		 * asked in a drawer of its own: the place itself is in order, and the only thing left to decide is the
		 * name the arriving object will carry.
		 *
		 * @param {Array<{ folderId: number, name: string }>} path the run was made on
		 * @param {number} levelToken the level of that place
		 */
		#openNameConflict(path, levelToken)
		{
			DestinationNameConflictDrawer.open(
				{
					objectIsFolder: this.objectIsFolder,
					objectName: selectById(store.getState(), this.props.objectId)?.name ?? '',
					folderName: last(path).name,
					onKeepBoth: () => this.#handleKeepBoth(path, levelToken),
				},
				this.layoutWidget ?? PageManager,
			);
		}

		/**
		 * The same run once more, with the name of the arriving object left to the server.
		 *
		 * @param {Array<{ folderId: number, name: string }>} path the refused run was made on
		 * @param {number} levelToken the level of that place
		 */
		#handleKeepBoth(path, levelToken)
		{
			void this.#applyOperation(CONFLICT_POLICY_KEEP_BOTH, path, levelToken);
		}

		/**
		 * A refusal of the run is told where it belongs: the card stands under the path of the place the run
		 * was made on and its repeat runs there again, so it is drawn only while that place is still the one
		 * on screen. Once the person has walked on, the place they now stand in has a verdict of its own and
		 * the card would speak over it about a folder they have left.
		 *
		 * What is said instead depends on the wording. The closed list of reasons advises picking another
		 * place, which is nothing to tell about a place already left, so such a refusal only unlocks the
		 * footer. A run that simply broke speaks about the object and where it stayed - that is needed
		 * wherever the person is, and it comes as a toast over the drawer, the way a disappearance does.
		 *
		 * @param {DestinationOutcome} outcome of the run
		 * @param {number} runToken the level the run was made on
		 */
		#reportRefusedRun(outcome, runToken)
		{
			const notice = this.#resolveOperationNotice(outcome);

			if (runToken === this.levelToken)
			{
				this.setState({ pending: false, operationNotice: notice });

				return;
			}

			this.setState({ pending: false });

			if (notice !== OPERATION_FAILED_NOTICE)
			{
				return;
			}

			showErrorToast(
				{
					message: notice.getText({
						objectIsFolder: this.objectIsFolder,
						operation: this.props.operation,
					}),
				},
				this.layoutWidget,
			);
		}

		/**
		 * A refusal the closed list names is a state of the place, and the card that says it is the same one
		 * the pre-check uses. Everything else is the run itself having broken, and that card offers to
		 * repeat the run rather than to ask about the place again.
		 *
		 * @param {DestinationOutcome} outcome of the run
		 * @return {Object} descriptor of the card
		 */
		#resolveOperationNotice(outcome)
		{
			if (outcome.status === 'denied')
			{
				return PLACE_NOTICES.get(outcome.reason) ?? OPERATION_FAILED_NOTICE;
			}

			return OPERATION_FAILED_NOTICE;
		}

		/**
		 * The store follows the object the run of a move answered with.
		 *
		 * Inside one disk it is the very object that was sent, and only its place changes. To another disk the
		 * server carries it by creating a new object and marking the old one deleted, so the identifier of the
		 * answer is another one: the object that was sent lies in the bin and leaves every list, and the one
		 * that really arrived is read from the server with the rights and the disk of its own.
		 *
		 * @param {DestinationAppliedObject} object the operation answered with
		 * @param {DestinationAppliedFolder} destination the operation answered with
		 * @param {PerfPoint} point the measurement of the run the reading is a phase of
		 */
		async #followMovedObject(object, destination, point)
		{
			const objectId = Number(this.props.objectId);
			const movedId = Number(object.id);

			if (movedId === objectId)
			{
				this.#changeObjectParent(objectId, destination.id);

				return;
			}

			store.dispatch(filesRemoved([objectId]));

			point.startPoint('Fetch Moved');
			await fetchObjectWithRights(movedId);
			point.endPoint('Fetch Moved');
		}

		/**
		 * The moved object keeps living in the store - only its parent is now the folder the server put it
		 * into. Which lists stop showing it is decided by the screens and not here.
		 *
		 * @param {number} objectId
		 * @param {number} folderId the operation answered with
		 */
		#changeObjectParent(objectId, folderId)
		{
			const object = selectById(store.getState(), objectId);

			if (!object)
			{
				return;
			}

			store.dispatch(filesUpserted([{ ...object, parentId: Number(folderId) }]));
		}

		/**
		 * The outcome is told on the host screen: the drawer is already leaving, and a toast of a closing
		 * widget is never seen. The place is named by the answer of the operation and not by what was picked,
		 * because the folder may have been renamed while the operation was running - except for the root of a
		 * disk, which the answer names by its folder while the drawer, and the whole browser of the disk,
		 * call it by the disk.
		 *
		 * @param {DestinationAppliedObject} object the operation answered with
		 * @param {DestinationAppliedFolder} destination the operation answered with
		 * @param {Array<{ folderId: number, name: string }>} path the operation was run from
		 */
		#showOutcomeToast(object, destination, path)
		{
			const isDiskRoot = path.length === 1;

			showToast({
				message: Loc.getMessage(
					this.#getOutcomeMessageId(object.isFolder === true),
					{ '#NAME#': isDiskRoot ? last(path).name : destination.name },
				),
				icon: Icon.CHECK,
				buttonText: Loc.getMessage('M_DISK_DESTINATION_PICKER_TOAST_GO_TO_FOLDER'),
				onButtonTap: () => {
					// the place belongs to the disk it was picked on, which is not the disk of the screen the
					// drawer was opened from as soon as the object was carried to another one
					const storageId = this.pickedDisk?.id ?? this.props.context?.storageId;

					openFolder(destination.id, { storageId })
						.catch((error) => console.error('DestinationPicker: failed to open the place', error))
					;
				},
			});
		}

		#getOutcomeMessageId(objectIsFolder)
		{
			if (this.props.operation === 'copy')
			{
				return objectIsFolder
					? 'M_DISK_DESTINATION_PICKER_TOAST_COPIED_FOLDER'
					: 'M_DISK_DESTINATION_PICKER_TOAST_COPIED_FILE';
			}

			return objectIsFolder
				? 'M_DISK_DESTINATION_PICKER_TOAST_MOVED_FOLDER'
				: 'M_DISK_DESTINATION_PICKER_TOAST_MOVED_FILE';
		}

		#applyNavigation = () => {
			this.layoutWidget?.setTitle({ text: this.#getTitle(), type: 'dialog' }, true);
			this.layoutWidget?.setLeftButtons(this.#getLeftButtons());
			this.layoutWidget?.setRightButtons(this.#getRightButtons());
		};

		#getLeftButtons()
		{
			if (this.state.path.length < 2)
			{
				return [];
			}

			return [
				{
					type: 'back',
					testId: this.getTestId('back-btn'),
					callback: this.#handleGoBack,
				},
			];
		}

		#getRightButtons()
		{
			if (!this.state.canCreateFolder)
			{
				return [];
			}

			return [
				{
					type: Icon.FOLDER_PLUS.getIconName(),
					testId: this.getTestId('create-folder-btn'),
					color: Color.base2.toHex(),
					callback: this.#handleCreateFolder,
				},
			];
		}

		#getTitle()
		{
			const { path } = this.state;

			return path.length > 1 ? last(path).name : this.#getOperationTitle();
		}

		#getOperationTitle()
		{
			if (this.props.operation === 'copy')
			{
				return Loc.getMessage('M_DISK_DESTINATION_PICKER_TITLE_COPY');
			}

			return Loc.getMessage(
				this.objectIsFolder
					? 'M_DISK_DESTINATION_PICKER_TITLE_MOVE_FOLDER'
					: 'M_DISK_DESTINATION_PICKER_TITLE_MOVE_FILE',
			);
		}

		render()
		{
			const notice = this.#resolveNotice();

			return Box(
				{
					testId: this.getTestId('picker'),
					backgroundColor: Color.bgSecondary,
					withScroll: true,
					safeArea: { bottom: true },
					footer: this.#renderFooter(),
				},
				this.#renderSearch(),
				this.#renderPath(),
				this.#renderNotice(notice),
				this.#renderLevel(notice),
			);
		}

		/**
		 * The search stands above the path, in the room the header was built with: it speaks about the whole
		 * disk and not about the level under it, so it is the first thing of the column and stays in place
		 * while the list below is replaced.
		 *
		 * There is nothing to search through until the disk of the pick is known, and while the first level is
		 * on its way neither the path nor the footer is live either - the field arrives together with them.
		 */
		#renderSearch()
		{
			if (this.state.loading === FIRST_LOAD || !this.pickedDisk)
			{
				return null;
			}

			return DestinationSearchBar({
				testId: this.getTestId('search'),
				query: this.state.typedQuery,
				onChange: this.#handleChangeQuery,
				onClear: this.#handleClearQuery,
			});
		}

		/**
		 * What is wrong with the place the drawer stands in, right under the path bar: the reading order is
		 * "where I am" - "what is wrong with this place" - "what is inside it".
		 *
		 * @param {?Object} notice
		 */
		#renderNotice(notice)
		{
			if (!notice)
			{
				return null;
			}

			// a card about the run repeats the run, a card about the place asks about the place again
			const onRetry = this.state.operationNotice ? this.#handleRetryApply : this.#handleRetryPlace;

			return DestinationNoticeCard({
				testId: this.getTestId('notice'),
				text: notice.getText({
					objectIsFolder: this.objectIsFolder,
					operation: this.props.operation,
				}),
				graphic: notice.graphic,
				tone: notice.tone,
				onRetry: notice.withRetry ? onRetry : null,
			});
		}

		/**
		 * The verdict of the place speaks first: it is the answer about the very thing the person is choosing.
		 * A level that did not arrive is named only when the place itself has nothing to object to - and it is
		 * named, instead of looking like a folder with no folders inside.
		 *
		 * A reason outside the closed list ends up in the same card as a broken call: the interface does not
		 * invent wordings for reasons it does not know.
		 *
		 * What the last run of the operation reported speaks before all of that: it is the answer about the
		 * very action the person has already asked for, and it is dropped as soon as the place changes.
		 *
		 * @return {?Object} descriptor of the card, null when the place is in order or still being loaded
		 */
		#resolveNotice()
		{
			const { loading, placeOutcome, levelOutcome, operationNotice } = this.state;

			if (loading)
			{
				return null;
			}

			if (operationNotice)
			{
				return operationNotice;
			}

			if (placeOutcome.status === 'denied')
			{
				return PLACE_NOTICES.get(placeOutcome.reason) ?? FAILED_NOTICE;
			}

			const somethingFailed = placeOutcome.status === 'failed' || levelOutcome.status === 'failed';

			return somethingFailed ? FAILED_NOTICE : null;
		}

		#renderPath()
		{
			if (this.state.loading === FIRST_LOAD)
			{
				return View(
					{
						testId: this.getTestId('skeleton-path'),
						style: {
							paddingHorizontal: Indent.XL3.toNumber(),
							paddingVertical: Indent.M.toNumber(),
						},
					},
					Line(SKELETON_PATH_WIDTH, SKELETON_PATH_HEIGHT),
				);
			}

			return DestinationPathBar({
				testId: this.getTestId('path-bar'),
				levels: this.state.path,
				diskAvatar: this.pickedDisk?.avatar ?? null,
				onSelect: this.#handleSelectPathLevel,
			});
		}

		/**
		 * @param {?Object} notice shown above the level, when the place has something to say about itself
		 */
		#renderLevel(notice)
		{
			const { loading, folders } = this.state;

			// what was asked for stands instead of the level: the accumulated path is left alone, and an empty
			// query brings the level back without a single request
			if (this.#isSearching())
			{
				return this.#renderSearchResults();
			}

			// rows kept from the previous visit stand while the fresh answer is on its way; the skeleton is for
			// a level there is nothing to show for at all
			if (loading === FIRST_LOAD || loading === DRILL_LOAD)
			{
				return this.#renderRowsSkeleton(loading === FIRST_LOAD ? FIRST_LOAD_ROWS : DRILL_LOAD_ROWS);
			}

			if (folders.length === 0)
			{
				// a place that already explains itself is not also called an ordinary folder with nothing inside
				return notice ? null : StatusBlock({
					// the block of the search stands in the same place of the column and keeps the locator it
					// was mounted with, so the two are told apart by their keys and never reused for each other
					key: 'level-empty',
					testId: this.getTestId('level-empty'),
					title: Loc.getMessage('M_DISK_DESTINATION_PICKER_LEVEL_EMPTY'),
					image: IconView({
						icon: resolveFolderIcon(),
						size: EMPTY_LEVEL_ICON_SIZE,
						color: null,
					}),
					style: {
						paddingVertical: Indent.XL4.toNumber(),
					},
				});
			}

			return View(
				{ testId: this.getTestId('level') },
				...folders.map((folder) => DestinationFolderRow({
					testId: this.getTestId(`folder-row-${folder.id}`),
					folder,
					objectIsFolder: this.objectIsFolder,
					onClick: this.#handleEnterFolder,
				})),
			);
		}

		/**
		 * What the query was answered: the rows, the absence of them, or the call having broken. The three are
		 * drawn apart on purpose - an empty list shown for a refusal would claim the disk holds no such folder.
		 *
		 * A found folder is drawn by the very row of a level, with the note of its verdict: the server sends
		 * it in the shape of a level row exactly so that the answer needs no row of its own.
		 */
		#renderSearchResults()
		{
			const { searchItems, searchFailed } = this.state;

			if (searchFailed)
			{
				return DestinationNoticeCard({
					testId: this.getTestId('search-notice'),
					text: Loc.getMessage('M_DISK_DESTINATION_PICKER_SEARCH_FAILED'),
					graphic: DestinationNoticeGraphic.CONNECTION_ERROR,
					tone: DestinationNoticeTone.WARNING,
					onRetry: this.#handleRetrySearch,
				});
			}

			if (!searchItems)
			{
				return this.#renderRowsSkeleton(DRILL_LOAD_ROWS);
			}

			if (searchItems.length === 0)
			{
				return StatusBlock({
					key: 'search-empty',
					testId: this.getTestId('search-empty'),
					title: Loc.getMessage('M_DISK_DESTINATION_PICKER_SEARCH_EMPTY_TITLE'),
					description: Loc.getMessage('M_DISK_DESTINATION_PICKER_SEARCH_EMPTY_TEXT'),
					image: IconView({
						icon: resolveFolderIcon(),
						size: EMPTY_LEVEL_ICON_SIZE,
						color: null,
					}),
					style: {
						paddingVertical: Indent.XL4.toNumber(),
					},
				});
			}

			return View(
				{ testId: this.getTestId('search-results') },
				...searchItems.map((folder) => DestinationFolderRow({
					testId: this.getTestId(`search-row-${folder.id}`),
					folder,
					objectIsFolder: this.objectIsFolder,
					onClick: this.#handleSelectFoundFolder,
				})),
			);
		}

		#renderRowsSkeleton(count)
		{
			return View(
				{ testId: this.getTestId('skeleton-rows') },
				...Array.from({ length: count }, (ignored, index) => View(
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
						Line(SKELETON_ICON_SIZE, SKELETON_ICON_SIZE, 0, 0, SKELETON_ICON_CORNER),
					),
					Line(SKELETON_NAME_WIDTH, SKELETON_NAME_HEIGHT),
				)),
			);
		}

		/**
		 * The confirmation and the way out, pinned under the content so that they never compete with the
		 * message about the place. Until the first level arrives there is nothing to confirm yet and the
		 * footer holds the skeleton of both buttons; from the next level on the buttons are live, and the
		 * skeleton belongs to the list alone.
		 */
		#renderFooter()
		{
			const isFirstLoad = this.state.loading === FIRST_LOAD;

			return BoxFooter(
				{ testId: this.getTestId(isFirstLoad ? 'skeleton-footer' : 'footer') },
				isFirstLoad ? this.#renderFooterSkeleton() : this.#renderFooterButtons(),
			);
		}

		/**
		 * The verdict of the place is the only thing the confirmation listens to: the notes of the rows speak
		 * about other folders, and while the verdict is on its way there is nothing to listen to at all.
		 *
		 * A run already under way owns both buttons of the footer: the confirmation carries the waiting and
		 * stops answering taps, and leaving is held back until the outcome is known. The level itself stays
		 * live under them - the run carries the place it was started on and does not read it off the screen.
		 */
		#renderFooterButtons()
		{
			const { pending, placeOutcome } = this.state;
			const isAllowed = placeOutcome?.status === 'allowed';

			return View(
				{ style: { flexDirection: 'row' } },
				View(
					{ style: { flex: 1, marginRight: Indent.M.toNumber() } },
					Button({
						testId: this.getTestId('cancel-btn'),
						text: Loc.getMessage('M_DISK_DESTINATION_PICKER_CANCEL'),
						design: ButtonDesign.OUTLINE,
						size: ButtonSize.L,
						stretched: true,
						disabled: pending,
						onClick: this.#handleCancel,
					}),
				),
				View(
					{ style: { flex: 1 } },
					Button({
						// the locator of a disabled button carries the state on its own, added by the component
						testId: this.getTestId('confirm-btn'),
						text: Loc.getMessage('M_DISK_DESTINATION_PICKER_CONFIRM'),
						design: ButtonDesign.FILLED,
						size: ButtonSize.L,
						stretched: true,
						disabled: !isAllowed,
						loading: pending,
						onClick: this.#handleConfirm,
					}),
				),
			);
		}

		#renderFooterSkeleton()
		{
			return View(
				{ style: { flexDirection: 'row' } },
				View(
					{ style: { flex: 1, marginRight: Indent.M.toNumber() } },
					Line('100%', SKELETON_BUTTON_HEIGHT, 0, 0, SKELETON_BUTTON_CORNER),
				),
				View(
					{ style: { flex: 1 } },
					Line('100%', SKELETON_BUTTON_HEIGHT, 0, 0, SKELETON_BUTTON_CORNER),
				),
			);
		}
	}

	module.exports = { DestinationPickerDrawer };
});
