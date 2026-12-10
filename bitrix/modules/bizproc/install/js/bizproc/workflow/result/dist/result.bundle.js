/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
this.BX.Bizproc.Workflow = this.BX.Bizproc.Workflow || {};
(function (exports, main_core, ui_system_typography, bizproc_types) {
	'use strict';

	class WorkflowResult {
		static #LENGTH_LIMIT = 74; // 80 symbols without length of "...etc."
		#status;
		#text;
		#node = null;
		#useAirDesign;
		constructor(data, options = {}) {
			this.#status = data.status;
			this.#text = main_core.Type.isStringFilled(data.text) ? data.text : '';
			this.#useAirDesign = options?.useAirDesign === true;
		}
		render() {
			if (!main_core.Type.isNil(this.#node)) {
				return this.#node;
			}
			let result = '';
			switch (this.#status) {
				case bizproc_types.WorkflowResultStatus.BB_CODE_RESULT:
					result = this.#renderBBCodeResult();
					break;
				case bizproc_types.WorkflowResultStatus.NO_RIGHTS_RESULT:
					result = this.#renderNoRightResult();
					break;
				default:
					result = this.#text;
			}
			const cleanedResult = this.#replaceNewLine(this.#clearTags(this.#replaceBrTag(result)));
			if (this.#useAirDesign) {
				this.#node = this.#renderAir(result, cleanedResult);
			} else {
				this.#node = main_core.Tag.render`
				<div class="bp-workflow-result">
					${this.#isNeedCollapse(cleanedResult) ? this.#renderCollapsedResult(cleanedResult) : null}
					<span class="bp-workflow-result-full">
						${result}
					</span>
				</div>
			`;
			}
			if (this.#isNoRightResult()) {
				main_core.Dom.addClass(this.#node, 'no-rights');
			}
			if (!this.#isNeedCollapse(cleanedResult)) {
				this.#handleExpandResult();
			}
			BX.UI.Hint.init(this.#node);
			return this.#node;
		}
		renderTo(container) {
			if (main_core.Type.isDomNode(container)) {
				main_core.Dom.append(this.render(), container);
			}
		}
		#renderBBCodeResult() {
			return `${main_core.Loc.getMessage('BP_JS_WF_RESULT_VALUE')}<br>${this.#text}`;
		}
		#renderNoRightResult() {
			return `
			${main_core.Loc.getMessage('BP_JS_WF_RESULT_NO_RIGHTS_VIEW')} 
			<span data-hint="${main_core.Loc.getMessage('BP_JS_WF_RESULT_NO_RIGHTS_TOOLTIP')}"></span>
		`;
		}
		#renderCollapsedResult(result) {
			const collapsedResult = result.slice(0, this.constructor.#LENGTH_LIMIT);
			return main_core.Tag.render`
			<span class="bp-workflow-result-collapsed">
				${main_core.Text.encode(collapsedResult)}
				...
				<a href="#" onclick="${this.#handleExpandResult.bind(this)}">
					${main_core.Loc.getMessage('BP_JS_WF_RESULT_MORE')}
				</a>
			</span>
		`;
		}
		#renderAir(result, cleanedResult) {
			const node = main_core.Tag.render`<div class="bp-workflow-result --air"></div>`;
			if (this.#isNeedCollapse(cleanedResult)) {
				main_core.Dom.append(this.#renderAirCollapsedResult(cleanedResult), node);
			}

			// the result comes as markup: a link to the document, line breaks, the hint of no rights
			const fullResult = ui_system_typography.Text.render('', {
				size: 'sm',
				wrap: 'break-words',
				className: 'bp-workflow-result__full'
			});
			main_core.Dom.append(main_core.Tag.render`<span>${result}</span>`, fullResult);
			main_core.Dom.append(fullResult, node);
			return node;
		}
		#renderAirCollapsedResult(result) {
			const collapsedResult = ui_system_typography.Text.render(result.slice(0, this.constructor.#LENGTH_LIMIT), {
				size: 'sm',
				wrap: 'break-words',
				className: 'bp-workflow-result__collapsed'
			});
			// the ellipsis is a node of its own, as in the legacy view: the text and its nodes stay the same
			collapsedResult.append('...');
			main_core.Dom.append(main_core.Tag.render`
				<a href="#" class="bp-workflow-result__more" onclick="${this.#handleExpandResult.bind(this)}">
					${main_core.Text.encode(main_core.Loc.getMessage('BP_JS_WF_RESULT_MORE'))}
				</a>
			`, collapsedResult);
			return collapsedResult;
		}
		#replaceBrTag(text) {
			return text.replaceAll(/(<br\s?\/?>)+/gm, ' ');
		}
		#clearTags(text) {
			return main_core.Tag.render`<span>${text}</span>`.textContent;
		}
		#replaceNewLine(text) {
			return text.replaceAll(/\n+/gm, ' ');
		}
		#handleExpandResult(event) {
			if (event) {
				event.preventDefault();
			}
			main_core.Dom.addClass(this.#node, '--expanded');
		}
		#isNoRightResult() {
			return this.#status === bizproc_types.WorkflowResultStatus.NO_RIGHTS_RESULT;
		}
		#isNeedCollapse(result) {
			return result.length > this.constructor.#LENGTH_LIMIT;
		}
	}

	exports.WorkflowResult = WorkflowResult;

})(this.BX.Bizproc.Workflow.Result = this.BX.Bizproc.Workflow.Result || {}, BX, BX.UI.System.Typography, BX.Bizproc);
//# sourceMappingURL=result.bundle.js.map
