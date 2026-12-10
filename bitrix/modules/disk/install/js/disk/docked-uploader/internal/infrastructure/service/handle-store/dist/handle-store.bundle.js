/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
this.BX.Disk.DockedUploaderInternal.Infrastructure = this.BX.Disk.DockedUploaderInternal.Infrastructure || {};
(function (exports, main_core) {
	'use strict';

	const DB_NAME = 'bx-disk-docked-uploader';
	const STORE = 'handles';
	class HandleStoreService {
		#db = null;
		#dexiePromise = null;
		async put(itemId, handle) {
			const table = await this.#table();
			if (table === null) {
				return;
			}
			try {
				await table.put({
					itemId,
					handle
				});
			} catch {
			}
		}
		async get(itemId) {
			const table = await this.#table();
			if (table === null) {
				return null;
			}
			try {
				const record = await table.get(itemId);
				return record?.handle ?? null;
			} catch {
				return null;
			}
		}
		async delete(itemId) {
			const table = await this.#table();
			if (table === null) {
				return;
			}
			try {
				await table.delete(itemId);
			} catch {
			}
		}
		#loadDexie() {
			if (this.#dexiePromise === null) {
				this.#dexiePromise = main_core.Runtime.loadExtension('ui.dexie').then(exports => exports.Dexie);
			}
			return this.#dexiePromise;
		}
		async #table() {
			if (this.#db !== null) {
				return this.#tableOf(this.#db);
			}
			try {
				const Dexie = await this.#loadDexie();
				const db = new Dexie(DB_NAME);
				db.version(1).stores({
					[STORE]: 'itemId'
				});
				this.#db = db;
				return this.#tableOf(db);
			} catch {
				return null;
			}
		}
		#tableOf(db) {
			return db[STORE];
		}
	}
	const HandleStore = new HandleStoreService();

	exports.HandleStore = HandleStore;

})(this.BX.Disk.DockedUploaderInternal.Infrastructure.Service = this.BX.Disk.DockedUploaderInternal.Infrastructure.Service || {}, BX);
//# sourceMappingURL=handle-store.bundle.js.map
