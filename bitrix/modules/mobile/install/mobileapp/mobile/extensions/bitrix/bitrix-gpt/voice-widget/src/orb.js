/**
 * @module bitrix-gpt/voice-widget/src/orb
 */
/* global GptOrb */
jn.define('bitrix-gpt/voice-widget/src/orb', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');

	/** @extends PureComponent<VoiceOrbProps, VoiceOrbState> */
	class VoiceOrb extends PureComponent
	{
		/** @param {VoiceOrbProps} props */
		constructor(props)
		{
			super(props);
			this.level = props.session.getLevel();
			this.state = { hasLevel: this.level !== null };
			this.setOrbRef = (ref) => {
				this.orbRef = ref;
				this.applyLevel();
			};
		}

		componentDidMount()
		{
			this.unsubscribe = this.props.session.subscribeLevel((level) => this.updateLevel(level));
			this.updateLevel(this.props.session.getLevel());
		}

		componentWillUnmount()
		{
			this.unsubscribe?.();
			this.orbRef = null;
		}

		updateLevel(level)
		{
			const hadLevel = this.level !== null;
			this.level = level;
			const hasLevel = level !== null;
			if (hadLevel !== hasLevel)
			{
				// Clearing a measured level requires a property update, not a controller command.
				this.setState({ hasLevel });
			}
			this.applyLevel();
		}

		applyLevel()
		{
			if (this.props.phase === 'recording' && this.level !== null)
			{
				this.orbRef?.setVoiceLevel(this.level);
			}
		}

		getOrbProps()
		{
			const { phase, size, tone = 'normal' } = this.props;

			return {
				testId: 'voice-native-orb',
				ref: this.setOrbRef,
				mode: { recording: 'listening', paused: 'listening', thinking: 'thinking' }[phase] || 'idle',
				calm: phase === 'paused',
				tone,
				size,
				starHalo: true,
				voiceLevel: phase === 'recording' ? this.level : null,
			};
		}

		render()
		{
			const { phase, size, height, onClick } = this.props;

			return View(
				{
					testId: `${phase}-orb`,
					onClick,
					style: { width: size, height, flexShrink: 0, alignSelf: 'center', overflow: 'hidden' },
				},
				View(
					{ style: { width: size, height: size, marginTop: (height - size) / 2 } },
					GptOrb(this.getOrbProps()),
				),
			);
		}
	}

	module.exports = { VoiceOrb };
});
