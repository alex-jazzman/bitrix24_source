/**
 * @module call/calls/reaction-service
 */
jn.define('call/calls/reaction-service', (require, exports, module) => {
	const { ReactionIcon } = require('assets/icons/reaction');
	const { CallSettingsManager } = require('call/settings-manager');

	// Via ajax: the Reaction controller is NOT_REST, so BX.rest.callMethod does not reach it.
	const USE_ACTION = 'call.Reaction.use';

	/**
	 * Long enough for a round trip on a bad connection, short enough not to swallow a reaction from another device.
	 */
	const SELF_ECHO_TTL_MS = 10000;

	// The name comes from another client unvalidated; only its length needs bounding in native text.
	const MAX_AUTHOR_NAME_LENGTH = 48;

	let visibleReactionIds = null;

	/**
	 * Same set the server validates against.
	 *
	 * @return {Set<string>}
	 */
	function getVisibleReactionIds()
	{
		if (visibleReactionIds === null)
		{
			const pack = ReactionIcon.getPackForReactionPicker() ?? [];
			visibleReactionIds = new Set(pack.map((reaction) => reaction.id));
		}

		return visibleReactionIds;
	}

	/**
	 * @typedef {object} IncomingReaction
	 * @property {number|string} senderId - author id of the signaling message; on plain-jwt the sending client writes it itself
	 * @property {string} reactionId
	 * @property {number|string} [userId] - author as the envelope carries it; must match senderId
	 * @property {string} [firstName]
	 * @property {string} [lastName]
	 */

	/**
	 * @typedef {object} ReactionServiceOptions
	 * @property {function(): (number|string)} getCurrentUserId
	 * @property {function(): string} [getCallUuid]
	 * @property {function((number|string)): ?string} [resolveAuthorName] - roster lookup
	 * @property {function(string): void} [sendToCall] - currentCall.sendReaction
	 * @property {function(object): void} [onShow] - puts a reaction on screen
	 */

	/**
	 * Reactions of one call: validation, throttling and echo deduplication.
	 */
	class ReactionService
	{
		/**
		 * @param {ReactionServiceOptions} options
		 */
		constructor(options = {})
		{
			this.options = options;
			this.pendingSelfEchoes = [];
			this.useQueue = Promise.resolve();

			// Inclusive boundary: a tap exactly throttleMs after the previous one goes through.
			this.throttledDispatch = CallUtil.throttle(
				(reactionId, source) => this.dispatch(reactionId, source),
				CallSettingsManager.reactionThrottleMs,
				this,
			);
		}

		/**
		 * @param {string} reactionId
		 * @param {string} [source] - which half of the picker it came from, analytics only
		 * @return {boolean} whether the reaction was sent
		 */
		send(reactionId, source = '')
		{
			if (!getVisibleReactionIds().has(reactionId))
			{
				return false;
			}

			return this.throttledDispatch(reactionId, source) === true;
		}

		/**
		 * Drops ids outside the visible set, reactions without a consistent author and our own echo.
		 *
		 * @param {IncomingReaction} payload
		 * @return {boolean} whether the reaction was shown
		 */
		receive(payload)
		{
			if (!BX.type.isPlainObject(payload) || !getVisibleReactionIds().has(payload.reactionId))
			{
				return false;
			}

			if (!this.hasConsistentAuthor(payload))
			{
				return false;
			}

			if (this.isCurrentUser(payload.senderId) && this.takeSelfEcho(payload.reactionId))
			{
				return false;
			}

			const author = this.resolveAuthor(payload);

			return this.show(payload.reactionId, author.id, author.name, false);
		}

		destroy()
		{
			this.pendingSelfEchoes = [];
			this.options = {};
		}

		/**
		 * Shows locally before sending, without waiting for the server.
		 *
		 * @return {boolean}
		 */
		dispatch(reactionId, source)
		{
			const currentUserId = this.options.getCurrentUserId?.();

			this.pendingSelfEchoes.push({ reactionId, ts: Date.now() });
			this.show(reactionId, currentUserId, this.cutName(this.options.resolveAuthorName?.(currentUserId)), true);

			this.options.sendToCall?.(reactionId);
			this.countUse(reactionId, source);

			return true;
		}

		/**
		 * Passes the reaction to `onShow`, which puts it on screen.
		 *
		 * @return {boolean}
		 */
		show(reactionId, authorId, authorName, isLocal)
		{
			this.options.onShow?.({ reactionId, authorId, authorName, isLocal });

			return true;
		}

		/**
		 * Consumes the pending echo of our own send; a reaction of the same account from another device has none and is shown.
		 *
		 * @return {boolean}
		 */
		takeSelfEcho(reactionId)
		{
			const now = Date.now();
			this.pendingSelfEchoes = this.pendingSelfEchoes.filter((echo) => (now - echo.ts) <= SELF_ECHO_TTL_MS);

			const index = this.pendingSelfEchoes.findIndex((echo) => echo.reactionId === reactionId);
			if (index === -1)
			{
				return false;
			}

			this.pendingSelfEchoes.splice(index, 1);

			return true;
		}

		isCurrentUser(senderId)
		{
			// Numbers from the transport, strings from the iOS signaling path.
			return String(senderId) === String(this.options.getCurrentUserId?.());
		}

		/**
		 * The author is the signaling `senderId` only; an envelope naming someone else is spoofed.
		 * On plain-jwt the sender writes `senderId` itself, so this filters only a crude spoof:
		 * a full fix needs the media server to stamp it.
		 *
		 * @param {IncomingReaction} payload
		 * @return {boolean}
		 */
		hasConsistentAuthor(payload)
		{
			const { senderId, userId } = payload;
			if (senderId === undefined || senderId === null || senderId === '')
			{
				return false;
			}

			// Numbers from the transport, strings from the iOS signaling path.
			return userId === undefined || userId === null || String(userId) === String(senderId);
		}

		/**
		 * Roster name for portal users, the envelope name for guests.
		 *
		 * @return {{id: (number|string), name: string}}
		 */
		resolveAuthor(payload)
		{
			const authorId = payload.senderId;
			const fromRoster = this.options.resolveAuthorName?.(authorId) ?? null;
			if (BX.type.isNotEmptyString(fromRoster))
			{
				return { id: authorId, name: this.cutName(fromRoster) };
			}

			const fromEnvelope = [payload.firstName, payload.lastName]
				.filter((part) => BX.type.isNotEmptyString(part))
				.join(' ');

			return { id: authorId, name: this.cutName(fromEnvelope) };
		}

		cutName(name)
		{
			if (!BX.type.isNotEmptyString(name))
			{
				return '';
			}

			// Names arrive html-encoded; in a native text node only line breaks and length need guarding.
			const decoded = BX.utils?.html?.htmlDecode ? BX.utils.html.htmlDecode(name) : name;

			return decoded.replace(/\s+/g, ' ').trim().slice(0, MAX_AUTHOR_NAME_LENGTH);
		}

		/**
		 * Serialized so a series of taps does not open parallel requests; nobody waits for the answer.
		 */
		countUse(reactionId, source)
		{
			// The payload is built now, not when the turn comes: by then the call may be over.
			const data = {
				reactionId,
				callUuid: this.options.getCallUuid?.() ?? '',
				source: source ?? '',
			};

			this.useQueue = this.useQueue
				.then(() => BX.ajax.runAction(USE_ACTION, { data }))
				.catch(() => {})
			;
		}
	}

	module.exports = { ReactionService };
});
