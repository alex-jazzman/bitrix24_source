import { bookingStore } from 'booking.lib.store';
import { Model } from 'booking.const';

export { getCSection } from '../lib';

function wizardGetter(name: string): boolean
{
	return bookingStore.get().getters[`${Model.ResourceCreationWizard}/${name}`] === true;
}

export function isCreateMode(): boolean
{
	return !wizardGetter('isEditMode') && !wizardGetter('isCopyMode');
}
