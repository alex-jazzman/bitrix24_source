/**
 * @module call/calls/ringtone
 */
jn.define('call/calls/ringtone', (require, exports, module) => {
	const { AudioPlayer } = require('native/media');
	const { Filesystem } = require('native/filesystem');

	// The portal path of the ringtone and the module version come from the server side, see extension.php.
	const ringtoneExtensionData = (jnExtensionData ? jnExtensionData.get('call:calls/ringtone') : null) || {};

	const PLATFORM_IOS = 'ios';
	const PLATFORM_ANDROID = 'android';

	// Builds in which the native player learned to respect the device silent mode.
	const RINGTONE_VERSION_IOS = '5.6.350';
	const RINGTONE_VERSION_ANDROID = '5.21.0';

	const VERSION_SEGMENT_COUNT = 3;
	const VERSION_SEGMENT_PATTERN = /^\d+$/;

	/**
	 * A dedicated identifier is mandatory, not desirable: on Android native controllers are cached by
	 * it, so two players sharing a value sit on the same native instance and overwrite each other's
	 * track, speed and proximity sensor setup while both receive the events.
	 */
	const RINGTONE_PLAYER_ID = 'call/calls/ringtone';

	// The legacy branch keeps the call exactly as the controller makes it today.
	const LEGACY_SOUND_CODE = 'call_incoming';
	const LEGACY_REPEAT_COUNT = 10;

	/**
	 * The local flag that switches the iOS player implementation: while it is on, the native manager
	 * keeps a single player slot per process and a second instance would fight the first one.
	 */
	const NATIVE_PLAYER_V2_FLAG = 'audioplayer_api_v1';

	// The branch decision may be postponed by this much, no more: the most frequent case - the
	// application woken by an incoming push - would go legacy every time without the window.
	const RINGTONE_READY_WAIT_MS = 300;

	// Budget of a single preparation step. Neither the download nor the readiness has a native timeout
	// of its own (on iOS a stuck preparation reports neither readiness nor an error), so the step is
	// bounded from the JS side. The bound covers the JS wait and nothing more: a native side holding
	// the JS thread cannot be interrupted by a timer, and a measured iOS preparation against an
	// unreachable address took 60.1 s in spite of this budget. What keeps the ringtone itself from
	// waiting that long is the readiness window of play(). The abandoned download is not cancelled: it
	// still lands in the native cache and the next application start picks it up.
	const RINGTONE_PREPARE_TIMEOUT_MS = 15000;

	/**
	 * Upper bound of the ringing itself. The "before" duration was measured and is 30 s: the sound is
	 * ended by the client side auto decline (scheduleIncomingCallHiding, 30000 ms), not by the rounds
	 * running out and not by a server timeout - the track lasts 30.04 s, so a second round never
	 * starts. The value is settled at 90 s and stays above both that window and the one in which a
	 * repeated incoming call is ignored (35 s): the timer is a safety net for the case when the usual
	 * stop points did not fire, and it must never become the thing that trims the ringtone.
	 */
	const RINGTONE_MAX_DURATION_MS = 90000;

	/**
	 * ALG-03. How long the facade waits for the proof that the track really started moving after the
	 * player accepted play(). The proof is a position update, and its cadence is native: 100 ms on
	 * Android, 1 s on iOS, where the observer additionally fires the moment the playback starts. The
	 * budget is twice the slower cadence - late enough not to punish a player that merely reports
	 * slowly, early enough for the fallback to still be a ringtone rather than a late apology.
	 *
	 * A silenced device is not a silent player: with the volume at zero (Android) or under the ambient
	 * audio category (iOS) the track still moves and still reports its position, so the probe measures
	 * "the player is going", not "the sound is audible", and leaves the respected silent mode alone.
	 */
	const RINGTONE_PLAYBACK_PROBE_MS = 2000;

	/**
	 * ALG-04. How many times the facade may build a new own player in place of one that stopped
	 * sounding. The limit is not about the price of a single rebuild - measured at 80 ms on a local
	 * copy - but about the native instances left behind: the abandoned one can be released on Android
	 * and cannot on iOS, whose player contract has no release at all. The counter is reset by the
	 * proof that the sound really went, so a device that replaces the player once per call never
	 * reaches the limit, while a device where the rebuild does not help stops after the third one and
	 * keeps the legacy sound.
	 */
	const RINGTONE_RECREATE_LIMIT = 3;

	const RingtoneBranch = Object.freeze({
		NEW: 'NEW',
		LEGACY: 'LEGACY',
		WAIT: 'WAIT',
	});

	/**
	 * The extension can be loaded before the calls component creates the CallUtil global,
	 * so the logger is resolved on every call instead of being captured once.
	 *
	 * @param {...*} args
	 */
	function log(...args)
	{
		window.CallUtil?.log('Ringtone:', ...args);
	}

	/**
	 * @param {...*} args
	 */
	function logError(...args)
	{
		window.CallUtil?.error('Ringtone:', ...args);
	}

	/**
	 * @param {string} platform
	 * @returns {?string} null for an unknown platform
	 */
	function getMinAppVersion(platform)
	{
		if (platform === PLATFORM_IOS)
		{
			return RINGTONE_VERSION_IOS;
		}

		if (platform === PLATFORM_ANDROID)
		{
			return RINGTONE_VERSION_ANDROID;
		}

		return null;
	}

	/**
	 * Splits a version string into numeric segments. Everything after the first space is a build
	 * suffix appended by the build type ("5.22.0 (4199) beta") and carries no version information.
	 *
	 * @param {string} version
	 * @returns {?number[]} null when the string is not a version at all
	 */
	function parseVersion(version)
	{
		if (typeof version !== 'string')
		{
			return null;
		}

		const segments = version.trim().split(' ')[0].split('.');
		if (segments.length > VERSION_SEGMENT_COUNT)
		{
			return null;
		}

		const parsed = [];
		for (const segment of segments)
		{
			if (!VERSION_SEGMENT_PATTERN.test(segment))
			{
				return null;
			}

			parsed.push(Number(segment));
		}

		while (parsed.length < VERSION_SEGMENT_COUNT)
		{
			parsed.push(0);
		}

		return parsed;
	}

	/**
	 * Tells whether the application build is new enough for the silent-mode aware player.
	 * Pure by design: the globals are read by the caller, otherwise the check is untestable.
	 *
	 * Segments are compared one by one on purpose - folding a version into a single number
	 * (major * 1e6 + minor * 1e3 + patch) overflows on a patch of 1000 and above.
	 *
	 * @param {string} platform lower case, as returned by Application.getPlatform()
	 * @param {string} appVersion raw string, as returned by Application.getAppVersion()
	 * @returns {boolean} an unreadable version counts as "below the threshold": the feature stays off
	 */
	function isAppVersionSupported(platform, appVersion)
	{
		const minVersion = parseVersion(getMinAppVersion(platform));
		const version = parseVersion(appVersion);
		if (minVersion === null || version === null)
		{
			return false;
		}

		for (let index = 0; index < VERSION_SEGMENT_COUNT; index++)
		{
			if (version[index] !== minVersion[index])
			{
				return version[index] > minVersion[index];
			}
		}

		return true;
	}

	/**
	 * Races a promise with a timer: the native download has no total timeout of its own, and a stuck
	 * preparation on iOS reports nothing at all. The race bounds the JS wait only - while the native
	 * side keeps the JS thread the timer does not fire, and the step lasts as long as that side takes.
	 *
	 * @param {Promise<*>} promise
	 * @param {number} timeoutMs
	 * @returns {Promise<*>} null when the timer wins; rejects with the original error
	 */
	function withTimeout(promise, timeoutMs)
	{
		return new Promise((resolve, reject) => {
			const timeout = setTimeout(() => resolve(null), timeoutMs);

			Promise.resolve(promise).then(
				(result) => {
					clearTimeout(timeout);
					resolve(result);
				},
				(error) => {
					clearTimeout(timeout);
					reject(error);
				},
			);
		});
	}

	/**
	 * The native download deduplicates by the url and its cache key does not include the module
	 * version, so the version has to be a part of the url: with a constant path an updated ringtone
	 * would never reach a device that already downloaded the old one.
	 *
	 * The path itself arrives from the server side, so that it keeps a single origin together with the
	 * module version - see extension.php.
	 *
	 * @returns {?string} null when the path did not arrive from the server side
	 */
	function buildRingtoneUrl()
	{
		const path = ringtoneExtensionData.RINGTONE_PATH;
		if (!path)
		{
			logError('the ringtone path did not arrive from the server side, there is no source to play');

			return null;
		}

		const url = `${currentDomain}${path}`;
		const moduleVersion = ringtoneExtensionData.MODULE_VERSION;
		if (!moduleVersion)
		{
			log('module version is unknown, the url carries no version: an updated ringtone will not reach devices holding the old copy');

			return url;
		}

		return `${url}?v=${encodeURIComponent(moduleVersion)}`;
	}

	/**
	 * The flag is read lazily and defensively: the whole calls layer must not break on a build where
	 * the feature flag api does not exist yet, and a flag that cannot be read is exactly the default
	 * configuration - the one with independent player instances.
	 *
	 * @returns {boolean}
	 */
	function isNativePlayerV2Enabled()
	{
		try
		{
			const { feature } = require('native/feature');

			return feature.isFeatureEnabled(NATIVE_PLAYER_V2_FLAG) === true;
		}
		catch (error)
		{
			log('feature flag api is unavailable, the player instances are treated as independent', error);

			return false;
		}
	}

	/**
	 * Whether an own player instance is free of the legacy one. Pure, see ALG-01.
	 *
	 * Android has no player implementation branching at all, so applying the condition there would
	 * turn the feature off for no reason.
	 *
	 * @param {RingtoneBranchState} state
	 * @returns {boolean}
	 */
	function hasIndependentPlayers(state)
	{
		if (state.platform !== PLATFORM_IOS)
		{
			return true;
		}

		return !state.isNativePlayerV2Enabled;
	}

	/**
	 * Whether the new branch is reachable on this build at all. Both conditions belong to the
	 * application and do not change within a run, so the same predicate gates the preparation: a
	 * player that will never be asked to sound is not worth a download and a native instance.
	 *
	 * @param {RingtoneBranchState} state
	 * @returns {boolean}
	 */
	function isNewBranchAvailable(state)
	{
		return state.isVersionSupported && hasIndependentPlayers(state);
	}

	/**
	 * Picks the playback branch out of the collected state (ALG-01). Pure by design: the state is
	 * assembled by the caller, otherwise the decision table is untestable.
	 *
	 * @param {RingtoneBranchState} state
	 * @returns {string} RingtoneBranch value; WAIT means "not a decision yet"
	 */
	function selectBranch(state)
	{
		if (state.branch !== null && state.branch !== undefined)
		{
			return state.branch;
		}

		if (!isNewBranchAvailable(state))
		{
			return RingtoneBranch.LEGACY;
		}

		if (state.isPlayerReady)
		{
			return RingtoneBranch.NEW;
		}

		if (state.isPreparePending)
		{
			return RingtoneBranch.WAIT;
		}

		return RingtoneBranch.LEGACY;
	}

	/**
	 * Without the reason in the log a manual check degrades into "the sound seems to play".
	 *
	 * @param {RingtoneBranchState} state
	 * @returns {string}
	 */
	function describeBranchState(state)
	{
		return `version supported: ${state.isVersionSupported}`
			+ `, independent players: ${hasIndependentPlayers(state)}`
			+ `, player ready: ${state.isPlayerReady}`
			+ `, preparation pending: ${state.isPreparePending}`;
	}

	/**
	 * Incoming call ringtone facade.
	 *
	 * Owns its own audio player and knows nothing about the call itself: the only channel to the
	 * call lifecycle is the `canPlay` predicate supplied by the owner, which is asked before every
	 * start of the sound, the repeat included.
	 *
	 * @class Ringtone
	 */
	class Ringtone
	{
		/**
		 * @param {object} [options]
		 * @param {function(object): object} [options.playerFactory] builds the own player; replaceable in tests,
		 *   since require('native/media') has nothing to substitute it with
		 * @param {function(string): Promise<string>} [options.downloader] downloads the ringtone by url
		 *   and resolves with a local path
		 * @param {function(): boolean} [options.canPlay] "the call is still in a stage where the ringtone fits"
		 */
		constructor({ playerFactory, downloader, canPlay } = {})
		{
			this.playerFactory = playerFactory ?? ((playerOptions) => new AudioPlayer(playerOptions));
			this.downloader = downloader ?? ((url) => Filesystem.downloadFile(url));
			this.canPlay = canPlay ?? (() => true);

			this.player = null;
			this.isPlayerReady = false;
			this.isPlayerBroken = false;
			this.branch = null;
			this.isStartRequested = false;
			this.watchdogTimeout = null;
			this.playbackProbeTimeout = null;
			this.readyWaitTimeout = null;
			this.readyWaitCancel = null;
			this.readyWaiters = new Set();
			this.preparation = null;
			this.isPreparePending = false;

			// The address the own player was built from; see createPlayer().
			this.source = null;
			this.recreateAttempts = 0;
			this.isRecreatePending = false;
		}

		/**
		 * Resolves the ringtone source and drives the own player to the ready state.
		 * Idempotent and never rejects: a failed preparation only means the facade keeps the legacy sound.
		 *
		 * The returned promise is the observable completion signal; while it is unsettled the branch
		 * selection is allowed to wait for the readiness instead of falling back right away.
		 *
		 * @returns {Promise<void>}
		 */
		async prepare()
		{
			// One pass per facade: the player is long living and what it loaded survives in the native
			// cache across restarts, so there is nothing to redo. A pass that failed is not retried
			// either - the owner calls prepare() once at the layer start, and a device that stayed
			// without the sound simply keeps the legacy one until the next application start.
			if (this.preparation === null)
			{
				this.preparation = this.runPreparation();
			}

			return this.preparation;
		}

		/**
		 * Picks the playback branch once per call and starts the sound. May postpone the start until
		 * the player readiness window expires.
		 *
		 * A repeated call within the same call is ignored while the facade sounds by itself (TPL-01), and
		 * not only because the decision is already taken: restarting the new path would arm the duration
		 * watchdog anew, and the watchdog is the safety net for the case when the usual stop points did
		 * not fire - a second invitation of the same call must not be able to push its limit further
		 * away. Re-entering the readiness window is just as wrong: the open window would be closed and
		 * reopened, stretching the postponed start over a second full interval.
		 *
		 * Hence the mark covers exactly those two branches and is taken off the moment the sound is
		 * handed over to the legacy player. Both reasons above are reasons of the own player, the legacy
		 * one has neither: it counts its rounds natively, goes quiet by itself and never had such a mark
		 * before this facade existed. Held there, the mark would have nothing in JS left to take it off -
		 * a repeated legacy round is the price, and it is the behaviour of the build without the facade.
		 * Otherwise the mark is dropped by stop(), so the next call starts from a clean slate.
		 */
		play()
		{
			if (this.isStartRequested)
			{
				log('the ringtone has already been started for this call, the repeated request is ignored');

				return;
			}

			if (!this.canPlay())
			{
				log('the call no longer needs the ringtone, nothing is started');

				return;
			}

			// ALG-04, in front of the decision and not after it: a player that cannot sound any more
			// would otherwise take the new branch and spend the probe budget on proving it once again.
			let state = this.collectBranchState();
			if (isNewBranchAvailable(state) && this.needsRecovery())
			{
				if (!this.recreatePlayer())
				{
					// The rebuild was refused, so the player of this call is still the one that cannot
					// sound. Its readiness is dropped for the decision to see that: kept, it would send
					// the call to the new branch and spend the probe budget proving the silence again.
					this.isPlayerReady = false;
				}

				state = this.collectBranchState();
			}

			const branch = selectBranch(state);
			log(`branch ${branch} (${describeBranchState(state)})`);

			// The legacy branch is left without the mark on purpose, and this is the branch of every build
			// below the threshold version. Nothing in JS would ever take the mark off there: the rounds are
			// counted natively, the sound goes quiet on the native side, and the duration watchdog - the
			// only other thing that drops the mark - belongs to the own player. With the stop points missed
			// the facade would stay "already started" for good and every next incoming call would be cut
			// off by the early return above and stay silent. Before the facade the legacy sound had no such
			// mark at all, and it keeps having none.
			if (branch === RingtoneBranch.LEGACY)
			{
				this.branch = RingtoneBranch.LEGACY;
				this.playLegacy();

				return;
			}

			// Set only for the branches the facade sounds on itself, and only here, where the start
			// actually happens: a call cut off by canPlay() above has started nothing and must not consume
			// the right of the next one to ring. Both branches below carry a way back to it - the watchdog
			// on the new path, the closing of the window on the waiting one.
			this.isStartRequested = true;

			if (branch === RingtoneBranch.NEW)
			{
				this.branch = RingtoneBranch.NEW;
				this.startOwnPlayback();

				return;
			}

			this.openReadyWindow();
		}

		/**
		 * Silences the ringtone. Idempotent and safe without a preceding play(): the call state cleanup
		 * of the controller fires even when there is no active call.
		 */
		stop()
		{
			this.clearWatchdog();
			this.clearPlaybackProbe();
			this.clearReadyWait();

			if (this.branch !== null)
			{
				log(`stopping the ${this.branch} branch`);
			}

			// The decision is dropped before the players are silenced, not after: a finish or an error
			// delivered synchronously by the native stop() must find no branch to restart the sound on.
			this.branch = null;
			this.isStartRequested = false;

			// Both are silenced unconditionally: the legacy player also carries the outgoing beeps and
			// the call start sound, which share these very stop points with the ringtone.
			this.stopBothPlayers();
		}

		/**
		 * @returns {boolean} whether the own player can be started right away; for logs and tests only
		 */
		isPrepared()
		{
			return this.isPlayerReady;
		}

		/**
		 * A single preparation pass: the gate, the source address, the own player, the readiness. Never
		 * rejects - every failure only means the facade keeps the legacy sound.
		 *
		 * @returns {Promise<void>}
		 */
		async runPreparation()
		{
			// The very conditions the branch is picked by, asked before the first byte is downloaded: on
			// a build where the new branch is unreachable the pass would cost traffic and a native player
			// nobody is going to ask for. Both conditions are local and do not change within a run, so
			// there is nothing to recheck later either.
			const state = this.collectBranchState();
			if (!isNewBranchAvailable(state))
			{
				log(`preparation skipped, the new branch is unreachable (${describeBranchState(state)})`);

				return;
			}

			this.isPreparePending = true;

			try
			{
				const source = await this.resolveSource();
				if (source === null || !this.createPlayer(source))
				{
					return;
				}

				const isReady = await this.waitForPlayerReady(RINGTONE_PREPARE_TIMEOUT_MS);
				log(isReady
					? 'preparation finished, the own player is ready'
					: 'preparation finished, the own player has not reported readiness yet');
			}
			catch (error)
			{
				// The contract of prepare() is "never rejects": it is called without await, so a
				// rejection here would surface as an unhandled one and buy nothing.
				logError('the preparation failed', error);
			}
			finally
			{
				this.isPreparePending = false;
			}
		}

		/**
		 * Picks the address the player is created with. Platform specific, and measured rather than
		 * assumed: on iOS every address goes through the native http loader, whose cache is keyed by
		 * the whole address string. A `file://` address gives that loader nothing to load, so it
		 * produces an empty cache entry, and the player answers with a readiness of zero duration and
		 * never makes a sound. The versioned url, on the contrary, is loaded once and then plays from
		 * that cache without the network - the local copy would buy nothing there anyway.
		 *
		 * On Android the local copy stays: it plays, it survives a restart, and the repeat round
		 * restores the media item past the file cache of the player, so a url would be re-read from
		 * the network on every round.
		 *
		 * @returns {Promise<?string>} null when no source is available - again not an error
		 */
		async resolveSource()
		{
			const url = buildRingtoneUrl();
			if (url === null)
			{
				return null;
			}

			if (Application.getPlatform() === PLATFORM_IOS)
			{
				return url;
			}

			return this.downloadRingtone(url);
		}

		/**
		 * @param {string} url
		 * @returns {Promise<?string>} the local address as the file api returned it, null when the copy
		 *   is not available - a refusal here is not an error, the facade simply stays on legacy
		 */
		async downloadRingtone(url)
		{
			try
			{
				const localPath = await withTimeout(this.downloader(url), RINGTONE_PREPARE_TIMEOUT_MS);
				if (!localPath)
				{
					log('no local copy: the download returned nothing or did not finish in time');

					return null;
				}

				return localPath;
			}
			catch (error)
			{
				logError('the ringtone download failed', error);

				return null;
			}
		}

		/**
		 * Creates the own player and subscribes to its events once, not per call.
		 *
		 * @param {string} uri
		 * @returns {boolean} false when the player could not be created - again not an error
		 */
		createPlayer(uri)
		{
			try
			{
				this.player = this.playerFactory({
					id: RINGTONE_PLAYER_ID,
					// The address goes to the player as it is, without the local file marker: on iOS the
					// marker makes the native preparation answer with an error right away, and Android
					// has no such key at all.
					uri,
					respectSilentMode: true,
					hideSystemMedia: true,
					// The sound must not outlive the context it belongs to: the calls layer has no
					// destructor, so this is one of the two safety nets against a ringtone left ringing.
					keepPlaying: false,
				});

				// Remembered for a rebuild (ALG-04): resolving the source anew would mean a download in
				// the middle of an incoming call.
				this.source = uri;

				// The subscription is bound to this very instance (ALG-04): a player replaced by a rebuild
				// keeps its native side alive long enough to deliver a late event, and that event must not
				// be taken for the state of its successor - a stale error would hand the sound of a healthy
				// new player over to legacy.
				const player = this.player;
				const forThisPlayer = (handler) => (payload) => {
					if (this.player === player)
					{
						handler(payload);
					}
				};

				player.on('ready', forThisPlayer(this.onPlayerReady));
				player.on('finish', forThisPlayer(this.onTrackFinished));
				player.on('error', forThisPlayer(this.onPlaybackFailed));
				player.on('timeupdate', forThisPlayer(this.onPlaybackProgress));

				return true;
			}
			catch (error)
			{
				logError('the own player could not be created', error);
				this.player = null;

				return false;
			}
		}

		/**
		 * @param {number} timeoutMs
		 * @returns {Promise<boolean>} whether the readiness arrived within the budget
		 */
		waitForPlayerReady(timeoutMs)
		{
			if (this.isPlayerReady)
			{
				return Promise.resolve(true);
			}

			return new Promise((resolve) => {
				let timeout = null;
				const cancel = this.addReadyWaiter(() => {
					clearTimeout(timeout);
					resolve(true);
				});

				timeout = setTimeout(() => {
					cancel();
					resolve(false);
				}, timeoutMs);
			});
		}

		/**
		 * @param {function(): void} waiter one-shot readiness listener
		 * @returns {function(): void} canceller, safe to call after the waiter has fired
		 */
		addReadyWaiter(waiter)
		{
			this.readyWaiters.add(waiter);

			return () => {
				this.readyWaiters.delete(waiter);
			};
		}

		notifyReadyWaiters()
		{
			const waiters = [...this.readyWaiters];
			this.readyWaiters.clear();

			for (const waiter of waiters)
			{
				waiter();
			}
		}

		/**
		 * @returns {RingtoneBranchState} everything the branch decision depends on
		 */
		collectBranchState()
		{
			const platform = Application.getPlatform();

			return {
				branch: this.branch,
				platform,
				isVersionSupported: isAppVersionSupported(platform, Application.getAppVersion()),
				isNativePlayerV2Enabled: isNativePlayerV2Enabled(),
				isPlayerReady: this.isPlayerReady,
				// A rebuild in flight is a preparation like any other: the decision may wait for its
				// readiness within the window instead of falling back right away.
				isPreparePending: this.isPreparePending || this.isRecreatePending,
			};
		}

		/**
		 * ALG-01, the WAIT state: the decision is still not fixed, the start is postponed until either
		 * the readiness arrives or the window expires. One-shot - the window is closed by the readiness,
		 * by the timeout and by stop().
		 */
		openReadyWindow()
		{
			this.clearReadyWait();

			this.readyWaitCancel = this.addReadyWaiter(() => {
				this.clearReadyWait();
				this.branch = RingtoneBranch.NEW;
				log('the player got ready within the window');

				if (this.canPlay())
				{
					this.startOwnPlayback();

					return;
				}

				// The postponed start is not going to happen, so the watchdog that would have taken the mark
				// off is never armed: the mark must not outlive the call it was set for.
				this.isStartRequested = false;
			});

			this.readyWaitTimeout = setTimeout(() => {
				this.readyWaitTimeout = null;
				this.clearReadyWait();
				// A rebuild that has not reported readiness within the window is over as far as the
				// decision is concerned: left pending, it would keep every next call waiting the window
				// out for a player that never got ready.
				this.isRecreatePending = false;
				this.branch = RingtoneBranch.LEGACY;
				// The sound is handed over to the legacy player, which needs no mark and counts its rounds
				// natively: from here on nothing in JS would take the mark off.
				this.isStartRequested = false;
				log('the readiness window expired');

				if (this.canPlay())
				{
					this.playLegacy();
				}
			}, RINGTONE_READY_WAIT_MS);
		}

		/**
		 * Starts the own player and arms the duration watchdog - the watchdog belongs to the new path
		 * only, on the legacy branch the rounds are still counted natively.
		 */
		startOwnPlayback()
		{
			if (!this.playOwn())
			{
				return;
			}

			this.startWatchdog();
		}

		/**
		 * @returns {boolean} whether the sound was actually handed over to the own player
		 */
		playOwn()
		{
			try
			{
				// Armed before the start, not after, and on every start including the repeat round: a
				// player alive on the previous round is not a player alive on this one, and a position
				// update delivered synchronously by play() itself must find the probe already there.
				// A start that throws leaves the probe behind - fallbackToLegacy() below takes it off.
				this.armPlaybackProbe();
				this.player.play();
				log('playing through the own player');

				return true;
			}
			catch (error)
			{
				logError('the own player refused to start', error);
				this.fallbackToLegacy();

				return false;
			}
		}

		playLegacy()
		{
			log('playing through the legacy player');
			media.audioPlayer().playSound(LEGACY_SOUND_CODE, LEGACY_REPEAT_COUNT);
		}

		/**
		 * The only exception from the once-per-call decision: a new path that has already failed is
		 * allowed to hand the sound over to legacy once, and only after the own player is stopped.
		 * There is no way back.
		 */
		fallbackToLegacy()
		{
			// An error is reachable outside the new path as well: stop() silences the own player from
			// every stop point of the call, including the ones that fire without an active call, and the
			// native stop() may answer with an error on a player that was never asked to sound. Such an
			// error tells nothing about the player and must leave its state alone.
			if (this.branch !== RingtoneBranch.NEW)
			{
				return;
			}

			// Below this point the new path is the one that failed, so its readiness is dropped: kept
			// ready, the player would make every next call repeat the same "start - error - fallback"
			// round on an instance already known to be broken. Dropping the readiness alone is not
			// enough: Android reports it again after every round, and a late report would hand the very
			// same instance back to the new path.
			this.isPlayerReady = false;
			this.isPlayerBroken = true;

			// The branch is switched before the own player is silenced, for the same reason as in stop():
			// an event delivered synchronously by the native stop() must not find the new path still fixed.
			this.branch = RingtoneBranch.LEGACY;
			// The mark goes together with the watchdog that was the only thing able to take it off: past
			// this point the sound belongs to the legacy player, which never carried a mark of its own.
			// Left set, it would survive the call and silence every next incoming one.
			this.isStartRequested = false;
			this.clearWatchdog();
			this.clearPlaybackProbe();
			this.stopOwnPlayer();

			if (this.canPlay())
			{
				this.playLegacy();
			}
		}

		/**
		 * ALG-02. Moving the round counter from the native side into JS takes away the safety net that
		 * silenced the sound whatever happened to JS - a card closed by a gesture, the application sent
		 * to the background, a broken event channel. Hence an own limit by time: events may never come.
		 */
		startWatchdog()
		{
			this.clearWatchdog();

			this.watchdogTimeout = setTimeout(() => {
				this.watchdogTimeout = null;
				log('the duration watchdog fired');
				// The whole stop, not just the silence: the watchdog fires exactly when the usual stop
				// points did not, so the facade would stay "already started" and the next incoming call
				// would be dropped by play() and stay silent.
				this.stop();
			}, RINGTONE_MAX_DURATION_MS);
		}

		clearWatchdog()
		{
			if (this.watchdogTimeout !== null)
			{
				clearTimeout(this.watchdogTimeout);
				this.watchdogTimeout = null;
			}
		}

		/**
		 * ALG-03. The player may accept play() and stay silent, reporting neither an error nor anything
		 * else: on Android the native controller is cached by the player id and released as soon as any
		 * owner leaves it, and JS keeps holding the released instance - its listeners are already gone,
		 * so play() does nothing and nothing comes back. Until this probe the fallback had only two
		 * triggers, a synchronous refusal of play() and an error event, and neither of them fires there.
		 *
		 * The readiness cannot cover this case either. It is established once, before the very first
		 * call, and stop() deliberately leaves it alone: dropped there, the branch of every next call
		 * would be picked without a ready player and land on legacy, giving up the respected silent mode
		 * from the second call on. So the evidence is taken from the playback instead of the player.
		 */
		armPlaybackProbe()
		{
			this.clearPlaybackProbe();

			this.playbackProbeTimeout = setTimeout(() => {
				this.playbackProbeTimeout = null;
				logError('the own player took the start but the track did not move, handing the sound over to legacy');
				this.fallbackToLegacy();
			}, RINGTONE_PLAYBACK_PROBE_MS);
		}

		clearPlaybackProbe()
		{
			if (this.playbackProbeTimeout !== null)
			{
				clearTimeout(this.playbackProbeTimeout);
				this.playbackProbeTimeout = null;
			}
		}

		/**
		 * ALG-04. Whether the own player has to be built anew before it is asked to sound. Two states
		 * qualify, and both mean the same thing - this instance will not make a sound again: the one
		 * already caught by a fallback, and the one that has lost its track.
		 *
		 * The loss of the track is evidence only on a player that has reported its readiness: one still
		 * being prepared has no length yet and is not supposed to have one, so asking it would replace
		 * a perfectly good player on every call.
		 *
		 * @returns {boolean} false while there is no player at all - that is the business of prepare()
		 */
		needsRecovery()
		{
			if (this.player === null)
			{
				return false;
			}

			if (this.isPlayerBroken)
			{
				return true;
			}

			return this.isPlayerReady && this.hasLostTrack();
		}

		/**
		 * ALG-04. Measured evidence of an instance that answers JS and cannot sound. A native player
		 * whose controller was released keeps taking calls: it reports a readiness of its own with a
		 * zero length, accepts play() without a sound and sends neither an error nor a position - the
		 * released player swallows the message (observed on Android, where the log of such a start ends
		 * with a stack trace of a message posted to a released instance).
		 *
		 * The track length is the evidence because it is the only property the JS player contract of
		 * both platforms carries: a ready player reports the length of the ringtone, a released one does
		 * not. Measured on Android, on the very instance the call leaves behind: right after the release
		 * the length is still there, seconds later it is zero, and later still the property stops
		 * answering altogether. Both of the latter are the same death, so both count - which is why the
		 * question is only ever asked about a player that did report its readiness (see needsRecovery).
		 *
		 * @returns {boolean}
		 */
		hasLostTrack()
		{
			const length = this.readTrackLength();

			return !(length > 0);
		}

		/**
		 * @returns {?number} null when the length is not a number or the player refused to report it -
		 *   on a ready player that silence is a loss of the track just like a zero length is
		 */
		readTrackLength()
		{
			try
			{
				const length = this.player.duration;

				return typeof length === 'number' ? length : null;
			}
			catch (error)
			{
				logError('the own player did not report the track length', error);

				return null;
			}
		}

		/**
		 * ALG-04. Builds a new own player in place of one that cannot sound any more. The identifier
		 * stays the same on purpose: the native side caches controllers by it and drops the released
		 * one from that cache, so the same identifier hands out a fresh instance rather than the dead
		 * one (measured: readiness in 80 ms, the full track length, playback confirmed).
		 *
		 * The readiness of the new player is not awaited here - the branch decision does that through
		 * the window it already has.
		 *
		 * @returns {boolean} whether a new player is now in place
		 */
		recreatePlayer()
		{
			if (this.source === null)
			{
				log('the player cannot be rebuilt: the source of the previous one is unknown');

				return false;
			}

			if (this.recreateAttempts >= RINGTONE_RECREATE_LIMIT)
			{
				log(`the player has already been rebuilt ${this.recreateAttempts} times without a sound, the ringtone stays on legacy`);

				return false;
			}

			this.recreateAttempts++;
			log(`the own player cannot sound any more, building a new one (attempt ${this.recreateAttempts})`);

			this.releaseOwnPlayer();
			this.player = null;
			this.isPlayerReady = false;
			// The mark belonged to the instance that is gone. Kept, it would send the very next call
			// to legacy past a player that has never been asked to sound.
			this.isPlayerBroken = false;

			if (!this.createPlayer(this.source))
			{
				return false;
			}

			this.isRecreatePending = true;

			return true;
		}

		/**
		 * Frees the native side of a player the facade is about to abandon. Releasing it is not a part
		 * of the JS player contract everywhere - Android exports it, iOS does not - so where it is
		 * missing, dropping the reference is all JS can do.
		 */
		releaseOwnPlayer()
		{
			const player = this.player;
			if (player === null)
			{
				return;
			}

			this.stopOwnPlayer();

			try
			{
				if (typeof player.release === 'function')
				{
					player.release();
				}
			}
			catch (error)
			{
				logError('the own player refused to be released', error);
			}
		}

		clearReadyWait()
		{
			if (this.readyWaitTimeout !== null)
			{
				clearTimeout(this.readyWaitTimeout);
				this.readyWaitTimeout = null;
			}

			if (this.readyWaitCancel !== null)
			{
				this.readyWaitCancel();
				this.readyWaitCancel = null;
			}
		}

		stopBothPlayers()
		{
			this.stopOwnPlayer();
			this.stopLegacyPlayer();
		}

		stopOwnPlayer()
		{
			if (this.player === null)
			{
				return;
			}

			try
			{
				this.player.stop();
			}
			catch (error)
			{
				logError('the own player refused to stop', error);
			}
		}

		stopLegacyPlayer()
		{
			media.audioPlayer().stopPlayingSound();
		}

		// Player event handlers are class fields, so a single stable reference per handler serves every
		// player the facade ever builds; the subscription in createPlayer() wraps them into the check of
		// the instance an event came from (ALG-04).

		onPlayerReady = ({ duration } = {}) => {
			// A player that already refused to sound stays refused: the readiness it reports after that
			// is not a recovery, and taking it would put the next call back on the "start - error -
			// fallback" round. A fallback by the expired readiness window is a different story - the
			// player was merely late there, it never failed, and its late readiness is worth taking.
			if (this.isPlayerBroken)
			{
				log('the readiness of a player that has already failed is ignored');

				return;
			}

			// A readiness carrying no track length is not a readiness. A source the native player
			// failed to load reports exactly that - instantly, with a zero duration, without an error
			// and without a single position update afterwards. Trusting it would fix the new path on a
			// player that never makes a sound, and the incoming call would stay silent altogether.
			if (!(duration > 0))
			{
				log(`readiness with the track length ${duration} is ignored: the source is not loaded`);

				return;
			}

			this.isPlayerReady = true;
			this.isRecreatePending = false;
			log(`player is ready, the track lasts ${duration} s`);

			// Android sends the readiness again after every round, so the handler must stay indifferent
			// to it: it only feeds the waiters, and a fixed branch has no waiters left.
			this.notifyReadyWaiters();
		};

		onPlaybackProgress = () => {
			// The track moved, so the start did happen - the only thing this event is read for. It stays
			// unlogged on purpose: Android sends it every 100 ms while the ringtone sounds.
			this.clearPlaybackProbe();
			// The same movement is the proof a rebuild was worth it (ALG-04), so the budget of rebuilds
			// is counted from scratch: the limit is there for the case where rebuilding does not help.
			this.recreateAttempts = 0;
		};

		onTrackFinished = () => {
			// Logged unconditionally: whether the event arrives at all is still an open question on iOS.
			log('track finished');

			// The repeat lives in JS because the native repeat counter is not honoured on Android.
			// Restarting the very same instance works: the start restores the last known media item.
			if (this.branch !== RingtoneBranch.NEW)
			{
				return;
			}

			if (!this.canPlay())
			{
				this.stop();

				return;
			}

			this.playOwn();
		};

		onPlaybackFailed = (error) => {
			logError('playback failed', error);

			// The readiness is dropped by fallbackToLegacy(), which covers the synchronous refusal of
			// play() as well - that path never reaches this handler.
			this.fallbackToLegacy();
		};
	}

	module.exports = { Ringtone, isAppVersionSupported, selectBranch, RingtoneBranch };
});
