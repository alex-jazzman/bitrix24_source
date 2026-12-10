import { defineComponent } from 'ui.vue3';

import { MemberAdd } from '../component/member-add/member-add';
import { MemberList } from '../component/member-list/member-list';
import { StorageOptions } from '../component/storage-options/storage-options';
import { TestId } from '../const/rights-popup';

// every change is stored at once, as in disk.sharing-access-popup, so the window has no buttons of its own
export const App = defineComponent({
	name: 'DiskRightsPopupApp',
	components: {
		MemberAdd,
		MemberList,
		StorageOptions,
	},
	setup(): { TestId: typeof TestId }
	{
		return { TestId };
	},
	template: `
		<div class="disk-rights-popup__body" :data-testid="TestId.popup">
			<div class="disk-rights-popup__card">
				<MemberAdd/>
				<MemberList/>
				<StorageOptions/>
			</div>
		</div>
	`,
});
