jn.define('vibecode/catalog/delete/src/delete-sheet', (require, exports, module) => {
	const { inAppUrl } = require('in-app-url');
	const { BottomSheet } = require('bottom-sheet');
	const { PureComponent } = require('layout/pure-component');
	const { Loc } = require('loc');
	const { Color, Corner, Indent } = require('tokens');
	const { showErrorToast } = require('toast');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Input } = require('ui-system/form/inputs/input');
	const { Link, LinkDesign, LinkMode } = require('ui-system/blocks/link');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { Text3, Text4 } = require('ui-system/typography/text');
	const { TextInput } = require('ui-system/typography/text-input');
	const { copyToClipboard } = require('utils/copy');
	const { createTestIdGenerator } = require('utils/test');
	const { normalizeAbsoluteUrl, normalizePositiveInteger } = require('vibecode/catalog');
	const { deleteVibeCodeApplication } = require('vibecode/catalog/delete/src/delete-api');
	const { DeleteConfirmationState, normalizeTitle } = require('vibecode/catalog/delete/src/delete-confirmation-state');

	const COPY_BLOCKED_ERROR_CODE = 1;
	const COPY_ICON_SIZE = 24;

	const renderConfirmationField = (fieldProps) => TextInput({
		...fieldProps,
		accessibilityLabel: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_INPUT_ARIA'),
		autoCapitalize: 'none',
		autocorrectionType: 'no',
	});

	class VibeCodeCatalogDeleteSheet extends PureComponent
	{
		static open(props, parentWidget = PageManager)
		{
			const sheet = new VibeCodeCatalogDeleteSheet({ ...props, parentWidget });

			return new BottomSheet({ component: sheet })
				.setParentWidget(parentWidget)
				.setTitle(Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_TITLE'))
				.setBackgroundColor(Color.bgSecondary)
				.setNavigationBarColor(Color.bgSecondary)
				.disableOnlyMediumPosition()
				.enableResizeContent()
				.enableSwipe()
				.disableHorizontalSwipe()
				.open()
				.then((layoutWidget) => {
					sheet.setLayoutWidget(layoutWidget);
				})
			;
		}

		constructor(props)
		{
			super(props);

			this.confirmation = new DeleteConfirmationState(this.getItem().title);
			this.state = {
				value: '',
				submitting: false,
			};
			this.layoutWidget = null;
			this.getTestId = createTestIdGenerator({
				prefix: '',
				context: this,
			});
		}

		setLayoutWidget(layoutWidget)
		{
			this.layoutWidget = layoutWidget;
		}

		getItem()
		{
			return this.props.item ?? {};
		}

		getEditUrl()
		{
			return normalizeAbsoluteUrl(this.getItem().editUrl);
		}

		close()
		{
			this.layoutWidget?.close?.();
		}

		handleValueChange = (value) => {
			this.confirmation.setValue(value);
			this.setState({ value: typeof value === 'string' ? value : '' });
		};

		handleCopy = () => {
			const reference = normalizeTitle(this.getItem().title);

			return copyToClipboard(
				reference,
				Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_COPY_SUCCESS'),
			).catch((error) => {
				if (error?.code === COPY_BLOCKED_ERROR_CODE)
				{
					return;
				}

				showErrorToast({
					message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_COPY_ERROR'),
				}, this.layoutWidget);
			});
		};

		handleDelete = () => {
			const catalogItemId = normalizePositiveInteger(this.getItem().id);
			if (catalogItemId === null || !this.confirmation.beginSubmit())
			{
				return Promise.resolve();
			}

			this.setState({ submitting: true });

			return deleteVibeCodeApplication(catalogItemId).then((outcome) => {
				this.confirmation.finishSubmit();
				this.close();
				this.props.onOutcome?.(outcome);
			});
		};

		handleCancel = () => {
			this.close();
		};

		handleOpenPlatform = () => {
			const editUrl = this.getEditUrl();
			if (editUrl === '')
			{
				return;
			}

			inAppUrl.open(editUrl, { title: this.getItem().title });
		};

		render()
		{
			return Box(
				{
					testId: this.getTestId(),
					withScroll: true,
					withPaddingHorizontal: true,
					safeArea: { bottom: true },
					footer: this.renderFooter(),
				},
				Text4({
					testId: this.getTestId('warning'),
					text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_WARNING'),
					color: Color.base3,
					style: {
						marginTop: Indent.L.toNumber(),
					},
				}),
				View(
					{
						style: {
							marginTop: Indent.XL.toNumber(),
							paddingVertical: Indent.M.toNumber(),
							paddingHorizontal: Indent.L.toNumber(),
							borderRadius: Corner.M.toNumber(),
							backgroundColor: Color.accentSoftRed2.toHex(),
						},
					},
					Text4({
						testId: this.getTestId('hint'),
						text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_CONFIRM_HINT'),
						accent: true,
						color: Color.base1,
					}),
				),
				this.renderApplicationTitle(),
				this.renderInput(),
			);
		}

		renderApplicationTitle()
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						marginTop: Indent.M.toNumber(),
					},
				},
				Text3({
					testId: this.getTestId('title'),
					text: this.getItem().title,
					accent: true,
					color: Color.base1,
					style: {
						flex: 1,
					},
				}),
				View(
					{
						testId: this.getTestId('copy'),
						accessibilityLabel: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_COPY_ARIA'),
						accessibilityRole: 'button',
						onClick: this.handleCopy,
						style: {
							marginLeft: Indent.M.toNumber(),
							padding: Indent.XS.toNumber(),
						},
					},
					IconView({
						icon: Icon.COPY,
						color: Color.base3,
						size: COPY_ICON_SIZE,
					}),
				),
			);
		}

		renderInput()
		{
			const { value, submitting } = this.state;

			return View(
				{
					style: {
						marginTop: Indent.XL.toNumber(),
						marginBottom: Indent.L.toNumber(),
					},
				},
				Input({
					testId: this.getTestId('input'),
					value,
					placeholder: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_INPUT_PLACEHOLDER'),
					readOnly: submitting,
					autoCapitalize: 'none',
					element: renderConfirmationField,
					onChange: this.handleValueChange,
					onSubmit: this.handleDelete,
				}),
			);
		}

		renderFooter()
		{
			const { submitting } = this.state;
			const hasEditUrl = this.getEditUrl() !== '';

			return BoxFooter(
				{
					testId: this.getTestId('footer'),
				},
				Button({
					testId: this.getTestId('delete'),
					text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_CONFIRM'),
					design: ButtonDesign.FILLED,
					backgroundColor: Color.accentMainAlert,
					size: ButtonSize.L,
					stretched: true,
					loading: submitting,
					disabled: !this.confirmation.canSubmit(),
					onClick: this.handleDelete,
				}),
				Button({
					testId: this.getTestId('cancel'),
					text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_CANCEL'),
					design: ButtonDesign.OUTLINE,
					size: ButtonSize.L,
					stretched: true,
					disabled: submitting,
					onClick: this.handleCancel,
					style: {
						marginTop: Indent.M.toNumber(),
					},
				}),
				hasEditUrl && View(
					{
						style: {
							marginTop: Indent.XL.toNumber(),
							alignItems: 'center',
						},
					},
					Link({
						testId: this.getTestId('open-platform'),
						text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_OPEN_PLATFORM'),
						design: LinkDesign.PRIMARY,
						mode: LinkMode.PLAIN,
						rightIcon: Icon.GO_TO,
						onClick: this.handleOpenPlatform,
					}),
				),
			);
		}
	}

	module.exports = {
		VibeCodeCatalogDeleteSheet,
	};
});
