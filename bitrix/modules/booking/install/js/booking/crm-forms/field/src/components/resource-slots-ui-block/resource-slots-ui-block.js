import { DateTimeFormat } from 'main.date';
import { Loader } from 'main.loader';

import { locMixin } from 'booking.component.mixin.loc-mixin';

import { SlotsCreator } from '../../lib/slots-creator';
import { type Resource, type ResourceSlot } from '../../types';

import './resource-slots.css';

export type ResourceSlotsUiBlockSelectEventPayload = {
	date: Date,
	resource: Resource,
	slot: ResourceSlot,
}

// @vue/component
export const ResourceSlotsUiBlock = {
	name: 'ResourceSlotsUiBlock',
	mixins: [locMixin],
	props: {
		/**
		 * @type {ResourceSlot|null}
		 */
		slot: {
			type: Object,
			default: null,
		},
		date: {
			type: Date,
			required: true,
		},
		timezone: {
			type: String,
			required: true,
		},
		/**
		 * @type {Resource}
		 */
		resource: {
			type: Object,
			required: true,
		},
		resourceSlots: {
			type: Array,
			default: () => [],
		},
		loading: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['select'],
	data(): { showedMore: boolean }
	{
		return {
			showedMore: false,
		};
	},
	computed: {
		formatDate(): string
		{
			return DateTimeFormat.format(this.loc('DAY_MONTH_FORMAT'), this.date);
		},
		title(): string
		{
			return this.loc('BOOKING_CRM_FORMS_FIELD_TIME_TITLE', {
				'#DATE#': this.formatDate,
			});
		},
		emptySlotsMessage(): string
		{
			const slotsCreator = new SlotsCreator({
				date: this.date,
				slotRanges: this.resource.slotRanges,
				timezone: this.timezone,
			});

			if (!slotsCreator.hasWorkingTime())
			{
				return this.loc('BOOKING_CRM_FORMS_RESOURCE_RESOURCE_NOT_WORKING_MESSAGE');
			}

			return this.loc('BOOKING_CRM_FORMS_RESOURCE_NO_SLOTS_MESSAGE', {
				'#BR#': '<br />',
			});
		},
		resourceAvatarUrl(): string
		{
			return this.resource?.avatarUrl || '';
		},
		resourceDescription(): string
		{
			return this.resource?.description || '';
		},
		shortResourceDescription(): string
		{
			const SHORT_SIZE = 150 - this.more.length;

			if (this.showedMore || this.resourceDescription < SHORT_SIZE)
			{
				return this.resourceDescription;
			}

			const words = this.resourceDescription.split(' ');
			let description = '';

			for (const word of words)
			{
				if (description.length + word.length > SHORT_SIZE)
				{
					break;
				}

				description += `${word} `;
			}

			return description.trim();
		},
		more(): string
		{
			return this.loc('BOOKING_CRM_FORMS_RESOURCE_DESCRIPTION_MORE');
		},
	},
	watch: {
		loading: {
			handler(loading: boolean): void
			{
				if (loading)
				{
					this.loader?.show?.(this.$refs.slotsContainer);
				}
				else
				{
					this.loader?.hide?.();
				}
			},
			immediate: true,
		},
	},
	beforeMount(): void
	{
		this.loader = new Loader({
			target: this.$refs.slotsContainer,
			size: 60,
		});
	},
	methods: {
		selectSlot(slot: ResourceSlot): void
		{
			const payload: ResourceSlotsUiBlockSelectEventPayload = {
				date: this.date,
				resource: this.resource,
				slot,
			};
			this.$emit('select', payload);
		},
	},
	template: `
		<div class="booking-crm-forms-field booking--crm-forms--resource-slots">
			<slot name="title"/>
			<div class="booking--crm-forms--time-selector-block-header">
				<div class="booking--crm-forms--time-selector-block-resource">
					<div class="booking--crm-forms--resource-avatar">
						<img
							class="booking--crm-forms--resource-avatar-image"
							:src="resourceAvatarUrl"
							alt="Resource avatar"
							draggable="false"
						/>
					</div>
					<div class="booking--crm-forms--resource-info">
						<div class="booking--crm-forms--resource-name">
							{{ resource.name }}
						</div>
						<div class="booking--crm-forms--resource-type-name">
							{{ resource.typeName }}
						</div>
					</div>
				</div>
			</div>
			<div v-if="shortResourceDescription" class="booking--crm-forms--field-description-text">
				{{ shortResourceDescription }}
				<span
					v-if="shortResourceDescription.length < resourceDescription.length"
					class="booking--crm-forms--field-description-text-more"
					@click="showedMore = true"
				>
					{{ more }}
				</span>
			</div>
			<div ref="slotsContainer" class="booking--crm-forms--resource-slots__slot-list-wrapper">
				<div v-show="!loading" class="booking--crm-forms--resource-slots__slot-list">
					<div
						v-for="resourceSlot in resourceSlots"
						:key="resourceSlot"
						class="booking--crm-forms-time-selector-block-time-list-item booking--crm-forms--resource-slots__slot"
						:class="{
							'--selected': slot !== null && resourceSlot.fromTs === slot.fromTs
						}"
						@click="selectSlot(resourceSlot)"
					>
						<span>{{ resourceSlot.label }}</span>
					</div>
					<template v-if="resourceSlots.length === 0">
						<div class="booking--crm-forms--resource-slots__empty-slots">
							<div
								class="booking--crm-forms--resource-slots__empty-slots-message"
								v-html="emptySlotsMessage"
							>
							</div>
						</div>
					</template>
				</div>
				<div class="booking--crm-forms--time-selector-block-header__button">
					<slot name="changeDateBtn" :date="date" :resource="resource"/>
				</div>
			</div>
		</div>
	`,
};
