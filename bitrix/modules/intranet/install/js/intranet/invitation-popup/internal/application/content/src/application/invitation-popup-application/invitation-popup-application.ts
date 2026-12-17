import { Dom, Event, Extension, Tag, Text, Type } from 'main.core';
import { BaseEvent } from 'main.core.events';
import { type Popup } from 'main.popup';
import { AirButtonStyle, Button, ButtonColor, ButtonIcon, ButtonSize, ButtonState } from 'ui.buttons';
import { Icon, Outline, Solid } from 'ui.icon-set.api.core';
import 'ui.buttons.icons';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import 'ui.notification';
import { Alert, AlertDesign } from 'ui.system.alert';
import { Text as TypographyText } from 'ui.system.typography';
import { Hint } from 'ui.hint';
import { Input, InputDesign as NativeInputDesign, InputSize } from 'ui.system.input';
import 'humanresources.entity-selector';
import { DepartmentControl, EntityType } from 'intranet.department-control';
import { InvitationInputType } from 'intranet.invitation-input';
import { InviteEmailPopup } from 'intranet.invitation-mass-popup';
import { SuccessInvitePopup } from 'intranet.invitation-success-popup';
import { RestoreFiredUsersPopup, type RestoreTransport } from 'intranet.invitation-restore-popup';

import { AnalyticsEvent } from '../../const/analytics';
import {
	type ContactRow,
	type DepartmentItem,
	type DepartmentSnapshot,
	type InvitationPopupApplicationContext,
	type InvitationPopupOptions,
	type InvitationPopupOwner,
	type InvitationError,
	type LinkCapability,
	type PopupShell,
} from '../../const/types';
import { InvitationWorkflow } from '../../feature/invitation-workflow/invitation-workflow';
import { type InvitationResult } from '../../feature/invitation-workflow/types';
import { openFullInvitationSlider } from '../../feature/open-slider/open-slider';
import {
	prepareContacts,
	type PreparedContact,
} from '../../feature/prepare-contacts/prepare-contacts';
import { copyText } from '../../lib/copy-text';
import { getInvitationErrorPhrase, message, normalizeErrorMessage } from '../../lib/message';
import { PopupInput } from '../../component/popup-input/popup-input';

type HeaderAssetDefinition = {
	src: string,
	srcSet?: string,
	width: number,
	height: number,
};

type PreparedHeaderAsset = HeaderAssetDefinition & {
	node: HTMLImageElement,
};

type PreparedInitialView = {
	variant: 'link' | 'contact',
	bodyState: ActiveBodyState,
	departmentContent: HTMLElement | null,
	body: HTMLElement,
	asset: PreparedHeaderAsset | null,
};

type ActiveVariant = 'link' | 'contact';
type ActiveBodyState = 'link-ready' | 'link-error' | 'contact';

type PreparedInitialAssets = {
	header: PreparedHeaderAsset,
};

const HEADER_IMAGES_PATH = '/bitrix/js/intranet/invitation-popup/internal/application/content/src/images';
const MAX_CONTACT_ROWS = 5;
const HEADER_ASSETS: Record<ActiveVariant, HeaderAssetDefinition> = {
	link: {
		src: `${HEADER_IMAGES_PATH}/header-link.webp`,
		srcSet: `${HEADER_IMAGES_PATH}/header-link.webp 1x, ${HEADER_IMAGES_PATH}/header-link@2x.webp 2x`,
		width: 100,
		height: 80,
	},
	contact: {
		src: `${HEADER_IMAGES_PATH}/header-contact.webp`,
		srcSet: `${HEADER_IMAGES_PATH}/header-contact.webp 1x, ${HEADER_IMAGES_PATH}/header-contact@2x.webp 2x`,
		width: 96,
		height: 96,
	},
};

