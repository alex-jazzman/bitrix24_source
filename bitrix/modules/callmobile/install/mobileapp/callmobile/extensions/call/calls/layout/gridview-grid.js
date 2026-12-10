jn.define('call/calls/layout/gridview-grid', (require, exports, module) => {
	const { UserCard } = require('call/calls/layout/user-card');
	const { GridUserCount } = require('call/const');
	const Utils = require('src/util');
	const {
		USER_DATA_BAKED_FIELDS,
		sameViewableIds,
		sameUsersOrder,
		sameUsersContent,
		snapshotUsersContent,
		computeStreamSig,
		computeReactionBadgeSig,
	} = require('src/comparators');
	const MobileUtils = require('utils/function');

	// Native GridView sections virtualization. Every section needs a unique `key`:
	// JNGridView.applyDiff builds Dictionary(uniqueKeysWithValues:) from section keys,
	// so duplicates crash the app via Swift _assertionFailure. See SDD §SEC-01.
	const SECTION_SIZE = 10;

	class GridViewGrid extends LayoutComponent
	{
		constructor(props = {})
		{
			super(props);
			this.gridViewRef = null;
			this.userRegistry = props.userRegistry;
			this.userId = env.userId;
			this.onUserClick = props.onUserClick;
			this.onLongTap = props.onLongTap;
			this.onReplaceCamera = props.onReplaceCamera;
			this.onViewableItemsChanged = props.onViewableItemsChanged;
			// Visibility keys on POSITION (absolute index), not user id. Native GridView
			// reports viewability geometrically (section+row) via onViewableItemsChanged. On a
			// data reorder the viewport does not move, so the last reported positions stay valid
			// — whatever id the ranker swaps onto a visible position is therefore viewable. An
			// id-keyed set got this wrong: a promoted id was absent from the set until the next
			// scroll, rendering an avatar over a live stream.
			this.prevViewablePositions = new Set();
			// Pre-reorder visible window captured on an order change; consumed (one-shot) by the next
			// handleViewableItemsChanged to keep the window from shrinking on the reorder-induced native
			// callback. See update() and handleViewableItemsChanged().
			this.reorderViewportFloor = null;
			this.initialVisibilityFallbackEnabled = props.initialVisibilityFallbackEnabled !== false;
			this.rows = props.rows || this.getDefaultRowsCount();
			this.handleViewableItemsChangedDebounced = MobileUtils.debounce(
				this.handleViewableItemsChanged.bind(this),
				500,
			);

			this.lastStreamSig = computeStreamSig(props.videoStreams);
			this.lastReactionBadgeSig = computeReactionBadgeSig(props.reactionBadges);
			this.lastUserContentSnapshot = snapshotUsersContent(props.connectedUsers || []);

			// Visible sections ± 1 buffer; starts with 3 sections (~30 items),
			// the first handleViewableItemsChanged overwrites it with actual data.
			this.activeSectionSet = new Set([0, 1, 2]);
			this.sectionedData = [];
			// Bumped on every strip re-push so the payload native receives differs from the one it
			// already holds; see forceUpdateVisibleRows.
			this.rebindNonce = 0;

			this.state = {
				connectedUsers: props.connectedUsers || [],
				panelVisible: props.panelVisible,
				gridContainerHeight: props.gridContainerHeight,
				gridContainerWidth: props.gridContainerWidth,
				videoStreams: props.videoStreams,
				reactionBadges: props.reactionBadges || {},
				mirrorLocalVideo: props.mirrorLocalVideo,
				viewableIds: props.viewableIds || [],
				orientation: props.orientation || 'vertical',
				itemWidth: props.itemWidth || null,
				itemHeight: props.itemHeight || null,
				getConnectedUserCount: props.getConnectedUserCount,
			};
		}

		// Kick native re-populate after mount with retries: on return from fold
		// (Mantis 250774) CallLayout drops the grid instance and uses a status toggle to
		// force JN to unmount+mount. The new instance lands here — but `gridViewRef` is
		// set by the native side asynchronously. Fire `forceUpdateVisibleRows` with several
		// delays; the first attempt that catches the ref guarantees a native
		// `updateRows(items)`. On the first regular mount the refresh is safe:
		// prepareItems yields the same set that render has just shown.
		componentDidMount()
		{
			const kickDelays = [50, 150, 400, 800];
			kickDelays.forEach((ms) => {
				setTimeout(() => {
					if (this.gridViewRef)
					{
						this.forceUpdateVisibleRows();
					}
				}, ms);
			});
		}

		update(updatedProps)
		{
			if (!this.hasMeaningfulChange(updatedProps))
			{
				return;
			}

			const panelVisibleChanged = 'panelVisible' in updatedProps
				&& updatedProps.panelVisible !== this.state.panelVisible;

			const dimensionsChanged = ('itemWidth' in updatedProps && updatedProps.itemWidth !== this.state.itemWidth)
				|| ('itemHeight' in updatedProps && updatedProps.itemHeight !== this.state.itemHeight);

			const orientationChanged = 'orientation' in updatedProps
				&& updatedProps.orientation !== this.state.orientation;

			// A ranker reorder (swap/promotion) permutes tile positions without a scroll. Native
			// GridView diffs `data` by `key` (user id) and MOVES a promoted tile's cell to its new
			// slot but does NOT re-run `renderItem` for it — so the cell keeps the content it
			// rendered off-screen (`isViewable=false` → avatar), even though render() now hands it
			// `isViewable=true`. render() commits the move; a deferred `forceUpdateVisibleRows`
			// then re-pushes the fresh position-based props via `updateRows` (the same channel the
			// scroll path uses), so the promoted tile shows its live stream immediately instead of
			// staying an avatar until an unrelated in-place re-render (e.g. panel toggle). Gated to
			// order changes: pure in-place content changes (talking, camera on/off without a move)
			// keep their cell position, so native re-renders them on its own — no push needed.
			const orderChanged = 'connectedUsers' in updatedProps
				&& !sameUsersOrder(updatedProps.connectedUsers, this.state.connectedUsers);

			if ('rows' in updatedProps && updatedProps.rows !== this.rows)
			{
				this.rows = updatedProps.rows;
			}

			this.setState(updatedProps);

			if ('connectedUsers' in updatedProps)
			{
				this.lastUserContentSnapshot = snapshotUsersContent(updatedProps.connectedUsers);
			}

			if ('videoStreams' in updatedProps)
			{
				this.lastStreamSig = computeStreamSig(updatedProps.videoStreams);
			}

			if ('reactionBadges' in updatedProps)
			{
				this.lastReactionBadgeSig = computeReactionBadgeSig(updatedProps.reactionBadges);
			}

			if (orderChanged && this.prevViewablePositions.size > 0)
			{
				// A reorder does not move the viewport, so the visible window cannot shrink. Native's
				// next onViewableItemsChanged transiently drops the just-moved-into position; when that
				// is the max/min edge the reported set stays contiguous and handleViewableItemsChanged
				// has no interior gap to fill. Record the pre-reorder window so the next callback is
				// floored to it (one-shot, cleared on use).
				let floorMin = Infinity;
				let floorMax = -Infinity;
				this.prevViewablePositions.forEach((position) => {
					if (position < floorMin) floorMin = position;
					if (position > floorMax) floorMax = position;
				});
				this.reorderViewportFloor = { min: floorMin, max: floorMax };
			}

			if (dimensionsChanged || orientationChanged || orderChanged)
			{
				setTimeout(() => this.forceUpdateVisibleRows(), 0);
			}
		}

		forceUpdateVisibleRows(updatedProps = {})
		{
			if (!this.gridViewRef)
			{
				return;
			}

			const users = updatedProps.connectedUsers || this.state.connectedUsers || [];
			const items = this.prepareItems(users);

			// A reorder carries each cell's payload along with the cell, so the payload of a moved
			// tile is byte-identical to what native already holds and `updateRows` is a no-op for it:
			// the promoted tile keeps the surface it rendered off-screen. Measured on device (31.07):
			// the tile stayed blank for 5s across a bare re-render and only repainted once an
			// unrelated payload field changed. The nonce makes the pushed payload differ so native
			// re-runs renderItem for the moved cells. Strip only (`rows: 1`) — the multi-row grid
			// recovers through its own visibility flip and must not pay for extra repaints.
			if (this.rows === 1)
			{
				this.rebindNonce += 1;
				items.forEach((item) => {
					item.data.rebindNonce = this.rebindNonce;
				});
			}

			this.gridViewRef.updateRows(items);
		}

		getDefaultRowsCount()
		{
			const isLandscape = Utils.getIsLandscapeOrientation();
			return isLandscape ? 4 : 2;
		}

		snapshotUserData(data)
		{
			const snapshot = {};
			for (const field of USER_DATA_BAKED_FIELDS)
			{
				snapshot[field] = data[field];
			}

			// Native GridView invalidates a cell only when its item payload changes, and the stream is not in
			// that payload: renderItem reads it from `state.videoStreams`. `cameraState` used to double as
			// that invalidation channel (see update()), but it is a UNION of two inputs, not a mirror of
			// either: `cameraSignal === true` OR a live stream (CAMERA INVARIANT in extension.js). Only on the
			// "signal is true" branch is the union pinned and the payload stops following the stream (true
			// before the track arrives, still true after it goes), leaving a stale frame in the cell; with the
			// signal false or null `cameraState` still follows the stream, which is why transports with no
			// incoming camera signal (voximplant, bitrix-dev, and `plain` before Mantis 254004) kept the
			// channel intact. Hence this dedicated slot. It matches renderItem in reading a falsy entry as
			// "no stream", and deliberately diverges in NOT gating on `isViewable`: handleViewableItemsChanged reuses
			// `data` from the sectionedData built at the PREVIOUS visibility and overrides only `isViewable`, so a gated
			// flag would ship stale and cost an extra repaint tick (measured: 1 vs 0); do not add the gate. Written
			// after the loop: USER_DATA_BAKED_FIELDS is the shared comparator contract and must not grow.
			snapshot.hasVideoStream = Boolean(this.state.videoStreams && this.state.videoStreams[data.id]);

			// Own slot like hasVideoStream; CallLayout keeps the badge object stable, so repaints do not diff as badge changes.
			snapshot.reaction = (this.state.reactionBadges && this.state.reactionBadges[data.id]) || null;

			return snapshot;
		}

		hasMeaningfulChange(updatedProps)
		{
			if (!updatedProps || Object.keys(updatedProps).length === 0)
			{
				return false;
			}

			// Scalars are compared with !==
			const scalarFields = [
				'panelVisible',
				'mirrorLocalVideo',
				'gridContainerWidth',
				'gridContainerHeight',
				'orientation',
				'itemWidth',
				'itemHeight',
				'getConnectedUserCount',
			];

			for (const field of scalarFields)
			{
				if (field in updatedProps && updatedProps[field] !== this.state[field])
				{
					return true;
				}
			}

			// rows lives in this.rows, not in state
			if ('rows' in updatedProps && updatedProps.rows !== this.rows)
			{
				return true;
			}

			if ('viewableIds' in updatedProps
				&& !sameViewableIds(updatedProps.viewableIds, this.state.viewableIds))
			{
				return true;
			}

			if ('connectedUsers' in updatedProps
				&& !sameUsersContent(updatedProps.connectedUsers, this.lastUserContentSnapshot))
			{
				return true;
			}

			if ('videoStreams' in updatedProps)
			{
				const newSig = computeStreamSig(updatedProps.videoStreams);
				if (newSig !== this.lastStreamSig)
				{
					return true;
				}
			}

			if ('reactionBadges' in updatedProps
				&& computeReactionBadgeSig(updatedProps.reactionBadges) !== this.lastReactionBadgeSig)
			{
				return true;
			}

			return false;
		}

		prepareItems(users)
		{
			const viewablePositions = this.prevViewablePositions;
			// Native GridView may not emit onViewableItemsChanged before the first render (or
			// fires it with a 500ms debounce). Until that first callback arrives treat the
			// first-page positions as viewable so video renders immediately; afterwards
			// visibility is purely position-based. Disabled for pin/screenshare grids (rows: 1).
			const initialFallback = this.initialVisibilityFallbackEnabled && viewablePositions.size === 0;

			return users.map((user, index) => ({
				key: user.data.id.toString(),
				type: 'user',
				data: this.snapshotUserData(user.data),
				index,
				isViewable: viewablePositions.has(index)
					|| (initialFallback && index < GridUserCount.fullFirstPageCount),
				panelVisible: this.state.panelVisible,
				mirrorLocalVideo: user.data.id === Number(this.userId)
					? this.state.mirrorLocalVideo
					: undefined,
			}));
		}

		prepareSectionedData(users)
		{
			const viewablePositions = this.prevViewablePositions;
			// Initial-mount fallback — see prepareItems.
			const initialFallback = this.initialVisibilityFallbackEnabled && viewablePositions.size === 0;
			const sections = [];
			// Native GridView lays items out in `nativeRows` rows (see `params.rows` in
			// render()). SECTION_SIZE must be a multiple of nativeRows, otherwise every
			// section ends with empty cells. Round up.
			const nativeRows = this.props.rows || this.getDefaultRowsCount();
			const sectionSize = Math.ceil(SECTION_SIZE / nativeRows) * nativeRows;
			// Orientation is part of the section key: on rotation the keys change, native
			// does reloadData and UserCards are recreated with fresh sizes
			// (getGridViewItemSize reads device.screen).
			const orientationTag = Utils.getIsLandscapeOrientation() ? 'l' : 'p';

			for (let i = 0; i < users.length; i += sectionSize)
			{
				const chunk = users.slice(i, i + sectionSize);
				sections.push({
					// SEC-01 (NORMATIVE): every section key must be unique —
					// JNGridView.applyDiff (JNGridView.swift:277) builds
					// Dictionary(uniqueKeysWithValues:) from section keys, duplicates
					// crash the app via Swift _assertionFailure.
					key: `s${Math.floor(i / sectionSize)}-${orientationTag}`,
					items: chunk.map((user, j) => ({
						key: user.data.id.toString(),
						type: 'user',
						data: this.snapshotUserData(user.data),
						index: i + j,
						isViewable: viewablePositions.has(i + j)
							|| (initialFallback && (i + j) < GridUserCount.fullFirstPageCount),
						panelVisible: this.state.panelVisible,
						mirrorLocalVideo: user.data.id === Number(this.userId)
							? this.state.mirrorLocalVideo
							: undefined,
					})),
				});
			}

			this.sectionedData = sections;
			return sections;
		}

		getPlaceholderSize()
		{
			if (this.state.itemWidth && this.state.itemHeight)
			{
				return { width: this.state.itemWidth, height: this.state.itemHeight };
			}

			// Mirrors UserCard.getGridViewItemSize (user-card.js:112-114), which always uses
			// document.device.screen (state.gridContainer* is not updated on rotation).
			// Diverging sizes make the layout jump when placeholder ↔ UserCard are swapped.
			const containerWidth = document.device.screen.width;
			const containerHeight = document.device.screen.height;

			// MARGIN mirrors user-card.js:13 — the placeholder must match the real
			// UserCard.getGridViewItemSize cell, otherwise the native flow layout jumps
			// when placeholder ↔ card are swapped.
			const MARGIN = 5;

			// Aspect matches UserCard.getGridViewItemSize (user-card.js:101-141):
			// - landscape: 4 columns × 2 rows, on iOS with extra width/height compensation
			//   for the uneven native GridView layout (see user-card.js:118-131);
			// - portrait: 2 columns, square items (height = width).
			if (Utils.getIsLandscapeOrientation())
			{
				const iosWidthCompensation = Utils.getIsIos() ? 30 : 0;
				const iosHeightCompensation = Utils.getIsIos() ? 10 : 0;

				return {
					width: containerWidth / 4 - MARGIN - iosWidthCompensation,
					height: containerHeight / 2 - MARGIN - iosHeightCompensation,
				};
			}

			const width = containerWidth / 2 - MARGIN;

			return {
				width,
				height: width,
			};
		}

		renderPlaceholder = () =>
		{
			const size = this.getPlaceholderSize();
			return View({
				style: {
					...size,
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center',
					backgroundColor: '#26FFFFFF',
					borderRadius: 10,
					marginRight: 5,
					marginTop: 5,
					borderWidth: 2,
					borderColor: 'transparent',
				},
			});
		};

		renderItem = (item, section) =>
		{
			// section is undefined in legacy single-section calls — treat it as active
			if (typeof section === 'number' && !this.activeSectionSet.has(section))
			{
				return this.renderPlaceholder();
			}

			const streams = this.state.videoStreams;
			const isViewable = item.isViewable;
			const videoStream = isViewable
				&& streams.hasOwnProperty(item.data.id)
				&& streams[item.data.id];

			return new UserCard({
				userId: this.userId,
				avatarUri: this.userRegistry.get(item.data.id).avatar,
				gridContainerWidth: this.props.gridContainerWidth,
				gridContainerHeight: this.props.gridContainerHeight,
				panelVisible: item.panelVisible,
				videoStream,
				isGridView: true,
				gridOrientation: this.state.orientation,
				gridRows: this.rows,
				itemWidth: this.state.itemWidth,
				itemHeight: this.state.itemHeight,
				user: item,
				reaction: item.data.reaction,
				index: item.index,
				onUserClick: () => this.onUserClick(item.data.id),
				onLongTap: () => this.onLongTap?.(item.data.id),
				onReplaceCamera: this.props.onReplaceCamera,
				mirrorLocalVideo: item.mirrorLocalVideo,
				getConnectedUserCount: this.state.getConnectedUserCount,
				// Pass collector only to the local user tile (Phase 2, P2.T3).
				qosCollector: (item.data.localUser || String(item.data.id) === String(env.userId)) ? this.props.qosCollector : null,
			});
		};

		// In multi-section format data = [{section, items: [rowIndices]}]. Row indices map
		// to userId through this.sectionedData.
		handleViewableItemsChanged(data)
		{
			// `newViewableIdSet` feeds the outgoing onViewableItemsChanged callback — CallLayout
			// StreamQuality subscription still reasons in user ids. `newViewablePositions` is the
			// authoritative source for the render gate (see the constructor note on why
			// visibility must key on positions, not ids).
			const newViewableIdSet = new Set();
			const newViewablePositions = new Set();
			const visibleSections = new Set();

			data.forEach(({ section, items }) => {
				if (typeof section !== 'number')
				{
					// Legacy single-section payload (no `section` field): items is a flat
					// list of indices in this.state.connectedUsers. Section 0 is nominal.
					const displayedUsers = this.state.connectedUsers || [];
					visibleSections.add(0);
					(items || []).forEach((index) => {
						const user = displayedUsers[index];
						if (user)
						{
							newViewableIdSet.add(user.data.id);
							newViewablePositions.add(index);
						}
					});
					return;
				}

				visibleSections.add(section);
				const sectionItems = this.sectionedData[section]?.items || [];
				(items || []).forEach((row) => {
					const userItem = sectionItems[row];
					if (userItem)
					{
						newViewableIdSet.add(userItem.data.id);
						newViewablePositions.add(userItem.index);
					}
				});
			});

			// Empty callback (native may send [] on fast scroll or before the first
			// layout): keep the current state, otherwise the whole grid falls into the
			// placeholder path on the next render.
			if (visibleSections.size === 0)
			{
				return;
			}

			// Native GridView transiently reports the just-moved-into position as NOT viewable in the
			// onViewableItemsChanged that fires right after a ranker reorder (both verified on device):
			// a tile promoted into an interior slot yields e.g. [0,1,2,4,5,6,7] (position 3 dropped),
			// and a tile promoted onto the last visible slot yields [0..6] (position 7 dropped). The
			// viewport does not move on a reorder, so the visible window — always a CONTIGUOUS range of
			// absolute positions — cannot shrink. Two corrections keep it honest, else the promoted tile
			// re-renders as an avatar over its live stream until an unrelated re-render (e.g. panel toggle):
			//   1) floor min/max by the pre-reorder window (reorderViewportFloor) so a dropped edge is
			//      restored (a contiguous shorter set has no gap for step 2 to catch);
			//   2) fill interior gaps to a contiguous [min..max].
			// Outside a reorder the floor is null and only interior gaps are filled: a genuinely off-screen
			// edge row stays an avatar (no frozen streams) and a real scroll (contiguous report) is a no-op.
			let viewablePositions = newViewablePositions;
			if (newViewablePositions.size > 0)
			{
				let minPos = Infinity;
				let maxPos = -Infinity;
				newViewablePositions.forEach((position) => {
					if (position < minPos) minPos = position;
					if (position > maxPos) maxPos = position;
				});

				if (this.reorderViewportFloor)
				{
					const floor = this.reorderViewportFloor;
					this.reorderViewportFloor = null;
					// Only restore the pre-reorder window when this report is a SUBSET of it — i.e. the
					// expected transient edge drop right after a reorder. If a real scroll callback wins
					// the race instead, its window escapes the floor and must NOT be merged with the stale
					// one (else e.g. an old [0..7] and a scrolled [20..27] fuse into [0..27], leaving the
					// off-screen tiles active and subscribed until the next corrective callback).
					if (minPos >= floor.min && maxPos <= floor.max)
					{
						minPos = floor.min;
						maxPos = floor.max;
					}
				}

				if (maxPos - minPos + 1 !== newViewablePositions.size)
				{
					viewablePositions = new Set();
					for (let position = minPos; position <= maxPos; position += 1)
					{
						viewablePositions.add(position);
					}

					// keep the emitted id set (feeds StreamQuality) consistent with the restored positions
					this.sectionedData.forEach((section) => {
						section.items.forEach((item) => {
							if (viewablePositions.has(item.index))
							{
								newViewableIdSet.add(item.data.id);
							}
						});
					});
				}
			}

			const newActiveSectionSet = new Set();
			visibleSections.forEach((s) => {
				newActiveSectionSet.add(s);
				if (s > 0) newActiveSectionSet.add(s - 1);
				newActiveSectionSet.add(s + 1);
			});

			const changedItems = [];
			this.sectionedData.forEach((section) => {
				section.items.forEach((item) => {
					const userId = item.data.id;
					const wasViewable = this.prevViewablePositions.has(item.index);
					const isNowViewable = viewablePositions.has(item.index);

					if (wasViewable !== isNowViewable)
					{
						changedItems.push({
							key: userId.toString(),
							type: 'user',
							data: item.data,
							index: item.index,
							isViewable: isNowViewable,
							panelVisible: this.state.panelVisible,
							mirrorLocalVideo: userId === Number(this.userId)
								? this.state.mirrorLocalVideo
								: undefined,
						});
					}
				});
			});

			this.activeSectionSet = newActiveSectionSet;
			this.prevViewablePositions = viewablePositions;

			if (changedItems.length > 0 && this.gridViewRef)
			{
				this.gridViewRef.updateRows(changedItems);
			}

			this.onViewableItemsChanged?.([...newViewableIdSet]);
		}

		render()
		{
			// data is passed as a plain array of sections, without the [{items}] wrapper
			const data = this.prepareSectionedData(this.state.connectedUsers || []);

			return View(
				{
					style: {
						flex: 1,
					},
				},
				GridView({
					ref: (ref) => { this.gridViewRef = ref; },
					style: {
						flex: 1,
						padding: 0.5,
					},
					params: {
						orientation: this.state.orientation,
						rows: this.props.rows || this.getDefaultRowsCount(),
					},
					bounces: false,
					// for iOS
					showsHorizontalScrollIndicator: false,
					showsVerticalScrollIndicator: false,
					animateDataUpdates: false,
					// TOD0: change waitForInteraction to false after native iOS rework
					viewabilityConfig: { itemVisiblePercentThreshold: 70, waitForInteraction: false },
					onViewableItemsChanged: (data) => {
						this.handleViewableItemsChangedDebounced(data)
					},
					data,
					renderItem: (item, section) => View(
						{},
						this.renderItem(item, section),
					),
				}),
			);
		}
	}

	module.exports = { GridViewGrid };
});
