/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_core_events, main_loader, ui_a11y, ui_buttons, ui_designTokens_air, pull_client, disk_documentHeader, ui_alerts, ui_notification) {
	'use strict';

	var helper_umd$1 = {exports: {}};

	var helper_umd = helper_umd$1.exports;

	var hasRequiredHelper_umd;

	function requireHelper_umd () {
		if (hasRequiredHelper_umd) return helper_umd$1.exports;
		hasRequiredHelper_umd = 1;
		(function (module, exports) {
			(function(Me,je){je(exports);})(helper_umd,function(Me){const je={fetchTimeoutMs:1e4,fetchRetries:3,refreshFileTimeoutMs:15e3,recreateTimeoutMs:3e4,recreateRetries:2,createReadyTimeoutMs:6e4,firstLoadRetries:2,firstLoadBudgetMs:9e4,noSignalNoticeMs:6e4,dsRequestRecoveryMs:6e4};class R extends Error{constructor(e,t,i){super(t??e,i!==void 0?{cause:i}:void 0),this.name="VibeOfficeError",this.code=e,Object.setPrototypeOf(this,R.prototype);}}class pi extends R{constructor(e){super("reopen-loop-stopped"),this.mayHaveUnsavedChanges=e;}}function St(){const r=$e(16);if(r===void 0)return;let e;return {nextTraceparent(){const t=$e(8,e);if(t!==void 0)return e=t,`00-${r}-${t}-00`}}}function $e(r,e){try{const t=globalThis.crypto,i=t==null?void 0:t.getRandomValues;if(typeof i!="function")return;for(let n=0;n<2;n++){const s=new Uint8Array(r);i.call(t,s);const o=Array.from(s,a=>a.toString(16).padStart(2,"0")).join("");if(o.length===r*2&&/^[0-9a-f]+$/.test(o)&&/[1-9a-f]/.test(o)&&o!==e)return o}}catch{return}}class J extends R{constructor(e,t,i,n,s,o=false,a,l={}){super("refresh-fetch-failed",e),this.retryable=t,this.httpStatus=i,this.lastHttpStatus=n,this.serverCode=s,this.retryAfterPresent=o,this.retryAfterMs=a,this.name="RefreshFetchError",this.transport=Object.freeze({...l}),Object.setPrototypeOf(this,J.prototype);}}function De(r,e,t,i,n,s=false,o,a){return new J(r,e,t,i,n,s,o,a)}function Je(r){return r instanceof J?{...r.transport,...r.httpStatus===void 0?{}:{httpStatus:r.httpStatus},...r.lastHttpStatus===void 0||r.lastHttpStatus===r.httpStatus?{}:{lastHttpStatus:r.lastHttpStatus}}:{}}function Ye(r){switch(r){case "not_active":case "saving_in_progress":case "save_refused":case "no_capacity":return r;default:return}}function it(r){return r instanceof J&&!r.retryable&&r.httpStatus===409&&r.serverCode==="not_active"&&!r.retryAfterPresent}class Z extends R{constructor(e,t,i){super("session-dead",e,t),this.httpStatus=i,this.retryable=false,this.name="SessionDeadError",Object.setPrototypeOf(this,Z.prototype);}}class we extends R{constructor(e="refresh_url returned 409 save_refused"){super("save-refused",e),this.retryable=false,this.httpStatus=409,this.name="SaveRefusedError",Object.setPrototypeOf(this,we.prototype);}}class be extends R{constructor(e="refresh_url returned 503 no_capacity"){super("no-capacity",e),this.retryable=false,this.httpStatus=503,this.name="NoCapacityError",Object.setPrototypeOf(this,be.prototype);}}function Ct(r){var i;if(!r||typeof r!="object")throw new R("invalid-open-config","openConfig is not an object");const e=r.urls,t=!!e&&Object.prototype.hasOwnProperty.call(e,"cookie_touch");if(!e||!e.api_js||!e.events||!e.refresh&&!t)throw new R("invalid-open-config","openConfig.urls incomplete");if(!r.vo_sess)throw new R("invalid-open-config","openConfig.vo_sess missing");if(!r.session_id||!r.doc_id||!r.editor_key)throw new R("invalid-open-config","openConfig identity fields missing");if(!r.config||typeof r.config!="object")throw new R("invalid-open-config","openConfig.config missing");if(((i=r.config.document)==null?void 0:i.key)!==r.editor_key)throw new R("invalid-open-config","config.document.key != editor_key");return {docId:r.doc_id,sessionId:r.session_id,editorKey:r.editor_key,rev:r.rev,voSess:r.vo_sess,apiJsUrl:e.api_js,eventsUrl:e.events,refreshUrl:e.refresh??"",recoveryConfigUrl:typeof e.recovery_config=="string"?e.recovery_config:void 0,cookieTouchUrl:typeof e.cookie_touch=="string"?e.cookie_touch:void 0,rawCookieTouch:t?{present:true,value:e.cookie_touch}:{present:false},readyUrl:typeof e.ready=="string"?e.ready:void 0,loadAttemptId:typeof r.load_attempt_id=="string"?r.load_attempt_id:void 0,config:r.config}}function At(r,e,t){var o;if(!((o=r==null?void 0:r.urls)!=null&&o.refresh))throw new R("invalid-open-config","refresh config urls incomplete");const i={...r,vo_sess:e},n=Ct(i);t?n.refreshUrl=t:n.refreshUrl=i.urls.refresh;const s=r.ds_session;return (s==="alive"||s==="lost")&&(n.dsSession=s),n}function Tt(r){return r.replace(/\/s\/[^/]+\//,"/s/***/")}function qe(r){try{return new URL(r,typeof location<"u"?location.href:void 0)}catch{return}}function nt(r,e){if(e.docId!==r.docId||e.sessionId!==r.sessionId)throw new R("invalid-open-config","refresh config belongs to another document or session")}function rt(r,e){const t=qe(r),i=qe(e),n=typeof location<"u"?location.origin:"",s=t!==void 0&&i!==void 0&&(i.protocol==="https:"||i.protocol==="http:"&&(t.protocol==="http:"||i.origin===n));if(t===void 0||i===void 0||!s||i.origin!==t.origin)throw new R("api-js-load-failed",`refused api.js url ${Tt(e)}`)}function Be(r,e){const t=qe(r),i=qe(e);return t===void 0||i===void 0||i.origin===""||i.origin==="null"?false:i.origin===t.origin}function Mt(r){const e=new URLSearchParams(r.search);return e.sort(),e.toString()}function Qe(r,e){if(r===e)return  true;const t=qe(r),i=qe(e);return t===void 0||i===void 0?false:t.origin===i.origin&&t.pathname===i.pathname&&Mt(t)===Mt(i)}function vi(r,e){const t=r.includes("?");return /[?&]vo_sess=/.test(r)?r:`${r}${t?"&":"?"}vo_sess=${encodeURIComponent(e)}`}function mi(r,e){return new Promise((t,i)=>{const n=()=>{clearTimeout(s),e==null||e.removeEventListener("abort",n),i(De("refresh_url request cancelled",false));},s=setTimeout(()=>{e==null||e.removeEventListener("abort",n),t();},r);e==null||e.addEventListener("abort",n,{once:true}),e!=null&&e.aborted&&n();})}const st=3e4;function ot(r){return r===void 0?Number.POSITIVE_INFINITY:r-performance.now()}function Fe(r,e){if(r.aborted||performance.now()>=e)throw De("refresh_url request cancelled or timed out",true)}async function at(r,e){var t;if(typeof r.json=="function")try{const i=await Promise.race([r.json(),e]),n=(t=i==null?void 0:i.error)==null?void 0:t.code;return typeof n=="string"?n:void 0}catch(i){if(i instanceof J)throw i;return}}function dt(r,e=false){var n,s;const t=(s=(n=r.headers)==null?void 0:n.get)==null?void 0:s.call(n,"Retry-After");if(t==null||!/^\d+$/.test(t.trim()))return;const i=Number.parseInt(t,10)*1e3;return e?i:Math.min(i,st)}async function kt(r,e,t){var k,b,S,O,v,M,D,_,j,N,Y,ae;const i=vi(r,e);let n,s,o=false,a=0;const l=(k=t.series)==null?void 0:k.saving;t.series&&(t.series.saving=t.singleRequest?l:void 0);let c=(l==null?void 0:l.backoffSteps)??0,u=(l==null?void 0:l.waits)??0,h=false,f,p,m=false;const w=t.timing??t.series;let g=w==null?void 0:w.firstStartedAt;const y=ie=>{var G;try{(G=t.onFailure)==null||G.call(t,ie);}catch{}},T=()=>{var ie;try{(ie=t.checkExpiry)==null||ie.call(t);}catch{}};for(let ie=0;ie<=t.retries;ie++){if(T(),(b=t.signal)!=null&&b.aborted)throw De("refresh_url request cancelled",false);if(ot(t.deadlineAt)<=0){o=true;break}if(a>0){c++;const A=1e3*2**Math.min(c-1,5)+Math.floor(Math.random()*500),U=Math.min(Math.max(s??0,A),st);if(s=void 0,U>=ot(t.deadlineAt)){h&&t.series&&(t.series.saving={backoffSteps:c,waits:u,delayMs:U}),o=true;break}if(h)try{(S=t.onWait)==null||S.call(t,{code:"saving",retryAfterMs:U,attempt:u});}catch{}if(await mi(U,t.signal),T(),(O=t.signal)!=null&&O.aborted)throw De("refresh_url request cancelled",false)}if(h=false,ot(t.deadlineAt)<=0){o=true;break}a++;let ue,ne={},ve,Ae;const F=(A,U,V=ue)=>De(A,U,V,void 0,ve,ne.retryAfterPresent??false,Ae,ne),P=new AbortController,Q=Math.min(performance.now()+t.timeoutMs,t.deadlineAt??1/0);let me;const z=new Promise((A,U)=>{me=U;});z.catch(()=>{});const X=()=>{me(De("refresh_url request cancelled or timed out",true)),P.abort();};(v=t.signal)==null||v.addEventListener("abort",X,{once:true}),(M=t.signal)!=null&&M.aborted&&X();const he=setTimeout(X,Math.max(0,Q-performance.now()));try{T(),Fe(P.signal,Q),m||(m=!0,p=St());const A=p==null?void 0:p.nextTraceparent(),U={accept:"application/json"};if(A!==void 0){const[,I,x]=A.split("-");ne={requestTraceId:I,requestSpanId:x},U.traceparent=A;}Fe(P.signal,Q);const V=Date.now();g===void 0&&(g=V,w&&(w.firstStartedAt=V)),U.accept=((D=t.diagnosticAccept)==null?void 0:D.call(t,V,g))??"application/json",(_=t.onRequest)==null||_.call(t);const K=await Promise.race([fetch(i,{method:"GET",signal:P.signal,credentials:"omit",headers:U}),z]);if(ue=K.status,f=K.status,ne={...ne,retryAfterPresent:((N=(j=K.headers)==null?void 0:j.get)==null?void 0:N.call(j,"Retry-After"))!=null},Ae=dt(K,t.singleRequest),T(),Fe(P.signal,Q),K.status===401||K.status===403)throw new Z(`refresh_url returned ${K.status}`,void 0,K.status);if(t.documentReconciliation&&K.status===404)throw ve=await at(K,z),Fe(P.signal,Q),F("recovery config returned 404",ve!=="unknown_session",K.status);if(t.documentReconciliation&&K.status===429)throw F("recovery config was rate limited",!0,K.status);if(K.status===409){const I=dt(K,t.singleRequest),x=await at(K,z);if(ve=x,ne={...ne,...Ye(x)===void 0?{}:{responseCode:Ye(x)}},Fe(P.signal,Q),x==="save_refused")throw new we;if(x==="saving_in_progress"){if(h=!0,u++,ie--,n=F(`refresh_url returned ${K.status}`,!0,K.status),s=I,t.singleRequest){c++;const re=Math.min(1e3*2**Math.min(c-1,5),st),ce=Math.max(I??0,re+Math.floor(Math.random()*500));t.series&&(t.series.saving={backoffSteps:c,waits:u,delayMs:ce});break}continue}if(I===void 0)throw F(`refresh_url returned ${K.status}`,!1,K.status);n=F(`refresh_url returned ${K.status}`,!0,K.status),y(n),s=I;continue}if(K.status>=500){if(K.status===503){const I=await at(K,z);if(ne={...ne,...Ye(I)===void 0?{}:{responseCode:Ye(I)}},Fe(P.signal,Q),I==="no_capacity")throw new be}n=F(`refresh_url returned ${K.status}`,!0,K.status),y(n),s=dt(K);continue}if(!K.ok)throw F(`refresh_url returned ${K.status}`,!1,K.status);const L=await Promise.race([K.json(),z]);return T(),Fe(P.signal,Q),t.series&&(t.series.saving=void 0),L}catch(A){if((Y=t.signal)!=null&&Y.aborted)throw De("refresh_url request cancelled",false);if(A instanceof Z||A instanceof we||A instanceof be||A instanceof J&&!A.retryable)throw A;if(n=A instanceof J?F(A.message,A.retryable,A.httpStatus??ue):F("refresh_url transport or response failed",true,ue),y(n),ue===void 0&&t.retryWithoutStatus===false)throw n}finally{clearTimeout(he),(ae=t.signal)==null||ae.removeEventListener("abort",X);}}throw De(o?"refresh_url retry budget exhausted":"refresh_url exhausted retries",n instanceof J?n.retryable:true,n instanceof J?n.httpStatus:void 0,f,n==null?void 0:n.serverCode,n==null?void 0:n.retryAfterPresent,n==null?void 0:n.retryAfterMs,n==null?void 0:n.transport)}function Lt(r){var n,s;const e=(s=(n=r.headers)==null?void 0:n.get)==null?void 0:s.call(n,"X-VO-Session-Remaining-Ms");if(e==null)return {kind:"absent"};const t=e.replace(/^[ \t]+|[ \t]+$/g,"");if(t.length===0||/[^0-9]/.test(t))return {kind:"invalid"};const i=Number(t);return Number.isSafeInteger(i)?{kind:"valid",remainingMs:i}:{kind:"invalid"}}function It(r){if(typeof r!="string"||!/^https?:\/\//i.test(r))throw new TypeError;const e=new URL(r);if(e.username||e.password)throw new TypeError;return e}function Pt(r,e,t){try{const i=It(r),n=`/v1/sessions/${encodeURIComponent(e)}/config`;if(i.pathname.endsWith(n)&&typeof t=="string"&&!/[?#]/.test(t)){const s=It(t),o=i.pathname.slice(0,-n.length);if(s.origin===i.origin&&s.pathname===`${o}/session-cookie/${encodeURIComponent(e)}/touch`)return s.href}}catch{}throw new R("invalid-open-config","invalid cookie-touch route")}function gi(r,e,t,i){if(!i.present)return r;const n=Pt(e,t,i.value);if(r!==void 0&&n!==r)throw new R("invalid-open-config","cookie-touch route changed during refresh");return r}class yi{constructor(e){this.options=e,this.nowMono=e.nowMono??(()=>performance.now()),this.nowWall=e.nowWall??(()=>Date.now()),this.legacyExpiresAtMono=this.nowMono()+(Date.parse(e.originalExpiresAt)-this.nowWall()),this.snapshot=e.requireVerification?{mode:"pending",expiresAtMono:1/0}:{mode:"legacy",expiresAtMono:this.legacyExpiresAtMono};}getExpiresAt(){return this.snapshot.expiresAtMono}isExpired(){return this.nowMono()>=this.getExpiresAt()}hasServerMeasurement(){return this.snapshot.mode==="server"}recordServerResponse({sentMono:e,sentWall:t,receivedMono:i,remainingMs:n}){const s=Math.max(0,this.nowMono()-e,this.nowWall()-t);if(n<=s)return this.invalidateAdmission(),"retry";this.lowerBound={mono:e+n,wall:t+n};const o=this.hasServerMeasurement()?this.getExpiresAt():1/0;return this.tightenServerBound(o,i+n+1),"admitted"}recordPostReadyServerResponse({receivedMono:e,remainingMs:t}){const i=this.getExpiresAt();this.tightenServerBound(Number.isFinite(i)?i:1/0,e+t+1);}canAdmitSavedLowerBound(){return this.lowerBound!==void 0&&this.nowMono()<this.lowerBound.mono&&this.nowWall()<this.lowerBound.wall}invalidateAdmission(){this.lowerBound=void 0;}fallbackToLegacyCalendar(){if(this.hasServerMeasurement())return this.canAdmitSavedLowerBound();if(!Number.isFinite(this.legacyExpiresAtMono))throw new R("invalid-open-config","invalid session expiry");return this.snapshot={mode:"legacy",expiresAtMono:this.legacyExpiresAtMono},!this.isExpired()}tightenServerBound(e,t){var n,s;const i=Math.min(e,t);this.snapshot={mode:"server",expiresAtMono:i},i<e&&((s=(n=this.options).onTightened)==null||s.call(n));}}const ct=6e5,Dt=1e4,_t=1e4,lt=2147483647;class oe extends R{constructor(){super("refresh-fetch-failed","document cookie renewal failed");}}function wi(r){var V,K;let e;try{e=new URL(r.getModel().refreshUrl,location.href);}catch{throw new R("invalid-open-config","invalid cookie renewal origin")}if(!["https:","http:"].includes(e.protocol))throw new R("invalid-open-config","invalid cookie renewal origin");const t=r.expiresAt??performance.now()+(Date.parse(r.originalExpiresAt)-Date.now());if(!r.sessionExpiry&&!Number.isFinite(t))throw new R("invalid-open-config","invalid original session expiry");const i=new AbortController;let n=false,s=false,o,a;const l=r.sessionExpiry,c=()=>(l==null?void 0:l.getExpiresAt())??t;let u=false,h=false,f=false,p=new AbortController,m,w=-1/0,g=-1/0,y=-1/0,T,k;function b(){var L;n||(n=true,clearTimeout(T),clearTimeout(k),i.abort(),ne(),(L=r.signal)==null||L.removeEventListener("abort",b),window.removeEventListener("online",D),window.removeEventListener("pageshow",D),document.removeEventListener("visibilitychange",_));}function S(){n||(o=new Z("document session expired"),b(),r.onSessionClosed("expired"));}function O(){if(clearTimeout(k),!u||n)return;const L=c()-performance.now();if(Number.isFinite(L)){if(L<=0){S();return}k=setTimeout(O,Math.min(Math.ceil(L),lt));}}function v(L=ct){clearTimeout(T),u&&!n&&!s&&(T=setTimeout(M,L));}function M(){me().catch(()=>{});}function D(){const L=Math.max(performance.now()-w,Date.now()-g);!n&&!s&&L>=ct&&performance.now()-y>=Dt&&M();}function _(){document.visibilityState==="visible"&&D();}function j(L,I=i.signal){return I.aborted?Promise.reject(o??new oe):new Promise((x,re)=>{const ce=()=>{clearTimeout(Ee),re(o??new oe);},Ee=setTimeout(()=>{I.removeEventListener("abort",ce),x();},L);I.addEventListener("abort",ce,{once:true});})}async function N(L=r.getModel(),I=i.signal,x=_t){const re=new URL(r.pinnedCookieTouchUrl??L.cookieTouchUrl,e.origin);if(re.origin!==e.origin||re.username||re.password||re.hash)throw new oe;if(I.aborted)throw o??new oe;re.searchParams.set("vo_sess",L.voSess);const ce=new AbortController,Ee=()=>{clearTimeout(ge),ce.abort();},ge=setTimeout(Ee,x);I.addEventListener("abort",Ee,{once:true});let se;const ye=new Promise((W,ke)=>{se=()=>ke(o??new oe),ce.signal.addEventListener("abort",se,{once:true});}),Te=performance.now(),xe=Date.now();try{return {response:await Promise.race([fetch(re.href,{method:"GET",credentials:"include",cache:"no-store",redirect:"error",headers:{Accept:"*/*"},signal:ce.signal}),ye]),sentMono:Te,sentWall:xe,receivedMono:performance.now()}}finally{clearTimeout(ge),ce.signal.removeEventListener("abort",se),I.removeEventListener("abort",Ee);}}function Y(){f=false,l==null||l.invalidateAdmission(),p.abort(),p=new AbortController;}function ae(){h=true,Y();}function ie(){h=false,Y();}function G(L){L.persisted&&ae();}function ue(L){L.persisted&&ie();}function ne(){document.removeEventListener("freeze",ae),document.removeEventListener("resume",ie),window.removeEventListener("pagehide",G),window.removeEventListener("pageshow",ue);}function ve(){return !!l&&f&&!h&&!n&&(l.hasServerMeasurement()?l.canAdmitSavedLowerBound():!l.isExpired())}async function Ae(L,I){if(!l||!r.pinnedCookieTouchUrl)throw new oe;const x=r.getModel();f=false;const re=()=>{if(I.expired())throw new R("recovery-failed","first load budget exhausted");if(L.aborted||i.signal.aborted||x!==r.getModel())throw new R("editor-create-failed","first load cancelled")};(m==null?void 0:m.owner)!==L&&(m={owner:L,retries:0});const ce=m,Ee=()=>Math.min(1e3*2**ce.retries+++Math.random()*500,3e4);let ge=ce.confirmedPage===p.signal?Ee():0;for(;;){re();const se=p.signal,ye=new AbortController,Te=()=>ye.abort(),xe=[L,i.signal,se];for(const W of xe)W.addEventListener("abort",Te,{once:true});try{const W=I.remainingMs();if(W<=0){re();continue}if(h||ge>=W){await j(Math.min(Math.max(1,Math.ceil(W)),lt),ye.signal);continue}if(ge>0&&await j(ge,ye.signal),re(),ye.signal.aborted)continue;const ke=I.remainingMs();if(ke<=0){re();continue}const Ke=await N(x,ye.signal,Math.min(_t,Math.max(1,Math.ceil(ke)))).catch(()=>{});if(re(),ye.signal.aborted)continue;if(Ke){const{response:tt}=Ke,{status:Se,type:ee}=tt;if(ee!=="opaque"&&ee!=="opaqueredirect"&&Se!==0&&Se!==429&&Se<500){if(Se===401||Se===403)throw new Z("document cookie authorization failed",void 0,Se);if(Se!==204)throw new J("unexpected cookie-touch status",!1,Se);const B=Lt(tt);if(B.kind==="invalid")throw new J("invalid session remaining header",!1,Se);if(B.kind==="valid")f=l.recordServerResponse({...Ke,remainingMs:B.remainingMs})==="admitted";else if(l.hasServerMeasurement())f=l.canAdmitSavedLowerBound();else if(f=l.fallbackToLegacyCalendar(),!f)throw new Z("document session expired");if(ve()){ce.confirmedPage=se,F();return}}}ge=Ee();}catch(W){if(!se.aborted)throw W}finally{for(const W of xe)W.removeEventListener("abort",Te);se.aborted&&(ge=0);}}}function F(){w=performance.now(),g=Date.now();}async function P(){const L=await N().catch(()=>{});if(!(!L||n)){if(L.response.status===204){const I=Lt(L.response);I.kind==="valid"&&(l==null||l.recordPostReadyServerResponse({receivedMono:L.receivedMono,remainingMs:I.remainingMs})),F();}return L.response.status}}async function Q(){var L;try{for(let I=0;I<3;I++){if(performance.now()>=c()&&S(),n)throw o??new oe;const x=await P();if(n)throw o??new oe;if(performance.now()>=c())throw S(),o;if(x===204)return;if(x===401||x===403)throw (L=r.onDenied)!=null&&L.call(r,x)?(s=!0,clearTimeout(T),new oe):(o=new Z("document cookie authorization failed",void 0,x),b(),r.onSessionClosed("expired"),o);I<2&&await j(1e3*2**I+Math.random()*500);}throw y=performance.now(),new oe}finally{v();}}function me(){if(performance.now()>=c()&&S(),n)return Promise.reject(o??new oe);const L=r.pinnedCookieTouchUrl??r.getModel().cookieTouchUrl;if(!L)return Promise.resolve();try{const I=new URL(L,e.origin);if(I.origin!==e.origin||I.username||I.password||I.hash)return Promise.reject(new oe)}catch{return Promise.reject(new oe)}return a?z(a.promise):s?Promise.reject(new oe):performance.now()-y<Dt?Promise.reject(new oe):z(X("automatic",async()=>(await Q(),"fresh")))}function z(L){return L.then(I=>{if(I!=="fresh")throw new oe})}function X(L,I){const x={kind:L,promise:void 0};return a=x,x.promise=I().finally(()=>{a===x&&(a=void 0);}),x.promise}function he(){if((a==null?void 0:a.kind)==="controlled")return a.promise;const L=a==null?void 0:a.promise;return X("controlled",()=>A(L))}async function A(L){if(performance.now()>=c()&&S(),n)return "temporary";if(L)try{await L;}catch{}if(n)return "temporary";if(!s)return "fresh";const I=await P();return n?"temporary":performance.now()>=c()?(S(),"temporary"):I===204?(s=false,v(),"fresh"):I===401||I===403?"denied":"temporary"}function U(){if(u||n)return;if(u=true,ne(),window.addEventListener("online",D),window.addEventListener("pageshow",D),document.addEventListener("visibilitychange",_),w!==-1/0){const I=Math.max(performance.now()-w,Date.now()-g);v(Math.max(0,ct-I));}const L=c()-performance.now();Number.isFinite(L)&&(clearTimeout(k),k=setTimeout(O,Math.max(0,Math.min(Math.ceil(L),lt))));}return (V=r.signal)!=null&&V.aborted?b():((K=r.signal)==null||K.addEventListener("abort",b,{once:true}),r.deferBackground?(document.addEventListener("freeze",ae),document.addEventListener("resume",ie),window.addEventListener("pagehide",G),window.addEventListener("pageshow",ue)):U()),{ensureFresh:me,resumeOnce:he,verifyBeforeResources:Ae,canStartResources:ve,startBackground:U,refreshExpiry:O,stop:b}}const bi="0.1.0+bc8fd3406ac82209f13b03f982aad0b9e8ebd7c929443136df8b48490220bef9";function Ot({requestTraceId:r,requestSpanId:e,...t}){return JSON.stringify(t,Object.keys(t).sort())}function ut(r,e){if(r.length>=10)return;const t=Ot(e);r.some(i=>Ot(i)===t)||r.push(Object.freeze({...e}));}class Ri{constructor(){this.listeners=new Map;}on(e,t){let i=this.listeners.get(e);return i||(i=new Set,this.listeners.set(e,i)),i.add(t),()=>{var n;(n=this.listeners.get(e))==null||n.delete(t);}}emit(e,...t){const i=this.listeners.get(e);if(i)for(const n of [...i])try{n(...t);}catch{}}clear(){this.listeners.clear();}}async function Kt(r,e){if(e.aborted)return "cancelled";const{readyUrl:t,loadAttemptId:i,editorKey:n,voSess:s}=r;if(!t||!i)return "unsupported";const o=performance.now()+3e3;let a,l=false;for(let c=0;c<2;c++){const u=o-performance.now();if(e.aborted)return "cancelled";if(u<=0)return "failed";const h=new AbortController;let f;const p=new Promise((w,g)=>{f=()=>{h.abort(),g(new Error("ready acknowledgement stopped"));};});p.catch(()=>{});const m=setTimeout(f,u);e.addEventListener("abort",f,{once:true});try{l||(l=!0,a=St());const w=a==null?void 0:a.nextTraceparent(),g={"Content-Type":"application/json",Authorization:`Bearer ${s}`};if(w!==void 0&&(g.traceparent=w),e.aborted)return "cancelled";if(performance.now()>=o)return "failed";const y=await Promise.race([fetch(t,{method:"POST",credentials:"omit",signal:h.signal,headers:g,body:JSON.stringify({editor_key:n,load_attempt_id:i})}),p]);if(e.aborted)return "cancelled";if(performance.now()>=o)return "failed";if(y.status===204)return "confirmed";if(y.status===409)return await Si(y,e,o,p);if(y.status<500||y.status>599)return "rejected"}catch{if(e.aborted)return "cancelled"}finally{clearTimeout(m),e.removeEventListener("abort",f);}}return "failed"}function Ei(r){if(typeof r!="object"||r===null||!("error"in r))return  false;const e=r.error;return typeof e!="object"||e===null||!("code"in e)?false:e.code==="stale_attempt"}async function Si(r,e,t,i){try{if(typeof r.json!="function")return "rejected";const n=await Promise.race([r.json(),i]);return e.aborted?"cancelled":performance.now()>=t?"failed":Ei(n)?"stale":"rejected"}catch{return e.aborted?"cancelled":performance.now()>=t?"failed":"rejected"}}const Ge="vibeoffice-ds-api-js",Ci=6e4,Ai=/api\/documents\/api.js/i;function Ue(){return window}function $(r,e){return new R("api-js-load-failed",r,e)}function He(r){for(const e of document.querySelectorAll(`script[src], #${Ge}`))if(e!==r&&(e.id===Ge||e.tagName==="SCRIPT"&&Ai.test(e.src)))return  true;return  false}function Ft(r){const e=t=>{var i;r.removeEventListener("load",e),r.removeEventListener("error",e),t.type==="load"&&((i=Ue().__vibeofficeApiJsResource)==null||i.observeConstructor());};r.addEventListener("load",e),r.addEventListener("error",e);}class Ti{constructor(e,t){this.url=e,this.script=t,this.pending=true,this.consumers=0,this.browserSettled=false,this.isCurrent=()=>Ue().__vibeofficeApiJsResource===this,this.onLoad=()=>{if(!this.pending||!this.isCurrent())return;this.browserSettled=true;const i=window.DocsAPI,n=i==null?void 0:i.DocEditor;if(!i||typeof n!="function"||n===this.observedConstructor||!this.hasExpectedTag()||He(this.script)){this.fail($("api.js did not provide a current DocEditor"));return}this.pending=false,this.cleanup(),this.accepted={api:i,DocEditor:n,isCurrent:()=>this.isCurrent()&&this.hasExpectedTag()&&this.hasAcceptedConstructor()&&!He(this.script)},this.resolve(this.accepted);},this.onError=i=>{this.browserSettled=true,this.fail($(`failed to load ${Tt(this.url)}`,i));},this.src=t.src,this.promise=new Promise((i,n)=>{this.resolve=i,this.reject=n;}),this.promise.catch(()=>{});}hasExpectedTag(){return this.script.getRootNode()===document&&this.script.id===Ge&&this.script.src===this.src}isInUse(){return this.pending&&this.consumers>0&&this.script.getRootNode()===document}hasAcceptedConstructor(){return this.accepted!==void 0&&window.DocsAPI===this.accepted.api&&this.accepted.api.DocEditor===this.accepted.DocEditor}observeConstructor(){var e;this.pending&&(this.observedConstructor=(e=window.DocsAPI)==null?void 0:e.DocEditor);}start(e){this.observeConstructor(),this.script.addEventListener("load",this.onLoad),this.script.addEventListener("error",this.onError),this.timer=setTimeout(()=>{this.fail($("api.js load timed out"));},Math.max(0,e-performance.now()));}wait(e){return this.consumers++,new Promise((t,i)=>{var c,u;let n=false,s;const o=(h,f)=>{var p;n||(n=true,clearTimeout(s),(p=e.signal)==null||p.removeEventListener("abort",a),this.consumers--,f?t(f):i(h),this.pending&&this.consumers===0&&this.fail($("api.js load has no active consumers")));},a=()=>{var h;return o($("api.js wait cancelled",(h=e.signal)==null?void 0:h.reason))},l=()=>e.deadlineAt!==void 0&&performance.now()>=e.deadlineAt;this.promise.then(h=>{var f;(f=e.signal)!=null&&f.aborted?a():l()?o($("api.js wait timed out")):h.isCurrent()?o(void 0,h):o($("api.js generation was replaced"));},h=>o(h)),(c=e.signal)==null||c.addEventListener("abort",a,{once:true}),(u=e.signal)!=null&&u.aborted?a():l()?o($("api.js wait timed out")):e.deadlineAt!==void 0&&(s=setTimeout(()=>o($("api.js wait timed out")),e.deadlineAt-performance.now()));})}settled(e){return new Promise((t,i)=>{var c,u;let n=false,s;const o=h=>{var f;n||(n=true,clearTimeout(s),(f=e.signal)==null||f.removeEventListener("abort",a),h===void 0?t():i(h));},a=()=>{var h;return o($("api.js wait cancelled",(h=e.signal)==null?void 0:h.reason))};if((c=e.signal)!=null&&c.aborted){a();return}const l=e.deadlineAt;if(l!==void 0&&performance.now()>=l){o($("api.js wait timed out"));return}(u=e.signal)==null||u.addEventListener("abort",a,{once:true}),l!==void 0&&Number.isFinite(l)&&(s=setTimeout(()=>o($("api.js wait timed out")),l-performance.now())),this.promise.then(()=>o(),()=>o());})}retire(){this.pending&&(this.pending=false,this.cleanup(),this.reject($("api.js generation was reset"))),this.isCurrent()&&delete Ue().__vibeofficeApiJsResource,this.script.remove();}cleanup(){clearTimeout(this.timer),this.script.removeEventListener("load",this.onLoad),this.script.removeEventListener("error",this.onError),this.browserSettled||Ft(this.script);}fail(e){!this.pending||!this.isCurrent()||(this.pending=false,this.cleanup(),this.reject(e),!He(this.script)&&qt()&&this.retire());}}function ht(r){jt(r,false);}async function Mi(r,e={}){var t,i;for(;;){if((t=e.expired)!=null&&t.call(e))throw $("api.js wait timed out");if((i=e.signal)!=null&&i.aborted)throw $("api.js wait cancelled",e.signal.reason);if(e.deadlineAt!==void 0&&performance.now()>=e.deadlineAt)throw $("api.js wait timed out");const n=ki(r);if(!n){ht(r);return}await n.settled(e);}}function ki(r){const e=Ue().__vibeofficeApiJsResource;if(!(!e||!e.isInUse()||He(e.script))&&!(Qe(e.url,r)&&e.hasExpectedTag()))return e}function jt(r,e){const t=Ue().__vibeofficeApiJsResource,i=document.getElementById(Ge),n=!t&&(i==null?void 0:i.tagName)==="SCRIPT"&&Qe(i.src,r)?i:void 0;if(He((t==null?void 0:t.script)??n))throw $("conflicting api.js script in document");if(t){const s=Qe(t.url,r),o=t.isInUse();if(s&&t.hasExpectedTag()&&(o||t.hasAcceptedConstructor()))return t;if(o||e&&!s)throw $("api.js generation must be reset before changing its URL")}if(!qt())throw $("cannot replace existing DocsAPI");t==null||t.retire(),e&&n&&(Ft(n),n.remove());}function Li(r,e={}){var o;if(typeof window>"u"||typeof document>"u")return Promise.reject($("no DOM environment"));if((o=e.signal)!=null&&o.aborted)return Promise.reject($("api.js wait cancelled",e.signal.reason));if(e.deadlineAt!==void 0&&performance.now()>=e.deadlineAt)return Promise.reject($("api.js wait timed out"));let t;try{t=jt(r,!0);}catch(a){return Promise.reject(a)}if(t)return t.wait(e);const i=document.createElement("script");i.id=Ge,i.type="text/javascript",i.async=true,i.src=r;const n=new Ti(r,i);Ue().__vibeofficeApiJsResource=n,n.start(Math.max(performance.now()+Ci,e.deadlineAt??0));const s=n.wait(e);try{document.head.appendChild(i);}catch(a){n.fail($("failed to append api.js script",a));}return s}function qt(){const r=Object.getOwnPropertyDescriptor(window,"DocsAPI");return r?!r.configurable||!Reflect.deleteProperty(window,"DocsAPI")?false:window.DocsAPI===void 0?true:(Object.defineProperty(window,"DocsAPI",r),false):window.DocsAPI===void 0}class Xe extends R{constructor(){super("editor-create-failed","first instance did not reach appReady"),Object.setPrototypeOf(this,Xe.prototype);}}function ft(r){const e=Ut(r);return e!==void 0?e:Ut(r==null?void 0:r.data)}function Ut(r){if(typeof r!="object"||r===null)return;const e=r.errorCode;return typeof e=="number"&&Number.isFinite(e)?e:void 0}class fe extends R{constructor(e){super("ds-error","editor reported a terminal error",e);const t=ft(e);t!==void 0&&(this.engineCode=t),Object.setPrototypeOf(this,fe.prototype);}}function Ii(r){if(typeof r!="object"||r===null)return  false;const e=r;return e.version===1&&(e.state==="required"||e.state==="resumed")&&typeof e.requestId=="number"&&Number.isSafeInteger(e.requestId)&&e.requestId>0}const Nt=Symbol.for("vibeoffice.helper.native-mount-sequence");function Pi(r){const e=r;let t=e[Nt]??0,i;do{if(!Number.isSafeInteger(t)||t<0||t===Number.MAX_SAFE_INTEGER)throw new R("editor-create-failed","native mount sequence exhausted");e[Nt]=++t,i=`vibeoffice-native-${t}`;}while(r.getElementById(i));return i}class Di{constructor(e){this.placeholder=e,this.owned=true,this.destroying=false;const t=e.parentNode;if(!t||!e.isConnected)throw new R("editor-create-failed","native mount is detached");this.parent=t,this.node=e,this.publicId=e.id,this.id=Pi(e.ownerDocument),this.observer=new MutationObserver(i=>this.capture(i)),this.observer.observe(t,{childList:true}),e.id=this.id;}beforeDestroy(){this.capture(this.observer.takeRecords()),this.destroying=true;}restore(){if(this.restored!==void 0)return this.restored;this.capture(this.observer.takeRecords()),this.observer.disconnect();const e=this.node;return !this.owned||!(e instanceof HTMLElement)||e.parentNode!==this.parent||!e.isConnected||e.id!==this.id||e.ownerDocument.getElementById(this.publicId)?this.restored=false:(e.id=this.publicId,this.restored=true)}capture(e){for(const t of e){if(!this.owned||!Array.from(t.removedNodes).includes(this.node))continue;const i=t.addedNodes.length===1?t.addedNodes[0]:void 0;this.node===this.placeholder&&i instanceof HTMLIFrameElement||this.destroying&&this.node instanceof HTMLIFrameElement&&i instanceof HTMLDivElement&&i.id===this.id?this.node=i:this.owned=false;}}}const Ze=-18,_i="b24_no_capacity";function Oi(r){if(typeof r!="object"||r===null)return;const e=r.warningCode;return typeof e=="string"?e:void 0}const Ki=new Set(["onAppReady","onDocumentReady","onDocumentStateChange","onError","onRequestRefreshFile","onWarning","onInfo","onUserActionStateChanged"]);class Fi{constructor(e,t,i){this.element=e,this.documentServerEvents=t,this.hooks=i,this.instanceRef=null,this.lifetime=null,this.waiter=null,this.closed=false,this.reachedReady=false,this.cleanupSucceeded=true,this.nextLifetimeId=0,typeof this.documentServerEvents.onOutdatedVersion=="function"&&console.warn("[vibeoffice] onOutdatedVersion is deprecated and not supported; recovery is driven via onRequestRefreshFile. Handler ignored.");}getEditingProof(){const e=this.lifetime;if(!e||!this.isCurrent(e))return null;const{lifetimeId:t,ready:i,available:n,denied:s}=e;return {lifetimeId:t,ready:i,available:n,denied:s}}get cleanupComplete(){return this.cleanupSucceeded}get readyReached(){return this.reachedReady}get instance(){return this.instanceRef}unsavedState(){const e=this.lifetime;return e!=null&&e.active?{unsaved:e.unsaved,disconnected:e.disconnectedAfterReady}:{unsaved:false,disconnected:false}}verifiedLocalChanges(){var t;const e=(t=this.lifetime)==null?void 0:t.verifiedUnsaved;return e===void 0?"unknown":e?"unconfirmed":"confirmed"}offlineAfterReady(){const e=this.lifetime;return (e==null?void 0:e.active)===true&&e.offlineAfterReady}async create(e,t,i={}){var l,c,u,h;if(this.closed||(l=i.signal)!=null&&l.aborted)throw new R("editor-create-failed","editor creation cancelled");this.releaseInstance(true);const n=Math.min(i.deadlineAt??1/0,((c=this.waiter)==null?void 0:c.deadlineAt)??1/0),s={lifetimeId:++this.nextLifetimeId,available:false,denied:false,model:i.model?{...i.model}:void 0,active:true,creating:true,eventsSuspended:false,deferDocumentReady:i.deferDocumentReady??false,deadlineAt:Number.isFinite(n)?n:void 0,operationDeadline:i.operationDeadline,controller:new AbortController,detach:()=>{var f;return (f=i.signal)==null?void 0:f.removeEventListener("abort",o)},stopAppReadyWatch:()=>{},onAppReady:i.onAppReady,onEngineSignal:i.onEngineSignal,onUserActionStateChanged:i.onUserActionStateChanged,ready:false,verifiedReady:false,verifiedView:false,verifiedUnsaved:void 0,transportReconnecting:false,unsaved:false,disconnectedAfterReady:false,offlineAfterReady:false,stopOfflineWatch:()=>{}};if(typeof window<"u"){const f=()=>{s.active&&s.ready&&(s.offlineAfterReady=true);};window.addEventListener("offline",f),s.stopOfflineWatch=()=>window.removeEventListener("offline",f);}const o=()=>{this.lifetime===s&&this.destroyInstance();};this.lifetime=s,this.waiter&&(this.waiter.lifetime=s),(u=i.signal)==null||u.addEventListener("abort",o,{once:true});let a;try{const f=await Li(t,{signal:s.controller.signal,deadlineAt:s.deadlineAt});this.assertCreating(s,f,n);const p=this.buildConfig(e,s);this.assertCreating(s,f,n);const m=document.getElementById(this.element);if(!(m instanceof HTMLElement))throw new R("editor-create-failed","native mount not found");s.mount=new Di(m),i.watchInitialAppReady&&this.watchAppReady(s),this.assertCreating(s,f,n),a=new f.DocEditor(s.mount.id,p),this.assertCreating(s,f,n),this.instanceRef=a,s.creating=!1;}catch(f){throw this.lifetime===s&&this.destroyInstance(),a&&((h=s.mount)==null||h.beforeDestroy(),this.destroyNativeInstance(a)),s.creating=false,this.restoreMount(s),f instanceof R?f:new R("editor-create-failed","new DocsAPI.DocEditor threw",f)}}recreate(e,t,i={}){return this.create(e,t,i)}refreshFile(e,t){var n,s,o,a,l,c,u;if(!this.instanceRef||!((n=this.lifetime)!=null&&n.active)||this.closed)throw new R("recovery-failed","no live instance for refreshFile");const i=this.lifetime;(s=i.acknowledgement)==null||s.abort(),i.acknowledgement=void 0,(o=i.readyRound)==null||o.abort(),i.readyRound=void 0,(((a=i.model)==null?void 0:a.editorKey)!==(t==null?void 0:t.editorKey)||((l=i.model)==null?void 0:l.rev)!==(t==null?void 0:t.rev))&&(i.verifiedReady=i.verifiedView=false,i.verifiedUnsaved=void 0,i.transportReconnecting&&(i.transportReconnecting=false,(u=(c=this.hooks).onTransportState)==null||u.call(c,"connected"))),i.model=t?{...t}:void 0,this.lifetime.offlineAfterReady=false,this.instanceRef.refreshFile(e);}waitForStep(e,t={}){this.cancelStep();const i=Math.min(performance.now()+e,t.deadlineAt??1/0),n=new Promise((s,o)=>{var p,m;let a=false,l;const c=w=>{var g,y,T;if(a)return  false;if(a=true,clearTimeout(l),(g=t.signal)==null||g.removeEventListener("abort",h),this.waiter===f&&(this.waiter=null),w){if(f.lifetime&&this.lifetime===f.lifetime){try{(y=t.onBeforeDestroy)==null||y.call(t);}catch{}this.lifetime===f.lifetime&&(t.keepInstanceOnFailure&&!((T=t.signal)!=null&&T.aborted)?this.suspendEvents():this.destroyInstance());}return o(w),false}return s(),true},u=()=>{c(new R("recovery-failed","step timed out"));},h=()=>{var w;c(new R("recovery-failed","step cancelled",(w=t.signal)==null?void 0:w.reason));},f={lifetime:this.lifetime,deadlineAt:i,onReady:w=>{var g;return performance.now()>=f.deadlineAt||w!==void 0&&!w()?(u(),false):((g=t.acceptDocumentReady)==null?void 0:g.call(t))!==false&&c()},onError:w=>c(new fe(w)),onAppReadyMissing:()=>c(new Xe),cancel:h,clearDeadline:()=>{a||(f.deadlineAt=1/0,clearTimeout(l));}};this.waiter=f,(p=t.signal)==null||p.addEventListener("abort",h,{once:true}),this.closed||(m=t.signal)!=null&&m.aborted?h():performance.now()>=i?u():l=setTimeout(u,i-performance.now());});return n.catch(()=>{}),n}cancelStep(){var e,t;(e=this.waiter)==null||e.cancel(),(t=this.lifetime)!=null&&t.creating&&this.destroyInstance();}suspendEvents(){var t,i;const e=this.lifetime;e&&(e.eventsSuspended=true,(t=e.acknowledgement)==null||t.abort(),(i=e.readyRound)==null||i.abort());}publishDocumentReady(){const e=this.lifetime;if(!e||!this.isCurrent(e)||e.eventsSuspended)return;const t=e.publishDocumentReady;e.publishDocumentReady=void 0,e.deferDocumentReady=false;try{t==null||t();}catch{}}destroyInstance(){this.releaseInstance(false);}closeSession(e=false){var i,n;this.closed=true,(n=(i=this.lifetime)==null?void 0:i.readyRound)==null||n.abort();const t=this.lifetime;if(e&&this.instanceRef&&(t!=null&&t.ready)&&this.waiter===null){this.suspendEvents(),t.stopAppReadyWatch(),t.stopOfflineWatch();return}this.releaseInstance(false);}destroy(){var e,t;this.closed=true,(t=(e=this.lifetime)==null?void 0:e.readyRound)==null||t.abort(),this.destroyInstance();}releaseInstance(e,t=false){var n,s,o,a;const i=this.lifetime;if(this.lifetime=null,i&&(i.active=false,i.transportReconnecting&&((s=(n=this.hooks).onTransportState)==null||s.call(n,"connected")),this.stopAttemptObservation(i),i.stopAppReadyWatch(),i.stopOfflineWatch(),i.detach(),i.controller.abort(),(o=i.acknowledgement)==null||o.abort()),e||this.cancelStep(),!t){const l=this.instanceRef;this.instanceRef=null,l&&((a=i==null?void 0:i.mount)==null||a.beforeDestroy(),this.destroyNativeInstance(l)),i&&!i.creating&&this.restoreMount(i);}}restoreMount(e){e.mount&&!e.mount.restore()&&(this.cleanupSucceeded=false);}watchAppReady(e){var u;const t=(u=e.mount)==null?void 0:u.placeholder,i=t==null?void 0:t.parentNode;if(!t||!i||document.hidden)return;let n,s;const o=()=>{c.disconnect(),n==null||n.removeEventListener("load",l),document.removeEventListener("visibilitychange",a),clearTimeout(s);},a=()=>{document.hidden&&o();},l=()=>{!this.isCurrent(e)||document.hidden||(s=setTimeout(()=>{if(o(),!this.isCurrent(e)||!(n!=null&&n.isConnected)||document.hidden)return;const h=this.waiter;(h==null?void 0:h.lifetime)===e&&h.onAppReadyMissing();},3e4));},c=new MutationObserver(h=>{for(const f of h){if(!Array.from(f.removedNodes).includes(t))continue;const p=Array.from(f.addedNodes).find(w=>w instanceof HTMLIFrameElement);if(!(p instanceof HTMLIFrameElement))continue;const m=p.getAttribute("src");if(!(!m||m==="about:blank")){n=p,c.disconnect(),n.addEventListener("load",l,{once:true});break}}});e.stopAppReadyWatch=o,document.addEventListener("visibilitychange",a),c.observe(i,{childList:true});}continueAfterAppReady(e){var i;if(e.onAppReady===void 0)return;e.deadlineAt=void 0;const t=this.waiter;(t==null?void 0:t.lifetime)===e&&t.clearDeadline(),(i=e.onAppReady)==null||i.call(e),e.onAppReady=void 0;}destroyNativeInstance(e){try{e.destroyEditor();}catch{this.cleanupSucceeded=false;}}assertCreating(e,t,i){var n;if(!this.isCurrent(e))throw new R("editor-create-failed","editor creation cancelled");if(performance.now()>=i||(n=e.operationDeadline)!=null&&n.expired())throw new R("editor-create-failed","editor creation timed out");if(!t.isCurrent())throw new R("api-js-load-failed","api.js changed during editor creation")}isCurrent(e){return !this.closed&&e.active&&this.lifetime===e}acceptEvent(e){var t;return !this.isCurrent(e)||e.eventsSuspended?false:e.deadlineAt!==void 0&&performance.now()>=e.deadlineAt||!e.ready&&((t=e.operationDeadline)!=null&&t.expired())?(this.destroyInstance(),false):true}stopAttemptObservation(e){const t=e.onUserActionStateChanged;e.onUserActionStateChanged=void 0,e.onEngineSignal=void 0,e.onAppReady=void 0,t==null||t(null);}buildConfig(e,t){const i={},n=this.documentServerEvents;for(const[s,o]of Object.entries(n))s==="onOutdatedVersion"||Ki.has(s)||(i[s]=a=>{this.acceptEvent(t)&&o(a);});return i.onAppReady=s=>{var o;this.acceptEvent(t)&&(t.stopAppReadyWatch(),this.continueAfterAppReady(t),(o=n.onAppReady)==null||o.call(n,s));},i.onDocumentReady=s=>{if(s.sourceVerified===false||!this.acceptEvent(t)||t.publishDocumentReady||(this.stopAttemptObservation(t),!this.isCurrent(t)))return;t.stopAppReadyWatch();const o=this.waiter,a=t.operationDeadline,l=a===void 0?void 0:()=>a.complete();if(o&&o.lifetime===t){if(!o.onReady(l))return}else if(l!==void 0&&!l()){this.destroyInstance();return}if(t.operationDeadline=void 0,this.reachedReady=true,t.ready=true,s.sourceVerified===true&&(t.verifiedReady=true),t.onEngineSignal=void 0,t.deadlineAt=void 0,t.onAppReady=void 0,t.detach(),t.model&&!t.acknowledgement){const u=new AbortController;t.acknowledgement=u,Kt(t.model,u.signal).then(h=>{var f,p;if(!(!this.isCurrent(t)||t.acknowledgement!==u)){if(h==="stale"){if(u.signal.aborted)return;const m=new AbortController;t.readyRound=m;try{(p=(f=this.hooks).onStaleReady)==null||p.call(f,t.lifetimeId,m.signal);}catch{m.abort();}return}this.readyAcknowledgement!=="confirmed"&&(this.readyAcknowledgement=h);}});}o||this.hooks.onIdleDocumentReady();const c=()=>{var u;return (u=n.onDocumentReady)==null?void 0:u.call(n,s)};t.deferDocumentReady?t.publishDocumentReady=c:this.isCurrent(t)&&c();},i.onDocumentStateChange=s=>{var o,a;s.sourceVerified===false||!this.acceptEvent(t)||(typeof s.data=="boolean"&&(t.unsaved=s.data,s.sourceVerified===true&&(t.verifiedUnsaved=s.data)),(o=t.onEngineSignal)==null||o.call(t),this.isCurrent(t)&&((a=n.onDocumentStateChange)==null||a.call(n,s)));},i.onWarning=s=>{var a,l,c,u;if(!this.acceptEvent(t)||((a=t.onEngineSignal)==null||a.call(t),!this.isCurrent(t)))return;t.ready&&!t.disconnectedAfterReady&&typeof s.data=="object"&&s.data!==null&&s.data.warningCode===Ze&&(t.disconnectedAfterReady=true,this.hooks.onIdleError(new fe({errorCode:Ze})));const o=Oi(s.data);o===_i&&(t.denied=true,t.available=false,(c=(l=this.hooks).onEditingUnavailable)==null||c.call(l,{reason:"no_capacity",source:"engine",warningCode:o},t.lifetimeId)),this.isCurrent(t)&&((u=n.onWarning)==null||u.call(n,s));},i.onInfo=s=>{var o,a,l,c;if(!(s.sourceVerified===false||!this.acceptEvent(t))){if(typeof s.data=="object"&&s.data!==null&&s.data.b24EditingAvailable===true&&!t.denied&&(t.available=true,(a=(o=this.hooks).onEditingAvailable)==null||a.call(o,t.lifetimeId)),s.sourceVerified===true&&typeof s.data=="object"&&s.data!==null&&this.hooks.onTransportState){const{mode:u,b24TransportState:h}=s.data;if((u==="edit"||u==="view")&&(t.verifiedView=u==="view"),t.verifiedReady&&((l=t.model)==null?void 0:l.config.editorConfig.mode)==="edit"&&!t.denied){const f=t.verifiedView?"connected":h;if(f==="reconnecting"||f==="connected"){const p=f==="reconnecting";t.transportReconnecting!==p&&(t.transportReconnecting=p,this.hooks.onTransportState(f));}}}this.isCurrent(t)&&((c=n.onInfo)==null||c.call(n,s));}},i.onError=s=>{var a,l,c,u;if(!this.acceptEvent(t)||(this.stopAttemptObservation(t),!this.isCurrent(t)))return;if(t.ready&&ft(s.data)===Ze){if(t.disconnectedAfterReady){(a=n.onError)==null||a.call(n,s);return}t.disconnectedAfterReady=true;}(l=t.onEngineSignal)==null||l.call(t);const o=this.waiter;if(o&&o.lifetime===t)try{(c=n.onError)==null||c.call(n,s);}finally{this.isCurrent(t)&&o.onError(s.data);}else this.hooks.onIdleError(s.data),this.isCurrent(t)&&((u=n.onError)==null||u.call(n,s));},i.onUserActionStateChanged=s=>{var o,a;this.acceptEvent(t)&&(Ii(s.data)&&((o=t.onUserActionStateChanged)==null||o.call(t,s.data)),this.isCurrent(t)&&((a=n.onUserActionStateChanged)==null||a.call(n,s)));},i.onRequestRefreshFile=s=>{var o;this.acceptEvent(t)&&(this.hooks.onRequestRefreshFile(t.lifetimeId),this.isCurrent(t)&&((o=n.onRequestRefreshFile)==null||o.call(n,s)));},{...e,events:i}}}const ji=new Set(["api-js-load-failed","editor-create-failed","recovery-failed"]),qi=new Set([-4,-18,-26,-27]);function Wt(r){return r instanceof Z?false:r instanceof fe?r.engineCode!==void 0&&qi.has(r.engineCode):r instanceof R&&ji.has(r.code)}class _e extends R{constructor(e,t,i){super("editor-create-failed",`first load interrupted by ${e}`),this.sseTiming=i,this.stage=t,Object.setPrototypeOf(this,_e.prototype);}}const xt={"ds-request":0,"hello-mismatch":1,"session-refresh":2,"session-closed":3};class Ui{constructor(){this.reject=null,this.deferred=null,this.positive=null,this.stage=()=>"after-create";}isArmed(){return this.reject!==null}arm(e,t=()=>"after-create",i){var u,h,f;let n;const s=new Promise((p,m)=>{n=m;});let o=false;const a=p=>{o=true,n(p);};this.reject=a,this.stage=t;const l=this.deferred;l!==null&&(l.editorKey===e?(this.deferred=null,((u=l.acceptInterrupt)==null?void 0:u.call(l))!==false&&this.fire(l.reason,l.sseTiming)):l.kind!=="session-closed"&&(this.deferred=null));const c=this.positive;return c!==null&&((c.targetRev!==void 0&&i!==void 0?c.targetRev>i:c.editorKey===e)?!o&&((h=this.deferred)==null?void 0:h.kind)!=="session-closed"&&(this.positive=null,((f=c.acceptInterrupt)==null?void 0:f.call(c))!==false&&this.fire(c.reason,c.sseTiming)):this.positive=null),{interrupted:s,get signalled(){return o},disarm:()=>{this.reject===a&&(this.reject=null);}}}signal(e,t,i,n,s,o,a){if(this.reject===null){const l=s!==void 0,c=l?this.positive:this.deferred;if(c!==null&&xt[c.kind]>xt[e]&&(c.editorKey===i||c.kind==="session-closed")&&!(s!==void 0&&c.targetRev!==void 0&&s>c.targetRev))return;const u=s!==void 0&&(c==null?void 0:c.targetRev)===s&&c.acceptInterrupt===void 0;a&&(a.queuedAt=Date.now());const h={kind:e,reason:t,editorKey:i,replay:n,targetRev:s,sseTiming:a,acceptInterrupt:u?void 0:o};l?this.positive=h:this.deferred=h;return}this.fire(t,a);}replayPending(){const e=this.deferred,t=this.positive;this.deferred=null,this.positive=null,e==null||e.replay(),t==null||t.replay();}fire(e,t){const i=this.reject;i!==null&&(this.reject=null,i(new _e(e,this.stage(),t)));}}function Ne(r){if(r instanceof Xe)return "app-ready-missing";if(!(r instanceof R))return "unknown-error";switch(r.code){case "api-js-load-failed":case "editor-create-failed":case "invalid-open-config":case "refresh-fetch-failed":case "session-dead":case "sse-degraded":case "recovery-failed":case "ds-error":case "save-refused":case "no-capacity":return r.code;default:return "unknown-error"}}function We(r){return r==="ready"||r==="document-ready"?"ready":r==="api-create"?"create":"refresh"}function et(r){return r instanceof fe?r.engineCode:void 0}function Oe(r,e){const t=Ne(r),i=t==="unknown-error"||t==="timeout"||t==="cancelled"?"unknown":t,n=r instanceof J||r instanceof Z||r instanceof we||r instanceof be?r.httpStatus:void 0,s=et(r);return Object.freeze({code:i,stage:e,...Je(r),...n===void 0?{}:{httpStatus:n},...s===void 0?{}:{engineCode:s}})}function pt(r,e){const t=Oe(r,e),i=Ne(r);return Object.freeze({...t,code:r instanceof R&&r.code!=="sse-degraded"?r.code:"unknown",stage:e==="create"?"api-create":e,finalReason:i==="sse-degraded"?"unknown-error":i})}function pe(r,e,t){if(e!=null&&e.aborted)throw new R("editor-create-failed","first load cancelled",e.reason);if(t!=null&&t.expired())throw ze();if(performance.now()>=r)throw new R("recovery-failed","first load attempt timed out")}function ze(){return new R("recovery-failed","first load timed out")}const Ni=1e3,Wi=3e4,xi=500;function Bi(r){return Math.min(Ni*2**Math.max(0,r),Wi)+Math.floor(Math.random()*xi)}function Bt(r,e){return Gt(r,Bi(e))}function Gt(r,e){return r!=null&&r.aborted?Promise.reject(new R("editor-create-failed","first load cancelled",r.reason)):new Promise((t,i)=>{const n=setTimeout(s,e);function s(){r==null||r.removeEventListener("abort",o),t();}function o(){clearTimeout(n),r==null||r.removeEventListener("abort",o),i(new R("editor-create-failed","first load cancelled",r==null?void 0:r.reason));}r==null||r.addEventListener("abort",o,{once:true});})}async function Gi(r,e,t,i,n,s,o,a,l,c){var _,j;const u=n.interrupt.arm(e.editorKey,()=>o.stage==="api-create"?"api-create":"after-create",e.rev);u.interrupted.catch(()=>{});let h;const f=new Promise((N,Y)=>{h=Y;});f.catch(()=>{});const p=()=>h(new R("editor-create-failed","first load cancelled",s.signal.reason)),m=()=>s.abort(c.reason);s.signal.addEventListener("abort",p,{once:true}),c.addEventListener("abort",m,{once:true}),c.aborted&&m();const w=()=>h(new R("recovery-failed","first load attempt timed out"));let g,y=false,T,k=false,b=false,S,O=0;const v=()=>{y||o.ready||!b||S!==void 0||(clearTimeout(T),T=setTimeout(()=>{y||o.ready||S!==void 0||(k=true,l({stage:"document-ready",waitCode:"loading_no_signal"}));},a));},M=()=>{clearTimeout(T),T=void 0;},D=()=>{y=true,M();const N=S!==void 0||k;S=void 0,k=false,N&&l();};try{do{u.signalled&&await u.interrupted,pe(1/0,s.signal,n.deadline);const G=(_=n.beforeResources)==null?void 0:_.call(n,e,s.signal);G&&await Promise.race([G,u.interrupted,f]),u.signalled&&await u.interrupted,pe(1/0,s.signal,n.deadline);}while(n.canStartResources&&!n.canStartResources());const N=n.deadline.bound(performance.now()+i);o.deadlineAt=N,g=setTimeout(w,Math.max(0,N-performance.now()));const Y={signal:s.signal,deadlineAt:N,operationDeadline:n.deadline,model:e,watchInitialAppReady:t===0,onAppReady:()=>{y||(b=!0,o.stage="document-ready",o.deadlineAt=1/0,clearTimeout(g),v());},onEngineSignal:()=>{y||T===void 0||S!==void 0||v();},onUserActionStateChanged:G=>{if(!y)if(G===null)D();else if(G.state==="required"){if(G.requestId<=O)return;O=G.requestId,S=G.requestId,M(),k=!1,l({userActionRequired:!0});}else G.requestId===S&&(S=void 0,l(),v());}},ae=r.waitForStep(N-performance.now(),Y).then(()=>{o.ready=!0,M(),k&&(k=!1,l());});ae.catch(()=>{});const ie=(async()=>{var G;(G=n.onCreateOperation)==null||G.call(n),t===0?await r.create(e.config,e.apiJsUrl,Y):await r.recreate(e.config,e.apiJsUrl,Y),pe(o.deadlineAt,s.signal,n.deadline),o.stage==="api-create"&&(o.stage="ready"),await ae,pe(o.deadlineAt,s.signal,n.deadline);})();await Promise.race([ie,u.interrupted,f]),u.signalled&&await u.interrupted,pe(o.deadlineAt,s.signal,n.deadline),(j=n.onReadyAccepted)==null||j.call(n);}catch(N){throw s.abort(),r.destroyInstance(),N}finally{clearTimeout(g),D(),s.signal.removeEventListener("abort",p),c.removeEventListener("abort",m),u.disarm();}}async function Hi(r,e,t,i){var ie,G,ue,ne,ve,Ae;let n=e,s;const o=i.deadline,a=F=>o.bound(F),l=Math.min(t.createReadyTimeoutMs,6e4);let c=1/0,u=0,h,f,p="not-attempted";const m={stage:"api-create",ready:false,deadlineAt:c};let w,g,y=false,T=0;const k={};let b,S;const O=F=>{var P;(P=i.publishProgress)==null||P.call(i,Object.freeze({attempt:u+1,...S===void 0?{}:{lastEngineCode:S},...F===void 0?{}:F}));},v=new AbortController,M=()=>{var F;return v.abort((F=i.signal)==null?void 0:F.reason)};(ie=i.signal)==null||ie.addEventListener("abort",M,{once:true}),(G=i.signal)!=null&&G.aborted&&M();const D=o.watch(()=>v.abort(ze())),_=v.signal,j=()=>o.expired(),N=()=>o.elapsedMs(),Y=F=>j()?"timeout":_.aborted?"cancelled":performance.now()>=c?"timeout":Ne(F),ae=F=>o.state==="expired"?"timeout":_.aborted?"cancelled":Ne(F);try{try{e:for(;;){y&&(y=!1,await Bt(_,T++)),c=1/0,m.stage="api-create",m.deadlineAt=c,O();const F=new AbortController;try{return pe(c,_,o),i.setState("creating"),await Gi(r,n,u,l,i,F,m,t.noSignalNoticeMs,O,_),c=m.deadlineAt,pe(c,_,o),(ue=i.onComplete)==null||ue.call(i,{refreshOutcome:p,attempt:u+1,elapsedMs:N()}),n}catch(P){c=m.deadlineAt,F.abort(),r.destroyInstance(),o.resume();const Q=j()?ze():P;!_.aborted&&!j()&&!(P instanceof _e)&&((ne=i.onFailure)==null||ne.call(i,pt(P,We(m.stage))));const me=et(P);if(me!==void 0&&(S=me,O()),s===void 0?(w=Oe(Q,We(m.stage)),s=P,h=Y(P)):g=Oe(Q,We(m.stage)),_.aborted||j()||r.readyReached&&!(P instanceof _e)||!Wt(P))throw P;const z=!(P instanceof _e&&P.stage==="api-create");y=!(P instanceof _e),console.warn("[vibeoffice] first load failed, refreshing config",u+1,Ne(P)),i.setState("refreshing"),P instanceof _e&&(b=P.sseTiming,k.firstStartedAt=void 0);let X;for(;;){m.stage="refresh",c=a(performance.now()+t.firstLoadBudgetMs);try{pe(c,_,o);const A=await kt(n.refreshUrl,n.voSess,{timeoutMs:t.fetchTimeoutMs,retries:t.fetchRetries,deadlineAt:c,signal:_,checkExpiry:j,diagnosticAccept:(U,V)=>{var K;return (K=i.timeline)==null?void 0:K.accept(U,V,b)},onWait:()=>O({stage:"refresh",waitCode:"saving"}),onFailure:U=>{var V;return (V=i.onFailure)==null?void 0:V.call(i,pt(U,"refresh"))},series:k});p="success",pe(c,_,o),m.stage="validate-config",X=At(A,n.voSess),pe(c,_,o);}catch(A){!_.aborted&&!j()&&k.saving===void 0&&((ve=i.onFailure)==null||ve.call(i,pt(A,"refresh"))),g=Oe(j()?ze():A,"refresh");const U=Y(A);if((p!=="success"||m.stage==="refresh")&&(p=A instanceof Z?"session-dead":U==="cancelled"?"cancelled":U==="timeout"?"timeout":"failed"),A instanceof Z||A instanceof we||A instanceof be)throw A;if(_.aborted||j())throw new R("editor-create-failed","first load cancelled",_.reason);if(A instanceof J&&!A.retryable)throw f=ae(A),s;if(!(A instanceof J)&&!Wt(A))throw A;if(!(A instanceof J)||A.httpStatus===void 0&&A.lastHttpStatus===void 0){y=!0,z&&u++;continue e}y=!1;const V=k.saving;V!==void 0?(O({stage:"refresh",waitCode:"saving"}),await Gt(_,V.delayMs)):await Bt(_,T++);continue}break}nt(e,X),rt(e.apiJsUrl,X.apiJsUrl),i.validateRefreshedModel&&(X=i.validateRefreshedModel(X)),pe(c,_,o),m.stage="apply-config";let he=c;if(!Qe(n.apiJsUrl,X.apiJsUrl)){try{await Mi(X.apiJsUrl,{signal:_,expired:()=>o.expired()});}catch(A){throw pe(1/0,_,o),A}he=1/0;}pe(he,_,o),n=X,b=void 0,k.firstStartedAt=void 0,i.setModel(n),z&&u++;}}}catch(F){const P=j();o.stop();const Q=P?ze():F;w&&F!==s&&g===void 0&&(g=Oe(Q,We(m.stage)));const me=et(F)??et(s),z=Object.freeze({initialFailure:h??Y(F),refreshOutcome:p,finalReason:P?"timeout":f??ae(F),stage:m.stage,attempt:u+1,elapsedMs:N(),remainingMs:P||!Number.isFinite(c)?0:Math.max(0,c-performance.now()),ready:r.readyReached||m.ready,...me===void 0?{}:{engineCode:me}}),X=P?new R("recovery-failed","first load failed: timeout"):F instanceof Z?new Z(`first load failed: ${z.finalReason}`,void 0,F.httpStatus):F instanceof we?new we(`first load failed: ${z.finalReason}`):F instanceof be?new be(`first load failed: ${z.finalReason}`):new R(F instanceof R?F.code:"editor-create-failed",`first load failed: ${z.finalReason}`);throw X.diagnostic=z,X.diagnostics=Object.freeze({initialFailure:w??Oe(Q,We(m.stage)),...g?{recoveryFailure:g}:{},stage:We(m.stage),attempt:z.attempt,readyReached:z.ready,terminal:!0}),X}}finally{D(),(Ae=i.signal)==null||Ae.removeEventListener("abort",M);}}const zi=15e4,Vi=2147483647;class $i{constructor(e){this.budgetMs=e,this.wallStartedAt=Date.now(),this.monotonicStartedAt=performance.now(),this.current="running",this.watchers=new Set;}get state(){return this.current}elapsedMs(){return Math.max(Date.now()-this.wallStartedAt,performance.now()-this.monotonicStartedAt,0)}remainingMs(){return this.current==="expired"?0:this.current!=="running"?1/0:Math.max(0,this.budgetMs-this.elapsedMs())}expired(){if(this.current==="running"&&this.elapsedMs()>=this.budgetMs){this.current="expired";for(const e of [...this.watchers])e();}return this.current==="expired"}complete(){return this.expired()?false:(this.current==="running"&&(this.current="completed"),this.current==="completed")}resume(){if(this.current==="completed"&&(this.current="running",!this.expired()))for(const e of [...this.watchers])e();}stop(){this.current==="running"&&(this.current="stopped");}bound(e){return Math.min(e,performance.now()+this.remainingMs())}watch(e){let t,i=true;const n=()=>{i&&(i=false,this.watchers.delete(s),clearTimeout(t),t=void 0,typeof document<"u"&&(document.removeEventListener("visibilitychange",s),document.removeEventListener("resume",s)),typeof window<"u"&&(window.removeEventListener("pageshow",s),window.removeEventListener("focus",s),window.removeEventListener("online",s)));},s=()=>{if(!i)return;if(clearTimeout(t),t=void 0,this.expired()){if(!i)return;n(),e();return}const o=this.remainingMs();this.current==="running"&&Number.isFinite(o)&&(t=setTimeout(s,Math.min(Math.ceil(o),Vi)));};return this.watchers.add(s),typeof document<"u"&&(document.addEventListener("visibilitychange",s),document.addEventListener("resume",s)),typeof window<"u"&&(window.addEventListener("pageshow",s),window.addEventListener("focus",s),window.addEventListener("online",s)),s(),n}}const Ht=3e4,vt=2147483647;class Ji{constructor(e){this.options=e,this.generation=0,this.active=false,this.stopped=false,this.recoveryState="idle",this.inFlight=false,this.settlements=0,this.handoffRetryReserved=false,this.backoffSteps=0,this.nextAt=0,this.retryDelay=0,this.confirmed=false,this.needSse=false,this.needCookie=false,this.causes=new Set,this.series={},this.editorTransportReleased=false,this.documentOnly=false;}request(e){if(this.stopped)return;this.documentOnly=false,this.start();const t=!this.causes.has(e);t&&(this.confirmed=false),this.causes.add(e),this.editorTransportReleased=false,e==="editor-transport"?t&&(this.editorTransportTimer=setTimeout(()=>this.endEditorTransport(),12e4)):e==="cookie-denied"?this.needCookie=true:this.needSse=true,this.schedule();}hasEditorTransport(){return this.causes.has("editor-transport")}endEditorTransport(){this.causes.delete("editor-transport")&&(clearTimeout(this.editorTransportTimer),this.editorTransportTimer=void 0,this.editorTransportReleased=this.causes.size===0,this.finishIfHealthy());}wake(){this.schedule();}waitForDocument(e){this.stopped||(this.active||(this.documentOnly=true,this.start()),this.documentCheck={step:e,startsAt:this.options.now()+Ht,loading:true,pending:false},this.schedule());}documentReady(e){const t=this.documentCheck;(t==null?void 0:t.step)===e&&(t.loading=false,t.pending||this.cancelDocumentCheck(e));}cancelDocumentCheck(e){var i;const t=this.documentCheck;(t==null?void 0:t.step)===e&&(this.documentCheck=void 0,clearTimeout(this.timer),this.timer=void 0,t.pending&&((i=this.stepAbort)==null||i.abort()));}suspendForRecovery(e={}){var t;return this.stopped||(this.recoveryState="running",this.documentCheck=void 0,this.confirmed=false,e.activate===false&&!this.active)?false:(e.activate!==false&&(this.documentOnly=false),this.start(),(t=this.stepAbort)==null||t.abort(),clearTimeout(this.timer),this.timer=void 0,true)}recoverySettled(e){if(!this.stopped){if(!this.active){this.recoveryState="idle";return}if(this.settlements++,e==="terminal"){this.stop();return}if(e==="temporary"&&this.documentOnly&&this.documentCheck===void 0){this.clear();return}this.recoveryState=e==="temporary"?"retry":"idle",this.confirmed=e==="healthy",this.confirmed&&(this.series.firstStartedAt=void 0),e==="temporary"&&!this.inFlight&&!this.handoffRetryReserved?this.delay():!this.inFlight&&(e==="temporary"||this.needSse||this.needCookie)&&(this.nextAt=Math.max(this.nextAt,this.options.now()+Math.max(1e3,this.retryDelay))),this.handoffRetryReserved=false,this.finishIfHealthy(),this.schedule();}}transportSettled(e){!this.active||this.stopped||e.generation!==void 0&&e.generation!==this.generation||(e.sseConnected===true&&(this.needSse=false),e.cookieFresh===true&&(this.needCookie=false),this.finishIfHealthy());}stop(){this.stopped=true,this.clear();}refreshExpiry(){if(!(!this.active||this.stopped)){if(clearTimeout(this.expiryTimer),this.expiryTimer=void 0,this.options.now()>=this.expiresAt()){this.expire();return}this.armExpiry();}}start(){this.active||(this.active=true,this.generation++,this.nextAt=this.options.now(),this.armExpiry());}armExpiry(){const e=this.expiresAt();if(!Number.isFinite(e))return;const t=Math.max(0,Math.min(e-this.options.now(),vt));this.expiryTimer=setTimeout(()=>this.refreshExpiry(),t);}expiresAt(){var e,t;return ((t=(e=this.options).getExpiresAt)==null?void 0:t.call(e))??this.options.expiresAt}expire(){var e,t;this.stop(),(t=(e=this.options).onExpired)==null||t.call(e);}clear(){var e;this.active=false,this.recoveryState="idle",this.generation++,clearTimeout(this.timer),clearTimeout(this.expiryTimer),clearTimeout(this.editorTransportTimer),this.timer=this.expiryTimer=this.editorTransportTimer=void 0,this.editorTransportReleased=false,this.documentCheck=void 0,this.documentOnly=false,(e=this.stepAbort)==null||e.abort(),this.stepAbort=void 0,this.causes.clear(),this.series={},this.backoffSteps=this.retryDelay=0,this.handoffRetryReserved=false,this.confirmed=this.needSse=this.needCookie=false;}finishIfHealthy(){(this.confirmed||this.editorTransportReleased)&&!this.hasEditorTransport()&&!this.needSse&&!this.needCookie&&this.recoveryState==="idle"&&this.documentCheck===void 0&&!this.inFlight&&this.clear();}delay(e=0,t){const i=t??Math.min(1e3*2**Math.min(this.backoffSteps++,5),3e4),n=Math.floor(Math.max(0,Math.min(this.options.random(),.999999))*500);this.retryDelay=Math.max(e,i+n),this.nextAt=Math.max(this.nextAt,this.options.now()+this.retryDelay);}canStep(){var e,t;return this.stopped||!this.active||this.inFlight?false:this.documentCheck!==void 0?((t=(e=this.options).online)==null?void 0:t.call(e))!==false:this.recoveryState!=="running"}schedule(){var n;if(!this.canStep()||this.timer!==void 0)return;const e=this.expiresAt();if(this.options.now()>=e){this.expire();return}const t=Math.max(this.nextAt,((n=this.documentCheck)==null?void 0:n.startsAt)??0),i=Math.max(0,Math.min(t,e)-this.options.now());if(i>vt){this.timer=setTimeout(()=>{this.timer=void 0,this.schedule();},vt);return}this.timer=setTimeout(()=>{this.timer=void 0,this.step();},i);}async step(){var s,o,a;if(!this.canStep())return;const e=this.expiresAt();if(this.options.now()>=e){this.schedule();return}this.inFlight=true;const t=this.generation,i=this.settlements;this.stepAbort=new AbortController;const n=this.documentCheck;n!==void 0&&(n.pending=true);try{const c=await((n==null?void 0:n.step)??this.options.step)({generation:t,deadlineAt:e,series:this.series,signal:this.stepAbort.signal});if(this.stopped||t!==this.generation||n!==void 0&&n!==this.documentCheck)return;if(this.series.saving=c.series,c.kind==="terminal"){this.stop(),n!==void 0&&((o=(s=this.options).onDocumentTerminal)==null||o.call(s));return}if(c.kind==="same-key"&&n!==void 0){if(n.pending=!1,n.loading){this.backoffSteps=0,this.delay(0,Ht);return}this.documentCheck=void 0;}c.kind==="same-key"&&this.hasEditorTransport()&&!this.needSse&&!this.needCookie?(this.backoffSteps=0,this.retryDelay=3e3+Math.floor(this.options.random()*1e3),this.nextAt=this.options.now()+this.retryDelay):this.delay(Math.max(c.retryAfterMs??0,((a=c.series)==null?void 0:a.delayMs)??0)),c.kind==="recovering"&&i===this.settlements&&(this.handoffRetryReserved=!0),c.kind==="same-key"&&(this.confirmed=!0,this.recoveryState==="retry"&&i===this.settlements&&(this.recoveryState="idle"),this.series.firstStartedAt=void 0),c.kind==="recovering"&&i===this.settlements&&(this.recoveryState="running");}catch{!this.stopped&&t===this.generation&&this.delay();}finally{this.inFlight=false,this.stepAbort=void 0,this.finishIfHealthy(),this.schedule();}}}class Yi{constructor(e){this.attempts=0,this.closed=true,this.target={editorKey:e.editorKey,rev:e.rev};}isPositive(e){return !!e.expectedEditorKey&&e.expectedRev!==void 0&&(e.trigger==="hello-mismatch"||e.trigger==="session-refresh"&&(e.reason==="failover"||e.reason==="rebalance"))}admit(e,t){if(!this.isPositive(e))return  true;const i=e.expectedRev,n=e.expectedEditorKey;return i<this.target.rev?false:i>this.target.rev?(this.target={editorKey:n,rev:i},this.attempts=1,this.closed=false,true):n!==this.target.editorKey||this.closed?false:this.attempts===0||!t&&this.canConfirm(e)?(this.attempts++,true):false}canConfirm(e){return e.trigger==="hello-mismatch"&&this.isPositive(e)&&!this.closed&&this.attempts===1&&e.expectedRev===this.target.rev&&e.expectedEditorKey===this.target.editorKey}canContinue(e){return !e.expectedEditorKey||e.expectedRev===void 0?true:!this.closed&&e.expectedRev===this.target.rev&&e.expectedEditorKey===this.target.editorKey}observeConfig(e){e.rev<=this.target.rev||(this.target={editorKey:e.editorKey,rev:e.rev},this.attempts=!this.closed&&this.attempts>0?1:0,this.closed=false);}succeed(e){this.observeConfig(e),e.rev===this.target.rev&&e.editorKey===this.target.editorKey&&(this.closed=true);}}const Qi=3e5,Xi=2;function mt(r,e){return r!==void 0&&(e===void 0||r.rev>e.rev||r.rev===e.rev&&r.removedKey!==void 0&&e.removedKey===void 0)}function zt(r){return r instanceof J&&r.retryable&&r.httpStatus===void 0&&typeof navigator<"u"&&navigator.onLine===false}function Zi(r){return new Promise(e=>{if(r.aborted||typeof window>"u"||navigator.onLine){e();return}const t=()=>{window.removeEventListener("online",t),r.removeEventListener("abort",t),e();};window.addEventListener("online",t),r.addEventListener("abort",t);})}function Re(r,e){const t=o=>o.queued===void 0?o:{...o,queued:void 0},i=[...(r.queued??[r]).map(t),...(e.queued??[e]).map(t)],n={...e,expectedEditorKey:void 0,queued:i};r.removedEditorKey!==e.removedEditorKey&&(n.removedEditorKey=void 0),r.reason==="reopen"&&e.reason!=="reopen"&&(n.reason="reopen",n.sseTiming=r.sseTiming??e.sseTiming,n.configTiming=r.configTiming??e.configTiming),r.placementGone===true&&(n.placementGone=true),r.unsavedLost===true&&(n.unsavedLost=true),r.instanceGone===true&&(n.instanceGone=true),r.editorTransport===true&&(n.editorTransport=true),r.nativeRequestExpired===true&&(n.nativeRequestExpired=true),n.engineCode===void 0&&r.engineCode!==void 0&&(n.engineCode=r.engineCode);const s=en(r.dsRequest,e.dsRequest);return s!==void 0&&(n.dsRequest=s),n}function en(r,e){return r===void 0?e:e===void 0?r:r.seq!==e.seq?r.seq>e.seq?r:e:r.at<=e.at?r:e}const tn=1e3,nn=2500,rn=50,sn=1e3,on=8e3;function an(r,e){return r.aborted?Promise.resolve():new Promise(t=>{const i=setTimeout(n,e);function n(){r.removeEventListener("abort",s),t();}function s(){clearTimeout(i),t();}r.addEventListener("abort",s,{once:true});})}function dn(r){const e={...r};return delete e.events,delete e.documentType,delete e.type,e}function Vt(r){return r instanceof J&&(r.httpStatus===404||r.httpStatus===void 0&&r.retryable)}class cn{constructor(e,t,i,n,s={}){this.host=e,this.cb=t,this.timeouts=i,this.pinned=n,this.options=s,this.runningCtx=null,this.runningPlacement=null,this.inFlight=false,this.applyingReadyModel=null,this.activeProbe=null,this.recoveryOwned=false,this.reconciliationAccepted=false,this.reconciliationPending=null,this.editorTransportPending=false,this.recoveryOutcome="temporary",this.dirty=null,this.terminal=false,this.awaitingDocumentKey=null,this.startingDocumentKey=null,this.loadingDocument=null,this.unsavedLossPending=false,this.dsSessionLostPending=false,this.confirmedLoss=null,this.configObservations=new WeakMap,this.lastServerPlacement=null,this.configRequestUnconfirmed=false,this.configRequestId=0,this.reopenSuccesses=[],this.recoveredSeq=0,this.answeringDsRequest=null,this.seriesWake=null,this.documentWaitInterrupted=false,this.capacityRecreatedFor=null,this.lastCapacityRecreateAt=null,this.unsavedConfirmUntil=null,this.lifetime=new AbortController,this.positiveSignals=new Yi(n),this.rememberRecoveryConfigUrl(n);}unsavedLost(){const{unsaved:e,disconnected:t}=this.host.unsavedState();return e||this.options.unsavedChangesSignal==="conservative"&&(t||this.host.offlineAfterReady())}unsavedPending(e){return e.unsavedLost===true||this.unsavedLossPending||this.unsavedLost()}verifiedLocalChanges(){return this.discardedLocalChanges??this.host.verifiedLocalChanges()}capacityGateOpen(){return this.cb.isCapacityRestorePending()===true&&this.cb.capacityDowngradeSeq()!==this.capacityRecreatedFor}liveInstance(){return this.host.instance!==null&&!this.host.unsavedState().disconnected}urgent(e){return e.reason==="reopen"||e.placementGone===true||e.instanceGone===true||e.trigger==="engine-disconnect"}async awaitCapacityGap(e){let t=false;if(!this.urgent(e)){const n=this.lastCapacityRecreateAt,s=n===null?0:n+tn;this.liveInstance()&&this.unsavedConfirmUntil===null&&(this.unsavedConfirmUntil=performance.now()+nn);const o=this.unsavedConfirmUntil??0;for(;!this.stopped()&&this.liveInstance()&&!this.urgentPending();){const a=performance.now(),l=Math.max(s-a,this.host.unsavedState().unsaved?o-a:0);if(l<=0)break;t=true,await an(this.lifetime.signal,Math.min(l,rn));}}if(this.stopped())return "proceed";const i=t?this.dirty:null;return i===null?"proceed":(this.dirty=Re(e,i),"handover")}urgentPending(){return this.dirty!==null&&this.urgent(this.dirty)}isReopen(e,t){return t||e.reason==="reopen"||e.trigger==="engine-disconnect"||e.placementGone===true||e.instanceGone===true||e.nativeRequestExpired===true||this.host.instance===null||this.host.unsavedState().disconnected}destroy(){this.cancelDocumentWait(),this.dirty=null,this.reconciliationPending=null,this.editorTransportPending=false,this.lifetime.abort(),this.settleRecovery("terminal");}settleRecovery(e){var t,i;this.recoveryOwned&&(this.recoveryOwned=false,e!=="temporary"&&(this.reconciliationPending=null,this.editorTransportPending=false),(i=(t=this.cb).onRecoverySettled)==null||i.call(t,e));}stopped(){return this.lifetime.signal.aborted||this.cb.getState()==="closed"||this.terminal}observePlacementRemoval(e,t){var o;if(typeof e!="string"||e===""||!Number.isSafeInteger(t))return;const i={editorKey:e,rev:t},n=this.documentWait;n!==void 0&&n.model.editorKey===e&&n.model.rev===t&&(n.removed=true);const s=this.cb.getModel();t>(((o=this.lastServerPlacement)==null?void 0:o.rev)??s.rev)&&(this.lastServerPlacement=i),this.confirmPlacementLoss(i,s);}confirmPlacementLoss(e,t){e.editorKey===t.editorKey&&e.rev===t.rev&&(this.confirmedLoss={editorKey:e.editorKey,rev:e.rev});}clearRefutedLoss(e,t){var i,n;e.rev>=(((i=this.lastServerPlacement)==null?void 0:i.rev)??t.rev)&&this.confirmedLoss===((n=this.configObservations.get(e))==null?void 0:n.lossAtRequest)&&(this.confirmedLoss=null);}get isRunning(){return this.inFlight&&(this.activeProbe===null||this.dirty!==null||this.reconciliationPending!==null)}async readReadyConfig(e,t){if(this.stopped()||t.aborted)return null;try{const i=await this.fetchModel({trigger:"session-refresh",configTiming:{}},e,void 0,{record:()=>{},finish:()=>{}},void 0,void 0,{signal:t,silentWait:!0});return i!==null&&i.editorKey===e.editorKey&&this.observeSameKeyReadyConfig(i),i}catch{return null}}async applyReadyConfig(e,t){var a,l,c,u,h,f,p,m,w;if(this.stopped()||t.signal.aborted||this.isRunning||!this.currentReady(t.lifetimeId))return "cancelled";const i=this.cb.getModel();if(!this.freshConfigAccepted(i,e))return "stopped";const n=this.editorTransportPending||((a=this.activeProbe)==null?void 0:a.editorTransport)||((c=(l=this.cb).hasEditorTransport)==null?void 0:c.call(l));this.editorTransportPending=false,(h=(u=this.activeProbe)==null?void 0:u.preempt)==null||h.call(u),this.inFlight=true,this.applyingReadyModel=e;const s={trigger:"session-refresh",configTiming:{},editorTransport:n};this.runningCtx=s,this.runningPlacement=i,this.recoveryOutcome="temporary",this.recoveryOwned=true,this.reconciliationAccepted=((p=(f=this.cb).onRecoveryStarted)==null?void 0:p.call(f,"ready-follow-up"))===true;let o="stopped";try{o=await this.applyAdmitted(e,i,s,t);}catch{o=this.stopped()?"cancelled":"reopen-failed",o==="reopen-failed"&&(this.recoveryOutcome="temporary");}finally{this.applyingReadyModel=null,this.inFlight=false,this.runningCtx=null,this.runningPlacement=null,this.answeringDsRequest=null;const g=this.dirty;this.dirty=null;const y=this.cb.getModel(),T=y.editorKey!==i.editorKey||y.rev!==i.rev,k=g!==null&&this.willRun(g)&&!(o==="reopened"&&this.satisfiedByApplied(e,i.editorKey,g)),b=this.handoffDocumentReplacement(s,k?g:null,T);if(!b&&k&&!this.stopped()){const S=T?(w=(m=this.cb).hasEditorTransport)==null?void 0:w.call(m):g.editorTransport||s.editorTransport;this.run({...g,editorTransport:S});}else b||(!this.stopped()&&!T&&this.host.instance===null&&s.editorTransport===true&&(this.editorTransportPending=true),this.settleRecovery(this.stopped()?"terminal":this.recoveryOutcome));}return o}currentReady(e){const t=this.host.getEditingProof();return (t==null?void 0:t.ready)===true&&t.lifetimeId===e}freshConfigAccepted(e,t){if(t.docId!==e.docId||t.sessionId!==e.sessionId||t.editorKey===e.editorKey||!Number.isSafeInteger(t.rev)||t.rev<=e.rev)return  false;try{nt(this.pinned,t),rt(this.pinned.apiJsUrl,t.apiJsUrl);}catch{return  false}return Be(this.pinned.refreshUrl,t.refreshUrl)}singlePlacementCoveredBy(e,t){return t.expectedEditorKey||t.instanceGone===true||t.nativeRequestExpired===true||t.dsRequest!==void 0||t.engineCode!==void 0?false:t.placementGone===true?t.expectedRev!==void 0&&t.expectedRev>0&&e.rev>t.expectedRev:t.removedEditorKey!==void 0&&t.removedEditorKey!==e.editorKey&&t.expectedRev!==void 0&&t.expectedRev>0&&e.rev>=t.expectedRev}singleSupersedesBeforeTeardown(e,t,i){return this.positiveSignals.canContinue(i)?i.expectedEditorKey?i.expectedEditorKey===e.editorKey?i.expectedRev!==void 0&&i.expectedRev>e.rev:!(i.expectedEditorKey===t&&(i.expectedRev===void 0||i.expectedRev<=e.rev)):i.placementGone===true?i.expectedRev===void 0||i.expectedRev<=0||e.rev<=i.expectedRev:i.expectedRev!==void 0&&i.expectedRev>0?e.rev<i.expectedRev||e.rev===i.expectedRev&&e.editorKey===i.removedEditorKey:i.removedEditorKey===e.editorKey:false}supersededBeforeTeardown(e){const t=this.dirty;if(t===null||!this.willRun(t))return  false;const i=this.cb.getModel().editorKey;return (t.queued??[t]).some(s=>this.singleSupersedesBeforeTeardown(e,i,s))}singleCoveredByTransition(e,t,i){return this.positiveSignals.canContinue(i)?i.instanceGone===true||i.nativeRequestExpired===true||i.dsRequest!==void 0||i.engineCode!==void 0?false:i.expectedEditorKey?(i.expectedEditorKey===e.editorKey||i.expectedEditorKey===t)&&(i.expectedRev===void 0||i.expectedRev<=e.rev)&&i.placementGone!==true:this.singlePlacementCoveredBy(e,i):true}coveredByTransition(e,t,i){return this.willRun(i)?i.instanceGone===true||i.nativeRequestExpired===true||i.dsRequest!==void 0||i.engineCode!==void 0?false:(i.queued??[i]).every(s=>this.singleCoveredByTransition(e,t,s)):true}satisfiedByApplied(e,t,i){return !this.capacityGateOpen()&&this.coveredByTransition(e,t,i)}async applyAdmitted(e,t,i,n){this.observeConfig(e);try{await this.prepareResources(e,{signal:n.signal});}catch{return this.dirty!==null&&this.willRun(this.dirty)||this.stopped()||n.signal.aborted?"cancelled":"stopped"}if(this.stopped()||n.signal.aborted||!this.currentReady(n.lifetimeId)||this.supersededBeforeTeardown(e))return "cancelled";const s=this.capacityGateOpen(),o=this.admitReopen(i,t,e);if(o==="stopped")return "stopped";try{ht(e.apiJsUrl);}catch{return "stopped"}this.spendCapacityQuota(s);const a=this.unsavedPending(i);let l;a&&(l=this.snapshotReopenRisk(i,t,e),this.reopenRiskPending=l,this.unsavedLossPending=true),e.dsSession==="lost"&&(this.dsSessionLostPending=true);const c=[];let u=0;const h={record:p=>ut(c,p),finish:(p,m)=>{var w,g;this.stopped()||p==="recovered"&&c.length===0||(g=(w=this.cb).emitDiagnosticSummary)==null||g.call(w,{outcome:p,reasons:Object.freeze(m?[Object.freeze(m)]:[...c]),retry_count:u>0?u-1:null,unsavedChangesLost:false,...p==="data-loss-risk"&&l!==void 0?{reopenRisk:l}:{}});}};if(this.discardInstance(i,void 0),this.stopped()||(this.cb.setState("recreating"),this.stopped()))return "cancelled";const f=await this.recreateAttempts({ctx:i,model:t,fresh:e,lost:a,countReopen:o,reopenRisk:l,diag:h,countOperation:()=>{u+=1;},retries:0,prepare:false,prepareLoader:false,publishFailure:true});return f==="recovered"?"reopened":f==="reopen-failed"?"reopen-failed":"cancelled"}joinEditorTransportRecovery(){var t,i;if((t=this.documentWait)!=null&&t.ready&&(this.documentWait.editorTransport=true),this.activeProbe!==null){this.activeProbe.editorTransport=true;return}const e=this.cb.getModel();this.runningCtx!==null&&((i=this.runningPlacement)==null?void 0:i.editorKey)===e.editorKey&&this.runningPlacement.rev===e.rev&&(this.runningCtx.editorTransport=true);}rememberRecoveryConfigUrl(e){const t=e.recoveryConfigUrl;t!==void 0&&Be(this.pinned.refreshUrl,t)&&(this.lastRecoveryConfigUrl=t);}beginDocumentWait(e,t){var o;this.rememberRecoveryConfigUrl(e);const i=this.lastRecoveryConfigUrl,n=(o=this.host.getEditingProof())==null?void 0:o.lifetimeId;if(i===void 0||n===void 0||this.cb.onDocumentWait===void 0)return;const s={model:e,lifetimeId:n,ready:false,removed:false,step:a=>this.reconcileDocument(s,t,i,a)};return this.documentWait=s,this.cb.onDocumentWait(s.step),s}cancelDocumentWait(){var t,i,n;const e=this.documentWait;e!==void 0&&(this.documentWait=void 0,(t=e.pending)==null||t.finish(),(n=(i=this.cb).onDocumentWaitCancelled)==null||n.call(i,e.step));}documentCheckPending(e){var i;const t=this.documentWait;return (t==null?void 0:t.lifetimeId)===e?(i=t.pending)==null?void 0:i.done:void 0}async reconcileDocument(e,t,i,n){var l,c,u,h,f,p,m,w;const s=()=>{var g,y,T;return this.documentWait===e&&!n.signal.aborted&&((g=this.host.getEditingProof())==null?void 0:g.lifetimeId)===e.lifetimeId&&!this.stopped()&&!((T=(y=this.cb).expireRecoveryIfDue)!=null&&T.call(y))};if(!s())return {kind:"recovering"};if(e.pending===void 0){let g;const y=new Promise(T=>{g=T;});e.pending={done:y,finish:g};}e.ready&&((c=(l=this.cb).hasEditorTransport)!=null&&c.call(l))&&(e.editorTransport=true);const o={...n.series},a={record:()=>{},finish:(g,y)=>{var T,k;(k=(T=this.cb).emitDiagnosticSummary)==null||k.call(T,{outcome:g,reasons:y===void 0?[]:[y],retry_count:0,unsavedChangesLost:false});}};try{const g=Math.min(n.deadlineAt,performance.now()+this.timeouts.fetchTimeoutMs),y=await this.fetchModel(t,e.model,void 0,a,void 0,g,{probeSeries:o,signal:n.signal,url:i,documentReconciliation:!0});if(y===null||!s())return {kind:"recovering"};const T=y.editorKey===e.model.editorKey,k=(u=this.dirty)==null?void 0:u.placementHint;if(y.rev<Math.max(e.model.rev,((h=this.lastServerPlacement)==null?void 0:h.rev)??0,(k==null?void 0:k.rev)??0)||T&&e.removed||(k==null?void 0:k.removedKey)===y.editorKey&&k.rev===y.rev)return {kind:"temporary"};if(T!==(y.rev===e.model.rev))throw new R("invalid-open-config","refresh config has an inconsistent placement");if(this.observeConfig(y),T)return e.pending.finish(),e.pending=void 0,{kind:"same-key"};if(this.inFlight)e.replacement=y,e.ready||this.discardInstance(t,void 0);else {const b=this.cb.getModel();this.confirmPlacementLoss(b,b),this.run({trigger:"network-restored",placementGone:!0,editorTransport:e.editorTransport||((p=(f=this.cb).hasEditorTransport)==null?void 0:p.call(f))},y);}return {kind:"recovering"}}catch(g){if(!s())return {kind:"recovering"};if(this.temporaryFailure(g))return {kind:"temporary",series:o.saving,retryAfterMs:g instanceof J?g.retryAfterMs:void 0};const y=e.ready?{trigger:"network-restored",editorTransport:e.editorTransport||((w=(m=this.cb).hasEditorTransport)==null?void 0:w.call(m))}:t;return e.ready||this.host.suspendEvents(),await this.refreshFailed(y,e.model,g,a),this.documentWait===e&&(this.terminal=true,e.ready||this.host.cancelStep()),{kind:"terminal"}}}async reconcile(e,t){var T,k,b,S,O,v;if(this.stopped()||(T=t.signal)!=null&&T.aborted)return {kind:"terminal"};if(this.inFlight)return {kind:"recovering"};this.inFlight=true,this.reconciliationPending!==null&&(e=Re(e,this.reconciliationPending)),this.editorTransportPending&&(e={...e,editorTransport:true});let i=false,n=false,s=false;const o={...t.series},a=new AbortController,l=()=>a.abort(),c=this.cb.getModel(),u=c.recoveryConfigUrl&&Be(this.pinned.refreshUrl,c.recoveryConfigUrl)?c.recoveryConfigUrl:void 0,h={editorTransport:e.editorTransport};h.preempt=()=>{s=true,i=true,n=true,this.activeProbe=null,l();},this.activeProbe=h;const f=M=>h.editorTransport?{...M,editorTransport:true}:M;let p=false;const m=new Promise(M=>{u!==void 0&&(h.expedite=()=>{p=true,M(u);});});this.lifetime.signal.addEventListener("abort",l,{once:true}),(k=t.signal)==null||k.addEventListener("abort",l,{once:true});const w={record:()=>{},finish:()=>{}},g=Math.min(t.deadlineAt,performance.now()+this.timeouts.fetchTimeoutMs),y=M=>this.fetchModel(e,c,this.refreshOverride(e),w,void 0,g,{probeSeries:o,signal:a.signal,url:M});try{const M=y(u).catch(N=>{if(u===void 0||p||a.signal.aborted||!Vt(N))throw N;return h.expedite=void 0,y()}).finally(()=>this.lifetime.signal.removeEventListener("abort",l)),D=await Promise.race([M,m]);if(this.activeProbe=null,s)return {kind:"recovering"};if(a.signal.aborted||this.stopped())return {kind:"terminal"};if(typeof D=="string"){const N=f(this.dirty??e);return this.dirty=null,this.activeProbe=null,i=!0,n=!0,(b=t.signal)==null||b.removeEventListener("abort",l),this.run(N,void 0,{config:M,cancel:l,url:D}),{kind:"recovering"}}if(D===null)return {kind:"terminal"};this.observeConfig(D);const _=this.dirty;if(this.dirty=null,e=f(_===null?e:Re(e,_)),this.nativeRequestUnconfirmed(e,c,D))return this.reconciliationPending=e,{kind:"temporary"};const j=_!==null||D.dsSession==="lost"||!this.sameKeyAlive(e,c,D)||this.urgent(e)||this.dsRequestPending(e);return D.rev<c.rev&&j?(this.reconciliationPending=e,{kind:"temporary"}):j?(_===null&&e.configTiming===void 0&&(e={...e,configTiming:{firstStartedAt:o.firstStartedAt}}),this.activeProbe=null,i=!0,this.run(e,D),{kind:"recovering"}):(this.clearRefutedLoss(D,c),this.reconciliationPending=null,this.editorTransportPending=!1,{kind:"same-key"})}catch(M){return this.activeProbe=null,s?{kind:"recovering"}:this.stopped()||a.signal.aborted?{kind:"terminal"}:this.temporaryFailure(M)?{kind:"temporary",series:o.saving,retryAfterMs:Math.max(((S=o.saving)==null?void 0:S.delayMs)??0,M instanceof J?M.retryAfterMs??0:0)}:(h.editorTransport&&(e=f(this.dirty===null?e:Re(e,this.dirty))),await this.refreshFailed(e,c,M,w),this.dirty=this.reconciliationPending=null,this.editorTransportPending=false,{kind:"terminal"})}finally{if((O=t.signal)==null||O.removeEventListener("abort",l),n||Object.assign(t.series,o),!i){this.activeProbe=null,this.inFlight=false;const M=this.dirty;this.dirty=null,M!==null&&!this.stopped()&&!((v=t.signal)!=null&&v.aborted)&&this.run(f(M));}}}temporaryFailure(e,t="fetch"){return e instanceof fe||e instanceof Z||e instanceof we?false:e instanceof J?e.retryable:e instanceof be||t==="resources"&&e instanceof R&&e.code==="refresh-fetch-failed"?true:!(e instanceof R)||t!=="fetch"&&(e.code==="api-js-load-failed"||e.code==="editor-create-failed"||e.code==="recovery-failed")}refreshOverride(e){if(e.refreshUrlOverride===void 0||Be(this.pinned.refreshUrl,e.refreshUrlOverride))return e.refreshUrlOverride;console.warn("[vibeoffice] untrusted refresh_url origin in session event, ignored");}recover(e){var a,l,c,u;if(this.stopped())return;const t=this.documentWait;if(t!=null&&t.ready&&e.reason==="reopen"&&e.removedEditorKey!==void 0&&e.removedEditorKey!==t.model.editorKey&&e.expectedRev!==void 0&&e.expectedRev<t.model.rev)return;const i=this.positiveSignals.isPositive(e),n=h=>h!==null&&h.expectedEditorKey===e.expectedEditorKey&&h.expectedRev===e.expectedRev,s=this.awaitingDocumentKey??this.startingDocumentKey,o=this.inFlight&&(n(this.runningCtx)||n(this.dirty)||s!==null&&s===e.expectedEditorKey);if(this.positiveSignals.admit(e,o)){if(this.inFlight&&e.sseTiming&&e.sseTiming.queuedAt===void 0&&(e={...e,sseTiming:{...e.sseTiming,queuedAt:Date.now()}}),i&&this.inFlight&&this.runningCtx!==null&&this.applyingReadyModel===null&&!this.positiveSignals.isPositive(this.runningCtx)){if(e.expectedEditorKey===(this.awaitingDocumentKey??this.startingDocumentKey))return;const h=this.runningCtx.reason==="reopen";e={...this.runningCtx,queued:void 0,expectedEditorKey:e.expectedEditorKey,expectedRev:e.expectedRev,sseTiming:h?this.runningCtx.sseTiming:e.sseTiming,configTiming:h?this.runningCtx.configTiming:e.configTiming,removedEditorKey:void 0,refreshUrlOverride:e.refreshUrlOverride??this.runningCtx.refreshUrlOverride},e.dsRequest!==void 0&&(this.answeringDsRequest=null);}if(e.trigger==="ds-request"&&e.dsRequest===void 0&&(e={...e,dsRequest:{seq:this.recoveredSeq,at:performance.now()}}),this.inFlight){if(e.dsRequest!==void 0&&e.dsRequest.seq===this.answeringDsRequest)return;const h=this.dirty,f=this.activeProbe;let m=h!==null&&(f!==null||!h.expectedEditorKey||!e.expectedEditorKey&&this.willRun(h))?Re(h,e):e;h!==null&&m.removedEditorKey!==void 0&&h.removedEditorKey!==m.removedEditorKey&&(m={...m,removedEditorKey:void 0});const w=h==null?void 0:h.placementHint,g=e.expectedRev===void 0||e.expectedRev<=0?void 0:{rev:e.expectedRev,removedKey:e.removedEditorKey},y=mt(g,w)?g:w;if(y!==void 0&&(m={...m,placementHint:y}),this.dirty=m,f!==null&&((l=(a=this.cb).onRecoveryQueued)==null||l.call(a)),(f==null?void 0:f.expedite)!==void 0&&e.trigger==="session-refresh"&&e.reason==="reopen"){const T=this.cb.getModel();e.removedEditorKey===T.editorKey&&e.expectedRev===T.rev&&f.expedite();}this.interruptDocumentWait(m),this.seriesWake!==null&&this.seriesYieldsTo(m)&&this.seriesWake();return}this.run((u=(c=this.cb).hasEditorTransport)!=null&&u.call(c)?{...e,editorTransport:true}:e);}}singleInterruptsDocumentWait(e,t,i,n){return !this.positiveSignals.canContinue(n)||n.expectedEditorKey&&n.expectedEditorKey===i&&(n.expectedRev===void 0||n.expectedRev<=e.rev)?false:t?n.expectedEditorKey?n.expectedEditorKey!==e.editorKey||n.expectedRev!==void 0&&n.expectedRev>e.rev:!(this.singlePlacementCoveredBy(e,n)||n.removedEditorKey!==void 0&&n.removedEditorKey!==e.editorKey&&n.placementGone!==true):n.reason==="reopen"&&n.removedEditorKey===e.editorKey}interruptDocumentWait(e){const t=this.loadingDocument;if(t===null||!this.positiveSignals.canContinue(e)||!this.nextGeneration(e))return;const i=this.awaitingDocumentKey!==null,n=this.cb.getModel().editorKey;(e.queued??[e]).some(o=>this.singleInterruptsDocumentWait(t,i,n,o))&&(this.loadingDocument=null,this.awaitingDocumentKey=null,this.startingDocumentKey=null,this.documentWaitInterrupted=true,this.cancelDocumentWait(),this.host.cancelStep());}async run(e,t,i){var s,o,a,l;this.cancelDocumentWait(),this.inFlight=true,this.reconciliationPending!==null&&(e=Re(this.reconciliationPending,e),this.reconciliationPending=null),this.editorTransportPending&&(e={...e,editorTransport:true},this.editorTransportPending=false),e={...e,configTiming:e.configTiming??{}};const n=this.cb.getModel();this.runningCtx=e,this.runningPlacement=n,this.recoveryOutcome="temporary",this.recoveryOwned=true,this.reconciliationAccepted=((o=(s=this.cb).onRecoveryStarted)==null?void 0:o.call(s))===true;try{await this.cycle(e,t,i);}finally{i==null||i.cancel(),this.inFlight=false,this.runningCtx=null,this.runningPlacement=null,this.answeringDsRequest=null,!this.stopped()&&this.recoveryOutcome==="temporary"&&this.reconciliationAccepted&&(this.reconciliationPending={...e,unsavedLost:this.unsavedPending(e),instanceGone:e.instanceGone===true||this.host.instance===null});const c=this.dirty;this.dirty=null;const u=this.cb.getModel(),h=u.editorKey!==n.editorKey||u.rev!==n.rev,f=c!==null&&this.willRun(c),p=this.handoffDocumentReplacement(e,f?c:null,h);if(!p&&f&&!this.stopped()){const m=h?(l=(a=this.cb).hasEditorTransport)==null?void 0:l.call(a):c.editorTransport||e.editorTransport;this.run({...c,editorTransport:m});}else p||(!this.stopped()&&!h&&this.host.instance===null&&e.editorTransport===true&&(this.editorTransportPending=true),this.settleRecovery(this.stopped()?"terminal":this.recoveryOutcome));}}handoffDocumentReplacement(e,t,i){var s,o,a;const n=(s=this.documentWait)==null?void 0:s.replacement;if(n===void 0||this.stopped())return  false;if(t!==null){const l=i?(a=(o=this.cb).hasEditorTransport)==null?void 0:a.call(o):t.editorTransport||e.editorTransport,c=t.placementHint,u=c===void 0||n.rev>=c.rev&&n.editorKey!==c.removedKey;this.run({...t,editorTransport:l},u?n:void 0);}else this.run({trigger:"network-restored",placementGone:true,instanceGone:this.host.instance===null,editorTransport:e.editorTransport,unsavedLost:this.unsavedPending(e)},n);return  true}async cycle(e,t,i){var O;const n=this.cb.getModel(),s=[];let o=0,a;const l=v=>{ut(s,v);},c=(v,M)=>{var D,_;this.stopped()||v==="recovered"&&s.length===0||(_=(D=this.cb).emitDiagnosticSummary)==null||_.call(D,{outcome:v,reasons:Object.freeze(M?[Object.freeze(M)]:[...s]),retry_count:o>0?o-1:null,unsavedChangesLost:false,...v==="data-loss-risk"&&a!==void 0?{reopenRisk:a}:{}});},u={record:l,finish:c};if(e.engineCode!==void 0&&l({code:"ds-error",stage:"recovery",finalReason:"ds-error",engineCode:e.engineCode}),this.cb.setState("refreshing"),this.stopped())return;const h=this.refreshOverride(e),f=this.dsRequestLimit(e);this.answeringDsRequest=(f==null?void 0:f.seq)??null;let p=t??await this.refreshModel(e,n,h,u,f,i);if(p===null||f!==void 0&&this.dsRequestUnanswered(e,n,p)&&(p=await this.retryDsRequest(e,n,h,f,u),p===null)||this.nativeRequestUnconfirmed(e,n,p))return;try{await this.prepareResources(p);}catch(v){await this.refreshFailed(e,n,v,u,"resources");return}if(this.stopped())return;this.answeringDsRequest=null;const m=this.capacityGateOpen(),w=p.dsSession==="lost",g=this.sameKeyAlive(e,n,p),y=this.dsRequestPending(e)&&p.dsSession==="alive",T=w||!(y&&g)&&this.isReopen(e,m);if(p.rev<n.rev&&(T||!this.liveInstance()||((O=this.host.getEditingProof())==null?void 0:O.ready)!==true||this.dsRequestPending(e)))return;if(p.rev<n.rev||!w&&!y&&g){this.clearRefutedLoss(p,n),this.recoveryOutcome="healthy",this.cb.setState("ready");return}if(m&&!w&&(await this.awaitCapacityGap(e)==="handover"||this.stopped()))return;let k=T&&this.unsavedPending(e);k&&(a=this.snapshotReopenRisk(e,n,p),this.reopenRiskPending=a,this.unsavedLossPending=true),w&&(this.dsSessionLostPending=true);let b;if(!T){(p.editorKey!==n.editorKey||p.rev!==n.rev)&&(b=this.host.verifiedLocalChanges());let v=this.unsavedPending(e)?this.snapshotReopenRisk(e,n,p):void 0;try{o++;const M=this.host.waitForStep(this.timeouts.refreshFileTimeoutMs,{signal:this.lifetime.signal,keepInstanceOnFailure:!0,onBeforeDestroy:()=>{this.stopped()||!this.unsavedPending(e)||(v=this.snapshotReopenRisk(e,n,p,v));}});M.catch(()=>{});try{this.host.refreshFile(dn(p.config),p);}catch(D){throw this.host.cancelStep(),await M.catch(()=>{}),D}await M,this.succeed(p,"refreshFile",e,!1),c("recovered");return}catch(M){v!==void 0&&(a=v,this.reopenRiskPending=a,this.unsavedLossPending=k=true),l({code:M instanceof R?M.code:"recovery-failed",stage:"recovery",finalReason:M instanceof R?M.code:"recovery-failed",...e.engineCode!==void 0?{engineCode:e.engineCode}:M instanceof fe?{engineCode:M.engineCode}:{}});}}if(this.stopped())return;const S=this.admitReopen(e,n,p);S!=="stopped"&&(this.spendCapacityQuota(m),this.discardInstance(e,b),!this.stopped()&&(this.cb.setState("recreating"),!this.stopped()&&await this.recreateAttempts({ctx:e,model:n,fresh:p,lost:k,countReopen:S,reopenRisk:a,diag:u,countOperation:()=>{o+=1;},retries:Math.max(0,this.timeouts.recreateRetries),prepare:true,prepareLoader:true,publishFailure:false})));}admitReopen(e,t,i){var s;const n=i.editorKey!==t.editorKey&&((s=this.confirmedLoss)==null?void 0:s.editorKey)===t.editorKey&&this.confirmedLoss.rev===t.rev;if(n){const o=performance.now();if(this.reopenSuccesses=this.reopenSuccesses.filter(a=>o-a<Qi),this.reopenSuccesses.length>=Xi){const a=t.config.editorConfig.mode!=="view"&&this.unsavedPending(e);return this.cb.stopReopenLoop(new pi(a)),"stopped"}}return n}spendCapacityQuota(e){e&&(this.capacityRecreatedFor=this.cb.capacityDowngradeSeq(),this.lastCapacityRecreateAt=performance.now(),this.unsavedConfirmUntil=null);}async prepareResources(e,t){var l,c;const i=(c=(l=this.cb).beforeResources)==null?void 0:c.call(l,e);if(!i)return;const n=Promise.resolve(i),s=t==null?void 0:t.signal;if(s!=null&&s.aborted)throw n.catch(()=>{}),new DOMException("The operation was aborted.","AbortError");let o;const a=[n];s&&a.push(new Promise((u,h)=>{o=()=>h(new DOMException("The operation was aborted.","AbortError")),s.addEventListener("abort",o,{once:true});})),t!=null&&t.cancel&&a.push(t.cancel);try{await Promise.race(a);}finally{s&&o&&s.removeEventListener("abort",o),n.catch(()=>{});}}async recreateAttempts(e){const{ctx:t,model:i,fresh:n,lost:s,countReopen:o,reopenRisk:a,diag:l,countOperation:c,retries:u,prepare:h,prepareLoader:f,publishFailure:p}=e;for(let m=0;;m++){c();let w=false,g;this.documentWaitInterrupted=false;const y=performance.now()+this.timeouts.recreateTimeoutMs;this.startingDocumentKey=n.editorKey,this.loadingDocument={editorKey:n.editorKey,rev:n.rev};const T={signal:this.lifetime.signal,deadlineAt:y,model:n,deferDocumentReady:o,acceptDocumentReady:()=>{var S,O,v,M;return (O=(S=this.cb).expireRecoveryIfDue)!=null&&O.call(S)?false:(g!==void 0&&(g.ready=true,(M=(v=this.cb).onDocumentReady)==null||M.call(v,g.step)),true)},onAppReady:()=>{w=true,!this.stopped()&&(this.startingDocumentKey=null,this.awaitingDocumentKey=n.editorKey,g=this.beginDocumentWait(n,t),queueMicrotask(()=>{this.dirty!==null&&this.awaitingDocumentKey===n.editorKey&&this.interruptDocumentWait(this.dirty);}));}},k=this.host.waitForStep(this.timeouts.recreateTimeoutMs,T);k.catch(()=>{});let b=true;try{return h&&await this.prepareResources(n,{cancel:k}),b=!1,this.stopped()||(f&&m===0&&ht(n.apiJsUrl),await this.host.recreate(n.config,n.apiJsUrl,T),this.stopped())?"stopped":(await k,this.loadingDocument=null,this.awaitingDocumentKey=null,this.startingDocumentKey=null,this.succeed(n,"recreate",t,s,o),l.finish(s?"data-loss-risk":"recovered",s?{code:"reopened-unsaved-risk",stage:"recovery",finalReason:"reopened-unsaved-risk",...t.engineCode===void 0?{}:{engineCode:t.engineCode}}:void 0),this.recoveryOutcome==="healthy"?"recovered":"stopped")}catch(S){if((g==null?void 0:g.replacement)!==void 0&&!this.stopped())return this.loadingDocument=null,this.awaitingDocumentKey=this.startingDocumentKey=null,"handed";if(this.cancelDocumentWait(),l.record({code:S instanceof R?S.code:"recovery-failed",stage:"recovery",finalReason:S instanceof R?S.code:"recovery-failed",...S instanceof fe?{engineCode:S.engineCode}:{}}),this.loadingDocument=null,this.awaitingDocumentKey=null,this.startingDocumentKey=null,this.host.cancelStep(),await k.catch(()=>{}),this.stopped())return "stopped";if(this.documentWaitInterrupted)return this.documentWaitInterrupted=false,this.host.destroyInstance(),this.dirty=Re({...t,queued:void 0,unsavedLost:s,instanceGone:true},this.dirty??t),"handed";const O=!w&&!(S instanceof fe)&&performance.now()>=y;if(!p&&O&&m<u){this.host.destroyInstance();const D=this.dirty;if(D!==null&&this.willRun(D))return this.dirty=Re({...t,queued:void 0,unsavedLost:s,instanceGone:true},D),"handed";continue}const v=S instanceof R?S:new R("recovery-failed","recreate failed",S);if(p){const D=this.dirty;return D!==null&&this.willRun(D)&&(this.temporaryFailure(S,"recreate")||!this.coveredByTransition(n,i.editorKey,D))?(this.host.destroyInstance(),this.dirty=Re({...t,queued:void 0,unsavedLost:s,instanceGone:true},D),"handed"):(this.dirty=null,this.recoveryOutcome="temporary",this.host.destroyInstance(),this.cb.setState("error"),this.stopped()||(this.cb.emitError(v),this.stopped())?"stopped":(this.cb.emitFailover({recovered:false,method:null,trigger:t.trigger,reason:t.reason,editorKey:n.editorKey}),s&&a!==void 0?l.finish("data-loss-risk",{code:"reopened-unsaved-risk",stage:"recovery",finalReason:"reopened-unsaved-risk"}):l.finish("failed",{code:v.code,stage:"recovery",finalReason:v.code,...S instanceof fe?{engineCode:S.engineCode}:{}}),"reopen-failed"))}const M=this.reconciliationAccepted&&this.cb.hasCompletedFirstLoad();return this.recoveryOutcome=(!O||M)&&this.temporaryFailure(S,b?"resources":"recreate")?"temporary":"terminal",this.recoveryOutcome==="temporary"&&this.cb.hasCompletedFirstLoad()&&this.reconciliationAccepted?"reopen-failed":(this.cb.setState("error"),this.stopped()||(this.cb.emitError(v),this.stopped())?"stopped":(this.cb.emitFailover({recovered:false,method:null,trigger:t.trigger,reason:t.reason,editorKey:n.editorKey}),l.finish("failed",{code:v.code,stage:"recovery",finalReason:v.code,...t.engineCode!==void 0?{engineCode:t.engineCode}:S instanceof fe?{engineCode:S.engineCode}:{}}),"reopen-failed"))}}}snapshotReopenRisk(e,t,i,n=this.reopenRiskPending){const{unsaved:s,disconnected:o}=this.host.unsavedState(),a=n===void 0?e.reason:n.reason;return Object.freeze({riskReason:s||(n==null?void 0:n.riskReason)==="unconfirmed-changes"?"unconfirmed-changes":"connection-loss",trigger:(n==null?void 0:n.trigger)??e.trigger,...a===void 0?{}:{reason:a},previousEditorKey:(n==null?void 0:n.previousEditorKey)??t.editorKey,editorKey:i.editorKey,unsavedChanges:s||(n==null?void 0:n.unsavedChanges)===true,disconnected:o||(n==null?void 0:n.disconnected)===true,offline:this.host.offlineAfterReady()||(n==null?void 0:n.offline)===true})}discardInstance(e,t){this.host.instance!==null&&(this.discardedLocalChanges??(this.discardedLocalChanges=t??this.host.verifiedLocalChanges()),this.unsavedPending(e)&&(this.unsavedLossPending=true),this.host.destroyInstance());}sameKeyAlive(e,t,i){return !this.capacityGateOpen()&&i.editorKey===t.editorKey&&e.instanceGone!==true&&e.nativeRequestExpired!==true&&this.host.instance!==null&&!this.host.unsavedState().disconnected}dsRequestPending(e){return e.dsRequest!==void 0&&e.dsRequest.seq===this.recoveredSeq}dsRequestLimit(e){return this.dsRequestPending(e)?{seq:e.dsRequest.seq,at:e.dsRequest.at,series:{}}:void 0}nativeRequestUnconfirmed(e,t,i){return e.nativeRequestExpired===true&&i.editorKey===t.editorKey&&i.dsSession===void 0}dsRequestUnanswered(e,t,i){return this.dsRequestPending(e)&&i.dsSession===void 0&&i.rev>=t.rev&&this.sameKeyAlive(e,t,i)}async retryDsRequest(e,t,i,n,s){const o=()=>n.at+this.timeouts.dsRequestRecoveryMs;let a,l=0,c;for(;;){const u=c??Math.min(sn*2**l++,on,o()-performance.now());if(c=void 0,u>0){if(await this.pauseSeries(u)){const h={...e,dsRequest:{seq:n.seq,at:n.at}};return this.dirty=Re(h,this.dirty??h),null}if(this.stopped())return null}if(performance.now()>=o())return this.dsRequestTimedOut(e,t,a,s),null;try{const h=await this.fetchModel(e,t,i,s,n,o());if(h!==null&&this.observeConfig(h),h===null||!this.dsRequestUnanswered(e,t,h))return h;a=void 0;}catch(h){if(this.stopped())return null;const f=n.series.saving;if(f!==void 0){n.at=Math.max(n.at,performance.now()+f.delayMs),this.emitSavingWait(e,f.waits,f.delayMs),c=f.delayMs;continue}if(!(h instanceof J)||!h.retryable||zt(h))return this.refreshFailed(e,t,h,s);a=h;}}}pauseSeries(e){if(this.dirty!==null&&this.seriesYieldsTo(this.dirty))return Promise.resolve(true);const t=this.lifetime.signal;return t.aborted?Promise.resolve(false):new Promise(i=>{const n=a=>{clearTimeout(o),t.removeEventListener("abort",s),this.seriesWake=null,i(a);},s=()=>n(false),o=setTimeout(s,e);t.addEventListener("abort",s,{once:true}),this.seriesWake=()=>n(true);})}seriesYieldsTo(e){return this.urgent(e)||this.nextGeneration(e)}dsRequestTimedOut(e,t,i,n){const s=this.reconciliationAccepted&&this.cb.hasCompletedFirstLoad();if(this.recoveryOutcome=s?"temporary":"terminal",s){delete e.dsRequest,e.nativeRequestExpired=true,this.host.instance!==null&&this.cb.setState("ready");return}this.cb.setState("error"),!this.stopped()&&(this.cb.emitError(new R("recovery-failed","ds-request recovery timed out",i)),!this.stopped()&&(this.cb.emitFailover({recovered:false,method:null,trigger:"ds-request",reason:e.reason,editorKey:t.editorKey}),n.finish("failed",{code:"recovery-failed",stage:"recovery",finalReason:"recovery-failed",...e.engineCode===void 0?{}:{engineCode:e.engineCode},...Je(i)})));}async refreshModel(e,t,i,n,s,o){try{const a=o===void 0?await this.fetchModel(e,t,i,n,s):await this.fetchReopenModel(e,t,i,n,s,o);return a===null||this.stopped()?null:(this.observeConfig(a),a)}catch(a){return this.refreshFailed(e,t,a,n)}}async fetchReopenModel(e,t,i,n,s,o){const a=new AbortController,l=()=>a.abort();this.lifetime.signal.addEventListener("abort",l,{once:true});const c=e.placementHint??{rev:t.rev},u=(b,S)=>b!==void 0&&(S.rev<b.rev||S.rev===b.rev&&S.editorKey===b.removedKey),h=b=>{var S;return c.rev>t.rev&&u(c,b)||u((S=this.dirty)==null?void 0:S.placementHint,b)},f=(b,S)=>{const O=this.dirty;return O!==null&&this.willRun(O)&&(mt(O.placementHint,b)||S!==null&&u(O.placementHint,S))},p=b=>b.rev>t.rev&&b.editorKey!==t.editorKey,m=b=>b!==null&&!h(b)?b:null,w=o.config.then(b=>b!==null&&p(b)?b:null,b=>{if(b instanceof Z||b instanceof we)throw b;return null}),g=b=>b.loadAttemptId===void 0||this.host.readyAcknowledgement==="confirmed";let y;const T=b=>this.fetchModel(e,t,i,n,s,void 0,{signal:a.signal,url:b,retryWithoutStatus:b===void 0}),k=T(o.url).catch(async b=>{var O;if(Vt(b)&&!this.stopped()&&!a.signal.aborted){if(y==="background")return w;y="fallback";const v=(O=this.dirty)==null?void 0:O.placementHint,M=v!==void 0&&mt(v,c)?v:c;try{return await T()}catch(D){const _=it(D);if(!_&&!this.temporaryFailure(D))throw D;const j=await w,N=m(j);if(N!==null&&(_||g(N)))return N;if(_&&f(M,j))return null;throw D}}const S=it(b);if(S||this.temporaryFailure(b)){const v=await w,M=m(v);if(M!==null||S&&f(c,v))return M}throw b}).then(async b=>b===null||p(b)&&!h(b)?b:m(await w)??m(b));try{return await Promise.race([k,w.then(b=>{const S=m(b);return S===null||y==="fallback"&&!g(S)?k:(y="background",S)})])}finally{l(),o.cancel(),this.lifetime.signal.removeEventListener("abort",l);}}async fetchModel(e,t,i,n,s,o,a){let l;const c=await kt((a==null?void 0:a.url)??i??t.refreshUrl,t.voSess,{timeoutMs:this.timeouts.fetchTimeoutMs,retries:this.timeouts.fetchRetries,retryWithoutStatus:a==null?void 0:a.retryWithoutStatus,documentReconciliation:a==null?void 0:a.documentReconciliation,signal:(a==null?void 0:a.signal)??this.lifetime.signal,timing:e.configTiming,diagnosticAccept:(h,f)=>{var p;return (p=this.options.timeline)==null?void 0:p.accept(h,f,e.sseTiming)},onRequest:()=>{l={lossAtRequest:this.confirmedLoss,earlierRequestUnconfirmed:this.configRequestUnconfirmed,requestId:++this.configRequestId},this.configRequestUnconfirmed=true;},...o===void 0?{}:{deadlineAt:o},...s===void 0?{}:{series:s.series},...(a==null?void 0:a.probeSeries)===void 0?{}:{retries:0,singleRequest:true,series:a.probeSeries},onFailure:h=>{this.stopped()||n.record({code:h.code,stage:"recovery",finalReason:h.code,...Je(h)});},onWait:h=>{this.stopped()||(a==null?void 0:a.probeSeries)!==void 0||(a==null?void 0:a.silentWait)===true||(s!==void 0&&(s.at=Math.max(s.at,performance.now()+h.retryAfterMs)),this.emitSavingWait(e,h.attempt,h.retryAfterMs));}});if(this.stopped()||a!=null&&a.signal.aborted)return null;let u=At(c,t.voSess,i);if(nt(this.pinned,u),!Be(this.pinned.refreshUrl,u.refreshUrl))throw new R("invalid-open-config","refresh config has an untrusted refresh origin");return rt(this.pinned.apiJsUrl,u.apiJsUrl),this.cb.validateRefreshedModel&&(u=this.cb.validateRefreshedModel(u)),this.configObservations.set(u,l),u}observeSameKeyReadyConfig(e){const t=this.cb.getModel();if(e.editorKey!==t.editorKey||!Number.isSafeInteger(e.rev)||e.rev<t.rev)return;const i=this.lastServerPlacement??t,n=this.configObservations.get(e);n!==void 0&&e.rev>=i.rev&&(this.lastServerPlacement={editorKey:e.editorKey,rev:e.rev},n.requestId===this.configRequestId&&(this.configRequestUnconfirmed=false),e.dsSession!=="lost"&&this.clearRefutedLoss(e,t));}observeConfig(e){this.rememberRecoveryConfigUrl(e);const t=this.cb.getModel(),i=this.lastServerPlacement??t,n=this.configObservations.get(e);if(n!==void 0&&e.rev>=i.rev){const s=!n.earlierRequestUnconfirmed||e.rev===i.rev+1;e.dsSession==="lost"&&e.editorKey!==i.editorKey&&s&&this.confirmPlacementLoss(i,t),this.lastServerPlacement={editorKey:e.editorKey,rev:e.rev},n.requestId===this.configRequestId&&(this.configRequestUnconfirmed=false);}this.positiveSignals.observeConfig(e),this.dirty!==null&&this.dirty.expectedEditorKey&&this.dirty.expectedRev!==void 0&&e.rev>=this.dirty.expectedRev&&(this.dirty=null);}emitSavingWait(e,t,i){var n,s;(s=(n=this.cb).emitWaiting)==null||s.call(n,{code:"saving",stage:"refresh",attempt:t,retryAfterMs:i,unsavedChanges:e.editorTransport===true?this.verifiedLocalChanges()!=="confirmed":this.unsavedPending(e)});}async refreshFailed(e,t,i,n,s="fetch"){if(this.stopped())return null;if(this.recoveryOutcome=this.temporaryFailure(i,s)?"temporary":"terminal",i instanceof Z)return this.cb.setState("closed"),this.cb.emitSessionClosed("expired"),null;if(this.cb.hasCompletedFirstLoad()&&it(i)){const l=Object.freeze({unsavedChanges:this.unsavedPending(e),...e.editorTransport===true?{recoverySource:"editor-transport",localChanges:this.verifiedLocalChanges()}:{}});return this.terminal=true,this.dirty=null,this.cb.setState("closed"),this.cb.emitSessionClosed("ended",l),null}if(this.recoveryOutcome==="temporary"&&!(i instanceof be)&&this.cb.hasCompletedFirstLoad()&&this.reconciliationAccepted)return null;if(zt(i)&&!this.reconciliationAccepted){if(await Zi(this.lifetime.signal),this.stopped())return null;const l=Re(e,this.dirty??e);return this.dirty=l.dsRequest===void 0?l:{...l,dsRequest:{...l.dsRequest,at:performance.now()}},null}const o=i instanceof we;if(this.cb.setState("error"),this.stopped())return null;const a=i instanceof R?i:new R("recovery-failed","fetch failed",i);return this.cb.emitError(a),this.stopped()||(this.cb.emitFailover({recovered:false,method:null,trigger:e.trigger,reason:e.reason,editorKey:t.editorKey}),n.finish("failed",{code:a.code,stage:"recovery",finalReason:a.code,...e.engineCode===void 0?{}:{engineCode:e.engineCode},...Je(i)}),o&&(this.terminal=true,this.dirty=null)),null}nextGeneration(e){return e.expectedEditorKey===void 0||e.expectedEditorKey!==this.cb.getModel().editorKey}willRun(e){return this.positiveSignals.canContinue(e)&&(this.capacityGateOpen()||this.nextGeneration(e))}succeed(e,t,i,n,s=false){if(this.stopped())return;const o=this.cb.getModel();e.editorKey!==o.editorKey||e.rev!==o.rev?this.confirmedLoss=null:this.clearRefutedLoss(e,o),s&&this.reopenSuccesses.push(performance.now()),this.recoveryOutcome="healthy",this.discardedLocalChanges=void 0,this.editorTransportPending=false;const a=t==="recreate"&&this.dsSessionLostPending;t==="recreate"&&(this.unsavedLossPending=false,this.reopenRiskPending=void 0,this.dsSessionLostPending=false),this.recoveredSeq++,this.positiveSignals.succeed(e),this.cb.setModel(e),this.cb.setState("ready"),!this.stopped()&&(s&&this.host.publishDocumentReady(),!this.stopped()&&(this.cb.emitDocumentReady(),!this.stopped()&&(this.cb.emitFailover({recovered:true,method:t,trigger:i.trigger,reason:i.reason,editorKey:e.editorKey,...a?{outcome:"reopened_ds_session_lost",diagnostic:Object.freeze({trigger:i.trigger,...i.engineCode===void 0?{}:{engineCode:i.engineCode},...n?{unsavedLost:true}:{}})}:n?{outcome:"reopened_unsaved_lost",diagnostic:Object.freeze({trigger:i.trigger,...i.engineCode===void 0?{}:{engineCode:i.engineCode}})}:{}}),this.stopped()||this.cb.onRecoveredInstance())));}}const ln=864e5,un="application/vnd.vibeoffice.recovery";class hn{offline(){this.offlineAt=Date.now();}online(){this.onlineAt=Date.now();}accept(e,t,i){const n=[],s=(a,l)=>{if(l===void 0)return;const c=Math.min(ln,Math.max(0,e-l));n.push(`${a}${c}`);};s("r",i==null?void 0:i.receivedAt),s("q",i==null?void 0:i.queuedAt),s("f",this.offlineAt),s("n",this.onlineAt),i&&(i.firstConfigStartedAt??(i.firstConfigStartedAt=e));const o=(i==null?void 0:i.firstConfigStartedAt)??t;if(o!==e&&s("b",o),n.length!==0)return n.push("s0"),`application/json, ${un};v=${n.join(".")};q=0`}}const fn=3e5,pn=30,vn={monotonicNow:()=>performance.now(),wallNow:()=>Date.now()};class mn{constructor(e=vn){this.clock=e,this.active=false,this.startMono=0,this.startWall=0,this.elapsed=0,this.usedAttempts=0;}get attempts(){return this.usedAttempts}start(){this.active||(this.startMono=this.clock.monotonicNow(),this.startWall=this.clock.wallNow(),this.elapsed=0,this.usedAttempts=0,this.active=true);}consume(){return this.remaining()===0||this.usedAttempts>=pn?false:(this.usedAttempts++,true)}remaining(){return this.active?(this.elapsed=Math.max(this.elapsed,this.clock.monotonicNow()-this.startMono,this.clock.wallNow()-this.startWall,0),Math.max(0,fn-this.elapsed)):0}stop(){this.active=false;}}function $t(r,e){var t;try{const i=new URL(r,(t=globalThis.location)==null?void 0:t.href);return !["http:","https:"].includes(i.protocol)||i.username||i.password||i.hash?null:(i.searchParams.set("vo_sess",e),i.href)}catch{return null}}function Jt(r){var e;try{(e=r==null?void 0:r.body)==null||e.cancel().catch(()=>{});}catch{}}function gn(r){var i,n,s;const e=r.status;if(r.type==="opaque"||r.type==="opaqueredirect"||e===0)return {kind:"temporary"};if(e===401||e===403)return {kind:"denied",httpStatus:e};if(e===429||e>=500&&e<=599){const o=(i=r.headers.get("Retry-After"))==null?void 0:i.trim(),a=o&&/^\d+$/.test(o)?Math.min(3e4,Number(o)*1e3):void 0;return {kind:"temporary",httpStatus:e,...a===void 0?{}:{retryAfterMs:a}}}const t=(s=(n=r.headers.get("Content-Type"))==null?void 0:n.split(";")[0])==null?void 0:s.trim().toLowerCase();return {kind:e===200&&t==="text/event-stream"?"authorized":"rejected",httpStatus:e}}function yn(r,e,t){var n;const i=$t(r,e);return i===null?Promise.resolve({kind:"rejected"}):(n=t.signal)!=null&&n.aborted||t.timeoutMs<=0?Promise.resolve({kind:"temporary"}):new Promise(s=>{var f;const o=new AbortController;let a,l=false;const c=p=>{var m;l||(l=true,clearTimeout(h),(m=t.signal)==null||m.removeEventListener("abort",u),o.abort(),Jt(a),s(p));},u=()=>c({kind:"temporary"}),h=setTimeout(u,t.timeoutMs);(f=t.signal)==null||f.addEventListener("abort",u,{once:true});try{fetch(i,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",headers:{Accept:"text/event-stream"},signal:o.signal}).then(p=>{if(a=p,l){Jt(p);return}c(gn(p));}).catch(()=>c({kind:"temporary"}));}catch{c({kind:"temporary"});}})}const wn="bc8fd3406ac82209f13b03f982aad0b9e8ebd7c929443136df8b48490220bef9",bn=256,gt=5,Yt=1e4,Qt=6e4,Rn=r=>new EventSource(r);class En{constructor(e,t,i,n=Rn,s={}){var o;this.voSess=t,this.cb=i,this.factory=n,this.context=s,this.budget=new mn,this.es=null,this.transportCleanup=null,this.probeController=null,this.watchdog=null,this.stableTimer=null,this.reconnectTimer=null,this.deadlineTimer=null,this.helloAt=null,this.started=false,this.suspended=false,this.episodeActive=false,this.generation=0,this.connectionVersion=0,this.failures=0,this.degradedEmitted=false,this.listening=false,this.episodePromise=null,this.finishEpisode=null,this.snapshot=Object.freeze({revision:0,status:"connecting",reason:null,attempts:0,remainingMs:0}),this.seenIds=new Set,this.seenQueue=[],this.retry=()=>this.snapshot.status==="closed"?Promise.resolve(this.result(this.cancelled?"cancelled":"closed")):this.snapshot.status==="connected"?Promise.resolve(this.result("connected")):this.episodePromise?this.episodePromise:(this.started?this.snapshot.status==="stopped"&&this.beginEpisode(true):this.start(),this.episodePromise??Promise.resolve(this.result(this.cancelled?"cancelled":"closed"))),this.onAbort=()=>this.close("cancelled"),this.onLifecycle=()=>{this.canContinue()&&this.confirmStable();},this.url=$t(e,t),(o=s.signal)==null||o.addEventListener("abort",this.onAbort,{once:true});}get state(){return this.snapshot}get closed(){return this.suspended||this.snapshot.status==="closed"}start(){var e;if((e=this.context.signal)!=null&&e.aborted){this.close("cancelled");return}this.snapshot.status==="closed"||this.snapshot.status==="stopped"||(this.suspended?this.resumeAfterFirstLoadInterrupt():this.started||(this.started=true,this.beginEpisode(false)));}close(e="session-closed"){var t;if(this.snapshot.status==="closed"){e==="destroyed"&&this.snapshot.reason!=="destroyed"&&this.publish("closed",e);return}this.generation++,this.suspended=false,this.clearResources(),this.episodeActive=false,this.budget.stop(),(t=this.context.signal)==null||t.removeEventListener("abort",this.onAbort),this.publish("closed",e,0,e==="session-closed"?"closed":"cancelled");}resumeAfterFirstLoadInterrupt(){!this.suspended||!this.canContinue()||(this.suspended=false,this.failures>=gt?this.checkAuthorization():this.connect());}get cancelled(){return this.snapshot.reason==="cancelled"||this.snapshot.reason==="destroyed"}resumeForReconciliation(){return this.retry()}beginEpisode(e,t=false){this.generation++,this.episodeActive=true,this.suspended=false,this.failures=0,this.degradedEmitted=false,this.budget.start(),this.episodeId=$e(16),this.episodePromise=new Promise(i=>{this.finishEpisode=i;}),this.attachLifecycle(),this.scheduleDeadline(),this.publish(e?"checking":t?"retrying":"connecting",null),this.canContinue()&&(t?this.failed("transport-failure"):e?this.checkAuthorization():this.connect());}canContinue(){var e;return this.snapshot.status==="closed"||this.snapshot.status==="stopped"?false:(e=this.context.signal)!=null&&e.aborted?(this.close("cancelled"),false):this.episodeActive&&this.budget.remaining()===0?(this.stop("budget-exhausted"),false):true}scheduleDeadline(){if(!this.episodeActive)return;const e=this.generation,t=this.budget.remaining();if(t===0){this.canContinue();return}this.deadlineTimer=setTimeout(()=>{e!==this.generation||!this.episodeActive||(this.deadlineTimer=null,this.canContinue()&&this.scheduleDeadline());},Math.ceil(t));}consume(){return this.canContinue()?this.budget.consume()?true:(this.stop(this.budget.remaining()===0?"budget-exhausted":"attempts-exhausted"),false):false}attemptUrl(e){const t=new URL(e),i=[["vo_sse_build",wn],["vo_sse_episode",this.episodeId],["vo_sse_attempt",String(this.budget.attempts)]];for(const[n,s]of i)s===void 0?t.searchParams.delete(n):t.searchParams.set(n,s);return t.href}connect(){if(this.suspended||!this.canContinue())return;if(this.url===null){this.stop("endpoint-rejected");return}if(!this.consume())return;const e=++this.connectionVersion;if(this.publish("connecting",null),!this.canContinue()||e!==this.connectionVersion)return;let t;try{t=this.factory(this.attemptUrl(this.url));}catch{e===this.connectionVersion&&this.canContinue()&&this.failed("transport-failure");return}if(!this.canContinue()||e!==this.connectionVersion){t.close();return}this.es=t;const i=()=>e===this.connectionVersion&&this.es===t&&!this.suspended&&this.canContinue(),c=[["open",()=>{i()&&this.confirmStable();}],["hello",u=>{if(!i())return;const h=this.parse(u);if(h===void 0)return;const f=this.validHello(h);f&&t.readyState===1&&this.helloAt===null&&(this.helloAt=performance.now(),this.watchdog!==null&&clearTimeout(this.watchdog),this.watchdog=null,this.stableTimer=setTimeout(()=>{this.stableTimer=null,i()&&this.confirmStable();},Qt));const p=this.context.docId===void 0&&this.context.sessionId===void 0;(f||p)&&this.rememberEvent(u)&&this.invoke(()=>this.cb.onHello(h));}],["session-refresh",u=>{if(!i())return;const h=this.parse(u);h===void 0||!this.rememberEvent(u)||this.invoke(()=>this.cb.onSessionRefresh(h,u.lastEventId??""));}],["session-closed",u=>{var m,w,g,y,T;if(!i())return;const h=this.parse(u);if(typeof h!="object"||h===null)return;const f=h;if(((w=(m=this.context).acceptSessionClosed)==null?void 0:w.call(m,f))===false||!this.rememberEvent(u))return;this.invalidateTransport(),(f.reason==="saved"||f.reason==="closed")&&(((y=(g=this.context).canRecoverSessionClosed)==null?void 0:y.call(g))??true)?(this.episodeActive||this.beginSuspendedEpisode(),this.suspended=true,this.publish("retrying","first-load-recovery")):this.close(),!this.cancelled&&!((T=this.context.signal)!=null&&T.aborted)&&this.invoke(()=>this.cb.onSessionClosed(f));}],["error",()=>{i()&&(this.invalidateTransport(),this.episodeActive?this.failed("transport-failure"):this.beginEpisode(false,true));}]];for(const[u,h]of c)t.addEventListener(u,h);this.transportCleanup=()=>{for(const[u,h]of c)t.removeEventListener(u,h);},this.watchdog=setTimeout(()=>{this.watchdog=null,i()&&(this.invalidateTransport(),this.failed("connect-timeout"));},Math.min(Yt,this.budget.remaining()));}beginSuspendedEpisode(){this.generation++,this.episodeActive=true,this.failures=0,this.degradedEmitted=false,this.budget.start(),this.episodeId=$e(16),this.episodePromise=new Promise(e=>{this.finishEpisode=e;}),this.attachLifecycle(),this.scheduleDeadline();}async checkAuthorization(){var n,s,o;if(this.url===null){this.stop("endpoint-rejected");return}if(this.suspended||!this.consume())return;const e=this.generation,t=new AbortController;if(this.probeController=t,this.publish("checking",null),!this.canContinue()||e!==this.generation||t.signal.aborted)return;const i=await yn(this.attemptUrl(this.url),this.voSess,{signal:t.signal,timeoutMs:Math.min(Yt,this.budget.remaining())});e!==this.generation||t.signal.aborted||!this.canContinue()||(this.probeController=null,i.kind==="denied"?((s=(n=this.context).deferDenied)!=null&&s.call(n)?this.stop("authorization-denied"):this.close(),!this.cancelled&&!((o=this.context.signal)!=null&&o.aborted)&&this.invoke(()=>{var a,l;return (l=(a=this.context).onDenied)==null?void 0:l.call(a,i.httpStatus)})):i.kind==="rejected"?this.stop("endpoint-rejected"):i.kind==="temporary"?this.failed("probe-unconfirmed",i.retryAfterMs):this.connect());}failed(e,t=0){if(!this.canContinue())return;if(this.failures++,this.budget.attempts>=30){this.stop("attempts-exhausted");return}if(this.publish("retrying",e),!this.canContinue()||(this.failures>=gt&&this.emitDegraded(),!this.canContinue()))return;const i=Math.min(3e4,Math.max(t,1e3*2**Math.min(this.failures-1,5)+Math.floor(Math.random()*500))),n=this.generation;this.reconnectTimer=setTimeout(()=>{this.reconnectTimer=null,!(n!==this.generation||!this.canContinue()||this.suspended)&&(this.failures>=gt?this.checkAuthorization():this.connect());},Math.min(i,this.budget.remaining()));}confirmStable(){var e;!this.episodeActive||!this.canContinue()||this.suspended||((e=this.es)==null?void 0:e.readyState)!==1||this.helloAt===null||performance.now()-this.helloAt<Qt||(this.deadlineTimer!==null&&clearTimeout(this.deadlineTimer),this.stableTimer!==null&&clearTimeout(this.stableTimer),this.deadlineTimer=null,this.stableTimer=null,this.episodeActive=false,this.budget.stop(),this.publish("connected",null,0,"connected"));}validHello(e){if(typeof e!="object"||e===null)return  false;const t=e;return typeof t.doc_id=="string"&&typeof t.session_id=="string"&&typeof t.editor_key=="string"&&(this.context.docId===void 0||t.doc_id===this.context.docId)&&(this.context.sessionId===void 0||t.session_id===this.context.sessionId)}parse(e){try{return JSON.parse(e.data)}catch{return}}rememberEvent(e){const t=e.lastEventId;if(!t)return  true;if(this.seenIds.has(t))return  false;if(this.seenIds.add(t),this.seenQueue.push(t),this.seenQueue.length>bn){const i=this.seenQueue.shift();i!==void 0&&this.seenIds.delete(i);}return  true}stop(e){if(this.snapshot.status==="closed"||this.snapshot.status==="stopped")return;this.generation++,this.suspended=false,this.clearResources();const t=this.budget.remaining();this.episodeActive=false,this.budget.stop(),this.publish("stopped",e,t,"stopped"),this.state.status==="stopped"&&this.emitDegraded();}invalidateTransport(){var e,t;this.connectionVersion++,(e=this.transportCleanup)==null||e.call(this),this.transportCleanup=null,(t=this.es)==null||t.close(),this.es=null,this.watchdog!==null&&clearTimeout(this.watchdog),this.stableTimer!==null&&clearTimeout(this.stableTimer),this.watchdog=null,this.stableTimer=null,this.helloAt=null;}clearResources(){var e;this.invalidateTransport(),(e=this.probeController)==null||e.abort(),this.probeController=null,this.reconnectTimer!==null&&clearTimeout(this.reconnectTimer),this.deadlineTimer!==null&&clearTimeout(this.deadlineTimer),this.reconnectTimer=null,this.deadlineTimer=null,this.listening&&(window.removeEventListener("online",this.onLifecycle),window.removeEventListener("pageshow",this.onLifecycle),document.removeEventListener("visibilitychange",this.onLifecycle),this.listening=false);}attachLifecycle(){this.listening||(window.addEventListener("online",this.onLifecycle),window.addEventListener("pageshow",this.onLifecycle),document.addEventListener("visibilitychange",this.onLifecycle),this.listening=true);}publish(e,t,i,n){this.snapshot=Object.freeze({revision:this.snapshot.revision+1,status:e,reason:t,attempts:this.budget.attempts,remainingMs:i??(this.episodeActive?this.budget.remaining():0)}),n!==void 0&&this.settle(n),this.invoke(()=>{var s,o;return (o=(s=this.context).onState)==null?void 0:o.call(s,this.snapshot)});}emitDegraded(){this.degradedEmitted||this.snapshot.status==="closed"||(this.degradedEmitted=true,this.invoke(this.cb.onDegraded));}result(e){return Object.freeze({outcome:e,state:this.snapshot})}settle(e){const t=this.finishEpisode;this.finishEpisode=null,this.episodePromise=null,t==null||t(this.result(e));}invoke(e){try{e();}catch{}}}function yt(r,e){return r.aborted||!e()}function Sn(r,e){return e.docId!==r.docId||e.sessionId!==r.sessionId||!Number.isSafeInteger(e.rev)||e.rev<r.rev?true:e.editorKey!==r.editorKey&&e.rev<=r.rev}function Cn(r,e){return typeof r.loadAttemptId=="string"&&r.loadAttemptId!==""&&r.loadAttemptId!==e}async function An(r){const{current:e,rejectedAttemptId:t,signal:i,readConfig:n,confirm:s,reopen:o,isCurrent:a}=r;if(yt(i,a))return "cancelled";let l;try{l=await n();}catch{return yt(i,a)?"cancelled":"stopped"}if(yt(i,a))return "cancelled";if(l===null||Sn(e,l))return "stopped";if(l.editorKey!==e.editorKey)try{return await o(l)}catch{return "reopen-failed"}if(!Cn(l,t))return "stopped";try{const c=await s(l);if(c==="confirmed"||c==="cancelled")return c}catch{return "stopped"}return "stopped"}function Tn(r){return r.used?false:(r.used=true,true)}const Xt=Symbol("vibeoffice.eventSourceFactory");function Mn(r){return r[Xt]}function kn(r){return r==="closed"?"expired":r}function Ln(r){if(r===void 0)return zi;if(!r||r.version!==1||!Number.isSafeInteger(r.remainingMs)||!Number.isSafeInteger(r.helperRemainingMs)||r.remainingMs<=0||r.helperRemainingMs<=0||r.helperRemainingMs>Math.min(15e4,r.remainingMs))throw new R("invalid-open-config","invalid firstLoadContext");return Math.min(r.remainingMs,r.helperRemainingMs)}async function In(r){var si,oi,ai,di,ci,li,ui,hi;if((si=r.signal)!=null&&si.aborted)throw new R("editor-create-failed","first load cancelled");const e=new $i(Ln(r.firstLoadContext)),t=new AbortController,i=Ct(r.openConfig),n={...je,...r.timeouts??{}},s=new hn;let o=i,a,l,c,u=false,h=false,f="loading",p=false,m=true,w=false,g=false,y=null,T=false,k,b=false,S=false,O=0,v;const M=new Set,D=((oi=i.rawCookieTouch)==null?void 0:oi.present)===true;let _;const j=new yi({requireVerification:D,originalExpiresAt:r.openConfig.session_expires_at,onTightened:()=>{w&&(v==null||v.refreshExpiry(),a==null||a.refreshExpiry(),Le());}}),N=d=>(d.cookieTouchUrl=gi(_,i.refreshUrl,i.sessionId,d.rawCookieTouch??{present:false}),d),Y=d=>{if(!(p||u||g)){if(!w){M.add(d);return}v==null||v.request(d);}},ae=()=>{v==null||v.wake();},ie=()=>{s.offline(),w&&Y("offline");},G=()=>{s.online(),ae();},ue=()=>{document.visibilityState==="visible"&&ae();},ne=()=>{window.removeEventListener("offline",ie),window.removeEventListener("online",G),window.removeEventListener("pageshow",ae),document.removeEventListener("visibilitychange",ue);};let ve=null,Ae=null;const F=[];let P=null,Q=0,me=0;const z=d=>{var E;try{(E=r.onDiagnosticSummary)==null||E.call(r,Object.freeze({...d,cycleId:String(++me),helperVersion:bi,docId:o.docId,sessionId:o.sessionId}));}catch{}},X=d=>{ut(F,d);},he=new Ui,A=new Ri;let U=null,V=null,K=false,L=null,I=null,x=0;const re=d=>{K=true,x+=1,L=d,I=null,V=null;},ce=()=>{if(!K)return;const d=ee.getEditingProof();!d||!d.ready||!d.available||d.denied||d.lifetimeId===L||d.lifetimeId!==I||(K=false,U=null,V=Object.freeze({reason:"no_capacity",source:"engine"}),A.emit("editingRestored",V));},Ee=()=>{var d;I=((d=ee.getEditingProof())==null?void 0:d.lifetimeId)??null,ce();},ge=()=>f,se=d=>{if(d===f)return;const E=f;f=d,A.emit("stateChange",d,E);};let ye=false;const Te={pending:null},xe={used:false};let W,ke=()=>{},Ke=null;const tt=(d,E)=>{(!ye||d==="ended"||E!=null&&E.reopenLoopStopped)&&(Ke={reason:d,details:E}),E===void 0?A.emit("sessionClosed",d):A.emit("sessionClosed",d,E);},Se={onEditingAvailable:()=>ce(),onEditingUnavailable:(d,E)=>{re(E),U===null&&(U=Object.freeze(d),A.emit("editingUnavailable",U));},onRequestRefreshFile:d=>{if(!(g||p||u)){if(!w){if(ve===d)return;ve=d,he.signal("ds-request","onRequestRefreshFile",o.editorKey,()=>{var E;d===((E=ee.getEditingProof())==null?void 0:E.lifetimeId)&&B.recover({trigger:"ds-request"});});return}B.recover({trigger:"ds-request"});}},onIdleError:d=>{if(p||u)return;const E=d instanceof fe?d.engineCode:ft(d);if(E===Ze){if(g)return;B.recover({trigger:"engine-disconnect",engineCode:E,editorTransport:v==null?void 0:v.hasEditorTransport()});return}g=true,Ve(),a==null||a.stop(),(f==="refreshing"||f==="recreating")&&se("error"),A.emit("error",new R("ds-error","api.js onError",d));},onTransportState:r.earlyTransportReconciliation===true?d=>{d==="reconnecting"?(B.joinEditorTransportRecovery(),Y("editor-transport")):v==null||v.endEditorTransport();}:void 0,onIdleDocumentReady:()=>{A.emit("documentReady");},onStaleReady:(d,E)=>{if(!ye){Te.pending={lifetimeId:d,signal:E};return}ke(d,E);}},ee=new Fi(r.element,r.documentServerEvents??{},Se),B=new cn(ee,{getModel:()=>o,setModel:d=>{o=d;},setState:d=>se(d),getState:ge,emitFailover:d=>A.emit("failover",d),emitDocumentReady:()=>A.emit("documentReady"),emitError:d=>{var E;d instanceof be&&re(((E=ee.getEditingProof())==null?void 0:E.lifetimeId)??null),A.emit("error",d);},stopReopenLoop:d=>Pn(d),isCapacityRestorePending:()=>K,capacityDowngradeSeq:()=>x,onRecoveredInstance:()=>Ee(),emitSessionClosed:(d,E)=>Ce(d,E),hasCompletedFirstLoad:()=>w,hasEditorTransport:()=>(v==null?void 0:v.hasEditorTransport())??false,onRecoveryStarted:d=>{d!=="ready-follow-up"&&(W==null||W.abort()),O++,S=false;const E=d==="ready-follow-up"?v==null?void 0:v.suspendForRecovery({activate:false}):v==null?void 0:v.suspendForRecovery();return w&&E===true},onRecoveryQueued:()=>{W==null||W.abort();},validateRefreshedModel:N,onDocumentWait:d=>v==null?void 0:v.waitForDocument(d),onDocumentReady:d=>v==null?void 0:v.documentReady(d),onDocumentWaitCancelled:d=>v==null?void 0:v.cancelDocumentCheck(d),expireRecoveryIfDue:()=>j.isExpired()?(Ce("expired"),true):false,onRecoverySettled:d=>{v==null||v.recoverySettled(d),d==="terminal"&&y===null&&Ve();},emitWaiting:d=>A.emit("waiting",d),emitDiagnosticSummary:d=>{p||z({...d,source:"recovery"});},beforeResources:d=>{l=d;const E=O;if(b)return a.resumeOnce().then(C=>{if(!(E!==O||p||u||g)){if(C!=="fresh")throw new oe;b=false,S=true,v==null||v.transportSettled({cookieFresh:true});}});!h&&!S&&a.ensureFresh().catch(()=>{});}},n,i,{unsavedChangesSignal:r.unsavedChangesSignal??"conservative",timeline:s});ke=(d,E)=>{if(E.aborted||t.signal.aborted||p||u||g)return;const C=ee.getEditingProof();if((C==null?void 0:C.ready)!==true||C.lifetimeId!==d||f!=="ready"||B.isRunning)return;const H=B.documentCheckPending(d);if(H!==void 0){H.then(()=>ke(d,E));return}if(!Tn(xe))return;const de={...o},Pe=O,te=new AbortController;W=te;const q=()=>{te.abort();};E.addEventListener("abort",q),t.signal.addEventListener("abort",q),(E.aborted||t.signal.aborted)&&q();const Et=()=>{const le=ee.getEditingProof();return !te.signal.aborted&&!t.signal.aborted&&f==="ready"&&!p&&!u&&!g&&Pe===O&&(le==null?void 0:le.ready)===true&&le.lifetimeId===d&&!B.isRunning};An({current:de,rejectedAttemptId:de.loadAttemptId??"",signal:te.signal,readConfig:()=>B.readReadyConfig(de,te.signal),confirm:le=>Kt(le,te.signal),reopen:le=>B.applyReadyConfig(le,{lifetimeId:d,signal:te.signal}),isCurrent:Et}).then(le=>{var fi;((fi=ee.getEditingProof())==null?void 0:fi.lifetimeId)===d&&(le==="confirmed"?ee.readyAcknowledgement="confirmed":le==="stopped"&&ee.readyAcknowledgement!=="confirmed"&&(ee.readyAcknowledgement="rejected"));}).finally(()=>{E.removeEventListener("abort",q),t.signal.removeEventListener("abort",q),W===te&&(W=void 0);});};const Ve=()=>{g=true,W==null||W.abort(),O++,a==null||a.stop(),v==null||v.stop(),ne(),B.destroy();},Le=()=>{clearTimeout(k);const d=j.getExpiresAt();if(p||u||y===null||!Number.isFinite(d))return;const E=d-performance.now();E<=0?Ce("expired"):k=setTimeout(Le,Math.min(Math.ceil(E),2147483647));},Zt=()=>{clearTimeout(k),window.removeEventListener("pageshow",Le),window.removeEventListener("online",Le),document.removeEventListener("visibilitychange",Le);},Pn=d=>{if(!(p||u||y!==null)){if(j.isExpired()){Ce("expired");return}y=d,U=null,V=null,ee.suspendEvents(),Ve(),window.addEventListener("pageshow",Le),window.addEventListener("online",Le),document.addEventListener("visibilitychange",Le),Le(),!(p||u)&&(se("error"),!(p||u)&&(T=true,A.emit("error",d)));}},Ce=(d,E)=>{u||(u=true,W==null||W.abort(),Te.pending=null,Zt(),y!==null&&(E=Object.freeze({reopenLoopStopped:true,unsavedChanges:y.mayHaveUnsavedChanges}),y=null),v==null||v.stop(),ne(),a==null||a.stop(),Ie.close(),w||(h=true,c??(c=new Z("document session closed")),e.stop(),t.abort()),ee.closeSession(d==="ended"&&(E==null?void 0:E.recoverySource)==="editor-transport"),B.destroy(),se("closed"),tt(d,E));},ei=d=>{g||p||u||B.recover({trigger:"hello-mismatch",expectedEditorKey:d.editor_key,expectedRev:d.rev,placementGone:!d.editor_key});},ti=(d,E)=>{g||p||u||(d.reason==="reopen"&&d.doc_id===o.docId&&B.observePlacementRemoval(d.editor_key,d.rev),B.recover({trigger:"session-refresh",sseTiming:E,reason:d.reason,refreshUrlOverride:d.refresh_url,expectedEditorKey:d.reason==="reopen"?void 0:d.editor_key,expectedRev:d.rev,...d.reason==="reopen"&&d.editor_key?{removedEditorKey:d.editor_key}:{}}));},wt=d=>{if(y===null){Ce(kn(d.reason));return}j.isExpired()?Ce("expired"):Ce(d.reason==="closed"?"ended":d.reason);},Ie=new En(i.eventsUrl,i.voSess,{onHello:d=>{if(f!=="closed"&&!(d.editor_key===o.editorKey&&d.rev===o.rev)){if(!w){const E={trigger:"hello-mismatch",expectedEditorKey:d.editor_key,expectedRev:d.rev},C=he.isArmed(),H=!C||d.rev!==void 0&&o.rev>=d.rev,de=B.positiveSignals.admit(E,H),Pe=!de&&!C&&B.positiveSignals.canConfirm(E);if(!de&&!Pe)return;he.signal("hello-mismatch",`hello editor_key="${d.editor_key}"`,o.editorKey,()=>ei(d),B.positiveSignals.isPositive(E)?d.rev:void 0,Pe?()=>B.positiveSignals.admit(E,false):void 0);return}ei(d);}},onSessionRefresh:d=>{if(f==="closed")return;const E={receivedAt:Date.now()};if(!w){if((d.reason==="failover"||d.reason==="rebalance")&&d.editor_key===o.editorKey&&d.rev===o.rev)return;const C={trigger:"session-refresh",reason:d.reason,expectedEditorKey:d.editor_key,expectedRev:d.rev};if(!B.positiveSignals.admit(C,true))return;he.signal("session-refresh",`session-refresh reason=${d.reason}`,o.editorKey,()=>ti(d,E),B.positiveSignals.isPositive(C)?d.rev:void 0,void 0,E);return}ti(d,E);},onSessionClosed:d=>{if(f!=="closed"){if(!w&&(d.reason==="revoked"||d.reason==="expired")){wt(d);return}if(!w){he.signal("session-closed",`session-closed reason=${d.reason}`,o.editorKey,()=>wt(d));return}wt(d);}},onDegraded:()=>{f==="closed"||y!==null||(Y("sse-degraded"),A.emit("error",new R("sse-degraded","SSE channel degraded")));}},Mn(r),{docId:i.docId,sessionId:i.sessionId,signal:t.signal,canRecoverSessionClosed:()=>!w,acceptSessionClosed:d=>y===null||d.doc_id===o.docId&&(d.reason==="saved"||d.reason==="closed"||d.reason==="expired"||d.reason==="revoked"),deferDenied:()=>w,onDenied:d=>{w?Y("sse-denied"):(c??(c=new Z("document session denied",void 0,d)),Ce("expired"));},onState:d=>{var E;if(!p){d.status==="connected"&&(v==null||v.transportSettled({sseConnected:true})),d.status==="stopped"&&Y("sse-degraded");try{(E=r.onSessionEventsState)==null||E.call(r,d,Dn);}catch{}p||A.emit("sessionEventsState",d);}}});v=new Ji({expiresAt:j.getExpiresAt(),getExpiresAt:()=>j.getExpiresAt(),now:()=>performance.now(),random:()=>Math.random(),onExpired:()=>Ce("expired"),onDocumentTerminal:Ve,online:()=>navigator.onLine,step:async d=>{const E=O,C=await B.reconcile({trigger:"network-restored",editorTransport:v==null?void 0:v.hasEditorTransport()},d);if(d.signal.aborted||E!==O)return {kind:"recovering"};if(C.kind==="terminal"&&Ve(),d.signal.aborted||p||u||g||C.kind!=="same-key")return C;const H=b?await a.resumeOnce():"fresh";if(d.signal.aborted||E!==O)return {kind:"recovering"};if(p||u||g)return {kind:"terminal"};if(H==="fresh")b=false,v.transportSettled({generation:d.generation,cookieFresh:true});else return {kind:"temporary"};return Ie.resumeForReconciliation().then(de=>{d.signal.aborted||E!==O||p||u||g||de.outcome==="connected"&&v.transportSettled({generation:d.generation,sseConnected:true});}),C}}),window.addEventListener("offline",ie),window.addEventListener("online",G),window.addEventListener("pageshow",ae),document.addEventListener("visibilitychange",ue);const Dn=Object.freeze({retry:Ie.retry}),ii=()=>{var d;return (d=r.signal)==null?void 0:d.removeEventListener("abort",ni)},bt=d=>{if(p)return m;p=true,W==null||W.abort(),Te.pending=null,ii();for(const E of [()=>v==null?void 0:v.stop(),ne,Zt,()=>a==null?void 0:a.stop(),()=>ee.destroy(),()=>Ie.close(d),()=>t.abort(),()=>B.destroy()])try{E();}catch{m=false;}return m=m&&ee.cleanupComplete,m},ni=()=>{w||e.stop(),bt("cancelled"),se("closed");},Rt=()=>{var d;if((d=r.signal)!=null&&d.aborted||p)throw new R("editor-create-failed","first load cancelled")},ri=()=>{if(Rt(),e.expired())throw new R("recovery-failed","first load budget exhausted")};(ai=r.signal)==null||ai.addEventListener("abort",ni,{once:true});try{ri(),(di=i.rawCookieTouch)!=null&&di.present?(_=Pt(i.refreshUrl,i.sessionId,i.rawCookieTouch.value),i.cookieTouchUrl=_):j.fallbackToLegacyCalendar(),a=wi({getModel:()=>l??o,originalExpiresAt:r.openConfig.session_expires_at,sessionExpiry:j,pinnedCookieTouchUrl:_,deferBackground:D,onDenied:()=>w?(b=!0,Y("cookie-denied"),!0):!1,onSessionClosed:Ce,signal:t.signal}),Ie.start(),ri(),o=await Hi(ee,o,n,{setState:se,setModel:C=>{o=C,B.positiveSignals.observeConfig(C);},interrupt:he,timeline:s,beforeResources:(C,H)=>{if(l=C,D)return a.verifyBeforeResources(H,e);if(j.isExpired())throw new Z("document session expired")},canStartResources:D?()=>a.canStartResources():void 0,validateRefreshedModel:N,publishProgress:C=>{var H;Ae=C;try{(H=r.onFirstLoadProgress)==null||H.call(r,C);}catch{}if(C.waitCode!==void 0){const de={code:C.waitCode,stage:C.stage??"document-ready",attempt:C.attempt,...C.waitCode==="saving"?{unsavedChanges:!1}:{}};A.emit("waiting",de);}},onCreateOperation:()=>{Q++;},onFailure:X,onComplete:C=>{P=C;},onReadyAccepted:()=>{w=!0,a==null||a.startBackground(),B.positiveSignals.succeed(o);for(const C of M)v==null||v.request(C);M.clear();},signal:t.signal,deadline:e}),Rt(),F.length>0&&z({source:"create",outcome:"recovered",reasons:Object.freeze(F.map(C=>Object.freeze({...C,refreshOutcome:(P==null?void 0:P.refreshOutcome)??"not-attempted",attempt:P==null?void 0:P.attempt,elapsedMs:P==null?void 0:P.elapsedMs}))),retry_count:Q>0?Q-1:null,unsavedChangesLost:!1}),!u&&ge()!=="refreshing"&&ge()!=="recreating"&&se("ready"),Ee(),he.replayPending(),ge()!=="closed"&&Ie.resumeAfterFirstLoadInterrupt();const d={get state(){return f},get sessionEvents(){return Ie.state},retrySessionEvents:Ie.retry,get editorKey(){return o.editorKey},get instance(){return ee.instance},get firstLoad(){return Ae},on(C,H){if(p)return ()=>{};const de=C==="sessionEventsState"?te=>{p||H(te);}:H,Pe=A.on(C,de);if(C==="sessionEventsState")try{de(Ie.state);}catch{}if(C==="sessionClosed"&&Ke!==null)try{const{reason:te,details:q}=Ke;q===void 0?H(te):H(te,q);}catch{}try{C==="error"&&T&&y!==null&&H(y),C==="editingUnavailable"&&U!==null&&H(U),C==="editingRestored"&&V!==null&&H(V);}catch{}return Pe},destroy(){bt("destroyed"),se("closed"),A.clear(),Ke=null,y=null,U=null,V=null,K=!1,L=null,I=null;}};Rt(),ye=!0,ii();const E=Te.pending;return Te.pending=null,E!==null&&ke(E.lifetimeId,E.signal),d}catch(d){d instanceof Z&&!u&&(c=d,Ce("expired"));const E=bt("cancelled");se((ci=r.signal)!=null&&ci.aborted||u?"closed":"error");const C=c??(d instanceof R?d:new R("editor-create-failed","failed to create editor")),H=ee.readyReached,de=H?"ready":"create",Pe=(li=r.signal)!=null&&li.aborted?"cancelled":e.state==="expired"?"timeout":Ne(C);if(C.diagnostic=Object.freeze({...C.diagnostic??{initialFailure:Pe,refreshOutcome:"not-attempted",finalReason:Pe,stage:H?"ready":"api-create",attempt:1,elapsedMs:e.elapsedMs(),remainingMs:Number.isFinite(e.remainingMs())?e.remainingMs():0},ready:H}),C.diagnostics=Object.freeze({...C.diagnostics??{initialFailure:Oe(C,de),stage:de,attempt:C.diagnostic.attempt,terminal:true},...E?{}:{stage:"cleanup"},readyReached:H}),!((ui=r.signal)!=null&&ui.aborted)){const te=C.diagnostic.finalReason,q=[C.diagnostics.recoveryFailure,C.diagnostics.initialFailure].find(le=>(le==null?void 0:le.code)===te),Et={...Oe(C,de),code:te==="app-ready-missing"||te==="timeout"||te==="cancelled"||te==="unknown-error"?C.code:te,...(q==null?void 0:q.httpStatus)===void 0?{}:{httpStatus:q.httpStatus},...(q==null?void 0:q.lastHttpStatus)===void 0?{}:{lastHttpStatus:q.lastHttpStatus},...(q==null?void 0:q.responseCode)===void 0?{}:{responseCode:q.responseCode},...(q==null?void 0:q.retryAfterPresent)===void 0?{}:{retryAfterPresent:q.retryAfterPresent},...(q==null?void 0:q.requestTraceId)===void 0?{}:{requestTraceId:q.requestTraceId},...(q==null?void 0:q.requestSpanId)===void 0?{}:{requestSpanId:q.requestSpanId},...te==="ds-error"&&C.diagnostic.engineCode!==void 0?{engineCode:C.diagnostic.engineCode}:(q==null?void 0:q.engineCode)===void 0?{}:{engineCode:q.engineCode}};z({source:"create",outcome:"failed",reasons:Object.freeze([Object.freeze({...Et,stage:C.diagnostic.stage,finalReason:C.diagnostic.finalReason,refreshOutcome:C.diagnostic.refreshOutcome,attempt:C.diagnostic.attempt,elapsedMs:C.diagnostic.elapsedMs})]),retry_count:Q>0?Q-1:null,unsavedChangesLost:false});}throw E&&!((hi=r.signal)!=null&&hi.aborted)&&!H&&(C.handoff=Object.freeze({version:1,action:"manual",automaticOpenAllowed:false,readyReached:false,terminal:true,cleanupComplete:true})),C}}Me.DEFAULT_TIMEOUTS=je,Me.EVENT_SOURCE_FACTORY=Xt,Me.VibeOfficeError=R,Me.createEditor=In,Object.defineProperty(Me,Symbol.toStringTag,{value:"Module"});});
			
		} (helper_umd$1, helper_umd$1.exports));
		return helper_umd$1.exports;
	}

	var helper_umdExports = requireHelper_umd();

	// The legacy helper owns its existing UI. Optional metadata and extension loading are
	// detached from editor creation; the caller supplies the current session/lifecycle guard.
	async function initializeHelpdesk(documentSession, isCurrent) {
		const response = await main_core.ajax.runComponentAction('bitrix:disk.file.editor-vibeoffice', 'getHelpdeskConfig', {
			mode: 'ajax',
			json: {
				documentSessionId: documentSession.id,
				documentSessionHash: documentSession.hash
			}
		});
		if (!isCurrent()) {
			return false;
		}
		const data = response?.data;
		if (response?.status !== 'success' || !main_core.Type.isStringFilled(data?.frameOpenUrl) || !main_core.Type.isStringFilled(data?.langId) || !['Y', 'N'].includes(data?.isNewHelpdesk) || !['https:', 'http:'].includes(new URL(data.frameOpenUrl).protocol)) {
			throw new TypeError('Invalid helpdesk configuration');
		}
		await main_core.Runtime.loadExtension('ui.info-helper');
		if (!isCurrent()) {
			return false;
		}
		if (!main_core.Type.isFunction(window.BX?.Helper?.init)) {
			if (!main_core.Type.isFunction(window.BX?.loadExt)) {
				throw new TypeError('Legacy helpdesk loader is unavailable');
			}
			await window.BX.loadExt('helper');
		}
		if (!isCurrent()) {
			return false;
		}
		if (!main_core.Type.isFunction(window.BX?.Helper?.init)) {
			throw new TypeError('Legacy helpdesk is unavailable');
		}
		window.BX.Helper.init({
			frameOpenUrl: data.frameOpenUrl,
			langId: data.langId,
			isNewHelpdesk: data.isNewHelpdesk
		});
		return true;
	}

	async function readViewContentVersion(documentSession) {
		const response = await main_core.ajax.runComponentAction('bitrix:disk.file.editor-vibeoffice', 'getViewContentVersion', {
			mode: 'ajax',
			json: {
				documentSessionId: documentSession.id,
				documentSessionHash: documentSession.hash
			}
		});
		const data = response?.data;
		if (response?.status !== 'success' || !Number.isSafeInteger(data?.globalContentVersion) || data.globalContentVersion < 0 || !main_core.Type.isBoolean(data.isNewerThanSnapshot)) {
			throw new TypeError('Invalid VIEW content version response');
		}
		return {
			globalContentVersion: data.globalContentVersion,
			isNewerThanSnapshot: data.isNewerThanSnapshot
		};
	}

	const MAX_MS = 2_147_483_647;
	const CODES$1 = new Set([
		'api-js-load-failed', 'editor-create-failed', 'invalid-open-config', 'refresh-fetch-failed',
		'session-dead', 'recovery-failed', 'ds-error', 'save-refused', 'no-capacity',
		'reopened-unsaved-lost', 'reopened-unsaved-risk', 'app-ready-missing', 'timeout', 'unknown-error',
	]);
	const STAGES = new Set(['api-create', 'ready', 'document-ready', 'refresh', 'validate-config', 'apply-config']);

	/** @param {unknown} value */
	function record(value)
	{
		return main_core.Type.isObjectLike(value) && !Array.isArray(value);
	}

	/** @param {unknown} value
	 * @param {number} min
	 * @param {number} max
	 * @returns {number | null}
	 */
	function integer(value, min, max)
	{
		return main_core.Type.isNumber(value) && Number.isInteger(value) && value >= min && value <= max ? value : null;
	}

	/** @param {unknown} value
	 * @param {string[]} allowed
	 * @param {string | null} fallback
	 * @returns {string | null}
	 */
	function enumeration(value, allowed, fallback = null)
	{
		return main_core.Type.isString(value) && allowed.includes(value) ? value : fallback;
	}

	/** @param {unknown} value */
	function failure(value)
	{
		if (!record(value))
		{
			return null;
		}

		return {
			code: main_core.Type.isString(value.code) && CODES$1.has(value.code) ? value.code : 'unknown-error',
			stage: value.stage === 'create' ? 'api-create'
				: (main_core.Type.isString(value.stage) && STAGES.has(value.stage) ? value.stage : 'unknown'),
			engineCode: integer(value.engineCode, -2147483648, MAX_MS),
			httpStatus: integer(value.httpStatus, 100, 599),
		};
	}

	/** @param {unknown} value */
	function normalizeFirstLoadDiagnostic(value)
	{
		if (!record(value) || value.version !== 1
			|| !main_core.Type.isBoolean(value.appReadyReached) || !main_core.Type.isBoolean(value.documentReadyReached)
			|| !main_core.Type.isString(value.trigger)
			|| !['first_failure', 'no_signal', 'terminal', 'recovered'].includes(value.trigger))
		{
			return null;
		}

		return {
			version: 1,
			trigger: value.trigger,
			initialFailure: failure(value.initialFailure),
			lastFailure: failure(value.lastFailure),
			appReadyReached: value.appReadyReached,
			documentReadyReached: value.documentReadyReached,
			apiJsFailure: enumeration(value.apiJsFailure, [
				'load_error', 'timeout', 'api_missing', 'append_failed', 'canceled', 'unknown',
			]),
			apiJsDurationMs: main_core.Type.isNumber(value.apiJsDurationMs)
				&& Number.isFinite(value.apiJsDurationMs) && value.apiJsDurationMs >= 0
				? Math.min(MAX_MS, Math.floor(value.apiJsDurationMs)) : null,
			sseStatus: enumeration(value.sseStatus, ['connecting', 'retrying', 'checking', 'connected', 'stopped', 'closed']),
			sseReason: enumeration(value.sseReason, [
				'transport-failure', 'connect-timeout', 'probe-unconfirmed', 'budget-exhausted', 'attempts-exhausted',
				'endpoint-rejected', 'first-load-recovery', 'session-closed', 'destroyed', 'cancelled',
			]),
			online: main_core.Type.isBoolean(value.online) ? value.online : null,
			visibility: enumeration(value.visibility, ['visible', 'hidden', 'unknown'], 'unknown'),
		};
	}

	const ENGINE_ERROR_ORIGINS = new Set(['server_open_error', 'result_signature_mismatch']);
	const UUID_PATTERN = /^[a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}$/;
	const MAX_INTEGER = 2_147_483_647;
	const CODES = new Set(['api-js-load-failed', 'editor-create-failed', 'invalid-open-config', 'refresh-fetch-failed', 'session-dead', 'recovery-failed', 'ds-error', 'save-refused', 'no-capacity', 'reopened-unsaved-lost', 'reopened-unsaved-risk']);
	const RECOVERY_CODES_WITHOUT_ENGINE = new Set(['refresh-fetch-failed', 'save-refused', 'no-capacity', 'recovery-failed', 'editor-create-failed', 'api-js-load-failed', 'invalid-open-config', 'ds-error']);
	const CREATE_STAGES = new Set(['api-create', 'ready', 'document-ready', 'refresh', 'validate-config', 'apply-config', 'unknown']);
	const FINAL_REASONS = new Set([...CODES, 'app-ready-missing', 'timeout', 'unknown-error']);
	const RISK_REASONS = new Set(['unknown', 'connection-loss', 'unconfirmed-changes']);
	const RECOVERY_TRIGGERS = new Set(['engine-disconnect', 'session-refresh', 'hello-mismatch', 'ds-request', 'network-restored']);
	const REOPEN_REASONS = new Set(['reopen', 'failover', 'rebalance']);
	const EDITOR_KEY_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;
	const REFRESH_OUTCOMES = new Set(['not-attempted', 'success', 'failed', 'session-dead', 'timeout']);
	const REFRESH_CODES = new Set(['not_active', 'saving_in_progress', 'save_refused', 'no_capacity']);
	const TRACE_ID_PATTERN = /^(?!0{32}$)[a-f0-9]{32}$/;
	const SPAN_ID_PATTERN = /^(?!0{16}$)[a-f0-9]{16}$/;
	const HELPER_VERSION_PATTERN = /^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}\+[a-f0-9]{64}$/;
	function normalizeString(value, pattern) {
		return main_core.Type.isString(value) && value.match(pattern)?.[0] === value ? value.toLowerCase() : null;
	}
	function normalizeRefreshDetails({
		responseCode,
		retryAfterPresent,
		lastHttpStatus,
		requestTraceId,
		requestSpanId,
		helperVersion,
		platformDocId,
		platformSessionId
	}) {
		if ([responseCode, retryAfterPresent, lastHttpStatus, requestTraceId, requestSpanId, helperVersion, platformDocId, platformSessionId].every(value => value === undefined)) {
			return {};
		}
		return {
			refresh_response_code: normalizeEnum(responseCode, REFRESH_CODES),
			refresh_retry_after_present: main_core.Type.isBoolean(retryAfterPresent) ? retryAfterPresent : null,
			refresh_last_http_status: normalizeInteger(lastHttpStatus, 100, 599),
			refresh_request_trace_id: normalizeString(requestTraceId, TRACE_ID_PATTERN),
			refresh_request_span_id: normalizeString(requestSpanId, SPAN_ID_PATTERN),
			helper_version: normalizeString(helperVersion, HELPER_VERSION_PATTERN),
			platform_doc_id: normalizeString(platformDocId, UUID_PATTERN),
			platform_session_id: normalizeString(platformSessionId, UUID_PATTERN)
		};
	}
	function normalizeInteger(value, min, max = MAX_INTEGER) {
		return Number.isInteger(value) && value >= min && value <= max ? value : null;
	}
	function normalizeEnum(value, allowed) {
		return allowed.has(value) ? value : null;
	}
	function normalizeElapsed(value) {
		return Number.isFinite(value) && value >= 0 && value <= MAX_INTEGER ? Math.floor(value) : null;
	}
	class EditorFailureReporter {
		#documentSessionId;
		#reportAttemptId;
		#attemptIdSource;
		#loadAttemptId;
		#ajax;
		#diagnosticsEnabled;
		#refreshDetailsEnabled = true;
		#observed = false;
		#reported = new Set();
		#warningCount = 0;
		#errorCount = 0;
		#tail = Promise.resolve();
		constructor({
			documentSessionId,
			loadAttemptId,
			reportAttemptId,
			attemptIdSource,
			failureDiagnosticsVersion,
			ajax = main_core.ajax
		}) {
			this.#documentSessionId = normalizeInteger(documentSessionId, 1);
			this.#reportAttemptId = UUID_PATTERN.test(reportAttemptId ?? '') ? reportAttemptId.toLowerCase() : null;
			this.#attemptIdSource = attemptIdSource;
			this.#loadAttemptId = UUID_PATTERN.test(loadAttemptId ?? '') ? loadAttemptId.toLowerCase() : null;
			this.#ajax = ajax;
			this.#diagnosticsEnabled = failureDiagnosticsVersion === 1;
		}
		async report({
			failureSource,
			outcome,
			retryCount,
			code,
			stage,
			attempt,
			engineCode,
			httpStatus,
			elapsedMs,
			finalReason,
			refreshOutcome,
			engineErrorOrigin,
			loadAttemptId,
			riskReason,
			recoveryTrigger,
			reopenReason,
			previousEditorKey,
			editorKey,
			unsavedChanges,
			disconnected,
			offline,
			diagnostics,
			...refreshDetails
		}) {
			if (!this.#hasValidIdentity()) {
				return;
			}
			if (code === 'cancelled' || finalReason === 'cancelled' || refreshOutcome === 'cancelled') {
				return;
			}
			if (failureSource === 'recovery' && engineCode !== null && engineCode !== undefined && normalizeInteger(engineCode, -2147483648) === null) {
				return;
			}
			if (outcome === 'data-loss' && code === 'reopened-unsaved-lost' && finalReason === code) {
				outcome = 'data-loss-risk';
				code = 'reopened-unsaved-risk';
				finalReason = code;
				riskReason = 'unknown';
				unsavedChanges = undefined;
				disconnected = undefined;
				offline = undefined;
			}
			const transport = normalizeRefreshDetails(refreshDetails);
			const hasTransport = Object.keys(transport).length > 0;
			const payload = {
				document_session_id: this.#documentSessionId,
				report_attempt_id: this.#reportAttemptId,
				attempt_id_source: this.#attemptIdSource,
				load_attempt_id: this.#loadAttemptId,
				diagnostic_completeness: 'partial',
				failure_source: failureSource,
				outcome,
				retry_count: normalizeInteger(retryCount, 0),
				code: normalizeEnum(code, CODES),
				stage: failureSource === 'create' ? normalizeEnum(stage, CREATE_STAGES) : stage,
				attempt: normalizeInteger(attempt, 1),
				engineCode: normalizeInteger(engineCode, -2147483648),
				httpStatus: normalizeInteger(httpStatus, 100, 599),
				elapsed_ms: normalizeElapsed(elapsedMs),
				finalReason: normalizeEnum(finalReason, FINAL_REASONS),
				refreshOutcome: normalizeEnum(refreshOutcome, REFRESH_OUTCOMES),
				...(outcome === 'data-loss-risk' ? {
					risk_reason: normalizeEnum(riskReason, RISK_REASONS) ?? 'unknown',
					recovery_trigger: normalizeEnum(recoveryTrigger, RECOVERY_TRIGGERS),
					reopen_reason: normalizeEnum(reopenReason, REOPEN_REASONS),
					previous_editor_key: typeof previousEditorKey === 'string' && EDITOR_KEY_PATTERN.test(previousEditorKey) ? previousEditorKey : null,
					editor_key: typeof editorKey === 'string' && EDITOR_KEY_PATTERN.test(editorKey) ? editorKey : null,
					unsaved_changes: typeof unsavedChanges === 'boolean' ? unsavedChanges : null,
					disconnected: typeof disconnected === 'boolean' ? disconnected : null,
					offline: typeof offline === 'boolean' ? offline : null
				} : {})
			};
			if (failureSource === 'create' && outcome === 'failed' && payload.code === 'ds-error' && engineCode === -85) {
				const origin = normalizeEnum(engineErrorOrigin, ENGINE_ERROR_ORIGINS);
				if (origin !== null) {
					payload.engineErrorOrigin = origin;
				}
				if (typeof loadAttemptId === 'string' && UUID_PATTERN.test(loadAttemptId)) {
					payload.load_attempt_id = loadAttemptId.toLowerCase();
					payload.report_attempt_id = payload.load_attempt_id;
					payload.attempt_id_source = 'platform';
				}
			}
			const observed = outcome === 'observed';
			const firstLoad = this.#diagnosticsEnabled && failureSource === 'create' ? normalizeFirstLoadDiagnostic(diagnostics) : null;
			if (observed) {
				if (this.#observed || firstLoad === null || firstLoad.documentReadyReached || !(firstLoad.trigger === 'first_failure' && firstLoad.initialFailure !== null || firstLoad.trigger === 'no_signal' && firstLoad.appReadyReached) || payload.stage === null || payload.attempt === null || payload.elapsed_ms === null) {
					return;
				}
				Object.assign(payload, {
					diagnostic_completeness: 'partial',
					retry_count: null,
					code: null,
					finalReason: null,
					refreshOutcome: null,
					engineCode: null,
					httpStatus: null
				});
			}
			const normalizedPayload = observed ? payload : this.#normalizeCombination(payload);
			if (normalizedPayload === null) {
				return;
			}
			if (firstLoad !== null && (observed || outcome === 'failed' && firstLoad.trigger === 'terminal' || outcome === 'recovered' && firstLoad.trigger === 'recovered')) {
				const extended = {
					...normalizedPayload,
					...transport,
					diagnostics: firstLoad
				};
				if (new TextEncoder().encode(JSON.stringify(extended)).length <= 4096) {
					normalizedPayload.diagnostics = firstLoad;
				}
			}
			if (observed && !normalizedPayload.diagnostics) {
				return;
			}
			const warning = normalizedPayload.outcome !== 'failed';
			if (!observed && (warning ? this.#warningCount : this.#errorCount) >= 10) {
				return;
			}
			const key = JSON.stringify([normalizedPayload.document_session_id, normalizedPayload.report_attempt_id, normalizedPayload.outcome, normalizedPayload.failure_source, normalizedPayload.stage, normalizedPayload.code, normalizedPayload.finalReason, normalizedPayload.engineCode, normalizedPayload.httpStatus, normalizedPayload.engineErrorOrigin, transport.refresh_response_code, transport.refresh_retry_after_present, transport.refresh_last_http_status, normalizedPayload.risk_reason, normalizedPayload.recovery_trigger, normalizedPayload.reopen_reason, normalizedPayload.previous_editor_key, normalizedPayload.editor_key, normalizedPayload.unsaved_changes, normalizedPayload.disconnected, normalizedPayload.offline]);
			if (this.#reported.has(key)) {
				return;
			}
			this.#reported.add(key);
			if (observed) {
				this.#observed = true;
			} else if (warning) {
				this.#warningCount += 1;
			} else {
				this.#errorCount += 1;
			}
			this.#tail = this.#tail.then(async () => {
				const outgoing = {
					...normalizedPayload
				};
				if (!this.#diagnosticsEnabled) {
					delete outgoing.diagnostics;
					if (observed) {
						return;
					}
				}
				for (;;) {
					try {
						await this.#send(this.#refreshDetailsEnabled ? {
							...outgoing,
							...transport
						} : {
							...outgoing
						});
						return;
					} catch (error) {
						const errors = error?.errors;
						const code = Array.isArray(errors) && errors.length === 1 ? errors[0]?.code : null;
						if (code === 'editor_failure_invalid_payload' && outgoing.engineErrorOrigin !== undefined) {
							delete outgoing.engineErrorOrigin;
							continue;
						}
						if (code === 'editor_failure_invalid_payload' && hasTransport && this.#refreshDetailsEnabled) {
							this.#refreshDetailsEnabled = false;
							continue;
						}
						if (!outgoing.diagnostics || !['editor_failure_invalid_payload', 'editor_failure_diagnostics_unsupported'].includes(code)) {
							return;
						}
						this.#diagnosticsEnabled = false;
						if (observed) {
							return;
						}
						delete outgoing.diagnostics;
					}
				}
			});
			await this.#tail;
		}
		#send(payload) {
			return this.#ajax.runAction('disk.vibeoffice.reportEditorFailure', {
				json: payload,
				timeout: 5
			});
		}
		#hasValidIdentity() {
			if (this.#documentSessionId === null || this.#reportAttemptId === null) {
				return false;
			}
			return this.#attemptIdSource === 'portal' ? this.#loadAttemptId === null : this.#attemptIdSource === 'platform' && this.#loadAttemptId === this.#reportAttemptId;
		}
		#normalizeCombination(payload) {
			const {
				failure_source: source,
				outcome
			} = payload;
			if (!['failed', 'recovered', 'data-loss-risk'].includes(outcome)) {
				return null;
			}
			let classified = false;
			let normalized = {
				...payload
			};
			switch (source) {
				case 'create':
					{
						if (outcome === 'data-loss-risk') {
							return null;
						}
						classified = payload.code !== null && payload.stage !== null && payload.finalReason !== null && payload.refreshOutcome !== null;
						break;
					}
				case 'runtime':
					{
						if (outcome !== 'failed' || payload.code !== 'ds-error' || payload.stage !== 'runtime' || payload.finalReason !== 'ds-error' || payload.engineCode === -18) {
							return null;
						}
						normalized = {
							...payload,
							retry_count: null,
							attempt: null,
							elapsed_ms: null,
							refreshOutcome: null
						};
						classified = true;
						break;
					}
				case 'recovery':
					{
						if (payload.stage !== 'recovery' || !this.#isValidRecovery(payload)) {
							return null;
						}
						normalized = {
							...payload,
							attempt: null,
							elapsed_ms: null,
							refreshOutcome: null
						};
						classified = payload.code !== null && payload.finalReason !== null;
						break;
					}
				default:
					{
						return null;
					}
			}
			return {
				...normalized,
				diagnostic_completeness: classified && (outcome !== 'recovered' || normalized.retry_count !== null) ? 'full' : 'partial'
			};
		}
		#isValidRecovery({
			outcome,
			code,
			finalReason,
			engineCode,
			...risk
		}) {
			if (outcome === 'data-loss-risk') {
				const evidence = risk.risk_reason === 'unconfirmed-changes' && risk.unsaved_changes === true || risk.risk_reason === 'connection-loss' && risk.unsaved_changes === false && (risk.disconnected === true || risk.offline === true) || risk.risk_reason === 'unknown' && risk.unsaved_changes === null && risk.disconnected === null && risk.offline === null;
				return code === 'reopened-unsaved-risk' && finalReason === code && evidence;
			}
			return code === finalReason && (engineCode === -18 || code === 'ds-error' && engineCode !== null || engineCode === null && RECOVERY_CODES_WITHOUT_ENGINE.has(code));
		}
	}

	const PREFIX = 'disk.vibeoffice.offline-reopen-notice:v1:';
	const CURRENT = `${PREFIX}current`;
	const SHOWN = `${PREFIX}shown`;
	const IDENTITY = /^disk\.vibeoffice\.offline-reopen-notice:v1:[1-9]\d*:[1-9]\d*:(?:0|[1-9]\d*):[01]$/;
	const QUERY = 'disk_vo_reopen';
	const FRAGMENT = 'disk-vo-reopen';
	const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
	const WINDOW_MS = 120_000;
	const RESTORING_MESSAGE = 'DISK_EDITOR_VIBEOFFICE_EVENTS_BUSY_ARIA';
	const RESTORED_MESSAGE = 'DISK_EDITOR_VIBEOFFICE_FAILOVER_RECOVERED';
	const RECOVERY_NOTICE_TEST_ID = 'disk-vibeoffice-recovery-notice';
	const noticeLayouts = new WeakMap();
	class RecoveryNotification extends ui_notification.Balloon {
		render() {
			const content = super.render();
			const margin = this.getStack().getOffsetX();
			main_core.Dom.style(content, 'maxWidth', `calc(100vw - ${2 * margin}px)`);
			return content;
		}
	}
	class RecoveryNotice {
		static mount(options) {
			let layout = null;
			let completed = null;
			const result = {
				blocked: false,
				shown: false,
				complete: null,
				dispose: () => {
					layout?.release();
					completed?.dispose();
				}
			};
			try {
				// Ordinary openings do not depend on storage, including its getter.
				if (readHandoff(window.location.href).status === 'ordinary') {
					return result;
				}
				const accepted = this.accept(options.context, options.acceptedAttemptId);
				const pending = accepted.status === 'pending' ? accepted.notice : null;
				const isTransportRecovery = pending?.source === 'editor-transport';
				if (isTransportRecovery && options.deferTransportNotice) {
					return result;
				}
				result.blocked = pending === null;
				const waitingForEditor = isTransportRecovery && options.mode === 'loading';
				const interim = waitingForEditor || isTransportRecovery && options.consumeOnShow === false;
				const key = pending === null ? null : contextKey(options.context);
				const alreadyShown = pending !== null && readShown(key, pending.attemptId);
				const messageId = pending === null ? 'DISK_EDITOR_VIBEOFFICE_REOPEN_STOPPED_NOTICE_ARIA' : noticeMessage(options.mode, pending.unsavedChanges, isTransportRecovery, interim);
				if (messageId !== null) {
					const notify = isTransportRecovery && (messageId === RESTORING_MESSAGE || messageId === RESTORED_MESSAGE);
					layout = renderNotice(options.container, messageId, options.mode === 'ready', !alreadyShown, notify);
					result.shown = layout !== null;
					if (!result.shown) {
						result.blocked = true;
						return result;
					}
				}
				if (pending !== null) {
					if (waitingForEditor) {
						result.complete = mode => {
							if (completed === null) {
								layout?.release();
								layout = null;
								completed = this.mount({
									...options,
									mode,
									acceptedAttemptId: pending.attemptId
								});
							}
						};
					} else if (options.consumeOnShow === false) {
						if (!isTransportRecovery) {
							writeVerified(SHOWN, {
								key,
								attemptId: pending.attemptId
							});
						}
						carryRetryHandoff(options.retryForm ?? options.retryLink, options.context, pending.attemptId);
					} else {
						writeVerified(SHOWN, {
							key,
							attemptId: pending.attemptId
						});
						clearHandoff(pending.attemptId);
						// Failed removal can leave a harmless pending record, but never hide a warning.
						this.markShown(pending.attemptId, options.acceptedAttemptId);
					}
				}
			} catch {
				result.blocked = true;
				if (!result.shown) {
					layout = renderNotice(options.container, 'DISK_EDITOR_VIBEOFFICE_REOPEN_STOPPED_NOTICE_ARIA');
					result.shown = layout !== null;
				}
			}
			return result;
		}
		static prepare(context, unsavedChanges, source) {
			try {
				const key = contextKey(context);
				const at = Date.now();
				if (key === null || !validTime(at) || !main_core.Type.isBoolean(unsavedChanges)) {
					return {
						status: 'invalid'
					};
				}
				const attemptId = crypto.randomUUID();
				const notice = {
					version: 1,
					attemptId,
					at,
					acceptedAt: null,
					destination: context.destination,
					unsavedChanges,
					...(source === undefined ? {} : {
						source
					})
				};
				if (this.navigationTarget(context, attemptId) === null) {
					return {
						status: 'invalid'
					};
				}
				writeVerified(key, notice);
				writeVerified(CURRENT, {
					key,
					attemptId
				});
				return {
					status: 'prepared',
					notice
				};
			} catch {
				return {
					status: 'unavailable'
				};
			}
		}
		static accept(context, acceptedAttemptId) {
			try {
				const handoff = readHandoff(window.location.href);
				if (handoff.status === 'ordinary') {
					return {
						status: 'none'
					};
				}
				if (handoff.status !== 'reopen') {
					return {
						status: 'invalid'
					};
				}
				const key = contextKey(context);
				if (key === null) {
					return {
						status: 'invalid'
					};
				}
				const notice = readCurrent(key, handoff.attemptId, acceptedAttemptId);
				if (notice === null || notice.destination !== context.destination) {
					return {
						status: 'invalid'
					};
				}
				if (notice.acceptedAt === null) {
					const accepted = {
						...notice,
						acceptedAt: Date.now()
					};
					writeVerified(key, accepted);
					return {
						status: 'pending',
						notice: accepted
					};
				}
				return {
					status: 'pending',
					notice
				};
			} catch (error) {
				return {
					status: error instanceof SyntaxError ? 'invalid' : 'unavailable'
				};
			}
		}
		static pending(context) {
			return this.accept(context).status === 'pending';
		}
		static markShown(attemptId, acceptedAttemptId) {
			try {
				const index = readIndex();
				if (index === null || index.attemptId !== attemptId || readCurrent(index.key, attemptId, acceptedAttemptId) === null) {
					return false;
				}
				sessionStorage.removeItem(index.key);
				if (sessionStorage.getItem(index.key) !== null) {
					return false;
				}

				// Do not remove an index replaced by another attempt during cleanup.
				if (sessionStorage.getItem(CURRENT) !== JSON.stringify(index)) {
					return false;
				}
				sessionStorage.removeItem(CURRENT);
				return sessionStorage.getItem(CURRENT) === null;
			} catch {
				return false;
			}
		}
		static navigationTarget(context, attemptId) {
			try {
				if (contextKey(context) === null || !UUID.test(attemptId)) {
					return null;
				}
				const url = new URL(context.destination, window.location.origin);
				if (url.hash !== '' || url.searchParams.has(QUERY)) {
					return null;
				}
				url.searchParams.set(QUERY, attemptId);
				url.hash = `${FRAGMENT}=${attemptId}`;
				return `${url.pathname}${url.search}${url.hash}`;
			} catch {
				return null;
			}
		}
	}
	function carryRetryHandoff(retry, context, attemptId) {
		const attribute = retry instanceof HTMLFormElement ? 'action' : 'href';
		if (retry?.getAttribute(attribute) !== context.destination) {
			return;
		}
		const target = RecoveryNotice.navigationTarget(context, attemptId);
		if (target !== null) {
			retry.setAttribute(attribute, target);
		}
	}
	function validTime(value) {
		return Number.isSafeInteger(value) && value > 0;
	}
	function safeDestination(value) {
		if (!main_core.Type.isString(value) || !value.startsWith('/') || value.startsWith('//') || [...value].some(character => character === '\\' || character.codePointAt(0) <= 32 || character.codePointAt(0) === 127)) {
			return false;
		}
		const url = new URL(value, window.location.origin);
		return url.origin === window.location.origin && ![...url.searchParams.keys()].some(name => /^(vo_sess|sessid|token|documentsessionhash|externallinkcontext)$/i.test(name));
	}
	function contextKey(context) {
		if (context === null || !main_core.Type.isPlainObject(context) || !Number.isSafeInteger(context.userId) || context.userId <= 0 || !Number.isSafeInteger(context.objectId) || context.objectId <= 0 || !Number.isSafeInteger(context.attachedId) || context.attachedId < 0 || !main_core.Type.isBoolean(context.externalLinkMode) || !safeDestination(context.destination)) {
			return null;
		}
		return `${PREFIX}${context.userId}:${context.objectId}:${context.attachedId}:${context.externalLinkMode ? 1 : 0}`;
	}
	function writeVerified(key, value) {
		const serialized = JSON.stringify(value);
		sessionStorage.setItem(key, serialized);
		if (sessionStorage.getItem(key) !== serialized) {
			throw new Error('Recovery notice storage verification failed');
		}
	}
	function readIndex() {
		const raw = sessionStorage.getItem(CURRENT);
		const index = raw === null ? null : JSON.parse(raw);
		if (index === null || Object.keys(index).length !== 2 || !main_core.Type.isString(index.key) || !IDENTITY.test(index.key) || !UUID.test(index.attemptId)) {
			return null;
		}
		return index;
	}
	function readCurrent(key, attemptId, acceptedAttemptId) {
		const index = readIndex();
		if (index?.key !== key || index.attemptId !== attemptId) {
			return null;
		}
		const raw = sessionStorage.getItem(key);
		const value = raw === null ? null : JSON.parse(raw);
		const now = Date.now();
		const completing = acceptedAttemptId === attemptId && value?.acceptedAt !== null;
		if (value === null || (value.source === undefined ? Object.keys(value).length !== 6 : value.source !== 'editor-transport' || Object.keys(value).length !== 7 || !completing && now - value.at > WINDOW_MS) || value.version !== 1 || value.attemptId !== attemptId || !UUID.test(value.attemptId) || !validTime(value.at) || !validTime(now) || value.at > now || !main_core.Type.isBoolean(value.unsavedChanges) || !safeDestination(value.destination) || (value.acceptedAt === null ? now - value.at > WINDOW_MS : !validTime(value.acceptedAt) || value.acceptedAt < value.at || value.acceptedAt > now)) {
			return null;
		}
		return value;
	}
	function readHandoff(address) {
		const url = new URL(address);
		const queries = url.searchParams.getAll(QUERY);
		const fragment = url.hash.slice(1);
		const markedFragment = fragment.startsWith(`${FRAGMENT}=`);
		if (queries.length === 0 && !markedFragment) {
			return {
				status: 'ordinary'
			};
		}
		const query = queries[0];
		const hash = markedFragment ? fragment.slice(FRAGMENT.length + 1) : null;
		if (queries.length > 1 || query !== undefined && !UUID.test(query) || hash !== null && !UUID.test(hash) || query !== undefined && hash !== null && query !== hash) {
			return {
				status: 'invalid'
			};
		}
		return {
			status: 'reopen',
			attemptId: query ?? hash
		};
	}
	function noticeMessage(mode, unsavedChanges, isTransportRecovery, interim) {
		if (mode === 'legacy-ready' && !unsavedChanges) {
			return null;
		}
		if (mode === 'ready') {
			return unsavedChanges ? 'DISK_EDITOR_VIBEOFFICE_REOPENED_DS_SESSION_LOST' : RESTORED_MESSAGE;
		}
		if (isTransportRecovery && !unsavedChanges) {
			if (interim) {
				return RESTORING_MESSAGE;
			}
			return mode === 'view' ? 'DISK_EDITOR_VIBEOFFICE_EDIT_TRANSITION_UNAVAILABLE' : 'DISK_EDITOR_VIBEOFFICE_ERR_RECOVERY_FAILED';
		}
		return 'DISK_EDITOR_VIBEOFFICE_REOPEN_PENDING_NOTICE_ARIA';
	}
	function readShown(key, attemptId) {
		const raw = sessionStorage.getItem(SHOWN);
		if (raw === null) {
			return false;
		}
		const shown = JSON.parse(raw);
		return shown !== null && Object.keys(shown).length === 2 && shown.key === key && shown.attemptId === attemptId;
	}
	function clearHandoff(attemptId) {
		const handoff = readHandoff(window.location.href);
		if (handoff.status !== 'reopen' || handoff.attemptId !== attemptId) {
			throw new Error('Recovery notice address changed');
		}
		const url = new URL(window.location.href);
		url.searchParams.delete(QUERY);
		if (url.hash === `#${FRAGMENT}=${attemptId}`) {
			url.hash = '';
		}
		history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
		if (readHandoff(window.location.href).status !== 'ordinary') {
			throw new Error('Recovery notice address cleanup failed');
		}
	}
	function renderNotice(container, messageId, ready = false, announce = true, notify = false) {
		const message = main_core.Loc.getMessage(messageId);
		if (!message || !container?.isConnected) {
			return null;
		}
		if (notify) {
			const balloon = ui_notification.Center.notify({
				content: main_core.Text.encode(message),
				position: ui_notification.Position.TOP_RIGHT,
				type: RecoveryNotification,
				autoHide: ready,
				autoHideDelay: 3000,
				closeButton: ready,
				autofocus: false,
				announce: false,
				testId: RECOVERY_NOTICE_TEST_ID
			});
			if (balloon && announce) {
				ui_a11y.LiveAnnouncer.announce(message, ready ? 'polite' : 'assertive');
			}
			return balloon ? {
				release: () => balloon.close()
			} : null;
		}
		const node = new ui_alerts.Alert({
			text: main_core.Text.encode(message),
			color: ui_alerts.AlertColor.WARNING,
			closeBtn: false
		}).render();
		node.setAttribute('role', 'note');
		node.dataset.testid = RECOVERY_NOTICE_TEST_ID;
		const layout = placeRecoveryNotice(container, node);
		if (!layout.visible()) {
			layout.release();
			return null;
		}
		if (announce) {
			ui_a11y.LiveAnnouncer.announce(message, ready ? 'polite' : 'assertive');
		}
		return layout;
	}

	// Resize only the host-owned outer box; DocsAPI owns the element and iframe inside it.
	function placeRecoveryNotice(container, node, editorNode = null) {
		noticeLayouts.get(container)?.release();
		const editor = editorNode?.parentElement === container ? editorNode : [...container.children].find(child => main_core.Dom.hasClass(child, 'disk-fe-office-editor-box'));
		const previousStyle = editor ? main_core.Dom.attr(editor, 'style') : null;
		let disposed = false;
		const update = () => {
			if (!disposed && editor?.isConnected) {
				const available = Math.max(0, window.innerHeight - editor.getBoundingClientRect().top);
				main_core.Dom.style(editor, 'height', `${available}px`);
			}
		};
		if (editor) {
			main_core.Dom.insertBefore(node, editor);
		} else {
			main_core.Dom.prepend(node, container);
		}
		update();
		const observer = new ResizeObserver(update);
		observer.observe(node);
		main_core.Event.bind(window, 'resize', update);
		const layout = {
			visible: () => noticeIsVisible(node),
			release: () => {
				if (disposed) {
					return;
				}
				disposed = true;
				observer.disconnect();
				main_core.Event.unbind(window, 'resize', update);
				node.remove();
				main_core.Dom.attr(editor, 'style', previousStyle);
				if (noticeLayouts.get(container) === layout) {
					noticeLayouts.delete(container);
				}
			}
		};
		noticeLayouts.set(container, layout);
		return layout;
	}
	function noticeIsVisible(node) {
		if (!node.isConnected || node.getClientRects().length === 0 || window.getComputedStyle(node).visibility !== 'visible') {
			return false;
		}
		const bounds = node.getBoundingClientRect();
		return bounds.width > 0 && bounds.height > 0 && bounds.top >= 0 && bounds.left >= 0 && bounds.bottom <= window.innerHeight && bounds.right <= window.innerWidth && !noticeIsClipped(node, bounds);
	}
	function noticeIsClipped(node, bounds) {
		const clips = overflow => ['auto', 'scroll', 'hidden', 'clip'].includes(overflow);
		let parent = node.parentElement;
		while (parent && parent !== document.body) {
			const style = window.getComputedStyle(parent);
			const area = parent.getBoundingClientRect();
			if (clips(style.overflowY) && (bounds.top < area.top || bounds.bottom > area.bottom) || clips(style.overflowX) && (bounds.left < area.left || bounds.right > area.right)) {
				return true;
			}
			parent = parent.parentElement;
		}
		return false;
	}

	const SECONDS_TO_MARK_AS_STILL_WORKING = 60;
	const OPERATION_TOTAL_MS = 150_000;

	/** The component serving the actions of this shell. */
	const COMPONENT_NAME = 'bitrix:disk.file.editor-vibeoffice';

	// The end-session action is shared with BX.Disk.endEditSession in c_disk.js.
	// The shell also calls it directly through an unload beacon or AJAX.
	const AJAX_ENDPOINT = '/bitrix/services/main/ajax.php';
	const END_SESSION_ACTION = 'disk.api.onlyoffice.endSession';
	const SAVE_REFUSAL_REASON_ACTION = 'disk.api.vibeoffice.getSavedRefusalReason';
	const EXTERNAL_SAVE_REFUSAL_REASON_ACTION = 'disk.api.vibeoffice.getSavedRefusalReasonForExternalLink';
	const RECOVERY_SAVE_STATE_ACTION = 'disk.api.vibeoffice.getRecoverySaveState';
	const PLATFORM_SESSION_ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
	const ACCESS_CONTROL_TYPES = Object.freeze(['with-change-rights', 'with-sharing', 'without-edit', 'blocked-by-feature']);

	// The shape of a path of this very portal: one leading slash, no host of its own and no backslash
	// (@see isSamePortalPath).
	const PORTAL_PATH_SHAPE = /^\/(?!\/)[^\\]*$/;

	// The helper facade events the wrapper reacts to (HelperEvents, types.ts:178-186). Recovery
	// itself is fully owned by the helper; the helper has no loading UI before the editor HTML arrives,
	// so the wrapper provides it (#showFirstLoadLoader). The wrapper subscribes only to what it turns
	// into Disk-side UI, so `stateChange` and `documentReady` are not among them.
	const HELPER_EVENTS = ['failover', 'sessionClosed', 'error', 'waiting', 'editingUnavailable', 'editingRestored'];

	// The persistent banner of editing unavailability. One id: `ui.notification` reuses the balloon
	// registered under it instead of stacking a second one, and the e2e checks address it by test id.
	const EDITING_UNAVAILABLE_BALLOON_ID = 'disk-vibeoffice-editing-unavailable';
	const SESSION_EVENTS_BALLOON_ID = 'disk-vibeoffice-session-events';
	const SESSION_EVENTS_ACTION_ID = 'disk-vibeoffice-session-events-retry';

	// Session-close reasons the helper relays from the SSE channel (SseSessionClosed,
	// types.ts:116-119).
	const SESSION_CLOSED_SAVED = 'saved';
	const SESSION_CLOSED_REVOKED = 'revoked';
	const SESSION_CLOSED_EXPIRED = 'expired';

	// A session-close reaction that has to navigate the page (expired → reload, revoked/saved on a
	// standalone page → downgrade to view) is deferred by this long so the accompanying message is
	// actually painted before the navigation happens — an immediate `document.location` change would
	// swap the page before the toast is seen (parity with the OnlyOffice force-reload UX).
	const SESSION_CLOSE_NAVIGATION_DELAY_MS = 3000;

	// `document.saved` is delivered asynchronously after the editor reports `sessionClosed('saved')`.
	// Poll the host-side content version before opening the view, with a bounded fallback for a save
	// that does not produce a new version or a temporarily unavailable AJAX endpoint.
	const SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS = 1000;
	const SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS = 5000;
	const SAVED_CONFIRMATION_POLL_BACKOFF_FACTOR = 1.5;
	const SAVED_CONFIRMATION_POLL_JITTER_RATIO = 0.2;
	const SAVED_CONFIRMATION_TIMEOUT_MS = 30000;
	const SAVED_CONFIRMATION_REQUEST_TIMEOUT_MS = 8000;
	const SAVED_REFUSAL_REQUEST_TIMEOUT_MS = 5000;
	const SAVED_RECOVERY_WINDOW_MS = 120_000;
	const SAVED_RECOVERY_REFUSAL_REASONS = new Set(['validation', 'ssrf_blocked', 'vibeoffice_file_too_large', 'vibeoffice_lock_order', 'vibeoffice_registry_failed', 'session_missing', 'file_missing', 'file_too_large', 'format_restricted', 'stale_snapshot', 'foreign_scope']);

	// The helper emits error(...) and failover({recovered:false}) synchronously for one recovery
	// failure; a failover within this window of the last surfaced error is that same event and its
	// toast is suppressed (see handleFailover).
	const FAILOVER_ERROR_DEDUP_WINDOW_MS = 1000;

	// VibeOfficeError.code → user-facing reaction (helper types.ts:199-207). Every code maps to a
	// localized message so the editor never fails silently. Default reactions use a blocking
	// messagebox for terminal codes and a toast otherwise; capacity errors also depend on first loading.
	// Exported for the test that keeps every code covered by a phrase of the extension; the entry
	// point does not re-export it, so the public surface stays `BX.Disk.Editor.Vibeoffice`.
	const ERROR_REACTIONS = {
		'api-js-load-failed': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_API_JS_LOAD_FAILED',
			terminal: true
		},
		'editor-create-failed': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_EDITOR_CREATE_FAILED',
			terminal: true
		},
		'invalid-open-config': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_INVALID_OPEN_CONFIG',
			terminal: true
		},
		'refresh-fetch-failed': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_REFRESH_FETCH_FAILED',
			terminal: false
		},
		'session-dead': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_SESSION_DEAD',
			terminal: true
		},
		'sse-degraded': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_SSE_DEGRADED',
			terminal: false
		},
		'recovery-failed': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_RECOVERY_FAILED',
			terminal: true
		},
		'ds-error': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_DS_ERROR',
			terminal: true
		},
		'save-refused': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_SAVE_REFUSED',
			terminal: true
		},
		'no-capacity': {
			messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_NO_CAPACITY',
			terminal: false
		}
	};

	// Fallback for an unknown / missing code: still surfaced (never silent), and treated as terminal.
	const ERROR_FALLBACK = {
		messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_GENERIC',
		terminal: true
	};

	/**
	 * Disk wrapper around `@vibeoffice/helper`.
	 *
	 * Additive sibling of {@see OnlyOffice}, but the engine boundary is different: the native
	 * `DocsAPI.DocEditor` is NEVER created here — the helper's `createEditor` owns api.js
	 * loading, the SSE session channel and seamless failover/recreate. This class only:
	 *   - feeds the platform-signed `openConfig` to `createEditor` as-is,
	 *   - subscribes to the facade events and maps them onto Disk UI/channels,
	 *   - reuses the engine-orthogonal OnlyOffice behaviours (SidePanel close, endEditSession,
	 *     markAsStillWorking, onSaved/onClosed emits),
	 *   - tears the editor (SSE + native) down via `editor.destroy()` on unmount.
	 *
	 * `#documentServerEvents` is the pass-through seam for api.js handlers not reserved by the
	 * helper (e.g. `onRequestHistory*` for history, driven via `historyEnabled`).
	 */
	class Vibeoffice {
		// `@vibeoffice/helper` API, injected by index.js after the vendored UMD runs. Static so a
		// single capture serves every instance; tests can override it.
		static #helper = null;
		static setHelper(helper) {
			Vibeoffice.#helper = helper;
		}
		static getHelper() {
			return Vibeoffice.#helper;
		}
		openConfig = null;
		documentSession = null;
		object = null;
		attachedObject = null;
		context = null;
		targetNode = null;
		editorNode = null;
		elementId = null;
		linkToView = null;
		linkToDownload = null;
		linkToEdit = null;
		historyEnabled = false;
		externalLinkMode = false;
		texts = {};
		pullConfig = null;
		publicChannel = null;
		editor = null;
		documentWasChanged = false;
		#unsubscribers = [];
		#conflictNotified = false;
		#trackWorkTimer = null;
		#editingUnavailable = false;
		#editingUnavailableBalloon = null;
		#editRefusalMessage = '';
		// The pull of the `disk` extension of the host window started in the constructor
		// (@see loadDiskExtensionInTopWindow), awaited by the session end of the first load.
		#diskExtensionInTopWindow = null;
		#documentServerEvents = {};
		// Only a real server answer resets this; cache hits issue no request and leave it untouched.
		#badUserInfoAttempts = 0;
		// Author display names resolved through getUserInfo, keyed by userId (the response depends on
		// the user alone - infoToken only authorizes the call). The promise is cached, not the value,
		// so events arriving while a request is in flight join it instead of firing their own.
		#userNameCache = new Map();
		#currentUserAvatarPromise = null;
		#avatarRecipients = new WeakSet();
		// Timestamps of the native "editor settled" events, used to gate document-change tracking
		// (see #handleDocumentStateChange). Parity with the OnlyOffice sibling.
		#caughtDocumentReady = null;
		#firstLoadLoader = null;
		#firstLoadAttempt = 0;
		#caughtInfoEvent = null;
		#viewPullReady = false;
		#pullWasDisconnected = false;
		#viewFreshness = null;
		#helpdeskState = null;
		#desktopInitialized = false;
		#desktopPromise = null;
		#desktopPendingSession = null;
		#desktopRetryRequested = false;
		#optionalFailuresNotified = new Set();
		// When #handleError last surfaced a reaction to the user. The helper emits error(...) THEN
		// failover({recovered:false}) for the same recovery failure (helper.umd.cjs), so handleFailover
		// uses this to suppress its duplicate toast.
		#lastErrorNotifiedAt = null;
		#notifiedUnsavedReopens = new Set();
		// Pending deferred session-close navigation (expired / standalone downgrade-to-view),
		// cleared on destroy so it never navigates a torn-down editor.
		#pendingNavigationTimer = null;
		#lifecycleGeneration = 0;
		#terminalOutcome = false;
		#navigationIssued = false;
		#savedRecovery = null;
		#savedRecoveryGeneration = 0;
		#endedRecoveryNotice = null;
		#endedRecoveryLayout = null;
		#endedRecoveryRetryFocused = false;
		#savedRecoveryCancelled = false;
		#savedClosePending = false;
		#savedCloseGeneration = 0;
		#savedCloseTimer = null;
		#firstLoadController = new AbortController();
		#operationDeadline = OPERATION_TOTAL_MS;
		#restartTarget = null;
		#earlyTransportReconciliation;
		#completeRecoveryNotice = null;
		#nativeViewMode = false;
		// The short public address the opening stays on: editing is asked for by a form posted to it.
		#shortLink = null;
		#manualRestartBox = null;
		#manualRestartPending = false;
		#manualRestartClosePromise = null;
		#waitingBox = null;
		#waitingFallback = null;
		#waitingCode = null;
		#waitingUnsavedChanges = false;
		#saveRefusedShown = false;
		#saveRefusedBox = null;
		#destroyed = false;
		// The rename asked for last: the engine can ask again while the previous request is in flight
		// (a repeated Enter), and the answers resolve in any order, so only the last one is applied.
		#renameGeneration = 0;
		// A transition to editing being made right now. The button of the engine draws no waiting of its
		// own and the shell cannot disable it from outside the frame, so a repeated press is ignored: the
		// press already under way answers the engine itself, with a refusal or with leaving the page.
		#reopening = false;
		#viewReloadPending = false;
		// Idempotency guard for handleClose(): SidePanel.Slider:onClose,
		// pagehide and postMessage 'closeIframe' can all fire it, but the teardown /
		// endEditSession must run once. Never reset (a new wrapper is a new instance).
		#closed = false;
		#failureReporter;
		#createSummaryReceived = false;
		#summaryRevision = 0;
		#summaryBeforeFailover = false;
		#pendingFacadeError = null;
		#sessionEventsState = null;
		#sessionEventsControl = null;
		#sessionEventsRetryPending = false;
		#sessionEventsTerminated = false;
		#sessionEventsBalloon = null;
		#sessionEventsMessage = null;
		#sessionEventsContainer = null;
		#sessionEventsEscapeHandler = null;
		#sessionEventsVisibleStatus = null;
		constructor(editorOptions) {
			const options = main_core.Type.isPlainObject(editorOptions) ? editorOptions : {};
			this.#operationDeadline = operationDeadline(options.openingOperation, performance.getEntriesByType('navigation')[0]?.responseStart);
			this.#restartTarget = isSamePortalPath(options.restartTarget) ? options.restartTarget : null;
			this.#shortLink = isShortLink(options.shortLink) ? options.shortLink : null;
			const headerComposition = disk_documentHeader.mapCompositionDtoToModel(options.headerComposition);
			this.#editRefusalMessage = headerComposition?.editRefusal?.message ?? '';
			this.openConfig = options.openConfig;
			this.documentSession = options.documentSession;
			this.#failureReporter = new EditorFailureReporter({
				documentSessionId: this.documentSession?.id,
				loadAttemptId: options.diagnosticContext?.load_attempt_id,
				reportAttemptId: options.diagnosticContext?.report_attempt_id,
				attemptIdSource: options.diagnosticContext?.attempt_id_source,
				failureDiagnosticsVersion: options.diagnosticContext?.failure_diagnostics_version,
				ajax: main_core.ajax
			});
			this.object = options.object || {};
			this.attachedObject = options.attachedObject || {
				id: null
			};
			this.targetNode = options.targetNode;
			this.editorNode = options.editorNode;
			this.linkToView = options.linkToView;
			this.linkToDownload = options.linkToDownload;
			this.linkToEdit = options.linkToEdit;
			this.historyEnabled = options.historyEnabled === true;
			this.externalLinkMode = options.externalLinkMode === true;
			this.texts = options.texts || {};
			this.pullConfig = options.pullConfig || null;
			this.publicChannel = main_core.Type.isStringFilled(options.publicChannel) ? options.publicChannel : null;
			this.context = {
				currentUser: options.currentUser,
				documentSession: this.documentSession,
				object: this.object,
				attachedObject: this.attachedObject
			};
			this.#earlyTransportReconciliation = options.earlyTransportReconciliation === true && this.isEditMode() && Number(this.context.currentUser?.id) > 0 && this.#restartTarget !== null;

			// The api.js contract works with an element id. The template passes the node; resolve
			// it to its id (helper passes `element` straight into `new DocsAPI.DocEditor(id, ...)`).
			this.elementId = this.#resolveElementId(options.element, this.editorNode);

			// api.js handlers flow through here to the native DocsAPI editor: the helper (vendor
			// helper.umd.cjs) passes them straight through, except onAppReady/onDocumentReady/onError/
			// onRequestRefreshFile, which it wraps and calls ours after its own handling.
			// We wire the same document-change signal the OnlyOffice sibling uses:
			// onDocumentStateChange marks the document as changed once the editor has settled, so
			// endEditSession/emitEventOnClosed report a truthful `documentWasChanged` (it drives the
			// c_disk.js "document is being saved" balloon and its `vibeoffice` pull "saved" toast).
			// P4 history wiring (onRequestHistory*, gated by `historyEnabled`) lands here later.
			this.#documentServerEvents = {
				onAppReady: this.#handleNativeAppReady.bind(this),
				onDocumentReady: this.#handleNativeDocumentReady.bind(this),
				onInfo: this.#handleNativeInfo.bind(this),
				onDocumentStateChange: this.#handleDocumentStateChange.bind(this)
			};
			if (headerComposition !== null && headerComposition.elements.includes(disk_documentHeader.HeaderElement.Access) && Number.isInteger(headerComposition.object.id) && headerComposition.object.id > 0 && ACCESS_CONTROL_TYPES.includes(headerComposition.access.controlType)) {
				this.#documentServerEvents.onRequestSharingSettings = () => disk_documentHeader.openAccess(headerComposition);
			}
			if (headerComposition !== null && headerComposition.elements.includes(disk_documentHeader.HeaderElement.Rename)) {
				this.#documentServerEvents.onRequestRename = event => {
					void this.#handleRequestRename(event, headerComposition);
				};
			}

			// The declaration itself is what offers the transition: the engine draws the button of editing
			// in a viewing by the sole fact the handler is there, so the address the server gave for this
			// opening is the whole condition - no right of its own is decided here.
			if (main_core.Type.isStringFilled(this.linkToEdit)) {
				this.#documentServerEvents.onRequestEditRights = () => {
					void this.#handleRequestEditRights(headerComposition);
				};
			}
			this.loadDiskExtensionInTopWindow();
			if (this.isEditMode()) {
				this.#closeParentViewer();
			}
			this.bindEvents();
			this.#initPull();
			if (options.initialNotice === true) {
				this.#notify(this.#text('openingNotice', ''));
			}
			this.#openAfterRecoveryNotice();
		}
		#openAfterRecoveryNotice() {
			const recoveryNotice = RecoveryNotice.mount({
				container: this.targetNode?.parentElement || document.body,
				context: this.#recoveryNoticeContext(),
				mode: this.isEditMode() ? 'loading' : 'view',
				allowBootstrap: false
			});
			this.#unsubscribers.push(recoveryNotice.dispose);
			this.#completeRecoveryNotice = recoveryNotice.complete;
			if (recoveryNotice.blocked) {
				this.#terminalOutcome = true;
				return;
			}
			this.#showFirstLoadLoader();
			void this.#createEditor();
		}
		#showFirstLoadLoader() {
			if (this.#destroyed || this.#closed || this.#terminalOutcome || this.#caughtDocumentReady !== null || !this.targetNode) {
				return;
			}
			if (this.#firstLoadLoader === null) {
				this.#firstLoadLoader = new main_loader.Loader({
					target: this.targetNode
				});
				this.#firstLoadLoader.layout.dataset.testid = 'disk-vibeoffice-first-load-loader';
				this.#firstLoadLoader.layout.setAttribute('aria-hidden', 'true');
			}
			const wasHidden = !this.#firstLoadLoader.isShown();
			this.targetNode.setAttribute('aria-busy', 'true');
			void this.#firstLoadLoader.show().catch(() => {
				if (!this.#firstLoadLoader?.isShown()) {
					this.targetNode?.removeAttribute('aria-busy');
				}
			});
			if (wasHidden) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('JS_CORE_LOADING'));
			}
		}
		#hideFirstLoadLoader() {
			if (this.#firstLoadLoader === null) {
				return;
			}
			void this.#firstLoadLoader.hide().catch(() => {});
			this.targetNode?.removeAttribute('aria-busy');
		}
		#handleNativeAppReady() {
			if (this.#isActive()) {
				this.#hideFirstLoadLoader();
			}
		}
		async #createEditor() {
			const apiJsFailed = this.#observeApiJsFallback();
			const lifecycleToken = this.#lifecycleGeneration;
			const context = firstLoadContext(this.#operationDeadline, performance.now());
			if (context === null) {
				const expired = expiredOperationError();
				this.#reportCreateFailure(expired);
				this.#handleError(expired);
				return;
			}
			const createEditor = Vibeoffice.#helper?.createEditor;
			if (!main_core.Type.isFunction(createEditor)) {
				// The vendored helper UMD must have run (index.js side-effect import). If it did not,
				// the editor can never be created — surface the terminal reaction rather than only
				// logging, so the class keeps its "never fails silently" contract.
				if (this.#isCurrent(lifecycleToken)) {
					this.#reportCreateFailure({
						code: 'editor-create-failed'
					});
					this.#handleError({
						code: 'editor-create-failed'
					});
				}
				return;
			}
			let sessionEventsEditor = null;
			const diagnosticHandlers = this.#createFirstLoadDiagnosticHandlers(lifecycleToken);
			try {
				const creation = createEditor({
					element: this.elementId,
					openConfig: this.openConfig,
					earlyTransportReconciliation: this.#earlyTransportReconciliation,
					documentServerEvents: this.#documentServerEvents,
					onSessionEventsState: (snapshot, control) => {
						this.#handleSessionEventsState(snapshot, control, lifecycleToken, sessionEventsEditor);
					},
					onDiagnosticSummary: summary => {
						if (this.#isCurrent(lifecycleToken)) {
							this.#reportDiagnosticSummary(summary);
						}
					},
					onFirstLoadDiagnostic: diagnosticHandlers.onDiagnostic,
					onFirstLoadProgress: progress => {
						if (this.#isCurrent(lifecycleToken)) {
							diagnosticHandlers.onProgress(progress);
							if (Number.isInteger(progress?.attempt) && progress.attempt > this.#firstLoadAttempt) {
								this.#firstLoadAttempt = progress.attempt;
								if (progress.attempt > 1) {
									this.#showFirstLoadLoader();
								}
							}
							if (this.#waitingCode === 'loading_no_signal' && (progress?.userActionRequired === true || progress?.waitCode !== 'loading_no_signal')) {
								this.#closeWaiting();
							}
							this.#handleWaiting({
								code: progress?.waitCode,
								stage: progress?.stage,
								attempt: progress?.attempt
							});
						}
					},
					signal: this.#firstLoadController.signal,
					firstLoadContext: context
				});
				// Help metadata can load while the helper creates the editor.
				void this.#initializeHelpdesk();
				const editor = await creation;
				if (!this.#isCurrent(lifecycleToken)) {
					editor.destroy();
					return;
				}
				this.editor = editor;
				sessionEventsEditor = editor;
				this.#handleSessionEventsState(editor.sessionEvents, null, lifecycleToken, editor);
				void this.#initializeDesktop();
				// Initial onDocumentReady may precede the resolution of createEditor.
				this.#applyEditRefusal();
				void this.#applyCurrentUserAvatar();
			} catch (error) {
				if (!this.#isCurrent(lifecycleToken)) {
					return;
				}

				// Initial creation failed; surface the reaction without masking diagnostics.
				console.error('[vibeoffice] createEditor failed', error);
				const observedError = apiJsFailed() && !main_core.Type.isStringFilled(error?.code) ? {
					...error,
					code: 'api-js-load-failed'
				} : error;
				this.#reportCreateFailure(observedError);
				this.#handleError(observedError);
				return;
			}
			this.#subscribeFacadeEvents(lifecycleToken);
			if (this.isEditMode()) {
				this.registerTimerToTrackWork();
			}
		}
		#createFirstLoadDiagnosticHandlers(lifecycleToken) {
			const diagnosticStartedAt = performance.now();
			let diagnosticProgress = null;
			let pendingNoSignalDiagnostic = null;
			const reportObservation = snapshot => {
				void this.#failureReporter.report({
					failureSource: 'create',
					outcome: 'observed',
					diagnostics: snapshot,
					stage: diagnosticProgress?.stage ?? snapshot?.lastFailure?.stage ?? 'unknown',
					attempt: diagnosticProgress?.attempt,
					elapsedMs: performance.now() - diagnosticStartedAt
				});
			};
			return {
				onDiagnostic: snapshot => {
					if (this.#isCurrent(lifecycleToken)) {
						if (snapshot?.trigger === 'no_signal') {
							pendingNoSignalDiagnostic = snapshot;
						} else {
							reportObservation(snapshot);
						}
					}
				},
				onProgress: progress => {
					diagnosticProgress = progress;
					if (pendingNoSignalDiagnostic !== null && progress?.waitCode === 'loading_no_signal') {
						reportObservation(pendingNoSignalDiagnostic);
						pendingNoSignalDiagnostic = null;
					}
				}
			};
		}
		#handleSessionEventsState(snapshot, control, lifecycleToken, editor) {
			if (!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed || this.#sessionEventsTerminated || this.editor !== editor || !isSessionEventsState(snapshot) || !main_core.Type.isFunction(control?.retry) && !main_core.Type.isFunction(editor?.retrySessionEvents) || this.#sessionEventsState !== null && snapshot.revision <= this.#sessionEventsState.revision) {
				return;
			}
			this.#sessionEventsState = snapshot;
			if (main_core.Type.isFunction(control?.retry)) {
				this.#sessionEventsControl = control;
			}
			if (['stopped', 'connected', 'closed'].includes(snapshot.status)) {
				this.#sessionEventsRetryPending = false;
			}
			if (snapshot.status === 'closed') {
				this.#clearSessionEvents();
			} else {
				this.#updateSessionEventsNotice(lifecycleToken);
			}
		}
		#retrySessionEvents(lifecycleToken) {
			if (!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed || this.#sessionEventsState?.status !== 'stopped' || this.#sessionEventsRetryPending) {
				return;
			}
			const editor = this.editor;
			const control = this.#sessionEventsControl;
			if (!main_core.Type.isFunction(editor?.retrySessionEvents) && !(editor === null && main_core.Type.isFunction(control?.retry))) {
				return;
			}
			this.#sessionEventsRetryPending = true;
			this.#updateSessionEventsNotice(lifecycleToken);
			const finish = () => {
				if (this.#isCurrent(lifecycleToken) && this.editor === editor) {
					this.#sessionEventsRetryPending = false;
					this.#updateSessionEventsNotice(lifecycleToken);
				}
			};
			try {
				const retry = editor === null ? control.retry() : editor.retrySessionEvents();
				Promise.resolve(retry).then(finish, finish);
			} catch {
				finish();
			}
		}
		#updateSessionEventsNotice(lifecycleToken) {
			if (!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed || this.#sessionEventsTerminated) {
				return;
			}
			const status = this.#sessionEventsState?.status;
			if (status === 'connected') {
				const wasVisible = this.#sessionEventsBalloon !== null;
				this.#closeSessionEventsNotice();
				if (wasVisible) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EVENTS_RESTORED_ARIA') || '', 'polite');
				}
				return;
			}
			if (status === 'closed' || status !== 'stopped' && this.#sessionEventsBalloon === null) {
				return;
			}
			const busy = status !== 'stopped' || this.#sessionEventsRetryPending;
			const visibleStatus = busy ? 'busy' : 'stopped';
			if (this.#sessionEventsBalloon === null) {
				const center = BX.UI?.Notification?.Center;
				if (!main_core.Type.isFunction(center?.notify)) {
					return;
				}
				this.#sessionEventsMessage = main_core.Tag.render`<span></span>`;
				this.#sessionEventsBalloon = center.notify({
					id: SESSION_EVENTS_BALLOON_ID,
					testId: SESSION_EVENTS_BALLOON_ID,
					content: this.#sessionEventsMessage,
					autoHide: false,
					closeButton: false,
					autofocus: false,
					announce: false,
					actions: [{
						id: SESSION_EVENTS_ACTION_ID,
						testId: SESSION_EVENTS_ACTION_ID,
						title: main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EVENTS_RETRY') || '',
						events: {
							click: () => this.#retrySessionEvents(lifecycleToken)
						}
					}]
				}) ?? center.getBalloonById?.(SESSION_EVENTS_BALLOON_ID) ?? null;
			}
			const container = this.#sessionEventsBalloon?.getContainer?.();
			const action = this.#sessionEventsBalloon?.getAction?.(SESSION_EVENTS_ACTION_ID)?.getContainer?.();
			if (!container || !action) {
				return;
			}
			this.#sessionEventsMessage.textContent = main_core.Loc.getMessage(busy ? 'DISK_EDITOR_VIBEOFFICE_EVENTS_RETRYING' : 'DISK_EDITOR_VIBEOFFICE_EVENTS_STOPPED') || '';
			action.setAttribute('aria-label', main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EVENTS_RETRY_ARIA') || '');
			action.setAttribute('aria-disabled', String(busy));
			this.#bindSessionEventsEscape(container);
			if (visibleStatus !== this.#sessionEventsVisibleStatus) {
				this.#sessionEventsVisibleStatus = visibleStatus;
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(busy ? 'DISK_EDITOR_VIBEOFFICE_EVENTS_BUSY_ARIA' : 'DISK_EDITOR_VIBEOFFICE_EVENTS_STOPPED_ARIA') || '', 'polite');
			}
		}
		#bindSessionEventsEscape(container) {
			if (container === this.#sessionEventsContainer) {
				return;
			}
			this.#unbindSessionEventsEscape();
			this.#sessionEventsContainer = container;
			this.#sessionEventsEscapeHandler = event => {
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					this.#focusSessionEventsEditor();
				}
			};
			container.addEventListener('keydown', this.#sessionEventsEscapeHandler, true);
		}
		#unbindSessionEventsEscape() {
			if (this.#sessionEventsContainer !== null && this.#sessionEventsEscapeHandler !== null) {
				this.#sessionEventsContainer.removeEventListener('keydown', this.#sessionEventsEscapeHandler, true);
			}
			this.#sessionEventsContainer = null;
			this.#sessionEventsEscapeHandler = null;
		}
		#focusSessionEventsEditor() {
			const frame = this.targetNode?.querySelector('iframe');
			const node = frame?.isConnected ? frame : this.editorNode;
			if (node?.isConnected) {
				if (!node.hasAttribute('tabindex') && node.tabIndex < 0) {
					node.setAttribute('tabindex', '-1');
				}
				node.focus({
					preventScroll: true
				});
			}
		}
		#closeSessionEventsNotice() {
			const container = this.#sessionEventsContainer;
			if (container?.contains(container.ownerDocument.activeElement)) {
				this.#focusSessionEventsEditor();
			}
			this.#unbindSessionEventsEscape();
			this.#sessionEventsBalloon?.close();
			this.#sessionEventsBalloon = null;
			this.#sessionEventsMessage = null;
			this.#sessionEventsVisibleStatus = null;
		}
		#clearSessionEvents() {
			this.#sessionEventsTerminated = true;
			this.#sessionEventsControl = null;
			this.#sessionEventsRetryPending = false;
			this.#closeSessionEventsNotice();
		}
		#initializeHelpdesk() {
			if (!this.#isActive()) {
				return Promise.resolve();
			}
			if (this.#helpdeskState?.id !== this.documentSession.id || this.#helpdeskState?.hash !== this.documentSession.hash) {
				this.#helpdeskState = {
					id: this.documentSession.id,
					hash: this.documentSession.hash,
					initialized: false,
					promise: null
				};
			}
			const state = this.#helpdeskState;
			if (state.initialized || state.promise) {
				return state.promise ?? Promise.resolve();
			}
			const lifecycleToken = this.#lifecycleGeneration;
			const isCurrent = () => this.#isCurrent(lifecycleToken) && this.#helpdeskState === state && this.documentSession.id === state.id && this.documentSession.hash === state.hash;
			state.promise = initializeHelpdesk({
				id: state.id,
				hash: state.hash
			}, isCurrent).then(initialized => {
				if (isCurrent()) {
					state.initialized = initialized;
				}
			}).catch(() => {
				if (isCurrent()) {
					this.#notifyOptionalFailure('helpdesk');
				}
			}).finally(() => {
				state.promise = null;
			});
			return state.promise;
		}
		#initializeDesktop() {
			if (!this.#isActive() || this.editor === null || this.#desktopInitialized) {
				return Promise.resolve();
			}
			if (this.#desktopPromise) {
				if (this.#desktopPendingSession?.id !== this.documentSession.id || this.#desktopPendingSession?.hash !== this.documentSession.hash) {
					this.#desktopRetryRequested = true;
				}
				return this.#desktopPromise;
			}
			const lifecycleToken = this.#lifecycleGeneration;
			this.#desktopPendingSession = {
				id: this.documentSession.id,
				hash: this.documentSession.hash
			};
			this.#desktopRetryRequested = false;
			this.#desktopPromise = this.#loadDesktopExtension().then(() => {
				if (this.#isCurrent(lifecycleToken)) {
					this.#desktopInitialized = true;
				}
			}).catch(() => {
				if (this.#isCurrent(lifecycleToken)) {
					this.#notifyOptionalFailure('desktop');
				}
			}).finally(() => {
				this.#desktopPromise = null;
				const retry = this.#desktopRetryRequested && !this.#desktopInitialized;
				this.#desktopPendingSession = null;
				this.#desktopRetryRequested = false;
				if (retry && this.#isActive()) {
					// Preserve the new session's ready trigger when its shared pending attempt failed.
					void this.#initializeDesktop();
				}
			});
			return this.#desktopPromise;
		}
		async #loadDesktopExtension() {
			let ownerBx = null;
			try {
				ownerBx = window.top?.BX;
			} catch {
				// A standalone shell or an inaccessible parent can load the resources in its own window.
			}
			if (main_core.Type.isFunction(ownerBx?.loadExt)) {
				await ownerBx.loadExt('disk.document');
			} else {
				await main_core.Runtime.loadExtension('disk.document');
			}
		}
		#notifyOptionalFailure(feature) {
			if (!this.#optionalFailuresNotified.has(feature)) {
				this.#optionalFailuresNotified.add(feature);
				this.#notify(main_core.Loc.getMessage('DISK_JS_STATUS_ACTION_ERROR') || '');
			}
		}
		#observeApiJsFallback() {
			const script = document.getElementById('vibeoffice-ds-api-js');
			if (!(script instanceof HTMLScriptElement) || !main_core.Type.isStringFilled(this.openConfig?.urls?.api_js)) {
				return () => false;
			}
			try {
				if (script.src !== new URL(this.openConfig.urls.api_js, document.baseURI).href) {
					return () => false;
				}
			} catch {
				return () => false;
			}
			let failed = script.dataset.vibeofficeApiJsError === 'true';
			const onError = () => {
				failed = true;
			};
			main_core.Event.bind(script, 'error', onError);
			this.#unsubscribers.push(() => main_core.Event.unbind(script, 'error', onError));
			if (failed) {
				// A failed early tag has no pending error for the helper to observe.
				script.remove();
			}
			return () => failed;
		}
		#reportCreateFailure(error) {
			const diagnostic = error?.diagnostic;
			const diagnostics = error?.diagnostics;
			if (this.#createSummaryReceived || this.#firstLoadController.signal.aborted || error?.name === 'AbortError' || error?.code === 'cancelled' || diagnostic?.terminal === false || diagnostics?.terminal === false || diagnostic?.finalReason === 'cancelled' || diagnostic?.refreshOutcome === 'cancelled') {
				return;
			}
			const code = error?.code ?? 'editor-create-failed';
			const finalReason = diagnostic?.finalReason ?? code;
			const details = diagnostics?.recoveryFailure ?? diagnostics?.initialFailure;
			void this.#failureReporter.report({
				failureSource: 'create',
				outcome: 'failed',
				retryCount: null,
				code,
				stage: diagnostic?.stage ?? diagnostics?.stage,
				attempt: diagnostic?.attempt ?? diagnostics?.attempt,
				engineCode: diagnostic?.engineCode ?? details?.engineCode,
				engineErrorOrigin: diagnostic?.engineErrorOrigin,
				loadAttemptId: diagnostic?.loadAttemptId,
				httpStatus: details?.code === finalReason ? details?.httpStatus : null,
				responseCode: details?.code === finalReason ? details?.responseCode : undefined,
				retryAfterPresent: details?.code === finalReason ? details?.retryAfterPresent : undefined,
				requestTraceId: details?.code === finalReason ? details?.requestTraceId : undefined,
				requestSpanId: details?.code === finalReason ? details?.requestSpanId : undefined,
				lastHttpStatus: details?.code === finalReason ? details?.lastHttpStatus : undefined,
				elapsedMs: diagnostic?.elapsedMs,
				diagnostics: diagnostics?.firstLoad,
				finalReason,
				refreshOutcome: diagnostic?.refreshOutcome
			});
		}
		#reportDiagnosticSummary(summary) {
			const {
				source,
				outcome,
				reasons
			} = summary ?? {};
			if (!['create', 'recovery'].includes(source) || !['failed', 'recovered', 'data-loss', 'data-loss-risk'].includes(outcome) || !Array.isArray(reasons) || reasons.length === 0) {
				return;
			}
			this.#summaryRevision += 1;
			if (source === 'create') {
				this.#createSummaryReceived = true;
			} else {
				this.#summaryBeforeFailover = true;
				queueMicrotask(() => {
					this.#summaryBeforeFailover = false;
				});
			}
			const completedReasons = outcome === 'recovered' ? reasons.slice(0, 10) : reasons.slice(0, 1);
			for (const reason of completedReasons) {
				void this.#failureReporter.report({
					failureSource: source,
					outcome,
					retryCount: summary.retry_count,
					diagnostics: summary.firstLoad,
					code: reason?.code,
					stage: reason?.stage,
					attempt: reason?.attempt,
					engineCode: reason?.engineCode,
					engineErrorOrigin: reason?.engineErrorOrigin,
					loadAttemptId: reason?.loadAttemptId,
					httpStatus: reason?.httpStatus,
					responseCode: reason?.responseCode,
					retryAfterPresent: reason?.retryAfterPresent,
					requestTraceId: reason?.requestTraceId,
					requestSpanId: reason?.requestSpanId,
					lastHttpStatus: reason?.lastHttpStatus,
					helperVersion: summary.helperVersion,
					platformDocId: summary.docId,
					platformSessionId: summary.sessionId,
					elapsedMs: reason?.elapsedMs,
					finalReason: reason?.finalReason,
					refreshOutcome: reason?.refreshOutcome,
					riskReason: summary.reopenRisk?.riskReason,
					recoveryTrigger: summary.reopenRisk?.trigger,
					reopenReason: summary.reopenRisk?.reason,
					previousEditorKey: summary.reopenRisk?.previousEditorKey,
					editorKey: summary.reopenRisk?.editorKey,
					unsavedChanges: summary.reopenRisk?.unsavedChanges,
					disconnected: summary.reopenRisk?.disconnected,
					offline: summary.reopenRisk?.offline
				});
			}
		}
		#observeFacadeError(error, editor, lifecycleToken) {
			const pending = {
				error,
				paired: false
			};
			this.#pendingFacadeError = pending;
			queueMicrotask(() => {
				if (this.#pendingFacadeError !== pending || !this.#isCurrentEditor(editor, lifecycleToken)) {
					return;
				}
				this.#pendingFacadeError = null;
				if (!pending.paired && this.#caughtDocumentReady !== null && error?.code === 'ds-error' && this.#engineCode(error) !== -18) {
					void this.#failureReporter.report({
						failureSource: 'runtime',
						outcome: 'failed',
						code: 'ds-error',
						stage: 'runtime',
						engineCode: this.#engineCode(error),
						finalReason: 'ds-error'
					});
				}
			});
		}
		#observeFailover(event, editor, lifecycleToken) {
			const pending = this.#pendingFacadeError;
			if (pending !== null && (event?.trigger === 'engine-disconnect' || event?.recovered === false && ['session-refresh', 'hello-mismatch', 'ds-request'].includes(event?.trigger))) {
				pending.paired = true;
			}
			if (event?.trigger !== 'engine-disconnect') {
				return;
			}
			const summaryRevision = this.#summaryRevision;
			const hasSummary = this.#summaryBeforeFailover;
			queueMicrotask(() => {
				if (!this.#isCurrentEditor(editor, lifecycleToken) || hasSummary || this.#summaryRevision !== summaryRevision) {
					return;
				}
				if (event.recovered === true && event.outcome === 'reopened_unsaved_lost') {
					void this.#failureReporter.report({
						failureSource: 'recovery',
						outcome: 'data-loss',
						code: 'reopened-unsaved-lost',
						stage: 'recovery',
						engineCode: event?.diagnostic?.engineCode,
						finalReason: 'reopened-unsaved-lost'
					});
				} else if (event.recovered === true) {
					void this.#failureReporter.report({
						failureSource: 'recovery',
						outcome: 'recovered',
						code: 'ds-error',
						stage: 'recovery',
						engineCode: -18,
						finalReason: 'ds-error'
					});
				} else if (pending?.error?.code) {
					void this.#failureReporter.report({
						failureSource: 'recovery',
						outcome: 'failed',
						code: pending.error.code,
						stage: 'recovery',
						engineCode: -18,
						httpStatus: pending.error?.cause?.httpStatus,
						finalReason: pending.error.code
					});
				}
			});
		}
		#engineCode(error) {
			const candidates = [error?.cause?.engineCode, error?.cause?.data?.errorCode, error?.cause?.errorCode];
			return candidates.find(candidate => Number.isInteger(candidate)) ?? null;
		}
		#subscribeFacadeEvents(lifecycleToken) {
			const editor = this.editor;
			if (!editor || !this.#isCurrent(lifecycleToken)) {
				return;
			}
			const handlers = {
				failover: event => {
					if (this.#isCurrentEditor(editor, lifecycleToken)) {
						this.#observeFailover(event, editor, lifecycleToken);
						this.handleFailover(event);
					}
				},
				sessionClosed: (reason, details) => {
					if (this.#isCurrentEditor(editor, lifecycleToken)) {
						this.handleSessionClosed(reason, details);
					}
				},
				error: error => {
					if (this.#isCurrentEditor(editor, lifecycleToken)) {
						this.#observeFacadeError(error, editor, lifecycleToken);
						this.#handleError(error);
					}
				},
				waiting: event => {
					if (this.#isCurrentEditor(editor, lifecycleToken)) {
						this.#handleWaiting(event);
					}
				},
				editingUnavailable: event => {
					if (this.#isCurrentEditor(editor, lifecycleToken)) {
						this.#handleEditingUnavailable(event);
					}
				},
				editingRestored: event => {
					if (this.#isCurrentEditor(editor, lifecycleToken)) {
						this.#handleEditingRestored(event);
					}
				}
			};
			HELPER_EVENTS.forEach(event => {
				const off = editor.on(event, handlers[event]);
				if (main_core.Type.isFunction(off)) {
					this.#unsubscribers.push(off);
				}
			});
		}
		#handleUnsavedReopen(event, messageKey = 'DISK_EDITOR_VIBEOFFICE_REOPENED_UNSAVED_LOST') {
			const transitionId = main_core.Type.isStringFilled(event?.editorKey) ? `${this.documentSession?.id}:${event.editorKey}` : null;
			if (transitionId !== null && this.#notifiedUnsavedReopens.has(transitionId)) {
				return;
			}
			if (transitionId !== null) {
				this.#notifiedUnsavedReopens.add(transitionId);
				if (this.#notifiedUnsavedReopens.size > 64) {
					this.#notifiedUnsavedReopens.delete(this.#notifiedUnsavedReopens.values().next().value);
				}
			}
			this.#notify(main_core.Loc.getMessage(messageKey));
		}
		#handleWaiting(event) {
			if (event?.code !== 'saving' && event?.code !== 'loading_no_signal') {
				return;
			}
			const unsavedChanges = event.code === 'saving' && event.unsavedChanges === true;
			const messageId = event.code === 'saving' ? 'DISK_EDITOR_VIBEOFFICE_WAITING_SAVING' : 'DISK_EDITOR_VIBEOFFICE_WAITING_LOADING_NO_SIGNAL';
			const message = [main_core.Loc.getMessage(messageId), unsavedChanges ? main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_UNSAVED_CHANGES') : null].filter(Boolean).join(' ');
			if (this.#waitingCode === event.code) {
				if (this.#waitingUnsavedChanges !== unsavedChanges) {
					this.#waitingUnsavedChanges = unsavedChanges;
					this.#waitingBox?.setMessage(message);
					if (this.#waitingFallback) {
						this.#waitingFallback.querySelector('p').textContent = message;
					}
				}
				return;
			}
			this.#closeWaiting();
			this.#waitingCode = event.code;
			this.#waitingUnsavedChanges = unsavedChanges;
			const MessageBox = BX.UI?.Dialogs?.MessageBox;
			if (!main_core.Type.isFunction(MessageBox?.create)) {
				const dialog = document.createElement('dialog');
				const description = document.createElement('p');
				const cancel = document.createElement('button');
				description.textContent = message;
				cancel.type = 'button';
				cancel.textContent = main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_CANCEL') || '';
				dialog.append(description, cancel);
				document.body.append(dialog);
				main_core.Event.bind(cancel, 'click', () => this.handleClose());
				main_core.Event.bind(dialog, 'cancel', cancelEvent => {
					cancelEvent.preventDefault();
					this.handleClose();
				});
				dialog.showModal();
				this.#waitingFallback = dialog;
				return;
			}
			this.#waitingBox = MessageBox.create({
				message,
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK,
				okCaption: main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_CANCEL'),
				onOk: () => {
					this.#closeWaiting();
					this.handleClose();
				},
				popupOptions: {
					events: {
						onPopupClose: () => {
							if (this.#waitingBox !== null) {
								this.handleClose();
							}
						}
					}
				}
			});
			this.#waitingBox.show();
		}
		#closeWaiting() {
			this.#waitingCode = null;
			this.#waitingUnsavedChanges = false;
			const waitingBox = this.#waitingBox;
			this.#waitingBox = null;
			waitingBox?.close();
			this.#waitingFallback?.remove();
			this.#waitingFallback = null;
		}

		// region [P2.T2] facade event reactions ----------------------------------------------

		#handleEditingUnavailable(event) {
			if (event?.reason === 'no_capacity') {
				this.#enterEditingUnavailable(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_ERR_NO_CAPACITY') || '');
			}
		}
		#enterEditingUnavailable(message) {
			if (this.#editingUnavailable) {
				return;
			}
			this.#editingUnavailable = true;
			this.#completeRecoveryNotice?.('view');
			this.#showEditingUnavailableBalloon(message);
			this.#stopTrackWorkTimer();
			this.#releaseEditSlotInPlace();
		}

		// `Center.notify()` answers with a balloon only when it creates one: a balloon registered under
		// the same id is reused and the answer is `undefined`, and the registration is dropped only by
		// `onClose`, at the end of the closing animation. A new unavailability arriving inside that
		// window would otherwise lose the handle and leave the banner of `autoHide: false` on the page
		// for good, so the handle of the reused balloon is taken from the manager.
		// An empty phrase shows nothing at all (parity with `#notify`): a blank banner nothing ever
		// hides is worse than no banner.
		#showEditingUnavailableBalloon(message) {
			if (!main_core.Type.isStringFilled(message)) {
				return;
			}
			const center = BX.UI?.Notification?.Center;
			const content = main_core.Tag.render`
			<span data-testid="${EDITING_UNAVAILABLE_BALLOON_ID}">${main_core.Text.encode(message)}</span>
		`;
			this.#editingUnavailableBalloon = center?.notify({
				content,
				autoHide: false,
				id: EDITING_UNAVAILABLE_BALLOON_ID
			}) ?? center?.getBalloonById?.(EDITING_UNAVAILABLE_BALLOON_ID) ?? null;
			ui_a11y.LiveAnnouncer.announce(main_core.Text.decode(message), 'assertive');
		}
		#releaseEditSlotInPlace() {
			if (!this.isEditMode()) {
				return;
			}
			try {
				// The call answers with a promise: a refused ajax (403, no network, a session already
				// finished) arrives as a rejection, and only a handler of its own keeps it from
				// escaping as an unhandled one with nothing logged.
				this.#endEditSession(false).catch(error => {
					console.error('[vibeoffice] endEditSession failed', error);
				});
			} catch (error) {
				console.error('[vibeoffice] endEditSession failed', error);
			}
		}

		/**
		 * Ends the server session through the host window — the path shared with the OnlyOffice shell
		 * (@see BX.Disk.endEditSession in c_disk.js).
		 *
		 * On the first load that extension may still be on its way: `loadDiskExtensionInTopWindow()`
		 * pulls it asynchronously from the constructor, and the capacity reactions now run that early.
		 * A call lost to the missing facade would leave the slot busy until its TTL — exactly what is
		 * being fixed here — so it waits for the extension and, if it never arrives, addresses the
		 * action of this very page instead.
		 */
		#endEditSession(documentWasChanged) {
			const session = {
				id: this.documentSession.id,
				hash: this.documentSession.hash,
				documentWasChanged
			};
			if (main_core.Type.isFunction(main_core.Reflection.getClass('window.top.BX.Disk.endEditSession'))) {
				return Promise.resolve(top.BX.Disk.endEditSession(session));
			}
			return Promise.resolve(this.#diskExtensionInTopWindow).then(() => {
				if (main_core.Type.isFunction(main_core.Reflection.getClass('window.top.BX.Disk.endEditSession'))) {
					return top.BX.Disk.endEditSession(session);
				}
				return main_core.ajax.runAction(END_SESSION_ACTION, {
					json: {
						sessionId: session.id,
						documentSessionHash: session.hash
					}
				});
			});
		}
		#handleEditingRestored(event) {
			if (event?.reason === 'no_capacity' && this.#editingUnavailable) {
				this.#exitEditingUnavailable();
			}
		}
		#exitEditingUnavailable() {
			this.#editingUnavailableBalloon?.close();
			this.#editingUnavailableBalloon = null;
			this.#editingUnavailable = false;
			if (this.isEditMode()) {
				this.#trackWork();
				this.registerTimerToTrackWork();
			}
		}
		handleFailover(event) {
			if (!this.#isActive()) {
				return;
			}

			// The helper already attempted (and possibly completed) recovery on its own. The
			// wrapper only reflects the outcome in the UI — it never touches the platform session.
			if (event && event.recovered === true) {
				this.#closeWaiting();
				if (event.outcome === 'reopened_ds_session_lost') {
					this.#handleUnsavedReopen(event, 'DISK_EDITOR_VIBEOFFICE_REOPENED_DS_SESSION_LOST');
					return;
				}
				if (event.outcome === 'reopened_unsaved_lost') {
					this.#handleUnsavedReopen(event);
					return;
				}
				this.#notify(this.#text('failoverRecovered', 'DISK_EDITOR_VIBEOFFICE_FAILOVER_RECOVERED'), 'success');
				return;
			}
			this.#closeWaiting();

			// A failed recovery is emitted by the helper as error(...) immediately followed by
			// failover({recovered:false}) for the SAME event (helper.umd.cjs cycle()), so #handleError
			// has already surfaced it (terminal messagebox or transient toast). Skip this toast when an
			// error was just shown so the user sees one message, not two. With no preceding error we
			// still notify — never fail silently.
			if (this.#lastErrorNotifiedAt !== null && Date.now() - this.#lastErrorNotifiedAt < FAILOVER_ERROR_DEDUP_WINDOW_MS) {
				return;
			}
			this.#notify(this.#text('failoverFailed', 'DISK_EDITOR_VIBEOFFICE_FAILOVER_FAILED'));
		}
		handleSessionClosed(reason, details = null) {
			if (!this.#isActive() || this.#savedRecovery?.transportRecovery && (reason === 'ended' || reason === SESSION_CLOSED_SAVED)) {
				return;
			}
			this.#clearSessionEvents();
			this.#closeWaiting();
			const isGuestUser = Number(this.context.currentUser?.id) < 0;
			switch (reason) {
				case 'ended':
					if (this.#earlyTransportReconciliation && details?.recoverySource === 'editor-transport') {
						this.#handleEndedSession(details.localChanges !== 'confirmed', true);
					} else {
						this.#handleEndedSession(details?.unsavedChanges !== false);
					}
					break;
				case SESSION_CLOSED_SAVED:
					// DS also uses "saved" to close a placement after a refused save.
					if (this.documentSession?.isStableView === true) {
						this.#viewReloadPending = true;
						this.#reloadViewAfterSave();
						return;
					}
					if (this.#terminalOutcome || this.#savedRecovery !== null || this.#savedRecoveryCancelled) {
						return;
					}
					if (!this.#closed && this.isEditMode() && this.#caughtDocumentReady !== null && !isGuestUser && !this.#manualRestartPending && this.#manualRestartClosePromise === null && !this.#reopening && !this.#navigationIssued) {
						this.#startSavedRecovery();
						return;
					}
					this.emitEventOnSaved();
					this.#waitForSavedThenClose();
					break;
				case SESSION_CLOSED_REVOKED:
					this.#completeRecoveryNotice?.('error');
					this.#terminalOutcome = true;
					this.#cancelSavedRecovery();
					// SDD-frontend: revoked → message + downgrade to view / close.
					this.#notify(this.#text('sessionRevoked', 'DISK_EDITOR_VIBEOFFICE_SESSION_REVOKED'));
					this.#closeSliderOrDowngradeToView();
					break;
				case SESSION_CLOSED_EXPIRED:
					this.#completeRecoveryNotice?.('error');
					this.#terminalOutcome = true;
					this.#cancelSavedRecovery();
					// 401/403 from refresh is folded into 'expired' by the helper; no HTTP-code
					// handling needed on the front. Downgrade like 'revoked' does instead of reloading:
					// the current address may open editing again and take a fresh session slot, while
					// `linkToView` is pinned to viewing. Delayed so the message is seen first.
					this.#notify(this.#text('sessionExpired', 'DISK_EDITOR_VIBEOFFICE_SESSION_EXPIRED'));
					this.#scheduleNavigation(() => this.#downgradeToView());
					break;
			}
		}

		/**
		 * Single point for error reactions. Maps a `VibeOfficeError.code` (helper types.ts:199-207)
		 * onto a localized, user-facing reaction — never a silent failure. Terminal codes raise a
		 * blocking `ui.dialogs.messagebox`; other codes raise a toast. Capacity errors distinguish
		 * first loading from temporary editing unavailability. Unknown codes use a generic terminal message.
		 *
		 * Only the standard UI surfaces (`ui.notification` / `ui.dialogs.messagebox`) are used; no
		 * custom popup class is introduced.
		 */
		#handleError(error) {
			if (this.#ignoreHelperError(error)) {
				return;
			}
			this.#hideFirstLoadLoader();
			this.#closeWaiting();
			const reaction = this.#resolveErrorReaction(error);
			if (reaction.terminal || hasManualHandoff(error)) {
				this.#clearSessionEvents();
				this.#completeRecoveryNotice?.(error?.code === 'no-capacity' ? 'view' : 'error');
			}
			this.#cancelSavedRecoveryOnError(error, reaction);
			const message = main_core.Loc.getMessage(reaction.messageId) || '';

			// Mark that an error was just surfaced so a failover({recovered:false}) fired in the same
			// helper cycle does not double-notify the user (see handleFailover).
			this.#lastErrorNotifiedAt = Date.now();
			if (error?.code === 'save-refused') {
				if (!this.#saveRefusedShown) {
					this.#saveRefusedShown = true;
					this.#showSaveRefused(message);
				}
				return;
			}
			if (error?.code === 'no-capacity') {
				this.#completeRecoveryNotice?.('view');
				if (this.#caughtDocumentReady === null) {
					this.#releaseEditSlotInPlace();
					const messageFirstLoad = main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_NO_CAPACITY_FIRST_LOAD') || '';
					if (!this.#showManualRestart(messageFirstLoad, error)) {
						this.#showErrorMessageBox(messageFirstLoad);
					}
					return;
				}
				this.#enterEditingUnavailable(message);
				return;
			}
			if (reaction.terminal || hasManualHandoff(error)) {
				if (!this.#showManualRestart(message, error)) {
					this.#showErrorMessageBox(message);
				}
			} else {
				this.#notify(message);
			}
		}
		#ignoreHelperError(error) {
			return !this.#isActive() || error?.code === 'sse-degraded' && this.#sessionEventsState !== null || this.#caughtDocumentReady !== null && error?.code === 'ds-error' && this.#engineCode(error) === -18;
		}
		#cancelSavedRecoveryOnError(error, reaction) {
			if (reaction.terminal || hasManualHandoff(error)) {
				this.#terminalOutcome = true;
				this.#cancelSavedRecovery();
			}
		}
		#showSaveRefused(message, reason = null) {
			let refusalMessage = message;
			if (reason !== null) {
				const reasonMessage = main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_SAVE_REFUSED_REASON', {
					'#CODE#': main_core.Text.encode(reason)
				});
				if (main_core.Type.isStringFilled(reasonMessage)) {
					refusalMessage = `${message}<br>${reasonMessage}`;
				}
			}
			const MessageBox = BX.UI?.Dialogs?.MessageBox;
			if (!main_core.Type.isFunction(MessageBox?.create)) {
				this.#showErrorMessageBox(refusalMessage);
				return;
			}
			const lifecycleToken = this.#lifecycleGeneration;
			const box = MessageBox.create({
				message: refusalMessage,
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK,
				popupOptions: {
					events: {
						onPopupClose: () => {
							if (this.#saveRefusedBox === box) {
								this.#saveRefusedBox = null;
							}
						}
					}
				}
			});
			this.#saveRefusedBox = box;
			box.show();
			if (reason === null) {
				void this.#loadSaveRefusalReason(box, message, lifecycleToken);
			}
		}
		async #loadSaveRefusalReason(box, message, lifecycleToken) {
			try {
				const action = this.externalLinkMode ? EXTERNAL_SAVE_REFUSAL_REASON_ACTION : SAVE_REFUSAL_REASON_ACTION;
				const response = await main_core.ajax.runAction(action, {
					data: {
						documentSessionId: this.documentSession.id,
						documentSessionHash: this.documentSession.hash
					}
				});
				const reason = response?.data?.reason;
				if (!this.#isCurrent(lifecycleToken) || this.#saveRefusedBox !== box || !main_core.Type.isStringFilled(reason) || !/^[\d_a-z]+$/.test(reason)) {
					return;
				}
				const reasonMessage = main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_SAVE_REFUSED_REASON', {
					'#CODE#': main_core.Text.encode(reason)
				});
				if (main_core.Type.isStringFilled(reasonMessage) && main_core.Type.isFunction(box.setMessage)) {
					box.setMessage(`${message}<br>${reasonMessage}`);
				}
			} catch {
				// The refusal remains visible when the diagnostic lookup is unavailable.
			}
		}

		// Resolve a `VibeOfficeError` onto its reaction descriptor (code → message + terminal flag).
		// Before the editor exists, verification failures use the first-load launch message.
		#resolveErrorReaction(error) {
			const code = error && main_core.Type.isStringFilled(error.code) ? error.code : null;
			if (this.#caughtDocumentReady === null && this.editor === null && (code === 'session-dead' || code === 'refresh-fetch-failed')) {
				return ERROR_REACTIONS['editor-create-failed'];
			}
			return code && ERROR_REACTIONS[code] ? ERROR_REACTIONS[code] : ERROR_FALLBACK;
		}
		#showManualRestart(message, error) {
			const MessageBox = BX.UI?.Dialogs?.MessageBox;
			if (!(hasManualHandoff(error) || error?.code === 'no-capacity') || this.#caughtDocumentReady !== null || this.#restartTarget === null || this.#firstLoadController.signal.aborted || !main_core.Type.isFunction(MessageBox?.create)) {
				return false;
			}
			if (this.#manualRestartBox !== null) {
				return true;
			}
			this.#hideFirstLoadLoader();
			const lifecycleToken = this.#lifecycleGeneration;
			const target = this.#restartTarget;
			this.#manualRestartPending = true;
			this.#manualRestartBox = MessageBox.create({
				message,
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_OPEN_AGAIN'),
				onOk: (_messageBox, button) => {
					if (!this.#manualRestartPending || !this.#isCurrent(lifecycleToken) || this.#caughtDocumentReady !== null) {
						return false;
					}
					this.#manualRestartPending = false;
					const closeSession = !this.isEditMode() ? Promise.resolve() : error?.code === 'session-dead' ? this.#endEditSession(this.documentWasChanged).catch(() => {}) : this.#endEditSession(this.documentWasChanged);
					this.#manualRestartClosePromise = closeSession.then(() => {
						if (!this.#isCurrent(lifecycleToken)) {
							return;
						}
						const editForm = this.#getShortLinkRestartEditForm();
						this.#navigationIssued = true;
						this.#closed = true;
						this.emitEventOnClosed();
						this.destroy();
						this.#navigateRestart(target, editForm, false);
					}, () => {
						if (!this.#isCurrent(lifecycleToken)) {
							return;
						}
						this.#manualRestartPending = true;
						this.#manualRestartClosePromise = null;
						button?.setDisabled?.(false);
					});
					return false;
				},
				popupOptions: {
					...(error?.code === 'no-capacity' ? {
						ariaLabel: message,
						closeByEsc: true
					} : {}),
					events: {
						onPopupClose: () => {
							this.#manualRestartPending = false;
						}
					}
				}
			});
			this.#manualRestartBox.show();
			return true;
		}
		#closeManualRestart() {
			this.#manualRestartPending = false;
			this.#manualRestartBox?.close();
			this.#manualRestartBox = null;
		}
		#showErrorMessageBox(message) {
			if (!main_core.Type.isStringFilled(message)) {
				return;
			}

			// The page shell (template.php) loads `ui.dialogs.messagebox`; access it via the global,
			// mirroring the `BX.UI.Notification` usage in `#notify`. No custom popup is created.
			const MessageBox = BX.UI?.Dialogs?.MessageBox;
			if (MessageBox && main_core.Type.isFunction(MessageBox.alert)) {
				MessageBox.alert(message);
				return;
			}

			// Last-resort fallback so the failure is never swallowed if the extension is missing.
			this.#notify(message);
		}

		// endregion

		// region [FF-V1] document-change tracking (parity with OnlyOffice handleDocumentStateChange) --

		// Native api.js `onDocumentReady` / `onInfo`: `onInfo` passes through the helper untouched,
		// `onDocumentReady` is wrapped by it and called here after its own handling. They timestamp
		// the moment the editor settled so the load-time / co-editing state changes below are not
		// mistaken for a genuine user edit.
		#handleNativeDocumentReady(event) {
			if (!this.#isActive() || event?.sourceVerified === false) {
				return;
			}
			this.#caughtDocumentReady = Date.now();
			this.#hideFirstLoadLoader();
			if (event && this.isEditMode() && !this.#editingUnavailable) {
				if (event.sourceVerified === true) {
					this.#completeRecoveryNotice?.(this.#nativeViewMode ? 'view' : 'ready');
				} else {
					this.#completeRecoveryNotice?.('legacy-ready');
				}
			}
			this.#closeWaiting();
			this.#closeManualRestart();
			this.#showDocumentName();
			this.#applyEditRefusal();
			void this.#applyCurrentUserAvatar();
			this.#checkViewFreshness();
			void this.#initializeHelpdesk();
			void this.#initializeDesktop();
		}
		#getCurrentEditorUser() {
			const user = this.openConfig?.config?.editorConfig?.user;
			if (!main_core.Type.isStringFilled(user?.id) || !/^[1-9]\d*$/.test(user.id) || user.id !== String(this.context.currentUser?.id) || !main_core.Type.isString(user.name)) {
				return null;
			}
			return {
				id: user.id,
				name: user.name
			};
		}
		async #loadCurrentUserAvatar() {
			try {
				const response = await main_core.ajax.runComponentAction(COMPONENT_NAME, 'getCurrentUserAvatar', {
					mode: 'ajax',
					json: {}
				});
				return response.data;
			} catch {
				return null;
			}
		}
		async #applyCurrentUserAvatar() {
			const lifecycleToken = this.#lifecycleGeneration;
			const editor = this.editor;
			const nativeEditor = editor?.instance;
			const user = this.#getCurrentEditorUser();
			if (!this.#isCurrent(lifecycleToken) || !nativeEditor || !user || !main_core.Type.isFunction(nativeEditor.setUsers) || this.#avatarRecipients.has(nativeEditor)) {
				return;
			}
			this.#currentUserAvatarPromise ??= this.#loadCurrentUserAvatar();
			const avatar = await this.#currentUserAvatarPromise;
			const currentUser = this.#getCurrentEditorUser();
			if (!this.#isCurrentEditor(editor, lifecycleToken) || editor.instance !== nativeEditor || this.#avatarRecipients.has(nativeEditor) || currentUser?.id !== user.id || currentUser?.name !== user.name || avatar?.id !== user.id || !main_core.Type.isStringFilled(avatar.image) || !/^data:image\/(?:png|jpeg|gif|webp);base64,/.test(avatar.image)) {
				return;
			}
			this.#avatarRecipients.add(nativeEditor);
			try {
				nativeEditor.setUsers({
					c: 'info',
					users: [{
						...user,
						image: avatar.image
					}]
				});
			} catch {
				// An optional avatar must not interrupt the document session.
			}
		}

		// The two places the page shows the name of the document, named from one owner so a rename
		// reaches both. The engine builds the iframe itself and leaves it without an accessible name,
		// and the page around it carries no header any more; it REPLACES the placeholder node with that
		// frame, so the search starts at the container around it - the only node of ours that survives
		// the drawing. The title of the page is written by the server once, while the shell is rendered
		// (`SetTitle` with the same stored name), and nothing else refreshes the tab afterwards.
		// Called when the document is ready (again after a failover recreate, which builds a new frame)
		// and after a rename, which is the other moment the name of the document changes.
		#showDocumentName() {
			if (!main_core.Type.isStringFilled(this.object.name)) {
				return;
			}
			const frame = this.targetNode?.querySelector('iframe');
			if (frame) {
				frame.title = this.object.name;
			}
			document.title = this.object.name;
		}
		#handleNativeInfo(event) {
			if (!this.#isActive()) {
				return;
			}
			if (event?.data?.b24TransportState === undefined) {
				this.#caughtInfoEvent = Date.now();
			}
			const mode = event?.data?.mode;
			if (event?.sourceVerified === true && (mode === 'view' || mode === 'edit')) {
				this.#nativeViewMode = mode === 'view';
			}
		}

		// Native api.js `onDocumentStateChange`. Same guard as the OnlyOffice sibling: ignore changes
		// fired before the editor settled or within 500ms of it (load-time echoes, incoming co-editing
		// deltas), then treat any change as a real edit. Once set, `documentWasChanged` makes
		// handleClose → endEditSession create the "document is being saved" balloon in c_disk.js, which
		// the `vibeoffice` pull command later turns into the "saved" toast; emitEventOnClosed also
		// reports the truthful flag to the hosts.
		#handleDocumentStateChange() {
			if (!this.#isActive()) {
				return;
			}
			if (this.#caughtDocumentReady === null || this.#caughtInfoEvent === null) {
				return;
			}
			if (Date.now() - Math.max(this.#caughtDocumentReady, this.#caughtInfoEvent) < 500) {
				return;
			}
			this.documentWasChanged = true;
		}

		// endregion

		/**
		 * The rename the editor asks for. The name is sent without the extension - it is appended by the
		 * server, so the entered one is stripped of it here; the server also makes an occupied name unique,
		 * so the name the object carries afterwards is not always the entered one and the person is told
		 * when it differs.
		 *
		 * The server also carries the stored name to the platform, which is what makes the header of the
		 * engine keep it. `editorSynchronized: false` says it did not get there - the engine will fall
		 * back to the name it was opened with on its next redraw - but the object is renamed either way,
		 * so that is not a refusal and nothing is said about it.
		 */
		async #handleRequestRename(event, composition) {
			if (!this.#isActive()) {
				return;
			}
			this.#renameGeneration += 1;
			const renameToken = this.#renameGeneration;
			const enteredName = main_core.Type.isStringFilled(event?.data) ? event.data.trim() : '';
			const newName = toEditableName(enteredName, composition.object.extension);
			const result = await disk_documentHeader.documentHeaderService.rename(this.documentSession.hash, newName);
			if (!this.#isLastRename(renameToken)) {
				return;
			}
			if (!result.success) {
				// The codes of the action are localized by the server; the two codes of the service itself
				// (UNEXPECTED, INVALID_RESPONSE) carry no message and are told with our own.
				const refusal = main_core.Type.isStringFilled(result.error.message) ? result.error.message : this.#text('renameFailed', 'DISK_EDITOR_VIBEOFFICE_RENAME_FAILED');
				this.#notify(refusal);
				return;
			}

			// Our own view of the name feeds everything the page names after the document - the frame and
			// the tab (`this.context.object` is the same object, so it follows along).
			if (main_core.Type.isStringFilled(result.data.name)) {
				this.object.name = result.data.name;
				this.#showDocumentName();
			}
			const actualName = toEditableName(result.data.name, composition.object.extension);
			if (actualName === newName) {
				return;
			}
			this.#notify(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_RENAMED_TO', {
				'#NAME#': main_core.Text.encode(actualName)
			}), 'success');
		}

		/**
		 * Reopens the document by the edit address, where the server checks the rights again.
		 */
		async #handleRequestEditRights(composition) {
			if (!this.#isActive() || this.#reopening) {
				return;
			}
			this.#cancelSavedRecovery();
			this.#reopening = true;
			try {
				const outcome = isSamePortalPath(this.linkToEdit) ? await this.#reopenInEditing(composition) : 'unavailable';
				this.#answerTransition(outcome);
			} finally {
				this.#reopening = false;
				this.#reloadViewAfterSave();
			}
		}

		/**
		 * The button of the engine waits until it hears an answer, so every outcome but the leaving of the
		 * page is answered. A refusal of the gate of the limit shows the scenario of the restriction itself,
		 * and repeating the rights over it would name a reason the person does not have.
		 */
		#answerTransition(outcome) {
			if (outcome === 'opened') {
				return;
			}
			const refusal = outcome === 'refused' ? this.#text('editTransitionUnavailable', 'DISK_EDITOR_VIBEOFFICE_EDIT_TRANSITION_UNAVAILABLE') : this.#text('editRightsDenied', 'DISK_EDITOR_VIBEOFFICE_EDIT_RIGHTS_DENIED');
			this.#denyEditingRights(refusal);
		}

		/**
		 * The transition of a short opening: the code once more, the operation and the mode, with the CSRF token
		 * the server asks the transition of an employee for. None for any other opening.
		 */
		#getShortLinkEditForm() {
			if (this.#shortLink === null) {
				return undefined;
			}
			return {
				shortLinkCode: this.#shortLink.code,
				operation: 'modeTransition',
				requestedMode: 'edit',
				sessid: this.#shortLink.sessid
			};
		}
		#getShortLinkRestartEditForm() {
			if (!this.isEditMode() || this.externalLinkMode !== false || !(Number(this.context.currentUser?.id) > 0) || this.#shortLink === null || this.#restartTarget !== this.#shortLink.url) {
				return null;
			}
			return this.#getShortLinkEditForm();
		}
		#navigateRestart(target, editForm, replace = true) {
			if (editForm === null) {
				if (replace) {
					window.location.replace(target);
				} else {
					main_core.Page.redirect(target);
				}
				return;
			}
			if (!isSamePortalPath(target)) {
				return;
			}
			const form = document.createElement('form');
			form.method = 'post';
			form.action = target;
			Object.entries(editForm).forEach(([name, value]) => {
				const input = document.createElement('input');
				input.type = 'hidden';
				input.name = name;
				input.value = value;
				form.append(input);
			});
			document.body.append(form);
			try {
				form.submit();
			} finally {
				form.remove();
			}
		}

		/**
		 * Reports how the transition ended. The leaving of the page is announced by the header, and the answer
		 * of the transition tells the scenario of the restriction of the limit - which speaks to the person on
		 * its own - apart from a transition which was never made at all.
		 */
		async #reopenInEditing(composition) {
			let leaving = false;
			const onLeaving = () => {
				this.#navigationIssued = true;
				this.#cancelSavedRecovery();
				leaving = true;
			};

			// The wait can outlive the shell, so the teardown owns the release of the subscription as well;
			// whichever of the two comes first, the other one finds nothing left to release.
			let released = false;
			const release = () => {
				if (released) {
					return;
				}
				released = true;
				this.#unsubscribers = this.#unsubscribers.filter(off => off !== release);
				main_core_events.EventEmitter.unsubscribe(disk_documentHeader.BeforeStartEditEvent, onLeaving);
			};
			main_core_events.EventEmitter.subscribe(disk_documentHeader.BeforeStartEditEvent, onLeaving);
			this.#unsubscribers.push(release);
			let outcome = 'unavailable';
			try {
				outcome = await disk_documentHeader.startEdit({
					editorCode: disk_documentHeader.ServerChosenEditor,
					editUrl: this.linkToEdit,
					editForm: this.#getShortLinkEditForm(),
					composition,
					// The button of the transition lives inside the engine, so the scenario of the restriction
					// has no control of ours to bind itself to.
					trigger: null,
					// The press is waited out by the gate, and the shell can be taken down in the meantime -
					// a document the person has just closed is not reopened in editing behind their back.
					isStillWanted: () => this.#isActive()
				});
			} catch (error) {
				// A transition broken on its way is a transition not made; the refusal is the answer to it,
				// but the breakage itself never disappears silently.
				console.error('[vibeoffice] startEdit failed', error);
				return 'unavailable';
			} finally {
				release();
			}
			return leaving ? 'opened' : outcome;
		}
		#applyEditRefusal() {
			if (this.#caughtDocumentReady !== null && main_core.Type.isStringFilled(this.#editRefusalMessage)) {
				this.#denyEditingRights(this.#editRefusalMessage);
			}
		}

		// The answer of a refusal belongs to the native editor: the facade of the helper carries its own
		// methods only, and the rest of the api.js surface is reached through the index signature of its type.
		#denyEditingRights(message) {
			const instance = this.editor?.instance;
			const deny = instance?.denyEditingRights;
			if (main_core.Type.isFunction(deny)) {
				deny.call(instance, message);
			}
		}

		// region engine-orthogonal behaviours reused from the OnlyOffice wrapper ---------------

		registerTimerToTrackWork() {
			if (!this.#isActive() || this.#editingUnavailable || this.#trackWorkTimer !== null) {
				return;
			}
			this.#trackWorkTimer = setInterval(this.#trackWork.bind(this), SECONDS_TO_MARK_AS_STILL_WORKING * 1000);
		}
		#stopTrackWorkTimer() {
			if (this.#trackWorkTimer !== null) {
				clearInterval(this.#trackWorkTimer);
				this.#trackWorkTimer = null;
			}
		}
		#trackWork() {
			if (!this.#isActive()) {
				return;
			}

			// Mirrors the OnlyOffice wrapper's keep-alive: ping the component so the document
			// session is not garbage-collected while the user keeps editing. Requires the
			// `markAsStillWorkingSession` action on the vibeoffice component (backend).
			main_core.ajax.runComponentAction(COMPONENT_NAME, 'markAsStillWorkingSession', {
				mode: 'ajax',
				json: {
					documentSessionId: this.documentSession.id,
					documentSessionHash: this.documentSession.hash
				}
			}).catch(() => {});
		}
		bindEvents() {
			const onSliderClose = this.handleSliderClose.bind(this);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onClose', onSliderClose);
			this.#unsubscribers.push(() => main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onClose', onSliderClose));

			// beforeunload cannot distinguish navigation from a page entering the back/forward cache.
			let savedRecoverySuspended = false;
			const onPageHide = event => {
				savedRecoverySuspended = event?.persisted === true;
				this.#cancelSavedRecovery();
				// A page put into the back/forward cache is not closed: it can be shown again with the
				// editor alive, so its session stays open.
				if (event?.persisted === true) {
					return;
				}
				this.handleClose(true);
			};
			main_core.Event.bind(window, 'pagehide', onPageHide);
			this.#unsubscribers.push(() => main_core.Event.unbind(window, 'pagehide', onPageHide));
			const onPageShow = event => {
				if (event?.persisted !== true || !savedRecoverySuspended) {
					return;
				}
				savedRecoverySuspended = false;
				if (!this.#isActive() || this.#closed || this.#terminalOutcome || this.#navigationIssued || this.#reopening || this.#manualRestartPending || this.#manualRestartClosePromise !== null) {
					return;
				}
				this.#savedRecovery = null;
				this.#savedRecoveryCancelled = false;
			};
			main_core.Event.bind(window, 'pageshow', onPageShow);
			this.#unsubscribers.push(() => main_core.Event.unbind(window, 'pageshow', onPageShow));

			// Native window events reach the page only through Event.bind: EventEmitter keeps a registry
			// of its own and never calls addEventListener.
			const onMessage = event => {
				// 'closeIframe' is posted by the portal page embedding this editor in an iframe
				// (disk.onlyoffice-im-integration/create-document.js sends it with targetOrigin '*'). Both
				// pages are served by this portal, so a trusted message carries our own origin; anything
				// from another origin, or of another shape, is not ours and must not close the editor.
				if (event.origin !== window.location.origin || event.data !== 'closeIframe') {
					return;
				}
				this.handleClose(false);
			};
			main_core.Event.bind(window, 'message', onMessage);
			this.#unsubscribers.push(() => main_core.Event.unbind(window, 'message', onMessage));
		}
		loadDiskExtensionInTopWindow() {
			if (window.top !== window && !main_core.Reflection.getClass('window.top.BX.Disk.endEditSession')) {
				// The pull is kept so a session end happening before it finishes can wait for it
				// instead of being swallowed by the missing facade (@see #endEditSession). A failed
				// load is not an error of its own here: the waiting side has its own fallback, and
				// nobody else awaits this promise.
				this.#diskExtensionInTopWindow = Promise.resolve(top.BX.loadExt('disk')).catch(() => {});
			}
		}

		// The 'Disk.OnlyOffice:*' event names below are the engine-agnostic contract of the hosts
		// (disk/document/editprocess.js, disk.folder.list, disk.documents, c_disk.js): they finalize
		// create/edit flows by listening to these exact names, whichever editor engine rendered the page.
		emitEventOnSaved() {
			const payload = {
				documentSession: this.documentSession,
				object: this.object
			};
			const sliderByWindow = BX.SidePanel?.Instance?.getSliderByWindow(window);
			if (sliderByWindow) {
				BX.SidePanel.Instance.postMessageAll(window, 'Disk.OnlyOffice:onSaved', payload);
			}
			main_core_events.EventEmitter.emit('Disk.OnlyOffice:onSaved', payload);
		}
		emitEventOnClosed() {
			let process = 'edit';
			const sliderByWindow = BX.SidePanel?.Instance?.getSliderByWindow(window);
			if (sliderByWindow) {
				process = sliderByWindow.getData().get('process') || 'edit';
				BX.SidePanel.Instance.postMessageAll(window, 'Disk.OnlyOffice:onClosed', {
					documentSession: this.documentSession,
					object: this.object,
					process,
					documentWasChanged: this.documentWasChanged
				});
			}
			main_core_events.EventEmitter.emit('Disk.OnlyOffice:onClosed', {
				documentSession: this.documentSession,
				object: this.object,
				process,
				documentWasChanged: this.documentWasChanged
			});
		}
		handleSliderClose(event) {
			if (!this.#isActive()) {
				return;
			}
			const currentSlider = BX.SidePanel?.Instance?.getSliderByWindow(window);
			if (!currentSlider) {
				return;
			}
			const uid = currentSlider.getData().get('uid');
			const [sliderEvent] = event.getData();
			if (sliderEvent.getSlider().getData().get('uid') !== uid) {
				return;
			}
			this.handleClose();
		}

		// `viaBeacon` tells the two ways out apart. Closing the slider and the 'closeIframe' message of
		// the embedding page leave the page alive: the answer of the server is what draws the "document
		// is being saved" balloon, so they keep the ordinary call. Leaving the page has nobody left to
		// read an answer, so it hands the same action to the browser as a beacon.
		handleClose(viaBeacon = false) {
			if (this.#closed || !this.#isActive()) {
				return;
			}
			const manualClosePending = this.#manualRestartClosePromise !== null;
			if (manualClosePending && !viaBeacon) {
				this.#closed = true;
				this.destroy();
				this.emitEventOnClosed();
				return;
			}
			this.#closed = true;
			// A close listener can detach this iframe before the session request is sent.
			const hostWindow = window.top;
			this.#hideFirstLoadLoader();

			// Tear down SSE + native editor (helper destroy(); index.ts:183).
			this.destroy();
			this.emitEventOnClosed();
			if (viaBeacon && (this.#sendEndSessionBeacon() || manualClosePending)) {
				return;
			}
			this.#endEditSessionOnClose(hostWindow);
		}
		#endEditSessionOnClose(hostWindow) {
			const onError = error => {
				console.error('[vibeoffice] endEditSession failed', error);
			};
			try {
				const host = hostWindow?.BX;
				const {
					id,
					hash
				} = this.documentSession;
				let result = null;
				if (main_core.Type.isFunction(host?.Disk?.endEditSession)) {
					result = host.Disk.endEditSession({
						id,
						hash,
						documentWasChanged: this.documentWasChanged
					});
				} else if (main_core.Type.isFunction(host?.ajax?.runAction)) {
					result = host.ajax.runAction(END_SESSION_ACTION, {
						json: {
							sessionId: id,
							documentSessionHash: hash
						}
					});
				} else {
					throw new TypeError('Host endEditSession transport is unavailable');
				}

				// Attach the rejection handler before the detached frame can stop processing microtasks.
				if (main_core.Type.isFunction(result?.then)) {
					this.#attachCloseRejectionHandler(result, onError);
				}
			} catch (error) {
				onError(error);
			}
		}
		#attachCloseRejectionHandler(result, onError) {
			return result.then(undefined, onError);
		}

		// Returns whether the browser took the beacon over; the delivery itself is never guaranteed, and
		// a browser without sendBeacon returns false so the caller falls back to the ordinary call.
		// A repeated end of an already finished session is not an error on the server side.
		#sendEndSessionBeacon() {
			if (!main_core.Type.isFunction(navigator?.sendBeacon)) {
				return false;
			}
			return navigator.sendBeacon(main_core.Uri.addParam(AJAX_ENDPOINT, {
				action: END_SESSION_ACTION,
				sessid: main_core.Loc.getMessage('bitrix_sessid') ?? ''
			}), this.#buildEndSessionPayload());
		}

		// `documentWasChanged` is left out on purpose: the action does not ask for it, and the balloon
		// it drives needs a page that is still there to show it.
		#buildEndSessionPayload() {
			return new Blob([JSON.stringify({
				sessionId: this.documentSession.id,
				documentSessionHash: this.documentSession.hash
			})], {
				type: 'application/json'
			});
		}

		// endregion

		// The object channel carries viewer updates and conflict facts for exact editor sessions.
		#initPull() {
			if (!this.#isActive()) {
				return;
			}
			if (!this.pullConfig || !this.publicChannel) {
				this.#viewPullReady = true;
				this.#checkViewFreshness();
				return;
			}

			// Always start a fresh public-channel client with this object's pull config, exactly like
			// the OnlyOffice editor shell. A login session almost always already has a `BX.PULL`
			// (im/notifications) that is NOT listening on this object's public channel (object_{id}),
			// so reusing it would never deliver the `contentUpdated` command. The editor page owns the
			// channel, so replacing `BX.PULL` with a client started from `this.pullConfig` is safe.
			BX.PULL = new pull_client.PullClient({
				skipStorageInit: true
			});
			BX.PULL.start(this.pullConfig);
			if (!this.isViewMode()) {
				this.#unsubscribers.push(BX.PULL.subscribe({
					type: pull_client.PullClient.SubscriptionType.Server,
					moduleId: 'disk',
					command: 'vibeoffice',
					callback: this.#handleConflict.bind(this)
				}));
				return;
			}
			this.#unsubscribers.push(BX.PULL.subscribe({
				type: pull_client.PullClient.SubscriptionType.Status,
				callback: ({
					status
				}) => {
					if (status === pull_client.PullClient.PullStatus.Offline || status === pull_client.PullClient.PullStatus.Connecting) {
						this.#pullWasDisconnected = true;
					} else if (status === pull_client.PullClient.PullStatus.Online && this.#pullWasDisconnected) {
						this.#pullWasDisconnected = false;
						this.#checkViewFreshness();
					}
				}
			}));

			// params-form subscription on the object client we just started. A handler-literal
			// (getModuleId/getSubscriptionType/getMap) is a plain object, so `subscribe()` skips the
			// `attachCommandHandler` branch (emitter.js:95) and falls into the flat params branch with
			// every field undefined — the callback would never fire. The params-form registers the
			// callback under `disk`/`contentUpdated` directly; on emit it receives `data.params`
			// (the `{object, updatedBy}` payload) as its first argument (emitter.js:246-251), which is
			// exactly what `#handleContentUpdated(data)` expects.
			const unsubscribe = BX.PULL.subscribe({
				type: pull_client.PullClient.SubscriptionType.Server,
				moduleId: 'disk',
				command: 'contentUpdated',
				callback: this.#handleContentUpdated.bind(this)
			});
			this.#unsubscribers.push(unsubscribe);
			this.#viewPullReady = true;
			this.#checkViewFreshness();
		}
		#handleConflict(data) {
			const sessionId = Number(this.documentSession?.id);
			if (!this.#isActive() || this.#conflictNotified || data?.event !== 'conflict' || Number(data.object?.id) !== Number(this.object?.id) || !Number.isInteger(sessionId) || sessionId <= 0 || !Array.isArray(data.documentSessionIds) || !data.documentSessionIds.includes(sessionId)) {
				return;
			}
			this.#conflictNotified = true;
			this.#notify(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_CONFLICT'), null, 'disk-vibeoffice-conflict-notification');
		}
		#handleContentUpdated(data) {
			if (!this.#isActive() || !this.isViewMode() || !data?.object || Number(data.object.id) !== Number(this.object?.id)) {
				return;
			}
			const check = this.#getViewFreshness();
			if (!check) {
				return;
			}
			const eventVersion = data.object.globalContentVersion;
			if (this.#canCompareViewVersionLocally(check) && this.#isValidContentVersion(eventVersion)) {
				if (eventVersion <= check.snapshotVersion || eventVersion <= check.notifiedVersion) {
					return;
				}
				if (this.#caughtDocumentReady === null || !this.#viewPullReady) {
					if (eventVersion > check.pendingEventVersion) {
						check.pendingEventVersion = eventVersion;
						check.pendingEventAuthorHint = data;
						check.authorHint = null;
					}
					return;
				}
				if (check.pendingEventVersion <= eventVersion) {
					check.pendingEventVersion = -1;
					check.pendingEventAuthorHint = null;
				}
				check.authorHint = null;
				check.notifiedVersion = eventVersion;
				this.#notifyConfirmedViewVersion(check, data);
				return;
			}
			this.#checkViewFreshness(data);
		}
		#isValidContentVersion(value) {
			return Number.isSafeInteger(value) && value >= 0;
		}
		#canCompareViewVersionLocally(check) {
			return check.isHistoricalVersion === false && check.snapshotVersion !== null;
		}
		#shouldUpdateServerAuthorHint(currentHint, nextHint) {
			const nextVersion = nextHint.object?.globalContentVersion;
			if (nextVersion !== undefined && !this.#isValidContentVersion(nextVersion)) {
				return false;
			}
			if (!currentHint) {
				return true;
			}
			const currentVersion = currentHint.object?.globalContentVersion;
			if (this.#isValidContentVersion(currentVersion)) {
				return this.#isValidContentVersion(nextVersion) && nextVersion > currentVersion;
			}
			return true;
		}
		#matchServerAuthorHint(authorHint, serverVersion) {
			if (!authorHint) {
				return null;
			}
			const rawEventVersion = authorHint.object?.globalContentVersion;
			if (rawEventVersion !== undefined) {
				return this.#isValidContentVersion(rawEventVersion) && rawEventVersion === serverVersion ? authorHint : null;
			}
			return authorHint;
		}
		#getViewFreshness() {
			if (!this.#isActive() || !this.isViewMode()) {
				return null;
			}
			if (!this.#viewFreshness || !this.#isCurrentViewCheck(this.#viewFreshness)) {
				const rawSnapshot = this.documentSession?.contentVersionSnapshot;
				const rawIsHistorical = this.documentSession?.isHistoricalVersion;
				this.#viewFreshness = {
					id: this.documentSession.id,
					hash: this.documentSession.hash,
					objectId: this.object.id,
					lifecycleToken: this.#lifecycleGeneration,
					snapshotVersion: this.#isValidContentVersion(rawSnapshot) ? rawSnapshot : null,
					isHistoricalVersion: typeof rawIsHistorical === 'boolean' ? rawIsHistorical : null,
					pending: false,
					requested: false,
					authorHint: null,
					notifiedVersion: -1,
					pendingEventVersion: -1,
					pendingEventAuthorHint: null
				};
			}
			return this.#viewFreshness;
		}
		#isCurrentViewCheck(check) {
			return this.#isCurrent(check.lifecycleToken) && this.isViewMode() && this.#viewFreshness === check && this.documentSession?.id === check.id && this.documentSession?.hash === check.hash && this.object?.id === check.objectId;
		}
		#checkViewFreshness(authorHint = null) {
			const check = this.#getViewFreshness();
			if (!check) {
				return;
			}
			if (authorHint && this.#shouldUpdateServerAuthorHint(check.authorHint, authorHint)) {
				check.authorHint = authorHint;
			}
			if (this.#caughtDocumentReady === null || !this.#viewPullReady) {
				return;
			}
			if (this.#canCompareViewVersionLocally(check) && check.pendingEventVersion > check.snapshotVersion && check.pendingEventVersion > check.notifiedVersion) {
				const pendingVersion = check.pendingEventVersion;
				const pendingAuthorHint = check.pendingEventAuthorHint;
				check.pendingEventVersion = -1;
				check.pendingEventAuthorHint = null;
				check.notifiedVersion = pendingVersion;
				this.#notifyConfirmedViewVersion(check, pendingAuthorHint);
			} else if (check.pendingEventVersion !== -1) {
				check.pendingEventVersion = -1;
				check.pendingEventAuthorHint = null;
			}
			if (check.pending) {
				check.requested = true;
				return;
			}
			check.pending = true;
			void this.#readViewFreshness();
		}
		async #readViewFreshness() {
			const check = this.#viewFreshness;
			if (!check) {
				return;
			}
			check.requested = false;
			try {
				const contentVersion = await readViewContentVersion({
					id: check.id,
					hash: check.hash
				});
				if (!this.#isCurrentViewCheck(check) || check.requested) {
					// A save during this request may be newer than its answer. The finally path
					// reads again, with the latest hint, before showing a notification.
					return;
				}
				const authorHint = check.authorHint;
				check.authorHint = null;
				if (contentVersion.isNewerThanSnapshot && this.#isValidContentVersion(contentVersion.globalContentVersion) && contentVersion.globalContentVersion > check.notifiedVersion && (!this.#canCompareViewVersionLocally(check) || contentVersion.globalContentVersion > check.snapshotVersion)) {
					check.notifiedVersion = contentVersion.globalContentVersion;
					const matchedAuthorHint = this.#matchServerAuthorHint(authorHint, contentVersion.globalContentVersion);
					this.#notifyConfirmedViewVersion(check, matchedAuthorHint);
				}
			} catch {
				if (!check.requested) {
					check.authorHint = null;
				}
			} finally {
				check.pending = false;
				if (check.requested && this.#isCurrentViewCheck(check)) {
					this.#checkViewFreshness();
				}
			}
		}
		#notifyConfirmedViewVersion(check, authorHint) {
			const version = check.notifiedVersion;
			const notify = userName => {
				if (this.#isCurrentViewCheck(check) && check.notifiedVersion === version) {
					this.#notifyNonActualVersion(this.object.name, userName);
				}
			};
			const userId = authorHint?.object?.updatedBy;
			if (!userId || this.#isCurrentUser(userId)) {
				notify(null);
				return;
			}
			this.#resolveUserName(userId, authorHint.updatedBy?.infoToken).then(notify).catch(() => notify(null));
		}
		#isCurrentUser(userId) {
			return Number(this.context.currentUser?.id) === Number(userId);
		}

		// Resolve the author's display name for parity with OnlyOffice (token-gated component
		// action). Rejects instead of throwing (the caller renders a name-less toast), so name
		// resolution never blocks the notification. The cache is read before the guards: they gate
		// issuing a NEW request, not a name already resolved under a token valid at that time.
		#resolveUserName(userId, infoToken) {
			const cacheKey = this.#resolveNameCacheKey(userId);
			const cached = this.#userNameCache.get(cacheKey);
			if (cached) {
				return cached;
			}
			if (!main_core.Type.isStringFilled(infoToken) || this.#badUserInfoAttempts >= 3) {
				return Promise.reject();
			}
			const request = new Promise((resolve, reject) => {
				// A failed attempt counts toward the breaker (a stably failing backend stops being
				// re-asked) and drops its cache entry, so a transient failure does not lock the name
				// out for the rest of the viewing session.
				const fail = () => {
					this.#badUserInfoAttempts += 1;
					this.#userNameCache.delete(cacheKey);
					reject();
				};
				main_core.ajax.runComponentAction(COMPONENT_NAME, 'getUserInfo', {
					mode: 'ajax',
					json: {
						documentSessionId: this.documentSession.id,
						documentSessionHash: this.documentSession.hash,
						userId,
						infoToken
					}
				}).then(response => {
					if (!this.#isActive()) {
						reject();
						return;
					}
					if (response.status === 'success' && response.data?.user?.name) {
						this.#badUserInfoAttempts = 0;
						resolve(response.data.user.name);
						return;
					}

					// A success response with no usable name is still a failed attempt: count it
					// toward the breaker threshold so a backend stably returning success-without-name
					// stops re-requesting getUserInfo on every contentUpdated.
					fail();
				}).catch(() => {
					if (!this.#isActive()) {
						reject();
						return;
					}
					fail();
				});
			});

			// Cached before the request settles: that is what deduplicates concurrent lookups.
			if (cacheKey !== null) {
				this.#userNameCache.set(cacheKey, request);
			}
			return request;
		}

		// Cache slot for an author id, or null when the id is not a positive int: `updatedBy` comes
		// from a pull message, and Number() would collapse every non-numeric value onto one NaN slot
		// shared by unrelated authors. A slot-less id is still requested from the backend.
		#resolveNameCacheKey(userId) {
			const cacheKey = Number(userId);
			return Number.isInteger(cacheKey) && cacheKey > 0 ? cacheKey : null;
		}

		// Toast with a clickable "Refresh" anchor (matches the OnlyOffice `[data-refresh-btn]`
		// pattern). With an author name → the `#USER_NAME#` variant; without → the no-name variant
		// so the user is still notified when name resolution fails.
		#notifyNonActualVersion(objectName, userName) {
			if (!this.#isActive()) {
				return;
			}
			const messageId = main_core.Type.isStringFilled(userName) ? 'DISK_EDITOR_VIBEOFFICE_VIEW_NON_ACTUAL_VERSION' : 'DISK_EDITOR_VIBEOFFICE_VIEW_NON_ACTUAL_VERSION_NO_NAME';
			const replacements = {
				'#NAME#': main_core.Text.encode(objectName || '')
			};
			if (main_core.Type.isStringFilled(userName)) {
				replacements['#USER_NAME#'] = main_core.Text.encode(userName);
			}
			const message = main_core.Loc.getMessage(messageId, replacements);
			if (!main_core.Type.isStringFilled(message)) {
				return;
			}
			const content = main_core.Tag.render`<span data-testid="disk-vibeoffice-outdated-notification">${message}</span>`;
			const refreshButton = content.querySelector('[data-refresh-btn]');
			if (refreshButton) {
				refreshButton.setAttribute('data-testid', 'disk-vibeoffice-outdated-refresh-btn');
				main_core.Dom.style(refreshButton, 'cursor', 'pointer');
				main_core.Event.bind(refreshButton, 'click', this.#reloadView.bind(this));
			}
			BX.UI?.Notification?.Center?.notify({
				content
			});
		}

		// endregion

		// Prefer the text the template handed in `texts`; fall back to the extension's own
		// localization. No user-facing string is ever hardcoded here.
		#text(textKey, messageId) {
			if (main_core.Type.isStringFilled(this.texts[textKey])) {
				return this.texts[textKey];
			}
			return main_core.Loc.getMessage(messageId) || '';
		}
		#notify(message, type = null, testId = null) {
			if (!this.#isActive() || !main_core.Type.isStringFilled(message)) {
				return;
			}
			const content = testId === null ? message : main_core.Tag.render`<span data-testid="${testId}">${main_core.Text.encode(message)}</span>`;
			BX.UI?.Notification?.Center?.notify({
				content,
				autoHideDelay: type === 'success' ? 3000 : 5000
			});

			// The balloon carries no live region, so a screen reader gets nothing from it. The toast
			// renders the message as HTML; the live region speaks plain text.
			ui_a11y.LiveAnnouncer.announce(main_core.Text.decode(message), type === 'success' ? 'polite' : 'assertive');
		}

		// Reaction to a closed session. Inside a slider we just close it (the host list / caller is
		// behind it). On a standalone page (external link / "open in new window") there is no slider to
		// close, so `#closeSlider`'s old `BX.SidePanel.Instance.close()` was a no-op that left a dead
		// editor on screen — downgrade to the document view instead. This satisfies the SDD requirement
		// (revoked → downgrade to view/close) and keeps `saved` from stranding the user on a finished
		// session.
		//
		// `deferNavigation` gates only the standalone navigation timing: revoked shows a message first,
		// so the navigation is delayed until it paints; saved shows no message, so it navigates at once
		// rather than leaving the user on the finished editor for the (message-only) delay.
		#closeSliderOrDowngradeToView(deferNavigation = true) {
			const currentSlider = BX.SidePanel?.Instance?.getSliderByWindow(window);
			if (currentSlider) {
				currentSlider.close();
				return;
			}
			if (!deferNavigation) {
				this.#downgradeToView();
				return;
			}

			// Deferred so a just-shown message (e.g. "access revoked") paints before we navigate.
			this.#scheduleNavigation(() => this.#downgradeToView());
		}
		#handleEndedSession(unsavedChanges, transportRecovery = false) {
			if (this.#terminalOutcome || this.#closed || this.#savedRecoveryCancelled || this.#savedRecovery !== null || this.#navigationIssued || this.#reopening || this.#manualRestartPending || this.#manualRestartClosePromise !== null) {
				return;
			}
			this.#hideFirstLoadLoader();
			if (this.isEditMode() && this.#caughtDocumentReady !== null && Number(this.context.currentUser?.id) > 0 && isSamePortalPath(this.#restartTarget)) {
				this.#startEndedRecovery(unsavedChanges, false, transportRecovery);
				return;
			}
			this.#cancelSavedRecovery();
			this.#showEndedRecoveryRetry(null, true);
		}
		#startEndedRecovery(unsavedChanges, manual = false, transportRecovery = false) {
			this.#startSavedRecovery(true, unsavedChanges, manual, transportRecovery);
		}
		#recoveryNoticeContext() {
			if (!isSamePortalPath(this.#restartTarget)) {
				return null;
			}
			return {
				userId: Number(this.context.currentUser?.id),
				objectId: this.object?.id,
				attachedId: this.attachedObject?.id ?? 0,
				externalLinkMode: this.externalLinkMode,
				destination: this.#restartTarget
			};
		}
		#showEndedRecoveryRetry(cycle, allowClose = false) {
			const restoreFocus = this.#endedRecoveryRetryFocused && (document.activeElement === document.body || this.#endedRecoveryNotice?.contains(document.activeElement));
			this.#clearEndedRecoveryNotice();
			if (!this.#isActive() || this.#terminalOutcome || this.#closed) {
				return;
			}
			const message = main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_REOPEN_STOPPED_NOTICE_ARIA') || '';
			const notice = main_core.Tag.render`
			<div class="disk-vibeoffice-ended-notice" role="note" data-testid="disk-vibeoffice-ended-notice">
				<div>${message}</div>
			</div>
		`;
			if (cycle !== null) {
				const button = new ui_buttons.Button({
					text: main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_OPEN_AGAIN') || '',
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.FILLED,
					dataset: {
						testid: 'disk-vibeoffice-ended-retry'
					}
				});
				button.bindEvent('click', () => {
					if (this.#savedRecovery !== cycle || cycle.state !== 'stopped' || this.#terminalOutcome || !this.#isCurrent(cycle.lifecycleToken) || this.#closed || this.#savedRecoveryCancelled || this.#navigationIssued || this.#reopening || !this.isEditMode() || this.documentSession?.id !== cycle.id || this.documentSession?.hash !== cycle.hash || this.object?.id !== cycle.objectId || this.#restartTarget !== cycle.target || Number(this.context.currentUser?.id) !== cycle.userId || (this.attachedObject?.id ?? 0) !== cycle.attachedId || this.externalLinkMode !== cycle.externalLinkMode) {
						return;
					}
					this.#endedRecoveryRetryFocused = document.activeElement === button.getContainer();
					button.setDisabled();
					this.#startEndedRecovery(cycle.transportRecovery || cycle.unsavedChanges, true, cycle.transportRecovery);
				});
				notice.append(button.render());
			} else if (allowClose) {
				const slider = BX.SidePanel?.Instance?.getSliderByWindow(window);
				const target = this.linkToView;
				const lifecycleToken = this.#lifecycleGeneration;
				if (slider || isSamePortalPath(target)) {
					const button = new ui_buttons.Button({
						text: main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_CANCEL') || '',
						useAirDesign: true,
						style: ui_buttons.AirButtonStyle.FILLED,
						dataset: {
							testid: 'disk-vibeoffice-ended-close'
						}
					});
					button.bindEvent('click', () => {
						if (!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed || this.#navigationIssued || this.#reopening || !notice.isConnected) {
							return;
						}
						if (slider && BX.SidePanel?.Instance?.getSliderByWindow(window) === slider) {
							this.#navigationIssued = true;
							button.setDisabled();
							slider.close();
						} else if (!slider && this.linkToView === target && isSamePortalPath(target)) {
							this.#navigationIssued = true;
							button.setDisabled();
							window.location.replace(target);
						}
					});
					notice.append(button.render());
				}
			}
			const container = this.targetNode?.parentElement || document.body;
			this.#endedRecoveryLayout = placeRecoveryNotice(container, notice, this.targetNode);
			this.#endedRecoveryNotice = notice;
			if (restoreFocus) {
				notice.querySelector('button')?.focus();
			}
			ui_a11y.LiveAnnouncer.announce(message, 'assertive');
		}
		#clearEndedRecoveryNotice() {
			this.#endedRecoveryRetryFocused = false;
			this.#endedRecoveryLayout?.release();
			this.#endedRecoveryLayout = null;
			this.#endedRecoveryNotice?.remove();
			this.#endedRecoveryNotice = null;
		}
		#navigateEndedRecovery(expectedCycle) {
			const cycle = this.#savedRecovery;
			if (cycle !== expectedCycle) {
				return;
			}
			if (!this.#isCurrentSavedRecovery(cycle) || this.#savedRecoveryRemaining(cycle) <= 0 || cycle.target !== this.#restartTarget || !isSamePortalPath(cycle.target) || !cycle.manual && !this.#hasSavedRecoveryBudget(cycle)) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			const context = this.#recoveryNoticeContext();
			const prepared = RecoveryNotice.prepare(context, cycle.unsavedChanges, cycle.transportRecovery ? 'editor-transport' : undefined);
			const target = prepared.status === 'prepared' ? RecoveryNotice.navigationTarget(context, prepared.notice.attemptId) : prepared.status === 'unavailable' && cycle.manual && this.#endedRecoveryNotice?.isConnected ? cycle.target : null;
			if (target === null || !this.#isCurrentSavedRecovery(cycle) || !cycle.manual && !this.#hasSavedRecoveryBudget(cycle)) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			this.#clearSavedRecoveryTimers();
			this.#closeWaiting();
			cycle.state = 'navigating';
			this.#navigationIssued = true;
			try {
				this.#navigateRestart(target, this.#getShortLinkRestartEditForm());
			} catch {
				this.#navigationIssued = false;
				cycle.state = 'confirming';
				this.#stopSavedRecovery(cycle);
			}
		}
		#startSavedRecovery(ended = false, unsavedChanges = true, manual = false, transportRecovery = false) {
			const cycle = {
				generation: ++this.#savedRecoveryGeneration,
				lifecycleToken: this.#lifecycleGeneration,
				id: this.documentSession?.id,
				hash: this.documentSession?.hash,
				objectId: this.object?.id,
				userId: Number(this.context.currentUser?.id),
				attachedId: this.attachedObject?.id ?? 0,
				target: this.#restartTarget,
				externalLinkMode: this.externalLinkMode,
				startedAt: performance.now(),
				state: 'idle',
				pollInterval: SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS,
				pollTimer: null,
				deadlineTimer: null,
				cancelRequest: null,
				budget: null,
				ended,
				unsavedChanges,
				manual,
				transportRecovery,
				platformSessionId: this.openConfig?.session_id,
				editorKey: this.editor?.editorKey
			};
			this.#savedRecovery = cycle;
			if (!Number.isSafeInteger(cycle.objectId) || cycle.objectId <= 0 || !Number.isSafeInteger(cycle.id) || cycle.id <= 0 || !main_core.Type.isStringFilled(cycle.hash) || !isSamePortalPath(cycle.target)) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			cycle.state = 'confirming';
			cycle.budget = manual ? null : this.#reserveSavedRecoveryBudget();
			if (!manual && cycle.budget === null) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			if (transportRecovery && (!main_core.Type.isString(cycle.platformSessionId) || !PLATFORM_SESSION_ID.test(cycle.platformSessionId))) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			cycle.deadlineTimer = setTimeout(() => {
				this.#stopSavedRecovery(cycle);
			}, Math.max(0, this.#savedRecoveryRemaining(cycle)));
			if (ended && !transportRecovery) {
				void this.#verifySavedRecovery(cycle);
			} else {
				if (transportRecovery) {
					this.#handleWaiting({
						code: 'saving',
						unsavedChanges
					});
				}
				void this.#confirmSavedRecovery(cycle);
			}
		}
		#isCurrentSavedRecovery(cycle) {
			return this.#isCurrent(cycle.lifecycleToken) && this.#savedRecovery === cycle && cycle.generation === this.#savedRecoveryGeneration && (cycle.state === 'idle' || cycle.state === 'confirming') && !this.#closed && !this.#savedRecoveryCancelled && !this.#terminalOutcome && !this.#navigationIssued && !this.#reopening && !this.#manualRestartPending && this.#manualRestartClosePromise === null && this.documentSession?.id === cycle.id && this.documentSession?.hash === cycle.hash && this.object?.id === cycle.objectId && this.externalLinkMode === cycle.externalLinkMode && (!cycle.ended || this.isEditMode()) && Number(this.context.currentUser?.id) === cycle.userId && (this.attachedObject?.id ?? 0) === cycle.attachedId;
		}
		#savedRecoveryRemaining(cycle) {
			return SAVED_CONFIRMATION_TIMEOUT_MS - (performance.now() - cycle.startedAt);
		}
		async #confirmSavedRecovery(expectedCycle) {
			const cycle = this.#savedRecovery;
			if (cycle !== expectedCycle) {
				return;
			}
			if (!this.#isCurrentSavedRecovery(cycle)) {
				this.#cancelInactiveTransportRecovery(cycle);
				return;
			}
			if (this.#savedRecoveryRemaining(cycle) <= 0) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			const response = await this.#requestSavedRecovery(cycle, cycle.transportRecovery ? RECOVERY_SAVE_STATE_ACTION : 'disk.api.vibeoffice.waitForSaved', SAVED_CONFIRMATION_REQUEST_TIMEOUT_MS);
			if (!this.#isCurrentSavedRecovery(cycle)) {
				this.#cancelInactiveTransportRecovery(cycle);
				return;
			}
			if (this.#savedRecoveryRemaining(cycle) <= 0) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			if (cycle.transportRecovery) {
				if (response?.status === 'denied' || Array.isArray(response?.errors) && response.errors.some(error => ['not_found', 'invalid_authentication'].includes(error?.code))) {
					this.#stopSavedRecovery(cycle, 'access_denied');
					return;
				}
				if (response?.status === 'success') {
					const state = response.data?.state;
					if (state === 'applied' || cycle.manual && (state === 'pending' || state === 'unknown')) {
						this.#navigateEndedRecovery(cycle);
						return;
					}
					if (state === 'refused') {
						this.#stopSavedRecovery(cycle, response.data?.reason ?? 'save_refused');
						return;
					}
					if (state !== 'pending') {
						this.#stopSavedRecovery(cycle);
						return;
					}
				}
			} else if (response?.status === 'success' && response?.data?.ready === true) {
				void this.#verifySavedRecovery(cycle);
				return;
			}
			const jitter = 1 + (Math.random() * 2 - 1) * SAVED_CONFIRMATION_POLL_JITTER_RATIO;
			const delay = Math.min(cycle.pollInterval * jitter, SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS, this.#savedRecoveryRemaining(cycle));
			cycle.pollInterval = Math.min(cycle.pollInterval * SAVED_CONFIRMATION_POLL_BACKOFF_FACTOR, SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS);
			cycle.pollTimer = setTimeout(() => {
				cycle.pollTimer = null;
				void this.#confirmSavedRecovery(cycle);
			}, delay);
		}
		async #verifySavedRecovery(cycle) {
			const action = cycle.externalLinkMode ? EXTERNAL_SAVE_REFUSAL_REASON_ACTION : SAVE_REFUSAL_REASON_ACTION;
			const diagnostic = await this.#requestSavedRecovery(cycle, action, SAVED_REFUSAL_REQUEST_TIMEOUT_MS);
			if (!this.#isCurrentSavedRecovery(cycle)) {
				return;
			}
			const reason = diagnostic?.data?.reason;
			if (this.#savedRecoveryRemaining(cycle) <= 0 || diagnostic?.status !== 'success') {
				this.#stopSavedRecovery(cycle);
			} else if (SAVED_RECOVERY_REFUSAL_REASONS.has(reason)) {
				this.#stopSavedRecovery(cycle, reason);
			} else if (reason === null && main_core.Type.isPlainObject(diagnostic.data) && Object.prototype.hasOwnProperty.call(diagnostic.data, 'reason')) {
				if (cycle.ended) {
					this.#navigateEndedRecovery(cycle);
				} else {
					this.#navigateSavedRecovery(cycle);
				}
			} else {
				this.#stopSavedRecovery(cycle);
			}
		}
		#requestSavedRecovery(expectedCycle, action, maximumMs) {
			const cycle = this.#savedRecovery;
			if (cycle !== expectedCycle || !this.#isCurrentSavedRecovery(cycle)) {
				return Promise.resolve(null);
			}
			const timeoutMs = Math.min(maximumMs, this.#savedRecoveryRemaining(cycle));
			if (timeoutMs <= 0) {
				return Promise.resolve(null);
			}
			return new Promise(resolve => {
				let settled = false;
				let request = null;
				const finish = (response = null) => {
					if (settled) {
						return;
					}
					settled = true;
					clearTimeout(timer);
					cycle.cancelRequest = null;
					resolve(response);
				};
				const cancel = () => {
					finish();
					request?.abort();
				};
				const timer = setTimeout(cancel, timeoutMs);
				cycle.cancelRequest = cancel;
				try {
					const data = {
						documentSessionId: cycle.id,
						documentSessionHash: cycle.hash,
						...(action === RECOVERY_SAVE_STATE_ACTION ? {
							platformSessionId: cycle.platformSessionId,
							editorKey: cycle.editorKey
						} : {})
					};
					const payload = action === 'disk.api.vibeoffice.waitForSaved' ? {
						json: data
					} : {
						data
					};
					main_core.ajax.runAction(action, {
						...payload,
						timeout: timeoutMs / 1000,
						onrequeststart: xhr => {
							request = xhr;
							if (settled || !this.#isCurrentSavedRecovery(cycle)) {
								xhr.abort();
							}
						}
					}).then(finish).catch(response => finish(action === RECOVERY_SAVE_STATE_ACTION ? response : null));
				} catch {
					finish();
				}
			});
		}
		#savedRecoveryBudgetKey() {
			const userId = Number(this.context.currentUser?.id);
			const attachedId = this.attachedObject?.id ?? 0;
			if (!Number.isSafeInteger(userId) || userId < 0 || !Number.isSafeInteger(attachedId) || attachedId < 0) {
				return null;
			}
			return `disk.vibeoffice.saved-recovery:v1:${userId}:${this.object.id}:${attachedId}` + `:${this.externalLinkMode ? 1 : 0}`;
		}
		#isValidSavedRecoveryBudget(record, now) {
			return main_core.Type.isPlainObject(record) && Object.keys(record).length === 3 && record.version === 1 && record.count === 1 && Number.isSafeInteger(record.startedAt) && record.startedAt > 0 && Number.isSafeInteger(now) && now >= record.startedAt;
		}
		#reserveSavedRecoveryBudget() {
			try {
				const key = this.#savedRecoveryBudgetKey();
				const now = Date.now();
				if (key === null || !Number.isSafeInteger(now) || now <= 0) {
					return null;
				}
				const previous = sessionStorage.getItem(key);
				if (previous !== null) {
					const record = JSON.parse(previous);
					if (!this.#isValidSavedRecoveryBudget(record, now) || now - record.startedAt < SAVED_RECOVERY_WINDOW_MS) {
						return null;
					}
				}
				const value = JSON.stringify({
					version: 1,
					startedAt: now,
					count: 1
				});
				sessionStorage.setItem(key, value);
				return sessionStorage.getItem(key) === value ? {
					key,
					value,
					startedAt: now
				} : null;
			} catch {
				return null;
			}
		}
		#hasSavedRecoveryBudget(cycle) {
			try {
				const budget = cycle.budget;
				const value = sessionStorage.getItem(budget.key);
				const now = Date.now();
				return this.#savedRecoveryBudgetKey() === budget.key && value === budget.value && this.#isValidSavedRecoveryBudget(JSON.parse(value), now) && now - budget.startedAt < SAVED_RECOVERY_WINDOW_MS;
			} catch {
				return false;
			}
		}
		#navigateSavedRecovery(expectedCycle) {
			const cycle = this.#savedRecovery;
			if (cycle !== expectedCycle || !this.#isCurrentSavedRecovery(cycle)) {
				return;
			}
			if (this.#savedRecoveryRemaining(cycle) <= 0 || !this.#hasSavedRecoveryBudget(cycle) || cycle.target !== this.#restartTarget || !isSamePortalPath(cycle.target)) {
				this.#stopSavedRecovery(cycle);
				return;
			}
			if (!this.#isCurrentSavedRecovery(cycle)) {
				return;
			}
			this.#clearSavedRecoveryTimers();
			cycle.state = 'navigating';
			this.#navigationIssued = true;
			try {
				this.#navigateRestart(cycle.target, this.#getShortLinkRestartEditForm());
			} catch {
				this.#navigationIssued = false;
				cycle.state = 'confirming';
				this.#stopSavedRecovery(cycle);
			}
		}
		#stopSavedRecovery(expectedCycle, reason = null) {
			const cycle = this.#savedRecovery;
			if (cycle !== expectedCycle) {
				return;
			}
			if (!this.#isCurrentSavedRecovery(cycle)) {
				this.#cancelInactiveTransportRecovery(cycle);
				return;
			}
			cycle.state = 'stopped';
			this.#clearSavedRecoveryTimers();
			this.#closeWaiting();
			if (cycle.ended && reason === null) {
				this.#showEndedRecoveryRetry(cycle);
				return;
			}
			this.#clearEndedRecoveryNotice();
			this.#terminalOutcome = true;
			this.#lastErrorNotifiedAt = Date.now();
			if (reason === null) {
				this.#showErrorMessageBox(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_ERR_RECOVERY_FAILED'));
			} else if (reason === 'access_denied') {
				this.editor?.destroy();
				this.#showErrorMessageBox(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EDIT_RIGHTS_DENIED'));
			} else {
				this.#saveRefusedShown = true;
				this.#showSaveRefused(main_core.Loc.getMessage('DISK_EDITOR_VIBEOFFICE_ERR_SAVE_REFUSED') || '', reason === 'save_refused' ? null : reason);
			}
		}
		#clearSavedRecoveryTimers() {
			const cycle = this.#savedRecovery;
			if (cycle === null) {
				return;
			}
			clearTimeout(cycle.pollTimer);
			clearTimeout(cycle.deadlineTimer);
			cycle.pollTimer = null;
			cycle.deadlineTimer = null;
			cycle.cancelRequest?.();
		}
		#cancelSavedRecovery() {
			this.#clearEndedRecoveryNotice();
			this.#savedRecoveryCancelled = true;
			this.#savedRecoveryGeneration += 1;
			this.#savedClosePending = false;
			this.#savedCloseGeneration += 1;
			clearTimeout(this.#savedCloseTimer);
			this.#savedCloseTimer = null;
			if (this.#savedRecovery !== null) {
				if (this.#savedRecovery.transportRecovery) {
					this.#closeWaiting();
				}
				this.#savedRecovery.state = 'cancelled';
				this.#clearSavedRecoveryTimers();
			}
		}
		#cancelInactiveTransportRecovery(cycle) {
			if (this.#savedRecovery === cycle && cycle.transportRecovery && cycle.state === 'confirming') {
				this.#cancelSavedRecovery();
			}
		}
		#waitForSavedThenClose() {
			if (this.#savedClosePending) {
				return;
			}
			this.#savedClosePending = true;
			const lifecycleToken = this.#lifecycleGeneration;
			const savedCloseGeneration = ++this.#savedCloseGeneration;
			const isCurrent = () => this.#isCurrent(lifecycleToken) && savedCloseGeneration === this.#savedCloseGeneration && this.#savedClosePending && !this.#closed && !this.#terminalOutcome && !this.#navigationIssued && !this.#savedRecoveryCancelled;
			const startedAt = Date.now();
			let pollInterval = SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS;
			const scheduleNextCheck = check => {
				if (!isCurrent()) {
					return;
				}
				const elapsed = Date.now() - startedAt;
				if (elapsed >= SAVED_CONFIRMATION_TIMEOUT_MS) {
					this.#closeSliderOrDowngradeToView(false);
					return;
				}
				const jitterMultiplier = 1 + (Math.random() * 2 - 1) * SAVED_CONFIRMATION_POLL_JITTER_RATIO;
				const delay = Math.min(Math.max(SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS, Math.round(pollInterval * jitterMultiplier)), SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS, SAVED_CONFIRMATION_TIMEOUT_MS - elapsed);
				pollInterval = Math.min(pollInterval * SAVED_CONFIRMATION_POLL_BACKOFF_FACTOR, SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS);
				this.#savedCloseTimer = setTimeout(check, delay);
			};
			const check = () => {
				if (!isCurrent()) {
					return;
				}
				this.#savedCloseTimer = null;
				main_core.ajax.runAction('disk.api.vibeoffice.waitForSaved', {
					json: {
						documentSessionId: this.documentSession?.id,
						documentSessionHash: this.documentSession?.hash
					}
				}).then(response => {
					if (!isCurrent()) {
						return;
					}
					const ready = response?.status === 'success' && response?.data?.ready === true;
					if (ready || Date.now() - startedAt >= SAVED_CONFIRMATION_TIMEOUT_MS) {
						this.#closeSliderOrDowngradeToView(false);
						return;
					}
					scheduleNextCheck(check);
				}).catch(() => {
					if (!isCurrent()) {
						return;
					}
					if (Date.now() - startedAt >= SAVED_CONFIRMATION_TIMEOUT_MS) {
						this.#closeSliderOrDowngradeToView(false);
						return;
					}
					scheduleNextCheck(check);
				});
			};
			check();
		}
		#closeParentViewer() {
			const viewer = window.top?.BX?.UI?.Viewer?.Instance;
			if (viewer?.isOpen?.() && viewer?.getCurrentItem?.()) {
				viewer.close();
			}
		}

		// Leave the (now closed) editor for the plain document view. Prefer the server-built view URL;
		// fall back to a reload when it is absent so the stale editor is never left in place.
		#downgradeToView() {
			this.#navigationIssued = true;
			if (this.#shortLink !== null) {
				this.#continueShortLinkInView();
				return;
			}
			if (main_core.Type.isStringFilled(this.linkToView)) {
				document.location = this.linkToView;
				return;
			}
			document.location.reload();
		}

		// Run a page-navigating session-close reaction after a short delay so its message is seen
		// first. Single-shot: a second close reason cannot stack another navigation. Cleared on destroy
		// so a torn-down editor never navigates.
		#scheduleNavigation(navigate) {
			if (!this.#isActive() || this.#pendingNavigationTimer !== null) {
				return;
			}
			this.#navigationIssued = true;
			this.#pendingNavigationTimer = setTimeout(() => {
				this.#pendingNavigationTimer = null;
				if (this.#isActive()) {
					navigate();
				}
			}, SESSION_CLOSE_NAVIGATION_DELAY_MS);
		}
		#reloadViewAfterSave() {
			if (!this.#viewReloadPending || this.#reopening) {
				return;
			}
			this.#viewReloadPending = false;
			if (!this.#closed && !this.#terminalOutcome && !this.#navigationIssued) {
				this.#reloadView();
			}
		}
		#reloadView() {
			if (!this.#isActive()) {
				return;
			}
			this.#navigationIssued = true;
			this.#cancelSavedRecovery();
			if (this.isViewMode() && this.#shortLink !== null) {
				this.#continueShortLinkInView();
				return;
			}
			if (this.isViewMode() && main_core.Type.isStringFilled(this.linkToView)) {
				document.location = this.linkToView;
				return;
			}
			document.location.reload();
		}

		/**
		 * A short opening is shown again by a continuation posted to its address: a GET there would choose the mode
		 * of the source anew, and an edit link would reopen the very editor that has just been closed. The mode is
		 * only lowered, so no CSRF token is sent.
		 */
		#continueShortLinkInView() {
			const form = document.createElement('form');
			form.method = 'post';
			form.action = this.#shortLink.url;
			Object.entries({
				shortLinkCode: this.#shortLink.code,
				operation: 'continue',
				requestedMode: 'view'
			}).forEach(([name, value]) => {
				const input = document.createElement('input');
				input.type = 'hidden';
				input.name = name;
				input.value = value;
				form.append(input);
			});
			document.body.append(form);
			form.submit();
		}
		#resolveElementId(element, fallbackNode) {
			if (main_core.Type.isStringFilled(element)) {
				return element;
			}
			if (main_core.Type.isDomNode(element) && element.id) {
				return element.id;
			}
			if (fallbackNode && fallbackNode.id) {
				return fallbackNode.id;
			}
			return null;
		}
		isEditMode() {
			return this.openConfig?.config?.editorConfig?.mode === 'edit';
		}
		isViewMode() {
			return !this.isEditMode();
		}
		getEditor() {
			return this.editor;
		}
		#isActive() {
			return !this.#destroyed;
		}
		#isCurrent(lifecycleToken) {
			return this.#isActive() && lifecycleToken === this.#lifecycleGeneration;
		}
		#isCurrentEditor(editor, lifecycleToken) {
			return this.#isCurrent(lifecycleToken) && this.editor === editor;
		}
		#isLastRename(renameToken) {
			return this.#isActive() && renameToken === this.#renameGeneration;
		}
		destroy() {
			if (!this.#isActive()) {
				return;
			}
			this.#cancelSavedRecovery();
			this.#destroyed = true;
			this.#lifecycleGeneration += 1;
			this.#firstLoadController.abort();
			this.#clearSessionEvents();
			this.#closeManualRestart();
			this.#closeWaiting();
			this.#firstLoadLoader?.destroy();
			this.#firstLoadLoader = null;
			this.targetNode?.removeAttribute('aria-busy');
			this.#saveRefusedBox?.close();
			this.#saveRefusedBox = null;
			this.#editingUnavailableBalloon?.close();
			this.#editingUnavailableBalloon = null;
			this.#stopTrackWorkTimer();
			if (this.#pendingNavigationTimer !== null) {
				clearTimeout(this.#pendingNavigationTimer);
				this.#pendingNavigationTimer = null;
			}
			this.#unsubscribers.forEach(off => {
				try {
					off();
				} catch {
					// best-effort teardown
				}
			});
			this.#unsubscribers = [];
			this.#helpdeskState = null;
			this.#viewFreshness = null;
			this.#userNameCache.clear();
			this.#currentUserAvatarPromise = null;
			this.#avatarRecipients = new WeakSet();
			if (this.editor) {
				this.editor.destroy();
				this.editor = null;
			}
		}
	}
	function isSessionEventsState(snapshot) {
		return main_core.Type.isPlainObject(snapshot) && Number.isInteger(snapshot.revision) && snapshot.revision >= 0 && ['connecting', 'retrying', 'checking', 'connected', 'stopped', 'closed'].includes(snapshot.status) && Number.isInteger(snapshot.attempts) && snapshot.attempts >= 0 && Number.isFinite(snapshot.remainingMs) && snapshot.remainingMs >= 0;
	}

	/**
	 * Guards the transition against an open redirect. A control character is refused too, because a browser
	 * drops it and follows what is left as `//host`.
	 */
	function isSamePortalPath(link) {
		return main_core.Type.isStringFilled(link) && PORTAL_PATH_SHAPE.test(link) && !carriesControlCharacter(link);
	}

	/** A short opening named by the page: its own address of this portal, the code and the CSRF token. */
	function isShortLink(value) {
		return main_core.Type.isPlainObject(value) && isSamePortalPath(value.url) && main_core.Type.isStringFilled(value.code) && main_core.Type.isStringFilled(value.sessid);
	}
	function carriesControlCharacter(value) {
		return [...value].some(character => {
			const code = character.codePointAt(0);
			return code < 0x20 || code === 0x7F;
		});
	}

	/**
	 * The name as the person edits it. The extension belongs to the object and is appended by the server,
	 * so the name it answers with is compared with the entered one without the extension.
	 */
	function toEditableName(storedName, extension) {
		const suffix = `.${extension}`;
		return extension !== '' && storedName.endsWith(suffix) ? storedName.slice(0, -suffix.length) : storedName;
	}
	function hasManualHandoff(error) {
		if (!main_core.Type.isObject(error)) {
			return false;
		}
		const handoff = error.handoff;
		return handoff?.version === 1 && handoff.action === 'manual' && handoff.automaticOpenAllowed === false && handoff.readyReached === false && handoff.terminal === true && handoff.cleanupComplete === true;
	}
	function operationDeadline(operation, navigationResponseStart) {
		const {
			version,
			ageMs
		} = main_core.Type.isPlainObject(operation) ? operation : {};
		if (version !== 1 || !Number.isSafeInteger(ageMs) || ageMs < 0 || !Number.isFinite(navigationResponseStart)) {
			return OPERATION_TOTAL_MS;
		}
		return Math.min(OPERATION_TOTAL_MS, navigationResponseStart + OPERATION_TOTAL_MS - ageMs);
	}
	function firstLoadContext(deadline, now) {
		const remainingMs = Math.floor(deadline - now);
		if (remainingMs <= 0) {
			return null;
		}
		return {
			version: 1,
			remainingMs,
			helperRemainingMs: Math.min(OPERATION_TOTAL_MS, remainingMs)
		};
	}
	function expiredOperationError() {
		return {
			code: 'editor-create-failed',
			handoff: {
				version: 1,
				action: 'manual',
				automaticOpenAllowed: false,
				readyReached: false,
				terminal: true,
				cleanupComplete: true
			},
			diagnostic: {
				finalReason: 'timeout'
			}
		};
	}

	// Vendored UMD build of `@vibeoffice/helper` (zero runtime deps). We do NOT build/ship the
	// helper from its source here; the published UMD artifact is the contract; where it came
	// from is recorded in `vendor/helper.provenance.json`.
	//
	// The API is imported BY VALUE, not via a `window.*` global: under chef/rollup the
	// commonjs plugin resolves the UMD through its CommonJS branch (`m(exports)`), so the API
	// is attached to `exports`, never to `window.VibeOffice`. A side-effect import would
	// therefore leave `window.VibeOffice` undefined in the built bundle. Importing the named
	// export lets rollup-commonjs hand us the real `createEditor`.
	Vibeoffice.setHelper({
		createEditor: helper_umdExports.createEditor
	});

	exports.RecoveryNotice = RecoveryNotice;
	exports.Vibeoffice = Vibeoffice;

})(this.BX.Disk.Editor = this.BX.Disk.Editor || {}, BX, BX.Event, BX, BX.UI.Accessibility, BX.UI, window, BX, BX.Disk, BX.UI, BX.UI.Notification);
//# sourceMappingURL=editor-vibeoffice.bundle.js.map
