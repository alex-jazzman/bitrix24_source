/**
 * @module im/messenger/lib/integration/callmobile/solo-call-start
 */
jn.define('im/messenger/lib/integration/callmobile/solo-call-start', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Logger } = require('im/messenger/lib/logger');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { SharingLinkService } = require('im/messenger/provider/services/sharing-link');
	const { withTimeout } = require('im/messenger/lib/utils');

	// Max wait (ms) for the guest link. The link is a bonus to the call, so a slow request must not
	// hold back the start: past this limit the call starts as if the link failed.
	const GUEST_LINK_TIMEOUT = 3000;

	/**
	 * The toast format of the sync call tab, so both ways of a solo start look the same.
	 *
	 * @param {string} message
	 * @return {PendingToast}
	 */
	const buildPendingToast = (message) => ({
		message,
		time: 3,
		position: 'top',
		offset: 15,
	});

	/**
	 * A group call started by the only member of a chat waits for the invited during the sync
	 * invite period, and the guest link to invite them is put into the clipboard.
	 *
	 * @class SoloCallStart
	 */
	class SoloCallStart
	{
		/**
		 * @param {{
		 *   permission?: ChatPermission,
		 *   linkService?: SharingLinkService,
		 *   copyToClipboard?: (text: string) => void,
		 *   linkTimeout?: number,
		 * }} [deps]
		 */
		constructor({
			permission = ChatPermission,
			linkService = new SharingLinkService(),
			copyToClipboard = (text) => Application.copyToClipboard(text),
			linkTimeout = GUEST_LINK_TIMEOUT,
		} = {})
		{
			this.permission = permission;
			this.linkService = linkService;
			this.copyToClipboard = copyToClipboard;
			this.linkTimeout = linkTimeout;
		}

		/**
		 * A link that could not be copied does not stop the call: the starter learns about it
		 * from the toast and shares the link from the chat.
		 *
		 * @param {DialogId} dialogId
		 * @return {Promise<{ invitePeriod: number, pendingToast: PendingToast, soloStart: true } | null>}
		 */
		async getCallOptions(dialogId)
		{
			if (!this.permission.canStartSoloCall(dialogId))
			{
				return null;
			}

			const isLinkCopied = await this.#copyGuestLink(dialogId);
			const message = isLinkCopied
				? Loc.getMessage('IMMOBILE_CALLMOBILE_SOLO_CALL_START_LINK_COPIED')
				: Loc.getMessage('IMMOBILE_CALLMOBILE_SOLO_CALL_START_LINK_COPY_ERROR')
			;

			return {
				invitePeriod: this.permission.getSyncCallInvitePeriod(),
				pendingToast: buildPendingToast(message),
				soloStart: true,
			};
		}

		/**
		 * A link that arrives after the timeout is dropped: the call has already started with the error
		 * toast, so the clipboard is left as it is.
		 *
		 * @param {DialogId} dialogId
		 * @return {Promise<boolean>}
		 */
		async #copyGuestLink(dialogId)
		{
			try
			{
				const link = await withTimeout(this.linkService.getGuest(dialogId), this.linkTimeout);
				if (!link?.url)
				{
					Logger.warn('SoloCallStart: no guest link', dialogId);

					return false;
				}

				this.copyToClipboard(link.url);

				return true;
			}
			catch (error)
			{
				Logger.error('SoloCallStart: failed to copy the guest link', dialogId, error);

				return false;
			}
		}
	}

	module.exports = { SoloCallStart };
});
