/**
 * @module user-profile/common-tab/src/block/office/assignment
 */
jn.define('user-profile/common-tab/src/block/office/assignment', (require, exports, module) => {
	const AVAILABLE_STATUS = 'available';
	const NO_OFFICE_STATUS = 'no_office';

	/**
	 * @param {*} value
	 * @returns {boolean}
	 */
	const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

	/**
	 * @param {*} office
	 * @returns {boolean}
	 */
	const readCanAssign = (office) => isPlainObject(office) && office.canAssign === true;

	/**
	 * @param {*} office
	 * @returns {boolean}
	 */
	const readCanUnassign = (office) => isPlainObject(office) && office.canUnassign === true;

	/**
	 * @param {*} office
	 * @param {boolean} isEditMode
	 * @returns {boolean}
	 */
	const shouldShowAssignWidget = (office, isEditMode) => {
		return !isEditMode && readCanAssign(office) && office.status === NO_OFFICE_STATUS;
	};

	/**
	 * @param {*} office
	 * @returns {{ id: number, title: string }|null}
	 */
	const toCurrentOffice = (office) => {
		if (!isPlainObject(office) || office.status !== AVAILABLE_STATUS)
		{
			return null;
		}

		const id = Number(office.officeId);
		const title = typeof office.title === 'string' ? office.title.trim() : '';

		if (!Number.isInteger(id) || id <= 0 || title === '')
		{
			return null;
		}

		return { id, title: office.title };
	};

	/**
	 * @param {*} office
	 * @param {boolean} isEditMode
	 * @returns {boolean}
	 */
	const canReassign = (office, isEditMode) => {
		return isEditMode && readCanAssign(office) && toCurrentOffice(office) !== null;
	};

	/**
	 * @param {*} office
	 * @param {boolean} isEditMode
	 * @returns {boolean}
	 */
	const canUnassign = (office, isEditMode) => {
		return isEditMode && readCanUnassign(office) && toCurrentOffice(office) !== null;
	};

	/**
	 * @param {*} office
	 * @param {boolean} isEditMode
	 * @returns {boolean}
	 */
	const canAssignInEditMode = (office, isEditMode) => {
		return isEditMode && readCanAssign(office) && office.status === NO_OFFICE_STATUS;
	};

	/**
	 * @param {*} card
	 * @returns {boolean}
	 */
	const isUnassignedCard = (card) => isPlainObject(card) && card.status === NO_OFFICE_STATUS;

	/**
	 * @param {*} card
	 * @returns {boolean}
	 */
	const isAssignedCard = (card) => isPlainObject(card) && card.status === AVAILABLE_STATUS;

	/**
	 * @param {Object} data
	 * @param {Object} card
	 * @returns {Object}
	 */
	const withOffice = (data, card) => ({ ...data, office: card });

	module.exports = {
		readCanAssign,
		readCanUnassign,
		shouldShowAssignWidget,
		canReassign,
		canUnassign,
		canAssignInEditMode,
		toCurrentOffice,
		isAssignedCard,
		isUnassignedCard,
		withOffice,
	};
});
