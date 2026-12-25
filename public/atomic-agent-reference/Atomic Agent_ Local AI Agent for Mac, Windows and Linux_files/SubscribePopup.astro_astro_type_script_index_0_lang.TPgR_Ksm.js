(function(){var r="aa_subpop_seen",g=1200;function u(){var n=document.getElementById("subscribe-popup");if(!n||n.dataset.bound==="1")return;n.dataset.bound="1";var d=!1,a=null;function m(){try{return sessionStorage.getItem(r)==="1"}catch{return!1}}function v(){try{sessionStorage.setItem(r,"1")}catch{}}function s(t,o){if(!(!t&&m())){v(),a=document.activeElement,n.hidden=!1,n.offsetWidth,n.classList.add("is-open"),document.addEventListener("keydown",p);var i=n.querySelector(".sub__input");i&&setTimeout(function(){i.focus()},60),window.gtag&&window.gtag("event","subscribe_popup_shown",{source:o||"popup"})}}function h(){n.classList.remove("is-open"),document.removeEventListener("keydown",p),setTimeout(function(){n.hidden=!0},260),a&&a.focus&&a.focus()}function p(t){t.key==="Escape"&&h()}n.querySelectorAll("[data-close]").forEach(function(t){t.addEventListener("click",h)}),document.addEventListener("subscribe:success",function(t){var o=t.detail||{};o.source!=="popup"&&o.source!=="mobile_link"&&o.source!=="download"||(o.source==="mobile_link"&&n.querySelectorAll("[data-mobile]").forEach(function(i){i.innerHTML=i.dataset.mobile||""}),n.classList.add("is-success"))});var w="https://atomicagent.io/",e="https://github.com/AtomicBot-ai/atomic-agent",f=[`running @atomicagent_io on my own machine. no cloud, no api keys, the model runs right on my laptop

`+e,`@atomicagent_io runs local models fully offline now. my prompts and files stay on my machine

`+e,`finally an agent where the model runs on-device. @atomicagent_io keeps my work local

`+e,`@atomicagent_io keeps my prompts and files on my own machine. local models, fully offline

`+e,`no cloud, no accounts, my files stay on my laptop. @atomicagent_io runs the model locally, one click

`+e,`small local models usually feel sluggish. @atomicagent_io's turboquant build is the first time they've actually felt fast

`+e,`surprised how quick a local model can be. @atomicagent_io uses a turboquant llama.cpp build and even the small ones keep up

`+e,`@atomicagent_io runs local models that are genuinely fast, not just private. turboquant makes the smaller ones hold up

`+e,`@atomicagent_io runs local models on my own machine and they're actually snappy. turboquant does the heavy lifting

`+e,`didn't expect a local agent to feel this responsive. @atomicagent_io's turboquant keeps even the lighter models quick

`+e,`running @atomicagent_io with no usage meter in the background. it's on my own machine, so there's nothing to bill

`+e,`no per-token pricing, no monthly api bill. @atomicagent_io runs the model locally and that's the whole cost

`+e,`the nicest part of @atomicagent_io: it runs without a token counter ticking. everything's on my machine

`+e,`@atomicagent_io still works with the wifi off. the model runs locally, so no connection needed

`+e,`@atomicagent_io doesn't need the internet to think. runs entirely on my own hardware, offline

`+e,`no outage, no rate limit, no "service unavailable". @atomicagent_io runs the model right on my machine

`+e,`works on a plane, works offline, works when the api is down. that's @atomicagent_io running models locally

`+e,`with @atomicagent_io i pick the model, it runs on my hardware, and nothing depends on someone else's servers

`+e,`full control over the model my agent uses. @atomicagent_io is local, it's mine, one click

`+e,`@atomicagent_io runs whatever model i choose, on the machine i own. no vendor deciding for me

`+e,`my hardware, my model, my rules. @atomicagent_io runs it all locally, no cloud needed

`+e,`@atomicagent_io running a local model on my own machine, one click, fully offline. private and fast

`+e,`@atomicagent_io just works: my model, my machine, no cloud, and genuinely quick thanks to turboquant

`+e,`quietly impressed with @atomicagent_io. runs models locally, keeps my work on my machine, still feels fast

`+e,`turns out you don't need the cloud for a capable agent. @atomicagent_io runs local models on my own hardware, offline and snappy

`+e],b=f[Math.floor(Math.random()*f.length)],y=n.querySelector("#pop-share-x");y&&(y.href="https://twitter.com/intent/tweet?text="+encodeURIComponent(b));var l=n.querySelector("#pop-share-copy"),c=n.querySelector(".pop__share-copy-label");l&&c&&l.addEventListener("click",function(){var t=function(){l.classList.add("is-copied"),c.textContent="Copied!",setTimeout(function(){l.classList.remove("is-copied"),c.textContent="Copy link"},1800)};navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(w).then(t,t):t()}),document.addEventListener("atomic:install-copied",function(){d||m()||(d=!0,setTimeout(function(){s()},g))}),document.addEventListener("atomic:desktop-mobile",function(){n.hidden&&(n.classList.contains("is-success")||n.classList.add("is-mobile"),n.setAttribute("aria-labelledby","pop-title-mobile"),s(!0,"mobile_link"))}),document.addEventListener("atomic:desktop-waitlist",function(){n.hidden&&s(!0,"desktop_download")}),document.addEventListener("atomic:desktop-download",function(t){n.hidden&&(n.classList.contains("is-success")||n.classList.add("is-dl"),n.setAttribute("aria-labelledby","pop-title-dl"),s(!0,"download"))})}u(),document.addEventListener("astro:page-load",u)})();
