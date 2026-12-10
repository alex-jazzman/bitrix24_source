/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, main_popup) {
	'use strict';

	// Satellite sub-mode values. Empty string ('') means "equal" (the default) and is never persisted.
	const Mode = Object.freeze({
		EQUAL: '',
		EXCLUDE: 'exclude',
		EMPTY: 'empty'
	});

	// Tag union values. Empty string ('') means "and" (the default) and is never persisted.
	const TagUnion = Object.freeze({
		AND: '',
		OR: 'or'
	});

	// Operator between the member fields, shared with Bitrix\Tasks\Filter\Field\MemberUnion: one value for the whole
	// group of member fields, not one per field. "and" is the default and is never persisted.
	const MemberUnion = Object.freeze({
		AND: 'and',
		OR: 'or'
	});
	const MODE_ID = Object.freeze({
		[Mode.EQUAL]: 'equal',
		[Mode.EXCLUDE]: 'exclude',
		[Mode.EMPTY]: 'empty'
	});
	const MODE_LABEL = Object.freeze({
		[Mode.EQUAL]: 'TASKS_FLT_MODE_EQUAL',
		[Mode.EXCLUDE]: 'TASKS_FLT_MODE_EXCLUDE',
		[Mode.EMPTY]: 'TASKS_FLT_MODE_EMPTY'
	});

	// Field-specific "not set" wording; falls back to MODE_LABEL[EMPTY] for fields not listed here.
	const EMPTY_LABEL = Object.freeze({
		ACCOMPLICE: 'TASKS_FLT_MEMBER_EMPTY',
		AUDITOR: 'TASKS_FLT_MEMBER_EMPTY',
		GROUP_ID: 'TASKS_FLT_GROUP_EMPTY'
	});

	// The tag field speaks in "contains" and folds the all/any union into the positive options: no separate union
	// control, and a vocabulary that fits a set of tags rather than equality.
	const TAG_LABEL = Object.freeze({
		equalAll: 'TASKS_FLT_TAG_EQUAL_ALL',
		equalAny: 'TASKS_FLT_TAG_EQUAL_ANY',
		exclude: 'TASKS_FLT_TAG_EXCLUDE',
		empty: 'TASKS_FLT_TAG_EMPTY'
	});
	const TAG_FIELD_ID = 'TAG';

	// A member field keeps the plain vocabulary of its modes, but its positive match splits in two: the operator tells
	// whether the other member conditions join this one or stand in for it.
	const MEMBER_LABEL = Object.freeze({
		equalAll: 'TASKS_FLT_MODE_EQUAL_ALL_MEMBERS',
		equalAny: 'TASKS_FLT_MODE_EQUAL_ANY_MEMBER'
	});

	// Satellite keys, shared with Bitrix\Tasks\Filter\Field\Mode, TagUnion and MemberUnion.
	const SUB_MODE_SUFFIX = '_subMode';
	const TAG_UNION_KEY = 'TAG_tagLogic';
	const MEMBER_UNION_KEY = 'MEMBER_fieldLogic';

	/**
	 * The keys a field owns in the filter payload. The member operator is left out on purpose: it is one value for the
	 * whole group of member fields, so dropping a single field must not take it down with it.
	 */
	function getSatelliteKeys(fieldId) {
		const keys = [`${fieldId}${SUB_MODE_SUFFIX}`];
		if (fieldId === TAG_FIELD_ID) {
			keys.push(TAG_UNION_KEY);
		}
		return keys;
	}

	/**
	 * The system preset ids every main.ui.filter has: they hold whatever the last apply wrote, not a saved condition.
	 */
	function isAdHocPreset(presetId) {
		return presetId === 'default_filter' || presetId === 'tmp_filter';
	}

	/**
	 * Per-field affordance that lets the user pick a filter mode (equal / not equal / not set) - plus, for the tags
	 * field, the tag union folded into the positive match (all tags / any tag). The picked mode is persisted as a
	 * satellite value next to the field values; the server-side translation lives in Bitrix\Tasks\Helper\Filter.
	 *
	 * A member field folds in the operator between the member fields the same way, with one difference: that operator
	 * is one value for the whole group of member fields, so a control carries a copy of it and never owns the key
	 * alone (see getSatelliteKeys).
	 *
	 * The state logic (getSatelliteValues / applyValues / mode validation / reset / isUnionApplicable) is transport- and
	 * DOM-agnostic and is the unit-tested surface. Mounting on a live main.ui.filter field is done via mount().
	 */
	class FilterFieldMode {
		constructor(options = {}) {
			this.fieldId = options.fieldId;
			this.modes = Array.isArray(options.modes) ? options.modes : ['equal'];
			this.unionAvailable = options.union === true;
			this.memberUnionAvailable = options.memberUnion === true;
			this.onSelect = main_core.Type.isFunction(options.onSelect) ? options.onSelect : null;
			this.mode = Mode.EQUAL;
			this.tagUnion = TagUnion.AND;
			this.memberUnion = MemberUnion.AND;
			this.fieldNode = null;
			this.valueSelector = null;
			this.row = null;
			this.modeChip = null;
			this.menu = null;
			this.openedByKeyboard = false;
		}

		// region state

		isModeAllowed(mode) {
			const id = MODE_ID[mode];
			return main_core.Type.isStringFilled(id) && this.modes.includes(id);
		}
		setMode(mode) {
			this.mode = this.isModeAllowed(mode) ? mode : Mode.EQUAL;
			if (this.mode !== Mode.EQUAL) {
				this.tagUnion = TagUnion.AND;
				this.memberUnion = MemberUnion.AND;
			}
			return this;
		}
		getMode() {
			return this.mode;
		}
		setTagUnion(union) {
			const canUseUnion = this.isUnionApplicable();
			this.tagUnion = canUseUnion && union === TagUnion.OR ? TagUnion.OR : TagUnion.AND;
			return this;
		}
		getTagUnion() {
			return this.tagUnion;
		}
		setMemberUnion(union) {
			const canUseUnion = this.isMemberUnionApplicable();
			this.memberUnion = canUseUnion && union === MemberUnion.OR ? MemberUnion.OR : MemberUnion.AND;
			return this;
		}
		getMemberUnion() {
			return this.memberUnion;
		}

		/**
		 * Reset to the defaults used by an empty filter: equal mode, all tags, all member fields. Called when the filter
		 * is cleared.
		 */
		reset() {
			this.mode = Mode.EQUAL;
			this.tagUnion = TagUnion.AND;
			this.memberUnion = MemberUnion.AND;
			return this;
		}

		/**
		 * True when the control persists nothing: every satellite sits at its default. Both unions are separate
		 * satellites living next to Mode.EQUAL, so the mode alone does not tell whether there is state to drop.
		 */
		isDefault() {
			return this.mode === Mode.EQUAL && this.tagUnion === TagUnion.AND && this.memberUnion === MemberUnion.AND;
		}

		/**
		 * "Not set" mode does not use the value selector.
		 */
		isValueless() {
			return this.mode === Mode.EMPTY;
		}

		/**
		 * The tag union is only meaningful for the tags field, when the union is available and the mode is "equal".
		 */
		isUnionApplicable() {
			return this.fieldId === TAG_FIELD_ID && this.unionAvailable && this.mode === Mode.EQUAL;
		}

		/**
		 * The member operator only speaks for a field that takes part in it, and only in "equal" mode: it joins the
		 * positive member conditions and has nothing to say about an excluded or an empty one.
		 */
		isMemberUnionApplicable() {
			return this.memberUnionAvailable && this.mode === Mode.EQUAL;
		}

		/**
		 * True when the picked condition is not the plain "equal" main.ui.filter renders on its own, so a reader of the
		 * collapsed search line has to be told about it. The tag union counts: "any tag" lives in equal mode and, left
		 * unannotated, is indistinguishable from "all tags". The union is taken through isUnionApplicable(), so a field
		 * with no vocabulary for it is annotated by its mode alone and never by a stray union value. The member operator
		 * counts on the same terms: "any member field" also lives in equal mode.
		 */
		isAnnotated() {
			return this.mode !== Mode.EQUAL || this.isUnionApplicable() && this.tagUnion === TagUnion.OR || this.isMemberUnionApplicable() && this.memberUnion === MemberUnion.OR;
		}

		/**
		 * Only the non-default keys that must be persisted.
		 */
		getSatelliteValues() {
			const values = {};
			if (this.mode !== Mode.EQUAL) {
				values[`${this.fieldId}${SUB_MODE_SUFFIX}`] = this.mode;
			}
			if (this.fieldId === TAG_FIELD_ID && this.unionAvailable && this.tagUnion === TagUnion.OR) {
				values[TAG_UNION_KEY] = TagUnion.OR;
			}

			// The key belongs to the whole group, so every member field on the axis writes the same value.
			if (this.isMemberUnionApplicable() && this.memberUnion === MemberUnion.OR) {
				values[MEMBER_UNION_KEY] = MemberUnion.OR;
			}
			return values;
		}

		/**
		 * Restore the mode from applied filter values (preset round-trip).
		 */
		applyValues(values) {
			const rawMode = main_core.Type.isPlainObject(values) ? values[`${this.fieldId}${SUB_MODE_SUFFIX}`] : Mode.EQUAL;
			this.setMode(main_core.Type.isStringFilled(rawMode) ? rawMode : Mode.EQUAL);
			const rawUnion = main_core.Type.isPlainObject(values) ? values[TAG_UNION_KEY] : TagUnion.AND;
			this.setTagUnion(main_core.Type.isStringFilled(rawUnion) ? rawUnion : TagUnion.AND);
			const rawMemberUnion = main_core.Type.isPlainObject(values) ? values[MEMBER_UNION_KEY] : MemberUnion.AND;
			this.setMemberUnion(main_core.Type.isStringFilled(rawMemberUnion) ? rawMemberUnion : MemberUnion.AND);
			return this;
		}

		// endregion

		// region live mount

		mount(fieldNode) {
			this.fieldNode = fieldNode;
			if (!main_core.Type.isDomNode(this.fieldNode)) {
				return;
			}
			this.valueSelector = this.fieldNode.querySelector('.main-ui-control-entity, .main-ui-square-container, .main-ui-control');

			// Lay the mode select(s) on the same row as the value control, to its left, each styled as a native
			// main.ui.select (compact). The row replaces the value control in the DOM; the value is moved in after the chips.
			this.row = main_core.Tag.render`<div class="tasks-filter-field-mode-row"></div>`;
			main_core.Dom.attr(this.row, 'data-testid', `tasks-filter-field-mode-row-${this.getTestIdFieldId()}`);
			if (main_core.Type.isDomNode(this.valueSelector)) {
				main_core.Dom.insertBefore(this.row, this.valueSelector);
			} else {
				main_core.Dom.append(this.row, this.fieldNode);
			}
			this.modeChip = this.createChip({
				testId: `tasks-filter-field-mode-${this.getTestIdFieldId()}`,
				isEnabled: () => true,
				onOpen: openedByKeyboard => this.openModeMenu(openedByKeyboard)
			});
			this.reserveChipWidth(this.modeChip);
			main_core.Dom.append(this.modeChip, this.row);
			if (main_core.Type.isDomNode(this.valueSelector)) {
				main_core.Dom.addClass(this.valueSelector, 'tasks-filter-field-mode-value');
				main_core.Dom.append(this.valueSelector, this.row);
			}
			this.updateCaption();
			this.updateValueSelector();
			this.syncModeChipTabIndex();
		}
		getTestIdFieldId() {
			return this.fieldId.toLowerCase().replaceAll('_', '-');
		}

		/**
		 * Keep the mode select in the field's natural tab flow. main.ui.filter assigns positive tabindexes to its value
		 * controls; a chip left at tabindex="0" would be visited only after every positive-tabindex field (the browser
		 * walks positive tabindexes first), detached from its own field. Mirroring the value control's tabindex slots the
		 * chip right before its value - elements sharing a tabindex are navigated in DOM order, and the chip precedes the
		 * value in the row.
		 */
		syncModeChipTabIndex() {
			if (!main_core.Type.isDomNode(this.modeChip) || !main_core.Type.isDomNode(this.valueSelector)) {
				return;
			}
			const focusable = this.valueSelector.matches('input, select, textarea') ? this.valueSelector : this.valueSelector.querySelector('input, select, textarea, [tabindex]');
			const raw = main_core.Type.isDomNode(focusable) ? focusable.getAttribute('tabindex') : null;
			const tabIndex = main_core.Type.isStringFilled(raw) ? parseInt(raw, 10) : NaN;
			if (Number.isInteger(tabIndex) && tabIndex > 0) {
				main_core.Dom.attr(this.modeChip, 'tabindex', String(tabIndex));
			}
		}

		/**
		 * Creates an accessible button-like chip: focusable, driven by mouse and keyboard, with aria-expanded synced to
		 * the menu. onOpen(openedByKeyboard) is the only per-chip behaviour; isEnabled() guards a disabled chip.
		 */
		createChip(options) {
			// The chip mimics a native main.ui.select via .main-ui-control + local styles, but must NOT carry the
			// .main-ui-select class: BX.Main.ui.Factory listens on document (focus in capture, click) and turns any
			// .main-ui-select node into a real main.ui.select, JSON.parse-ing its absent data-items - an uncaught crash.
			// The chip is focusable, so this fires on focus before our own click stopPropagation. The arrow/appearance
			// the class used to provide are reproduced in style.css.
			const chip = main_core.Tag.render`
			<span
				class="main-ui-control tasks-filter-field-mode"
				role="button"
				tabindex="0"
				aria-haspopup="menu"
				aria-expanded="false"
			><span class="main-ui-select-name"></span></span>
		`;
			main_core.Dom.attr(chip, 'data-testid', options.testId);
			main_core.Event.bind(chip, 'click', event => {
				event.stopPropagation();
				if (options.isEnabled()) {
					options.onOpen(false);
				}
			});
			main_core.Event.bind(chip, 'keydown', event => {
				if (options.isEnabled() && this.isActivationKey(event)) {
					event.preventDefault();
					event.stopPropagation();
					options.onOpen(true);
				}
			});
			return chip;
		}

		/**
		 * Hidden copies of the captions that keep the value control visible set the chip's max-content width, so switching
		 * between those modes never resizes the chip and never shifts the value next to it. Copies rather than measuring in
		 * JS: the chip is mounted before webfonts have necessarily settled, and a stale measurement would stick. The
		 * valueless "not set" caption is left out on purpose - picking it hides the value and lets the chip fill the row
		 * (see updateValueSelector), so its width must not be reserved permanently.
		 */
		reserveChipWidth(chip) {
			this.getWidthReserveLabelIds().forEach(labelId => {
				const label = main_core.Loc.getMessage(labelId);
				if (!main_core.Type.isStringFilled(label)) {
					return;
				}
				const reserve = main_core.Tag.render`<span class="tasks-filter-field-mode-reserve" aria-hidden="true"></span>`;
				reserve.textContent = label;
				main_core.Dom.append(reserve, chip);
			});
		}
		isActivationKey(event) {
			return event.key === 'Enter' || event.code === 'Space' || event.key === ' ';
		}
		openModeMenu(openedByKeyboard) {
			this.openMenu(this.modeChip, this.getModeMenuItems(), openedByKeyboard);
		}
		openMenu(chip, items, openedByKeyboard) {
			if (this.menu) {
				this.menu.destroy();
			}
			this.openedByKeyboard = openedByKeyboard === true;

			// Give the role="menu" popup an accessible name by reusing the chip's own aria-label (TASKS_FLT_MODE_ARIA),
			// so a screen reader announces the mode the menu belongs to instead of a nameless "menu".
			this.menu = new main_popup.Menu({
				bindElement: chip,
				items,
				ariaLabel: chip.getAttribute('aria-label')
			});
			this.markMenuItemsAsRadio();
			this.menu.subscribe('onShow', () => {
				main_core.Dom.attr(chip, 'aria-expanded', 'true');
			});
			this.menu.subscribe('onAfterShow', () => {
				if (this.openedByKeyboard && this.menu) {
					const navigation = this.menu.getNavigation();
					if (navigation) {
						navigation.focusFirst();
					}
				}
			});
			this.menu.subscribe('onClose', () => {
				main_core.Dom.attr(chip, 'aria-expanded', 'false');
				if (this.openedByKeyboard && main_core.Type.isDomNode(chip)) {
					chip.focus();
				}
			});
			this.menu.show();
			const popupContainer = this.menu.getPopupWindow()?.getPopupContainer();
			if (main_core.Type.isDomNode(popupContainer)) {
				main_core.Dom.attr(popupContainer, 'data-testid', `tasks-filter-field-mode-menu-${this.getTestIdFieldId()}`);
			}
		}

		/**
		 * The options are mutually exclusive, so every item is a radio: aria-checked (set per item in getModeMenuItems) is
		 * not allowed on a plain menuitem and would be announced by nothing. The role cannot come from the item options -
		 * main.popup stamps role="menuitem" over the item attrs (main.popup/src/menu/menu-item.js) - so it is set here, on
		 * the created items. The popup keeps main.popup's own role="menu", which accepts menuitemradio children.
		 */
		markMenuItemsAsRadio() {
			if (!this.menu) {
				return;
			}
			this.menu.getMenuItems().forEach(item => {
				const node = item.getContainer();
				if (main_core.Type.isDomNode(node)) {
					main_core.Dom.attr(node, 'role', 'menuitemradio');
				}
			});
		}

		/**
		 * Selectable options for the mode select: the positive match (getPositiveOptions) first, then exclude and
		 * not-set, which carry no union.
		 */
		getModeOptions() {
			const options = this.getPositiveOptions();
			[Mode.EXCLUDE, Mode.EMPTY].forEach(mode => {
				if (this.isModeAllowed(mode)) {
					options.push(this.buildOption(mode, TagUnion.AND, MemberUnion.AND));
				}
			});
			return options;
		}

		/**
		 * The positive match, offered as two options where the field carries a union: instead of a separate union control
		 * the union is folded in - "equal, all tags" / "equal, any tag" for the tags, "all member fields" / "any member
		 * field" for a member field. A field carries one union at most, and the tags own theirs.
		 */
		getPositiveOptions() {
			if (!this.isModeAllowed(Mode.EQUAL)) {
				return [];
			}
			if (this.fieldId === TAG_FIELD_ID && this.unionAvailable) {
				return [this.buildOption(Mode.EQUAL, TagUnion.AND, MemberUnion.AND), this.buildOption(Mode.EQUAL, TagUnion.OR, MemberUnion.AND)];
			}
			if (this.memberUnionAvailable) {
				return [this.buildOption(Mode.EQUAL, TagUnion.AND, MemberUnion.AND), this.buildOption(Mode.EQUAL, TagUnion.AND, MemberUnion.OR)];
			}
			return [this.buildOption(Mode.EQUAL, TagUnion.AND, MemberUnion.AND)];
		}

		/**
		 * Caption ids the chip reserves width for: every option that leaves the value control on the row.
		 */
		getWidthReserveLabelIds() {
			return this.getModeOptions().filter(option => option.mode !== Mode.EMPTY).map(option => option.labelId);
		}
		buildOption(mode, union, memberUnion) {
			return {
				mode,
				union,
				memberUnion,
				labelId: this.resolveLabelId(mode, union, memberUnion)
			};
		}

		/**
		 * Message id for a (mode, union) pair. The tag field uses the "contains" vocabulary with the union folded in;
		 * a member field spells its operator out in the positive match; "not set" is field-specific (no tags / not set /
		 * no project); the remaining valued modes share the plain per-mode label.
		 */
		resolveLabelId(mode, union, memberUnion) {
			if (this.fieldId === TAG_FIELD_ID && this.unionAvailable) {
				if (mode === Mode.EXCLUDE) {
					return TAG_LABEL.exclude;
				}
				if (mode === Mode.EMPTY) {
					return TAG_LABEL.empty;
				}
				return union === TagUnion.OR ? TAG_LABEL.equalAny : TAG_LABEL.equalAll;
			}
			if (mode === Mode.EMPTY) {
				return EMPTY_LABEL[this.fieldId] || MODE_LABEL[Mode.EMPTY];
			}
			if (this.memberUnionAvailable && mode === Mode.EQUAL) {
				return memberUnion === MemberUnion.OR ? MEMBER_LABEL.equalAny : MEMBER_LABEL.equalAll;
			}
			return MODE_LABEL[mode];
		}

		/**
		 * Menu items for the current state. The picked option is marked with aria-checked, so a screen reader tells the
		 * selected mode from the rest instead of announcing every option alike; the items are rebuilt on every open
		 * (openMenu), so picking another mode moves the mark. The radio role the attribute needs is put on by
		 * markMenuItemsAsRadio().
		 */
		getModeMenuItems() {
			const currentKey = this.getOptionKey({
				mode: this.mode,
				union: this.tagUnion,
				memberUnion: this.memberUnion
			});
			return this.getModeOptions().map(option => {
				const key = this.getOptionKey(option);
				return {
					text: main_core.Loc.getMessage(option.labelId),
					dataset: {
						testid: `tasks-filter-field-mode-option-${key}`
					},
					attrs: {
						'aria-checked': key === currentKey ? 'true' : 'false'
					},
					onclick: () => this.selectOption(option.mode, option.union, option.memberUnion)
				};
			});
		}
		getOptionKey(option) {
			if (option.mode === Mode.EXCLUDE) {
				return 'exclude';
			}
			if (option.mode === Mode.EMPTY) {
				return 'empty';
			}

			// One union per field at most, so both axes name their positive options alike.
			const isAnyUnion = option.union === TagUnion.OR || option.memberUnion === MemberUnion.OR;
			return isAnyUnion ? 'equal-any' : 'equal-all';
		}

		/**
		 * Apply a picked option and hand it to the owner: the operator between the member fields is one value for the
		 * group, so a pick on this field has to reach the rest of it (FilterFieldModeManager.onOptionSelected).
		 */
		selectOption(mode, union, memberUnion) {
			this.setMode(mode);
			this.setTagUnion(union);
			this.setMemberUnion(memberUnion);
			this.updateCaption();
			this.updateValueSelector();
			if (this.onSelect) {
				this.onSelect(this);
			}
			if (this.menu) {
				this.menu.close();
			}
		}
		updateCaption() {
			this.updateModeCaption();
		}
		updateModeCaption() {
			if (!main_core.Type.isDomNode(this.modeChip)) {
				return;
			}
			const label = main_core.Loc.getMessage(this.getModeLabelId());
			this.setChipCaption(this.modeChip, label);
			main_core.Dom.attr(this.modeChip, 'aria-label', main_core.Loc.getMessage('TASKS_FLT_MODE_ARIA', {
				'#MODE#': label
			}));
		}

		/**
		 * Caption message id for the current selection - the label the select shows.
		 */
		getModeLabelId() {
			return this.resolveLabelId(this.mode, this.tagUnion, this.memberUnion);
		}

		/**
		 * Writes the caption into the select's name node (native main.ui.select markup), preserving the arrow. Falls back
		 * to the chip's own text if the name node is missing.
		 */
		setChipCaption(chip, label) {
			if (!main_core.Type.isDomNode(chip)) {
				return;
			}
			const nameNode = chip.querySelector('.main-ui-select-name');
			if (main_core.Type.isDomNode(nameNode)) {
				nameNode.textContent = label;
			} else {
				chip.textContent = label;
			}
		}

		/**
		 * "Not set" mode: the value is irrelevant (the server ignores it), so instead of greying a box that may still show
		 * stale content, we drop the value control from the row and let the mode select fill the width - a clear full-width
		 * "not set". The selection stays in the DOM (just hidden) and returns when a value-bearing mode is picked again.
		 */
		updateValueSelector() {
			const valueless = this.isValueless();
			if (main_core.Type.isDomNode(this.row)) {
				if (valueless) {
					main_core.Dom.addClass(this.row, 'tasks-filter-field-mode-row--valueless');
				} else {
					main_core.Dom.removeClass(this.row, 'tasks-filter-field-mode-row--valueless');
				}
			}
			if (main_core.Type.isDomNode(this.valueSelector)) {
				main_core.Dom.attr(this.valueSelector, 'aria-hidden', valueless ? 'true' : 'false');
			}
		}

		// endregion
	}

	/**
	 * Mounts mode affordances onto the fields of a live main.ui.filter instance. Controls are attached when the
	 * filter popup opens (BX.Main.Filter:show), so every configured field present in the current preset gets the
	 * affordance without requiring the user to focus it. The core is not forked. Mounting is idempotent: a field that
	 * already carries the control is only rehydrated from the applied values.
	 */
	class FilterFieldModeManager {
		constructor(filterId, fields, values = {}, presets = {}) {
			this.filterId = filterId;
			this.fields = main_core.Type.isPlainObject(fields) ? fields : {};
			// Satellite values of the filter applied on page load. The value control lives in the DOM, the mode
			// does not, so until a control is mounted these are the only carrier of the saved mode.
			this.satellites = main_core.Type.isPlainObject(values) ? {
				...values
			} : {};
			// Satellite values per saved preset. A preset switch rebuilds the field list from the preset
			// descriptors, which know nothing about the mode, so this map is what the new state is restored from.
			this.presetSatellites = main_core.Type.isPlainObject(presets) ? {
				...presets
			} : {};
			// Fields whose mode has been reset from outside the popup, until the apply the reset precedes goes through.
			// The map above mirrors what the server holds for a preset, so a reset is remembered here, not written in
			// (applyPendingResets / clearPendingResets).
			this.pendingResets = new Set();
			this.controls = new Map();
			this.hookedFilters = new WeakSet();
			this.observedFilters = new WeakSet();
			this.showHandler = this.onFilterShow.bind(this);
			this.beforeApplyHandler = this.onFilterBeforeApply.bind(this);
			this.squaresHandler = this.onSquaresUpdate.bind(this);
			this.squareRemoveHandler = this.onSquareRemove.bind(this);
			this.selectHandler = this.onOptionSelected.bind(this);
			this.squareHookedFilters = new WeakSet();
			this.presetHookedFilters = new WeakSet();
			this.presetApplyHookedFilters = new WeakSet();
			this.presetModifiedHookedFilters = new WeakSet();
		}
		subscribe() {
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:show', this.showHandler);
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:beforeApply', this.beforeApplyHandler);
			main_core_events.EventEmitter.subscribe('BX.Filter.Search:beforeSquaresUpdate', this.squaresHandler);
			this.installHooksOnLiveFilter();
			return this;
		}

		/**
		 * The registered instance of our filter, or null when main.ui.filter has not registered it (yet).
		 */
		getLiveFilter() {
			const manager = main_core.Type.isObject(BX.Main) ? BX.Main.filterManager : null;
			if (!manager || !main_core.Type.isFunction(manager.getById)) {
				return null;
			}
			return manager.getById(this.filterId) || null;
		}

		/**
		 * Hook the registered filter instance right away instead of waiting for the first BX.Main.Filter:show.
		 * Applying an already saved filter from the search line or by clicking a value in the grid collects the field
		 * values without ever opening the popup, and an unhooked collector drops the satellites from that snapshot.
		 * Mounting still waits for the popup: it needs the field nodes, which the search line does not build.
		 *
		 * This runs once per page, from subscribe(), which is also what makes the search-line redraw a one-shot.
		 */
		installHooksOnLiveFilter() {
			const filter = this.getLiveFilter();
			if (!filter) {
				return;
			}
			this.installValueHook(filter);
			this.installSquareRemoveHook(filter);
			this.installPresetSaveHook(filter);
			this.installPresetApplyHook(filter);
			this.installPresetModifiedHook(filter);
			this.refreshSquares(filter);
		}
		onFilterShow(event) {
			const [filter] = event.getData();
			if (!filter || !main_core.Type.isFunction(filter.getParam) || filter.getParam('FILTER_ID') !== this.filterId) {
				return;
			}
			this.installValueHook(filter);
			this.installFieldObserver(filter);
			this.installSquareRemoveHook(filter);
			this.installPresetSaveHook(filter);
			this.installPresetApplyHook(filter);
			this.installPresetModifiedHook(filter);
			this.mountFields(filter);
		}

		/**
		 * Catch a preset switch on our own filter. Wrapping the preset object of this instance rather than listening to
		 * BX.Main.Filter:onApplyPreset: that event carries the preset id alone, and the system ids (default_filter,
		 * tmp_filter) exist in every main.ui.filter of the page, so another filter switching presets would drop our state.
		 * The switch straddles the original call - the order each half depends on is spelled out on the half itself.
		 */
		installPresetApplyHook(filter) {
			if (this.presetApplyHookedFilters.has(filter) || !main_core.Type.isFunction(filter.getPreset)) {
				return;
			}
			const preset = filter.getPreset();
			if (!preset || !main_core.Type.isFunction(preset.applyPreset)) {
				return;
			}
			this.presetApplyHookedFilters.add(filter);
			const original = preset.applyPreset.bind(preset);
			preset.applyPreset = (presetId, noValues, ...rest) => {
				this.adoptPresetState(this.resolveAppliedPresetId(presetId, noValues));
				const result = original(presetId, noValues, ...rest);
				this.remountAfterPreset(filter);
				return result;
			};
		}

		/**
		 * The preset id the core actually applies: applyPreset() forces default_filter for a no-values reset and falls
		 * back to it for a blank id, so resetPreset() must not restore the modes of the preset it has just reset.
		 */
		resolveAppliedPresetId(presetId, noValues) {
			if (noValues || !main_core.Type.isStringFilled(presetId)) {
				return 'default_filter';
			}
			return presetId;
		}

		/**
		 * Make the target preset's modes effective before the core touches anything. Preset.applyPreset() first calls
		 * Search.updatePreset(), which emits BX.Filter.Search:beforeSquaresUpdate synchronously, and only then rebuilds
		 * the field list - so a state switched after the original call would leave the collapsed line spelling out the
		 * mode of the preset being left. The mounted controls go down with the field list that rebuild is about to
		 * destroy, and until then they outvote the satellites (see collectSatellites), so they are dropped here too.
		 */
		adoptPresetState(presetId) {
			const saved = this.presetSatellites[presetId];
			this.controls.clear();
			this.satellites = main_core.Type.isPlainObject(saved) ? {
				...saved
			} : {};
			this.applyPendingResets();
		}

		/**
		 * Take the fields reset since the last apply back out of the rehydrated state. resetFieldMode() cannot drop them
		 * from the preset map instead: that map mirrors what the server has saved for the preset, and a reset that lands
		 * in tmp_filter - which is where a mode switched over a preset now goes, see installPresetModifiedHook - leaves
		 * the saved preset untouched, so coming back to it must restore the mode it really carries.
		 *
		 * Applying a mark does not use it up - it lives until the filter is actually applied (clearPendingResets). One
		 * rehydration would not be enough: a reset from outside the popup is rehydrated twice before its own apply,
		 * because Api.setFilter(checkFields: true) applies the named preset, finds it modified, and applies tmp_filter
		 * for the ad-hoc snapshot it sends instead. A mark used up by the first switch would let the second one restore
		 * the mode of that same field from presetSatellites['tmp_filter'], left there by an earlier ad-hoc apply,
		 * straight over the reset.
		 */
		applyPendingResets() {
			this.pendingResets.forEach(fieldId => this.forgetSatellites(fieldId));
		}

		/**
		 * Drop the marks: the apply they were waiting for has collected its values, so they have nothing left to do.
		 */
		clearPendingResets() {
			this.pendingResets.clear();
		}

		/**
		 * Put the mode affordances back on the rebuilt field list. Preset.applyPreset() rebuilds it through
		 * cleanNode + createControl and returns still before _onPresetClick reaches applyFilter(), so mounting
		 * synchronously right here is what keeps the mode of the target preset: the field observer catches up in a
		 * microtask, by which time the apply has already written "equal" over the preset it just opened.
		 */
		remountAfterPreset(filter) {
			// The rebuild replaced the field nodes, so the controls left pointing at a detached one went down with it.
			const container = main_core.Type.isFunction(filter.getFieldListContainer) ? filter.getFieldListContainer() : null;
			if (main_core.Type.isDomNode(container)) {
				this.dropDetachedControls(container);
			}
			this.mountFields(filter);
		}
		getCurrentPresetId(filter) {
			const preset = main_core.Type.isFunction(filter.getPreset) ? filter.getPreset() : null;
			return preset && main_core.Type.isFunction(preset.getCurrentPresetId) ? preset.getCurrentPresetId() : null;
		}

		/**
		 * Keep the preset map in step with what the core persists. updatePreset() is the single save point - it
		 * collects the values through the hooked collector, so whatever it writes for a preset is exactly what our
		 * satellites are at that moment. Without this a preset saved in this session would be missing from the
		 * page-load map, and switching away and back to it would restore nothing and then overwrite the saved mode.
		 */
		installPresetSaveHook(filter) {
			if (this.presetHookedFilters.has(filter) || !main_core.Type.isFunction(filter.updatePreset)) {
				return;
			}
			this.presetHookedFilters.add(filter);
			const original = filter.updatePreset.bind(filter);
			// eslint-disable-next-line no-param-reassign -- intentionally wrap the core saver; the core is not forked
			filter.updatePreset = (presetId, ...rest) => {
				const id = main_core.Type.isStringFilled(presetId) ? presetId : this.getCurrentPresetId(filter);
				if (main_core.Type.isStringFilled(id)) {
					const satellites = this.collectSatellites();
					if (Object.keys(satellites).length > 0) {
						this.presetSatellites[id] = satellites;
					} else {
						delete this.presetSatellites[id];
					}
				}

				// The satellites are collected, so whatever a reset kept out of them is already out. This is the only
				// point on the apply path - every apply goes through updatePreset (Filter.applyFilter) - and therefore
				// the only place a mark may be dropped: dropping it earlier is what would let a mode back in
				// (applyPendingResets), dropping it later would let it reach an unrelated preset switch.
				this.clearPendingResets();
				return original(presetId, ...rest);
			};
		}

		/**
		 * Make a mode switched on top of a named preset count as a modification of that preset, the way switching any
		 * ordinary field value does. Presets.isPresetValuesModified() walks the keys of the preset alone, and those come
		 * from its FIELDS descriptors - the satellites are no declared filter field and never reach them, so a mode
		 * switch is invisible to the core in both directions. Left alone, _onFindButtonClick() takes the "preset
		 * unchanged" branch, whose applyFilter(false, presetId) sends the current values to updatePreset() with save=Y:
		 * a mode switched over a named preset would silently overwrite what the preset has saved, while switching a value
		 * drops the filter to tmp_filter and leaves the preset be.
		 *
		 * Wrapping the method of our own Presets instance rather than forking the core, and only widening its verdict -
		 * nothing the core already calls modified can be lost here. Order does not matter to this hook: the wrapper reads
		 * the state at call time, and every caller (_onFindButtonClick, Api.setFilter) asks before it picks a branch.
		 */
		installPresetModifiedHook(filter) {
			if (this.presetModifiedHookedFilters.has(filter) || !main_core.Type.isFunction(filter.getPreset)) {
				return;
			}
			const preset = filter.getPreset();
			if (!preset || !main_core.Type.isFunction(preset.isPresetValuesModified)) {
				return;
			}
			this.presetModifiedHookedFilters.add(filter);
			const original = preset.isPresetValuesModified.bind(preset);
			preset.isPresetValuesModified = (presetId, ...rest) => original(presetId, ...rest) || this.isModeChangedOverNamedPreset(presetId);
		}

		/**
		 * Reset every mounted control when the filter is cleared. main.ui.filter emits beforeApply with action 'clear'
		 * from resetFilter() BEFORE it collects the field values for the new (empty) snapshot, so resetting here also
		 * clears the stale satellite values that the value hook would otherwise append to SET_FILTER.
		 */
		onFilterBeforeApply(event) {
			const [filterId, params] = event.getData();
			if (filterId !== this.filterId) {
				return;
			}
			const action = main_core.Type.isPlainObject(params) ? params.action : null;
			if (action !== 'clear') {
				return;
			}
			this.satellites = {};
			this.controls.forEach(control => {
				control.reset();
				control.updateCaption();
				control.updateValueSelector();
			});
		}

		/**
		 * Reflect the picked mode in the collapsed search-line square. main.ui.filter composes every square as
		 * "<LABEL>: <value>" from the field descriptors of a mutable presetData clone, and fires
		 * BX.Filter.Search:beforeSquaresUpdate just before it builds them - so the core is not forked. The plain "equal"
		 * default is left as main draws it; a valued condition - exclude, or the tags "any tag" union - prefixes the value
		 * with its caption; the valueless "empty" modes have no field descriptor of their own, so a synthetic one is
		 * injected. The mode comes from the effective state
		 * (getEffectiveControls), not from the mounted controls alone, so the square carries the applied mode on a freshly
		 * loaded page too - before the popup has ever been opened there is no control to read it from.
		 *
		 * A named preset is drawn as its name plus the ADDITIONAL delta over it, its own conditions folded into that name,
		 * so only a mode switched on top of the preset is spelled out (isModeChangedOverPreset) - and it is spelled out in
		 * ADDITIONAL even when the condition it belongs to sits in the preset's own FIELDS, which are left untouched.
		 */
		onSquaresUpdate(event) {
			const [presetData, search] = event.getData();
			if (!main_core.Type.isPlainObject(presetData) || !search) {
				return;
			}
			const filter = search.parent;
			if (!filter || !main_core.Type.isFunction(filter.getParam) || filter.getParam('FILTER_ID') !== this.filterId) {
				return;
			}

			// tmp/default filters render presetData.FIELDS; a saved preset renders presetData.ADDITIONAL (see setPreset).
			const isAdHoc = isAdHocPreset(presetData.ID);
			const target = isAdHoc ? presetData.FIELDS : presetData.ADDITIONAL;
			if (!main_core.Type.isArray(target)) {
				return;
			}
			const stringType = main_core.Type.isPlainObject(filter.types) ? filter.types.STRING : 'string';
			// The rendered ADDITIONAL of a named preset holds the delta alone, so a condition of the preset itself
			// is looked up in its own FIELDS - read-only, the annotated copy always goes to the rendered list.
			const fallback = isAdHoc ? null : presetData.FIELDS;
			this.getEffectiveControls().forEach((control, fieldId) => {
				if (!control.isAnnotated()) {
					return;
				}
				if (!isAdHoc && !this.isModeChangedOverPreset(presetData.ID, fieldId, control)) {
					return;
				}
				const caption = main_core.Loc.getMessage(control.getModeLabelId());
				if (!main_core.Type.isStringFilled(caption)) {
					return;
				}
				const index = this.findDescriptorIndex(target, fieldId);
				const base = index >= 0 ? target[index] : this.findDescriptor(fallback, fieldId);
				const value = this.buildAnnotatedValue(control, caption, base);
				if (!main_core.Type.isStringFilled(value)) {
					return;
				}
				const label = this.resolveFieldLabel(filter, fieldId, base);
				const descriptor = this.buildTextSquare(fieldId, label, value, stringType, base);
				if (index >= 0) {
					target[index] = descriptor;
				} else {
					target.push(descriptor);
				}
			});
		}

		/**
		 * True when the field's satellites differ from the ones the preset saved - the user switched the condition on
		 * top of it. A named preset is rendered as its name plus the delta over it and never spells out its own
		 * conditions (Search.setPreset), so a mode that came from the preset is already covered by that name, while a
		 * mode switched over it has nothing on screen to speak for it. Both satellites of a field count: the tag union
		 * changes the condition just as the mode does, and so does the operator between the member fields.
		 */
		isModeChangedOverPreset(presetId, fieldId, control) {
			const stored = this.presetSatellites[presetId];
			const saved = main_core.Type.isPlainObject(stored) ? stored : {};
			const effective = control.getSatelliteValues();
			// The shared operator belongs to the condition of every field it applies to and to no other: a member field
			// sitting in another mode says nothing about how the positive conditions join.
			const keys = control.isMemberUnionApplicable() ? [...getSatelliteKeys(fieldId), MEMBER_UNION_KEY] : getSatelliteKeys(fieldId);
			return keys.some(key => (saved[key] ?? '') !== (effective[key] ?? ''));
		}

		/**
		 * True when any configured field carries satellites the named preset did not save - the modification the core
		 * cannot see (installPresetModifiedHook). Only a named preset is compared: the system ids hold whatever the last
		 * apply wrote, so a filter that is already ad-hoc has no saved condition to differ from, and the core never asks
		 * about them either.
		 */
		isModeChangedOverNamedPreset(presetId) {
			if (!main_core.Type.isStringFilled(presetId) || isAdHocPreset(presetId)) {
				return false;
			}
			return [...this.getEffectiveControls()].some(([fieldId, control]) => this.isModeChangedOverPreset(presetId, fieldId, control));
		}

		/**
		 * The text an annotated square carries: the caption alone for a valueless "not set" mode, and the caption in front
		 * of the value main resolved for the field otherwise. An empty string means there is nothing to annotate - a valued
		 * condition whose value is not on screen.
		 */
		buildAnnotatedValue(control, caption, base) {
			if (control.getMode() === Mode.EMPTY) {
				return caption;
			}
			const valueText = base ? this.resolveSquareValueText(base) : '';
			return main_core.Type.isStringFilled(valueText) ? `${caption} ${valueText}` : '';
		}
		findDescriptorIndex(list, fieldId) {
			if (!main_core.Type.isArray(list)) {
				return -1;
			}
			return list.findIndex(descriptor => main_core.Type.isPlainObject(descriptor) && descriptor.NAME === fieldId);
		}
		findDescriptor(list, fieldId) {
			const index = this.findDescriptorIndex(list, fieldId);
			return index >= 0 ? list[index] : null;
		}

		/**
		 * Redraw the collapsed search line once, right after the hooks are in place. main.ui.filter builds its squares
		 * inside Filter.init - getSearch().updatePreset(getParam('CURRENT_PRESET')) - and fires
		 * BX.Filter.Search:beforeSquaresUpdate exactly once, before this extension is even loaded: on a page rendered with
		 * a mode applied there is no event left for onSquaresUpdate to annotate. Replaying the core's own init call
		 * re-emits the event and rebuilds from the very same data; it touches the search line only - no apply, no grid
		 * reload, no SET_FILTER, no saved settings. Skipped unless a field really carries a mode to spell out, so a filter
		 * without modes is never repainted.
		 */
		refreshSquares(filter) {
			if (!this.hasAnnotatedMode()) {
				return;
			}
			const search = main_core.Type.isFunction(filter.getSearch) ? filter.getSearch() : null;
			if (!search || !main_core.Type.isFunction(search.updatePreset) || !main_core.Type.isFunction(filter.getParam)) {
				return;
			}
			const presetData = filter.getParam('CURRENT_PRESET');
			if (main_core.Type.isPlainObject(presetData)) {
				search.updatePreset(presetData);
			}
		}

		/**
		 * True when some field carries a condition the square has to spell out (FilterFieldMode.isAnnotated). The plain
		 * "equal" default is what main.ui.filter has already drawn on its own, so it is nothing to redraw for.
		 */
		hasAnnotatedMode() {
			return [...this.getEffectiveControls().values()].some(control => control.isAnnotated());
		}
		resolveFieldLabel(filter, fieldId, base) {
			if (base && main_core.Type.isStringFilled(base.LABEL)) {
				return base.LABEL;
			}
			const config = main_core.Type.isFunction(filter.getFieldByName) ? filter.getFieldByName(fieldId) : null;
			return config && main_core.Type.isStringFilled(config.LABEL) ? config.LABEL : fieldId;
		}

		/**
		 * The value text main would show for a selector square: the resolved labels of the picked items.
		 */
		resolveSquareValueText(descriptor) {
			const values = main_core.Type.isPlainObject(descriptor.VALUES) ? descriptor.VALUES : {};
			const label = values._label;
			if (main_core.Type.isArray(label)) {
				return label.join(', ');
			}
			if (main_core.Type.isPlainObject(label)) {
				return Object.keys(label).map(key => label[key]).join(', ');
			}
			return main_core.Type.isStringFilled(label) ? label : '';
		}

		/**
		 * A square descriptor prepareSquaresData renders as "<LABEL>: <VALUE>" (its default branch). item.name keeps the
		 * field id so main's native square delete still targets the right control.
		 */
		buildTextSquare(fieldId, label, value, stringType, base) {
			return {
				NAME: fieldId,
				LABEL: label,
				TYPE: stringType,
				VALUE: value,
				ICON: base && 'ICON' in base ? base.ICON : null
			};
		}

		/**
		 * Deleting a collapsed square (the native x in the search line) clears the field's value control but not our
		 * satellite mode, and it re-applies with action 'apply', so onFilterBeforeApply's clear-reset does not
		 * fire. Left alone an exclude/empty field would keep its mode, and the injected empty square would reappear. A
		 * capture-phase listener resets our control before main's own bubble-phase handler collects the field values, so
		 * the mode is dropped together with the value. Capture is required: main binds its handler with BX.bind (bubble),
		 * so a bubble listener of ours would run after it - too late.
		 */
		installSquareRemoveHook(filter) {
			if (this.squareHookedFilters.has(filter) || !main_core.Type.isFunction(filter.getSearch)) {
				return;
			}
			const search = filter.getSearch();
			const container = search && main_core.Type.isFunction(search.getContainer) ? search.getContainer() : null;
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			this.squareHookedFilters.add(filter);
			container.addEventListener('click', this.squareRemoveHandler, true);
		}
		onSquareRemove(event) {
			const target = event.target;
			if (!main_core.Type.isDomNode(target) || !main_core.Type.isFunction(target.closest)) {
				return;
			}
			const deleteButton = target.closest('.main-ui-square-delete');
			const square = deleteButton ? deleteButton.closest('.main-ui-square') : null;
			if (!square) {
				return;
			}
			const fieldId = this.getSquareFieldId(square);
			if (!fieldId) {
				return;
			}
			this.resetFieldMode(fieldId);
		}

		/**
		 * Drop a field back to the default mode, wherever its state currently lives. Callers outside the popup
		 * (a grid cell filtering by its own value) need the mode gone before they apply, or the field would keep
		 * excluding what the caller means to filter by.
		 */
		resetFieldMode(fieldId) {
			// The page state goes first, and the field is marked as reset: an apply from outside the popup runs through
			// applyPreset, which rehydrates the satellites from the preset map, so the mode saved there would otherwise
			// come straight back over the reset (see applyPendingResets).
			this.forgetSatellites(fieldId);
			this.pendingResets.add(fieldId);
			const control = this.controls.get(fieldId);
			if (!control) {
				// Nothing mounted yet (the popup was never opened this session): the mode lived only in the state
				// dropped above.
				return;
			}

			// Checking the mode alone would leave TAG_tagLogic=or behind, and the union would come back with the
			// re-added field.
			if (control.isDefault()) {
				return;
			}
			control.reset();
			control.updateCaption();
			control.updateValueSelector();
		}
		getSquareFieldId(square) {
			const raw = square.getAttribute('data-item');
			if (!main_core.Type.isStringFilled(raw)) {
				return null;
			}
			try {
				const item = JSON.parse(raw);
				return main_core.Type.isPlainObject(item) && main_core.Type.isStringFilled(item.name) ? item.name : null;
			} catch (error) {
				return null;
			}
		}

		/**
		 * Wraps the filter's value collector so the satellite values of every mounted control ride along in
		 * SET_FILTER. getFilterFieldsValues() is the single collection point for every apply path (updatePreset,
		 * _onFindButtonClick), so hooking it once is enough. Additive and idempotent: only non-default keys are appended,
		 * so default filters stay clean and reverting a mode drops the key on the next full snapshot.
		 */
		installValueHook(filter) {
			if (this.hookedFilters.has(filter) || !main_core.Type.isFunction(filter.getFilterFieldsValues)) {
				return;
			}
			this.hookedFilters.add(filter);
			const original = filter.getFilterFieldsValues.bind(filter);
			// eslint-disable-next-line no-param-reassign -- intentionally wrap the core collector; the core is not forked
			filter.getFilterFieldsValues = () => {
				const values = original();
				Object.assign(values, this.collectSatellites());
				return values;
			};
		}

		/**
		 * The satellite payload as of now: the state carried over from the page load or from the applied preset for
		 * fields with no control yet, plus the live state of every mounted control - a mounted control owns its keys
		 * (see forgetSatellites), so it always wins.
		 */
		collectSatellites() {
			// Removing a field saves synchronously, before the observer runs. Do not create a popup for unmounted controls.
			if (this.controls.size > 0) {
				const filter = this.getLiveFilter();
				const container = filter && main_core.Type.isFunction(filter.getFieldListContainer) ? filter.getFieldListContainer() : null;
				if (main_core.Type.isDomNode(container)) {
					this.dropDetachedControls(container);
				}
			}
			const values = {
				...this.satellites
			};
			this.controls.forEach(control => {
				Object.assign(values, control.getSatelliteValues());
			});
			return values;
		}

		/**
		 * The mode state of every configured field as of now, keyed by field id. A mounted control is the state of its
		 * field and always wins - it owns its keys (see forgetSatellites), so reverting a mode there must not lose to the
		 * satellite the page was rendered with. A field with no control gets a detached control hydrated from the same
		 * satellites: for a field the popup has never built, they are the only carrier of the applied mode.
		 */
		getEffectiveControls() {
			const values = this.collectSatellites();
			const controls = new Map();
			Object.keys(this.fields).forEach(fieldId => {
				const descriptor = this.fields[fieldId];
				if (!main_core.Type.isPlainObject(descriptor)) {
					return;
				}
				const mounted = this.controls.get(fieldId);
				if (mounted) {
					controls.set(fieldId, mounted);
					return;
				}
				const control = new FilterFieldMode({
					fieldId,
					modes: descriptor.modes,
					union: descriptor.union,
					memberUnion: descriptor.memberUnion
				});
				controls.set(fieldId, control.applyValues(values));
			});
			return controls;
		}

		/**
		 * Spread an option picked on one member field over the group it belongs to: the operator is one value, so the
		 * other mounted controls have to show it, and the page state has to carry it for the member fields with no
		 * control of their own. Only a pick the operator applies to speaks for the group - a field switched to exclude
		 * or not-set says nothing about how the remaining positive conditions join, and leaves the value be.
		 *
		 * Writing the page state here is what lets the operator go back to "all member fields": a control at the
		 * default emits no key at all, and the stale one of the page load would otherwise outlive the pick.
		 */
		onOptionSelected(source) {
			if (!source.isMemberUnionApplicable()) {
				return;
			}
			const union = source.getMemberUnion();
			if (union === MemberUnion.OR) {
				this.satellites[MEMBER_UNION_KEY] = MemberUnion.OR;
			} else {
				delete this.satellites[MEMBER_UNION_KEY];
			}
			this.controls.forEach(control => {
				if (control !== source && control.isMemberUnionApplicable()) {
					control.setMemberUnion(union);
					control.updateCaption();
				}
			});
		}

		/**
		 * True when the field takes part in the operator between the member fields, by its own declaration.
		 */
		isMemberUnionField(fieldId) {
			const descriptor = this.fields[fieldId];
			return main_core.Type.isPlainObject(descriptor) && descriptor.memberUnion === true;
		}

		/**
		 * True while the field list holds a field the operator between the member fields applies to.
		 */
		hasMemberUnionField() {
			return [...this.controls.keys()].some(fieldId => this.isMemberUnionField(fieldId));
		}

		/**
		 * Hand a field over from the page-load state to its mounted control: from now on the control is the only
		 * source of the mode, so reverting it to "equal" drops the key instead of losing to the stale value.
		 *
		 * The operator shared by the member fields is not a field's to hand over, and is left alone here: a field
		 * mounting, or a reset rehydrated before its own apply, would drop it while the group it speaks for is still
		 * there. It goes only with the last member field to leave the list (forgetDetachedField).
		 */
		forgetSatellites(fieldId) {
			getSatelliteKeys(fieldId).forEach(key => {
				delete this.satellites[key];
			});
		}

		/**
		 * A field that went down with the field list takes its own state with it - and, as the last member field of
		 * that list, the operator shared by the group: one value for a group with no fields left on screen would keep
		 * filtering by a condition the user has no way to see or drop.
		 */
		forgetDetachedField(fieldId) {
			this.forgetSatellites(fieldId);
			if (this.isMemberUnionField(fieldId) && !this.hasMemberUnionField()) {
				delete this.satellites[MEMBER_UNION_KEY];
			}
		}

		/**
		 * A field added through "Add field" is appended straight to the field list container (Preset.addField) with no
		 * BX.Main.Filter:show event, so its mode control would appear only after the popup is reopened. Observe the
		 * container and re-run the idempotent mount when a field node is added, so the fresh field gets its control right
		 * away. childList without subtree fires on field add/remove at the container's top level only; our own in-field DOM
		 * work stays deeper and never retriggers it. Installed once per filter; the container persists across popup opens.
		 */
		installFieldObserver(filter) {
			if (this.observedFilters.has(filter) || !main_core.Type.isFunction(filter.getFieldListContainer)) {
				return;
			}
			const container = filter.getFieldListContainer();
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			this.observedFilters.add(filter);
			const observer = new MutationObserver(() => {
				this.dropDetachedControls(container);
				this.mountFields(filter);
			});
			observer.observe(container, {
				childList: true
			});
		}

		/**
		 * A field dropped from the field list takes its mode with it. Without this the control would outlive its
		 * field and the value hook would keep appending its satellite mode: a removed "not set" field carries no
		 * value of its own, so the next apply would silently filter by a condition with nothing on screen.
		 */
		dropDetachedControls(container) {
			this.controls.forEach((control, fieldId) => {
				if (!main_core.Type.isDomNode(control.fieldNode) || !container.contains(control.fieldNode)) {
					this.controls.delete(fieldId);
					this.forgetDetachedField(fieldId);
				}
			});
		}
		mountFields(filter) {
			if (!main_core.Type.isFunction(filter.getField)) {
				return;
			}
			const appliedValues = main_core.Type.isFunction(filter.getFilterFieldsValues) ? filter.getFilterFieldsValues() : {};
			Object.keys(this.fields).forEach(fieldId => {
				const descriptor = this.fields[fieldId];
				if (!main_core.Type.isPlainObject(descriptor)) {
					return;
				}
				const field = filter.getField(fieldId);
				const fieldNode = field && main_core.Type.isDomNode(field.node) ? field.node : null;
				if (!fieldNode) {
					return;
				}
				if (fieldNode.querySelector('.tasks-filter-field-mode')) {
					const mounted = this.controls.get(fieldId);
					if (mounted) {
						mounted.applyValues(appliedValues);
						mounted.updateCaption();
						mounted.updateValueSelector();
						mounted.syncModeChipTabIndex();
					}
					return;
				}
				const control = new FilterFieldMode({
					fieldId,
					modes: descriptor.modes,
					union: descriptor.union,
					memberUnion: descriptor.memberUnion,
					onSelect: this.selectHandler
				});
				// appliedValues already carries the page-load satellites through the value hook, so a mode saved
				// before the reload shows up on the control instead of silently degrading to "equal".
				control.applyValues(appliedValues);
				control.mount(fieldNode);
				this.controls.set(fieldId, control);
				this.forgetSatellites(fieldId);
			});
		}
	}

	// One manager per filter id. Every view mounts from the same place, and a second manager on one filter would wrap
	// the core methods its predecessor has already wrapped and start a MutationObserver of its own - the guards keeping
	// that from happening (see installValueHook) are private to an instance.
	const managers = new Map();

	/**
	 * A non-empty map. An empty one passes Type.isPlainObject, and a config of nothing but empty maps would hook the
	 * filter core of the page for a control that is never built and a value that is never sent.
	 */
	function hasEntries(map) {
		return main_core.Type.isPlainObject(map) && Object.keys(map).length > 0;
	}

	/**
	 * Entry point: start mounting mode affordances on a main.ui.filter instance. `values` are the satellite
	 * values of the filter the page was rendered with, `presets` the satellite values of every saved preset.
	 *
	 * Satellites alone are a config too. With the modes switched off no field declares one and no control is built, but
	 * the values a preset was saved with still have to ride along in every apply - the core collects the DOM fields only
	 * and the save behind it replaces the stored fields with them, so an unmounted page resets the saved modes and the
	 * operator on the first apply. Mounted for the values alone the manager is just the hooks: mountFields() and
	 * getEffectiveControls() walk the field map and find nothing there.
	 *
	 * Idempotent per filter id: a filter already mounted gets its manager back untouched, `fields` / `values` /
	 * `presets` of the repeated call ignored - the state the manager has accumulated since is what the filter runs on.
	 *
	 * @param {{
	 *     filterId: string,
	 *     fields: Object<string, { modes: Array<string>, union?: boolean }>,
	 *     values?: Object<string, string>,
	 *     presets?: Object<string, Object<string, string>>,
	 * }} config
	 * @returns {?FilterFieldModeManager}
	 */
	function mount(config = {}) {
		const hasAnything = hasEntries(config.fields) || hasEntries(config.values) || hasEntries(config.presets);
		if (!main_core.Type.isStringFilled(config.filterId) || !hasAnything) {
			return null;
		}
		const mounted = managers.get(config.filterId);
		if (mounted) {
			return mounted;
		}
		const manager = new FilterFieldModeManager(config.filterId, config.fields, config.values, config.presets);
		managers.set(config.filterId, manager);
		return manager.subscribe();
	}

	/**
	 * The manager mounted on a filter, or null when nothing has been mounted for it - a caller outside the popup
	 * (a grid cell filtering by its own value) reaches resetFieldMode() through it. Reading by id rather than handing
	 * out the registry: a consumer has business with its own filter only.
	 */
	function getManager(filterId) {
		return managers.get(filterId) || null;
	}

	exports.FilterFieldMode = FilterFieldMode;
	exports.MemberUnion = MemberUnion;
	exports.Mode = Mode;
	exports.TagUnion = TagUnion;
	exports.getManager = getManager;
	exports.mount = mount;

})(this.BX.Tasks.FilterFieldMode = this.BX.Tasks.FilterFieldMode || {}, BX, BX.Event, BX.Main);
//# sourceMappingURL=filter-field-mode.bundle.js.map
