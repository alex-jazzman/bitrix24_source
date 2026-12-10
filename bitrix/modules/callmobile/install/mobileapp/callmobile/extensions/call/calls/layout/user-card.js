/*
* @module call/calls/layout/user-card
*/
jn.define('call/calls/layout/user-card', (require, exports, module) => {
	const { Color } = require('tokens');
	const { UserVideo } = require('call/calls/layout/user-video');
	const Utils = require('src/util');
	const { Avatar } = require('ui-system/blocks/avatar');
	const Icons = require('icons/icons').Icons;
	const { NameBadge } = require('call/calls/layout/name-badge');
	const { GridUserCount } = require('call/const');
	const { renderCenteredReaction } = require('src/reaction-overlay');
	const { renderQoSAntenna } = require('call/calls/layout/qos-antenna');

	const MARGIN = 5;

	const styles = {
		gridItem: {
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: '#26FFFFFF',
			borderRadius: 10,
			zIndex: 10,
			position: 'relative',
			marginRight: MARGIN,
			marginTop: MARGIN,
			borderWidth: 2,
		},
		screenShareBadge: {
			position: 'absolute',
			width: 24,
			height: 24,
			top: 8,
			right: 8,
			backgroundColor: '#1BCE7B',
			zIndex: 20,
			borderRadius: 8,
			display: 'flex',
			justifyContent: 'center',
			alignItems: 'center',
		},
	};

	class UserCard extends LayoutComponent
	{
		constructor(props = {})
		{
			super(props);
			this.userId = env.userId;
			this.onUserClick = props.onUserClick;

			// Optional reference to the local QoSCollector instance.
			// When provided (for the local user tile), the debug drawer receives the
			// latest collected stats snapshot.  For remote tiles it is not available
			// — the drawer will show only what is stored in UserModel (Q-3 is open).
			this.qosCollector = props.qosCollector || null;
		}

		getItemWidth(index) {
			const countConnectedUsers = this.props.getConnectedUserCount;

			if (!this.props.gridContainerWidth)
			{
				return;
			}

			if (Utils.getIsLandscapeOrientation())
			{
				return countConnectedUsers <= GridUserCount.minimalGrid
					? { width: '30%', height: '48%' }
					: { width: this.props.gridContainerWidth / 4 - 7, height: this.props.gridContainerHeight / 2 - 5 };
			}

			if (countConnectedUsers <= GridUserCount.minimalGrid)
			{
				return { width: this.props.gridContainerWidth - 10, height: this.props.gridContainerHeight / 3 - 5 };
			}

			if (countConnectedUsers === GridUserCount.bottomSplittedRow
				|| countConnectedUsers === GridUserCount.middleSplittedRow)
			{
				return this.getSplittedRowsItemSize(index, countConnectedUsers);
			}

			if (countConnectedUsers === GridUserCount.equalTiles)
			{
				return { width: this.props.gridContainerWidth / 2 - 8, height: this.props.gridContainerHeight / 3 - 5 };
			}

			if (countConnectedUsers > GridUserCount.equalTiles)
			{
				return Utils.getIsLandscapeOrientation()
					? { width: this.props.gridContainerWidth / 4 - 7, height: this.props.gridContainerHeight / 2 - 5 }
					: { width: this.props.gridContainerWidth / 2 - 8, height: this.props.gridContainerHeight / 4 - 5 };
			}


			return Utils.getIsLandscapeOrientation()
				? { width: this.props.gridContainerWidth / 4 - 5, height: '48%' }
				: { width: document.device.screen.width / 2 - 20, height: document.device.screen.width / 4 };
		}

		/**
		 * Portrait grid of three rows: wide tiles on top, half-width tiles below them.
		 *
		 * @param {number} index
		 * @param {number} countConnectedUsers
		 * @return {{width: number, height: number}}
		 */
		getSplittedRowsItemSize(index, countConnectedUsers)
		{
			const isBottomSplittedRow = countConnectedUsers === GridUserCount.bottomSplittedRow;
			// A row height in percent ignores the top margin of every row, so three rows
			// overflow the container and the bottom one gets its talking border clipped.
			const rowHeight = this.props.gridContainerHeight / 3 - MARGIN;

			return index >= (isBottomSplittedRow ? 2 : 1)
				? { width: this.props.gridContainerWidth / 2 - 8, height: rowHeight }
				: { width: this.props.gridContainerWidth - 10, height: rowHeight };
		}

		getGridViewItemSize()
		{
			if (this.props.itemWidth && this.props.itemHeight)
			{
				return {
					width: this.props.itemWidth,
					height: this.props.itemHeight,
				};
			}

			// props.gridContainerWidth/Height are not updated on rotation — read
			// device.screen for current sizes and Utils for the real orientation.
			const containerWidth = document.device.screen.width;
			const containerHeight = document.device.screen.height;

			if (Utils.getIsLandscapeOrientation())
			{
				// In landscape native GridView lays out 4 columns × 2 rows.
				// iOS native treats horizontal and vertical gaps differently: without
				// compensation cells stick together horizontally (native divides
				// containerWidth by 4 columns), while vertical gaps come from the
				// margin/height calc. Width is compensated more (30), height moderately
				// (10) — matching the observed behaviour.
				// Android renders margins correctly, no compensation needed.
				const iosWidthCompensation = Utils.getIsIos() ? 30 : 0;
				const iosHeightCompensation = Utils.getIsIos() ? 10 : 0;

				return {
					width: containerWidth / 4 - MARGIN - iosWidthCompensation,
					height: containerHeight / 2 - MARGIN - iosHeightCompensation,
				};
			}

			// In portrait — 2 columns, square items (existing behaviour).
			const width = containerWidth / 2 - MARGIN;

			return {
				width,
				height: width,
			};
		}

		render()
		{
			const { user } = this.props;
			const isCameraOff = !user.data.cameraState || !this.props.videoStream;
			const id = user.data.id;
			const isThisUser = id === Number(this.userId);
			const isReconnecting = user.data.state === BX.Call.UserState.Connecting || (this.props.isReconnecting && !isThisUser);

			const switchCamera = View(
				{
					testId: 'user-card-switch-camera',
					style: {
						position: 'absolute',
						top: 8,
						right: 8,
						zIndex: 20,
					},
					onClick: () => {
						this.props.onReplaceCamera?.();
					},
				},
				Image({
					style: { width: 24, height: 24 },
					svg: { content: Icons.rotateIcon },
				}),
			);

			// TODO: take out
			const connectingBadge = View(
				{
					testId: 'user-card-connecting-badge',
					style: {
						position: 'absolute',
						display: 'flex',
						flexDirection: 'column',
						justifyContent: 'center',
						alignItems: 'center',
						width: '100%',
						height: '100%',
						backgroundColor: '#99000000',
					},
				},
				Loader({
					style: {
						width: 24,
						height: 24,
					},
					tintColor: '#fff',
					animating: true,
					size: 'small',
				}),
				Text({
					style: {
						marginTop: 8,
						fontSize: 13,
						color: '#ffffff',
						textAlign: 'center',
					},
					text: BX.message('MOBILE_CALL_LAYOUT_GRID_CONNECTING'),
				}),
			);
			const avatar = View(
				{},
				Avatar({
					testId: 'userCallContainer-avatar',
					uri: this.props.avatarUri,
					name: Utils.htmlDecode(user.data.name),
					size: 90,
					backgroundColor: Utils.convertHexToColorEnum(CallUtil.userData[user.data.id]?.color),
				}),
			);

			const hasVideo = this.props.videoStream;

			const video = hasVideo ? new UserVideo({
				id: user.data.id,
				isLocal: isThisUser && this.props.mirrorLocalVideo,
				stream: this.props.videoStream,
			}) : null;

			const size = this.props.isGridView
				? this.getGridViewItemSize()
				: this.getItemWidth(this.props.index);

			return View(
				{
					// List-item anchor: the id suffix is what lets a case follow ONE tile across a
					// reorder, which is the whole subject of the ranking layer.
					testId: `user-card-${id}`,
					style: {
						...size,
						...styles.gridItem,
						...(user.data.talking && { borderColor: '#1BCE7B' }),
					},
					onClick: () => {
						this.onUserClick();
					},
					onLongClick: () => {
						this.props.onLongTap?.();
					},
				},
				this.props.panelVisible && new NameBadge({ userId: user.data.id, name: user.data.name, microphoneState: user.data.microphoneState }),
				user.data.floorRequestState && this.renderFloorRequestBadge(),
				this.renderReaction(size),
				renderQoSAntenna({ userModel: user, qosCollector: this.qosCollector, avatarUri: this.props.avatarUri }),
				user.data.screenState && View(
					{
						testId: 'user-card-screenshare-badge',
						style: {
							...styles.screenShareBadge,
						},
					},
					Image({
						style: { width: 13, height: 13 },
						svg: { content: Icons.screenshareIcon },
					}),
				),
				(isCameraOff || isReconnecting || !hasVideo) ? avatar : video,
				user.data.state === BX.Call.UserState.Connecting && connectingBadge,
				isThisUser && !isCameraOff && switchCamera,
			);
		}

		/**
		 * Transient reaction over the tile, from the reactionBadges map of the grid.
		 *
		 * @param {?{width: (number|string), height: (number|string)}} size - size of the tile
		 * @return {?object}
		 */
		renderReaction(size)
		{
			const reactionId = this.props.reaction?.reactionId;
			if (!reactionId)
			{
				return null;
			}

			const authorId = this.props.user.data.id;

			return renderCenteredReaction({
				reactionId,
				width: size?.width,
				height: size?.height,
				testId: `user-card-reaction-${reactionId}-${authorId}`,
				iconTestId: `user-card-reaction-icon-${reactionId}-${authorId}`,
			});
		}

		renderFloorRequestBadge()
		{
			return View(
				{
					testId: 'user-card-floor-request-badge',
					style: {
						height: 24,
						width: 24,
						flexDirection: 'row',
						borderRadius: 6,
						backgroundColor: Color.accentMainWarning.toHex(),
						alignItems: 'center',
						justifyContent: 'center',
						position: 'absolute',
						top: 8,
						right: 8,
						zIndex: 20,
					},
				},
				Image({
					style: {
						width: 20,
						height: 20,
					},
					svg: { content: Icons.floorRequest },
				}),
			);
		}
	}

	module.exports = {
		UserCard,
	};
});
