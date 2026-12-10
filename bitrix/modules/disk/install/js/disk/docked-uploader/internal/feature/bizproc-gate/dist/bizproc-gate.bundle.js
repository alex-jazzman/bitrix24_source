/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, disk_dockedUploader_internal_infrastructure_service_bizprocService, disk_dockedUploader_internal_feature_bizprocParams, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_model) {
	'use strict';

	const TERMINAL_ITEM_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Success, disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]);
	function sameList(current, next) {
		return current.length === next.length && current.every((queueId, index) => queueId === next[index]);
	}
	function bizProcScenario() {
		return 'create';
	}
	function bizProcScenarioForItem(item) {
		return (item.targetFileId ?? 0) > 0 ? 'edit' : 'create';
	}
	function bizProcTargetForItem(item) {
		return {
			targetFolderId: item.targetFolderId ?? 0,
			targetFileId: item.targetFileId ?? 0
		};
	}
	class BizProcGateManager {
		#descriptorsByTarget = new Map();
		#waitingPairs = new Set();
		#collectingByPair = new Map();
		constructor() {
			disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.subscribeReset(() => {
				this.reset();
			});
			disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.subscribeRestored(() => {
				void this.adoptRestored();
			});
		}
		async ensureCollected(storageId, scenario, openDrawer, target) {
			if (storageId === null || storageId <= 0) {
				return 'not-required';
			}
			const key = this.#key(storageId, scenario);
			const running = this.#collectingByPair.get(key);
			if (running !== undefined) {
				return running;
			}
			const collection = this.#collect(storageId, scenario, openDrawer, target).finally(() => {
				this.#collectingByPair.delete(key);
			});
			this.#collectingByPair.set(key, collection);
			return collection;
		}
		async changeParameters(storageId, scenario, openDrawer, target) {
			if (storageId === null || storageId <= 0) {
				return 'not-required';
			}
			disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.syncSession();
			const descriptors = await this.#fetchDescriptors(storageId, scenario, target);
			if (descriptors === null || !descriptors.hasParameters || descriptors.required.length === 0) {
				return 'not-required';
			}
			const current = disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getActive(storageId, scenario);
			const outcome = await this.#runDrawer(storageId, scenario, descriptors, openDrawer, target, current?.parameters ?? {});
			if (outcome === 'cancelled') {
				return 'cancelled';
			}
			this.#stopWaiting(storageId, scenario);
			return 'saved';
		}
		async hydrate() {
			disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.hydrate();
			await this.adoptRestored();
		}
		async adoptRestored() {
			const pending = disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getRestoredSets();
			if (pending.length === 0) {
				return;
			}
			pending.forEach(set => {
				this.#waitingPairs.add(this.#key(set.storageId, set.scenario));
			});
			this.publishQueueState();
			for (const set of pending) {
				const scenario = set.scenario;
				const valid = await disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.revalidateRestored(set.storageId, scenario, [], this.#targetOfPair(set.storageId, scenario));
				if (valid || disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getActive(set.storageId, scenario) !== null) {
					this.#waitingPairs.delete(this.#key(set.storageId, scenario));
				}
			}
			this.publishQueueState();
		}
		isWaiting(storageId, scenario) {
			return storageId !== null && this.#waitingPairs.has(this.#key(storageId, scenario));
		}
		syncSession() {
			disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.syncSession();
		}
		publishQueueState() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const waiting = [];
			const active = [];
			store.queueList.forEach(queue => {
				let queueWaits = false;
				let queueHasActive = false;
				queue.itemIds.forEach(itemId => {
					const item = store.getItem(itemId);
					if (item === undefined || item.type !== disk_dockedUploader_internal_model.ItemType.File || TERMINAL_ITEM_STATUSES.has(item.displayStatus)) {
						return;
					}
					const storageId = item.storageId ?? store.context.storageId;
					if (storageId === null) {
						return;
					}
					const scenario = bizProcScenarioForItem(item);
					if (this.isWaiting(storageId, scenario)) {
						queueWaits = true;
					} else if (disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getActive(storageId, scenario) !== null) {
						queueHasActive = true;
					}
				});
				if (queueWaits) {
					waiting.push(queue.queueId);
				} else if (queueHasActive) {
					active.push(queue.queueId);
				}
			});
			if (sameList(store.bizProcWaitingQueueIds, waiting) && sameList(store.bizProcActiveQueueIds, active)) {
				return;
			}
			store.setBizProcQueueState(waiting, active);
		}
		pairsOfQueue(queueId) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const queue = store.getQueue(queueId);
			if (queue === undefined) {
				return [];
			}
			const pairs = new Map();
			queue.itemIds.forEach(itemId => {
				const item = store.getItem(itemId);
				if (item === undefined || item.type !== disk_dockedUploader_internal_model.ItemType.File) {
					return;
				}
				const storageId = item.storageId ?? store.context.storageId;
				if (storageId === null) {
					return;
				}
				const scenario = bizProcScenarioForItem(item);
				const key = this.#key(storageId, scenario);
				if (!pairs.has(key)) {
					pairs.set(key, {
						storageId,
						scenario,
						target: bizProcTargetForItem(item)
					});
				}
			});
			return [...pairs.values()];
		}
		reset() {
			this.#descriptorsByTarget.clear();
			this.#waitingPairs.clear();
			this.publishQueueState();
		}
		async #collect(storageId, scenario, openDrawer, target) {
			disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.syncSession();
			if (disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getActive(storageId, scenario) !== null) {
				this.#stopWaiting(storageId, scenario);
				return 'collected';
			}
			const descriptors = await this.#fetchDescriptors(storageId, scenario, target);
			if (descriptors === null || !descriptors.hasParameters || descriptors.required.length === 0) {
				this.#stopWaiting(storageId, scenario);
				return 'not-required';
			}
			if (await disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.revalidateRestored(storageId, scenario, descriptors.required, target)) {
				this.#stopWaiting(storageId, scenario);
				return 'collected';
			}
			const outcome = await this.#runDrawer(storageId, scenario, descriptors, openDrawer, target);
			if (outcome === 'cancelled') {
				this.#startWaiting(storageId, scenario);
				return 'cancelled';
			}
			this.#stopWaiting(storageId, scenario);
			return 'collected';
		}
		async #runDrawer(storageId, scenario, descriptors, openDrawer, target, values) {
			const drawer = openDrawer(descriptors, values);
			const collector = () => drawer.waitForContinue();
			const submit = () => values === undefined ? disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.collect(storageId, scenario, descriptors.required, collector, target) : this.#submitChange(storageId, scenario, descriptors.required, collector, target);
			try {
				let outcome = await submit();
				while (outcome.status === 'invalid') {
					drawer.showErrors(outcome.errors);
					outcome = await submit();
				}
				return outcome.status === 'valid' ? 'collected' : 'cancelled';
			} finally {
				drawer.close();
			}
		}
		async #submitChange(storageId, scenario, required, collector, target) {
			const parameters = await collector();
			if (parameters === null) {
				return {
					status: 'cancelled'
				};
			}
			return disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.validate(storageId, scenario, parameters, required, target);
		}
		#startWaiting(storageId, scenario) {
			this.#waitingPairs.add(this.#key(storageId, scenario));
			this.publishQueueState();
		}
		#stopWaiting(storageId, scenario) {
			this.#waitingPairs.delete(this.#key(storageId, scenario));
			this.publishQueueState();
		}
		async #fetchDescriptors(storageId, scenario, target) {
			const key = this.#targetKey(storageId, scenario, target);
			const cached = this.#descriptorsByTarget.get(key);
			if (cached !== undefined) {
				return cached;
			}
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_bizprocService.BizProcService.getAutoStartParameters({
				storageId,
				scenario,
				target
			});
			if (error !== null || result === null) {
				return null;
			}
			this.#descriptorsByTarget.set(key, result);
			return result;
		}
		#targetOfPair(storageId, scenario) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const item = store.queueList.flatMap(queue => queue.itemIds.map(itemId => store.getItem(itemId))).find(candidate => candidate !== undefined && candidate.type === disk_dockedUploader_internal_model.ItemType.File && !TERMINAL_ITEM_STATUSES.has(candidate.displayStatus) && (candidate.storageId ?? store.context.storageId) === storageId && bizProcScenarioForItem(candidate) === scenario);
			return item === undefined ? undefined : bizProcTargetForItem(item);
		}
		#key(storageId, scenario) {
			return `${storageId}:${scenario}`;
		}
		#targetKey(storageId, scenario, target) {
			return `${this.#key(storageId, scenario)}:${target?.targetFolderId ?? 0}:${target?.targetFileId ?? 0}`;
		}
	}
	const BizProcGate = new BizProcGateManager();

	exports.BizProcGate = BizProcGate;
	exports.bizProcScenario = bizProcScenario;
	exports.bizProcScenarioForItem = bizProcScenarioForItem;
	exports.bizProcTargetForItem = bizProcTargetForItem;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal);
//# sourceMappingURL=bizproc-gate.bundle.js.map