export class InvitationPopupApplication
{
	#popup: InvitationPopupOwner;
	#options: InvitationPopupOptions;
	#shell: PopupShell;
	#root: HTMLElement | null = null;
	#body: HTMLElement | null = null;
	#departmentSlot: HTMLElement | null = null;
	#departmentControl: DepartmentControl | null = null;
	#departmentHintPopup: Popup | null = null;
	#departmentHintKeydownHandler = (event: KeyboardEvent): void => {
		if (event.key === 'Escape')
		{
			event.preventDefault();
			event.stopPropagation();
			this.#departmentHint.hide();
		}
	};

	#departmentHintCloseHandler = (): void => {
		Event.unbind(window, 'keydown', this.#departmentHintKeydownHandler, true);
	};

	#departmentHint = Hint.createInstance({
		popupParameters: {
			events: {
				onShow: (event: BaseEvent<unknown, Popup>) => {
					this.#departmentHintPopup = event.getTarget();
					Event.bind(window, 'keydown', this.#departmentHintKeydownHandler, true);
				},
				onPopupClose: this.#departmentHintCloseHandler,
				onPopupDestroy: this.#departmentHintCloseHandler,
			},
		},
	});

	#rows: ContactRow[] = [];
	#submitButton: Button | null = null;
	#addContactButton: Button | null = null;
	#linkInput: Input | null = null;
	#copyButton: Button | null = null;
	#linkStatus: HTMLElement | null = null;
	#isSubmitting = false;
	#isCopying = false;
	#isLinkLoading = false;
	#activeVariant: ActiveVariant | null = null;
	#activeBodyState: ActiveBodyState | null = null;
	#linkRequestId = 0;
	#linkVersion = 0;
	#copyAttemptId = 0;
	#destroyed = false;
	#departmentChangeHandler = (): void => {
		if (!this.#destroyed && this.#activeVariant === 'link')
		{
			void this.#refreshLinkForCurrentDepartments();
		}
	};

	constructor(options: InvitationPopupApplicationContext)
	{
		this.#popup = options.popup;
		this.#options = options.options;
		this.#shell = options.shell;
	}

	render(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		void this.#prepareAndReveal();
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#departmentHint.hide();
		this.#departmentHintCloseHandler();
		this.#departmentHintPopup?.destroy();
		this.#departmentHintPopup = null;
		this.#destroyDepartmentControl();
		this.#rows = [];
		this.#submitButton = null;
		this.#addContactButton = null;
		this.#linkInput = null;
		this.#copyButton = null;
		this.#linkStatus = null;
		this.#body = null;
		this.#departmentSlot = null;
		this.#activeVariant = null;
		this.#activeBodyState = null;
		if (Type.isDomNode(this.#root))
		{
			Dom.remove(this.#root);
		}
		this.#root = null;
	}

	#isStopped(): boolean
	{
		return this.#destroyed || this.#popup.isClosed();
	}

	#destroyDepartmentControl(): void
	{
		if (this.#departmentControl === null)
		{
			return;
		}

		this.#departmentControl.unsubscribe('onChange', this.#departmentChangeHandler);
		this.#departmentControl.destroy();
		this.#departmentControl = null;
	}

	async #prepareAndReveal(): Promise<void>
	{
		let prepared: PreparedInitialView | null = null;

		try
		{
			prepared = this.#options.variant === 'link'
				? await this.#prepareLinkInitialView()
				: await this.#prepareContactInitialView()
			;
		}
		catch
		{
			this.#destroyDepartmentControl();
			if (!this.#isStopped())
			{
				this.#shell.showError();
			}

			return;
		}

		if (this.#isStopped() || prepared === null)
		{
			return;
		}

		this.#root = this.#createRoot(prepared.variant, prepared.asset);
		this.#setDepartmentContent(prepared.departmentContent);
		this.#setBody(prepared.body, prepared.bodyState);

		if (this.#isStopped())
		{
			return;
		}

		this.#shell.setContent(this.#root);
		this.#track(AnalyticsEvent.DrawerOpen, `popup_${prepared.variant}`);
	}

	async #prepareLinkInitialView(): Promise<PreparedInitialView | null>
	{
		const departmentContent = await this.#prepareDepartmentContent();
		if (this.#isStopped())
		{
			return null;
		}

		const capability = await InvitationWorkflow.getLinkCapability(
			this.#getDepartmentIds(),
			this.#options.source,
		).catch(() => null);
		if (this.#isStopped())
		{
			return null;
		}

		const variant = capability?.available === false && capability.unavailabilityReason === 'register_disabled'
			? 'contact'
			: 'link'
		;
		const assets = await this.#preloadInitialAssets(variant);
		if (this.#isStopped())
		{
			return null;
		}

		if (variant === 'contact')
		{
			return {
				variant,
				bodyState: 'contact',
				departmentContent,
				body: this.#renderContactVariant(),
				asset: assets.header,
			};
		}

		if (capability?.available && Type.isStringFilled(capability.link))
		{
			return {
				variant,
				bodyState: 'link-ready',
				departmentContent,
				body: this.#renderLinkReady(capability.link),
				asset: assets.header,
			};
		}

		return {
			variant,
			bodyState: 'link-error',
			departmentContent,
			body: this.#renderError(message(capability === null
				? 'INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON'
				: 'INTRANET_INVITATION_POPUP_CONTENT_ERROR_LINK')),
			asset: assets.header,
		};
	}

	async #prepareContactInitialView(): Promise<PreparedInitialView | null>
	{
		const departmentContent = await this.#prepareDepartmentContent();
		if (this.#isStopped())
		{
			return null;
		}

		const assets = await this.#preloadInitialAssets('contact');

		return this.#isStopped()
			? null
			: {
				variant: 'contact',
				bodyState: 'contact',
				departmentContent,
				body: this.#renderContactVariant(),
				asset: assets.header,
			}
		;
	}

	async #prepareDepartmentContent(): Promise<HTMLElement | null>
	{
		try
		{
			const departments = await InvitationWorkflow.getDepartments(this.#options.departmentIds);
			if (this.#isStopped())
			{
				return null;
			}

			return this.#renderDepartmentBlock(departments);
		}
		catch
		{
			this.#destroyDepartmentControl();

			return this.#isStopped() ? null : this.#renderDepartmentError();
		}
	}

	#renderLinkReady(link: string): HTMLElement
	{
		this.#linkInput = new Input({
			design: NativeInputDesign.Primary,
			size: InputSize.Lg,
			stretched: true,
			readonly: true,
			type: 'url',
			ariaLabel: message('INTRANET_INVITATION_POPUP_CONTENT_LINK_LABEL'),
			dataTestId: 'intranet-invitation-popup-link-input',
		});
		this.#linkInput.setValue(link);
		this.#linkVersion++;

		this.#linkStatus = Tag.render`
			<div class="intranet-invitation-popup-content__status" role="status" aria-live="polite"></div>
		`;
		this.#copyButton = this.#createPrimaryButton(
			message('INTRANET_INVITATION_POPUP_CONTENT_COPY'),
			() => {
				void this.#copyCurrentLink();
			},
			'intranet-invitation-popup-copy-link',
			'--copy',
			Outline.COPY,
		);

		return Tag.render`
			<div class="intranet-invitation-popup-content__link" data-testid="intranet-invitation-popup-link">
				<div class="intranet-invitation-popup-content__card">
					${this.#renderCardHead(
						message('INTRANET_INVITATION_POPUP_CONTENT_LINK_CARD_TITLE'),
						message('INTRANET_INVITATION_POPUP_CONTENT_LINK_CARD_DESCRIPTION'),
					)}
					<div class="intranet-invitation-popup-content__link-row">
						<div class="intranet-invitation-popup-content__link-input">
							${this.#linkInput.render()}
						</div>
						${this.#copyButton.render()}
					</div>
					${this.#linkStatus}
				</div>
				${this.#renderOtherMethodsButton()}
			</div>
		`;
	}

	#renderContactVariant(): HTMLElement
	{
		this.#linkInput = null;
		this.#copyButton = null;
		this.#linkStatus = null;
		this.#rows = [];
		this.#addContactButton = null;
		const list = Tag.render`
			<div class="intranet-invitation-popup-content__contacts" data-testid="intranet-invitation-popup-contact-list"></div>
		`;
		this.#addContactButton = this.#createSecondaryButton(
			message('INTRANET_INVITATION_POPUP_CONTENT_ADD_ROW'),
			() => {
				if (this.#rows.length >= MAX_CONTACT_ROWS)
				{
					this.#openMassInvitePopup();

					return;
				}

				const { container } = this.#createContactRow();
				Dom.append(container, list);
				this.#updateAddContactButtonState();
				this.#animateRow(container, 'in', () => this.#scheduleRecenter());
			},
			'--add-contact',
			AirButtonStyle.PLAIN_ACCENT,
			Outline.CIRCLE_PLUS,
		);
		this.#submitButton = this.#createPrimaryButton(message('INTRANET_INVITATION_POPUP_CONTENT_SEND'), () => {
			void this.#sendInvitations();
		}, 'intranet-invitation-popup-contact-submit', '--submit', Outline.SEND);

		Dom.append(this.#createContactRow({
			clientId: 'local-email-1',
			dataTestId: 'intranet-invitation-popup-contact-email',
		}).container, list);

		return Tag.render`
			<div class="intranet-invitation-popup-content__contact" data-testid="intranet-invitation-popup-contact">
				<div
					class="intranet-invitation-popup-content__contact-error"
					data-testid="intranet-invitation-popup-contact-error"
					role="alert"
				></div>
				<div class="intranet-invitation-popup-content__card">
					${this.#renderCardHead(
						message('INTRANET_INVITATION_POPUP_CONTENT_CONTACT_CARD_TITLE'),
						message('INTRANET_INVITATION_POPUP_CONTENT_CONTACT_CARD_DESCRIPTION'),
					)}
					<div class="intranet-invitation-popup-content__contact-fields">
						${list}
						<div class="intranet-invitation-popup-content__contact-add">
							${this.#addContactButton.render()}
						</div>
					</div>
					${this.#submitButton.render()}
				</div>
				${this.#renderOtherMethodsButton()}
			</div>
		`;
	}

	#createContactRow(options: { clientId?: string, dataTestId?: string } = {}): ContactRow
	{
		const clientId = options.clientId ?? `client-${Text.getRandom(8)}`;
		const status = Tag.render`
			<div class="intranet-invitation-popup-content__row-status" aria-live="polite"></div>
		`;
		const input = new PopupInput({
			ariaLabel: this.#getContactPlaceholder(),
			placeholder: this.#getContactPlaceholder(),
			dataTestId: options.dataTestId ?? 'intranet-invitation-popup-contact-input',
			onInput: () => {
				input.setError('');
				status.textContent = '';
			},
		});
		const lastNameInput = this.#createProfileNameInput(
			message('INTRANET_INVITATION_POPUP_CONTENT_LAST_NAME'),
			'intranet-invitation-popup-last-name-input',
			status,
		);
		const nameInput = this.#createProfileNameInput(
			message('INTRANET_INVITATION_POPUP_CONTENT_NAME'),
			'intranet-invitation-popup-name-input',
			status,
		);

		// The first row is always present; only rows added later can be removed.
		// It keeps an empty slot instead, so columns stay aligned once more rows are added.
		const removeButton = this.#rows.length > 0
			? this.#renderRemoveRowButton(() => row)
			: Tag.render`<span class="intranet-invitation-popup-content__row-remove-slot"></span>`
		;
		const container = Tag.render`
			<div class="intranet-invitation-popup-content__row" data-client-id="${Text.encode(clientId)}">
				<div class="intranet-invitation-popup-content__row-field">
					${input.render()}
					<div class="intranet-invitation-popup-content__row-name">${lastNameInput.render()}</div>
					<div class="intranet-invitation-popup-content__row-name">${nameInput.render()}</div>
					${removeButton}
				</div>
				${status}
			</div>
		`;
		const row: ContactRow = {
			clientId,
			input,
			lastNameInput,
			nameInput,
			statusNode: status,
			container,
		};
		this.#rows.push(row);

		return row;
	}

	#createProfileNameInput(text: string, dataTestId: string, status: HTMLElement): PopupInput
	{
		return new PopupInput({
			ariaLabel: text,
			placeholder: text,
			dataTestId,
			onInput: () => {
				Dom.clean(status);
			},
		});
	}

	#renderRemoveRowButton(getRow: () => ContactRow): HTMLElement
	{
		const text = message('INTRANET_INVITATION_POPUP_CONTENT_ROW_REMOVE');
		const button = Tag.render`
			<button type="button" class="intranet-invitation-popup-content__row-remove"></button>
		`;
		Dom.attr(button, { 'aria-label': text, title: text });
		new Icon({ icon: Outline.CROSS_M, size: 20 }).renderTo(button);
		Event.bind(button, 'click', () => {
			if (this.#isSubmitting)
			{
				return;
			}

			const row = getRow();
			this.#rows = this.#rows.filter((item) => item !== row);
			this.#updateAddContactButtonState();
			this.#rows[this.#rows.length - 1]?.input.focus();
			this.#animateRow(row.container, 'out', () => {
				Dom.remove(row.container);
				this.#scheduleRecenter();
			});
		});

		return button;
	}

	#animateRow(container: HTMLElement, direction: 'in' | 'out', onDone: () => void): void
	{
		const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
		if (reducedMotion || !Type.isFunction(container.animate))
		{
			onDone();

			return;
		}

		// The list gap is cancelled with a negative margin so the row grows from nothing, without a jump.
		const collapsed = { height: '0px', opacity: 0, marginTop: '-10px' };
		const expanded = { height: `${container.offsetHeight}px`, opacity: 1, marginTop: '0px' };
		Dom.style(container, 'overflow', 'hidden');
		const animation = container.animate(
			direction === 'in' ? [collapsed, expanded] : [expanded, collapsed],
			{ duration: 200, easing: 'ease-out', fill: direction === 'out' ? 'forwards' : 'none' },
		);
		animation.onfinish = () => {
			Dom.style(container, 'overflow', null);
			onDone();
		};
	}

	async #sendInvitations(): Promise<void>
	{
		if (this.#isSubmitting || this.#isStopped())
		{
			return;
		}

		this.#setContactError('');
		const prepared = this.#collectRowsForSending();
		if (prepared.length === 0)
		{
			return;
		}

		const operationId = `operation-${Date.now()}-${Text.getRandom(6)}`;
		const departmentIds = this.#getDepartmentIds();
		this.#isSubmitting = true;
		this.#setSubmitWaiting(true);

		try
		{
			const result = await InvitationWorkflow.sendInvitations(
				prepared,
				{
					openingId: this.#popup.openingId,
					operationId,
					variant: this.#options.variant,
					source: this.#options.source,
					departmentIds,
				},
			);
			if (this.#isStopped())
			{
				return;
			}

			await this.#displayInvitationResult(result);
		}
		finally
		{
			if (!this.#isStopped())
			{
				this.#setSubmitWaiting(false);
			}

			this.#isSubmitting = false;
		}
	}

	async #displayInvitationResult(result: InvitationResult): Promise<void>
	{
		for (const error of result.contactErrors)
		{
			const row = this.#rows.find((item) => item.clientId === error.clientId);
			row?.input.setError('phrase' in error ? message(error.phrase) : error.message);
		}

		this.#rows.find((row) => row.clientId === result.firstInvalidClientId)?.input.focus();
		if (result.resultMessage !== null)
		{
			this.#setContactError(result.resultMessage);
		}
		else if (result.resultPhrase !== null)
		{
			this.#setContactError(message(result.resultPhrase));
		}

		if (result.shouldClearContacts)
		{
			this.#rows.forEach(({ input }) => input.setValue(''));
		}

		await this.#popup.emitOperationComplete(result.completion);
		if (this.#isStopped())
		{
			return;
		}

		if (result.shouldFinish)
		{
			this.#popup.close();
			(new SuccessInvitePopup()).show();
		}

		if (result.restore !== null)
		{
			(new RestoreFiredUsersPopup({
				...result.restore,
				transport: this.#createRestoreTransport(),
				restoreFocusElement: this.#getRestoreFocusElement(),
			})).show();
		}
	}

	#collectRowsForSending(): PreparedContact[]
	{
		for (const row of this.#rows)
		{
			row.input.setError('');
			row.statusNode.textContent = '';
		}

		const result = prepareContacts(
			this.#rows.map((row) => ({ clientId: row.clientId, value: row.input.getValue() })),
			this.#isPhoneInvitationAvailable(),
		);
		for (const error of result.errors)
		{
			const row = this.#rows.find((item) => item.clientId === error.clientId);
			row?.input.setError(
				error.reason === 'empty' ? this.#getContactEmptyError() : this.#getContactValidationError(),
			);
		}

		this.#rows.find((row) => row.clientId === result.errors[0]?.clientId)?.input.focus();

		return result.contacts.map((contact) => {
			const row = this.#rows.find((item) => item.clientId === contact.clientId);
			const payload = { ...contact.payload };
			const lastName = row?.lastNameInput.getValue().trim() ?? '';
			const name = row?.nameInput.getValue().trim() ?? '';
			if (lastName !== '')
			{
				payload.LAST_NAME = lastName;
			}

			if (name !== '')
			{
				payload.NAME = name;
			}

			return { ...contact, payload };
		});
	}

	#createRoot(variant: 'link' | 'contact', asset: PreparedHeaderAsset | null): HTMLElement
	{
		const root = Tag.render`
			<div
				class="intranet-invitation-popup-content --${variant}"
				data-testid="intranet-invitation-popup-content"
			>
				${this.#renderHeader(asset)}
				<div class="intranet-invitation-popup-content__department-slot"></div>
				<div class="intranet-invitation-popup-content__body"></div>
			</div>
		`;
		this.#departmentSlot = root.querySelector(
			'.intranet-invitation-popup-content__department-slot',
		) as HTMLElement;
		this.#body = root.querySelector('.intranet-invitation-popup-content__body') as HTMLElement;

		return root;
	}

	#renderHeader(asset: PreparedHeaderAsset | null): HTMLElement
	{
		return Tag.render`
			<div class="intranet-invitation-popup-content__header">
				<div class="intranet-invitation-popup-content__header-main">
					<div class="intranet-invitation-popup-content__title">
						<span>${message('INTRANET_INVITATION_POPUP_CONTENT_TITLE')}</span>
					</div>
					<div class="intranet-invitation-popup-content__description">
						${message('INTRANET_INVITATION_POPUP_CONTENT_DEPARTMENT_HINT')}
					</div>
				</div>
				<div class="intranet-invitation-popup-content__visual" aria-hidden="true">
					${asset?.node ?? ''}
				</div>
			</div>
		`;
	}

	#renderDepartmentBlock(departments: DepartmentSnapshot): HTMLElement | null
	{
		const selectedDepartments = departments.departmentList;
		const rootDepartment = getNativeRootDepartment(departments);
		if (
			selectedDepartments.length === 0
			&& rootDepartment === null
			&& departments.companyRootDepartment === null
		)
		{
			return null;
		}

		const container = Tag.render`
			<div class="intranet-invitation-popup-content__department">
				<div class="intranet-invitation-popup-content__department-control"></div>
			</div>
		`;
		const controlContainer = container.querySelector('.intranet-invitation-popup-content__department-control') as HTMLElement;

		try
		{
			this.#departmentControl = new DepartmentControl({
				rootDepartment,
				departmentList: selectedDepartments,
				allowEmptyDepartmentSelection: selectedDepartments.length === 0 && rootDepartment === null,
				title: '',
				description: '',
				entitiesType: [EntityType.DEPARTMENT],
				groupOptions: {},
				preselectedItems: [],
				addButtonCaption: message('INTRANET_INVITATION_POPUP_CONTENT_DEPARTMENT_SELECT'),
				showDepartmentCreationFooter: true,
				showDepartmentCreationFooterInRecentTab: true,
				showDepartmentCreationFooterInSearchTab: true,
				dialogOptions: { alwaysShowLabels: true },
				id: 'intranet-invitation-popup-department-control',
			});
			this.#departmentControl.renderTo(controlContainer);
			this.#departmentControl.subscribe('onChange', this.#departmentChangeHandler);
		}
		catch
		{
			const fallbackDepartments = selectedDepartments.length > 0
				? selectedDepartments
				: (rootDepartment ? [rootDepartment] : [])
				;
			this.#destroyDepartmentControl();
			Dom.append(Tag.render`
				<div class="intranet-invitation-popup-content__department-fallback">
					${Text.encode(formatDepartmentNames(fallbackDepartments))}
				</div>
			`, controlContainer);
		}

		return container;
	}

	#renderDepartmentError(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-invitation-popup-content__department">
				<div class="intranet-invitation-popup-content__department-fallback --error" role="alert">
					${message('INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON')}
				</div>
			</div>
		`;
	}

	#renderCardHead(title: string, description: string): HTMLElement
	{
		return Tag.render`
			<div class="intranet-invitation-popup-content__card-head">
				<div class="intranet-invitation-popup-content__card-title">${title}</div>
				<div class="intranet-invitation-popup-content__card-description">${description}</div>
			</div>
		`;
	}

	#renderOtherMethodsButton(): HTMLElement
	{
		return new Button({
			text: message('INTRANET_INVITATION_POPUP_CONTENT_OTHER_METHODS'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE_NO_ACCENT,
			size: ButtonSize.LARGE,
			icon: ButtonIcon.CHEVRON_RIGHT_S,
			collapsedIcon: ButtonIcon.CHEVRON_RIGHT_S,
			noCaps: true,
			iconPosition: 'right',
			className: 'intranet-invitation-popup-content__method --other-methods',
			onclick: () => {
				InvitationWorkflow.trackAction(AnalyticsEvent.DrawerOpen, {
					section: `popup_${this.#activeVariant}`,
				});

				return openFullInvitationSlider(
					this.#popup,
					this.#getRestoreFocusElement(),
					undefined,
					this.#getDepartmentIds(),
					this.#options.source,
				);
			},
		}).render();
	}

	#setBody(content: HTMLElement, state: ActiveBodyState): void
	{
		if (!this.#body)
		{
			return;
		}

		this.#activeBodyState = state;
		this.#activeVariant = state === 'contact' ? 'contact' : 'link';
		if (this.#root)
		{
			Dom.removeClass(this.#root, this.#activeVariant === 'link' ? '--contact' : '--link');
			Dom.addClass(this.#root, `--${this.#activeVariant}`);
		}

		Dom.clean(this.#body);
		Dom.append(content, this.#body);
	}

	#setDepartmentContent(content: HTMLElement | null): void
	{
		if (!this.#departmentSlot)
		{
			return;
		}

		Dom.clean(this.#departmentSlot);
		if (content)
		{
			Dom.append(content, this.#departmentSlot);
		}
	}

	#renderError(text: string): HTMLElement
	{
		this.#linkInput = null;
		this.#copyButton = null;
		this.#linkStatus = null;

		return Tag.render`
			<div
				class="intranet-invitation-popup-content__state --error"
				role="alert"
				data-testid="intranet-invitation-popup-link-error"
			>
				${text}
			</div>
		`;
	}

	#setContactError(text: string): void
	{
		const node = this.#root?.querySelector<HTMLElement>('.intranet-invitation-popup-content__contact-error');
		if (!node || (text === '' && !node.hasChildNodes()))
		{
			return;
		}

		Dom.clean(node);
		if (text !== '')
		{
			const content = TypographyText.render(text, {
				size: 'sm',
				className: 'intranet-invitation-popup-content__contact-error-text',
			});
			Dom.append(new Alert({ design: AlertDesign.tintedAlert, content }).render(), node);
		}

		this.#scheduleRecenter();
	}

	#createPrimaryButton(
		text: string,
		onclick: (button?: unknown, event?: MouseEvent) => void,
		testId?: string,
		modifier?: string,
		icon?: string,
	): Button
	{
		return new Button({
			text,
			color: ButtonColor.PRIMARY,
			size: ButtonSize.LARGE,
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			icon,
			noCaps: true,
			className: getButtonClassName(modifier),
			props: testId ? { 'data-testid': testId } : {},
			onclick: (button: unknown, event: MouseEvent) => {
				onclick(button, event);

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]);
	}

	#createSecondaryButton(
		text: string,
		onclick: (button?: unknown, event?: MouseEvent) => void,
		modifier?: string,
		style: string = AirButtonStyle.PLAIN,
		icon?: string,
	): Button
	{
		return new Button({
			text,
			size: ButtonSize.LARGE,
			useAirDesign: true,
			style,
			icon,
			noCaps: true,
			className: getButtonClassName(modifier),
			onclick: (button: unknown, event: MouseEvent) => {
				onclick(button, event);

				return {};
			},
		} as ConstructorParameters<typeof Button>[0]);
	}

	#setSubmitWaiting(waiting: boolean): void
	{
		if (waiting)
		{
			this.#submitButton?.setState(ButtonState.WAITING);
		}
		else
		{
			this.#submitButton?.setState(null);
		}
	}

	async #copyCurrentLink(): Promise<void>
	{
		if (this.#isStopped() || this.#isCopying || this.#isLinkLoading)
		{
			return;
		}

		const link = this.#linkInput?.getValue().trim() ?? '';
		if (!Type.isStringFilled(link))
		{
			this.#setLinkStatus(message('INTRANET_INVITATION_POPUP_CONTENT_COPY_ERROR'));

			return;
		}

		const button = this.#copyButton;
		const linkVersion = this.#linkVersion;
		const linkRequestId = this.#linkRequestId;
		const attemptId = ++this.#copyAttemptId;
		this.#isCopying = true;
		button?.setState(ButtonState.WAITING);
		this.#setLinkStatus('');

		try
		{
			await copyText(link);

			if (!this.#isCurrentCopyAttempt(attemptId, linkVersion, linkRequestId, link))
			{
				return;
			}

			button?.setStyle(AirButtonStyle.FILLED_SUCCESS);
			button?.setText(message('INTRANET_INVITATION_POPUP_CONTENT_COPY_DONE'));
			button?.setIcon(Solid.CHECK);
			this.#track(AnalyticsEvent.CopyLink, 'by_link');
		}
		catch
		{
			if (this.#isCurrentCopyAttempt(attemptId, linkVersion, linkRequestId, link))
			{
				this.#setLinkStatus(message('INTRANET_INVITATION_POPUP_CONTENT_COPY_ERROR'));
			}
		}
		finally
		{
			if (attemptId === this.#copyAttemptId)
			{
				this.#isCopying = false;
				if (!this.#isStopped())
				{
					button?.setState(null);
				}
			}
		}
	}

	#isCurrentCopyAttempt(attemptId: number, linkVersion: number, linkRequestId: number, link: string): boolean
	{
		return !this.#isStopped()
			&& !this.#isLinkLoading
			&& this.#copyAttemptId === attemptId
			&& this.#linkVersion === linkVersion
			&& this.#linkRequestId === linkRequestId
			&& this.#linkInput?.getValue().trim() === link
		;
	}

	async #refreshLinkForCurrentDepartments(): Promise<void>
	{
		if (this.#isStopped() || this.#activeVariant !== 'link')
		{
			return;
		}

		const requestId = ++this.#linkRequestId;
		this.#setLinkPending(true);
		this.#setLinkStatus('');

		try
		{
			const capability = await InvitationWorkflow.getLinkCapability(
				this.#getDepartmentIds(),
				this.#options.source,
			);
			if (!this.#isCurrentLinkRequest(requestId))
			{
				return;
			}

			this.#applyLinkCapability(capability);
		}
		catch
		{
			if (this.#isCurrentLinkRequest(requestId))
			{
				this.#showLinkError('INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON');
			}
		}
		finally
		{
			if (this.#isCurrentLinkRequest(requestId))
			{
				this.#setLinkPending(false);
			}
		}
	}

	#isCurrentLinkRequest(requestId: number): boolean
	{
		return !this.#isStopped() && requestId === this.#linkRequestId;
	}

	#applyLinkCapability(capability: LinkCapability): void
	{
		if (capability.available && Type.isStringFilled(capability.link))
		{
			if (this.#activeBodyState === 'link-ready')
			{
				this.#applyLink(capability.link);
			}
			else
			{
				this.#setBody(this.#renderLinkReady(capability.link), 'link-ready');
				this.#scheduleRecenter();
			}

			this.#setLinkPending(false);
			this.#setLinkStatus('');

			return;
		}

		if (!capability.available && capability.unavailabilityReason === 'register_disabled')
		{
			this.#setBody(this.#renderContactVariant(), 'contact');
			this.#scheduleRecenter();

			return;
		}

		this.#showLinkError('INTRANET_INVITATION_POPUP_CONTENT_ERROR_LINK');
	}

	#showLinkError(messageCode: string): void
	{
		this.#setBody(this.#renderError(message(messageCode)), 'link-error');
	}

	#applyLink(link: string): void
	{
		const previousLink = this.#linkInput?.getValue() ?? '';
		this.#linkInput?.setValue(link);
		if (previousLink !== link)
		{
			this.#linkVersion++;
			this.#resetCopyButton();
		}
	}

	#resetCopyButton(): void
	{
		this.#copyButton?.setStyle(AirButtonStyle.FILLED);
		this.#copyButton?.setText(message('INTRANET_INVITATION_POPUP_CONTENT_COPY'));
		this.#copyButton?.setIcon(Outline.COPY);
	}

	#setLinkStatus(text: string): void
	{
		if (this.#linkStatus)
		{
			this.#linkStatus.textContent = text;
		}
	}

	#setLinkPending(isPending: boolean): void
	{
		this.#isLinkLoading = isPending;
		this.#linkInput?.setReadonly(true);
		this.#linkInput?.setDesign(isPending ? NativeInputDesign.Disabled : NativeInputDesign.Primary);

		if (isPending)
		{
			this.#isCopying = false;
			this.#copyAttemptId++;
			this.#copyButton?.setState(ButtonState.DISABLED);
			this.#copyButton?.setDisabled(true);

			return;
		}

		this.#copyButton?.setDisabled(false);
		this.#copyButton?.setState(null);
	}

	#updateAddContactButtonState(): void
	{
		const isLimitReached = this.#rows.length >= MAX_CONTACT_ROWS;
		this.#addContactButton?.setText(message(
			isLimitReached
				? 'INTRANET_INVITATION_POPUP_CONTENT_MASS_INVITE'
				: 'INTRANET_INVITATION_POPUP_CONTENT_ADD_ROW',
		));
		this.#addContactButton?.setState(null);

		const list = this.#rows[0]?.container.parentElement;
		if (list)
		{
			Dom.toggleClass(list, '--multiple', this.#rows.length > 1);
		}
	}

	#openMassInvitePopup(): void
	{
		const source = this.#options.source;
		const selectedDepartmentIds = this.#getDepartmentIds();
		const departmentControl = {
			getValues: () => [...selectedDepartmentIds],
			getGroupValues: () => [],
		};
		(new InviteEmailPopup({
			departmentControl,
			inviteType: InvitationInputType.ALL,
			analytics: {
				getDataForAction: (type: string) => ({ section: source, source, type }),
			},
			transport: this.#createRestoreTransport(),
			formatServerErrorMessage: (text, code) => {
				const phrase = getInvitationErrorPhrase(code);

				return phrase ? message(phrase) : normalizeErrorMessage(text);
			},
			initialContacts: this.#rows
				.map(({ input }) => input.getValue())
				.filter((value) => Type.isStringFilled(value)),
			onInviteSuccess: (response) => {
				if (this.#isStopped())
				{
					return;
				}

				void this.#displayInvitationResult(InvitationWorkflow.prepareResult({
					status: 'success',
					invitedUserIds: response.data.invitedUserIds,
					firedUserList: [],
					isRestoreUsersAccessAvailable: false,
					errors: [],
				}, {
					openingId: this.#popup.openingId,
					operationId: `operation-${Date.now()}-${Text.getRandom(6)}`,
					variant: this.#options.variant,
					source,
					departmentIds: selectedDepartmentIds,
				}));
			},
		})).show();
	}

	#scheduleRecenter(): void
	{
		const schedule = window.requestAnimationFrame ?? ((callback) => window.setTimeout(callback, 0));
		schedule(() => {
			if (!this.#isStopped())
			{
				this.#shell.recenter();
			}
		});
	}

	async #preloadInitialAssets(variant: ActiveVariant): Promise<PreparedInitialAssets>
	{
		return { header: await this.#preloadAsset(HEADER_ASSETS[variant]) };
	}

	async #preloadAsset(asset: HeaderAssetDefinition): Promise<PreparedHeaderAsset>
	{
		const image = new Image(asset.width, asset.height);
		image.className = 'intranet-invitation-popup-content__visual-image';
		image.decoding = 'async';
		image.alt = '';
		image.draggable = false;
		image.src = asset.src;
		if (asset.srcSet)
		{
			image.srcset = asset.srcSet;
		}

		try
		{
			if (Type.isFunction(image.decode))
			{
				await image.decode();

				if (image.naturalWidth > 0)
				{
					return { ...asset, node: image };
				}

				throw new Error('Invitation popup asset failed to load.');
			}

			if (image.complete && image.naturalWidth > 0)
			{
				return { ...asset, node: image };
			}

			await new Promise<void>((resolve, reject) => {
				image.onload = () => resolve();
				image.onerror = () => reject(new Error('Invitation popup asset failed to load.'));
			});

			if (image.naturalWidth > 0)
			{
				return { ...asset, node: image };
			}

			throw new Error('Invitation popup asset failed to load.');
		}
		catch
		{
			throw new Error('Invitation popup asset failed to load.');
		}
	}

	#getRestoreFocusElement(): HTMLElement | undefined
	{
		return Type.isDomNode(this.#options.bindElement) ? this.#options.bindElement : undefined;
	}

	#isPhoneInvitationAvailable(): boolean
	{
		return Extension.getSettings('intranet.invitation-input')
			.get('isInvitationByPhoneAvailable', false) === true
		;
	}

	#getContactPlaceholder(): string
	{
		return this.#isPhoneInvitationAvailable()
			? message('INTRANET_INVITATION_POPUP_CONTENT_CONTACT_PLACEHOLDER')
			: message('INTRANET_INVITE_DIALOG_INVITE_POPUP_INPUT_EMAIL_PLACEHOLDER')
		;
	}

	#getContactValidationError(): string
	{
		return this.#isPhoneInvitationAvailable()
			? message('INTRANET_INVITATION_POPUP_CONTENT_ROW_ERROR')
			: message('INTRANET_INVITE_DIALOG_VALIDATE_ERROR_EMAIL')
		;
	}

	#getContactEmptyError(): string
	{
		return this.#isPhoneInvitationAvailable()
			? message('INTRANET_INVITE_DIALOG_EMPTY_ERROR_EMAIL_AND_PHONE')
			: message('INTRANET_INVITE_DIALOG_VALIDATE_ERROR_EMAIL')
		;
	}

	#getDepartmentIds(): number[]
	{
		const selected = this.#departmentControl === null ? null : this.#departmentControl.getValues();

		if (Type.isArray(selected))
		{
			const selectedDepartmentIds = selected
				.map((id) => Number(id))
				.filter((id) => Number.isInteger(id) && id > 0)
			;

			if (selectedDepartmentIds.length > 0)
			{
				return selectedDepartmentIds;
			}

			return selectedDepartmentIds;
		}

		return this.#options.departmentIds;
	}

	#createRestoreTransport(): RestoreTransport
	{
		return {
			onError: (error) => {
				const text = normalizeErrorMessage((error as { errors?: InvitationError[] })?.errors?.[0]?.message);
				BX.UI.Notification.Center.notify({
					content: Text.encode(text || message('INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON')),
				});
			},
			send: (request, handleError, analyticsData) => {
				return InvitationWorkflow.restoreFiredUsers(request.data, analyticsData)
					.then((restoredUserIds) => ({ data: { restoredUserIds } }))
					.catch((error: unknown) => {
						handleError(error);
						throw error;
					})
				;
			},
		};
	}

	#track(event: string, subSection: string): void
	{
		InvitationWorkflow.trackAction(event, {
			section: this.#options.source,
			subSection,
		});
	}
}

function getNativeRootDepartment(departments: DepartmentSnapshot): DepartmentItem | null
{
	if (departments.rootDepartment === null)
	{
		return null;
	}

	return departments.rootDepartment.id === departments.companyRootDepartment?.id
		? null
		: departments.rootDepartment
	;
}

function formatDepartmentNames(departments: DepartmentItem[]): string
{
	return departments
		.map((department) => department.name)
		.filter((name) => Type.isStringFilled(name))
		.join(', ')
	;
}

function getButtonClassName(modifier?: string): string
{
	return [
		'intranet-invitation-popup-content__button',
		modifier,
	]
		.filter((className) => Type.isStringFilled(className))
		.join(' ')
	;
}
