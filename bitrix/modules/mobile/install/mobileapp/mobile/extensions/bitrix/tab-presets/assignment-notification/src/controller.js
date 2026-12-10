/**
 * @module tab-presets/assignment-notification/src/controller
 */
jn.define('tab-presets/assignment-notification/src/controller', (require, exports, module) => {
	const FRESHNESS_TTL = 3_600_000;
	const RECHECK_DELAY = 300_000;

	class AssignmentNotification
	{
		#options;
		#active = false;
		#generation = 0;
		#lastCheck = null;
		#errorDelay = RECHECK_DELAY;
		#pending = null;
		#shownTokens = new Set();

		/**
		 * @param {AssignmentNotificationOptions} options
		 */
		constructor(options)
		{
			this.#options = options;
		}

		setActive(active)
		{
			this.#active = active;
			if (!active)
			{
				this.cancel();
			}
			else if (!this.#isFresh())
			{
				void this.#load();
			}
		}

		refresh()
		{
			this.#generation++;
			this.#lastCheck = null;
			void this.#load();
		}

		#isFresh()
		{
			if (!this.#lastCheck)
			{
				return false;
			}

			const age = Date.now() - this.#lastCheck.at;

			return age >= 0 && age < this.#lastCheck.ttl;
		}

		#remember(ttl, failed = false)
		{
			this.#lastCheck = { at: Date.now(), ttl };
			this.#errorDelay = failed ? Math.min(ttl * 2, FRESHNESS_TTL) : RECHECK_DELAY;
		}

		async #load()
		{
			if (!this.#active)
			{
				return;
			}

			const generation = ++this.#generation;
			try
			{
				const response = await this.#options.load();
				if (generation === this.#generation)
				{
					this.#apply(response);
				}
			}
			catch (error)
			{
				if (this.#active && generation === this.#generation)
				{
					this.#remember(this.#errorDelay, true);
				}

				console.error(error);
			}
		}

		#apply(response)
		{
			const notification = response?.status === 'success'
				? response.data?.assignmentNotification
				: undefined;
			if (!this.#active)
			{
				// An empty result stays valid in background; a notification is shown only to an active app.
				if (notification === null)
				{
					this.#remember(FRESHNESS_TTL);
				}

				return;
			}

			if (!notification?.token || !notification.presetId)
			{
				// 403 means the feature or access is off and will not change soon.
				const settled = notification === null || response?.errors?.[0]?.code === 403;
				this.#remember(settled ? FRESHNESS_TTL : this.#errorDelay, !settled);
				this.cancel();

				return;
			}

			// A notification is never shown from memory: after the delay the server confirms it is still unread.
			this.#remember(RECHECK_DELAY);

			if (this.#pending?.token !== notification.token)
			{
				this.cancel();
			}

			if (!this.#pending && !this.#shownTokens.has(notification.token))
			{
				this.show(notification.token);
			}
		}

		show(token)
		{
			const attempt = { token, toast: null, timeout: null };
			this.#pending = attempt;
			try
			{
				attempt.toast = this.#options.show({
					onTap: () => this.confirmViewed(attempt),
					onClose: (senderId) => {
						clearTimeout(attempt.timeout);
						// Native starts its timer after the toast's appearance animation.
						if (senderId === 'timer')
						{
							this.confirmViewed(attempt);
						}
						if (this.#pending === attempt)
						{
							this.#pending = null;
						}
					},
				});
				if (attempt.toast && this.#pending === attempt)
				{
					attempt.timeout = setTimeout(() => {
						if (this.#pending === attempt)
						{
							this.cancel();
						}
					}, 10000);
				}
				else
				{
					this.#pending = null;
				}
			}
			catch (error)
			{
				this.#pending = null;
				console.error(error);
			}
		}

		confirmViewed(attempt)
		{
			if (!this.#active || this.#pending !== attempt || this.#shownTokens.has(attempt.token))
			{
				return;
			}

			this.#shownTokens.add(attempt.token);
			void this.acknowledge(attempt.token);
		}

		async acknowledge(token)
		{
			try
			{
				const response = await this.#options.acknowledge(token);
				if (response?.data?.acknowledged === true)
				{
					this.#options.onAcknowledged(token);
				}
				else
				{
					this.#shownTokens.delete(token);
				}
			}
			catch (error)
			{
				this.#shownTokens.delete(token);
				console.error(error);
			}
		}

		invalidate()
		{
			this.#generation++;
			this.#lastCheck = null;
			this.cancel();
		}

		cancel()
		{
			const attempt = this.#pending;
			this.#pending = null;
			clearTimeout(attempt?.timeout);
			attempt?.toast?.close();
		}
	}

	module.exports = { AssignmentNotification };
});
