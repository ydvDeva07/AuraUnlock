

const $ = id => document.getElementById(id);
const video = $("video");
const scanner = $("scanner");

let human;
const config = {
 backend: "webgl",
 modelBasePath: "https://vladmandic.github.io/human-models/models/",
 cacheSensitivity: 0,
 face: {
  enabled:true,
  detector:{rotation:true},
  mesh:{enabled:true},
  description:{enabled:true},
  emotion:{enabled:false},
  iris:{enabled:false},
  antispoof:{enabled:false},
  liveness:{enabled:false}
 },
 body:{enabled:false},
 hand:{enabled:false},
 object:{enabled:false},
 gesture:{enabled:false}
};

let profile = [];
let busy = false;
let cancelled = false;
let stream = null;
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));

function controls(){
 $("enroll").disabled = busy;
 $("verify").disabled = busy || !profile.length;
 $("preview").disabled = busy;
 $("cancel").disabled = !busy;
 $("clear").disabled = busy || !profile.length;
}

let collapseTimer;
let settleAnimations=[];
function progress(value){
 scanner.style.setProperty("--bar",Math.max(0,Math.min(value,1))*100+"%");
 if(value===0){
  clearTimeout(collapseTimer);
  settleAnimations.forEach(a=>a.cancel());
  settleAnimations=[];
  $("compact").textContent="Ready to scan";
 }
 scanner.style.setProperty("--progress",Math.round(value*360)+"deg");
}

function stopCamera(){
 if(stream) stream.getTracks().forEach(track=>track.stop());
 stream=null;
 video.srcObject=null;
 video.hidden=true;
}

function similarity(a,b){
 let dot=0,na=0,nb=0;
 for(let i=0;i<a.length;i++){
  dot+=a[i]*b[i];
  na+=a[i]*a[i];
  nb+=b[i]*b[i];
 }
 return dot/(Math.sqrt(na*nb)||1);
}

function success(title,message){
 const rings=[...scanner.querySelectorAll(".orbital-ring")];
 const starts=rings.map(r=>getComputedStyle(r).transform);
 stopCamera();
 progress(1);
 clearTimeout(collapseTimer);
 scanner.className="scanner success";
 $("compact").textContent=title;
 if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
  settleAnimations=rings.map((ring,i)=>ring.animate([{transform:starts[i]},{transform:"none"}],{duration:340,easing:"cubic-bezier(.18,.82,.22,1)"}));
 }
 collapseTimer=setTimeout(()=>{
  if(scanner.classList.contains("success"))scanner.classList.add("collapsed");
 },1350);
 $("symbol").textContent="✓";
 $("symbol").hidden=false;
 $("title").textContent=title;
 $("status").textContent=message;
}

async function scan(mode){
 if(busy)return;
 if(mode==="enroll" && !confirm("Enroll your own face? The face profile stays in memory until the page closes."))return;

 busy=true;
 cancelled=false;
 controls();
 progress(0);
 scanner.className="scanner scanning";
 $("symbol").textContent="◎";
 $("symbol").hidden=false;
 $("title").textContent="Getting ready";
 $("status").textContent="Loading recognition models...";
 let samples=[];
 let streak=0;

 try{
  if(!human){const {default:Human}=await import("@vladmandic/human");human=new Human(config);}
  await human.load();
  if(cancelled)return;

  if(!navigator.mediaDevices?.getUserMedia)
   throw new Error("Open the preview in a secure browser tab.");

  stream=await navigator.mediaDevices.getUserMedia({
   video:{width:{ideal:480},height:{ideal:360}},
   audio:false
  });
  if(cancelled)return;

  video.srcObject=stream;
  video.hidden=false;
  await video.play();
  $("symbol").hidden=true;
  $("title").textContent="Scanning face";

  const deadline=Date.now()+45000;

  while(!cancelled && Date.now()<deadline){
   const result=await human.detect(video);
   if(cancelled)break;

   const face=result.face?.length===1?result.face[0]:null;
   const embedding=face?.embedding;

   if(!embedding?.length || face.box[2]<65){
    streak=0;
    $("status").textContent="Center your face in the small camera preview.";
   }else if(mode==="enroll"){
    samples.push(Array.from(embedding));
    progress(samples.length/8);
    $("status").textContent="Slowly move your head. "+samples.length+"/8";
    if(samples.length>=8){
     profile=samples;
     success("Face enrolled","Your temporary profile is ready.");
     return;
    }
   }else{
    const score=Math.max(...profile.map(p=>similarity(p,embedding)));
    if(score>=0.65){
     streak++;
     progress(Math.min(streak/5,1));
     $("status").textContent="Checking your face...";
     if(streak>=5){
      success("Face verified","Welcome back.");
      return;
     }
    }else{
     streak=0;
     progress(0);
     $("status").textContent="Face not recognized. Try again.";
    }
   }
   await sleep(250);
  }

  $("title").textContent=cancelled?"Scan cancelled":"Try again";
  $("status").textContent=cancelled?"Camera stopped.":"Recognition timed out.";

 }catch(error){
  $("title").textContent="Unable to scan";
   $("status").textContent=error.message || String(error);

 }finally{
  stopCamera();
  busy=false;
  if(!scanner.classList.contains("success")){
   scanner.className=cancelled?"scanner":"scanner failure";
   $("symbol").hidden=false;
   $("symbol").textContent=cancelled?"◎":"!";
  }
  controls();
 }
}

$("enroll").onclick=()=>scan("enroll");
$("verify").onclick=()=>scan("verify");
$("clear").onclick=()=>{
 profile=[];
 controls();
 progress(0);
 scanner.className="scanner";
 $("symbol").textContent="◎";
 $("title").textContent="Face verification";
 $("status").textContent="Profile cleared.";
};
$("cancel").onclick=()=>{
 cancelled=true;
 stopCamera();
};

$("preview").onclick=async()=>{
 if(busy)return;
 busy=true;
 cancelled=false;
 controls();
 progress(0);
 scanner.className="scanner scanning";
 $("title").textContent="Animation preview";
 $("status").textContent="Animation demonstration · Camera off.";
 $("symbol").textContent="◎";
 $("symbol").hidden=false;
 const started=performance.now();
 while(!cancelled){
  const fraction=Math.min(1,(performance.now()-started)/1650);
  progress(fraction);
  if(fraction>=1)break;
  await new Promise(requestAnimationFrame);
 }
 if(!cancelled)success("Preview complete","Animation finished.");
 else{
  scanner.className="scanner";
  progress(0);
  $("title").textContent="Preview cancelled";
  $("status").textContent="Ready when you are.";
 }
 busy=false;
 controls();
};

window.addEventListener("pagehide",stopCamera);
controls();