/**
 * @module ui-system/form/buttons/floating-action-button/src/voice-button-adapter
 */
jn.define('ui-system/form/buttons/floating-action-button/src/voice-button-adapter', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const { VoicePreference, VOICE_PREFERENCE_CHANGED_EVENT } = require('bitrix-gpt/voice-preference');

	let buttonLoading = null;

	function loadButton()
	{
		buttonLoading ??= requireLazy('bitrix-gpt/button', false)
			.then((button) => {
				if (!button?.setVoiceButton)
				{
					throw new Error('bitrix_gpt_button_load_failed');
				}

				return button;
			})
			.catch((error) => {
				buttonLoading = null;

				throw error;
			});

		return buttonLoading;
	}

	class VoiceButtonAdapter
	{
		constructor(layout, getContext, events = BX)
		{
			this.layout = layout;
			this.getContext = getContext;
			this.events = events;
			this.button = null;
			this.buttonVisible = false;
			this.loading = null;
			this.retryAfterLoading = false;
			this.generation = 0;
			this.visible = false;
			this.listening = false;
			this.disposed = false;
			this.onPreferenceChanged = ({ enabled } = {}) => {
				if (this.disposed || !this.visible)
				{
					return;
				}

				this.generation++;
				if (enabled === false)
				{
					this.setButtonVisible(false);

					return;
				}

				if (this.button)
				{
					this.setButtonVisible(true);

					return;
				}

				this.ensureButton();
			};
		}

		show()
		{
			if (this.disposed)
			{
				return;
			}

			this.visible = true;
			this.subscribe();
			if (this.button)
			{
				this.setButtonVisible(true);

				return;
			}

			this.ensureButton();
		}

		hide()
		{
			this.visible = false;
			this.generation++;
			this.retryAfterLoading = false;
			this.unsubscribe();
			this.setButtonVisible(false);
		}

		dispose()
		{
			if (this.disposed)
			{
				return;
			}

			this.hide();
			this.disposed = true;
		}

		subscribe()
		{
			if (this.listening || !this.events?.addCustomEvent)
			{
				return;
			}

			this.events.addCustomEvent(VOICE_PREFERENCE_CHANGED_EVENT, this.onPreferenceChanged);
			this.listening = true;
		}

		unsubscribe()
		{
			if (!this.listening)
			{
				return;
			}

			this.events.removeCustomEvent?.(VOICE_PREFERENCE_CHANGED_EVENT, this.onPreferenceChanged);
			this.listening = false;
		}

		ensureButton()
		{
			if (this.button || !this.visible || !VoicePreference.isEnabled())
			{
				return;
			}
			if (this.loading)
			{
				this.retryAfterLoading = true;

				return;
			}

			const generation = this.generation;
			this.loading = this.loadButton(generation).finally(() => {
				this.loading = null;
				if (this.retryAfterLoading && this.visible && VoicePreference.isEnabled())
				{
					this.retryAfterLoading = false;
					this.ensureButton();
				}
			});
		}

		async loadButton(generation)
		{
			try
			{
				if (!await VoicePreference.isAvailable() || !this.isCurrent(generation))
				{
					return;
				}

				const button = await loadButton();
				if (!this.isCurrent(generation) || !VoicePreference.isEnabled())
				{
					return;
				}

				this.button = button;
				this.setButtonVisible(true);
			}
			catch (error)
			{
				console.error(error);
			}
		}

		isCurrent(generation)
		{
			return !this.disposed && this.visible && generation === this.generation;
		}

		setButtonVisible(visible)
		{
			if (visible === this.buttonVisible)
			{
				return;
			}

			this.buttonVisible = visible;
			if (!this.button)
			{
				return;
			}

			this.button.setVoiceButton(
				this.layout,
				visible,
				visible ? () => this.getContext() : undefined,
			);
		}
	}

	module.exports = { VoiceButtonAdapter };
});
