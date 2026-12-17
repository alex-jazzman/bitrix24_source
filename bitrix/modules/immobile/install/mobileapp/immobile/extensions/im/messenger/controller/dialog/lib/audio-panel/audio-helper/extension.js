/**
 * @module im/messenger/controller/dialog/lib/audio-panel/audio-helper
 */
jn.define('im/messenger/controller/dialog/lib/audio-panel/audio-helper', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { isEmpty, pickBy } = require('utils/object');
	const { isAudioMessageFile } = require('im/messenger/lib/helper');
	const { AvailableAudioRates, DialogActionType } = require('im/messenger/const');
	const { VisibilityManager } = require('im/messenger/lib/visibility-manager');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { AfterScrollMessagePosition } = require('im/messenger/view/dialog');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('dialog-audio-panel');

	/**
	 * @param {ReturnToAudioMessageParams} params
	 * @returns {Promise<void>}
	 */
	async function returnToAudioMessage({ audioData, openDialog })
	{
		if (isEmpty(audioData))
		{
			return;
		}

		const { dialogId, messageId } = audioData;

		const toMessageOptions = {
			messageId,
			targetMessagePosition: AfterScrollMessagePosition.center,
		};

		const point = new PerfPoint('IM Audio Panel Return', `dialog ${dialogId}`).start();

		const navigator = PageManager.getNavigator();
		let navigationContext = null;
		try
		{
			navigationContext = await navigator.getNavigationContext();
		}
		catch (error)
		{
			logger.warn('returnToAudioMessage: the navigation context is out of reach', error);
		}

		const isTabActive = Type.isBoolean(navigationContext?.isTabActive)
			? navigationContext.isTabActive
			: navigator.isActiveTab()
		;
		if (!isTabActive)
		{
			await navigator.makeTabActive();
		}

		point.startPoint('Visibility Check');
		const visibilityManager = VisibilityManager.getInstance();
		const isVisible = await visibilityManager.checkIsDialogVisible({
			dialogId,
			currentContextOnly: true,
		});

		// The check answers about one particular screen - the one whose parentComponentCode
		// matches the current component. Its code is what tells that screen from another copy
		// of the same chat.
		const visibleDialogCode = isVisible ? await resolveVisibleDialogCode(visibilityManager) : null;

		// The registry is read after the wait and not before it: a screen swiped away while the
		// check was in flight would otherwise be navigated into as an already destroyed Dialog.
		// Two screens of the same chat answer two different questions: the chain collapses from
		// the earliest one, while the listener looks at the one the check named.
		const dialogManager = serviceLocator.get('dialog-manager') ?? null;
		/** @type {Array<ReturnToAudioDialog>} */
		const chainDialogs = dialogManager?.getOpenDialogsByDialogId(dialogId) ?? [];
		// The registry spans every navigation context and is ordered by the time of opening, so
		// its last entry may be a copy of the chat opened later elsewhere and hidden by now. That
		// order stays a fallback for the instance whose screen carries no code yet.
		/** @type {ReturnToAudioDialog|null} */
		const visibleDialog = findDialogByCode(chainDialogs, visibleDialogCode)
			?? dialogManager?.getLastOpenDialogByDialogId(dialogId)
			?? null;

		// A visible dialog is not enough to navigate in place: the check is asynchronous and
		// VisibilityManager also answers by the saved record when the component stack is out
		// of reach, so dialog-manager may hold no object at all. Without one the chat is
		// reached through its screen in the navigation chain, and only failing that - by
		// opening it anew.
		const isDialogOnScreen = isVisible && Boolean(visibleDialog);
		// Only a screen that already carries the code of its widget can be activated; an
		// instance still opening has none yet.
		const activatableDialogs = isDialogOnScreen
			? []
			: chainDialogs.filter((dialog) => Type.isStringFilled(dialog?.dialogCode));
		const hasScreenInChain = activatableDialogs.length > 0;

		let branch = resolveReturnBranch({ isDialogOnScreen, hasScreenInChain });
		point.endPoint('Visibility Check', { isVisible, branch });

		if (isDialogOnScreen)
		{
			void goToAudioMessage({ dialog: visibleDialog, toMessageOptions, point, branch });

			return;
		}

		// The chat is out of sight but its screen is still in the chain: bringing that screen
		// back keeps the chain from growing by one more copy of the same chat on every return.
		if (hasScreenInChain)
		{
			point.startPoint('Activate Screen');
			const activatedDialog = await activateDialogChain(activatableDialogs);
			const isActivated = Boolean(activatedDialog);
			branch = isActivated ? 'chain' : 'open';
			point.endPoint('Activate Screen', { isActivated, branch });

			if (isActivated)
			{
				void goToAudioMessage({ dialog: activatedDialog, toMessageOptions, point, branch });

				return;
			}
		}

		// Opening has a point of its own - open-dialog - so the scenario is closed before the
		// call instead of nesting one point into another.
		point.end();

		void openDialog({
			dialogId,
			actionsAfterOpen: [
				{
					type: DialogActionType.goToMessage,
					...toMessageOptions,
				},
			],
		});
	}

	/**
	 * The record of the visible dialog lies behind a short-lived cache the check has just
	 * filled, so this costs no extra native call. A runtime that keeps no record answers
	 * false, and reading it may fail outright - nobody waits for this call, so the failure is
	 * logged and the caller falls back to the order of the registry.
	 *
	 * @param {VisibilityManager} visibilityManager
	 * @returns {Promise<string|null>}
	 */
	async function resolveVisibleDialogCode(visibilityManager)
	{
		try
		{
			const visibleDialogInfo = await visibilityManager.getVisibleDialogInfo();

			return Type.isStringFilled(visibleDialogInfo?.dialogCode) ? visibleDialogInfo.dialogCode : null;
		}
		catch (error)
		{
			logger.warn('returnToAudioMessage: the record of the visible chat screen is out of reach', error);

			return null;
		}
	}

	/**
	 * @param {Array<ReturnToAudioDialog>} dialogs
	 * @param {?string} dialogCode
	 * @returns {ReturnToAudioDialog|null}
	 */
	function findDialogByCode(dialogs, dialogCode)
	{
		if (!Type.isStringFilled(dialogCode))
		{
			return null;
		}

		return dialogs.find((dialog) => dialog?.dialogCode === dialogCode) ?? null;
	}

	/**
	 * The three ways back to the chat cost different amounts of time, and the scenario point
	 * is worth reading only next to the one the return took. PerfPoint carries extra on
	 * sub-points, so the branch goes into every sub-point as it becomes known: the last
	 * record is the final one.
	 *
	 * @param {{isDialogOnScreen: boolean, hasScreenInChain: boolean}} params
	 * @returns {string} visible, chain or open
	 */
	function resolveReturnBranch({ isDialogOnScreen, hasScreenInChain })
	{
		if (isDialogOnScreen)
		{
			return 'visible';
		}

		return hasScreenInChain ? 'chain' : 'open';
	}

	/**
	 * The scenario ends when the message is on screen, while goToMessage is fired without
	 * waiting, so the point is closed from the tail of the call and not by the caller.
	 *
	 * @param {{
	 *   dialog: ReturnToAudioDialog,
	 *   toMessageOptions: object,
	 *   point: PerfPoint,
	 *   branch: string,
	 * }} params
	 * @returns {Promise<void>}
	 */
	async function goToAudioMessage({ dialog, toMessageOptions, point, branch })
	{
		point.startPoint('Go To Message');

		try
		{
			await dialog.goToMessage(toMessageOptions);
		}
		catch (error)
		{
			// Nobody waits for this call, so a failure would otherwise be left as an
			// unhandled rejection.
			logger.error('returnToAudioMessage: the jump to the audio message failed', error);
		}
		finally
		{
			point.endPoint('Go To Message', { branch });
			point.end();
		}
	}

	/**
	 * The registry of open dialogs spans every navigation context, so the chat may hold a
	 * screen in a foreign stack and another one here. The candidates are tried in the order
	 * of the registry - the earliest screen collapses the longest chain - and the walk stops
	 * on the first one the navigator accepts.
	 *
	 * @param {Array<ReturnToAudioDialog>} dialogs
	 * @returns {Promise<ReturnToAudioDialog|null>} the dialog whose screen became active
	 */
	async function activateDialogChain(dialogs)
	{
		const [dialog, ...restOfChain] = dialogs;
		if (!dialog)
		{
			return null;
		}

		const isActivated = await activateDialogScreen(dialog.dialogCode);

		return isActivated ? dialog : activateDialogChain(restOfChain);
	}

	/**
	 * popTo walks the chain of the current navigation context. A screen opened in another
	 * context - from tasks, for instance - is not there, and the rejection is a regular
	 * branch that leads to the usual opening, not an error.
	 *
	 * @param {string} dialogCode
	 * @returns {Promise<boolean>} whether the screen of the chat became the active one
	 */
	async function activateDialogScreen(dialogCode)
	{
		try
		{
			await PageManager.getNavigator().popTo(dialogCode);

			return true;
		}
		catch (error)
		{
			logger.warn('returnToAudioMessage: the chat screen is out of this navigation context', error);

			return false;
		}
	}

	/**
	 * @param {PrepareAudioNameParams} params
	 * @returns {string}
	 */
	function prepareAudioName({ fileName, messageId, store })
	{
		const message = store.getters['messagesModel/getById'](messageId);
		if (!isAudioMessageFile(fileName) || !message)
		{
			return fileName;
		}

		const { authorId } = message;
		const user = store.getters['usersModel/getById'](authorId);

		return user?.name || fileName;
	}

	/**
	 * @param {number} number
	 * @returns {number}
	 */
	function roundAudioTime(number)
	{
		const n = Number(number);

		if (!Number.isFinite(n))
		{
			return 0;
		}

		return Number(n.toFixed(0));
	}

	/**
	 * Both platforms now send speedChanged as { speed }, the same way they send
	 * timeupdate as { currentTime }. A bare number is still accepted because Android
	 * wrapped the payload only in bitrix-lib 9d577a3980 (2026-08-05): builds released
	 * before it emit the scalar, and users on them are not updated yet. The scalar
	 * branch can go once those builds are out of support.
	 *
	 * @param {SpeedChangedState|number} payload
	 * @returns {number|null} null when the payload carries no usable speed
	 */
	function extractSpeed(payload)
	{
		const speed = Type.isPlainObject(payload) ? payload.speed : payload;

		return Type.isNumber(speed) && Number.isFinite(speed) && speed > 0 ? speed : null;
	}

	/**
	 * The rate is stored in the application settings and shown on the message, so it
	 * must survive a round trip through the native player without growing digits:
	 * speed 1.5 may come back as 1.4999998.
	 *
	 * @param {number} speed
	 * @returns {AudioRate}
	 */
	function roundAudioSpeed(speed)
	{
		if (speed % 1 === 0)
		{
			return speed;
		}

		const precision = 1;
		const factor = 10 ** precision;

		return Math.round(speed * factor) / factor;
	}

	/**
	 * The rate is one setting for the whole application, so every player and the video note
	 * control read it from the same place. The model keeps only values of the set in the setting,
	 * so no check is needed here; a store without the setting - it is loaded from the db after
	 * the dialog is built - gives the first value of the cycle.
	 *
	 * @param {MessengerCoreStore} store
	 * @returns {AudioRate}
	 */
	function getAudioRate(store)
	{
		const applicationSettingState = store.getters['applicationModel/getSettings']();

		return applicationSettingState?.audioRate ?? AvailableAudioRates[0];
	}

	/**
	 * The single source of the rate cycle: every player of the dialog and the video note
	 * control have to walk the same values, whichever player the audio panel gate produced.
	 * A rate outside the set - an old stored setting - gives the first one back instead of
	 * skipping the switch.
	 *
	 * @param {number} currentRate
	 * @returns {AudioRate}
	 */
	function getNextAudioRate(currentRate)
	{
		const currentIndex = AvailableAudioRates.indexOf(currentRate);
		if (currentIndex < 0)
		{
			return AvailableAudioRates[0];
		}

		return AvailableAudioRates[(currentIndex + 1) % AvailableAudioRates.length];
	}

	/**
	 * Builds returnData for a chat audio message. type and text are required by
	 * the native player; dialogId is what returnToAudioMessage navigates by, so
	 * every caller must go through here to keep the panel button working.
	 *
	 * @param {CreateChatReturnDataParams} params
	 * @returns {ReturnAudioData}
	 */
	function createChatReturnData({ dialogId, messageId, fileId })
	{
		return {
			dialogId,
			type: 'chat',
			text: Loc.getMessage('IMMOBILE_AUDIO_PANEL_GO_TO_AUDIO'),
			fileId,
			messageId,
		};
	}

	/**
	 * Merges only the fields the caller really provided. The native player omits
	 * playingTime and duration in part of its payloads, so a blind spread would
	 * reset the progress the panel has to restore.
	 *
	 * @template T
	 * @param {T} state
	 * @param {Partial<T>} patch
	 * @returns {T}
	 */
	function mergeDefinedFields(state, patch)
	{
		return {
			...state,
			...pickBy(patch, (value) => value !== undefined),
		};
	}

	/**
	 * The dialog audio panel and the sidebar audio tab must resolve the same native
	 * player id: a different id attaches to a separate native player and loses the
	 * audio started in the chat. Comments share the player of their parent chat.
	 *
	 * @param {AudioPlayerIdParams} params
	 * @returns {string}
	 */
	function createAudioPlayerId({ chatId, isComment = false, parentChatId = null })
	{
		const playerChatId = (isComment && parentChatId) ? parentChatId : chatId;

		return `audioPanel-chatId-${playerChatId}`;
	}

	module.exports = {
		returnToAudioMessage,
		prepareAudioName,
		roundAudioTime,
		roundAudioSpeed,
		getAudioRate,
		getNextAudioRate,
		extractSpeed,
		createChatReturnData,
		mergeDefinedFields,
		createAudioPlayerId,
	};
});
