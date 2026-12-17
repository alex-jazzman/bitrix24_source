/* global $Keys, $Values */
import { Event } from 'main.core';

import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { UserStatus, SoundType, SoundCategoryPreview, SoundTypeCategory, Settings, SoundCategory } from 'im.v2.const';
import { DesktopManager } from 'im.v2.lib.desktop';
import { CallManager } from 'im.v2.lib.call';

import { SoundPlayer, PlayResult } from './classes/sound-player';

const MAX_LEVEL = 100;
const SILENT_VOLUME = 0;
const MAX_VOLUME = 1;

const SOUND_FALLBACK_CHANNEL_NAME = 'im-sound-fallback';
const SOUND_FALLBACK_LOCK_PREFIX = 'im-sound-fallback:';
const SOUND_FALLBACK_HOLD_TIME = 10000;
const SOUND_CLAIM_LOCK_PREFIX = 'im-sound-claim:';
const SOUND_CLAIM_HOLD_TIME = 10000;
const SOUND_COOLDOWN_LOCK_PREFIX = 'im-sound-cooldown:';
const SOUND_COOLDOWN_HOLD_TIME = 2000;
const ACTIVE_BACKGROUND_TAB_DELAY = 250;
const ACTIVATED_TAB_LOCK_NAME = 'im-sound-activated-tab';
const USER_ACTIVATION_EVENTS = ['pointerdown', 'pointerup', 'keydown'];

type SoundCategoryItem = $Values<typeof SoundCategory>;
type SoundTypeKey = $Keys<typeof SoundType>;
type PlayRequest = {
	type: SoundTypeKey,
	claimKey?: string,
	cooldownKey?: SoundCategoryItem,
	isForced: boolean,
};
type PlayOnceOptions = {
	claimKey?: string,
	cooldownKey?: SoundCategoryItem,
};
type FallbackRequest = {
	claimKey: string,
	type: SoundTypeKey,
	isForced: boolean,
};
type LockInfo = {
	name: string,
	mode: 'exclusive' | 'shared',
	clientId: string,
};

export class SoundNotificationManager
{
	store: Store;
	desktopManager: DesktopManager;
	soundPlayer: SoundPlayer;
	callManager: CallManager;

	static instance: SoundNotificationManager | null = null;

	#isTabRegistered: boolean = false;
	#fallbackChannel: ?BroadcastChannel = null;

	static getInstance(): SoundNotificationManager
	{
		if (!this.instance)
		{
			const store = Core.getStore();
			const desktopManager = DesktopManager.getInstance();
			const callManager = CallManager.getInstance();
			const soundPlayer = new SoundPlayer();

			this.instance = new this(store, desktopManager, callManager, soundPlayer);
		}

		return this.instance;
	}

	constructor(store, desktopManager, callManager, soundPlayer)
	{
		this.store = store;
		this.desktopManager = desktopManager;
		this.soundPlayer = soundPlayer;
		this.callManager = callManager;
	}

	playOnce(type: SoundTypeKey, options: PlayOnceOptions = {})
	{
		this.#play({ ...options, type, isForced: false });
	}

	forcePlayOnce(type: SoundTypeKey, options: PlayOnceOptions = {})
	{
		this.#play({ ...options, type, isForced: true });
	}

