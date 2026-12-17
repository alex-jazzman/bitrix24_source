/**
 * @module user-profile/common-tab/src/block/office/view
 */
jn.define('user-profile/common-tab/src/block/office/view', (require, exports, module) => {
	const { SafeImage } = require('layout/ui/safe-image');
	const { Loc } = require('loc');
	const { Color, Component, Indent } = require('tokens');
	const { Type } = require('type');
	const { Text4, Text5 } = require('ui-system/typography');
	const { IconView, Icon } = require('ui-system/blocks/icon');
	const { ChipButton, ChipButtonDesign, ChipButtonMode } = require('ui-system/blocks/chips/chip-button');
	const { withCurrentDomain } = require('utils/url');

	const SNAPSHOT_HEIGHT = 132;
	const PLATE_CORNER = 8;

	const TestId = {
		SNAPSHOT: 'office-card-snapshot',
		PLATE: 'office-card-plate',
		PLATE_TITLE: 'office-card-plate-title',
		PRESENCE: 'office-card-presence',
		ADDRESS: 'office-card-address',
		WORKING_HOURS: 'office-card-working-hours',
		REASSIGN_BUTTON: 'office-card-reassign-button',
		UNASSIGN_BUTTON: 'office-card-unassign-button',
		ASSIGN_BUTTON: 'office-card-edit-assign-button',
		EDIT_CHIP: 'office-card-edit-chip',
		EDIT_TITLE: 'office-card-edit-title',
	};

	const AssignMessageId = {
		OWN: 'M_PROFILE_OFFICE_ASSIGN_BUTTON_OWN',
		EMPLOYEE: 'M_PROFILE_OFFICE_ASSIGN_BUTTON_EMPLOYEE',
	};

	const PresenceStatus = {
		PRESENT: 'present',
		ABSENT: 'absent',
		UNKNOWN: 'unknown',
	};

	const PRESENCE_MESSAGE_ID = new Map([
		[PresenceStatus.PRESENT, 'M_PROFILE_OFFICE_PRESENCE_PRESENT'],
		[PresenceStatus.ABSENT, 'M_PROFILE_OFFICE_PRESENCE_ABSENT'],
		[PresenceStatus.UNKNOWN, 'M_PROFILE_OFFICE_PRESENCE_UNKNOWN'],
	]);

	/**
	 * @param {string} [presence]
	 * @returns {string|null}
	 */
	const getPresenceMessageId = (presence) => {
		if (!presence)
		{
			return null;
		}

		return PRESENCE_MESSAGE_ID.get(presence) ?? PRESENCE_MESSAGE_ID.get(PresenceStatus.UNKNOWN);
	};

	/**
	 * @param {string} [presence]
	 * @returns {string}
	 */
	const getPresenceText = (presence) => {
		const messageId = getPresenceMessageId(presence);

		if (messageId === null)
		{
			return '';
		}

		const text = Loc.getMessage(messageId);

		return Type.isStringFilled(text) ? text : '';
	};

	/**
	 * @param {{ from?: string, to?: string }|null} [workingHours]
	 * @returns {string}
	 */
	const getWorkingHoursText = (workingHours) => {
		if (!Type.isStringFilled(workingHours?.from) || !Type.isStringFilled(workingHours?.to))
		{
			return '';
		}

		const text = Loc.getMessage('M_PROFILE_OFFICE_WORKING_HOURS', {
			'#FROM#': workingHours.from,
			'#TO#': workingHours.to,
		});

		return Type.isStringFilled(text) ? text : '';
	};

	/**
	 * @typedef {Object} OfficeSlice
	 * @property {string} [status]
	 * @property {number} [officeId]
	 * @property {string} [title]
	 * @property {string} [snapshotUrl]
	 * @property {string} [address]
	 * @property {string} [presence]
	 * @property {{ from: string, to: string }|null} [workingHours]
	 *
	 * @typedef {Object} OfficeProps
	 * @property {OfficeSlice|null} [office]
	 * @property {boolean} [isEditMode]
	 * @property {boolean} [isOwnProfile]
	 * @property {function(): Promise<void>} [onAssign]
	 * @property {function(): Promise<void>} [onUnassign]
	 *
	 * @extends {LayoutComponent}
	 */
	class Office extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.state = {
				isAssigning: false,
				isUnassigning: false,
			};

			this.handleReassign = this.handleReassign.bind(this);
			this.handleUnassign = this.handleUnassign.bind(this);
		}

		async handleReassign()
		{
			await this.#runAction('isAssigning', this.props.onAssign);
		}

		async handleUnassign()
		{
			await this.#runAction('isUnassigning', this.props.onUnassign);
		}

		async #runAction(flag, action)
		{
			if (this.state.isAssigning || this.state.isUnassigning || typeof action !== 'function')
			{
				return;
			}

			this.setState({ [flag]: true });

			try
			{
				await action();
			}
			finally
			{
				this.setState({ [flag]: false });
			}
		}

		/**
		 * @returns {OfficeSlice}
		 */
		get office()
		{
			return this.props.office ?? {};
		}

		/**
		 * @returns {LayoutComponent}
		 */
		render()
		{
			if (this.props.isEditMode)
			{
				return this.#renderEditMode();
			}

			const presenceText = getPresenceText(this.office.presence);

			return View(
				{
					style: {
						flexDirection: 'column',
						paddingBottom: Component.cardPaddingB.toNumber(),
					},
				},
				this.#renderSnapshotArea(),
				this.#renderDetail(TestId.ADDRESS, this.office.address, Color.base2),
				this.#renderDetail(TestId.WORKING_HOURS, getWorkingHoursText(this.office.workingHours), Color.base3),
				this.#renderPresence(presenceText),
				this.#renderActions(),
			);
		}

		#renderEditMode()
		{
			return View(
				{
					style: {
						flexDirection: 'row',
						flexWrap: 'wrap',
						alignItems: 'center',
					},
				},
				this.#renderOfficeChip(),
				this.#renderEditAssignButton(),
			);
		}

		#renderOfficeChip()
		{
			if (!Type.isStringFilled(this.office.title))
			{
				return null;
			}

			const canUnassign = typeof this.props.onUnassign === 'function';

			return View(
				{
					testId: TestId.EDIT_CHIP,
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						maxWidth: '100%',
						padding: Indent.S.toNumber(),
						marginRight: Indent.XL.toNumber(),
						marginBottom: Indent.XL.toNumber(),
						borderRadius: Component.elementAccentCorner.toNumber(),
						backgroundColor: Color.accentSoftBlue3.toHex(),
					},
				},
				IconView({
					icon: Icon.COMPANY,
					color: Color.accentMainPrimaryalt,
					size: 20,
				}),
				Text4({
					testId: TestId.EDIT_TITLE,
					text: this.office.title,
					color: Color.accentMainPrimaryalt,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						flexShrink: 1,
						marginLeft: Indent.XS.toNumber(),
					},
				}),
				canUnassign && IconView({
					testId: TestId.UNASSIGN_BUTTON,
					icon: Icon.CROSS,
					color: Color.base3,
					size: 20,
					onClick: this.handleUnassign,
					style: {
						marginLeft: Indent.XS.toNumber(),
					},
				}),
			);
		}

		#renderEditAssignButton()
		{
			if (typeof this.props.onAssign !== 'function')
			{
				return null;
			}

			const hasOffice = Type.isStringFilled(this.office.title);

			return ChipButton({
				testId: hasOffice ? TestId.REASSIGN_BUTTON : TestId.ASSIGN_BUTTON,
				text: hasOffice
					? Loc.getMessage('M_PROFILE_OFFICE_REASSIGN_BUTTON')
					: Loc.getMessage(this.props.isOwnProfile ? AssignMessageId.OWN : AssignMessageId.EMPLOYEE),
				icon: hasOffice ? Icon.CHANGE_PLACES : Icon.PLUS,
				mode: ChipButtonMode.OUTLINE,
				design: ChipButtonDesign.GREY,
				loading: this.state.isAssigning,
				onClick: this.handleReassign,
				style: {
					marginBottom: Indent.XL.toNumber(),
				},
			});
		}

		#renderActions()
		{
			const canReassign = typeof this.props.onAssign === 'function';
			const canUnassign = typeof this.props.onUnassign === 'function';

			if (!canReassign && !canUnassign)
			{
				return null;
			}

			return View(
				{
					style: {
						flexDirection: 'row',
						flexWrap: 'wrap',
						paddingHorizontal: Component.cardPaddingLr.toNumber(),
						marginTop: Indent.XL.toNumber(),
					},
				},
				canReassign && ChipButton({
					testId: TestId.REASSIGN_BUTTON,
					text: Loc.getMessage('M_PROFILE_OFFICE_REASSIGN_BUTTON'),
					icon: Icon.CHANGE_PLACES,
					mode: ChipButtonMode.OUTLINE,
					design: ChipButtonDesign.GREY,
					loading: this.state.isAssigning,
					onClick: this.handleReassign,
					style: {
						marginRight: Indent.L.toNumber(),
					},
				}),
				canUnassign && ChipButton({
					testId: TestId.UNASSIGN_BUTTON,
					text: Loc.getMessage('M_PROFILE_OFFICE_UNASSIGN_BUTTON'),
					icon: Icon.CROSS,
					mode: ChipButtonMode.OUTLINE,
					design: ChipButtonDesign.GREY,
					loading: this.state.isUnassigning,
					onClick: this.handleUnassign,
				}),
			);
		}

		#renderSnapshotArea()
		{
			return View(
				{
					style: {
						height: SNAPSHOT_HEIGHT,
						justifyContent: 'flex-end',
						alignItems: 'flex-start',
						overflow: 'hidden',
						backgroundColor: Color.bgContentSecondary.toHex(),
					},
				},
				this.#renderSnapshot(),
				this.#renderPlate(),
			);
		}

		#renderSnapshot()
		{
			const { snapshotUrl } = this.office;

			if (!snapshotUrl)
			{
				return null;
			}

			return SafeImage({
				testId: TestId.SNAPSHOT,
				uri: withCurrentDomain(snapshotUrl),
				resizeMode: 'cover',
				withShimmer: true,
				clickable: false,
				wrapperStyle: {
					position: 'absolute',
					top: 0,
					left: 0,
					right: 0,
					bottom: 0,
				},
				style: {
					width: '100%',
					height: '100%',
				},
			});
		}

		#renderPlate()
		{
			return View(
				{
					testId: TestId.PLATE,
					style: {
						maxWidth: '100%',
						marginHorizontal: Component.cardPaddingLr.toNumber(),
						marginBottom: Component.cardPaddingB.toNumber(),
						paddingHorizontal: Indent.L.toNumber(),
						paddingVertical: Indent.XS.toNumber(),
						borderRadius: PLATE_CORNER,
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				Text4({
					testId: TestId.PLATE_TITLE,
					accent: true,
					text: this.office.title,
					color: Color.base1,
					numberOfLines: 2,
					ellipsize: 'end',
				}),
			);
		}

		#renderDetail(testId, text, color)
		{
			if (!Type.isStringFilled(text))
			{
				return null;
			}

			return Text5({
				testId,
				text,
				color,
				style: {
					marginHorizontal: Component.cardPaddingLr.toNumber(),
					marginTop: Indent.L.toNumber(),
				},
			});
		}

		#renderPresence(presenceText)
		{
			if (presenceText === '')
			{
				return null;
			}

			return Text5({
				testId: TestId.PRESENCE,
				text: presenceText,
				color: this.office.presence === PresenceStatus.PRESENT ? Color.accentMainSuccess : Color.base3,
				style: {
					marginHorizontal: Component.cardPaddingLr.toNumber(),
					marginTop: Indent.L.toNumber(),
				},
			});
		}
	}

	module.exports = {
		/**
		 * @param {OfficeProps} props
		 * @returns {Office}
		 */
		Office: (props) => new Office(props),
		getPresenceMessageId,
		getPresenceText,
		getWorkingHoursText,
	};
});
