/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core, main_core_events, ui_alerts, ui_buttons, ui_entitySelector, main_popup, bizproc_a11y, bizproc_router, bizproc_task, bizproc_types, ui_hint, ui_system_label, ui_system_typography, bizproc_workflow_faces, bizproc_workflow_faces_summary, bizproc_workflow_result, ui_notification) {
	'use strict';

	class WorkflowLoader {
		/**
		 * @param taskIds The tasks the rows of those processes stand for. A list opened for a set of tasks
		 *   draws a row around the task of the set, and the parameters it was opened with do not reach an
		 *   action - so a row redrawn after a push says for itself which task it stands for, instead of
		 *   falling back to the one its list leads with.
		 */
		loadWorkflows(ids, taskIds = []) {
			return this.#runComponentAction('loadWorkflows', {
				ids,
				taskIds
			});
		}

		/** The counters of the person as a whole: what waits for them across every process they have. */
		loadCounters() {
			return this.#runComponentAction('loadCounters');
		}
		#runComponentAction(action, data = {}) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runComponentAction('bitrix:bizproc.user.processes', action, {
					mode: 'class',
					data
				}).catch(response => {
					reject(response);
				}).then(response => {
					resolve(response);
				});
			});
		}
	}

	/**
	 * The mark of a process whose approval tasks the automation takes on. What it says is applicability and
	 * not a decision that has already happened: the server sets `isAutoProcessed` while the process runs and
	 * an approval task of it waits, and drops it as soon as either of the two ends - so the client draws the
	 * field as it stands and works nothing out of the task or the state of the process on its own.
	 *
	 * A list opened for somebody else carries the field on no row at all: the tasks shown there are decided
	 * by the rules of that person, and the reader of the list is not asked about them.
	 */
	function renderAutoProcessedMark(workflow, renderAirLabel = null) {
		if (workflow?.isAutoProcessed !== true) {
			return null;
		}
		const hint = main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_AUTO_PROCESSED_MARK_HINT') ?? '';
		const label = main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_AUTO_PROCESSED_MARK') ?? '';
		if (main_core.Type.isFunction(renderAirLabel)) {
			// the Air view draws the same mark as a label of ui: the name, the hint and the marker stay the same
			const mark = renderAirLabel(label);
			main_core.Dom.addClass(mark, 'bp-user-processes__auto-label');
			main_core.Dom.attr(mark, {
				role: 'img',
				'aria-label': hint,
				title: hint,
				'data-testid': 'bizproc-user-processes-auto-processed-mark'
			});
			return mark;
		}

		// the mark speaks as a whole: a role with a name of its own keeps the short word of the badge from
		// being read on its own, where "automatically" says nothing about what happens to the process
		return main_core.Tag.render`
		<span
			class="bp-user-processes__auto-mark"
			role="img"
			aria-label="${main_core.Text.encode(hint)}"
			title="${main_core.Text.encode(hint)}"
			data-testid="bizproc-user-processes-auto-processed-mark"
		>${main_core.Text.encode(label)}</span>
	`;
	}

	const DESCRIPTION_LENGTH_LIMIT = 80;
	class WorkflowRenderer {
		#currentUserId;
		#targetUserId;
		#data;
		#task;
		#inlineTaskView;
		#faces = null;
		#views;
		#useAirDesign;
		constructor(data) {
			this.#data = data.workflow;
			this.#views = data.views;
			this.#useAirDesign = data.useAirDesign === true;
			this.#currentUserId = main_core.Type.isNumber(data.currentUserId) ? data.currentUserId : 0;
			this.#targetUserId = this.#data.userId;
			if (this.#data.task) {
				this.#task = new this.#views.Task(this.#data.task);
				if (main_core.Type.isArrayFilled(this.#task.controls.buttons)) {
					this.#task.setButtons(this.#task.buttons.map(button => ({
						onclick: () => data.userProcesses.doTask({
							taskId: this.#task.id,
							workflowId: this.#data.workflowId,
							taskName: this.#task.name,
							taskRequest: {
								[button.NAME]: button.VALUE
							}
						}),
						...button
					})));
				}
				this.#inlineTaskView = new this.#views.InlineTaskView({
					task: this.#task,
					responsibleUser: this.#targetUserId,
					useAirDesign: this.#useAirDesign
				});
			}
		}
		renderProcess() {
			if (this.#useAirDesign) {
				return this.#renderAirProcess();
			}
			const itemName = main_core.Type.isString(this.#data?.name) ? this.#data.name : '';
			const typeName = main_core.Type.isString(this.#data?.typeName) ? this.#data.typeName : '';
			const documentUrl = this.#data.task?.url || this.#data.workflowUrl || this.#getWorkflowInfoUrl();
			const description = main_core.Type.isString(this.#data?.description) ? this.#data.description : '';
			const lengthLimit = 80;
			const collapsedDescription = main_core.Dom.create('span', {
				html: description?.replace(/(<br \/>)+/gm, ' ')
			}).textContent.replace(/\n+/, ' ').slice(0, lengthLimit);
			const collapsed = description?.length > lengthLimit;
			const descriptionNode = main_core.Tag.render`
			<span class="bp-user-processes__description">
				${description}
			</span>
		`;
			BX.UI.Hint.init(descriptionNode);
			const descriptionBox = main_core.Tag.render`
			<div class="bp-user-processes__description-box ${collapsed ? '' : '--expanded'}">
				<span class="bp-user-processes__short_description">
					${main_core.Text.encode(collapsedDescription)}
					...<a href="#" aria-expanded="false" class="bp-user-processes__description-link" data-testid="user-processes-description-more">${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DESCRIPTION_MORE')}</a>
				</span>
				${descriptionNode}
			</div>
		`;
			const moreLink = descriptionBox.querySelector('.bp-user-processes__description-link');
			if (moreLink) {
				main_core.Event.bind(moreLink, 'click', event => {
					event.preventDefault();
					main_core.Dom.attr(moreLink, 'aria-expanded', 'true');
					main_core.Dom.addClass(descriptionBox, '--expanded');
					// the link gets hidden by CSS, move focus to the expanded text
					main_core.Dom.attr(descriptionNode, 'tabindex', '-1');
					descriptionNode.focus();
				});
			}
			return main_core.Tag.render`
				<div class="bp-user-processes">
					<span class="bp-user-processes__title">
						<a class="bp-user-processes__title-link ui-typography-text-lg"
							data-testid="bizproc-user-processes-row-title"
							href="${main_core.Text.encode(documentUrl)}">${main_core.Text.encode(itemName)}
						</a>
						${renderAutoProcessedMark(this.#data) ?? ''}
					</span>
					<div class="bp-user-processes__appointment">${main_core.Text.encode(typeName.toUpperCase())}</div>
					${descriptionBox}
			</div>
		`;
		}
		#renderAirProcess() {
			const {
				Typography
			} = this.#views;
			const itemName = main_core.Type.isString(this.#data?.name) ? this.#data.name : '';
			const typeName = main_core.Type.isString(this.#data?.typeName) ? this.#data.typeName : '';
			const documentUrl = this.#data.task?.url || this.#data.workflowUrl || this.#getWorkflowInfoUrl();
			const titleLink = Typography.render(itemName, {
				tag: 'a',
				size: 'md',
				accent: true,
				wrap: 'break-words',
				className: 'bp-user-processes__title-link'
			});
			main_core.Dom.attr(titleLink, {
				href: documentUrl,
				'data-testid': 'bizproc-user-processes-row-title'
			});
			const autoProcessedMark = renderAutoProcessedMark(this.#data, text => this.#renderAirLabel(text));
			return main_core.Tag.render`
			<div class="bp-user-processes --air">
				<span class="bp-user-processes__title">
					${titleLink}
					${autoProcessedMark ?? ''}
				</span>
				${Typography.render(typeName, {
			size: 'xs',
			className: 'bp-user-processes__type'
		})}
				${this.#renderAirDescription()}
			</div>
		`;
		}
		#renderAirDescription() {
			const {
				Typography
			} = this.#views;
			const description = main_core.Type.isString(this.#data?.description) ? this.#data.description : '';
			const collapsedDescription = main_core.Dom.create('span', {
				html: description.replaceAll(/(<br \/>)+/gm, ' ')
			}).textContent.replace(/\n+/, ' ').slice(0, DESCRIPTION_LENGTH_LIMIT);
			const collapsed = description.length > DESCRIPTION_LENGTH_LIMIT;

			// the description comes as markup of the server, as in the legacy view
			const fullDescription = Typography.render('', {
				size: 'sm',
				wrap: 'break-words',
				className: 'bp-user-processes__desc-full'
			});
			main_core.Dom.append(main_core.Tag.render`<span>${description}</span>`, fullDescription);
			BX.UI.Hint.init(fullDescription);
			const moreLink = main_core.Tag.render`
			<a
				href="#"
				aria-expanded="false"
				class="bp-user-processes__desc-more"
				data-testid="user-processes-description-more"
			>${main_core.Text.encode(main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DESCRIPTION_MORE') ?? '')}</a>
		`;
			// the cut text and the dots are apart, as in the legacy view, so that the text reads the same
			const shortDescription = Typography.render(`${collapsedDescription} ...`, {
				size: 'sm',
				wrap: 'break-words',
				className: 'bp-user-processes__desc-short'
			});
			main_core.Dom.append(moreLink, shortDescription);
			const descriptionBox = main_core.Tag.render`
			<div class="bp-user-processes__desc ${collapsed ? '' : '--expanded'}">
				${shortDescription}
				${fullDescription}
			</div>
		`;
			main_core.Event.bind(moreLink, 'click', event => {
				event.preventDefault();
				main_core.Dom.attr(moreLink, 'aria-expanded', 'true');
				main_core.Dom.addClass(descriptionBox, '--expanded');
				// the link gets hidden by CSS, move focus to the expanded text
				main_core.Dom.attr(fullDescription, 'tabindex', '-1');
				fullDescription.focus();
			});
			return descriptionBox;
		}
		#renderAirLabel(text, style = null) {
			const {
				Label,
				LabelSize,
				LabelStyle
			} = this.#views;
			return new Label({
				value: text,
				size: LabelSize.SM,
				style: style ?? LabelStyle.TINTED
			}).render();
		}
		#getWorkflowInfoUrl() {
			const idParam = main_core.Type.isNil(this.#data.task?.id) ? this.#data.workflowId : this.#data.task.id;
			const uri = new main_core.Uri(`/company/personal/bizproc/${idParam}/`);
			return uri.toString();
		}
		renderTaskName() {
			return this.#inlineTaskView?.render();
		}
		renderTask() {
			if (!this.#data.task || this.#data.userId !== this.#currentUserId) {
				const completedClassName = this.#data.isCompleted ? '--success' : '';
				let resultNode = '';
				if (this.#data.isCompleted && this.#data.workflowResult !== null) {
					resultNode = new this.#views.WorkflowResult(this.#data.workflowResult, {
						useAirDesign: this.#useAirDesign
					}).render();
				}
				if (this.#useAirDesign) {
					return this.#renderAirStatus(resultNode);
				}
				return main_core.Tag.render`
				<div class="bp-status-panel ${completedClassName}">
					<div class="bp-status-item">
						<div class="bp-status-name">${main_core.Text.encode(this.#data.statusText.toUpperCase())}</div>
						${resultNode}
					</div>
				</div>
			`;
			}
			return this.renderTaskName();
		}
		#renderAirStatus(resultNode) {
			const isCompleted = this.#data.isCompleted === true;
			const statusText = main_core.Type.isString(this.#data.statusText) ? this.#data.statusText : '';
			const statusNode = isCompleted ? this.#renderAirFinishedStatus(statusText) : this.#renderAirRunningStatus(statusText);
			return main_core.Tag.render`
			<div class="bp-status-panel --air ${isCompleted ? '--success' : ''}">
				<div class="bp-status-item">
					${statusNode}
					${resultNode}
				</div>
			</div>
		`;
		}
		#renderAirRunningStatus(statusText) {
			const {
				Typography
			} = this.#views;

			// a long state, such as a delay up to a date, wraps inside the column instead of widening it
			return Typography.render(statusText, {
				size: 'sm',
				wrap: 'break-words',
				className: 'bp-status-text'
			});
		}
		#renderAirFinishedStatus(statusText) {
			const {
				LabelStyle
			} = this.#views;
			const statusLabel = this.#renderAirLabel(statusText, LabelStyle.TINTED_SUCCESS);
			main_core.Dom.addClass(statusLabel, 'bp-status-label');
			return statusLabel;
		}
		renderDocumentName() {
			const documentName = main_core.Type.isString(this.#data?.document?.name) ? this.#data.document.name : '';
			if (main_core.Type.isString(this.#data?.document?.url)) {
				const url = new main_core.Uri(this.#data.document.url);
				return main_core.Tag.render`
				<a href="${main_core.Text.encode(url.toString())}">
					${main_core.Text.encode(documentName)}
				</a>
			`;
			}
			return main_core.Text.encode(documentName);
		}
		renderWorkflowFaces() {
			const target = main_core.Tag.render`<div></div>`;
			if (this.#data.workflowId && this.#data.taskProgress) {
				try {
					this.#faces = new this.#views.WorkflowFaces({
						workflowId: this.#data.workflowId,
						targetUserId: this.#targetUserId,
						target,
						data: {
							steps: this.#data.taskProgress.steps,
							progressBox: this.#data.taskProgress.progressBox
						},
						showArrow: true,
						useAirDesign: this.#useAirDesign
					});
					this.#faces.render();
				} catch (e) {
					console.error(e);
				}
			}
			return target;
		}
		renderSummary() {
			if (!this.#data.workflowId || !this.#data.taskProgress?.timeStep) {
				return null;
			}
			return new this.#views.Summary({
				workflowId: this.#data.workflowId,
				data: this.#data.taskProgress.timeStep,
				useAirDesign: this.#useAirDesign
			}).render();
		}
		destroy() {
			this.#data = null;
			this.#task = null;
			this.#inlineTaskView = null;
			if (!main_core.Type.isNil(this.#faces)) {
				this.#faces.destroy();
				this.#faces = null;
			}
		}
	}

	/**
	 * The views a row of the list is drawn with. The renderer is handed them rather than importing them itself:
	 * the harness of the unit tests of a template cannot reach the namespaces of these extensions, so a case gives
	 * the renderer views of its own.
	 */

	function getWorkflowViews() {
		return {
			Task: bizproc_task.Task,
			InlineTaskView: bizproc_task.InlineTaskView,
			WorkflowFaces: bizproc_workflow_faces.WorkflowFaces,
			Summary: bizproc_workflow_faces_summary.Summary,
			WorkflowResult: bizproc_workflow_result.WorkflowResult,
			Label: ui_system_label.Label,
			LabelSize: ui_system_label.LabelSize,
			LabelStyle: ui_system_label.LabelStyle,
			Typography: ui_system_typography.Text
		};
	}

	/**
	 * Whether the list holds a process: a task of the person waits in it, a comment is unread, or the person
	 * started it and it still runs.
	 */
	function isActualWorkflow(workflow, currentUserId) {
		return Boolean(workflow.taskCnt > 0 || workflow.commentCnt > 0 || workflow.startedById === currentUserId && workflow.isCompleted === false);
	}

	/**
	 * Counts a drawn row in the counters of the page: the panel of a group sums them, and a push
	 * `commentsViewed` rereads the rows they show unread comments for. A row drawn by the server and a row
	 * drawn anew by a push are counted alike - otherwise a comment that came while the list was open would
	 * stay on the screen after the discussions are read.
	 */
	function rememberRowCounters(rowCounters, workflow) {
		rowCounters.set(String(workflow.workflowId), {
			taskCnt: main_core.Text.toInteger(workflow.taskCnt),
			commentCnt: main_core.Text.toInteger(workflow.commentCnt)
		});
	}

	/** The pushes carrying the unread comments of the person across the whole portal (`counter.allUnread`). */
	const UNREAD_COMMENTS_COMMANDS = ['comment', 'commentsViewed'];

	/**
	 * Follows the count of the unread comments of the portal: a new comment and the discussions read
	 * wholesale both carry it anew. Over a group nothing is followed - the panel there counts the rows it
	 * shows, and the count of the portal would replace it with a number about something else.
	 */
	function subscribeToUnreadComments(options) {
		if (options.isGroupSurface) {
			return;
		}
		const callback = params => {
			const allUnread = params?.counter?.allUnread ?? null;
			if (allUnread !== null) {
				options.apply(allUnread);
			}
		};
		UNREAD_COMMENTS_COMMANDS.forEach(command => {
			options.pull.subscribe({
				moduleId: 'bizproc',
				command,
				callback
			});
		});
	}

	/**
	 * The answer of the list to the push `bizproc:commentsViewed` - the discussions of the person read
	 * wholesale, every chat or a folder of them. The push names no process, so the rows of the page still
	 * showing unread comments are reread in one load; no such row - nothing is asked.
	 *
	 * The surface of a group rereads only the rows it has drawn, the same rule its pushes `workflow` follow:
	 * it shows the group it was opened for and grows no other row.
	 *
	 * A reread row is drawn anew by the path of a push `UPDATED`, which keeps a mark put on it. That push takes
	 * its rows off before the load and draws back the actual ones; here the rows stay on the screen until the
	 * answer comes, so that the mark survives, and the rows the answer no longer holds in the list go then.
	 */
	function reloadRowsWithUnreadComments(options) {
		const ids = [];
		options.rowCounters.forEach((counters, id) => {
			if (counters.commentCnt > 0 && (!options.isGroupSurface || options.hasRow(id))) {
				ids.push(id);
			}
		});
		if (ids.length === 0) {
			return Promise.resolve();
		}
		return options.load(ids).then(response => {
			const workflows = response?.data?.workflows;
			if (main_core.Type.isArray(workflows)) {
				const actualIds = new Set(workflows.filter(workflow => options.isActual(workflow)).map(workflow => workflow.workflowId));
				ids.filter(id => !actualIds.has(id)).forEach(id => options.remove(id));
			}
			options.redraw(response);
		});
	}

	/**
	 * What the rows ask of the grid of the list. The grid belongs to `main.ui.grid` and the list keeps the marks
	 * and the tasks of its rows, so the rows draw through the list instead of reaching for the grid themselves.
	 */

	/**
	 * The renderers of the rows of the list and the redraw of the rows a push names. Every row is drawn by a
	 * renderer made here, the rows of the first draw and the rows that come by a push alike, so all of them are
	 * drawn in the one view the page is opened in.
	 *
	 * Kept apart from the list, which imports the extensions of the page: the harness of the unit tests of
	 * a template cannot reach them, and the way of a pushed row has to be checked as it is.
	 */
	class WorkflowRows {
		#renderers = {};
		#userProcesses;
		#currentUserId;
		#useAirDesign;
		#getViews;
		#loader;
		#grid;
		constructor(options) {
			this.#userProcesses = options.userProcesses;
			this.#currentUserId = options.currentUserId;
			this.#useAirDesign = options.useAirDesign === true;
			this.#getViews = options.getViews;
			this.#loader = options.loader;
			this.#grid = options.grid;
		}

		/**
		 * Loads the processes a push names and draws their rows anew. `markedIds` are the rows the person had
		 * marked before they were taken off for the redraw.
		 */
		reload(ids, taskIds, markedIds = []) {
			return this.#loader.loadWorkflows(ids, taskIds).then(response => this.updateWorkflows(response, markedIds));
		}
		updateWorkflows(response, markedIds = []) {
			const {
				workflows
			} = response.data;
			if (!main_core.Type.isArray(workflows)) {
				// eslint-disable-next-line no-console
				console.warn('Unexpected response from server. Expected workflow.data to be an array');
				return;
			}
			if (!this.#grid.hasRealtime()) {
				return;
			}
			let lastWorkflowId = null;
			workflows.forEach(workflow => {
				if (isActualWorkflow(workflow, this.#currentUserId)) {
					// pushes of one process that come together load it once each, and the answer that comes back
					// later finds the row the earlier one drew: the row is drawn anew instead of a second time,
					// and a mark the person put on it in between stays on it
					const wasMarked = markedIds.includes(workflow.workflowId) || this.#grid.isRowSelected(workflow.workflowId);
					this.#grid.removeRow(workflow.workflowId);
					this.deleteRenderer(workflow.workflowId);
					this.#grid.appendRow({
						workflow,
						renderer: this.#createRenderer(workflow.workflowId, workflow),
						insertAfter: lastWorkflowId
					});
					if (wasMarked) {
						this.#grid.selectRow(workflow.workflowId);
					}
					lastWorkflowId = workflow.workflowId;
				}
			});
		}

		/** The renderer of the row of a process: the one it is drawn with, or a new one. */
		getRenderer(workflow) {
			const workflowId = String(workflow.workflowId);
			return this.#renderers[workflowId] ?? this.#createRenderer(workflowId, workflow);
		}
		deleteRenderer(workflowId) {
			const renderer = this.#renderers[workflowId];
			if (renderer) {
				renderer.destroy();
				delete this.#renderers[workflowId];
			}
		}
		#createRenderer(workflowId, workflow) {
			this.#renderers[workflowId] = new WorkflowRenderer({
				userProcesses: this.#userProcesses,
				currentUserId: this.#currentUserId,
				workflow,
				views: this.#getViews(),
				useAirDesign: this.#useAirDesign
			});
			return this.#renderers[workflowId];
		}
	}

	// The test markers of the counters. `ui.counterpanel` draws them and takes no marker of its own, so
	// they are put on once the panel is built.
	const TEST_ID$2 = {
		task: 'bizproc-user-processes-counter-task',
		comment: 'bizproc-user-processes-counter-comment'
	};
	class CounterPanel {
		// Whether the panel stands over a group and not over the list of the person: such a panel counts the
		// rows it shows, and the counters of the whole portal are not what it is about.

		// The node the panel was drawn into - what the counters are looked for in when the focus has to be
		// handed to one of them.
		target = null;
		constructor(options) {
			this.filterId = options.filterId;
			this.counters = options.counters;
			this.isGroupSurface = options.isGroupSurface === true;
		}
		renderTo(target) {
			this.target = target;
			this.uiPanel = new BX.UI.CounterPanel({
				target,
				multiselect: false,
				title: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_LABEL'),
				items: [{
					id: 'task',
					value: {
						value: this.counters?.task || 0,
						order: 1
					},
					title: {
						value: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_TASK'),
						order: 2
					},
					color: this.#getTaskColor(this.counters?.task),
					separator: false,
					...this.#getItemEvents('active_task')
				}, {
					id: 'comment',
					value: this.counters?.comment || 0,
					title: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_COMMENT'),
					color: this.#getCommentColor(this.counters?.comment),
					...this.#getItemEvents('comment')
				}]
			});
			this.uiPanel.init();
			this.#markItem('task', TEST_ID$2.task);
			this.#markItem('comment', TEST_ID$2.comment);
			if (!this.isGroupSurface) {
				// counter items are clickable divs; panel binds its own click handlers,
				// so only role, tabindex and keyboard activation are added here
				target.querySelectorAll('.ui-counter-panel__item').forEach(item => {
					bizproc_a11y.makeActivatable(item, () => {});
				});
			}

			// a push carries the counters of the whole portal; over a group they would replace the count of
			// the group with numbers about something else
			if (!this.isGroupSurface) {
				this.#subscribeToPulls();
			}
			subscribeToUnreadComments({
				pull: BX.PULL,
				isGroupSurface: this.isGroupSurface,
				apply: allUnread => this.#updateItem('comment', allUnread, this.#getCommentColor(allUnread))
			});
		}

		/**
		 * Puts new values on the panel. The panel is drawn once with the page and stands outside the grid, so
		 * what it shows would otherwise stay as it was until the page is reloaded - the push of the portal is
		 * not the only thing that changes these numbers, a group action changes them too.
		 */
		update(counters) {
			if (!this.uiPanel || !counters) {
				return;
			}
			const task = counters.task ?? 0;
			const comment = counters.comment ?? 0;
			const hasChanged = task !== (this.counters?.task ?? 0) || comment !== (this.counters?.comment ?? 0);
			this.counters = counters;
			this.#updateItem('task', task, this.#getTaskColor(task));
			this.#updateItem('comment', comment, this.#getCommentColor(comment));
			if (hasChanged) {
				this.#announceCounters(task, comment);
			}
		}

		/**
		 * Hands the focus to the panel - what a neighbour is for: something taken off the screen beside it
		 * while the focus is on it would otherwise drop that focus on the document, and the person walking
		 * the list by keyboard would lose their place in it.
		 *
		 * The counter taken is the one the panel itself holds the stop of the walk on: `ui.counterpanel`
		 * walks its counters by a roving tabindex, so the whole row of them is ONE stop of the page, and it
		 * is the counter carrying `tabindex="0"`. Taking another one would move that stop behind the back
		 * of the panel.
		 *
		 * A panel with no counter to reach - over a group they are numbers to read and not controls - takes
		 * the focus on itself, so the person is left in the panel and not on the document.
		 *
		 * @returns Whether there was anything to hand the focus to.
		 */
		focusItem() {
			if (!this.target) {
				return false;
			}
			const receiver = this.target.querySelector('.ui-counter-panel__item[tabindex="0"]') ?? this.target.querySelector('.ui-counter-panel__item');
			if (receiver === null) {
				// the panel is no control and takes no focus of its own: it is given one for this case, and
				// stays out of the walk of the page all the same
				main_core.Dom.attr(this.target, 'tabindex', '-1');
				this.target.focus();
				return true;
			}
			receiver.focus();
			return true;
		}

		/** `ui.counterpanel` carries no live region of its own, so the new numbers are spoken from here. */
		#announceCounters(task, comment) {
			const values = [`${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_TASK')} ${task}`, `${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_COMMENT')} ${comment}`].join(', ');
			bizproc_a11y.announce(`${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_LABEL')} ${values}`);
		}

		/**
		 * What a counter does when pressed. Over a group there is nothing: the filter of the section is not
		 * drawn there, so a counter is a number to read and not a control to reach by mouse or by keyboard.
		 */
		#getItemEvents(presetId) {
			if (this.isGroupSurface) {
				return {};
			}
			return {
				eventsForActive: {
					click: this.#setFilterPreset.bind(this)
				},
				eventsForUnActive: {
					click: this.#setFilterPreset.bind(this, presetId)
				}
			};
		}
		#markItem(id, testId) {
			const container = this.uiPanel.getItemById(id)?.getContainer();
			if (container) {
				main_core.Dom.attr(container, 'data-testid', testId);
			}
		}
		#updateItem(id, value, color) {
			const item = this.uiPanel.getItemById(id);
			item?.updateValue(value);
			item?.updateColor(color);
		}
		#subscribeToPulls() {
			BX.PULL.subscribe({
				moduleId: 'main',
				command: 'user_counter',
				callback: params => {
					const taskCounterValue = params[BX.message('SITE_ID')]?.bp_tasks ?? null;
					if (taskCounterValue !== null) {
						this.uiPanel.getItemById('task').updateValue(taskCounterValue);
						this.uiPanel.getItemById('task').updateColor(this.#getTaskColor(taskCounterValue));
					}
				}
			});
		}
		#getTaskColor(value) {
			return value > 0 ? 'DANGER' : 'THEME';
		}
		#getCommentColor(value) {
			return value > 0 ? 'SUCCESS' : 'THEME';
		}
		#setFilterPreset(presetId) {
			const filterManager = this.#getFilterManager();
			if (!filterManager) {
				return;
			}
			const api = filterManager.getApi();
			const fields = {
				SYSTEM_PRESET: presetId ?? 'in_work'
			};
			api.setFields(fields);
			api.apply();
		}
		#getFilterManager() {
			if (this.filterId) {
				return BX.Main.filterManager?.getById(this.filterId);
			}

			// eslint-disable-next-line no-console
			console.warn('Filter not found');
			return null;
		}
	}

	// the values of the panel items the server builds (`fillGridActions`): a status is `CBPTaskUserStatus`
	const ACTION_PERFORM_GROUP = 'perform_group';
	const ACTION_SET_STATUS_PREFIX = 'set_status_';
	// the items the browser adds for the answers of tasks of one kind: the index of the button of the task
	const ACTION_DECISION_PREFIX = 'decision_';
	const USER_STATUS_YES = 1;
	const USER_STATUS_NO = 2;

	// the buttons an approval posts (`ApproveActivity`, `RpaApproveActivity`): a task node answers Yes/No too, by
	// the slots of its buttons, but under a control of its own and with the captions of its author
	const APPROVAL_BUTTON_STATUSES = Object.freeze({
		approve: USER_STATUS_YES,
		nonapprove: USER_STATUS_NO
	});
	const ACTION_APPROVE = `${ACTION_SET_STATUS_PREFIX}${USER_STATUS_YES}`;
	const ACTION_REJECT = `${ACTION_SET_STATUS_PREFIX}${USER_STATUS_NO}`;
	/**
	 * The action the panel starts with for the checked tasks. Tasks that all ask for an approval are
	 * approved - the decision is the item itself and nothing else is asked; anything else is performed,
	 * and the pass finds the way through the tasks on its own.
	 */
	function pickGroupAction(tasks) {
		return main_core.Type.isArrayFilled(tasks) && tasks.every(task => isApprovalTask(task)) ? ACTION_APPROVE : ACTION_PERFORM_GROUP;
	}

	/**
	 * What the dropdown of the panel offers for the checked tasks, and the item it stands on.
	 *
	 * Tasks of one kind with a choice of answers are decided right in the dropdown: performing them would
	 * decide nothing - the pass repeats a decision for such a set and never asks for one - so performing is
	 * not offered at all. Approvals keep the items of the statuses the server built; any other answers come
	 * as items of their own, named the way the task names its buttons, and none of them is chosen up front:
	 * the person picks the answer. Everything else is offered the items of the server as they are.
	 *
	 * @param baseItems The items of the server. A panel without performing is not the own list of the
	 *   person, and nothing is offered in it beside what the server built.
	 */
	function buildGroupOffer(tasks, baseItems) {
		const action = pickGroupAction(tasks);
		const performItem = baseItems.find(item => item.VALUE === ACTION_PERFORM_GROUP);
		const buttons = readDecisionButtons(tasks);
		if (main_core.Type.isNil(performItem) || buttons.length < 2) {
			return {
				items: baseItems,
				action
			};
		}
		const otherItems = baseItems.filter(item => item.VALUE !== ACTION_PERFORM_GROUP && !isStatusItem(item));
		if (action === ACTION_APPROVE) {
			return {
				items: [...baseItems.filter(item => isStatusItem(item)), ...otherItems],
				action
			};
		}
		return {
			items: [...buttons.map((button, index) => ({
				NAME: button.TEXT,
				VALUE: `${ACTION_DECISION_PREFIX}${index}`,
				ONCHANGE: performItem.ONCHANGE
			})), ...otherItems],
			action: null
		};
	}

	/** The decision an item added for an answer stands for, while the tasks still offer that answer. */
	function readOfferedDecision(tasks, action) {
		if (!action.startsWith(ACTION_DECISION_PREFIX)) {
			return null;
		}
		const button = readDecisionButtons(tasks)[Number(action.slice(ACTION_DECISION_PREFIX.length))];
		return main_core.Type.isNil(button) ? null : toDecision(button);
	}

	/**
	 * The item of the new items of the dropdown that stands for the item picked among the old ones, if the
	 * new items still offer it. An item is matched by its value and its caption both: an answer of tasks is
	 * valued by the place of its button, so the same value under another caption is another answer.
	 */
	function findKeptItem(newItems, oldItems, value) {
		const picked = oldItems.find(item => String(item.VALUE) === value);
		if (main_core.Type.isNil(picked)) {
			return null;
		}
		return newItems.find(item => String(item.VALUE) === value && item.NAME === picked.NAME) ?? null;
	}
	function isStatusItem(item) {
		return item.VALUE === ACTION_APPROVE || item.VALUE === ACTION_REJECT;
	}

	/**
	 * The decision a status of the panel stands for: the button of that status, when the tasks are of one
	 * kind and so one request is enough for all of them. Tasks of different kinds have no single button,
	 * and the status is then set without a pass.
	 */
	function readStatusDecision(tasks, status) {
		const button = readDecisionButtons(tasks).find(decision => Number(decision.TARGET_USER_STATUS) === status);
		return main_core.Type.isNil(button) ? null : toDecision(button);
	}

	/**
	 * The decision a selection is performed by without asking: the only one its tasks offer. Where there
	 * is a choice, the person makes it inside the pass - a first item of a list is no decision.
	 */
	function readSingleDecision(tasks) {
		const buttons = readDecisionButtons(tasks);
		return buttons.length === 1 ? toDecision(buttons[0]) : null;
	}

	/**
	 * A selection one decision is enough for: every task of it goes without a form and they all carry one
	 * and the same hash. This is the very condition the batch rule of the mechanics applies, and the panel
	 * has to know it up front - to offer the decisions of the task at all.
	 */
	function isSingleDecisionSelection(tasks) {
		const hash = tasks[0]?.hash;
		return main_core.Type.isStringFilled(hash) && tasks.every(task => task.isInline === true && task.hash === hash);
	}

	/**
	 * A task decided right in the list by approving or rejecting it: an approval, which posts the buttons of
	 * approving and rejecting and nothing else. Statuses alone tell nothing - any task node with buttons in the
	 * slots of Yes and No has them - so the buttons are known by the names an approval posts them under.
	 */
	function isApprovalTask(task) {
		const buttons = readTaskButtons(task);
		const names = new Set(buttons.map(button => button.NAME));
		return task.isInline === true && names.size === Object.keys(APPROVAL_BUTTON_STATUSES).length && buttons.every(button => APPROVAL_BUTTON_STATUSES[button.NAME] === Number(button.TARGET_USER_STATUS));
	}

	/** The decisions the selection offers: the buttons of its task, since every task of it is the same. */
	function readDecisionButtons(tasks) {
		return isSingleDecisionSelection(tasks) ? readTaskButtons(tasks[0]) : [];
	}

	/** A button with nothing to send or nothing to read is not a decision the person can be offered. */
	function readTaskButtons(task) {
		const buttons = task?.controls?.buttons;
		return main_core.Type.isArrayFilled(buttons) ? buttons.filter(button => main_core.Type.isStringFilled(button?.NAME) && main_core.Type.isStringFilled(button?.TEXT)) : [];
	}
	function toDecision(button) {
		return {
			[button.NAME]: button.VALUE
		};
	}

	/**
	 * The message the list of a group answers with: the processes the person left marked there. The list
	 * lives in a slider of its own, so the answer crosses the frame - and until it comes, the group has
	 * been shown but nothing has been chosen out of it.
	 */
	const GROUP_SELECTION_EVENT = 'bizproc-similar-group-selection';
	const SIDE_PANEL_MESSAGE_EVENT$1 = 'SidePanel.Slider:onMessage';
	const SIDE_PANEL_OPEN_EVENT$1 = 'SidePanel.Slider:onOpenComplete';

	/**
	 * The panel announces the closing of a slider twice, and not every slider gets both: the list of a group
	 * reports `onClose` and stops there. The wait ends on whichever comes first - a wait that outlives the
	 * surface it waits for is a wait that never ends.
	 */
	const SIDE_PANEL_CLOSING_EVENTS = ['SidePanel.Slider:onClose', 'SidePanel.Slider:onCloseComplete'];

	/**
	 * How long the request waits for the list it asked for to appear. The panel reports an open of its own
	 * (`onOpenComplete`), and an open that did not happen reports nothing at all: the request is refused
	 * where the panel already shows that very address. Without a limit the caller would wait for a list
	 * nobody is going to show.
	 */
	const DEFAULT_OPEN_TIMEOUT = 20000;

	/**
	 * The surface a group of processes is shown on: the list of processes of the portal, in a slider of
	 * its own. It stands apart from the waiting around it, and a case replaces it to watch what was asked
	 * of it - everything else here is about waiting for an answer that crosses a frame, which is the part
	 * there is something to get wrong in.
	 */
	const groupList = Object.freeze({
		open: request => {
			bizproc_router.Router.openUserProcessesList(request);
		},
		/**
		 * Whether the slider is the one showing the group: the address it shows says so. The bus is shared
		 * by every panel of the portal, so an event of another one says nothing about the group.
		 */
		owns: slider => {
			const url = main_core.Type.isFunction(slider?.getUrl) ? slider.getUrl() : '';
			return main_core.Type.isStringFilled(url) && url.includes(bizproc_router.USER_PROCESSES_LIST_URL);
		}
	});

	/**
	 * Shows a group of processes as the list of processes - the same list the person came from, limited to
	 * the group, with the group actions already on and every row marked - and waits for what they left
	 * marked there.
	 *
	 * The surface is a slider of its own, so the group is handed over and the answer crosses the frame. Two
	 * callers share this: a pass showing the group it stands on, and the owner of the offer showing the set
	 * it found. Neither of them owns the list, and the list learns nothing about who asked.
	 *
	 * @param options.workflowIds The processes of the group, in the order they are shown in.
	 * @param options.taskIds The tasks of the group, where the group was put together out of tasks: a row of
	 *   the list is a process and shows one task of it, so the list is told which one to show. A group built
	 *   of processes alone names no task, and every row keeps the task its list leads with.
	 * @param options.groupAction The action the list opens with already chosen.
	 * @param options.maxGroupSize The largest group the list is opened for; it belongs to the list itself.
	 * @param options.openTimeout How long to wait for the list to appear, in milliseconds.
	 * @param surface Replaces the list of processes in tests.
	 * @returns The processes the person applied the action to, or nothing at all - a list closed without
	 *   applying anything, or one that never appeared, chooses nothing out of the group.
	 */
	function requestGroupSelection(options, surface = groupList) {
		return new Promise(resolve => {
			let isAnswered = false;
			let openTimeoutId = null;
			// nothing chosen yet, which is not the same as nothing marked: a list closed without applying
			// anything leaves the group alone
			let chosenWorkflowIds = null;

			/** Answers the caller with what the list said, once, and stops waiting for it whatever happens next. */
			function answer() {
				if (isAnswered) {
					return;
				}
				isAnswered = true;
				if (openTimeoutId !== null) {
					clearTimeout(openTimeoutId);
					openTimeoutId = null;
				}
				main_core.removeCustomEvent(SIDE_PANEL_MESSAGE_EVENT$1, onMessage);
				main_core.removeCustomEvent(SIDE_PANEL_OPEN_EVENT$1, onOpen);
				SIDE_PANEL_CLOSING_EVENTS.forEach(eventName => main_core.removeCustomEvent(eventName, onClose));
				resolve(chosenWorkflowIds);
			}
			const onMessage = event => {
				if (main_core.Type.isFunction(event?.getEventId) && event.getEventId() === GROUP_SELECTION_EVENT) {
					chosenWorkflowIds = (main_core.Type.isArrayFilled(event.data?.workflowIds) ? event.data.workflowIds : []).filter(workflowId => main_core.Type.isStringFilled(workflowId));
				}
			};

			// the list is on the screen: from here on it is the person who ends the wait, and the limit
			// on opening it has nothing left to protect
			const onOpen = event => {
				if (openTimeoutId !== null && surface.owns(sliderOf(event))) {
					clearTimeout(openTimeoutId);
					openTimeoutId = null;
				}
			};
			const onClose = event => {
				if (surface.owns(sliderOf(event))) {
					answer();
				}
			};
			main_core.addCustomEvent(SIDE_PANEL_MESSAGE_EVENT$1, onMessage);
			main_core.addCustomEvent(SIDE_PANEL_OPEN_EVENT$1, onOpen);
			SIDE_PANEL_CLOSING_EVENTS.forEach(eventName => main_core.addCustomEvent(eventName, onClose));

			// a list that never appeared reports nothing, and a wait for it would outlast the page: the
			// caller is then answered with nothing chosen, exactly as it is when the list is closed without
			// applying anything
			openTimeoutId = setTimeout(answer, toOpenTimeout(options?.openTimeout));
			surface.open({
				workflowIds: options.workflowIds,
				taskIds: main_core.Type.isArrayFilled(options?.taskIds) ? options.taskIds : [],
				preselectAll: true,
				groupAction: main_core.Type.isStringFilled(options?.groupAction) ? options.groupAction : '',
				maxGroupSize: main_core.Text.toInteger(options?.maxGroupSize)
			});
		});
	}

	/** A limit naming no time at all is no limit: the default stands. */
	function toOpenTimeout(value) {
		const timeout = main_core.Text.toInteger(value);
		return timeout > 0 ? timeout : DEFAULT_OPEN_TIMEOUT;
	}
	function sliderOf(event) {
		return main_core.Type.isFunction(event?.getSlider) ? event.getSlider() : null;
	}

	/**
	 * The marker of the balloon this channel speaks through. One for the channel and not one per phrase:
	 * which word a balloon carries is its text, while the marker says whose balloon it is - the list of
	 * processes and not any of the other things the notification centre of the portal shows.
	 */
	const TEST_ID$1 = 'bizproc-user-processes-notification';

	/** A press the balloon carries beside its word - the one thing to do about what was just said. */

	/**
	 * Says a word of the pass to the person, and says it once. The balloon announces itself - `show()`
	 * ends in `announceBalloon()`, and the announcement it builds carries the title of the press it holds
	 * as well - so a word said a second time from here would reach a screen reader as two live regions
	 * with one and the same text in them.
	 */
	function notifyPass(messageCode, replacements = {}, action = null) {
		const content = main_core.Loc.getMessage(messageCode, replacements);

		// the balloon renders a string as HTML, and a phrase of the pass may come with a substitution
		ui_notification.UI.Notification.Center.notify({
			content: main_core.Text.encode(content),
			actions: toActions(action),
			testId: TEST_ID$1
		});
	}
	function toActions(action) {
		if (!main_core.Type.isPlainObject(action)) {
			return null;
		}
		return [{
			title: main_core.Loc.getMessage(action.messageCode),
			testId: action.testId,
			events: {
				click: (event, balloon) => {
					balloon.close();
					action.onClick();
				}
			}
		}];
	}

	// EVENT-02: the decision the form of a task publishes once the server has accepted it. The identifier
	// belongs to the form of a task, and the public surface of the mechanics does not carry it.
	const TASK_DECISION_EVENT = 'bp-performer-task-decision';

	// The two messages the form of a task frames a decision with: one when it goes to the server, one when
	// the server refused it. Together with EVENT-02 they say how a decision ended, whatever became of the
	// form in the meantime.
	const TASK_DECISION_SENT_EVENT = 'try-do-bp-task-event';
	const TASK_DECISION_FAILED_EVENT = 'error-do-bp-task-event';

	/** The task the address of the form of a task names - `/company/personal/bizproc/<taskId>/`. */
	const TASK_URL_PATTERN = /\/bizproc\/(\d+)\//;
	const SIDE_PANEL_MESSAGE_EVENT = 'SidePanel.Slider:onMessage';
	const SIDE_PANEL_OPEN_EVENT = 'SidePanel.Slider:onOpenComplete';
	const SIDE_PANEL_CLOSE_EVENT$1 = 'SidePanel.Slider:onCloseComplete';

	/**
	 * How long a step of the pass waits for the form it asked for to appear. The panel reports an open of
	 * its own (`onOpenComplete`), and an open that did not happen reports nothing at all: the request is
	 * refused where the panel already shows that very address, and the panel itself is brought in by a
	 * loader of its own, which answers a failure to the console. Without a limit the step would wait for a
	 * form nobody is going to show, and the group action would stay dead until the page is reloaded.
	 *
	 * How long an honest open takes belongs to the portal and not to this code, so the limit is only a
	 * default here: the list passes its own (`formOpenTimeout`).
	 */
	const DEFAULT_FORM_OPEN_TIMEOUT = 20000;

	/**
	 * The mechanics of a pass, once loaded. The list needs them only after a group action is chosen and
	 * applied, so the extension is not part of the page: a list a person just reads never asks for it.
	 * Everything reaching for it goes through a pass, and a pass is only ever started by `loadPerformer`.
	 */
	let performer = null;
	function loadPerformer() {
		if (performer !== null) {
			return Promise.resolve(performer);
		}
		return main_core.Runtime.loadExtension('bizproc.task.performer').then(exports => {
			performer = exports;
			return exports;
		});
	}

	/**
	 * One pass over the selected tasks. It owns the snapshot of the queue, tells the form of a task which
	 * task goes next (EVENT-01) and takes the person through a task in the side panel (P3). How the queue
	 * is walked is decided by `bizproc.task.performer` - nothing of that lives here.
	 *
	 * Everything the pass subscribed to is dropped the moment it ends, however it ended: a listener that
	 * outlived its pass would answer for a queue that is gone.
	 */
	class TaskPassSession {
		#tasks;
		#handlers;
		#formOpenTimeout;

		// The action the pass was started by. The list of a group opens with it already chosen: the person
		// picked it once, in the list they came from, and picking it again would be the same answer twice.
		#groupAction = '';

		// The largest group the list of processes is opened for; it comes from the list itself (the largest
		// page its grid offers), so nothing here holds a ceiling of its own.
		#maxGroupSize = 0;

		// Whether the pass reports its result as three numbers of its own. The pass started by the panel of
		// the list reports it the way it always has.
		#hasDetailedSummary = false;

		// Where the pass stands: the task last handed to the opener. It outlives one step of the pass,
		// unlike #resolveStep, so a message about another task is not taken for a message about this one.
		#currentTaskId = 0;
		#currentTask = null;
		#resolveStep = null;

		// Whether a decision on the task the pass stands on is on its way to the server. While it is, the
		// step is settled by the answer of the server and not by whatever happens to the form meanwhile.
		#isDecisionSent = false;

		// The side panel the pass opened. The panels opened from inside it are not the pass.
		#slider = null;
		#isSliderRequested = false;
		#sliderOpenTimeoutId = null;

		// The same panel, kept once it closed: the messages of a decision reach the pass after the form is
		// gone as well, and they are still the messages of that form.
		#openedSlider = null;

		/**
		 * @param tasks The selection, in the order of the rows of the list.
		 * @param options.formOpenTimeout How long a step waits for the form of its task, in milliseconds.
		 * @param options.maxGroupSize The largest group the list of processes is opened for.
		 * @param options.hasDetailedSummary Whether the result of the pass is reported as three numbers.
		 */
		constructor(tasks, options = {}) {
			this.#tasks = [...tasks];
			this.#formOpenTimeout = toFormOpenTimeout(options?.formOpenTimeout);
			this.#groupAction = main_core.Type.isStringFilled(options?.groupAction) ? options.groupAction : '';
			this.#maxGroupSize = main_core.Text.toInteger(options?.maxGroupSize);
			this.#hasDetailedSummary = options?.hasDetailedSummary === true;
			this.#handlers = {
				[SIDE_PANEL_MESSAGE_EVENT]: this.#handleSliderMessage,
				[SIDE_PANEL_OPEN_EVENT]: this.#handleSliderOpen,
				[SIDE_PANEL_CLOSE_EVENT$1]: this.#handleSliderClose
			};
		}

		/**
		 * @param decision The task request the pass starts with, or nothing when the decision is made
		 *   inside the pass, task by task.
		 */
		async run(decision) {
			this.#subscribe();
			try {
				return await new performer.TasksPerformer({
					tasks: this.#tasks,
					decision,
					openTask: this.#openTask,
					openGroupList: this.#openGroupList,
					hasDetailedSummary: this.#hasDetailedSummary
				}).start();
			} finally {
				this.#unsubscribe();
			}
		}

		/**
		 * Shows the group as the list of processes: the same list the person came from, limited to the group,
		 * with the group actions already on and every row marked. The surface is a slider of its own, so the
		 * pass hands the group over and waits - for the marked rows the list answers with, and for the slider
		 * to close.
		 *
		 * What comes back are the processes the person applied the action to; the decision is then repeated
		 * for all of them at once, and no form of a task is opened along the way. A list closed without
		 * applying anything answers with nothing, and the group stays as it was.
		 */
		#openGroupList = async group => {
			const workflowIds = [...new Set(group.map(task => task.workflowId).filter(workflowId => main_core.Type.isStringFilled(workflowId)))];
			if (workflowIds.length === 0) {
				return {
					selected: [],
					rest: [...group]
				};
			}
			const chosenWorkflowIds = await requestGroupSelection({
				workflowIds,
				groupAction: this.#groupAction,
				maxGroupSize: this.#maxGroupSize,
				openTimeout: this.#formOpenTimeout
			});

			// a list closed without applying anything chooses nothing out of the group, and the group then
			// goes on task by task - the rest of it is counted by the rule that split it
			const chosen = new Set(chosenWorkflowIds ?? []);
			return {
				selected: group.filter(task => chosen.has(task.workflowId)),
				rest: []
			};
		};
		#subscribe() {
			Object.entries(this.#handlers).forEach(([eventName, handler]) => main_core.addCustomEvent(eventName, handler));
		}
		#unsubscribe() {
			Object.entries(this.#handlers).forEach(([eventName, handler]) => main_core.removeCustomEvent(eventName, handler));
		}

		/**
		 * Takes the person through one task. The form is opened only when there is none open: the form of the
		 * task just performed is still on the screen while it closes, and the next task is opened once that
		 * form is gone (`#handleSliderClose`). A form that shows the next task itself - which it does while
		 * that task belongs to its own process (EVENT-01) - stays, and the step then waits for a decision on
		 * the form that is already there.
		 */
		#openTask = task => {
			this.#currentTaskId = task.id;
			this.#currentTask = task;
			this.#isDecisionSent = false;
			return new Promise(resolve => {
				this.#resolveStep = resolve;
				this.#openSlider();
			});
		};

		/**
		 * Shows the form of the task the pass stands on - unless one is already there to show it, or nobody
		 * is waiting for that task any more: a form is only ever opened for a step of the pass.
		 */
		#openSlider() {
			const task = this.#currentTask;
			if (task === null || this.#resolveStep === null || this.#slider !== null || this.#isSliderRequested) {
				return;
			}
			this.#isSliderRequested = true;
			this.#sliderOpenTimeoutId = setTimeout(this.#handleSliderOpenFailure, this.#formOpenTimeout);
			bizproc_router.Router.openWorkflowTask(task.id, task.userId);
		}

		/** Nothing is waited for any more: the form arrived, or the step it was asked for is over. */
		#stopWaitingForSlider() {
			this.#isSliderRequested = false;
			if (this.#sliderOpenTimeoutId !== null) {
				clearTimeout(this.#sliderOpenTimeoutId);
				this.#sliderOpenTimeoutId = null;
			}
		}

		/**
		 * The form never appeared. The person has nothing to decide in and no reason to expect the next form
		 * to appear either, so the pass ends here instead of waiting on: what it performed stays performed,
		 * the tasks behind keep waiting for their decision, and the panel of the list can start a pass anew
		 * without the page being reloaded. Silence would leave the group action dead until it is.
		 */
		#handleSliderOpenFailure = () => {
			this.#stopWaitingForSlider();
			if (this.#resolveStep === null) {
				return;
			}
			notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_FORM_FAILED');
			this.#settleStep({
				status: performer.TaskPassStatus.Exit,
				decision: null,
				outcome: null
			});
		};

		/**
		 * What the form of a task says about a decision: that it went to the server, that the server refused
		 * it, or - EVENT-02 - that the server accepted it. Only the last one ends a step as performed, and
		 * only because the form publishes it after the server has accepted it for this very task: the record
		 * of the outcome repeats an answer of the server and is not a guess of the interface.
		 */
		#handleSliderMessage = event => {
			if (!this.#isOwnSliderMessage(event)) {
				return;
			}
			const eventId = readEventId(event);
			const data = readEventData(event);
			if (eventId === TASK_DECISION_SENT_EVENT || eventId === TASK_DECISION_FAILED_EVENT) {
				this.#trackDecisionInFlight(eventId, data);
				return;
			}
			if (eventId !== TASK_DECISION_EVENT) {
				return;
			}
			if (main_core.Text.toInteger(data?.taskId) !== this.#currentTaskId) {
				return;
			}
			this.#isDecisionSent = false;
			this.#settleStep({
				status: performer.TaskPassStatus.Done,
				// a decision that carried files is not repeated for a group: the files stay in the form
				decision: data?.hasFileFields === true || !main_core.Type.isPlainObject(data?.taskRequest) ? null : data.taskRequest,
				outcome: {
					taskId: this.#currentTaskId,
					status: performer.TaskOutcomeStatus.Done,
					errors: []
				}
			});
		};

		/**
		 * Whether the message came from the form the pass opened. Every panel of the portal shares the bus,
		 * so a message of another one says nothing about the task the pass stands on.
		 */
		#isOwnSliderMessage(event) {
			const sender = main_core.Type.isFunction(event?.getSender) ? event.getSender() : null;
			return sender !== null && sender === this.#openedSlider;
		}

		/**
		 * The form the pass asked for: the panels opened from inside it belong to the person, not to us. The
		 * address tells them apart - the pass opens the form by the address of its own task
		 * (`Router.openWorkflowTask`), so a panel showing anything else is not the form the step waits for.
		 * Taken for that form, it would end a wait for a form that never came, and the form itself would
		 * then be ignored as an open of somebody else.
		 */
		#handleSliderOpen = event => {
			const slider = main_core.Type.isFunction(event?.getSlider) ? event.getSlider() : null;
			if (!this.#isSliderRequested || readSliderTaskId(slider) !== this.#currentTaskId) {
				return;
			}
			this.#stopWaitingForSlider();
			this.#slider = slider;
			this.#openedSlider = slider;
		};

		/**
		 * A decision on its way to the server, and the refusal that ends it. Both messages name the process
		 * only, so they are taken as being about the task the pass stands on when the process matches: the
		 * form decides one task at a time and the pass owns that form.
		 *
		 * A refusal leaves the task undecided. A form still on the screen can be tried again, and the step
		 * waits for that; a refusal reaching a form that is already gone ends the step - a pass with neither
		 * a form nor an ending would never finish.
		 */
		#trackDecisionInFlight(eventId, data) {
			const workflowId = this.#currentTask?.workflowId;
			if (!main_core.Type.isStringFilled(workflowId) || data?.workflowId !== workflowId) {
				return;
			}
			this.#isDecisionSent = eventId === TASK_DECISION_SENT_EVENT;
			if (eventId === TASK_DECISION_FAILED_EVENT && this.#slider === null) {
				this.#settleStep({
					status: performer.TaskPassStatus.Skipped,
					decision: null,
					outcome: null
				});
			}
		}

		/**
		 * The form went away. What the step ended with is not the close itself:
		 *   - a decision already on its way settles the step when the server answers it (EVENT-02, or the
		 *     refusal of it), so a close overtaking that answer decides nothing;
		 *   - a form that closed while it was showing ANOTHER task never offered the one the pass stands on,
		 *     so the pass opens that task again instead of losing it;
		 *   - the form of the task the pass stands on, closed with no decision on its way, is the person
		 *     leaving that task undecided - the pass goes on, as before.
		 */
		#handleSliderClose = event => {
			const slider = main_core.Type.isFunction(event?.getSlider) ? event.getSlider() : null;
			if (this.#slider === null || slider !== this.#slider) {
				return;
			}
			const shownTaskId = readSliderTaskId(slider);
			this.#slider = null;
			if (this.#isDecisionSent) {
				return;
			}
			if (shownTaskId > 0 && shownTaskId !== this.#currentTaskId) {
				this.#openSlider();
				return;
			}
			this.#settleStep({
				status: performer.TaskPassStatus.Skipped,
				decision: null,
				outcome: null
			});
		};

		/** Reports how the step ended. A step nobody waits for ends nothing. */
		#settleStep(pass) {
			const resolve = this.#resolveStep;
			if (resolve === null) {
				return;
			}

			// the form was asked for by this very step, and the step is over
			this.#stopWaitingForSlider();
			this.#resolveStep = null;
			resolve(pass);
		}
	}

	/** A limit naming no time at all is no limit: the default stands. */
	function toFormOpenTimeout(value) {
		const timeout = main_core.Text.toInteger(value);
		return timeout > 0 ? timeout : DEFAULT_FORM_OPEN_TIMEOUT;
	}

	/**
	 * The task the form of a task was showing, out of the address of its panel: the form walks the queue
	 * itself and names the task it moved to in that very address (`Router.openWorkflowTask` opens it,
	 * `Slider.setUrl` follows every redraw). An address naming no task reads as 0 - an unreadable address
	 * must not turn the close of a form into an unexpected reopening.
	 */
	function readSliderTaskId(slider) {
		const url = main_core.Type.isFunction(slider?.getUrl) ? slider.getUrl() : '';
		return main_core.Type.isStringFilled(url) ? main_core.Text.toInteger(url.match(TASK_URL_PATTERN)?.[1]) : 0;
	}
	function readEventId(event) {
		return main_core.Type.isFunction(event?.getEventId) ? event.getEventId() : null;
	}
	function readEventData(event) {
		const data = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
		return main_core.Type.isPlainObject(data) ? data : null;
	}

	/**
	 * The four actions of the offer (API-01...API-04). The name of an action is written in the case of the
	 * class name: the compatibility map of the module (`bizproc/autoload.php`) is frozen, and a lowercase
	 * spelling does not resolve.
	 */
	const ACTION_GET = 'bizproc.TaskSuggestion.get';
	const ACTION_REFUSE = 'bizproc.TaskSuggestion.refuse';
	const ACTION_RESET = 'bizproc.TaskSuggestion.reset';
	const ACTION_ENABLE = 'bizproc.TaskSuggestion.enable';

	/** DTO-01 - the body of an offer as the server answers it. */

	/** What an action writing the preference answers with. */

	/**
	 * The client of the server surface of the offer. It decides nothing: it sends the request, reads the
	 * answer and hands it over. Whether to ask at all, and what to do with the answer, belongs to the
	 * owner of the offer.
	 *
	 * A refusal of the server is never shown to the person - the offer is proactive and nobody asked for
	 * it - and is answered with nothing at all: the feature turned off, a key of the wrong form and a
	 * refusal by the rate of calls (`BIZPROC_TASK_SUGGESTION_RATE_LIMITED`) all read as "no offer". No
	 * request is ever repeated: a second call would spend the same window for the same silence.
	 */
	class SuggestionService {
		#runAction;

		/**
		 * @param runAction Replaces the transport in tests. Left out, the request goes through the
		 *   standard client layer, which adds the session token.
		 */
		constructor(runAction = null) {
			this.#runAction = main_core.Type.isFunction(runAction) ? runAction : defaultRunAction;
		}

		/**
		 * The offer for the task just performed (API-01).
		 *
		 * @param typeKey The similarity key of the performed task, as the row of the list describes it.
		 * @param workflowId The process the performed task belonged to.
		 * @param taskId The performed task itself, so that it is never offered back as company to itself.
		 *   The parameter is required: a single status does not sift the task out in time when the offer
		 *   is asked for before the performing has reached the queue of tasks.
		 */
		async get(typeKey, workflowId, taskId) {
			const data = await this.#request(ACTION_GET, {
				typeKey,
				workflowId,
				taskId
			});
			return toSuggestion(data?.suggestion);
		}

		/** Counts the refusal of the person against this type of task (API-02). */
		async refuse(typeKey) {
			return toPreferenceState(await this.#request(ACTION_REFUSE, {
				typeKey
			}));
		}

		/**
		 * Forgets the refusals of the types after their tasks have been performed in a batch (API-03).
		 *
		 * @param typeKeys The types the finished run covered, each of them once. The whole set travels in
		 *   one call: a run of a mixed selection ends in as many types as it held templates, and a call per
		 *   type would spend the window of the action on that single run - with the resets beyond it
		 *   refused in silence, since nothing of this surface is ever shown to the person.
		 */
		async reset(typeKeys) {
			return toPreferenceState(await this.#request(ACTION_RESET, {
				typeKeys
			}));
		}

		/**
		 * Brings the offers back by the will of the person (API-04).
		 *
		 * @param typeKey The type to bring the offers of back. To ask for every refused type at once the
		 *   parameter is not sent at all: an empty string is a key of the wrong form, not "every type".
		 */
		async enable(typeKey = null) {
			return toPreferenceState(await this.#request(ACTION_ENABLE, main_core.Type.isStringFilled(typeKey) ? {
				typeKey
			} : {}));
		}
		async #request(action, data) {
			try {
				return (await this.#runAction(action, {
					data
				}))?.data ?? null;
			} catch {
				return null;
			}
		}
	}
	function defaultRunAction(action, config) {
		return main_core.ajax.runAction(action, config);
	}
	function toSuggestion(suggestion) {
		if (!main_core.Type.isPlainObject(suggestion) || !main_core.Type.isStringFilled(suggestion.typeKey)) {
			return null;
		}
		const taskIds = toTaskIds(suggestion.taskIds);
		return {
			typeKey: suggestion.typeKey,
			totalCount: main_core.Text.toInteger(suggestion.totalCount),
			taskIds,
			workflowIdByTaskId: toWorkflowIdByTaskId(suggestion.workflowIdByTaskId, taskIds),
			isTruncated: suggestion.isTruncated === true,
			isCountApproximate: suggestion.isCountApproximate === true
		};
	}
	function toTaskIds(taskIds) {
		if (!main_core.Type.isArrayFilled(taskIds)) {
			return [];
		}
		return taskIds.map(taskId => main_core.Text.toInteger(taskId)).filter(taskId => taskId > 0);
	}

	/**
	 * The process of every task of the set, as the server names them. A server that does not name them at
	 * all - a portal on the previous version of the module - is read as an empty map, and the set is then
	 * held by its tasks alone, exactly as it was before the processes were ever sent.
	 *
	 * Only the tasks of the set are taken: a key beyond `taskIds` describes a task nobody offered, and
	 * performing one of those is the very thing the set is there to prevent.
	 */
	function toWorkflowIdByTaskId(workflowIdByTaskId, taskIds) {
		const offered = new Set(taskIds);
		const processes = new Map();
		if (!main_core.Type.isPlainObject(workflowIdByTaskId)) {
			return processes;
		}
		Object.entries(workflowIdByTaskId).forEach(([taskId, workflowId]) => {
			const id = main_core.Text.toInteger(taskId);
			if (offered.has(id) && main_core.Type.isStringFilled(workflowId)) {
				processes.set(id, workflowId);
			}
		});
		return processes;
	}
	function toPreferenceState(data) {
		if (!main_core.Type.isPlainObject(data)) {
			return null;
		}
		return {
			isDisabled: data.isDisabled === true,
			hasDisabledSuggestionTypes: data.hasDisabledSuggestionTypes === true
		};
	}

	/** The panel reports the closing of a slider once the slider has left the stack of open ones. */
	const SIDE_PANEL_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';
	const MESSAGE_TRUNCATED = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_TRUNCATED';
	const MESSAGE_TRUNCATED_APPROXIMATE = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_TRUNCATED_APPROXIMATE';
	const MESSAGE_DISABLED = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_DISABLED';
	const MESSAGE_DISABLED_ENABLE = 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_DISABLED_ENABLE';
	const TEST_ID_DISABLED_ENABLE = 'bizproc-user-processes-suggestion-disabled-enable';

	/**
	 * Types one call of the reset names at most. The server holds a ceiling of its own and refuses a set
	 * above it whole, so the client never hands it more than it will take - and the two numbers need not
	 * be the same one: this may be anything up to that ceiling, and a set longer than it simply travels
	 * in several calls.
	 *
	 * Which is what this is for. What a finished run leaves behind is one type per template among the
	 * tasks it performed, and that is bounded by the page of the list it was marked on - a number that
	 * belongs to the grid and may grow. Cutting the set here keeps that growth out of the contract: a
	 * longer run costs another call and never a refusal of the whole reset.
	 */
	const RESET_BATCH_SIZE = 100;

	/**
	 * Says a word of the pass to the person, with the one press that word may come with. The channel
	 * itself belongs to the list (`notify-pass`); the owner of the offer only says what to tell.
	 */

	/**
	 * A decision as its source describes it (EVENT-02): the request a group call may repeat, and whether
	 * the form it was made in carried a file.
	 */

	/**
	 * The owner of the offer in the list of processes. A task performed one at a time - in a row of the
	 * list or in a slider opened from it - is answered with the offer to finish the tasks of the queue
	 * that expect the very same decision, and the set the person agreed about is performed by the
	 * mechanics of a pass the list already owns.
	 *
	 * The offer is proactive: nobody asked for it, so nothing about it is ever shown as an error. A
	 * server that answered with silence, a feature that is off, a set that came back empty - all of them
	 * end the same way, with no offer and no word to the person.
	 */
	class SuggestionSession {
		#isSuggestionFeatureEnabled;
		#isGroupSurface;
		#workflowTasks;
		#passSession;
		#isPassStarting;
		#startPass;
		#onDisabledTypesChanged;
		#notify;
		#translate;
		#suggestionService;
		#loadMechanics;
		#requestSelection;

		// What the list of processes is opened with when the person asks to look at the set: the action it
		// opens with already chosen, and the largest group it is opened for. Both belong to the list and are
		// handed over by it.
		#groupAction;
		#maxGroupSize;
		#formOpenTimeout;

		// The decision the offer waits with while the panels are open. Only the last one is offered
		// about: the form of a task walks the queue of its own process, and every task it performs on the
		// way leaves a decision behind - the person closes the panel after the last of them.
		#deferredDecision = null;

		// Whether an offer is on its way already - the server asked about one, or the person asked about
		// the set it answered with. One offer at a time: decisions made one after another would otherwise
		// each read the queue of the person anew and put a dialog of their own on the screen behind the
		// one standing there.
		#isOfferPending = false;

		/**
		 * @param options.isSuggestionFeatureEnabled DTO-02 - whether the portal serves the offer at all.
		 * @param options.isGroupSurface Whether the list was opened for a group - the surface such a list
		 *   draws is one step of a group action and raises no offer of its own.
		 * @param options.workflowTasks The tasks of the drawn rows, by their process.
		 * @param options.passSession Answers with the pass going on, or with nothing when there is none.
		 * @param options.isPassStarting Whether a pass was asked for and its mechanics are still on their
		 *   way. A pass already walking keeps the form of its task on the screen; one that is only starting
		 *   shows nothing at all, so the list says it apart - and nothing is offered over either of them.
		 * @param options.startPass Starts a pass over the set of the offer.
		 * @param options.onDisabledTypesChanged Tells the list whether the person has types with the
		 *   offers silenced. The parameters of the component say it for the page as it is drawn, and every
		 *   refusal, reset and return moves it - so the answer of each of them is passed on here.
		 * @param options.notify The way of the list to say a word to the person, with its live region.
		 * @param options.translate Turns a phrase of the list into the text of it. The phrases belong to the
		 *   list, while the dialog of the offer belongs to another extension and is handed ready text - so
		 *   this is where the two meet, and where a case reads what was said instead of how it reads.
		 * @param options.suggestionService Replaces the client of the server surface in tests.
		 * @param options.loadMechanics Loads the mechanics of a pass; the list hands over the loader it
		 *   shares with its own passes, so the extension is asked for once.
		 * @param options.groupAction The action the list of the set opens with already chosen.
		 * @param options.maxGroupSize The largest group the list of processes is opened for.
		 * @param options.formOpenTimeout How long to wait for the list of the set to appear.
		 * @param options.requestSelection Replaces the request of a selection in tests.
		 */
		constructor(options) {
			this.#isSuggestionFeatureEnabled = options?.isSuggestionFeatureEnabled === true;
			this.#isGroupSurface = options?.isGroupSurface === true;
			this.#workflowTasks = options.workflowTasks;
			this.#passSession = options.passSession;
			this.#isPassStarting = main_core.Type.isFunction(options?.isPassStarting) ? options.isPassStarting : () => false;
			this.#startPass = options.startPass;
			this.#onDisabledTypesChanged = main_core.Type.isFunction(options?.onDisabledTypesChanged) ? options.onDisabledTypesChanged : () => {};
			this.#notify = main_core.Type.isFunction(options?.notify) ? options.notify : () => {};
			this.#translate = main_core.Type.isFunction(options?.translate) ? options.translate : main_core.Loc.getMessage;
			this.#suggestionService = options?.suggestionService ?? new SuggestionService();
			this.#loadMechanics = main_core.Type.isFunction(options?.loadMechanics) ? options.loadMechanics : loadPassMechanics;
			this.#requestSelection = main_core.Type.isFunction(options?.requestSelection) ? options.requestSelection : requestGroupSelection;
			this.#groupAction = main_core.Type.isStringFilled(options?.groupAction) ? options.groupAction : '';
			this.#maxGroupSize = main_core.Text.toInteger(options?.maxGroupSize);
			this.#formOpenTimeout = main_core.Text.toInteger(options?.formOpenTimeout);
		}

		/**
		 * A decision made in a row of the list. The row knows both the process it stands for and how the
		 * call of the decision ended.
		 *
		 * @returns Settled once the offer of this decision is over - raised and answered, or never raised.
		 */
		onDecisionFromRow(workflowId, decision, isSuccess) {
			return this.#onTaskPerformed(workflowId, decision, isSuccess).catch(reportFailure);
		}

		/**
		 * A decision published by the form of a task (EVENT-02). The message names the task alone, so the
		 * process is found by that task among the drawn rows; the form publishes a decision only past a
		 * successful call, and the publishing itself is the success.
		 */
		onDecisionFromSlider(taskId, decision) {
			return this.#onTaskPerformed(this.#workflowIdOfTask(taskId), decision, true).catch(reportFailure);
		}

		/**
		 * A mass performing that went through: the refusals of the types it covered are forgotten, and with
		 * them the silencing those refusals had brought (AC-018, AC-031). Both ways into a mass performing
		 * end here - the offer and the panel of the list alike (AC-033) - because the queue has one owner.
		 *
		 * A pass that performed nothing says nothing: the history of refusals is about offers the person
		 * turned down, and an empty pass turned down none.
		 *
		 * @param typeKeys The similarity keys of the tasks performed, each of them once. They travel
		 *   together: a set performed in one go carries one key by the very condition it was put together
		 *   by, while a pass walked task by task may well end in as many keys as it held templates - and a
		 *   call per key would spend the window of the action on one run, losing the resets past it.
		 */
		onMassPerformed(typeKeys) {
			// a portal the feature is not rolled out on keeps no history to forget, and the whole surface of
			// it is refused by the server: asking would be a request sent to be turned down (AC-024)
			if (!this.#isSuggestionFeatureEnabled || !main_core.Type.isArrayFilled(typeKeys)) {
				return;
			}
			this.#forgetRefusals(typeKeys).catch(reportFailure);
		}

		/**
		 * Hands the types to the server, as many at a time as one call takes ({@see RESET_BATCH_SIZE}).
		 *
		 * One call after another and not all at once: the window of the action is spent per call, and a
		 * burst of them is the very thing sending the set together is for. A run of a size anybody reaches
		 * by hand is one call all the same.
		 */
		async #forgetRefusals(typeKeys) {
			for (const batch of toBatches(typeKeys, RESET_BATCH_SIZE)) {
				// eslint-disable-next-line no-await-in-loop
				const state = await this.#suggestionService.reset(batch);
				this.#applyPreferenceState(state);
			}
		}

		/**
		 * Brings the offers back by the will of the person (AC-017).
		 *
		 * @param typeKey The type to bring the offers of back, or nothing at all for every silenced type.
		 * @returns Whether the server took it. This one the person did ask for, so unlike the offer itself
		 *   it is answered either way - by whoever called it.
		 */
		async enableSuggestions(typeKey = null) {
			const state = await this.#suggestionService.enable(typeKey);
			this.#applyPreferenceState(state);
			return state !== null;
		}

		/** ALG-01 - what has to hold for the offer to be raised at all. */
		async #onTaskPerformed(workflowId, decision, isSuccess) {
			if (!this.#isSuggestionFeatureEnabled) {
				return;
			}

			// a list opened for a group is one step of a group action and is narrowed to that action alone:
			// an offer raised there would stand inside the very slider the pass behind it waits to be closed,
			// and the set of that offer would be shown as a list on top of that list. The way back to the
			// offers is left off that surface for the same reason
			if (this.#isGroupSurface) {
				return;
			}
			if (!isSuccess) {
				return;
			}
			if (this.#isPassGoingOn()) {
				return;
			}

			// a decision that stayed in the form it was made in - one carrying files, or one nobody could
			// read out of the form - is repeated for nothing, so it never reaches the server at all
			if (!main_core.Type.isPlainObject(decision?.taskRequest) || decision.hasFileFields === true) {
				return;
			}
			const task = this.#workflowTasks.get(workflowId) ?? null;
			if (task === null || !main_core.Type.isStringFilled(task.hash)) {
				return;
			}
			if (!(await this.#waitForPanels(decision))) {
				return;
			}

			// asked after the panels and not before them: a decision made while they are open supersedes the
			// one waiting behind them, and that choice belongs to `#waitForPanels`. What is left to guard
			// here is a second decision made while the offer of the first one is already on its way
			if (this.#isOfferPending) {
				return;
			}
			this.#isOfferPending = true;
			try {
				const suggestion = await this.#suggestionService.get(task.hash, workflowId, task.id);
				if (suggestion === null || suggestion.taskIds.length === 0) {
					return;
				}
				await this.#ask(suggestion, task, decision.taskRequest);
			} finally {
				this.#isOfferPending = false;
			}
		}

		/**
		 * The process the task belongs to, found among the drawn rows. A task the rows do not describe -
		 * the form of a task walks the queue of its own process and may have reached one such - raises no
		 * offer: the row is what the similarity key of a task comes from, and a process is never guessed.
		 */
		#workflowIdOfTask(taskId) {
			const wantedTaskId = main_core.Text.toInteger(taskId);
			for (const [workflowId, task] of this.#workflowTasks) {
				if (main_core.Text.toInteger(task?.id) === wantedTaskId) {
					return workflowId;
				}
			}
			return null;
		}

		/**
		 * Holds the offer back until the side panels are closed: a dialog of the parent window would stay
		 * behind an open panel, and the person would never see it.
		 *
		 * @returns Whether this very decision is still the one to offer about once the panels are gone.
		 */
		async #waitForPanels(decision) {
			if (!sliderIsOpen()) {
				return true;
			}
			this.#deferredDecision = decision;
			await waitForSlidersClosed();
			if (this.#deferredDecision !== decision) {
				return false;
			}
			this.#deferredDecision = null;

			// a pass may have been started while the panels were closing, and nothing is ever shown over
			// a pass going on (AC-020)
			return !this.#isPassGoingOn();
		}

		/**
		 * Whether a pass is going on right now, in either of the two states it can be in: one already
		 * walking, and one that was asked for while the mechanics of it are still on their way. The second
		 * is invisible - a pass walking keeps the form of its task on the screen, a pass starting shows
		 * nothing yet - and the window it lasts is a whole load of an extension wide, so an offer raised
		 * into it would come up over a pass about to start (AC-020).
		 */
		#isPassGoingOn() {
			return this.#passSession() !== null || this.#isPassStarting() === true;
		}

		/**
		 * Asks the person about the set and does what they answered. Nothing of the set is performed
		 * before the answer (AC-008), and the mechanics of the pass are brought in only to ask: a list a
		 * person just reads never loads them.
		 */
		async #ask(suggestion, task, taskRequest) {
			const performer = await this.#loadMechanics();
			const tasks = this.#toSuggestedTasks(suggestion, task);

			// Looking at the set is an answer only where the server named the processes of it: the surface
			// that shows the set is the list of processes, and a set of tasks with no process of their own
			// has nothing to show there. Walking the set task by task is no answer either way - the tasks
			// outside the drawn rows cannot be opened one after another.
			const choice = await performer.askSimilar(tasks, {
				canShowList: tasks.some(suggested => main_core.Type.isStringFilled(suggested.workflowId)),
				canOneByOne: false,
				canRefuse: true,
				note: this.#truncationNote(suggestion, tasks.length)
			});
			if (choice === performer.SimilarChoice.Refuse) {
				await this.#refuse(suggestion.typeKey);
				return;
			}
			if (choice === performer.SimilarChoice.ApplyToAll) {
				this.#startPass(tasks, taskRequest, {
					hasDetailedSummary: true
				});
				return;
			}
			if (choice === performer.SimilarChoice.ShowList) {
				await this.#narrowBySelection(tasks, taskRequest);
			}

			// every other answer is the person walking away from the question, and walking away decides
			// nothing: neither the set nor the offers of the kind are touched by it (AC-029)
		}

		/**
		 * Shows the set as the list of processes and performs what the person left marked there (AC-009,
		 * AC-027). The row of that list is a process and not a task, so the set is narrowed by processes -
		 * and one row stands for one task of the set: the similarity key of a task carries the name of its
		 * activity, which is unique inside a template, so two tasks of one process never share a key and
		 * never land in one set.
		 *
		 * The tasks of the set travel beside its processes so that a row names the task it stands for: a row
		 * left to itself shows whichever task of its process the list leads with, and a process holding a
		 * second one would then show one task while the decision reaches another.
		 *
		 * The selection is met with the set and never read as a source of tasks of its own: what is
		 * performed is the set the dialog named, and a task of a marked process the set does not hold stays
		 * where it is.
		 *
		 * A list closed without applying anything, one that never appeared, and one that answered with
		 * nothing of the set are all the person walking away: nothing is performed, no refusal is counted
		 * (AC-029) and the question is not asked again - they have already answered it.
		 */
		async #narrowBySelection(tasks, taskRequest) {
			const taskIdByWorkflowId = new Map();
			tasks.forEach(task => {
				if (main_core.Type.isStringFilled(task.workflowId) && !taskIdByWorkflowId.has(task.workflowId)) {
					taskIdByWorkflowId.set(task.workflowId, task.id);
				}
			});
			const chosenWorkflowIds = await this.#requestSelection({
				workflowIds: [...taskIdByWorkflowId.keys()],
				taskIds: [...taskIdByWorkflowId.values()],
				groupAction: this.#groupAction,
				maxGroupSize: this.#maxGroupSize,
				openTimeout: this.#formOpenTimeout
			});
			if (!main_core.Type.isArrayFilled(chosenWorkflowIds)) {
				return;
			}
			const chosen = new Set(chosenWorkflowIds);
			const selected = tasks.filter(task => chosen.has(task.workflowId));
			if (selected.length === 0) {
				return;
			}
			this.#startPass(selected, taskRequest, {
				hasDetailedSummary: true
			});
		}

		/**
		 * Counts the refusal of the person against this type of task (AC-013). Only the answer of the
		 * person leads here: closing the dialog is a way out of the offer and not a refusal (AC-029), and
		 * performing similar tasks by hand is no refusal either (AC-021).
		 *
		 * A refusal the server did not take is not shown to the person and is not pretended to have been
		 * taken either: the dialog closes, the history stays as it was, and the next task of the kind
		 * brings the offer back. Nothing is ever asked twice - refusing once more costs the person less
		 * than a queue of writes kept for the sake of a proactive hint.
		 */
		async #refuse(typeKey) {
			const state = await this.#suggestionService.refuse(typeKey);
			this.#applyPreferenceState(state);
			if (state?.isDisabled === true) {
				this.#notifyDisabled(typeKey);
			}
		}

		/**
		 * Says that this refusal has silenced the offers of the type, and offers the one thing to do about
		 * it (AC-016). The balloon of the pass is the channel, live region and all - there is no second way
		 * of telling the person anything here.
		 */
		#notifyDisabled(typeKey) {
			this.#notify(MESSAGE_DISABLED, {}, {
				messageCode: MESSAGE_DISABLED_ENABLE,
				testId: TEST_ID_DISABLED_ENABLE,
				onClick: () => {
					this.enableSuggestions(typeKey).catch(reportFailure);
				}
			});
		}

		/**
		 * The answer of an action that wrote the preference carries the count of silenced types as it
		 * stands after the write, so the way back to the offers follows it at once: the parameters of the
		 * component describe the page as it was drawn and go stale with the first refusal.
		 */
		#applyPreferenceState(state) {
			if (state === null) {
				return;
			}
			this.#onDisabledTypesChanged(state.hasDisabledSuggestionTypes);
		}

		/**
		 * The set of the offer as the mechanics of a pass read a task (DTO-02). The tasks of the set share
		 * the similarity key of the performed task, and so its name as well; the process of each of them is
		 * named by the offer itself (DTO-01), which covers the whole set and not only the part of it the
		 * list happens to have drawn. A server that names no process leaves the task without one, and the
		 * set is then held by its tasks alone.
		 */
		#toSuggestedTasks(suggestion, task) {
			return suggestion.taskIds.map(taskId => ({
				id: taskId,
				name: task.name,
				hash: suggestion.typeKey,
				// the person agreed to repeat the decision without opening a form, which is what the group
				// call does; every task of the set is checked by the server on its own anyway
				isInline: true,
				workflowId: suggestion.workflowIdByTaskId.get(taskId) ?? null,
				userId: task.userId
			}));
		}

		/**
		 * What the person is told about the queue behind the set (AC-022): it holds more compatible tasks
		 * than the offer covers, and the count is a lower bound when the server read of the queue hit its
		 * safety stop. Silent truncation would leave the person sure the whole queue is done with.
		 *
		 * The line goes into the dialog and not into a balloon: the balloon of the notification centre is
		 * gone in seconds, while the answer about the set is given for as long as the person needs - and a
		 * number they can no longer see is a number they cannot weigh the answer against.
		 *
		 * @returns The line, or nothing at all when the offer covers the whole queue.
		 */
		#truncationNote(suggestion, count) {
			if (!suggestion.isTruncated && !suggestion.isCountApproximate) {
				return null;
			}
			return this.#translate(suggestion.isCountApproximate ? MESSAGE_TRUNCATED_APPROXIMATE : MESSAGE_TRUNCATED, {
				'#TOTAL#': suggestion.totalCount,
				'#COUNT#': count
			});
		}
	}

	/**
	 * The mechanics of a pass as they are loaded when nobody handed a loader over: a list a person just
	 * reads never asks for the extension, so it is brought in only once the offer is answered.
	 */
	function loadPassMechanics() {
		return main_core.Runtime.loadExtension('bizproc.task.performer');
	}

	/** Cuts the set into the parts one call takes, keeping the order the keys came in. */
	function toBatches(values, size) {
		const batches = [];
		for (let from = 0; from < values.length; from += size) {
			batches.push(values.slice(from, from + size));
		}
		return batches;
	}

	/** The offer is proactive: nothing about it ever reaches the person, a failure of it least of all. */
	function reportFailure(error) {
		console.error(error);
	}
	function sliderIsOpen() {
		return Boolean(BX.SidePanel?.Instance?.getTopSlider());
	}

	/** Waits for the last of the open panels to go away. */
	function waitForSlidersClosed() {
		return new Promise(resolve => {
			const handleClose = () => {
				if (sliderIsOpen()) {
					return;
				}
				main_core.removeCustomEvent(SIDE_PANEL_CLOSE_EVENT, handleClose);
				resolve();
			};
			main_core.addCustomEvent(SIDE_PANEL_CLOSE_EVENT, handleClose);
		});
	}

	/** The editor of the rules of automatic approval; an extension of its own, and no part of this list. */
	const APPROVAL_RULES_EXTENSION = 'bizproc.approval-rules';

	/** The list itself names the document types the rules may be written for: the editor signs none. */
	const DOCUMENT_TYPES_ACTION = 'getApprovalDocumentTypes';
	const COMPONENT_NAME = 'bitrix:bizproc.user.processes';
	/** What the server answered, kept only where it is a named type the editor could show. */
	function readDocumentTypes(answer) {
		if (!main_core.Type.isArray(answer)) {
			return [];
		}
		return answer.filter(type => main_core.Type.isStringFilled(type?.id) && main_core.Type.isStringFilled(type?.name)).map(type => ({
			id: type.id,
			name: type.name
		}));
	}

	/**
	 * The way from the list of processes into the editor of the rules of automatic approval. The editor
	 * lives in an extension of its own and the list carries none of it: the extension is asked for when the
	 * editor is opened for the first time, so a page of a person who never opens it loads nothing extra, and
	 * a page without the feature asks for nothing at all.
	 *
	 * The set of rules is not read here: the editor opens a slider of its own and reads the set of the
	 * person itself, so the list has nothing of it to keep in step. The document types are the one thing
	 * the list hands over: they are signed by the server, and the editor has no way of signing one.
	 */
	class ApprovalRulesEntry {
		#isEnabled;

		// The extension, asked for once. A load that failed is forgotten, so the next open asks again
		// instead of handing out the refusal of a network that has long recovered.
		#loading = null;

		// The document types, read once and the same way: a reading that failed is forgotten too.
		#documentTypes = null;
		constructor(options) {
			this.#isEnabled = options?.isEnabled === true;
		}
		get isEnabled() {
			return this.#isEnabled;
		}
		open() {
			if (!this.#isEnabled) {
				return Promise.resolve();
			}
			const loading = this.#loading ?? main_core.Runtime.loadExtension(APPROVAL_RULES_EXTENSION);
			this.#loading = loading;
			const reading = this.#documentTypes ?? this.#readDocumentTypes();
			this.#documentTypes = reading;
			return Promise.all([loading, reading]).then(([{
				ApprovalRules
			}, documentTypes]) => {
				ApprovalRules.open(documentTypes);
			}).catch(error => {
				if (this.#loading === loading) {
					this.#loading = null;
				}
				console.error('Bizproc: the editor of the rules of automatic approval failed to open', error);
			});
		}

		/**
		 * The document types of the list. A reading that failed leaves the editor without them rather than
		 * closed: the set is written all the same, only the fields of a type are not offered - and the next
		 * open asks anew.
		 */
		#readDocumentTypes() {
			const reading = main_core.ajax.runComponentAction(COMPONENT_NAME, DOCUMENT_TYPES_ACTION, {
				mode: 'class'
			}).then(response => readDocumentTypes(response?.data?.documentTypes)).catch(() => {
				if (this.#documentTypes === reading) {
					this.#documentTypes = null;
				}
				return [];
			});
			return reading;
		}
	}

	/**
	 * The planner of rereading the list: the one place that asks the grid for its current page anew.
	 *
	 * A reason (the wake of the desktop, pull restored, the tab back after a long absence) is held while
	 * anything blocks it - the work the person has begun - and is answered with exactly one reload once
	 * the last blocker is gone, however many reasons came meanwhile. A reason that comes while a reload is
	 * waiting for its answer is answered once more, strictly after that answer: the reload already sent may
	 * have been read before what the reason is about.
	 *
	 * The list itself may need the page at once (the end of a pass, the answer of a status call): that
	 * goes through the planner as well, ignores the blockers as it did before, and stands for every reason
	 * waiting at the moment.
	 */
	class RefreshPlanner {
		#reload;
		#blockers = new Set();
		#hasReason = false;
		#isReloading = false;
		#isReloadNowQueued = false;

		/**
		 * @param options.reload Asks the grid for its current page; the promise is settled once the grid
		 *   has answered, either way.
		 */
		constructor(options) {
			this.#reload = options.reload;
		}
		requestRefresh() {
			this.#hasReason = true;
			this.#flush();
		}
		reloadNow() {
			if (this.#isReloading) {
				this.#isReloadNowQueued = true;
				return;
			}
			this.#hasReason = false;
			this.#run();
		}
		block(name) {
			this.#blockers.add(name);
		}
		unblock(name) {
			if (this.#blockers.delete(name)) {
				this.#flush();
			}
		}
		#flush() {
			if (!this.#hasReason || this.#isReloading || this.#blockers.size > 0) {
				return;
			}
			this.#hasReason = false;
			this.#run();
		}
		#run() {
			this.#isReloading = true;
			let answer = null;
			try {
				answer = Promise.resolve(this.#reload());
			} catch (error) {
				answer = Promise.reject(error);
			}
			answer.catch(() => {
				// a reload the grid failed is still an answer: what waits for it must not wait forever
			}).finally(() => {
				this.#isReloading = false;
				if (this.#isReloadNowQueued) {
					this.#isReloadNowQueued = false;
					this.reloadNow();
					return;
				}
				this.#flush();
			});
		}
	}

	let lastHoldNumber = 0;

	/**
	 * One piece of work that holds the rereading of the list back - one call of a decision, one offer of
	 * similar tasks. Two pieces of the same kind going on together are two blockers: the one that ends
	 * first lets go of its own hold only, while the other keeps waiting.
	 */
	class RefreshHold {
		#planner;
		#name;
		constructor(planner, kind) {
			lastHoldNumber += 1;
			this.#planner = planner;
			this.#name = `${kind}:${lastHoldNumber}`;
			this.#planner.block(this.#name);
		}

		/** Takes hold again after a release, the work having come back. */
		hold() {
			this.#planner.block(this.#name);
		}
		release() {
			this.#planner.unblock(this.#name);
		}
	}

	/** The event the desktop dispatches on the window of the page once the machine wakes up. */
	const WAKE_EVENT = 'BXWakeAction';

	/** The status of pull the client sends through `onPullStatus` and its `Status` subscription. */
	const PULL_STATUS_EVENT = 'onPullStatus';
	const PULL_STATUS_SUBSCRIPTION = 'status';
	const PULL_ONLINE = 'online';

	/** How long the tab has to be hidden for what the page shows to be worth reading anew. */
	const LONG_HIDDEN_MS = 5 * 60 * 1000;

	/**
	 * Watches the reasons to read the list anew and reports each of them: the wake of the desktop, pull
	 * coming back online after a loss, the tab visible again after a long absence.
	 *
	 * The first connection of pull is no restore, and neither is a repeated online without a loss in
	 * between. The pull client reports every status through two channels at once, so each of them comes
	 * twice in a row - which a status repeated is anyway: only a change of the state is a reason.
	 *
	 * @returns Stops the watching.
	 */
	function watchRefreshReasons(onReason) {
		const handleWake = () => onReason();
		main_core.Event.bind(window, WAKE_EVENT, handleWake);
		const stopPull = watchPull(onReason);
		const stopVisibility = watchVisibility(onReason);
		return () => {
			main_core.Event.unbind(window, WAKE_EVENT, handleWake);
			stopPull();
			stopVisibility();
		};
	}
	function watchPull(onReason) {
		const pull = BX.PULL;
		let hasBeenOnline = main_core.Type.isObject(pull) && main_core.Type.isFunction(pull.isConnected) && pull.isConnected() === true;
		let isLost = false;
		const handleStatus = status => {
			if (status === PULL_ONLINE) {
				const isRestored = hasBeenOnline && isLost;
				hasBeenOnline = true;
				isLost = false;
				if (isRestored) {
					onReason();
				}
				return;
			}
			if (main_core.Type.isStringFilled(status) && hasBeenOnline) {
				isLost = true;
			}
		};
		main_core.addCustomEvent(PULL_STATUS_EVENT, handleStatus);
		let unsubscribe = null;
		if (main_core.Type.isObject(pull) && main_core.Type.isFunction(pull.subscribe)) {
			unsubscribe = pull.subscribe({
				type: PULL_STATUS_SUBSCRIPTION,
				callback: data => handleStatus(data?.status)
			});
		}
		return () => {
			main_core.removeCustomEvent(PULL_STATUS_EVENT, handleStatus);
			if (main_core.Type.isFunction(unsubscribe)) {
				unsubscribe();
			}
		};
	}
	function watchVisibility(onReason) {
		// read off the clock of the page, so that the time the tab was away is measured the same way
		let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null;
		const handleVisibilityChange = () => {
			if (document.visibilityState === 'hidden') {
				hiddenAt ??= Date.now();
				return;
			}
			const wasLongHidden = hiddenAt !== null && Date.now() - hiddenAt >= LONG_HIDDEN_MS;
			hiddenAt = null;
			if (wasLongHidden) {
				onReason();
			}
		};
		main_core.Event.bind(document, 'visibilitychange', handleVisibilityChange);
		return () => main_core.Event.unbind(document, 'visibilitychange', handleVisibilityChange);
	}

	/**
	 * The grid names itself in every request it sends (`BX.Grid.Data.request`), and the failure of a request
	 * carries the settings of that request only - so this is how a failure is told to be about this grid.
	 */
	function isRequestOfGrid(requestConfig, gridId) {
		if (!main_core.Type.isStringFilled(requestConfig?.url)) {
			return false;
		}
		try {
			return new URL(requestConfig.url, window.location.href).searchParams.get('grid_id') === gridId;
		} catch {
			return false;
		}
	}

	/**
	 * Asks the grid for the page it shows, and is settled once the grid has answered or given up.
	 *
	 * The grid reports a reload it answered (`Grid::updated`) and keeps silent about one that failed: its
	 * request is sent with no callback of failure, and the grid stays faded under its loader. The failure is
	 * still reported by the transport (`onAjaxFailure`), so a failed request settles the reload at once and
	 * gives the grid back to the person. A request that never comes back is given up on after `timeoutMs`.
	 */
	function reloadGridPage(grid, timeoutMs) {
		const gridId = grid.getId();
		return new Promise(resolve => {
			let timeoutId = null;
			const settle = () => {
				main_core.removeCustomEvent('Grid::updated', handleUpdated);
				main_core.removeCustomEvent('onAjaxFailure', handleFailure);
				clearTimeout(timeoutId);
				resolve();
			};
			const handleUpdated = updatedGrid => {
				if (updatedGrid && updatedGrid !== grid && updatedGrid.getId?.() !== gridId) {
					return;
				}
				settle();
			};
			const handleFailure = (reason, status, requestConfig) => {
				if (!isRequestOfGrid(requestConfig, gridId)) {
					return;
				}
				settle();
				grid.tableUnfade();
				grid.enableCheckAllCheckboxes();
			};
			main_core.addCustomEvent('Grid::updated', handleUpdated);
			main_core.addCustomEvent('onAjaxFailure', handleFailure);
			timeoutId = setTimeout(settle, timeoutMs);
			grid.reload();
		});
	}

	/** The rows of the list as a push about processes changes them. */

	/**
	 * Applies a push about processes to the rows of the list. A process deleted takes its row off the
	 * screen; a process updated has its row taken off and drawn anew once it is read, with the mark the
	 * person put on it; a process added gets a row unless it has one.
	 *
	 * The rows of a push change without any event of the grid, and the rereading of the list is held back
	 * while rows are marked - so the list is told once the change is over. A row being drawn anew is not
	 * over until it is back on the screen: the mark it carries must keep holding the rereading meanwhile.
	 */
	function applyWorkflowPush(push, rows) {
		const {
			eventName,
			items
		} = push;
		let markedIds = [];
		if (eventName === 'DELETED' || eventName === 'UPDATED') {
			markedIds = items.map(workflow => workflow.id).filter(id => rows.isMarked(id));
			items.forEach(workflow => rows.remove(workflow.id));
		}
		let ids = [];
		if (eventName === 'ADDED' || eventName === 'UPDATED') {
			ids = items.map(workflow => workflow.id);
			if (eventName === 'ADDED') {
				ids = ids.filter(id => !rows.hasRow(id));
			}
		}
		if (ids.length === 0) {
			rows.onSettled();
			return;
		}
		rows.redraw(ids, markedIds).catch(() => {
			// the failure is the affair of the caller; the rows are settled all the same
		}).finally(() => rows.onSettled());
	}

	// The work of the person a reason to read the list anew waits for, as the planner of rereading names it.
	const REFRESH_BLOCKER = {
		slider: 'slider',
		markedRows: 'marked-rows',
		decision: 'decision',
		pass: 'pass',
		suggestion: 'suggestion'
	};

	// The side panels open and close in the window that holds them - the topmost one of the page.
	const SIDE_PANEL_EVENTS = ['SidePanel.Slider:onOpenStart', 'SidePanel.Slider:onCloseComplete', 'SidePanel.Slider:onDestroy'];

	// A reload that never comes back is given up on after this long: a reason waiting behind it must not
	// wait forever.
	const RELOAD_ANSWER_TIMEOUT_MS = 60000;

	// The dialog of the offer of similar tasks belongs to `bizproc.task.performer` and is told apart from the
	// other dialogs of the offer - the confirmation of leaving it - by the class of its content. Once it is
	// off the screen the offer no longer stands over the list, whatever the person answers next.
	const SIMILAR_OFFER_CLASS = 'bizproc-task-performer-similar-informer';
	const POPUP_SHOW_EVENT = 'BX.Main.Popup:onShow';
	const POPUP_CLOSE_EVENT = 'BX.Main.Popup:onClose';

	// The mark of the whole list in the head of the grid. It belongs to `main.ui.grid` and is reached by its
	// class: the grid gives no accessor for it, and marking through the model alone does not move its panel.
	const GRID_CHECK_ALL_CLASS = 'main-grid-check-all';

	// The button of the panel of the grid. `main.ui.grid` draws it and gives no accessor for it, so it is
	// reached by the identifier it draws it with.
	const GRID_APPLY_BUTTON_SELECTOR = '#apply_button_control';

	// The mark `makeActivatable` of `bizproc.a11y` leaves on what it has already made reachable from the
	// keyboard. The extension keeps the name to itself, so this is a copy of it and is read as a hint and
	// never as a guard: it says that the button was made activatable by somebody else, while what keeps
	// this list from binding twice is the mark of its own (`#keyboardReadyButtons`). A renaming there
	// leaves this list binding once all the same.
	const A11Y_FOCUSABLE_CLASS = 'bizproc-a11y-focusable';

	// The test markers of the controls the grid draws for this list: the grid renders them anew on every
	// redraw and knows nothing about markers, so they are put on from here.
	const TEST_ID = {
		apply: 'bizproc-user-processes-apply',
		checkAll: 'bizproc-user-processes-check-all',
		rowMark: 'bizproc-user-processes-row-mark',
		suggestionEnable: 'bizproc-user-processes-suggestion-enable'
	};

	/** Takes the way back to the offers off the screen while the person has nothing silenced. */
	const SUGGESTION_ENABLE_HIDDEN_CLASS = '--hidden';

	/** The attribute a row of the grid carries the fields of its task nothing but a pass reads in. */
	const ROW_TASK_ATTRIBUTE = 'data-bp-task';

	/** The cells of the list the client draws itself (`$wrapJsRender` of the template). */
	const RENDER_CELL_SELECTOR = '[data-role="bp-render-cell"]';

	// Which rows are checked is not part of the value of the panel, so the offer of decisions follows the
	// selection events of the grid.
	const GRID_SELECTION_EVENTS = ['Grid::selectRow', 'Grid::unselectRow', 'Grid::selectRows', 'Grid::unselectRows', 'Grid::allRowsSelected', 'Grid::allRowsUnselected'];

	/**
	 * The grid a selection event is about. Every grid of the page shares these events and each of them
	 * names its own grid last (`[row, this]`, `[rows, this]`, `[this]`); the confirmation of "select all"
	 * names none at all, and an event naming no grid says nothing to sort it by.
	 */
	function readEventGrid(args) {
		const grid = [...args].reverse().find(argument => main_core.Type.isFunction(argument?.getRows));
		return main_core.Type.isNil(grid) ? null : grid;
	}

	/**
	 * The fields of the task each drawn cell of the list gets, by the cell. The row carries one copy of
	 * them for all its cells (`$rowTaskFields` of the template), so the attribute is read once per row and
	 * not once per cell - five columns of the list go through this, and a page of a hundred rows would
	 * otherwise read the same hundred attributes five times over.
	 */
	function readRowTaskFields() {
		const fieldsByCell = new Map();
		document.querySelectorAll(`[${ROW_TASK_ATTRIBUTE}]`).forEach(rowNode => {
			const fields = readTaskFields(rowNode);
			if (fields === null) {
				return;
			}
			rowNode.querySelectorAll(RENDER_CELL_SELECTOR).forEach(cell => fieldsByCell.set(cell, fields));
		});
		return fieldsByCell;
	}

	/**
	 * The fields of the task out of the attribute of the row. The server encodes the attribute once and
	 * the browser gives its value back decoded, so the value is parsed as it stands: `Dom.attr` would
	 * decode it a second time, and then a decision whose label carries an HTML entity as text (`&quot;`)
	 * would stop parsing - the row would silently lose its hash, its activity and its decisions.
	 */
	function readTaskFields(rowNode) {
		try {
			const fields = JSON.parse(rowNode.getAttribute(ROW_TASK_ATTRIBUTE) ?? '');
			return main_core.Type.isPlainObject(fields) ? fields : null;
		} catch {
			return null;
		}
	}

	/** What the dropdown of the panel says when the person picks an item of it (`main.ui.grid`). */
	const DROPDOWN_CHANGE_EVENT = 'Dropdown::change';

	/** The items of a dropdown of the panel, as they are written on it. */
	function readDropdownItems(dropdown) {
		try {
			const items = JSON.parse(dropdown.dataset.items ?? '[]');
			return main_core.Type.isArray(items) ? items.map(item => ({
				...item,
				VALUE: String(item?.VALUE)
			})) : [];
		} catch {
			return [];
		}
	}

	/**
	 * Puts other items on a dropdown of the panel. The dropdown reads its items once, when it is first
	 * opened, and keeps them - so a dropdown already opened is told about them as well.
	 */
	function writeDropdownItems(dropdown, items) {
		main_core.Dom.attr(dropdown, 'data-items', JSON.stringify(items));

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx -- the manager of the grid has no import
		const instance = BX.Main?.dropdownManager?.getById(dropdown.id);
		if (instance?.dropdown === dropdown) {
			instance.items = instance.getItems();
		}
	}

	/**
	 * The action chosen in the panel of the grid. An item the person picked writes its value as it is,
	 * while an item nobody touched keeps the value the grid rendered it with - the same value as JSON,
	 * quotes and all. A list opened with a ready action is never touched, so the quotes are taken off
	 * here: otherwise "apply" would answer silence to the action the list came with.
	 */
	function readPanelAction(actionsPanel, name) {
		const value = actionsPanel.getValues()[name];
		if (!main_core.Type.isString(value) || !value.startsWith('"')) {
			return main_core.Type.isString(value) ? value : null;
		}
		try {
			const parsed = JSON.parse(value);
			return main_core.Type.isString(parsed) ? parsed : value;
		} catch {
			return value;
		}
	}

	/**
	 * Puts back the fields of the task the row carries once: the description of a cell comes without them.
	 * A row drawn by the list itself - one added on a push - has the whole description of its task to
	 * begin with and no attribute, and nothing is taken away from it here.
	 */
	function withRowTaskFields(workflow, cell, fieldsByCell) {
		if (!main_core.Type.isPlainObject(workflow) || !main_core.Type.isPlainObject(workflow.task)) {
			return workflow;
		}
		const fields = fieldsByCell.get(cell) ?? null;
		return main_core.Type.isPlainObject(fields) ? {
			...workflow,
			task: {
				...workflow.task,
				...fields
			}
		} : workflow;
	}

	/**
	 * The kinds of task a set has just been performed by, each named once. A set performed in one go
	 * carries one and the same key by the very condition it was put together by; a pass walked task by
	 * task may well have covered several, and each of them is a kind the person has now finished with.
	 */
	function similarityKeysOf(tasks) {
		return [...new Set(tasks.map(task => task?.hash).filter(hash => main_core.Type.isStringFilled(hash)))];
	}
	class UserProcesses {
		delegateToUserId = 0;
		// A row of the list is a process, and the task of the row is what a group action is done to, so
		// the row keeps the whole description of its task (DTO-02) and not just its identifier.
		#workflowTasks = new Map();
		// The dropdown of the panel the person picked an action in by hand: the panel follows the checked rows
		// only until then. The panel is rebuilt with the grid, and a new dropdown is picked in anew.
		#dropdownChosenByPerson = null;
		// The items the server built each dropdown of the panel with: what the checked rows offer is built
		// from them anew every time, and never from what the previous selection left on the dropdown.
		#serverDropdownItems = new WeakMap();
		#passSession = null;

		// The owner of the offer to finish the tasks the queue holds beside the one just performed. It is
		// asked about every single task performed from this list, and it is the one deciding whether the
		// person is offered anything at all.
		#suggestionSession;

		// A pass asked for, while the mechanics of it are on their way: there is no session to look at yet.
		#isPassStarting = false;

		// The buttons of the panel this list has already made reachable from the keyboard. Held by the node
		// itself and not by a mark written into the markup: the panel draws its button anew with every
		// rebuild, and a mark of the markup could outlive the handler it stands for.
		#keyboardReadyButtons = new WeakSet();

		// The list opened for a group starts with every row of it marked. The grid reports itself on every
		// redraw, and the marks are put once: a person who unmarked a row must not get it back under them.
		#preselectAll = false;
		#isPreselected = false;
		#returnsSelection = false;
		#counterPanel = null;

		// DTO-02 - the offer as the page was drawn: whether the portal serves it at all, and whether the
		// person has types with the offers silenced. The second one moves with every refusal, reset and
		// return, so the answers of those actions keep it up rather than a reload of the list.
		#isSuggestionFeatureEnabled = false;
		#hasDisabledSuggestionTypes = false;
		#suggestionEnableButton = null;

		// Whether the way back held the focus when it was pressed - what says the focus has to be handed
		// over once the button leaves the screen. Kept from the press because the waiting state turns the
		// button off and the focus is gone before the server has answered.
		#wasSuggestionEntryPointFocused = false;
		#rowCounters = new Map();

		// How long a step of a pass waits for the form of its task. How long an honest open of it takes is
		// a property of the portal and not of this code, so the list is told (`TASK_FORM_OPEN_TIMEOUT` of
		// the component); nothing named leaves the pass with a default of its own.
		#taskFormOpenTimeout = 0;

		// The largest group the list is opened for. The ceiling belongs to the grid of this list - it is the
		// largest page it offers - so the server names it and the client does not keep a number of its own.
		#maxGroupSize = 0;
		#workflowRows;

		// The way into the editor of the rules of automatic approval. Whether there is one at all is the
		// server's answer (`approvalRulesEnabled`), so a portal without the feature draws no button and the
		// extension of the editor is never asked for.
		#approvalRulesEntry = null;
		#targetUserId;
		#shownMobilePopup;
		#appLink;

		// The view the rows are drawn in: the server decides it once for the page (the Air site template),
		// and every row is drawn in it, the rows of the first draw and the rows that come by a push alike.
		#useAirDesign = false;
		#gridSubscription = null;
		#unsubscribeFromRefreshReasons = null;

		// The one way the list asks its grid for the current page anew - for a reason or for itself.
		#refreshPlanner = new RefreshPlanner({
			reload: () => this.#reloadCurrentPage()
		});
		constructor(options) {
			let mustSubscribeToPushes = false;
			if (main_core.Type.isPlainObject(options)) {
				this.gridId = options.gridId;
				if (main_core.Type.isArray(options.errors)) {
					this.showErrors(options.errors);
				}
				this.actionPanel = {
					wrapperElementId: options.actionPanelUserWrapperId,
					actionButtonName: `${this.gridId}_action_button`
				};
				this.currentUserId = options.currentUserId;
				this.#targetUserId = options.targetUserId;
				this.#shownMobilePopup = options.shownMobilePopup;
				this.#appLink = options.appLink;
				this.#taskFormOpenTimeout = main_core.Text.toInteger(options.taskFormOpenTimeout);
				this.#maxGroupSize = main_core.Text.toInteger(options.maxGroupSize);
				this.#preselectAll = options.preselectAll === true;
				this.#returnsSelection = options.returnsSelection === true;
				this.#isSuggestionFeatureEnabled = options.isSuggestionFeatureEnabled === true;
				this.#hasDisabledSuggestionTypes = options.hasDisabledSuggestionTypes === true;
				this.#useAirDesign = options.useAirDesign === true;

				// a list opened for somebody else settles the rules of that person, not of its reader, so
				// the way into the editor belongs to the list of the person alone
				this.#approvalRulesEntry = new ApprovalRulesEntry({
					isEnabled: options.approvalRulesEnabled === true && this.#targetUserId === this.currentUserId
				});
				mustSubscribeToPushes = options.mustSubscribeToPushes === true;
			}
			this.loader = new WorkflowLoader();
			this.#workflowRows = new WorkflowRows({
				userProcesses: this,
				currentUserId: this.currentUserId,
				useAirDesign: this.#useAirDesign,
				getViews: getWorkflowViews,
				loader: this.loader,
				grid: {
					hasRealtime: () => Boolean(this.getGrid()?.getRealtime()),
					isRowSelected: id => this.#isDrawnRowSelected(id),
					selectRow: id => this.#selectDrawnRow(id),
					removeRow: id => this.#hideRow(id, true),
					appendRow: row => this.#appendWorkflow(row)
				}
			});
			this.#suggestionSession = new SuggestionSession({
				isSuggestionFeatureEnabled: this.#isSuggestionFeatureEnabled,
				isGroupSurface: this.#returnsSelection,
				workflowTasks: this.#workflowTasks,
				passSession: () => this.#passSession,
				isPassStarting: () => this.#isPassStarting,
				startPass: (tasks, decision, passOptions) => this.#startPass(tasks, decision, passOptions),
				onDisabledTypesChanged: hasDisabled => this.#applyDisabledSuggestionTypes(hasDisabled),
				notify: notifyPass,
				loadMechanics: loadPerformer,
				// what the list of the set is opened with, when the person asks to look at it: the surface of
				// a group belongs to this list, and so do the bounds it is shown within
				groupAction: ACTION_PERFORM_GROUP,
				maxGroupSize: this.#maxGroupSize,
				formOpenTimeout: this.#taskFormOpenTimeout
			});
			if (mustSubscribeToPushes) {
				this.#subscribeToPushes();
			}
			this.#subscribeToTaskDo();
			this.#subscribeToSelectionChanged();
			this.subscribeGridEvents();
			this.#subscribeToRefreshReasons();
			this.init();
			this.initCounterPanel(options.counters, options.filterId);
		}

		/**
		 * Opens the editor of the rules of automatic approval. The editor is an extension of its own and
		 * arrives on the first open; a list without the feature opens nothing and asks for nothing.
		 */
		openApprovalRules() {
			return this.#approvalRulesEntry?.open() ?? Promise.resolve();
		}
		#subscribeToPushes() {
			BX.PULL.subscribe({
				moduleId: 'bizproc',
				command: 'workflow',
				callback: params => applyWorkflowPush({
					eventName: params.eventName,
					items: this.#pushedWorkflowsToApply(params.items)
				}, {
					hasRow: id => Boolean(this.getGrid().getRows().getById(id)),
					isMarked: id => this.#isDrawnRowSelected(id),
					remove: id => this.removeWorkflow(id),
					redraw: (ids, markedIds) => this.#workflowRows.reload(ids, this.getRowTaskIds(ids), markedIds).then(() => this.#refreshGroupCounters()).catch(response => this.showErrors(response)),
					onSettled: () => this.#syncMarkedRowsBlocker()
				})
			});
			BX.PULL.subscribe({
				moduleId: 'bizproc',
				command: 'commentsViewed',
				callback: () => this.#reloadRowsWithUnreadComments()
			});
		}

		/**
		 * The discussions of the person were read wholesale - every chat, or a folder of them. The push names
		 * no process, so the list rereads the rows of its page that still show unread comments.
		 */
		#reloadRowsWithUnreadComments() {
			const rows = this.getGrid()?.getRows();
			reloadRowsWithUnreadComments({
				rowCounters: this.#rowCounters,
				isGroupSurface: this.#returnsSelection,
				hasRow: id => Boolean(rows?.getById(id)),
				load: ids => this.loader.loadWorkflows(ids, this.getRowTaskIds(ids)),
				isActual: workflow => isActualWorkflow(workflow, this.currentUserId),
				remove: id => this.removeWorkflow(id),
				redraw: response => {
					this.#workflowRows.updateWorkflows(response);
					this.#refreshGroupCounters();
				}
			}).catch(response => this.showErrors(response));
		}

		/**
		 * Reads the current page anew after the desktop wakes up, pull comes back and the tab returns from a
		 * long absence - whatever page the list is on, so not only where it follows the pushes. The surface of
		 * a group is never read anew: it shows the group it was opened for, marked by the person.
		 */
		#subscribeToRefreshReasons() {
			if (this.#returnsSelection) {
				return;
			}
			const stopWatching = watchRefreshReasons(() => {
				this.#syncSliderBlocker();
				this.#syncMarkedRowsBlocker();
				this.#refreshPlanner.requestRefresh();
			});
			const rootBX = main_core.Page.getRootWindow()?.BX ?? BX;
			// the stack of the open panels is brought up to date by handlers of the same events
			const handleSidePanelEvent = () => Promise.resolve().then(() => this.#syncSliderBlocker());
			SIDE_PANEL_EVENTS.forEach(eventName => rootBX.addCustomEvent(eventName, handleSidePanelEvent));
			const handlePageHide = event => {
				if (!event.persisted) {
					this.#unsubscribeFromRefreshReasons?.();
				}
			};
			this.#unsubscribeFromRefreshReasons = () => {
				this.#unsubscribeFromRefreshReasons = null;
				stopWatching();
				// the root window outlives the list opened in a side panel, and its handlers would keep the
				// closed frame alive
				SIDE_PANEL_EVENTS.forEach(eventName => rootBX.removeCustomEvent(eventName, handleSidePanelEvent));
				main_core.Event.unbind(window, 'pagehide', handlePageHide);
			};
			main_core.Event.bind(window, 'pagehide', handlePageHide);
			this.#syncSliderBlocker();
		}

		/**
		 * Side panels open over the list hold its rereading back. The list opened in a side panel itself is
		 * not under that panel, only under the ones opened above it.
		 */
		#syncSliderBlocker() {
			const manager = BX.SidePanel?.Instance;
			const openSliders = manager?.getOpenSliders?.() ?? [];
			const ownSlider = manager?.getSliderByWindow?.(window) ?? null;
			const ownIndex = ownSlider === null ? -1 : openSliders.indexOf(ownSlider);
			this.#setRefreshBlocker(REFRESH_BLOCKER.slider, openSliders.length - ownIndex - 1 > 0);
		}

		/** Marked rows are a choice the person is in the middle of, and a reload would take it away. */
		#syncMarkedRowsBlocker() {
			const selectedIds = this.getGrid()?.getRows()?.getSelectedIds() ?? [];
			this.#setRefreshBlocker(REFRESH_BLOCKER.markedRows, selectedIds.length > 0);
		}
		#setRefreshBlocker(name, isBlocking) {
			if (isBlocking) {
				this.#refreshPlanner.block(name);
			} else {
				this.#refreshPlanner.unblock(name);
			}
		}

		/** Asks the grid for the page it shows, and is settled once the grid has answered or given up. */
		#reloadCurrentPage() {
			const grid = this.getGrid();
			if (!grid) {
				return Promise.resolve();
			}
			return reloadGridPage(grid, RELOAD_ANSWER_TIMEOUT_MS);
		}

		/**
		 * The processes of a push this list answers. The surface of a group is one step of a group action:
		 * it shows the group it was opened for and nothing else, so a process outside the group is not a row
		 * it may grow - a person could mark such a row, and the pass, applying the decision to its own group,
		 * would silently leave the mark alone.
		 */
		#pushedWorkflowsToApply(workflows) {
			if (!this.#returnsSelection) {
				return workflows;
			}
			const rowsCollectionWrapper = this.getGrid().getRows();
			return workflows.filter(workflow => Boolean(rowsCollectionWrapper.getById(workflow.id)));
		}
		#subscribeToTaskDo() {
			BX.addCustomEvent('SidePanel.Slider:onMessage', event => {
				if (event.getEventId() === 'try-do-bp-task-event') {
					this.#hideRow(event.data.workflowId);
					this.#syncMarkedRowsBlocker();
				} else if (event.getEventId() === 'error-do-bp-task-event') {
					this.#showRow(event.data.workflowId);
					this.#syncMarkedRowsBlocker();
				} else if (event.getEventId() === 'success-do-bp-task-event') {
					ui_notification.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_TASK_TOUCHED', {
							'#TASK_NAME#': main_core.Text.encode(event.data.taskName)
						})
					});
				} else if (event.getEventId() === TASK_DECISION_EVENT) {
					// EVENT-02: the form of a task publishes a decision past a successful call, and it
					// names the task alone - the process it belongs to is the affair of this list
					this.#holdRefreshForSuggestion(this.#suggestionSession.onDecisionFromSlider(event.data?.taskId, event.data));
				}
			});
		}

		/**
		 * The panel reports its own value only, and which decisions it offers follows the checked rows -
		 * so the offer is rebuilt whenever the selection of the grid changes.
		 */
		#subscribeToSelectionChanged() {
			GRID_SELECTION_EVENTS.forEach(eventName => main_core.addCustomEvent(eventName, this.#handleSelectionChanged));
			main_core.addCustomEvent(DROPDOWN_CHANGE_EVENT, this.#handleDropdownChanged);
		}
		#unsubscribeFromSelectionChanged() {
			GRID_SELECTION_EVENTS.forEach(eventName => main_core.removeCustomEvent(eventName, this.#handleSelectionChanged));
			main_core.removeCustomEvent(DROPDOWN_CHANGE_EVENT, this.#handleDropdownChanged);
		}

		/**
		 * The selection of another grid of the page says nothing about the rows this list offers. An event
		 * that named no grid is still answered: the offer of decisions must not stop following the checked
		 * rows just because a payload came empty.
		 */
		#handleSelectionChanged = (...args) => {
			const grid = readEventGrid(args);
			if (grid !== null && grid !== this.getGrid()) {
				return;
			}
			this.#preselectAction();
			this.onActionPanelChanged();
			this.#syncMarkedRowsBlocker();
		};

		/** An action picked in the dropdown by the person stays: the checked rows no longer choose it. */
		#handleDropdownChanged = dropdownId => {
			const dropdown = this.#getActionDropdown();
			if (dropdown !== null && document.getElementById(dropdownId) === dropdown) {
				this.#dropdownChosenByPerson = dropdown;
			}
		};
		subscribeGridEvents() {
			this.unsubscribeGridEvents();
			this.#gridSubscription = bizproc_a11y.subscribeGridUpdated(this.gridId, () => bizproc_a11y.announce(main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_GRID_UPDATED')));
		}
		unsubscribeGridEvents() {
			this.#gridSubscription?.destroy();
			this.#gridSubscription = null;
		}
		destroy() {
			this.unsubscribeGridEvents();
			this.#unsubscribeFromSelectionChanged();
			this.#unsubscribeFromRefreshReasons?.();
		}
		#appendWorkflow({
			workflow,
			renderer,
			insertAfter
		}) {
			this.#rememberWorkflowTask(workflow);
			rememberRowCounters(this.#rowCounters, workflow);
			const gridRealtime = this.getGrid()?.getRealtime();
			if (!gridRealtime) {
				return;
			}
			const addRowOptions = this.getDefaultAddRowOptions(workflow, renderer);
			if (main_core.Type.isStringFilled(insertAfter)) {
				addRowOptions.insertAfter = insertAfter;
			} else {
				addRowOptions.prepend = true;
			}
			gridRealtime.addRow(addRowOptions);

			// temporary crutches for the GRID :-)
			const row = this.getGrid()?.getRows().getById(workflow.workflowId);
			if (row) {
				if (addRowOptions.columnClasses) {
					for (const [columnId, columnClass] of Object.entries(addRowOptions.columnClasses)) {
						if (columnClass) {
							main_core.Dom.addClass(row.getCellById(columnId), columnClass);
						}
					}
				}
				main_core.Dom.addClass(row.getNode(), 'main-ui-grid-show-new-row');
				main_core.Event.bind(row.getNode(), 'animationend', event => {
					if (event.animationName === 'showNewRow') {
						main_core.Dom.removeClass(row.getNode(), 'main-ui-grid-show-new-row');
					}
				});
			}
		}
		getDefaultAddRowOptions(workflow, renderer) {
			const actions = [{
				text: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_ROW_ACTION_DOCUMENT'),
				href: workflow.document.url || '#'
			}];
			if (workflow.task) {
				actions.push({
					text: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_ROW_ACTION_TASK'),
					href: workflow.task.url
				});
			}
			return {
				id: workflow.workflowId,
				animation: false,
				columns: {
					ID: workflow.workflowId,
					PROCESS: renderer.renderProcess(),
					TASK_PROGRESS: renderer.renderWorkflowFaces(),
					TASK: renderer.renderTask(),
					WORKFLOW_STATE: main_core.Text.encode(workflow.statusText),
					DOCUMENT_NAME: renderer.renderDocumentName(),
					WORKFLOW_TEMPLATE_NAME: main_core.Text.encode(workflow.templateName),
					TASK_DESCRIPTION: main_core.Dom.create('span', {
						html: workflow.description || ''
					}),
					MODIFIED: main_core.Text.encode(workflow.modified),
					WORKFLOW_STARTED: main_core.Text.encode(workflow.workflowStarted),
					WORKFLOW_STARTED_BY: main_core.Text.encode(workflow.startedBy),
					OVERDUE_DATE: main_core.Text.encode(workflow.overdueDate),
					SUMMARY: renderer.renderSummary()
				},
				actions,
				columnClasses: {
					TASK_PROGRESS: 'bp-task-progress-cell',
					SUMMARY: 'bp-summary-cell',
					TASK: workflow.isCompleted ? 'bp-status-completed-cell' : '',
					TASK_DESCRIPTION: 'bp-description-cell'
				},
				counters: this.#getCountersOption(workflow),
				editable: Boolean(workflow.task)
			};
		}
		#getCountersOption(workflow) {
			const counters = {};
			if (this.#targetUserId === this.currentUserId && (workflow.taskCnt > 0 || workflow.commentCnt > 0)) {
				const primaryColor = workflow.taskCnt === 0 && workflow.commentCnt > 0 ? BX.Grid.Counters.Color.SUCCESS : BX.Grid.Counters.Color.DANGER;
				counters.MODIFIED = {
					type: BX.Grid.Counters.Type.LEFT,
					color: primaryColor,
					secondaryColor: BX.Grid.Counters.Color.SUCCESS,
					value: (workflow.taskCnt || 0) + (workflow.commentCnt || 0),
					isDouble: workflow.taskCnt > 0 && workflow.commentCnt > 0
				};
			}
			return counters;
		}
		init() {
			this.actionPanel.userWrapperElement = document.getElementById(this.actionPanel.wrapperElementId);
			this.initUserSelector();
			this.renderCells();
			this.#applyGridA11y();
			this.#markGridControls();
			this.#preselectRows();
			this.#preselectAction();
			this.onActionPanelChanged();
			this.#refreshGroupCounters();
			this.#syncMarkedRowsBlocker();
		}

		/**
		 * Marks every row of a list opened for a group. The group is what the person was asked about, and the
		 * list shows that group alone - so the marks are the answer they came with, not a choice to repeat.
		 *
		 * Done once for the life of the list: the grid reports itself on every redraw, and marks restored
		 * under the hand of a person who took them off would be a list arguing with them.
		 */
		#preselectRows() {
			if (!this.#preselectAll || this.#isPreselected) {
				return;
			}
			const grid = this.getGrid();
			const rows = grid?.getRows();
			if (!rows) {
				return;
			}

			// the mark of the whole list, pressed the way a person presses it: marking the rows through the
			// model alone leaves the panel of the grid behind - it keeps saying that nothing is marked, and
			// the button of the action stays dead. The counter is the grid's own, and this is what moves it.
			const checkAll = grid.getContainer()?.querySelector(`.${GRID_CHECK_ALL_CLASS}`);
			if (checkAll) {
				checkAll.click();
			} else {
				rows.selectAll();
			}
			this.#isPreselected = true;
		}

		/**
		 * Names the marks of the grid for the tests. The grid draws its rows anew on every redraw, so the
		 * markers are put on again with them.
		 */
		#markGridControls() {
			const grid = this.getGrid();
			const container = grid?.getContainer();
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			const checkAll = container.querySelector(`.${GRID_CHECK_ALL_CLASS}`);
			if (checkAll) {
				main_core.Dom.attr(checkAll, 'data-testid', TEST_ID.checkAll);
			}

			// the rows are asked of the grid and not searched for in its container: the blank row the grid
			// clones new ones from is drawn by the same template, and a marker reached by a selector would
			// land on it as well
			grid.getRows()?.getBodyChild().forEach(row => {
				const mark = row.getCheckbox();
				if (mark) {
					main_core.Dom.attr(mark, 'data-testid', TEST_ID.rowMark);
				}
			});
		}
		#applyGridA11y() {
			const container = this.getGrid()?.getContainer();
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			bizproc_a11y.enhanceGrid(container, {
				gridId: this.gridId,
				rowActionsLabel: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_ROW_ACTIONS_LABEL'),
				checkboxesFromTitle: true
			});
		}
		initCounterPanel(counters, filterId) {
			// the panel outlives the grid: `init` runs again on every rebuild of the grid, and a panel drawn
			// anew each time would lose the values it has just been given
			if (this.#counterPanel !== null) {
				return;
			}
			const panelWrapperNode = document.querySelector('[data-role="bizproc-counterpanel"]');
			if (!panelWrapperNode) {
				return;
			}
			this.#counterPanel = new CounterPanel({
				counters,
				filterId,
				isGroupSurface: this.#returnsSelection
			});
			this.#counterPanel.renderTo(panelWrapperNode);
			this.#initSuggestionEntryPoint(panelWrapperNode);
		}

		/**
		 * The way back to the offers, beside the counters of the list. It lives on the surface the person
		 * already looks at - no screen of settings of its own - and it is drawn only where it means
		 * something: the offers have to be served by the portal, and the person has to have silenced some
		 * of them. A list opened for a group never draws it: that surface is narrowed on purpose to the one
		 * action it was opened with.
		 */
		#initSuggestionEntryPoint(panelWrapperNode) {
			if (!this.#isSuggestionFeatureEnabled || this.#returnsSelection) {
				return;
			}
			this.#suggestionEnableButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLE'),
				useAirDesign: true,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				style: ui_buttons.AirButtonStyle.PLAIN,
				className: 'bp-user-processes-suggestion-enable',
				dataset: {
					testid: TEST_ID.suggestionEnable
				},
				onclick: () => this.#enableSuggestions()
			});
			this.#suggestionEnableButton.renderTo(panelWrapperNode);
			this.#applyDisabledSuggestionTypes(this.#hasDisabledSuggestionTypes);
		}

		/**
		 * Brings the way back to the offers in step with what the server last answered about the person.
		 *
		 * Taken off the screen by a class of the template and not by `Dom.hide`: a button carries the
		 * display of its own stylesheet (`.ui-btn { display: inline-flex }`), which outweighs the rule the
		 * browser gives the `hidden` attribute - so a button hidden that way stays on the screen. The class
		 * of the template speaks the same language and names the button as well, so it outweighs it back.
		 */
		#applyDisabledSuggestionTypes(hasDisabledSuggestionTypes) {
			this.#hasDisabledSuggestionTypes = hasDisabledSuggestionTypes === true;
			const button = this.#suggestionEnableButton;
			if (button === null) {
				return;
			}
			if (this.#hasDisabledSuggestionTypes) {
				main_core.Dom.removeClass(button.getContainer(), SUGGESTION_ENABLE_HIDDEN_CLASS);
				return;
			}
			this.#passFocusOffTheSuggestionEntryPoint();
			main_core.Dom.addClass(button.getContainer(), SUGGESTION_ENABLE_HIDDEN_CLASS);
		}

		/**
		 * Leaves the person where they were when the way back goes off the screen. It goes right under the
		 * focus - the press that takes it away is the press that brings the offers back - and a control
		 * that disappears with the focus on it drops that focus on the document: somebody walking the list
		 * by keyboard loses their place in it, and a screen reader loses what it was reading. So the focus
		 * is handed over to the counters standing beside the button - the neighbour of it in the order of
		 * the walk, and the same place of the list.
		 *
		 * Whether the button held the focus is remembered from the press and not read here: the waiting
		 * state of a button turns it off, and a control turned off drops the focus at once - by the time
		 * the server has answered there is nothing left to read.
		 */
		#passFocusOffTheSuggestionEntryPoint() {
			if (!this.#wasSuggestionEntryPointFocused) {
				return;
			}
			this.#wasSuggestionEntryPointFocused = false;
			this.#counterPanel?.focusItem();
		}

		/**
		 * Brings every silenced type of offer back (API-04). This one the person asked for, so both ends of
		 * it are said out loud - unlike the offer itself, which is proactive and stays silent.
		 */
		#enableSuggestions() {
			// read before the waiting state turns the button off and takes the focus off it with itself
			const container = this.#suggestionEnableButton?.getContainer();
			this.#wasSuggestionEntryPointFocused = container?.contains(document.activeElement) === true;
			this.#suggestionEnableButton?.setWaiting(true);
			this.#suggestionSession.enableSuggestions().then(isEnabled => {
				notifyPass(isEnabled ? 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLED' : 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLE_FAILED');
			}).catch(error => {
				console.error(error);
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLE_FAILED');
			}).finally(() => {
				this.#suggestionEnableButton?.setWaiting(false);

				// a call that changed nothing leaves the button where it stood, and the mark of the
				// press must not outlive it: a later hiding of the button is about something else and
				// takes the focus of the person from wherever they have gone by then
				this.#wasSuggestionEntryPointFocused = false;
			});
		}

		/**
		 * Brings the panel of a list limited to a group back in step with its rows. Such a list counts what
		 * it shows, so every redraw of the grid carries the count with the rows themselves - nobody has to
		 * be asked, and the panel follows a row taken off the screen at once.
		 */
		#refreshGroupCounters() {
			if (!this.#returnsSelection) {
				return;
			}
			this.#counterPanel?.update(this.#countShownCounters());
		}

		/**
		 * Brings the panel of the list of the person back in step after something that moved the counters.
		 * What waits for them everywhere is known to the server alone, so it is the server that says it -
		 * but navigating the list moves nothing, and a page, a sort or a filter is no reason to ask.
		 */
		#refreshUserCounters() {
			if (this.#counterPanel === null || this.#returnsSelection) {
				return;
			}
			this.loader.loadCounters().then(response => this.#counterPanel?.update(response?.data?.counters), () => {
				// a panel left as it was says the previous truth; a request that did not answer says
				// nothing about the list the person came to look at
			}).catch(error => console.error(error));
		}

		/** The counters of the rows on the screen: processes waiting for a decision, and comments unread. */
		#countShownCounters() {
			let task = 0;
			let comment = 0;
			this.#rowCounters.forEach(counters => {
				task += counters.taskCnt > 0 ? 1 : 0;
				comment += counters.commentCnt;
			});
			return {
				task,
				comment
			};
		}
		renderCells() {
			const updated = new Map();
			const rowCounters = new Map();
			const fieldsByCell = readRowTaskFields();
			document.querySelectorAll(RENDER_CELL_SELECTOR).forEach(target => {
				const workflow = withRowTaskFields(main_core.Dom.attr(target, 'data-workflow'), target, fieldsByCell);
				const columnId = main_core.Dom.attr(target, 'data-column');
				if (workflow) {
					if (!updated.has(workflow.workflowId)) {
						this.#workflowRows.deleteRenderer(workflow.workflowId);
						updated.set(workflow.workflowId);
					}

					// set workflow task map
					this.#rememberWorkflowTask(workflow);
					rememberRowCounters(rowCounters, workflow);
					this.renderColumnCell(target, columnId, workflow);
				}
			});

			// the rows of the previous draw are gone from the screen and go from the count with them
			this.#rowCounters = rowCounters;
		}
		renderColumnCell(target, columnId, workflow) {
			const renderer = this.#workflowRows.getRenderer(workflow);
			let childNode = null;
			switch (columnId) {
				case 'DOCUMENT_NAME':
					childNode = renderer.renderDocumentName();
					break;
				case 'PROCESS':
					childNode = renderer.renderProcess();
					break;
				case 'TASK_PROGRESS':
					childNode = renderer.renderWorkflowFaces();
					break;
				case 'TASK':
					childNode = renderer.renderTask();
					break;
				case 'SUMMARY':
					childNode = renderer.renderSummary();
					break;
				case 'MODIFIED':
					childNode = renderer.renderModified();
					break;
				// do nothing
			}
			if (childNode) {
				main_core.Dom.replace(target, childNode);
			}
		}
		clickStartWorkflowButton() {
			bizproc_router.Router.openUserProcessesStart();
			main_core.Runtime.loadExtension('ui.analytics').then(({
				sendData
			}) => {
				sendData({
					tool: 'automation',
					category: 'bizproc_operations',
					event: 'drawer_open',
					c_section: 'bizproc',
					c_element: 'button'
				});
			}).catch(() => {});
		}
		creationGuideOpen(params) {
			main_core.Runtime.loadExtension('lists.element.creation-guide').then(({
				CreationGuide
			}) => {
				CreationGuide?.open(params);
			}).catch(() => {});
		}
		initUserSelector() {
			if (!this.delegateToSelector) {
				this.delegateToSelector = new ui_entitySelector.TagSelector({
					multiple: false,
					tagMaxWidth: 180,
					events: {
						onTagAdd: event => {
							this.delegateToUserId = parseInt(event.getData().tag.getId(), 10);
							if (!main_core.Type.isInteger(this.delegateToUserId)) {
								this.delegateToUserId = 0;
							}
						},
						onTagRemove: () => {
							this.delegateToUserId = 0;
						}
					},
					dialogOptions: {
						entities: [{
							id: 'user',
							options: {
								intranetUsersOnly: true,
								inviteEmployeeLink: false
							}
						}]
					}
				});
			}
			if (main_core.Type.isDomNode(this.actionPanel.userWrapperElement)) {
				main_core.Dom.clean(this.actionPanel.userWrapperElement);
				this.delegateToSelector.renderTo(this.actionPanel.userWrapperElement);
				main_core.Dom.attr(this.actionPanel.userWrapperElement, {
					role: 'group',
					'aria-label': main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DELEGATE_TO_LABEL')
				});
			}
		}

		/**
		 * Fits the dropdown of the panel to the checked rows: which items it offers and which one it stands
		 * on. Approvals are approved, tasks of one kind with a choice of answers offer those answers and stand
		 * on none of them, and anything else is performed (see `buildGroupOffer`). The server builds the items
		 * and knows no rows, so the choice is made here.
		 *
		 * Left alone: the list of another person, which has no pass to offer, and the list of a group, opened
		 * for its one action. An action the person has picked by hand stays while the items still offer it.
		 */
		#preselectAction() {
			const dropdown = this.#getActionDropdown();
			if (dropdown === null || this.#returnsSelection || !this.#isOwnList()) {
				return;
			}
			if (!this.#serverDropdownItems.has(dropdown)) {
				this.#serverDropdownItems.set(dropdown, readDropdownItems(dropdown));
			}
			const serverItems = this.#serverDropdownItems.get(dropdown);
			const hasSelection = (this.getGrid()?.getRows().getSelectedIds() ?? []).length > 0;
			const offer = hasSelection ? buildGroupOffer(this.#getSelectedPassTasks(), serverItems) : {
				items: serverItems,
				action: null
			};
			const currentItems = readDropdownItems(dropdown);
			if (JSON.stringify(offer.items) !== JSON.stringify(currentItems)) {
				writeDropdownItems(dropdown, offer.items);
				// the value and the caption of the picked item stay on the dropdown as they are, so the pick stays
				// while the new items still offer it, and is given up only once it is gone
				if (dropdown === this.#dropdownChosenByPerson && main_core.Type.isNil(findKeptItem(offer.items, currentItems, dropdown.dataset.value))) {
					this.#dropdownChosenByPerson = null;
				}
			}
			if (!hasSelection) {
				this.#dropdownChosenByPerson = null;
				return;
			}
			if (dropdown === this.#dropdownChosenByPerson) {
				return;
			}

			// an answer of the tasks is the person's to pick: the dropdown stands on nothing until they do
			const item = main_core.Type.isNil(offer.action) ? {
				VALUE: '',
				NAME: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_PLACEHOLDER')
			} : offer.items.find(candidate => candidate.VALUE === offer.action);
			if (main_core.Type.isNil(item)) {
				return;
			}

			// the panel reads the value off the attribute, and the dropdown draws its caption itself only when
			// the person picks an item - so both are put here, the value the way a picked item writes it
			dropdown.dataset.value = item.VALUE;
			if (dropdown.firstElementChild) {
				dropdown.firstElementChild.textContent = item.NAME;
			}
		}
		#getActionDropdown() {
			const panel = this.getGrid()?.getActionsPanel()?.getPanel();
			return panel?.querySelector(`.main-dropdown[data-name="${this.actionPanel.actionButtonName}"]`) ?? null;
		}

		/** The tasks of the list are the reader's own, so the reader may perform them in a pass. */
		#isOwnList() {
			return this.#targetUserId === this.currentUserId;
		}
		showErrors(errors) {
			if (!main_core.Type.isArrayFilled(errors)) {
				if (!main_core.Type.isArray(errors)) {
					console.error(errors);
				}
				return;
			}
			const errorsContainer = document.getElementById('bp-user-processes-errors-container');
			if (errorsContainer) {
				let errorCounter = 0;
				const fixStyles = () => {
					if (errorCounter > 0) {
						main_core.Dom.style(errorsContainer, {
							margin: '10px'
						});
					} else {
						main_core.Dom.style(errorsContainer, {
							margin: '0px'
						});
					}
				};
				for (const error of errors) {
					errorCounter += 1;
					const alert = new ui_alerts.Alert({
						text: main_core.Text.encode(error.message),
						color: ui_alerts.AlertColor.DANGER,
						closeBtn: true,
						animated: true
					});
					alert.renderTo(errorsContainer);
					if (alert.getCloseBtn()) {
						// eslint-disable-next-line no-loop-func
						alert.getCloseBtn().onclick = () => {
							errorCounter -= 1;
							fixStyles();
						};
					}
				}
				fixStyles();
			}
		}

		/**
		 * Each action of the panel asks for its own thing: delegating asks for a person, the rest ask for
		 * nothing - the decision is either the item itself or made inside the pass.
		 */
		onActionPanelChanged() {
			const grid = this.getGrid();
			const actionPanel = grid?.getActionsPanel();
			if (actionPanel) {
				// the panel builds its button only once an action is chosen, and rebuilds it with the panel
				const applyButton = actionPanel.getPanel()?.querySelector(GRID_APPLY_BUTTON_SELECTOR);
				if (applyButton) {
					main_core.Dom.attr(applyButton, 'data-testid', TEST_ID.apply);
					this.#makeApplyButtonActivatable(applyButton);
				}
				const action = readPanelAction(actionPanel, this.actionPanel.actionButtonName);
				if (main_core.Type.isString(action) && action.startsWith('delegate_to')) {
					main_core.Dom.show(this.actionPanel.userWrapperElement);
				} else {
					main_core.Dom.hide(this.actionPanel.userWrapperElement);
				}
			}
		}

		/**
		 * Puts the button of the panel into the walk of the keyboard. The panel draws it as a span, so it is
		 * no stop of the keyboard and the action of a group ends at the mouse; the panel binds its own click,
		 * and an empty handler adds the role, the stop and Enter/Space to it without taking that click away.
		 *
		 * Bound once per button, and by the mark of this list: the caller runs on every change of the
		 * selection, and a second `keydown` on the same node would apply the action of the group twice. The
		 * mark `bizproc.a11y` leaves is looked at beside it, so a button the extension itself has already
		 * made activatable is left alone - but nothing rests on that name: were it to change, this list
		 * would still bind the one handler it is allowed to bind.
		 */
		#makeApplyButtonActivatable(applyButton) {
			if (this.#keyboardReadyButtons.has(applyButton) || main_core.Dom.hasClass(applyButton, A11Y_FOCUSABLE_CLASS)) {
				return;
			}
			this.#keyboardReadyButtons.add(applyButton);
			bizproc_a11y.makeActivatable(applyButton, () => {});
		}
		applyActionPanelValues() {
			const grid = this.getGrid();
			const actionsPanel = grid?.getActionsPanel();
			if (grid && actionsPanel) {
				const isApplyingForAll = actionsPanel.getForAllCheckbox()?.checked === true;
				// TODO - implement doing all tasks
				if (isApplyingForAll) {
					// the stub answers for the whole panel: an action asked about every task of the filter must
					// not quietly happen for the marked rows instead
					this.showErrors([{
						message: 'Not implemented currently'
					}]);
					return;
				}
				const action = readPanelAction(actionsPanel, this.actionPanel.actionButtonName);
				if (this.#isDecisionPending(action)) {
					notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_REQUIRED');
					return;
				}
				if (main_core.Type.isString(action)) {
					if (action.startsWith(ACTION_DECISION_PREFIX)) {
						this.#performOfferedDecision(action);
						return;
					}
					if (action === ACTION_PERFORM_GROUP) {
						if (this.#returnsSelection) {
							this.#answerWithSelection();
						} else {
							this.#performSelectedTasks();
						}
						return;
					}
					const selectedTasks = this.getRowTaskIds(grid.getRows().getSelectedIds());
					if (selectedTasks.length === 0) {
						// todo: show error?

						return;
					}
					if (action.startsWith(ACTION_SET_STATUS_PREFIX)) {
						const status = parseInt(action.split('_').pop(), 10);
						if (main_core.Type.isNumber(status) && !this.#performStatus(status)) {
							this.setTasksStatuses(selectedTasks, status);
						}
					} else if (action.startsWith('delegate_to')) {
						this.delegateTasks(selectedTasks, this.delegateToUserId);
					}
				}
			}
		}

		/** The dropdown stands on nothing: the checked tasks wait for the person to pick their answer. */
		#isDecisionPending(action) {
			return action === '' && this.#isOwnList() && !this.#returnsSelection;
		}

		/**
		 * The task of the row as a group action reads it (DTO-02). The process is not part of the server
		 * description of a task - a row of the list is a process - so the row puts its own in.
		 */
		#rememberWorkflowTask(workflow) {
			if (!workflow.task) {
				return;
			}
			this.#workflowTasks.set(workflow.workflowId, {
				...workflow.task,
				workflowId: workflow.workflowId
			});
		}

		/** The tasks the named rows stand for, in the order the rows were named. */
		getRowTaskIds(workflowIds) {
			return workflowIds.map(workflowId => this.#workflowTasks.get(workflowId)?.id).filter(taskId => main_core.Type.isNumber(taskId));
		}

		/**
		 * The tasks of the checked rows a pass can be walked by. A row whose task is not awaiting a
		 * decision of this person carries nothing to perform and stays out of the queue; the order of the
		 * rest repeats the order of the rows.
		 */
		#getSelectedPassTasks() {
			const selectedWorkflowIds = this.getGrid()?.getRows().getSelectedIds() ?? [];
			return selectedWorkflowIds.map(workflowId => this.#workflowTasks.get(workflowId)).filter(task => main_core.Type.isPlainObject(task) && task.isRunning === true);
		}

		/**
		 * Answers the pass that opened this list with the processes left marked, and closes the surface. The
		 * decision of the group is repeated by the pass itself - for the whole selection at once, without
		 * opening the form of a single task - so the list performs nothing here and only says what was
		 * chosen.
		 */
		#answerWithSelection() {
			const workflowIds = this.getGrid()?.getRows().getSelectedIds() ?? [];
			if (workflowIds.length === 0) {
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_NO_TASKS');
				return;
			}
			BX.SidePanel.Instance.postMessage(window, GROUP_SELECTION_EVENT, {
				workflowIds
			});
			BX.SidePanel.Instance.getSliderByWindow(window)?.close();
		}

		/**
		 * Starts a pass over the checked rows. A selection of one kind with the only decision is performed
		 * by it at once; any other leaves the decision to the pass itself, task by task. The list neither
		 * walks the queue nor reports how the operation ended - that is the pass.
		 */
		#performSelectedTasks() {
			// a pass keeps the form of a task on the screen, so the person already sees the one that goes on;
			// while the mechanics are still being loaded there is nothing on the screen yet, hence the flag
			if (this.#passSession !== null || this.#isPassStarting) {
				return;
			}
			const tasks = this.#getSelectedPassTasks();
			if (tasks.length === 0) {
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_NO_TASKS');
				return;
			}
			const decision = readSingleDecision(tasks);
			// a set of one kind is performed by a decision it is given, or not at all - the pass never asks
			// for one - so a set with a choice of answers is decided in the dropdown, never performed
			if (decision === null && isSingleDecisionSelection(tasks)) {
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_REQUIRED');
				return;
			}
			this.#startPass(tasks, decision);
		}

		/** Starts a pass over tasks of one kind by the answer the person picked in the dropdown. */
		#performOfferedDecision(action) {
			if (this.#passSession !== null || this.#isPassStarting) {
				return;
			}
			const tasks = this.#getSelectedPassTasks();
			const decision = readOfferedDecision(tasks, action);
			if (decision === null) {
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_REQUIRED');
				return;
			}
			this.#startPass(tasks, decision);
		}

		/**
		 * Sets a status of the panel by a pass when every checked task is of one kind, so that approving ends
		 * the way performing does: the rows leave, the counters follow and similar tasks are offered. Tasks
		 * of different kinds have no one request to repeat, and their status is set at once, as before; so is
		 * a status in the list of another person, whose tasks a pass of the reader may not perform.
		 *
		 * @returns Whether the status was taken by a pass.
		 */
		#performStatus(status) {
			if (this.#returnsSelection || !this.#isOwnList()) {
				return false;
			}
			const tasks = this.#getSelectedPassTasks();
			const selectedCount = this.getGrid()?.getRows().getSelectedIds().length ?? 0;
			const decision = tasks.length === selectedCount ? readStatusDecision(tasks, status) : null;
			if (decision === null) {
				return false;
			}
			if (this.#passSession === null && !this.#isPassStarting) {
				this.#startPass(tasks, decision);
			}
			return true;
		}

		/**
		 * Brings in the mechanics of a pass and starts one. The extension is not part of the page, so the
		 * first group action of the person waits for it; a load that failed is said out loud - a group
		 * action must never answer with silence.
		 */
		#startPass(tasks, decision, options = null) {
			this.#isPassStarting = true;
			this.#refreshPlanner.block(REFRESH_BLOCKER.pass);
			loadPerformer().then(mechanics => this.#runPass(tasks, decision, mechanics, options)).catch(error => {
				console.error(error);
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_LOAD_FAILED');
				// no pass is going on, so none is left to let the rereading go
				if (this.#passSession === null) {
					this.#refreshPlanner.unblock(REFRESH_BLOCKER.pass);
				}
			}).finally(() => {
				this.#isPassStarting = false;
			});
		}
		#runPass(tasks, decision, mechanics, options = null) {
			this.#passSession = new TaskPassSession(tasks, {
				formOpenTimeout: this.#taskFormOpenTimeout,
				groupAction: ACTION_PERFORM_GROUP,
				maxGroupSize: this.#maxGroupSize,
				hasDetailedSummary: options?.hasDetailedSummary === true
			});
			this.#passSession.run(decision).then(result => this.#finishPass(tasks, result, mechanics)).catch(response => {
				this.#reportPassFailure(response);
				this.reloadGrid();
			}).finally(() => {
				this.#passSession = null;
				this.#refreshPlanner.unblock(REFRESH_BLOCKER.pass);
			});
		}

		/**
		 * The pass reports its own result, so the list only brings the rows in line with it: the rows of
		 * the performed tasks leave at once and the grid is read anew - a task performed in the pass moves
		 * its process on, and the row has to be read again to show where it stands.
		 *
		 * A pass that performed nothing - left on the first task, or every task of it skipped - changed
		 * nothing to read: the list stays as it is.
		 *
		 * @param mechanics The exports of `bizproc.task.performer` the pass was run with - the outcome of a
		 *   task is named by them, and they are only ever on the page once a pass has asked for them.
		 */
		#finishPass(tasks, result, mechanics) {
			const performedTaskIds = new Set(result.results.filter(record => record.status === mechanics.TaskOutcomeStatus.Done).map(record => record.taskId));
			if (performedTaskIds.size === 0) {
				return;
			}
			const performedTasks = tasks.filter(task => performedTaskIds.has(task.id));
			this.#suggestionSession.onMassPerformed(similarityKeysOf(performedTasks));
			this.#hideRows(performedTasks.map(task => task.workflowId));
			this.reloadGrid();
			this.#refreshUserCounters();
		}

		/**
		 * A pass that broke off says why. A refusal of the server for a task is answered by the pass itself
		 * with an outcome record, so what reaches here is the pass breaking down: an answer of the client
		 * layer brings the messages of the server, and anything else is a failure only the console can name
		 * - the person still has to be told that the operation ended and nothing is going on any more.
		 */
		#reportPassFailure(response) {
			if (main_core.Type.isArrayFilled(response?.errors)) {
				this.showErrors(response.errors);
				return;
			}
			console.error(response);
			notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_FAILED');
		}

		/**
		 * Sets the status of the tasks in one call. The rows are read anew once the server has answered, the
		 * same way a pass ends: a push is not what the person may wait for, and without it the approved rows
		 * stayed on the screen as if nothing happened.
		 */
		setTasksStatuses(taskIds, newStatus) {
			main_core.ajax.runAction('bizproc.task.doInlineTasks', {
				data: {
					taskIds,
					newStatus
				}
			}).then(() => {
				this.reloadGrid();
				this.#refreshUserCounters();
			}, response => {
				this.showErrors(response.errors);
				this.reloadGrid();
			}).catch(error => console.error(error));
		}
		delegateTasks(taskIds, toUserId) {
			// eslint-disable-next-line promise/catch-or-return
			main_core.ajax.runComponentAction('bitrix:bizproc.user.processes', 'delegateTasks', {
				mode: 'class',
				data: {
					taskIds,
					toUserId
				}
			}).then(() => bizproc_a11y.announce(main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_TASKS_DELEGATED'))).catch(response => {
				this.showErrors(response.errors);
				this.reloadGrid();
			})
			// .then(() => this.reloadGrid())
	;
		}
		reloadGrid() {
			this.#refreshPlanner.reloadNow();
		}

		/**
		 * Holds the rereading back while the offer of similar tasks is awaited or shown. The offer is let go
		 * a turn after its dialog closes: an answer of the person starts a pass or opens the list of the set
		 * right away, and those hold the rereading back on their own.
		 */
		#holdRefreshForSuggestion(offer) {
			// a hold of its own: an offer that ends first must not let go of another one still awaited
			const hold = new RefreshHold(this.#refreshPlanner, REFRESH_BLOCKER.suggestion);
			let shownDialog = null;
			const isOfferDialog = event => {
				const container = event.getTarget()?.getPopupContainer?.();
				return main_core.Type.isDomNode(container) && container.querySelector(`.${SIMILAR_OFFER_CLASS}`) !== null;
			};
			const handleShow = event => {
				if (isOfferDialog(event)) {
					shownDialog = event.getTarget();
					hold.hold();
				}
			};
			const handleClose = event => {
				// only the dialog this offer has seen shown lets it go: the closing of a dialog shown before
				// the offer began is no answer to it
				if (shownDialog !== null && event.getTarget() === shownDialog && isOfferDialog(event)) {
					shownDialog = null;
					setTimeout(() => hold.release(), 0);
				}
			};
			main_core_events.EventEmitter.subscribe(POPUP_SHOW_EVENT, handleShow);
			main_core_events.EventEmitter.subscribe(POPUP_CLOSE_EVENT, handleClose);
			offer.finally(() => {
				main_core_events.EventEmitter.unsubscribe(POPUP_SHOW_EVENT, handleShow);
				main_core_events.EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, handleClose);
				hold.release();
			}).catch(error => console.error(error));
		}
		doTask(props) {
			this.#hideRow(props.workflowId);
			// a hold per call: the answer to one decision must not let go of another still awaited
			const decisionHold = new RefreshHold(this.#refreshPlanner, REFRESH_BLOCKER.decision);
			main_core.ajax.runAction('bizproc.task.do', {
				data: props
			}).then(() => {
				if (props.taskName) {
					ui_notification.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_TASK_TOUCHED', {
							'#TASK_NAME#': main_core.Text.encode(props.taskName)
						})
					});
				}

				// the decision of a row goes without a form, so it carries no file and is repeatable as it is
				this.#holdRefreshForSuggestion(this.#suggestionSession.onDecisionFromRow(props.workflowId, {
					taskRequest: props.taskRequest,
					hasFileFields: false
				}, true));
				// the row of the decision is off the screen, and a mark on it no longer holds the rereading
				this.#syncMarkedRowsBlocker();
				// let go only after the offer of the decision has taken hold of the rereading itself
				decisionHold.release();
			}).catch(response => {
				this.showErrors(response.errors);
				this.#showRow(props.workflowId);
				this.#suggestionSession.onDecisionFromRow(props.workflowId, null, false);
				this.#syncMarkedRowsBlocker();
				decisionHold.release();
			});
		}
		removeWorkflow(workflowId) {
			if (!this.#shownMobilePopup && this.#workflowTasks.has(workflowId)) {
				const mobile = new BX.UI.MobilePromoter({
					title: main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_TITLE'),
					content: this.getPopupContent(),
					position: {
						right: 30,
						bottom: 30
					},
					qrContent: this.#appLink,
					analytics: {
						c_section: 'bizproc'
					}
				});
				mobile.show();
				BX.userOptions.save('bizproc.user.processes', 'mobile_promotion_popup', 'shown_popup', 'Y', false);
				this.#shownMobilePopup = true;
			}
			this.#hideRow(workflowId, true);
			this.#workflowRows.deleteRenderer(workflowId);
			this.#workflowTasks.delete(workflowId);
			this.#rowCounters.delete(workflowId);
			this.#refreshGroupCounters();
		}
		getPopupContent() {
			return main_core.Tag.render`
			<div class="ui-mobile-promoter__content-wrapper">
				<ul class="ui-mobile-promoter__popup-list">
					<li class="ui-mobile-promoter__popup-list-item">
						${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_DO_PROCESS')}
					</li>
					<li class="ui-mobile-promoter__popup-list-item">
						${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_REACT')}
					</li>
					<li class="ui-mobile-promoter__popup-list-item">
						${main_core.Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_CONTROL')}
					</li>
				</ul>
				<div class="ui-mobile-promoter__popup-desc">${main_core.Loc.getMessage('UI_MOBILE_PROMOTER_DESC')}</div>
				<div class="ui-mobile-promoter__popup-info">${main_core.Loc.getMessage('UI_MOBILE_PROMOTER_INFO')}</div>
			</div>
		`;
		}
		getGrid() {
			if (this.gridId) {
				return BX.Main.gridManager?.getInstanceById(this.gridId);
			}

			// eslint-disable-next-line no-console
			console.warn('Grid not found');
			return null;
		}

		/**
		 * Whether the row of a process on the screen is marked. The grid keeps the rows it read until the next
		 * redraw, a row already taken off the screen among them, so only a row still in the page counts.
		 */
		#isDrawnRowSelected(id) {
			const row = this.getGrid()?.getRows().getById(id);
			return Boolean(row?.getNode()?.isConnected && row.isSelected());
		}

		/**
		 * Marks the row of a process drawn anew. The set of the marked processes stays what it was, so the
		 * grid is only brought to count it again - no selection event is due.
		 */
		#selectDrawnRow(id) {
			const grid = this.getGrid();
			const row = grid?.getRows().getById(id);
			if (!row) {
				return;
			}
			row.select();
			grid.updateCounterSelected();
			grid.adjustCheckAllCheckboxes();
		}
		#hideRow(id, remove = false) {
			const grid = this.getGrid();
			const row = grid?.getRows().getById(id);
			if (row) {
				row.hide();
				if (remove) {
					main_core.Dom.remove(row.getNode());
				}
				this.#showStubOnEmptyGrid(grid);
			}
		}

		/**
		 * Hides several rows at once. Whether anything is left on the screen is a question about the grid
		 * and not about a row, so it is asked once after the last row and not on every one of them: the
		 * count of shown rows walks all the rows of the grid.
		 */
		#hideRows(ids) {
			const grid = this.getGrid();
			if (!grid) {
				return;
			}
			ids.forEach(id => grid.getRows().getById(id)?.hide());
			this.#showStubOnEmptyGrid(grid);
		}
		#showStubOnEmptyGrid(grid) {
			if (grid.getRows().getCountDisplayed() === 0) {
				grid.getRealtime().showStub();
			}
		}
		#showRow(id) {
			const row = this.getGrid()?.getRows().getById(id);
			if (row) {
				row.show();
				main_core.Dom.addClass(row.getNode(), 'main-ui-grid-show-new-row');
				main_core.Event.bind(row.getNode(), 'animationend', event => {
					if (event.animationName === 'showNewRow') {
						main_core.Dom.removeClass(row.getNode(), 'main-ui-grid-show-new-row');
					}
				});
			}
		}
	}

	exports.UserProcesses = UserProcesses;

})(this.BX.Bizproc.Component = this.BX.Bizproc.Component || {}, BX, BX.Event, BX.UI, BX.UI, BX.UI.EntitySelector, BX.Main, BX.Bizproc.A11y, BX.Bizproc, BX.Bizproc, BX.Bizproc, BX.UI, BX.UI.System.Label, BX.UI.System.Typography, BX.Bizproc.Workflow, BX.Bizproc.Workflow.Faces, BX.Bizproc.Workflow.Result, BX.UI.Notification);
//# sourceMappingURL=script.js.map
