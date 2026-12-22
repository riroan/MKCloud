// 연결이 없을 때 보여주는 화면 (서비스 워커가 기기에 넣어 둔다 — app/sw.js).
// 이때는 앱의 스크립트·스타일을 못 받을 수 있어 HTML 한 장에 다 담는다.
// 여기서 쓴 글은 앱과 같은 보관함(components/chat/outbox.ts 의 mkcloud-outbox)에 들어가 연결되면 앱이 보낸다.
import { CLOUD_PATH } from "@/lib/brand-icon";

export const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#0b0e14" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f3f5f9" media="(prefers-color-scheme: light)">
<title>MKCloud</title>
<style>
:root{color-scheme:dark light;--app:#0b0e14;--box:#161b26;--line:#262d3b;--text:#eef1f6;--dim:#a3acbd;--accent:#7cb0ff;--ink:#0b0e14;--bubble:#1d2c4a}
@media (prefers-color-scheme:light){:root{--app:#f3f5f9;--box:#fff;--line:#d5dbe6;--text:#121722;--dim:#566074;--accent:#1257c8;--ink:#fff;--bubble:#dbe8ff}}
*{box-sizing:border-box;margin:0}
body{font:-apple-system-body;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;background:var(--app);color:var(--text);min-height:100dvh;display:flex;flex-direction:column;line-height:1.5}
main{flex:1;width:100%;max-width:40rem;margin:0 auto;padding:max(env(safe-area-inset-top),1.5rem) 1rem 1rem;display:flex;flex-direction:column}
.top{margin:auto 0;padding:2rem 0;text-align:center}
svg{width:3rem;height:3rem;fill:var(--accent)}
h1{font-size:1.2em;margin-top:.75rem}
.dim{color:var(--dim);font-size:.9em;margin-top:.35rem}
button.again{margin-top:1rem;min-height:2.75rem;padding:.5rem 1.1rem;border:1px solid var(--line);border-radius:999px;background:var(--box);color:var(--text);font:inherit;font-weight:600}
ul{list-style:none;padding:0;display:flex;flex-direction:column;align-items:flex-end;gap:.25rem}
li{max-width:82%;background:var(--bubble);border-radius:1.1rem 1.1rem .4rem 1.1rem;padding:.6rem .9rem;white-space:pre-wrap;overflow-wrap:anywhere}
#wait{text-align:right;margin-bottom:.25rem}
form{position:sticky;bottom:0;display:flex;gap:.5rem;align-items:flex-end;width:100%;max-width:40rem;margin:0 auto;padding:.6rem 1rem max(env(safe-area-inset-bottom),.75rem);background:var(--app)}
textarea{flex:1;min-width:0;min-height:2.75rem;max-height:40dvh;resize:none;border:1px solid var(--line);border-radius:1.4rem;background:var(--box);color:var(--text);font:inherit;padding:.6rem 1rem;outline:none}
textarea:focus{border-color:var(--accent)}
form button{min-height:2.75rem;padding:.5rem 1.1rem;border:0;border-radius:999px;background:var(--accent);color:var(--ink);font:inherit;font-weight:600}
</style>
</head>
<body>
<main>
<div class="top">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CLOUD_PATH}"/></svg>
<h1>지금은 연결이 안 돼</h1>
<p class="dim">글은 써 둘 수 있어. 연결되면 저절로 보낼게.</p>
<button type="button" class="again" id="again">다시 연결</button>
</div>
<ul id="list"></ul>
<p class="dim" id="wait" role="status"></p>
</main>
<form id="form">
<textarea id="text" rows="1" maxlength="20000" placeholder="메시지" aria-label="메시지"></textarea>
<button type="submit">담기</button>
</form>
<script>
(function(){
var OUT="mkcloud-outbox",DRAFT="mkcloud-draft",$=function(i){return document.getElementById(i)},text=$("text"),busy=false;
function read(){try{var l=JSON.parse(localStorage.getItem(OUT)||"[]");return Array.isArray(l)?l:[]}catch(e){return[]}}
function draw(){var l=read();$("list").textContent="";l.forEach(function(n){var li=document.createElement("li");li.textContent=n.text;$("list").appendChild(li)});$("wait").textContent=l.length?"연결되면 보낼 글 "+l.length+"개":""}
function size(){text.style.height="auto";text.style.height=text.scrollHeight+2+"px"}
function save(){try{text.value?localStorage.setItem(DRAFT,text.value):localStorage.removeItem(DRAFT)}catch(e){}}
try{text.value=localStorage.getItem(DRAFT)||""}catch(e){}
text.addEventListener("input",function(){save();size()});
$("form").addEventListener("submit",function(e){
e.preventDefault();var v=text.value.trim();if(!v)return;
var note={key:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12),text:v,device:/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)?"mobile":"desktop"};
try{localStorage.setItem(OUT,JSON.stringify(read().concat(note)))}catch(err){$("wait").textContent="이 기기에 담지 못했어 — 저장 공간을 확인해줘";return}
text.value="";save();size();draw();scrollTo(0,document.body.scrollHeight);
});
function check(){
if(busy||document.visibilityState!=="visible")return;busy=true;
fetch("/api/health?probe=live",{cache:"no-store"}).then(function(r){if(r.ok)location.pathname==="/offline"||read().length?location.replace("/"):location.reload()}).catch(function(){}).then(function(){busy=false});
}
$("again").addEventListener("click",check);
addEventListener("online",check);document.addEventListener("visibilitychange",check);setInterval(check,5000);
size();draw();
})();
</script>
</body>
</html>
`;
