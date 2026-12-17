import { Dom, Event, Loc } from 'main.core';
import { Popup, PopupManager } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { Button, AirButtonStyle } from 'ui.buttons';
import { sendAiQuotaEvent, type AiQuotaSource } from 'vibecodeconnector.ai-quota-analytics';

import { getAgentName } from '../lib/agent-name';
import './personal-popup.css';

export type PersonalPopupNavigation = {
	position: { left: number; top: number };
	onBack: () => void;
};

export class PersonalPopup
{
	#popup: Popup;
	#observer: ResizeObserver;
	#disposed = false;
	#showTracked = false;
	#escapeStarted = false;
	#parentSlider = SidePanel.Instance.getTopSlider();

	constructor(
		mount: (container: HTMLElement) => void,
		private disposeContent: () => void,
		source: AiQuotaSource,
		bindElement?: HTMLElement,
		navigation?: PersonalPopupNavigation,
		onShown?: () => void,
	)
	{
		PopupManager.getPopupById('vibecodeconnector-ai-limits-personal-popup')?.destroy();
		const anchor = bindElement?.isConnected ? bindElement : null;
		const opener = anchor ?? document.activeElement;
		const content = Dom.create('div', { props: { className: 'vibecodeconnector-ai-limits-personal-popup__content' } });
		this.#popup = new Popup({
			id: 'vibecodeconnector-ai-limits-personal-popup',
			className: 'vibecodeconnector-ai-limits-personal-popup --ui-context-content-light'
				+ (navigation ? ' --widget-subsection' : ''),
			content,
			bindElement: navigation?.position ?? anchor,
			bindOptions: { forceBindPosition: true },
			bindOnResize: true,
			fixed: true,
			width: 420,
			padding: 0,
			contentPadding: 0,
			borderRadius: 'var(--ui-border-radius-2xl)',
			offsetTop: navigation ? 0 : (anchor ? 8 : 0),
			overlay: !navigation && !anchor,
			closeIcon: !navigation,
			closeByEsc: false,
			autoHide: true,
			autoHideHandler: ({ target }) => !this.#popup.getPopupContainer().contains(target as Node)
				&& this.isTopmost(),
			cacheable: false,
			ariaLabel: getAgentName(),
			focusTrap: {
				initialFocus: 'container',
				restoreFocus: () => (opener instanceof HTMLElement && opener.isConnected ? opener : null),
			},
			events: {
				onAfterShow: () => {
					if (!this.#disposed && !this.#showTracked)
					{
						this.#showTracked = true;
						sendAiQuotaEvent({ event: 'show', c_section: 'personal_popup', c_sub_section: 'screen', source });
						onShown?.();
					}
				},
				onClose: () => this.dispose(),
				onDestroy: () => this.dispose(),
			},
		});
		this.#observer = new ResizeObserver(() => {
			if (!this.#disposed)
			{
				this.#popup.adjustPosition();
			}
		});
		mount(content);
		let backButton: Button | null = null;
		if (navigation)
		{
			backButton = new Button({
				icon: 'chevron-left-l',
				size: Button.Size.EXTRA_EXTRA_SMALL,
				style: AirButtonStyle.OUTLINE,
				useAirDesign: true,
				onclick: () => {
					if (!this.#disposed)
					{
						sendAiQuotaEvent({
							event: 'click',
							c_section: 'personal_popup',
							c_sub_section: 'screen',
							c_element: 'back',
							source,
						});
						this.destroy();
						navigation.onBack();
					}
				},
			});
			backButton.setCollapsed(true);
			const button = backButton.render();
			button.classList.add('vibecodeconnector-ai-limits-personal-popup__back');
			button.setAttribute('aria-label', Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_PERSONAL_BACK') ?? '');
			button.setAttribute('data-testid', 'ai-limits-personal-back');
			Dom.append(button, content);
		}
		this.#observer.observe(content);
		Event.bind(document, 'keydown', this.onKeydown, true);
		Event.bind(document, 'keyup', this.onKeyup, true);
		Event.bind(window, 'pagehide', this.destroy);
		this.#popup.show();
		backButton?.render().focus();
	}

	destroy = (): void => {
		this.#popup.destroy();
	};

	private isTopmost(): boolean
	{
		return SidePanel.Instance.getTopSlider() === this.#parentSlider
			&& !PopupManager.getPopups().some((popup) => popup !== this.#popup
			&& popup.isShown() && popup.getZindex() > this.#popup.getZindex());
	}

	private onKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' && !event.repeat)
		{
			// A nested dialog can close on keydown; its keyup must not close this popup too.
			this.#escapeStarted = this.isTopmost();
		}
	};

	private onKeyup = (event: KeyboardEvent): void => {
		if (event.key === 'Escape')
		{
			if (this.#escapeStarted && this.isTopmost())
			{
				this.#popup.close();
			}
			this.#escapeStarted = false;
		}
	};

	private dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}
		this.#disposed = true;
		this.#observer.disconnect();
		Event.unbind(document, 'keydown', this.onKeydown, true);
		Event.unbind(document, 'keyup', this.onKeyup, true);
		Event.unbind(window, 'pagehide', this.destroy);
		this.disposeContent();
	}
}
