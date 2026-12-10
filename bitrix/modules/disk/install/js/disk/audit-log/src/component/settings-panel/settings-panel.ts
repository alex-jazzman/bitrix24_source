import { Dom, Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { PopupManager } from 'main.popup';
import { Button as SystemButton } from 'ui.buttons';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Dialog, DialogBackground } from 'ui.system.dialog';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { Text } from 'ui.system.typography';
import { HeadlineMd, HeadlineXs, TextMd, TextSm } from 'ui.system.typography.vue';
import { BitrixVue, defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LoadAuditSettings, type AuditSettingsLoadState } from '../../feature/load-settings/load-settings';
import { UpdateAuditSettings, type AuditSettingsUpdateState } from '../../feature/update-settings/update-settings';
import {
	AUDIT_RETENTION_PERIODS,
	type AuditRetentionPeriod,
	type AuditSettingsDto,
} from '../../infrastructure/service/mappers';

import './settings-panel.css';

type VueApplication = ReturnType<typeof BitrixVue.createApp>;
type PanelState = 'loading' | AuditSettingsLoadState;
type RetentionDialogViewModel = {
	state: PanelState,
	settings: AuditSettingsDto | null,
	selectedRetentionPeriod: AuditRetentionPeriod | null,
	saving: boolean,
	errorState: AuditSettingsUpdateState | null,
	announceDecrease: boolean,
};
type RetentionDialogCallbacks = {
	onSaved: (settings: AuditSettingsDto) => void,
	onClose: () => void,
};
type RetentionChangeDirection = 'current' | 'increase' | 'decrease' | 'invalid';

const RETENTION_PERIOD_MONTHS: Readonly<Record<AuditRetentionPeriod, number>> = Object.freeze({
	P1M: 1,
	P3M: 3,
	P6M: 6,
	P1Y: 12,
	P2Y: 24,
	P3Y: 36,
});

function isTerminalUpdateState(state: AuditSettingsUpdateState | null): boolean
{
	return state === 'access_denied' || state === 'license_unavailable';
}

function getRetentionChangeDirection(
	settings: AuditSettingsDto | null,
	selectedRetentionPeriod: AuditRetentionPeriod | null,
): RetentionChangeDirection
{
	if (settings === null || selectedRetentionPeriod === null)
	{
		return 'invalid';
	}

	if (selectedRetentionPeriod === settings.retentionPeriod)
	{
		return 'current';
	}

	return AUDIT_RETENTION_PERIODS.indexOf(selectedRetentionPeriod)
		> AUDIT_RETENTION_PERIODS.indexOf(settings.retentionPeriod)
		? 'increase'
		: 'decrease'
	;
}

// ui.buttons describes its options loosely (onclick must return an object), hence the cast.
function makeDialogButton(textKey: string, style: string, onclick: () => void): SystemButton
{
	return new SystemButton({
		text: Loc.getMessage(textKey) ?? '',
		size: ButtonSize.LARGE,
		style,
		useAirDesign: true,
		onclick,
	} as unknown as ConstructorParameters<typeof SystemButton>[0]);
}

