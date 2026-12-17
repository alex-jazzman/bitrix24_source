/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, ui_notification, booking_const, booking_lib_store, booking_feature_calendar, booking_feature_resources, booking_lib_resourceUnavailability, main_popup, ui_buttons, ui_dialogs_messagebox, ui_system_input, booking_feature_resourceDialog, main_date, ui_datePicker, booking_lib_timezone) {
	'use strict';

	const stopActionId = 'stop';
	const heldOptions = Object.freeze({
		autoHide: false,
		closeButton: false
	});
	function takeSpaceKey(event) {
		if (event.key === ' ') {
			event.preventDefault();
		}
	}
	class ChunkProgress {
		#options;
		#balloon = null;
		#total = 0;
		constructor(options) {
			this.#options = options;
		}
		start(total, onStop) {
			this.#total = total;
			const balloonOptions = {
				id: this.#options.id,
				content: this.#getContent(0),
				...heldOptions,
				actions: [{
					id: stopActionId,
					title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_PROGRESS_STOP'),
					events: {
						mouseup: onStop,
						keydown: takeSpaceKey,
						keyup: event => {
							const {
								key
							} = event;
							if (key === 'Enter' || key === ' ') {
								onStop();
							}
						}
					}
				}]
			};
			this.#balloon = ui_notification.Center.notify(balloonOptions) ?? ui_notification.Center.getBalloonById(this.#options.id);
			main_core.Dom.attr(this.#balloon?.getContainer(), 'data-testid', 'booking-resource-disable-progress');
			this.#prepareStopAction();
		}
		update(done) {
			this.#balloon?.update({
				content: this.#getContent(done),
				...heldOptions
			});
		}
		close() {
			this.#balloon?.close();
			this.#balloon = null;
		}
		#getContent(done) {
			return main_core.Loc.getMessage(this.#options.messageId, {
				'#DONE#': String(done),
				'#TOTAL#': String(this.#total)
			});
		}
		#prepareStopAction() {
			const action = this.#balloon?.getAction(stopActionId)?.getContainer();
			if (!action) {
				return;
			}
			main_core.Dom.attr(action, 'data-testid', 'booking-resource-disable-progress-stop');
			main_core.Dom.attr(action, 'role', 'button');
			main_core.Dom.attr(action, 'tabindex', '0');
		}
	}

	var ChunkOutcome;
	(function (ChunkOutcome) {
		ChunkOutcome["Done"] = "done";
		ChunkOutcome["Stopped"] = "stopped";
		ChunkOutcome["Stalled"] = "stalled";
		ChunkOutcome["Failed"] = "failed";
	})(ChunkOutcome || (ChunkOutcome = {}));
	class ChunkRunner {
		#options;
		#cursor = null;
		#fromTs;
		#processed = 0;
		#applied = 0;
		#isStopped = false;
		constructor(options) {
			this.#options = options;
			this.#fromTs = options.fromTs;
		}
		async run() {
			this.#options.progress.start(this.#options.total, this.#stop);
			try {
				return this.#finish(await this.#walk());
			} finally {
				this.#options.progress.close();
			}
		}
		async #walk() {
			while (!this.#isStopped) {
				const chunk = await this.#options.runChunk(this.#cursor, this.#fromTs);
				if (chunk === null) {
					return ChunkOutcome.Failed;
				}
				this.#take(chunk);
				if (chunk.isDone) {
					return this.#applied === 0 && this.#processed > 0 ? ChunkOutcome.Stalled : ChunkOutcome.Done;
				}
			}
			return ChunkOutcome.Stopped;
		}
		#take(chunk) {
			this.#cursor = chunk.cursor;
			this.#fromTs = chunk.fromTs;
			this.#processed += chunk.processed;
			this.#applied += chunk.applied;
			this.#options.progress.update(Math.min(this.#processed, this.#options.total));
		}
		#finish(outcome) {
			return {
				outcome,
				processed: this.#processed,
				applied: this.#applied
			};
		}
		#stop = () => {
			this.#isStopped = true;
		};
	}

	const millisecondsInSecond$2 = 1000;
	const searchDelay = 300;
	const defaultResourceIcon = '/bitrix/js/booking/images/sku-resources-editor/resource-icon.svg';
	class ReplacementResourceList {
		#options;
		#container = null;
		#itemsContainer = null;
		#search = null;
		#query = '';
		#renderedIds = null;
		#searchOnServer;
		constructor(options) {
			this.#options = options;
			this.#searchOnServer = main_core.Runtime.debounce(this.#loadQuery, searchDelay, this);
		}
		render() {
			if (this.#container !== null) {
				return this.#container;
			}
			this.#itemsContainer = main_core.Tag.render`<div class="booking-replacement-resource-list__items"></div>`;
			this.#container = main_core.Tag.render`
			<div
				class="booking-replacement-resource-list"
				data-testid="booking-resource-disable-replacement-dialog"
			>
				<div class="booking-replacement-resource-list__search">${this.#renderSearch()}</div>
				${this.#itemsContainer}
			</div>
		`;
			this.#renderItems();
			void this.#fill();
			return this.#container;
		}
		focus() {
			this.#search?.focus();
		}
		destroy() {
			this.#itemsContainer = null;
			this.#renderedIds = null;
			this.#search?.destroy();
			this.#search = null;
			main_core.Dom.remove(this.#container);
			this.#container = null;
		}
		#renderSearch() {
			this.#search = new ui_system_input.Input({
				size: ui_system_input.InputSize.Md,
				design: ui_system_input.InputDesign.Grey,
				stretched: true,
				withSearch: true,
				withClear: true,
				placeholder: this.#loc('SEARCH'),
				ariaLabel: this.#loc('SEARCH'),
				dataTestId: 'booking-resource-disable-replacement-search',
				onInput: this.#onQueryChange,
				onClear: this.#onQueryChange
			});
			return this.#search.render();
		}
		#onQueryChange = () => {
			this.#query = this.#search?.getValue().trim() ?? '';
			this.#renderItems();
			this.#searchOnServer();
		};
		async #fill() {
			await booking_feature_resourceDialog.resourceDialogFeature.fillDialog(this.#dateTs);
			this.#renderItems();
		}
		async #loadQuery() {
			if (this.#itemsContainer === null || this.#query === '') {
				return;
			}
			await booking_feature_resourceDialog.resourceDialogFeature.doSearch(this.#query, this.#dateTs, []);
			this.#renderItems();
		}
		#renderItems() {
			if (this.#itemsContainer === null) {
				return;
			}
			const replacements = this.#replacements;
			const renderedIds = replacements.map(resource => resource.id).join(',');
			if (renderedIds === this.#renderedIds) {
				return;
			}
			this.#renderedIds = renderedIds;
			main_core.Dom.clean(this.#itemsContainer);
			if (replacements.length === 0) {
				main_core.Dom.append(this.#renderEmptyState(), this.#itemsContainer);
				return;
			}
			replacements.forEach(resource => {
				main_core.Dom.append(this.#renderItem(resource), this.#itemsContainer);
			});
		}
		#renderItem(resource) {
			return main_core.Tag.render`
			<button
				type="button"
				class="booking-replacement-resource-list__item"
				data-testid="booking-resource-disable-replacement-item"
				data-id="${resource.id}"
				onclick="${() => this.#options.onSelect(resource.id)}"
			>
				${this.#renderAvatar(resource)}
				<span class="booking-replacement-resource-list__text">
					<span class="booking-replacement-resource-list__name">${main_core.Text.encode(resource.name ?? '')}</span>
					<span
						class="booking-replacement-resource-list__subtitle"
					>${main_core.Text.encode(this.#getSubtitle(resource))}</span>
				</span>
			</button>
		`;
		}
		#renderAvatar(resource) {
			const avatar = main_core.Tag.render`<img class="booking-replacement-resource-list__avatar" alt="">`;
			main_core.Dom.attr(avatar, 'src', resource.avatar?.url ?? defaultResourceIcon);
			return avatar;
		}
		#renderEmptyState() {
			return main_core.Tag.render`
			<div
				class="booking-replacement-resource-list__empty"
				data-testid="booking-resource-disable-replacement-empty"
			>${main_core.Text.encode(this.#loc('EMPTY'))}</div>
		`;
		}
		get #dateTs() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/selectedDateTs`] / millisecondsInSecond$2;
		}
		get #replacements() {
			const resources = booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Resources}/get`];
			return resources.filter(resource => this.#canReplace(resource) && this.#matchesQuery(resource));
		}
		#canReplace(resource) {
			return resource.id !== this.#options.resourceId && !resource.isDeleted && !this.#isExternal(resource);
		}
		#isExternal(resource) {
			const moduleId = this.#getResourceType(resource)?.moduleId ?? null;
			return moduleId !== null && moduleId !== booking_const.Module.Booking;
		}
		#matchesQuery(resource) {
			return this.#query === '' || (resource.name ?? '').toLowerCase().includes(this.#query.toLowerCase());
		}
		#getResourceType(resource) {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.ResourceTypes}/getById`](resource.typeId) ?? null;
		}
		#getSubtitle(resource) {
			const nowTs = Date.now();
			if (booking_lib_resourceUnavailability.resourceUnavailability.isUnavailableNow(resource, nowTs)) {
				return this.#loc('UNAVAILABLE_UNTIL', {
					'#DATE_TIME#': booking_lib_resourceUnavailability.formatUnavailableUntil(resource, this.#options.timeZone)
				});
			}
			if (booking_lib_resourceUnavailability.resourceUnavailability.isUnavailabilityScheduled(resource, nowTs)) {
				return this.#loc('UNAVAILABLE_FROM', {
					'#DATE_TIME#': booking_lib_resourceUnavailability.formatUnavailableFrom(resource, this.#options.timeZone)
				});
			}
			return this.#getResourceType(resource)?.name ?? '';
		}
		#loc(code, replacements = {}) {
			return main_core.Loc.getMessage(`BOOKING_RESOURCE_DISABLE_REPLACEMENT_${code}`, replacements);
		}
	}

	var BookingsResolution;
	(function (BookingsResolution) {
		BookingsResolution["Transfer"] = "transfer";
		BookingsResolution["Manual"] = "manual";
		BookingsResolution["Delete"] = "delete";
	})(BookingsResolution || (BookingsResolution = {}));
	const resolutionBoxClass = 'booking-resource-disable-confirm-move';
	const remainderBoxClass = 'booking-resource-disable-remainder';
	const backButtonTestId = 'booking-resource-disable-replacement-back';
	function getBoxContainer(box) {
		return box.getPopupWindow?.()?.getPopupContainer?.() ?? null;
	}
	function markBox(box, testId, buttonTestIds) {
		main_core.Dom.attr(getBoxContainer(box), 'data-testid', testId);
		box.getButtons?.().forEach((button, index) => {
			const node = button.getContainer?.();
			if (node && buttonTestIds[index]) {
				main_core.Dom.attr(node, 'data-testid', buttonTestIds[index]);
			}
		});
	}
	class ResolutionBox {
		#options;
		#messageBox = null;
		#replacementList = null;
		#resolve = null;
		#answer;
		#isOpen = false;
		static ask(options) {
			return new this(options).#ask();
		}
		constructor(options) {
			this.#options = options;
			this.#answer = {
				resolution: options.defaultResolution ?? null,
				replacementResourceId: null
			};
		}
		#ask() {
			this.#messageBox = ui_dialogs_messagebox.MessageBox.create({
				title: this.#options.title,
				message: this.#options.message,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.NONE,
				popupOptions: {
					id: this.#options.popupId,
					closeByEsc: true,
					closeIcon: true,
					closeIconSize: main_popup.CloseIconSize.LARGE,
					events: {
						onPopupClose: this.#finish
					}
				},
				useAirDesign: true
			});
			this.#messageBox.show();
			main_core.Dom.addClass(getBoxContainer(this.#messageBox), this.#options.boxClass);
			this.#showStep(this.#resolutionStep());
			this.#isOpen = true;
			return new Promise(resolve => {
				this.#resolve = resolve;
			});
		}
		#showStep(step) {
			this.#messageBox.setTitle(step.title);
			this.#messageBox.setMessage(step.message);
			this.#messageBox.setButtons(step.buttons);
			markBox(this.#messageBox, this.#options.testId, step.buttonTestIds);
			main_core.Dom.attr(getBoxContainer(this.#messageBox), 'aria-label', step.title);
			if (this.#isOpen) {
				step.focus();
			}
		}
		#resolutionStep() {
			const buttons = this.#options.answers.map(answer => this.#createAnswerButton(answer));
			return {
				title: this.#options.title,
				message: this.#options.message,
				buttons,
				buttonTestIds: this.#options.answers.map(answer => answer.testId),
				focus: () => buttons[0]?.getContainer()?.focus()
			};
		}
		#replacementStep() {
			const list = this.#getReplacementList();
			return {
				title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_TITLE'),
				message: list.render(),
				buttons: [this.#createBackButton()],
				buttonTestIds: [backButtonTestId],
				focus: () => list.focus()
			};
		}
		#getReplacementList() {
			this.#replacementList ??= new ReplacementResourceList({
				resourceId: this.#options.replacement.resourceId,
				timeZone: this.#options.replacement.timeZone,
				onSelect: this.#onReplacementSelect
			});
			return this.#replacementList;
		}
		#onReplacementSelect = replacementResourceId => {
			this.#answer = {
				resolution: BookingsResolution.Transfer,
				replacementResourceId
			};
			this.#messageBox.close();
		};
		#createAnswerButton(answer) {
			return this.#createButton(answer.text, answer.isMain, () => {
				if (answer.opensReplacement === true) {
					this.#showStep(this.#replacementStep());
					return;
				}
				this.#answer = {
					resolution: answer.resolution,
					replacementResourceId: null
				};
				this.#messageBox.close();
			});
		}
		#createBackButton() {
			return this.#createButton(main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BACK'), false, () => this.#showStep(this.#resolutionStep()));
		}
		#createButton(text, isMain, onclick) {
			return new ui_buttons.Button({
				text,
				onclick,
				size: ui_buttons.ButtonSize.MEDIUM,
				color: isMain ? ui_buttons.ButtonColor.PRIMARY : ui_buttons.ButtonColor.LIGHT_BORDER,
				style: isMain ? ui_buttons.AirButtonStyle.FILLED : ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				wide: true
			});
		}
		#finish = () => {
			const resolve = this.#resolve;
			if (resolve === null) {
				return;
			}
			this.#resolve = null;
			this.#replacementList?.destroy();
			this.#replacementList = null;
			resolve(this.#answer);
		};
	}
	class DisableConfirmation {
		static confirmMoveBookings(resourceId, message, timeZone) {
			return ResolutionBox.ask({
				popupId: `booking-resource-disable-confirm-move-${resourceId}`,
				title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_TITLE'),
				message,
				boxClass: resolutionBoxClass,
				testId: 'booking-resource-disable-move-dialog',
				replacement: {
					resourceId,
					timeZone
				},
				answers: [{
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_TRANSFER'),
					isMain: true,
					resolution: BookingsResolution.Transfer,
					opensReplacement: true,
					testId: 'booking-resource-disable-move-transfer'
				}, {
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_YES'),
					isMain: false,
					resolution: BookingsResolution.Manual,
					testId: 'booking-resource-disable-move-yes'
				}, {
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_NO'),
					isMain: false,
					resolution: BookingsResolution.Delete,
					testId: 'booking-resource-disable-move-no'
				}]
			});
		}
		static confirmRemainder(resourceId) {
			return ResolutionBox.ask({
				popupId: `booking-resource-disable-remainder-${resourceId}`,
				title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_TITLE'),
				message: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_TEXT'),
				boxClass: remainderBoxClass,
				testId: 'booking-resource-disable-remainder-dialog',
				answers: [{
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_MANUAL'),
					isMain: true,
					resolution: BookingsResolution.Manual,
					testId: 'booking-resource-disable-remainder-manual'
				}, {
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_DELETE'),
					isMain: false,
					resolution: BookingsResolution.Delete,
					testId: 'booking-resource-disable-remainder-delete'
				}, {
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_CANCEL'),
					isMain: false,
					resolution: null,
					testId: 'booking-resource-disable-remainder-cancel'
				}]
			});
		}
		static confirmBusyReplacement(resourceId, replacementName, timeZone) {
			return ResolutionBox.ask({
				popupId: `booking-resource-disable-replacement-busy-${resourceId}`,
				title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_TITLE'),
				message: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_TEXT', {
					'#RESOURCE#': main_core.Text.encode(replacementName)
				}),
				testId: 'booking-resource-disable-replacement-busy-dialog',
				defaultResolution: BookingsResolution.Manual,
				replacement: {
					resourceId,
					timeZone
				},
				answers: [{
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_ANOTHER'),
					isMain: true,
					resolution: BookingsResolution.Transfer,
					opensReplacement: true,
					testId: 'booking-resource-disable-replacement-busy-another'
				}, {
					text: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_MANUAL'),
					isMain: false,
					resolution: BookingsResolution.Manual,
					testId: 'booking-resource-disable-replacement-busy-manual'
				}]
			});
		}
		static confirmAfterMoveBookings(resourceId, message) {
			return new Promise(resolve => {
				let answer = false;
				const messageBox = ui_dialogs_messagebox.MessageBox.create({
					title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_TITLE'),
					message,
					yesCaption: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_YES'),
					noCaption: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_NO'),
					buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_NO,
					popupOptions: {
						id: `booking-resource-disable-confirm-after-move-${resourceId}`,
						closeByEsc: true,
						closeIcon: true,
						closeIconSize: main_popup.CloseIconSize.LARGE,
						events: {
							onPopupClose: () => resolve(answer)
						}
					},
					useAirDesign: true,
					onYes: box => {
						answer = true;
						box.close();
					},
					onNo: box => {
						box.close();
					}
				});
				messageBox.show();
				markBox(messageBox, 'booking-resource-disable-after-move-dialog', ['booking-resource-disable-after-move-yes', 'booking-resource-disable-after-move-no']);
			});
		}
	}

	const minuteStep = 15;
	const millisecondsInSecond$1 = 1000;
	const maxTimeoutDelay = 2 ** 31 - 1;
	const titleId = 'booking-unavailability-popup-title';
	const daysInWeek = 7;
	const weekEndDay = 5;
	const popupWidth = 472;
	const noShift = () => {};
	const nextDay = day => day.setDate(day.getDate() + 1);
	const presetDays = Object.freeze([{
		code: 'TODAY',
		testId: 'today',
		shift: noShift
	}, {
		code: 'TOMORROW',
		testId: 'tomorrow',
		shift: nextDay
	}, {
		code: 'WEEK_END',
		testId: 'week-end',
		shift: day => day.setDate(day.getDate() - day.getDay() + weekEndDay)
	}, {
		code: 'IN_A_WEEK',
		testId: 'in-a-week',
		shift: day => day.setDate(day.getDate() + daysInWeek)
	}, {
		code: 'MONTH_END',
		testId: 'month-end',
		shift: day => day.setMonth(day.getMonth() + 1, 0)
	}]);
	var Boundary;
	(function (Boundary) {
		Boundary["From"] = "from";
		Boundary["Until"] = "until";
	})(Boundary || (Boundary = {}));
	class UnavailabilityPopup {
		#options;
		#popup = null;
		#datePicker = null;
		#resizeObserver = null;
		#resolve = null;
		#fromTs = null;
		#untilTs = 0;
		#activeBoundary = Boundary.Until;
		#applyButton = null;
		#content = null;
		#calendarContainer = null;
		#fromValue = null;
		#untilValue = null;
		#orderError = null;
		#applyStateTimeoutId = null;
		static show(options) {
			return new this(options).#show();
		}
		constructor(options) {
			this.#options = options;
		}
		#show() {
			this.#untilTs = this.#defaultUntilTs();
			this.#popup = new main_popup.Popup({
				id: 'booking-unavailability-popup',
				bindElement: this.#options.bindElement,
				bindOptions: {
					forceBindPosition: true
				},
				className: 'booking-unavailability-popup-wrapper',
				ariaLabelledBy: titleId,
				width: popupWidth,
				contentPadding: 0,
				closeByEsc: true,
				autoHide: true,
				cacheable: false,
				content: this.#render(),
				events: {
					onBeforeAdjustPosition: this.#keepInWindow,
					onPopupDestroy: () => this.#finish(null)
				}
			});
			this.#popup.show();
			this.#initDatePicker();
			return new Promise(resolve => {
				this.#resolve = resolve;
			});
		}
		#render() {
			this.#calendarContainer = main_core.Tag.render`
			<div
				class="booking-unavailability-popup__calendar"
				data-testid="booking-resource-unavailability-calendar"
			></div>
		`;
			this.#content = main_core.Tag.render`
			<div class="booking-unavailability-popup" data-testid="booking-resource-unavailability-popup">
				${this.#renderTitle()}
				${this.#renderPeriod()}
				${this.#calendarContainer}
				<div class="booking-unavailability-popup__footer">
					${this.#renderApplyButton()}
					${this.#renderCancelButton()}
				</div>
			</div>
		`;
			return this.#content;
		}
		#renderTitle() {
			return main_core.Tag.render`
			<div
				class="booking-unavailability-popup__title"
				id="${titleId}"
				data-testid="booking-resource-unavailability-title"
			>${main_core.Text.encode(this.#loc('TITLE'))}</div>
		`;
		}
		#renderPeriod() {
			this.#fromValue = this.#renderValue('from', () => this.#activate(Boundary.From));
			this.#untilValue = this.#renderValue('until', () => this.#activate(Boundary.Until));
			this.#orderError = main_core.Tag.render`
			<div
				class="booking-unavailability-popup__period-error"
				data-testid="booking-resource-unavailability-order-error"
			>${main_core.Text.encode(this.#loc('ORDER_ERROR'))}</div>
		`;
			return main_core.Tag.render`
			<div class="booking-unavailability-popup__period">
				<div class="booking-unavailability-popup__period-row">
					<div class="booking-unavailability-popup__period-label">
						${main_core.Text.encode(this.#loc('PERIOD_FROM'))}
					</div>
					<div class="booking-unavailability-popup__period-values">${this.#fromValue}</div>
				</div>
				<div class="booking-unavailability-popup__period-row">
					<div class="booking-unavailability-popup__period-label">
						${main_core.Text.encode(this.#loc('PERIOD_UNTIL'))}
					</div>
					<div class="booking-unavailability-popup__period-values">${this.#untilValue}</div>
				</div>
				${this.#orderError}
			</div>
		`;
		}
		#renderValue(testId, onClick) {
			const node = main_core.Tag.render`
			<button
				type="button"
				class="booking-unavailability-popup__period-value"
				data-testid="booking-resource-unavailability-${testId}"
			></button>
		`;
			main_core.Event.bind(node, 'click', onClick);
			return node;
		}
		#refreshFrom() {
			this.#fromValue.textContent = this.#format(this.#fromTs ?? this.#minFromTs());
			this.#markValue(this.#fromValue, this.#activeBoundary === Boundary.From);
		}
		#refreshUntil() {
			this.#untilValue.textContent = this.#format(this.#untilTs);
			this.#markValue(this.#untilValue, this.#activeBoundary === Boundary.Until);
		}
		#markValue(node, isActive) {
			main_core.Dom.toggleClass(node, '--active', isActive);
			main_core.Dom.attr(node, 'aria-pressed', isActive ? 'true' : 'false');
		}
		#renderApplyButton() {
			this.#applyButton = new ui_buttons.Button({
				text: this.#loc('APPLY'),
				color: ui_buttons.ButtonColor.PRIMARY,
				size: ui_buttons.ButtonSize.MEDIUM,
				onclick: () => this.#finish({
					fromTs: this.#fromTs,
					untilTs: this.#untilTs
				})
			});
			const node = this.#applyButton.render();
			main_core.Dom.attr(node, 'data-testid', 'booking-resource-unavailability-apply');
			return node;
		}
		#renderCancelButton() {
			const button = new ui_buttons.Button({
				text: this.#loc('CANCEL'),
				color: ui_buttons.ButtonColor.LINK,
				size: ui_buttons.ButtonSize.MEDIUM,
				onclick: () => this.#finish(null)
			});
			const node = button.render();
			main_core.Dom.attr(node, 'data-testid', 'booking-resource-unavailability-cancel');
			return node;
		}
		#initDatePicker() {
			this.#datePicker = new ui_datePicker.DatePicker({
				inline: true,
				selectionMode: 'single',
				enableTime: true,
				allowSeconds: false,
				minuteStep,
				minDate: this.#toPickerDate(this.#activeMinTs()),
				selectedDates: [this.#toPickerDate(this.#activeTs())],
				presets: this.#buildPresets()
			});
			this.#datePicker.subscribe(ui_datePicker.DatePickerEvent.SELECT_CHANGE, this.#onDateSelected);
			this.#datePicker.setTargetNode(this.#calendarContainer);
			this.#datePicker.show();
			this.#markPresets();
			this.#refresh();
			this.#observeResize();
		}
		#onDateSelected = () => {
			const selected = this.#datePicker?.getSelectedDate();
			if (!selected) {
				return;
			}
			const selectedTs = this.#fromPickerDate(selected);
			if (this.#activeBoundary === Boundary.From) {
				this.#fromTs = selectedTs;
			} else {
				this.#untilTs = selectedTs;
			}
			this.#refresh();
		};
		#activate(boundary) {
			this.#activeBoundary = boundary;
			this.#datePicker?.setMinDate(this.#toPickerDate(this.#activeMinTs()));
			this.#datePicker?.deselectAll({
				emitEvents: false
			});
			this.#datePicker?.selectDate(this.#toPickerDate(this.#activeTs()), {
				emitEvents: false
			});
			this.#applyPresets();
			this.#refresh();
		}
		#applyPresets() {
			this.#datePicker?.setPresets(this.#buildPresets());
			this.#markPresets();
		}
		#buildPresets() {
			const dayFormat = main_date.DateTimeFormat.getFormat('DAY_OF_WEEK_MONTH_FORMAT');
			const taken = new Set();
			return presetDays.map(({
				code,
				shift
			}) => {
				let ts = this.#presetTs(this.#shownDay(shift));
				while (taken.has(ts)) {
					ts += millisecondsInSecond$1;
				}
				taken.add(ts);
				return {
					label: this.#loc(`PRESET_${code}`),
					subtitle: main_date.DateTimeFormat.format(dayFormat, this.#toShownTs(ts) / millisecondsInSecond$1),
					value: this.#toPickerDate(ts)
				};
			});
		}
		#markPresets() {
			const options = this.#calendarContainer?.querySelectorAll('.ui-date-picker-preset') ?? [];
			options.forEach((option, index) => {
				main_core.Dom.attr(option, 'data-testid', `booking-resource-unavailability-preset-${presetDays[index].testId}`);
			});
		}
		#presetTs(day) {
			if (this.#activeBoundary === Boundary.Until) {
				return this.#workDayEndTs(day);
			}
			const startTs = this.#fromShownTs(day.getTime());
			const minTs = this.#minFromTs();
			return this.#shownDayEndTs(day) > minTs ? Math.max(startTs, minTs) : startTs;
		}
		#refresh() {
			this.#refreshFrom();
			this.#refreshUntil();
			this.#updateApplyState();
			this.#popup?.adjustPosition();
		}
		#activeTs() {
			return this.#activeBoundary === Boundary.From ? this.#fromTs ?? this.#minFromTs() : this.#untilTs;
		}
		#activeMinTs() {
			if (this.#activeBoundary === Boundary.From) {
				return this.#minFromTs();
			}
			return Math.max(this.#fromTs ?? 0, this.#minFromTs());
		}
		#isOrderValid() {
			return (this.#fromTs ?? 0) < this.#untilTs;
		}
		#updateApplyState() {
			const isOrderValid = this.#isOrderValid();
			const isPast = this.#untilTs <= Date.now();
			this.#applyButton?.setDisabled(isPast || !isOrderValid);
			this.#orderError.hidden = isOrderValid;
			this.#scheduleApplyState(isPast);
		}
		#scheduleApplyState(isPast) {
			this.#clearApplyStateTimeout();
			if (isPast) {
				return;
			}
			this.#applyStateTimeoutId = setTimeout(() => this.#updateApplyState(), Math.min(this.#untilTs - Date.now(), maxTimeoutDelay));
		}
		#clearApplyStateTimeout() {
			clearTimeout(this.#applyStateTimeoutId);
			this.#applyStateTimeoutId = null;
		}
		#keepInWindow = event => {
			const place = event;
			const height = this.#popup.getPopupContainer().offsetHeight;
			const lowestTop = window.scrollY + window.innerHeight - height;
			place.top = Math.max(Math.min(place.top, lowestTop), window.scrollY);
		};
		#observeResize() {
			this.#resizeObserver = new ResizeObserver(() => this.#popup?.adjustPosition());
			this.#resizeObserver.observe(this.#content);
		}
		#finish(period) {
			const resolve = this.#resolve;
			this.#resolve = null;
			this.#clearApplyStateTimeout();
			this.#resizeObserver?.disconnect();
			this.#resizeObserver = null;
			this.#cancelPendingDayBlur();
			this.#datePicker?.destroy();
			this.#datePicker = null;
			if (resolve) {
				resolve(period);
				this.#popup?.destroy();
			}
		}
		#cancelPendingDayBlur() {
			this.#datePicker?.getPicker('day')?.clearMouseOutTimeout();
		}
		#minFromTs() {
			return Date.now();
		}
		#defaultUntilTs() {
			return this.#workDayEndTs(this.#shownDay(nextDay));
		}
		#workDayEndTs(day) {
			const minute = this.#workDayEndMinute();
			if (minute === null) {
				return this.#shownDayEndTs(day);
			}
			const end = new Date(day.getTime());
			end.setMinutes(minute);
			return this.#fromShownTs(end.getTime());
		}
		#workDayEndMinute() {
			const minute = main_core.Extension.getSettings('booking.lib.disable-resource').get('workDayEndMinute');
			return main_core.Type.isNumber(minute) ? minute : null;
		}
		#shownDay(shift) {
			const shown = new Date(this.#toShownTs(Date.now()));
			shift(shown);
			shown.setHours(0, 0, 0, 0);
			return shown;
		}
		#shownDayEndTs(day) {
			const end = new Date(day.getTime());
			end.setHours(23, 59, 0, 0);
			return this.#fromShownTs(end.getTime());
		}
		#format(ts) {
			return booking_lib_resourceUnavailability.formatUnavailableUntil({
				unavailableFrom: null,
				unavailableUntil: ts / millisecondsInSecond$1
			}, this.#options.timeZone);
		}
		#toShownTs(ts) {
			return booking_lib_timezone.Timezone.toShownTs(ts, this.#options.timeZone);
		}
		#fromShownTs(shownTs) {
			return booking_lib_timezone.Timezone.fromShownTs(shownTs, this.#options.timeZone);
		}
		#toPickerDate(ts) {
			return new Date(this.#toShownTs(ts));
		}
		#fromPickerDate(date) {
			const shown = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), 0);
			return this.#fromShownTs(shown.getTime());
		}
		#loc(code) {
			return main_core.Loc.getMessage(`BOOKING_RESOURCE_UNAVAILABILITY_POPUP_${code}`);
		}
	}

	const millisecondsInSecond = 1000;
	const secondsToDisable = 5;
	const cancelActionId = 'cancel';
	class DisableResource {
		#resourceId;
		#fromTs = null;
		#untilTs = null;
		#windowFromTs = null;
		#isCountdownOver = false;
		#balloon = null;
		#secondsLeft = 0;
		#countdownInterval = null;
		#periodBookingIds = [];
		constructor(resourceId) {
			this.#resourceId = resourceId;
		}
		async run(bindElement) {
			await this.#leaveTransferMode();
			if (!this.#resource) {
				return;
			}
			const period = await UnavailabilityPopup.show({
				bindElement,
				timeZone: this.#timeZone
			});
			if (period === null) {
				return;
			}
			this.#fromTs = period.fromTs === null ? null : Math.round(period.fromTs / millisecondsInSecond);
			this.#untilTs = Math.round(period.untilTs / millisecondsInSecond);
			const hasBookings = await this.#hasBookingsInPeriod();
			if (hasBookings === null) {
				this.#notify(main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED'));
				return;
			}
			if (!hasBookings) {
				await this.#applyUnavailability();
				return;
			}
			await this.#resolveBookingsInPeriod();
		}
		async runAfterMoveBookings() {
			const $store = booking_lib_store.bookingStore.get();
			this.#fromTs = $store.getters[`${booking_const.Model.Filter}/transferFromTs`];
			this.#untilTs = $store.getters[`${booking_const.Model.Filter}/transferUntilTs`];
			await this.#leaveTransferMode();
			if (this.#untilTs === null) {
				return;
			}
			const hasBookings = await this.#hasBookingsInPeriod();
			if (hasBookings !== false) {
				return;
			}
			await this.#confirmAfterMoveBookings();
		}
		async enable() {
			const isEnabled = await booking_feature_resources.resourceFeature.clearUnavailability(this.#resourceId);
			if (!isEnabled) {
				this.#notify(main_core.Loc.getMessage('BOOKING_RESOURCE_ENABLE_FAILED'));
			}
		}
		get #resource() {
			return this.#getResource(this.#resourceId);
		}
		#getResource(resourceId) {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Resources}/getById`](resourceId) ?? null;
		}
		get #timeZone() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/timezone`];
		}
		get #messageBalloonId() {
			return `booking-notify-disable-resource-${this.#resourceId}`;
		}
		get #countdownBalloonId() {
			return `booking-notify-disable-resource-countdown-${this.#resourceId}`;
		}
		get #progressBalloonId() {
			return `booking-notify-disable-resource-progress-${this.#resourceId}`;
		}
		async #hasBookingsInPeriod() {
			try {
				return await booking_feature_resources.resourceFeature.hasBookingsInPeriod(this.#resourceId, this.#fromTs, this.#untilTs);
			} catch (error) {
				console.error('DisableResource: hasBookingsInPeriod error', error);
				return null;
			}
		}
		async #countBookingsInPeriod() {
			try {
				const {
					count,
					fromTs
				} = await booking_feature_resources.resourceFeature.countBookingsInPeriod(this.#resourceId, this.#fromTs, this.#untilTs);
				this.#windowFromTs = fromTs;
				return count;
			} catch (error) {
				console.error('DisableResource: countBookingsInPeriod error', error);
				return null;
			}
		}
		async #applyUnavailability() {
			const outcome = await booking_feature_resources.resourceFeature.setUnavailability(this.#resourceId, this.#fromTs, this.#untilTs);
			if (outcome === booking_feature_resources.SetUnavailabilityOutcome.Done) {
				this.#notify(this.#periodMessage('BOOKING_RESOURCE_DISABLE_DONE'));
				return;
			}
			this.#notify(outcome === booking_feature_resources.SetUnavailabilityOutcome.PeriodNotEmpty ? this.#periodMessage('BOOKING_RESOURCE_DISABLE_PERIOD_NOT_EMPTY') : main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED'));
		}
		async #confirmAfterMoveBookings() {
			const isConfirmed = await DisableConfirmation.confirmAfterMoveBookings(this.#resourceId, this.#periodMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_TEXT'));
			if (isConfirmed) {
				await this.#applyUnavailability();
			}
		}
		async #resolveBookingsInPeriod() {
			const {
				resolution,
				replacementResourceId
			} = await DisableConfirmation.confirmMoveBookings(this.#resourceId, this.#periodMessage('BOOKING_RESOURCE_DISABLE_BOOKINGS_IN_PERIOD'), this.#timeZone);
			switch (resolution) {
				case BookingsResolution.Transfer:
					await this.#runTransfer(replacementResourceId);
					break;
				case BookingsResolution.Manual:
					await this.#enterTransferMode(booking_const.TransferIntent.Disable);
					break;
				case BookingsResolution.Delete:
					this.#runCancellableDisabling();
					break;
			}
		}
		async #runTransfer(targetResourceId) {
			const total = await this.#countBookingsInPeriod();
			if (total === null) {
				this.#notify(main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED'));
				return;
			}
			const {
				outcome,
				processed,
				applied
			} = await this.#runChunks(total, 'BOOKING_RESOURCE_DISABLE_PROGRESS_TRANSFER', (cursor, fromTs) => booking_feature_resources.resourceFeature.transferBookingsChunk({
				resourceId: this.#resourceId,
				targetResourceId,
				untilTs: this.#untilTs,
				afterBookingId: cursor,
				fromTs
			}));
			if (outcome === ChunkOutcome.Failed) {
				this.#notify(main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED'));
				return;
			}
			if (outcome === ChunkOutcome.Stalled) {
				await this.#resolveBusyReplacement(targetResourceId);
				return;
			}
			await this.#finishTransfer(outcome, processed - applied);
		}
		async #finishTransfer(outcome, remaining) {
			if (outcome === ChunkOutcome.Stopped) {
				this.#notify(main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_STOPPED_TRANSFER'));
				await this.#enterTransferMode(booking_const.TransferIntent.Disable);
				return;
			}
			if (remaining === 0) {
				await this.#confirmAfterMoveBookings();
				return;
			}
			await this.#resolveRemainder();
		}
		async #resolveRemainder() {
			const {
				resolution
			} = await DisableConfirmation.confirmRemainder(this.#resourceId);
			if (resolution === BookingsResolution.Manual) {
				await this.#enterTransferMode(booking_const.TransferIntent.Disable);
			} else if (resolution === BookingsResolution.Delete) {
				this.#runCancellableDisabling();
			}
		}
		async #resolveBusyReplacement(targetResourceId) {
			const {
				resolution,
				replacementResourceId
			} = await DisableConfirmation.confirmBusyReplacement(this.#resourceId, this.#getResource(targetResourceId)?.name ?? '', this.#timeZone);
			if (resolution === BookingsResolution.Transfer) {
				await this.#runTransfer(replacementResourceId);
				return;
			}
			await this.#enterTransferMode(booking_const.TransferIntent.Disable);
		}
		async #removeBookingsInPeriod() {
			const total = await this.#countBookingsInPeriod();
			if (total === null) {
				this.#unmarkPeriodBookings();
				this.#notify(main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED'));
				return;
			}
			const {
				outcome
			} = await this.#runChunks(total, 'BOOKING_RESOURCE_DISABLE_PROGRESS_DELETE', (cursor, fromTs) => booking_feature_resources.resourceFeature.removeBookingsChunk({
				resourceId: this.#resourceId,
				untilTs: this.#untilTs,
				afterBookingId: cursor,
				fromTs
			}));
			this.#unmarkPeriodBookings();
			if (outcome === ChunkOutcome.Done) {
				await this.#applyUnavailability();
				return;
			}
			this.#notify(outcome === ChunkOutcome.Stopped ? main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_STOPPED_DELETE') : main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED'));
		}
		#runChunks(total, messageId, runChunk) {
			return new ChunkRunner({
				total,
				fromTs: this.#windowFromTs,
				progress: new ChunkProgress({
					id: this.#progressBalloonId,
					messageId
				}),
				runChunk: async (cursor, fromTs) => {
					const chunk = await runChunk(cursor, fromTs);
					await this.#refreshPeriodViews();
					return chunk;
				}
			}).run();
		}
		async #refreshPeriodViews() {
			const fields = booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Filter}/fields`];
			booking_feature_calendar.calendarFeature.clearFilterCache();
			await Promise.all([booking_feature_calendar.calendarFeature.loadBookingsDateCount(fields, true), booking_feature_calendar.calendarFeature.loadFilterMarks(fields)]);
		}
		async #enterTransferMode(intent) {
			await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Filter}/setDeletingResourceFilter`, {
				resourceId: this.#resourceId,
				fromTs: this.#fromTs,
				untilTs: this.#untilTs,
				intent
			});
		}
		async #leaveTransferMode() {
			const $store = booking_lib_store.bookingStore.get();
			if ($store.getters[`${booking_const.Model.Filter}/isDeletingResourceFilterMode`]) {
				await Promise.all([$store.dispatch(`${booking_const.Model.Filter}/clearFilter`), $store.dispatch(`${booking_const.Model.Interface}/setPinnedResourceIds`, [])]);
			}
		}
		#runCancellableDisabling() {
			if (ui_notification.Center.getBalloonById(this.#countdownBalloonId) !== null) {
				return;
			}
			this.#secondsLeft = secondsToDisable;
			this.#periodBookingIds = this.#getPeriodBookingIds();
			this.#balloon = ui_notification.Center.notify({
				id: this.#countdownBalloonId,
				content: this.#getBalloonTitle(),
				actions: [{
					id: cancelActionId,
					title: main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_BALLOON_CANCEL'),
					events: {
						mouseup: this.#cancelDisabling,
						keydown: this.#onCancelActionKeyDown,
						keyup: this.#onCancelActionKeyUp
					}
				}],
				events: {
					onClose: this.#onBalloonClose
				}
			}) ?? null;
			main_core.Dom.attr(this.#balloon?.getContainer(), 'data-testid', 'booking-resource-disable-countdown');
			this.#prepareCancelAction();
			if (this.#balloon) {
				main_core.Event.bind(document, 'keydown', this.#onCountdownKeyDown);
			}
			this.#runCountdown();
		}
		#prepareCancelAction() {
			const action = this.#balloon?.getAction(cancelActionId)?.getContainer();
			if (!action) {
				return;
			}
			main_core.Dom.attr(action, 'data-testid', 'booking-resource-disable-countdown-cancel');
			main_core.Dom.attr(action, 'role', 'button');
			main_core.Dom.attr(action, 'tabindex', '0');
		}
		#onCountdownKeyDown = event => {
			if (event.key === 'Escape') {
				this.#cancelDisabling();
			}
		};
		#onCancelActionKeyDown = event => {
			if (event.key === ' ') {
				event.preventDefault();
			}
		};
		#onCancelActionKeyUp = event => {
			const {
				key
			} = event;
			if (key === 'Enter' || key === ' ') {
				this.#cancelDisabling();
			}
		};
		#runCountdown() {
			if (this.#periodBookingIds.length > 0) {
				void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/addDeletingBooking`, this.#periodBookingIds);
			}
			this.#countdownInterval = setInterval(() => {
				this.#secondsLeft--;
				this.#balloon?.update({
					content: this.#getBalloonTitle()
				});
				if (this.#secondsLeft <= 0) {
					this.#isCountdownOver = true;
					this.#balloon?.close();
				}
			}, millisecondsInSecond);
		}
		#getPeriodBookingIds() {
			const nowTs = Date.now();
			const fromTs = Math.max((this.#fromTs ?? 0) * millisecondsInSecond, nowTs);
			const bookings = booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Bookings}/getByIntervalAndResources`](fromTs, this.#untilTs * millisecondsInSecond, [this.#resourceId]);
			return bookings.map(booking => booking.id);
		}
		#getBalloonTitle() {
			return main_core.Loc.getMessage('BOOKING_RESOURCE_DISABLE_BALLOON_TEXT', {
				'#COUNTDOWN#': String(this.#secondsLeft)
			});
		}
		#cancelDisabling = () => {
			this.#balloon?.close();
		};
		#onBalloonClose = () => {
			main_core.Event.unbind(document, 'keydown', this.#onCountdownKeyDown);
			clearInterval(this.#countdownInterval);
			this.#countdownInterval = null;
			if (!this.#isCountdownOver) {
				this.#unmarkPeriodBookings();
				return;
			}
			this.#isCountdownOver = false;
			void this.#removeBookingsInPeriod();
		};
		#unmarkPeriodBookings() {
			if (this.#periodBookingIds.length > 0) {
				void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/removeDeletingBooking`, this.#periodBookingIds);
			}
		}
		#periodMessage(messageId) {
			const period = {
				unavailableFrom: this.#fromTs,
				unavailableUntil: this.#untilTs
			};
			if (this.#fromTs === null || this.#fromTs * millisecondsInSecond <= Date.now()) {
				return main_core.Loc.getMessage(messageId, {
					'#DATE_TIME#': booking_lib_resourceUnavailability.formatUnavailableUntil(period, this.#timeZone)
				});
			}
			return main_core.Loc.getMessage(`${messageId}_SCHEDULED`, {
				'#DATE_FROM#': booking_lib_resourceUnavailability.formatUnavailableFrom(period, this.#timeZone),
				'#DATE_TO#': booking_lib_resourceUnavailability.formatUnavailableUntil(period, this.#timeZone)
			});
		}
		#notify(content) {
			const balloon = ui_notification.Center.notify({
				id: this.#messageBalloonId,
				content
			}) ?? ui_notification.Center.getBalloonById(this.#messageBalloonId);
			main_core.Dom.attr(balloon?.getContainer(), 'data-testid', 'booking-resource-disable-notification');
		}
	}

	exports.DisableResource = DisableResource;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX, BX.UI.Notification, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Lib, BX.Main, BX.UI, BX.UI.Dialogs, BX.UI.System.Input, BX.Booking.Feature, BX.Main, BX.UI.DatePicker, BX.Booking.Lib);
//# sourceMappingURL=disable-resource.bundle.js.map
