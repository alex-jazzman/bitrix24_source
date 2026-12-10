/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
this.BX.Disk.DockedUploaderInternal.Infrastructure = this.BX.Disk.DockedUploaderInternal.Infrastructure || {};
(function (exports, main_core) {
	'use strict';

	const KEY_PREFIX = 'bx-disk-docked-uploader-bizproc-params:';
	function normalizeSet(raw) {
		const candidate = raw ?? {};
		if (!main_core.Type.isNumber(candidate.storageId) || !main_core.Type.isStringFilled(candidate.scenario)) {
			return null;
		}
		if (!main_core.Type.isPlainObject(candidate.parameters) || !main_core.Type.isNumber(candidate.version)) {
			return null;
		}
		return {
			storageId: candidate.storageId,
			scenario: candidate.scenario,
			parameters: candidate.parameters,
			version: candidate.version
		};
	}
	function pairKey(set) {
		return `${set.storageId}:${set.scenario}`;
	}
	function normalize(raw) {
		const candidate = raw ?? {};
		if (!main_core.Type.isStringFilled(candidate.sessionId)) {
			return null;
		}
		const sets = [];
		(Array.isArray(candidate.sets) ? candidate.sets : []).forEach(rawSet => {
			const set = normalizeSet(rawSet);
			if (set !== null) {
				sets.push(set);
			}
		});
		return {
			sessionId: candidate.sessionId,
			queueIds: Array.isArray(candidate.queueIds) ? candidate.queueIds.filter(queueId => main_core.Type.isStringFilled(queueId)) : [],
			sets
		};
	}
	class BizProcParamsStoreService {
		read() {
			try {
				const raw = window.localStorage.getItem(this.#key());
				return raw === null ? null : normalize(JSON.parse(raw));
			} catch {
				return null;
			}
		}
		write(session) {
			try {
				window.localStorage.setItem(this.#key(), JSON.stringify(this.#merge(session)));
			} catch {
			}
		}
		clear() {
			try {
				window.localStorage.removeItem(this.#key());
			} catch {
			}
		}
		#merge(session) {
			const stored = this.read();
			if (stored === null) {
				return session;
			}
			const sets = new Map();
			stored.sets.forEach(set => sets.set(pairKey(set), set));
			session.sets.forEach(set => {
				const kept = sets.get(pairKey(set));
				if (kept === undefined || set.version >= kept.version) {
					sets.set(pairKey(set), set);
				}
			});
			return {
				sessionId: session.sessionId,
				queueIds: [...new Set([...stored.queueIds, ...session.queueIds])],
				sets: [...sets.values()]
			};
		}
		#key() {
			return `${KEY_PREFIX}${main_core.Loc.getMessage('USER_ID') ?? '0'}`;
		}
	}
	const BizProcParamsStore = new BizProcParamsStoreService();

	exports.BizProcParamsStore = BizProcParamsStore;
	exports.normalizeSet = normalizeSet;

})(this.BX.Disk.DockedUploaderInternal.Infrastructure.Service = this.BX.Disk.DockedUploaderInternal.Infrastructure.Service || {}, BX);
//# sourceMappingURL=bizproc-params-store.bundle.js.map
