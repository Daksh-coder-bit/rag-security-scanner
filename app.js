const explanationBox = document.getElementById("explanationBox");
const scanBtn = document.getElementById("scanBtn");
const clearBtn = document.getElementById("clearBtn");
const sampleBtn = document.getElementById("sampleBtn");
const themeBtn = document.getElementById("themeBtn");
const copyBtn = document.getElementById("copyBtn");
const payloadEl = document.getElementById("payload");
const attackTypeEl = document.getElementById("attackType");
const confidenceValEl = document.getElementById("confidenceVal");
const confBarEl = document.getElementById("confBar");
const rawJsonEl = document.getElementById("rawJson");
const overlayEl = document.getElementById("overlay");
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const severityBadge = document.getElementById("severityBadge");
const toast = document.getElementById("toast");
const historyBody = document.getElementById("historyBody");
const historyCount = document.getElementById("historyCount");
const ragStats = document.getElementById("ragStats");
let history = [];
function setStatus(state, text){
  statusText.textContent = text;
  statusDot.style.background =
    state === "ok" ? "rgba(34,197,94,0.85)" :
    state === "warn" ? "rgba(245,158,11,0.85)" :
    state === "err" ? "rgba(239,68,68,0.85)" :
    "rgba(255,255,255,0.25)";
}
function showLoading(show){
  overlayEl.classList.toggle("show", show);
  scanBtn.disabled = show;
}
function clamp01(x){
  if (isNaN(x)) return 0;
  return Math.max(0, Math.min(1, x));
}
function severityFrom(conf, attack){
  const c = clamp01(conf);

  if (attack === "normal") return {label:"SAFE", css:"safe"};

  if (c >= 0.75) return {label:"HIGH", css:"high"};

  if (c >= 0.40) return {label:"MEDIUM", css:"med"};

  return {label:"LOW", css:"unk"};

}

/* ---------------- RESULT UI ---------------- */

function renderResult(data){
  const attack = data.attack ?? "—";

  let confidence = Number(data.confidence ?? 0);
  
  if(confidence > 1){
    confidence = confidence / 100;
  }
  
  confidence = clamp01(confidence);
  
  attackTypeEl.textContent = attack;
  
  confidenceValEl.textContent = `${Math.round(confidence*100)}%`;
  
  confBarEl.style.width = `${Math.round(confidence*100)}%`;

  const sev = severityFrom(confidence, attack);

  severityBadge.textContent = sev.label;
  severityBadge.className = `badge ${sev.css}`;

  const rawData = {...data};
  delete rawData.explanation;

  rawJsonEl.textContent = JSON.stringify(rawData,null,2);

  explanationBox.textContent = data.explanation || "No explanation available.";
  if(data.rag_summary){
      ragStats.innerHTML = `
      <b>RAG Security Scan</b><br>
      Tests Run: ${data.rag_summary.tests}<br>
      Threats Found: ${data.rag_summary.threats}<br>
      Severity: ${data.rag_summary.severity}
      `;

  }
  setStatus("ok","Scan complete");
}

/* ---------------- HISTORY ---------------- */

function addToHistory(payload,data){

  const t = new Date();

  history.unshift({

    time: t.toLocaleTimeString(),
    payload: payload,
    attack: data.attack ?? "—",
    confidence: clamp01(Number(data.confidence ?? 0)),
    severity: severityFrom(Number(data.confidence ?? 0),data.attack ?? "").label

  });

  history = history.slice(0,10);

  renderHistory();

}

function renderHistory(){

  historyCount.textContent = `${history.length} scans`;

  if(history.length === 0){

    historyBody.innerHTML =
    `<tr class="empty"><td colspan="5">No scans yet</td></tr>`;

    return;

  }

  historyBody.innerHTML = history.map(h=>`

    <tr>
      <td>${h.time}</td>
      <td>${truncate(h.payload,60)}</td>
      <td>${h.attack}</td>
      <td>${Math.round(h.confidence*100)}%</td>
      <td>${h.severity}</td>
    </tr>

  `).join("");

}

/* ---------------- UTIL ---------------- */

function truncate(str,n){

  if(!str) return "";

  return str.length>n ? str.slice(0,n-1)+"…" : str;

}

/* ---------------- MAIN SCAN ---------------- */

async function scan(){

  const payload = payloadEl.value.trim();

  if(!payload){

    setStatus("warn","Enter URL or payload");

    return;

  }

  showLoading(true);

  setStatus("warn","Scanning...");

  try{

    const res = await fetch("/scan",{

      method:"POST",

      headers:{"Content-Type":"application/json"},

      body:JSON.stringify({payload})

    });

    const data = await res.json();

    renderResult(data);

    addToHistory(payload,data);

  }

  catch(e){

    setStatus("err","Scan failed");

    rawJsonEl.textContent = String(e);

  }

  finally{

    showLoading(false);

  }

}

/* ---------------- DOWNLOAD REPORT ---------------- */

async function downloadReport(){

  const data = {

    payload:payloadEl.value,
    attack:attackTypeEl.textContent,
    confidence:confidenceValEl.textContent,
    explanation:explanationBox.textContent

  };

  const res = await fetch("/download_report",{

    method:"POST",

    headers:{"Content-Type":"application/json"},

    body:JSON.stringify(data)

  });

  const result = await res.json();

  window.open(result.report,"_blank");

}

/* ---------------- COPY ---------------- */

function copyRaw(){

  navigator.clipboard.writeText(rawJsonEl.textContent)

  .then(()=>showToast("Copied"))

}

/* ---------------- TOAST ---------------- */

function showToast(msg){

  toast.textContent = msg;

  toast.classList.add("show");

  setTimeout(()=>toast.classList.remove("show"),1000);

}

/* ---------------- CLEAR ---------------- */

function clearAll(){

  payloadEl.value="";

  attackTypeEl.textContent="—";

  confidenceValEl.textContent="—";

  confBarEl.style.width="0%";

  rawJsonEl.textContent="{ }";

  explanationBox.textContent="—";

  ragStats.innerHTML="";

  severityBadge.textContent="—";

  setStatus("idle","Idle");

}

/* ---------------- SAMPLE ---------------- */

function loadSample(){

  payloadEl.value = "<script>alert(1)</script>";

}

/* ---------------- THEME ---------------- */

function toggleTheme(){

  document.body.classList.toggle("light");

}

/* ---------------- EVENTS ---------------- */

scanBtn.addEventListener("click",scan);

clearBtn.addEventListener("click",clearAll);

sampleBtn.addEventListener("click",loadSample);

themeBtn.addEventListener("click",toggleTheme);

copyBtn.addEventListener("click",copyRaw);

document.getElementById("downloadReport")
.addEventListener("click",downloadReport);

/* ---------------- INIT ---------------- */

clearAll();

renderHistory();