import { Text, type JsonObject } from 'main.core';
import { AirSwitcherStyle, SwitcherSize, type SwitcherOptions } from 'ui.switcher';
import { TextMd } from 'ui.system.typography.vue';
import { Switcher } from 'ui.vue3.components.switcher';

import 'ui.design-tokens.air';
import 'ui.forms';

import { Toggle, ToggleSize } from 'im.v2.component.elements.toggle';
import { type DropdownItem } from 'im.v2.component.elements.dropdown';
import { PopupType, type UserRole } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';

import { CreateChatSection } from '../section/section';
import { FieldRow } from '../../elements/field-row/field-row';
import { RoleSelector } from '../rights/components/role-selector';
import { getDropdownItemsWithDefault } from '../rights/helpers/get-dropdown-items-with-default.js';

import './threads-section.css';

type UserRoleItem = $Keys<typeof UserRole>;

// @vue/component
export const ThreadsSection = {
	name: 'ThreadsSection',
	components: { CreateChatSection, FieldRow, RoleSelector, Switcher, TextMd, Toggle },
	props: {
		threadsEnabled: {
			type: Boolean,
			required: true,
		},
		manageThreadCreate: {
			type: String,
			required: true,
		},
		manageThreadPost: {
			type: String,
			required: true,
		},
	},
	emits: ['threadsEnabledChange', 'ruleChange'],
	setup(): Object
	{
		return { PopupType, ToggleSize };
	},
	data(): JsonObject
	{
		return {
			captionId: `bx-im-chat-forms-threads-enabled-${Text.getRandom()}`,
		};
	},
	computed:
	{
		isAirDesignEnabled(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isAirDesignEnabled);
		},
		switcherOptions(): SwitcherOptions
		{
			return {
				size: SwitcherSize.medium,
				style: AirSwitcherStyle.SOLID,
				showStateTitle: false,
				useAirDesign: true,
			};
		},
		enableLabel(): string
		{
			return this.loc('IM_CREATE_CHAT_THREADS_SECTION_ENABLE');
		},
		createRuleLabel(): string
		{
			return this.loc('IM_CREATE_CHAT_THREADS_SECTION_MANAGE_CREATE');
		},
		postRuleLabel(): string
		{
			return this.loc('IM_CREATE_CHAT_THREADS_SECTION_MANAGE_POST');
		},
		manageThreadCreateItems(): DropdownItem[]
		{
			return getDropdownItemsWithDefault(this.manageThreadCreate);
		},
		manageThreadPostItems(): DropdownItem[]
		{
			return getDropdownItemsWithDefault(this.manageThreadPost);
		},
	},
	methods:
	{
		onThreadsEnabledToggle()
		{
			this.$emit('threadsEnabledChange', !this.threadsEnabled);
		},
		emitRule(name: string, value: UserRoleItem)
		{
			this.$emit('ruleChange', { name, value });
		},
		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	// Both switcher events lead to the same handler because ui.switcher reports the state it left,
	// not the one it entered; role, state and keyboard toggling live on the wrapper around it, the
	// way the password toggle of the conference section does it. Neither switch of the design system
	// is focusable on its own, so the legacy Toggle carries the same wrapper.
	// The rules follow the switch: while threads are off both thresholds change nothing, and the
	// dependent controls of this package are hidden rather than left inert.
	template: `
		<CreateChatSection name="threads" :title="loc('IM_CREATE_CHAT_THREADS_SECTION')">
			<FieldRow v-if="isAirDesignEnabled" name="threads-enabled" v-slot="{ controlId }">
				<div class="bx-im-chat-forms-threads__toggle">
					<div
						:id="controlId"
						class="bx-im-chat-forms-threads__switcher"
						role="switch"
						tabindex="0"
						data-testid="im-chat-form-threads-switcher"
						:aria-checked="threadsEnabled ? 'true' : 'false'"
						:aria-labelledby="captionId"
						@keydown.space.prevent="onThreadsEnabledToggle"
						@keydown.enter.prevent="onThreadsEnabledToggle"
					>
						<Switcher
							:isChecked="threadsEnabled"
							:options="switcherOptions"
							@check="onThreadsEnabledToggle"
							@uncheck="onThreadsEnabledToggle"
						/>
					</div>
					<TextMd
						tag="span"
						:id="captionId"
						className="bx-im-chat-forms-threads__caption"
						@click="onThreadsEnabledToggle"
					>{{ enableLabel }}</TextMd>
				</div>
			</FieldRow>
			<div v-else class="bx-im-content-create-chat__section_block" data-testid="field-threads-enabled">
				<div
					class="bx-im-chat-forms-threads__legacy-toggle"
					role="switch"
					tabindex="0"
					:aria-checked="threadsEnabled ? 'true' : 'false'"
					:aria-labelledby="captionId"
					@click="onThreadsEnabledToggle"
					@keydown.space.prevent="onThreadsEnabledToggle"
					@keydown.enter.prevent="onThreadsEnabledToggle"
				>
					<Toggle
						:size="ToggleSize.M"
						:isEnabled="threadsEnabled"
						data-testid="im-chat-form-threads-switcher"
					/>
					<div :id="captionId" class="bx-im-chat-forms-threads__legacy-caption">
						{{ enableLabel }}
					</div>
				</div>
			</div>
			<template v-if="threadsEnabled">
				<RoleSelector
					name="manage-thread-create"
					:title="createRuleLabel"
					:hintText="loc('IM_CREATE_CHAT_MANAGE_THREAD_CREATE_HINT')"
					:dropdownId="PopupType.createChatManageThreadCreateMenu"
					:dropdownItems="manageThreadCreateItems"
					@itemChange="emitRule('manageThreadCreate', $event)"
				/>
				<RoleSelector
					name="manage-thread-post"
					:title="postRuleLabel"
					:hintText="loc('IM_CREATE_CHAT_MANAGE_THREAD_POST_HINT')"
					:dropdownId="PopupType.createChatManageThreadPostMenu"
					:dropdownItems="manageThreadPostItems"
					@itemChange="emitRule('manageThreadPost', $event)"
				/>
			</template>
		</CreateChatSection>
	`,
};
