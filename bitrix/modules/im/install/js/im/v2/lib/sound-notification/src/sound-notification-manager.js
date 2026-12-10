/* global $Keys */
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { UserStatus, SoundType, SoundCategoryPreview, SoundTypeCategory, Settings } from 'im.v2.const';
import { DesktopManager } from 'im.v2.lib.desktop';
import { CallManager } from 'im.v2.lib.call';

import { SoundPlayer } from './classes/sound-player';

const MAX_LEVEL = 100;
const SILENT_VOLUME = 0;
const MAX_VOLUME = 1;

export class SoundNotificationManager
{
	store: Store;
	desktopManager: DesktopManager;
	soundPlayer: SoundPlayer;
	callManager: CallManager;

	static instance: SoundNotificationManager | null = null;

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

	playOnce(type: $Keys<typeof SoundType>)
	{
		if (this.#hasActiveCall() || !this.#canPlayInContext())
		{
			return;
		}

		if (this.#isUserDnd())
		{
			return;
		}

		const volume = this.#getVolume(type);
		if (volume === SILENT_VOLUME)
		{
			return;
		}

		this.soundPlayer.playSingle(type, volume);
	}

	forcePlayOnce(type: $Keys<typeof SoundType>)
	{
		if (!this.#canPlayInContext())
		{
			return;
		}

		const volume = this.#getVolume(type);
		if (volume === SILENT_VOLUME)
		{
			return;
		}

		this.soundPlayer.playSingle(type, volume);
	}

	playLoop(type: $Keys<typeof SoundType>, timeout: number = 5000, force = false)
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

	stop(type: $Keys<typeof SoundType>, skipBroadcast: boolean = false)
	{
		this.soundPlayer.stop(type, skipBroadcast);
	}

	#canPlayInContext(): boolean
	{
		return DesktopManager.isDesktop() || !this.desktopManager.isDesktopActive();
	}

	#isUserDnd(): boolean
	{
		const status = this.store.getters['application/settings/get'](Settings.user.status);

		return status === UserStatus.dnd;
	}

	#hasActiveCall(): boolean
	{
		return this.callManager.hasCurrentCall();
	}

	#getVolume(type: $Keys<typeof SoundType>): number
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
