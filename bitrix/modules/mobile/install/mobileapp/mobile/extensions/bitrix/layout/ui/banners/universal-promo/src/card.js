/**
 * @module layout/ui/banners/universal-promo/src/card
 */
jn.define('layout/ui/banners/universal-promo/src/card', (require, exports, module) => {
	const { Animated } = require('animation/animated');
	const { SafeImage } = require('layout/ui/safe-image');
	const { PureComponent } = require('layout/pure-component');
	const { Loc } = require('loc');
	const { Color, Indent } = require('tokens');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Card, CardDesign, CardCorner } = require('ui-system/layout/card');
	const { H5 } = require('ui-system/typography/heading');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { createTestIdGenerator } = require('utils/test');
	const { PropTypes } = require('utils/validation');

	const UniversalPromoCardKind = {
		IMAGE: 'image',
		TEXT: 'text',
	};
	const UniversalPromoCardMode = {
		CAMPAIGN: 'campaign',
		TO_CONFIRMATION: 'toConfirmation',
		CONFIRMATION: 'confirmation',
		TO_CAMPAIGN: 'toCampaign',
		SAVING: 'saving',
		HIDDEN: 'hidden',
	};
	// The heights are stated rather than measured: a surface that reserves room for the card counts on them
	// before the card is ever laid out, so every change of the content below has them counted by hand anew.
	const IMAGE_CARD_HEIGHT = 96;
	const TEXT_CARD_HEIGHT = 136;
	const CLOSE_BUTTON_SIZE = 48;
	const TRANSITION_DURATION = 0.25;
	const TRANSITION_EASING = 'easeInOutQuad';
	const TRANSITION_WATCHDOG_SLACK = 0.5;
	const TRANSITION_WATCHDOG_DELAY = (TRANSITION_DURATION + TRANSITION_WATCHDOG_SLACK) * 1000;

	/**
	 * @param {UniversalPromoCardKindValue} kind
	 * @returns {number}
	 */
	function getUniversalPromoCardHeight(kind)
	{
		return kind === UniversalPromoCardKind.TEXT ? TEXT_CARD_HEIGHT : IMAGE_CARD_HEIGHT;
	}

	/**
	 * A promo card with a cross: the campaign, the question asked before hiding and the hidden state, with a
	 * horizontal transition between the first two. It keeps no refusal and reports nothing itself - what a tap
	 * opens, how a refusal is kept and what is counted belong to the consumer and arrive as callbacks.
	 *
	 * A consumer that wraps the card in a surface of its own may extend it and map its props in getCardProps.
	 *
	 * @extends {PureComponent<UniversalPromoCardProps, UniversalPromoCardState>}
	 */
	class UniversalPromoCardComponent extends PureComponent
	{
		/**
		 * @param {UniversalPromoCardProps|UniversalPromoBannerProps} props the props of the card, or of a consumer
		 * that maps them in getCardProps
		 */
		constructor(props)
		{
			super(props);

			this.isHidden = false;
			this.isUnmounted = false;
			this.actionLocked = false;
			this.pendingMode = null;
			this.contentOffset = Animated.newCalculatedValue(0);
			this.transitionAnimation = null;
			this.transitionWatchdog = null;
			this.getTestId = createTestIdGenerator({ context: this });
			// The width of the screen is only a guess for the first frame: the card is drawn anew at the width of
			// its place once that place is laid out.
			this.state = {
				mode: UniversalPromoCardMode.CAMPAIGN,
				imageReady: false,
				contentWidth: Math.max(1, Number(device?.screen?.width) || 1),
			};

			this.open = this.open.bind(this);
			this.showConfirmation = this.showConfirmation.bind(this);
			this.showCampaign = this.showCampaign.bind(this);
			this.confirmDismissal = this.confirmDismissal.bind(this);
			this.handleImageSuccess = this.handleImageSuccess.bind(this);
			this.handleImageFailure = this.handleImageFailure.bind(this);
		}

		/**
		 * The props of the card itself.
		 * @protected
		 * @param {UniversalPromoCardProps|UniversalPromoBannerProps} [props]
		 * @returns {UniversalPromoCardProps}
		 */
		getCardProps(props = this.props)
		{
			return props;
		}

		render()
		{
			return this.renderCard();
		}

		/**
		 * Hiding empties the card and never its root: the runtime keeps the native views of the last frame when
		 * a component replaces the root element it returns - by null as well - and the consumer removing the
		 * card is then left with nothing to remove.
		 * @protected
		 * @returns {View}
		 */
		renderCard()
		{
			return View(
				{ testId: this.getTestId('card') },
				this.state.mode === UniversalPromoCardMode.HIDDEN ? null : this.#renderContent(),
			);
		}

		componentDidMount()
		{
			this.#reportViewedIfVisible();
		}

		componentWillUnmount()
		{
			this.isUnmounted = true;
			this.#clearTransitionWatchdog();
			this.transitionAnimation?.stop();
			this.transitionAnimation = null;
		}

		/**
		 * @param {UniversalPromoCardProps|UniversalPromoBannerProps} props
		 */
		componentWillReceiveProps(props)
		{
			const nextProps = this.getCardProps(props);
			// Another picture loads anew and reports itself once it arrives. The readiness of a picture that
			// stays on the screen outlives the swap on purpose: SafeImage resets on a new uri only and never
			// repeats onSuccess for the one it holds.
			if (nextProps.content?.imageUrl !== this.getCardProps().content?.imageUrl)
			{
				this.setState({ imageReady: false });
			}

			if (nextProps.campaignKey !== this.getCardProps().campaignKey)
			{
				this.#startCampaign(nextProps);
			}
		}

		/**
		 * Another campaign in the same card is shown as a new one: the question about the previous campaign and
		 * its transition are dropped, and the new campaign is reported once its content is ready. A refusal being
		 * saved and a hidden card keep their way: what is refused is the campaign the person answered about.
		 *
		 * @param {UniversalPromoCardProps} props the props the card is about to take
		 */
		#startCampaign(props)
		{
			if (
				this.isHidden
				|| this.isUnmounted
				|| (this.pendingMode ?? this.state.mode) === UniversalPromoCardMode.SAVING
			)
			{
				return;
			}

			this.#clearTransitionWatchdog();
			this.transitionAnimation?.stop();
			this.transitionAnimation = null;
			this.pendingMode = null;
			this.actionLocked = false;
			this.contentOffset.setValue(0);
			this.setState({ mode: UniversalPromoCardMode.CAMPAIGN }, () => this.#reportViewedIfVisible(props));
		}

		/**
		 * @returns {UniversalPromoCardKindValue}
		 */
		#getKind()
		{
			return this.getCardProps().kind;
		}

		/**
		 * @returns {number}
		 */
		#getHeight()
		{
			return getUniversalPromoCardHeight(this.#getKind());
		}

		/**
		 * @returns {boolean}
		 */
		#isContentReady(props = this.getCardProps())
		{
			return props.kind === UniversalPromoCardKind.TEXT || this.state.imageReady;
		}

		/**
		 * @returns {View}
		 */
		#renderContent()
		{
			const height = this.#getHeight();

			return View(
				{
					testId: this.getTestId('content'),
					style: {
						height,
						overflow: 'hidden',
					},
					onLayout: ({ width }) => this.#handleContentLayout(width),
				},
				View(
					{
						testId: this.getTestId('track'),
						style: {
							position: 'absolute',
							left: this.contentOffset,
							width: this.state.contentWidth * 2,
							height,
							flexDirection: 'row',
						},
					},
					View(
						{
							testId: this.getTestId('campaign-pane'),
							style: { width: this.state.contentWidth, height },
						},
						this.#shouldRenderCampaign() ? this.#renderCampaign() : null,
					),
					View(
						{
							testId: this.getTestId('confirmation-pane'),
							style: { width: this.state.contentWidth, height },
						},
						this.#shouldRenderConfirmation() ? this.#renderConfirmation() : null,
					),
				),
			);
		}

		/**
		 * @returns {View}
		 */
		#renderCampaign()
		{
			return this.#getKind() === UniversalPromoCardKind.TEXT
				? this.#renderTextCampaign()
				: this.#renderImageCampaign();
		}

		/**
		 * @returns {View}
		 */
		#renderImageCampaign()
		{
			const { content, texts } = this.getCardProps();
			// The card holds the place from the first frame, but until the picture arrives it stays neutral
			// and deaf to a tap: an accented surface that opens a target is a promise the card cannot keep
			// while the shimmer is still running. The cross keeps working.
			const { imageReady, contentWidth } = this.state;

			return Card(
				{
					testId: this.getTestId('campaign'),
					design: imageReady ? CardDesign.ACCENT : CardDesign.SECONDARY,
					corner: CardCorner.XL,
					hideCross: false,
					excludePaddingSide: { all: true },
					onClick: imageReady ? this.open : null,
					onClose: this.showConfirmation,
					accessibilityLabel: content.accessibilityDescription,
					accessibilityHint: texts.open,
					accessibilityRole: 'button',
					style: {
						width: contentWidth,
						height: IMAGE_CARD_HEIGHT,
						overflow: 'hidden',
					},
				},
				SafeImage({
					testId: this.getTestId('image'),
					uri: content.imageUrl,
					resizeMode: 'cover',
					clickable: false,
					// The picture comes from a remote host, so the card holds a shimmer until it arrives.
					// A failure takes the card off the screen, and the stub of SafeImage would only flash in
					// the frame it is leaving.
					withShimmer: true,
					renderPlaceholder: () => null,
					wrapperStyle: {
						width: contentWidth,
						height: IMAGE_CARD_HEIGHT,
					},
					style: {
						width: contentWidth,
						height: IMAGE_CARD_HEIGHT,
					},
					onSuccess: this.handleImageSuccess,
					onFailure: this.handleImageFailure,
				}),
				this.#renderCloseArea(),
			);
		}

		/**
		 * @returns {View}
		 */
		#renderTextCampaign()
		{
			const { content, texts } = this.getCardProps();

			return Card(
				{
					testId: this.getTestId('campaign'),
					design: CardDesign.ACCENT,
					corner: CardCorner.XL,
					hideCross: false,
					onClick: null,
					onClose: this.showConfirmation,
					accessibilityLabel: content.title,
					style: {
						width: this.state.contentWidth,
						height: TEXT_CARD_HEIGHT,
						justifyContent: 'space-between',
					},
				},
				View(
					{
						testId: this.getTestId('text'),
						// Keeps the title clear of the cross in the corner of the card.
						style: { paddingRight: Indent.XL.toNumber() },
					},
					H5({
						testId: this.getTestId('title'),
						text: content.title,
						color: Color.base1,
						numberOfLines: 2,
						ellipsize: 'end',
					}),
					content.description
						? Text5({
							testId: this.getTestId('description'),
							text: content.description,
							color: Color.base2,
							numberOfLines: 2,
							ellipsize: 'end',
							style: { marginTop: Indent.XS.toNumber() },
						})
						: null,
				),
				View(
					{
						testId: this.getTestId('actions'),
						style: { flexDirection: 'row' },
					},
					Button({
						testId: this.getTestId('button'),
						text: content.button,
						design: ButtonDesign.OUTLINE,
						size: ButtonSize.S,
						accessibilityHint: texts.open,
						onClick: this.open,
					}),
				),
				this.#renderCloseArea(),
			);
		}

		/**
		 * The cross of the card is small; this area makes the corner a full-size target over it.
		 *
		 * @returns {View}
		 */
		#renderCloseArea()
		{
			const { texts } = this.getCardProps();

			return View(
				{
					testId: this.getTestId('close'),
					accessibilityLabel: texts.hide,
					accessibilityRole: 'button',
					style: {
						position: 'absolute',
						top: 0,
						right: 0,
						width: CLOSE_BUTTON_SIZE,
						height: CLOSE_BUTTON_SIZE,
						zIndex: 1,
					},
					onClick: this.showConfirmation,
				},
			);
		}

		/**
		 * @returns {View}
		 */
		#renderConfirmation()
		{
			const { texts } = this.getCardProps();

			return Card(
				{
					testId: this.getTestId('confirmation'),
					design: CardDesign.ACCENT,
					corner: CardCorner.XL,
					hideCross: true,
					onClick: null,
					style: {
						width: this.state.contentWidth,
						height: this.#getHeight(),
						justifyContent: 'center',
					},
				},
				Text3({
					testId: this.getTestId('question'),
					text: texts.confirmation,
					color: Color.base1,
				}),
				View(
					{
						testId: this.getTestId('answers'),
						style: {
							flexDirection: 'row',
							marginTop: Indent.S.toNumber(),
						},
					},
					Button({
						testId: this.getTestId('yes'),
						text: Loc.getMessage('MOBILE_UNIVERSAL_PROMO_BANNER_YES'),
						design: ButtonDesign.FILLED,
						size: ButtonSize.M,
						loading: this.state.mode === UniversalPromoCardMode.SAVING,
						onClick: this.confirmDismissal,
						style: { marginRight: Indent.S.toNumber() },
					}),
					Button({
						testId: this.getTestId('no'),
						text: Loc.getMessage('MOBILE_UNIVERSAL_PROMO_BANNER_NO'),
						design: ButtonDesign.OUTLINE,
						size: ButtonSize.M,
						disabled: this.state.mode === UniversalPromoCardMode.SAVING,
						onClick: this.showCampaign,
					}),
				),
			);
		}

		/**
		 * The offset the content rests at, counted from the width the card has now: a layout that lands during
		 * the transition is held back by #handleContentLayout, so the value the transition started with may
		 * belong to a screen of another width.
		 *
		 * @param {UniversalPromoCardModeValue} settledMode
		 * @returns {number}
		 */
		#getSettledOffset(settledMode)
		{
			return settledMode === UniversalPromoCardMode.CONFIRMATION ? -this.state.contentWidth : 0;
		}

		/**
		 * @param {number} width the width the place of the card is laid out at
		 */
		#handleContentLayout(width)
		{
			if (!Number.isFinite(width) || width <= 0 || width === this.state.contentWidth)
			{
				return;
			}

			this.setState({ contentWidth: width });
			if (this.#isTransitioning())
			{
				return;
			}

			this.contentOffset.setValue(this.#shouldRenderConfirmation() ? -width : 0);
		}

		/**
		 * @returns {boolean}
		 */
		#isTransitioning()
		{
			return this.state.mode === UniversalPromoCardMode.TO_CONFIRMATION
				|| this.state.mode === UniversalPromoCardMode.TO_CAMPAIGN;
		}

		/**
		 * @returns {boolean}
		 */
		#shouldRenderCampaign()
		{
			return this.state.mode === UniversalPromoCardMode.CAMPAIGN || this.#isTransitioning();
		}

		/**
		 * @returns {boolean}
		 */
		#shouldRenderConfirmation()
		{
			return (
				this.state.mode === UniversalPromoCardMode.CONFIRMATION
				|| this.state.mode === UniversalPromoCardMode.SAVING
				|| this.#isTransitioning()
			);
		}

		/**
		 * @param {UniversalPromoCardModeValue} mode the mode the action belongs to
		 * @returns {boolean}
		 */
		#canHandleAction(mode)
		{
			return (
				!this.actionLocked
				&& !this.isHidden
				&& !this.isUnmounted
				&& this.state.mode === mode
			);
		}

		/**
		 * @returns {boolean} whether the consumer took the open over
		 */
		open()
		{
			if (!this.#canHandleAction(UniversalPromoCardMode.CAMPAIGN))
			{
				return false;
			}

			return this.getCardProps().onOpen() !== false;
		}

		/**
		 * @returns {boolean} whether the question started to come in
		 */
		showConfirmation()
		{
			if (!this.#canHandleAction(UniversalPromoCardMode.CAMPAIGN))
			{
				return false;
			}

			this.actionLocked = true;
			this.#transition(UniversalPromoCardMode.TO_CONFIRMATION, UniversalPromoCardMode.CONFIRMATION);

			return true;
		}

		/**
		 * @returns {boolean} whether the campaign started to come back
		 */
		showCampaign()
		{
			if (!this.#canHandleAction(UniversalPromoCardMode.CONFIRMATION))
			{
				return false;
			}

			this.actionLocked = true;
			this.#transition(UniversalPromoCardMode.TO_CAMPAIGN, UniversalPromoCardMode.CAMPAIGN);

			return true;
		}

		/**
		 * @param {UniversalPromoCardModeValue} transitionMode the mode held while the content slides
		 * @param {UniversalPromoCardModeValue} settledMode the mode the content comes to rest in
		 */
		#transition(transitionMode, settledMode)
		{
			this.pendingMode = transitionMode;
			this.setState({ mode: transitionMode }, () => {
				if (this.isHidden || this.isUnmounted || this.state.mode !== transitionMode)
				{
					return;
				}

				this.transitionAnimation = Animated.timing(this.contentOffset, {
					toValue: this.#getSettledOffset(settledMode),
					duration: TRANSITION_DURATION,
					type: TRANSITION_EASING,
				});
				this.transitionWatchdog = setTimeout(() => {
					this.#completeTransition(transitionMode, settledMode, true);
				}, TRANSITION_WATCHDOG_DELAY);
				this.transitionAnimation.start(() => {
					this.#completeTransition(transitionMode, settledMode, false);
				});
			});
		}

		/**
		 * @param {UniversalPromoCardModeValue} transitionMode
		 * @param {UniversalPromoCardModeValue} settledMode
		 * @param {boolean} stopAnimation true when the watchdog, not the animation, completes the transition
		 */
		#completeTransition(transitionMode, settledMode, stopAnimation)
		{
			this.#clearTransitionWatchdog();
			const animation = this.transitionAnimation;
			this.transitionAnimation = null;
			if (stopAnimation)
			{
				animation?.stop();
			}

			if (this.isHidden || this.isUnmounted || this.state.mode !== transitionMode)
			{
				return;
			}

			this.contentOffset.setValue(this.#getSettledOffset(settledMode));
			this.setState({ mode: settledMode }, () => {
				this.pendingMode = null;
				this.actionLocked = false;
				if (settledMode === UniversalPromoCardMode.CONFIRMATION)
				{
					this.getCardProps().onConfirmationShown?.();
				}
				else if (settledMode === UniversalPromoCardMode.CAMPAIGN)
				{
					this.getCardProps().onConfirmationCancelled?.();
					this.#reportViewedIfVisible();
				}
			});
		}

		/**
		 * @returns {void}
		 */
		#clearTransitionWatchdog()
		{
			if (this.transitionWatchdog === null)
			{
				return;
			}

			clearTimeout(this.transitionWatchdog);
			this.transitionWatchdog = null;
		}

		/**
		 * @returns {Promise<boolean>} whether the refusal was kept and the card hidden
		 */
		async confirmDismissal()
		{
			if (!this.#canHandleAction(UniversalPromoCardMode.CONFIRMATION))
			{
				return false;
			}

			this.actionLocked = true;
			this.pendingMode = UniversalPromoCardMode.SAVING;
			// The handler is taken as the props hold it at the answer: what the consumer keeps refused is the
			// campaign the person answered about, whatever arrives while the refusal is being saved.
			const { onDismiss } = this.getCardProps();
			let dismissed = false;

			try
			{
				await new Promise((resolve) => {
					this.setState({ mode: UniversalPromoCardMode.SAVING }, resolve);
				});
				dismissed = (await onDismiss()) === true;
			}
			catch
			{
				dismissed = false;
			}

			if (dismissed)
			{
				if (!this.isUnmounted)
				{
					this.hide();
				}

				return true;
			}

			if (!this.isHidden && !this.isUnmounted)
			{
				this.setState({ mode: UniversalPromoCardMode.CONFIRMATION }, () => {
					this.pendingMode = null;
					this.actionLocked = false;
				});
			}

			return false;
		}

		/**
		 * @returns {void}
		 */
		handleImageSuccess()
		{
			this.setState({ imageReady: true }, () => this.#reportViewedIfVisible());
		}

		/**
		 * @param {UniversalPromoCardProps} [props] the props the view is reported through
		 * @returns {boolean} whether the view was reported
		 */
		#reportViewedIfVisible(props = this.getCardProps())
		{
			if (
				!this.#isContentReady(props)
				|| this.isHidden
				|| this.isUnmounted
				|| this.state.mode !== UniversalPromoCardMode.CAMPAIGN
			)
			{
				return false;
			}

			props.onViewed?.();

			return true;
		}

		/**
		 * @returns {boolean} whether the failure hid the card
		 */
		handleImageFailure()
		{
			const mode = this.pendingMode ?? this.state.mode;

			if (
				this.isHidden
				|| this.isUnmounted
				|| ![
					UniversalPromoCardMode.CAMPAIGN,
					UniversalPromoCardMode.TO_CONFIRMATION,
					UniversalPromoCardMode.CONFIRMATION,
					UniversalPromoCardMode.TO_CAMPAIGN,
				].includes(mode)
			)
			{
				return false;
			}

			this.actionLocked = true;
			this.getCardProps().onError?.('image');
			this.hide();

			return true;
		}

		/**
		 * @returns {void}
		 */
		hide()
		{
			if (this.isHidden)
			{
				return;
			}

			this.isHidden = true;
			this.actionLocked = true;
			this.pendingMode = UniversalPromoCardMode.HIDDEN;
			this.#clearTransitionWatchdog();
			this.transitionAnimation?.stop();
			this.transitionAnimation = null;
			this.setState({ mode: UniversalPromoCardMode.HIDDEN });
			this.getCardProps().onHidden?.();
		}
	}

	UniversalPromoCardComponent.propTypes = {
		testId: PropTypes.string.isRequired,
		kind: PropTypes.oneOf(Object.values(UniversalPromoCardKind)).isRequired,
		content: PropTypes.oneOfType([
			PropTypes.shape({
				imageUrl: PropTypes.string.isRequired,
				accessibilityDescription: PropTypes.string.isRequired,
			}),
			PropTypes.shape({
				title: PropTypes.string.isRequired,
				description: PropTypes.string,
				button: PropTypes.string.isRequired,
			}),
		]).isRequired,
		// The card owns no wording of a campaign: the consumer knows in which surface it is shown and brings
		// the phrases of that surface. The lang file of the extension keeps only the two answers.
		texts: PropTypes.shape({
			open: PropTypes.string.isRequired,
			hide: PropTypes.string.isRequired,
			confirmation: PropTypes.string.isRequired,
		}).isRequired,
		onOpen: PropTypes.func.isRequired,
		onDismiss: PropTypes.func.isRequired,
		onViewed: PropTypes.func,
		campaignKey: PropTypes.string,
		onConfirmationShown: PropTypes.func,
		onConfirmationCancelled: PropTypes.func,
		onError: PropTypes.func,
		onHidden: PropTypes.func,
	};

	module.exports = {
		/**
		 * @param {UniversalPromoCardProps} props
		 * @returns {UniversalPromoCardComponent}
		 */
		UniversalPromoCard: (props) => new UniversalPromoCardComponent(props),
		UniversalPromoCardComponent,
		UniversalPromoCardKind,
		UniversalPromoCardMode,
		getUniversalPromoCardHeight,
	};
});
