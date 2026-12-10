import { Reflection } from 'main.core';

import { Analytics } from 'call.lib.analytics';
import { buildSeriesKey, ReconnectTarget } from 'call.lib.reconnect-history';

import { getUnknownErrorType } from './get-unknown-error-type';

/**
 * The named outcomes the event can carry in `status`. The literals live in the analytics markup
 * next to the other statuses and repeat the outcomes of the library, so one string addresses both.
 * A refusal of the media server is the only other outcome, and it is built below.
 */
const SeriesStatus = {
	success: 'success',
	notConnected: 'not_connected',
	notRecovered: 'not_recovered',
	escalated: 'escalated',
};

const MAX_ERROR_CODE_LENGTH = 100;
const CLIENT_UNCLASSIFIED_ERROR_CODE = 'CLIENT_UNCLASSIFIED';
const UNKNOWN_CONNECTION_TYPE = 'unknown';

/**
 * The top line of an entry of the accident log, the part of it that is a value of a closed set: the
 * fold of the log groups by that line, so everything that changes from series to series - the
 * interlocutor, the counter, the time - lives in the error object instead.
 */
const REASON_ENTRY_PREFIX = 'reconnect: ';
const RESULT_ENTRY_PREFIX = 'reconnect_result: ';
const UNKNOWN_REASON = 'UNKNOWN';
const MAX_ENTRY_MESSAGE_LENGTH = 100;

/**
 * The kind of the series, told apart by the third argument of `addLog` the way the record of the
 * copilot tells its subsystem apart. Without it the outcome of a media server series and the outcome
 * of a peer series of one call fold into a single group: their top line, room and source would all
 * match, and the fields of the group would be taken from whichever came first.
 */
const EntrySource = {
	[ReconnectTarget.MediaServer]: 'reconnect_mediaserver',
	[ReconnectTarget.Peer]: 'reconnect_peer',
};

/**
 * The name of the error object of an entry: a fixed one for the entry of the start, and one per
 * outcome for the entry of the end. A refusal of the media server takes the default, because the
 * payload of the event is `{ code, message }` and carries no name, while the code itself already
 * stands in the top line. A status outside the table takes the default as well, so a new outcome of
 * the library never leaves with `name: undefined`. A move to the media server keeps a name of its
 * own: the connection to the interlocutor did not fail, it changed transport.
 */
const SERIES_STARTED_ENTRY_NAME = 'ReconnectStarted';
const DEFAULT_OUTCOME_ENTRY_NAME = 'ReconnectFailed';
const OutcomeEntryName = {
	[SeriesStatus.notRecovered]: 'NotRecovered',
	[SeriesStatus.notConnected]: 'NotConnected',
	[SeriesStatus.escalated]: 'Escalated',
};

/**
 * Two analytics events per reconnect series: one when it opens, one when it ends. The controller
 * decides both, because the engines limit reconnect events differently: some raise one event per
 * series, others one on every attempt.
 *
 * A series that did not end in a recovery leaves a pair of entries in the accident log as well.
 *
 * The series itself belongs to the reconnect history of the call object; kept here is a snapshot
 * of the series this controller saw start. Without it a recovery cannot be told from an ordinary
 * join, since the engines raise the same event for both, and an outcome could leave under the
 * identifier of the next call.
 *
 * Snapshots are addressed the way the library addresses series: by the target and, for an
 * interlocutor, by the user id, so that the series of two interlocutors never share one.
 */
export class ReconnectSeriesReporter
{
	#getCall;
	#getCallId;
	#getCallType;
	#isVpnActive;

	#snapshots = new Map();

	/**
	 * @param {Object} options
	 * @param {Function} options.getCall the call the controller holds right now, or null
	 * @param {Function} options.getCallId the analytics identifier of that call
	 * @param {Function} options.getCallType the analytics type of that call
	 * @param {Function} options.isVpnActive whether the desktop app reports a VPN
	 */
	constructor({ getCall, getCallId, getCallType, isVpnActive })
	{
		this.#getCall = getCall;
		this.#getCallId = getCallId;
		this.#getCallType = getCallType;
		this.#isVpnActive = isVpnActive;
	}

