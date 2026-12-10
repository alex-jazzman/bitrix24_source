/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
this.BX.Bizproc.Workflow = this.BX.Bizproc.Workflow || {};
(function (exports, main_core, main_date, ui_iconSet_api_core, ui_system_typography, bizproc_workflow_timeline, bizproc_a11y) {
	'use strict';

	class Summary {
		#name;
		#isFinal = false;
		#workflowId;
		#useAirDesign = false;
		#durationTexts = {
			nameBefore: '',
			value: '',
			nameAfter: ''
		};
		constructor(props = {}) {
			if (!main_core.Type.isStringFilled(props.workflowId)) {
				throw new TypeError('workflowId must be filled string');
			}
			this.#workflowId = props.workflowId;
			this.#isFinal = props.data?.status === 'success';
			this.#name = main_core.Type.isStringFilled(props.data?.name) ? props.data.name : '';
			this.#useAirDesign = props.useAirDesign === true;
			this.#calculateDurationTexts(props.data?.duration);
		}
		#calculateDurationTexts(time) {
			if (!this.#isFinal) {
				return;
			}
			const duration = main_core.Type.isNumber(time) ? main_date.DateTimeFormat.format([['s', 'sdiff'], ['i', 'idiff'], ['H', 'Hdiff'], ['d', 'ddiff'], ['m', 'mdiff'], ['Y', 'Ydiff']], 0, time) : null;
			if (duration) {
				const pattern = /\d+/;
				const match = duration.match(pattern);
				if (match) {
					this.#durationTexts.value = String(match[0]);
					const index = duration.indexOf(this.#durationTexts.value);
					if (index !== -1) {
						this.#durationTexts.nameBefore = duration.slice(0, index).trim();
						this.#durationTexts.nameAfter = duration.slice(index + this.#durationTexts.value.length).trim();
					}
				} else {
					this.#durationTexts.nameAfter = duration;
				}
			}
		}
		render() {
			if (this.#useAirDesign) {
				return this.#renderAir();
			}
			const title = main_core.Text.encode(this.#name);
			const footerTitle = main_core.Text.encode(main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_SUMMARY_TIMELINE_MSGVER_1'));
			const root = main_core.Tag.render`
			<div class="bp-workflow-faces-summary-item">
				<div class="bp-workflow-faces-summary-name">
					<div class="bp-workflow-faces-summary__text-area" title="${title}">${title}</div>
				</div>
				${this.#renderContent()}
				<div class="bp-workflow-faces-summary__duration">
					<div class="bp-workflow-faces-summary__text-area" title="${footerTitle}">${footerTitle}</div>
				</div>
			</div>
		`;
			const durationNode = root.querySelector('.bp-workflow-faces-summary__duration');
			if (durationNode) {
				bizproc_a11y.makeActivatable(durationNode, this.#openTimeline.bind(this));
			}
			return root;
		}
		#renderContent() {
			if (this.#isFinal) {
				return main_core.Tag.render`
				<div class="bp-workflow-faces-summary__summary">
					<div class="bp-workflow-faces-summary__summary-name">${main_core.Text.encode(this.#durationTexts.nameBefore)}</div>
					<div class="bp-workflow-faces-summary__summary-value">${main_core.Text.encode(this.#durationTexts.value)}</div>
					<div class="bp-workflow-faces-summary__summary-name">${main_core.Text.encode(this.#durationTexts.nameAfter)}</div>
				</div>
			`;
			}
			return main_core.Tag.render`
			<div class="bp-workflow-faces-summary__icon-wrapper">
				<div class="ui-icon-set --clock-2 bp-workflow-faces-summary__icon"></div>
			</div>
		`;
		}
		#renderAir() {
			const root = main_core.Tag.render`
			<div class="bp-workflow-faces-summary --air ${this.#isFinal ? '--finished' : '--running'}"></div>
		`;
			const name = ui_system_typography.Text.render(this.#name, {
				tag: 'div',
				size: '2xs',
				align: 'center',
				wrap: 'truncate',
				className: 'bp-workflow-faces-summary__name'
			});
			main_core.Dom.attr(name, 'title', this.#name);
			const timelineLink = ui_system_typography.Text.render(main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_SUMMARY_TIMELINE_MSGVER_1'), {
				tag: 'button',
				size: '2xs',
				wrap: 'truncate',
				className: 'bp-workflow-faces-summary__timeline'
			});
			// the time lies in a form of the grid: the link must not submit it
			main_core.Dom.attr(timelineLink, 'type', 'button');
			bizproc_a11y.makeActivatable(timelineLink, this.#openTimeline.bind(this));
			main_core.Dom.append(name, root);
			main_core.Dom.append(this.#isFinal ? this.#renderAirDuration() : this.#renderAirClock(), root);
			main_core.Dom.append(timelineLink, root);
			return root;
		}
		#renderAirDuration() {
			const duration = main_core.Tag.render`<div class="bp-workflow-faces-summary__total"></div>`;
			const {
				nameBefore,
				value,
				nameAfter
			} = this.#durationTexts;
			[[nameBefore, {
				size: '2xs'
			}], [value, {
				size: '2xl',
				accent: true
			}], [nameAfter, {
				size: '2xs'
			}]].forEach(([text, options]) => {
				if (main_core.Type.isStringFilled(text)) {
					main_core.Dom.append(ui_system_typography.Text.render(text, {
						tag: 'div',
						align: 'center',
						...options
					}), duration);
				}
			});
			return duration;
		}
		#renderAirClock() {
			const clock = main_core.Tag.render`<div class="bp-workflow-faces-summary__clock"></div>`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CLOCK,
				size: 28
			}).render(), clock);
			return clock;
		}
		#openTimeline(event) {
			event.stopPropagation();
			event.preventDefault();
			bizproc_workflow_timeline.Timeline.open({
				workflowId: this.#workflowId
			});
		}
	}

	exports.Summary = Summary;

})(this.BX.Bizproc.Workflow.Faces = this.BX.Bizproc.Workflow.Faces || {}, BX, BX.Main, BX.UI.IconSet, BX.UI.System.Typography, BX.Bizproc.Workflow, BX.Bizproc.A11y);
//# sourceMappingURL=summary.bundle.js.map
