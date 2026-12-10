/**
 * @module tasks/layout/checklist-on-complete/src/view
 */
jn.define('tasks/layout/checklist-on-complete/src/view', (require, exports, module) => {
	const { PureComponent } = require('layout/pure-component');
	const { ScrollView } = require('layout/ui/scroll-view');
	const { Loc } = require('loc');
	const { showErrorToast } = require('toast');
	const { Color, Component, Indent } = require('tokens');
	const { Type } = require('type');
	const { createTestIdGenerator } = require('utils/test');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const {
		Button,
		ButtonDesign,
		ButtonSize,
	} = require('ui-system/form/buttons/button');
	const { Box } = require('ui-system/layout/box');
	const {
		Card,
		CardCorner,
		CardDesign,
	} = require('ui-system/layout/card');
	const { BoxFooter } = require('ui-system/layout/dialog-footer');
	const { BBCodeText } = require('ui-system/typography/bbcodetext');
	const { Text5 } = require('ui-system/typography/text');
	const {
		getPublicErrorMessage,
	} = require('tasks/layout/checklist-on-complete/src/error-message');
	const {
		CompletionVariant,
		getVariantButtonState,
	} = require('tasks/layout/checklist-on-complete/src/completion-variant');
	const CHECKLIST_ILLUSTRATION_URI = `${currentDomain}/bitrix/mobileapp/tasksmobile/extensions/tasks/layout/checklist-on-complete/images/illustration.png`;
	const DRAWER_TOP_OFFSET = 70;
	const DRAWER_CONTENT_TOP_INSET = 24;

	/**
	 * @extends {PureComponent<ChecklistOnCompleteViewProps, ChecklistOnCompleteState>}
	 */
	class ChecklistOnCompleteView extends PureComponent
	{
		#contentHeight = 0;
		#footerHeight = 0;
		#isCompletionRequestRunning = false;
		#isOutcomeResolved = false;
		#isViewRemoved = false;
		#lastDrawerHeight = 0;
		#layoutWidget = null;

		/**
		 * @param {ChecklistOnCompleteViewProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				pendingVariant: null,
				failedVariant: null,
			};
			this.getTestId = createTestIdGenerator({
				context: this,
				prefix: 'checklist-on-complete',
			});
		}

		setLayoutWidget(layoutWidget)
		{
			this.#layoutWidget = layoutWidget;
		}

		handleViewHidden = () => {
			// Dismiss is prevented during completion, so a hide at that time means DoD is shown on top.
			if (this.#isCompletionRequestRunning)
			{
				return;
			}

			void this.#returnToTask({ closeBottomSheet: false });
		};

		handleViewRemoved = () => {
			if (this.#isCompletionRequestRunning)
			{
				this.#isViewRemoved = true;

				return;
			}

			void this.#returnToTask({ closeBottomSheet: false });
		};

		render()
		{
			return Box(
				{
					backgroundColor: Color.bgSecondary,
					footer: this.#renderFooter(),
					safeArea: {
						bottom: true,
					},
					testId: this.getTestId(),
				},
				ScrollView(
					{
						showsVerticalScrollIndicator: false,
						style: styles.scroll,
						testId: this.getTestId('scroll'),
					},
					View(
						{
							onLayout: this.#handleContentLayout,
							testId: this.getTestId('content'),
						},
						StatusBlock({
							description: Loc.getMessage('M_TASKS_CHECKLIST_ON_COMPLETE_CHOICE_DESCRIPTION'),
							image: Image({
								resizeMode: 'contain',
								style: styles.illustration,
								testId: this.getTestId('illustration'),
								uri: CHECKLIST_ILLUSTRATION_URI,
							}),
							style: styles.statusBlock,
							testId: this.getTestId('status-block'),
							title: Loc.getMessage('M_TASKS_CHECKLIST_ON_COMPLETE_TITLE'),
						}),
						this.#renderChecklistCard(),
					),
				),
			);
		}

		#handleContentLayout = ({ height }) => {
			this.#contentHeight = Math.ceil(height);
			this.#resizeDrawerToContent();
		};

		#handleFooterLayout = ({ height }) => {
			this.#footerHeight = Math.ceil(height);
			this.#resizeDrawerToContent();
		};

		#resizeDrawerToContent()
		{
			if (!this.#layoutWidget || this.#contentHeight === 0 || this.#footerHeight === 0)
			{
				return;
			}

			const contentHeight = this.#contentHeight + this.#footerHeight + DRAWER_CONTENT_TOP_INSET;
			const screenHeight = Number(device?.screen?.height ?? 0);
			const maxDrawerHeight = screenHeight > 0 ? screenHeight - DRAWER_TOP_OFFSET : contentHeight;
			const drawerHeight = Math.min(contentHeight, maxDrawerHeight);

			if (drawerHeight === this.#lastDrawerHeight)
			{
				return;
			}

			this.#lastDrawerHeight = drawerHeight;
			this.#layoutWidget.setBottomSheetParams?.({
				mediumPositionHeight: drawerHeight,
				onlyMediumPosition: false,
			});
			void this.#layoutWidget.setBottomSheetHeight?.(drawerHeight);
		}

		#renderChecklistCard()
		{
			return Card(
				{
					border: true,
					corner: CardCorner.L,
					design: CardDesign.PRIMARY,
					selected: false,
					style: styles.checklistCard,
					testId: this.getTestId('checklist-card'),
				},
				...this.props.projection.groups.map((group, index) => this.#renderGroup(group, index)),
				...this.#renderMoreIfNeeded(this.props.projection.hiddenGroupsIncompleteCount, 'groups-more'),
			);
		}

		#renderGroup(group, groupIndex)
		{
			return View(
				{
					style: {
						marginTop: groupIndex === 0 ? 0 : Indent.XL4.toNumber(),
					},
					testId: this.getTestId(`group-${groupIndex}`),
				},
				View(
					{
						style: styles.groupHeader,
						testId: this.getTestId(`group-${groupIndex}-header`),
					},
					IconView({
						color: Color.accentMainPrimary,
						icon: Icon.TASK_LIST,
						testId: this.getTestId(`group-${groupIndex}-icon`),
					}),
					BBCodeText({
						accent: true,
						color: Color.base1,
						size: 3,
						style: styles.groupTitle,
						testId: this.getTestId(`group-${groupIndex}-title`),
						value: group.title,
					}),
				),
				Text5({
					color: Color.base4,
					style: styles.progress,
					testId: this.getTestId(`group-${groupIndex}-progress`),
					text: Loc.getMessage(
						'M_TASKS_CHECKLIST_ON_COMPLETE_PROGRESS',
						{
							'#COMPLETED#': group.completedCount,
							'#TOTAL#': group.totalCount,
						},
					),
				}),
				...group.items.map((item, itemIndex) => this.#renderItem(item, groupIndex, itemIndex)),
				...this.#renderMoreIfNeeded(
					group.hiddenRootItemsIncompleteCount,
					`group-${groupIndex}-more`,
				),
			);
		}

		#renderItem(item, groupIndex, itemIndex)
		{
			const testId = `group-${groupIndex}-item-${itemIndex}`;

			return View(
				{
					testId: this.getTestId(`${testId}-container`),
				},
				this.#renderItemRow(item, testId, false),
				...item.children.map((child, childIndex) => {
					const childTestId = `${testId}-child-${childIndex}`;

					return child.kind === 'more'
						? this.#renderMore(child.count, childTestId)
						: this.#renderItemRow(child, childTestId, true)
					;
				}),
				...this.#renderMoreIfNeeded(
					item.hiddenImmediateChildrenIncompleteCount,
					`${testId}-more`,
				),
			);
		}

		#renderItemRow(item, testId, isNested)
		{
			return View(
				{
					style: {
						...styles.item,
						marginLeft: isNested ? Indent.XL4.toNumber() : undefined,
					},
					testId: this.getTestId(testId),
				},
				this.#renderItemMarker(item, testId),
				BBCodeText({
					color: item.isComplete ? Color.base4 : Color.base1,
					size: 3,
					style: styles.itemTitle,
					testId: this.getTestId(`${testId}-title`),
					value: item.title,
				}),
			);
		}

		#renderItemMarker(item, testId)
		{
			const markerTestId = this.getTestId(`${testId}-marker`);

			if (item.isComplete)
			{
				return IconView({
					color: Color.base4,
					icon: Icon.CHECK,
					size: 20,
					style: styles.itemMarker,
					testId: markerTestId,
				});
			}

			return View(
				{
					style: styles.itemMarker,
					testId: markerTestId,
				},
				View({ style: styles.incompleteMarker }),
			);
		}

		#renderMore(count, testId)
		{
			return Text5({
				color: Color.base4,
				style: styles.more,
				testId: this.getTestId(testId),
				text: Loc.getMessage(
					'M_TASKS_CHECKLIST_ON_COMPLETE_MORE',
					{ '#COUNT#': count },
				),
			});
		}

		#renderMoreIfNeeded(count, testId)
		{
			return count > 0 ? [this.#renderMore(count, testId)] : [];
		}

		#renderFooter()
		{
			const markAllState = getVariantButtonState(this.state, CompletionVariant.CHECKLIST);
			const asIsState = getVariantButtonState(this.state, CompletionVariant.AS_IS);

			const renderFooter = BoxFooter(
				{
					testId: this.getTestId('actions'),
				},
				this.#renderCompleteButton({
					buttonState: asIsState,
					design: ButtonDesign.FILLED,
					messageId: 'M_TASKS_CHECKLIST_ON_COMPLETE_AS_IS',
					onClick: this.#handleAsIsComplete,
					testId: 'complete-as-is-button',
				}),
				this.#renderCompleteButton({
					buttonState: markAllState,
					design: ButtonDesign.OUTLINE,
					messageId: 'M_TASKS_CHECKLIST_ON_COMPLETE_MARK_ALL_AND_COMPLETE',
					onClick: this.#handleMarkAllComplete,
					style: styles.followingButton,
					testId: 'complete-button',
				}),
				Button({
					design: ButtonDesign.PLAIN,
					disabled: markAllState.disabled,
					onClick: this.#handleReturn,
					size: ButtonSize.XL,
					stretched: true,
					style: styles.followingButton,
					testId: this.getTestId('return-button'),
					text: Loc.getMessage('M_TASKS_CHECKLIST_ON_COMPLETE_RETURN'),
				}),
			);

			return (boxProps) => renderFooter({
				...boxProps,
				onLayoutFooterHeight: (layout) => {
					boxProps.onLayoutFooterHeight?.(layout);
					this.#handleFooterLayout(layout);
				},
			});
		}

		#renderCompleteButton({ buttonState, design, messageId, onClick, style, testId })
		{
			return Button({
				design,
				disabled: buttonState.disabled,
				loading: buttonState.loading,
				onClick,
				size: ButtonSize.XL,
				stretched: true,
				style,
				testId: this.getTestId(testId),
				text: Loc.getMessage(buttonState.isRetry ? 'M_TASKS_CHECKLIST_ON_COMPLETE_RETRY' : messageId),
			});
		}

		#handleMarkAllComplete = () => {
			void this.#handleComplete(CompletionVariant.CHECKLIST);
		};

		#handleAsIsComplete = () => {
			void this.#handleComplete(CompletionVariant.AS_IS);
		};

		/**
		 * @param {ChecklistOnCompleteVariant} variant
		 */
		async #handleComplete(variant)
		{
			if (this.#isCompletionRequestRunning || this.#isOutcomeResolved)
			{
				return;
			}

			this.#isCompletionRequestRunning = true;
			this.#layoutWidget?.preventBottomSheetDismiss(true);
			this.setState({
				pendingVariant: variant,
				failedVariant: null,
			});

			try
			{
				const response = await this.props.onComplete(variant, this.#layoutWidget);
				if (response === null)
				{
					this.#isCompletionRequestRunning = false;
					if (this.#isViewRemoved)
					{
						void this.#returnToTask({ closeBottomSheet: false });

						return;
					}

					this.#layoutWidget?.preventBottomSheetDismiss(false);
					this.setState({ pendingVariant: null });

					return;
				}

				this.#isOutcomeResolved = true;

				try
				{
					if (!this.#isViewRemoved)
					{
						await this.props.closeBottomSheet();
					}
				}
				catch (closeError)
				{
					console.error(closeError);
				}
				finally
				{
					this.props.resolveOutcome({
						action: 'complete',
						response,
					});
				}
			}
			catch (error)
			{
				console.error(error);
				this.#isCompletionRequestRunning = false;
				showErrorToast(
					{
						message: getPublicErrorMessage(error)
							?? Loc.getMessage('M_TASKS_CHECKLIST_ON_COMPLETE_ERROR'),
						time: 4,
					},
					(this.#isViewRemoved ? null : this.#layoutWidget) ?? this.props.parentWidget,
				);
				if (this.#isViewRemoved)
				{
					void this.#returnToTask({ closeBottomSheet: false });

					return;
				}

				this.#layoutWidget?.preventBottomSheetDismiss(false);
				this.setState({
					pendingVariant: null,
					failedVariant: variant,
				});
			}
		}

		#handleReturn = () => {
			void this.#returnToTask({ closeBottomSheet: true });
		};

		async #returnToTask({ closeBottomSheet })
		{
			if (this.#isOutcomeResolved)
			{
				return;
			}

			this.#isOutcomeResolved = true;

			if (closeBottomSheet)
			{
				try
				{
					await this.props.closeBottomSheet();
				}
				catch (error)
				{
					console.error(error);
				}
			}

			try
			{
				if (Type.isFunction(this.props.onReturn))
				{
					await this.props.onReturn();
				}
			}
			catch (error)
			{
				console.error(error);
			}
			finally
			{
				this.props.resolveOutcome({ action: 'return' });
			}
		}
	}

	const styles = {
		checklistCard: {
			marginHorizontal: Component.paddingLrMore.toNumber(),
			marginTop: Indent.L.toNumber(),
		},
		groupHeader: {
			alignItems: 'center',
			flexDirection: 'row',
		},
		groupTitle: {
			flex: 1,
			marginLeft: Indent.S.toNumber(),
		},
		item: {
			alignItems: 'center',
			flexDirection: 'row',
			paddingVertical: Indent.L.toNumber(),
		},
		itemMarker: {
			alignItems: 'center',
			height: 20,
			justifyContent: 'center',
			width: 20,
		},
		incompleteMarker: {
			backgroundColor: Color.base4.toHex(),
			borderRadius: 4,
			height: 8,
			width: 8,
		},
		itemTitle: {
			flex: 1,
			marginLeft: Indent.M.toNumber(),
		},
		more: {
			marginLeft: Indent.XL4.toNumber(),
			paddingBottom: Indent.L.toNumber(),
		},
		progress: {
			marginTop: Indent.XS.toNumber(),
		},
		illustration: {
			height: 113,
			width: 184,
		},
		followingButton: {
			marginTop: Indent.S.toNumber(),
		},
		scroll: {
			flex: 1,
		},
		statusBlock: {
			flexGrow: 0,
			height: 'auto',
		},
	};

	module.exports = { ChecklistOnCompleteView };
});
