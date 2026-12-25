// 처음 열 때 앱의 조각(스크립트) 하나를 못 받으면 화면은 멀쩡해 보이는데 아무것도 안 눌린다. 홈 화면 앱에는
// 새로 고침 버튼도 없어 껐다 켜야 한다. 그래서 앱보다 먼저 도는 이 짧은 코드가 지켜보다가 저절로 다시 연다.
// 배포 직후처럼 조각을 새로 받는데 연결이 약할 때 생긴다.
// 앱이 움직이기 시작하면 components/boot-done.tsx 가 표시(UP)를 남기고, 그 뒤에는 관여하지 않는다.

export const BOOT_UP = "mkcloudUp";
export const BOOT_TRIES = "mkcloud-boot";

export const BOOT_SCRIPT = `(function(){
var missed=false,armed=false;
function again(){
if(window.${BOOT_UP})return;
if(!navigator.onLine){addEventListener("online",again,{once:true});return}
var n=0;
try{n=+sessionStorage.getItem("${BOOT_TRIES}")||0;sessionStorage.setItem("${BOOT_TRIES}",n+1)}catch(e){n=3}
setTimeout(function(){
if(window.${BOOT_UP})return;
try{var t=document.querySelector("textarea.composer-input");if(t&&t.value)localStorage.setItem("mkcloud-draft",t.value)}catch(e){}
location.reload();
},Math.min(n*n,30)*1000);
}
function arm(){if(missed&&!armed&&document.readyState==="complete"){armed=true;setTimeout(again,1200)}}
addEventListener("error",function(e){
var s=e.target;
if(s&&s.tagName==="SCRIPT"&&s.src.indexOf("/_next/static/")>0){missed=true;arm()}
},true);
addEventListener("load",arm);
})()`;
