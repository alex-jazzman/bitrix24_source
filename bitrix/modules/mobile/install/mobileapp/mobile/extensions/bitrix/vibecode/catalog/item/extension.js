/**
 * @module vibecode/catalog/item
 */
jn.define('vibecode/catalog/item', (require, exports, module) => {
	const { Loc } = require('loc');
	const { createTestIdGenerator } = require('utils/test');
	const { withCurrentDomain } = require('utils/url');
	const { Color, Component, Corner, Indent } = require('tokens');
	const { SafeImage } = require('layout/ui/safe-image');
	const { Avatar, AvatarShape } = require('ui-system/blocks/avatar');
	const { BadgeCounter, BadgeCounterDesign, BadgeCounterSize } = require('ui-system/blocks/badges/counter');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { Capital, Text4, Text5, Text6, Text7 } = require('ui-system/typography/text');
	const { getPressedColor, prepareHexColor } = require('utils/color');

	const LIST_ITEM_VERTICAL_PADDING = Indent.XL.toNumber();
	const LIST_ITEM_IMAGE_SIZE = 60;
	const LIST_ITEM_IMAGE_RADIUS = Corner.M.toNumber();
	const LIST_ITEM_TEXT_MARGIN = Indent.L.toNumber();
	const LIST_ITEM_SEPARATOR_HEIGHT = Component.separatorStroke.toNumber();
	const LIST_ITEM_SIDE_PADDING = Component.paddingLr.toNumber();
	const LIST_ITEM_PIN_ICON_SIZE = 18;
	const LIST_ITEM_PLACEHOLDER_ICON_SIZE = 48;
	const LIST_ITEM_BOTTOM_MARGIN = Indent.XS.toNumber();
	const OWNER_AVATAR_SIZE = 20;
	const SHELF_ITEM_IMAGE_SIZE = 48;
	const SHELF_ITEM_PLACEHOLDER_ICON_SIZE = 32;
	const PRESS_FEEDBACK_DURATION = 120;
	// about two lines of the list item text column on a phone
	const DESCRIPTION_COLLAPSED_LETTERS = 60;
	const DESCRIPTION_COLLAPSED_LINES = 2;

	function normalizeString(value = '', fallback = '')
	{
		const normalizedValue = String(value ?? '').trim();

		return normalizedValue || fallback;
	}

	function resolveProtocolPrefix()
	{
		const currentDomainUrl = String(withCurrentDomain('/'));
		const [protocol = 'https:'] = currentDomainUrl.split('//');

		return protocol.endsWith(':') ? protocol : `${protocol}:`;
	}

	function normalizeImageUrl(uri = '')
	{
		const normalizedUri = normalizeString(uri, '');
		if (!normalizedUri)
		{
			return '';
		}

		if (normalizedUri.startsWith('//'))
		{
			return encodeURI(`${resolveProtocolPrefix()}${normalizedUri}`);
		}

		return encodeURI(withCurrentDomain(normalizedUri));
	}

	function resolveTestIdPrefix(testId = '', entityId = '', prefix = '', emptyPrefix = prefix)
	{
		const normalizedTestId = normalizeString(testId, '');
		const normalizedEntityId = normalizeString(entityId, '');

		if (!normalizedTestId)
		{
			return normalizedEntityId ? `${prefix}-${normalizedEntityId}` : emptyPrefix;
		}

		if (!normalizedEntityId || normalizedTestId.endsWith(normalizedEntityId))
		{
			return normalizedTestId;
		}

		return `${normalizedTestId}-${normalizedEntityId}`;
	}

	function normalizePositiveInteger(value = null)
	{
		const normalizedValue = Number(value);

		return (Number.isInteger(normalizedValue) && normalizedValue > 0 ? normalizedValue : null);
	}

	function normalizeCounter(value = null)
	{
		const normalizedValue = Number(value);

		return (Number.isFinite(normalizedValue) && normalizedValue > 0 ? normalizedValue : null);
	}

	/**
	 * The native text does not report truncation, so the toggle is shown by the length that
	 * no longer fits two lines of the list item text column on a phone.
	 *
	 * @param {string} description
	 * @return {boolean}
	 */
	function isDescriptionExpandable(description)
	{
		return description.length > DESCRIPTION_COLLAPSED_LETTERS
			|| description.split('\n').length > DESCRIPTION_COLLAPSED_LINES;
	}

	class VibeCodeCatalogItem extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({
				prefix: resolveTestIdPrefix(props.testId, props.item?.id, 'vibecode-list-item'),
			});
			this.state = {
				isPressed: false,
				isDescriptionExpanded: false,
			};
			this.moreButtonRef = null;
			this.pressFeedbackTimeout = null;
		}

		componentWillUnmount()
		{
			clearTimeout(this.pressFeedbackTimeout);
		}

		getItem()
		{
			return this.props.item ?? {};
		}

		isLastItem()
		{
			return (this.props.item?.isLast ?? this.props.isLast) === true;
		}

		isPinned(item)
		{
			return item?.isPinned === true;
		}

		isFavorite(item)
		{
			return item?.isFavorite === true;
		}

		isHidden(item)
		{
			return item?.isHidden === true;
		}

		getBackgroundColor(item)
		{
			return this.isPinned(item) ? Color.accentSoftBlue3.toHex() : Color.bgContentPrimary.toHex();
		}

		getSeparatorColor()
		{
			return Color.bgSeparatorSecondary.toHex();
		}

		getInteractiveBackgroundColor(item)
		{
			const backgroundColor = this.getBackgroundColor(item);

			return this.state.isPressed ? getPressedColor(backgroundColor) : backgroundColor;
		}

		showPressFeedback = (callback = null) => {
			clearTimeout(this.pressFeedbackTimeout);
			this.setState({ isPressed: true }, () => {
				this.pressFeedbackTimeout = setTimeout(() => {
					this.setState({ isPressed: false });
				}, PRESS_FEEDBACK_DURATION);
				callback?.();
			});
		};

		getOnClick(item)
		{
			if (typeof this.props.onClick === 'function')
			{
				return (...args) => this.showPressFeedback(() => this.props.onClick(...args));
			}

			if (typeof this.props.itemDetailOpenHandler === 'function')
			{
				return () => this.showPressFeedback(
					() => this.props.itemDetailOpenHandler(item.id, item, this.props.params ?? {}),
				);
			}

			return () => {};
		}

		getMoreOnClick(item)
		{
			if (typeof this.props.params?.actionButtonClickHandler === 'function')
			{
				return () => this.showPressFeedback(() => {
					this.props.params.actionButtonClickHandler(
						item.id,
						item,
						{
							...this.props.params,
							targetRef: this.moreButtonRef,
						},
					);
				});
			}

			return () => {};
		}

		getOnLongClick(item)
		{
			if (typeof this.props.params?.itemLongClickHandler === 'function')
			{
				return () => this.props.params.itemLongClickHandler(
					item.id,
					item,
					{
						...this.props.params,
						targetRef: this.moreButtonRef,
					},
				);
			}

			return () => {};
		}

		render()
		{
			const item = this.getItem();
			if (this.props.vertical)
			{
				return this.renderVertical(item);
			}

			const isLast = this.isLastItem();
			const bottomPadding = Number(this.props.params?.contentBottomPadding ?? 0);

			return View(
				{
					testId: this.getTestId(),
					style: {
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				View(
					{
						style: {
							backgroundColor: this.getBackgroundColor(item),
						},
					},
					View(
						{
							style: {
								flexDirection: 'row',
								alignItems: 'flex-start',
								paddingHorizontal: LIST_ITEM_SIDE_PADDING,
								paddingTop: LIST_ITEM_VERTICAL_PADDING,
								paddingBottom: LIST_ITEM_VERTICAL_PADDING + (isLast ? bottomPadding : 0),
								backgroundColor: this.getInteractiveBackgroundColor(item),
							},
						},
						View(
							{
								style: {
									flex: 1,
									flexDirection: 'row',
									alignItems: 'flex-start',
								},
							},
							View(
								{ onClick: this.getOnClick(item), onLongClick: this.getOnLongClick(item) },
								this.renderItemIcon(item),
							),
							View(
								{
									style: {
										flex: 1,
										marginLeft: LIST_ITEM_TEXT_MARGIN,
									},
								},
								View(
									{ onClick: this.getOnClick(item), onLongClick: this.getOnLongClick(item) },
									this.renderTitleRow(item),
								),
								this.renderDescription(item),
								View(
									{ testId: this.getTestId('list-meta'), style: { flexDirection: 'row', alignItems: 'center', marginTop: Indent.S.toNumber() } },
									this.renderOwnerRow(item),
									View(
										{ testId: this.getTestId('list-metrics'), style: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, marginLeft: Indent.S.toNumber() } },
										this.renderUsageCount(item),
										this.renderReaction(item, true),
									),
								),
							),
						),
						this.renderActions(item),
					),
					!isLast && View(
						{
							style: {
								height: LIST_ITEM_SEPARATOR_HEIGHT,
								marginLeft: LIST_ITEM_SIDE_PADDING + LIST_ITEM_IMAGE_SIZE + LIST_ITEM_TEXT_MARGIN,
								marginRight: LIST_ITEM_SIDE_PADDING,
								backgroundColor: this.getSeparatorColor(),
							},
						},
					),
				),
				View(
					{
						style: {
							height: LIST_ITEM_BOTTOM_MARGIN,
							backgroundColor: Color.bgContentPrimary.toHex(),
						},
					},
				),
			);
		}

		/**
		 * The description is shown verbatim: square brackets are ordinary text there, not BB code.
		 * A long one is cropped to two lines; only the "more" toggle expands it, a tap elsewhere opens the app.
		 */
		renderDescription(item)
		{
			const description = String(item.description ?? '');
			if (!description)
			{
				return null;
			}

			const isExpandable = isDescriptionExpandable(description);
			const isExpanded = isExpandable && this.state.isDescriptionExpanded;

			return View(
				{
					testId: this.getTestId('description-container'),
					style: { marginTop: Indent.XS.toNumber() },
					onClick: this.getOnClick(item),
					onLongClick: this.getOnLongClick(item),
				},
				Text5({
					testId: this.getTestId('description'),
					text: description,
					color: Color.base3,
					// a description without the toggle is never cropped: nothing could reveal the rest
					numberOfLines: isExpandable && !isExpanded ? DESCRIPTION_COLLAPSED_LINES : 0,
					ellipsize: 'end',
				}),
				isExpandable && View(
					{
						style: { alignSelf: 'flex-start' },
						onClick: this.toggleDescription,
					},
					Text5({
						testId: this.getTestId('description-toggle'),
						text: Loc.getMessage(isExpanded
							? 'MOBILE_VIBECODE_CATALOG_DESCRIPTION_LESS'
							: 'MOBILE_VIBECODE_CATALOG_DESCRIPTION_MORE'),
						color: Color.accentMainPrimary,
					}),
				),
			);
		}

		toggleDescription = () => {
			this.setState({ isDescriptionExpanded: !this.state.isDescriptionExpanded });
		};

		renderVertical(item)
		{
			return View(
				{
					testId: this.getTestId(),
					onLayout: this.props.onLayout,
					style: {
						width: this.props.width,
						minHeight: this.props.height,
						marginRight: Indent.L.toNumber(),
						padding: Indent.S.toNumber(),
						paddingBottom: Indent.XS.toNumber(),
						borderWidth: Component.separatorStroke.toNumber(),
						borderColor: this.getSeparatorColor(),
						borderRadius: Corner.M.toNumber(),
						backgroundColor: this.getInteractiveBackgroundColor(item),
						justifyContent: 'space-between',
					},
				},
				View(
					{},
					View(
						{ style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' } },
						View(
							{ onClick: this.getOnClick(item), onLongClick: this.getOnLongClick(item), style: { flexDirection: 'row', alignItems: 'center' } },
							this.renderItemIcon(item),
							this.renderNewBadge(item),
						),
						this.renderBookmark(item),
					),
					View(
						{
							testId: this.getTestId('open'),
							onClick: this.getOnClick(item),
							onLongClick: this.getOnLongClick(item),
						},
						View({ style: { marginTop: Indent.XS.toNumber() } }, this.renderTitleRow(item)),
						this.renderOwnerRow(item),
					),
				),
				this.renderVerticalActions(item),
			);
		}

		renderVerticalActions(item)
		{
			return View(
				{ style: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } },
				View(
					{ style: { flexDirection: 'row', alignItems: 'center' } },
					this.renderUsageCount(item),
					this.renderReaction(item, true),
					this.isPinned(item) && IconView({
						testId: this.getTestId('pin-icon'),
						icon: Icon.SOLID_PIN,
						size: 24,
						color: Color.accentMainPrimary,
					}),
				),
				View(
					{
						testId: this.getTestId('menu'),
						ref: (ref) => {
							this.moreButtonRef = ref;
						},
						onClick: this.getMoreOnClick(item),
						style: {
							width: 44,
							height: 44,
							alignItems: 'flex-end',
							justifyContent: 'center',
						},
					},
					IconView({
						testId: this.getTestId('menu-icon'),
						icon: Icon.MORE,
						size: 24,
						color: Color.base4,
					}),
				),
			);
		}

		renderBookmark(item)
		{
			const selected = this.isFavorite(item);
			const disabled = this.props.params?.favoriteReadOnly === true || item.favoritePending === true;
			const label = Loc.getMessage(selected
				? 'MOBILE_VIBECODE_CATALOG_MENU_UNFAVORITE'
				: 'MOBILE_VIBECODE_CATALOG_MENU_FAVORITE');

			return View(
				{
					testId: this.getTestId('bookmark'),
					accessibilityLabel: label,
					accessibilityRole: 'button',
					onClick: disabled ? null : () => this.props.params?.favoriteClickHandler?.(item.id, item),
					style: {
						minWidth: 44,
						minHeight: 44,
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				IconView({
					testId: this.getTestId('bookmark-icon'),
					icon: selected ? Icon.SOLID_BOOKMARK : Icon.BOOKMARK,
					size: 24,
					color: selected ? Color.accentMainPrimary : Color.base4,
				}),
			);
		}

		renderUsageCount(item)
		{
			const usageCount = item.usageCount ?? 0;

			return View(
				{
					testId: this.getTestId('usage'),
					accessibilityLabel: Loc.getMessagePlural('MOBILE_VIBECODE_CATALOG_USAGE', usageCount, {
						'#COUNT#': usageCount,
					}),
					style: { height: 44, flexDirection: 'row', alignItems: 'center' },
				},
				IconView({ testId: this.getTestId('usage-icon'), icon: Icon.SOLID_PERSON, size: 24, color: Color.accentMainPrimary }),
				Text6({
					testId: this.getTestId('usage-count'),
					text: String(usageCount),
					color: Color.accentMainPrimary,
					style: { marginLeft: Indent.XS2.toNumber() },
				}),
			);
		}

		getReactionLabel(selected)
		{
			return Loc.getMessage(selected
				? 'MOBILE_VIBECODE_CATALOG_REACTION_REMOVE'
				: 'MOBILE_VIBECODE_CATALOG_REACTION_ADD');
		}

		renderReaction(item, compact = false)
		{
			const selected = item.isReacted === true;
			const disabled = item.isMine === true || item.reactionPending === true
				|| this.props.params?.reactionReadOnly === true;

			return View(
				{
					testId: this.getTestId(selected ? 'reaction-selected' : 'reaction'),
					accessibilityLabel: this.getReactionLabel(selected),
					accessibilityRole: 'button',
					onClick: disabled ? null : () => this.props.params?.reactionClickHandler?.(item.id, item),
					style: {
						minWidth: 44,
						minHeight: 44,
						flexDirection: 'row',
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				IconView({
					testId: this.getTestId('reaction-icon'),
					icon: selected ? Icon.SOLID_HEART : Icon.HEART,
					size: 24,
					color: compact ? Color.accentMainAlert : (selected ? Color.accentMainAlert : Color.base4),
				}),
				(compact || item.reactionCount > 0) && Text6({
					testId: this.getTestId('reaction-count'),
					text: String(item.reactionCount ?? 0),
					color: compact ? Color.accentMainAlert : Color.base3,
					style: { marginLeft: Indent.XS.toNumber() },
				}),
			);
		}

		renderTitleRow(item)
		{
			const counter = normalizeCounter(item?.counter);
			const showHiddenBadge = this.props.params?.showHiddenBadge === true && this.isHidden(item);

			return View(
				{
					style: {
						flexDirection: this.props.vertical ? 'column' : 'row',
						alignItems: this.props.vertical ? 'flex-start' : 'center',
					},
				},
				Text4({
					testId: this.getTestId('title'),
					text: item.title,
					accent: true,
					numberOfLines: this.props.vertical ? 2 : 1,
					ellipsize: 'end',
					style: {
						flex: this.props.vertical ? 0 : 1,
					},
				}),
				showHiddenBadge
					? View(
						{
							testId: this.getTestId('badge-hidden'),
							style: {
								marginLeft: this.props.vertical ? 0 : Indent.S.toNumber(),
								marginTop: this.props.vertical ? Indent.XS.toNumber() : 0,
								paddingVertical: Indent.XS2.toNumber(),
								paddingHorizontal: Indent.S.toNumber(),
								borderRadius: Corner.XS.toNumber(),
								backgroundColor: Color.base7.toHex(),
								alignItems: 'center',
								justifyContent: 'center',
							},
						},
						Text7({
							text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_ITEM_HIDDEN_BADGE'),
							color: Color.base3,
						}),
					)
					: null,
				!this.props.vertical && this.renderNewBadge(item),
				counter === null
					? null
					: View(
						{
							style: {
								marginLeft: this.props.vertical ? 0 : Indent.S.toNumber(),
								marginTop: this.props.vertical ? Indent.XS.toNumber() : 0,
							},
						},
						BadgeCounter({
							testId: this.getTestId('counter'),
							value: counter,
							design: BadgeCounterDesign.ALERT,
							size: BadgeCounterSize.XS,
						}),
					),
			);
		}

		renderNewBadge(item)
		{
			if (item?.isNew !== true || (this.props.vertical && this.props.params?.analyticsSelection === 'new'))
			{
				return null;
			}

			return View(
				{
					testId: this.getTestId('badge-new'),
					style: {
						marginLeft: this.props.vertical ? Indent.XS.toNumber() : Indent.S.toNumber(),
						paddingVertical: Indent.XS2.toNumber(),
						paddingHorizontal: this.props.vertical ? Indent.XS.toNumber() : Indent.S.toNumber(),
						borderRadius: Corner.XS.toNumber(),
						backgroundColor: Color.accentMainAlert.toHex(),
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				Capital({
					text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_ITEM_BADGE_NEW').toUpperCase(),
					accent: true,
					color: Color.baseWhiteFixed,
				}),
			);
		}

		renderOwnerRow(item)
		{
			const owner = item?.owner ?? {};
			const ownerId = normalizePositiveInteger(owner?.id);
			const ownerTitle = String(owner?.title ?? '').trim();
			if (this.props.vertical)
			{
				return Text6({
					testId: this.getTestId('owner-title'),
					text: ownerTitle,
					color: Color.base4,
					numberOfLines: 1,
					ellipsize: 'end',
					style: { marginTop: Indent.XS2.toNumber() },
				});
			}

			return View(
				{
					testId: this.getTestId('owner-row'),
					style: {
						flexShrink: 1,
						flexDirection: 'row',
						alignItems: 'center',
					},
				},
				Avatar({
					testId: this.getTestId('owner-avatar'),
					id: ownerId,
					name: ownerTitle,
					size: OWNER_AVATAR_SIZE,
					shape: AvatarShape.CIRCLE,
					withRedux: ownerId !== null,
				}),
				Text6({
					testId: this.getTestId('owner-title'),
					text: ownerTitle,
					color: Color.base4,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						flexShrink: 1,
						marginLeft: Indent.XS.toNumber(),
					},
				}),
			);
		}

		renderActions(item)
		{
			const isPinned = this.isPinned(item);

			return View(
				{
					testId: this.getTestId('actions'),
					style: {
						width: 44,
						marginLeft: Indent.S.toNumber(),
						flexDirection: 'column',
						alignSelf: 'stretch',
						alignItems: 'center',
						justifyContent: 'space-between',
					},
				},
				this.renderBookmark(item),
				isPinned && IconView({
					testId: this.getTestId('pin-icon'),
					icon: Icon.SOLID_PIN,
					size: LIST_ITEM_PIN_ICON_SIZE,
					color: Color.accentMainPrimary,
				}),
				View(
					{
						testId: this.getTestId('menu'),
						ref: (ref) => {
							this.moreButtonRef = ref;
						},
						onClick: this.getMoreOnClick(item),
						style: {
							width: 44,
							height: 44,
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					IconView({
						testId: this.getTestId('menu-icon'),
						icon: Icon.MORE,
						size: 24,
						color: Color.base4,
					}),
				),
			);
		}

		renderItemIcon(item)
		{
			const imageSize = this.props.vertical ? SHELF_ITEM_IMAGE_SIZE : LIST_ITEM_IMAGE_SIZE;
			const imageUrl = normalizeImageUrl(item.iconUrl ?? item.imageUrl);
			if (imageUrl)
			{
				return SafeImage({
					testId: this.getTestId('image'),
					uri: imageUrl,
					style: {
						width: imageSize,
						height: imageSize,
						borderRadius: LIST_ITEM_IMAGE_RADIUS,
					},
					resizeMode: 'cover',
				});
			}

			return View(
				{
					testId: this.getTestId('image-placeholder'),
					style: {
						width: imageSize,
						height: imageSize,
						borderRadius: LIST_ITEM_IMAGE_RADIUS,
						backgroundColor: item.color
							? prepareHexColor(item.color)
							: Color.accentSoftBlue2.toHex(),
						justifyContent: 'center',
						alignItems: 'center',
					},
				},
				IconView({
					testId: this.getTestId('image-placeholder-icon'),
					icon: Icon.APPS,
					size: this.props.vertical ? SHELF_ITEM_PLACEHOLDER_ICON_SIZE : LIST_ITEM_PLACEHOLDER_ICON_SIZE,
					color: Color.baseWhiteFixed,
				}),
			);
		}
	}

	module.exports = {
		VibeCodeCatalogItem: (props) => new VibeCodeCatalogItem(props),
	};
});
