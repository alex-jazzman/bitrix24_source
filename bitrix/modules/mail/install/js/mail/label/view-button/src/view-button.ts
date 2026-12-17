import { Dom, Event, Loc, Runtime, Tag, Text } from 'main.core';
import { apiClient, renderColorIndicator, type LabelDto } from 'mail.label.core';
import { type AssignMenuChange } from 'mail.label.assign-menu';

const BUTTON_SELECTOR = '[data-role="mail-label-assign"]';
const TITLE_LABELS_SELECTOR = '[data-testid="mail-label-view-title-labels"]';

type LiveAnnouncer = { announce: (message: string, mode: string) => void };

export class ViewLabelButton
{
	static #bound: boolean = false;
	static #isOpening: boolean = false;
	static #requestVersions: WeakMap<HTMLElement, number> = new WeakMap();
	static #eventTarget: typeof BX | null = null;

	static init(): void
	{
		if (this.#bound)
		{
			return;
		}

		this.#bound = true;
		Event.bind(document.body, 'click', this.#handleClick);
		this.#eventTarget = (window.top as (Window & { BX?: typeof BX }) | null)?.BX ?? BX;
		this.#eventTarget.addCustomEvent('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
		this.#eventTarget.addCustomEvent('Mail.Label:assignmentChanged', this.#handleAssignmentChanged);
		Event.bind(window, 'pagehide', this.#handlePageHide);
	}

	static #handleSliderClose = (event: any): void => {
		if ((event?.getSlider?.()?.getUrl?.() ?? '').includes('/mail/labels'))
		{
			this.definitionChanged();
		}
	};

	static #handleAssignmentChanged = (change: any): void => {
		if (change?.source !== 'list')
		{
			return;
		}

		document.querySelectorAll(BUTTON_SELECTOR).forEach((button: Element): void => {
			if (button instanceof HTMLElement && change.messageIds?.includes(button.dataset.uidKey))
			{
				void this.refresh(button);
			}
		});
	};

	static #handlePageHide = (): void => {
		this.#eventTarget?.removeCustomEvent('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
		this.#eventTarget?.removeCustomEvent('Mail.Label:assignmentChanged', this.#handleAssignmentChanged);
		Event.unbind(document.body, 'click', this.#handleClick);
		this.#eventTarget = null;
		this.#bound = false;
		Event.unbind(window, 'pagehide', this.#handlePageHide);
	};

	static #handleClick = (event: MouseEvent): void => {
		const target = event.target;
		if (!(target instanceof Element))
		{
			return;
		}

		const button = target.closest(BUTTON_SELECTOR);
		if (!(button instanceof HTMLElement))
		{
			return;
		}

		const uidKey = button.dataset.uidKey;
		if (!uidKey)
		{
			return;
		}

		if (this.#isOpening)
		{
			return;
		}

		this.#isOpening = true;

		void Runtime.loadExtension('mail.label.assign-menu')
			.then((exports: any): Promise<void> => {
				return exports.AssignMenu.show({
					bindElement: button,
					messageIds: [uidKey],
					currentLabelIds: apiClient.messageLabels(uidKey),
					mailboxId: this.#parseMailboxId(uidKey),
					onChange: (change: AssignMenuChange): void => {
						void this.refresh(button);
						const eventTarget = (window.top as (Window & { BX?: typeof BX }) | null)?.BX ?? BX;
						eventTarget.onCustomEvent('Mail.Label:assignmentChanged', [
							{ ...change, source: 'view' },
						]);
					},
					onShow: (): void => Dom.attr(button, 'aria-expanded', 'true'),
					onClose: (): void => Dom.attr(button, 'aria-expanded', 'false'),
				});
			})
			.catch((): void => this.#notifyError())
			.finally((): void => {
				this.#isOpening = false;
			});
	};

	static refresh(button: HTMLElement): Promise<void>
	{
		const uidKey = button.dataset.uidKey;
		if (!uidKey)
		{
			return Promise.resolve();
		}

		const version = (this.#requestVersions.get(button) ?? 0) + 1;
		this.#requestVersions.set(button, version);

		return Promise.all([
			apiClient.messageLabels(uidKey),
			apiClient.list(this.#parseMailboxId(uidKey)),
		])
			.then(([ids, labels]: [number[], LabelDto[]]): void => {
				if (button.isConnected && this.#requestVersions.get(button) === version)
				{
					Dom.attr(button, 'data-label-ids', JSON.stringify(ids));
					this.#renderTitleLabels(button, labels.filter((label: LabelDto): boolean => ids.includes(label.id)));
				}
			})
			.catch((): void => this.#notifyError());
	}

	static #renderTitleLabels(button: HTMLElement, labels: LabelDto[]): void
	{
		const container = button.ownerDocument.querySelector(TITLE_LABELS_SELECTOR);
		if (!(container instanceof HTMLElement))
		{
			return;
		}

		Dom.clean(container);
		labels.forEach((label: LabelDto): void => {
			const chip = Tag.render`
				<span class="mail-msg-view-title-label" title="${Text.encode(label.name)}">
					${renderColorIndicator(label.color)}
					<span class="mail-msg-view-title-label-text">${Text.encode(label.name)}</span>
				</span>
			`;
			Dom.append(chip, container);
		});
	}

	static definitionChanged(): void
	{
		BX.Mail.Label.AssignMenu?.invalidateSharedLabels();

		document.querySelectorAll(BUTTON_SELECTOR).forEach((button: Element): void => {
			if (button instanceof HTMLElement)
			{
				void this.refresh(button);
			}
		});
	}

	// Both extensions are loaded lazily: they are needed only on this failure path.
	static #notifyError(): void
	{
		const message = Loc.getMessage('MAIL_LABEL_VIEW_BUTTON_ERROR') ?? '';

		void Runtime.loadExtension('ui.notification', 'ui.a11y')
			.then((exports: Record<string, any>): void => {
				BX.UI.Notification.Center.notify({
					content: message,
					position: 'top-right',
					autoHideDelay: 3000,
				});

				const announcer: LiveAnnouncer | void = exports.LiveAnnouncer;
				announcer?.announce(message, 'assertive');
			})
			.catch((): void => {});
	}

	static #parseMailboxId(uidKey: string): number | null
	{
		const mailboxId = Number(uidKey.split('-').pop());

		return Number.isInteger(mailboxId) && mailboxId > 0 ? mailboxId : null;
	}
}
