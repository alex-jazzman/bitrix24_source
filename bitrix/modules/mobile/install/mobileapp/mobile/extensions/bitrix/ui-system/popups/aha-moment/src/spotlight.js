/**
 * @module ui-system/popups/aha-moment/src/spotlight
 */
jn.define('ui-system/popups/aha-moment/src/spotlight', (require, exports, module) => {
	/**
	 * @class Spotlight
	 * @property {string|object} targetRef
	 * @property {object} options
	 * @return Spotlight
	 */
	class Spotlight
	{
		#isPreparing = false;
		#isCancelled = false;
		#isFinished = false;
		#isShown = false;
		#supportsGptCoach = false;
		#usesGptCoachContentV2 = false;
		onGptCoachContentRef = null;

		constructor(targetRef, options = {})
		{
			this.targetRef = targetRef;
			this.options = options.gptCoachPresentationV1 === true
				? { gptCoachPresentationV1: true, ownerToken: options.ownerToken }
				: options
			;
			this.spotlight = dialogs.createSpotlight();
		}

		/**
		 * createSpotlight() may return nothing, and then every method below throws.
		 * Consumers ask this instead of reaching for the native instance themselves.
		 *
		 * @returns {boolean}
		 */
		get isCreated()
		{
			return Boolean(this.spotlight);
		}

		get isSupported()
		{
			try
			{
				this.#usesGptCoachContentV2 = Application.getPlatform() === 'ios';
				this.#supportsGptCoach = this.targetRef === 'bitrix-gpt-button'
					&& typeof this.options.ownerToken === 'string'
					&& this.options.ownerToken.length > 0
					&& (this.#usesGptCoachContentV2
						? this.spotlight?.supportsGptCoachContentV2?.() === true
							&& typeof this.spotlight.setGptCoachContentRef === 'function'
						: this.spotlight?.supportsGptCoachPresentation?.() === true)
					&& typeof this.spotlight.setTargetAsync === 'function'
				;

				if (this.#supportsGptCoach && this.#usesGptCoachContentV2)
				{
					const ownerToken = this.options.ownerToken;
					const spotlight = this.spotlight;
					this.onGptCoachContentRef = (role, ref) => {
						if (!this.#isPreparing || this.#isCancelled || this.#isFinished)
						{
							return;
						}

						try
						{
							spotlight.setGptCoachContentRef({ ownerToken, role, ref: ref ?? null });
						}
						catch
						{
							this.hide();
						}
					};
				}

				return this.#supportsGptCoach;
			}
			catch
			{
				return false;
			}
		}

		async #setGptCoachTargetAsync()
		{
			if (this.#isPreparing || this.#isCancelled || !this.#supportsGptCoach)
			{
				return null;
			}

			this.#isPreparing = true;
			const rect = await this.spotlight.setTargetAsync(this.targetRef, {
				...(this.#usesGptCoachContentV2 ? { gptCoachContentV2: true } : { gptCoachPresentationV1: true }),
				ownerToken: this.options.ownerToken,
				type: 'rectangle',
				useHighlight: false,
				disableHideByTargetClick: true,
				disableHideByOutsideClick: true,
			});

			if (this.#isCancelled || this.#isFinished)
			{
				return null;
			}

			const isValid = rect
				&& ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(rect[key]))
				&& rect.width > 0 && rect.height > 0
				&& ['top', 'bottom'].includes(rect.position)
			;

			if (!isValid)
			{
				this.hide();

				return null;
			}

			return rect;
		}

		#setGptCoachHandler(handler)
		{
			this.spotlight.setHandler((name, payload) => {
				if (this.#isFinished || !payload || Array.isArray(payload)
					|| payload.ownerToken !== this.options.ownerToken)
				{
					return;
				}

				if (name === 'onHide' || name === 'onCancelled')
				{
					this.#isFinished = true;
					this.onGptCoachContentRef = null;
					handler(name, payload);

					return;
				}

				if (this.#isCancelled)
				{
					return;
				}

				if (name === 'onShown' && !this.#isShown)
				{
					this.#isShown = true;
					handler(name, payload);
				}
				else if (this.#isShown && (name === 'onTargetClick' || name === 'onOutsideClick'))
				{
					handler(name, payload);
				}
			});
		}

		/**
		 * Resolves with the measured target rect, and with an empty one when the target is not on
		 * screen: there the native resolves with null, which every reader of the rect destructures
		 * and blows up on — the deprecated setTarget() returned undefined and so defaulted cleanly.
		 *
		 * That setTarget() is also the fallback for native builds that predate the async method:
		 * it measures a target given by string id before the view settles, but a misplaced ear
		 * beats no aha-moments at all.
		 *
		 * @param {object} targetParams
		 * @returns {Promise<object>}
		 */
		async setTargetAsync(targetParams = {})
		{
			if (this.options.gptCoachPresentationV1 === true)
			{
				return this.#setGptCoachTargetAsync();
			}

			const { disableHideByOutsideClick = true } = this.options;
			const params = {
				useHighlight: false,
				type: 'rectangle',
				disableHideByOutsideClick,
				...targetParams,
			};

			const measuredTarget = this.spotlight.setTargetAsync
				? await this.spotlight.setTargetAsync(this.targetRef, params)
				: this.spotlight.setTarget(this.targetRef, params);

			return measuredTarget ?? {};
		}

		/**
		 * @param {LayoutComponent} component
		 * @param {object} spotlightParams
		 * @returns {void}
		 */
		setComponent(component, spotlightParams = {})
		{
			this.spotlight.setComponent(component, spotlightParams);
		}

		/**
		 * @param {function} handler
		 * @returns {void}
		 */
		setHandler(handler)
		{
			if (this.options.gptCoachPresentationV1 === true)
			{
				this.#setGptCoachHandler(handler);

				return;
			}

			this.spotlight.setHandler(handler);
		}

		show()
		{
			if (this.options.gptCoachPresentationV1 === true
				&& (!this.#isPreparing || this.#isCancelled || this.#isFinished))
			{
				return;
			}

			this.spotlight.show();
		}

		hide()
		{
			if (this.options.gptCoachPresentationV1 === true)
			{
				if (this.#isCancelled || this.#isFinished)
				{
					return;
				}

				this.#isCancelled = true;
				this.onGptCoachContentRef = null;
				if (!this.#isPreparing)
				{
					return;
				}
			}

			this.spotlight.hide();
		}
	}

	module.exports = {
		Spotlight,
	};
});