export const RetentionSettingsDialogComponent = defineComponent({
	name: 'DiskAuditRetentionSettingsDialog',
	components: {
		Alert,
		BIcon,
		BLine,
		Chip,
		HeadlineMd,
		HeadlineXs,
		TextMd,
		TextSm,
		UiButton,
		UiIllustration,
	},
	props: {
		model: {
			type: Object as PropType<RetentionDialogViewModel>,
			required: true,
		},
	},
	emits: ['cancel', 'retry', 'save', 'select'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			ChipSize,
			IllustrationName,
			Outline,
			periods: AUDIT_RETENTION_PERIODS,
		};
	},
	computed: {
		settings(): AuditSettingsDto | null
		{
			return this.model.settings;
		},
		controlsDisabled(): boolean
		{
			return this.model.state !== 'ready'
				|| this.model.saving
				|| isTerminalUpdateState(this.model.errorState)
				|| this.settings?.licenseAvailable !== true
				|| this.settings?.canEditSettings !== true
			;
		},
		isUnchanged(): boolean
		{
			return this.model.selectedRetentionPeriod === this.settings?.retentionPeriod;
		},
		retentionChangeDirection(): RetentionChangeDirection
		{
			return getRetentionChangeDirection(this.settings, this.model.selectedRetentionPeriod);
		},
		saveDisabled(): boolean
		{
			return this.controlsDisabled
				|| this.isUnchanged
				|| this.model.selectedRetentionPeriod === null
			;
		},
		showDecreaseWarning(): boolean
		{
			return this.retentionChangeDirection === 'decrease';
		},
		saveButtonTextKey(): string
		{
			return this.showDecreaseWarning
				? 'DISK_AUDIT_LOG_RETENTION_DIALOG_PROCEED'
				: 'DISK_AUDIT_LOG_RETENTION_DIALOG_SAVE'
			;
		},
		summaryCaptionKey(): string
		{
			return this.isUnchanged
				? 'DISK_AUDIT_LOG_RETENTION_DIALOG_CURRENT'
				: 'DISK_AUDIT_LOG_RETENTION_DIALOG_CHANGE'
			;
		},
		decreaseTitle(): string
		{
			const period = this.model.selectedRetentionPeriod;
			if (period === null)
			{
				return '';
			}

			const cutoff = new Date();
			cutoff.setMonth(cutoff.getMonth() - RETENTION_PERIOD_MONTHS[period]);
			const date = DateTimeFormat.format(
				DateTimeFormat.getFormat('LONG_DATE_FORMAT'),
				Math.floor(cutoff.getTime() / 1000),
			);

			return Loc.getMessage('DISK_AUDIT_LOG_RETENTION_DIALOG_DECREASE_DATE_TITLE', { '#DATE#': date }) ?? '';
		},
		saveButtonStyle(): string
		{
			return this.showDecreaseWarning ? AirButtonStyle.FILLED_ALERT : AirButtonStyle.FILLED;
		},
		statusMessageKey(): string | null
		{
			if (this.model.errorState !== null)
			{
				return `DISK_AUDIT_LOG_SETTINGS_ERROR_${this.model.errorState.toUpperCase()}`;
			}

			if (this.settings?.licenseAvailable === false)
			{
				return 'DISK_AUDIT_LOG_SETTINGS_ERROR_LICENSE_UNAVAILABLE';
			}

			if (this.settings?.canEditSettings === false)
			{
				return 'DISK_AUDIT_LOG_SETTINGS_ERROR_ACCESS_DENIED';
			}

			return null;
		},
	},
	methods: {
		periodLabel(period: string): string
		{
			return Loc.getMessage(`DISK_AUDIT_LOG_RETENTION_${period}`) ?? period;
		},
		periodShortLabel(period: string): string
		{
			return Loc.getMessage(`DISK_AUDIT_LOG_RETENTION_SHORT_${period}`) ?? period;
		},
		periodDesign(period: string): string
		{
			if (period === this.model.selectedRetentionPeriod)
			{
				return ChipDesign.Filled;
			}

			return this.controlsDisabled ? ChipDesign.Disabled : ChipDesign.OutlineAccent;
		},
		isTabStop(period: string): boolean
		{
			return period === (this.model.selectedRetentionPeriod ?? AUDIT_RETENTION_PERIODS[0]);
		},
		handleSelect(period: string): void
		{
			if (!this.controlsDisabled)
			{
				this.$emit('select', period);
			}
		},
		// Radio group keyboard contract: one tab stop, arrows and Home/End move between the options.
		handleKeydown(event: KeyboardEvent, period: string): void
		{
			if (event.key === ' ')
			{
				event.preventDefault();
				this.handleSelect(period);

				return;
			}

			const periods: readonly string[] = AUDIT_RETENTION_PERIODS;
			const index = periods.indexOf(period);
			const lastIndex = periods.length - 1;
			const targetIndex = {
				ArrowRight: index === lastIndex ? 0 : index + 1,
				ArrowDown: index === lastIndex ? 0 : index + 1,
				ArrowLeft: index === 0 ? lastIndex : index - 1,
				ArrowUp: index === 0 ? lastIndex : index - 1,
				Home: 0,
				End: lastIndex,
			}[event.key];
			if (targetIndex === undefined)
			{
				return;
			}

			event.preventDefault();
			const target = periods[targetIndex];
			this.$el.querySelector(`[data-testid="${this.periodTestId(target)}"]`)?.focus();
			this.handleSelect(target);
		},
		periodTestId(period: string): string
		{
			return `disk-audit-log-retention-dialog-period-${period.toLowerCase()}`;
		},
	},
	template: `
		<div
			class="disk-audit-log-retention-dialog"
			data-testid="disk-audit-log-retention-dialog"
			:data-state="model.state"
			:aria-busy="model.state === 'loading' || model.saving"
		>
			<div
				v-if="model.state === 'loading'"
				class="disk-audit-log-retention-dialog__skeleton"
				data-testid="disk-audit-log-retention-dialog-skeleton"
				role="status"
			>
				<span class="disk-audit-log-retention-dialog__visually-hidden">
					{{ loc('DISK_AUDIT_LOG_SETTINGS_LOADING') }}
				</span>
				<div class="disk-audit-log-retention-dialog__summary" aria-hidden="true">
					<div class="disk-audit-log-retention-dialog__summary-head">
						<div class="disk-audit-log-retention-dialog__summary-text">
							<BLine :width="96" :height="12"/>
							<BLine :width="140" :height="24"/>
						</div>
						<BLine :width="72" :height="72" :radius="16"/>
					</div>
					<div class="disk-audit-log-retention-dialog__period-list">
						<BLine v-for="period in periods" :key="period" :height="34" :radius="10"/>
					</div>
				</div>
				<div class="disk-audit-log-retention-dialog__note" aria-hidden="true">
					<BLine :width="20" :height="20" :radius="10"/>
					<BLine :width="320" :height="12"/>
				</div>
			</div>
			<Alert
				v-else-if="model.state === 'access_denied'"
				:design="AlertDesign.tintedAlert"
				aria-atomic="true"
				role="alert"
			>
				<HeadlineXs>{{ loc('DISK_AUDIT_LOG_SETTINGS_ACCESS_DENIED_TITLE') }}</HeadlineXs>
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_ACCESS_DENIED_DESCRIPTION') }}</TextSm>
			</Alert>
			<Alert
				v-else-if="model.state === 'license_unavailable'"
				:design="AlertDesign.tintedWarning"
				aria-atomic="true"
				role="status"
			>
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_ERROR_LICENSE_UNAVAILABLE') }}</TextSm>
			</Alert>
			<Alert
				v-else-if="model.state !== 'ready'"
				:design="AlertDesign.tintedAlert"
				aria-atomic="true"
				role="alert"
			>
				<HeadlineXs>{{ loc('DISK_AUDIT_LOG_SETTINGS_LOAD_ERROR_TITLE') }}</HeadlineXs>
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_LOAD_ERROR_DESCRIPTION') }}</TextSm>
				<UiButton
					v-if="model.state === 'temporary_error'"
					:text="loc('DISK_AUDIT_LOG_SETTINGS_RETRY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="$emit('retry')"
				/>
			</Alert>
			<Alert v-else-if="settings?.licenseAvailable === false"
				:design="AlertDesign.tintedWarning" role="status">
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_ERROR_LICENSE_UNAVAILABLE') }}</TextSm>
			</Alert>
			<template v-else-if="settings">
				<Alert
					v-if="statusMessageKey"
					:design="AlertDesign.tintedWarning"
					aria-atomic="true"
					aria-live="polite"
					role="status"
				>
					<TextSm>{{ loc(statusMessageKey) }}</TextSm>
				</Alert>
				<div class="disk-audit-log-retention-dialog__summary">
					<div class="disk-audit-log-retention-dialog__summary-head">
						<div class="disk-audit-log-retention-dialog__summary-text">
							<TextSm class="disk-audit-log-retention-dialog__summary-caption">
								{{ loc(summaryCaptionKey) }}
							</TextSm>
							<div class="disk-audit-log-retention-dialog__summary-value">
								<HeadlineMd class="disk-audit-log-retention-dialog__current-label">
									{{ periodLabel(settings.retentionPeriod) }}
								</HeadlineMd>
								<template v-if="!isUnchanged && model.selectedRetentionPeriod">
									<BIcon
										class="disk-audit-log-retention-dialog__summary-arrow"
										:name="Outline.ARROW_RIGHT_L"
										:size="24"
										aria-hidden="true"
									/>
									<HeadlineMd>{{ periodLabel(model.selectedRetentionPeriod) }}</HeadlineMd>
								</template>
							</div>
						</div>
						<div class="disk-audit-log-retention-dialog__summary-picture" aria-hidden="true"></div>
					</div>
					<div
						class="disk-audit-log-retention-dialog__period-list"
						:aria-label="loc('DISK_AUDIT_LOG_SETTINGS_RETENTION_ARIA_GROUP')"
						role="radiogroup"
					>
						<Chip
							v-for="period in periods"
							:key="period"
							class="disk-audit-log-retention-dialog__period"
							:text="periodShortLabel(period)"
							:design="periodDesign(period)"
							:size="ChipSize.Lg"
							:compact="false"
							role="radio"
							:aria-checked="period === model.selectedRetentionPeriod ? 'true' : 'false'"
							:aria-disabled="controlsDisabled ? 'true' : 'false'"
							:aria-label="loc('DISK_AUDIT_LOG_RETENTION_ARIA_' + period)"
							:tabindex="isTabStop(period) ? 0 : -1"
							:data-testid="periodTestId(period)"
							@click="handleSelect(period)"
							@keydown="handleKeydown($event, period)"
						/>
					</div>
				</div>
				<div
					v-if="showDecreaseWarning"
					class="disk-audit-log-retention-dialog__decrease-warning"
					data-testid="disk-audit-log-retention-dialog-decrease-warning"
					aria-atomic="true"
					:role="model.announceDecrease ? 'alert' : null"
				>
					<UiIllustration
						class="disk-audit-log-retention-dialog__notice-picture"
						:name="IllustrationName.WARNING_GENERIC"
						:size="56"
					/>
					<div class="disk-audit-log-retention-dialog__notice-text">
						<HeadlineXs>{{ decreaseTitle }}</HeadlineXs>
						<TextSm class="disk-audit-log-retention-dialog__notice-description">
							{{ loc('DISK_AUDIT_LOG_RETENTION_DIALOG_DECREASE_DESCRIPTION') }}
						</TextSm>
					</div>
				</div>
				<div class="disk-audit-log-retention-dialog__note">
					<BIcon
						class="disk-audit-log-retention-dialog__note-icon"
						:name="Outline.INFO_CIRCLE"
						:size="20"
						aria-hidden="true"
					/>
					<TextMd class="disk-audit-log-retention-dialog__note-text">
						{{ loc('DISK_AUDIT_LOG_RETENTION_DIALOG_AUTO_DELETE') }}
					</TextMd>
				</div>
			</template>
			<div class="disk-audit-log-retention-dialog__actions">
				<UiButton
					:dataset="{ testid: 'disk-audit-log-retention-dialog-cancel' }"
					:text="loc('DISK_AUDIT_LOG_RETENTION_DIALOG_CANCEL')"
					:disabled="model.saving"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.OUTLINE"
					@click="$emit('cancel')"
				/>
				<UiButton
					:dataset="{ testid: 'disk-audit-log-retention-dialog-save' }"
					:text="loc(saveButtonTextKey)"
					:disabled="saveDisabled"
					:loading="model.saving"
					:size="ButtonSize.LARGE"
					:style="saveButtonStyle"
					@click="$emit('save')"
				/>
			</div>
		</div>
	`,
});

