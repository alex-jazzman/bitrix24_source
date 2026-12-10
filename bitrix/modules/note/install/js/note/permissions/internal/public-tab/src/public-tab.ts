import { Dom, Event, Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
// The selection based copy of the kernel, the fallback for a portal served over http where the
// asynchronous clipboard is unavailable. Imported for the side effect: the extension only puts
// BX.clipboard in place.
import 'clipboard';
import { createUtcDate, DatePicker, DatePickerEvent } from 'ui.date-picker';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Position as NotificationPosition } from 'ui.notification';
import { Switcher, SwitcherSize } from 'ui.switcher';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { TextMd, TextSm } from 'ui.system.typography.vue';
import { type Component, defineComponent, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { mapActions, mapState } from 'ui.vue3.pinia';
import { notify as notifyMessage, notifyError as notifyFailure } from 'note.ui.notify';
import { NOTE_DATE_PICKER_POPUP_CLASS, NoteThemeContext } from 'note.ui.theme-context';

import { PasswordDraftMode } from './const';
import { LoadExternalAccess } from './feature/load-external-access/load-external-access';
import { ToggleExternalAccess } from './feature/toggle-external-access/toggle-external-access';
import { WriteExternalAccess } from './feature/write-external-access/write-external-access';
import { useNoteExternalAccessStore } from './model/external-access';

import './public-tab.css';

// The server keeps a stored password to itself, so the field of a link that has one stands empty.
// The mask stands in the placeholder, where it cannot be mistaken for the password itself.
const PASSWORD_MASK = '••••••••';

const PASSWORD_LENGTH = 12;
// Neither 0/O nor 1/l/I: a password that has to be read off the screen and typed elsewhere.
const PASSWORD_CHARSET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const NOTIFICATION_HIDE_DELAY = 3000;

// A node keeps its key handler as long as it lives: the cross is drawn anew whenever the value
// behind it appears or goes, and every render would otherwise leave another handler on it.
const keyboardButtons: WeakSet<HTMLElement> = new WeakSet();

// The switch of ui.switcher is a bare span with no name of its own; the label beside it becomes one.
const TOGGLE_LABEL_ID = 'note-public-tab-toggle-label';

// The refusal under the term field is drawn by ui.system.input as an ordinary label; the field has
// to point at it for a screen reader to read the two together.
const EXPIRES_ERROR_ID = 'note-public-tab-expires-error';

type Notifier = (params: { content: string, position: string, autoHideDelay: number }) => void;

type PublicTabData = {
	switcher: Switcher | null,
	datePicker: DatePicker | null,
};

/**
 * The public tab of the settings window. Every control of it writes itself, so the window is told
 * only of the wait, of the busy panel and of the right to manage the link being gone; the type is
 * kept plain so the foreign components of the template do not leak into the surface of the
 * extension.
 */
export const NotePublicTab: Component = defineComponent({
	name: 'NotePublicTab',
	components: { BIcon, BInput, TextMd, TextSm, UiButton },
	props: {
		collectionId: {
			type: Number,
			required: true,
		},
	},
	emits: ['update:loading', 'update:busy', 'close'],
	expose: ['copy', 'flush'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, InputDesign, InputSize, Outline, TOGGLE_LABEL_ID };
	},
	data(): PublicTabData
	{
		return {
			switcher: null,
			datePicker: null,
		};
	},
	computed: {
		...mapState(useNoteExternalAccessStore, [
			'confirmed',
			'draft',
			'isLoading',
			'isToggling',
			'loadError',
			'expiresError',
			'canCopy',
			'isDirty',
		]),

		// The switch is applied on the gesture, so what it shows is what the server confirmed.
		isEnabled(): boolean
		{
			return this.confirmed.isEnabled;
		},
		/**
		 * Reading the link and switching it are both waits of the tab, but they are not worth the
		 * same spinner: the two reports in `watch` tell them apart.
		 */
		isBusy(): boolean
		{
			return this.isLoading || this.isToggling;
		},
		/**
		 * The button that copies the address stands under the card of the tab. A switch under way
		 * leaves it where it is and only takes the press away: the tab under it does not move either.
		 */
		canPressCopy(): boolean
		{
			return this.canCopy && !this.isToggling;
		},
		/**
		 * A live region that appears together with its words is not read: this one is in place from
		 * the first render and only its text changes, which is what a screen reader answers to.
		 */
		liveMessage(): string
		{
			return this.loadError ?? this.expiresErrorText;
		},
		leadText(): string
		{
			return this.isEnabled
				? this.loc('NOTE_SHARE_POPUP_TOGGLE_HINT_ON')
				: this.loc('NOTE_SHARE_POPUP_TOGGLE_HINT_OFF');
		},

		expiresAt(): string | null
		{
			return this.draft.expiresAt;
		},
		expiresText(): string
		{
			return this.formatDate(this.expiresAt);
		},
		// A term already gone is a state of the link, and a refusal of the server is the more recent
		// news of the two: it takes the place under the field.
		expiresErrorText(): string
		{
			if (this.expiresError !== null)
			{
				return this.expiresError;
			}

			return this.isExpired ? this.loc('NOTE_SHARE_POPUP_EXPIRES_EXPIRED') : '';
		},
		isExpired(): boolean
		{
			const expiresAt = this.confirmed.expiresAt;

			return this.confirmed.isEnabled
				&& Type.isStringFilled(expiresAt)
				&& expiresAt < this.todayYmd();
		},

		passwordValue(): string
		{
			return this.draft.password.value;
		},
		/**
		 * The cross is what takes the password off the link, so a field with nothing behind it has
		 * nothing for the cross to do. The server never hands a stored password back, so a link that
		 * has one is a field left empty and untouched.
		 */
		hasPasswordToClear(): boolean
		{
			if (this.passwordValue !== '')
			{
				return true;
			}

			return this.draft.password.mode === PasswordDraftMode.Untouched && this.confirmed.hasPassword;
		},
		/**
		 * The server never hands a stored password back, so the field of a link that has one is
		 * empty — and empty reads as "no password", the opposite of the truth. The mask says the
		 * password is there without pretending to be it: it is a placeholder, so it disappears the
		 * moment anything is typed.
		 */
		passwordPlaceholder(): string
		{
			const hasStoredPassword = this.passwordValue === '' && this.hasPasswordToClear;

			return hasStoredPassword ? PASSWORD_MASK : this.loc('NOTE_SHARE_POPUP_PASSWORD_PLACEHOLDER');
		},
	},
	watch: {
		// The answer of the server moves the switch, and the widget is outside the reactive tree.
		isEnabled(): void
		{
			this.syncSwitcher();
		},
		expiresAt(value: string | null): void
		{
			this.showInCalendar(value);
		},
		// The spinner of the window takes the panel off the screen, which is right only while the tab
		// is still on its way: its bundle, then the request it sends as soon as it is mounted. A
		// switch waits inside a tab already read, so it is reported apart and hides nothing.
		isLoading(value: boolean, previous: boolean): void
		{
			this.$emit('update:loading', value);

			// The settings taking the place of the wait are a change nothing else puts into words.
			if (previous && !value && this.loadError === null)
			{
				LiveAnnouncer.announce(this.loc('NOTE_SHARE_POPUP_LOADED'));
			}
		},
		// Every wait of the tab, a switch included, is a busy panel for whoever reads it aloud.
		isBusy(value: boolean): void
		{
			this.$emit('update:busy', value);
		},
	},
	created(): void
	{
		void LoadExternalAccess.execute(this.collectionId);
	},
	mounted(): void
	{
		this.createSwitcher();
		this.createDatePicker();
		this.restoreFieldA11y();
	},
	// The cross appears and disappears with the value behind it, so every render brings a node that
	// has to be named again.
	updated(): void
	{
		this.restoreFieldA11y();
	},
	beforeUnmount(): void
	{
		// A term already chosen must not die with the window. A password typed and left in the field
		// is a gesture never finished — closing the window is not the end of typing — and it goes
		// nowhere.
		void WriteExternalAccess.flush();

		this.switcher?.destroy();
		this.switcher = null;
		this.datePicker?.destroy?.();
		this.datePicker = null;
	},
	methods: {
		...mapActions(useNoteExternalAccessStore, ['setExpiresAt', 'setPassword']),

		/**
		 * The words of a refused write are said by `WriteExternalAccess` itself — a write begun by a
		 * pause can outlive this component. What is left here is the one refusal the tab has to act
		 * on: the right to manage the link is gone and the window has nothing more to show.
		 */
		reportWrite(): void
		{
			if (useNoteExternalAccessStore().closeRequested)
			{
				this.$emit('close');
			}
		},

		createSwitcher(): void
		{
			const switcher = markRaw(new Switcher({
				checked: this.isEnabled,
				useAirDesign: true,
				size: SwitcherSize.medium,
				handlers: {
					toggled: this.handleToggled,
				},
			}));
			this.switcher = switcher;

			// ui.switcher paints its knob as a bare span: no role, no tab stop, nothing a screen
			// reader can name or a keyboard can reach. Its click handler stays the only place the
			// state changes — Enter and Space are forwarded to it.
			const node: HTMLElement = switcher.getNode();
			Dom.attr(node, {
				role: 'switch',
				tabindex: '0',
				'aria-labelledby': TOGGLE_LABEL_ID,
			});
			Event.bind(node, 'keydown', this.handleSwitcherKeydown);
			this.syncSwitcherState();

			switcher.renderTo(this.$refs.switcherHolder as HTMLElement);
		},

		createDatePicker(): void
		{
			const datePicker = markRaw(new DatePicker({
				targetNode: this.$refs.expiresField as HTMLElement,
				selectionMode: 'single',
				// The server refuses a day already gone, and a calendar that offers one turns an
				// ordinary click into a refusal the moderator has to read.
				minDate: this.todayUtc(),
				popupOptions: {
					// The calendar paints itself off legacy tokens that never flip with the
					// design-system context; the class brings the module's dark-theme repaint of it.
					className: NOTE_DATE_PICKER_POPUP_CLASS,
				},
			}));
			this.datePicker = datePicker;
			datePicker.subscribe(DatePickerEvent.SELECT, this.handleDateSelected);

			this.showInCalendar(this.expiresAt);
		},

		/**
		 * The switch is applied at once, without the Save button: the request carries `isEnabled` and
		 * nothing else, and the answer is what the tab then shows.
		 */
		async handleToggled(): Promise<void>
		{
			const isEnabled = this.switcher?.isChecked() === true;
			this.syncSwitcherState();

			const store = useNoteExternalAccessStore();
			const [error, state] = await ToggleExternalAccess.execute(isEnabled);

			// A refusal and a second gesture over a switch already in flight both leave the link as
			// the server has it: the widget goes back to that.
			this.syncSwitcher();

			if (error !== null)
			{
				this.notifyError(store.saveError ?? '');

				if (store.closeRequested)
				{
					this.$emit('close');
				}

				return;
			}

			if (state !== null)
			{
				LiveAnnouncer.announce(this.loc(
					state.isEnabled ? 'NOTE_SHARE_POPUP_ENABLED' : 'NOTE_SHARE_POPUP_DISABLED',
				));
			}
		},

		handleSwitcherKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			// Space scrolls the page and Enter would reach the dialog underneath.
			event.preventDefault();
			this.switcher?.toggle();
		},

		/** Puts the widget back onto the state of the link; it lives outside the reactive tree. */
		syncSwitcher(): void
		{
			this.switcher?.check(this.isEnabled, false);
			this.syncSwitcherState();
		},

		syncSwitcherState(): void
		{
			const node = this.switcher?.getNode();
			if (node)
			{
				Dom.attr(node, 'aria-checked', this.switcher?.isChecked() ? 'true' : 'false');
			}
		},

		/**
		 * ui.system.input draws the clear cross and the leading icon as bare BIcon nodes: no role,
		 * no name, no tab stop — unlike the copy and password buttons it renders beside them. Until
		 * the component names them itself, the tab puts that back from outside; temporary.
		 */
		restoreFieldA11y(): void
		{
			const expires = this.$refs.expiresField as HTMLElement | undefined;
			const password = this.$refs.passwordField as HTMLElement | undefined;

			if (expires)
			{
				// A clickable field blurs itself the moment it takes focus, and a tab stop that
				// throws the focus to the body sends ui.a11y hunting for it across the window. The
				// two controls of the field are what is left in the tab order.
				const value = expires.querySelector<HTMLElement>('.ui-system-input-value');
				Dom.attr(value, 'tabindex', '-1');

				const hasError = this.expiresErrorText !== '';
				const errorLabel = expires.querySelector<HTMLElement>('.ui-system-input-label.--error');
				Dom.attr(errorLabel, 'id', EXPIRES_ERROR_ID);
				Dom.attr(value, {
					'aria-invalid': hasError ? 'true' : null,
					'aria-describedby': hasError ? EXPIRES_ERROR_ID : null,
				});

				const icon = expires.querySelector<HTMLElement>('.ui-system-input-icon');
				this.makeKeyboardButton(icon, this.loc('NOTE_SHARE_POPUP_EXPIRES_OPEN'), this.handleExpiresClick);
				// The calendar of ui.date-picker takes the focus onto the current day by itself, so
				// from here on the keyboard is in the widget's hands.
				Dom.attr(icon, 'aria-haspopup', 'dialog');

				this.makeKeyboardButton(
					expires.querySelector<HTMLElement>('.ui-system-input-cross'),
					this.loc('NOTE_SHARE_POPUP_EXPIRES_CLEAR'),
				);
			}

			if (password)
			{
				this.makeKeyboardButton(
					password.querySelector<HTMLElement>('.ui-system-input-cross'),
					this.loc('NOTE_SHARE_POPUP_PASSWORD_CLEAR'),
				);
			}
		},

		/**
		 * Without an action of its own the node is simply clicked: the handler the component has
		 * already bound to it is the single place that knows what the icon means here.
		 */
		makeKeyboardButton(node: HTMLElement | null, label: string, action?: () => void): void
		{
			if (node === null)
			{
				return;
			}

			Dom.attr(node, { role: 'button', tabindex: '0', 'aria-label': label });

			if (keyboardButtons.has(node))
			{
				return;
			}

			keyboardButtons.add(node);
			Event.bind(node, 'keydown', (event: KeyboardEvent) => {
				if (event.key !== 'Enter' && event.key !== ' ')
				{
					return;
				}

				// Space scrolls the page and Enter would reach the dialog underneath.
				event.preventDefault();

				if (action === undefined)
				{
					node.click();

					return;
				}

				action();
			});
		},

		handleExpiresClick(): void
		{
			const datePicker = this.datePicker;
			if (!datePicker)
			{
				return;
			}

			// The window outlives midnight on a page nobody reloaded, and the floor of the calendar
			// has to be the today of the moment it is opened.
			datePicker.setMinDate(this.todayUtc());

			const popup = datePicker.getPopup();
			popup.setBindElement(this.$refs.expiresField as HTMLElement);
			// The popup lives outside the window, so it inherits nothing from it: the context class
			// has to be put on it every time, the theme may have been switched meanwhile.
			popup.setDesignSystemContext(NoteThemeContext.getDesignSystemContext());
			datePicker.show();
		},

		handleDateSelected(event: BaseEvent<{ date?: Date }>): void
		{
			const date: Date | null = event.getData()?.date ?? null;
			if (!date)
			{
				return;
			}

			// DatePicker keeps the selected day in UTC components.
			const ymd = this.toYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
			this.setExpiresAt(ymd);
			// A calendar is clicked through: a moderator hunting for the right month leaves days
			// behind on the way to it, and the pause is what keeps those out of the server.
			WriteExternalAccess.deferred('expiresAt', ymd);
		},

		// The cross is not typing but a switch of its own, so it goes without waiting out a pause.
		async handleExpiresClear(): Promise<void>
		{
			this.setExpiresAt(null);
			await WriteExternalAccess.now('expiresAt', null);
			this.reportWrite();
		},

		// A generated password is not typed but handed over whole, so there is nothing left to finish.
		async handlePasswordGenerate(): Promise<void>
		{
			this.setPassword(this.generatePassword());
			await WriteExternalAccess.now('password', this.passwordValue);
			this.reportWrite();
		},

		/**
		 * A password is never written on a pause: half of one must not reach the server. What ends
		 * the gesture is the field being left or Enter pressed in it — until then the typed value
		 * lives on the screen and nowhere else.
		 */
		async handlePasswordSave(): Promise<void>
		{
			if (!this.isDirty)
			{
				return;
			}

			await WriteExternalAccess.now('password', this.passwordValue);
			this.reportWrite();
		},

		// Taking the password off is a switch as well, and needs no confirmation of its own.
		async handlePasswordClear(): Promise<void>
		{
			this.setPassword('');
			await WriteExternalAccess.now('password', '');
			this.reportWrite();
		},

		/**
		 * The window cuts the pause short before it takes the tab away: a term already chosen must
		 * not die with the window. A typed password left in the field is a gesture never finished,
		 * and it goes nowhere.
		 */
		flush(): Promise<void>
		{
			return WriteExternalAccess.flush();
		},

		async copy(): Promise<void>
		{
			// A link with no address yet has nothing to hand out, and the button over it is disabled:
			// there is nothing here to put into words.
			if (!this.canCopy)
			{
				return;
			}

			const isCopied = await this.copyToClipboard(String(this.confirmed.url));

			if (isCopied)
			{
				this.notify(this.loc('NOTE_SHARE_POPUP_COPIED'));

				return;
			}

			this.notifyError(this.loc('NOTE_SHARE_POPUP_COPY_FAILED'));
		},

		/**
		 * The asynchronous clipboard lives in a secure context only: a portal opened over http — a
		 * development stand among them — either has no `navigator.clipboard` at all or refuses the
		 * write, and the selection based copy of the core is what is left there.
		 */
		async copyToClipboard(url: string): Promise<boolean>
		{
			try
			{
				await navigator.clipboard.writeText(url);

				return true;
			}
			catch
			{
				// `clipboard` of the kernel is attached to the global BX without being declared on it.
				const legacyClipboard = (BX as { clipboard?: { copy: (text: string) => boolean } }).clipboard;

				return legacyClipboard?.copy(url) === true;
			}
		},

		// The toast is seen and never heard, so the words of the tab go through `note.ui.notify`: the
		// balloon is drawn as before and the live region of `ui.a11y` gets the same text.
		notify(content: string): void
		{
			this.showNotification(content, notifyMessage);
		},

		// A refusal interrupts: the reader is waiting for the outcome of what they just did.
		notifyError(content: string): void
		{
			this.showNotification(content, notifyFailure);
		},

		showNotification(content: string, notifier: Notifier): void
		{
			if (!Type.isStringFilled(content))
			{
				return;
			}

			notifier({
				content,
				position: NotificationPosition.TOP_RIGHT,
				autoHideDelay: NOTIFICATION_HIDE_DELAY,
			});
		},

		/**
		 * The calendar follows the field: it opens on the day the link ends on and marks it. Left
		 * alone the picker always starts from today, so a moderator with a term a year away opens an
		 * empty current month with nothing chosen anywhere in it.
		 */
		showInCalendar(ymd: string | null): void
		{
			const datePicker = this.datePicker;
			if (!datePicker)
			{
				return;
			}

			datePicker.deselectAll({ emitEvents: false });

			if (!Type.isStringFilled(ymd))
			{
				datePicker.setViewDate(this.todayUtc());

				return;
			}

			const [year, month, day] = ymd.split('-').map(Number);
			const date = createUtcDate(year, month - 1, day);

			datePicker.selectDate(date, { emitEvents: false });
			datePicker.setViewDate(date);
		},

		todayUtc(): Date
		{
			const now = new Date();

			return createUtcDate(now.getFullYear(), now.getMonth(), now.getDate());
		},

		todayYmd(): string
		{
			const now = new Date();

			return this.toYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
		},

		toYmd(year: number, month: number, day: number): string
		{
			return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
		},

		formatDate(ymd: string | null): string
		{
			if (!Type.isStringFilled(ymd))
			{
				return '';
			}

			const [year, month, day] = ymd.split('-').map(Number);
			const date = new Date(Date.UTC(year, month - 1, day));

			return date.toLocaleString(Loc.getMessage('LANGUAGE_ID') || 'ru', {
				day: 'numeric',
				month: 'long',
				year: 'numeric',
				timeZone: 'UTC',
			});
		},

		generatePassword(): string
		{
			const values = new Uint32Array(PASSWORD_LENGTH);
			crypto.getRandomValues(values);

			return [...values].map((value) => PASSWORD_CHARSET[value % PASSWORD_CHARSET.length]).join('');
		},
	},
	template: `
		<div class="note-public-tab" data-testid="note-public-tab" :aria-busy="isBusy ? 'true' : null">
			<span
				class="note-public-tab__visually-hidden"
				aria-live="polite"
				data-testid="note-public-tab-live"
			>{{ liveMessage }}</span>

			<TextSm
				v-show="!isLoading && loadError !== null"
				tag="div"
				className="note-public-tab__load-error"
				data-testid="note-public-tab-load-error"
			>
				{{ loadError }}
			</TextSm>

			<div v-show="!isLoading && loadError === null" class="note-public-tab__body">
				<div class="note-public-tab__card">
					<div class="note-public-tab__toggle-section">
						<div class="note-public-tab__toggle-row" data-testid="note-share-popup-toggle">
							<div ref="switcherHolder" class="note-public-tab__toggle-control"></div>
							<TextMd accent className="note-public-tab__toggle-label" :id="TOGGLE_LABEL_ID">
								{{ loc('NOTE_SHARE_POPUP_TOGGLE_LABEL') }}
							</TextMd>
						</div>
					</div>

					<div class="note-public-tab__card-body">
						<TextSm className="note-public-tab__lead">{{ leadText }}</TextSm>

						<div v-show="isEnabled" class="note-public-tab__fields" data-testid="note-public-tab-fields">
							<div ref="expiresField" class="note-public-tab__field" data-testid="note-share-popup-expires">
								<BInput
									:modelValue="expiresText"
									:label="loc('NOTE_SHARE_POPUP_EXPIRES_LABEL')"
									:ariaLabel="loc('NOTE_SHARE_POPUP_EXPIRES_LABEL')"
									:placeholder="loc('NOTE_SHARE_POPUP_EXPIRES_PLACEHOLDER')"
									:size="InputSize.Md"
									:design="InputDesign.Grey"
									:icon="Outline.CALENDAR_WITH_SLOTS"
									:withClear="expiresAt !== null"
									:error="expiresErrorText"
									clickable
									dropdown
									stretched
									@click="handleExpiresClick"
									@clear="handleExpiresClear"
								/>
							</div>

							<div class="note-public-tab__field --with-action" data-testid="note-share-popup-password">
								<div class="note-public-tab__field-row">
									<div
										ref="passwordField"
										class="note-public-tab__field-input"
										:class="{ '--empty-password': passwordValue === '' }"
									>
										<BInput
											:modelValue="passwordValue"
											:label="loc('NOTE_SHARE_POPUP_PASSWORD_LABEL')"
											:ariaLabel="loc('NOTE_SHARE_POPUP_PASSWORD_LABEL')"
											:placeholder="passwordPlaceholder"
											:size="InputSize.Md"
											:design="InputDesign.Grey"
											:withClear="hasPasswordToClear"
											:copyable="passwordValue !== ''"
											type="password"
											stretched
											@update:modelValue="setPassword"
											@blur="handlePasswordSave"
											@keyup.enter="handlePasswordSave"
											@clear="handlePasswordClear"
										/>
									</div>
									<button
										type="button"
										class="note-public-tab__generate-btn --ui-hoverable"
										:title="loc('NOTE_SHARE_POPUP_PASSWORD_GENERATE_HINT')"
										:aria-label="loc('NOTE_SHARE_POPUP_PASSWORD_GENERATE_HINT')"
										data-testid="note-share-popup-password-generate"
										@click="handlePasswordGenerate"
									>
										<BIcon :name="Outline.KEY"/>
									</button>
								</div>
							</div>
						</div>
					</div>
				</div>

				<div v-show="isEnabled" class="note-public-tab__copy-row" data-testid="note-public-tab-copy-row">
					<UiButton
						:text="loc('NOTE_SHARE_POPUP_COPY')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.FILLED"
						:leftIcon="Outline.LINK"
						:disabled="!canPressCopy"
						:dataset="{ testid: 'note-share-popup-copy' }"
						@click="copy"
					/>
				</div>
			</div>
		</div>
	`,
});
