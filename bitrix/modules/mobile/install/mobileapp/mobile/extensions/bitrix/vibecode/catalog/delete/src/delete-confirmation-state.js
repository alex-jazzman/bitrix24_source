jn.define('vibecode/catalog/delete/src/delete-confirmation-state', (require, exports, module) => {
	const normalizeTitle = (value) => (typeof value === 'string' ? value.replaceAll(/\s+/g, ' ').trim() : '');

	const isTitleConfirmed = (value, reference) => {
		const typedTitle = normalizeTitle(value);
		if (typedTitle === '')
		{
			return false;
		}

		return typedTitle === normalizeTitle(reference);
	};

	class DeleteConfirmationState
	{
		#reference;

		#value = '';

		#inFlight = false;

		constructor(reference)
		{
			this.#reference = typeof reference === 'string' ? reference : '';
		}

		setValue(value)
		{
			this.#value = typeof value === 'string' ? value : '';
		}

		canSubmit()
		{
			return isTitleConfirmed(this.#value, this.#reference);
		}

		beginSubmit()
		{
			if (this.#inFlight || !this.canSubmit())
			{
				return false;
			}

			this.#inFlight = true;

			return true;
		}

		finishSubmit()
		{
			this.#inFlight = false;
		}

		isInFlight()
		{
			return this.#inFlight;
		}
	}

	module.exports = {
		DeleteConfirmationState,
		isTitleConfirmed,
		normalizeTitle,
	};
});
