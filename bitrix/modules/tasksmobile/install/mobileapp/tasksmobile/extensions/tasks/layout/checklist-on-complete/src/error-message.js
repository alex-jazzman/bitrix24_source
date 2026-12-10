/**
 * @module tasks/layout/checklist-on-complete/src/error-message
 */
jn.define('tasks/layout/checklist-on-complete/src/error-message', (require, exports, module) => {
	const { Type } = require('type');

	const toArray = (value) => (Type.isArray(value) ? value : []);

	const getPublicErrorMessage = (error) => {
		const errorCandidates = [
			error,
			error?.error,
			...toArray(error?.errors),
			...toArray(error?.payload?.errors),
			...toArray(error?.response?.errors),
		];

		const publicError = errorCandidates.find((candidate) => {
			return candidate?.customData?.public === true && Type.isStringFilled(candidate?.message);
		});

		return publicError?.message ?? null;
	};

	module.exports = { getPublicErrorMessage };
});
