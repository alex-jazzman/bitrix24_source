/*
* @module call/calls/layout/qos-antenna
*/
jn.define('call/calls/layout/qos-antenna', (require, exports, module) => {
	const Icons = require('icons/icons').Icons;
	const { openQoSDebugDrawer } = require('call/calls/layout/qos-debug-drawer');
	const { QoSConfig } = require('call/calls/qos/config');

	/**
	 * Renders the QoS "antenna" overlay for a participant tile.
	 *
	 * Absolutely positioned, so it can be dropped as an extra child of any tile's
	 * root View (grid card, 1-on-1 stream, pinned tile, scroll-strip item). Kept in
	 * one place so every layout renders the same indicator instead of duplicating it.
	 *
	 * @param {object} params
	 * @param {UserModel} params.userModel        Participant model (reads data.qosState etc.).
	 * @param {object|null} [params.qosCollector]  Local QoSCollector (only the local tile has it);
	 *                                             feeds the debug drawer with the latest snapshot.
	 * @param {string|null} [params.avatarUri]     Avatar shown in the debug drawer header.
	 * @returns {View|null} Antenna overlay, or null when QoS is unsupported / no model.
	 */
	function renderQoSAntenna({ userModel, qosCollector = null, avatarUri = null })
	{
		if (!QoSConfig.isSupported() || !userModel)
		{
			return null;
		}

		// Grid tiles pass a snapshot ({ data: {...} }); inline layouts pass a raw
		// UserModel with fields on the object itself. Accept both.
		const data = (userModel.data && typeof userModel.data === 'object') ? userModel.data : userModel;

		const qosState = data.qosState || 'neutral';
		const labelExpanded = qosState === 'bad' && data.qosLabelExpanded === true;

		let iconContent;
		if (qosState === 'bad')
		{
			iconContent = Icons.connectionQualityBad;
		}
		else if (qosState === 'medium')
		{
			iconContent = Icons.connectionQualityMedium;
		}
		else
		{
			iconContent = Icons.connectionQualityNeutral;
		}

		const onAntennaPress = () =>
		{
			const stats = qosCollector ? qosCollector.getLastReport() : null;

			openQoSDebugDrawer({
				userId: data.id,
				userName: data.name,
				avatarUri,
				qosState,
				stats,
			});
		};

		return View(
			{
				style: {
					position: 'absolute',
					top: 6,
					left: 6,
					zIndex: 20,
					flexDirection: 'row',
					alignItems: 'center',
					// Expanded 'bad' state becomes a dark pill that grows rightward while the
					// icon stays put; collapsed/other states keep the plain 20x20 badge.
					...(labelExpanded
						? { backgroundColor: '#7F000000', borderRadius: 6, paddingLeft: 4, paddingRight: 8 }
						: {}),
				},
				onClick: onAntennaPress,
			},
			View(
				{
					style: {
						width: 20,
						height: 20,
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				Image({
					style: { width: 16, height: 16 },
					svg: { content: iconContent },
				}),
			),
			labelExpanded && Text({
				style: {
					fontSize: 13,
					color: '#fff',
					marginLeft: 4,
					paddingVertical: 2,
					flexShrink: 1,
				},
				numberOfLines: 1,
				ellipsize: 'end',
				text: BX.message('CALLMOBILE_QOS_CHIP_BAD'),
			}),
		);
	}

	module.exports = { renderQoSAntenna };
});