	/**
	 * A reconnect attempt reached the controller. The event goes out on the first attempt of the
	 * series only, and the series is remembered so its outcome can be reported later.
	 *
	 * @param {Object} event payload of CallEvent.onReconnecting
	 */
	reportSeriesStarted(event)
	{
		const key = readSeriesKey(event);
		const series = this.#getSeries(key);

		// An engine that keeps no history limits the event by itself: VoximplantCall raises it once
		// per series through its own reconnectionEventCount setter.
		if (!series)
		{
			this.#sendInitiation(event);

			return;
		}

		if (!this.#isSeriesCounted(key.target))
		{
			return;
		}

		const snapshotKey = buildSeriesKey(key);
		// The plain engines raise the event on every attempt and the snapshot is rebuilt with it, so
		// the values that belong to the moment the series opened are carried over, not read again.
		const openSnapshot = series.attempts === 1 ? null : this.#snapshots.get(snapshotKey);

		this.#snapshots.set(snapshotKey, {
			...key,
			callId: this.#getCallId(),
			reason: series.reason,
			reasonInfo: openSnapshot ? openSnapshot.reasonInfo : (event?.reconnectionReasonInfo ?? null),
			attempts: series.attempts,
			// Only a peer event carries the flag; the media server path leaves it false whatever
			// the state of the connection, so it is kept out of the media server snapshot.
			hasEverConnected: key.target === ReconnectTarget.Peer && Boolean(event?.hasEverConnected),
			networkState: openSnapshot ? openSnapshot.networkState : readNetworkState(),
		});

