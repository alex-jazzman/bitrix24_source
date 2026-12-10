import { Dom, Event, Loc, Tag, Text, ajax } from 'main.core';
import { Popup } from 'main.popup';
import { FocusMonitor, FocusTrap, LiveAnnouncer } from 'ui.a11y';
import { Dialog } from 'ui.system.dialog';
import { PasswordInput, InputSize, InputDesign } from 'ui.system.input';
import { Button, ButtonSize, ButtonState, AirButtonStyle } from 'ui.buttons';
import { LoadingHint, SkeletonRenderer } from 'biconnector.apache-superset-dashboard-skeleton';
import { ApacheSupersetEmbeddedLoader } from 'biconnector.apache-superset-embedded-loader';
import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';

const GuestAccessState = {
	LinkInvalid: 'LINK_INVALID',
	ReportUnavailable: 'REPORT_UNAVAILABLE',
};

type InstallingPoll = {
	intervalSeconds: number,
	maxAttempts: number,
};

// The limits come from the answer; these apply only to an answer that carries no poll limits at all.
const InstallingPollFallback: InstallingPoll = {
	intervalSeconds: 10,
	maxAttempts: 12,
};

type SubmitState = 'empty' | 'ready' | 'waiting' | 'locked';

export class Share
{
	#config;
	#loaderNode: HTMLElement;
	#dialog: Dialog;
	#lockErrorNode: HTMLElement | null = null;
	#focusTrap: FocusTrap | null = null;
	#passwordInput: PasswordInput | null = null;
	#passwordField: HTMLInputElement | null = null;
	#errorNode: HTMLElement | null = null;
	#submitButton: Button | null = null;
	#waitingNode: HTMLElement | null = null;
	#submitState: SubmitState = 'empty';
	#installingPollTimer: ?number = null;
	#installingAttemptsLeft: number = 0;
	#storageKeyPrefix = 'biconnector_share_password_';
	#storageTtlMs = 60 * 60 * 1000; // 1 hour

	constructor(config)
	{
		this.#config = config;
		this.#loaderNode = document.querySelector('.biconnector-dashboard__loader');

		SkeletonRenderer.render(this.#loaderNode);
		this.#hideSkeletonAnimation();

		if (config.dashboardTitle)
		{
			this.#setTitle(config.dashboardTitle);
		}

		this.#handleStatus(config.status);
		this.#initPull(config.pullConfig);
	}

	#setTitle(title: string): void
	{
		const titleNode = document.querySelector('.dashboard-header-selector-text');
		if (titleNode)
		{
			titleNode.textContent = title;
			titleNode.title = title;
		}
	}

	#hideSkeletonAnimation(): void
	{
		const animationNodes = this.#loaderNode?.querySelectorAll(
			'.biconnector-dashboard__skeleton, .biconnector-dashboard__filter_box',
		) ?? [];
		animationNodes.forEach((node) => Dom.attr(node, 'aria-hidden', 'true'));
	}

	// The title of the report is the only h1; without it the stub title takes the first level.
	#getHintHeadingLevel(): number
	{
		return document.querySelector('#dashboard h1') ? 2 : 1;
	}

	#getStorageKey(): string
	{
		return this.#storageKeyPrefix + this.#config.token;
	}

