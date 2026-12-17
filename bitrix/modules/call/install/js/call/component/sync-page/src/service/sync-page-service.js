import { Messenger } from 'im.public';
import { RestClient } from 'rest.client';
import { Type, Loc, Browser } from 'main.core';
import { CallManager } from 'call.lib.call-manager';
import { Util } from 'call.core';
import { CompactFormLauncher } from 'calendar.compacteventform-launcher';
import { UserSharingController } from 'calendar.sharing.interface';
import { Analytics } from 'call.lib.analytics';
import { Logger } from 'call.adapter.logger';
import { Clipboard } from 'call.adapter.clipboard';
import { fetchControllerAction } from '../lib/fetch-controller-action';

const CREATE_CHAT_ACTION = 'call.Call.createChatForCall';
// A repeated click within this time after a started Sync call goes to the same chat instead of a new empty one
const SYNC_CHAT_KEEP_TIMEOUT_MS = 30000;

export class SyncPageService
{
	#actionMap;
	#isStarting = false;
	#syncChat = null;
	#syncChatForgetTimeoutId = null;
	#isOpeningMeetingForm = false;
	#isOpeningFreeSlots = false;
	#meetingFormLauncher = null;

	constructor()
	{
		this.#actionMap = {
			'start-call': () => this.#handleStartCall(),
			'join-meeting': () => this.#handleJoinMeeting(),
			'schedule-meeting': () => this.#handleScheduleMeeting(),
			'free-slots': () => this.#handleFreeSlots(),
		};
	}

	handleBlockAction(blockType)
	{
		// blockType comes from the page's own controlled action types, so an unknown value
		// cannot reach production — silent no-op, no log noise
		this.#actionMap[blockType]?.();
	}

	async #handleStartCall()
	{
		Analytics.getInstance().sync.onStartCallClick();

		if (this.#isStarting)
		{
			return;
		}

		// Decided in the click, before any request: the tab of Sync opens only while the click is in effect
		if (!this.#isSyncCallChosen())
		{
			// A legacy call of the user elsewhere is seen only by this check, not by startSyncCall in the kept chat
			this.#forgetSyncChat();
			await this.#startLegacyCall();

			return;
		}

		if (this.#syncChat)
		{
			try
			{
				this.#startSyncCallInChat(this.#syncChat);
			}
			catch (error)
			{
				Logger.error('SyncPage: failed to start Sync call', error);
				this.#notifyStartCallError();
			}

			return;
		}

		await this.#startSyncCallInNewChat();
	}

	#isSyncCallChosen(): boolean
	{
		return (
			Type.isFunction(Messenger?.isSyncPrimaryCall)
			&& Type.isFunction(Messenger?.startSyncCall)
			&& Messenger.isSyncPrimaryCall('chat', { beforeRequest: true }) === true
		);
	}

	async #startSyncCallInNewChat()
	{
		this.#isStarting = true;

		try
		{
			const chatPromise = this.#requestSyncChat();
			// Started before any await, as on the legacy path: the clipboard write needs the click's activation
			const copyResultPromise = this.#copyGuestLink(chatPromise.then((chat) => chat?.guestLink));

			const chat = await chatPromise;
			const chatId = Number(chat?.chatId);
			if (!Number.isInteger(chatId) || chatId <= 0 || chat.dialogId !== `chat${chatId}`)
			{
				this.#notifyStartCallError();

				return;
			}

			// Nothing is awaited between the response and the start: the click's activation must still be in effect
			this.#startSyncCallInChat({
				chatId,
				dialogId: chat.dialogId,
				copyResultPromise,
				isCopyResultNotified: false,
			});
		}
		catch (error)
		{
			Logger.error('SyncPage: failed to start Sync call', error);
			this.#notifyStartCallError();
		}
		finally
		{
			this.#isStarting = false;
		}
	}

	#requestSyncChat(): Promise
	{
		// WebKit does not carry the click's activation through an XMLHttpRequest callback, so the tab of Sync
		// would be blocked as a popup; Safari and any browser on iOS ask the chat over fetch
		if (Browser.isSafari() || Browser.isIOS())
		{
			return fetchControllerAction(CREATE_CHAT_ACTION, {}).then((answer) => answer.data);
		}

		// The rest client returns BX.Promise, its result is taken over by a native promise
		return Promise.resolve(new RestClient().callMethod(CREATE_CHAT_ACTION, {}))
			.then((response) => response.data());
	}

	#startSyncCallInChat(syncChat): void
	{
		if (!Messenger.startSyncCall(syncChat.chatId))
		{
			// The click is no longer in effect: the chat is kept until a started call, without a new request
			this.#keepSyncChat(syncChat, false);
			this.#notifyClickAgain();

			return;
		}

		// The copy result is reported once per chat: a repeated start within the kept time does not repeat it
		this.#keepSyncChat({ ...syncChat, isCopyResultNotified: true }, true);
		this.#openSyncChat(syncChat.dialogId);

		if (!syncChat.isCopyResultNotified)
		{
			void syncChat.copyResultPromise.then((result) => this.#notifyGuestLinkCopyResult(result));
		}
	}

	#keepSyncChat(syncChat, isStarted: boolean): void
	{
		this.#forgetSyncChat();
		this.#syncChat = syncChat;

		if (isStarted)
		{
			this.#syncChatForgetTimeoutId = setTimeout(() => this.#forgetSyncChat(), SYNC_CHAT_KEEP_TIMEOUT_MS);
		}
	}

	#forgetSyncChat(): void
	{
		clearTimeout(this.#syncChatForgetTimeoutId);
		this.#syncChatForgetTimeoutId = null;
		this.#syncChat = null;
	}

	#openSyncChat(dialogId: string): void
	{
		// Sync has already started: a failure to open the chat is not a failure to start the call
		const logError = (error) => {
			Logger.error('SyncPage: failed to open the chat of Sync call', error);
		};

		try
		{
			Messenger.openChat(dialogId).catch(logError);
		}
		catch (error)
		{
			logError(error);
		}
	}

	async #startLegacyCall()
	{
		this.#isStarting = true;

		try
		{
			const restClient = new RestClient();
			// Fire the request once; the same response promise feeds both the clipboard copy
			// and the call flow, so the chat is created only once.
			const responsePromise = restClient.callMethod('call.Call.createChatForCall', {});

			// Start copying synchronously, before any await: Safari only allows a clipboard
			// write while the click's user activation is alive, and that activation is lost
			// after the first awaited network round-trip. The guest link is handed over as a
			// promise so the write begins now and resolves once the response arrives.
			const copyResultPromise = this.#copyGuestLink(
				responsePromise.then((response) => response.data().guestLink),
			);

			const response = await responsePromise;
			const { dialogId, token: callToken } = response.data();

			if (!Type.isStringFilled(dialogId) || !/^chat\d+$/.test(dialogId))
			{
				this.#notifyStartCallError();

				return;
			}

			await Messenger.openChat(dialogId);

			const callManager = CallManager.getInstance();
			callManager.setNextCallOptions({
				invitePeriod: Util.getSyncCallInvitePeriod(),
				callToken,
			});

			callManager.startCall(dialogId, true);

			// Report the copy result only after the call actually starts, so a copy failure
			// is not masked by an early "link copied" toast.
			this.#notifyGuestLinkCopyResult(await copyResultPromise);
		}
		catch (error)
		{
			Logger.error('SyncPage: failed to start call', error);
			this.#notifyStartCallError();
		}
		finally
		{
			this.#isStarting = false;
		}
	}

	async #copyGuestLink(guestLinkPromise)
	{
		let hadLink = false;

		try
		{
			await Clipboard.copyFromPromise(
				guestLinkPromise.then((guestLink) =>
				{
					hadLink = Type.isStringFilled(guestLink);
					if (!hadLink)
					{
						Logger.warn('SyncPage: guest link is empty, skipping copy');

						throw new Error('SyncPage: guest link is empty');
					}

					return guestLink;
				}),
			);

			return 'copied';
		}
		catch
		{
			// An empty link or a failed create-chat request is not a clipboard failure:
			// stay silent (the start-call error is surfaced by the caller). Only a genuine
			// clipboard rejection with a real link is reported as a copy error.
			return hadLink ? 'failed' : 'empty';
		}
	}

	#notifyGuestLinkCopyResult(result)
	{
		if (result === 'copied')
		{
			this.#notifyGuestLinkCopied();

			return;
		}

		if (result === 'failed')
		{
			BX.UI.Notification.Center.notify({
				content: Loc.getMessage('CALL_SYNC_PAGE_GUEST_LINK_COPY_ERROR'),
				autoHideDelay: 5000,
			});
		}
	}

	#notifyGuestLinkCopied()
	{
		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('CALL_SYNC_PAGE_GUEST_LINK_COPIED'),
			autoHideDelay: 5000,
			useAirDesign: true,
		});
	}

	#notifyClickAgain()
	{
		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('CALL_SYNC_PAGE_START_CALL_CLICK_AGAIN'),
			autoHideDelay: 5000,
		});
	}

	#notifyStartCallError()
	{
		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('CALL_SYNC_PAGE_START_CALL_ERROR'),
			autoHideDelay: 5000,
		});
	}

	#notifyScheduleMeetingError()
	{
		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('CALL_SYNC_PAGE_SCHEDULE_MEETING_ERROR'),
			autoHideDelay: 5000,
		});
	}

	#notifyFreeSlotsError()
	{
		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('CALL_SYNC_PAGE_FREE_SLOTS_ERROR'),
			autoHideDelay: 5000,
		});
	}

	#handleJoinMeeting()
	{
		// the component opens the join popup itself (local UI state); the service only reports analytics
		Analytics.getInstance().sync.onJoinClick();
	}

	async #handleScheduleMeeting()
	{
		Analytics.getInstance().sync.onCreateEventClick();

		if (!CompactFormLauncher)
		{
			Logger.error('SyncPage: CompactFormLauncher is not available');

			return;
		}

		// the guard is held until the form is actually closed, not just until it opens:
		// re-showing the reused launcher would destroy the open form's unsaved input,
		// bypassing its own "discard changes?" confirmation
		if (this.#isOpeningMeetingForm)
		{
			return;
		}

		this.#isOpeningMeetingForm = true;

		try
		{
			// a single launcher reuses its own form, so a repeated show replaces the popup
			// instead of stacking an independent one
			this.#meetingFormLauncher ??= new CompactFormLauncher({
				onClose: ({ launcher }) => {
					if (launcher !== this.#meetingFormLauncher)
					{
						return;
					}

					this.#isOpeningMeetingForm = false;
				},
			});
			const launcher = this.#meetingFormLauncher;

			await launcher.showNewEventForm({
				eventType: '#call_sync#',
			});

			// the form stays open now; the guard is released by the form's close event
		}
		catch (error)
		{
			Logger.error('SyncPage: failed to open schedule meeting form', error);
			this.#notifyScheduleMeetingError();
			// the form never opened, so no close event will arrive to release the guard
			this.#isOpeningMeetingForm = false;
		}
	}

	async #handleFreeSlots()
	{
		Analytics.getInstance().sync.onOpenSlotsClick();

		if (!UserSharingController)
		{
			Logger.error('SyncPage: UserSharingController is not available');

			return;
		}

		const userId = Number(Loc.getMessage('USER_ID'));

		if (!Number.isInteger(userId) || userId <= 0)
		{
			Logger.warn('SyncPage: USER_ID is not a valid positive integer', userId);

			return;
		}

		if (this.#isOpeningFreeSlots)
		{
			return;
		}

		this.#isOpeningFreeSlots = true;

		try
		{
			const userSharing = await UserSharingController.getUserSharing(userId);

			userSharing.openDialog();
		}
		catch (error)
		{
			Logger.warn('SyncPage: failed to open free slots dialog', error);
			this.#notifyFreeSlotsError();
		}
		finally
		{
			this.#isOpeningFreeSlots = false;
		}
	}
}
