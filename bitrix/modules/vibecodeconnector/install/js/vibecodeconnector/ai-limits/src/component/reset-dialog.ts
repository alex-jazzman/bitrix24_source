import { Dom, Event, Loc } from 'main.core';
import { Dialog } from 'ui.system.dialog';
import { Button, AirButtonStyle, ButtonSize } from 'ui.buttons';
import { Text } from 'ui.system.typography';

import { type ResetOffer, type Scope } from '../const/types';
import { formatResetDate } from '../lib/window-time';
import './reset-dialog.css';

export class ResetDialog
{
	#dialog: Dialog | null = null;
	#pending: Promise<boolean> | null = null;
	#resolve: ((value: boolean) => void) | null = null;
	#onChoice: ((confirmed: boolean) => void) | undefined;
	#trigger: HTMLElement | null = null;
	#disposed = false;

	open(scope: Scope, detachedOffer: ResetOffer, onChoice?: (confirmed: boolean) => void): Promise<boolean>
	{
		if (this.#disposed)
		{
			return Promise.resolve(false);
		}

		if (this.#pending)
		{
			return this.#pending;
		}
		const offer = structuredClone(detachedOffer);
		this.#onChoice = onChoice;
		this.#trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		this.#pending = new Promise((resolve) => {
			this.#resolve = resolve;
		});
		const content = Dom.create('div', {
			attrs: {
				class: 'vibecodeconnector-ai-limits-reset-dialog',
				role: 'group',
				'aria-label': resetMessage('RESET_DIALOG_ARIA'),
			},
		});
		Dom.append(Text.render(
			resetMessage(scope === 'personal' ? 'RESET_PERSONAL_TEXT' : 'RESET_COMPANY_TEXT'),
			{ tag: 'p', size: 'sm' },
		), content);
		if (offer.expiresAt !== null)
		{
			Dom.append(Text.render(resetMessage('RESET_EXPIRES', {
				'#DATE#': formatResetDate(Date.parse(offer.expiresAt)),
			}), {
				tag: 'p', size: 'xs', className: 'vibecodeconnector-ai-limits-reset-dialog__expires',
			}), content);
		}
		const confirm = new Button({
			text: resetMessage('RESET_CONFIRM'),
			useAirDesign: true,
			noCaps: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.LARGE,
			onclick: () => this.finish(true),
		});
		const cancel = new Button({
			text: resetMessage('RESET_CANCEL'),
			useAirDesign: true,
			noCaps: true,
			style: AirButtonStyle.PLAIN,
			size: ButtonSize.LARGE,
			onclick: () => this.finish(false),
		});
		const dialogOptions = {
			width: Math.min(460, document.documentElement.clientWidth - 32),
			title: resetMessage(scope === 'personal' ? 'RESET_PERSONAL_TITLE' : 'RESET_COMPANY_TITLE'),
			content,
			leftButtons: [confirm, cancel],
			hasOverlay: true,
			closeByClickOutside: false,
		};
		this.#dialog = new Dialog(dialogOptions);
		this.#dialog.subscribe('onHide', () => this.finish(false));
		Event.bind(document, 'keydown', this.onKeydown);
		this.#dialog.show();
		confirm.getContainer().focus();

		return this.#pending;
	}

	dispose(): void
	{
		this.#disposed = true;
		this.finish(false, 'dispose');
	}

	private onKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape')
		{
			this.finish(false);
		}
	};

	private finish(value: boolean, reason: 'choice' | 'dispose' = 'choice'): void
	{
		if (!this.#resolve)
		{
			return;
		}
		const resolve = this.#resolve;
		const onChoice = this.#onChoice;
		this.#resolve = null;
		this.#onChoice = undefined;
		Event.unbind(document, 'keydown', this.onKeydown);
		this.#dialog?.hide();
		this.#dialog = null;
		this.#pending = null;
		if (this.#trigger?.isConnected)
		{
			this.#trigger.focus();
		}
		this.#trigger = null;
		resolve(value);
		if (reason === 'choice')
		{
			onChoice?.(value);
		}
	}
}

export function resetMessage(key: string, replacements: Record<string, string> = {}): string
{
	return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
}
