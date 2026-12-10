/**
 * @module call/settings-manager
 */
jn.define('call/settings-manager', (require, exports, module) => {
	/**
	 * The `reactions` block of Settings::getMobileOptions(). Each value falls back on its own;
	 * the seed has no client default, the set belongs to the server.
	 */
	const REACTION_DEFAULTS = Object.freeze({
		sendThrottleMs: 600,
		floatDurationMs: 4000,
		maxOnScreen: 6,
		maxQueue: 100,
	});

	const positiveIntOr = (value, fallback) => {
		const number = Number(value);

		return Number.isFinite(number) && number > 0 ? Math.trunc(number) : fallback;
	};

	class CallSettings
	{
		constructor()
		{
			this.jwtCallsEnabled = BX.componentParameters.get('jwtCallsEnabled');
			this.plainCallsUseJwt = BX.componentParameters.get('jwtInPlainCallsEnabled');
			this.plainCallFollowUpEnabled = BX.componentParameters.get('plainCallFollowUpEnabled');
			this.plainCallCloudRecordingEnabled = BX.componentParameters.get('plainCallCloudRecordingEnabled');
			this.callBalancerUrl = BX.componentParameters.get('callBalancerUrl');
			this.optionsForTestingEnabled = BX.componentParameters.get('optionsForTestingEnabled');
			this.gridViewEnabled = BX.componentParameters.get('gridViewEnabled');
			this.finishForAllEnabled = BX.componentParameters.get('finishForAllEnabled', false);
			this.viewToggleEnabled = BX.componentParameters.get('viewToggleEnabled');
			this.mobileCallUIVisibilityTimer = BX.componentParameters.get('mobileCallUIVisibilityTimer');
			this.callInvitePeriod = BX.componentParameters.get('callInvitePeriod');
			this.isLargeMobileCallEnabled = BX.componentParameters.get('isLargeMobileCallEnabled');
			this.syncCallInvitePeriod = BX.componentParameters.get('syncCallInvitePeriod');
			this.reactions = BX.componentParameters.get('reactions');
			this.autoBalanceEnabled = BX.componentParameters.get('autoBalanceEnabled');
			this.nqeDowngradeWindowSec = BX.componentParameters.get('nqeDowngradeWindowSec');
			this.nqeUpgradeWindowSec = BX.componentParameters.get('nqeUpgradeWindowSec');
			this.nqeWarmupSec = BX.componentParameters.get('nqeWarmupSec');
			this.nqeHighDowngradePacketsLostPct = BX.componentParameters.get('nqeHighDowngradePacketsLostPct');
			this.nqeHighDowngradeRttMs = BX.componentParameters.get('nqeHighDowngradeRttMs');
			this.nqeHighDowngradeJitterMs = BX.componentParameters.get('nqeHighDowngradeJitterMs');
			this.nqeMedDowngradePacketsLostPct = BX.componentParameters.get('nqeMedDowngradePacketsLostPct');
			this.nqeMedDowngradeRttMs = BX.componentParameters.get('nqeMedDowngradeRttMs');
			this.nqeMedDowngradeJitterMs = BX.componentParameters.get('nqeMedDowngradeJitterMs');
			this.nqeMedUpgradePacketsLostPct = BX.componentParameters.get('nqeMedUpgradePacketsLostPct');
			this.nqeMedUpgradeRttMs = BX.componentParameters.get('nqeMedUpgradeRttMs');
			this.nqeMedUpgradeJitterMs = BX.componentParameters.get('nqeMedUpgradeJitterMs');
			this.nqeLowUpgradePacketsLostPct = BX.componentParameters.get('nqeLowUpgradePacketsLostPct');
			this.nqeLowUpgradeRttMs = BX.componentParameters.get('nqeLowUpgradeRttMs');
			this.nqeLowUpgradeJitterMs = BX.componentParameters.get('nqeLowUpgradeJitterMs');
			this.isMetricsEnabled = BX.componentParameters.get('isMetricsEnabled');
			this.isMetricsLogsEnabled = BX.componentParameters.get('isMetricsLogsEnabled');

			// Unlike the flags above this one is not server-provided and cannot be a snapshot: the
			// moderation transport lives on the native call object, which is created later than the call
			// itself, so a value captured when the call is bound would always read "unsupported".
			// `CallController` installs a probe here instead, and the gate asks it at call time.
			// No call — no probe — no transport.
			this.moderationTransportProbe = null;
		}

		/**
		 * Whether the session is a guest one. Read from the app-wide env container — the same source the
		 * call log reads (`call/callList/core`) — because the mobile module publishes the flag for every
		 * session, so an employee gets a real false instead of a key nobody sent.
		 *
		 * Read on access rather than captured in the constructor: this module is instantiated when the
		 * extension loads, and the value does not change within a session anyway.
		 *
		 * @return {boolean}
		 */
		get isGuest()
		{
			return globalThis.env?.modulesData?.mobile?.isGuest === true;
		}

		/**
		 * @param {CallSettingsType} settings
		 */
		setup(settings)
		{
			if (settings.jwtCallsEnabled !== undefined)
			{
				this.jwtCallsEnabled = settings.jwtCallsEnabled;
			}

			if (settings.plainCallsUseJwt !== undefined)
			{
				this.plainCallsUseJwt = settings.plainCallsUseJwt;
			}

			if (settings.plainCallFollowUpEnabled !== undefined)
			{
				this.plainCallFollowUpEnabled = settings.plainCallFollowUpEnabled;
			}

			if (settings.plainCallCloudRecordingEnabled !== undefined)
			{
				this.plainCallCloudRecordingEnabled = settings.plainCallCloudRecordingEnabled;
			}

			if (settings.callBalancerUrl !== undefined)
			{
				this.callBalancerUrl = settings.callBalancerUrl;
			}

			if (settings.optionsForTestingEnabled !== undefined)
			{
				this.optionsForTestingEnabled = settings.optionsForTestingEnabled;
			}

			if (settings.gridViewEnabled !== undefined)
			{
				this.gridViewEnabled = settings.gridViewEnabled;
			}

			if (settings.finishForAllEnabled !== undefined)
			{
				this.finishForAllEnabled = settings.finishForAllEnabled;
			}

			if (settings.viewToggleEnabled !== undefined)
			{
				this.viewToggleEnabled = settings.viewToggleEnabled;
			}

			if (settings.mobileCallUIVisibilityTimer !== undefined)
			{
				this.mobileCallUIVisibilityTimer = settings.mobileCallUIVisibilityTimer;
			}

			if (settings.callInvitePeriod !== undefined)
			{
				this.callInvitePeriod = settings.callInvitePeriod;
			}

			if (settings.isLargeMobileCallEnabled !== undefined)
			{
				this.isLargeMobileCallEnabled = settings.isLargeMobileCallEnabled;
			}

			if (settings.syncCallInvitePeriod !== undefined)
			{
				this.syncCallInvitePeriod = settings.syncCallInvitePeriod;
			}

			if (settings.reactions !== undefined)
			{
				this.reactions = settings.reactions;
			}

			if (settings.autoBalanceEnabled !== undefined)
			{
				this.autoBalanceEnabled = settings.autoBalanceEnabled;
			}

			if (settings.isMetricsEnabled !== undefined)
			{
				this.isMetricsEnabled = settings.isMetricsEnabled;
			}

			if (settings.isMetricsLogsEnabled !== undefined)
			{
				this.isMetricsLogsEnabled = settings.isMetricsLogsEnabled;
			}
		}

		/**
		 * @return {boolean}
		 */
		get jwtCallsEnabled()
		{
			return this._jwtCallsEnabled;
		}

		/**
		 * @param {boolean} flag
		 */
		set jwtCallsEnabled(flag)
		{
			this._jwtCallsEnabled = flag;
		}

		/**
		 * @return {boolean}
		 */
		get plainCallsUseJwt()
		{
			return this._plainCallsUseJwt;
		}

		/**
		 * @param {boolean} flag
		 */
		set plainCallsUseJwt(flag)
		{
			this._plainCallsUseJwt = flag;
		}

		/**
		 * @return {boolean}
		 */
		get plainCallFollowUpEnabled()
		{
			return this.isJwtInPlainCallsEnabled && this._plainCallFollowUpEnabled;
		}

		/**
		 * @param {boolean} flag
		 */
		set plainCallFollowUpEnabled(flag)
		{
			this._plainCallFollowUpEnabled = flag;
		}

		/**
		 * @return {boolean}
		 */
		get plainCallCloudRecordingEnabled()
		{
			return this.isJwtInPlainCallsEnabled && this._plainCallCloudRecordingEnabled;
		}

		/**
		 * @param {boolean} flag
		 */
		set plainCallCloudRecordingEnabled(flag)
		{
			this._plainCallCloudRecordingEnabled = flag;
		}

		get mobileCallUIVisibilityTimer()
		{
			return this._mobileCallUIVisibilityTimer;
		}

		set mobileCallUIVisibilityTimer(flag)
		{
			this._mobileCallUIVisibilityTimer = flag;
		}

		get callInvitePeriod()
		{
			return this._callInvitePeriod;
		}

		set callInvitePeriod(value)
		{
			if (Number.isFinite(value) && value > 0)
			{
				this._callInvitePeriod = value;
			}
		}

		get optionsForTestingEnabled()
		{
			return this._optionsForTestingEnabled;
		}

		set optionsForTestingEnabled(flag)
		{
			this._optionsForTestingEnabled = flag;
		}

		set gridViewEnabled(flag)
		{
			this._gridViewEnabled = flag;
		}

		get gridViewEnabled()
		{
			return this._gridViewEnabled;
		}

		set isMetricsEnabled(flag)
		{
			this._isMetricsEnabled = flag;
		}

		get isMetricsEnabled()
		{
			return this._isMetricsEnabled;
		}

		set isMetricsLogsEnabled(flag)
		{
			this._isMetricsLogsEnabled = flag;
		}

		get isMetricsLogsEnabled()
		{
			return this._isMetricsLogsEnabled;
		}

		/**
		 * @return {boolean}
		 */
		get finishForAllEnabled()
		{
			return this._finishForAllEnabled;
		}

		/**
		 * @param {boolean} flag
		 */
		set finishForAllEnabled(flag)
		{
			this._finishForAllEnabled = flag;
		}

		set viewToggleEnabled(flag)
		{
			this._viewToggleEnabled = flag;
		}

		get viewToggleEnabled()
		{
			return this._viewToggleEnabled;
		}

		/**
		 * @return {string}
		 */
		get callBalancerUrl()
		{
			return this._callBalancerUrl;
		}

		/**
		 * @param {string} value
		 */
		set callBalancerUrl(value)
		{
			this._callBalancerUrl = value;
		}

		/**
		 * @return {boolean}
		 */
		get isLargeMobileCallEnabled()
		{
			return this._isLargeMobileCallEnabled;
		}

		/**
		 * @param {boolean} flag
		 */
		set isLargeMobileCallEnabled(flag)
		{
			this._isLargeMobileCallEnabled = flag;
		}

		get syncCallInvitePeriod()
		{
			return this._syncCallInvitePeriod;
		}

		set syncCallInvitePeriod(value)
		{
			this._syncCallInvitePeriod = value;
		}

		/**
		 * @param {?object} block - the `reactions` block of getMobileOptions
		 */
		set reactions(block)
		{
			this._reactions = (block !== null && typeof block === 'object' && !Array.isArray(block)) ? block : {};
		}

		get reactions()
		{
			return this._reactions;
		}

		/**
		 * Controls the reactions button and sending only; incoming reactions are shown regardless.
		 *
		 * @return {boolean}
		 */
		get reactionsInCallEnabled()
		{
			return this._reactions.enabled === true;
		}

		get reactionThrottleMs()
		{
			return positiveIntOr(this._reactions.sendThrottleMs, REACTION_DEFAULTS.sendThrottleMs);
		}

		get reactionFloatDurationMs()
		{
			return positiveIntOr(this._reactions.floatDurationMs, REACTION_DEFAULTS.floatDurationMs);
		}

		get reactionMaxOnScreen()
		{
			return positiveIntOr(this._reactions.maxOnScreen, REACTION_DEFAULTS.maxOnScreen);
		}

		get reactionMaxQueue()
		{
			return positiveIntOr(this._reactions.maxQueue, REACTION_DEFAULTS.maxQueue);
		}

		/**
		 * Quick row the picker offers until the server order arrives.
		 *
		 * @return {string[]}
		 */
		get reactionsSeed()
		{
			const seed = this._reactions.seed;

			return Array.isArray(seed) ? seed.filter((id) => typeof id === 'string' && id.length > 0) : [];
		}

		/**
		 * Whether the portal still allows the hint; only a claim spends it.
		 *
		 * @return {boolean}
		 */
		get reactionsOnboardingAvailable()
		{
			return this._reactions.onboardingAvailable === true;
		}

		/**
		 * @return {boolean}
		 */
		isJwtInPlainCallsEnabled()
		{
			return this.isJwtCallsEnabled() && this.plainCallsUseJwt;
		}

		/**
		 * @return {boolean}
		 */
		isJwtCallsEnabled()
		{
			return this.isJwtCallsSupported() && this.jwtCallsEnabled;
		}

		/**
		 * @return {boolean}
		 */
		isJwtCallsSupported()
		{
			// Old app builds have no JWT bridge: the global may be undeclared, empty or hold no instance.
			if (typeof BXClient === 'undefined')
			{
				return false;
			}

			const client = BXClient?.getInstance?.();

			return Boolean(client) && 'startCall' in client;
		}

		/**
		 * Checks if auto-balance feature is available (server-side gating only)
		 * @return {boolean}
		 */
		isAutoBalanceAvailable()
		{
			// Check server-side flag only
			return this.autoBalanceEnabled === true;
		}

		/**
		 * Availability gate for the "Call management" feature (mobile double gate):
		 * server flag `jwtCallsEnabled` plus the native capability of the app build.
		 *
		 * Unlike isJwtCallsEnabled(), the capability half is actually invoked —
		 * isJwtCallsSupported() is called WITH parentheses, so a build whose bridge
		 * lacks `startCall` correctly disables the feature.
		 *
		 * The capability that matters for moderation is not `startCall` but the signaling send used by
		 * every management command (ERR-005): a build can support JWT calls and still be unable to
		 * deliver a single moderation command, which would show the whole surface and fail on each tap.
		 * That half is asked of the bound call through the probe `CallController` installs — and asked
		 * on every call, because the native call object outlives neither the call nor its own creation.
		 *
		 * @return {boolean}
		 */
		isCallControlSupported()
		{
			return Boolean(this.jwtCallsEnabled)
				&& this.isJwtCallsSupported()
				&& this.isModerationTransportSupported();
		}

		/**
		 * @return {boolean}
		 */
		isModerationTransportSupported()
		{
			return typeof this.moderationTransportProbe === 'function'
				&& Boolean(this.moderationTransportProbe());
		}
	}

	module.exports = {
		CallSettingsManager: new CallSettings(),
	};
});
