import { Dom, Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Dialog as DialogShell, type DialogOptions } from 'ui.system.dialog';
import { BLine } from 'ui.system.skeleton.vue';
import { Text2Xs, TextSm, TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { loadEffectivePolicy } from '../../feature/load-effective-policy/load-effective-policy';
import {
	type Addressee,
	type AddresseeType,
	type EffectivePolicy,
	type EffectivePolicyLevel,
	type EffectivePolicySource,
} from '../../model/format-rule/types';
import { AddresseeSelector } from '../addressee-selector/addressee-selector';

const DIALOG_WIDTH = 560;

const USER_INPUT_ID = 'disk-restrictions-effective-user-input';

const LEVEL_PHRASES: Record<EffectivePolicyLevel, string> = {
	user: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_USER',
	team: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_TEAM',
	department: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_DEPARTMENT',
	global: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_GLOBAL',
};

const TYPE_PHRASES: Record<AddresseeType, string> = {
	user: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_USER',
	department: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_DEPARTMENT',
	team: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_TEAM',
};

type WideDialogOptions = DialogOptions & { width: number };

type SourceRow = {
	key: string,
	text: string,
	ruleId: number | null,
};

/**
 * What one employee may not write and where it comes from (AC-081): the result, the level the rules
 * were taken from, whether the global rule counts, and the rules themselves - each one opened in the
 * editor from here.
 */
export const EffectivePolicyDialog = defineComponent({
	name: 'DiskRestrictionsSettingsEffectivePolicyDialog',
	components: {
		AddresseeSelector,
		Alert,
		BLine,
		Text2Xs,
		TextSm,
		TextXs,
		UiButton,
	},
	emits: ['close', 'openRule'],
	// The frame reads through private fields of its own and stays out of the reactive state.
	setup(): {
		AirButtonStyle: typeof AirButtonStyle,
		AlertDesign: typeof AlertDesign,
		ButtonSize: typeof ButtonSize,
		userInputId: string,
		content: HTMLElement,
		shell: DialogShell | null,
		}
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			userInputId: USER_INPUT_ID,
			content: Dom.create('div', {
				props: { className: 'disk-restrictions-settings-effective' },
				attrs: { 'data-testid': 'disk-restrictions-effective-box' },
			}),
			shell: null,
		};
	},
	data(): {
		user: Addressee | null,
		policy: EffectivePolicy | null,
		errorMessage: string | null,
		isLoading: boolean,
		requestCount: number,
		}
	{
		return {
			user: null,
			policy: null,
			errorMessage: null,
			isLoading: false,
			requestCount: 0,
		};
	},
	computed: {
		totalText(): string
		{
			const items = [...(this.policy?.extensions ?? [])];
			if (this.policy?.blockNoExtension)
			{
				items.push(phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NO_EXTENSION_ITEM'));
			}

			return items.length === 0 ? phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NOTHING') : items.join(', ');
		},
		levelText(): string
		{
			return this.policy === null ? '' : phrase(LEVEL_PHRASES[this.policy.level]);
		},
		globalText(): string
		{
			return phrase(this.policy?.usesGlobal
				? 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_GLOBAL_USED'
				: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_GLOBAL_NOT_USED');
		},
		sources(): SourceRow[]
		{
			return (this.policy?.sources ?? []).map((source: EffectivePolicySource): SourceRow => {
				if (source.kind === 'global')
				{
					return { key: 'global', text: phrase('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_SOURCE_GLOBAL'), ruleId: null };
				}

				return {
					key: `rule-${source.ruleId}`,
					text: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_SOURCE_RULE', {
						'#TYPE#': phrase(TYPE_PHRASES[source.addressee.type]),
						'#TITLE#': source.addressee.title,
						'#MODE#': phrase(source.mode === 'replace'
							? 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_REPLACE_SHORT'
							: 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_APPEND_SHORT'),
					}) ?? '',
					ruleId: source.ruleId,
				};
			});
		},
	},
	mounted(): void
	{
		const options: WideDialogOptions = {
			title: phrase('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_TITLE'),
			content: this.content,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			// The picker of the employee is a window of its own outside this one.
			closeByClickOutside: false,
		};

		const shell = new DialogShell(options);
		shell.subscribe('onHide', (): void => {
			this.$emit('close');
		});

		this.shell = shell;
		shell.show();

		(this.$refs.user as { focus?: () => void } | undefined)?.focus?.();
	},
	beforeUnmount(): void
	{
		this.shell?.unsubscribeAll('onHide');
		this.shell?.hide();
		this.shell = null;
	},
	methods: {
		async handleUser(user: Addressee): Promise<void>
		{
			this.user = user;
			this.policy = null;
			this.errorMessage = null;
			this.isLoading = true;
			this.requestCount += 1;
			const request = this.requestCount;

			const [message, policy] = await loadEffectivePolicy(user.id);

			// An employee chosen anew while the answer travelled makes the answer stale.
			if (request !== this.requestCount)
			{
				return;
			}

			this.isLoading = false;
			this.policy = policy;
			this.errorMessage = message;

			if (message !== null)
			{
				LiveAnnouncer.announce(message);
			}
		},
		handleOpenRule(ruleId: number): void
		{
			this.$emit('openRule', ruleId);
		},
	},
	template: `
		<Teleport :to="content">
			<div class="disk-restrictions-settings-rule-editor__body">
				<div class="disk-restrictions-settings-rule-editor__field">
					<TextSm tag="label" class="disk-restrictions-settings-rule-editor__label" :for="userInputId">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_USER_LABEL') }}
					</TextSm>
					<AddresseeSelector
						ref="user"
						:modelValue="user"
						:departmentsAvailable="false"
						:inputId="userInputId"
						@update:modelValue="handleUser"
					/>
					<Text2Xs v-if="user === null" class="disk-restrictions-settings-rule-editor__hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_HINT') }}
					</Text2Xs>
				</div>
				<div v-if="isLoading" class="disk-restrictions-settings-rules__loading">
					<BLine :width="320" :height="14"/>
					<BLine :width="220" :height="14"/>
				</div>
				<Alert
					v-else-if="errorMessage !== null"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-effective-error"
				>
					{{ errorMessage }}
				</Alert>
				<template v-else-if="policy !== null">
					<dl class="disk-restrictions-settings-rule-editor__summary" aria-live="polite">
						<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_TOTAL') }}</TextXs>
						<TextXs tag="dd" data-testid="disk-restrictions-effective-total">{{ totalText }}</TextXs>
						<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL') }}</TextXs>
						<TextXs tag="dd" data-testid="disk-restrictions-effective-level">{{ levelText }}</TextXs>
						<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_GLOBAL') }}</TextXs>
						<TextXs tag="dd" data-testid="disk-restrictions-effective-global">{{ globalText }}</TextXs>
					</dl>
					<div class="disk-restrictions-settings-rule-editor__field">
						<TextSm class="disk-restrictions-settings-rule-editor__label">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_SOURCES') }}
						</TextSm>
						<ul class="disk-restrictions-settings-rules__list" data-testid="disk-restrictions-effective-sources">
							<li v-for="source in sources" :key="source.key" class="disk-restrictions-settings-rules__row">
								<TextXs class="disk-restrictions-settings-rules__identity">{{ source.text }}</TextXs>
								<UiButton
									v-if="source.ruleId !== null"
									:text="loc('DISK_RESTRICTIONS_SETTINGS_RULE_OPEN_EXISTING')"
									:style="AirButtonStyle.OUTLINE"
									:size="ButtonSize.EXTRA_SMALL"
									:dataset="{ testid: 'disk-restrictions-effective-open-rule-btn' }"
									@click="handleOpenRule(source.ruleId)"
								/>
							</li>
						</ul>
					</div>
				</template>
			</div>
		</Teleport>
	`,
});

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}
