import { BX } from '../internal/global';
import { ajax } from './ajax';
import './actions';
import './forms';
import './page';
import { userOptions } from './user-options';

/**
 * Entry point of `core_ajax.js`, the file pages still load by its old path.
 *
 * It is built from the same modules as `index.ts` and carries none of the kernel: whatever it
 * needs from it is read off the global, the way the old file did. Inside `core.js` this entry is
 * not used, and a page that loads the file after the kernel already has `BX.ajax` - then nothing
 * is published, replaced or subscribed again. The modules above only complete the local `ajax`
 * function, so evaluating them before the check leaves the page as it was.
 *
 * Without the kernel the file still needs `BX` with `addCustomEvent` and `debug` in place, as
 * the old one did, and the rest of the kernel by the time a request is made.
 */

if (!BX.ajax)
{
	// the kernel loaded after this file keeps what it publishes, see `index.ts`
	BX.ajax = ajax;
	BX.userOptions = userOptions;
	BX.addCustomEvent('onAjaxFailure', BX.debug);
}