export class RetentionSettingsDialogView
{
	#container: HTMLElement = document.createElement('div');
	#dialog: Dialog | null = null;
	#loadSettings: LoadAuditSettings;
	#updateSettings: UpdateAuditSettings;
	#callbacks: RetentionDialogCallbacks;
	#application: VueApplication | null = null;
	#model: RetentionDialogViewModel = {
		state: 'loading',
		settings: null,
		selectedRetentionPeriod: null,
		saving: false,
		errorState: null,
		announceDecrease: false,
	};

	#requestId: number = 0;
	#disposed: boolean = false;
	#confirmationDialog: Dialog | null = null;
	#confirmationResolve: ((answer: boolean) => void) | null = null;
	#heightAnimation: Animation | null = null;

	constructor(
		loadSettings: LoadAuditSettings,
		updateSettings: UpdateAuditSettings,
		callbacks: RetentionDialogCallbacks,
	)
	{
		this.#loadSettings = loadSettings;
		this.#updateSettings = updateSettings;
		this.#callbacks = callbacks;
		this.#dialog = new Dialog({
			title: Loc.getMessage('DISK_AUDIT_LOG_RETENTION_DIALOG_TITLE') ?? '',
			content: this.#container,
			hasOverlay: true,
			background: DialogBackground.default,
			events: {
				onShow: (): void => {},
				onAfterShow: (): void => this.#nameDialog(),
				onHide: (): void => {},
				onAfterHide: (): void => this.#dispose(false),
			},
		});
		this.#render();
		this.#dialog.show();
		void this.#load();
	}

	getContainer(): HTMLElement
	{
		return this.#container;
	}

	close(): void
	{
		this.#dialog?.hide();
	}

	dispose(): void
	{
		this.#dispose(true);
	}

	#dispose(hideDialog: boolean): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#requestId++;
		this.#heightAnimation?.cancel();
		this.#heightAnimation = null;
		this.#confirmationResolve?.(false);
		this.#confirmationResolve = null;
		this.#confirmationDialog?.hide();
		this.#confirmationDialog = null;
		this.#application?.unmount();
		this.#application = null;
		Dom.clean(this.#container);
		const dialog = this.#dialog;
		this.#dialog = null;
		if (hideDialog)
		{
			dialog?.hide();
		}
		this.#callbacks.onClose();
	}

	async #load(): Promise<void>
	{
		const requestId = ++this.#requestId;
		this.#model = {
			state: 'loading',
			settings: null,
			selectedRetentionPeriod: null,
			saving: false,
			errorState: null,
			announceDecrease: false,
		};
		this.#render();
		const result = await this.#loadSettings.execute();
		if (this.#disposed || requestId !== this.#requestId)
		{
			return;
		}

		this.#model = {
			state: result.state,
			settings: result.settings,
			selectedRetentionPeriod: result.settings?.retentionPeriod ?? null,
			saving: false,
			errorState: null,
			announceDecrease: false,
		};
		this.#render();
		this.#moveFocusInside();
	}

	async #save(): Promise<void>
	{
		const settings = this.#model.settings;
		const retentionPeriod = this.#model.selectedRetentionPeriod;
		if (
			this.#disposed
			|| this.#model.state !== 'ready'
			|| this.#model.saving
			|| isTerminalUpdateState(this.#model.errorState)
			|| settings?.licenseAvailable !== true
			|| settings.canEditSettings !== true
			|| !Type.isStringFilled(retentionPeriod)
			|| retentionPeriod === settings.retentionPeriod
			|| !AUDIT_RETENTION_PERIODS.includes(retentionPeriod as AuditRetentionPeriod)
		)
		{
			return;
		}

		const requestId = ++this.#requestId;
		this.#model = { ...this.#model, saving: true, errorState: null, announceDecrease: false };
		this.#render();
		const confirmsRetentionDecrease = getRetentionChangeDirection(settings, retentionPeriod) === 'decrease';
		if (confirmsRetentionDecrease && !await this.#confirmDecrease())
		{
			if (!this.#disposed && requestId === this.#requestId)
			{
				this.#model = { ...this.#model, saving: false, announceDecrease: false };
				this.#render();
				this.#moveFocusInside();
			}

			return;
		}

		if (this.#disposed || requestId !== this.#requestId)
		{
			return;
		}

		const result = await this.#updateSettings.execute({
			retentionPeriod,
			...(confirmsRetentionDecrease ? { confirmRetentionDecrease: true as const } : {}),
		});
		if (this.#disposed || requestId !== this.#requestId)
		{
			return;
		}

		if (result.state === 'saved' && result.settings !== null)
		{
			const callbacks = this.#callbacks;
			this.close();
			callbacks.onSaved(result.settings);

			return;
		}

		this.#model = {
			...this.#model,
			saving: false,
			errorState: result.state,
			announceDecrease: false,
		};
		this.#render();
		this.#moveFocusInside();
	}

	#confirmDecrease(): Promise<boolean>
	{
		return new Promise((resolve) => {
			let dialog: Dialog | null = null;
			const finish = (answer: boolean): void => {
				if (this.#confirmationResolve === resolve)
				{
					this.#confirmationResolve = null;
					this.#confirmationDialog = null;
					resolve(answer);
				}
			};

			const answer = (confirmed: boolean): void => {
				finish(confirmed);
				dialog?.hide();
			};
			const content = Text.render(Loc.getMessage('DISK_AUDIT_LOG_RETENTION_CONFIRM_DESCRIPTION') ?? '', {
				size: 'md',
				tag: 'p',
				className: 'disk-audit-log-retention-confirmation__text',
			});
			const cancelButton = makeDialogButton(
				'DISK_AUDIT_LOG_RETENTION_DIALOG_CANCEL',
				AirButtonStyle.OUTLINE,
				(): void => answer(false),
			);
			this.#confirmationResolve = resolve;
			dialog = new Dialog({
				title: Loc.getMessage('DISK_AUDIT_LOG_RETENTION_CONFIRM_TITLE') ?? '',
				content,
				hasOverlay: true,
				background: DialogBackground.default,
				leftButtons: [
					makeDialogButton(
						'DISK_AUDIT_LOG_RETENTION_DIALOG_CONTINUE',
						AirButtonStyle.FILLED_ALERT,
						(): void => answer(true),
					),
					cancelButton,
				],
				events: {
					onShow: (): void => {},
					onAfterShow: (): void => {
						const popupContainer = content.closest<HTMLElement>('.popup-window');
						if (popupContainer)
						{
							Dom.attr(popupContainer, {
								'data-testid': 'disk-audit-log-retention-confirmation',
								'aria-label': Loc.getMessage('DISK_AUDIT_LOG_RETENTION_CONFIRM_TITLE'),
							});
							// A destructive action: start on the safe choice.
							cancelButton.getContainer()?.focus();
						}
					},
					onHide: (): void => finish(false),
					onAfterHide: (): void => {},
				},
			});
			this.#confirmationDialog = dialog;
			dialog.show();
		});
	}

	#render(): void
	{
		if (this.#disposed)
		{
			return;
		}

		const focusedTestId = this.#container.contains(document.activeElement)
			? (document.activeElement as HTMLElement).dataset.testid
			: null
		;
		const previousHeight = this.#container.isConnected ? this.#container.offsetHeight : 0;
		this.#application?.unmount();
		this.#application = BitrixVue.createApp(RetentionSettingsDialogComponent, {
			model: this.#model,
			onCancel: (): void => this.close(),
			onRetry: (): void => {
				void this.#load();
			},
			onSave: (): void => {
				void this.#save();
			},
			onSelect: (retentionPeriod: AuditRetentionPeriod): void => {
				if (
					!this.#model.saving
					&& AUDIT_RETENTION_PERIODS.includes(retentionPeriod as AuditRetentionPeriod)
				)
				{
					const wasDecrease = getRetentionChangeDirection(
						this.#model.settings,
						this.#model.selectedRetentionPeriod,
					) === 'decrease';
					const isDecrease = getRetentionChangeDirection(this.#model.settings, retentionPeriod) === 'decrease';
					this.#model = {
						...this.#model,
						selectedRetentionPeriod: retentionPeriod,
						announceDecrease: isDecrease && !wasDecrease,
					};
					this.#render();
				}
			},
		});
		this.#application.mixin(locMixin);
		this.#application.mount(this.#container);
		if (focusedTestId)
		{
			const target = this.#container.querySelector<HTMLElement>(`[data-testid="${focusedTestId}"]`);
			if (target && !target.matches(':disabled'))
			{
				target.focus();
			}
			else
			{
				this.#moveFocusInside();
			}
		}

		this.#animateHeight(previousHeight);
		this.#centerDialog();
	}

	// The whole view is remounted on every change, so a notice appearing or disappearing would make
	// the dialog jump. Grow or shrink it smoothly from the previous height instead.
	#animateHeight(fromHeight: number): void
	{
		this.#heightAnimation?.cancel();
		const toHeight = this.#container.offsetHeight;
		if (
			fromHeight === 0
			|| Math.abs(toHeight - fromHeight) < 1
			|| window.matchMedia('(prefers-reduced-motion: reduce)').matches
		)
		{
			return;
		}

		Dom.style(this.#container, 'overflow', 'hidden');
		const animation = this.#container.animate(
			[{ height: `${fromHeight}px` }, { height: `${toHeight}px` }],
			{ duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
		);
		this.#heightAnimation = animation;
		const followDialog = (): void => {
			if (this.#heightAnimation === animation && animation.playState === 'running')
			{
				this.#centerDialog();
				requestAnimationFrame(followDialog);
			}
		};
		requestAnimationFrame(followDialog);
		const finish = (): void => {
			if (this.#heightAnimation === animation)
			{
				this.#heightAnimation = null;
				Dom.style(this.#container, 'overflow', null);
				this.#centerDialog();
			}
		};
		animation.onfinish = finish;
		animation.oncancel = finish;
	}

	// Keeps keyboard focus in the dialog when the focused control disappears or gets disabled on re-render.
	#moveFocusInside(): void
	{
		if (this.#disposed)
		{
			return;
		}

		const target = this.#container.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')
			?? this.#container.querySelector<HTMLElement>('button:not(:disabled)')
		;
		target?.focus();
	}

	// ui.system.dialog renders its title without linking it to the popup, so name the dialog explicitly.
	#nameDialog(): void
	{
		const popupContainer = this.#container.closest<HTMLElement>('.popup-window');
		if (popupContainer)
		{
			Dom.attr(popupContainer, { 'aria-label': Loc.getMessage('DISK_AUDIT_LOG_RETENTION_DIALOG_TITLE') });
		}
	}

	// The dialog is centered only when shown; its height changes later (loading, notices), so re-center it.
	#centerDialog(): void
	{
		const popupId = this.#container.closest<HTMLElement>('.popup-window')?.id;
		if (Type.isStringFilled(popupId))
		{
			PopupManager.getPopupById(popupId)?.adjustPosition();
		}
	}
}
