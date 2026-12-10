/**
 * @module disk/destination-picker/src/api
 */
jn.define('disk/destination-picker/src/api', (require, exports, module) => {
	const { Type } = require('type');
	const { isOffline } = require('device/connection');

	const ACTION_NAMESPACE = 'disk.api.Destination.';

	// What the transport reports for every answer outside 2xx, whatever the action itself said
	const TRANSPORT_ERROR_CODE = 'NETWORK_ERROR';

	// Deliberately outside every closed list below, so that one normalization sends a broken transport
	// down the very same path as a reason the server invented
	const TRANSPORT_FAILURE = 'transport';

	const GONE_TARGETS = new Map([
		['folder_gone', 'folder'],
		['storage_gone', 'storage'],
		['object_gone', 'object'],
	]);

	const DENIED_REASONS = new Set([
		'no_rights',
		'storage_restricted',
		'no_space',
		'already_here',
		'source_subtree',
	]);

	const NAME_REJECTIONS = new Set(['name_empty', 'invalid_characters', 'name_taken']);

	// The place already holds the name of the object being carried there. It is the answer of the run
	// about an object that exists, and not a rule broken by a name that was typed, so it stays apart from
	// the rejections above: what the two ask of the person has nothing in common.
	const NAME_CONFLICT = 'name_conflict';

	const FAILED_OUTCOME = Object.freeze({ status: 'failed' });

	/**
	 * Digs the code of a refusal out of the rejection of the transport.
	 *
	 * A refused action names its reason in the body of the answer, but the request rejects on every status
	 * outside 2xx without reading that body: the transport then reports `NETWORK_ERROR` and keeps the
	 * original rejection beside it, the response among it. So the body is read from there, and only its
	 * code is taken - the message of the server stays behind.
	 *
	 * @param {?DestinationRejection} rejection
	 * @return {string} code of the refusal, or the transport failure when the rejection carries none
	 */
	const readErrorCode = (rejection) => {
		let code = rejection?.errors?.[0]?.code;

		if (!Type.isStringFilled(code) || code === TRANSPORT_ERROR_CODE)
		{
			try
			{
				const answer = JSON.parse(rejection?.data?.ajaxRejectData?.xhr?.responseText);
				code = answer?.errors?.[0]?.code;
			}
			catch
			{
				// nothing answered, or the answer was not the body of an action
			}
		}

		return Type.isStringFilled(code) && code !== TRANSPORT_ERROR_CODE ? code : TRANSPORT_FAILURE;
	};

	/**
	 * Reduces one answer of the destination domain to a single closed outcome.
	 *
	 * The domain answers through two channels that carry the same set of reasons: the verdict of a
	 * successful answer and the code of a refusal. Everything the closed lists do not name - a reason the
	 * server invented, a refusal that belongs to the object instead of the verdict, a broken transport -
	 * becomes a plain failure. Server wording never travels out of here: the interface picks its own.
	 *
	 * @param {?DestinationVerdict} verdict of a successful answer, null when the answer carries none
	 * @param {?string} errorCode of a refusal, null when the call went through
	 * @return {DestinationOutcome}
	 */
	const normalizeOutcome = (verdict, errorCode) => {
		const reason = Type.isStringFilled(errorCode) ? errorCode : verdict?.reason;

		if (!Type.isStringFilled(reason))
		{
			// a verdict denying without naming a reason is not read as permission
			return Type.isNil(verdict) || verdict.allowed === true
				? { status: 'allowed', nameConflict: verdict?.nameConflict === true }
				: FAILED_OUTCOME;
		}

		const goneTarget = GONE_TARGETS.get(reason);
		if (Type.isStringFilled(goneTarget))
		{
			return { status: 'gone', target: goneTarget };
		}

		if (DENIED_REASONS.has(reason))
		{
			return { status: 'denied', reason };
		}

		if (reason === NAME_CONFLICT)
		{
			return { status: 'name_conflict' };
		}

		if (NAME_REJECTIONS.has(reason))
		{
			return { status: 'name_rejected', reason };
		}

		return FAILED_OUTCOME;
	};

	/**
	 * Calls one action of the destination domain and always settles with something the normalization can
	 * read: the payload of a successful answer or the code of a refusal, never a pending promise and never
	 * a thrown error.
	 *
	 * @param {string} method
	 * @param {Record<string, string|number>} data
	 * @return {Promise<{ payload: ?Record<string, unknown>, errorCode: ?string }>}
	 */
	const requestDestination = async (method, data) => {
		if (isOffline())
		{
			return { payload: null, errorCode: TRANSPORT_FAILURE };
		}

		try
		{
			const response = await BX.ajax.runAction(`${ACTION_NAMESPACE}${method}`, { data });

			return { payload: response?.data ?? null, errorCode: null };
		}
		catch (rejection)
		{
			return { payload: null, errorCode: readErrorCode(rejection) };
		}
	};

	/**
	 * Storages the object may be put into, grouped the way the sidebar shows them. A storage the person
	 * cannot write into is already absent; a storage locked by the tariff stays, carrying its restriction.
	 *
	 * @param {DestinationStoragesParams} params
	 * @return {Promise<DestinationStoragesResult>}
	 */
	async function getDestinationStorages({ objectId, operation })
	{
		const { payload, errorCode } = await requestDestination('getStorages', { objectId, operation });

		return {
			outcome: normalizeOutcome(null, errorCode),
			groups: Type.isArray(payload?.groups) ? payload.groups : [],
		};
	}

	/**
	 * One level of folders inside `folderId`, every row with a fresh verdict of its own. The order of the
	 * rows is the server's.
	 *
	 * @param {DestinationLevelParams} params
	 * @return {Promise<DestinationLevelResult>}
	 */
	async function listDestinationFolders({ objectId, folderId, operation })
	{
		const { payload, errorCode } = await requestDestination('listFolders', {
			objectId,
			folderId,
			operation,
		});

		return {
			outcome: normalizeOutcome(null, errorCode),
			items: Type.isArray(payload?.items) ? payload.items : [],
		};
	}

	/**
	 * Folders of the chosen disk the query names, wherever under its root they lie. A row is a row of a
	 * level plus the path it was found at, and its verdict comes from the same resolver, so a folder found
	 * by the search answers exactly what the same folder answers inside its own level.
	 *
	 * The query goes as it was typed. Which names it opens is the rule of the server, and an empty one is
	 * refused there - so nothing is searched for until the caller has something to search for.
	 *
	 * @param {DestinationSearchParams} params
	 * @return {Promise<DestinationSearchResult>}
	 */
	async function searchDestinationFolders({ objectId, storageId, operation, query })
	{
		const { payload, errorCode } = await requestDestination('searchFolders', {
			objectId,
			storageId,
			operation,
			query,
		});

		return {
			outcome: normalizeOutcome(null, errorCode),
			items: Type.isArray(payload?.items) ? payload.items : [],
		};
	}

	/**
	 * Asks the domain what happens to the object in the chosen folder. The answer is never cached: rights,
	 * tariff and free space may change while the person is choosing.
	 *
	 * @param {DestinationLevelParams} params
	 * @return {Promise<DestinationOutcome>}
	 */
	async function checkDestination({ objectId, folderId, operation })
	{
		const { payload, errorCode } = await requestDestination('check', { objectId, folderId, operation });

		return normalizeOutcome(payload?.verdict ?? null, errorCode);
	}

	/**
	 * Runs the operation on the chosen pair. The verdict of the check is not carried along and would not be
	 * trusted anyway: the server resolves rights, tariff, free space and the name again, and a refusal
	 * comes back as the code of that resolution. A name already taken in the target folder is refused as
	 * well unless the policy allows keeping both, and the object then stays where it was.
	 *
	 * @param {DestinationApplyParams} params
	 * @return {Promise<DestinationApplyResult>}
	 */
	async function applyDestination({ objectId, folderId, operation, conflictPolicy })
	{
		const { payload, errorCode } = await requestDestination('apply', {
			objectId,
			folderId,
			operation,
			conflictPolicy,
		});

		return {
			outcome: normalizeOutcome(null, errorCode),
			object: payload?.object ?? null,
			destination: payload?.destination ?? null,
		};
	}

	/**
	 * Creates a folder inside the chosen one. The name is not judged here: an empty name, a forbidden
	 * character and a name already taken are three distinct refusals of the server, and the field shows the
	 * one that came back.
	 *
	 * Two answers come back at once, and they are about different things. `outcome` answers for the creation
	 * alone. `placeOutcome` is the verdict the new folder arrives with, reduced the same way the pre-check of
	 * a place is: it is what the check would have answered about this folder, which is what lets the picker
	 * step inside without asking. A folder that came without a verdict is no answer about a place at all, so
	 * it fails instead of passing for permission.
	 *
	 * @param {DestinationCreateFolderParams} params
	 * @return {Promise<DestinationCreateFolderResult>}
	 */
	async function createDestinationFolder({ objectId, parentFolderId, name, operation })
	{
		const { payload, errorCode } = await requestDestination('createFolder', {
			objectId,
			parentFolderId,
			name,
			operation,
		});

		const folder = payload?.folder ?? null;
		const verdict = folder?.verdict ?? null;

		return {
			outcome: normalizeOutcome(null, errorCode),
			folder,
			placeOutcome: verdict ? normalizeOutcome(verdict, null) : FAILED_OUTCOME,
		};
	}

	module.exports = {
		getDestinationStorages,
		listDestinationFolders,
		searchDestinationFolders,
		checkDestination,
		applyDestination,
		createDestinationFolder,
	};
});
