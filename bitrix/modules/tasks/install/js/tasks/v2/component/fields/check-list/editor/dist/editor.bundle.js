/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {};
this.BX.Tasks.V2.Component.Fields.CheckList = this.BX.Tasks.V2.Component.Fields.CheckList || {};
(function (exports, main_core, ui_lexical_core, ui_lexical_link, ui_lexical_selection, ui_lexical_utils, ui_textEditor, tasks_v2_lib_checkListBbCode) {
	'use strict';

	const HISTORY_PUSH_TAG = 'history-push';
	class CheckListLinkPlugin extends ui_textEditor.BasePlugin {
		constructor(editor) {
			super(editor);
			this.cleanUpRegister(editor.registerCommand(ui_lexical_link.TOGGLE_LINK_COMMAND, payload => this.toggleLink(payload), ui_lexical_core.COMMAND_PRIORITY_LOW));
		}
		static getName() {
			return 'CheckListLink';
		}
		static getNodes() {
			return [ui_lexical_link.LinkNode];
		}
		importBBCode() {
			return {
				url: () => ({
					conversion: node => {
						const sourceUrl = node.getValue() || node.toPlainText();
						const safeUrl = tasks_v2_lib_checkListBbCode.CheckListBbCode.sanitizeUrl(sourceUrl);
						return {
							node: safeUrl ? ui_lexical_link.$createLinkNode(safeUrl, {
								target: '_blank'
							}) : null
						};
					},
					priority: 0
				})
			};
		}
		exportBBCode() {
			return {
				link: node => {
					const scheme = this.getEditor().getBBCodeScheme();
					const safeUrl = tasks_v2_lib_checkListBbCode.CheckListBbCode.sanitizeUrl(node.getURL());
					return {
						node: safeUrl ? scheme.createElement({
							name: 'url',
							value: safeUrl
						}) : scheme.createFragment()
					};
				}
			};
		}
		validateScheme() {
			return {
				nodes: [{
					nodeClass: ui_lexical_link.LinkNode
				}],
				bbcodeMap: {
					link: 'url'
				}
			};
		}
		toggleLink(payload) {
			if (payload === null) {
				ui_lexical_core.$addUpdateTag(HISTORY_PUSH_TAG);
				ui_lexical_link.$toggleLink(null);
				return true;
			}
			const selection = ui_lexical_core.$getSelection();
			if (!ui_lexical_core.$isRangeSelection(selection)) {
				return false;
			}
			if (this.#selectionHasLink(selection)) {
				ui_lexical_core.$addUpdateTag(HISTORY_PUSH_TAG);
				ui_lexical_link.$toggleLink(null);
				return true;
			}
			const sourceUrl = main_core.Type.isString(payload) ? payload : payload?.url;
			const safeUrl = tasks_v2_lib_checkListBbCode.CheckListBbCode.sanitizeUrl(sourceUrl);
			if (!safeUrl) {
				return false;
			}
			const attributes = {
				target: '_blank',
				rel: 'noopener noreferrer'
			};
			if (selection.isCollapsed()) {
				ui_lexical_core.$addUpdateTag(HISTORY_PUSH_TAG);
				this.#insertLink(selection, safeUrl, attributes);
				return true;
			}
			ui_lexical_core.$addUpdateTag(HISTORY_PUSH_TAG);
			ui_lexical_link.$toggleLink(safeUrl, attributes);
			return true;
		}
		#insertLink(selection, url, attributes) {
			const linkNode = ui_lexical_link.$createLinkNode(url, attributes);
			linkNode.append(ui_lexical_core.$createTextNode(url));
			const anchor = selection.anchor;
			if (anchor.type === 'text' && anchor.getNode().isSimpleText()) {
				const anchorNode = anchor.getNode();
				const selectionOffset = anchor.offset;
				const splitNodes = anchorNode.splitText(selectionOffset);
				if (selectionOffset === 0) {
					// LexicalNode.insertBefore updates the editor tree, not the DOM.
					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
					splitNodes[0].insertBefore(linkNode);
				} else {
					splitNodes[0].insertAfter(linkNode);
				}
				linkNode.select();
				return;
			}
			ui_lexical_core.$insertNodes([linkNode]);
			if (ui_lexical_core.$isRootOrShadowRoot(linkNode.getParentOrThrow())) {
				ui_lexical_utils.$wrapNodeInElement(linkNode, ui_lexical_core.$createParagraphNode).selectEnd();
			}
		}
		#selectionHasLink(selection) {
			return selection.getNodes().some(node => {
				let currentNode = node;
				while (currentNode) {
					if (ui_lexical_link.$isLinkNode(currentNode)) {
						return true;
					}
					currentNode = currentNode.getParent();
				}
				return false;
			});
		}
	}

	const FormattingByAction = Object.freeze({
		[tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Bold]: 'bold',
		[tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Italic]: 'italic',
		[tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Underline]: 'underline',
		[tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Strikethrough]: 'strikethrough'
	});
	const FormattingActionByCode = Object.freeze({
		KeyB: tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Bold,
		KeyI: tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Italic,
		KeyU: tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Underline,
		KeyS: tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Strikethrough
	});
	const getFormattingActionFromKeyboardEvent = event => {
		if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
			return null;
		}
		return FormattingActionByCode[event.code] ?? null;
	};

	// Port of the non-exported ui.text-editor helper of the same name.
	const getSelectedNode = selection => {
		const anchorNode = selection.anchor.getNode();
		const focusNode = selection.focus.getNode();
		if (anchorNode === focusNode) {
			return anchorNode;
		}
		const startPoint = selection.isBackward() ? selection.focus : selection.anchor;
		return ui_lexical_selection.$isAtNodeEnd(startPoint) ? anchorNode : focusNode;
	};

	// Port of the non-exported ui.text-editor helpers `getSelectionRect` and `$getSelectionPosition`,
	// narrowed to the caret end of a live native selection: no scroll offsets and no vertical gap.
	const getNativeSelectionAnchorRect = nativeSelection => {
		const range = nativeSelection.getRangeAt(0);
		const isBackward = range.startContainer !== nativeSelection.anchorNode || range.startOffset !== nativeSelection.anchorOffset;
		const rects = range.getClientRects();
		// The caret line is taken as it comes: `top === 0` is where a line at the top edge of the window
		// stands, not a sign of a missing rectangle. Only a range without rectangles at all degrades.
		let rect = rects[isBackward ? 0 : rects.length - 1];
		if (!rect) {
			const {
				anchorNode
			} = nativeSelection;
			if (!main_core.Type.isFunction(anchorNode?.getBoundingClientRect)) {
				return null;
			}
			rect = anchorNode.getBoundingClientRect();
		}
		return {
			x: isBackward ? rect.left : rect.right,
			top: rect.top,
			bottom: rect.bottom
		};
	};

	// The document comes from the editor: a checklist is shown in a slider and in a card popup of its own.
	// `caretPositionFromPoint` is the standard API, `caretRangeFromPoint` its WebKit-only predecessor.
	const createCaretRangeFromPoint = (ownerDocument, {
		x,
		y
	}) => {
		if (main_core.Type.isFunction(ownerDocument.caretPositionFromPoint)) {
			const position = ownerDocument.caretPositionFromPoint(x, y);
			if (!position) {
				return null;
			}
			const range = ownerDocument.createRange();
			range.setStart(position.offsetNode, position.offset);
			range.collapse(true);
			return range;
		}
		if (!main_core.Type.isFunction(ownerDocument.caretRangeFromPoint)) {
			return null;
		}
		const range = ownerDocument.caretRangeFromPoint(x, y);
		range?.collapse(true);
		return range;
	};
	class CheckListEditorAdapter {
		#editor = null;
		#editorFactory;
		#onChange;
		#onSelectionChange;
		#activeSession = null;
		#changeHandler = null;
		#generation = 0;
		#destroyed = false;
		#managedAriaAttributes = new Set();
		constructor(options = {}) {
			this.#editorFactory = main_core.Type.isFunction(options.editorFactory) ? options.editorFactory : editorOptions => new ui_textEditor.BasicEditor(editorOptions);
			this.#onChange = main_core.Type.isFunction(options.onChange) ? options.onChange : () => {};
			this.#onSelectionChange = main_core.Type.isFunction(options.onSelectionChange) ? options.onSelectionChange : () => {};
		}
		activate({
			itemId,
			source,
			container,
			aria,
			selection = null,
			handlers = {}
		}) {
			if (this.#destroyed || !main_core.Type.isElementNode(container)) {
				return null;
			}
			const editor = this.#getEditor();
			if (this.#activeSession?.itemId === itemId) {
				this.#activeSession.handlers = handlers;
				editor.renderTo(container);
				this.#applyAria(aria);
				if (selection) {
					this.restoreSelection(selection);
				}
				return null;
			}
			const previousSession = this.deactivate('switch');
			editor.renderTo(container);
			this.#applyAria(aria);
			const prepared = tasks_v2_lib_checkListBbCode.CheckListBbCode.prepareForEditor(source);
			const generation = ++this.#generation;
			this.#activeSession = {
				itemId,
				originalSource: prepared.originalSource,
				currentSource: prepared.originalSource,
				dirty: false,
				generation,
				handlers
			};
			this.#unsubscribeFromChanges();
			editor.setText(prepared.editorSource, {
				discrete: true
			});
			editor.clearHistory();
			this.#subscribeToChanges(itemId, generation);
			if (selection) {
				this.restoreSelection(selection);
			}
			return previousSession;
		}
		isActive(itemId) {
			return String(this.#activeSession?.itemId) === String(itemId);
		}
		getActiveItemId() {
			return this.#activeSession?.itemId ?? null;
		}
		isDirty() {
			return this.#activeSession?.dirty === true;
		}
		replaceSource(itemId, source) {
			if (!this.isActive(itemId) || !this.#editor) {
				return {
					status: 'inactive'
				};
			}
			if (source === this.#activeSession.currentSource) {
				return {
					status: 'current'
				};
			}
			if (this.#activeSession.dirty) {
				return {
					status: 'conflict',
					itemId,
					localSource: this.#serializeSession(this.#activeSession),
					externalSource: source
				};
			}
			const prepared = tasks_v2_lib_checkListBbCode.CheckListBbCode.prepareForEditor(source);
			const generation = ++this.#generation;
			this.#unsubscribeFromChanges();
			this.#activeSession = {
				...this.#activeSession,
				originalSource: prepared.originalSource,
				currentSource: prepared.originalSource,
				dirty: false,
				generation
			};
			this.#editor.setText(prepared.editorSource, {
				discrete: true
			});
			this.#editor.clearHistory();
			this.#subscribeToChanges(itemId, generation);
			return {
				status: 'replaced',
				generation
			};
		}
		deactivate(reason = 'deactivate') {
			if (!this.#activeSession || !this.#editor) {
				return null;
			}
			const session = this.#activeSession;
			const source = this.#serializeSession(session);
			this.#unsubscribeFromChanges();
			this.#editor.clearHistory();
			this.#editor.update(() => ui_lexical_core.$setSelection(null), {
				discrete: true
			});
			this.#editor.setRootElement(null);
			main_core.Dom.remove(this.#editor.getRootContainer());
			this.#activeSession = null;
			this.#generation++;
			return {
				itemId: session.itemId,
				source,
				dirty: session.dirty,
				reason
			};
		}
		focus(point = null) {
			if (point && this.#editor && this.#activeSession) {
				this.#selectAtPoint(point);
			}
			this.#editor?.focus(null, {
				defaultSelection: 'rootEnd'
			});
		}

		/**
		 * The browser drops a drag whose element has gone, and the press that raises the editor removes
		 * exactly that element -- the read-only title it replaces. The rest of such a drag is followed
		 * here, from the caret left at the press point to the position under the pointer.
		 */
		extendSelectionTo(point) {
			if (!this.#editor || !this.#activeSession) {
				return;
			}
			const editable = this.#editor.getEditableContainer();
			const range = createCaretRangeFromPoint(editable.ownerDocument, point);
			if (!range || !editable.contains(range.startContainer)) {
				return;
			}
			const nativeSelection = editable.ownerDocument.getSelection();
			if (editable.contains(nativeSelection?.anchorNode)) {
				nativeSelection.extend(range.startContainer, range.startOffset);
			}
		}
		selectAll() {
			if (!this.#editor || !this.#activeSession) {
				return false;
			}
			this.#editor.update(() => ui_lexical_core.$selectAll(), {
				discrete: true
			});
			return true;
		}
		setAria(aria) {
			if (this.#editor && this.#activeSession) {
				this.#applyAria(aria);
			}
		}
		getVisibleState() {
			if (!this.#editor || !this.#activeSession) {
				return null;
			}
			return this.#editor.getEditorState().read(() => {
				const root = ui_lexical_core.$getRoot();
				const selection = ui_lexical_core.$getSelection();
				if (!ui_lexical_core.$isRangeSelection(selection)) {
					return {
						text: root.getTextContent(),
						start: 0,
						end: 0
					};
				}
				return {
					text: root.getTextContent(),
					start: this.#getVisibleOffset(selection.anchor),
					end: this.#getVisibleOffset(selection.focus)
				};
			});
		}
		captureVisibleRange(start, end) {
			if (!this.#editor || !this.#activeSession) {
				return null;
			}
			return this.#editor.getEditorState().read(() => {
				const currentSelection = ui_lexical_core.$getSelection();
				if (!ui_lexical_core.$isRangeSelection(currentSelection)) {
					return null;
				}
				const nodes = ui_lexical_core.$getRoot().getAllTextNodes();
				const endNodeIndex = nodes.findIndex(node => node.getKey() === currentSelection.focus.key);
				if (endNodeIndex < 0) {
					return null;
				}
				let startNode = nodes[endNodeIndex];
				let startOffset = currentSelection.focus.offset;
				let remaining = Math.max(0, end - start);
				for (let index = endNodeIndex; index >= 0 && remaining > 0; index--) {
					startNode = nodes[index];
					const available = index === endNodeIndex ? startOffset : startNode.getTextContentSize();
					if (remaining <= available) {
						startOffset = available - remaining;
						remaining = 0;
						break;
					}
					remaining -= available;
					startOffset = 0;
				}
				if (remaining > 0) {
					return null;
				}
				const selection = ui_lexical_core.$createRangeSelection();
				selection.setTextNodeRange(startNode, startOffset, currentSelection.focus.getNode(), currentSelection.focus.offset);
				return selection;
			});
		}
		captureSelection() {
			if (!this.#editor || !this.#activeSession) {
				return null;
			}
			return this.#editor.getEditorState().read(() => {
				const selection = ui_lexical_core.$getSelection();
				return ui_lexical_core.$isRangeSelection(selection) ? selection.clone() : null;
			});
		}
		restoreSelection(snapshot) {
			if (!this.#editor || !this.#activeSession || !ui_lexical_core.$isRangeSelection(snapshot)) {
				return false;
			}
			this.#editor.update(() => {
				ui_lexical_core.$setSelection(snapshot.clone());
			}, {
				discrete: true
			});
			return true;
		}
		getSelectionAnchorRect() {
			const nativeSelection = this.#getEditableNativeSelection();
			return nativeSelection === null ? null : getNativeSelectionAnchorRect(nativeSelection);
		}
		dispatchFormatting(action, payload = null) {
			if (!this.#editor || !this.#activeSession) {
				return false;
			}
			if (action === tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Link) {
				return this.#editor.dispatchCommand(ui_lexical_link.TOGGLE_LINK_COMMAND, payload);
			}
			const format = FormattingByAction[action];
			return format ? this.#editor.dispatchCommand(ui_lexical_core.FORMAT_TEXT_COMMAND, format) : false;
		}
		getActiveFormattingActions() {
			if (!this.#editor || !this.#activeSession) {
				return [];
			}
			return this.#editor.getEditorState().read(() => {
				const selection = ui_lexical_core.$getSelection();
				if (!ui_lexical_core.$isRangeSelection(selection)) {
					return [];
				}
				const selectedTextNodes = selection.getNodes().filter(node => ui_lexical_core.$isTextNode(node));
				const actions = Object.entries(FormattingByAction).filter(([, format]) => {
					return selection.hasFormat(format) || selectedTextNodes.some(node => node.hasFormat(format));
				}).map(([action]) => action);
				if (this.#selectionHasLink(selection)) {
					actions.push(tasks_v2_lib_checkListBbCode.ChecklistFormattingAction.Link);
				}
				return actions;
			});
		}

		/**
		 * Emits the selection report again for a caller outside a command handler -- the release of a
		 * pointer drag, whose own reports were refused while the button was held. Opens the read context
		 * `#hasFormattableSelection()` needs and a command handler provides.
		 */
		reportSelection() {
			if (!this.#editor || !this.#activeSession) {
				return;
			}
			this.#editor.getEditorState().read(() => this.#emitSelectionChange());
		}
		removeVisibleRange(range) {
			if (!this.#editor || !this.#activeSession || !ui_lexical_core.$isRangeSelection(range)) {
				return false;
			}
			this.#editor.update(() => {
				const selection = range.clone();
				ui_lexical_core.$setSelection(selection);
				selection.removeText();
			});
			return true;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.deactivate('destroy');
			this.#editor?.destroy();
			this.#editor = null;
			this.#destroyed = true;
		}
		#getEditor() {
			if (this.#editor) {
				return this.#editor;
			}
			this.#editor = this.#editorFactory({
				plugins: ['RichText', 'Paragraph', 'Clipboard', 'Bold', 'Italic', 'Underline', 'Strikethrough', 'History', 'Placeholder', CheckListLinkPlugin],
				hideToolbar: true,
				toolbar: [],
				floatingToolbar: []
			});
			this.#editor.registerCommand(ui_lexical_core.PASTE_COMMAND, event => this.#handlePaste(event), ui_lexical_core.COMMAND_PRIORITY_HIGH);
			this.#editor.registerCommand(ui_lexical_core.KEY_ENTER_COMMAND, event => this.#handleEnter(event), ui_lexical_core.COMMAND_PRIORITY_HIGH);
			this.#editor.registerCommand(ui_lexical_core.KEY_ESCAPE_COMMAND, event => this.#handleSessionKey('onEscape', event), ui_lexical_core.COMMAND_PRIORITY_HIGH);
			this.#editor.registerCommand(ui_lexical_core.KEY_TAB_COMMAND, event => this.#handleSessionKey('onTab', event), ui_lexical_core.COMMAND_PRIORITY_HIGH);
			this.#editor.registerCommand(ui_lexical_core.KEY_DOWN_COMMAND, event => this.#handleModifier(event), ui_lexical_core.COMMAND_PRIORITY_HIGH);
			this.#editor.registerCommand(ui_lexical_core.SELECTION_CHANGE_COMMAND, () => {
				this.#emitSelectionChange();
				return false;
			}, ui_lexical_core.COMMAND_PRIORITY_HIGH);
			return this.#editor;
		}
		#subscribeToChanges(itemId, generation) {
			this.#changeHandler = () => {
				const session = this.#activeSession;
				if (!session || session.itemId !== itemId || session.generation !== generation) {
					return;
				}
				session.dirty = true;
				const source = this.#serializeSession(session);
				session.currentSource = source;
				this.#onChange(source, {
					itemId,
					generation,
					dirty: true
				});
			};
			this.#editor.subscribe('onChange', this.#changeHandler);
		}
		#unsubscribeFromChanges() {
			if (this.#changeHandler && this.#editor) {
				this.#editor.unsubscribe('onChange', this.#changeHandler);
			}
			this.#changeHandler = null;
		}
		#serializeSession(session) {
			return tasks_v2_lib_checkListBbCode.CheckListBbCode.serializeFromEditor(this.#editor.getText(), session.originalSource, session.dirty);
		}
		#emitSelectionChange() {
			this.#onSelectionChange(this.getActiveFormattingActions(), {
				itemId: this.#activeSession?.itemId ?? null,
				generation: this.#activeSession?.generation ?? null,
				hasFormattableSelection: this.#hasFormattableSelection()
			});
		}

		/**
		 * The editor is raised over a title the pointer has already pressed, and the focus event that
		 * raises it carries no coordinates. The editor takes the box the title had, so replaying the press
		 * point over it keeps the caret where the user aimed.
		 */
		#selectAtPoint(point) {
			// The editable container, not the scroller around it: only what it holds is editable text.
			const editable = this.#editor.getEditableContainer();
			const range = createCaretRangeFromPoint(editable.ownerDocument, point);
			if (!range || !editable.contains(range.startContainer)) {
				return;
			}
			this.#editor.update(() => {
				const selection = ui_lexical_core.$createRangeSelection();
				selection.applyDOMRange(range);
				// An unresolved point leaves the fresh selection on the root: the caret then stays with
				// the default of `focus()`.
				if (selection.anchor.key !== ui_lexical_core.$getRoot().getKey()) {
					ui_lexical_core.$setSelection(selection);
				}
			}, {
				discrete: true
			});
		}

		/**
		 * Premises shared by `#hasFormattableSelection()` and `getSelectionAnchorRect()`: an editable
		 * session and a non-empty native selection inside it. Reads the live native selection, so unlike
		 * the editor state it needs no read context.
		 */
		#getEditableNativeSelection() {
			if (!this.#editor || !this.#activeSession || !this.#editor.isEditable()) {
				return null;
			}
			const nativeSelection = window.getSelection();
			if (nativeSelection === null || nativeSelection.isCollapsed) {
				return null;
			}
			return this.#editor.getScrollerContainer().contains(nativeSelection.anchorNode) ? nativeSelection : null;
		}

		/**
		 * Repeats `FloatingToolbarPlugin#shouldShowDialog` minus its check for a visible dialog:
		 * the checklist panel keeps its own holds in the component.
		 * Reads the selection of the active editor state, so it needs a command handler or a read context.
		 */
		#hasFormattableSelection() {
			if (this.#getEditableNativeSelection() === null || this.#editor.isComposing()) {
				return false;
			}
			const selection = ui_lexical_core.$getSelection();
			if (!ui_lexical_core.$isRangeSelection(selection) || selection.isCollapsed()) {
				return false;
			}
			const unformattedParent = ui_lexical_utils.$findMatchingParent(selection.anchor.getNode(),
			// eslint-disable-next-line no-underscore-dangle
			node => (node.__flags & ui_textEditor.Constants.UNFORMATTED) !== 0);
			const textContent = selection.getTextContent();
			if (unformattedParent || textContent === '') {
				return false;
			}
			if (textContent.replaceAll('\n', '') === '') {
				return false;
			}
			return ui_lexical_core.$isTextNode(getSelectedNode(selection));
		}
		#selectionHasLink(selection) {
			return selection.getNodes().some(node => {
				let currentNode = node;
				while (currentNode) {
					if (ui_lexical_link.$isLinkNode(currentNode)) {
						return true;
					}
					currentNode = currentNode.getParent();
				}
				return false;
			});
		}
		#handlePaste(event) {
			const selection = ui_lexical_core.$getSelection();
			if (!ui_lexical_core.$isRangeSelection(selection) || !event?.clipboardData) {
				return false;
			}
			event.preventDefault();
			selection.insertText(event.clipboardData.getData('text/plain'));
			return true;
		}
		#handleModifier(event) {
			const action = getFormattingActionFromKeyboardEvent(event);
			if (!action) {
				return false;
			}
			event.preventDefault();
			this.dispatchFormatting(action);
			return true;
		}
		#handleEnter(event) {
			if (!event || !this.#activeSession) {
				return false;
			}
			if (event.ctrlKey || event.metaKey) {
				event.stopPropagation();
				return true;
			}
			event.preventDefault();
			return this.#handleSessionKey('onEnter', event);
		}
		#handleSessionKey(handlerName, event) {
			const handler = this.#activeSession?.handlers?.[handlerName];
			if (!main_core.Type.isFunction(handler)) {
				return false;
			}
			return handler(event) !== false;
		}
		#getVisibleOffset(point) {
			const selection = ui_lexical_core.$createRangeSelection();
			selection.anchor.set(ui_lexical_core.$getRoot().getKey(), 0, 'element');
			selection.focus.set(point.key, point.offset, point.type);
			return selection.getTextContent().length;
		}
		#applyAria(aria) {
			const editable = this.#editor.getEditableContainer();
			this.#managedAriaAttributes.forEach(attribute => editable.removeAttribute(attribute));
			this.#managedAriaAttributes.clear();
			editable.setAttribute('role', 'textbox');
			editable.setAttribute('aria-multiline', 'true');
			if (main_core.Type.isStringFilled(aria)) {
				this.#setAriaAttribute(editable, 'aria-label', aria);
				return;
			}
			if (main_core.Type.isPlainObject(aria)) {
				Object.entries(aria).forEach(([name, value]) => {
					if (name === 'role') {
						if (main_core.Type.isStringFilled(value)) {
							this.#setAriaAttribute(editable, 'role', value);
						}
						return;
					}
					const attribute = name.startsWith('aria-') ? name : `aria-${name}`;
					if (main_core.Type.isStringFilled(value)) {
						this.#setAriaAttribute(editable, attribute, value);
					}
				});
			}
		}
		#setAriaAttribute(editable, attribute, value) {
			editable.setAttribute(attribute, value);
			this.#managedAriaAttributes.add(attribute);
		}
	}

	exports.CheckListEditorAdapter = CheckListEditorAdapter;

})(this.BX.Tasks.V2.Component.Fields.CheckList.Editor = this.BX.Tasks.V2.Component.Fields.CheckList.Editor || {}, BX, BX.UI.Lexical.Core, BX.UI.Lexical.Link, BX.UI.Lexical.Selection, BX.UI.Lexical.Utils, BX.UI.TextEditor, BX.Tasks.V2.Lib);
//# sourceMappingURL=editor.bundle.js.map
