/**
 * @module intent/handlers/src/check-in
 */
jn.define('intent/handlers/src/check-in', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	// the global BX.ajax.runAction is hung by the transport factory on whoever requires it, and the
	// code of the section is applied from background, where nobody raised `rest`
	const { runAction } = require('rest/transport');
	const { PerfPoint } = require('debug/prism');

	const CONSUME_INTENT_ACTION = 'stafftrack.CheckIn.consumeHandoffIntent';

	/**
	 * An intent the server has already handed over, waiting for a drawer to open with it. The server
	 * gives it away once and forgets it, so an intent dropped after a failed load would take the chat
	 * with it for good: the person would come back to a drawer without the chat and with nothing left
	 * to ask for it with.
	 *
	 * @type {?object}
	 */
	let heldIntent = null;

	/**
	 * The chat the person picked on the portal before the transition code was shown. The server hands it
	 * over once and decides itself what may be handed over, so the answer is taken as it comes.
	 *
	 * A request that failed is indistinguishable here from an intent that never existed, and neither of
	 * them keeps the box from opening: with the server out of reach the check-in would not be sent anyway.
	 *
	 * @return {Promise<object>}
	 */
	const consumeHandoffIntent = () => {
		return runAction(CONSUME_INTENT_ACTION, { json: {} })
			.then((response) => response?.data ?? {})
			.catch(() => ({}));
	};

	/**
	 * The intent of the transition from wherever it is still to be had: an intent already handed over but
	 * never opened waits here, and asking the server for it a second time would answer with nothing.
	 *
	 * @return {Promise<object>}
	 */
	const takeHandoffIntent = () => {
		if (!heldIntent)
		{
			return consumeHandoffIntent();
		}

		const intent = heldIntent;
		heldIntent = null;

		return Promise.resolve(intent);
	};

	/**
	 * The entry of the check-in domain, or nothing at all. The refusal of the load ends here on purpose:
	 * the intent travels beside it, and a rejected pair would carry the intent away with it.
	 *
	 * @param {PerfPoint} point
	 * @return {Promise<?object>}
	 */
	const loadCheckInEntry = (point) => {
		return requireLazy('stafftrack:entry')
			.then((extension) => extension?.Entry ?? null)
			.catch((error) => {
				console.error(error);

				return null;
			})
			.then((entry) => {
				point.endPoint('Load Entry', { available: Boolean(entry) });

				return entry;
			});
	};

	/**
	 * The opening is not awaited by the chain that asked for it, so the measurement follows it on a
	 * promise of its own: the point is closed whichever way the opening ends, and a refused opening is
	 * answered here instead of being left as a rejection nobody reads.
	 *
	 * @param {PerfPoint} point
	 * @param {Promise<void>} opening
	 */
	const measureOpening = (point, opening) => {
		void Promise.resolve(opening)
			.finally(() => {
				point.endPoint('Open Drawer');
				point.end();
			})
			.catch(console.error)
		;
	};

	/**
	 * The intent and the extension of the check-in do not depend on each other, and the box is opened
	 * after the slower of the two: the code is applied at the start of the application on a mobile
	 * network, where waiting for the answer before the load would be paid in full.
	 */
	const openCheckIn = (openSettings) => {
		// the two phases run in parallel, so each one is timed on its own promise
		const point = new PerfPoint('StaffTrack Check-in Handoff', openSettings ? 'settings' : 'check-in').start();

		point.startPoint('Consume Intent');
		point.startPoint('Load Entry');

		return Promise.all([
			takeHandoffIntent().then((intent) => {
				point.endPoint('Consume Intent', { hasChat: Boolean(intent.dialogId) });

				return intent;
			}),
			loadCheckInEntry(point),
		])
			.then(([intent, Entry]) => {
				if (!Entry)
				{
					// A live intent waits for the next application of the code instead of being spent on a
					// drawer that never opened. The settings let it go - it belongs to the chat transition -
					// and an empty answer is not worth keeping: the server is still free to be asked.
					if (!openSettings && intent.chatExpected === true)
					{
						heldIntent = intent;
					}

					point.end();

					return;
				}

				const chat = openSettings
					// the settings are an entry point of their own: the chat of the transition does not
					// follow the person into them (SDD-web-qr-chat-handoff, [P2.T4])
					? { dialogName: null, dialogId: null, source: null, chatExpected: false }
					: {
						dialogName: intent.dialogName ?? null,
						dialogId: intent.dialogId ?? null,
						source: intent.source ?? null,
						chatExpected: intent.chatExpected === true,
					};

				point.startPoint('Open Drawer');
				measureOpening(point, Entry.openCheckIn({ ...chat, openSettings }));
			})
			.catch((error) => {
				point.end();
				console.error(error);
			});
	};

	/**
	 * @type {IntentActionEntry[]}
	 */
	const intentActions = [
		{ codes: 'check-in', action: () => openCheckIn(false) },
		{ codes: 'check-in-settings', action: () => openCheckIn(true) },
	];

	module.exports = { intentActions };
});
