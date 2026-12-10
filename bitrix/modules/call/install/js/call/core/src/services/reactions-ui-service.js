import { Extension, Type, ajax } from 'main.core';

import { areReactionsAvailable, openReactionsPicker, syncReactionsButton } from '../utils/reactions-availability';

const QUICK_LIST_WAIT_MS = 1000;

/**
 * Reactions of a call window: the panel button, the picker, the feed and the endpoints behind them.
 * The controller supplies only what it knows: the current call, the window, its root node and the user.
 *
 * Outlives the window: the quick row and the recent reactions carry over to the next one.
 */
export class ReactionsUiService
{
	#getCall;
	#getViewPort;
	#getContainer;
	#getUserId;
	#log;

	// loaded only for a call that may send reactions
	#extension = null;
	#picker = null;
	#pickerBindElement = null;
	// last row the user saw: the next picker opens with it instead of reordering in front of them
	#quickRow = null;
	#quickListPreload = null;
	#waitingForQuickList = false;
	#recentReactions = [];
	#service = null;

	/**
	 * @param {object} config
	 * @param {function(): ?object} config.getCall
	 * @param {function(): ?object} config.getViewPort
	 * @param {function(): ?HTMLElement} config.getContainer root node of the call window
	 * @param {function(): number} config.getUserId
	 * @param {function(...*): void} [config.log]
	 */
	constructor({ getCall, getViewPort, getContainer, getUserId, log = () => {} })
	{
		this.#getCall = getCall;
		this.#getViewPort = getViewPort;
		this.#getContainer = getContainer;
		this.#getUserId = getUserId;
		this.#log = log;
	}

	/**
	 * @param {Function|null} engineClass asked only while there is no call yet
	 */
	isAvailable(engineClass = null)
	{
		return areReactionsAvailable({
			enabled: this.#getSettings().enabled,
			call: this.#getCall(),
			engineClass,
		});
	}

	/**
	 * Options of a new call view. The extension has to be loaded before the panel is built:
	 * it carries the caption and icon of the button.
	 *
	 * @param {Function|null} engineClass the engine the call is going to get, for a window built before the call
	 */
	getViewOptions(engineClass = null)
	{
		const available = this.isAvailable(engineClass);

		return {
			showReactionsButton: available,
			showReactionsOnboarding: available && this.#getSettings().onboardingAvailable === true,
			claimReactionsOnboarding: () => this.#claimOnboarding(),
			// the service is built lazily, on the first reaction
			displayReaction: (reaction) => this.#getService()?.receive(reaction),
		};
	}

