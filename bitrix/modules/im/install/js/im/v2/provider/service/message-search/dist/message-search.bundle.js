/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_const, im_v2_lib_rest, im_v2_lib_user) {
	'use strict';

	class MessageSearchService {
		#userManager = new im_v2_lib_user.UserManager();
		async search({
			query,
			sort,
			offset,
			limit
		}) {
			const result = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2SearchMessageSearch, {
				data: {
					query,
					sort,
					offset,
					limit
				}
			});
			return result;
		}
		addUsersToModel(users) {
			return this.#userManager.addUsersToModel(users);
		}
	}

	exports.MessageSearchService = MessageSearchService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=message-search.bundle.js.map
