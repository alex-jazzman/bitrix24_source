import { OpenSummary } from '../feature/open-summary/open-summary';
import { SummaryPopup } from '../component/popup/popup';
import { EditMetrics } from '../feature/edit-metrics/edit-metrics';
import { MetricEditorPopup } from '../component/metric-editor/metric-editor';

export class AnnualSummaryAdmin
{
	static #instance: AnnualSummaryAdmin;
	#feature = new OpenSummary();
	#popup: SummaryPopup;
	#previewUserId: number | null = null;
	#editor = new EditMetrics((userId) => {
		BX.Main.gridManager.getById('intranet_annual_summary_users')?.instance.reloadTable();
		if (this.#previewUserId === userId)
		{
			this.#feature.open(userId);
		}
	});

	#editorPopup: MetricEditorPopup;

	constructor()
	{
		this.#popup = this.#createSummaryPopup();
		this.#feature.subscribe((state) => {
			if (state.status === 'closed')
			{
				this.#previewUserId = null;
			}
			this.#popup.render(state);
		});
		this.#editorPopup = this.#createEditorPopup();
		this.#editor.subscribe((state) => this.#editorPopup.render(state));
	}

	#createSummaryPopup(): SummaryPopup
	{
		return new SummaryPopup({
			onClose: () => this.#feature.close(),
			onRetry: () => this.#feature.retry(),
		});
	}

	#createEditorPopup(): MetricEditorPopup
	{
		return new MetricEditorPopup({
			onClose: () => this.#editor.close(),
			onGenerate: () => this.#editor.generate(),
			onSave: () => {
				void this.#editor.save();
			},
			onChange: (code, value) => this.#editor.setValue(code, value),
		});
	}

	static open(userId: number): void
	{
		if (!Number.isSafeInteger(userId) || userId <= 0)
		{
			throw new TypeError('A positive user ID is required.');
		}

		if (!this.#instance)
		{
			this.#instance = new AnnualSummaryAdmin();
		}

		if (this.#instance.#popup.isDestroyed())
		{
			this.#instance.#popup = this.#instance.#createSummaryPopup();
		}

		this.#instance.#previewUserId = userId;
		this.#instance.#feature.open(userId);
	}

	static edit(userId: number): void
	{
		if (!Number.isSafeInteger(userId) || userId <= 0)
		{
			throw new TypeError('A positive user ID is required.');
		}

		if (!this.#instance)
		{
			this.#instance = new AnnualSummaryAdmin();
		}

		if (this.#instance.#editorPopup.isDestroyed())
		{
			this.#instance.#editorPopup = this.#instance.#createEditorPopup();
		}

		void this.#instance.#editor.open(userId);
	}
}
