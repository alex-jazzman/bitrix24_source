/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_const, im_v2_lib_rest) {
	'use strict';

	class DateNavigationService {
		static async getCalendar(dialogId, from, to) {
			const {
				calendar
			} = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageDateNavigationGetCalendar, {
				data: {
					dialogId,
					from,
					to,
					...getRequestTimezone()
				}
			});
			return calendar;
		}
		static async resolveDate(dialogId, date) {
			try {
				const {
					resolvedDate
				} = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageDateNavigationResolveDate, {
					data: {
						dialogId,
						date,
						...getRequestTimezone()
					}
				});
				return {
					message: isAnswerComplete(resolvedDate) ? resolvedDate : null,
					errorCode: null
				};
			} catch (errors) {
				return {
					message: null,
					errorCode: getErrorCode(errors)
				};
			}
		}
	}
	const getRequestTimezone = () => {
		const timezoneId = Intl.DateTimeFormat().resolvedOptions().timeZone;
		return main_core.Type.isStringFilled(timezoneId) ? {
			timezoneId
		} : {};
	};
	const isAnswerComplete = resolvedDate => {
		const messageId = Number(resolvedDate?.messageId);
		return Number.isInteger(messageId) && messageId > 0 && main_core.Type.isStringFilled(resolvedDate?.date);
	};
	const getErrorCode = errors => {
		if (!main_core.Type.isArrayFilled(errors)) {
			return null;
		}
		const [firstError] = errors;
		return firstError.code ?? null;
	};

	exports.DateNavigationService = DateNavigationService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX, BX.Messenger.v2.Const, BX.Messenger.v2.Lib);
//# sourceMappingURL=date-navigation.bundle.js.map