		if (series.attempts === 1)
		{
			this.#sendInitiation(event);
		}
	}

	/**
	 * The connection is back. The library is told first, so an ordinary join does not leave the series
	 * of a failed first join open for the next real reconnect to continue. Only a series this
	 * controller saw start is reported: the same event arrives on an ordinary join as well.
	 *
	 * @param {Object} event payload of CallEvent.onReconnected
	 */
	reportSeriesRecovered(event)
	{
		const key = readSeriesKey(event);

		// The result is no guard here: the engines record the success in the library before raising the
		// event, so on the regular path the series is already closed. A second outcome is stopped by
		// the snapshot being taken.
		this.#closeSeries(key, SeriesStatus.success);

		const snapshot = this.#takeSnapshot(key);
		if (snapshot)
		{
			this.#sendResult(snapshot, SeriesStatus.success);
		}
	}

	/**
	 * The engine reached a moment that ends the series of one interlocutor: the peer gave up after
	 * too many attempts, or the call moved to the media server. The engine picks the value there,
	 * where the state that decides it lives; left here is closing the series and sending the event.
	 * A moment that names a series this controller does not hold passes in silence: the limit of
	 * attempts lives for the whole call and fires again on every later attempt.
	 *
	 * @param {Object} event payload of CallEvent.onReconnectSeriesOutcome
	 */
	reportSeriesOutcome(event)
	{
		const status = toSeriesStatus(event?.reconnectionOutcome);
		if (!status)
		{
			return;
		}

		this.#reportOutcome(readSeriesKey(event), status);
	}

	/**
	 * The media server refused the room data. The code is already collected on the error object
	 * itself; here it goes through the second step the connect event uses. The message travels
	 * beside the status: it is the only part of the refusal the status does not carry, and the
	 * error object itself is of no use once the outcome is sent.
	 *
	 * @param {Object} error payload of CallEvent.onReconnectingFailed, `{ code, message }`
	 */
	reportSeriesFailed(error)
	{
		this.#reportOutcome(
			{ target: ReconnectTarget.MediaServer, userId: null },
			toServerErrorStatus(error),
			error?.message,
		);
	}

	/**
	 * The call is gone. Every series still open at this moment never got its connection back and
	 * will not get it. The media server has no limit of attempts to give up at, so this is the only
	 * moment its series learns its outcome; a peer series can also end here when neither the limit
	 * nor a move to the media server came first.
	 *
	 * The snapshots are the list, not the library: only a snapshot carries the identifier of the
	 * call the outcome belongs to.
	 */
	reportCallLost()
	{
		const failures = [];

		// Every entry is dropped by the report of its own outcome, which a map iterator tolerates.
		for (const snapshot of this.#snapshots.values())
		{
			const { target, userId } = snapshot;

			// A snapshot is dropped before its outcome leaves, and the loss of the call is the last
			// moment the series still open reach: a throw escaping the loop would cost every series
			// after the first one its entries for good. So the loop is finished and the throw travels
			// after it - the first one, the very one that would have left from here before.
			try
			{
				this.#reportOutcome({ target, userId }, toLostSeriesStatus(snapshot));
			}
			catch (error)
			{
				failures.push(error);
			}
		}

		if (failures.length > 0)
		{
			throw failures[0];
		}
	}

	#reportOutcome(key, status, failureMessage = null)
	{
		const snapshot = this.#takeSnapshot(key);
		if (!snapshot)
		{
			return;
		}

		// The library owns the outcome of a series and records it once. A series that already has one
		// keeps it, so a recovery this controller missed, or an outcome sent from an earlier point,
		// never produces a second event.
		if (!this.#closeSeries(key, status))
		{
			return;
		}

		this.#sendResult(snapshot, status, failureMessage);
	}

	/**
	 * Reconnecting to the media server before the call was ever established is a failed join, not a
	 * series: it is reported by the connect event and has no place here. A peer series has no such
	 * rule: a connection that never came up is an outcome of its own.
	 */
	#isSeriesCounted(target)
	{
		return target !== ReconnectTarget.MediaServer || Boolean(this.#getCall()?.CallApi?.wasConnected);
	}

	/**
	 * Reads the snapshot and drops it. Dropping guards against a second outcome of the same series
	 * while the call object is already dead and the library cannot be asked. A snapshot of a call
	 * the controller has already left is dropped silently: its identifier and context would be the
	 * next call's.
	 */
	#takeSnapshot(key)
	{
		const snapshotKey = buildSeriesKey(key);
		const snapshot = this.#snapshots.get(snapshotKey);
		if (!snapshot)
		{
			return null;
		}

		this.#snapshots.delete(snapshotKey);

		const callId = this.#getCallId();
		if (!callId || callId !== snapshot.callId)
		{
			return null;
		}

		// The counter lives in the library while the call object does; the snapshot keeps the last
		// known value for when it does not.
		const attempts = this.#getSeries(key)?.attempts;

		return attempts ? { ...snapshot, attempts } : snapshot;
	}

	#getSeries(key)
	{
		return this.#getCall()?.reconnectHistory?.getSeries(key) ?? null;
	}

	#closeSeries(key, status)
	{
		return Boolean(this.#getCall()?.reconnectHistory?.closeSeries({ ...key, outcome: status }));
	}

	#sendInitiation(event)
	{
		Analytics.getInstance().onReconnect({
			callId: this.#getCallId(),
			callType: this.#getCallType(),
			reconnectionReason: event?.reconnectionReason,
			reconnectionReasonInfo: event?.reconnectionReasonInfo,
			isVpnActive: this.#isVpnActive(),
		});
	}

	/**
	 * The single exit of an outcome. The analytics markup takes the status, the reason and the
	 * counter; `failureMessage` is the text of a refusal of the media server, which no status
	 * carries and which belongs to the explanation of the outcome.
	 *
	 * The channel of metrics goes first and the accident log second: the event is out before the
	 * branch that writes the entries, so a failure there costs the metrics nothing. The `finally` pays
	 * the other direction: a throw from the markup would take the pair of entries with it, and the
	 * entries are what such a failure is investigated by. The throw itself travels on.
	 */
	#sendResult(snapshot, status, failureMessage = null)
	{
		try
		{
			Analytics.getInstance().onReconnectResult({
				callId: snapshot.callId,
				callType: this.#getCallType(),
				status,
				reconnectionReason: snapshot.reason,
				attemptCount: snapshot.attempts,
				isVpnActive: this.#isVpnActive(),
			});
		}
		finally
		{
			if (status !== SeriesStatus.success)
			{
				writeSeriesEntries(snapshot, status, failureMessage);
			}
		}
	}
}

/**
 * A series that did not end in a recovery leaves a pair of entries in the accident log: the reason it
 * started and the outcome it reached. Both are written at the outcome - at the start the outcome is
 * unknown, and the rule of the pair is exactly that a recovered series leaves nothing. A move to the
 * media server is no exception: the whole history of the break is worth reading, and the entries say
 * which of them ended that way.
 *
 * The logger is taken from the namespace, not from the loader: a failure worth logging is often a
 * failure of the network, and a round trip in front of the record loses it exactly then. A page
 * without the logger - the channel is off - logs nothing and breaks nothing.
 */
function writeSeriesEntries(snapshot, status, failureMessage)
{
	const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
	const source = EntrySource[snapshot.target];

	void accidentLogger?.addLog(
		buildEntryError(SERIES_STARTED_ENTRY_NAME, snapshot, snapshot.reasonInfo),
		`${REASON_ENTRY_PREFIX}${snapshot.reason || UNKNOWN_REASON}`,
		source,
	);
	void accidentLogger?.addLog(
		buildEntryError(OutcomeEntryName[status] ?? DEFAULT_OUTCOME_ENTRY_NAME, snapshot, failureMessage),
		`${RESULT_ENTRY_PREFIX}${toEntryStatus(status)}`,
		source,
	);
}

/**
 * The error object of an entry. Its text carries four values in a fixed order - the identifier of the
 * interlocutor, the number of attempts, the state of the network at the start of the series and the
 * explanation. The explanation stands last as the part the budget of the provider cuts first, and a
 * value the series has no place for is left out together with its separator.
 *
 * The trace is dropped: on a synthetic error it points at the reporter rather than at the failure,
 * and fifty of them at 500 characters each would eat a third of the budget of a send batch.
 */
function buildEntryError(name, snapshot, explanation)
{
	const parts = [];

	if (snapshot.userId)
	{
		parts.push(`user ${snapshot.userId}`);
	}

	parts.push(
		`attempts ${snapshot.attempts}`,
		`${snapshot.networkState.online} ${snapshot.networkState.connectionType}`,
	);

	if (explanation)
	{
		parts.push(explanation);
	}

	const error = new Error(parts.join(', '));
	error.name = name;
	error.stack = '';

	return error;
}

/**
 * The status of the top line, made to match the status the analytics markup receives: the same
 * decoding and the same collapse of whitespace `onReconnectResult` applies. The bound runs last, on
 * the normalized status: a cut of the raw one can fall inside a percent-escape, and a broken escape
 * stops the decoding, so a code carrying `%20` and the same code carrying a plain space would leave
 * under two top lines - two groups of the fold for one status of the markup. Neither step can grow
 * the string, so the bound still holds whatever it decoded.
 *
 * Bounding at all is what keeps the provider from cutting the line: the prefix `reconnect_result: `
 * takes 18 of the 100 characters it keeps, and a line the provider cut is a group of its own in the
 * fold of the log. The bound cannot live in `toServerErrorStatus` instead: the status it builds goes
 * to the analytics markup as well, and there the bound is another one.
 */
function toEntryStatus(status)
{
	const normalized = Analytics.getInstance().safeDecode(String(status)).replaceAll(/\s+/g, '_');

	return normalized.slice(0, MAX_ENTRY_MESSAGE_LENGTH - RESULT_ENTRY_PREFIX.length);
}

/**
 * The key of the series the event is about. Only the plain engines name the target: on the bitrix
 * ones the event comes from the reconnectionEventCount setter, which carries nothing but the count,
 * and the media server is the only target they have. A user id belongs to a peer series alone, so
 * an id arriving on any other target is dropped rather than turned into a key of its own.
 */
function readSeriesKey(event)
{
	const target = event?.reconnectionTarget ?? ReconnectTarget.MediaServer;
	const userId = target === ReconnectTarget.Peer ? event?.userId ?? null : null;

	return { target, userId };
}

/**
 * The state of the network, read from the same sources as LogEntryProvider reads the metadata of a
 * log entry. It reads them when the entry is created, and the entry of a series is created at its
 * outcome, so the state of the start belongs to the snapshot. A browser without the Network
 * Information API leaves the type unknown rather than nothing.
 */
function readNetworkState()
{
	const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

	return {
		online: navigator.onLine ? 'online' : 'offline',
		connectionType: connection?.effectiveType || UNKNOWN_CONNECTION_TYPE,
	};
}

/**
 * The engine names the outcome in the vocabulary of the library, the event carries it in the
 * vocabulary of the analytics markup. The two repeat each other value for value, so a value the
 * markup does not know is a value that must not leave.
 */
function toSeriesStatus(outcome)
{
	return Object.values(SeriesStatus).includes(outcome) ? outcome : null;
}

/**
 * The outcome of a series the loss of the call ends. The media server has one; for an interlocutor
 * the connection that never came up is a different event from the one that came up and broke.
 */
function toLostSeriesStatus(snapshot)
{
	if (snapshot.target !== ReconnectTarget.Peer)
	{
		return SeriesStatus.notRecovered;
	}

	return snapshot.hasEverConnected ? SeriesStatus.notRecovered : SeriesStatus.notConnected;
}

/**
 * The refusal is turned into a code in two steps, the same two the connect event uses. The first one
 * runs on the error object itself, where it is still whole; the second refines an unknown code by
 * the text of the message.
 */
function toServerErrorStatus(error)
{
	const errorCode = error?.code;

	if (errorCode === CLIENT_UNCLASSIFIED_ERROR_CODE && error?.message)
	{
		return `error_${getUnknownErrorType(error.message)}`;
	}

	// The code comes from the server response and is not checked against a list, so bound it
	// the same way the markup bounds p3: cut the value, not the prefix.
	return `error_${String(errorCode).slice(0, MAX_ERROR_CODE_LENGTH)}`;
}
