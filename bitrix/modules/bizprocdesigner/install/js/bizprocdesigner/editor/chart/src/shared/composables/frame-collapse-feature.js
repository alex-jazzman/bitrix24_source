import { computed, type ComputedRef } from 'ui.vue3';
import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../entities/blocks/stores';
import { useFeature } from './feature';

export type UseFrameCollapseFeature = {
	isAvailable: ComputedRef<boolean>,
};

// Gates the frame actions only: collapse, stacking order and overlapping frames. A saved collapsed
// state is shown and can be expanded regardless of the flag.
export function useFrameCollapseFeature(): UseFrameCollapseFeature
{
	const { isFeatureAvailable } = useFeature();
	const store = diagramStore();

	return {
		isAvailable: computed((): boolean => {
			return !store.isViewMode && isFeatureAvailable(FeatureCode.frameCollapse);
		}),
	};
}
