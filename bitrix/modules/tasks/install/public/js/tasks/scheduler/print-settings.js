(function() {

"use strict";

BX.namespace("BX.Scheduler");

var VIEW_SETTINGS = "settings";
var VIEW_EDITOR = "editor";
var VIEW_CONFIRMATION = "confirmation";

var STATE_IDLE = "idle";
var STATE_ACTIVE = "active";
var STATE_ENDING = "ending";
var STATE_DESTROYED = "destroyed";

var CHILD_POLL_INTERVAL = 500;
var LIVE_UPDATE_DELAY = 60;

var MIN_YEAR = 1;
var MAX_YEAR = 9999;
var MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

var popupSequence = 0;
var controllers = new WeakMap();

function phrase(messageId)
{
	var value = BX.message(messageId);

	return BX.type.isNotEmptyString(value) ? value : "";
}

function setHidden(node, flag)
{
	if (!node)
	{
		return;
	}

	if (flag)
	{
		node.setAttribute("hidden", "hidden");
	}
	else
	{
		node.removeAttribute("hidden");
	}
}

function isLeapYear(year)
{
	return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year, month)
{
	if (month === 2 && isLeapYear(year))
	{
		return 29;
	}

	return MONTH_DAYS[month - 1];
}

function parseIntegerPart(value, min, max)
{
	if (!BX.type.isString(value))
	{
		return null;
	}

	var trimmed = value.replace(/^\s+|\s+$/g, "");
	if (!/^\d{1,4}$/.test(trimmed))
	{
		return null;
	}

	var number = parseInt(trimmed, 10);
	if (!isFinite(number) || number < min || number > max)
	{
		return null;
	}

	return number;
}

function isFocusableNow(element)
{
	return (
		BX.type.isDomNode(element)
		&& element.disabled !== true
		&& !element.hasAttribute("hidden")
		&& (element.offsetWidth > 0 || element.offsetHeight > 0 || element === document.activeElement)
	);
}

BX.Scheduler.PrintSettings = function(timeline)
{
	this.timeline = timeline;
	this.printer = new BX.Scheduler.Printer(timeline);
	this.defaultFormat = "A4";
	this.popupId = null;

	controllers.set(this.printer, this);

	this.init();
};

BX.Scheduler.PrintSettings.prototype =
{
	init: function()
	{
		this.popupWindow = null;
		this.nativePopup = null;

		this.state = STATE_IDLE;
		this.view = null;
		this.cycleId = 0;
		this.depth = 0;
		this.shown = false;
		this.pendingReopen = false;
		this.pendingDestroy = false;
		this.announceToken = 0;

		this.views = {};
		this.buttons = {};
		this.editorInputs = null;
		this.editorTarget = null;

		this.confirmedDateFrom = null;
		this.confirmedDateTo = null;

		this.childWindow = null;
		this.childTimer = null;
		this.childHandlers = null;

		this.layout = {
			content: null,
			errorAlert: null,
			errorText: null,
			periodGroup: null,
			printGroup: null,
			dateFrom: null,
			dateTo: null,
			format: null,
			orientation: null,
			border: null,
			fitToPage: null
		};
	},

	show: function()
	{
		if (this.state === STATE_DESTROYED)
		{
			return;
		}

		if (this.state === STATE_ENDING)
		{
			this.pendingReopen = true;

			return;
		}

		if (this.state === STATE_ACTIVE)
		{
			if (!this.shown)
			{
				this.shown = true;
				this.callNative(this.nativePopup.show);
			}

			return;
		}

		if (this.depth > 0)
		{
			this.pendingReopen = true;

			return;
		}

		this.startCycle();
	},

	close: function()
	{
		this.requestClose();
	},

	destroy: function()
	{
		if (this.state === STATE_DESTROYED)
		{
			return;
		}

		if (this.depth > 0)
		{
			this.pendingDestroy = true;

			return;
		}

		this.performDestroy();
	},

	/**
	 *
	 * @return {BX.Scheduler.Printer}
	 */
	getPrinter: function()
	{
		return this.printer;
	},

	/**
	 *
	 * @return {BX.PopupWindow}
	 */
	getPopup: function()
	{
		if (this.popupWindow !== null)
		{
			return this.popupWindow;
		}

		var popup = new BX.PopupWindow(this.getPopupId(), null, {
			autoHide: false,
			closeByEsc: false,
			compatibleMode: false,
			animation: false,
			cacheable: true,
			focusTrap: true,
			className: "scheduler-print-settings-popup",
			titleBar: phrase("SCHEDULER_PRINT_SETTINGS_TITLE"),
			closeIcon: true,
			draggable: true
		});

		this.popupWindow = popup;
		this.installAdapter(popup);

		popup.subscribe("onShow", function() {
			popup.emit("onPopupShow", { popup: popup });
		});

		popup.subscribe("onClose", function() {
			popup.emit("onPopupClose", { popup: popup });
		});

		var container = popup.getPopupContainer();
		BX.bind(container, "keydown", this.handleKeyDown.bind(this));

		var closeIcon = container.querySelector(".popup-window-close-icon");
		if (closeIcon && phrase("SCHEDULER_PRINT_ARIA_CLOSE") !== "")
		{
			closeIcon.setAttribute("aria-label", phrase("SCHEDULER_PRINT_ARIA_CLOSE"));
		}

		this.layout.content = this.getView(VIEW_SETTINGS).node;

		return popup;
	},

	getPopupId: function()
	{
		if (this.popupId === null)
		{
			var id;
			do
			{
				popupSequence++;
				id = "scheduler-print-settings-" + popupSequence;
			}
			while (BX.PopupWindowManager.getPopupById(id));

			this.popupId = id;
		}

		return this.popupId;
	},

	installAdapter: function(popup)
	{
		var self = this;

		this.nativePopup = {
			show: popup.show.bind(popup),
			close: popup.close.bind(popup),
			destroy: popup.destroy.bind(popup)
		};

		popup.show = function() {
			self.show();
		};

		popup.close = function() {
			self.requestClose();
		};

		popup.destroy = function() {
			self.destroy();
		};
	},

	callNative: function(method)
	{
		this.depth++;

		try
		{
			method();
		}
		finally
		{
			this.depth--;
			this.drain();
		}
	},

	drain: function()
	{
		if (this.depth !== 0)
		{
			return;
		}

		if (this.pendingDestroy)
		{
			this.pendingDestroy = false;
			this.performDestroy();

			return;
		}

		if (this.pendingReopen && this.state === STATE_IDLE)
		{
			this.pendingReopen = false;
			this.startCycle();
		}
	},

	startCycle: function()
	{
		this.cycleId++;
		this.state = STATE_ACTIVE;

		var popup = this.getPopup();

		this.resetSettings();
		this.setView(VIEW_SETTINGS);

		this.shown = true;
		this.callNative(this.nativePopup.show);

		if (this.state !== STATE_ACTIVE)
		{
			return;
		}

		this.getPrinter().closePrintWindow();
		this.applyInitialFocus(popup);
	},

	applyInitialFocus: function(popup)
	{
		var view = this.getView(VIEW_SETTINGS);
		var active = document.activeElement;

		if (active && view.node.contains(active) && isFocusableNow(active))
		{
			return;
		}

		this.focusElement(popup, this.buttons.dateFrom.getContainer());
	},

	focusElement: function(popup, element)
	{
		if (!element)
		{
			return;
		}

		var trap = popup.getFocusTrap ? popup.getFocusTrap() : null;
		if (trap && element.id)
		{
			if (trap.focusBySelector("#" + element.id))
			{
				return;
			}
		}

		element.focus();
	},

	requestClose: function()
	{
		if (this.state !== STATE_ACTIVE)
		{
			return;
		}

		if (this.view === VIEW_EDITOR)
		{
			this.closeEditor();

			return;
		}

		this.finalize();
	},

	finalize: function()
	{
		if (this.state !== STATE_ACTIVE)
		{
			return;
		}

		this.state = STATE_ENDING;
		this.cleanup();
		this.state = STATE_IDLE;
		this.view = null;

		if (this.shown)
		{
			this.shown = false;
			this.callNative(this.nativePopup.close);
		}
		else
		{
			this.drain();
		}
	},

	performDestroy: function()
	{
		var wasShown = this.shown;

		this.state = STATE_DESTROYED;
		this.pendingReopen = false;
		this.pendingDestroy = false;
		this.cleanup();
		this.view = null;
		this.shown = false;

		if (this.nativePopup)
		{
			if (wasShown)
			{
				this.nativePopup.close();
			}

			this.nativePopup.destroy();
		}
	},

	cleanup: function()
	{
		this.unbindChild();
		this.cancelAnnouncements();
		this.clearError(VIEW_SETTINGS);
		this.clearError(VIEW_EDITOR);
		this.getPrinter().closePrintWindow();
		this.editorTarget = null;
	},

	handleKeyDown: function(event)
	{
		if (this.state !== STATE_ACTIVE)
		{
			return;
		}

		if (event.key === "Escape" || event.keyCode === 27)
		{
			event.preventDefault();
			event.stopPropagation();

			this.requestClose();

			return;
		}

		if (event.key === "Enter" || event.keyCode === 13)
		{
			this.handleEnterKey(event);
		}
	},

	handleEnterKey: function(event)
	{
		var target = event.target;

		if (!target || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
		{
			return;
		}

		if (target.tagName === "INPUT" && target.type === "checkbox")
		{
			event.preventDefault();
			target.click();
		}
	},

	setView: function(name)
	{
		if (this.state !== STATE_ACTIVE)
		{
			return;
		}

		this.cancelAnnouncements();

		var popup = this.getPopup();
		var view = this.getView(name);

		this.view = name;

		popup.setContent(view.node);
		popup.setButtons(view.buttons());
		popup.setTitleBar(view.title());
		popup.getPopupContainer().setAttribute("aria-label", view.title());

		if (popup.isShown())
		{
			popup.adjustPosition();
		}
	},

	getView: function(name)
	{
		if (!this.views[name])
		{
			if (name === VIEW_SETTINGS)
			{
				this.views[name] = this.createSettingsView();
			}
			else if (name === VIEW_EDITOR)
			{
				this.views[name] = this.createEditorView();
			}
			else
			{
				this.views[name] = this.createConfirmationView();
			}
		}

		return this.views[name];
	},

	id: function(suffix)
	{
		return this.getPopupId() + "-" + suffix;
	},

	createErrorBlock: function(name)
	{
		var self = this;
		var textNode = BX.create("span", {
			props: {
				className: "scheduler-print-error-text",
				id: this.id("error-" + name)
			}
		});

		var dismiss = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.PLAIN_NO_ACCENT,
			text: "✕",
			className: "scheduler-print-error-dismiss",
			props: {
				type: "button",
				"aria-label": phrase("SCHEDULER_PRINT_ARIA_DISMISS_ERROR")
			},
			onclick: function() {
				self.dismissError(name);
			}
		});

		var dismissNode = dismiss.render();
		var dismissText = dismissNode.querySelector(".ui-btn-text");
		if (dismissText)
		{
			dismissText.setAttribute("aria-hidden", "true");
		}

		var node = BX.create("div", {
			props: {
				className: "scheduler-print-error"
			},
			attrs: {
				hidden: "hidden"
			},
			children: [textNode, dismissNode]
		});

		return {
			node: node,
			text: textNode,
			dismiss: dismiss
		};
	},

	createLiveRegion: function()
	{
		return BX.create("div", {
			props: {
				className: "scheduler-print-visually-hidden"
			},
			attrs: {
				"aria-live": "assertive",
				"aria-atomic": "true"
			}
		});
	},

	createSettingsView: function()
	{
		var self = this;
		var error = this.createErrorBlock(VIEW_SETTINGS);
		var live = this.createLiveRegion();

		var hint = BX.create("div", {
			props: {
				className: "scheduler-print-visually-hidden",
				id: this.id("date-hint")
			},
			text: phrase("SCHEDULER_PRINT_ARIA_DATE_TIME_HINT")
		});

		var options = BX.create("div", {
			props: {
				className: "scheduler-print-options",
				id: this.id("period-group")
			},
			attrs: {
				role: "group",
				"aria-label": phrase("SCHEDULER_PRINT_ARIA_PERIOD_OPTIONS")
			},
			children: [
				this.createRow([
					this.createDateField("from", phrase("SCHEDULER_PRINT_DATE_FROM_TITLE")),
					this.createDateField("to", phrase("SCHEDULER_PRINT_DATE_TO_TITLE"))
				]),
				this.createRow([
					this.createSelectField("format", phrase("SCHEDULER_PRINT_FORMAT_TITLE"), this.getFormatField()),
					this.createSelectField(
						"orientation",
						phrase("SCHEDULER_PRINT_ORIENTATION_TITLE"),
						this.getOrientationField()
					)
				]),
				this.createRow([
					this.createField(null, [
						this.createCheckboxLabel(this.getBorderField(), phrase("SCHEDULER_PRINT_BORDER_TITLE")),
						this.createCheckboxLabel(this.getFitToPageField(), phrase("SCHEDULER_PRINT_FIT_TO_PAGE"))
					])
				])
			]
		});

		var node = BX.create("div", {
			props: {
				className: "scheduler-print-settings",
				id: this.id("print-group")
			},
			attrs: {
				role: "group",
				"aria-label": phrase("SCHEDULER_PRINT_ARIA_PRINT_GROUP")
			},
			children: [error.node, options, hint, live]
		});

		this.layout.periodGroup = options;
		this.layout.printGroup = node;

		this.buttons.print = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.FILLED,
			text: phrase("SCHEDULER_PRINT_BUTTON_TITLE"),
			props: {
				type: "button",
				id: this.id("print")
			},
			onclick: function() {
				self.handlePrintButtonClick();
			}
		});

		this.buttons.cancel = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.PLAIN,
			text: phrase("SCHEDULER_PRINT_CANCEL_BUTTON_TITLE"),
			props: {
				type: "button",
				id: this.id("cancel")
			},
			onclick: function() {
				self.finalize();
			}
		});

		return {
			node: node,
			error: error,
			live: live,
			liveTimer: null,
			marked: [],
			category: null,
			title: function() {
				return phrase("SCHEDULER_PRINT_SETTINGS_TITLE");
			},
			buttons: function() {
				return [self.buttons.print, self.buttons.cancel];
			}
		};
	},

	createEditorView: function()
	{
		var self = this;
		var error = this.createErrorBlock(VIEW_EDITOR);
		var live = this.createLiveRegion();

		this.editorInputs = {
			day: this.createEditorInput("day", phrase("SCHEDULER_PRINT_DAY"), 2),
			month: this.createEditorInput("month", phrase("SCHEDULER_PRINT_MONTH"), 2),
			year: this.createEditorInput("year", phrase("SCHEDULER_PRINT_YEAR"), 4),
			hour: this.createEditorInput("hour", phrase("SCHEDULER_PRINT_HOUR"), 2),
			minute: this.createEditorInput("minute", phrase("SCHEDULER_PRINT_MINUTE"), 2)
		};

		var grid = BX.create("div", {
			props: {
				className: "scheduler-print-editor-grid"
			},
			children: [
				this.editorInputs.day.node,
				this.editorInputs.month.node,
				this.editorInputs.year.node,
				this.editorInputs.hour.node,
				this.editorInputs.minute.node
			]
		});

		var node = BX.create("div", {
			props: {
				className: "scheduler-print-editor"
			},
			children: [error.node, grid, live]
		});

		this.buttons.apply = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.FILLED,
			text: phrase("SCHEDULER_PRINT_APPLY"),
			props: {
				type: "button",
				id: this.id("apply")
			},
			onclick: function() {
				self.applyEditor();
			}
		});

		this.buttons.editorCancel = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.PLAIN,
			text: phrase("SCHEDULER_PRINT_CANCEL_BUTTON_TITLE"),
			props: {
				type: "button",
				id: this.id("editor-cancel")
			},
			onclick: function() {
				self.closeEditor();
			}
		});

		return {
			node: node,
			error: error,
			live: live,
			liveTimer: null,
			marked: [],
			category: null,
			title: function() {
				return self.getEditorTitle();
			},
			buttons: function() {
				return [self.buttons.apply, self.buttons.editorCancel];
			}
		};
	},

	createConfirmationView: function()
	{
		var self = this;

		var node = BX.create("div", {
			props: {
				className: "scheduler-print-alert-container"
			}
		});

		this.buttons.finish = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.FILLED,
			text: phrase("SCHEDULER_PRINT_ALERT_BUTTON_TITLE"),
			props: {
				type: "button",
				id: this.id("finish")
			},
			onclick: function() {
				self.finalize();
			}
		});

		return {
			node: node,
			error: null,
			live: null,
			liveTimer: null,
			marked: [],
			category: null,
			title: function() {
				return phrase("SCHEDULER_PRINT_ALERT_TEXT");
			},
			buttons: function() {
				return [self.buttons.finish];
			}
		};
	},

	getEditorTitle: function()
	{
		var target = this.editorTarget === "to"
			? phrase("SCHEDULER_PRINT_DATE_TO_TITLE")
			: phrase("SCHEDULER_PRINT_DATE_FROM_TITLE");

		return phrase("SCHEDULER_PRINT_EDITOR_TITLE") + ": " + target;
	},

	createEditorInput: function(name, label, maxLength)
	{
		var self = this;
		var input = new BX.UI.System.Input.Input({
			type: "text",
			label: label,
			value: "",
			onInput: function() {
				self.handleEditorInput();
			}
		});

		var node = input.render();
		var field = node.querySelector(".ui-system-input-value");
		var labelNode = node.querySelector(".ui-system-input-label:not(.--error)");

		BX.addClass(node, "scheduler-print-editor-part");

		if (labelNode)
		{
			labelNode.id = this.id("editor-label-" + name);
		}

		if (field)
		{
			field.id = this.id("editor-" + name);
			field.setAttribute("inputmode", "numeric");
			field.setAttribute("autocomplete", "off");
			field.setAttribute("maxlength", String(maxLength));

			if (labelNode)
			{
				field.setAttribute("aria-labelledby", labelNode.id);
			}
		}

		return {
			input: input,
			node: node,
			field: field
		};
	},

	createDateField: function(name, caption)
	{
		var self = this;
		var captionId = this.id("caption-" + name);
		var buttonId = this.id("date-" + name);

		var button = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.Button.AirStyle.OUTLINE_NO_ACCENT,
			text: "",
			className: "scheduler-print-control scheduler-print-control-date",
			props: {
				type: "button",
				id: buttonId,
				"aria-labelledby": captionId + " " + buttonId,
				"aria-describedby": this.id("date-hint")
			},
			onclick: function() {
				self.openEditor(name);
			}
		});

		if (name === "to")
		{
			this.buttons.dateTo = button;
			this.layout.dateTo = button.getContainer();
		}
		else
		{
			this.buttons.dateFrom = button;
			this.layout.dateFrom = button.getContainer();
		}

		return BX.create("div", {
			props: {
				className: "scheduler-print-box"
			},
			children: [
				BX.create("div", {
					props: {
						className: "scheduler-print-caption",
						id: captionId
					},
					text: caption
				}),
				button.getContainer()
			]
		});
	},

	createSelectField: function(name, caption, control)
	{
		control.id = this.id("select-" + name);

		return BX.create("div", {
			props: {
				className: "scheduler-print-box"
			},
			children: [
				BX.create("label", {
					props: {
						className: "scheduler-print-caption",
						htmlFor: control.id
					},
					text: caption
				}),
				control
			]
		});
	},

	createCheckboxLabel: function(control, caption)
	{
		return BX.create("label", {
			props: {
				className: "scheduler-print-control-label"
			},
			children: [
				control,
				BX.create("span", {
					text: caption
				})
			]
		});
	},

	/**
	 *
	 * @param {string} caption
	 * @param {Element} control
	 * @return {Element}
	 */
	createField: function(caption, control)
	{
		var controls = Array.isArray(control) ? control : [control];

		return BX.create("div", {
			props: {
				className: "scheduler-print-box"
			},
			children: [
				BX.type.isNotEmptyString(caption)
					? BX.create("div", { props: { className: "scheduler-print-caption" }, text: caption })
					: null
			].concat(controls)
		});
	},

	/**
	 *
	 * @param {Element[]} fields
	 * @return {Element}
	 */
	createRow: function(fields)
	{
		return BX.create("div", {
			props: {
				className: "scheduler-print-row"
			},
			children: fields
		});
	},

	resetSettings: function()
	{
		var printer = this.getPrinter();

		this.getPopup();

		this.setConfirmedDate("from", printer.getViewportDateFrom());
		this.setConfirmedDate("to", printer.getViewportDateTo());

		var format = this.getFormatField();
		for (var i = 0; i < format.options.length; i++)
		{
			format.options[i].selected = format.options[i].value === this.defaultFormat;
		}

		this.getOrientationField().selectedIndex = 0;
		this.getBorderField().checked = true;
		this.getFitToPageField().checked = true;
	},

	setConfirmedDate: function(name, date)
	{
		if (!BX.type.isDate(date))
		{
			return;
		}

		var button = name === "to" ? this.buttons.dateTo : this.buttons.dateFrom;

		if (name === "to")
		{
			this.confirmedDateTo = date;
		}
		else
		{
			this.confirmedDateFrom = date;
		}

		if (button)
		{
			button.setText(this.formatDate(date));
		}
	},

	getConfirmedDate: function(name)
	{
		return name === "to" ? this.confirmedDateTo : this.confirmedDateFrom;
	},

	openEditor: function(name)
	{
		if (this.state !== STATE_ACTIVE || this.view !== VIEW_SETTINGS)
		{
			return;
		}

		this.editorTarget = name;
		this.clearError(VIEW_EDITOR);

		var date = this.getConfirmedDate(name);
		var parts = {
			day: date.getUTCDate(),
			month: date.getUTCMonth() + 1,
			year: date.getUTCFullYear(),
			hour: date.getUTCHours(),
			minute: date.getUTCMinutes()
		};

		this.getView(VIEW_EDITOR);

		for (var key in this.editorInputs)
		{
			if (this.editorInputs.hasOwnProperty(key))
			{
				this.editorInputs[key].input.setValue(String(parts[key]));
			}
		}

		this.setView(VIEW_EDITOR);
		this.focusElement(this.getPopup(), this.editorInputs.day.field);
	},

	closeEditor: function()
	{
		if (this.state !== STATE_ACTIVE || this.view !== VIEW_EDITOR)
		{
			return;
		}

		var target = this.editorTarget;

		this.clearError(VIEW_EDITOR);
		this.editorTarget = null;
		this.setView(VIEW_SETTINGS);

		var opener = target === "to" ? this.buttons.dateTo : this.buttons.dateFrom;
		this.focusElement(this.getPopup(), opener ? opener.getContainer() : null);
	},

	handleEditorInput: function()
	{
		var view = this.getView(VIEW_EDITOR);
		if (view.category !== null)
		{
			this.clearError(VIEW_EDITOR);
		}
	},

	readEditorParts: function()
	{
		var invalid = [];
		var values = {};

		var year = parseIntegerPart(this.editorInputs.year.input.getValue(), MIN_YEAR, MAX_YEAR);
		var month = parseIntegerPart(this.editorInputs.month.input.getValue(), 1, 12);
		var hour = parseIntegerPart(this.editorInputs.hour.input.getValue(), 0, 23);
		var minute = parseIntegerPart(this.editorInputs.minute.input.getValue(), 0, 59);
		var maxDay = (year !== null && month !== null) ? daysInMonth(year, month) : 31;
		var day = parseIntegerPart(this.editorInputs.day.input.getValue(), 1, maxDay);

		values.year = year;
		values.month = month;
		values.day = day;
		values.hour = hour;
		values.minute = minute;

		for (var key in values)
		{
			if (values.hasOwnProperty(key) && values[key] === null)
			{
				invalid.push(this.editorInputs[key].field);
			}
		}

		return {
			values: values,
			invalid: invalid
		};
	},

	buildDate: function(values)
	{
		var date = new Date(Date.UTC(2000, 0, 1, 0, 0, 0, 0));

		date.setUTCFullYear(values.year, values.month - 1, values.day);
		date.setUTCHours(values.hour, values.minute, 0, 0);

		if (!isFinite(date.getTime()))
		{
			return null;
		}

		var sameParts = (
			date.getUTCFullYear() === values.year
			&& date.getUTCMonth() === values.month - 1
			&& date.getUTCDate() === values.day
			&& date.getUTCHours() === values.hour
			&& date.getUTCMinutes() === values.minute
			&& date.getUTCSeconds() === 0
		);

		return sameParts ? date : null;
	},

	applyEditor: function()
	{
		if (this.state !== STATE_ACTIVE || this.view !== VIEW_EDITOR)
		{
			return;
		}

		var parsed = this.readEditorParts();
		var date = parsed.invalid.length > 0 ? null : this.buildDate(parsed.values);

		if (date === null)
		{
			var marked = parsed.invalid.length > 0 ? parsed.invalid : this.getAllEditorFields();

			this.displayError(VIEW_EDITOR, "input", phrase("SCHEDULER_PRINT_INVALID_DATE_TIME"), marked, marked);
			this.focusElement(this.getPopup(), this.buttons.apply.getContainer());

			return;
		}

		var target = this.editorTarget;

		this.setConfirmedDate(target, date);
		this.revalidate(target === "to" ? "to" : "from");
		this.closeEditor();
	},

	getAllEditorFields: function()
	{
		var fields = [];

		for (var key in this.editorInputs)
		{
			if (this.editorInputs.hasOwnProperty(key))
			{
				fields.push(this.editorInputs[key].field);
			}
		}

		return fields;
	},

	displayError: function(view, category, messageText, invalid, described)
	{
		var target = this.getView(view);
		if (!target.error)
		{
			return;
		}

		this.clearMarks(view);

		target.category = category;
		target.error.text.textContent = messageText;
		setHidden(target.error.node, false);

		var errorId = target.error.text.id;
		var invalidNodes = invalid || [];
		var nodes = invalidNodes.concat(described || []);

		for (var i = 0; i < nodes.length; i++)
		{
			var node = nodes[i];
			if (!node || this.isMarked(target, node))
			{
				continue;
			}

			target.marked.push({
				node: node,
				describedBy: node.getAttribute("aria-describedby")
			});

			if (invalidNodes.indexOf(node) >= 0)
			{
				node.setAttribute("aria-invalid", "true");
			}

			var describedBy = node.getAttribute("aria-describedby");
			node.setAttribute("aria-describedby", describedBy ? describedBy + " " + errorId : errorId);
		}

		this.announce(view, messageText);
	},

	isMarked: function(target, node)
	{
		for (var i = 0; i < target.marked.length; i++)
		{
			if (target.marked[i].node === node)
			{
				return true;
			}
		}

		return false;
	},

	showError: function(error)
	{
		this.displayError(VIEW_SETTINGS, "fallback", error, [], []);
	},

	hideError: function()
	{
		this.clearError(this.view === null ? VIEW_SETTINGS : this.view);
	},

	dismissError: function(view)
	{
		this.clearError(view);

		var popup = this.getPopup();
		if (view === VIEW_EDITOR)
		{
			this.focusElement(popup, this.buttons.apply ? this.buttons.apply.getContainer() : null);
		}
		else
		{
			this.focusElement(popup, this.buttons.print ? this.buttons.print.getContainer() : null);
		}
	},

	clearError: function(view)
	{
		var target = this.views[view];
		if (!target || !target.error)
		{
			return;
		}

		this.cancelAnnounce(view);
		this.clearMarks(view);

		target.category = null;
		target.error.text.textContent = "";
		setHidden(target.error.node, true);

		if (target.live)
		{
			target.live.textContent = "";
		}
	},

	clearMarks: function(view)
	{
		var target = this.views[view];
		if (!target)
		{
			return;
		}

		for (var i = 0; i < target.marked.length; i++)
		{
			var mark = target.marked[i];

			mark.node.removeAttribute("aria-invalid");

			if (mark.describedBy === null)
			{
				mark.node.removeAttribute("aria-describedby");
			}
			else
			{
				mark.node.setAttribute("aria-describedby", mark.describedBy);
			}
		}

		target.marked = [];
	},

	revalidate: function(changed)
	{
		var target = this.views[VIEW_SETTINGS];
		if (!target || target.category === null)
		{
			return;
		}

		var affects = {
			range: ["from", "to"],
			start: ["from"],
			end: ["to"],
			pages: ["from", "to", "format", "orientation", "fitToPage"],
			fallback: ["from", "to", "format", "orientation", "border", "fitToPage"]
		};

		var watched = affects[target.category] || [];
		if (watched.indexOf(changed) >= 0)
		{
			this.clearError(VIEW_SETTINGS);
		}
	},

	announce: function(view, messageText)
	{
		var target = this.views[view];
		if (!target || !target.live)
		{
			return;
		}

		this.cancelAnnounce(view);

		target.live.textContent = "";

		var cycleId = this.cycleId;
		var token = ++this.announceToken;
		var self = this;

		target.liveTimer = setTimeout(function() {
			target.liveTimer = null;

			if (self.state !== STATE_ACTIVE || self.cycleId !== cycleId || self.view !== view)
			{
				return;
			}

			if (self.announceToken !== token)
			{
				return;
			}

			target.live.textContent = messageText;
		}, LIVE_UPDATE_DELAY);
	},

	cancelAnnounce: function(view)
	{
		var target = this.views[view];
		if (!target)
		{
			return;
		}

		this.announceToken++;

		if (target.liveTimer)
		{
			clearTimeout(target.liveTimer);
			target.liveTimer = null;
		}
	},

	cancelAnnouncements: function()
	{
		this.cancelAnnounce(VIEW_SETTINGS);
		this.cancelAnnounce(VIEW_EDITOR);
	},

	handlePrintButtonClick: function()
	{
		if (this.state !== STATE_ACTIVE || this.view !== VIEW_SETTINGS)
		{
			return;
		}

		var printer = this.getPrinter();

		printer.setFormat(this.getFormat());
		printer.setOrientation(this.getOrientation());
		printer.setBorder(this.getBorder());
		printer.setDateFrom(this.getDateFrom());
		printer.setDateTo(this.getDateTo());
		printer.setFitToPage(this.getFitToPage());

		this.clearError(VIEW_SETTINGS);

		try
		{
			printer.print();
		}
		catch (exception)
		{
			this.handlePrintFailure(exception);

			return;
		}

		this.bindChild(printer.getPrintWindow());
		this.setView(VIEW_CONFIRMATION);
		this.focusElement(this.getPopup(), this.buttons.finish.getContainer());
	},

	handlePrintFailure: function(exception)
	{
		var printer = this.getPrinter();
		var category = (exception && BX.type.isNotEmptyString(exception.tasksPrintCategory))
			? exception.tasksPrintCategory
			: "fallback";

		printer.closePrintWindow();

		var dateFrom = this.buttons.dateFrom.getContainer();
		var dateTo = this.buttons.dateTo.getContainer();
		var invalid = [];
		var described = [];
		var messageText = "";

		if (category === "range")
		{
			messageText = exception.message;
			invalid = [dateFrom, dateTo];
			described = [dateFrom, dateTo];
		}
		else if (category === "start")
		{
			messageText = exception.message;
			invalid = [dateFrom];
			described = [dateFrom];
		}
		else if (category === "end")
		{
			messageText = exception.message;
			invalid = [dateTo];
			described = [dateTo];
		}
		else if (category === "pages")
		{
			messageText = exception.message;
			described = [this.layout.periodGroup];
		}
		else
		{
			category = "fallback";
			messageText = phrase("SCHEDULER_PRINT_PREPARATION_ERROR");
			described = [this.layout.printGroup];
		}

		this.displayError(VIEW_SETTINGS, category, messageText, invalid, described);
		this.focusElement(this.getPopup(), this.buttons.print.getContainer());
	},

	bindChild: function(printWindow)
	{
		if (!printWindow)
		{
			return;
		}

		var self = this;
		var cycleId = this.cycleId;

		this.childWindow = printWindow;
		this.childHandlers = {
			beforePrint: function() {},
			afterPrint: function() {
				self.handleChildSignal(cycleId);
			}
		};

		printWindow.addEventListener("beforeprint", this.childHandlers.beforePrint);
		printWindow.addEventListener("afterprint", this.childHandlers.afterPrint);

		this.childTimer = setInterval(function() {
			if (!self.childWindow || self.childWindow.closed)
			{
				self.handleChildSignal(cycleId);
			}
		}, CHILD_POLL_INTERVAL);
	},

	handleChildSignal: function(cycleId)
	{
		if (this.state !== STATE_ACTIVE || this.cycleId !== cycleId)
		{
			return;
		}

		this.finalize();
	},

	unbindChild: function()
	{
		if (this.childTimer)
		{
			clearInterval(this.childTimer);
			this.childTimer = null;
		}

		if (this.childWindow && this.childHandlers && !this.childWindow.closed)
		{
			this.childWindow.removeEventListener("beforeprint", this.childHandlers.beforePrint);
			this.childWindow.removeEventListener("afterprint", this.childHandlers.afterPrint);
		}

		this.childWindow = null;
		this.childHandlers = null;
	},

	/**
	 *
	 * @param {Date} date
	 * @return {string}
	 */
	formatDate: function(date)
	{
		return BX.date.format(
			BX.date.convertBitrixFormat(BX.message("FORMAT_DATETIME")).replace(/:s/g, ""), date, null, true
		);
	},

	isChrome: function()
	{
		return /Chrome/.test(navigator.userAgent) && /Google Inc/.test(navigator.vendor);
	},

	/**
	 *
	 * @return {HTMLSelectElement}
	 */
	getFormatField: function()
	{
		if (this.layout.format === null)
		{
			var self = this;

			this.layout.format = BX.create("select", {
				props: {
					className: "scheduler-print-control scheduler-print-control-select"
				},
				events: {
					change: function() {
						self.revalidate("format");
					}
				},
				children: Object.keys(this.printer.getPaperSizes()).map(function(size) {
					return BX.create("option", {
						text: size,
						attrs: {
							value: size
						},
						props: {
							selected: this.defaultFormat === size
						}
					})
				}, this)

			});
		}

		return this.layout.format;
	},

	/**
	 *
	 * @return {HTMLSelectElement}
	 */
	getOrientationField: function()
	{
		if (this.layout.orientation === null)
		{
			var self = this;

			this.layout.orientation = BX.create("select", {
				props: {
					className: "scheduler-print-control scheduler-print-control-select"
				},
				events: {
					change: function() {
						self.revalidate("orientation");
					}
				},
				children: [
					BX.create("option", {
						text: phrase("SCHEDULER_PRINT_PORTRAIT_TITLE"),
						attrs: {
							value: "portrait"
						}
					}),
					BX.create("option", {
						text: phrase("SCHEDULER_PRINT_LANDSCAPE_TITLE"),
						attrs: {
							value: "landscape"
						}
					})
				]
			});
		}

		return this.layout.orientation;
	},

	/**
	 *
	 * @return {HTMLInputElement}
	 */
	getBorderField: function()
	{
		if (this.layout.border === null)
		{
			var self = this;

			this.layout.border = BX.create("input", {
				attrs: {
					type: "checkbox"
				},
				props: {
					className: "scheduler-print-control-checkbox",
					checked: true
				},
				events: {
					change: function() {
						self.revalidate("border");
					}
				}
			});
		}

		return this.layout.border;
	},

	/**
	 *
	 * @return {HTMLInputElement}
	 */
	getFitToPageField: function()
	{
		if (this.layout.fitToPage === null)
		{
			var self = this;

			this.layout.fitToPage = BX.create("input", {
				attrs: {
					type: "checkbox"
				},
				props: {
					className: "scheduler-print-control-checkbox",
					checked: true
				},
				events: {
					change: function() {
						self.revalidate("fitToPage");
					}
				}
			});
		}

		return this.layout.fitToPage;
	},

	getDateFromField: function()
	{
		this.getPopup();

		return this.layout.dateFrom;
	},

	getDateToField: function()
	{
		this.getPopup();

		return this.layout.dateTo;
	},

	getDateFrom: function()
	{
		return this.confirmedDateFrom !== null
			? this.confirmedDateFrom
			: this.getPrinter().getViewportDateFrom();
	},

	getDateTo: function()
	{
		return this.confirmedDateTo !== null
			? this.confirmedDateTo
			: this.getPrinter().getViewportDateTo();
	},

	getFormat: function()
	{
		var select = this.getFormatField();
		return select.options[select.selectedIndex].value;
	},

	getOrientation: function()
	{
		var select = this.getOrientationField();
		return select.options[select.selectedIndex].value;
	},

	getBorder: function()
	{
		return this.getBorderField().checked;
	},

	getFitToPage: function()
	{
		return this.getFitToPageField().checked;
	}
};


BX.Scheduler.PrintSettingsAlert = function(printer)
{
	this.printer = printer;
	this.owner = controllers.get(printer) || null;
	this.popupWindow = null;
};

BX.Scheduler.PrintSettingsAlert.prototype =
{
	show: function()
	{
		if (this.owner)
		{
			this.owner.setView(VIEW_CONFIRMATION);
		}
	},

	close: function()
	{
		if (this.owner)
		{
			this.owner.finalize();
		}
	},

	getPrinter: function()
	{
		return this.printer;
	},

	getPopup: function()
	{
		return this.owner ? this.owner.getPopup() : null;
	},

	handleBeforePrint: function()
	{
	},

	handleAfterPrint: function()
	{
		this.close();
	}
};

})();
