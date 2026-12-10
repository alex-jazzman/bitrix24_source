/**
 * @module call/sync
 */
jn.define('call/sync', (require, exports, module) => {
	const { restCall } = require('call/callList/utils');
	const { getSyncOnlyStart } = require('call/sync-only');

	// The start is not aborted after this time: only the repeated tap is let through again
	const START_RELEASE_TIMEOUT_MS = 30000;

	class SyncCallService
	{
		constructor()
		{
			this.isStarting = false;
			this.startRequest = null;
		}

		startCall()
		{
			return this.runStart(() => this.startInNewChat());
		}

		/**
		 * Runs the start unless another one holds the guard.
		 *
		 * @param {function(): Promise<void>} start
		 * @returns {Promise<void>}
		 */
		async runStart(start)
		{
			if (this.isStarting)
			{
				return;
			}

			// Only the start that holds the guard releases it, so a late outcome of a start released by timeout
			// does not release the newer one
			const request = { releaseTimeoutId: null };
			const release = () => {
				if (this.startRequest !== request)
				{
					return;
				}

				clearTimeout(request.releaseTimeoutId);
				this.startRequest = null;
				this.isStarting = false;
			};

			this.startRequest = request;
			this.isStarting = true;
			request.releaseTimeoutId = setTimeout(release, START_RELEASE_TIMEOUT_MS);

			try
			{
				await start();
			}
			catch (error)
			{
				console.error('[SyncCallService][startCall] Failed to start call:', error);
			}
			finally
			{
				release();
			}
		}

		async startInNewChat()
		{
			const result = await restCall('call.Call.createChatForCall', {});
			const { dialogId, chatId, guestLink } = result;

			if (!dialogId)
			{
				console.error('[SyncCallService][startCall] No dialogId in response', result);

				return;
			}

			const eventData = {
				dialogId,
				video: true,
				chatData: {
					dialogId,
					chatId,
				},
				// The call settings reach the calls component only, so it picks the sync invite period itself.
				syncStart: true,
			};

			// The guest link of the chat is shared whichever call starts, Sync or the previous one.
			const toastMessage = guestLink ? await this.copyGuestLink(guestLink) : '';

			// The check of the calls component, asked in this context for the new chat of the caller alone.
			// When Sync takes the call, its screen covers the app, so there is no toast.
			if (getSyncOnlyStart({ chatId, userCounter: 1 }) !== null)
			{
				eventData.chatData.userCounter = 1;
			}
			else if (toastMessage)
			{
				eventData.pendingToast = {
					message: toastMessage,
					time: 3,
					position: 'top',
					offset: 15,
				};
			}

			BX.postComponentEvent('onCallInvite', [eventData], 'calls');
		}

		/**
		 * Copies the guest link to the clipboard.
		 * Returns the toast message to display, or empty string on missing link.
		 * @param {string} guestLink
		 * @returns {Promise<string>}
		 */
		async copyGuestLink(guestLink)
		{
			try
			{
				await Application.copyToClipboard(guestLink);

				return BX.message('CALLMOBILE_SYNC_GUEST_LINK_COPIED');
			}
			catch
			{
				return BX.message('CALLMOBILE_SYNC_GUEST_LINK_COPY_ERROR');
			}
		}
	}

	module.exports = { SyncCallService };
});
