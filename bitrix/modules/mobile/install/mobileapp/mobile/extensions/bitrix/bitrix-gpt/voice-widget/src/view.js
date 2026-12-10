/**
 * @module bitrix-gpt/voice-widget/src/view
 */
jn.define('bitrix-gpt/voice-widget/src/view', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { Loc } = require('loc');
	const { makeLibraryImagePath } = require('asset-manager');
	const { SafeImage } = require('layout/ui/safe-image');
	const { Color, Indent, Corner, Typography } = require('tokens');
	const { Text2, Text3, Text4, Text6 } = require('ui-system/typography/text');
	const { BBCodeText } = require('ui-system/typography/bbcodetext');
	const { inAppUrl } = require('in-app-url');
	const { Box } = require('ui-system/layout/box');
	const { H3 } = require('ui-system/typography/heading');
	const { Button, ButtonSize, ButtonDesign } = require('ui-system/form/buttons/button');
	const { ChipButton, ChipButtonDesign, ChipButtonMode } = require('ui-system/blocks/chips/chip-button');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { getTranscriptionErrorInfo, getAvailabilityErrorMessage } = require('bitrix-gpt/voice-widget/src/errors');
	const {
		ACTION_SIZE, ACTION_RADIUS,
		ORB_SIZE, MAX_TRANSCRIPT_LINES,
	} = require('bitrix-gpt/voice-widget/src/constants');
	const { VoiceOrb } = require('bitrix-gpt/voice-widget/src/orb');
	const { logo } = require('bitrix-gpt/voice-widget/src/graphics');

	const phrase = (code) => Loc.getMessage(`MOBILE_GPT_VOICE_${code}`);
	const space = Indent.XL4.toNumber();
	const smallSpacing = Indent.M.toNumber();
	const idleSpacing = smallSpacing * 3;
	const textStyle = { marginBottom: smallSpacing };
	const subtitleHeight = Typography.text4.getDigitHeight();
	const footerLabelHeight = Typography.text6.getDigitHeight() * 2;
	const primaryWidths = { ask: 158, send: 172, stop: 176, askAgain: 186 };
	const footerInset = Math.min(space, Math.max(
		Indent.S.toNumber(),
		(device.screen.width - primaryWidths.askAgain - 2 * ACTION_SIZE) / 2,
	));
	const largeButton = ButtonSize.L.getValue();
	const buttonSize = new ButtonSize('VOICE', {
		...largeButton,
		height: ACTION_SIZE,
		text: { ...largeButton.text, indent: { ...largeButton.text.indent, base: Indent.XL } },
		icon: { ...largeButton.icon, size: 24, indent: { ...largeButton.icon.indent, base: Indent.XL } },
	});

	function Brand({ size = 46, testId = 'voice-brand' } = {})
	{
		return Image({ testId, svg: { content: logo }, style: { width: size, height: size } });
	}

	function Action({
		id, text, icon, onClick, primary = false, disabled = false, blocked = false,
		outline = false, active = false, width = primaryWidths.ask,
	})
	{
		if (primary)
		{
			return Button({
				testId: id,
				text,
				leftIcon: icon,
				onClick: blocked ? null : onClick,
				disabled,
				stretched: true,
				borderRadius: ACTION_RADIUS,
				size: buttonSize,
				design: outline ? ButtonDesign.OUTLINE_NO_ACCENT : ButtonDesign.FILLED,
				backgroundColor: outline ? Color.bgContentPrimary : Color.accentMainPrimary,
				style: { width: Math.min(width, device.screen.width - 2 * footerInset - 2 * ACTION_SIZE), flexShrink: 0 },
			});
		}

		return Button({
			testId: id,
			leftIcon: icon,
			onClick: blocked ? null : onClick,
			disabled,
			stretched: true,
			size: buttonSize,
			borderRadius: ACTION_RADIUS,
			design: active ? ButtonDesign.PLAIN : ButtonDesign.OUTLINE_NO_ACCENT,
			leftIconColor: disabled ? Color.base5 : Color.base2,
			backgroundColor: active ? Color.base7 : Color.bgContentPrimary,
			style: { width: ACTION_SIZE },
		});
	}

	function FadeEdge({ top = false, color })
	{
		return View({
			clickable: false,
			style: {
				position: 'absolute',
				left: 0,
				right: 0,
				[top ? 'top' : 'bottom']: 0,
				height: Indent.XL.toNumber(),
				backgroundColorGradient: {
					colors: [color.toHex(), color.toHex(0)], angle: top ? 180 : 0,
				},
			},
		});
	}

	/** @extends PureComponent<VoiceWidgetProps, VoiceWidgetState> */
	class VoiceWidget extends PureComponent
	{
		/** @param {VoiceWidgetProps} props */
		constructor(props)
		{
			super(props);
			this.state = {
				snapshot: props.session.getSnapshot(), transcriptMeasurement: null,
				contentOverflows: false, contentViewportHeight: 0,
			};
			this.contentMeasurements = { content: 0, viewport: 0, footer: 0 };
		}

		componentDidMount()
		{
			this.unsubscribe = this.props.session.subscribe((snapshot) => {
				if (snapshot.phase !== this.state.snapshot.phase
					|| snapshot.answerRevision !== this.state.snapshot.answerRevision)
				{
					this.contentMeasurements.content = 0;
				}
				this.setState({ snapshot });
			});

			this.setState({ snapshot: this.props.session.getSnapshot() });
		}

		componentWillUnmount()
		{
			this.unsubscribe?.();
		}

		render()
		{
			return View({ style: { flex: 1 } }, this.renderBody());
		}

		renderBody()
		{
			const phase = this.getDisplayPhase();
			const { answerRevision } = this.state.snapshot;
			const suggestions = phase === 'idle' ? this.renderSuggestions() : null;

			return Box(
				{
					testId: `voice-widget-${phase}`,
					backgroundColor: Color.bgPrimary,
					style: {
						flex: 1,
						paddingTop: smallSpacing,
					},
				},
				View({
					style: {
						position: 'absolute',
						top: 0,
						left: 0,
						right: 0,
						height: 74,
						backgroundColorGradient: {
							colors: [Color.accentSoftBlue2.toHex(), Color.bgContentPrimary.toHex()],
							angle: 180,
						},
					},
				}),
				!this.props.isBottomSheet && View(
					{ testId: 'widget-collapse', onClick: () => this.props.onCollapse(), style: { alignItems: 'center', padding: smallSpacing } },
					View({ style: { width: 36, height: 4, borderRadius: 2, backgroundColor: Color.base5.toHex() } }),
				),
				View(
					{
						interactable: true,
						onLayout: ({ height }) => this.updateContentMeasurement('viewport', height, phase, answerRevision),
						style: { flex: 1 },
					},
					ScrollView(
						{ testId: 'widget-content', style: { flex: 1 }, showsVerticalScrollIndicator: false },
						View(
							{
								onLayout: ({ height }) => this.updateContentMeasurement('content', height, phase, answerRevision),
								style: phase === 'unavailable'
									? {
										paddingHorizontal: space, paddingVertical: space,
										minHeight: this.state.contentViewportHeight, justifyContent: 'center',
									}
									: { paddingHorizontal: space, paddingBottom: space },
							},
							this.renderStatus(),
						),
					),
					phase === 'answer' && this.state.contentOverflows && FadeEdge({ top: true, color: Color.accentSoftBlue2 }),
					phase === 'answer' && this.state.contentOverflows && FadeEdge({ color: Color.bgPrimary }),
				),
				suggestions,
				this.renderFooter(Boolean(suggestions)),
			);
		}

		updateContentMeasurement(part, measuredHeight, phase, answerRevision)
		{
			if (phase !== this.getDisplayPhase() || answerRevision !== this.state.snapshot.answerRevision)
			{
				return;
			}

			this.contentMeasurements[part] = measuredHeight;
			if (part === 'viewport' && this.state.contentViewportHeight !== measuredHeight)
			{
				this.setState({ contentViewportHeight: measuredHeight });
			}
			const { content, viewport, footer } = this.contentMeasurements;
			const contentOverflows = viewport > 0 && content > viewport;
			if (this.state.contentOverflows !== contentOverflows)
			{
				this.setState({ contentOverflows });
			}
			if (phase === 'answer' && content > 0 && footer > 0)
			{
				this.props.onContentHeightChange?.(smallSpacing + content + footer, answerRevision);
			}
		}

		getDisplayPhase()
		{
			if (['unavailable', 'chatSelected'].includes(this.state.snapshot.recognitionFallback?.stage))
			{
				return 'unavailable';
			}

			return this.state.snapshot.sending ? 'thinking' : this.state.snapshot.phase;
		}

		renderStatus()
		{
			const { transcribing, error } = this.state.snapshot;
			const phase = this.getDisplayPhase();
			if (phase === 'unavailable')
			{
				return this.renderRecognitionUnavailable();
			}

			if (phase === 'answer')
			{
				return this.renderAnswer();
			}

			const permissionDenied = phase === 'idle' && error === 'permission_denied';
			const codes = {
				idle: ['TITLE', permissionDenied ? 'PERMISSION_SUBTITLE' : 'IDLE_SUBTITLE'],
				recording: ['LISTENING', null],
				paused: ['PAUSED', transcribing ? 'TRANSCRIBING' : 'PAUSED_SUBTITLE'],
				thinking: ['THINKING', transcribing ? 'TRANSCRIBING' : 'THINKING_DETAILS'],
			};
			const [title, subtitle] = codes[phase];

			return View(
				{},
				View(
					{
						style: {
							paddingTop: Indent.L.toNumber(),
							paddingBottom: Indent.L.toNumber()
								+ (phase === 'idle' && !permissionDenied ? idleSpacing : 0),
							alignItems: 'center',
						},
					},
					H3({ text: phrase(title), style: { textAlign: 'center', marginBottom: 2 } }),
					View(
						{ style: { minHeight: subtitleHeight } },
						subtitle && Text4({ text: phrase(subtitle), color: Color.base4, style: { textAlign: 'center' } }),
					),
				),
				new VoiceOrb({
					phase,
					session: this.props.session,
					size: Math.min(ORB_SIZE, device.screen.width - 2 * space),
					height: Math.min(phase === 'idle' ? 240 : ORB_SIZE, device.screen.width - 2 * space),
				}),
				phase === 'paused' && this.renderTranscript(),
				phase === 'thinking' && Text6({
					text: phrase('THINKING_HINT'), color: Color.base4, style: { textAlign: 'center' },
				}),
				!permissionDenied && this.renderRecordingError(),
			);
		}

		renderRecognitionUnavailable()
		{
			const size = Math.min(240, device.screen.width - 2 * space);

			return View(
				{ testId: 'voice-recognition-unavailable', style: { alignItems: 'center' } },
				SafeImage({
					testId: 'voice-recognition-unavailable-image',
					uri: makeLibraryImagePath('misunderstanding.png', 'marshmallow', 'mobile', false),
					style: { width: size, height: size },
					clickable: false,
				}),
				Text4({
					testId: 'voice-recognition-unavailable-message',
					text: phrase('RECOGNITION_UNAVAILABLE'),
					color: Color.base2,
					style: { textAlign: 'center', marginTop: smallSpacing },
				}),
				this.state.snapshot.error === 'chat_open_failed' && this.renderRecordingError(),
			);
		}

		renderAnswer()
		{
			const { answer, answerError, answerRevision } = this.state.snapshot;
			let text = answer || phrase('STOPPED');
			if (answerError)
			{
				text = phrase('ANSWER_FAILED');
			}

			return View(
				{
					testId: 'answer-content',
					onLayout: () => {
						if (answer && !answerError && this.props.session.getSnapshot().visible)
						{
							this.props.session.markAnswerViewed(answerRevision);
						}
					},
					style: { paddingTop: Indent.XL.toNumber() },
				},
				View(
					{ style: { flexDirection: 'row', alignItems: 'center', marginBottom: smallSpacing } },
					Brand({ size: 22 }),
					Text2({
						text: phrase('TITLE'),
						accent: true,
						colorGradient: {
							colors: [Color.bgBitrixGptGradient1, Color.bgBitrixGptGradient3, Color.bgBitrixGptGradient5],
							angle: 0,
						},
						style: { marginLeft: Indent.S.toNumber() },
					}),
				),
				BBCodeText({
					testId: 'answer-message',
					text,
					size: 3,
					color: Color.base1,
					onLinkClick: ({ url }) => {
						this.props.session.trackElementOpen?.(url);
						inAppUrl.open(url);
					},
				}),
				this.renderRecordingError(),
			);
		}

		renderSuggestions()
		{
			if (this.state.snapshot.chatOnly)
			{
				return null;
			}

			const keys = ['URGENT_TASKS', 'DAY_PLAN', 'AWAITING_REPLY'];
			const suggestions = this.props.suggestions || keys.map((key) => ({
				id: key.toLowerCase(),
				text: phrase(`CHIP_${key}`),
			}));

			return View(
				{
					testId: 'silent-chips',
					style: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: space },
				},
				...suggestions.map((chip) => ChipButton({
					testId: `silent-chip-${chip.id}`,
					text: chip.text,
					rounded: false,
					mode: ChipButtonMode.TINTED,
					design: ChipButtonDesign.PRIMARY,
					disabled: !this.state.snapshot.canSend,
					onClick: this.state.snapshot.busy || !this.state.snapshot.canSend
						? null
						: () => this.props.session.sendSuggestion(chip.text, chip.id),
					style: { marginHorizontal: 2, marginBottom: smallSpacing },
				})),
			);
		}

		renderTranscript()
		{
			const { transcript, transcribing } = this.state.snapshot;
			if (!transcript)
			{
				return View(
					{},
					!transcribing && !this.getTranscriptErrorText() && Text4({
						text: phrase('EMPTY_SPEECH'), color: Color.base4, style: { textAlign: 'center' },
					}),
					this.renderTranscriptError(),
				);
			}

			const text = transcript;
			const measurement = this.state.transcriptMeasurement;
			const measured = measurement?.text === text;
			const maxHeight = Typography.text3.getDigitHeight() * MAX_TRANSCRIPT_LINES;
			const textProps = { testId: 'paused-transcript', text, color: Color.base1 };

			return View(
				{},
				View(
					{
						testId: 'paused-transcript-plate',
						style: {
							flexDirection: 'row',
							alignSelf: 'center',
							maxWidth: Math.min(ORB_SIZE, device.screen.width - 2 * space),
							paddingHorizontal: Indent.XL.toNumber(),
							paddingVertical: Indent.M.toNumber(),
							borderRadius: Corner.L.toNumber(),
							backgroundColor: Color.bgContentSecondary.toHex(),
						},
					},
					IconView({
						icon: Icon.MICROPHONE_AI,
						size: 20,
						color: Color.base4,
						style: { marginRight: Indent.S.toNumber() },
					}),
					measured ? View(
						{
							interactable: true,
							style: { width: measurement.width, height: Math.min(measurement.height, maxHeight) },
						},
						ScrollView(
							{
								testId: 'paused-transcript-scroll',
								style: { width: measurement.width, height: Math.min(measurement.height, maxHeight) },
							},
							View(
								{ style: { paddingVertical: measurement.height > maxHeight ? Indent.XL.toNumber() : 0 } },
								Text3(textProps),
							),
						),
						measurement.height > maxHeight && FadeEdge({ top: true, color: Color.bgContentSecondary }),
						measurement.height > maxHeight && FadeEdge({ color: Color.bgContentSecondary }),
					) : Text3({
						...textProps,
						style: { flexShrink: 1 },
						onLayout: ({ width, height }) => {
							if (width > 0 && height > 0)
							{
								this.setState({ transcriptMeasurement: { text, width, height } });
							}
						},
					}),
				),
				this.renderTranscriptError(),
			);
		}

		getTranscriptErrorText()
		{
			const { transcriptionError, sendError } = this.state.snapshot;
			if (transcriptionError)
			{
				return phrase(getTranscriptionErrorInfo(transcriptionError).message);
			}

			return sendError ? phrase('SEND_FAILED') : '';
		}

		renderTranscriptError()
		{
			const text = this.getTranscriptErrorText();

			return text && Text4({
				testId: 'voice-transcript-error', text, color: Color.base2, style: { marginTop: smallSpacing },
			});
		}

		renderRecordingError()
		{
			const { error, enabled, availabilityError } = this.state.snapshot;
			if (!error && !availabilityError && enabled)
			{
				return null;
			}

			const errorPhrases = {
				permission_denied: 'PERMISSION_SUBTITLE',
				interrupted: 'INTERRUPTED',
				chat_open_failed: 'CHAT_OPEN_FAILED',
			};
			const code = availabilityError
				? getAvailabilityErrorMessage(availabilityError)
				: errorPhrases[error] || (enabled ? 'RECORDING_ERROR' : 'RECORDING_UNAVAILABLE');

			return Text4({ testId: 'voice-recording-error', text: phrase(code), color: Color.base2, style: textStyle });
		}

		getFooterActions()
		{
			if (this.state.snapshot.chatOnly)
			{
				const openChat = this.getChatOpener();

				return [{
					id: 'widget-chat',
					text: phrase('TO_CHAT'),
					icon: Icon.CHATS,
					onClick: openChat,
					disabled: !openChat,
					blocked: this.state.snapshot.busy,
				}];
			}

			if (['recording', 'paused'].includes(this.getDisplayPhase()))
			{
				return this.recordingActions();
			}

			if (['thinking', 'answer'].includes(this.getDisplayPhase()))
			{
				return this.conversationActions();
			}

			const { busy, enabled, error } = this.state.snapshot;
			const openChat = this.getChatOpener();

			return [
				{ id: 'widget-chat', text: phrase('TO_CHAT'), icon: Icon.CHATS, onClick: openChat, disabled: !openChat, blocked: busy },
				{
					id: 'widget-main',
					text: phrase('ASK'),
					icon: Icon.MICROPHONE_ON,
					primary: true,
					disabled: !enabled || error === 'permission_denied',
					blocked: busy,
					onClick: () => this.props.session.record(),
				},
			];
		}

		conversationActions()
		{
			const { busy, enabled, canStop, error } = this.state.snapshot;
			const phase = this.getDisplayPhase();
			const { session } = this.props;
			const thinking = phase === 'thinking';

			return [
				{ id: 'widget-chat', text: phrase('TO_CHAT'), icon: Icon.CHATS, onClick: this.getChatOpener(), blocked: busy },
				{
					id: 'widget-main',
					text: phrase(thinking ? 'STOP' : 'ASK_AGAIN'),
					icon: thinking ? Icon.STOP : Icon.MICROPHONE_ON,
					primary: true,
					outline: thinking,
					width: thinking ? primaryWidths.stop : primaryWidths.askAgain,
					disabled: !thinking && (!enabled || error === 'permission_denied'),
					blocked: thinking ? !canStop : busy,
					onClick: () => {
						const snapshot = session.getSnapshot();
						if (snapshot.phase === 'thinking' || snapshot.sending)
						{
							void session.stop();
						}
						else
						{
							void session.askAgain();
						}
					},
				},
				{
					id: 'widget-new-chat',
					text: phrase('NEW_CHAT'),
					icon: Icon.CREATE_CHAT,
					blocked: busy,
					onClick: () => session.newChat(),
				},
			];
		}

		getChatOpener()
		{
			const { recognitionFallback } = this.state.snapshot;
			if (recognitionFallback)
			{
				const { attemptId } = recognitionFallback;

				return () => {
					if (this.props.session.getSnapshot().recognitionFallback?.attemptId === attemptId)
					{
						void this.props.session.openRecognitionChat({ attemptId });
					}
				};
			}

			if (this.props.onChat)
			{
				return this.props.onChat;
			}

			const { dialogId, canSend } = this.state.snapshot;

			return (dialogId || canSend) ? () => this.props.session.openChat() : null;
		}

		renderFooter(hasSuggestions = false)
		{
			const { error, answerRevision } = this.state.snapshot;
			const phase = this.getDisplayPhase();
			if (phase === 'unavailable')
			{
				return View(
					{
						testId: 'widget-footer',
						style: {
							paddingHorizontal: space,
							paddingTop: smallSpacing,
							paddingBottom: Math.max(28, device.screen.safeArea?.bottom || 0),
							flexShrink: 0,
						},
					},
					Button({
						testId: 'widget-chat',
						text: phrase('TO_CHAT'),
						leftIcon: Icon.CHATS,
						size: ButtonSize.L,
						design: ButtonDesign.FILLED,
						stretched: true,
						disabled: Boolean(this.state.snapshot.busy),
						onClick: this.state.snapshot.busy ? null : this.getChatOpener(),
					}),
				);
			}

			const actions = this.getFooterActions();

			return View(
				{
					testId: 'widget-footer',
					onLayout: ({ height }) => this.updateContentMeasurement('footer', height, phase, answerRevision),
					style: {
						paddingTop: hasSuggestions ? idleSpacing - smallSpacing : smallSpacing,
						paddingBottom: Math.max(28, device.screen.safeArea?.bottom || 0),
						flexShrink: 0,
					},
				},
				error === 'permission_denied' && View(
					{ style: { paddingHorizontal: footerInset, marginBottom: smallSpacing } },
					Button({
						testId: 'permission-settings',
						text: phrase('SETTINGS'),
						stretched: true,
						onClick: () => Application.openSettings(),
					}),
				),
				View(
					{ style: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: footerInset } },
					...actions.map((action) => Action(action)),
					phase === 'idle' && View({ style: { width: ACTION_SIZE } }),
				),
				View(
					{ style: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Indent.XS2.toNumber() } },
					...actions.filter((action) => !action.primary).map((action) => View(
						{
							testId: `${action.id}-label`,
							onClick: action.disabled || action.blocked ? null : action.onClick,
							style: { width: ACTION_SIZE + 2 * footerInset },
						},
						Text6({
							text: action.text,
							color: action.disabled ? Color.base5 : Color.base4,
							numberOfLines: 2,
							style: { textAlign: 'center', minHeight: footerLabelHeight },
						}),
					)),
				),
			);
		}

		recordingActions()
		{
			const {
				phase, transcript, busy, transcribing, transcriptionError, canSend,
			} = this.state.snapshot;
			const { session } = this.props;
			const paused = phase === 'paused';

			return [
				{
					id: 'recording-cancel',
					text: phrase('CANCEL'),
					icon: Icon.STOP,
					blocked: Boolean(busy),
					onClick: () => session.cancel(),
				},
				{
					id: 'recording-send',
					text: phrase('SEND'),
					icon: Icon.ARROW_TOP,
					primary: true,
					width: primaryWidths.send,
					blocked: Boolean(busy || transcribing),
					disabled: Boolean(transcriptionError || !canSend
						|| (paused && !busy && !transcribing && !transcript.trim())),
					onClick: () => session.send(),
				},
				this.getPauseAction(),
			];
		}

		getPauseAction()
		{
			const { phase, busy, transcribing, transcriptionError, sendError, canTranscribe } = this.state.snapshot;
			const { session } = this.props;
			const action = {
				id: 'recording-pause',
				text: phrase('PAUSE'),
				icon: Icon.PAUSE,
				disabled: sendError || !canTranscribe,
				blocked: busy || transcribing,
				onClick: () => session.pause('user'),
			};
			if (transcriptionError)
			{
				return this.getTranscriptionErrorAction(action);
			}

			if (phase === 'paused')
			{
				return { ...action, text: phrase('CONTINUE'), icon: Icon.PLAY, active: true, onClick: () => session.resume('user') };
			}

			return action;
		}

		getTranscriptionErrorAction(action)
		{
			const errorInfo = getTranscriptionErrorInfo(this.state.snapshot.transcriptionError);
			const { session } = this.props;
			if (errorInfo.action === 'close')
			{
				return { ...action, text: phrase('CLOSE'), icon: Icon.CROSS, onClick: () => session.collapse() };
			}

			if (errorInfo.action === 'record')
			{
				return { ...action, text: phrase('RECORD_AGAIN'), icon: Icon.MICROPHONE_ON, onClick: () => session.replaceFragment() };
			}

			return { ...action, text: phrase('TRANSCRIPTION_RETRY'), icon: Icon.PLAY, onClick: () => session.transcribe() };
		}
	}

	module.exports = { VoiceWidget, Brand, phrase };
});
