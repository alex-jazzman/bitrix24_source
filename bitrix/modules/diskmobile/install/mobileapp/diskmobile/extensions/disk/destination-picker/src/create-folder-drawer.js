/**
 * @module disk/destination-picker/src/create-folder-drawer
 */
jn.define('disk/destination-picker/src/create-folder-drawer', (require, exports, module) => {
	const { confirmClosing } = require('alert');
	const { BottomSheet } = require('bottom-sheet');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { Color, Indent } = require('tokens');
	const { Type } = require('type');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { InputDesign, InputMode, InputSize, StringInput } = require('ui-system/form/inputs/string');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { createTestIdGenerator } = require('utils/test');

	const { createDestinationFolder } = require('disk/destination-picker/src/api');
	const { DestinationSheetFit } = require('disk/destination-picker/src/sheet-fit');

	/**
	 * What the server refused the typed name for. The three rules it knows are broken in three different ways
	 * and ask three different things of the person, so each one carries a wording of its own. The code of the
	 * answer picks it and never the text the server sent along with it.
	 */
	const NAME_REJECTIONS = new Map([
		['name_empty', 'M_DISK_DESTINATION_PICKER_CREATE_FOLDER_ERROR_EMPTY'],
		['invalid_characters', 'M_DISK_DESTINATION_PICKER_CREATE_FOLDER_ERROR_CHARACTERS'],
		['name_taken', 'M_DISK_DESTINATION_PICKER_CREATE_FOLDER_ERROR_TAKEN'],
	]);

	// Everything else the creation may answer with: the name is not what went wrong, and the only honest offer
	// left is to ask again
	const CREATION_FAILED = 'M_DISK_DESTINATION_PICKER_CREATE_FOLDER_ERROR_FAILED';

	/**
	 * The drawer where a folder for the destination is created.
	 *
	 * It stands over the drawer of the place, knows nothing of how that one is built and answers it once - with
	 * the folder the server made. The folder arrives carrying the verdict for the object, and that is what lets
	 * the place drawer step inside it without asking anything more.
	 *
	 * Nothing about the typed name is judged here. Which names are legal is the rule of the server, and it names
	 * the broken one by the code of its refusal; the field then says what to do about it and the drawer stays
	 * open, because a name is corrected where it was typed.
	 *
	 * @extends {PureComponent<DestinationCreateFolderDrawerProps, DestinationCreateFolderDrawerState>}
	 */
	class DestinationCreateFolderDrawer extends PureComponent
	{
		/**
		 * @param {DestinationCreateFolderDrawerProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				name: '',
				pending: false,
				errorId: null,
				nameRejected: false,
			};

			this.layoutWidget = null;
			this.nameField = null;
			this.sheetFit = new DestinationSheetFit();
			this.closingConfirmShown = false;

			// The attempt the answer is waited for, and whether there is still anybody to answer: a request is
			// never called off, so an answer may arrive for a name that was asked about before or for a drawer
			// the widget has already taken away.
			this.creationToken = 0;
			this.viewIsGone = false;

			this.getTestId = createTestIdGenerator({ prefix: 'disk-move-copy', context: this });
		}

		/**
		 * @public
		 * @param {DestinationCreateFolderDrawerProps} props
		 * @param {LayoutWidget} [parentWidget] the drawer of the place this one rises over
		 */
		static open(props, parentWidget = PageManager)
		{
			new this(props).show(parentWidget);
		}

		/**
		 * @public
		 * @param {LayoutWidget} parentWidget
		 */
		show(parentWidget)
		{
			new BottomSheet({ component: this })
				.setParentWidget(parentWidget)
				.setBackgroundColor(Color.bgSecondary)
				.setNavigationBarColor(Color.bgSecondary)
				.setTitleParams({
					text: Loc.getMessage('M_DISK_DESTINATION_PICKER_CREATE_FOLDER_TITLE'),
					type: 'dialog',
				})
				.disableShowOnTop()
				.disableOnlyMediumPosition()
				.enableBounce()
				.enableSwipe()
				.disableHorizontalSwipe()
				.enableResizeContent()
				.enableAdoptHeightByKeyboard()
				.open()
				.then((layoutWidget) => this.#bindWidget(layoutWidget ?? null))
				.catch((error) => console.error('DestinationPicker: failed to open the drawer of the creation', error))
			;
		}

		componentDidMount()
		{
			super.componentDidMount();

			// the name is the only thing the drawer is opened for, so it is typed without a tap on the field
			this.nameField?.focus();
		}

		componentWillUnmount()
		{
			super.componentWillUnmount();

			this.#handleViewRemoved();
		}

		/**
		 * @param {?LayoutWidget} layoutWidget
		 */
		#bindWidget(layoutWidget)
		{
			this.layoutWidget = layoutWidget;
			// the sheet is as tall as the field with its error and the button; everything below belongs to
			// the keyboard, which comes up together with the drawer
			this.sheetFit.bindWidget(layoutWidget);

			// the guard belongs to the widget, so the widget asks about closing and says when the view is gone
			this.layoutWidget?.on('preventDismiss', this.#handleCloseRequest);
			this.layoutWidget?.on('onViewRemoved', this.#handleViewRemoved);
			this.#updateClosingGuard();
		}

		#bindNameField = (ref) => {
			this.nameField = ref;
		};

		#handleChangeName = (name) => {
			// a name being corrected is no longer the name that was refused
			this.setState({ name, errorId: null, nameRejected: false }, this.#updateClosingGuard);
		};

		/**
		 * @return {boolean}
		 */
		#hasName()
		{
			return Type.isStringFilled(this.state.name);
		}

		/**
		 * Whether the creation may be asked for at all: an empty name has nothing to create, and a name the
		 * server has just refused would be refused again unchanged. Every other refusal leaves the name
		 * alone, so the same attempt is worth making again - and the wording under the field offers exactly
		 * that.
		 *
		 * @return {boolean}
		 */
		#isSubmitDisabled()
		{
			return !this.#hasName() || this.state.nameRejected;
		}

		// A name that was typed is work to be lost, and a creation already on its way decides where the pick
		// goes next: neither may be swiped away
		#updateClosingGuard = () => {
			this.layoutWidget?.preventBottomSheetDismiss(this.#hasName() || this.state.pending);
		};

		#allowClosing = () => {
			this.closingConfirmShown = false;
			this.layoutWidget?.preventBottomSheetDismiss(false);
		};

		#handleViewRemoved = () => {
			this.viewIsGone = true;
			this.#allowClosing();
		};

		#close()
		{
			this.#allowClosing();
			this.layoutWidget?.close();
		}

		#handleCloseRequest = () => {
			if (this.state.pending)
			{
				// the folder is already being created: what it answers is what the place drawer steps into, and
				// a drawer that left in the meantime would take the person into a folder nobody asked about
				return;
			}

			if (!this.#hasName())
			{
				this.#close();

				return;
			}

			this.#confirmClosing();
		};

		/**
		 * A name that was typed and not created yet is work that would be lost, so leaving is asked about. The
		 * question is the standard one of the application: create the folder, leave the name behind, or stay.
		 */
		#confirmClosing()
		{
			if (this.closingConfirmShown)
			{
				return;
			}

			this.closingConfirmShown = true;

			confirmClosing({
				hasSaveAndClose: !this.#isSubmitDisabled(),
				onSave: this.#handleSubmit,
				onClose: () => this.#close(),
				onCancel: () => {
					this.closingConfirmShown = false;
					this.#updateClosingGuard();
				},
			});
		}

		#handleSubmit = () => {
			void this.#createFolder();
		};

		/**
		 * Asks the server for the folder. The name goes as it was typed: cutting anything off here would create
		 * a folder under a name the person did not write.
		 *
		 * A folder that was made ends the drawer, and the guard is released before the widget leaves - a widget
		 * closing itself would otherwise be asked whether it may.
		 *
		 * While the request is on its way the drawer holds still: the name is not typed into and the sheet is
		 * not left, so that one answer belongs to one name. An answer that arrives for an attempt that was left
		 * behind, or for a drawer the widget has already taken away, changes nothing anywhere.
		 */
		async #createFolder()
		{
			if (this.state.pending || this.#isSubmitDisabled())
			{
				return;
			}

			const { objectId, operation, parentFolderId, onCreate } = this.props;
			const token = ++this.creationToken;

			this.closingConfirmShown = false;
			this.setState({ pending: true, errorId: null, nameRejected: false }, this.#updateClosingGuard);

			const { outcome, folder, placeOutcome } = await createDestinationFolder({
				objectId,
				parentFolderId,
				operation,
				name: this.state.name,
			});

			if (token !== this.creationToken || this.viewIsGone)
			{
				return;
			}

			if (outcome.status !== 'allowed' || !folder)
			{
				this.setState(
					{
						pending: false,
						errorId: this.#resolveErrorId(outcome),
						nameRejected: outcome.status === 'name_rejected',
					},
					this.#updateClosingGuard,
				);

				return;
			}

			this.#close();

			// the verdict of the new folder travels on untouched: what it means for the place is the reading of
			// the drawer this one answers to
			onCreate(folder, placeOutcome);
		}

		/**
		 * @param {DestinationOutcome} outcome of the creation
		 * @return {string} id of the wording the field shows under itself
		 */
		#resolveErrorId(outcome)
		{
			if (outcome.status === 'name_rejected')
			{
				return NAME_REJECTIONS.get(outcome.reason) ?? CREATION_FAILED;
			}

			return CREATION_FAILED;
		}

		render()
		{
			return Box(
				{
					testId: this.getTestId('create-folder'),
					backgroundColor: Color.bgSecondary,
					resizableByKeyboard: true,
					safeArea: { bottom: true },
					footer: this.#renderFooter(),
				},
				View(
					{
						onLayout: this.sheetFit.handleBodyLayout,
						style: {
							paddingHorizontal: Indent.XL3.toNumber(),
							paddingVertical: Indent.M.toNumber(),
						},
					},
					this.#renderNameField(),
				),
			);
		}

		#renderNameField()
		{
			const { name, errorId, pending } = this.state;

			return StringInput({
				testId: this.getTestId('folder-name-input'),
				forwardRef: this.#bindNameField,
				value: name,
				// the name the server is already answering about is not typed into any more
				disabled: pending,
				placeholder: Loc.getMessage('M_DISK_DESTINATION_PICKER_CREATE_FOLDER_NAME_PLACEHOLDER'),
				size: InputSize.L,
				mode: InputMode.STROKE,
				design: InputDesign.GREY,
				error: Type.isStringFilled(errorId),
				errorText: errorId ? Loc.getMessage(errorId) : '',
				onChange: this.#handleChangeName,
				onSubmit: this.#handleSubmit,
			});
		}

		/**
		 * The one button of the drawer, drawn twice: as the footer of the sheet and as the bar the footer turns
		 * into while the keyboard is up. Both carry the same action - a field in a drawer this low would
		 * otherwise be typed into with the button hidden behind the keyboard.
		 */
		#renderFooter()
		{
			const action = this.#getSubmitAction();

			return this.sheetFit.wrapFooter(BoxFooter(
				{
					testId: this.getTestId('create-folder-footer'),
					keyboardButton: (params) => Button({ ...params, ...action }),
				},
				Button({
					...action,
					size: ButtonSize.L,
					stretched: true,
				}),
			));
		}

		/**
		 * @return {Object} props of the button, without the ones the place it is drawn in decides
		 */
		#getSubmitAction()
		{
			return {
				// the locator of a disabled button carries the state on its own, added by the component
				testId: this.getTestId('create-folder-submit-btn'),
				text: Loc.getMessage('M_DISK_DESTINATION_PICKER_CREATE_FOLDER_SUBMIT'),
				design: ButtonDesign.FILLED,
				disabled: this.#isSubmitDisabled(),
				loading: this.state.pending,
				onClick: this.#handleSubmit,
			};
		}
	}

	module.exports = { DestinationCreateFolderDrawer };
});
