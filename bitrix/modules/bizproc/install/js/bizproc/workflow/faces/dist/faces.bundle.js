/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, bizproc_workflow_faces_summary, main_core, ui_imageStackSteps, ui_system_typography, main_date, ui_avatar, ui_iconSet_api_core) {
	'use strict';

	const MIN_STEPS_COUNT = 3;
	const AVATAR_SIZE = 28;
	const STEP_ICON_SIZE = 32;
	const STATUS_ICON_SIZE = 16;
	const AUTO_DECISION_ICON_SIZE = 12;
	const DURATION_FORMAT = [['s', 'sdiff'], ['i', 'idiff'], ['H', 'Hdiff'], ['d', 'ddiff'], ['m', 'mdiff'], ['Y', 'Ydiff']];
	// a running step counts its time on the page for an hour, as the legacy queue does
	const REALTIME_BOUNDARY = 60 * 60;
	const STACK_STATUS_ICONS = {
		success: {
			icon: ui_iconSet_api_core.Solid.CIRCLE_CHECK,
			tone: 'success'
		},
		wait: {
			icon: ui_iconSet_api_core.Solid.CLOCK,
			tone: 'wait'
		},
		'not-success': {
			icon: ui_iconSet_api_core.Solid.CIRCLE_CROSS,
			tone: 'cancel'
		}
	};

	// the test id of the mark of the legacy queue, kept for the tests relying on it
	const AUTO_DECISION_MARK_TESTID = 'ui-image-stack-steps-user-badge';

	// the queue of the participants in the Air design: avatars and icons of ui instead of ui.image-stack-steps
	class AirFacesView {
		#data;
		#showArrow;
		#root = null;
		#realtimeFooters = [];
		#timer = null;
		constructor(data, options = {}) {
			this.#data = data;
			this.#showArrow = options?.showArrow === true;
		}
		render() {
			if (!this.#root) {
				this.#root = main_core.Tag.render`<div class="bp-workflow-faces-steps --air"></div>`;
				this.#fill();
			}
			return this.#root;
		}
		update(data) {
			this.#data = data;
			if (this.#root) {
				this.#stopTimer();
				main_core.Dom.clean(this.#root);
				this.#fill();
			}
		}
		destroy() {
			this.#stopTimer();
			main_core.Dom.remove(this.#root);
			this.#root = null;
			this.#data = null;
		}
		#fill() {
			const list = main_core.Tag.render`<div class="bp-workflow-faces-steps__list"></div>`;
			const steps = this.#data.steps.map(step => this.#renderStep(step));
			while (steps.length < MIN_STEPS_COUNT) {
				steps.push(this.#renderStubStep());
			}
			const progressBox = this.#data.progressBox;
			if (progressBox && progressBox.progressTasksCount > 0) {
				const firstTrack = steps[0].querySelector('.bp-workflow-faces-step__track');
				main_core.Dom.append(this.#renderProgressBox(progressBox.text), firstTrack);
			}
			steps.forEach(step => main_core.Dom.append(step, list));
			main_core.Dom.append(list, this.#root);
			if (this.#showArrow) {
				main_core.Dom.append(this.#renderArrow(), this.#root);
			}
			this.#startTimer();
		}
		#renderStep(data) {
			const step = main_core.Tag.render`
			<div class="bp-workflow-faces-step" data-step-id="${main_core.Text.encode(data.id)}">
				<div class="bp-workflow-faces-step__track"></div>
			</div>
		`;
			const name = main_core.Type.isString(data.name) ? data.name : '';
			const header = ui_system_typography.Text.render(name, {
				tag: 'div',
				size: '2xs',
				align: 'center',
				wrap: 'truncate',
				className: 'bp-workflow-faces-step__header'
			});
			main_core.Dom.attr(header, 'title', name);
			main_core.Dom.prepend(header, step);
			main_core.Dom.append(this.#renderStack(data), step.querySelector('.bp-workflow-faces-step__track'));
			main_core.Dom.append(this.#renderFooter(data), step);
			return step;
		}
		#renderStack(data) {
			const avatars = this.#getAvatars(data.avatarsData);
			if (!main_core.Type.isArrayFilled(avatars)) {
				return this.#renderStepIcon(this.#getStepIcon(data));
			}
			const stack = main_core.Tag.render`<div class="bp-workflow-faces-step__stack"></div>`;
			avatars.forEach(avatar => main_core.Dom.append(avatar, stack));
			const status = STACK_STATUS_ICONS[data.status];
			if (status) {
				const badge = main_core.Tag.render`<div class="bp-workflow-faces-step__status --${status.tone}"></div>`;
				main_core.Dom.append(new ui_iconSet_api_core.Icon({
					icon: status.icon,
					size: STATUS_ICON_SIZE
				}).render(), badge);
				main_core.Dom.append(badge, stack);
			}
			return stack;
		}
		#getAvatars(avatarsData) {
			if (!main_core.Type.isArrayFilled(avatarsData)) {
				return [];
			}
			return avatarsData.filter(avatar => main_core.Text.toInteger(avatar.id) > 0).map(avatar => {
				const url = encodeURI(String(avatar.avatarUrl || ''));
				const node = new ui_avatar.AvatarRound({
					size: AVATAR_SIZE,
					userpicPath: url
				}).getContainer();
				main_core.Dom.addClass(node, 'bp-workflow-faces-step__avatar');
				// the tooltip of the platform shows the user, as on the legacy queue
				main_core.Dom.attr(node, 'bx-tooltip-user-id', main_core.Text.toInteger(avatar.id));
				const mark = this.#renderAutoDecisionMark(avatar.autoDecision);
				if (mark) {
					main_core.Dom.append(mark, node);
				}
				return node;
			});
		}
		#renderAutoDecisionMark(autoDecision) {
			let title = null;
			switch (autoDecision) {
				case 'yes':
					title = main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_AUTO_APPROVED');
					break;
				case 'no':
					title = main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_AUTO_REJECTED');
					break;
				default:
					return null;
			}
			if (!main_core.Type.isStringFilled(title)) {
				return null;
			}
			const mark = main_core.Tag.render`
			<div
				class="bp-workflow-faces-step__auto-decision"
				role="img"
				title="${main_core.Text.encode(title)}"
				aria-label="${main_core.Text.encode(title)}"
				data-testid="${AUTO_DECISION_MARK_TESTID}"
			></div>
		`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Solid.ROBOT,
				size: AUTO_DECISION_ICON_SIZE
			}).render(), mark);
			return mark;
		}
		#getStepIcon(data) {
			switch (data.id) {
				case 'completed':
					return data.success ? {
						icon: ui_iconSet_api_core.Solid.CIRCLE_CHECK,
						tone: 'success'
					} : {
						icon: ui_iconSet_api_core.Solid.CIRCLE_CROSS,
						tone: 'cancel'
					};
				case 'running':
					return {
						icon: ui_iconSet_api_core.Solid.CLOCK,
						tone: 'wait'
					};
				case 'done':
					return {
						icon: ui_iconSet_api_core.Solid.CIRCLE_CHECK,
						tone: 'success'
					};
				default:
					return {
						icon: ui_iconSet_api_core.Outline.BUSINESS_PROCESS,
						tone: 'neutral'
					};
			}
		}
		#renderStepIcon({
			icon,
			tone
		}) {
			const node = main_core.Tag.render`<div class="bp-workflow-faces-step__icon --${tone}"></div>`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon,
				size: STEP_ICON_SIZE
			}).render(), node);
			return node;
		}
		#renderFooter(data) {
			const isRunning = data.id === 'running';
			const isDuration = main_core.Type.isNumber(data.duration) && data.duration > 0 || isRunning;
			const duration = main_core.Text.toInteger(data.duration);
			const text = isDuration ? this.#formatDuration(duration) : String(data.duration);
			const footer = ui_system_typography.Text.render(text, {
				tag: 'div',
				size: '2xs',
				align: 'center',
				wrap: 'truncate',
				className: 'bp-workflow-faces-step__footer'
			});
			if (isRunning) {
				this.#realtimeFooters.push({
					node: footer,
					duration,
					elapsed: 0
				});
			}
			return footer;
		}
		#formatDuration(seconds) {
			return main_date.DateTimeFormat.format(DURATION_FORMAT, 0, seconds);
		}
		#renderStubStep() {
			return main_core.Tag.render`
			<div class="bp-workflow-faces-step --stub" aria-hidden="true">
				<div class="bp-workflow-faces-step__stub-text"></div>
				<div class="bp-workflow-faces-step__track">
					<div class="bp-workflow-faces-step__stub-image"></div>
				</div>
				<div class="bp-workflow-faces-step__stub-text"></div>
			</div>
		`;
		}
		#renderProgressBox(title) {
			const node = main_core.Tag.render`
			<div class="bp-workflow-faces-step__progress" title="${main_core.Text.encode(String(title ?? ''))}"></div>
		`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.MORE_M,
				size: STATUS_ICON_SIZE
			}).render(), node);
			return node;
		}
		#renderArrow() {
			const node = main_core.Tag.render`<div class="bp-workflow-faces-steps__arrow" aria-hidden="true"></div>`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CHEVRON_RIGHT_L,
				size: 20
			}).render(), node);
			return node;
		}
		#startTimer() {
			if (!main_core.Type.isArrayFilled(this.#realtimeFooters)) {
				return;
			}
			const startTime = Math.floor(Date.now() / 1000);
			this.#timer = setInterval(() => {
				const elapsed = Math.floor(Date.now() / 1000) - startTime;
				const counting = this.#realtimeFooters.filter(footer => footer.duration + footer.elapsed < REALTIME_BOUNDARY);
				for (const footer of counting) {
					footer.elapsed = elapsed;
					footer.node.textContent = this.#formatDuration(footer.duration + elapsed);
				}
				if (counting.length === 0) {
					this.#stopTimer();
				}
			}, 1000);
		}
		#stopTimer() {
			if (this.#timer) {
				clearInterval(this.#timer);
				this.#timer = null;
			}
			this.#realtimeFooters = [];
		}
	}

	function workflowFacesDataValidator(data) {
		if (!main_core.Type.isPlainObject(data)) {
			return false;
		}
		if (!main_core.Type.isStringFilled(data.workflowId)) {
			return false;
		}
		if (!main_core.Type.isDomNode(data.target)) {
			return false;
		}
		if (!main_core.Type.isNil(data.targetUserId) && (!main_core.Type.isInteger(data.targetUserId) || data.targetUserId <= 0)) {
			return false;
		}
		return validateFacesData(data.data);
	}
	function validateFacesData(data) {
		if (!main_core.Type.isPlainObject(data)) {
			return false;
		}
		if (!main_core.Type.isArrayFilled(data.steps)) {
			return false;
		}
		for (const step of data.steps) {
			if (!main_core.Type.isStringFilled(step.id) || !main_core.Type.isString(step.name) || !main_core.Type.isArray(step.avatars)) {
				return false;
			}
			const duration = step.duration;
			if (!main_core.Type.isString(duration) && (!main_core.Type.isNumber(duration) || duration < 0)) {
				return false;
			}
		}
		return true;
	}

	class WorkflowFaces {
		#target;
		#data = {};
		#showArrow = false;
		#showTimeStep = false;
		#workflowId;
		#targetUserId;
		#stack;
		#useAirDesign = false;
		#airView = null;
		#unsubscribePushCallback = null;
		#node;
		#timelineNode;
		#errorNode;
		constructor(data) {
			if (!workflowFacesDataValidator(data)) {
				throw new TypeError('Bizproc.Workflow.Faces: data must be correct plain object');
			}
			this.#workflowId = data.workflowId;
			this.#target = data.target;
			this.#targetUserId = data.targetUserId || 0;
			this.#data = data.data;
			if (main_core.Type.isBoolean(data.showArrow)) {
				this.#showArrow = data.showArrow;
			}
			if (main_core.Type.isBoolean(data.showTimeStep)) {
				this.#showTimeStep = data.showTimeStep;
			}
			this.#useAirDesign = data.useAirDesign === true;
			if (this.#useAirDesign) {
				this.#airView = new AirFacesView(this.#data, {
					showArrow: this.#showArrow
				});
			} else {
				this.#initStack();
			}
			if (data.subscribeToPushes && !data.isWorkflowFinished) {
				this.#subscribeToPushes();
			}
		}
		#initStack() {
			this.#stack = new ui_imageStackSteps.ImageStackSteps({
				steps: this.#getStackSteps()
			});
		}
		#getStackSteps() {
			const steps = [];
			this.#data.steps.forEach(stepData => {
				steps.push(this.#createStep(stepData));
			});
			if (steps.length < 3) {
				for (let i = steps.length; i < 3; i++) {
					steps.push(this.#getStubStep());
				}
			}
			if (this.#data.progressBox && this.#data.progressBox.progressTasksCount > 0) {
				steps[0].progressBox = {
					title: this.#data.progressBox.text
				};
			}
			return steps.map((step, index) => ({
				...step,
				id: `step-${index}`
			}));
		}
		#createStep(data) {
			return {
				id: data.id,
				header: {
					type: ui_imageStackSteps.headerTypeEnum.TEXT,
					data: {
						text: data.name
					}
				},
				stack: this.#getStack(data),
				footer: this.#getFooter(data),
				styles: {
					minWidth: 75
				}
			};
		}
		#getStack(data) {
			const userStack = this.#getUserStack(data);
			if (userStack) {
				return userStack;
			}
			return this.#getIconStack(data);
		}
		#getUserStack(data) {
			const images = this.#getStackUserImages(data.avatarsData);
			if (main_core.Type.isArrayFilled(images)) {
				const stack = {
					images
				};
				let status = null;
				switch (data.status) {
					case 'wait':
						status = ui_imageStackSteps.stackStatusEnum.WAIT;
						break;
					case 'success':
						status = ui_imageStackSteps.stackStatusEnum.OK;
						break;
					case 'not-success':
						status = ui_imageStackSteps.stackStatusEnum.CANCEL;
						break;
					default:
						status = null;
				}
				if (status) {
					stack.status = {
						type: status
					};
				}
				return stack;
			}
			return null;
		}
		#getStackUserImages(avatars) {
			const images = [];
			if (main_core.Type.isArrayFilled(avatars)) {
				avatars.forEach(avatar => {
					const userId = main_core.Text.toInteger(avatar.id);
					if (userId > 0) {
						const imageData = {
							userId,
							src: String(avatar.avatarUrl || '')
						};
						const badge = this.#getAutoDecisionBadge(avatar.autoDecision);
						if (badge) {
							imageData.badge = badge;
						}
						images.push({
							type: ui_imageStackSteps.imageTypeEnum.USER,
							data: imageData
						});
					}
				});
			}
			return images;
		}
		#getAutoDecisionBadge(autoDecision) {
			let title = null;
			switch (autoDecision) {
				case 'yes':
					title = main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_AUTO_APPROVED');
					break;
				case 'no':
					title = main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_AUTO_REJECTED');
					break;
				default:
					return null;
			}
			return main_core.Type.isStringFilled(title) ? {
				icon: 's-robot',
				title
			} : null;
		}
		#getIconStack(data) {
			let icon = null;
			let color = null;
			switch (data.id) {
				case 'completed':
					icon = data.success ? 'circle-check' : 'cross-circle-60';
					color = data.success ? 'var(--ui-color-primary-alt)' : 'var(--ui-color-base-35)';
					break;
				case 'running':
					icon = 'black-clock';
					color = 'var(--ui-color-palette-blue-60)';
					break;
				case 'done':
					icon = 'circle-check';
					color = 'var(--ui-color-primary-alt)';
					break;
				default:
					icon = 'bp';
					color = 'var(--ui-color-palette-gray-20)';
			}
			return {
				images: [{
					type: ui_imageStackSteps.imageTypeEnum.ICON,
					data: {
						icon,
						color
					}
				}]
			};
		}
		#getFooter(data) {
			if (main_core.Type.isNumber(data.duration) && data.duration > 0 || data.id === 'running') {
				return {
					type: ui_imageStackSteps.footerTypeEnum.DURATION,
					data: {
						duration: main_core.Text.toInteger(data.duration),
						realtime: data.id === 'running'
					}
				};
			}
			return {
				type: ui_imageStackSteps.footerTypeEnum.TEXT,
				data: {
					text: String(data.duration)
				}
			};
		}
		#getStubStep() {
			return {
				id: 'stub',
				header: {
					type: ui_imageStackSteps.headerTypeEnum.STUB
				},
				stack: {
					images: [{
						type: ui_imageStackSteps.imageTypeEnum.USER_STUB
					}]
				},
				footer: {
					type: ui_imageStackSteps.footerTypeEnum.STUB
				},
				styles: {
					minWidth: 75
				}
			};
		}
		#subscribeToPushes() {
			if (BX.PULL) {
				this.#unsubscribePushCallback = BX.PULL.subscribe({
					moduleId: 'bizproc',
					command: 'workflow',
					callback: this.#onWorkflowPush.bind(this)
				});
			}
		}
		#onWorkflowPush(params) {
			if (params && params.eventName === 'UPDATED' && main_core.Type.isArrayFilled(params.items)) {
				for (const item of params.items) {
					if (String(item.id) === this.#workflowId) {
						this.#loadWorkflowFaces();
						return;
					}
				}
			}
		}
		#loadWorkflowFaces() {
			if (this.#target && main_core.Type.isDomNode(this.#target) && this.#target.clientHeight > 0) {
				main_core.ajax.runAction('bizproc.workflow.faces.load', {
					data: {
						workflowId: this.#workflowId,
						runningTaskId: this.#getRunningTaskId(),
						userId: this.#targetUserId
					}
				}).then(({
					data
				}) => {
					if (main_core.Type.isDomNode(this.#errorNode)) {
						main_core.Dom.replace(this.#errorNode, this.#node);
						this.#errorNode = null;
					}
					this.updateData(data);
				}).catch(({
					errors
				}) => {
					if (main_core.Type.isArrayFilled(errors)) {
						const firstError = errors.pop();
						if (firstError.code === 'ACCESS_DENIED') {
							main_core.Dom.replace(this.#node, this.#renderError(firstError.message));
							this.errorMessage = firstError.message;
						}
					}
				});
			}
		}
		#getRunningTaskId() {
			const runningStep = this.#data.steps.find(step => step.id === 'running');
			if (runningStep) {
				return runningStep.taskId;
			}
			return 0;
		}
		#unsubscribeToPushes() {
			if (main_core.Type.isFunction(this.#unsubscribePushCallback)) {
				this.#unsubscribePushCallback();
				this.#unsubscribePushCallback = null;
			}
		}
		render() {
			if (this.#node) {
				return;
			}
			if (this.#useAirDesign) {
				this.#node = main_core.Tag.render`<div class="bp-workflow-faces --air"></div>`;
				main_core.Dom.append(this.#node, this.#target);
				main_core.Dom.append(this.#airView.render(), this.#node);
			} else {
				this.#node = main_core.Tag.render`<div class="bp-workflow-faces"></div>`;
				main_core.Dom.append(this.#node, this.#target);
				this.#stack.renderTo(this.#node);
				if (this.#showArrow) {
					main_core.Dom.append(main_core.Tag.render`<div class="bp-workflow-faces-arrow"></div>`, this.#node);
				}
			}
			if (this.#showTimeStep && this.#data.timeStep) {
				main_core.Dom.append(this.#renderTimeline(), this.#node);
			}
		}
		updateData(data) {
			const facesData = {
				steps: data.steps,
				progressBox: data.progressBox,
				timeStep: data.timeStep
			};
			if (!validateFacesData(facesData)) {
				return;
			}
			this.#data = facesData;
			if (this.#useAirDesign) {
				this.#airView.update(facesData);
			} else {
				this.#getStackSteps().forEach(step => {
					this.#stack.updateStep(step, step.id);
				});
			}
			if (data.isWorkflowFinished) {
				this.#unsubscribeToPushes();
				if (this.#showTimeStep) {
					main_core.Dom.replace(this.#timelineNode, this.#renderTimeline());
				}
			}
		}
		#renderTimeline() {
			const timeline = new bizproc_workflow_faces_summary.Summary({
				workflowId: this.#workflowId,
				data: this.#data.timeStep,
				useAirDesign: this.#useAirDesign
			});
			this.#timelineNode = timeline.render();
			return this.#timelineNode;
		}
		#renderError(message) {
			if (this.#useAirDesign) {
				this.#errorNode = main_core.Tag.render`<div class="bp-workflow-faces --air"></div>`;
				main_core.Dom.append(ui_system_typography.Text.render(message, {
					tag: 'div',
					size: 'xs',
					align: 'center',
					className: 'bp-workflow-faces__error-message'
				}), this.#errorNode);
				return this.#errorNode;
			}
			this.#errorNode = main_core.Tag.render`
			<div class="bp-workflow-faces">
				<span class="bp-workflow-faces-error-message">
					${main_core.Text.encode(message)}
				</span>
			</div>
		`;
			return this.#errorNode;
		}
		destroy() {
			this.#unsubscribeToPushes();
			if (this.#useAirDesign) {
				this.#airView.destroy();
				this.#airView = null;
			} else {
				this.#stack.destroy();
				this.#stack = null;
			}
			this.#target = null;
			this.#data = null;
			this.#workflowId = null;
			main_core.Dom.clean(this.#timelineNode);
			this.#timelineNode = null;
		}
	}

	exports.WorkflowFaces = WorkflowFaces;

})(this.BX.Bizproc.Workflow = this.BX.Bizproc.Workflow || {}, BX.Bizproc.Workflow.Faces, BX, BX.UI, BX.UI.System.Typography, BX.Main, BX.UI, BX.UI.IconSet);
//# sourceMappingURL=faces.bundle.js.map