	/**
	 * @param {Function|null} engineClass asked only while there is no call yet
	 */
	async loadExtension(engineClass = null)
	{
		if (this.#extension || !this.isAvailable(engineClass))
		{
			return this.#extension;
		}

		try
		{
			this.#extension = await BX.Runtime.loadExtension('call.component.reactions');
			this.#preloadQuickList();
		}
		catch (error)
		{
			// only the picker is lost: incoming reactions and the call do not depend on this bundle
			this.#log('Failed to load call.component.reactions', error);
		}

		return this.#extension;
	}

	// the window outlives a change of its call: a 1:1 call turning into a group one, or a call created after it
	syncButton()
	{
		return syncReactionsButton({
			getViewPort: this.#getViewPort,
			isAvailable: () => this.isAvailable(),
			loadExtension: () => this.loadExtension(),
		});
	}

	/**
	 * @param {{node: HTMLElement}} event payload of the view button click
	 */
	async onButtonClick({ node })
	{
		if (!this.isAvailable() || !this.#extension)
		{
			return;
		}

		// a first opening before the preload answer would show the seed and switch rows on the next one
		const needsQuickList = !this.#picker && this.#quickRow === null;

		// a second click while waiting would close the picker the first one opens
		if (needsQuickList && this.#waitingForQuickList)
		{
			return;
		}

		await openReactionsPicker({
			getViewPort: this.#getViewPort,
			waitForQuickList: needsQuickList
				? async () => {
					this.#waitingForQuickList = true;
					await this.#waitForQuickList();
					this.#waitingForQuickList = false;
				}
				: null,
			getPicker: () => this.#getPicker(node),
		});
	}

	destroyPicker()
	{
		this.#quickRow = this.#picker?.getQuickRow() ?? this.#quickRow;
		this.#recentReactions = this.#picker?.getRecentReactions() ?? this.#recentReactions;
		this.#picker?.destroy();
		this.#picker = null;
		this.#pickerBindElement = null;
	}

	// the picker and the feed live in the container of the view that is going away
	destroy()
	{
		this.destroyPicker();
		this.#service?.destroy();
		this.#service = null;
	}

	// flag, throttle and seed arrive with the call bootstrap
	#getSettings()
	{
		return Extension.getSettings('call.core')?.reactions ?? {};
	}

	#getPicker(bindElement)
	{
		const container = this.#getContainer();
		if (!Type.isDomNode(bindElement) || !container)
		{
			return null;
		}

		// the panel moves the button into the "more" popup, so a picker bound to a detached node is rebuilt
		if (this.#picker && this.#pickerBindElement === bindElement)
		{
			return this.#picker;
		}

		this.destroyPicker();

		const { ReactionsPicker } = this.#extension;
		this.#pickerBindElement = bindElement;
		this.#picker = new ReactionsPicker({
			bindElement,
			// root node of the call: anything mounted outside it disappears in native fullscreen
			targetContainer: container,
			seed: this.#quickRow ?? this.#getSettings().seed,
			recentReactions: this.#recentReactions,
			onSelect: (reactionId, source) => this.#send(reactionId, source),
			loadQuickList: () => this.#loadQuickList(),
			getFallbackFocusElement: () => this.#getViewPort()?.getButtonElement('more') ?? null,
		});

		return this.#picker;
	}

	#getService()
	{
		if (this.#service)
		{
			return this.#service;
		}

		const container = this.#getContainer();
		if (!this.#extension || !container)
		{
			return null;
		}

		const { ReactionsService } = this.#extension;
		this.#service = new ReactionsService({
			// The root node of the call, so the feed survives native fullscreen.
			container,
			settings: this.#getSettings(),
			getCurrentUserId: this.#getUserId,
			getUserModel: (userId) => this.#getViewPort()?.userRegistry?.get(userId) ?? null,
			sendToCall: (reactionId) => this.#getCall()?.sendReaction(reactionId),
			countUse: (reactionId, source) => this.#countUse(reactionId, source),
		});

		return this.#service;
	}

	/**
	 * @param {string} source which half of the picker the reaction came from (analytics c_element)
	 */
	#send(reactionId, source)
	{
		if (!Type.isFunction(this.#getCall()?.sendReaction))
		{
			return false;
		}

		return this.#getService()?.send(reactionId, source) === true;
	}

	// fire and forget: nothing on the screen waits for the answer
	#countUse(reactionId, source)
	{
		ajax.runAction('call.Reaction.use', {
			data: {
				reactionId,
				callUuid: this.#getCall()?.uuid ?? '',
				source,
			},
		}).catch(() => {});
	}

	/** Atomic server-side claim: only one client gets the single showing; a guest is refused. */
	#claimOnboarding()
	{
		return ajax.runAction('call.Reaction.claimOnboarding', {})
			.then((response) => response?.data?.allowed === true)
			.catch(() => false);
	}

	// so that the first opening already shows the personal row instead of switching to it
	#preloadQuickList()
	{
		this.#quickListPreload = this.#loadQuickList()
			.then((items) => {
				if (Type.isArrayFilled(items))
				{
					this.#quickRow ??= items;
				}
			})
			.catch(() => {});
	}

	// a hung request must not take the button away: the picker then opens with the seed
	#waitForQuickList()
	{
		if (!this.#quickListPreload)
		{
			return Promise.resolve();
		}

		return Promise.race([
			this.#quickListPreload,
			new Promise((resolve) => {
				setTimeout(resolve, QUICK_LIST_WAIT_MS);
			}),
		]);
	}

	// the server owns the quick row order
	#loadQuickList()
	{
		return ajax.runAction('call.Reaction.getQuickList', {})
			.then((response) => response?.data?.items ?? []);
	}
}
