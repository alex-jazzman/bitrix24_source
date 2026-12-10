/**
 * @module note/kb/src/bridge
 */
jn.define('note/kb/src/bridge', (require, exports, module) => {
	const { Type } = require('type');
	const { NoteKbEvent, NoteKbFileSource } = require('note/kb/src/const');
	const { parseSheet, parseSheetClose, parseHeader, parseToast } = require('note/kb/src/page-models');

	// Only what the page is allowed to say. The names the shell sends back are deliberately out: an
	// event of the app coming from the web is not part of the contract.
	const INCOMING_EVENTS = Object.freeze([
		NoteKbEvent.PAGE_READY,
		NoteKbEvent.NAVIGATION_STATE,
		NoteKbEvent.LINK_OPEN,
		NoteKbEvent.FILE_OPEN,
		NoteKbEvent.FILE_PICK,
		NoteKbEvent.FILE_TEXT_PICK,
		NoteKbEvent.FILE_IMPORT_PICK,
		NoteKbEvent.FILE_UPLOAD_CANCEL,
		NoteKbEvent.SHEET_OPEN,
		NoteKbEvent.SHEET_CLOSE,
		NoteKbEvent.HEADER_SET,
		NoteKbEvent.TOAST_SHOW,
		NoteKbEvent.CLIPBOARD_COPY,
		NoteKbEvent.PEOPLE_PICK,
	]);

	function readNameFrom(source)
	{
		if (!Type.isPlainObject(source))
		{
			return '';
		}

		const name = source.eventType || source.type || source.name;

		return Type.isStringFilled(name) ? name : '';
	}

	function readEventName(event)
	{
		return readNameFrom(event) || readNameFrom(event.data) || readNameFrom(event.params);
	}

	function readEventData(event)
	{
		if (Type.isPlainObject(event.data))
		{
			return event.data;
		}

		if (Type.isPlainObject(event.params))
		{
			return event.params;
		}

		return {};
	}

	function readText(value)
	{
		return Type.isStringFilled(value) ? value : '';
	}

	function readCount(value)
	{
		return Type.isNumber(value) && Number.isFinite(value) ? value : 0;
	}

	const KNOWN_FILE_SOURCES = new Set(Object.values(NoteKbFileSource));

	// The known sources once each; none known is the same as none asked, and the picker offers them all.
	function readFileSources(value)
	{
		const sources = Array.isArray(value) ? value.filter((source) => KNOWN_FILE_SOURCES.has(source)) : [];

		return [...new Set(sources)];
	}

	function parseFilePick(data)
	{
		if (!Type.isStringFilled(data.pickId))
		{
			return null;
		}

		const payload = {
			pickId: data.pickId,
			documentId: readCount(data.documentId),
			collectionId: readCount(data.collectionId),
			multiple: data.multiple === true,
		};
		const sources = readFileSources(data.sources);
		if (sources.length > 0)
		{
			payload.sources = sources;
		}

		return payload;
	}

	// The person already chosen is marked in the picker; anything but a positive whole number is none.
	function parsePeoplePick(data)
	{
		if (!Type.isStringFilled(data.pickId))
		{
			return null;
		}

		const selectedId = Number.isInteger(data.selectedId) && data.selectedId > 0 ? data.selectedId : 0;

		return { pickId: data.pickId, selectedId };
	}

	// The two places a file of the import may come from; anything else lets the shell offer what it has.
	const IMPORT_SOURCES = new Set([NoteKbFileSource.FILES, NoteKbFileSource.DISK]);

	function readImportFormat(value)
	{
		if (!Type.isPlainObject(value) || !Array.isArray(value.extensions) || value.extensions.length === 0)
		{
			return null;
		}

		const extensions = value.extensions.filter((extension) => Type.isStringFilled(extension));
		const maxBytes = value.maxBytes;
		if (
			extensions.length !== value.extensions.length
			|| !Type.isNumber(maxBytes)
			|| !Number.isFinite(maxBytes)
			|| maxBytes <= 0
		)
		{
			return null;
		}

		const lowered = extensions.map((extension) => extension.toLowerCase());

		return { extensions: lowered, maxBytes, label: readText(value.label) || lowered[0] };
	}

	// The formats are the whole rule of the check before reading: a list the shell cannot read in full
	// is no rule at all, and the ask is dropped before a picker is shown rather than checked half-way.
	function readImportFormats(value)
	{
		if (!Array.isArray(value) || value.length === 0)
		{
			return null;
		}

		const formats = value.map((format) => readImportFormat(format));

		return formats.includes(null) ? null : formats;
	}

	function parseImportPick(data)
	{
		const formats = readImportFormats(data.formats);
		if (!Type.isStringFilled(data.pickId) || formats === null)
		{
			return null;
		}

		return {
			pickId: data.pickId,
			source: IMPORT_SOURCES.has(data.source) ? data.source : null,
			formats,
		};
	}

	function validateFor(name, data)
	{
		switch (name)
		{
			case NoteKbEvent.PAGE_READY:
				return { url: readText(data.url) };

			case NoteKbEvent.NAVIGATION_STATE:
				return {
					hasLayer: data.hasLayer === true,
					canGoBack: data.canGoBack === true,
					// A press the page answers carries its number back; a state of its own carries none,
					// and a number that is not one is the same as none.
					ackId: Type.isNumber(data.ackId) && Number.isFinite(data.ackId) ? data.ackId : null,
				};

			case NoteKbEvent.LINK_OPEN:
				return Type.isStringFilled(data.url) ? { url: data.url } : null;

			case NoteKbEvent.FILE_OPEN:
				return Type.isStringFilled(data.url)
					? { url: data.url, name: readText(data.name) }
					: null;

			case NoteKbEvent.FILE_PICK:
				return parseFilePick(data);

			// A text file is read whole and given to the page as a string, so there is nothing to say
			// about it beyond which ask it answers.
			case NoteKbEvent.FILE_TEXT_PICK:
				return Type.isStringFilled(data.pickId) ? { pickId: data.pickId } : null;

			case NoteKbEvent.FILE_IMPORT_PICK:
				return parseImportPick(data);

			case NoteKbEvent.FILE_UPLOAD_CANCEL:
				return Type.isStringFilled(data.uploadId) ? { uploadId: data.uploadId } : null;

			case NoteKbEvent.SHEET_OPEN:
				return parseSheet(data);

			case NoteKbEvent.SHEET_CLOSE:
				return parseSheetClose(data);

			case NoteKbEvent.HEADER_SET:
				return parseHeader(data);

			case NoteKbEvent.TOAST_SHOW:
				return parseToast(data);

			case NoteKbEvent.CLIPBOARD_COPY:
				return Type.isStringFilled(data.text) ? { text: data.text } : null;

			case NoteKbEvent.PEOPLE_PICK:
				return parsePeoplePick(data);

			default:
				return null;
		}
	}

	/**
	 * @param {*} event as the web view hands it over, in any of the forms the page sends it
	 * @return {?NoteKbIncomingEvent} null when the event is outside the contract
	 */
	function parseIncoming(event)
	{
		if (!Type.isPlainObject(event))
		{
			return null;
		}

		const name = readEventName(event);
		if (!INCOMING_EVENTS.includes(name))
		{
			return null;
		}

		const payload = validateFor(name, readEventData(event));

		return payload === null ? null : { name, payload };
	}

	function isValidSecret(secret)
	{
		return typeof secret === 'string' && secret.length === 64 && /^[0-9a-f]{64}$/.test(secret);
	}

	async function requestSecret()
	{
		const response = await BX.ajax.runAction('note.infrastructure.MobileBridgeController.issueSecret', {
			method: 'POST',
		});
		const secret = response?.data?.secret;
		if (!isValidSecret(secret))
		{
			throw new Error('Invalid bridge secret response');
		}

		return secret;
	}

	function secretsMatch(secret, candidate)
	{
		if (secret === null || typeof candidate !== 'string' || candidate.length !== secret.length)
		{
			return false;
		}

		let difference = 0;
		for (let index = 0; index < secret.length; index++)
		{
			difference |= secret.charCodeAt(index) ^ candidate.charCodeAt(index);
		}

		return difference === 0;
	}

	function createBridgeGate({ requestSecret: fetchSecret = requestSecret, deliver, scheduleRetry = setTimeout })
	{
		const retryDelays = [500, 1500, 4000, 10000];
		let secret = null;
		let pendingSecret = null;
		let inFlight = null;
		let deliveryRequested = false;
		let retryTimer = null;
		let retryCount = 0;

		function deliverSecret()
		{
			deliveryRequested = false;
			try
			{
				deliver(pendingSecret);
			}
			catch
			{
				secret = null;
				pendingSecret = null;
			}
		}

		function request()
		{
			if (inFlight !== null || retryTimer !== null)
			{
				return;
			}

			inFlight = Promise.resolve()
				.then(() => fetchSecret())
				.then((value) => {
					if (!isValidSecret(value))
					{
						throw new Error('Invalid bridge secret response');
					}

					pendingSecret = value;
					inFlight = null;
					retryCount = 0;
					if (deliveryRequested)
					{
						deliverSecret();
					}
				})
				.catch(() => {
					secret = null;
					pendingSecret = null;
					inFlight = null;
					if (deliveryRequested && retryCount < retryDelays.length)
					{
						retryTimer = scheduleRetry(() => {
							retryTimer = null;
							request();
						}, retryDelays[retryCount++]);
					}
					else
					{
						deliveryRequested = false;
						retryCount = 0;
					}
				});
		}

		return {
			prefetch()
			{
				if (secret === null && pendingSecret === null)
				{
					request();
				}
			},
			accept(event)
			{
				if (!Type.isPlainObject(event))
				{
					return null;
				}

				const name = readEventName(event);
				const { secret: candidate, ...data } = readEventData(event);
				const confirmsPendingSecret = secretsMatch(pendingSecret, candidate);
				if (confirmsPendingSecret || secretsMatch(secret, candidate))
				{
					const command = parseIncoming({ eventType: name, data });
					if (command && confirmsPendingSecret)
					{
						secret = pendingSecret;
						pendingSecret = null;
					}

					return command;
				}

				if (name === NoteKbEvent.PAGE_READY)
				{
					if (pendingSecret !== null)
					{
						deliverSecret();
					}
					else
					{
						deliveryRequested = true;
						request();
					}
				}

				return null;
			},
		};
	}

	module.exports = { parseIncoming, createBridgeGate };
});
