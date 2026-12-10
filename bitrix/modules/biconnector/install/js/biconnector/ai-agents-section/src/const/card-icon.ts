/**
 * Keys match the server scenario catalog, values name the card art the component template renders
 * (the 3D plate images/cards/<name>.webp).
 */
export const CardIcon: { readonly [cardId: string]: string } = Object.freeze({
	prepare_report: 'report',
	configure_dashboard: 'dashboard',
	work_with_datasets: 'datasets',
	describe_metrics: 'metrics',
	find_anomalies: 'anomalies',
	explain_trends: 'dynamics',
	prepare_insights: 'conclusions',
	test_hypotheses: 'hypotheses',
});
