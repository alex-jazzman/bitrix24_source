/**
 * @module user-profile/common-tab/src/block/office/block
 */
jn.define('user-profile/common-tab/src/block/office/block', (require, exports, module) => {
	const { Loc } = require('loc');
	const { requireLazy } = require('require-lazy');
	const { getFeatureRestriction, tariffPlanRestrictionsReady } = require('tariff-plan-restriction');
	const { showErrorToast } = require('toast');
	const { Component, Indent } = require('tokens');
	const { BaseBlock } = require('user-profile/common-tab/src/block/base-block');
	const { Office } = require('user-profile/common-tab/src/block/office/view');
	const { OfficeTariffStub } = require('user-profile/common-tab/src/block/office/tariff-stub');
	const { OfficeAssign } = require('user-profile/common-tab/src/block/office/assign-view');
	const {
		readCanAssign,
		readCanUnassign,
		shouldShowAssignWidget,
		canReassign,
		canUnassign,
		canAssignInEditMode,
		toCurrentOffice,
		isAssignedCard,
		isUnassignedCard,
	} = require('user-profile/common-tab/src/block/office/assignment');

	const AVAILABLE_STATUS = 'available';
	const TARIFF_LOCKED_STATUS = 'tariff_locked';
	const OFFICE_DETAIL_EXTENSION = 'stafftrack:layout/check-in-v3/office-detail';
	const PROFILE_OFFICE_ASSIGN_EXTENSION = 'stafftrack:profile-office-assign';
	const ASSIGNED_KIND = 'assigned';
	const UNASSIGNED_KIND = 'unassigned';

	const TitleMessageId = {
		OWN: 'M_PROFILE_OFFICE_TITLE_OWN',
		EMPLOYEE: 'M_PROFILE_OFFICE_TITLE_EMPLOYEE',
	};

	/**
	 * @param {*} office
	 * @returns {{
	 *     status: *,
	 *     officeId: *,
	 *     title: *,
	 *     snapshotUrl: *,
	 *     address: *,
	 *     presence: *,
	 *     workingHours: *,
	 *     featureId: *,
	 *     canAssign: boolean,
	 *     canUnassign: boolean,
	 * }|null}
	 */
	const readOfficeSlice = (office) => {
		if (typeof office !== 'object' || office === null || Array.isArray(office))
		{
			return null;
		}

		const { status, officeId, title, snapshotUrl, address, presence, workingHours, featureId } = office;

		return {
			status,
			officeId,
			title,
			snapshotUrl,
			address,
			presence,
			workingHours,
			featureId,
			canAssign: readCanAssign(office),
			canUnassign: readCanUnassign(office),
		};
	};

	/**
	 * @param {{ title: * }} office
	 * @returns {boolean}
	 */
	const hasTitle = (office) => typeof office.title === 'string' && office.title.trim() !== '';

	/**
	 * @param {{ status: *, officeId: * }|null} office
	 * @returns {boolean}
	 */
	const canOpenDetail = (office) => {
		const officeId = Number(office?.officeId);

		return office?.status === AVAILABLE_STATUS && Number.isInteger(officeId) && officeId > 0;
	};

	/**
	 * @param {{ status: * }|null} office
	 * @returns {boolean}
	 */
	const isTariffLocked = (office) => office?.status === TARIFF_LOCKED_STATUS;

	/**
	 * @param {{ status: *, featureId: * }|null} office
	 * @returns {boolean}
	 */
	const canOpenRestriction = (office) => (
		isTariffLocked(office) && typeof office.featureId === 'string' && office.featureId.trim() !== ''
	);

	/**
	 * @returns {number|null}
	 */
	const getViewerId = () => {
		if (typeof env === 'undefined')
		{
			return null;
		}

		const viewerId = Number(env.userId);

		return Number.isInteger(viewerId) && viewerId > 0 ? viewerId : null;
	};

	/**
	 * @param {*} ownerId
	 * @returns {boolean}
	 */
	const isOwnProfile = (ownerId) => {
		const viewerId = getViewerId();

		return viewerId !== null && Number(ownerId) === viewerId;
	};

	class OfficeBlock extends BaseBlock
	{
		#isOpening = false;

		#isAssigning = false;

		#isUnassigning = false;

		/**
		 * @param {{
		 *     office?: Object|null,
		 *     ownerId?: number|string,
		 *     isEditMode?: boolean,
		 *     parentWidget?: Object,
		 *     onOfficeChange?: function(Object): void,
		 * }} commonTabData
		 * @returns {{
		 *     office: Object|null,
		 *     ownerId: number,
		 *     isOwnProfile: boolean,
		 *     isEditMode: boolean,
		 *     parentWidget: Object|null,
		 *     onOfficeChange: (function(Object): void)|null,
		 *     onClick: (function(): Promise<void>)|undefined,
		 *     onAssign: (function(): Promise<void>)|undefined,
		 *     onUnassign: (function(): Promise<void>)|undefined,
		 * }}
		 */
		prepareProps(commonTabData)
		{
			try
			{
				const { office, ownerId, isEditMode, parentWidget, onOfficeChange } = commonTabData ?? {};
				const slice = readOfficeSlice(office);
				const editMode = isEditMode ?? false;
				const canAssign = shouldShowAssignWidget(slice, editMode)
					|| canReassign(slice, editMode)
					|| canAssignInEditMode(slice, editMode);

				return {
					office: slice,
					ownerId: Number(ownerId),
					isOwnProfile: isOwnProfile(ownerId),
					isEditMode: editMode,
					parentWidget: parentWidget ?? null,
					onOfficeChange: typeof onOfficeChange === 'function' ? onOfficeChange : null,
					onClick: this.getClickHandler(slice, editMode),
					onAssign: canAssign ? () => this.assignOffice() : undefined,
					onUnassign: canUnassign(slice, editMode) ? () => this.unassignOffice() : undefined,
					...this.getWrapperOptions(),
				};
			}
			catch
			{
				return {
					office: null,
					isOwnProfile: false,
					isEditMode: false,
					...this.getWrapperOptions(),
				};
			}
		}

		/**
		 * @param {Object|null} office
		 * @param {boolean} isEditMode
		 * @returns {(function(): Promise<void>)|undefined}
		 */
		getClickHandler(office, isEditMode)
		{
			if (!isEditMode && canOpenDetail(office))
			{
				return () => this.openOfficeDetail();
			}

			if (canOpenRestriction(office))
			{
				return () => this.openTariffRestriction();
			}

			return undefined;
		}

		/**
		 * @returns {Promise<void>}
		 */
		openTariffRestriction()
		{
			const { office, parentWidget } = this.props;

			if (this.#isOpening || !canOpenRestriction(office))
			{
				return Promise.resolve();
			}

			this.#isOpening = true;
			const release = () => {
				this.#isOpening = false;
			};

			return tariffPlanRestrictionsReady()
				.then(() => getFeatureRestriction(office.featureId).showRestriction({
					parentWidget: parentWidget ?? undefined,
					onHidden: release,
				}))
				.then((layout) => {
					if (!layout)
					{
						release();
					}
				})
				.catch(release)
			;
		}

		async openOfficeDetail()
		{
			if (this.#isOpening || !canOpenDetail(this.props.office))
			{
				return;
			}

			this.#isOpening = true;

			try
			{
				const extension = await requireLazy(OFFICE_DETAIL_EXTENSION);

				await extension?.openOfficeDetail?.({
					officeId: Number(this.props.office.officeId),
					parentWidget: this.props.parentWidget ?? undefined,
				});
			}
			catch
			{
				return;
			}
			finally
			{
				this.#isOpening = false;
			}
		}

		async assignOffice()
		{
			if (this.#isAssigning)
			{
				return;
			}

			this.#isAssigning = true;

			try
			{
				const assignOfficeFromProfile = await this.loadAssignAction('assignOfficeFromProfile');
				if (!assignOfficeFromProfile)
				{
					return;
				}

				const { office, ownerId, isOwnProfile: isOwn, parentWidget, onOfficeChange } = this.props;
				const result = await assignOfficeFromProfile({
					employeeId: ownerId,
					currentOffice: toCurrentOffice(office),
					isOwnProfile: isOwn,
					parentWidget: parentWidget ?? undefined,
				});

				if (result?.kind === ASSIGNED_KIND && isAssignedCard(result.card))
				{
					onOfficeChange?.(result.card);
				}
			}
			catch
			{
				return;
			}
			finally
			{
				this.#isAssigning = false;
			}
		}

		async unassignOffice()
		{
			if (this.#isUnassigning)
			{
				return;
			}

			this.#isUnassigning = true;

			try
			{
				const unassignOfficeFromProfile = await this.loadAssignAction('unassignOfficeFromProfile');
				if (!unassignOfficeFromProfile)
				{
					return;
				}

				const { office, ownerId, isOwnProfile: isOwn, parentWidget, onOfficeChange } = this.props;
				const result = await unassignOfficeFromProfile({
					employeeId: ownerId,
					currentOffice: toCurrentOffice(office),
					isOwnProfile: isOwn,
					parentWidget: parentWidget ?? undefined,
				});

				if (result?.kind === UNASSIGNED_KIND && isUnassignedCard(result.card))
				{
					onOfficeChange?.(result.card);
				}
			}
			catch
			{
				return;
			}
			finally
			{
				this.#isUnassigning = false;
			}
		}

		/**
		 * @param {string} actionName
		 * @returns {Promise<Function|null>}
		 */
		async loadAssignAction(actionName)
		{
			let extension = null;
			try
			{
				extension = await requireLazy(PROFILE_OFFICE_ASSIGN_EXTENSION);
			}
			catch
			{
				extension = null;
			}

			const action = extension?.[actionName];
			if (typeof action === 'function')
			{
				return action;
			}

			showErrorToast({}, this.props.parentWidget ?? null);

			return null;
		}

		/**
		 * @returns {string}
		 */
		getTitle()
		{
			const title = Loc.getMessage(this.props.isOwnProfile ? TitleMessageId.OWN : TitleMessageId.EMPLOYEE);

			return this.props.isEditMode ? title?.toUpperCase() : title;
		}

		/**
		 * @returns {boolean}
		 */
		isAvailable()
		{
			const { office, isEditMode } = this.props;

			if (office === null)
			{
				return false;
			}

			if (isTariffLocked(office))
			{
				return true;
			}

			if (isEditMode)
			{
				return canReassign(office, isEditMode)
					|| canUnassign(office, isEditMode)
					|| canAssignInEditMode(office, isEditMode);
			}

			if (office.status === AVAILABLE_STATUS && hasTitle(office))
			{
				return true;
			}

			return shouldShowAssignWidget(office, isEditMode);
		}

		/**
		 * @returns {Function}
		 */
		getContentClass()
		{
			const { office, isEditMode } = this.props;

			if (isTariffLocked(office))
			{
				return OfficeTariffStub;
			}

			return shouldShowAssignWidget(office, isEditMode) ? OfficeAssign : Office;
		}

		/**
		 * @returns {{ testId: string, titleTestId: string, cardProps: Object, titleStyle: Object }}
		 */
		getWrapperOptions()
		{
			return {
				testId: 'office-card',
				titleTestId: 'office-card-title',
				cardProps: {
					excludePaddingSide: {
						all: true,
					},
				},
				titleStyle: {
					marginHorizontal: Component.cardPaddingLr.toNumber(),
					marginTop: Component.cardPaddingT.toNumber(),
					marginBottom: Indent.L.toNumber(),
				},
			};
		}
	}

	module.exports = { OfficeBlock };
});
