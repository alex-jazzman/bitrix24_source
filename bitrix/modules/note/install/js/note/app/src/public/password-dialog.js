import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Input, InputDesign, InputSize, PasswordInput } from 'ui.system.input';

import { NoteThemeContext } from 'note.ui.theme-context';
import { getNoteClient } from 'note.client';

import { showAccessDeniedDialog } from './access-denied-dialog';
// The refusal codes and the confirming action name live in one place for the whole circuit.
// The window is interested in exactly two of the three codes: "the password is wrong or a
// captcha is now required" and "this link gives nothing at all any more".
import { ACCESS_DENIED_CODE, CONFIRM_ACTION, PASSWORD_REQUIRED_CODE } from './public-refusals';

// The application is mounted always: the panel is a half-empty skeleton with no real data (the mount
// payload carries no names and no titles until the password is confirmed), the content area is empty, and
// this window stands over it. That is an invariant and not a matter of looks - with the data in place the
// window would be standing over an already unfolded table of contents.
//
// The window is also re-opened over what has already been read when the confirmation is lost: an
// anonymous session breaking off is a normal event, not a failure. The theme and the panel state
// survive it because they live in the browser and not on the portal.

const CAPTCHA_IMAGE_URL = '/bitrix/tools/captcha.php?captcha_sid=';
const DIALOG_WIDTH = 420;
const PASSWORD_ERROR_ID = 'note-public-password-error';

// The answer to a miss reports the captcha for the NEXT attempt, not for the one just
// refused, so the field appears exactly when it becomes needed and the client asks nothing extra.
// The threshold and the lifetime of the counter are known to the server alone; the client only reads
// the verdict out of the refusal.
function readCaptchaVerdict(error: Object): { required: boolean, code: string }
{
	const sources = [];
	const errors = error?.response?.errors;
	if (Array.isArray(errors))
	{
		errors.forEach((item) => {
			if (Type.isPlainObject(item))
			{
				sources.push(item, item.customData);
			}
		});
	}

	sources.push(error?.response?.data);

	const carrier = sources.find((source) => Type.isPlainObject(source) && 'captchaRequired' in source);
	if (!carrier)
	{
		return { required: false, code: '' };
	}

	return {
		required: carrier.captchaRequired === true,
		code: Type.isStringFilled(carrier.captchaCode) ? carrier.captchaCode : '',
	};
}

// The error node of `ui.system.input` carries neither a test id nor an id of its own. The test id
// keeps the outside check on the message the visitor really sees - the one inside the field - and
// the id is what lets the field point at that message; `role="alert"` makes it spoken as it appears.
function prepareFieldError(field: HTMLElement, id: string): void
{
	const errorNode = field.querySelector('.ui-system-input-label.--error');
	if (errorNode)
	{
		Dom.attr(errorNode, { id, 'data-testid': id, role: 'alert' });
	}
}

export class PasswordDialog
{
	#onConfirmed: () => void;
	#onDenied: () => void;
	#dialog: Object | null = null;
	#nodes: Object | null = null;
	#passwordInput: PasswordInput | null = null;
	#captchaInput: Input | null = null;
	#submit: Button | null = null;
	#captchaCode: string = '';
	#isSending: boolean = false;
	#passwordNode: HTMLInputElement | null = null;

	constructor(
		{ onConfirmed, onDenied }: { onConfirmed: () => void, onDenied?: () => void },
	)
	{
		this.#onConfirmed = Type.isFunction(onConfirmed) ? onConfirmed : () => {};

		// The end of the road: the link died while the visitor was typing. Told outwards so the
		// requests waiting for a confirmation stop waiting instead of hanging behind a dead window.
		this.#onDenied = Type.isFunction(onDenied) ? onDenied : () => {};
	}

	isOpen(): boolean
	{
		return this.#dialog !== null;
	}

	open(): void
	{
		if (this.#dialog)
		{
			return;
		}

		const nodes = this.#render();
		this.#submit = new Button({
			text: Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_SUBMIT') || '',
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: { testid: 'note-public-password-submit' },
			onclick: () => {
				void this.#confirm();
			},
		});

