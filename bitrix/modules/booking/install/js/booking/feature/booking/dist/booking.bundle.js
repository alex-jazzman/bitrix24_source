/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, booking_const, booking_lib_store, booking_feature_resources, booking_lib_resourceUnavailability, booking_infrastructure_service_booking, booking_infrastructure_service_message, booking_lib_bookingFilter, booking_lib_datePeriod, booking_lib_deepToRaw, booking_lib_requestRevisionGuard, booking_feature_mainPage) {
	'use strict';

	const ResourceUnavailableCode = 'BOOKING_RESOURCE_UNAVAILABLE';
	class BookingFeature {
		#updateRequestRevisionGuard = new booking_lib_requestRevisionGuard.RequestRevisionGuard();
		async add(booking) {
			const id = booking.id;
			const $store = booking_lib_store.bookingStore.get();
			try {
				await $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedBooking`, id);
				await $store.dispatch(`${booking_const.Model.Filter}/addQuickFilterIgnoredBookingId`, id);
				await $store.dispatch(`${booking_const.Model.Bookings}/add`, booking);
				const [error, created] = await booking_infrastructure_service_booking.bookingService.add(booking);
				if (error !== null) {
					throw error;
				}
				const {
					booking: createdBooking,
					clients
				} = created;
				void $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, clients);
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, true);
				await $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedBooking`, createdBooking.id);
				await $store.dispatch(`${booking_const.Model.Filter}/addQuickFilterIgnoredBookingId`, createdBooking.id);
				await $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: createdBooking
				});
				main_core.Event.EventEmitter.emit(booking_const.EventName.CreateBookings, {
					bookings: [createdBooking]
				});
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
				return {
					success: true,
					booking: createdBooking
				};
			} catch (error) {
				void $store.dispatch(`${booking_const.Model.Bookings}/delete`, id);
				void this.#reportUnavailableResource(error);
				console.error('BookingFeature: add error', error);
				return {
					success: false
				};
			} finally {
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, false);
			}
		}
		async addList(bookings) {
			const $store = booking_lib_store.bookingStore.get();
			try {
				await $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedBooking`, bookings.map(({
					id
				}) => id));
				const [error, createdBookings] = await booking_infrastructure_service_booking.bookingService.addList(bookings);
				if (error !== null) {
					throw error;
				}
				await Promise.all([$store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedBooking`, createdBookings.map(({
					id
				}) => id)), $store.dispatch(`${booking_const.Model.Bookings}/upsertMany`, createdBookings)]);
				main_core.Event.EventEmitter.emit(booking_const.EventName.CreateBookings, {
					bookings: createdBookings
				});
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
				return createdBookings;
			} catch (error) {
				void this.#reportUnavailableResource(error);
				console.error('BookingFeature: add list error', error);
				return [];
			}
		}
		async update(booking) {
			const id = booking.id;
			const $store = booking_lib_store.bookingStore.get();
			const bookingBeforeUpdate = {
				...$store.getters[`${booking_const.Model.Bookings}/getById`](id)
			};
			const updateRevision = this.#updateRequestRevisionGuard.next(id);
			try {
				if (booking.clients) {
					booking.primaryClient ??= booking.clients[0];
				}
				await $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking
				});
				const [error, updated] = await booking_infrastructure_service_booking.bookingService.update(booking);
				if (error !== null) {
					throw error;
				}
				const {
					booking: updatedBooking,
					clients
				} = updated;
				if (!this.#updateRequestRevisionGuard.isActual(id, updateRevision)) {
					return;
				}
				void $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: updatedBooking
				});
				void $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, clients);
				main_core.Event.EventEmitter.emit(booking_const.EventName.UpdateBooking, {
					oldBooking: booking_lib_deepToRaw.deepToRaw(bookingBeforeUpdate),
					newBooking: booking_lib_deepToRaw.deepToRaw(updatedBooking)
				});
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
			} catch (error) {
				if (!this.#updateRequestRevisionGuard.isActual(id, updateRevision)) {
					return;
				}
				void $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: bookingBeforeUpdate
				});
				void this.#reportUnavailableResource(error);
				console.error('BookingFeature: update error', error);
			}
		}
		async confirm(id, isConfirmed) {
			const $store = booking_lib_store.bookingStore.get();
			const bookingBeforeUpdate = {
				...$store.getters[`${booking_const.Model.Bookings}/getById`](id)
			};
			try {
				await $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: {
						id,
						isConfirmed
					}
				});
				const [error, updatedBooking] = await booking_infrastructure_service_booking.bookingService.confirm(id, isConfirmed);
				if (error !== null) {
					throw error;
				}
				void $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: updatedBooking
				});
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
			} catch (error) {
				void $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: bookingBeforeUpdate
				});
				console.error('BookingFeature: confirm error', error);
			}
		}
		async delete(id) {
			const $store = booking_lib_store.bookingStore.get();
			const bookingBeforeDelete = {
				...$store.getters[`${booking_const.Model.Bookings}/getById`](id)
			};
			try {
				void $store.dispatch(`${booking_const.Model.Bookings}/delete`, id);
				const [error] = await booking_infrastructure_service_booking.bookingService.delete(id);
				if (error !== null) {
					throw error;
				}
				main_core.Event.EventEmitter.emit(booking_const.EventName.DeleteBooking, {
					booking: booking_lib_deepToRaw.deepToRaw(bookingBeforeDelete)
				});
				await this.#onAfterDelete(id);
			} catch (error) {
				void $store.dispatch(`${booking_const.Model.Bookings}/upsert`, bookingBeforeDelete);
				console.error('BookingFeature: delete error', error);
			}
		}
		async deleteList(ids) {
			const $store = booking_lib_store.bookingStore.get();
			const bookingsBeforeDelete = ids.map(id => $store.getters[`${booking_const.Model.Bookings}/getById`](id)).filter(booking => booking !== undefined).map(booking => booking_lib_deepToRaw.deepToRaw(booking));
			try {
				void $store.dispatch(`${booking_const.Model.Bookings}/deleteMany`, ids);
				const [error] = await booking_infrastructure_service_booking.bookingService.deleteList(ids);
				if (error !== null) {
					throw error;
				}
				main_core.Event.EventEmitter.emit(booking_const.EventName.DeleteBookings, {
					bookings: bookingsBeforeDelete
				});
				await Promise.all(ids.map(id => this.#onAfterDelete(id)));
			} catch (error) {
				console.error('BookingFeature: delete list error', error);
			}
		}
		async createFromWaitListItem(waitListItemId, booking) {
			const $store = booking_lib_store.bookingStore.get();
			const id = booking.id;
			const waitListItem = {
				...$store.getters[`${booking_const.Model.WaitList}/getById`](waitListItemId)
			};
			try {
				if ($store.getters[`${booking_const.Model.Interface}/isWaitListItemCreatedFromEmbed`](waitListItemId)) {
					await $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedBooking`, id);
				}
				await $store.dispatch(`${booking_const.Model.WaitList}/delete`, waitListItemId);
				await $store.dispatch(`${booking_const.Model.Bookings}/add`, booking);
				const [error, created] = await booking_infrastructure_service_booking.bookingService.createFromWaitListItem(waitListItemId, booking);
				if (error !== null) {
					throw error;
				}
				const {
					booking: createdBooking,
					clients
				} = created;
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, true);
				await Promise.all([$store.dispatch(`${booking_const.Model.Clients}/upsertMany`, clients), $store.dispatch(`${booking_const.Model.Filter}/addQuickFilterIgnoredBookingId`, createdBooking.id), $store.dispatch(`${booking_const.Model.Bookings}/update`, {
					id,
					booking: createdBooking
				}), $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedBooking`, createdBooking.id)]);
				main_core.Event.EventEmitter.emit(booking_const.EventName.CreateBookings, {
					bookings: [createdBooking]
				});
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
				return {
					success: true,
					booking: createdBooking
				};
			} catch (error) {
				await $store.dispatch(`${booking_const.Model.Bookings}/delete`, id);
				await $store.dispatch(`${booking_const.Model.WaitList}/upsert`, waitListItem);
				void this.#reportUnavailableResource(error);
				console.error('BookingFeature: add from wait list item error', error);
				return {
					success: false
				};
			} finally {
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, false);
			}
		}
		async createDeal(id, categoryId = null) {
			const [error, updatedBooking] = await booking_infrastructure_service_booking.bookingService.createDeal(id, categoryId);
			if (error !== null) {
				console.error('BookingFeature: create deal error', error);
				return [error, null];
			}
			void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Bookings}/update`, {
				id,
				booking: updatedBooking
			});
			void booking_feature_mainPage.mainPageFeature.fetchCounters();
			return [null, updatedBooking];
		}
		clearFilterCache() {
			booking_infrastructure_service_booking.bookingService.clearFilterCache();
		}
		async filter(fields) {
			try {
				const filter = booking_lib_bookingFilter.bookingFilter.prepareFilter(fields);
				const [error, data] = await booking_infrastructure_service_booking.bookingService.list(filter);
				if (error !== null) {
					throw error;
				}
				void this.#extractFilterData({
					data,
					filter
				});
			} catch (error) {
				console.error('BookingFeature: filter error', error);
			}
		}
		async getById(id) {
			try {
				const [error, data] = await booking_infrastructure_service_booking.bookingService.listByIds([id]);
				if (error !== null) {
					throw error;
				}
				await Promise.all([booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Resources}/upsertMany`, data.resources), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Bookings}/upsertMany`, data.bookings), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Clients}/upsertMany`, data.clients)]);
			} catch (error) {
				console.error('BookingFeature: getById error', error);
			}
		}
		async canChangeDate(bookingId, dateFromTs, dateToTs) {
			const [error, canChange] = await booking_infrastructure_service_booking.bookingService.canChangeDate(bookingId, dateFromTs, dateToTs);
			if (error !== null) {
				console.error('BookingFeature: canChangeDate error', error);
				return false;
			}
			return canChange;
		}
		applyPulledBooking(bookingDto) {
			const {
				booking,
				resources,
				clients
			} = booking_infrastructure_service_booking.bookingService.fromPullPayload(bookingDto);
			const $store = booking_lib_store.bookingStore.get();
			void Promise.all([$store.dispatch(`${booking_const.Model.Resources}/upsertMany`, resources), $store.dispatch(`${booking_const.Model.Bookings}/upsert`, booking), $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, clients)]);
		}
		applyPulledBookingDeletion(id) {
			const $store = booking_lib_store.bookingStore.get();
			void $store.dispatch(`${booking_const.Model.Bookings}/delete`, id);
			void $store.dispatch(`${booking_const.Model.Interface}/addDeletingBooking`, id);
		}
		applyPulledMessage(bookingId, messageDto) {
			const message = booking_infrastructure_service_message.messageService.fromPullPayload(messageDto);
			const $store = booking_lib_store.bookingStore.get();
			const booking = $store.getters[`${booking_const.Model.Bookings}/getById`](bookingId);
			if (!booking) {
				return;
			}
			const notifications = $store.getters[`${booking_const.Model.Dictionary}/getNotifications`];
			const isConfirmation = message.notificationType === notifications.Confirmation?.value;
			void $store.dispatch(`${booking_const.Model.Bookings}/update`, {
				id: booking.id,
				booking: {
					...booking,
					isConfirmationSent: booking.isConfirmationSent || isConfirmation
				}
			});
		}
		async #reportUnavailableResource(error) {
			const refusal = this.#findUnavailableResourceError(error);
			if (refusal === null) {
				return;
			}
			const {
				resourceId,
				unavailableUntil
			} = refusal.customData;
			const unavailableFrom = refusal.customData.unavailableFrom ?? null;
			const timeZone = booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/timezone`];
			booking_feature_resources.resourceFeature.applyUnavailability(resourceId, unavailableFrom, unavailableUntil);
			const loaded = await main_core.Runtime.loadExtension('ui.notification-manager');
			const {
				Notifier
			} = loaded;
			Notifier.notify({
				id: `booking-resource-unavailable-${resourceId}`,
				text: this.#unavailableResourceText({
					unavailableFrom,
					unavailableUntil
				}, timeZone)
			});
		}
		#unavailableResourceText(period, timeZone) {
			if (booking_lib_resourceUnavailability.resourceUnavailability.isUnavailabilityScheduled(period, Date.now())) {
				return main_core.Loc.getMessage('BOOKING_FEATURE_BOOKING_RESOURCE_UNAVAILABLE_SCHEDULED', {
					'#DATE_FROM#': booking_lib_resourceUnavailability.formatUnavailableFrom(period, timeZone),
					'#DATE_TO#': booking_lib_resourceUnavailability.formatUnavailableUntil(period, timeZone)
				}) ?? null;
			}
			return main_core.Loc.getMessage('BOOKING_FEATURE_BOOKING_RESOURCE_UNAVAILABLE', {
				'#DATE_TIME#': booking_lib_resourceUnavailability.formatUnavailableUntil(period, timeZone)
			}) ?? null;
		}
		#findUnavailableResourceError(error) {
			const errors = error?.errors;
			if (!Array.isArray(errors)) {
				return null;
			}
			return errors.find(item => item?.code === ResourceUnavailableCode && Number.isFinite(item?.customData?.resourceId) && Number.isFinite(item?.customData?.unavailableUntil)) ?? null;
		}
		async #extractFilterData({
			data,
			filter
		}) {
			const $store = booking_lib_store.bookingStore.get();
			await Promise.all([$store.dispatch(`${booking_const.Model.Resources}/insertMany`, data.resources), $store.dispatch(`${booking_const.Model.Bookings}/insertMany`, data.bookings), $store.dispatch(`${booking_const.Model.Clients}/insertMany`, data.clients)]);
			if (!booking_infrastructure_service_booking.bookingService.isLastListRequest(filter)) {
				return;
			}
			void $store.dispatch(`${booking_const.Model.Filter}/setFilteredBookingsIds`, data.bookingIds);
		}
		async #onAfterDelete(id) {
			const $store = booking_lib_store.bookingStore.get();
			const editingBookingId = $store.getters[`${booking_const.Model.Interface}/editingBookingId`];
			if (id === editingBookingId) {
				await $store.dispatch(`${booking_const.Model.Interface}/setEditingBookingId`, 0);
				await booking_feature_mainPage.mainPageFeature.loadData(booking_lib_datePeriod.DatePeriod.createByCurrentGridMode());
				const resourcesIds = $store.getters[`${booking_const.Model.Interface}/resourcesIds`];
				booking_feature_mainPage.mainPageFeature.clearCache(resourcesIds);
			}
			void $store.dispatch(`${booking_const.Model.Interface}/addDeletingBooking`, id);
		}
	}
	const bookingFeature = new BookingFeature();

	exports.bookingFeature = bookingFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Feature, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service, BX.Booking.Lib, BX.Booking.Lib, BX.Booking.Lib, BX.Booking.Lib, BX.Booking.Feature);
//# sourceMappingURL=booking.bundle.js.map
