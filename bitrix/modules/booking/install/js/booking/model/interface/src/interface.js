/* eslint-disable no-param-reassign */

import { Easing, Type } from 'main.core';
import { BuilderModel, type GetterTree, type ActionTree, type MutationTree } from 'ui.vue3.vuex';

import { BusySlot, DraggedElementKind, Grid, Model, type AiCallBannerMode } from 'booking.const';
import { gridTokens, GridTokenKey } from 'booking.lib.grid';
import { Timezone } from 'booking.lib.timezone';
import { Utils } from 'booking.lib.utils';
import { type BusySlotDto } from 'booking.lib.busy-slots';
import { type BookingModel, type DealData } from 'booking.model.bookings';

import { getOverbookingOccupancy } from './lib';
import { type InterfaceModelState, type Intersections, type MousePosition, type MoneyStatistics, type Occupancy, type DraggedDataTransfer, type MoveResourcePayload, type Cell, type CellStats, type HoveredPlacementSlot } from './types';

const scrollRideDuration = 400;
const scrollRideTransition = 'ease-out-quad';
// a container stores the value it is given rounded, so only a wider gap means someone else moved the scroll
const scrollRideTolerance = 1;

let scrollRide = null;

function prefersReducedMotion(): boolean
{
	if (!Type.isFunction(window.matchMedia))
	{
		return false;
	}

	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function stopScrollRide(): void
{
	scrollRide?.stop();
	scrollRide = null;
}

function rideScrollTo(store, target: number): void
{
	stopScrollRide();

	const from = store.getters.scroll;

	if (from === target || prefersReducedMotion())
	{
		store.commit('setScroll', target);

		return;
	}

	let committed = from;

	const ride = new Easing({
		duration: scrollRideDuration,
		progress: (delta: number) => {
			// Easing re-arms the frame after stop(), so a ride called off must not touch the one that replaced it
			if (scrollRide !== ride)
			{
				return;
			}

			// the container clamped the target or the user took over: the store already holds the reachable value
			if (Math.abs(store.getters.scroll - committed) > scrollRideTolerance)
			{
				stopScrollRide();

				return;
			}

			if (delta < 1)
			{
				committed = from + (target - from) * delta;
				store.commit('setScroll', committed);
			}
		},
		complete: () => {
			if (scrollRide !== ride)
			{
				return;
			}

			scrollRide = null;
			store.commit('setScroll', target);
		},
	});

	ride.setTransition(scrollRideTransition);
	scrollRide = ride;
	ride.animateProgress();
}

export class Interface extends BuilderModel
{
	getName(): string
	{
		return Model.Interface;
	}

	getState(): InterfaceModelState
	{
		const today = new Date();
		const schedule = this.getVariable('schedule', {});
		const enabledFeature = this.getVariable('enabledFeature', {});
		const isMultidayFeatureEnabled = Boolean(enabledFeature.bookingLong);
		const gridMode = isMultidayFeatureEnabled
			? this.getVariable('gridMode', Grid.Mode.Day)
			: Grid.Mode.Day
		;

		const timezone = this.getVariable('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
		const firstWeekDay = this.getVariable('firstWeekDay', 1);

		const selectedDateTs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

		let selectedFirstDayPeriodTs = null;
		if (gridMode !== Grid.Mode.Day)
		{
			selectedFirstDayPeriodTs = Utils.time.getWeekStartTs(selectedDateTs, firstWeekDay);
		}

		return {
			isFeatureEnabled: this.getVariable('isFeatureEnabled', false),
			canTurnOnTrial: this.getVariable('canTurnOnTrial', false),
			canTurnOnDemo: this.getVariable('canTurnOnDemo', false),
			editingBookingId: this.getVariable('editingBookingId', 0),
			editingWaitListItemId: this.getVariable('editingWaitListItemId', 0),
			draggedBookingId: 0,
			draggedBookingResourceId: 0,
			draggedDataTransfer: {
				id: 0,
				resourceId: 0,
				kind: '',
			},
			resizedBookingId: 0,
			isResourceDragging: false,
			isLoaded: false,
			saleChannelsLoaded: false,
			gridMode,
			zoom: 1,
			expanded: false,
			scroll: 0,
			offHoursHover: false,
			offHoursExpanded: false,
			intersectionExpanded: gridMode === Grid.Mode.Day,
			waitListExpanded: this.getVariable('waitListExpanded', true),
			calendarExpanded: this.getVariable('calendarExpanded', true),
			firstWeekDay,
			fromHour: schedule.fromHour ?? 9,
			toHour: schedule.toHour ?? 19,
			selectedDateTs,
			selectedFirstDayPeriodTs,
			viewDateTs: new Date(today.getFullYear(), today.getMonth()).getTime(),
			deletingBookings: {},
			deletingResources: {},
			deletingWaitListItemIds: {},
			selectedPlacementSlots: {},
			hoveredPlacementSlot: null,
			busySlots: {},
			disabledBusySlots: {},
			resourcesIds: [],
			pinnedResourceIds: [],
			isIntersectionForAll: true,
			counterMarks: [],
			freeMarks: [],
			totalClients: this.getVariable('totalClients', 0),
			totalNewClientsToday: this.getVariable('totalNewClientsToday', 0),
			moneyStatistics: this.getVariable('moneyStatistics', null),
			intersections: {},
			timezone,
			mousePosition: {
				top: 0,
				left: 0,
			},
			isShownTrialPopup: false,
			embedItems: this.getVariable('embedItems', []),
			animationPause: false,
			createdFromEmbedBookings: {},
			createdFromEmbedWaitListItems: {},
			menuOpenedForBookingKey: this.getVariable('menuOpenedForBookingKey', ''),
			enabledFeature,
			shouldShowWhatsAppEmergency: false,
			aiCallBannerMode: null,
			isAiCallAhaShown: false,
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getGetters(): GetterTree<InterfaceModelState>
	{
		return {
			/** @function interface/isFeatureEnabled */
			isFeatureEnabled: (state): boolean => {
				return state.isFeatureEnabled || state.canTurnOnTrial;
			},
			/** @function interface/canTurnOnTrial */
			canTurnOnTrial: (state): boolean => state.canTurnOnTrial,
			/** @function interface/canTurnOnDemo */
			canTurnOnDemo: (state): boolean => state.canTurnOnDemo,
			/** @function interface/isShownTrialPopup */
			isShownTrialPopup: (state): boolean => state.isShownTrialPopup,
			/** @function interface/editingBookingId */
			editingBookingId: (state): number => state.editingBookingId,
			/** @function interface/editingWaitListItemId */
			editingWaitListItemId: (state): number => state.editingWaitListItemId,
			/** @function interface/isEditingBookingMode */
			isEditingBookingMode: (state): boolean => {
				return state.editingBookingId > 0 || state.editingWaitListItemId > 0;
			},
			/** @function interface/draggedBookingId */
			draggedBookingId: (state): number => {
				return state.draggedDataTransfer.kind === DraggedElementKind.Booking
					? state.draggedDataTransfer.id
					: 0;
			},
			/** @function interface/draggedBookingResourceId */
			draggedBookingResourceId: (state): number => {
				return state.draggedDataTransfer.kind === DraggedElementKind.Booking
					? state.draggedDataTransfer.resourceId
					: 0;
			},
			/** @function interface/draggedDataTransfer */
			draggedDataTransfer: (state): DraggedDataTransfer => state.draggedDataTransfer,
			/** @function interface/resizedBookingId */
			resizedBookingId: (state): number => state.resizedBookingId,
			/** @function interface/isDragMode */
			isDragMode: (state): boolean => state.draggedDataTransfer.id > 0 || state.resizedBookingId,
			/** @function interface/isResourceDragging */
			isResourceDragging: (state): boolean => state.isResourceDragging,
			/** @function interface/isLoaded */
			isLoaded: (state): boolean => state.isLoaded,
			/** @function interface/gridMode */
			gridMode: (state): $Values<typeof Grid.Mode> => state.gridMode,
			/** @function interface/isWeekMode */
			isWeekMode: (state): boolean => state.gridMode === Grid.Mode.Week,
			/** @function interface/zoom */
			zoom: (state): number => state.zoom,
			/** @function interface/scroll */
			scroll: (state): number => state.scroll,
			/** @function interface/offHoursHover */
			offHoursHover: (state): boolean => state.offHoursHover,
			/** @function interface/offHoursExpanded */
			offHoursExpanded: (state): boolean => state.offHoursExpanded,
			/** @function interface/waitListExpanded */
			waitListExpanded: (state): boolean => state.waitListExpanded,
			/** @function interface/calendarExpanded */
			calendarExpanded: (state): boolean => state.calendarExpanded,
			/** @function interface/intersectionExpanded */
			intersectionExpanded: (state): boolean => state.intersectionExpanded,
			/** @function interface/firstWeekDay */
			firstWeekDay: (state): number => state.firstWeekDay,
			/** @function interface/fromHour */
			fromHour: (state): number => state.fromHour,
			/** @function interface/toHour */
			toHour: (state): number => state.toHour,
			/** @function interface/selectedDateTs */
			selectedDateTs: (state, getters): number => state.selectedDateTs - getters.offset,
			/** @function interface/selectedFirstDayPeriodTs */
			selectedFirstDayPeriodTs: (state, getters): number => state.selectedFirstDayPeriodTs - getters.offset,
			/** @function interface/viewDateTs */
			viewDateTs: (state, getters): number => state.viewDateTs - getters.offset,
			/** @function interface/deletingBookings */
			deletingBookings: (state): { [id: number]: number } => state.deletingBookings,
			/** @function interface/deletingResources */
			deletingResources: (state): { [id: number]: number } => state.deletingResources,
			/** @function interface/deletingWaitListItems */
			deletingWaitListItems: (state): { [id: number]: number } => state.deletingWaitListItemIds,
			/** @function interface/selectedPlacementSlots */
			selectedPlacementSlots: (state): { [id: string]: Cell } => state.selectedPlacementSlots,
			/** @function interface/hoveredPlacementSlot */
			hoveredPlacementSlot: (state): HoveredPlacementSlot | null => state.hoveredPlacementSlot,
			/** @function interface/isHoveredPlacementSlotFixed */
			isHoveredPlacementSlotFixed: (state): boolean => state.hoveredPlacementSlot?.isFixed,
			/** @function interface/busySlots */
			busySlots: (state): BusySlotDto[] => Object.values(state.busySlots),
			/** @function interface/disabledBusySlots */
			disabledBusySlots: (state): { [id: string]: BusySlotDto } => state.disabledBusySlots,
			/** @function interface/resourcesIds */
			resourcesIds: (state, getters, rootState, rootGetters): number[] => {
				const extraResourcesIds = rootGetters[`${Model.Bookings}/getByDate`](state.selectedDateTs)
					.filter((booking) => !rootGetters[`${Model.Filter}/isFilterMode`] && booking.counter > 0)
					.map((booking) => booking.resourcesIds[0]);

				const resourcesIds = [...new Set([...state.pinnedResourceIds, ...state.resourcesIds, ...extraResourcesIds])];

				const excludeResources = new Set(
					getters.getOccupancy(resourcesIds, Object.values(rootGetters[`${Model.Filter}/quickFilter`].ignoredBookingIds))
						.filter((occupancy: Occupancy) => Object.values(rootGetters[`${Model.Filter}/quickFilter`].active).some((hour) => {
							const fromTs = new Date(state.selectedDateTs).setHours(hour) - getters.offset;
							const toTs = new Date(state.selectedDateTs).setHours(hour + 1) - getters.offset;

							return toTs > occupancy.fromTs && fromTs < occupancy.toTs;
						}))
						.flatMap((occupancy: Occupancy) => occupancy.resourcesIds),
				);

				Object.values(state.deletingResources).forEach((id) => excludeResources.add(Number(id)));

				return resourcesIds.filter((id) => !excludeResources.has(id));
			},
			extraResourcesIds: (state, getters) => {
				const resourcesIds = state.resourcesIds;

				return getters.resourcesIds.filter((id) => !resourcesIds.includes(id));
			},
			/** @function interface/isIntersectionForAll */
			isIntersectionForAll: (state): boolean => state.isIntersectionForAll,
			/** @function interface/freeMarks */
			freeMarks: (state): string[] => state.freeMarks,
			/** @function interface/totalClients */
			totalClients: (state): number => state.totalClients,
			/** @function interface/totalNewClientsToday */
			totalNewClientsToday: (state): number => state.totalNewClientsToday,
			/** @function interface/moneyStatistics */
			moneyStatistics: (state): MoneyStatistics | null => state.moneyStatistics,
			getCounterMarks: (state) => (filterDates: string[] | null = null) => {
				if (Type.isNull(filterDates))
				{
					return state.counterMarks;
				}

				return state.counterMarks.filter((date) => filterDates.includes(date));
			},
			/** @function interface/intersections */
			intersections: (state): Intersections => state.intersections,
			/** @function interface/hasIntersectionByResourceId */
			hasIntersectionByResourceId: (state) => (resourceId: number): boolean => {
				return (resourceId in state.intersections) && (state.intersections[resourceId].length > 0);
			},
			/** @function interface/timezone */
			timezone: (state): string => state.timezone,
			/** @function interface/offset */
			offset: (state): number => {
				return Timezone.getOffsetFromClientTimezone(state.selectedDateTs, state.timezone);
			},
			/** @function interface/mousePosition */
			mousePosition: (state): MousePosition => state.mousePosition,
			/** @function interface/shouldShowWhatsAppEmergency */
			shouldShowWhatsAppEmergency: (state): boolean => state.shouldShowWhatsAppEmergency,
			/** @function interface/aiCallBannerMode */
			aiCallBannerMode: (state): $Values<typeof AiCallBannerMode> | null => state.aiCallBannerMode,
			/** @function interface/isAiCallAhaShown */
			isAiCallAhaShown: (state): boolean => state.isAiCallAhaShown,
			/** @function interface/getColliding */
			getColliding: (state, getters) => {
				return (
					resourceId: number | number[],
					excludedBookingIds: number[] | (booking: BookingModel) => boolean,
				): Occupancy[] => {
					const resourcesIds = Array.isArray(resourceId) ? resourceId : [resourceId];

					return [
						...getters.getOccupancy(resourcesIds, excludedBookingIds),
						...Object.values(state.selectedPlacementSlots)
							.filter((cell: Cell) => resourcesIds.includes(cell.resourceId))
							.map((cell: Cell) => ({
								fromTs: cell.fromTs,
								toTs: cell.toTs,
								resourcesIds: [cell.resourceId],
							})),
					];
				};
			},
			/** @function interface/getOccupancy */
			getOccupancy: (state, getters, rootState, rootGetters) => {
				return (
					resourcesIds: number[],
					excludedBookingIds: number[] | (booking: BookingModel) => boolean = [],
				): Occupancy[] => {
					const resources = new Set(resourcesIds);

					const bookings = rootGetters[`${Model.Bookings}/get`]
						.filter((booking: BookingModel) => {
							const belongsToResources = booking.resourcesIds.some((id) => resources.has(id));
							const isNotExcluded: boolean = Type.isFunction(excludedBookingIds)
								? !excludedBookingIds(booking)
								: !excludedBookingIds.includes(booking.id);

							return belongsToResources && isNotExcluded;
						})
						.map((booking: BookingModel) => ({
							fromTs: booking.dateFromTs,
							toTs: booking.dateToTs,
							resourcesIds: booking.resourcesIds,
						}))
					;

					const busySlots = Object.values(state.busySlots)
						.filter((busySlot: BusySlotDto) => {
							const isDragOffHours = getters.isDragMode && busySlot.type === BusySlot.OffHours;
							const isActive = !(busySlot.id in state.disabledBusySlots) && !isDragOffHours;
							const belongsToResources = resources.has(busySlot.resourceId);
							const isIntersectionOverbooking = busySlot.type === BusySlot.IntersectionOverbooking;

							return isIntersectionOverbooking && isActive && belongsToResources;
						})
						.map(({ fromTs, toTs, resourceId }) => ({ fromTs, toTs, resourcesIds: [resourceId] }))
					;

					const overbookingOccupancy = getOverbookingOccupancy(
						rootGetters[`${Model.Bookings}/overbookingMap`],
						resources,
					);

					return [...bookings, ...busySlots, ...overbookingOccupancy];
				};
			},
			/** @function interface/embedItems */
			embedItems: (state): DealData[] => state.embedItems,
			/** @function interface/animationPause */
			animationPause: (state): boolean => state.animationPause,
			/** @function interface/isBookingCreatedFromEmbed */
			isBookingCreatedFromEmbed: (state) => (id: number | string): boolean => {
				return id in state.createdFromEmbedBookings;
			},
			/** @function interface/isWaitListItemCreatedFromEmbed */
			isWaitListItemCreatedFromEmbed: (state) => (id: number | string): boolean => {
				return id in state.createdFromEmbedWaitListItems;
			},
			/** @function interface/isMenuOpenedForBooking */
			isMenuOpenedForBooking: (state) => (bookingId: number, resourceId: number): boolean => {
				return state.menuOpenedForBookingKey === `${bookingId}-${resourceId}`;
			},
			/** @function interface/isMenuOpenedForWaitListItem */
			isMenuOpenedForWaitListItem: (state) => (waitListItemId: number): boolean => {
				return state.menuOpenedForWaitListItem === waitListItemId;
			},
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getActions(): ActionTree<InterfaceModelState>
	{
		const createBatchableAction = (mutationName: string) => {
			return (store, payload: number | number[]) => {
				if (Type.isArray(payload))
				{
					payload.forEach((id) => store.commit(mutationName, id));
				}
				else
				{
					store.commit(mutationName, payload);
				}
			};
		};

		return {
			/** @function interface/setEditingBookingId */
			setEditingBookingId: (store, editingBookingId: number) => {
				store.commit('setEditingBookingId', editingBookingId);
			},
			/** @function interface/setEditingWaitListItemId */
			setEditingWaitListItemId: (store, editingWaitListItemId: number) => {
				store.commit('setEditingWaitListItemId', editingWaitListItemId);
			},
			/** @function interface/setDraggedBookingId */
			setDraggedBookingId: (store, draggedBookingId: number) => {
				store.commit('setDraggedBookingId', draggedBookingId);
			},
			/** @function interface/setDraggedBookingResourceId */
			setDraggedBookingResourceId: (store, draggedBookingResourceId: number) => {
				store.commit('setDraggedBookingResourceId', draggedBookingResourceId);
			},
			/** @function interface/setDraggedDataTransfer */
			setDraggedDataTransfer: (store, draggedDataTransfer: DraggedDataTransfer): void => {
				store.commit('setDraggedDataTransfer', draggedDataTransfer);
			},
			/** @function interface/clearDraggedDataTransfer */
			clearDraggedDataTransfer: (store): void => {
				store.commit('setDraggedDataTransfer', {
					kind: null,
					id: 0,
					resourceId: 0,
				});
			},
			/** @function interface/setResizedBookingId */
			setResizedBookingId: (store, resizedBookingId: number) => {
				store.commit('setResizedBookingId', resizedBookingId);
			},
			/** @function interface/setIsResourceDragging */
			setIsResourceDragging: (store, isResourceDragging: boolean): void => {
				store.commit('setIsResourceDragging', isResourceDragging);
			},
			/** @function interface/setIsLoaded */
			setIsLoaded: (store, isLoaded: boolean) => {
				store.commit('setIsLoaded', isLoaded);
			},
			/** @function interface/setSaleChannelsLoaded */
			setSaleChannelsLoaded: (store, saleChannelsLoaded: boolean) => {
				store.commit('setSaleChannelsLoaded', saleChannelsLoaded);
			},
			/** @function interface/setGridMode */
			setGridMode: (store, gridMode: $Values<typeof Grid.Mode>) => {
				if (!store.state.enabledFeature.bookingLong)
				{
					return;
				}

				store.commit('setGridMode', gridMode);
				store.commit('setHoveredPlacementSlot', null);
				store.commit('clearSelectedCells');
				store.commit('setHoveredPlacementSlotStats', null);
				store.commit('setZoom', 1);
				store.commit('setScroll', 0);
				store.commit('clearDisabledBusySlots');
				store.commit('clearBusySlots');

				const isWeekMode = store.getters.isWeekMode;
				store.commit('setIntersectionExpanded', !isWeekMode);

				if (!isWeekMode)
				{
					store.commit('setOffHoursExpanded', true);
				}
			},
			/** @function interface/setZoom */
			setZoom: (store, zoom: number) => {
				store.commit('setZoom', zoom);
			},
			/** @function interface/setExpanded */
			setExpanded: (store, expanded: boolean) => {
				store.commit('setExpanded', expanded);
			},
			/** @function interface/setScroll */
			setScroll: (store, scroll: number) => {
				store.commit('setScroll', scroll);
			},
			/** @function interface/scrollToResource */
			scrollToResource: (store, resourceId: number) => {
				const place = store.getters.resourcesIds.indexOf(resourceId);
				if (place < 0)
				{
					return;
				}

				const cellSize = store.getters.isWeekMode
					? gridTokens.get(GridTokenKey.WeekCellHeight)
					: gridTokens.get(GridTokenKey.DayCellWidth) * store.getters.zoom;

				rideScrollTo(store, place * cellSize);
			},
			/** @function interface/stopScrollRide */
			stopScrollRide: () => {
				stopScrollRide();
			},
			/** @function interface/setOffHoursHover */
			setOffHoursHover: (store, offHoursHover: boolean) => {
				store.commit('setOffHoursHover', offHoursHover);
			},
			/** @function interface/setOffHoursExpanded */
			setOffHoursExpanded: (store, offHoursExpanded: boolean) => {
				store.commit('setOffHoursExpanded', offHoursExpanded);
			},
			/** @function interface/setWaitListExpanded */
			setWaitListExpanded: (store, waitListExpanded: boolean) => {
				store.commit('setWaitListExpanded', waitListExpanded);
			},
			/** @function interface/setCalendarExpanded */
			setCalendarExpanded: (store, calendarExpanded: boolean) => {
				store.commit('setCalendarExpanded', calendarExpanded);
			},
			/** @function interface/setIntersectionExpanded */
			setIntersectionExpanded: (store, intersectionExpanded: boolean) => {
				store.commit('setIntersectionExpanded', intersectionExpanded);
			},
			/** @function interface/setSelectedDateTs */
			setSelectedDateTs: (store, selectedDateTs: number) => {
				store.commit('setSelectedDateTs', selectedDateTs);
			},
			/** @function interface/setSelectedFirstDayPeriodTs */
			setSelectedFirstDayPeriodTs: (store, selectedFirstDayPeriodTs: number | null) => {
				store.commit('setSelectedFirstDayPeriodTs', selectedFirstDayPeriodTs);
			},
			/** @function interface/setViewDateTs */
			setViewDateTs: (store, viewDateTs: number) => {
				store.commit('setViewDateTs', viewDateTs);
			},
			/** @function interface/addDeletingBooking */
			addDeletingBooking: createBatchableAction('addDeletingBooking'),
			/** @function interface/removeDeletingBooking */
			removeDeletingBooking: createBatchableAction('removeDeletingBooking'),
			/** @function interface/addDeletingResource */
			addDeletingResource: createBatchableAction('addDeletingResource'),
			/** @function interface/removeDeletingResource */
			removeDeletingResource: createBatchableAction('removeDeletingResource'),
			/** @function interface/addDeletingWaitListItemId */
			addDeletingWaitListItemId: createBatchableAction('addDeletingWaitListItemId'),
			/** @function interface/removeDeletingWaitListItemId */
			removeDeletingWaitListItemId: createBatchableAction('removeDeletingWaitListItemId'),
			/** @function interface/addSelectedCell */
			addSelectedCell: (store, cell: Cell) => {
				store.commit('addSelectedCell', cell);
			},
			/** @function interface/removeSelectedCell */
			removeSelectedCell: (store, cell: Cell) => {
				store.commit('removeSelectedCell', cell);
			},
			/** @function interface/clearSelectedCells */
			clearSelectedCells: (store) => {
				store.commit('clearSelectedCells');
			},
			/** @function interface/setHoveredPlacementSlot */
			setHoveredPlacementSlot: (store, cell: Cell | null) => {
				store.commit('setHoveredPlacementSlot', cell);
			},
			/** @function interface/fixHoveredPlacementSlot */
			fixHoveredPlacementSlot: (store) => {
				store.commit('setHoveredPlacementSlotFixed', true);
			},
			/** @function interface/unfixHoveredPlacementSlot */
			unfixHoveredPlacementSlot: (store) => {
				store.commit('setHoveredPlacementSlotFixed', false);
			},
			/** @function interface/setHoveredPlacementSlotStats */
			setHoveredPlacementSlotStats: (store, stats: CellStats | null) => {
				store.commit('setHoveredPlacementSlotStats', stats);
			},
			/** @function interface/upsertBusySlotMany */
			upsertBusySlotMany: (store: Store, busySlots: BusySlotDto[]): void => {
				busySlots.forEach((busySlot) => store.commit('upsertBusySlot', busySlot));
			},
			/** @function interface/clearBusySlots */
			clearBusySlots: (store) => {
				store.commit('clearBusySlots');
			},
			/** @function interface/addDisabledBusySlot */
			addDisabledBusySlot: (store, busySlot: BusySlotDto) => {
				store.commit('addDisabledBusySlot', busySlot);
			},
			/** @function interface/clearDisabledBusySlots */
			clearDisabledBusySlots: (store) => {
				store.commit('clearDisabledBusySlots');
			},
			/** @function interface/setResourcesIds */
			setResourcesIds: (store, resourcesIds: number[]) => {
				store.commit('setResourcesIds', resourcesIds);
			},
			setPinnedResourceIds: ({ commit }, resourceIds: number[]): void => {
				commit('setPinnedResourceIds', resourceIds);
			},
			/** @function interface/deleteResourceId */
			deleteResourceId: (store, resourceId: number) => {
				store.commit('deleteResourceId', resourceId);
			},
			/** @function interface/moveResourceId */
			moveResourceId: (store, payload: MoveResourcePayload): void => {
				store.commit('moveResourceId', payload);
			},
			/** @function interface/setIntersectionMode */
			setIntersectionMode: (store, isIntersectionForAll: boolean) => {
				store.commit('setIntersectionMode', isIntersectionForAll);
			},
			/** @function interface/setFreeMarks */
			setFreeMarks: (store, dates: number[]) => {
				store.commit('setFreeMarks', dates);
			},
			/** @function interface/setTotalClients */
			setTotalClients: (store, totalClients: number) => {
				store.commit('setTotalClients', totalClients);
			},
			/** @function interface/setTotalNewClientsToday */
			setTotalNewClientsToday: (store, totalNewClientsToday: number) => {
				store.commit('setTotalNewClientsToday', totalNewClientsToday);
			},
			/** @function interface/setMoneyStatistics */
			setMoneyStatistics: (store, moneyStatistics: MoneyStatistics) => {
				store.commit('setMoneyStatistics', moneyStatistics);
			},
			setCounterMarks: (state, dates: number[]): void => {
				state.commit('setCounterMarks', dates);
			},
			/** @function interface/setIntersections */
			setIntersections: (store, intersections: Intersections) => {
				store.commit('setIntersections', intersections);
			},
			/** @function interface/setMousePosition */
			setMousePosition: (store, mousePosition: MousePosition) => {
				store.commit('setMousePosition', mousePosition);
			},
			/** @function interface/setShouldShowWhatsAppEmergency */
			setShouldShowWhatsAppEmergency: (store, shouldShowWhatsAppEmergency: boolean) => {
				store.commit('setShouldShowWhatsAppEmergency', shouldShowWhatsAppEmergency);
			},
			/** @function interface/setAiCallBannerMode */
			setAiCallBannerMode: (store, aiCallBannerMode: $Values<typeof AiCallBannerMode> | null) => {
				store.commit('setAiCallBannerMode', aiCallBannerMode);
			},
			/** @function interface/setIsAiCallAhaShown */
			setIsAiCallAhaShown: (store, isAiCallAhaShown: boolean) => {
				store.commit('setIsAiCallAhaShown', isAiCallAhaShown);
			},
			/** @function interface/setIsFeatureEnabled */
			setIsFeatureEnabled: (store, isFeatureEnabled: boolean) => {
				store.commit('setIsFeatureEnabled', isFeatureEnabled);
			},
			/** @function interface/setCanTurnOnTrial */
			setCanTurnOnTrial: (store, canTurnOnTrial: boolean) => {
				store.commit('setCanTurnOnTrial', canTurnOnTrial);
			},
			/** @function interface/setIsShownTrialPopup */
			setIsShownTrialPopup: (store, isShownTrialPopup: boolean) => {
				store.commit('setIsShownTrialPopup', isShownTrialPopup);
			},
			/** @function interface/setEmbedItems */
			setEmbedItems: (store, embedItems: DealData[]) => {
				store.commit('setEmbedItems', embedItems);
			},
			/** @function interface/setAnimationPause */
			setAnimationPause: ({ commit }, pause: boolean) => {
				commit('setAnimationPause', pause);
			},
			/** @function interface/addCreatedFromEmbedBooking */
			addCreatedFromEmbedBooking: ({ commit, getters }, id: number | string | Array<number | string>) => {
				const embedItems = getters.embedItems || [];
				if (embedItems.length > 0)
				{
					commit('addCreatedFromEmbedBooking', id);
				}
			},
			/** @function interface/addCreatedFromEmbedWaitListItem */
			addCreatedFromEmbedWaitListItem: ({ commit, getters }, id: number | string | Array<number | string>) => {
				const embedItems = getters.embedItems || [];
				if (embedItems.length > 0)
				{
					commit('addCreatedFromEmbedWaitListItem', id);
				}
			},
			/** @function interface/setMenuOpenedForBooking */
			setMenuOpenedForBooking: (store, { bookingId, resourceId }) => {
				store.commit('setMenuOpenedForBooking', { bookingId, resourceId });
			},
			/** @function interface/setMenuOpenedForWaitListItem */
			setMenuOpenedForWaitListItem: (store, waitListItemId) => {
				store.commit('setMenuOpenedForWaitListItem', waitListItemId);
			},
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getMutations(): MutationTree<InterfaceModelState>
	{
		return {
			setEditingBookingId: (state, editingBookingId: number) => {
				state.editingBookingId = editingBookingId;
			},
			setEditingWaitListItemId: (state, editingWaitListItemId: number) => {
				state.editingWaitListItemId = editingWaitListItemId;
			},
			setDraggedBookingId: (state, draggedBookingId: number) => {
				state.draggedBookingId = draggedBookingId;
			},
			setResizedBookingId: (state, resizedBookingId: number) => {
				state.resizedBookingId = resizedBookingId;
			},
			setDraggedBookingResourceId: (state, draggedBookingResourceId: number) => {
				state.draggedBookingResourceId = draggedBookingResourceId;
			},
			setDraggedDataTransfer: (state, draggedDataTransfer: DraggedDataTransfer) => {
				state.draggedDataTransfer = draggedDataTransfer;
			},
			setIsResourceDragging: (state, isResourceDragging: boolean): void => {
				state.isResourceDragging = isResourceDragging;
			},
			setIsLoaded: (state, isLoaded: boolean) => {
				state.isLoaded = isLoaded;
			},
			setSaleChannelsLoaded: (state, saleChannelsLoaded: boolean) => {
				state.saleChannelsLoaded = saleChannelsLoaded;
			},
			setGridMode: (state, gridMode: $Values<typeof Grid.Mode>) => {
				state.gridMode = gridMode;
			},
			setZoom: (state, zoom: number) => {
				state.zoom = zoom;
			},
			setExpanded: (state, expanded: boolean) => {
				state.expanded = expanded;
			},
			setScroll: (state, scroll: number) => {
				state.scroll = scroll;
			},
			setOffHoursHover: (state, offHoursHover: boolean) => {
				state.offHoursHover = offHoursHover;
			},
			setOffHoursExpanded: (state, offHoursExpanded: boolean) => {
				state.offHoursExpanded = offHoursExpanded;
			},
			setWaitListExpanded: (state, waitListExpanded: boolean) => {
				state.waitListExpanded = waitListExpanded;
			},
			setCalendarExpanded: (state, calendarExpanded: boolean) => {
				state.calendarExpanded = calendarExpanded;
			},
			setIntersectionExpanded: (state, intersectionExpanded: boolean) => {
				state.intersectionExpanded = intersectionExpanded;
			},
			setSelectedDateTs: (state, selectedDateTs: number) => {
				state.selectedDateTs = selectedDateTs;
			},
			setSelectedFirstDayPeriodTs: (state, selectedFirstDayPeriodTs: number | null) => {
				state.selectedFirstDayPeriodTs = selectedFirstDayPeriodTs;
			},
			setViewDateTs: (state, viewDateTs: number) => {
				state.viewDateTs = viewDateTs;
			},
			addDeletingBooking: (state, bookingId: number) => {
				state.deletingBookings[bookingId] = bookingId;
			},
			removeDeletingBooking: (state, bookingId: number) => {
				delete state.deletingBookings[bookingId];
			},
			addDeletingResource: (state: InterfaceModelState, resourceId: number): void => {
				state.deletingResources[resourceId] = resourceId;
			},
			removeDeletingResource: (state: InterfaceModelState, resourceId: number): void => {
				delete state.deletingResources[resourceId];
			},
			addDeletingWaitListItemId: (state, waitListItemId: number) => {
				state.deletingWaitListItemIds[waitListItemId] = waitListItemId;
			},
			removeDeletingWaitListItemId: (state, waitListItemId: number) => {
				delete state.deletingWaitListItemIds[waitListItemId];
			},
			addSelectedCell: (state, cell: Cell) => {
				state.selectedPlacementSlots[cell.id] = cell;
			},
			removeSelectedCell: (state, cell: Cell) => {
				delete state.selectedPlacementSlots[cell.id];
			},
			clearSelectedCells: (state) => {
				state.selectedPlacementSlots = {};
			},
			setHoveredPlacementSlot: (state, cell: Cell | null) => {
				state.hoveredPlacementSlot = cell ? {
					...cell,
					isFixed: false,
					stats: null,
				} : null;
			},
			setHoveredPlacementSlotStats: (state, stats: CellStats | null) => {
				if (state.hoveredPlacementSlot)
				{
					state.hoveredPlacementSlot.stats = stats;
				}
			},
			setHoveredPlacementSlotFixed: (state, isFixed: boolean) => {
				if (state.hoveredPlacementSlot)
				{
					state.hoveredPlacementSlot.isFixed = isFixed;
				}
			},
			upsertBusySlot: (state, busySlot: BusySlotDto): void => {
				state.busySlots[busySlot.id] ??= busySlot;
				Object.assign(state.busySlots[busySlot.id], busySlot);
			},
			clearBusySlots: (state) => {
				state.busySlots = {};
			},
			addDisabledBusySlot: (state, busySlot: BusySlotDto) => {
				state.disabledBusySlots[busySlot.id] = busySlot;
			},
			clearDisabledBusySlots: (state) => {
				state.disabledBusySlots = {};
			},
			setResourcesIds: (state, resourcesIds: number[]) => {
				state.resourcesIds = resourcesIds;
			},
			setPinnedResourceIds: (state, resourceIds: number[]): void => {
				state.pinnedResourceIds = resourceIds;
			},
			deleteResourceId: (state, resourceId: number) => {
				state.resourcesIds = state.resourcesIds.filter((id: number) => id !== resourceId);
			},
			moveResourceId: (state, { resourceId, targetResourceId, insertAfter }: MoveResourcePayload): void => {
				const from = state.resourcesIds.indexOf(resourceId);
				const to = state.resourcesIds.indexOf(targetResourceId);
				if (from < 0 || to < 0 || resourceId === targetResourceId)
				{
					return;
				}

				const next = [...state.resourcesIds];
				next.splice(from, 1);

				const base = next.indexOf(targetResourceId);
				const insertAt = insertAfter ? base + 1 : base;

				// put back where it was taken from: the order is the one already in the state
				if (insertAt === from)
				{
					return;
				}

				next.splice(insertAt, 0, resourceId);

				state.resourcesIds = next;
			},
			setIntersectionMode: (state, isIntersectionForAll: boolean) => {
				state.isIntersectionForAll = isIntersectionForAll;
			},
			setFreeMarks: (state, dates: number[]) => {
				state.freeMarks = dates;
			},
			setTotalClients: (state, totalClients: number) => {
				state.totalClients = totalClients;
			},
			setTotalNewClientsToday: (state, totalNewClientsToday: number) => {
				state.totalNewClientsToday = totalNewClientsToday;
			},
			setMoneyStatistics: (state, moneyStatistics: MoneyStatistics) => {
				state.moneyStatistics = moneyStatistics;
			},
			setCounterMarks: (state, dates: number[]) => {
				state.counterMarks = dates;
			},
			setIntersections: (state, intersections: Intersections) => {
				state.intersections = intersections;
			},
			setMousePosition: (state, mousePosition: MousePosition) => {
				state.mousePosition = mousePosition;
			},
			setShouldShowWhatsAppEmergency: (state, shouldShowWhatsAppEmergency: boolean) => {
				state.shouldShowWhatsAppEmergency = shouldShowWhatsAppEmergency;
			},
			setAiCallBannerMode: (state, aiCallBannerMode: $Values<typeof AiCallBannerMode> | null) => {
				state.aiCallBannerMode = aiCallBannerMode;
			},
			setIsAiCallAhaShown: (state, isAiCallAhaShown: boolean) => {
				state.isAiCallAhaShown = isAiCallAhaShown;
			},
			setIsFeatureEnabled: (state, isFeatureEnabled: boolean) => {
				state.isFeatureEnabled = isFeatureEnabled;
			},
			setCanTurnOnTrial: (state, canTurnOnTrial: boolean) => {
				state.canTurnOnTrial = canTurnOnTrial;
			},
			setIsShownTrialPopup: (state, isShownTrialPopup: boolean) => {
				state.isShownTrialPopup = isShownTrialPopup;
			},
			setEmbedItems: (state, embedItems: DealData[]) => {
				state.embedItems = embedItems;
			},
			setAnimationPause: (state, pause: boolean) => {
				state.animationPause = pause;
			},
			addCreatedFromEmbedBooking: (state, id: string | number | Array<number | string>) => {
				if (Type.isArray(id))
				{
					for (const bookingId of id)
					{
						state.createdFromEmbedBookings[bookingId] = bookingId;
					}

					return;
				}

				state.createdFromEmbedBookings[id] = id;
			},
			addCreatedFromEmbedWaitListItem: (state, id: string | number | Array<number | string>) => {
				if (Type.isArray(id))
				{
					for (const waitListItemId of id)
					{
						state.createdFromEmbedWaitListItems[waitListItemId] = waitListItemId;
					}

					return;
				}

				state.createdFromEmbedWaitListItems[id] = id;
			},
			setMenuOpenedForBooking: (state, { bookingId, resourceId }) => {
				state.menuOpenedForBookingKey = `${bookingId}-${resourceId}`;
			},
			setMenuOpenedForWaitListItem: (state, waitListItemId) => {
				state.menuOpenedForWaitListItem = waitListItemId;
			},
		};
	}
}
