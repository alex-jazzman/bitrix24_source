import { Type } from 'main.core';
import { createNamespacedHelpers } from 'ui.vue3.vuex';
import { BIcon, Main } from 'ui.icon-set.api.vue';

import { EntitySelectorEntity, LimitFeatureId, Model } from 'booking.const';
import { Switcher } from 'booking.component.switcher';
import { Reminder as UiReminder } from 'booking.component.reminder';
import { limit } from 'booking.lib.limit';

import { SettingsItem } from '../settings-item';
import { SettingsSelector } from '../settings-selector';
import './integration-calendar.css';

const { mapGetters: mapResourceGetters, mapActions } = createNamespacedHelpers(Model.ResourceCreationWizard);

const userErrorId = 'resource-creation-wizard__integration-block-users-error';
const roomErrorId = 'resource-creation-wizard__integration-block-resource-error';

function prefersReducedMotion(): boolean
{
	if (!Type.isFunction(window.matchMedia))
	{
		return false;
	}

	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// @vue/component
export const IntegrationCalendar = {
	name: 'IntegrationCalendar',
	components: {
		BIcon,
		Switcher,
		SettingsItem,
		SettingsSelector,
		UiReminder,
	},
	setup(): Object & IntegrationCalendarData
	{
		const entityRoomId = EntitySelectorEntity.Room;
		const entityUserId = EntitySelectorEntity.User;

		return {
			entityRoomId,
			entityUserId,
			userErrorId,
			roomErrorId,
			Main,
		};
	},
	data(): Object
	{
		return {
			isVisible: null,
		};
	},
	computed: {
		...mapResourceGetters({
			entityCalendar: 'entityCalendar',
			isIntegrationCalendarEnabled: 'isIntegrationCalendarEnabled',
			invalidIntegrationCalendarUser: 'invalidIntegrationCalendarUser',
			invalidIntegrationCalendarRoom: 'invalidIntegrationCalendarRoom',
		}),
		featureEnabled(): boolean
		{
			return this.$store.state[Model.Interface].enabledFeature.bookingCalendar;
		},
		isEnabled: {
			get(): boolean
			{
				return this.featureEnabled && this.$store.getters[`${Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`];
			},
			set(isIntegrationCalendarEnabled: boolean): boolean
			{
				this.$store.dispatch(
					`${Model.ResourceCreationWizard}/setIsIntegrationCalendarEnabled`,
					isIntegrationCalendarEnabled,
				);
			},
		},
		reminders: {
			get(): Array
			{
				return (this.entityCalendar?.data?.reminders || []).map((r) => r.count);
			},
			set(reminders: number[]): void
			{
				this.updateResourceEntityCalendar({
					reminders: reminders.map((r: number) => {
						return {
							type: 'min',
							count: r,
						};
					}),
				});
			},
		},
		isDisabled(): boolean
		{
			if (!this.isEnabled)
			{
				return true;
			}

			return !this.isEnabled || !this.entityCalendar || (this.entityCalendar?.data.userIds.length === 0);
		},
		userErrorMessage(): string | null
		{
			if (!this.isEnabled || !this.invalidIntegrationCalendarUser)
			{
				return null;
			}

			return this.loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_USER_ERROR_MESSAGE');
		},
		roomErrorMessage(): string | null
		{
			if (!this.isEnabled || !this.invalidIntegrationCalendarRoom)
			{
				return null;
			}

			return this.loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_ROOM_ERROR_ACCESS');
		},
	},
	watch: {
		invalidIntegrationCalendarUser(invalid: boolean): void
		{
			if (invalid)
			{
				this.revealFieldError('user');
			}
		},
		invalidIntegrationCalendarRoom(invalid: boolean): void
		{
			if (invalid)
			{
				this.revealFieldError('room');
			}
		},
	},
	beforeMount(): void
	{
		this.isVisible = this.featureEnabled && this.$store.getters[`${Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`];
	},
	mounted(): void
	{
		// the card is remounted on the way back from the notification step, so the watcher never fires here
		if (this.invalidIntegrationCalendarRoom)
		{
			this.revealFieldError('room');
		}
	},
	methods: {
		...mapActions([
			'updateResource',
			'updateResourceEntityCalendar',
			'createResourceEntityCalendar',
			'setInvalidIntegrationCalendarUser',
			'setInvalidIntegrationCalendarRoom',
		]),
		async toggleEnabled(): void
		{
			if (!this.entityCalendar)
			{
				await this.createResourceEntityCalendar();
			}

			this.isEnabled = !this.isEnabled;

			if (this.isEnabled && !this.isVisible)
			{
				this.isVisible = true;
			}

			if (!this.isEnabled)
			{
				await this.setInvalidIntegrationCalendarUser(false);
				await this.setInvalidIntegrationCalendarRoom(false);
			}
		},
		async updateUsers(userIds: number[]): Pormise<void>
		{
			await this.updateResourceEntityCalendar({
				userIds: userIds.map((id) => parseInt(id, 10)),
			});

			if (userIds.length > 0)
			{
				await this.setInvalidIntegrationCalendarUser(false);
			}
		},
		async updateLocationId(locationIds: number[]): Promise<void>
		{
			await this.updateResourceEntityCalendar({
				locationId: locationIds.length > 0 ? (parseInt(locationIds[0], 10) ?? null) : null,
			});

			await this.setInvalidIntegrationCalendarRoom(false);
		},
		revealFieldError(fieldRef: string): void
		{
			// the error message is rendered in the same tick, so focus it only once the field is complete
			void this.$nextTick(() => {
				const field = this.$refs[fieldRef]?.$el;
				if (!Type.isElementNode(field))
				{
					return;
				}

				field.focus({ preventScroll: true });
				field.scrollIntoView({
					behavior: prefersReducedMotion() ? 'auto' : 'smooth',
					block: 'center',
				});
			});
		},
		switcherClick(): void
		{
			if (!this.featureEnabled)
			{
				void limit.show(LimitFeatureId.CalendarIntegration);
			}
		},
	},
	template: `
		<div
			class="resource-creation-wizard__integration-block booking--rcw--integration-calendar"
			:class="{'--disabled': !featureEnabled}"
			data-id="brcw-resource-settings-integration-calendar"
		>
			<div class="resource-creation-wizard__integration-block-header">
				<BIcon
					:name="featureEnabled ? Main.CALENDAR_1 : Main.LOCK"
					:size="22"
					:color="featureEnabled ? 'var(--ui-color-primary)' : 'var(--ui-color-gray-40)'"
				/>
				<div class="resource-creation-wizard__integration-block-title">
					{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_TITLE') }}
				</div>
				<Switcher
					class="resource-creation-wizard__integration-block-switcher"
					data-id="resource-creation-wizard__integration-block-switcher-calendar"
					:disabled="!featureEnabled"
					:hiddenText="true"
					:model-value="isEnabled"
					@toggle="toggleEnabled"
					@click="switcherClick"
				/>
			</div>
			<div class="resource-creation-wizard__integration-block-description">
				{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_TEXT') }}
			</div>
			<div
				v-if="isVisible"
				class="resource-creation-wizard__integration-block-settings"
			>
				<SettingsItem
					ref="user"
					tabindex="-1"
					data-testid="booking-resource-wizard-calendar-user"
					:title="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_USER_TITLE')"
					:description="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_USER_TEXT')"
					:errorMessage="userErrorMessage"
					:errorId="userErrorId"
					errorTestId="booking-resource-wizard-calendar-user-error"
				>
					<SettingsSelector
						:class="{ '--warning': entityCalendar?.data?.userIds.length === 0 && entityCalendar?.data?.locationId}"
						id="resource-creation-wizard__integration-block-users"
						data-element="resource-creation-wizard__integration-block-users"
						:entitiesId="entityUserId"
						:values="entityCalendar?.data.userIds ?? []"
						:disabled="!isEnabled"
						:describedBy="userErrorMessage ? userErrorId : null"
						:invalid="Boolean(userErrorMessage)"
						@change="updateUsers"
					/>
				</SettingsItem>
				<SettingsItem
					ref="room"
					tabindex="-1"
					data-testid="booking-resource-wizard-calendar-room"
					:title="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_ROOM_TITLE')"
					:description="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_ROOM_TEXT')"
					:errorMessage="roomErrorMessage"
					:errorId="roomErrorId"
					errorTestId="booking-resource-wizard-calendar-room-error"
				>
					<SettingsSelector
						id="resource-creation-wizard__integration-block-resource"
						data-element="resource-creation-wizard__integration-block-resource"
						:entitiesId="entityRoomId"
						:multiple="false"
						:values="entityCalendar?.data.locationId ? [String(entityCalendar.data.locationId)] : []"
						:disabled="isDisabled"
						:emptyTitle="loc('BRCW_SETTINGS_CARD_INTEGRATION_SELECTOR_ROOM_TITLE')"
						:emptySubtitle="loc('BRCW_SETTINGS_CARD_INTEGRATION_SELECTOR_ROOM_SUBTITLE')"
						:describedBy="roomErrorMessage ? roomErrorId : null"
						:invalid="Boolean(roomErrorMessage)"
						@change="updateLocationId"
					/>
				</SettingsItem>
				<SettingsItem
					:title="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_REMINDER_TITLE')"
					:description="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_REMINDER_TEXT')"
				>
					<UiReminder
						v-model="reminders"
						:disabled="isDisabled"
					/>
				</SettingsItem>
			</div>
		</div>
	`,
};

type IntegrationCalendarData = {
	entityRoomId: string;
	entityUserId: string;
}
