/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_desktop, im_v2_lib_call, main_core_events) {
	'use strict';

	/* global $Keys */
	const MAX_VOLUME$1 = 1;
	const PlayResult = Object.freeze({
		played: 'played',
		blocked: 'blocked',
		interrupted: 'interrupted'
	});
	const SoundFile = {
		[im_v2_const.SoundType.reminder]: '/bitrix/js/im/audio/reminder.mp3',
		[im_v2_const.SoundType.newMessage1]: '/bitrix/js/im/audio/new-message-1.mp3',
		[im_v2_const.SoundType.newMessage2]: '/bitrix/js/im/audio/new-message-2.mp3',
		[im_v2_const.SoundType.send]: '/bitrix/js/im/audio/send.mp3',
		[im_v2_const.SoundType.dialtone]: '/bitrix/js/im/audio/video-dialtone.mp3',
		[im_v2_const.SoundType.ringtone]: '/bitrix/js/im/audio/video-ringtone.mp3',
		[im_v2_const.SoundType.ringtoneModern]: '/bitrix/js/im/audio/video-ringtone-modern.mp3?v2',
		[im_v2_const.SoundType.start]: '/bitrix/js/im/audio/video-start.mp3',
		[im_v2_const.SoundType.stop]: '/bitrix/js/im/audio/video-stop.mp3',
		[im_v2_const.SoundType.error]: '/bitrix/js/im/audio/video-error.mp3'
	};
	class SoundPlayer {
		static syncEvent = 'im-sound-stop';
		#currentPlayingSound;
		#loopTimers = {};
		constructor() {
			main_core_events.EventEmitter.subscribe('onLocalStorageSet', event => {
				const [changedLocalStorageData] = event.getData();
				if (changedLocalStorageData.key !== SoundPlayer.syncEvent) {
					return;
				}
				this.stop(changedLocalStorageData.value.soundType, true);
			});
		}
		async playSingle(type, volume = MAX_VOLUME$1) {
			if (this.#currentPlayingSound) {
				this.stop(type);
			}
			this.#notifyOtherTabs(type);
			const sound = new Audio(SoundFile[type]);
			sound.volume = volume;
			this.#currentPlayingSound = sound;
			return sound.play().then(() => PlayResult.played).catch(error => {
				if (this.#currentPlayingSound === sound) {
					this.#currentPlayingSound = null;
				}
				return error?.name === 'NotAllowedError' ? PlayResult.blocked : PlayResult.interrupted;
			});
		}
		playLoop(type, timeout = 5000, volume = MAX_VOLUME$1) {
			if (this.#currentPlayingSound) {
				this.stop(type);
			}
			this.playSingle(type, volume);
			this.#loopTimers[type] = setTimeout(() => {
				this.playLoop(type, timeout, volume);
			}, timeout);
		}
		stop(type, skip = false) {
			if (!skip) {
				this.#notifyOtherTabs(type);
			}
			if (this.#loopTimers[type]) {
				clearTimeout(this.#loopTimers[type]);
			}
			if (!this.#currentPlayingSound) {
				return;
			}
			if (!this.#currentPlayingSound.src.endsWith(SoundFile[type])) {
				return;
			}
			this.#currentPlayingSound.pause();
			this.#currentPlayingSound.currentTime = 0;
			this.#currentPlayingSound = null;
		}
		#notifyOtherTabs(soundType) {
			const localStorageTtl = 1;
			BX.localStorage.set(SoundPlayer.syncEvent, {
				soundType
			}, localStorageTtl);
		}
	}

	/* global $Keys, $Values */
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
	class SoundNotificationManager {
		static instance = null;
		#isTabRegistered = false;
		#fallbackChannel = null;
		static getInstance() {
			if (!this.instance) {
				const store = im_v2_application_core.Core.getStore();
				const desktopManager = im_v2_lib_desktop.DesktopManager.getInstance();
				const callManager = im_v2_lib_call.CallManager.getInstance();
				const soundPlayer = new SoundPlayer();
				this.instance = new this(store, desktopManager, callManager, soundPlayer);
			}
			return this.instance;
		}
		constructor(store, desktopManager, callManager, soundPlayer) {
			this.store = store;
			this.desktopManager = desktopManager;
			this.soundPlayer = soundPlayer;
			this.callManager = callManager;
		}
		playOnce(type, options = {}) {
			this.#play({
				...options,
				type,
				isForced: false
			});
		}
		forcePlayOnce(type, options = {}) {
			this.#play({
				...options,
				type,
				isForced: true
			});
		}
		playLoop(type, timeout = 5000, force = false) {
			if (this.#hasActiveCall() && !force) {
				return;
			}
			if (!this.#canPlayInContext()) {
				return;
			}
			if (this.#isUserDnd() && !force) {
				return;
			}
			const volume = this.#getVolume(type);
			if (volume === SILENT_VOLUME) {
				return;
			}
			this.soundPlayer.playLoop(type, timeout, volume);
		}

		// A preview is a check the user asked for, not a notification: the context gates guard the
		// notifications, so the preview passes them and keeps only the volume of its levels.
		previewCategory(category) {
			const type = im_v2_const.SoundCategoryPreview[category];
			const volume = this.#getVolume(type);
			if (volume === SILENT_VOLUME) {
				return;
			}
			this.soundPlayer.playSingle(type, volume);
		}
		stop(type, skipBroadcast = false) {
			this.soundPlayer.stop(type, skipBroadcast);
		}
		registerTab() {
			if (this.#isTabRegistered || !this.#isLocksApiAvailable()) {
				return;
			}
			this.#isTabRegistered = true;
			this.#listenFallbackRequests();
			if (this.#hasBeenActive()) {
				this.#holdActivatedTabLock();
				return;
			}
			const onUserActivation = () => {
				if (!this.#hasBeenActive()) {
					return;
				}
				USER_ACTIVATION_EVENTS.forEach(eventName => {
					main_core.Event.unbind(window, eventName, onUserActivation, {
						capture: true
					});
				});
				this.#holdActivatedTabLock();
			};
			USER_ACTIVATION_EVENTS.forEach(eventName => {
				main_core.Event.bind(window, eventName, onUserActivation, {
					capture: true
				});
			});
		}
		#listenFallbackRequests() {
			if (!window.BroadcastChannel) {
				return;
			}
			this.#fallbackChannel = new BroadcastChannel(SOUND_FALLBACK_CHANNEL_NAME);
			main_core.Event.bind(this.#fallbackChannel, 'message', event => {
				void this.#handleFallbackRequest(event.data);
			});
		}
		#canPlay({
			type,
			isForced
		}) {
			return isForced ? this.#canForcePlayOnce(type) : this.#canPlayOnce(type);
		}
		#canPlayInContext() {
			return im_v2_lib_desktop.DesktopManager.isDesktop() || !this.desktopManager.isDesktopActive();
		}
		#hasBeenActive() {
			return navigator.userActivation?.hasBeenActive ?? true;
		}
		#holdActivatedTabLock() {
			navigator.locks.request(ACTIVATED_TAB_LOCK_NAME, {
				mode: 'shared'
			}, () => new Promise(() => {})).catch(() => {});
		}
		async #hasActivatedTab() {
			const held = await this.#getHeldLocks();
			return held.some(lock => lock.name === ACTIVATED_TAB_LOCK_NAME);
		}
		#canPlayOnce(type) {
			return !this.#hasActiveCall() && this.#canPlayInContext() && !this.#isUserDnd() && !this.#isSilent(type);
		}
		#canForcePlayOnce(type) {
			return this.#canPlayInContext() && !this.#isSilent(type);
		}
		#isSilent(type) {
			return this.#getVolume(type) === SILENT_VOLUME;
		}
		#isUserDnd() {
			const status = this.store.getters['application/settings/get'](im_v2_const.Settings.user.status);
			return status === im_v2_const.UserStatus.dnd;
		}
		#play(request) {
			if (!this.#canPlay(request)) {
				return;
			}
			if (!request.claimKey || !this.#isLocksApiAvailable()) {
				void this.#playSingle(request.type);
				return;
			}
			void this.#playClaimed(request);
		}
		async #playClaimed(request) {
			const {
				type,
				claimKey,
				cooldownKey,
				isForced
			} = request;
			const isClaimed = await this.#claim(claimKey);
			if (!isClaimed || !this.#canPlay(request)) {
				return;
			}
			const isCooldownFree = await this.#takeCooldown(cooldownKey);
			if (!isCooldownFree && !isForced) {
				return;
			}
			const result = await this.#playSingle(type);
			if (result === PlayResult.blocked) {
				this.#requestFallback({
					type,
					claimKey,
					isForced
				});
			}
		}
		#requestFallback(request) {
			this.#fallbackChannel?.postMessage(request);
		}
		async #handleFallbackRequest(request) {
			const {
				claimKey,
				type,
				isForced
			} = request ?? {};
			if (!claimKey || !im_v2_const.SoundType[type] || !this.#hasBeenActive()) {
				return;
			}
			if (!this.#canPlay({
				type,
				isForced
			})) {
				return;
			}
			try {
				const isTaken = await this.#requestLock(`${SOUND_FALLBACK_LOCK_PREFIX}${claimKey}`, SOUND_FALLBACK_HOLD_TIME);
				if (!isTaken) {
					return;
				}
			} catch {
				return;
			}
			void this.#playSingle(type);
		}
		async #takeCooldown(cooldownKey) {
			if (!cooldownKey) {
				return true;
			}
			return this.#tryLock(`${SOUND_COOLDOWN_LOCK_PREFIX}${cooldownKey}`, SOUND_COOLDOWN_HOLD_TIME);
		}
		#playSingle(type) {
			return this.soundPlayer.playSingle(type, this.#getVolume(type));
		}
		#isLocksApiAvailable() {
			return Boolean(navigator.locks?.request);
		}
		async #waitForTabPriority() {
			if (document.hasFocus() || im_v2_lib_desktop.DesktopManager.isDesktop() || (await this.#isOnlyActivatedTab())) {
				return Promise.resolve();
			}
			return this.#wait(ACTIVE_BACKGROUND_TAB_DELAY);
		}
		async #isOnlyActivatedTab() {
			const held = await this.#getHeldLocks();
			return held.filter(lock => lock.name === ACTIVATED_TAB_LOCK_NAME).length <= 1;
		}
		async #getHeldLocks() {
			try {
				const {
					held
				} = await navigator.locks.query();
				return held;
			} catch {
				return [];
			}
		}
		#wait(delay) {
			return new Promise(resolve => {
				setTimeout(resolve, delay);
			});
		}
		async #claim(claimKey) {
			if (im_v2_lib_desktop.DesktopManager.isDesktop() || this.#hasBeenActive()) {
				await this.#waitForTabPriority();
			} else if (await this.#hasActivatedTab()) {
				return false;
			}
			return this.#tryLock(`${SOUND_CLAIM_LOCK_PREFIX}${claimKey}`, SOUND_CLAIM_HOLD_TIME);
		}
		#requestLock(lockName, holdTime) {
			return new Promise((resolve, reject) => {
				navigator.locks.request(lockName, {
					ifAvailable: true
				}, lock => {
					resolve(Boolean(lock));
					return lock ? this.#wait(holdTime) : null;
				}).catch(reject);
			});
		}
		async #tryLock(lockName, holdTime) {
			try {
				return await this.#requestLock(lockName, holdTime);
			} catch {
				return true;
			}
		}
		#hasActiveCall() {
			return this.callManager.hasCurrentCall();
		}
		#getVolume(type) {
			if (this.#isSoundMuted()) {
				return SILENT_VOLUME;
			}
			const generalLevel = this.#getLevel(im_v2_const.Settings.sound.general);
			const categoryLevel = this.#getLevel(im_v2_const.Settings.sound[im_v2_const.SoundTypeCategory[type]]);
			const volume = (generalLevel / MAX_LEVEL * (categoryLevel / MAX_LEVEL)) ** 2;
			return Math.min(Math.max(volume, SILENT_VOLUME), MAX_VOLUME);
		}
		#isSoundMuted() {
			return this.store.getters['application/settings/get'](im_v2_const.Settings.sound.muted) === true;
		}
		#getLevel(settingName) {
			return this.store.getters['application/settings/get'](settingName);
		}
	}

	exports.SoundNotificationManager = SoundNotificationManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Event);
//# sourceMappingURL=sound-notification-manager.bundle.js.map
