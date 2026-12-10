/**
 * @module call/calls/layout/qos-debug-drawer
 *
 * QoS debug drawer — opened by tapping the antenna badge on any participant
 * tile (Phase 2, P2.T3, AC-003).
 *
 * Displays:
 *   - Participant avatar + name
 *   - Status label coloured by qosState
 *   - Technical metrics: packet loss, RTT, bitrate, jitter
 *
 * Metrics source:
 *   - For the local user: taken from the latest ReportStats delta
 *     supplied via the `stats` prop (from QoSCollector.getLastReport()).
 *   - For remote participants: taken from the `stats` prop where available;
 *     may be partially populated or absent (Q-3 — exact set TBD).
 *
 * Opening mechanism: PageManager.openWidget("layout", { backdrop, onReady })
 *   — identical to the CallMenu / CopilotDrawer pattern.
 *
 * Closing: swipe-down / overlay tap / close button (no footer buttons).
 */
jn.define('call/calls/layout/qos-debug-drawer', (require, exports, module) => {
	const { Color } = require('tokens');
	const { Avatar } = require('ui-system/blocks/avatar');
	const Utils = require('src/util');

	// ── Status label texts — localised via BX.message (Phase 4 / P4.T2) ─────
	function getStateLabel(qosState)
	{
		if (qosState === 'bad')
		{
			return BX.message('CALLMOBILE_QOS_STATE_BAD') || 'Poor';
		}

		if (qosState === 'medium')
		{
			return BX.message('CALLMOBILE_QOS_STATE_MEDIUM') || 'Medium';
		}

		return BX.message('CALLMOBILE_QOS_STATE_NEUTRAL') || 'Good';
	}

	// ── Status label colour by qosState ──────────────────────────────────────
	function stateColor(qosState)
	{
		if (qosState === 'bad')
		{
			return Color.accentMainAlert.toHex();
		}

		if (qosState === 'medium')
		{
			return Color.accentMainWarning.toHex();
		}

		// neutral
		return Color.base3.toHex();
	}

	// ── Drawer height constants ────────────────────────────────────────────────
	const DRAWER_MEDIUM_HEIGHT = 340;
	const DRAWER_PADDING_V = 20;
	const DRAWER_PADDING_H = 20;

	/**
	 * Formats a metric value for display.  Returns em-dash when absent.
	 *
	 * @param {number|null|undefined} value
	 * @param {string} unit
	 * @returns {string}
	 */
	function fmt(value, unit)
	{
		if (value === null || value === undefined || !isFinite(value))
		{
			return '—';
		}

		return `${Number(value).toFixed(1)} ${unit}`;
	}

	/**
	 * Computes packet-loss percentage from a ReportStats audio block.
	 *
	 * @param {object|null} audioStats
	 * @returns {number|null}
	 */
	function calcLossPct(audioStats)
	{
		if (!audioStats)
		{
			return null;
		}

		const lost = audioStats.packetsLost || 0;
		const received = audioStats.packetsReceived || 0;
		const total = lost + received;

		if (total === 0)
		{
			return null;
		}

		return (lost / total) * 100;
	}

	/**
	 * Larger of two metric values, ignoring nulls; null when both are null. Used to
	 * report the worst of the audio/video streams for a single metric so a video-only
	 * degradation is not hidden by reading audio alone.
	 *
	 * @param {number|null} a
	 * @param {number|null} b
	 * @returns {number|null}
	 */
	function maxOrNull(a, b)
	{
		if (a === null || a === undefined)
		{
			return (b === null || b === undefined) ? null : b;
		}
		if (b === null || b === undefined)
		{
			return a;
		}

		return Math.max(a, b);
	}

	// ─────────────────────────────────────────────────────────────────────────
	class QoSDebugDrawerLayout extends LayoutComponent
	{
		constructor(props = {})
		{
			super(props);
			this.widget = null;
		}

		/**
		 * Renders one metric row in the style of a SettingsCell (mode=parameter).
		 *
		 * @param {string} title Label
		 * @param {string} value Formatted value string
		 * @returns {View}
		 */
		renderMetricRow(title, value)
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						justifyContent: 'space-between',
						paddingVertical: 12,
						paddingHorizontal: DRAWER_PADDING_H,
						borderBottomWidth: 1,
						borderBottomColor: Color.bgSeparatorPrimary ? Color.bgSeparatorPrimary.toHex() : '#E6E7E8',
					},
				},
				Text({
					style: { fontSize: 16, color: Color.base1 ? Color.base1.toHex() : '#333333' },
					text: title,
				}),
				Text({
					style: { fontSize: 16, color: Color.base3 ? Color.base3.toHex() : '#828B95' },
					text: value,
				}),
			);
		}

		render()
		{
			const {
				userName,
				avatarUri,
				userId,
				qosState = 'neutral',
				stats = null,
			} = this.props;

			const audioStats = stats && stats.audio ? stats.audio : null;
			const videoStats = stats && stats.video ? stats.video : null;

			// Worst-of audio/video: the local report carries both, and a video-only
			// degradation must not be hidden by reading the audio block alone.
			const lossPct = maxOrNull(calcLossPct(audioStats), calcLossPct(videoStats));
			const rtt = maxOrNull(
				audioStats ? audioStats.rtt : null,
				videoStats ? videoStats.rtt : null,
			);
			const jitter = maxOrNull(
				audioStats ? audioStats.jitter : null,
				videoStats ? videoStats.jitter : null,
			);

			const statusLabel = getStateLabel(qosState);
			const labelColor = stateColor(qosState);

			return View(
				{
					style: {
						flex: 1,
						backgroundColor: Color.bgPrimary ? Color.bgPrimary.toHex() : '#FFFFFF',
					},
				},

				// ── NavBar ──────────────────────────────────────────────────────
				View(
					{
						style: {
							flexDirection: 'row',
							alignItems: 'center',
							paddingHorizontal: DRAWER_PADDING_H,
							paddingTop: DRAWER_PADDING_V,
							paddingBottom: 12,
							borderBottomWidth: 1,
							borderBottomColor: Color.bgSeparatorPrimary ? Color.bgSeparatorPrimary.toHex() : '#E6E7E8',
						},
					},
					View(
						{ style: { flex: 1 } },
						Text({
							style: {
								fontSize: 18,
								fontWeight: 'bold',
								color: Color.base1 ? Color.base1.toHex() : '#333333',
								textAlign: 'center',
							},
							text: BX.message('CALLMOBILE_QOS_PANEL_TITLE') || 'Connection quality',
						}),
					),
				),

				// ── Participant block ───────────────────────────────────────────
				View(
					{
						style: {
							flexDirection: 'row',
							alignItems: 'center',
							paddingHorizontal: DRAWER_PADDING_H,
							paddingVertical: 16,
							borderBottomWidth: 1,
							borderBottomColor: Color.bgSeparatorPrimary ? Color.bgSeparatorPrimary.toHex() : '#E6E7E8',
						},
					},
					Avatar({
						testId: 'qos-debug-avatar',
						uri: avatarUri || '',
						name: BX.utils.html.htmlDecode(userName || ''),
						size: 40,
						backgroundColor: Utils.convertHexToColorEnum(CallUtil.userData[userId]?.color),
					}),
					View(
						{
							style: {
								marginLeft: 12,
								flex: 1,
							},
						},
						Text({
							style: {
								fontSize: 16,
								fontWeight: 'bold',
								color: Color.base1 ? Color.base1.toHex() : '#333333',
							},
							text: BX.utils.html.htmlDecode(userName || ''),
						}),
						Text({
							style: {
								fontSize: 14,
								color: labelColor,
								marginTop: 2,
							},
							text: statusLabel,
						}),
					),
				),

				// ── Metrics list ────────────────────────────────────────────────
				ScrollView(
					{ style: { flex: 1 } },
					View(
						{ style: { flexDirection: 'column' } },
						// Metric labels via BX.message (P4.T2); fallbacks kept for robustness
						this.renderMetricRow(
							BX.message('CALLMOBILE_QOS_METRIC_PACKET_LOSS') || 'Packet loss',
							fmt(lossPct, '%'),
						),
						this.renderMetricRow(
							BX.message('CALLMOBILE_QOS_METRIC_RTT') || 'Latency (RTT)',
							fmt(rtt, 'ms'),
						),
						this.renderMetricRow(
							BX.message('CALLMOBILE_QOS_METRIC_JITTER') || 'Jitter',
							fmt(jitter, 'ms'),
						),
					),
				),
			);
		}
	}

	// ─────────────────────────────────────────────────────────────────────────
	/**
	 * Opens the QoS debug drawer for a given participant.
	 *
	 * Uses the PageManager.openWidget("layout") backdrop pattern,
	 * identical to CallMenu (menu/extension.js:74).
	 *
	 * @param {object} options
	 * @param {string|number} options.userId        Participant user ID
	 * @param {string}        options.userName       Display name
	 * @param {string}        [options.avatarUri]    Avatar image URL
	 * @param {string}        options.qosState       'neutral' | 'medium' | 'bad'
	 * @param {object|null}   [options.stats]        Last ReportStats snapshot (QoSCollector.getLastReport())
	 * @returns {Promise<void>}
	 */
	function openQoSDebugDrawer(options = {})
	{
		return new Promise((resolve, reject) =>
		{
			PageManager.openWidget(
				'layout',
				{
					backdrop: {
						hideNavigationBar: true,
						mediumPositionHeight: DRAWER_MEDIUM_HEIGHT,
						swipeAllowed: true,
					},
					onReady: (widget) =>
					{
						const layout = new QoSDebugDrawerLayout({
							userId: options.userId,
							userName: options.userName,
							avatarUri: options.avatarUri,
							qosState: options.qosState || 'neutral',
							stats: options.stats || null,
						});

						widget.showComponent(layout);
						widget.setListener((eventName) =>
						{
							if (eventName === 'onViewRemoved')
							{
								resolve();
							}
						});
					},
					onError: (error) => reject(error),
				},
			);
		});
	}

	module.exports = {
		QoSDebugDrawerLayout,
		openQoSDebugDrawer,
	};
});
