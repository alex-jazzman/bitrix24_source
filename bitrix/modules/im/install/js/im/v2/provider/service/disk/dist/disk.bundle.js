/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_lib_rest, im_v2_application_core, im_v2_const) {
	'use strict';

	class DiskService {
		#restClient;
		constructor() {
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		delete({
			chatId,
			fileId
		}) {
			const queryParams = {
				chat_id: chatId,
				file_id: fileId
			};
			return this.#restClient.callMethod(im_v2_const.RestMethod.imDiskFileDelete, queryParams).catch(result => {
				console.error('DiskService: error deleting file', result.error());
			});
		}
		async save(fileIds) {
			const normalizedIds = fileIds.map(id => Number.parseInt(id, 10));
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2DiskFileSave, {
				data: {
					ids: normalizedIds
				}
			}).catch(([error]) => {
				console.error('DiskService: error saving file on disk', error);
				throw error;
			});
		}

		// The stored urlDownload is a page load snapshot, so the address is asked again: the answer is either
		// a working link or a policy refusal.
		async getDownloadUrl(fileId) {
			const response = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FileDownload, {
				data: {
					fileId
				}
			}).catch(([error]) => {
				console.error('DiskService: error getting file download url', error);
				throw error;
			});
			return response.downloadUrl;
		}
	}

	exports.DiskService = DiskService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Const);
//# sourceMappingURL=disk.bundle.js.map
