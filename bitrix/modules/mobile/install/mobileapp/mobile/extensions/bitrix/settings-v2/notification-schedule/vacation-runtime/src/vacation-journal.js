/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/vacation-journal
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/vacation-journal', (require, exports, module) => {
	const { VacationJournalAdapter } = require('settings-v2/notification-schedule/vacation-runtime/src/journal-adapter');
	const { LegacyClaimReader } = require('settings-v2/notification-schedule/vacation-runtime/src/legacy-claim-reader');
	const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
	const isAbsenceId = (value) => Number.isSafeInteger(value) && value > 0;
	const isCalendarDate = (value) => {
		if (typeof value !== 'string')
		{
			return false;
		}
		const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
		if (!match)
		{
			return false;
		}
		const date = new Date(0);
		date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
		date.setHours(12, 0, 0, 0);

		return date.getFullYear() === Number(match[1])
			&& date.getMonth() === Number(match[2]) - 1
			&& date.getDate() === Number(match[3]);
	};

	const resolveVacationScope = () => {
		try
		{
			const rawPortal = typeof currentDomain === 'string' ? currentDomain.trim() : '';
			const rawUserId = env?.userId;
			if (
				!['string', 'number'].includes(typeof rawUserId)
				|| !/^\d+$/.test(String(rawUserId))
				|| !isAbsenceId(Number(rawUserId))
			)
			{
				return null;
			}
			const portal = rawPortal.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
			if (!/^(?:[a-z0-9_-]+(?:\.[a-z0-9_-]+)*|\[[a-f0-9:]+\])(?::\d{1,5})?$/.test(portal))
			{
				return null;
			}
			const port = /:(\d+)$/.exec(portal);
			if (port && (Number(port[1]) < 1 || Number(port[1]) > 65535))
			{
				return null;
			}
			const userId = Number(rawUserId);

			return {
				key: 'vacation-journal:' + portal + ':' + userId + ':VACATION',
				legacyKey: 'pending-claim:' + rawPortal + ':' + userId,
			};
		}
		catch
		{
			return null;
		}
	};

	const normalizeEnvelope = (envelope) => {
		if (!isObject(envelope) || envelope.version !== 1 || !isObject(envelope.records))
		{
			return null;
		}
		const records = {};
		for (const [key, record] of Object.entries(envelope.records))
		{
			if (!isObject(record) || !isAbsenceId(record.absenceId) || key !== String(record.absenceId))
			{
				return null;
			}
			if (record.state === 'pending' && isCalendarDate(record.dateTo) && record.serverConfirmed === undefined)
			{
				records[key] = { absenceId: record.absenceId, state: 'pending', dateTo: record.dateTo };
			}
			else if (record.state === 'presenting' && record.dateTo === undefined && record.serverConfirmed === undefined)
			{
				records[key] = { absenceId: record.absenceId, state: 'presenting' };
			}
			else if (
				record.state === 'shown'
				&& record.dateTo === undefined
				&& (record.serverConfirmed === undefined || typeof record.serverConfirmed === 'boolean')
			)
			{
				records[key] = {
					absenceId: record.absenceId,
					state: 'shown',
					serverConfirmed: record.serverConfirmed === true,
				};
			}
			else
			{
				return null;
			}
		}

		return { version: 1, records };
	};

	class VacationJournal
	{
		constructor({
			adapter = new VacationJournalAdapter(),
			legacyReader = new LegacyClaimReader(),
			scopeResolver = resolveVacationScope,
		} = {})
		{
			this.adapter = adapter;
			this.legacyReader = legacyReader;
			this.scopeResolver = scopeResolver;
		}

		resolveScope()
		{
			try
			{
				const scope = this.scopeResolver();

				return typeof scope?.key === 'string' && scope.key !== ''
					&& typeof scope.legacyKey === 'string' && scope.legacyKey !== ''
					? scope : null;
			}
			catch
			{
				return null;
			}
		}

		async read(scope)
		{
			try
			{
				if (!scope?.key || !scope?.legacyKey)
				{
					return { status: 'unavailable' };
				}
				const snapshot = await this.adapter.read(scope.key);
				if (snapshot.status === 'available')
				{
					const envelope = normalizeEnvelope(snapshot.envelope);

					return envelope === null ? { status: 'unavailable' } : { status: 'available', records: envelope.records };
				}
				if (snapshot.status !== 'empty')
				{
					return { status: 'unavailable' };
				}
				const legacy = await this.legacyReader.read(scope.legacyKey);
				if (legacy.status === 'empty')
				{
					return { status: 'empty', records: {} };
				}
				const claim = legacy.claim;
				if (
					legacy.status !== 'available'
					|| !isObject(claim)
					|| claim.allowed !== true
					|| (claim.reason !== null && claim.reason !== undefined)
					|| !isAbsenceId(claim.absenceId)
					|| !isCalendarDate(claim.dateTo)
					|| (claim.shown !== undefined && typeof claim.shown !== 'boolean')
				)
				{
					return { status: 'unavailable' };
				}
				const record = claim.shown === true
					? { absenceId: claim.absenceId, state: 'shown', serverConfirmed: false }
					: { absenceId: claim.absenceId, state: 'presenting' };
				const records = { [claim.absenceId]: record };
				const written = await this.adapter.write(scope.key, { version: 1, records });

				return written ? { status: 'available', records } : { status: 'unavailable' };
			}
			catch
			{
				return { status: 'unavailable' };
			}
		}

		async update(scope, absenceId, transition)
		{
			if (!isAbsenceId(absenceId))
			{
				return false;
			}
			try
			{
				const snapshot = await this.read(scope);
				if (snapshot.status === 'unavailable')
				{
					return false;
				}
				const record = transition(snapshot.records[absenceId]);
				if (record === null)
				{
					return false;
				}

				return await this.adapter.write(scope.key, {
					version: 1,
					records: { ...snapshot.records, [absenceId]: record },
				});
			}
			catch
			{
				return false;
			}
		}

		ensurePending(scope, claim)
		{
			if (claim?.allowed !== true || (claim.reason !== null && claim.reason !== undefined) || !isCalendarDate(claim.dateTo))
			{
				return Promise.resolve(false);
			}

			return this.update(scope, claim.absenceId, (record) => (
				record === undefined || record.state === 'pending'
					? { absenceId: claim.absenceId, state: 'pending', dateTo: claim.dateTo } : null
			));
		}

		markPresenting(scope, absenceId)
		{
			return this.update(scope, absenceId, (record) => (
				record?.state === 'pending' ? { absenceId, state: 'presenting' } : null
			));
		}

		markShown(scope, absenceId)
		{
			return this.update(scope, absenceId, (record) => {
				if (record?.state === 'shown')
				{
					return record;
				}

				return record?.state === 'presenting' ? { absenceId, state: 'shown', serverConfirmed: false } : null;
			});
		}

		markConfirmed(scope, absenceId)
		{
			return this.update(scope, absenceId, (record) => (
				record?.state === 'shown' ? { ...record, serverConfirmed: true } : null
			));
		}
	}

	module.exports = { VacationJournal, resolveVacationScope, isCalendarDate };
});