	playLoop(type: SoundTypeKey, timeout: number = 5000, force = false)
	{
		if (this.#hasActiveCall() && !force)
		{
			return;
		}

		if (!this.#canPlayInContext())
		{
			return;
		}

		if (this.#isUserDnd() && !force)
		{
			return;
		}

		const volume = this.#getVolume(type);
		if (volume === SILENT_VOLUME)
		{
			return;
		}

		this.soundPlayer.playLoop(type, timeout, volume);
	}

	// A preview is a check the user asked for, not a notification: the context gates guard the
	// notifications, so the preview passes them and keeps only the volume of its levels.
	previewCategory(category: $Keys<typeof SoundCategoryPreview>)
	{
		const type = SoundCategoryPreview[category];

		const volume = this.#getVolume(type);
		if (volume === SILENT_VOLUME)
		{
			return;
		}

		this.soundPlayer.playSingle(type, volume);
	}

	stop(type: SoundTypeKey, skipBroadcast: boolean = false)
	{
		this.soundPlayer.stop(type, skipBroadcast);
	}

	registerTab(): void
	{
		if (this.#isTabRegistered || !this.#isLocksApiAvailable())
		{
			return;
		}

		this.#isTabRegistered = true;
		this.#listenFallbackRequests();

		if (this.#hasBeenActive())
		{
			this.#holdActivatedTabLock();

			return;
		}

		const onUserActivation = () => {
			if (!this.#hasBeenActive())
			{
				return;
			}

			USER_ACTIVATION_EVENTS.forEach((eventName) => {
				Event.unbind(window, eventName, onUserActivation, { capture: true });
			});
			this.#holdActivatedTabLock();
		};

		USER_ACTIVATION_EVENTS.forEach((eventName) => {
			Event.bind(window, eventName, onUserActivation, { capture: true });
		});
	}

	#listenFallbackRequests(): void
	{
		if (!window.BroadcastChannel)
		{
			return;
		}

		this.#fallbackChannel = new BroadcastChannel(SOUND_FALLBACK_CHANNEL_NAME);
		Event.bind(this.#fallbackChannel, 'message', (event) => {
			void this.#handleFallbackRequest(event.data);
		});
	}

	#canPlay({ type, isForced }: PlayRequest): boolean
	{
		return isForced ? this.#canForcePlayOnce(type) : this.#canPlayOnce(type);
	}

	#canPlayInContext(): boolean
	{
		return DesktopManager.isDesktop() || !this.desktopManager.isDesktopActive();
	}

	#hasBeenActive(): boolean
	{
		return navigator.userActivation?.hasBeenActive ?? true;
	}

	#holdActivatedTabLock(): void
	{
		navigator.locks
			.request(ACTIVATED_TAB_LOCK_NAME, { mode: 'shared' }, () => new Promise(() => {}))
			.catch(() => {});
	}

	async #hasActivatedTab(): Promise<boolean>
	{
		const held = await this.#getHeldLocks();

		return held.some((lock) => lock.name === ACTIVATED_TAB_LOCK_NAME);
	}

	#canPlayOnce(type: SoundTypeKey): boolean
	{
		return !this.#hasActiveCall()
			&& this.#canPlayInContext()
			&& !this.#isUserDnd()
			&& !this.#isSilent(type)
		;
	}

	#canForcePlayOnce(type: SoundTypeKey): boolean
	{
		return this.#canPlayInContext() && !this.#isSilent(type);
	}

	#isSilent(type: SoundTypeKey): boolean
	{
		return this.#getVolume(type) === SILENT_VOLUME;
	}

	#isUserDnd(): boolean
	{
		const status = this.store.getters['application/settings/get'](Settings.user.status);

		return status === UserStatus.dnd;
	}

	#play(request: PlayRequest): void
	{
		if (!this.#canPlay(request))
		{
			return;
		}

		if (!request.claimKey || !this.#isLocksApiAvailable())
		{
			void this.#playSingle(request.type);

			return;
		}

		void this.#playClaimed(request);
	}

	async #playClaimed(request: PlayRequest): Promise<void>
	{
		const { type, claimKey, cooldownKey, isForced } = request;
		const isClaimed = await this.#claim(claimKey);

		if (!isClaimed || !this.#canPlay(request))
		{
			return;
		}

		const isCooldownFree = await this.#takeCooldown(cooldownKey);
		if (!isCooldownFree && !isForced)
		{
			return;
		}

		const result = await this.#playSingle(type);
		if (result === PlayResult.blocked)
		{
			this.#requestFallback({ type, claimKey, isForced });
		}
	}

	#requestFallback(request: FallbackRequest): void
	{
		this.#fallbackChannel?.postMessage(request);
	}

	async #handleFallbackRequest(request: FallbackRequest): Promise<void>
	{
		const { claimKey, type, isForced } = request ?? {};
		if (!claimKey || !SoundType[type] || !this.#hasBeenActive())
		{
			return;
		}

		if (!this.#canPlay({ type, isForced }))
		{
			return;
		}

		try
		{
			const isTaken = await this.#requestLock(
				`${SOUND_FALLBACK_LOCK_PREFIX}${claimKey}`,
				SOUND_FALLBACK_HOLD_TIME,
			);
			if (!isTaken)
			{
				return;
			}
		}
		catch
		{
			return;
		}

		void this.#playSingle(type);
	}

	async #takeCooldown(cooldownKey: ?SoundCategoryItem): Promise<boolean>
	{
		if (!cooldownKey)
		{
			return true;
		}

		return this.#tryLock(`${SOUND_COOLDOWN_LOCK_PREFIX}${cooldownKey}`, SOUND_COOLDOWN_HOLD_TIME);
	}

	#playSingle(type: SoundTypeKey): Promise<string>
	{
		return this.soundPlayer.playSingle(type, this.#getVolume(type));
	}

	#isLocksApiAvailable(): boolean
	{
		return Boolean(navigator.locks?.request);
	}

	async #waitForTabPriority(): Promise<void>
	{
		if (document.hasFocus() || DesktopManager.isDesktop() || await this.#isOnlyActivatedTab())
		{
			return Promise.resolve();
		}

		return this.#wait(ACTIVE_BACKGROUND_TAB_DELAY);
	}

	async #isOnlyActivatedTab(): Promise<boolean>
	{
		const held = await this.#getHeldLocks();

		return held.filter((lock) => lock.name === ACTIVATED_TAB_LOCK_NAME).length <= 1;
	}

	async #getHeldLocks(): Promise<Array<LockInfo>>
	{
		try
		{
			const { held } = await navigator.locks.query();

			return held;
		}
		catch
		{
			return [];
		}
	}

	#wait(delay: number): Promise<void>
	{
		return new Promise((resolve) => {
			setTimeout(resolve, delay);
		});
	}

	async #claim(claimKey: string): Promise<boolean>
	{
		if (DesktopManager.isDesktop() || this.#hasBeenActive())
		{
			await this.#waitForTabPriority();
		}
		else if (await this.#hasActivatedTab())
		{
			return false;
		}

		return this.#tryLock(`${SOUND_CLAIM_LOCK_PREFIX}${claimKey}`, SOUND_CLAIM_HOLD_TIME);
	}

	#requestLock(lockName: string, holdTime: number): Promise<boolean>
	{
		return new Promise((resolve, reject) => {
			navigator.locks.request(lockName, { ifAvailable: true }, (lock) => {
				resolve(Boolean(lock));

				return lock ? this.#wait(holdTime) : null;
			}).catch(reject);
		});
	}

	async #tryLock(lockName: string, holdTime: number): Promise<boolean>
	{
		try
		{
			return await this.#requestLock(lockName, holdTime);
		}
		catch
		{
			return true;
		}
	}

	#hasActiveCall(): boolean
	{
		return this.callManager.hasCurrentCall();
	}

	#getVolume(type: SoundTypeKey): number
	{
		if (this.#isSoundMuted())
		{
			return SILENT_VOLUME;
		}

		const generalLevel = this.#getLevel(Settings.sound.general);
		const categoryLevel = this.#getLevel(Settings.sound[SoundTypeCategory[type]]);
		const volume = ((generalLevel / MAX_LEVEL) * (categoryLevel / MAX_LEVEL)) ** 2;

		return Math.min(Math.max(volume, SILENT_VOLUME), MAX_VOLUME);
	}

	#isSoundMuted(): boolean
	{
		return this.store.getters['application/settings/get'](Settings.sound.muted) === true;
	}

	#getLevel(settingName: string): number
	{
		return this.store.getters['application/settings/get'](settingName);
	}
}
