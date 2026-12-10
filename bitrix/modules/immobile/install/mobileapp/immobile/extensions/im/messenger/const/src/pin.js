/**
 * @module im/messenger/const/pin
 */
jn.define('im/messenger/const/pin', (require, exports, module) => {
	const PinCount = {
		max: 20,
		maxPersonal: 20,
	};

	const PinListFilter = Object.freeze({
		all: 'all',
		personal: 'personal',
		common: 'common',
	});

	module.exports = { PinCount, PinListFilter };
});