	#getSavedCredentials(): { hash?: string, password?: string } | null
	{
		try
		{
			const raw = localStorage.getItem(this.#getStorageKey());
			if (!raw)
			{
				return null;
			}

			const parsed = JSON.parse(raw);
			if (parsed.expiresAt < Date.now())
			{
				localStorage.removeItem(this.#getStorageKey());

				return null;
			}

			if (parsed.hash)
			{
				return { hash: parsed.hash };
			}

			if (parsed.password)
			{
				return { password: parsed.password };
			}

			return null;
		}
		catch (e)
		{
			return null;
		}
	}

	#getSavedPasswordHash(): string | null
	{
		return this.#getSavedCredentials()?.hash ?? null;
	}

	async #savePasswordHash(password: string): void
	{
		try
		{
			const canUseSubtle = !!(crypto && crypto.subtle);
			const hash = canUseSubtle
				? await this.#hashPassword(password)
				: null
			;

			const data = JSON.stringify({
				hash,
				password: canUseSubtle ? null : password,
				expiresAt: Date.now() + this.#storageTtlMs,
			});
			localStorage.setItem(this.#getStorageKey(), data);
		}
		catch (e)
		{
			// Ignore localStorage/crypto errors
		}
	}

	#removeSavedPasswordHash(): void
	{
		try
		{
			localStorage.removeItem(this.#getStorageKey());
		}
		catch (e)
		{
			// Ignore localStorage errors
		}
	}

	async #hashPassword(password: string): string
	{
		if (crypto.subtle)
		{
			const data = new TextEncoder().encode(password);
			const hashBuffer = await crypto.subtle.digest('SHA-256', data);

			return Array.from(new Uint8Array(hashBuffer))
				.map((b) => b.toString(16).padStart(2, '0'))
				.join('')
			;
		}

		// Fallback for non-secure contexts (HTTP dev environments).
		// Simple hash -- not for security, just for session persistence.
		let hash = 0;
		for (let i = 0; i < password.length; i++)
		{
			hash = ((hash << 5) - hash + password.charCodeAt(i)) | 0;
		}

		return 'fb_' + Math.abs(hash).toString(16);
	}

	#sendAnalytics(event: string, status: string = 'success'): void
	{
		const params = { c_element: 'get_access_pop_up', status };
		if (this.#config.dashboardType)
		{
			params.type = this.#config.dashboardType;
		}

		ApacheSupersetAnalytics.sendAnalytics('share', event, params);
	}

	#handleStatus(status: string): void
	{
		switch (status)
		{
			case 'READY':
				this.#sendAnalytics('login_successful');
				this.#embedDashboard(
					this.#config.embeddedParams,
					this.#config.lockedExternalFilters,
					this.#config.urlParams,
				);
				break;
			case 'PASSWORD_REQUIRED':
				this.#handlePasswordRequired();
				break;
			case 'NOT_FOUND':
				this.#sendAnalytics('report_not_found');
				this.#showStateHint(this.#config.state);
				break;
			case 'ERROR':
			default:
				this.#sendAnalytics('access_blocked');
				this.#showStateHint(this.#config.state);
				break;
		}
	}

	#handleInstalling(poll: ?InstallingPoll): void
	{
		// Show loading overlay on top of skeleton
		this.#showInstallingOverlay();

		const intervalSeconds = poll?.intervalSeconds ?? InstallingPollFallback.intervalSeconds;

		// Poll checkPassword -- when dashboard becomes ready, response will contain embeddedParams
		// instead of INSTALLING status.
		this.#stopInstallingPoll();
		this.#installingAttemptsLeft = poll?.maxAttempts ?? InstallingPollFallback.maxAttempts;
		this.#installingPollTimer = setInterval(() => {
			this.#pollDashboardStatus();
		}, intervalSeconds * 1000);
	}

	#stopInstallingPoll(): void
	{
		clearInterval(this.#installingPollTimer);
		this.#installingPollTimer = null;
		this.#installingAttemptsLeft = 0;
	}

	#pollDashboardStatus(): void
	{
		const saved = this.#getSavedCredentials();

		// A guest waits no longer than the answer allows: an endless loader tells them nothing, while
		// the report unavailable stub at least says the link itself is alive. Credentials lost from
		// the storage end the wait the same way -- the poll has nothing left to ask with.
		if (this.#installingAttemptsLeft <= 0 || !saved)
		{
			this.#stopInstallingPoll();
			this.#showStateHint(GuestAccessState.ReportUnavailable);

			return;
		}

		this.#installingAttemptsLeft--;

		const data: Object = { token: this.#config.token };
		if (saved.hash)
		{
			data.passwordHash = saved.hash;
		}
		else
		{
			data.password = saved.password;
		}

		ajax.runComponentAction(
			'bitrix:biconnector.apachesuperset.dashboard.share',
			'checkPassword',
			{
				mode: 'ajax',
				data,
			},
		)
			.then((response) => {
				if (response.data.status === 'INSTALLING')
				{
					return;
				}

				this.#stopInstallingPoll();
				this.#sendAnalytics('login_successful');
				this.#embedDashboard(
					response.data.embeddedParams,
					response.data.lockedExternalFilters,
					response.data.urlParams,
				);
			})
			.catch((response) => {
				// Only a dead link ends the wait early: the guest is past the password, and nothing they
				// can do brings the link back. Every other refusal is temporary by contract -- a lock set
				// by another visitor of the same public link, a service that is not warm yet -- so it costs
				// the attempt already spent on this request and the next tick asks again.
				if (this.#readState(response) === GuestAccessState.LinkInvalid)
				{
					this.#stopInstallingPoll();
					this.#showStateHint(GuestAccessState.LinkInvalid);
				}
			});
	}

	#initPull(pullConfig): void
	{
		if (!pullConfig || !BX.PULL)
		{
			return;
		}

		BX.PULL.start(pullConfig);

		BX.PULL.subscribe({
			moduleId: 'biconnector',
			command: 'shareRevoked',
			callback: () => {
				location.reload();
			},
		});
	}

	#handlePasswordRequired(): void
	{
		const saved = this.#getSavedCredentials();
		if (saved?.hash)
		{
			this.#checkPasswordByHash(saved.hash);
		}
		else if (saved?.password)
		{
			this.#checkPassword(saved.password);
		}
		else
		{
			this.#showPasswordPopup();
		}
	}

	#showDialog(
		content: HTMLElement,
		width: number,
		titleNode: HTMLElement,
		descriptionNode: ?HTMLElement = null,
	): void
	{
		const hasPlatformTrap = Popup.shouldUseFocusTrapByDefault();
		let container: HTMLElement | null = null;

		this.#dialog = new Dialog({
			content,
			width,
			borderRadius: 20,
			hasOverlay: true,
			hasCloseButton: false,
			closeByClickOutside: false,
			closeByEsc: false,
			hasVerticalPadding: false,
			hasHorizontalPadding: false,
			events: {
				onShow: () => {
					container = content.closest('[role="dialog"]');
					Dom.attr(container, {
						'aria-labelledby': titleNode.id,
						'aria-describedby': descriptionNode?.id ?? null,
					});
				},
				onAfterShow: () => {
					if (!hasPlatformTrap && container)
					{
						this.#activateFocusTrap(container);
					}
				},
				onHide: () => {
					this.#focusTrap?.destroy();
					this.#focusTrap = null;
				},
				onAfterHide: () => {
					const heading = document.querySelector('#dashboard h1');
					if (heading)
					{
						heading.focus({ preventScroll: true });

						return;
					}

					// A link without a title of the report has no h1: the focus would stay on the body.
					this.#focusLostTo(this.#loaderNode?.querySelector('.biconnector-dashboard__hint_title[tabindex]'));
				},
			},
		});

		this.#dialog.show();
	}

	#activateFocusTrap(container: HTMLElement): void
	{
		this.#focusTrap = new FocusTrap(container, {
			initialFocus: ['[data-autofocus]', 'container'],
			isolateOutside: true,
			restoreFocus: false,
		});

		// The overlay belongs to the dialog: it is not isolated
		const overlay = document.getElementById(`popup-window-overlay-${container.id}`);
		if (overlay)
		{
			Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
		}

		this.#focusTrap.activate();
	}

