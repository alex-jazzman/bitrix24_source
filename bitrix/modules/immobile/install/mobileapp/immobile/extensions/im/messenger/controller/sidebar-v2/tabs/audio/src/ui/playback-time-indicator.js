/**
 * @module im/messenger/controller/sidebar-v2/tabs/audio/src/ui/playback-time-indicator
 */
jn.define(
	'im/messenger/controller/sidebar-v2/tabs/audio/src/ui/playback-time-indicator',
	(require, exports, module) => {
		const { Text4 } = require('ui-system/typography/text');
		const { Color } = require('tokens');

		/**
		 * @param {{ currentTime?: number, duration?: number, testId: string }} props
		 */
		const playbackTimeIndicator = (props) => {
			const { currentTime, duration, testId } = props;

			return View(
				{
					style: {
						flexDirection: 'row',
					},
				},
				Text4({
					text: toTimeText(currentTime),
					color: Color.base3,
					testId: `${testId}-timing`,
				}),
				Text4({
					text: ' / ',
					color: Color.base2,
					testId: `${testId}-duration-divider`,
				}),
				Text4({
					text: toTimeText(duration),
					color: Color.base2,
					testId: `${testId}-duration`,
				}),
			);
		};

		/**
		 * The playing time of a row lives here and not in the item list of the tab: a row handed
		 * back to the native list is rebuilt whole, which on Android reads as a blink of the row
		 * ten times per playback. The indicator takes the playback of its own record from the
		 * player - the way the core audio player and the auto-updating date do it - so a tick
		 * redraws these three labels alone.
		 *
		 * @extends {LayoutComponent<PlaybackTimeIndicatorProps, PlaybackTimeIndicatorState>}
		 */
		class PlaybackTimeIndicator extends LayoutComponent
		{
			/**
			 * @param {PlaybackTimeIndicatorProps} props
			 */
			constructor(props)
			{
				super(props);

				this.state = {
					currentTime: props.currentTime,
					duration: props.duration,
				};
			}

			componentDidMount()
			{
				this.props.audioController?.on?.('onChange', this.onPlaybackChange);
			}

			componentWillUnmount()
			{
				this.props.audioController?.off?.('onChange', this.onPlaybackChange);
			}

			/**
			 * A row that comes back from the list carries the playback of the moment it was built,
			 * so the state follows the props instead of keeping the value of the previous record.
			 *
			 * @param {PlaybackTimeIndicatorProps} props
			 */
			componentWillReceiveProps(props)
			{
				this.state = {
					currentTime: props.currentTime,
					duration: props.duration,
				};
			}

			/**
			 * @param {SidebarAudioChangePayload} payload
			 */
			onPlaybackChange = (payload) => {
				const { fileId, currentTime, duration } = payload;
				if (Number(fileId) !== Number(this.props.fileId))
				{
					return;
				}

				this.setState({
					currentTime: currentTime ?? this.state.currentTime,
					duration: duration ?? this.state.duration,
				});
			};

			render()
			{
				const { testId } = this.props;
				const { currentTime, duration } = this.state;

				return playbackTimeIndicator({ currentTime, duration, testId });
			}
		}

		/**
		 * @param {number} seconds
		 * @returns {string} MM:SS, or HH:MM:SS for an hour and longer
		 */
		const toTimeText = (seconds) => {
			const total = Number(seconds);
			if (!Number.isFinite(total) || total <= 0)
			{
				return '00:00';
			}

			const pad = (n) => String(n).padStart(2, '0');
			const hours = Math.floor(total / 3600);
			const minutes = Math.floor((total % 3600) / 60);
			const secs = Math.floor(total % 60);

			if (hours > 0)
			{
				return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
			}

			return `${pad(minutes)}:${pad(secs)}`;
		};

		module.exports = {
			PlaybackTimeIndicator,
			playbackTimeIndicator,
			toTimeText,
		};
	},
);
