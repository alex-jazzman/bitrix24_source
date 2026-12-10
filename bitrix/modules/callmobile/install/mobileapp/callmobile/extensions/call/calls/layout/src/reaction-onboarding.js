/**
 * @module call/calls/layout/src/reaction-onboarding
 */
jn.define('src/reaction-onboarding', (require, exports, module) => {
	const { AhaMoment } = require('ui-system/popups/aha-moment');
	const { CallSettingsManager } = require('call/settings-manager');

	// Via ajax: the Reaction controller is NOT_REST, so BX.rest.callMethod does not reach it.
	const CLAIM_ACTION = 'call.Reaction.claimOnboarding';

	// Measured on the frame the panel is laid out on, the button has an empty native rect.
	const ANCHOR_SETTLE_DELAY = 1200;

	/**
	 * One-time hint on the reactions button.
	 *
	 * The show belongs to the account and claimOnboarding spends it in one request,
	 * so every check that can cancel the show runs before the claim.
	 *
	 * @class ReactionOnboarding
	 */
	class ReactionOnboarding
	{
		/**
		 * The settings flag is a snapshot from call start; an answered claim makes it stale.
		 */
		static spent = false;

		#options;

		#timer = null;

		#finished = false;

		#controller = null;

		/**
		 * @param {object} options
		 * @param {function(): boolean} options.canShow whether the anchor is on screen right now
		 * @param {function(): object} options.getTargetRef the reactions button
		 * @param {function(): void} options.holdAnchor keeps the panel from hiding under the hint
		 * @param {function(): void} options.releaseAnchor hands the panel back to the inactivity timer
		 * @param {function(): void} options.onTargetClick a tap on the highlighted button, opens the picker
		 */
		constructor(options)
		{
			this.#options = options;
		}

		schedule()
		{
			if (this.#finished || this.#timer || !this.#isAvailable() || !this.#options.canShow())
			{
				return;
			}

			this.#timer = setTimeout(() => {
				this.#timer = null;
				void this.#run();
			}, ANCHOR_SETTLE_DELAY);
		}

		destroy()
		{
			this.#finished = true;

			if (this.#timer)
			{
				clearTimeout(this.#timer);
				this.#timer = null;
			}

			this.#controller?.hide();
			this.#controller = null;
		}

		/**
		 * Checks that need no server. momentsEnabled === false blocks: the claim would spend a show AhaMoment will not draw.
		 */
		#isAvailable()
		{
			const ahaMomentData = jnExtensionData ? jnExtensionData.get('ui-system/popups/aha-moment') : null;

			return !ReactionOnboarding.spent
				&& CallSettingsManager.reactionsInCallEnabled
				&& CallSettingsManager.reactionsOnboardingAvailable
				&& ahaMomentData?.momentsEnabled !== false;
		}

		async #run()
		{
			// Nothing is spent, the next layout update retries.
			if (!this.#isAvailable() || !this.#options.canShow())
			{
				return;
			}

			// One aha-moment per app; checked before the claim so the show is not spent on a hint that cannot appear.
			if (AhaMoment.isShown)
			{
				this.#finished = true;

				return;
			}

			this.#finished = true;
			// Held before the claim so the panel does not hide while the request runs.
			this.#options.holdAnchor();

			const allowed = await this.#claim();

			if (allowed !== true)
			{
				this.#options.releaseAnchor();

				return;
			}

			if (!this.#options.canShow() || AhaMoment.isShown)
			{
				// The claim is atomic on the server: the show is already spent and cannot be returned.
				console.warn('ReactionOnboarding: the show was claimed but the anchor was gone');
				this.#options.releaseAnchor();

				return;
			}

			this.#show();
		}

		#show()
		{
			this.#controller = AhaMoment.show({
				targetRef: this.#options.getTargetRef(),
				testId: 'callsReactionsAha',
				title: BX.message('MOBILE_CALL_REACTIONS_AHA_TITLE'),
				description: BX.message('MOBILE_CALL_REACTIONS_AHA_MESSAGE'),
				buttonText: BX.message('MOBILE_CALL_GOT_IT'),
				closeButton: true,
				disableHideByOutsideClick: false,
				fadeInDuration: 100,
				canShow: () => this.#options.canShow(),
				onTargetClick: () => this.#options.onTargetClick(),
				// Without it a moment rejected by the semaphore leaves the panel held.
				onShowSkipped: () => this.#options.releaseAnchor(),
				onHide: () => this.#options.releaseAnchor(),
			});
		}

		/**
		 * @return {Promise<?boolean>} whether this client took the show; null when the server did not answer
		 */
		async #claim()
		{
			try
			{
				const response = await BX.ajax.runAction(CLAIM_ACTION, { data: {} });

				ReactionOnboarding.spent = true;

				return response?.data?.allowed === true;
			}
			catch (error)
			{
				console.warn('ReactionOnboarding: the claim was not answered', error);

				return null;
			}
		}
	}

	module.exports = { ReactionOnboarding };
});