	#showInstallingOverlay(): void
	{
		if (this.#dialog)
		{
			this.#dialog.hide();
		}

		const title = Loc.getMessage('BICONNECTOR_SHARE_INSTALLING_TITLE');
		const headingLevel = this.#getHintHeadingLevel();

		const container = LoadingHint.create({
			title: `${title}[dots]`,
			renderTitle: (html: string) => Tag.render`
				<div class="biconnector-dashboard__hint_title" role="heading" aria-level="${headingLevel}">${html}</div>
			`,
		});

		const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
		if (hintContainer)
		{
			Dom.clean(hintContainer);
			Dom.append(container, hintContainer);
			LiveAnnouncer.announce(title, 'polite');
		}
	}

	#readState(response): string | null
	{
		const state = response?.errors?.[0]?.customData?.state;

		return Object.values(GuestAccessState).includes(state) ? state : null;
	}

	#resolveState(response): string
	{
		return this.#readState(response) ?? GuestAccessState.ReportUnavailable;
	}

	#showStateHint(state: string): void
	{
		if (state === GuestAccessState.LinkInvalid)
		{
			this.#showLinkInvalidHint();

			return;
		}

		this.#showReportUnavailableHint();
	}

	#showReportUnavailableHint(): void
	{
		const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
		if (!hintContainer)
		{
			return;
		}

		const title = Loc.getMessage('BICONNECTOR_SHARE_UNAVAILABLE_TITLE');
		const headingLevel = this.#getHintHeadingLevel();
		const hint = Tag.render`
			<div class="biconnector-dashboard__hint biconnector-share__hint--error">
				<div class="biconnector-share__error-icon" aria-hidden="true"></div>
				<div
					class="biconnector-dashboard__hint_title"
					role="heading"
					aria-level="${headingLevel}"
					tabindex="-1"
				>
					${title}
				</div>
				<div class="biconnector-dashboard__hint_desc">
					${Loc.getMessage('BICONNECTOR_SHARE_UNAVAILABLE_DESC')}
				</div>
			</div>
		`;

		Dom.clean(hintContainer);
		Dom.append(hint, hintContainer);
		LiveAnnouncer.announce(title, 'polite');
	}

	#showLinkInvalidHint(): void
	{
		const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
		if (!hintContainer)
		{
			return;
		}

		const title = Loc.getMessage('BICONNECTOR_SHARE_LINK_INVALID_TITLE');
		const headingLevel = this.#getHintHeadingLevel();
		const hint = Tag.render`
			<div class="biconnector-dashboard__hint biconnector-share__hint--not-found">
				<div class="biconnector-share__not-found-icon" aria-hidden="true"></div>
				<div class="biconnector-dashboard__hint_title" role="heading" aria-level="${headingLevel}">
					${title}
				</div>
				<div class="biconnector-dashboard__hint_desc">
					${Loc.getMessage('BICONNECTOR_SHARE_LINK_INVALID_DESC')}
				</div>
			</div>
		`;

		Dom.clean(hintContainer);
		Dom.append(hint, hintContainer);
		LiveAnnouncer.announce(title, 'polite');
	}

	// The loader removes only the failed frame: the skeleton is drawn anew to hold the stub of the failure.
	#showEmbedErrorHint(): void
	{
		Dom.clean(this.#loaderNode);
		Dom.removeClass(this.#loaderNode, 'biconnector-dashboard__loader--ready');
		SkeletonRenderer.render(this.#loaderNode);
		this.#hideSkeletonAnimation();

		const hintContainer = this.#loaderNode.querySelector('.biconnector-dashboard__hint_container');
		if (!hintContainer)
		{
			return;
		}

		const title = Loc.getMessage('BICONNECTOR_SHARE_EMBED_ERROR_TITLE');
		const headingLevel = this.#getHintHeadingLevel();
		const hint = Tag.render`
			<div class="biconnector-dashboard__hint">
				<div class="biconnector-dashboard__hint_title" role="heading" aria-level="${headingLevel}">
					${title}
				</div>
				<div class="biconnector-dashboard__hint_desc">
					${Loc.getMessage('BICONNECTOR_SHARE_EMBED_ERROR_DESC')}
				</div>
			</div>
		`;

		Dom.append(hint, hintContainer);
		LiveAnnouncer.announce(title, 'polite');
	}

	#showPasswordPopup(): void
	{
		this.#submitButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SHARE_CONTINUE_BTN'),
			size: ButtonSize.MEDIUM,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			disabled: true,
			onclick: () => {
				this.#submitPassword();
			},
		});
		this.#submitState = 'empty';

		this.#passwordInput = new PasswordInput({
			label: Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_LABEL'),
			placeholder: Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_LABEL'),
			size: InputSize.Md,
			design: InputDesign.Outline,
			onInput: () => {
				this.#setPasswordError('');
				if (this.#submitState === 'waiting')
				{
					return;
				}

				this.#hideLockError();
				this.#setSubmitState(this.#hasPassword() ? 'ready' : 'empty');
			},
		});

		const inputWrapper = this.#passwordInput.render();
		const idPrefix = `biconnector-share-password-${Text.getRandom(8).toLowerCase()}`;

		const labelNode = inputWrapper.querySelector('.ui-system-input-label:not(.--error)');
		if (labelNode)
		{
			// The mark is only seen: aria-required tells a reader the field is required, the name stays the label
			Dom.append(
				Tag.render`<span class="biconnector-share__field-required-mark" aria-hidden="true">${' *'}</span>`,
				labelNode,
			);
			labelNode.id = `${idPrefix}-label`;
		}

		this.#errorNode = inputWrapper.querySelector('.ui-system-input-label.--error');
		if (this.#errorNode)
		{
			this.#errorNode.id = `${idPrefix}-error`;
		}

		this.#passwordField = inputWrapper.querySelector('input');
		if (this.#passwordField)
		{
			Dom.attr(this.#passwordField, {
				'data-autofocus': '',
				'aria-labelledby': labelNode?.id ?? null,
				'aria-required': 'true',
			});
			Event.bind(this.#passwordField, 'keydown', (event: KeyboardEvent) => {
				if (event.key === 'Enter')
				{
					this.#submitPassword();
				}
			});
		}

		const titleNode = Tag.render`
			<div class="biconnector-share__popup-title biconnector-share__popup-title--centered" id="${idPrefix}-title">
				${Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_TITLE')}
			</div>
		`;
		const descriptionNode = Tag.render`
			<div class="biconnector-share__popup-desc biconnector-share__popup-desc--centered" id="${idPrefix}-desc">
				${Loc.getMessage('BICONNECTOR_SHARE_PASSWORD_DESC', { '#BR#': '<br>' })}
			</div>
		`;
		this.#lockErrorNode = Tag.render`
			<div class="biconnector-share__lock-error" id="${idPrefix}-lock" hidden></div>
		`;
		this.#waitingNode = Tag.render`
			<visually-hidden id="${idPrefix}-waiting" hidden>
				${Loc.getMessage('BICONNECTOR_SHARE_CONTINUE_WAITING_ARIA')}
			</visually-hidden>
		`;
		this.#updateFieldDescription();

		const content = Tag.render`
			<div class="biconnector-share__popup biconnector-share__popup--centered">
				<div class="biconnector-share__popup-logo">
					<img class="biconnector-share__popup-logo-img biconnector-share__popup-logo-img--portal" src="${this.#config.portalLogo}" alt="">
					<img class="biconnector-share__popup-logo-img biconnector-share__popup-logo-img--builder" src="${this.#config.biBuilderLogo}" alt="">
				</div>
				<div class="biconnector-share__popup-character"></div>
				${titleNode}
				${descriptionNode}
				${this.#lockErrorNode}
				<div class="biconnector-share__input-wrapper">
					${inputWrapper}
				</div>
				<div class="biconnector-share__popup-footer biconnector-share__popup-footer--centered">
					${this.#submitButton.render()}
				</div>
				${this.#waitingNode}
			</div>
		`;

		this.#showDialog(content, 400, titleNode, descriptionNode);
		this.#passwordField?.focus();
	}

	/**
	 * A focus nobody holds goes to the given node.
	 */
	#focusLostTo(node: ?HTMLElement): void
	{
		const active = document.activeElement;
		if (!active || active === document.body || !active.isConnected)
		{
			this.#moveFocusTo(node);
		}
	}

	/**
	 * The mouse keeps the page as is.
	 */
	#moveFocusTo(node: ?HTMLElement): void
	{
		if (node?.isConnected && FocusMonitor.Instance.getLastInputModality() !== 'pointer')
		{
			node.focus({ preventScroll: true });
		}
	}

	#hasPassword(): boolean
	{
		return this.#passwordInput.getValue().length > 0;
	}

	// The button stays focusable while it waits or is locked: a native disabled would drop the focus on body.
	#setSubmitState(state: SubmitState): void
	{
		this.#submitState = state;

		const button = this.#submitButton;
		if (state === 'empty')
		{
			button.setDisabled(true);
			Dom.attr(button.getContainer(), { 'aria-disabled': null, 'aria-describedby': null });

			return;
		}

		button.setDisabled(false);
		Dom.removeClass(button.getContainer(), ButtonState.DISABLED);

		let description = null;
		if (state === 'waiting')
		{
			button.setState(ButtonState.WAITING);
			description = this.#waitingNode.id;
		}
		else if (state === 'locked')
		{
			button.setState(ButtonState.DISABLED);
			description = this.#lockErrorNode.id;
		}

		Dom.attr(button.getContainer(), {
			'aria-disabled': state === 'ready' ? null : 'true',
			'aria-describedby': description,
		});
	}

	#updateFieldDescription(): void
	{
		if (!this.#passwordField)
		{
			return;
		}

		const ids = [this.#errorNode?.id];
		if (this.#lockErrorNode && !this.#lockErrorNode.hidden)
		{
			ids.push(this.#lockErrorNode.id);
		}

		const description = ids.filter(Boolean).join(' ');
		Dom.attr(this.#passwordField, 'aria-describedby', description === '' ? null : description);
	}

	#setPasswordError(message: string): void
	{
		this.#passwordInput.setError(message);
		Dom.attr(this.#passwordField, 'aria-invalid', message === '' ? null : 'true');
	}

	#showLockError(message: string): void
	{
		if (this.#lockErrorNode)
		{
			this.#lockErrorNode.textContent = message;
			this.#lockErrorNode.hidden = false;
			this.#updateFieldDescription();
		}
	}

	#hideLockError(): void
	{
		if (this.#lockErrorNode)
		{
			this.#lockErrorNode.hidden = true;
			this.#updateFieldDescription();
		}
	}

	#submitPassword(): void
	{
		if (this.#submitState !== 'ready' || !this.#hasPassword())
		{
			return;
		}

		this.#setSubmitState('waiting');
		const password = this.#passwordInput.getValue();

		this.#checkPassword(password)
			.then(() => {
				if (this.#dialog)
				{
					this.#dialog.hide();
				}
			})
			.catch((response) => {
				const errorCode = response?.errors?.[0]?.code;
				// The field may have been cleared while the password was checked
				const stateAfterAnswer = this.#hasPassword() ? 'ready' : 'empty';
				if (errorCode === 'WRONG_PASSWORD')
				{
					const isFocusOnButton = this.#submitButton.getContainer().contains(document.activeElement);
					this.#setSubmitState(stateAfterAnswer);
					// A field cleared while waiting leaves the button natively disabled, and the focus on it is lost.
					if (stateAfterAnswer === 'empty' && isFocusOnButton)
					{
						this.#moveFocusTo(this.#passwordField);
					}
					this.#sendAnalytics('wrong_password');
					const message = Loc.getMessage('BICONNECTOR_SHARE_WRONG_PASSWORD');
					this.#setPasswordError(message);
					LiveAnnouncer.announce(message, 'polite');
				}
				else if (errorCode === 'LOGIN_LOCKED')
				{
					const minutes = response?.errors?.[0]?.customData?.minutes ?? 5;
					const message = Loc.getMessage('BICONNECTOR_SHARE_LOGIN_LOCKED').replace('#MINUTES#', minutes);
					this.#showLockError(message);
					this.#setSubmitState('locked');
					LiveAnnouncer.announce(message, 'polite');
				}
				else
				{
					this.#setSubmitState(stateAfterAnswer);
					this.#sendAnalytics('access_blocked');
					if (this.#dialog)
					{
						this.#dialog.hide();
					}
					this.#showStateHint(this.#resolveState(response));
				}
			});
	}

	#checkPassword(password: string): Promise
	{
		return ajax.runComponentAction(
			'bitrix:biconnector.apachesuperset.dashboard.share',
			'checkPassword',
			{
				mode: 'ajax',
				data: {
					token: this.#config.token,
					password,
				},
			},
		)
			.then(async (response) => {
				await this.#savePasswordHash(password);

				if (response.data.status === 'INSTALLING')
				{
					this.#config.dashboardId = response.data.dashboardId;
					this.#handleInstalling(response.data.poll);

					return response;
				}

				this.#sendAnalytics('login_successful');
				this.#embedDashboard(
					response.data.embeddedParams,
					response.data.lockedExternalFilters,
					response.data.urlParams,
				);

				return response;
			});
	}

	#checkPasswordByHash(passwordHash: string): void
	{
		ajax.runComponentAction(
			'bitrix:biconnector.apachesuperset.dashboard.share',
			'checkPassword',
			{
				mode: 'ajax',
				data: {
					token: this.#config.token,
					passwordHash,
				},
			},
		)
			.then((response) => {
				if (response.data.status === 'INSTALLING')
				{
					this.#config.dashboardId = response.data.dashboardId;
					this.#handleInstalling(response.data.poll);

					return;
				}

				this.#sendAnalytics('login_successful');
				this.#embedDashboard(
					response.data.embeddedParams,
					response.data.lockedExternalFilters,
					response.data.urlParams,
				);
			})
			.catch((response) => {
				this.#removeSavedPasswordHash();

				const errorCode = response?.errors?.[0]?.code;
				if (errorCode === 'WRONG_PASSWORD' || errorCode === 'LOGIN_LOCKED')
				{
					this.#showPasswordPopup();
				}
				else
				{
					this.#showStateHint(this.#resolveState(response));
				}
			});
	}

	#embedDashboard(embeddedParams, lockedExternalFilters?: Object, urlParams?: Object): void
	{
		Dom.clean(this.#loaderNode);

		const iframeContainer = Tag.render`
			<div class="dashboard-iframe"></div>
		`;
		Dom.append(iframeContainer, this.#loaderNode);
		Dom.addClass(this.#loaderNode, 'biconnector-dashboard__loader--ready');

		const loader = new ApacheSupersetEmbeddedLoader({
			id: embeddedParams.uuid,
			supersetDomain: embeddedParams.supersetDomain,
			mountPoint: iframeContainer,
			fetchGuestToken: embeddedParams.guestToken,
			title: this.#config.dashboardTitle,
			debug: false,
			dashboardUiConfig: {
				hideTitle: true,
				hideTab: true,
				hideChartControls: true,
				filters: {
					expanded: true,
					visible: true,
					nativeFilters: embeddedParams.nativeFilters || undefined,
				},
				urlParams: urlParams ?? {},
			},
			onTokenExpired: () => {
				return ajax.runComponentAction(
					'bitrix:biconnector.apachesuperset.dashboard.share',
					'refreshShareToken',
					{
						mode: 'ajax',
						data: {
							token: this.#config.token,
							passwordHash: this.#getSavedCredentials()?.hash ?? '',
							password: this.#getSavedCredentials()?.password ?? '',
						},
					},
				).then((response) => response.data.guestToken);
			},
		});

		loader.embedDashboard()
			.then(() => {
				// Always signal shared mode to lock all external filters.
				// Even with empty object, this sets isLocked=true in Superset,
				// ensuring external filters are never interactive for shared links.
				loader.setLockedExternalFilters(lockedExternalFilters ?? {});
			})
			.catch(() => {
				this.#showEmbedErrorHint();
			})
		;
	}
}
