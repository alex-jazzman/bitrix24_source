/**
 * @module im/messenger/lib/read-info-tail
 */
jn.define('im/messenger/lib/read-info-tail', (require, exports, module) => {
	const { BaseTailService } = require('im/messenger/lib/read-info-tail/src/base-tail-service');
	const { ViewersTailService } = require('im/messenger/lib/read-info-tail/src/viewers-tail-service');
	const { ReactionsTailService } = require('im/messenger/lib/read-info-tail/src/reactions-tail-service');
	const { MixedTailService } = require('im/messenger/lib/read-info-tail/src/mixed-tail-service');

	module.exports = {
		BaseTailService,
		ViewersTailService,
		ReactionsTailService,
		MixedTailService,
	};
});
