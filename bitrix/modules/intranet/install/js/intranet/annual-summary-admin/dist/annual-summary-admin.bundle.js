/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y, ui_designTokens, ui_designTokens_air, ui_system_typography) {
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
			winnerCodes: [...dto.winnerCodes],
			cards: mapCards(dto.cards)
		};
	}
	function mapCards(data) {
		if (main_core.Type.isNil(data)) {
			return [];
		}
		if (!main_core.Type.isArray(data)) {
			throw new TypeError('Invalid annual summary cards.');
		}
		return data.map(item => {
			if (!main_core.Type.isPlainObject(item) || !main_core.Type.isStringFilled(item.type)) {
				throw new Error('Invalid annual summary card.');
			}
			return {
				type: item.type,
				title: mapText(item.title),
				statistic: mapText(item.statistic),
				description: mapText(item.description),
				theme: mapText(item.theme)
			};
		});
	}
	function mapText(data) {
		if (main_core.Type.isNil(data)) {
			return null;
		}
		if (!main_core.Type.isString(data)) {
			throw new TypeError('Invalid annual summary card text.');
		}
		return data.trim().length > 0 ? data : null;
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

	class SavedTexts {
		render(summary) {
			const root = main_core.Tag.render`<section class="intranet-annual-summary-texts"></section>`;
			main_core.Dom.append(this.#heading('h3', 'SAVED_TEXTS'), root);
			const cards = new Map(summary.cards.map(card => [card.type, card]));
			const tools = summary.winnerCodes.map(code => cards.get(code));
			const intro = cards.get('intro');
			const avatar = cards.get('avatar');
			const prediction = cards.get('prediction');
			const hasAvatar = Boolean(avatar?.title && avatar?.description);
			if (!tools.some(card => card?.title || card?.statistic || card?.description) && !intro?.description && !hasAvatar && !prediction?.description && !prediction?.theme) {
				const empty = this.#text(this.#message('TEXTS_EMPTY'));
				main_core.Dom.attr(empty, 'data-testid', 'intranet-annual-summary-texts-empty');
				main_core.Dom.append(empty, root);
				return root;
			}
			if (tools.length > 0) {
				main_core.Dom.append(this.#renderTools(summary, cards), root);
			}
			if (intro?.description) {
				main_core.Dom.append(this.#personalCard(intro, 'INTRO_TEXT', [{
					key: 'TEXT_DESCRIPTION',
					value: intro.description
				}]), root);
			}
			if (avatar?.title && avatar.description) {
				main_core.Dom.append(this.#personalCard(avatar, 'AVATAR_TEXT', [{
					key: 'TEXT_AVATAR_NAME',
					value: avatar.title
				}, {
					key: 'TEXT_DESCRIPTION',
					value: avatar.description
				}]), root);
			}
			if (prediction?.description || prediction?.theme) {
				main_core.Dom.append(this.#personalCard(prediction, 'PREDICTION_TEXT', [{
					key: 'TEXT_DESCRIPTION',
					value: prediction.description ?? this.#message('TEXTS_EMPTY')
				}, {
					key: 'TEXT_THEME',
					value: prediction.theme
				}]), root);
			}
			return root;
		}
		#renderTools(summary, cards) {
			const block = main_core.Tag.render`<section data-testid="intranet-annual-summary-saved-tools"></section>`;
			main_core.Dom.append(this.#heading('h4', 'TOOL_TEXTS'), block);
			const metrics = new Map(summary.metrics.map(metric => [metric.code, metric]));
			for (const code of summary.winnerCodes) {
				const metric = metrics.get(code);
				const card = cards.get(code);
				if (metric) {
					main_core.Dom.append(this.#card(code, metric.name, [{
						key: 'TEXT_TITLE',
						value: card?.title ?? null
					}, {
						key: 'TEXT_STATISTIC',
						value: card?.statistic ?? null
					}, {
						key: 'TEXT_DESCRIPTION',
						value: card?.description || null
					}], 'h5'), block);
				}
			}
			return block;
		}
		#personalCard(card, key, fields) {
			return this.#card(card.type, this.#message(key), fields, 'h4');
		}
		#card(type, title, fields, heading) {
			const block = main_core.Tag.render`<section class="intranet-annual-summary-texts__card"></section>`;
			main_core.Dom.attr(block, 'data-card-type', type);
			const name = ui_system_typography.Headline.render(title, {
				tag: heading,
				size: 'xs',
				accent: true
			});
			main_core.Dom.append(name, block);
			const values = fields.filter(field => field.value !== null);
			if (values.length === 0) {
				main_core.Dom.append(this.#text(this.#message('TEXTS_EMPTY')), block);
			} else {
				const list = main_core.Tag.render`<dl></dl>`;
				for (const field of values) {
					const label = ui_system_typography.Text.render(this.#message(field.key), {
						tag: 'dt',
						size: 'sm'
					});
					const value = ui_system_typography.Text.render(field.value ?? '', {
						tag: 'dd',
						size: 'sm',
						className: 'intranet-annual-summary-texts__value'
					});
					main_core.Dom.append(label, list);
					main_core.Dom.append(value, list);
				}
				main_core.Dom.append(list, block);
			}
			return block;
		}
		#heading(tag, key) {
			return ui_system_typography.Headline.render(this.#message(key), {
				tag,
				size: tag === 'h3' ? 'sm' : 'xs',
				accent: true
			});
		}
		#text(value) {
			return ui_system_typography.Text.render(value, {
				tag: 'p',
				size: 'sm'
			});
		}
		#message(key) {
			return main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '';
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
				main_core.Dom.append(new SavedTexts().render(state.summary), this.#content);
			} else {
				const key = state.status === 'loading' ? 'LOADING' : 'ERROR';
				this.#dialog.SetTitle(main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '');
				this.#content.textContent = main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '';
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_ARIA_${key}`) ?? '');
			}
			this.show();
		}
	}

	class Editor {
		#state = {
			status: 'closed',
			data: null,
			values: {},
			error: null
		};
		#listeners = new Set();
		getState() {
			return this.#state;
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => this.#listeners.delete(listener);
		}
		setState(state) {
			this.#state = state;
			this.#listeners.forEach(listener => listener(state));
		}
		setValue(code, value) {
			this.#state.values[code] = value;
		}
	}

	class MetricEditorService {
		async load(userId) {
			const data = await this.#run('getEditor', {
				userId
			});
			if (!main_core.Type.isPlainObject(data)) {
				throw new TypeError('Invalid metric editor response.');
			}
			const dto = data;
			if (!main_core.Type.isPlainObject(dto.user) || dto.user.id !== userId || !main_core.Type.isString(dto.user.name) || !main_core.Type.isArray(dto.fields) || dto.fields.length !== 21) {
				throw new TypeError('Invalid metric editor response.');
			}
			const fields = dto.fields.map(field => {
				if (!main_core.Type.isPlainObject(field) || !main_core.Type.isStringFilled(field.code) || !main_core.Type.isStringFilled(field.label) || !['count', 'month', 'minutes'].includes(field.unit) || field.min !== 0 || field.max !== (field.unit === 'month' ? 12 : 2_147_483_647) || !main_core.Type.isNull(field.value) && (!Number.isSafeInteger(field.value) || field.value < field.min || field.value > field.max)) {
					throw new TypeError('Invalid metric editor field.');
				}
				return {
					...field
				};
			});
			if (new Set(fields.map(field => field.code)).size !== fields.length) {
				throw new TypeError('Duplicate metric editor fields.');
			}
			return {
				user: {
					id: dto.user.id,
					name: dto.user.name
				},
				fields
			};
		}
		async save(userId, values) {
			if (Object.keys(values).length === 0) {
				return;
			}
			const data = await this.#run('saveMetrics', {
				userId,
				values
			});
			if (!main_core.Type.isPlainObject(data) || data.userId !== userId) {
				throw new TypeError('Invalid metric editor save response.');
			}
		}
		async #run(action, data) {
			const response = await main_core.ajax.runAction(`intranet.v2.AnnualSummaryAdmin.${action}`, {
				method: 'POST',
				data
			});
			if (response.status !== 'success' || response.errors?.length > 0) {
				throw new Error('Metric editor request failed.');
			}
			return response.data;
		}
	}

	class EditMetrics {
		#model = new Editor();
		#service = new MetricEditorService();
		#requestId = 0;
		#onSaved;
		constructor(onSaved) {
			this.#onSaved = onSaved;
		}
		subscribe(listener) {
			return this.#model.subscribe(listener);
		}
		async open(userId) {
			if (!Number.isSafeInteger(userId) || userId <= 0) {
				throw new TypeError('A positive user ID is required.');
			}
			const requestId = ++this.#requestId;
			this.#model.setState({
				status: 'loading',
				data: null,
				values: {},
				error: null
			});
			try {
				const data = await this.#service.load(userId);
				if (requestId === this.#requestId) {
					const values = Object.fromEntries(data.fields.map(field => [field.code, String(field.value ?? '')]));
					this.#model.setState({
						status: 'ready',
						data,
						values,
						error: null
					});
				}
			} catch {
				if (requestId === this.#requestId) {
					this.#model.setState({
						status: 'error',
						data: null,
						values: {},
						error: 'load'
					});
				}
			}
		}
		setValue(code, value) {
			const state = this.#model.getState();
			if (state.data && state.status !== 'saving' && state.data.fields.some(field => field.code === code)) {
				this.#model.setValue(code, value);
			}
		}
		generate() {
			const state = this.#model.getState();
			if (!state.data || state.status === 'saving') {
				return;
			}
			const values = Object.fromEntries(state.data.fields.map(field => {
				const value = field.unit === 'month' ? Math.floor(Math.random() * 12) + 1 : Math.floor(Math.random() * 10001);
				return [field.code, String(value)];
			}));
			this.#model.setState({
				...state,
				status: 'ready',
				values,
				error: null
			});
		}
		async save() {
			const state = this.#model.getState();
			if (!state.data || state.status === 'saving') {
				return;
			}
			const userId = state.data.user.id;
			const requestId = ++this.#requestId;
			const values = Object.fromEntries(Object.entries(state.values).filter(([, value]) => value !== ''));
			this.#model.setState({
				...state,
				status: 'saving',
				error: null
			});
			try {
				await this.#service.save(userId, values);
			} catch {
				if (requestId === this.#requestId) {
					this.#model.setState({
						...state,
						status: 'error',
						error: 'save'
					});
				}
				return;
			}
			if (requestId === this.#requestId) {
				this.close();
				this.#onSaved(userId);
			}
		}
		close() {
			this.#requestId++;
			this.#model.setState({
				status: 'closed',
				data: null,
				values: {},
				error: null
			});
		}
	}

	class MetricEditorPopup {
		#dialog;
		#focusTrap;
		#content;
		#save;
		#generate;
		#form = null;
		#data = null;
		#inputs = new Map();
		#error;
		#callbacks;
		#destroyed = false;
		#closing = false;
		#closeNotified = false;
		constructor(callbacks) {
			this.#callbacks = callbacks;
			this.#content = main_core.Tag.render`<div></div>`;
			this.#error = main_core.Tag.render`<div class="adm-info-message" role="alert"></div>`;
			this.#save = new BX.CWindowButton({
				title: main_core.Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_SAVE'),
				id: 'intranet-annual-summary-editor-save',
				className: 'adm-btn-save',
				action: () => {
					if (this.#form?.reportValidity()) {
						callbacks.onSave();
					}
				}
			});
			this.#dialog = new BX.CDialog({
				title: main_core.Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_LOADING') ?? '',
				content: this.#content,
				width: 700,
				height: 500,
				draggable: true,
				resizable: false,
				buttons: [this.#save, BX.CDialog.btnClose]
			});
			this.#generate = new BX.CWindowButton({
				title: main_core.Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_GENERATE'),
				id: 'intranet-annual-summary-editor-generate',
				action: callbacks.onGenerate
			});
			this.#generate.Button(this.#dialog);
			const container = this.#dialog.Get();
			const title = this.#dialog.PARTS.TITLE_CONTAINER;
			title.id = 'intranet-annual-summary-editor-title';
			main_core.Dom.attr(container, {
				role: 'dialog',
				'aria-modal': 'true',
				'aria-labelledby': title.id
			});
			this.#focusTrap = new ui_a11y.FocusTrap(container, {
				initialFocus: () => this.#dialog.btnClose.btn,
				restoreFocus: true
			});
			main_core.addCustomEvent(this.#dialog, 'onWindowClose', (_dialog, destroyed) => {
				this.#destroyed = destroyed === true;
				if (!this.#closeNotified) {
					this.#closeNotified = true;
					this.#closing = true;
					try {
						callbacks.onClose();
					} finally {
						this.#closing = false;
					}
				}
			});
			main_core.addCustomEvent(this.#dialog, 'onWindowUnRegister', () => {
				this.#focusTrap.deactivate();
				if (this.#destroyed) {
					this.#focusTrap.destroy();
				}
			});
		}
		isDestroyed() {
			return this.#destroyed;
		}
		render(state) {
			if (state.status === 'closed') {
				this.#close();
				return;
			}
			main_core.Dom.attr(this.#content, 'aria-busy', state.status === 'loading' || state.status === 'saving');
			this.#save.btn.disabled = !state.data || state.status === 'saving';
			if (state.data) {
				this.#renderData(state.data, state);
			} else {
				main_core.Dom.clean(this.#content);
				this.#form = null;
				this.#data = null;
				this.#inputs.clear();
				const message = main_core.Loc.getMessage(`INTRANET_AS_ADMIN_EDITOR_${state.error ? 'LOAD_FAILED' : 'LOADING'}`) ?? '';
				this.#dialog.SetTitle(message);
				if (state.error) {
					main_core.Dom.append(this.#error, this.#content);
				} else {
					this.#content.textContent = message;
				}
			}
			main_core.Dom.style(this.#error, 'display', state.error ? '' : 'none');
			this.#error.textContent = state.error ? main_core.Loc.getMessage(`INTRANET_AS_ADMIN_EDITOR_${state.error.toUpperCase()}_FAILED`) ?? '' : '';
			if (!this.#dialog.visible()) {
				this.#closeNotified = false;
				this.#dialog.Show();
				this.#focusTrap.activate();
			}
		}
		#close() {
			if (!this.#closing && this.#dialog.visible()) {
				this.#dialog.Close();
			}
		}
		#renderData(data, state) {
			this.#dialog.SetTitle(main_core.Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_TITLE', {
				'#USER_NAME#': data.user.name,
				'#USER_ID#': String(data.user.id)
			}) ?? '');
			this.#generate.btn.disabled = state.status === 'saving';
			if (this.#data !== data) {
				main_core.Dom.clean(this.#content);
				main_core.Dom.append(this.#error, this.#content);
				main_core.Dom.append(this.#generate.btn, this.#content);
				this.#renderForm(data, state);
				this.#data = data;
			}
			for (const [code, input] of this.#inputs) {
				if (input.value !== state.values[code]) {
					input.value = state.values[code];
				}
				input.disabled = state.status === 'saving';
			}
		}
		#renderForm(data, state) {
			const form = main_core.Tag.render`<form></form>`;
			this.#inputs.clear();
			const body = main_core.Tag.render`<tbody></tbody>`;
			const table = main_core.Tag.render`<table class="adm-detail-content-table edit-table">${body}</table>`;
			data.fields.forEach((field, index) => {
				const input = main_core.Tag.render`<input type="number" step="1" inputmode="numeric">`;
				input.id = `intranet-annual-summary-editor-field-${index}`;
				input.name = field.code;
				input.min = String(field.min);
				input.max = String(field.max);
				input.value = state.values[field.code];
				input.disabled = state.status === 'saving';
				this.#inputs.set(field.code, input);
				const label = main_core.Tag.render`<label></label>`;
				label.htmlFor = input.id;
				label.textContent = field.label;
				main_core.Event.bind(input, 'input', () => this.#callbacks.onChange(field.code, input.value));
				main_core.Dom.append(main_core.Tag.render`
				<tr>
					<td class="adm-detail-content-cell-l">${label}</td>
					<td class="adm-detail-content-cell-r">${input}</td>
				</tr>
			`, body);
			});
			main_core.Event.bind(form, 'submit', event => {
				event.preventDefault();
				if (form.reportValidity()) {
					this.#callbacks.onSave();
				}
			});
			main_core.Dom.append(table, form);
			main_core.Dom.append(form, this.#content);
			this.#form = form;
		}
	}

	class AnnualSummaryAdmin {
		static #instance;
		#feature = new OpenSummary();
		#popup;
		#previewUserId = null;
		#editor = new EditMetrics(userId => {
			BX.Main.gridManager.getById('intranet_annual_summary_users')?.instance.reloadTable();
			if (this.#previewUserId === userId) {
				this.#feature.open(userId);
			}
		});
		#editorPopup;
		constructor() {
			this.#popup = this.#createSummaryPopup();
			this.#feature.subscribe(state => {
				if (state.status === 'closed') {
					this.#previewUserId = null;
				}
				this.#popup.render(state);
			});
			this.#editorPopup = this.#createEditorPopup();
			this.#editor.subscribe(state => this.#editorPopup.render(state));
		}
		#createSummaryPopup() {
			return new SummaryPopup({
				onClose: () => this.#feature.close(),
				onRetry: () => this.#feature.retry()
			});
		}
		#createEditorPopup() {
			return new MetricEditorPopup({
				onClose: () => this.#editor.close(),
				onGenerate: () => this.#editor.generate(),
				onSave: () => {
					void this.#editor.save();
				},
				onChange: (code, value) => this.#editor.setValue(code, value)
			});
		}
		static open(userId) {
			if (!Number.isSafeInteger(userId) || userId <= 0) {
				throw new TypeError('A positive user ID is required.');
			}
			if (!this.#instance) {
				this.#instance = new AnnualSummaryAdmin();
			}
			if (this.#instance.#popup.isDestroyed()) {
				this.#instance.#popup = this.#instance.#createSummaryPopup();
			}
			this.#instance.#previewUserId = userId;
			this.#instance.#feature.open(userId);
		}
		static edit(userId) {
			if (!Number.isSafeInteger(userId) || userId <= 0) {
				throw new TypeError('A positive user ID is required.');
			}
			if (!this.#instance) {
				this.#instance = new AnnualSummaryAdmin();
			}
			if (this.#instance.#editorPopup.isDestroyed()) {
				this.#instance.#editorPopup = this.#instance.#createEditorPopup();
			}
			void this.#instance.#editor.open(userId);
		}
	}

	exports.AnnualSummaryAdmin = AnnualSummaryAdmin;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.UI.Accessibility, window, window, BX.UI.System.Typography);
//# sourceMappingURL=annual-summary-admin.bundle.js.map
