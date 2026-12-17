/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, main_core, pull_queuemanager, booking_const, booking_feature_booking, booking_feature_mainPage, booking_feature_counters, booking_feature_resources, booking_feature_resourceType, booking_feature_waitList) {
	'use strict';

	class BasePullHandler {
		constructor() {
			if (new.target === BasePullHandler) {
				throw new TypeError('BasePullHandler: An abstract class cannot be instantiated');
			}
		}
		getMap() {
			return {};
		}
		getDelayedMap() {
			return {};
		}
	}

	class BookingPullHandler extends BasePullHandler {
		getMap() {
			return {
				bookingAdded: this.#handleBookingAdded,
				bookingUpdated: this.#handleBookingAdded,
				bookingDeleted: this.#handleBookingDeleted
			};
		}
		getDelayedMap() {
			return {
				bookingAdded: this.#updateCounters,
				bookingUpdated: this.#updateCounters,
				bookingDeleted: this.#updateCounters
			};
		}
		#handleBookingAdded = params => {
			booking_feature_booking.bookingFeature.applyPulledBooking(params.booking);
		};
		#handleBookingDeleted = params => {
			booking_feature_booking.bookingFeature.applyPulledBookingDeletion(params.id);
		};
		#updateCounters = async () => {
			await booking_feature_mainPage.mainPageFeature.fetchCounters();
		};
	}

	class CountersPullHandler extends BasePullHandler {
		getDelayedMap() {
			return {
				countersUpdated: this.#handleCountersUpdated
			};
		}
		#handleCountersUpdated = async params => {
			await booking_feature_counters.countersFeature.applyPulledCountersUpdate(params.entityId);
		};
	}

	class MessagePullHandler extends BasePullHandler {
		getMap() {
			return {
				messageSent: this.#handleMessageSent
			};
		}
		#handleMessageSent = params => {
			booking_feature_booking.bookingFeature.applyPulledMessage(params.entityId, params.message);
		};
	}

	class ResourcePullHandler extends BasePullHandler {
		getMap() {
			return {
				resourceAdded: this.#handleResourceAdded,
				resourceUpdated: this.#handleResourceUpdated,
				resourceDeleted: this.#handleResourceDeleted
			};
		}
		#handleResourceAdded = async params => {
			await booking_feature_resources.resourceFeature.applyPulledNewResource(params.resource);
		};
		#handleResourceUpdated = params => {
			booking_feature_resources.resourceFeature.applyPulledResource(params.resource);
		};
		#handleResourceDeleted = params => {
			booking_feature_resources.resourceFeature.applyPulledResourceDeletion(params.id);
		};
	}

	class ResourceTypePullHandler extends BasePullHandler {
		getMap() {
			return {
				resourceTypeAdded: this.#handleResourceTypeAdded,
				resourceTypeUpdated: this.#handleResourceTypeUpdated,
				resourceTypeDeleted: this.#handleResourceTypeDeleted
			};
		}
		#handleResourceTypeAdded = params => {
			booking_feature_resourceType.resourceTypeFeature.applyPulledResourceType(params.resourceType);
		};
		#handleResourceTypeUpdated = params => {
			booking_feature_resourceType.resourceTypeFeature.applyPulledResourceType(params.resourceType);
		};
		#handleResourceTypeDeleted = params => {
			booking_feature_resourceType.resourceTypeFeature.applyPulledResourceTypeRemoval({
				id: params.id,
				movedToTypeId: params.movedToTypeId ?? null,
				movedToType: params.movedToType ?? null,
				resourceIds: params.resourceIds ?? []
			});
		};
	}

	class WaitListItemPullHandler extends BasePullHandler {
		#delayTimeout = null;
		getMap() {
			return {
				waitListItemAdded: this.#handleWaitListItemAdded,
				waitListItemDeleted: this.#handleWaitListItemDeleted
			};
		}
		getDelayedMap() {
			return {
				waitListItemAdded: this.#updateCounters,
				waitListItemDeleted: this.#updateCounters
			};
		}
		#handleWaitListItemAdded = params => {
			booking_feature_waitList.waitListFeature.applyPulledWaitListItem(params.waitListItem);
		};
		#handleWaitListItemDeleted = params => {
			booking_feature_waitList.waitListFeature.applyPulledWaitListItemDeletion(params.id);
		};
		#updateCounters = () => {
			if (this.#delayTimeout) {
				return;
			}
			this.#delayTimeout = setTimeout(async () => {
				try {
					await booking_feature_mainPage.mainPageFeature.fetchCounters();
				} finally {
					this.#delayTimeout = null;
				}
			}, 0);
		};
	}

	class BookingPullManager {
		#params;
		#loadItemsDelay = 500;
		#handlers;
		constructor(params) {
			this.#params = params;
			this.#handlers = new Set([new BookingPullHandler(), new ResourcePullHandler(), new ResourceTypePullHandler(), new CountersPullHandler(), new MessagePullHandler(), new WaitListItemPullHandler()]);
		}
		initQueueManager() {
			const options = {
				moduleId: booking_const.Module.Booking,
				userId: this.#params.currentUserId,
				config: {
					loadItemsDelay: this.#loadItemsDelay
				},
				additionalData: {},
				events: {
					onBeforePull: baseEvent => {
						this.#onBeforePull(baseEvent);
					},
					onPull: baseEvent => {
						this.#onPull(baseEvent);
					}
				},
				callbacks: {
					onBeforeQueueExecute: items => {
						return this.#onBeforeQueueExecute(items);
					},
					onQueueExecute: items => {
						return this.#onQueueExecute(items);
					},
					onReload: () => {
						this.#onReload();
					}
				}
			};
			return new pull_queuemanager.QueueManager(options);
		}
		#onBeforePull(baseEvent) {
			const {
				pullData: {
					command,
					params
				}
			} = baseEvent.data;
			for (const handler of this.#handlers) {
				handler.getMap()[command]?.(params);
			}
		}
		#onPull(baseEvent) {
			const {
				pullData: {
					command,
					params
				},
				promises
			} = baseEvent.data;
			for (const handler of this.#handlers) {
				if (handler.getDelayedMap()[command]) {
					promises.push(Promise.resolve({
						data: {
							id: params.entityId ?? main_core.Text.getRandom(),
							command,
							params
						}
					}));
				}
			}
		}
		#onBeforeQueueExecute(items) {
			return Promise.resolve();
		}
		async #onQueueExecute(items) {
			await this.#executeQueue(items);
		}
		#onReload() {}
		#executeQueue(items) {
			return new Promise(resolve => {
				items.forEach(item => {
					const {
						data: {
							command,
							params
						}
					} = item;
					for (const handler of this.#handlers) {
						handler.getDelayedMap()[command]?.(params);
					}
				});
				resolve();
			});
		}
	}

	exports.BookingPullManager = BookingPullManager;

})(this.BX.Booking.Infrastructure.Pull = this.BX.Booking.Infrastructure.Pull || {}, BX, BX.Pull, BX.Booking.Const, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Feature);
//# sourceMappingURL=booking-pull-manager.bundle.js.map
