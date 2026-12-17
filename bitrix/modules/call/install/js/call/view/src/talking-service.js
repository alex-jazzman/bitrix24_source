import { TalkingPopup } from './talking-popup';

export class TalkingService
{
	constructor(config)
	{
		this.hasQueue = this.hasQueue.bind(this);
		this.refreshQueue = this.refreshQueue.bind(this);
		this.watchTalking = this.watchTalking.bind(this);
		this.deleteFromQueue = this.deleteFromQueue.bind(this);
		this.updateQueue = this.updateQueue.bind(this);
		this.showPopup = this.showPopup.bind(this);
		this.hidePopup = this.hidePopup.bind(this);

		this.root = config?.root ?? null;
		this.users = {};
		this.activeId = null;
		this.queue = [];
	}

	init(config)
	{
		this.root = config?.root ?? null;
	}

	hasQueue()
	{
		return this.queue.length > 0;
	}

	refreshQueue()
	{
		if (this.hasQueue())
		{
			this.updateQueue();
		}
	}

	watchTalking(event)
	{
		const eventData = event.data;

		const userId = BX.prop.getInteger(eventData.user.data, 'id', 0);

		if (userId < 1)
		{
			return;
		}

		if (eventData.fieldName === 'talking')
		{
			if (eventData.newValue && !eventData.user.isConnected)
			{
				return;
			}

			this.updateQueue({ user: eventData.user.data, isUserTalking: eventData.newValue });
		}
		else if (eventData.fieldName === 'order')
		{
			this.refreshQueue();
		}
	}

	deleteFromQueue(userId)
	{
		const index = this.queue.indexOf(userId);
		if (index > -1)
		{
			this.queue.splice(index, 1);
			delete this.users[userId];
		}
	}

	#addToQueue(user)
	{
		if (!this.users[user.id])
		{
			this.queue.push(user.id);
			this.users[user.id] = user;
		}
	}

	#isTalking(userId)
	{
		return this.users[userId]?.talking === true;
	}

	#hasCard(userId)
	{
		return Boolean(this.root?.querySelector(`.bx-messenger-videocall-user[data-user-id="${userId}"]`));
	}

	// A queue record is valid only while the participant still talks: the delayed close that used to
	// carry the cleanup belongs to one updateQueue call and is lost when the next one interrupts it.
	#dropSilentUsers()
	{
		this.queue
			.filter((userId) => !this.#isTalking(userId))
			.forEach((userId) => this.deleteFromQueue(userId));
	}

	// The first queued participant who talks off screen, apart from the active one and the one who has
	// just gone silent.
	#findOffScreenSpeaker(mutedUserId)
	{
		return this.queue.find((userId) => {
			const isOtherSpeaker = userId !== mutedUserId && userId !== this.activeId && this.#isTalking(userId);

			return isOtherSpeaker && !this.#hasCard(userId);
		}) ?? null;
	}

	updateQueue(config)
	{
		this.#dropSilentUsers();

		const user = config?.user;
		const isUserTalking = Boolean(user && config.isUserTalking);
		const mutedUserId = isUserTalking ? null : user?.id;
		if (isUserTalking)
		{
			this.#addToQueue(user);
		}

		const popupClosing = Boolean(this.talkingPopup?.closingTimeout);
		const userTalkAgain = isUserTalking && user.id === this.activeId && popupClosing;
		const activeUserSilent = !this.#isTalking(this.activeId);
		const canPopupClose = !this.activeId || this.#hasCard(this.activeId)
			|| mutedUserId === this.activeId || (activeUserSilent && !popupClosing);

		let newActiveId = null;

		// A silent activeId opens the scan below too, so the popup can pass to somebody who really talks
		// even while its close is already running. `!popupClosing` sits on the silence alone: once that
		// close runs, silence no longer opens canPopupClose, while a returned card or an explicit mute do.
		if (canPopupClose || activeUserSilent)
		{
			newActiveId = this.#findOffScreenSpeaker(mutedUserId);
		}
		else if (!userTalkAgain)
		{
			return;
		}

		if (this.activeId && !newActiveId && canPopupClose)
		{
			this.hidePopup(this.activeId !== mutedUserId, () => {
				this.activeId = null;
			});
		}
		else if (newActiveId)
		{
			this.showPopup(this.users[newActiveId]);
			this.activeId = newActiveId;
		}
		else if (userTalkAgain)
		{
			this.showPopup(this.users[user.id]);
		}
	}

	showPopup(user)
	{
		if (!this.talkingPopup)
		{
			this.talkingPopup = new TalkingPopup({
				bindElement: document.body,
				targetContainer: this.root,
				content: user,
			});
		}
		else if (this.talkingPopup && this.activeId !== user.id)
		{
			this.talkingPopup.setContent(user);
		}

		this.talkingPopup.show();
	}

	hidePopup(isForce, callback)
	{
		if (!this.talkingPopup)
		{
			return;
		}

		this.talkingPopup.closeWithDelay(isForce, callback);
	}

	destroy()
	{
		this.hidePopup(true);
		this.talkingPopup?.destroy();
		this.users = {};
		this.activeId = null;
		this.queue = [];
	}
}
