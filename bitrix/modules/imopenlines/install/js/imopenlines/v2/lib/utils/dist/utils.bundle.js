/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
(function (exports, im_v2_application_core) {
	'use strict';

	const useDelay = delay => {
		let timeoutId = null;
		return {
			start(callback) {
				clearTimeout(timeoutId);
				timeoutId = setTimeout(() => {
					callback();
				}, delay);
			},
			stop() {
				clearTimeout(timeoutId);
				timeoutId = null;
			}
		};
	};

	/**
	 * Resolves the line the dialog currently belongs to: the queue of its session wins,
	 * the connector line is the fallback. Reads the store on every call and keeps no state:
	 * callers need the line as it is at the moment of the call.
	 *
	 * @param {string} dialogId
	 * @param {Store} [store] store to read, the application one by default
	 * @returns {number} line id, 0 when the dialog has neither session nor connector
	 */
	function resolveLineId(dialogId, store = im_v2_application_core.Core.getStore()) {
		const {
			chatId
		} = store.getters['chats/get'](dialogId, true);
		const session = store.getters['openLines/sessions/getByChatId'](chatId);
		const connector = store.getters['openLines/connector/getByDialogId'](dialogId);
		return session?.queueId ?? connector?.lineId ?? 0;
	}

	/**
	 * Runs an async action while managing a loading flag on the given reactive context.
	 * Flag is set to true before the action starts and reset to false after completion,
	 * even if the action throws. Returns whatever the action resolves with.
	 *
	 * @param {JsonObject} context - reactive object (e.g. Vue component instance) that holds the flag
	 * @param {string} flag - property name on context to set to true/false
	 * @param {() => Promise<T>} action - async action to execute
	 * @returns {Promise<T>}
	 */
	async function runActionWithLoading(context, flag, action) {
		context[flag] = true;
		try {
			return await action();
		} finally {
			context[flag] = false;
		}
	}

	const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
	const defaultExtension = 'jpg';

	// Repeats the message parser check (ParserImage.decodeLink): an absolute http(s) link without
	// spaces, allowed extension right before the query string or at the very end of the link.
	// A non-string link fails the first test — RegExp casts its argument — so no type guard is needed.
	const absoluteLinkRegex = /^https?:\/\/\S+$/i;
	const imageLinkRegex = new RegExp(`\\.(${allowedExtensions.join('|')})(\\?|$)`, 'i');
	const fileNameExtensionRegex = /\.([^\s.]+)$/;

	// The parser drops such links whatever their extension is.
	const rejectedLinkParts = ['/docs/pub/', 'logout=yes'];
	const getExtension = fileName => {
		const match = fileNameExtensionRegex.exec(fileName);
		const extension = match ? match[1].toLowerCase() : '';
		return allowedExtensions.includes(extension) ? extension : defaultExtension;
	};
	const isRejectedByParser = link => {
		const lowerCaseLink = link.toLowerCase();
		return rejectedLinkParts.some(part => lowerCaseLink.includes(part));
	};

	/**
	 * Returns an image link the messenger renders as an image when the link is sent as message text.
	 */
	const buildSendableImageLink = (link, fileName) => {
		if (!absoluteLinkRegex.test(link) || isRejectedByParser(link) || imageLinkRegex.test(link)) {
			return link;
		}
		const [linkWithoutFragment] = link.split('#');
		return `${linkWithoutFragment}#img.${getExtension(fileName)}`;
	};

	exports.buildSendableImageLink = buildSendableImageLink;
	exports.resolveLineId = resolveLineId;
	exports.runActionWithLoading = runActionWithLoading;
	exports.useDelay = useDelay;

})(this.BX.OpenLines.v2.Lib = this.BX.OpenLines.v2.Lib || {}, BX.Messenger.v2.Application);
//# sourceMappingURL=utils.bundle.js.map