		// Every way out of the window is closed, exactly as in the access-denied one and for the same
		// reason: behind it there is nothing to use. At the mount the shell is an empty skeleton, and
		// when the window comes back mid-reading the confirmation is already gone - the pages still on
		// the screen load nothing and every click ends in a refusal. A dismissible window turned that
		// into an interface that looks alive and answers nothing. The browser itself is untouched: the
		// address bar, the back button and the tab stay in the visitor's hands.
		this.#dialog = new Dialog({
			title: Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_TITLE') || '',
			content: nodes.root,
			hasOverlay: true,
			overlay: true,
			width: DIALOG_WIDTH,
			hasCloseButton: false,
			closeByEsc: false,
			closeByClickOutside: false,
			centerButtons: [this.#submit],
		});

		this.#nodes = nodes;
		// The theme class lands on the whole `.popup-window`, so the fields inside it follow the
		// context along with the rest of the window.
		NoteThemeContext.themeDialog(this.#dialog, nodes.root);
		this.#dialog.show();

		// `ui.system.dialog` shows the title but leaves the window itself unnamed; the name is put on
		// the container the same way the sharing popup does it.
		const container = nodes.root.closest('.popup-window');
		if (container)
		{
			Dom.attr(container, 'aria-label', Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_TITLE') || '');
		}

		setTimeout(() => {
			this.#passwordInput?.focus();
		}, 0);
	}

	close(): void
	{
		if (!this.#dialog)
		{
			return;
		}

		this.#dialog.hide();
		this.#dialog = null;
		this.#passwordInput?.destroy();
		this.#captchaInput?.destroy();
		this.#passwordInput = null;
		this.#captchaInput = null;
		this.#submit = null;
		this.#nodes = null;
		this.#passwordNode = null;
		this.#captchaCode = '';
		this.#isSending = false;
	}

	#render(): Object
	{
		// The eye is wanted here, unlike in the sharing popup: the visitor types the password by hand
		// from whatever he was given and has to be able to check himself.
		this.#passwordInput = new PasswordInput({
			placeholder: Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_PLACEHOLDER') || '',
			ariaLabel: Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_PLACEHOLDER') || '',
			size: InputSize.Lg,
			design: InputDesign.Grey,
			dataTestId: 'note-public-password-input',
			onInput: () => {
				this.#clearErrors();
			},
		});

		this.#captchaInput = new Input({
			placeholder: Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_PLACEHOLDER') || '',
			ariaLabel: Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_PLACEHOLDER') || '',
			size: InputSize.Lg,
			design: InputDesign.Grey,
			stretched: true,
			dataTestId: 'note-public-captcha-input',
			onInput: () => {
				this.#clearErrors();
			},
		});

		const passwordField = Tag.render`
			<div class="note-public-password-field">${this.#passwordInput.render()}</div>
		`;
		prepareFieldError(passwordField, PASSWORD_ERROR_ID);

		// The field of `ui.system.input` takes neither an autofill hint nor a validity state through
		// its options, so both are put on the control itself.
		this.#passwordNode = passwordField.querySelector('.ui-system-input-value');
		if (this.#passwordNode)
		{
			Dom.attr(this.#passwordNode, {
				autocomplete: 'current-password',
				'aria-describedby': PASSWORD_ERROR_ID,
			});
		}

		const captchaImage = Tag.render`
			<img class="note-public-captcha-image" alt="${Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_IMAGE_ALT') || ''}" />
		`;
		const captchaBlock = Tag.render`
			<div class="note-public-password-captcha" data-testid="note-public-password-captcha">
				${captchaImage}
				${this.#captchaInput.render()}
			</div>
		`;
		// The line under the window is left for what the field cannot carry: a failure to check the
		// password at all, not a wrong password.
		const notice = Tag.render`
			<div class="note-public-password-notice" role="alert" data-testid="note-public-password-notice"></div>
		`;
		const root = Tag.render`
			<div class="note-public-password-dialog" data-testid="note-public-password-dialog">
				<div class="note-public-password-hint" data-testid="note-public-password-hint">
					${Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_HINT') || ''}
				</div>
				${passwordField}
				${captchaBlock}
				${notice}
			</div>
		`;

		Dom.style(captchaBlock, 'display', 'none');
		Dom.style(notice, 'display', 'none');

		Event.bind(root, 'keydown', (event) => {
			// Only from the fields themselves: the eye and the other buttons answer Enter with a click
			// of their own.
			if (event.key === 'Enter' && event.target?.tagName === 'INPUT')
			{
				void this.#confirm();
			}
		});

		return { root, passwordField, captchaBlock, captchaImage, notice };
	}

	async #confirm(): Promise<void>
	{
		if (!this.#nodes || this.#isSending)
		{
			return;
		}

		const password = String(this.#passwordInput?.getValue() || '');
		if (password === '')
		{
			this.#showFieldError(Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_EMPTY') || '');

			return;
		}

		// The password goes nowhere but into this action: it is not written into the state, not put
		// into the browser storage and not repeated in any other request. The token of the link is
		// not passed here either - the client adds the scope to every public action itself.
		const data: Object = { password };
		if (this.#captchaCode !== '')
		{
			data.captchaCode = this.#captchaCode;
			data.captchaWord = String(this.#captchaInput?.getValue() || '');
		}

		this.#setSending(true);
		try
		{
			await getNoteClient().run(CONFIRM_ACTION, data);
		}
		catch (error)
		{
			this.#setSending(false);
			this.#handleRefusal(error);

			return;
		}

		this.#setSending(false);

		// The window only reports the success outwards: filling the shell is owned by the application
		// root, and the window loads no data of its own.
		this.close();
		this.#onConfirmed();
	}

	#handleRefusal(error: Object): void
	{
		const codes = Array.isArray(error?.codes) ? error.codes : [];

		if (codes.includes(ACCESS_DENIED_CODE))
		{
			this.close();
			showAccessDeniedDialog();
			this.#onDenied();

			return;
		}

		if (!codes.includes(PASSWORD_REQUIRED_CODE))
		{
			// Not a verdict on what was typed: the check itself did not happen, so the message stands
			// beside the form and not under the field.
			this.#showNotice(Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_FAILED') || '');

			return;
		}

		this.#showNotice('');
		this.#showFieldError(Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_WRONG') || '');
		this.#applyCaptchaVerdict(readCaptchaVerdict(error));
	}

	#applyCaptchaVerdict({ required, code }: { required: boolean, code: string }): void
	{
		if (!this.#nodes)
		{
			return;
		}

		if (!required)
		{
			this.#hideCaptcha();

			return;
		}

		if (code === '')
		{
			// The check is demanded but its picture was not issued, so there is nothing to type. The
			// visitor is told the check did not happen instead of being blamed for the password.
			this.#hideCaptcha();
			this.#showFieldError('');
			this.#showNotice(Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_FAILED') || '');

			return;
		}

		const wasHidden = this.#captchaCode === '';

		this.#captchaCode = code;
		this.#captchaInput?.setValue('');
		this.#nodes.captchaImage.setAttribute('src', CAPTCHA_IMAGE_URL + encodeURIComponent(code));
		Dom.style(this.#nodes.captchaBlock, 'display', '');

		// The block appears in answer to a refusal, far from the focus, so its arrival is spoken.
		if (wasHidden)
		{
			LiveAnnouncer.announce(Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_APPEARED') || '');
		}
	}

	#hideCaptcha(): void
	{
		this.#captchaCode = '';
		this.#captchaInput?.setValue('');
		Dom.style(this.#nodes.captchaBlock, 'display', 'none');
	}

	// The button carries the whole state of the request: while it waits, it neither reacts nor looks
	// ready to be pressed again.
	#setSending(isSending: boolean): void
	{
		this.#isSending = isSending;
		this.#submit?.setWaiting(isSending);
	}

	#showFieldError(text: string): void
	{
		this.#passwordInput?.setError(text);

		if (this.#passwordNode)
		{
			Dom.attr(this.#passwordNode, 'aria-invalid', text === '' ? null : 'true');
		}
	}

	#showNotice(text: string): void
	{
		if (!this.#nodes)
		{
			return;
		}

		this.#nodes.notice.textContent = text;
		Dom.style(this.#nodes.notice, 'display', text === '' ? 'none' : '');
	}

	#clearErrors(): void
	{
		this.#showFieldError('');
		this.#showNotice('');
	}
}
