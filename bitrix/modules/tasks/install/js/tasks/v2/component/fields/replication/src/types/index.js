export interface PeriodRuleGenerator
{
	generateSchedule(time: string): string;
	generateDeadlineRhythm(): string;

	// Daily template-only legacy month-interval rhythm; other periods omit it.
	generateLegacyMonthInterval?(): string;
}
