function createAttemptKey()
{
	const bytes = new Uint8Array(16);
	if (globalThis.crypto?.getRandomValues)
	{
		globalThis.crypto.getRandomValues(bytes);
	}
	else
	{
		for (let index = 0; index < bytes.length; index++)
		{
			bytes[index] = Math.floor(Math.random() * 256);
		}
	}

	bytes[6] = (bytes[6] & 0x0F) | 0x40;
	bytes[8] = (bytes[8] & 0x3F) | 0x80;
	const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`
		+ `-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function copyPresentation(presentation)
{
	return presentation && {
		...presentation,
		items: presentation.items.map((item) => ({ ...item })),
	};
}

function isCaptchaEntry(name)
{
	return name === 'recaptcha' || name === 'yandexSmartCaptcha';
}

function sameEntries(first, second)
{
	// Guest tracking consumes the previous trace, while retries must reuse the first request.
	return first.length === second.length
		&& first.every(([name, value], index) => (
			name === second[index][0]
			&& (name === 'trace' || isCaptchaEntry(name) || value === second[index][1])
		));
}

function sameAnswers(first, second)
{
	return first.length === second.length
		&& first.every((answer, index) => (
			answer.documentId === second[index].documentId
			&& answer.versionId === second[index].versionId
			&& answer.accepted === second[index].accepted
		));
}

function isPositiveId(value)
{
	return Number.isSafeInteger(value) && value > 0;
}

function requirePresentation(presentation)
{
	if (
		!presentation
		|| typeof presentation.presentationToken !== 'string'
		|| presentation.presentationToken.length === 0
		|| !Number.isSafeInteger(presentation.sourceRevision)
		|| presentation.sourceRevision < 0
		|| typeof presentation.presentedAt !== 'string'
		|| presentation.presentedAt.length === 0
		|| !Array.isArray(presentation.items)
		|| presentation.items.some((item) => (
			!item
			|| !isPositiveId(item.documentId)
			|| !isPositiveId(item.versionId)
			|| !Number.isSafeInteger(item.bindingRevision)
			|| item.bindingRevision < 0
			|| typeof item.label !== 'string'
			|| typeof item.text !== 'string'
			|| typeof item.textHash !== 'string'
			|| item.textHash.length === 0
			|| typeof item.checked !== 'boolean'
			|| typeof item.required !== 'boolean'
			|| (item.notice !== undefined && typeof item.notice !== 'string')
		))
	)
	{
		throw new Error('Invalid legal presentation');
	}

	return {
		presentationToken: presentation.presentationToken,
		sourceRevision: presentation.sourceRevision,
		presentedAt: presentation.presentedAt,
		items: presentation.items.map((item) => ({
			documentId: item.documentId,
			versionId: item.versionId,
			bindingRevision: item.bindingRevision,
			label: item.label,
			text: item.text,
			textHash: item.textHash,
			checked: item.checked,
			required: item.required,
			notice: item.notice ?? '',
		})),
	};
}

class LegalDocumentsService
{
	constructor(options)
	{
		this._presentation = null;
		this._attemptKey = null;
		this._attemptSnapshot = null;
		this._loadErrorCode = null;
		this._generation = 0;
		this._destroyed = false;
		this._formId = options.formId;
		this._context = options.context || {};
		this._enabled = options.enabled === true;
		this._request = options.request;
	}

	async load()
	{
		if (this._destroyed || !this._enabled)
		{
			return null;
		}

		const generation = ++this._generation;
		this._presentation = null;
		this._loadErrorCode = null;
		this.beginNewAttempt();
		if (typeof this._request !== 'function')
		{
			throw new Error('Legal presentation transport unavailable');
		}

		try
		{
			const result = await this._request({ ...this._context, formId: this._formId });
			if (this._destroyed || generation !== this._generation)
			{
				return null;
			}

			this._presentation = requirePresentation(result);

			return this.getPresentation();
		}
		catch (error)
		{
			if (!this._destroyed && generation === this._generation)
			{
				this._presentation = null;
				this._loadErrorCode = error?.code || 'FEATURE_UNAVAILABLE';
			}

			throw error;
		}
	}

	getPresentation()
	{
		return copyPresentation(this._presentation);
	}

	getLoadErrorCode()
	{
		return this._loadErrorCode;
	}

	canSubmit()
	{
		return !this._enabled || this._presentation !== null;
	}

	getPresentationGeneration()
	{
		return this.canSubmit() ? this._generation : null;
	}

	getGeneration()
	{
		return this._generation;
	}

	isPresentationCurrent(generation)
	{
		return !this._destroyed && this.canSubmit() && generation === this._generation;
	}

	getAttemptKey()
	{
		if (!this.canSubmit() || this._destroyed)
		{
			throw new Error('Legal presentation unavailable');
		}

		if (this._attemptKey === null)
		{
			this._attemptKey = createAttemptKey();
		}

		return this._attemptKey;
	}

	prepareSubmission(answers, formData)
	{
		if (
			!this._enabled
			|| this._destroyed
			|| !this._presentation
			|| !Array.isArray(answers)
			|| !formData
			|| typeof formData.entries !== 'function'
			|| typeof formData.has !== 'function'
			|| formData.has('legalDocuments')
		)
		{
			throw new Error('Invalid legal submission');
		}

		const expected = new Set(this._presentation.items.map(
			(item) => `${item.documentId}:${item.versionId}`,
		));
		const received = new Set();
		if (answers.length !== expected.size || answers.some((answer) => {
			const key = `${answer?.documentId}:${answer?.versionId}`;
			if (!expected.has(key) || received.has(key) || typeof answer.accepted !== 'boolean')
			{
				return true;
			}
			received.add(key);

			return false;
		}))
		{
			throw new Error('Invalid legal submission answers');
		}

		const nextAnswers = answers.map((answer) => ({
			documentId: answer.documentId,
			versionId: answer.versionId,
			accepted: answer.accepted,
		}));
		const entries = [...formData.entries()];
		const token = this._presentation.presentationToken;
		if (
			!this._attemptSnapshot
			|| this._attemptSnapshot.token !== token
			|| !sameAnswers(this._attemptSnapshot.answers, nextAnswers)
			|| !sameEntries(this._attemptSnapshot.entries, entries)
		)
		{
			this._attemptKey = createAttemptKey();
			this._attemptSnapshot = {
				token,
				answers: nextAnswers,
				entries,
				formDataConstructor: formData.constructor,
			};
		}
		else
		{
			this._attemptSnapshot.entries = this._attemptSnapshot.entries.map(([name, value], index) => (
				[name, isCaptchaEntry(name) ? entries[index][1] : value]
			));
		}

		return {
			presentationToken: this._attemptSnapshot.token,
			attemptKey: this._attemptKey,
			answers: this._attemptSnapshot.answers.map((answer) => ({ ...answer })),
		};
	}

	getPreparedFormData()
	{
		if (!this._attemptSnapshot || !this.canSubmit() || this._destroyed)
		{
			throw new Error('Legal submission unavailable');
		}

		const formData = new this._attemptSnapshot.formDataConstructor();
		this._attemptSnapshot.entries.forEach(([name, value]) => formData.append(name, value));
		formData.set('legalDocuments', JSON.stringify({
			presentationToken: this._attemptSnapshot.token,
			attemptKey: this._attemptKey,
			answers: this._attemptSnapshot.answers,
		}));

		return formData;
	}

	beginNewAttempt()
	{
		this._attemptKey = null;
		this._attemptSnapshot = null;
	}

	changeForm(formId, context = {})
	{
		this.invalidate();
		this._formId = formId;
		this._context = context;
	}

	invalidate()
	{
		this._generation++;
		this._presentation = null;
		this._loadErrorCode = null;
		this.beginNewAttempt();
	}

	destroy()
	{
		this._destroyed = true;
		this.invalidate();
	}
}

export { LegalDocumentsService };
