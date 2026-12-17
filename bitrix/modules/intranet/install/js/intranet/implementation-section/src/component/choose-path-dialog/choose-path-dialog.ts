import { Event, Loc, Type } from 'main.core';
import { FocusTrapDirective } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize } from 'ui.vue3.components.button';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.icon-set.actions';

import { SavePathChoice } from '../../feature/save-path-choice/save-path-choice';
import { HeadlineMd, TextSm, TextXs } from '../typography';

import './choose-path-dialog.css';

export const ChoosePathDialog = {
	name: 'IntranetImplementationSectionChoosePathDialog',
	props: {
		savePath: {
			type: Function,
			default: SavePathChoice.execute,
		},
	},
	components: {
		BIcon,
		HeadlineMd,
		TextSm,
		TextXs,
		Button,
	},
	directives: {
		focusTrap: FocusTrapDirective,
	},
	emits: ['close', 'openPartnerOrderForm'],
	mounted(this: any): void
	{
		Event.bind(window, 'keydown', this.handleEscape);
	},
	beforeUnmount(this: any): void
	{
		Event.unbind(window, 'keydown', this.handleEscape);
	},
	data(): { savingPath: string | null, errorCode: string | null }
	{
		return {
			savingPath: null,
			errorCode: null,
		};
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	methods: {
		handleClose(event: globalThis.Event): void
		{
			event.stopPropagation();
			this.$emit('close');
		},
		handleEscape(event: KeyboardEvent): void
		{
			if (event.key === 'Escape')
			{
				this.$emit('close');
			}
		},
		getMessage(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		isPathSaving(path: string): boolean
		{
			return this.savingPath === path;
		},
		async selectPath(path: string): Promise<void>
		{
			if (this.savingPath !== null || !['self', 'integrator'].includes(path))
			{
				return;
			}

			this.savingPath = path;
			this.errorCode = null;
			try
			{
				const savePath = Type.isFunction(this.savePath) ? this.savePath : SavePathChoice.execute;
				await savePath(path);
				if (path === 'integrator')
				{
					this.$emit('openPartnerOrderForm');
				}

				this.$emit('close');
			}
			catch
			{
				this.errorCode = 'LOAD_ERROR';
			}
			finally
			{
				if (this.isPathSaving(path))
				{
					this.savingPath = null;
				}
			}
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<div
			class="intranet-implementation-section-path-dialog"
			v-focus-trap="{
				active: true,
				options: {
					initialFocus: 'first-tabbable',
					looped: true,
					restoreFocus: true,
				},
			}"
			role="dialog"
			aria-modal="true"
			:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_TITLE')"
			data-testid="razdel-vnedreniya-path-dialog"
			@click.self="handleClose"
		>
			<div class="intranet-implementation-section-path-dialog__panel --ui-context-content-light">
				<TextSm v-if="errorCode" tag="div" role="alert" aria-live="assertive">
					{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_ACTION_ERROR') }}
				</TextSm>
				<button
					class="intranet-implementation-section-path-dialog__close"
					type="button"
					:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_CLOSE')"
					data-testid="razdel-vnedreniya-path-dialog-close"
					@click="handleClose"
				></button>
				<div class="intranet-implementation-section-path-dialog__hero">
					<div class="intranet-implementation-section-path-dialog__company-card">
						<div class="intranet-implementation-section-path-dialog__company-avatar" aria-hidden="true"></div>
						<div class="intranet-implementation-section-path-dialog__company-copy">
						<HeadlineMd class="intranet-implementation-section-path-dialog__company-title" tag="h1" wrap="break-words">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_TITLE') }}
						</HeadlineMd>
						<TextSm
							class="intranet-implementation-section-path-dialog__subtitle intranet-implementation-section-path-dialog__company-description"
							tag="div"
							wrap="break-words"
						>
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_SUBTITLE') }}
						</TextSm>
						</div>
					</div>
				</div>
				<div class="intranet-implementation-section-path-dialog__choice-area">
					<div class="intranet-implementation-section-path-dialog__options">
						<button
							class="intranet-implementation-section-path-dialog__option"
							type="button"
							:disabled="savingPath !== null"
							data-testid="razdel-vnedreniya-path-self"
							@click="selectPath('self')"
						>
							<span class="intranet-implementation-section-path-dialog__option-head" data-testid="razdel-vnedreniya-dialog-option-1-head">
								<span class="intranet-implementation-section-path-dialog__option-avatar --self" aria-hidden="true">
									<BIcon :name="Outline.PERSON" :size="24" color="var(--ui-color-accent-main-primary)" />
								</span>
								<span class="intranet-implementation-section-path-dialog__option-copy">
									<TextSm tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_TITLE') }}</TextSm>
									<TextXs tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_DESCRIPTION') }}</TextXs>
								</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__divider"></span>
							<span class="intranet-implementation-section-path-dialog__checklist">
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-primary)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_CHECKLIST_1') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-primary)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_CHECKLIST_2') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-primary)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_CHECKLIST_3') }}</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__option-action">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_SELF_ACTION') }}</span>
						</button>
						<button
							class="intranet-implementation-section-path-dialog__option --integrator"
							type="button"
							:disabled="savingPath !== null"
							data-testid="razdel-vnedreniya-path-integrator"
							@click="selectPath('integrator')"
						>
							<span class="intranet-implementation-section-path-dialog__option-head" data-testid="razdel-vnedreniya-dialog-option-0-head">
								<span class="intranet-implementation-section-path-dialog__option-avatar --integrator" aria-hidden="true">
									<BIcon :name="Outline.COMPANY" :size="24" color="var(--ui-color-accent-main-success)" />
								</span>
								<span class="intranet-implementation-section-path-dialog__option-copy">
									<TextSm tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_TITLE') }}</TextSm>
									<TextXs tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_DESCRIPTION') }}</TextXs>
								</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__divider"></span>
							<span class="intranet-implementation-section-path-dialog__checklist">
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-success)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_CHECKLIST_1') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-success)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_CHECKLIST_2') }}</span>
								<span><BIcon :name="Outline.CHECK_L" :size="18" color="var(--ui-color-accent-main-success)" />{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_CHECKLIST_3') }}</span>
							</span>
							<span class="intranet-implementation-section-path-dialog__option-action --integrator">
								{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_INTEGRATOR_ACTION') }}
								<div class="ui-icon-set --arrow-right" aria-hidden="true"></div>
							</span>
						</button>
					</div>
				</div>
				<div class="intranet-implementation-section-path-dialog__consultation">
					<span class="intranet-implementation-section-path-dialog__consultation-icon" aria-hidden="true">
						<BIcon :name="Outline.QUESTION" :size="20" color="var(--ui-color-accent-main-primary)" />
					</span>
					<span class="intranet-implementation-section-path-dialog__consultation-copy">
						<TextSm class="intranet-implementation-section-path-dialog__consultation-title" tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_CONSULTATION_TITLE') }}</TextSm>
						<TextXs tag="span">{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_DIALOG_CONSULTATION_DESCRIPTION') }}</TextXs>
					</span>
					<Button
						:text="getMessage('INTRANET_IMPLEMENTATION_SECTION_PATH_CONSULTATION')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.LINK"
						:disabled="savingPath !== null"
						:dataset="{ testid: 'razdel-vnedreniya-path-consultation' }"
						@click="selectPath('integrator')"
					/>
				</div>
			</div>
		</div>
	`,
} as Record<string, unknown>;
