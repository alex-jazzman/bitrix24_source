/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
this.BX.Disk.DockedUploaderInternal.Infrastructure = this.BX.Disk.DockedUploaderInternal.Infrastructure || {};
(function (exports, main_core) {
	'use strict';

	function mapItemDtoToModel(dto) {
		return {
			itemId: dto.itemId,
			parentItemId: dto.parentItemId ?? null,
			type: dto.type,
			status: dto.status,
			displayStatus: dto.displayStatus,
			availableActions: Array.isArray(dto.availableActions) ? [...dto.availableActions] : [],
			name: dto.name,
			size: dto.size ?? null,
			itemsCount: dto.itemsCount ?? null,
			readyCount: dto.readyCount ?? null,
			readySize: dto.readySize ?? null,
			skippedCount: dto.skippedCount ?? null,
			targetFolderId: dto.targetFolderId ?? null,
			targetFileId: dto.targetFileId ?? null,
			diskObjectId: dto.diskObjectId ?? null,
			errorCode: dto.errorCode ?? null,
			tempToken: dto.tempToken ?? null,
			ownerClientId: dto.ownerClientId ?? null,
			ownerHeartbeatAgeSeconds: dto.ownerHeartbeatAgeSeconds ?? null,
			infoHelperCode: dto.infoHelperCode ?? null,
			restoreTempUnchecked: dto.restoreTempUnchecked ?? false,
			clientId: dto.clientId ?? null,
			storageId: dto.storageId ?? null,
			localFile: null,
			bytesSent: 0,
			waitingForNetwork: false,
			waitingForTransfer: false
		};
	}
	function mapQueueChange(dto) {
		const queueActions = {};
		Object.entries(dto?.queueActions ?? {}).forEach(([queueId, actions]) => {
			if (Array.isArray(actions)) {
				queueActions[queueId] = [...actions];
			}
		});
		const queueQuota = {};
		Object.entries(dto?.queueQuota ?? {}).forEach(([queueId, quota]) => {
			if (main_core.Type.isPlainObject(quota)) {
				queueQuota[queueId] = {
					quotaScenario: quota.quotaScenario ?? null,
					infoHelperCode: quota.infoHelperCode ?? null
				};
			}
		});
		const queueStatuses = {};
		Object.entries(dto?.queueStatuses ?? {}).forEach(([queueId, queueStatus]) => {
			if (main_core.Type.isPlainObject(queueStatus) && main_core.Type.isStringFilled(queueStatus.status)) {
				queueStatuses[queueId] = {
					status: queueStatus.status,
					displayStatus: main_core.Type.isStringFilled(queueStatus.displayStatus) ? queueStatus.displayStatus : null
				};
			}
		});
		return {
			folderItems: Array.isArray(dto?.folderItems) ? dto.folderItems.map(mapItemDtoToModel) : [],
			queueActions,
			queueQuota,
			queueStatuses
		};
	}
	function mapDtoToModel(dto) {
		return {
			queueId: dto.queueId,
			status: dto.status,
			displayStatus: dto.displayStatus,
			availableActions: Array.isArray(dto.availableActions) ? [...dto.availableActions] : [],
			restorable: dto.restorable ?? false,
			infoHelperCode: dto.infoHelperCode ?? null,
			quotaScenario: dto.quotaScenario ?? null,
			totalSize: dto.totalSize ?? 0,
			uploadedSize: dto.uploadedSize ?? 0,
			storageName: dto.storageName ?? null,
			targetFolderName: dto.targetFolderName ?? null,
			storageImageSrc: dto.storageImageSrc ?? null,
			storageKind: dto.storageKind ?? null,
			items: Array.isArray(dto.items) ? dto.items.map(mapItemDtoToModel) : []
		};
	}
	function mapModelToDto(item) {
		const dto = {
			type: String(item.type),
			name: item.name,
			size: item.size ?? 0
		};
		if (item.targetFolderId !== null) {
			dto.targetFolderId = item.targetFolderId;
		}
		if (item.clientId !== null) {
			dto.clientId = item.clientId;
		}
		return dto;
	}

	const CONTROLLER = 'disk.dockeduploader.queue';
	const UNKNOWN_ERROR_CODE = 'DISK_DOCKED_UNKNOWN';
	const AJAX_ENDPOINT = '/bitrix/services/main/ajax.php';
	function normalizeError(response) {
		const errors = response?.errors;
		if (main_core.Type.isArrayFilled(errors)) {
			const [first] = errors;
			return {
				code: main_core.Type.isStringFilled(first.code) ? first.code : UNKNOWN_ERROR_CODE,
				message: main_core.Type.isStringFilled(first.message) ? first.message : ''
			};
		}
		return {
			code: UNKNOWN_ERROR_CODE,
			message: ''
		};
	}
	async function runQueueAction(action, data = {}) {
		try {
			const response = await main_core.ajax.runAction(`${CONTROLLER}.${action}`, {
				data
			});
			return [null, response.data];
		} catch (response) {
			return [normalizeError(response), null];
		}
	}
	const QueueService = {
		restore() {
			return runQueueAction('restore');
		},
		async create(items, conflictPolicy) {
			const [error, data] = await runQueueAction('create', {
				items,
				conflictPolicy
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			return [null, mapDtoToModel(data)];
		},
		async updateItem(params) {
			const {
				itemId,
				...fields
			} = params;
			const [error, data] = await runQueueAction('updateItem', {
				itemId,
				...fields
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null || !main_core.Type.isObjectLike(data.item)) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			return [null, {
				item: mapItemDtoToModel(data.item),
				change: mapQueueChange(data)
			}];
		},
		async updateItems(rows) {
			const [error, data] = await runQueueAction('updateItems', {
				items: rows
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null || !Array.isArray(data.results)) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			const answers = data.results;
			const results = rows.map((row, index) => {
				const answer = answers[index] ?? {};
				const itemId = main_core.Type.isStringFilled(answer.itemId) ? answer.itemId : row.itemId;
				if (answer.item !== undefined && main_core.Type.isObjectLike(answer.item)) {
					return {
						itemId,
						item: mapItemDtoToModel(answer.item),
						error: null
					};
				}
				const code = answer.error?.code;
				const message = answer.error?.message;
				return {
					itemId,
					item: null,
					error: {
						code: main_core.Type.isStringFilled(code) ? code : UNKNOWN_ERROR_CODE,
						message: main_core.Type.isStringFilled(message) ? message : ''
					}
				};
			});
			return [null, {
				results,
				change: mapQueueChange(data)
			}];
		},
		releaseItemsOnUnload(rows, ownerClientId) {
			if (rows.length === 0 || !main_core.Type.isFunction(navigator.sendBeacon)) {
				return false;
			}
			const body = new URLSearchParams();
			body.set('sessid', main_core.Loc.getMessage('bitrix_sessid') ?? '');
			const siteId = main_core.Loc.getMessage('SITE_ID');
			if (main_core.Type.isStringFilled(siteId)) {
				body.set('SITE_ID', siteId);
			}
			rows.forEach((row, index) => {
				body.set(`items[${index}][itemId]`, row.itemId);
				body.set(`items[${index}][ownerClientId]`, ownerClientId);
				body.set(`items[${index}][ownerAction]`, 'release');
				if (main_core.Type.isStringFilled(row.tempToken)) {
					body.set(`items[${index}][tempToken]`, row.tempToken);
				}
			});
			return navigator.sendBeacon(`${AJAX_ENDPOINT}?action=${CONTROLLER}.updateItems`, body);
		},
		async cancel(target) {
			const [error, data] = await runQueueAction('cancel', {
				...target
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null || !main_core.Type.isObjectLike(data.queue)) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			return [null, {
				queue: mapDtoToModel(data.queue)
			}];
		},
		async dismiss() {
			const [error, data] = await runQueueAction('dismiss');
			if (error !== null) {
				return [error, null];
			}
			return [null, {
				ok: data?.ok === true
			}];
		},
		async resume(target) {
			const [error, data] = await runQueueAction('resume', {
				...target
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null || !main_core.Type.isObjectLike(data.queue)) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			return [null, {
				queue: mapDtoToModel(data.queue)
			}];
		},
		async retry(target = {}) {
			const [error, data] = await runQueueAction('retry', {
				...target
			});
			if (error !== null) {
				return [error, null];
			}
			const items = Array.isArray(data?.items) ? data.items.map(mapItemDtoToModel) : [];
			return [null, {
				items,
				change: mapQueueChange(data ?? {})
			}];
		},
		async resolveConflict(itemId, action, bizProcParameters) {
			const [error, data] = await runQueueAction('resolveConflict', {
				itemId,
				action,
				...(bizProcParameters === undefined ? {} : {
					bizProcParameters
				})
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null || !main_core.Type.isObjectLike(data.item)) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			return [null, {
				item: mapItemDtoToModel(data.item),
				change: mapQueueChange(data)
			}];
		},
		async createFolderTree(payload) {
			const [error, data] = await runQueueAction('createFolderTree', {
				...payload
			});
			if (error !== null) {
				return [error, null];
			}
			if (data === null) {
				return [{
					code: UNKNOWN_ERROR_CODE,
					message: ''
				}, null];
			}
			return [null, {
				createdFolders: Array.isArray(data.createdFolders) ? data.createdFolders : [],
				fileItemBindings: Array.isArray(data.fileItemBindings) ? data.fileItemBindings : [],
				queueStatus: main_core.Type.isStringFilled(data.queueStatus) ? data.queueStatus : null,
				queueDisplayStatus: main_core.Type.isStringFilled(data.queueDisplayStatus) ? data.queueDisplayStatus : null,
				stepperToken: data.stepperToken ?? null,
				failedItems: Array.isArray(data.failedItems) ? data.failedItems.map(mapItemDtoToModel) : [],
				change: mapQueueChange(data)
			}];
		}
	};

	exports.QueueService = QueueService;
	exports.mapDtoToModel = mapDtoToModel;
	exports.mapItemDtoToModel = mapItemDtoToModel;
	exports.mapModelToDto = mapModelToDto;
	exports.mapQueueChange = mapQueueChange;

})(this.BX.Disk.DockedUploaderInternal.Infrastructure.Service = this.BX.Disk.DockedUploaderInternal.Infrastructure.Service || {}, BX);
//# sourceMappingURL=queue-service.bundle.js.map
