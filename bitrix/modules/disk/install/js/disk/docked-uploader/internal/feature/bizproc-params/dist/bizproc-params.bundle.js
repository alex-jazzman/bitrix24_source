/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, disk_dockedUploader_internal_infrastructure_service_bizprocService, disk_dockedUploader_internal_infrastructure_service_bizprocParamsStore, disk_dockedUploader_internal_lib_broadcast, disk_dockedUploader_internal_lib_tabId, disk_dockedUploader_internal_model) {
	'use strict';

	class BizProcParamsManager {
		#byPair = new Map();
		#restored = new Map();
		#sessionId = null;
		#observedSeq = null;
		#observedOpen = false;
		#persistedQueues = '';
		#broadcast = null;
		#resetListeners = new Set();
		#restoredListeners = new Set();
		subscribeReset(listener) {
			this.#resetListeners.add(listener);
		}
		subscribeRestored(listener) {
			this.#restoredListeners.add(listener);
		}
		syncSession() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const seq = store.sessionSeq;
			const open = store.sessionOpen;
			if (this.#observedSeq === null) {
				this.#observedSeq = seq;
				this.#observedOpen = open;
				return;
			}
			const attached = this.#observedOpen || this.#byPair.size > 0 || this.#restored.size > 0;
			const crossed = attached && (seq !== this.#observedSeq || this.#observedOpen && !open);
			this.#observedSeq = seq;
			this.#observedOpen = open;
			if (crossed) {
				this.reset();
				return;
			}
			this.#persistQueues();
		}
		getCollected(storageId, scenario) {
			return this.getActive(storageId, scenario)?.parameters ?? null;
		}
		getActive(storageId, scenario) {
			return this.#byPair.get(this.#key(storageId, scenario)) ?? null;
		}
		getVersion(storageId, scenario) {
			return this.getActive(storageId, scenario)?.version ?? 0;
		}
		hasActive() {
			return this.#byPair.size > 0;
		}
		getRestoredSets() {
			return [...this.#restored.values()];
		}
		async collect(storageId, scenario, required, collector, target) {
			const active = this.getActive(storageId, scenario);
			if (active !== null) {
				return {
					status: 'valid',
					parameters: active.parameters,
					version: active.version
				};
			}
			const parameters = await collector();
			if (parameters === null) {
				return {
					status: 'cancelled'
				};
			}
			return this.validate(storageId, scenario, parameters, required, target);
		}
		async validate(storageId, scenario, parameters, required, target) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_bizprocService.BizProcService.validateParameters({
				storageId,
				scenario,
				parameters,
				required,
				target
			});
			if (error !== null || result === null) {
				return {
					status: 'invalid',
					errors: [{
						paramId: '',
						message: error ? error.message : ''
					}]
				};
			}
			if (!result.valid) {
				return {
					status: 'invalid',
					errors: result.errors
				};
			}
			const key = this.#key(storageId, scenario);
			const version = (this.#byPair.get(key)?.version ?? 0) + 1;
			this.#byPair.set(key, {
				parameters,
				version
			});
			this.#restored.delete(key);
			this.#persist();
			this.#post({
				type: 'bizproc-params',
				tabId: disk_dockedUploader_internal_lib_tabId.getTabId(),
				sessionId: this.#sessionId ?? '',
				sets: this.#activeSets()
			});
			return {
				status: 'valid',
				parameters,
				version
			};
		}
		async revalidateRestored(storageId, scenario, required, target) {
			const key = this.#key(storageId, scenario);
			const restored = this.#restored.get(key);
			if (restored === undefined) {
				return false;
			}
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_bizprocService.BizProcService.validateParameters({
				storageId,
				scenario,
				parameters: restored.parameters,
				required,
				target
			});
			this.#restored.delete(key);
			if (error !== null || result === null || !result.valid) {
				this.#persist();
				return false;
			}
			this.#byPair.set(key, {
				parameters: restored.parameters,
				version: restored.version
			});
			this.#persist();
			return true;
		}
		hydrate() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			this.#observedSeq = store.sessionSeq;
			this.#observedOpen = store.sessionOpen;
			const stored = disk_dockedUploader_internal_infrastructure_service_bizprocParamsStore.BizProcParamsStore.read();
			if (stored === null) {
				return;
			}
			const live = new Set(store.sessionQueueIds);
			if (!stored.queueIds.some(queueId => live.has(queueId))) {
				disk_dockedUploader_internal_infrastructure_service_bizprocParamsStore.BizProcParamsStore.clear();
				return;
			}
			this.#sessionId = stored.sessionId;
			this.#persistedQueues = stored.queueIds.join(',');
			stored.sets.forEach(set => {
				this.#restored.set(this.#key(set.storageId, set.scenario), set);
			});
			this.#channel();
			this.#notify(this.#restoredListeners);
		}
		reset() {
			this.#byPair.clear();
			this.#restored.clear();
			this.#sessionId = null;
			this.#persistedQueues = '';
			disk_dockedUploader_internal_infrastructure_service_bizprocParamsStore.BizProcParamsStore.clear();
			this.#post({
				type: 'bizproc-params-reset',
				tabId: disk_dockedUploader_internal_lib_tabId.getTabId()
			});
			this.#notify(this.#resetListeners);
		}
		#persistQueues() {
			if (this.#byPair.size === 0) {
				return;
			}
			const signature = disk_dockedUploader_internal_model.useQueueStore().sessionQueueIds.join(',');
			if (signature !== this.#persistedQueues) {
				this.#persist();
			}
		}
		#persist() {
			if (this.#byPair.size === 0) {
				this.#persistedQueues = '';
				return;
			}
			if (this.#sessionId === null) {
				this.#sessionId = `bps-${main_core.Text.getRandom(20)}`;
			}
			const queueIds = [...disk_dockedUploader_internal_model.useQueueStore().sessionQueueIds];
			disk_dockedUploader_internal_infrastructure_service_bizprocParamsStore.BizProcParamsStore.write({
				sessionId: this.#sessionId,
				queueIds,
				sets: this.#activeSets()
			});
			this.#persistedQueues = queueIds.join(',');
		}
		#activeSets() {
			const sets = [];
			this.#byPair.forEach((set, key) => {
				const [storageId, scenario] = key.split(':');
				sets.push({
					storageId: Number(storageId),
					scenario,
					parameters: set.parameters,
					version: set.version
				});
			});
			return sets;
		}
		#post(message) {
			this.#channel().post(message);
		}
		#channel() {
			if (this.#broadcast === null) {
				this.#broadcast = disk_dockedUploader_internal_lib_broadcast.getSharedBroadcast();
				this.#broadcast.subscribe(this.#onMessage);
			}
			return this.#broadcast;
		}
		#onMessage = message => {
			if (!main_core.Type.isPlainObject(message) || !main_core.Type.isStringFilled(message.tabId) || message.tabId === disk_dockedUploader_internal_lib_tabId.getTabId()) {
				return;
			}
			if (message.type === 'bizproc-params-reset') {
				if (disk_dockedUploader_internal_model.useQueueStore().sessionOpen) {
					this.#persist();
					return;
				}
				this.#byPair.clear();
				this.#restored.clear();
				this.#sessionId = null;
				this.#persistedQueues = '';
				this.#notify(this.#resetListeners);
				return;
			}
			if (message.type !== 'bizproc-params' || !Array.isArray(message.sets)) {
				return;
			}
			let adopted = false;
			this.#sessionId = main_core.Type.isStringFilled(message.sessionId) ? message.sessionId : this.#sessionId;
			message.sets.forEach(raw => {
				const set = disk_dockedUploader_internal_infrastructure_service_bizprocParamsStore.normalizeSet(raw);
				if (set === null) {
					return;
				}
				const key = this.#key(set.storageId, set.scenario);
				if ((this.#byPair.get(key)?.version ?? 0) >= set.version) {
					return;
				}
				this.#restored.set(key, set);
				adopted = true;
			});
			if (adopted) {
				this.#notify(this.#restoredListeners);
			}
		};
		#notify(listeners) {
			listeners.forEach(listener => listener());
		}
		#key(storageId, scenario) {
			return `${storageId}:${scenario}`;
		}
	}
	const BizProcParams = new BizProcParamsManager();

	exports.BizProcParams = BizProcParams;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal);
//# sourceMappingURL=bizproc-params.bundle.js.map
