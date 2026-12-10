import { Dom, Loc, Tag, Text } from 'main.core';
import type { Metric } from '../../model/summary/types';
import './metric-list.css';

export class MetricList
{
	render(metrics: Metric[], winnerCodes: string[]): HTMLElement
	{
		const byCode = new Map(metrics.map((metric) => [metric.code, metric]));
		const winners = winnerCodes.map((code) => byCode.get(code)).filter(Boolean) as Metric[];

		return Tag.render`
			<div class="intranet-annual-summary-list">
				${this.#renderBlock('WINNERS', 'intranet-annual-summary-winners', winners, true)}
				${this.#renderBlock('ALL_METRICS', 'intranet-annual-summary-metrics', metrics, false)}
			</div>
		`;
	}

	#renderBlock(key: string, testId: string, metrics: Metric[], winners: boolean): HTMLElement
	{
		const blockId = `intranet-annual-summary-${Text.getRandom(8)}`;
		const block = Tag.render`
			<section data-testid="${testId}" class="intranet-annual-summary-list__section ${winners ? '' : '--all'}">
				<h3 id="${blockId}">${Text.encode(Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_${key}`) ?? '')}</h3>
			</section>
		`;
		if (winners && metrics.length === 0)
		{
			Dom.append(Tag.render`<p>${Text.encode(Loc.getMessage('INTRANET_AS_ADMIN_POPUP_NO_WINNERS') ?? '')}</p>`, block);
		}
		Dom.append(this.#renderMetrics(metrics, blockId), block);

		return block;
	}

	#renderMetrics(metrics: Metric[], blockId: string): HTMLElement
	{
		const rows = metrics.flatMap((metric, index) => {
			const rowId = `${blockId}-metric-${index}`;

			return [
				this.#renderMetric(metric, rowId, blockId, index + 1),
				...metric.details.map((detail, detailIndex) => this.#renderMetric(
					detail,
					`${rowId}-detail-${detailIndex}`,
					blockId,
					null,
					rowId,
				)),
			];
		});

		return Tag.render`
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
							${['NUMBER', 'METRIC', 'CODE', 'VALUE', 'COEFFICIENT'].map((column) => Tag.render`
								<th scope="col" id="${blockId}-${column}">
									${Text.encode(Loc.getMessage(`INTRANET_AS_ADMIN_POPUP_COLUMN_${column}`) ?? '')}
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

	#renderMetric(
		metric: Metric,
		rowId: string,
		blockId: string,
		ordinal: number | null,
		parentId: string = '',
	): HTMLElement
	{
		const value = Tag.render`<span data-testid="intranet-annual-summary-value"
			class="intranet-annual-summary-list__value"></span>`;
		value.textContent = metric.present
			? this.#formatValue(metric) : Loc.getMessage('INTRANET_AS_ADMIN_POPUP_NOT_CALCULATED') ?? '';
		if (metric.isSuper)
		{
			Dom.addClass(value, '--super');
		}
		const rowHeaders = parentId ? `${parentId} ${rowId}` : rowId;
		const coefficient = !parentId && metric.coefficient
			? metric.coefficient.displayValue
			: ''
		;

		return Tag.render`
			<tr data-metric-code="${Text.encode(metric.code)}"
				class="intranet-annual-summary-list__metric ${parentId ? '--detail' : ''}">
				<td headers="${rowHeaders} ${blockId}-NUMBER" class="intranet-annual-summary-list__ordinal">
					${ordinal ?? ''}
				</td>
				<th scope="row" id="${rowId}" headers="${parentId} ${blockId}-METRIC">
					${Text.encode(metric.name)}
				</th>
				<td headers="${rowHeaders} ${blockId}-CODE"><code>${Text.encode(metric.code)}</code></td>
				<td headers="${rowHeaders} ${blockId}-VALUE" class="intranet-annual-summary-list__number">
					${value}
					${metric.isSuper ? this.#renderSuper() : ''}
				</td>
				<td headers="${rowHeaders} ${blockId}-COEFFICIENT" class="intranet-annual-summary-list__number">
					${Text.encode(coefficient)}
				</td>
				<td></td>
			</tr>
		`;
	}

	#formatValue(metric: Metric): string
	{
		if (metric.code === 'vibecodeconnector.cowork_active_minutes')
		{
			return String(Number((Number(metric.total) / 60).toFixed(2)));
		}

		return String(metric.total);
	}

	#renderSuper(): HTMLElement
	{
		return Tag.render`<span class="intranet-annual-summary-list__super">
			${Text.encode(Loc.getMessage('INTRANET_AS_ADMIN_POPUP_SUPER_RESULT') ?? '')}
		</span>`;
	}
}
