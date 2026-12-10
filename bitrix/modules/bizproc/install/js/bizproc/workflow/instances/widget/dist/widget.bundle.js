/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
this.BX.Bizproc.Workflow = this.BX.Bizproc.Workflow || {};
(function (exports, main_core, main_popup, ui_imageStackSteps, ui_label, main_date, bizproc_a11y) {
	'use strict';

	/**
	 * The components of ui the Air widget is drawn with. Their extensions are not imported: the widget is drawn
	 * without the Air view on most of its pages, which would pay for them on every load. A page with the Air view
	 * loads them along with the widget, so the load answers without a request.
	 */

	const MAX_AVATARS = 3;
	const AVATAR_SIZE = 28;
	const AUTO_RUN_ICON_SIZE = 20;
	function loadAirWidgetViews() {
		// each extension is asked for apart: the exports of several are merged into one object, where a name of
		// the shared namespace BX.UI could shadow another
		return Promise.all([main_core.Runtime.loadExtension('ui.avatar'), main_core.Runtime.loadExtension('ui.icon-set.api.core'), main_core.Runtime.loadExtension('ui.system.typography'), main_core.Runtime.loadExtension('ui.icon-set.outline', 'ui.tooltip')]).then(([avatar, iconSet, typography]) => ({
			AvatarRound: avatar.AvatarRound,
			Icon: iconSet.Icon,
			Outline: iconSet.Outline,
			TypographyText: typography.Text
		}));
	}

	// «В работе» in the Air design: avatars of ui instead of ui.image-stack-steps, the legacy caption under them
	function renderAirStack(users, captionText, ui) {
		const stack = main_core.Tag.render`<div class="bp-workflow-instances-widget__stack"></div>`;
		users.slice(0, MAX_AVATARS).forEach(user => {
			main_core.Dom.append(renderUser(user, ui), stack);
		});
		const caption = ui.TypographyText.render(captionText, {
			tag: 'span',
			size: 'xs',
			className: 'bp-workflow-instances-widget__caption'
		});
		return [stack, caption];
	}
	function renderAirEmpty(text, ui) {
		return ui.TypographyText.render(text, {
			tag: 'div',
			size: 'sm',
			className: 'bp-workflow-instances-widget__empty'
		});
	}
	function renderUser(user, ui) {
		const userId = main_core.Text.toInteger(user.id);
		if (userId <= 0) {
			// a process started automatically has no author to show
			const node = main_core.Tag.render`<div class="bp-workflow-instances-widget__auto-run"></div>`;
			main_core.Dom.append(new ui.Icon({
				icon: ui.Outline.BUSINESS_PROCESS,
				size: AUTO_RUN_ICON_SIZE
			}).render(), node);
			return node;
		}
		const node = new ui.AvatarRound({
			size: AVATAR_SIZE,
			userpicPath: String(user.avatarUrl || '')
		}).getContainer();
		main_core.Dom.addClass(node, 'bp-workflow-instances-widget__avatar');
		// the tooltip of the platform shows the user, as on the legacy stack
		main_core.Dom.attr(node, 'bx-tooltip-user-id', userId);
		return node;
	}

	const defaulFormatDuration = [['s', 'sdiff'], ['i', 'idiff'], ['H', 'Hdiff'], ['d', 'ddiff'], ['m', 'mdiff'], ['Y', 'Ydiff']];
	const autoRunIconType = {
		type: ui_imageStackSteps.imageTypeEnum.ICON,
		data: {
			icon: 'business-process-1',
			color: 'var(--ui-color-base-10)'
		}
	};
	class Widget {
		#params;
		#useAirDesign = false;
		#stack;
		#popupInstance;
		#popupListNode;
		#listSkeleton;
		#offset = 0;
		constructor(params, options = {}) {
			this.#params = params;
			this.#useAirDesign = options?.useAirDesign === true;
			if (!this.#useAirDesign) {
				this.#initStack();
			}
		}
		static renderTo(node, options = {}) {
			const instance = new Widget(JSON.parse(node.dataset.widget), options);
			main_core.Dom.replace(node, instance.render());
		}
		#initStack() {
			this.#stack = new ui_imageStackSteps.ImageStackSteps({
				steps: [{
					id: 'basis',
					stack: {
						images: main_core.Type.isArrayFilled(this.#params.users) ? this.#getStackUserImages(this.#params.users, this.#params.allCount) : this.#getEmptyStackImages()
					},
					footer: {
						type: ui_imageStackSteps.footerTypeEnum.TEXT,
						data: {
							text: this.#getStackText(this.#params.allCount)
						},
						styles: {
							maxWidth: 90
						}
					},
					styles: {
						minWidth: 90
					}
				}]
			});
		}
		#getStackText(counter) {
			if (counter < 1) {
				return main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_LIST_EMPTY');
			}
			return main_core.Loc.getMessagePlural('BIZPROC_JS_WORKFLOW_INST_WIDGET_LIST', counter, {
				'#COUNT#': counter < 100 ? counter : '99+'
			});
		}
		#getStackUserImages(avatars, allCount) {
			const images = [];
			avatars.forEach(avatar => {
				const userId = main_core.Text.toInteger(avatar.id);
				if (userId > 0) {
					images.push({
						type: ui_imageStackSteps.imageTypeEnum.USER,
						data: {
							userId,
							src: String(avatar.avatarUrl || '')
						}
					});
				} else {
					images.push(autoRunIconType);
				}
			});
			if (allCount > 3) {
				const mixed = images.slice(0, 2);
				mixed.push({
					type: ui_imageStackSteps.imageTypeEnum.COUNTER,
					data: {
						text: `+${allCount - 2}`
					}
				});
				return mixed;
			}
			return images;
		}
		#getEmptyStackImages(fill, length = 3) {
			return Array.from({
				length
			}).fill(fill ?? {
				type: ui_imageStackSteps.imageTypeEnum.USER_STUB
			});
		}
		render() {
			const isEmpty = this.#params.allCount < 1;
			const node = main_core.Tag.render`
			<div
				class="bp-workflow-instances-widget ${isEmpty ? '--empty' : ''}"
				data-testid="bizproc-instances-widget"
			></div>
		`;
			if (this.#useAirDesign) {
				this.#renderAir(node, isEmpty);
			} else {
				this.#stack.renderTo(node);
			}
			if (!isEmpty) {
				main_core.Dom.attr(node, {
					'aria-label': this.#getStackText(this.#params.allCount),
					'aria-haspopup': 'dialog'
				});
				bizproc_a11y.makeActivatable(node, this.#handleClick.bind(this));
			}
			return node;
		}

		// the components of ui are loaded on demand, so the content is drawn into the node once they are there
		#renderAir(node, isEmpty) {
			main_core.Dom.addClass(node, '--air');
			loadAirWidgetViews().then(ui => {
				if (isEmpty) {
					main_core.Dom.append(renderAirEmpty(this.#getStackText(this.#params.allCount), ui), node);
					return;
				}
				const users = main_core.Type.isArrayFilled(this.#params.users) ? this.#params.users : [];
				const caption = this.#getStackText(this.#params.allCount);
				renderAirStack(users, caption, ui).forEach(part => main_core.Dom.append(part, node));
			}).catch(error => console.error(error));
		}
		#handleClick(event) {
			if (!this.#popupInstance) {
				this.#popupInstance = new main_popup.Popup({
					autoHide: true,
					width: 305,
					minHeight: 342,
					animation: 'fading-slide',
					content: this.#getPopupContent(),
					bindElement: event.target,
					padding: 0,
					borderRadius: '12px',
					role: 'dialog',
					ariaLabel: main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_TITLE'),
					// the portal accessibility settings can be off, so both options are passed explicitly
					closeByEsc: true,
					focusTrap: true
				});
			}
			this.#popupInstance.toggle();
		}
		#getPopupContent() {
			this.#listSkeleton = this.#renderListSkeleton();
			this.#popupListNode = main_core.Tag.render`<div class="bizproc-workflow-instances-popup-list">${this.#listSkeleton}</div>`;
			this.#loadList();
			return main_core.Tag.render`
			<div class="bizproc-workflow-instances-popup-content">
				<div class="bizproc-workflow-instances-popup-title">${main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_TITLE')}</div>
				<div class="bizproc-workflow-instances-popup-text">
					${main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_TEXT_P1')}
					<br>
					${main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_TEXT_P2')}
				</div>
				<div class="bizproc-workflow-instances-popup-heads">
					<div class="bizproc-workflow-instances-popup-heads-item">
						${main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_AUTHOR')}
					</div>
					<div class="bizproc-workflow-instances-popup-heads-item">
						${main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_IN_PROGRESS_MSGVER_1')}
					</div>
					<div class="bizproc-workflow-instances-popup-heads-item">
						${main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_INST_WIDGET_POPUP_TIME')}
					</div>
				</div>
				${this.#popupListNode}
			</div>
		`;
		}
		#renderListSkeleton() {
			let i = 0;
			let opacity = 1.15;
			const target = main_core.Tag.render`<div class="bizproc-workflow-instances-popup-list-page"></div>`;
			while (i < 5) {
				++i;
				opacity -= 0.15;
				const facesNode = this.#renderListItemFaces();
				const label = new ui_label.Label({
					color: ui_label.LabelColor.DEFAULT,
					size: ui_label.LabelSize.SM,
					fill: true,
					customClass: 'bizproc-workflow-instances-popup-list-item-time-skeleton'
				});
				const node = main_core.Tag.render`
				<div class="bizproc-workflow-instances-popup-list-item" style="opacity: ${opacity}">
					${facesNode}
					<div class="bizproc-workflow-instances-popup-list-item-time">${label.render()}</div>
				</div>
			`;
				main_core.Dom.append(node, target);
			}
			return target;
		}
		#renderListPage(list) {
			const pageNode = main_core.Tag.render`<div class="bizproc-workflow-instances-popup-list-page"></div>`;
			list.forEach(item => {
				const steps = item.steps;
				const facesNode = this.#renderListItemFaces(steps.at(0)?.avatarsData, steps.find(step => step.id === 'running')?.avatarsData);
				const label = new ui_label.Label({
					text: this.#formatDuration(item.timeStep.duration),
					color: ui_label.LabelColor.LIGHT_BLUE,
					size: ui_label.LabelSize.SM,
					fill: true
				});
				const itemNode = main_core.Tag.render`
				<div class="bizproc-workflow-instances-popup-list-item">
					${facesNode}
					<div class="bizproc-workflow-instances-popup-list-item-time">${label.render()}</div>
				</div>
			`;
				main_core.Dom.append(itemNode, pageNode);
			});
			return pageNode;
		}
		#loadList() {
			main_core.ajax.runAction('bizproc.workflow.getTemplateInstances', {
				data: {
					templateId: this.#params.tplId,
					offset: this.#offset
				}
			}).then(response => {
				this.#offset += response.data.list.length;
				main_core.Dom.append(this.#renderListPage(response.data.list), this.#popupListNode);
				main_core.Dom.append(this.#listSkeleton, this.#popupListNode); // move skeleton to the end

				this.#handleNextPage(response.data.hasNextPage);
			}).catch(response => {
				if (response.errors?.length > 0) {
					main_core.Runtime.loadExtension('ui.dialogs.messagebox').then(({
						MessageBox
					}) => {
						MessageBox.alert(main_core.Text.encode(response.errors[0].message));
					}).catch(() => {});
				} else {
					console?.error(response);
				}
			});
		}
		#handleNextPage(hasNextPage) {
			if (hasNextPage && this.#listSkeleton) {
				new IntersectionObserver((entries, observer) => {
					entries.forEach(entry => {
						if (entry.isIntersecting) {
							observer.disconnect();
							this.#loadList();
						}
					});
				}).observe(this.#listSkeleton);
				return;
			}
			main_core.Dom.remove(this.#listSkeleton);
			this.#listSkeleton = null;
		}
		#renderListItemFaces(author, running) {
			const facesNode = main_core.Tag.render`
			<div class="bizproc-workflow-instances-popup-list-item-faces"></div>
		`;
			const stack = new ui_imageStackSteps.ImageStackSteps({
				steps: [{
					id: 'col-1',
					stack: {
						images: main_core.Type.isArrayFilled(author) ? this.#getStackUserImages(author) : this.#getEmptyStackImages(autoRunIconType, 1)
					},
					styles: {
						minWidth: 36
					}
				}, {
					id: 'col-2',
					stack: {
						images: main_core.Type.isArrayFilled(running) ? this.#getStackUserImages(running) : this.#getEmptyStackImages(autoRunIconType, 1)
					}
				}]
			});
			stack.renderTo(facesNode);
			return facesNode;
		}
		#formatDuration(duration) {
			if (!duration) {
				return '?';
			}
			return main_date.DateTimeFormat.format(defaulFormatDuration, 0, duration);
		}
	}

	exports.Widget = Widget;

})(this.BX.Bizproc.Workflow.Instances = this.BX.Bizproc.Workflow.Instances || {}, BX, BX.Main, BX.UI, BX.UI, BX.Main, BX.Bizproc.A11y);
//# sourceMappingURL=widget.bundle.js.map
