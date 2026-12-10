/**
 * @module disk/pull/src/command-allowed
 */
jn.define('disk/pull/src/command-allowed', (require, exports, module) => {
	/**
	 * Lets through only the pull commands a grid has opted in to: this list is the single place
	 * where a grid decides which server events reach the rest of the chain.
	 *
	 * @param {string[]} [allowedCommands]
	 * @return {function(Object): Promise<Object>}
	 */
	const createCommandAllowedMiddleware = (allowedCommands = []) => (data) => {
		return allowedCommands.includes(data?.command)
			? Promise.resolve(data)
			: Promise.reject(new Error(`Ignore pull command ${data?.command}`));
	};

	module.exports = { createCommandAllowedMiddleware };
});
