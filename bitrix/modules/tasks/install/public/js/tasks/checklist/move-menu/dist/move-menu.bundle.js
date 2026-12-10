/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_popup, main_core, ui_a11y) {
	'use strict';

	class CheckListMoveMenu {
		constructor(instance, PopupClass = main_popup.Popup, popupIdFactory = BX.Tasks?.getCheckListMovePopupId) {
			this.instance = instance;
			this.PopupClass = PopupClass;
			this.popupIdFactory = popupIdFactory;
			this.popup = null;
			this.popupContainer = null;
			this.popupAriaLabel = '';
			this.menuElement = null;
			this.focusZone = null;
			this.context = null;
			this.openRequest = null;
			this.commandPromise = null;
			this.pendingCommandId = null;
			this.generation = 0;
			this.destroyed = false;
			this.cleaningUp = false;
			this.closeRequest = null;
			this.surfaceClosedForSuccess = false;
			this.focusWasInClosedSurface = false;
			const renderTo = this.getRenderTo();
			this.announcer = renderTo?.ownerDocument?.body ? new ui_a11y.LiveAnnouncer({
				politeness: 'polite',
				container: renderTo.ownerDocument.body
			}) : null;
			this.onCommandClickHandler = this.onCommandClick.bind(this);
			this.onMenuKeyDownHandler = this.onMenuKeyDown.bind(this);
			this.onPopupCloseHandler = this.onPopupClose.bind(this);
		}
		getOwnerInstance() {
			return this.instance;
		}
		openRow({
			sourceNode,
			trigger,
			initialFocus = 'first'
		}) {
			if (this.destroyed || this.commandPromise !== null) {
				return false;
			}
			const rootNode = this.getCurrentRoot();
			if (!rootNode || !this.isCurrentNode(rootNode, sourceNode) || sourceNode.isTaskRoot() || !this.isRowTrigger(sourceNode, trigger)) {
				return false;
			}
			this.close({
				reason: 'replace',
				restoreFocus: false
			});
			const state = sourceNode.getReorderState();
			const commands = this.buildRowCommands(state);
			if (commands.length === 0) {
				return false;
			}
			const context = this.createContext({
				rootNode,
				sourceNode,
				trigger,
				mode: 'row'
			});
			return this.open(context, commands, state, initialFocus);
		}
		openDestinations({
			ownerNode,
			trigger,
			initialFocus = 'first'
		}) {
			if (this.destroyed || this.commandPromise !== null) {
				return false;
			}
			const rootNode = this.getCurrentRoot();
			if (!rootNode || !ownerNode || !this.isPanelTrigger(rootNode, trigger)) {
				return false;
			}
			const groupMode = ownerNode.checkSelectedItems() === true;
			if (groupMode && ownerNode !== rootNode || !groupMode && (!this.isCurrentNode(rootNode, ownerNode) || ownerNode.isTaskRoot() || ownerNode.isCheckList())) {
				return false;
			}
			this.close({
				reason: 'replace',
				restoreFocus: false
			});
			const mode = groupMode ? 'group' : 'destinations';
			const sourceNodes = groupMode ? this.getSelectedSourceStates(rootNode) : [];
			if (groupMode && sourceNodes.length === 0) {
				return false;
			}
			const context = this.createContext({
				rootNode,
				sourceNode: ownerNode,
				sourceNodes,
				trigger,
				mode
			});
			const state = groupMode ? null : ownerNode.getReorderState();
			const commands = groupMode ? this.buildGroupCommands(context) : this.buildDestinationCommands(state);
			if (commands.length === 0) {
				return false;
			}
			return this.open(context, commands, state, initialFocus);
		}
		close({
			reason = 'manual',
			restoreFocus = false
		} = {}) {
			if (!this.popup && !this.context && !this.openRequest) {
				return;
			}
			const context = this.context;
			const popup = this.popup;
			const popupContainer = this.popupContainer;
			const ownerDocument = this.getOwnerDocument();
			const activeElement = ownerDocument?.activeElement || null;
			const focusWasOwned = this.contains(activeElement);
			this.openRequest = null;
			this.generation += 1;
			if (!popup && !context) {
				return;
			}
			this.closeRequest = {
				reason,
				restoreFocus
			};
			this.surfaceClosedForSuccess = false;
			this.focusWasInClosedSurface = false;
			this.setTriggerExpanded(context?.trigger, false);
			if (popup) {
				popup.close();
			}
			if (this.popup === popup) {
				this.cleanupSurface(popup, popupContainer, context);
			}
			this.context = null;
			this.pendingCommandId = null;
			this.closeRequest = null;
			if (restoreFocus && (focusWasOwned || this.isFocusLost(activeElement, ownerDocument))) {
				this.restoreExactTrigger(context?.trigger);
			}
		}
		destroy() {
			if (this.destroyed) {
				return;
			}
			this.destroyed = true;
			this.close({
				reason: 'destroy',
				restoreFocus: false
			});
			this.generation += 1;
			this.commandPromise = null;
			this.pendingCommandId = null;
			this.announcer?.destroy();
			this.announcer = null;
			this.instance = null;
		}
		contains(node) {
			return Boolean(node && this.popupContainer && (this.popupContainer === node || this.popupContainer.contains(node)));
		}
		isOpen() {
			return Boolean(this.popup && this.popupContainer?.isConnected && this.context);
		}
		getRenderTo() {
			return typeof this.instance?.getRenderTo === 'function' ? this.instance.getRenderTo() : null;
		}
		getOwnerDocument() {
			return this.getRenderTo()?.ownerDocument || null;
		}
		getCurrentRoot() {
			if (this.destroyed || this.instance?.destroyed === true || typeof this.instance?.getTreeStructure !== 'function') {
				return null;
			}
			return this.instance.getTreeStructure();
		}
		isCurrentNode(rootNode, node) {
			return Boolean(node && typeof node.getNodeId === 'function' && typeof rootNode?.findChild === 'function' && node.getRootNode() === rootNode && rootNode.findChild(node.getNodeId()) === node);
		}
		isRowTrigger(sourceNode, trigger) {
			return Boolean(trigger && trigger.isConnected && trigger.ownerDocument === this.getOwnerDocument() && trigger === sourceNode.getMoveTrigger());
		}
		isPanelTrigger(rootNode, trigger) {
			return Boolean(trigger && trigger.isConnected && trigger.ownerDocument === this.getOwnerDocument() && rootNode.containsEditorPanelTarget(trigger));
		}
		createContext({
			rootNode,
			sourceNode,
			sourceNodes = [],
			trigger,
			mode
		}) {
			const generation = this.generation + 1;
			const sourceNodeId = sourceNode.getNodeId();
			const sourceCheckListNodeId = mode === 'group' || sourceNode.isTaskRoot() ? null : sourceNode.getCheckList().getNodeId();
			const frozenSourceNodes = sourceNodes.map(source => Object.freeze({
				...source
			}));
			return Object.freeze({
				instance: this.instance,
				rootNode,
				sourceNode,
				sourceNodeId,
				sourceCheckListNodeId,
				sourceNodes: Object.freeze(frozenSourceNodes),
				trigger,
				mode,
				generation
			});
		}
		open(context, commands, state, initialFocus) {
			this.generation = context.generation;
			const openRequest = Object.freeze({
				context,
				commands,
				state,
				initialFocus
			});
			this.openRequest = openRequest;
			this.mountOpenRequest(openRequest, this.PopupClass);
			return true;
		}
		isOpenRequestCurrent(openRequest) {
			const context = openRequest?.context;
			if (!context || this.destroyed || this.openRequest !== openRequest || this.generation !== context.generation || this.instance !== context.instance || this.getCurrentRoot() !== context.rootNode) {
				return false;
			}
			if (context.mode === 'group') {
				return context.sourceNode === context.rootNode && this.isSameSelectedSources(context) && this.isPanelTrigger(context.rootNode, context.trigger);
			}
			const sourceNode = this.resolveSourceNode(context);
			if (!sourceNode) {
				return false;
			}
			return context.mode === 'row' ? this.isRowTrigger(sourceNode, context.trigger) : this.isPanelTrigger(context.rootNode, context.trigger);
		}
		mountOpenRequest(openRequest, PopupClass) {
			if (!this.isOpenRequestCurrent(openRequest)) {
				return false;
			}
			const {
				context,
				initialFocus
			} = openRequest;
			const sourceNode = context.mode === 'group' ? null : this.resolveSourceNode(context);
			const state = sourceNode?.getReorderState() || null;
			const commands = context.mode === 'group' ? this.buildGroupCommands(context) : context.mode === 'row' ? this.buildRowCommands(state) : this.buildDestinationCommands(state);
			this.openRequest = null;
			if (commands.length === 0) {
				return false;
			}
			this.context = context;
			this.closeRequest = null;
			this.surfaceClosedForSuccess = false;
			this.focusWasInClosedSurface = false;
			let menuElement = null;
			let popup = null;
			let popupContainer = null;
			try {
				const ownerDocument = this.getOwnerDocument();
				const instanceId = this.instance.getInstanceId();
				const popupId = this.popupIdFactory(instanceId, context.sourceNodeId, context.mode);
				menuElement = this.createMenuElement(commands, initialFocus);
				const ariaLabel = this.getMenuLabel(context, state);
				this.menuElement = menuElement;
				this.popupAriaLabel = ariaLabel;
				popup = new PopupClass({
					id: popupId,
					bindElement: context.trigger,
					content: menuElement,
					role: 'menu',
					ariaLabel,
					targetContainer: ownerDocument.body,
					padding: 0,
					closeByEsc: true,
					focusTrap: false,
					autoHide: true,
					cacheable: false,
					events: {
						onPopupClose: this.onPopupCloseHandler
					}
				});
				if (this.context !== context || this.menuElement !== menuElement) {
					this.cleanupSurface(popup, popupContainer, context, menuElement);
					return false;
				}
				this.popup = popup;
				popup.show();
				popupContainer = popup.getPopupContainer();
				this.popupContainer = popupContainer;
				if (this.context !== context || this.popup !== popup || this.menuElement !== menuElement) {
					this.cleanupSurface(popup, popupContainer, context, menuElement);
					return false;
				}
				if (!this.instance.registerOwnedNode(popupContainer)) {
					this.close({
						reason: 'ownership-rejected',
						restoreFocus: false
					});
					return false;
				}
				if (context.mode !== 'row') {
					context.rootNode.ownEditorPanelOverlay(popup, popupContainer);
				}
				this.setTriggerExpanded(context.trigger, true, popupId);
				this.activateFocusZone(initialFocus);
				return true;
			} catch {
				const ownsContext = this.context === context;
				if (ownsContext) {
					this.setTriggerExpanded(context.trigger, false);
				}
				this.cleanupSurface(popup, popupContainer, context, menuElement);
				if (ownsContext && this.context === context) {
					this.context = null;
					this.pendingCommandId = null;
					this.generation += 1;
				}
				return false;
			}
		}
		createMenuElement(commands, initialFocus = 'first') {
			const ownerDocument = this.getOwnerDocument();
			const menuElement = ownerDocument.createElement('div');
			try {
				menuElement.className = 'tasks-checklist-move-menu';
				menuElement.setAttribute('role', 'presentation');
				menuElement.setAttribute('data-testid', 'tasks-checklist-menu-move');
				main_core.Event.bind(menuElement, 'keydown', this.onMenuKeyDownHandler);
				commands.forEach(command => {
					if (command.type === 'separator') {
						const separator = ownerDocument.createElement('div');
						separator.className = 'tasks-checklist-move-menu-separator';
						separator.setAttribute('role', 'presentation');
						separator.setAttribute('aria-hidden', 'true');
						main_core.Dom.append(separator, menuElement);
						return;
					}
					const button = ownerDocument.createElement('button');
					button.type = 'button';
					button.className = 'tasks-checklist-move-menu-item';
					button.setAttribute('role', 'menuitem');
					button.setAttribute('data-checklist-move-command', command.id);
					button.setAttribute('data-testid', `tasks-checklist-menu-move-${command.id}`);
					button.tabIndex = -1;
					button.textContent = command.label;
					main_core.Dom.append(button, menuElement);
					main_core.Event.bind(button, 'click', this.onCommandClickHandler);
				});
				const buttons = this.getCommandButtons(menuElement);
				const focusTarget = initialFocus === 'last' ? buttons[buttons.length - 1] : buttons[0];
				if (focusTarget) {
					focusTarget.tabIndex = 0;
				}
				return menuElement;
			} catch (error) {
				main_core.Event.unbind(menuElement, 'keydown', this.onMenuKeyDownHandler);
				this.getCommandButtons(menuElement).forEach(button => {
					main_core.Event.unbind(button, 'click', this.onCommandClickHandler);
				});
				throw error;
			}
		}
		activateFocusZone(initialFocus = 'first', preferredCommandId = null) {
			this.deactivateFocusZone();
			if (!this.menuElement) {
				return;
			}
			const buttons = this.getCommandButtons();
			if (buttons.length === 0) {
				return;
			}
			const preferredButton = preferredCommandId ? buttons.find(button => button.getAttribute('data-checklist-move-command') === preferredCommandId) : null;
			const focusTarget = preferredButton || (initialFocus === 'last' ? buttons[buttons.length - 1] : buttons[0]);
			this.focusZone = new ui_a11y.FocusZone(this.menuElement, {
				bindKeys: ui_a11y.FocusKeys.ArrowVertical | ui_a11y.FocusKeys.HomeAndEnd,
				focusOutBehavior: 'wrap',
				focusInStrategy: () => focusTarget,
				focusableElementFilter: element => element.matches('button[role="menuitem"]') && !element.disabled
			});
			this.focusZone.activate();
			buttons.forEach(button => {
				button.tabIndex = button === focusTarget ? 0 : -1;
			});
			focusTarget?.focus();
		}
		deactivateFocusZone() {
			if (this.focusZone) {
				this.focusZone.deactivate();
				this.focusZone = null;
			}
		}
		getCommandButtons(container = this.menuElement) {
			return container ? [...container.querySelectorAll('button[role="menuitem"]')] : [];
		}
		onMenuKeyDown(event) {
			if (event.key !== 'Escape' && event.key !== 'Tab') {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.close({
				reason: event.key === 'Escape' ? 'escape' : 'tab',
				restoreFocus: true
			});
		}
		onPopupClose() {
			if (this.cleaningUp || !this.popup) {
				return;
			}
			const context = this.context;
			const popup = this.popup;
			const popupContainer = this.popupContainer;
			const ownerDocument = this.getOwnerDocument();
			const activeElement = ownerDocument?.activeElement || null;
			const focusWasOwned = this.contains(activeElement);
			const expectedModelClose = this.commandPromise !== null && this.isMutationVisible(context, this.pendingCommandId);
			this.setTriggerExpanded(context?.trigger, false);
			this.cleanupSurface(popup, popupContainer, context);
			if (expectedModelClose) {
				this.surfaceClosedForSuccess = true;
				this.focusWasInClosedSurface = focusWasOwned;
				return;
			}
			if (this.closeRequest === null) {
				this.generation += 1;
			}
			this.context = null;
			this.pendingCommandId = null;
			const restoreFocus = this.closeRequest === null && focusWasOwned;
			if (restoreFocus && (focusWasOwned || this.isFocusLost(activeElement, ownerDocument))) {
				this.restoreExactTrigger(context?.trigger);
			}
		}
		cleanupSurface(popup = this.popup, popupContainer = this.popupContainer, context = this.context, menuElement = this.menuElement) {
			if (this.cleaningUp) {
				return;
			}
			this.cleaningUp = true;
			try {
				if (this.menuElement === menuElement) {
					this.deactivateFocusZone();
				}
				if (menuElement) {
					main_core.Event.unbind(menuElement, 'keydown', this.onMenuKeyDownHandler);
					this.getCommandButtons(menuElement).forEach(button => {
						main_core.Event.unbind(button, 'click', this.onCommandClickHandler);
					});
				}
				if (context?.mode !== 'row' && popup) {
					context.rootNode.releaseEditorPanelOverlay(popup);
				}
				if (popupContainer) {
					this.instance?.unregisterOwnedNode(popupContainer);
				}
				if (popup && typeof popup.destroy === 'function') {
					popup.destroy();
				}
			} finally {
				if (this.popup === popup) {
					this.popup = null;
				}
				if (this.popupContainer === popupContainer) {
					this.popupContainer = null;
				}
				if (this.menuElement === menuElement) {
					this.popupAriaLabel = '';
					this.menuElement = null;
				}
				this.cleaningUp = false;
			}
		}
		onCommandClick(event) {
			const button = event.currentTarget;
			const commandId = button.getAttribute('data-checklist-move-command');
			if (!commandId || button.disabled || this.commandPromise !== null) {
				return;
			}
			const context = this.context;
			const generation = this.generation;
			const command = this.getFreshCommand(context, commandId);
			if (!command) {
				this.announceCommandFailure();
				this.rebuildAfterFailure(commandId);
				return;
			}
			this.setBusy(true);
			this.pendingCommandId = commandId;
			let resolveCommand;
			let rejectCommand;
			const commandPromise = new Promise((resolve, reject) => {
				resolveCommand = resolve;
				rejectCommand = reject;
			});
			this.commandPromise = commandPromise;
			try {
				const execution = this.executeFreshCommand(context, command);
				Promise.resolve(execution.result).then(result => resolveCommand({
					execution,
					result
				}), rejectCommand);
			} catch (error) {
				rejectCommand(error);
			}
			commandPromise.then(({
				execution,
				result
			}) => {
				if (!this.isCommandContextCurrent(context, generation)) {
					this.finishSuccessAfterClose(context, execution, result);
					return;
				}
				const outcome = this.normalizeCommandOutcome(context, execution, result);
				if (!outcome.changed) {
					this.handleCommandFailure(commandId);
					return;
				}
				this.finishSuccess(context, execution, outcome);
			}).catch(error => {
				console.error('tasks.checklist.move-menu: move command failed', error);
				if (this.isCommandContextCurrent(context, generation)) {
					this.handleCommandFailure(commandId);
				}
			}).finally(() => {
				if (this.commandPromise === commandPromise) {
					this.commandPromise = null;
					this.pendingCommandId = null;
				}
			});
		}
		handleCommandFailure(commandId) {
			if (this.surfaceClosedForSuccess) {
				this.context = null;
				this.generation += 1;
				this.surfaceClosedForSuccess = false;
				this.focusWasInClosedSurface = false;
				return;
			}
			this.announceCommandFailure();
			this.rebuildAfterFailure(commandId);
		}
		announceCommandFailure() {
			this.announcer?.announce(this.formatMessage('TASKS_CHECKLIST_MOVE_ANNOUNCEMENT_FAILED'), 'assertive');
		}
		setBusy(busy) {
			if (!this.menuElement) {
				return;
			}
			if (busy) {
				this.popupContainer?.setAttribute('aria-busy', 'true');
				this.popupContainer?.setAttribute('aria-label', `${this.popupAriaLabel} ${this.formatMessage('TASKS_CHECKLIST_MOVE_IN_PROGRESS')}`.trim());
			} else {
				this.popupContainer?.removeAttribute('aria-busy');
				this.popupContainer?.setAttribute('aria-label', this.popupAriaLabel);
			}
			this.getCommandButtons().forEach(button => {
				button.disabled = busy;
			});
		}
		rebuildAfterFailure(commandId) {
			if (!this.context || !this.popup || !this.menuElement) {
				return;
			}
			const context = this.context;
			const commands = this.getFreshCommands(context);
			this.updateSourceTriggerState(context);
			if (commands.length === 0) {
				const ownerDocument = this.getOwnerDocument();
				const activeElement = ownerDocument?.activeElement || null;
				const focusWasOwned = this.contains(activeElement);
				this.close({
					reason: 'commands-empty',
					restoreFocus: false
				});
				const currentActiveElement = ownerDocument?.activeElement || null;
				if (focusWasOwned || this.isFocusLost(currentActiveElement, ownerDocument) || !ui_a11y.InteractivityChecker.isFocusable(currentActiveElement)) {
					this.restoreContextTriggerOrSafeControl(context);
				}
				return;
			}
			const preferredCommandExists = commands.some(command => command.id === commandId);
			const newMenuElement = this.createMenuElement(commands, 'first');
			const oldMenuElement = this.menuElement;
			this.deactivateFocusZone();
			main_core.Event.unbind(oldMenuElement, 'keydown', this.onMenuKeyDownHandler);
			this.getCommandButtons(oldMenuElement).forEach(button => {
				main_core.Event.unbind(button, 'click', this.onCommandClickHandler);
			});
			main_core.Dom.replace(oldMenuElement, newMenuElement);
			this.menuElement = newMenuElement;
			this.setBusy(false);
			this.activateFocusZone('first', preferredCommandExists ? commandId : null);
		}
		getFreshCommands(context) {
			if (!this.isCommandContextCurrent(context, context?.generation)) {
				return [];
			}
			if (context.mode === 'group') {
				return this.buildGroupCommands(context);
			}
			const sourceNode = this.resolveSourceNode(context);
			if (!sourceNode) {
				return [];
			}
			const state = sourceNode.getReorderState();
			return context.mode === 'row' ? this.buildRowCommands(state) : this.buildDestinationCommands(state);
		}
		getFreshCommand(context, commandId) {
			return this.getFreshCommands(context).find(command => command.id === commandId) || null;
		}
		executeFreshCommand(context, command) {
			if (context.mode === 'group') {
				return this.executeGroupCommand(context, command);
			}
			const sourceNode = this.resolveSourceNode(context);
			if (!sourceNode) {
				return {
					result: false,
					command
				};
			}
			if (command.id === 'move-up') {
				return {
					result: sourceNode.checkCanMoveUp() && sourceNode.moveUp(),
					command
				};
			}
			if (command.id === 'move-down') {
				return {
					result: sourceNode.checkCanMoveDown() && sourceNode.moveDown(),
					command
				};
			}
			if (command.id === 'indent') {
				return {
					result: sourceNode.checkCanIndent() && sourceNode.indent(),
					command
				};
			}
			if (command.id === 'outdent') {
				return {
					result: sourceNode.checkCanOutdent() && sourceNode.outdent(),
					command
				};
			}
			if (command.type === 'destination') {
				const destination = this.resolveDirectCheckList(context.rootNode, command.destinationNodeId);
				const changed = Boolean(destination && sourceNode.checkCanMoveToCheckList(destination) && sourceNode.moveToCheckList(destination));
				if (changed && context.mode === 'destinations') {
					sourceNode.finishMoveFromEditor();
				}
				return {
					result: changed,
					command
				};
			}
			if (command.type === 'new-checklist') {
				if (!sourceNode.checkCanMoveToNewCheckList()) {
					return {
						result: false,
						command
					};
				}
				const number = context.rootNode.getDescendantsCount() + 1;
				const destinationTitle = this.getNewCheckListTitle(number);
				return {
					result: sourceNode.moveToNewCheckList(number, 'row'),
					command: {
						...command,
						destinationTitle
					}
				};
			}
			return {
				result: false,
				command
			};
		}
		executeGroupCommand(context, command) {
			const rootNode = this.resolveGroupRoot(context);
			if (!rootNode) {
				return {
					result: false,
					command,
					count: 0
				};
			}
			if (command.type === 'destination') {
				const destination = this.resolveDirectCheckList(rootNode, command.destinationNodeId);
				if (!destination || !this.canMoveGroupToCheckList(context, destination)) {
					return {
						result: false,
						command,
						count: 0
					};
				}
				return {
					result: rootNode.moveSelectedItemsToCheckList(destination),
					command
				};
			}
			if (command.type === 'new-checklist') {
				if (!this.canMoveGroupToNewCheckList(context)) {
					return {
						result: false,
						command,
						count: 0
					};
				}
				const number = rootNode.getDescendantsCount() + 1;
				const destinationTitle = this.getNewCheckListTitle(number);
				return {
					result: rootNode.moveToNewCheckListWithOutcome(number, 'group'),
					command: {
						...command,
						destinationTitle
					}
				};
			}
			return {
				result: false,
				command,
				count: 0
			};
		}
		normalizeCommandOutcome(context, execution, result) {
			if (context.mode === 'group') {
				return {
					changed: result?.changed === true,
					count: result?.count || 0,
					focusNode: result?.focusNode || null
				};
			}
			return {
				changed: result === true,
				count: 0
			};
		}
		finishSuccess(context, execution, outcome) {
			const sourceNode = context.mode === 'group' ? null : this.resolveSourceNode(context);
			if (context.mode !== 'group' && !sourceNode) {
				this.cleanupSurface(this.popup, this.popupContainer, context);
				this.context = null;
				this.generation += 1;
				this.surfaceClosedForSuccess = false;
				this.focusWasInClosedSurface = false;
				return;
			}
			const freshState = sourceNode?.getReorderState() || null;
			const announcement = this.getSuccessAnnouncement(context, execution, outcome, freshState, sourceNode);
			const ownerDocument = this.getOwnerDocument();
			const activeElement = ownerDocument?.activeElement || null;
			const focusWasOwned = this.focusWasInClosedSurface || this.contains(activeElement);
			const popup = this.popup;
			const popupContainer = this.popupContainer;
			this.setTriggerExpanded(context.trigger, false);
			this.cleanupSurface(popup, popupContainer, context);
			this.context = null;
			this.generation += 1;
			this.surfaceClosedForSuccess = false;
			this.focusWasInClosedSurface = false;
			if (context.mode === 'group') {
				this.restoreGroupFocus(context, outcome, focusWasOwned, activeElement, ownerDocument);
			} else {
				this.restoreRowFocus(context, focusWasOwned, activeElement, ownerDocument);
			}
			if (announcement) {
				this.announcer?.announce(announcement);
			}
		}
		finishSuccessAfterClose(context, execution, result) {
			if (this.destroyed || this.context === context || this.getCurrentRoot() !== context.rootNode) {
				return;
			}
			const outcome = this.normalizeCommandOutcome(context, execution, result);
			if (!outcome.changed) {
				return;
			}
			const sourceNode = context.mode === 'group' ? null : this.resolveSourceNode(context);
			const ownerDocument = this.getOwnerDocument();
			const activeElement = ownerDocument?.activeElement || null;
			if (context.mode === 'group') {
				this.restoreGroupFocus(context, outcome, false, activeElement, ownerDocument);
			} else {
				this.restoreRowFocus(context, false, activeElement, ownerDocument);
			}
			const announcement = this.getSuccessAnnouncement(context, execution, outcome, sourceNode?.getReorderState() || null, sourceNode);
			if (announcement) {
				this.announcer?.announce(announcement);
			}
		}
		restoreGroupFocus(context, outcome, focusWasOwned, previousActiveElement, ownerDocument) {
			const activeElement = ownerDocument?.activeElement || previousActiveElement;
			const focusRemainsOnDestroyedSurface = focusWasOwned && activeElement === previousActiveElement && !ui_a11y.InteractivityChecker.isFocusable(activeElement);
			if (!this.isFocusLost(activeElement, ownerDocument) && !focusRemainsOnDestroyedSurface) {
				return;
			}
			const focusTarget = this.findLiveNodeControl(context.rootNode, outcome.focusNode) || this.findSafeRenderControl();
			if (focusTarget) {
				ui_a11y.FocusNavigator.restoreFocus(focusTarget);
			}
		}
		findLiveNodeControl(rootNode, focusNode) {
			if (!focusNode || this.getCurrentRoot() !== rootNode || rootNode.findChild(focusNode.getNodeId()) !== focusNode) {
				return null;
			}
			const moveTrigger = this.findLiveMoveTrigger(focusNode, focusNode.getNodeId());
			if (moveTrigger && ui_a11y.InteractivityChecker.isFocusable(moveTrigger)) {
				return moveTrigger;
			}
			const container = focusNode.getContainer?.();
			if (!container?.isConnected) {
				return null;
			}
			if (ui_a11y.InteractivityChecker.isFocusable(container)) {
				return container;
			}
			return ui_a11y.FocusNavigator.getFirst(container, {
				tabbableOnly: true
			});
		}
		restoreRowFocus(context, focusWasOwned, previousActiveElement, ownerDocument) {
			const activeElement = ownerDocument?.activeElement || previousActiveElement;
			const focusRemainsOnDestroyedSurface = focusWasOwned && activeElement === previousActiveElement && !ui_a11y.InteractivityChecker.isFocusable(activeElement);
			if (!this.isFocusLost(activeElement, ownerDocument) && !focusRemainsOnDestroyedSurface) {
				return;
			}
			const sourceNode = this.resolveSourceNode(context);
			const trigger = this.findLiveMoveTrigger(sourceNode, context.sourceNodeId);
			if (trigger && ui_a11y.InteractivityChecker.isFocusable(trigger)) {
				ui_a11y.FocusNavigator.restoreFocus(trigger);
				return;
			}
			const fallback = this.findSafeRenderControl();
			if (fallback) {
				ui_a11y.FocusNavigator.restoreFocus(fallback);
			}
		}
		findLiveMoveTrigger(sourceNode, nodeId) {
			const container = sourceNode?.getContainer?.();
			if (!container?.isConnected) {
				return null;
			}
			return [...container.querySelectorAll('[data-checklist-move-node-id]')].find(element => element.getAttribute('data-checklist-move-node-id') === String(nodeId) && element.isConnected) || null;
		}
		findSafeRenderControl() {
			const renderTo = this.getRenderTo();
			if (!renderTo?.isConnected) {
				return null;
			}
			return [...renderTo.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')].find(element => element.isConnected && ui_a11y.InteractivityChecker.isFocusable(element)) || null;
		}
		restoreExactTrigger(trigger) {
			if (trigger?.isConnected && ui_a11y.InteractivityChecker.isFocusable(trigger)) {
				ui_a11y.FocusNavigator.restoreFocus(trigger);
			}
		}
		restoreContextTriggerOrSafeControl(context) {
			const rootNode = this.getCurrentRoot();
			const sourceNode = context.mode === 'group' ? null : this.resolveSourceNode(context);
			const triggerIsLive = context.mode === 'row' ? Boolean(sourceNode && this.isRowTrigger(sourceNode, context.trigger)) : Boolean(rootNode === context.rootNode && (context.mode === 'group' || sourceNode) && this.isPanelTrigger(rootNode, context.trigger));
			if (triggerIsLive && ui_a11y.InteractivityChecker.isFocusable(context.trigger)) {
				ui_a11y.FocusNavigator.restoreFocus(context.trigger);
				return;
			}
			const fallback = this.findSafeRenderControl();
			if (fallback) {
				ui_a11y.FocusNavigator.restoreFocus(fallback);
			}
		}
		isFocusLost(activeElement, ownerDocument) {
			return !activeElement || activeElement === ownerDocument?.body || activeElement === ownerDocument?.documentElement || !activeElement.isConnected;
		}
		isCommandContextCurrent(context, generation) {
			return Boolean(context && !this.destroyed && this.instance === context.instance && this.context === context && this.generation === generation && context.generation === generation && this.getCurrentRoot() === context.rootNode);
		}
		resolveSourceNode(context) {
			if (!context || this.getCurrentRoot() !== context.rootNode) {
				return null;
			}
			const sourceNode = context.rootNode.findChild(context.sourceNodeId);
			return sourceNode === context.sourceNode ? sourceNode : null;
		}
		resolveGroupRoot(context) {
			if (!context || context.mode !== 'group' || this.getCurrentRoot() !== context.rootNode || context.sourceNode !== context.rootNode || !this.isSameSelectedSources(context) || context.rootNode.checkCanMoveSelectedItems() !== true) {
				return null;
			}
			return context.rootNode;
		}
		resolveDirectCheckList(rootNode, nodeId) {
			const checkList = rootNode?.findChild(nodeId);
			return checkList && checkList.getParent() === rootNode && rootNode.getDescendants().includes(checkList) && checkList.isCheckList() ? checkList : null;
		}
		getSelectedSourceStates(rootNode) {
			return rootNode.getSelectedItems().map(sourceNode => ({
				sourceNode,
				nodeId: sourceNode.getNodeId(),
				checkListNodeId: sourceNode.getCheckList().getNodeId()
			}));
		}
		isSameSelectedSources(context) {
			const selectedItems = context.rootNode.getSelectedItems();
			if (selectedItems.length !== context.sourceNodes.length) {
				return false;
			}
			return context.sourceNodes.every(({
				sourceNode,
				nodeId
			}, index) => selectedItems[index] === sourceNode && String(selectedItems[index].getNodeId()) === String(nodeId) && context.rootNode.findChild(nodeId) === sourceNode);
		}
		isMutationVisible(context, commandId) {
			if (!context || !commandId || !this.isCommandContextCurrent(context, context.generation)) {
				return false;
			}
			if (context.mode === 'group') {
				const selectionCleared = context.rootNode.getSelectedItems().length === 0;
				const itemMoved = context.sourceNodes.some(({
					sourceNode,
					nodeId,
					checkListNodeId
				}) => context.rootNode.findChild(nodeId) === sourceNode && String(sourceNode.getCheckList().getNodeId()) !== String(checkListNodeId));
				return selectionCleared && itemMoved;
			}
			if (context.mode === 'destinations') {
				const sourceNode = this.resolveSourceNode(context);
				return Boolean(sourceNode && String(sourceNode.getCheckList().getNodeId()) !== String(context.sourceCheckListNodeId));
			}
			return false;
		}
		canMoveGroupToCheckList(context, checkList) {
			const rootNode = this.resolveGroupRoot(context);
			return Boolean(rootNode && checkList && context.sourceNodes.some(({
				sourceNode
			}) => sourceNode.getCheckList() !== checkList && sourceNode.checkChildTarget(checkList, 'bottom')));
		}
		canMoveGroupToNewCheckList(context) {
			const rootNode = this.resolveGroupRoot(context);
			return Boolean(rootNode && rootNode.checkCanAdd() === true && rootNode.moveToNewCheckListPromise === null);
		}
		buildRowCommands(state) {
			if (!state) {
				return [];
			}
			const positionCommands = [];
			if (state.canMoveUp) {
				positionCommands.push(this.createCommand('move-up', 'TASKS_CHECKLIST_MOVE_UP'));
			}
			if (state.canMoveDown) {
				positionCommands.push(this.createCommand('move-down', 'TASKS_CHECKLIST_MOVE_DOWN'));
			}
			if (state.type === 'checklist') {
				return positionCommands;
			}
			const levelCommands = [];
			if (state.canIndent) {
				levelCommands.push(this.createCommand('indent', 'TASKS_CHECKLIST_MOVE_INDENT'));
			}
			if (state.canOutdent) {
				levelCommands.push(this.createCommand('outdent', 'TASKS_CHECKLIST_MOVE_OUTDENT'));
			}
			return this.joinCommandGroups([positionCommands, levelCommands, this.buildChecklistDestinationCommands(state.checklistDestinations), state.canCreateChecklist ? [this.createNewChecklistCommand()] : []]);
		}
		buildDestinationCommands(state) {
			if (!state || state.type !== 'item') {
				return [];
			}
			return this.joinCommandGroups([this.buildChecklistDestinationCommands(state.checklistDestinations), state.canCreateChecklist ? [this.createNewChecklistCommand()] : []]);
		}
		buildGroupCommands(context) {
			const rootNode = this.resolveGroupRoot(context);
			if (!rootNode) {
				return [];
			}
			const destinationCommands = rootNode.getDescendants().filter(checkList => this.canMoveGroupToCheckList(context, checkList)).map(checkList => this.createDestinationCommand({
				nodeId: checkList.getNodeId(),
				title: this.getNodeTitle(checkList)
			}));
			const newChecklistCommands = this.canMoveGroupToNewCheckList(context) ? [this.createNewChecklistCommand()] : [];
			return this.joinCommandGroups([destinationCommands, newChecklistCommands]);
		}
		buildChecklistDestinationCommands(destinations = []) {
			return destinations.map(destination => this.createDestinationCommand(destination));
		}
		joinCommandGroups(groups) {
			const commands = [];
			groups.filter(group => group.length > 0).forEach((group, index) => {
				if (index > 0) {
					commands.push({
						type: 'separator'
					});
				}
				commands.push(...group);
			});
			return commands;
		}
		createCommand(id, labelKey) {
			return {
				id,
				type: 'action',
				label: this.formatMessage(labelKey)
			};
		}
		createDestinationCommand(destination) {
			return {
				id: `destination:${destination.nodeId}`,
				type: 'destination',
				destinationNodeId: destination.nodeId,
				destinationTitle: destination.title,
				label: this.formatMessage('TASKS_CHECKLIST_MOVE_TO_CHECKLIST', {
					'#CHECKLIST#': destination.title
				})
			};
		}
		createNewChecklistCommand() {
			return {
				id: 'new-checklist',
				type: 'new-checklist',
				label: this.formatMessage('TASKS_CHECKLIST_MOVE_TO_NEW_CHECKLIST')
			};
		}
		getMenuLabel(context, state) {
			if (context.mode === 'group') {
				return this.formatMessage('TASKS_CHECKLIST_MOVE_GROUP_MENU_LABEL');
			}
			const key = state.type === 'checklist' ? 'TASKS_CHECKLIST_MOVE_CHECKLIST_MENU_LABEL' : 'TASKS_CHECKLIST_MOVE_ITEM_MENU_LABEL';
			return this.formatMessage(key, {
				'#TITLE#': state.title
			});
		}
		getSuccessAnnouncement(context, execution, outcome, freshState, sourceNode) {
			const {
				command
			} = execution;
			if (context.mode === 'group') {
				return this.formatMessage('TASKS_CHECKLIST_MOVE_ANNOUNCEMENT_GROUP_CHECKLIST', {
					'#COUNT#': outcome.count,
					'#CHECKLIST#': command.destinationTitle
				});
			}
			if (!freshState) {
				return '';
			}
			if (command.id === 'move-up' || command.id === 'move-down') {
				const key = freshState.type === 'checklist' ? 'TASKS_CHECKLIST_MOVE_ANNOUNCEMENT_CHECKLIST_POSITION' : 'TASKS_CHECKLIST_MOVE_ANNOUNCEMENT_ITEM_POSITION';
				return this.formatMessage(key, {
					'#TITLE#': freshState.title,
					'#POSITION#': freshState.position,
					'#TOTAL#': freshState.total
				});
			}
			if (command.id === 'indent' || command.id === 'outdent') {
				return this.formatMessage('TASKS_CHECKLIST_MOVE_ANNOUNCEMENT_ITEM_LEVEL', {
					'#TITLE#': freshState.title,
					'#LEVEL#': freshState.level,
					'#PARENT#': this.getNodeTitle(sourceNode.getParent())
				});
			}
			return this.formatMessage('TASKS_CHECKLIST_MOVE_ANNOUNCEMENT_ITEM_CHECKLIST', {
				'#TITLE#': freshState.title,
				'#CHECKLIST#': command.destinationTitle
			});
		}
		getNodeTitle(node) {
			if (!node || node.isTaskRoot()) {
				return '';
			}
			return node.getReorderState().title;
		}
		getNewCheckListTitle(number) {
			return this.formatMessage('TASKS_CHECKLIST_NEW_CHECKLIST_TITLE', {
				'#ITEM_NUMBER#': number
			});
		}
		formatMessage(key, replacements = {}) {
			const message = main_core.Text.decode(main_core.Loc.getMessage(key) || '');
			const placeholders = Object.keys(replacements);
			if (placeholders.length === 0) {
				return message;
			}
			const escapedPlaceholders = placeholders.map(placeholder => placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
			const placeholderPattern = new RegExp(escapedPlaceholders.join('|'), 'g');
			return message.replace(placeholderPattern, placeholder => {
				const value = replacements[placeholder];
				return String(value === null || typeof value === 'undefined' ? '' : value);
			});
		}
		setTriggerExpanded(trigger, expanded, popupId = null) {
			if (!trigger) {
				return;
			}
			trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			if (popupId) {
				trigger.setAttribute('aria-controls', popupId);
			}
		}
		updateSourceTriggerState(context) {
			if (context.mode === 'row') {
				const sourceNode = this.resolveSourceNode(context);
				if (sourceNode) {
					sourceNode.updateMoveTriggerState();
				} else if (context.trigger?.isConnected) {
					context.trigger.disabled = true;
				}
				return;
			}
			const sourceNode = context.mode === 'group' ? this.getCurrentRoot() === context.rootNode ? context.rootNode : null : this.resolveSourceNode(context);
			if (context.trigger?.isConnected) {
				context.trigger.disabled = sourceNode?.checkHasDestinationMoveCommands() !== true;
			}
		}
	}

	exports.CheckListMoveMenu = CheckListMoveMenu;

})(this.BX.Tasks.CheckListMoveMenuExtension = this.BX.Tasks.CheckListMoveMenuExtension || {}, BX.Main, BX, BX.UI.Accessibility);
//# sourceMappingURL=move-menu.bundle.js.map
