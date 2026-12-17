/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, ui_notification, booking_const, booking_lib_store, booking_feature_waitList) {
	'use strict';

	const secondsToDelete = 5;
	class RemoveWaitListItem {
		#balloon;
		#waitListItemId;
		#secondsLeft;
		#cancelingTheDeletion;
		#interval;
		constructor(waitListItemId) {
			this.#waitListItemId = waitListItemId;
			this.#removeWaitListItem();
		}
		#removeWaitListItem() {
			this.#secondsLeft = secondsToDelete;
			this.#balloon = BX.UI.Notification.Center.notify({
				id: `booking-notify-remove-waitlist-item-${this.#waitListItemId}`,
				content: this.#getBalloonTitle(),
				actions: [{
					title: main_core.Loc.getMessage('BB_BOOKING_REMOVE_BALLOON_CANCEL'),
					events: {
						mouseup: this.#cancelDeletion
					}
				}],
				events: {
					onClose: this.#onBalloonClose
				}
			});
			this.#startDeletion();
		}
		#startDeletion() {
			this.#interval = setInterval(() => {
				this.#secondsLeft--;
				this.#balloon.update({
					content: this.#getBalloonTitle()
				});
				if (this.#secondsLeft <= 0) {
					this.#balloon.close();
				}
			}, 1000);
			void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/addDeletingWaitListItemId`, this.#waitListItemId);
		}
		#getBalloonTitle() {
			return main_core.Loc.getMessage('BB_BOOKING_REMOVE_BALLOON_TEXT', {
				'#countdown#': this.#secondsLeft
			});
		}
		#cancelDeletion = () => {
			this.#cancelingTheDeletion = true;
			this.#balloon.close();
			void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/removeDeletingWaitListItemId`, this.#waitListItemId);
		};
		#onBalloonClose = () => {
			clearInterval(this.#interval);
			if (this.#cancelingTheDeletion) {
				this.#cancelingTheDeletion = false;
				return;
			}
			void booking_feature_waitList.waitListFeature.delete(this.#waitListItemId);
		};
	}

	exports.RemoveWaitListItem = RemoveWaitListItem;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX, BX.UI.Notification, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Feature);
//# sourceMappingURL=remove-wait-list-item.bundle.js.map
