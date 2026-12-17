import { bookingStore } from 'booking.lib.store';
import { AnalyticsCSection, Model, Module } from 'booking.const';

export function getCSection(): $Values<typeof AnalyticsCSection>
{
	const embedItems = bookingStore.get()?.state?.[Model.Interface]?.embedItems || [];
	const fromCrm = embedItems.some((item) => item.moduleId === Module.Crm);

	return fromCrm ? AnalyticsCSection.crm : AnalyticsCSection.booking;
}
