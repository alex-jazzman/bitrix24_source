/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y) {
	'use strict';

	class ApiClient {
		async run(action, data) {
			const response = await main_core.ajax.runAction(action, {
				data
			});
			if (response.status !== 'success' || response.errors?.length > 0) {
				throw new Error('Annual summary request failed.');
			}
			return response.data;
		}
	}

	function mapDtoToModel(data) {
		if (!main_core.Type.isPlainObject(data)) {
			throw new Error('Invalid annual summary response.');
		}
		const dto = data;
		if (!main_core.Type.isPlainObject(dto.user) || !Number.isSafeInteger(dto.user.id) || dto.user.id <= 0 || !main_core.Type.isString(dto.user.name) || !main_core.Type.isString(dto.region) || !main_core.Type.isArray(dto.metrics) || !main_core.Type.isArray(dto.winnerCodes) || !dto.winnerCodes.every(code => main_core.Type.isStringFilled(code)) || dto.winnerCodes.length > 5) {
			throw new Error('Invalid annual summary response.');
		}
		const metrics = dto.metrics.map(mapMetric);
		const codes = new Set(metrics.map(metric => metric.code));
		if (codes.size !== metrics.length || new Set(dto.winnerCodes).size !== dto.winnerCodes.length || !dto.winnerCodes.every(code => codes.has(code))) {
			throw new Error('Invalid annual summary metric codes.');
		}
		return {
			user: {
				id: dto.user.id,
				name: dto.user.name
			},
			region: dto.region,
			metrics,
			winnerCodes: [...dto.winnerCodes]
		};
	}
	function mapMetric(data) {
		if (!main_core.Type.isPlainObject(data)) {
			throw new Error('Invalid annual summary metric.');
		}
		const metric = data;
		if (!main_core.Type.isStringFilled(metric.code) || !main_core.Type.isString(metric.name) || !main_core.Type.isBoolean(metric.present) || !main_core.Type.isBoolean(metric.isSuper) || !main_core.Type.isArray(metric.details) || (metric.present ? !Number.isFinite(metric.total) : !main_core.Type.isNull(metric.total))) {
			throw new Error('Invalid annual summary metric.');
		}
		return {
			code: metric.code,
			name: metric.name,
			present: metric.present,
			total: metric.total,
			isSuper: metric.isSuper,
			coefficient: mapCoefficient(metric.coefficient),
			details: metric.details.map(mapMetric)
		};
	}
	function mapCoefficient(data) {
		if (main_core.Type.isNil(data)) {
			return null;
		}
		if (!main_core.Type.isPlainObject(data)) {
			throw new Error('Invalid annual summary coefficient.');
		}
		const coefficient = data;
		if (!Number.isFinite(coefficient.total) || !Number.isFinite(coefficient.max) || coefficient.max <= 0) {
			throw new Error('Invalid annual summary coefficient.');
		}
		return {
			total: coefficient.total,
			max: coefficient.max,
			displayValue: main_core.Type.isString(coefficient.displayValue) ? coefficient.displayValue : ''
		};
	}

	class UserSummaryService {
		#client = new ApiClient();
		async load(userId) {
			const data = await this.#client.run('intranet.v2.AnnualSummaryAdmin.getUser', {
				userId
			});
			const summary = mapDtoToModel(data);
			if (summary.user.id !== userId) {
				throw new Error('Annual summary user does not match the request.');
			}
			return summary;
		}
	}

	class Summary {
		#state = {
			status: 'closed',
			summary: null
		};
		#listeners = new Set();
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => this.#listeners.delete(listener);
		}
		setState(state) {
			this.#state = state;
			this.#listeners.forEach(listener => listener(this.#state));
		}
	}

	class OpenSummary {
		#model = new Summary();
		#service = new UserSummaryService();
		#requestId = 0;
		#userId = null;
		subscribe(listener) {
			return this.#model.subscribe(listener);
		}
		open(userId) {
			if (!Number.isSafeInteger(userId) || userId <= 0) {
				throw new TypeError('A positive user ID is required.');
			}
			this.#userId = userId;
			const requestId = ++this.#requestId;
			this.#model.setState({
				status: 'loading',
				summary: null
			});
			this.#service.load(userId).then(summary => {
				if (requestId === this.#requestId) {
					this.#model.setState({
						status: 'ready',
						summary
					});
				}
			}).catch(() => {
				if (requestId === this.#requestId) {
					this.#model.setState({
						status: 'error',
						summary: null
					});
				}
			});
		}
		retry() {
			if (this.#userId) {
				this.open(this.#userId);
			}
		}
		close() {
			this.#requestId++;
			this.#userId = null;
			this.#model.setState({
				status: 'closed',
				summary: null
			});
		}
	}

	class MetricList {
		render(metrics, winnerCodes) {
			const byCode = new Map(metrics.map(metric => [metric.code, metric]));
			const winners = winnerCodes.map(code => byCode.get(code)).filter(Boolean);
			return main_core.Tag.render`
			<div class="intranet-annual-summary-list">
				${this.#renderBlock('WINNERS', 'intranet-annual-summary-winners', winners, true)}
				${this.#renderBlock('ALL_METRICS', 'intranet-annual-summary-metrics', metrics, false)}
			</div>
		`;
		}
		#renderBlock(key, testId, metrics, winners) {
			const blockId = `intranet-annual-summary-${main_core.Text.getRandom(8)}`;
			const block = main_core.Tag.render`
			<section data-testid="${testId}" class="intranet-annual-summary-list__section ${winners ? '' : '--all'}">
				<h3 id="${blockId}">${main_core.Text.encode(main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '')}</h3>
			</section>
		`;
			if (winners && metrics.length === 0) {
				main_core.Dom.append(main_core.Tag.render`<p>${main_core.Text.encode(main_core.Loc.getMessage('INTRANET_AS_ADMIN_POPUP_NO_WINNERS') ?? '')}</p>`, block);
			}
			main_core.Dom.append(this.#renderMetrics(metrics, blockId), block);
			return block;
		}
		#renderMetrics(metrics, blockId) {
			const rows = metrics.flatMap((metric, index) => {
				const rowId = `${blockId}-metric-${index}`;
				return [this.#renderMetric(metric, rowId, blockId, index + 1), ...metric.details.map((detail, detailIndex) => this.#renderMetric(detail, `${rowId}-detail-${detailIndex}`, blockId, null, rowId))];
			});
			return main_core.Tag.render`
			<div class="intranet-annual-summary-list__table-scroll">
				<table class="intranet-annual-summary-list__table" aria-labelledby="${blockId}">
					<colgroup>
						<col class="intranet-annual-summary-list__ordinal-column">
						<col class="intranet-annual-summary-list__name-column">
						<col class="intranet-annual-summary-list__code-column">
						<col class="intranet-annual-summary-list__value-column">
						<col class="intranet-annual-summary-list__coefficient-column">
						<col class="intranet-annual-summary-list__empty-column">
					</colgroup>
					<thead>
						<tr>
							${['NUMBER', 'METRIC', 'CODE', 'VALUE', 'COEFFICIENT'].map(column => main_core.Tag.render`
								<th scope="col" id="${blockId}-${column}">
									${main_core.Text.encode(main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_COLUMN_${column}`) ?? '')}
								</th>
							`)}
							<th></th>
						</tr>
					</thead>
					<tbody>${rows}</tbody>
				</table>
			</div>
		`;
		}
		#renderMetric(metric, rowId, blockId, ordinal, parentId = '') {
			const value = main_core.Tag.render`<span data-testid="intranet-annual-summary-value"
			class="intranet-annual-summary-list__value"></span>`;
			value.textContent = metric.present ? this.#formatValue(metric) : main_core.Loc.getMessage('INTRANET_AS_ADMIN_POPUP_NOT_CALCULATED') ?? '';
			if (metric.isSuper) {
				main_core.Dom.addClass(value, '--super');
			}
			const rowHeaders = parentId ? `${parentId} ${rowId}` : rowId;
			const coefficient = !parentId && metric.coefficient ? metric.coefficient.displayValue : '';
			return main_core.Tag.render`
			<tr data-metric-code="${main_core.Text.encode(metric.code)}"
				class="intranet-annual-summary-list__metric ${parentId ? '--detail' : ''}">
				<td headers="${rowHeaders} ${blockId}-NUMBER" class="intranet-annual-summary-list__ordinal">
					${ordinal ?? ''}
				</td>
				<th scope="row" id="${rowId}" headers="${parentId} ${blockId}-METRIC">
					${main_core.Text.encode(metric.name)}
				</th>
				<td headers="${rowHeaders} ${blockId}-CODE"><code>${main_core.Text.encode(metric.code)}</code></td>
				<td headers="${rowHeaders} ${blockId}-VALUE" class="intranet-annual-summary-list__number">
					${value}
					${metric.isSuper ? this.#renderSuper() : ''}
				</td>
				<td headers="${rowHeaders} ${blockId}-COEFFICIENT" class="intranet-annual-summary-list__number">
					${main_core.Text.encode(coefficient)}
				</td>
				<td></td>
			</tr>
		`;
		}
		#formatValue(metric) {
			if (metric.code === 'vibecodeconnector.cowork_active_minutes') {
				return String(Number((Number(metric.total) / 60).toFixed(2)));
			}
			return String(metric.total);
		}
		#renderSuper() {
			return main_core.Tag.render`<span class="intranet-annual-summary-list__super">
			${main_core.Text.encode(main_core.Loc.getMessage('INTRANET_AS_ADMIN_POPUP_SUPER_RESULT') ?? '')}
		</span>`;
		}
	}

	class SummaryPopup {
		#dialog;
		#focusTrap;
		#destroyed = false;
		#content;
		#retry;
		#closing = false;
		#closeNotified = false;
		constructor(callbacks) {
			this.#content = main_core.Tag.render`<div class="intranet-annual-summary-popup__content"></div>`;
			const root = main_core.Tag.render`<div data-testid="intranet-annual-summary-user-popup"
			class="intranet-annual-summary-popup --ui-context-content-light">${this.#content}</div>`;
			this.#retry = new BX.CWindowButton({
				title: main_core.Loc.getMessage('INTRANET_AS_ADMIN_POPUP_RETRY'),
				id: 'intranet-annual-summary-retry',
				action: callbacks.onRetry
			});
			this.#dialog = new BX.CDialog({
				title: main_core.Loc.getMessage('INTRANET_AS_ADMIN_POPUP_LOADING') ?? '',
				content: root,
				width: 900,
				height: 500,
				draggable: true,
				resizable: false,
				buttons: [this.#retry, BX.CDialog.btnClose]
			});
			const container = this.#dialog.Get();
			const title = this.#dialog.PARTS.TITLE_CONTAINER;
			title.id = 'intranet-annual-summary-popup-title';
			main_core.Dom.addClass(container, 'intranet-annual-summary-popup-window');
			main_core.Dom.attr(container, {
				role: 'dialog',
				'aria-modal': 'true',
				'aria-labelledby': title.id
			});
			this.#focusTrap = new ui_a11y.FocusTrap(container, {
				initialFocus: () => this.#dialog.btnClose.btn,
				restoreFocus: true
			});
			BX.addCustomEvent(this.#dialog, 'onWindowClose', (_dialog, destroyed) => {
				this.#destroyed = destroyed === true;
				this.#notifyClose(callbacks.onClose);
			});
			BX.addCustomEvent(this.#dialog, 'onWindowUnRegister', () => {
				this.#focusTrap.deactivate();
				if (this.#destroyed) {
					this.#focusTrap.destroy();
				}
			});
		}
		isDestroyed() {
			return this.#destroyed;
		}
		show() {
			if (!this.#dialog.visible()) {
				this.#closeNotified = false;
				this.#dialog.Show();
				this.#focusTrap.activate();
			}
		}
		close() {
			if (!this.#closing && this.#dialog.visible()) {
				this.#dialog.Close();
			}
		}
		#notifyClose(onClose) {
			if (this.#closeNotified) {
				return;
			}
			this.#closeNotified = true;
			this.#closing = true;
			try {
				onClose();
			} finally {
				this.#closing = false;
			}
		}
		render(state) {
			if (state.status === 'closed') {
				this.close();
				return;
			}
			main_core.Dom.clean(this.#content);
			main_core.Dom.attr(this.#content, 'aria-busy', state.status === 'loading');
			main_core.Dom.style(this.#retry.btn, 'display', state.status === 'error' ? '' : 'none');
			if (state.status === 'ready') {
				this.#dialog.SetTitle(main_core.Loc.getMessage('INTRANET_AS_ADMIN_POPUP_TITLE', {
					'#USER_NAME#': state.summary.user.name,
					'#USER_ID#': String(state.summary.user.id)
				}) ?? '');
				main_core.Dom.append(new MetricList().render(state.summary.metrics, state.summary.winnerCodes), this.#content);
			} else {
				const key = state.status === 'loading' ? 'LOADING' : 'ERROR';
				this.#dialog.SetTitle(main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '');
				this.#content.textContent = main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '';
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_ARIA_${key}`) ?? '');
			}
			this.show();
		}
	}

	class AnnualSummaryAdmin {
		static #instance;
		#feature = new OpenSummary();
		#popup;
		constructor() {
			this.#popup = new SummaryPopup({
				onClose: () => this.#feature.close(),
				onRetry: () => this.#feature.retry()
			});
			this.#feature.subscribe(state => this.#popup.render(state));
		}
		static open(userId) {
			if (!Number.isSafeInteger(userId) || userId <= 0) {
				throw new TypeError('A positive user ID is required.');
			}
			if (!this.#instance || this.#instance.#popup.isDestroyed()) {
				this.#instance = new AnnualSummaryAdmin();
			}
			this.#instance.#feature.open(userId);
		}
	}

	exports.AnnualSummaryAdmin = AnnualSummaryAdmin;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.UI.Accessibility);
//# sourceMappingURL=annual-summary-admin.bundle.js.map
