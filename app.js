import { initializeApp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, updateDoc, deleteDoc, doc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);
let aspirations = [];
let selectedId = null;
let unsubscribe = null;

const loginView = $("loginView"), appView = $("appView");

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("loginError").textContent = "";
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (err) {
    $("loginError").textContent = "Login gagal. Periksa email dan password.";
  }
});
$("logoutBtn").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, user => {
  if (user) {
    loginView.classList.add("hidden");
    appView.classList.remove("hidden");
    $("userEmail").textContent = user.email || "";
    startData();
  } else {
    appView.classList.add("hidden");
    loginView.classList.remove("hidden");
    if (unsubscribe) unsubscribe();
  }
});

function startData(){
  if(unsubscribe) unsubscribe();
  const q = query(collection(db,"aspirasi"), orderBy("createdAt","desc"));
  unsubscribe = onSnapshot(q, snap => {
    aspirations = snap.docs.map(d => ({id:d.id,...d.data()}));
    renderAll();
  }, () => {
    $("recentList").innerHTML = '<div class="empty">Tidak dapat memuat data. Periksa konfigurasi Firebase dan Firestore Rules.</div>';
  });
}

document.querySelectorAll("[data-section]").forEach(btn => btn.addEventListener("click", () => showSection(btn.dataset.section)));
function showSection(name){
  ["dashboard","aspirasi","tambah"].forEach(s => $(s+"Section").classList.toggle("hidden",s!==name));
  document.querySelectorAll(".nav-item").forEach(n=>n.classList.toggle("active",n.dataset.section===name));
  $("pageTitle").textContent = name==="tambah" ? "Tambah Aspirasi" : name[0].toUpperCase()+name.slice(1);
}
function statusClass(s){return s==="Diproses"?"proses":s==="Selesai"?"selesai":""}
function formatDate(ts){
  if(!ts) return "-";
  const d=ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"});
}
function itemHTML(a){
  return `<div class="item" data-id="${a.id}">
    <div><div class="item-title">${escapeHTML(a.judul||"Tanpa judul")}</div>
    <div class="item-meta">${escapeHTML(a.nama||"-")} · ${escapeHTML(a.kelas||"-")} · ${escapeHTML(a.kategori||"-")} · ${formatDate(a.createdAt)}</div></div>
    <span class="badge ${statusClass(a.status)}">${escapeHTML(a.status||"Baru")}</span>
  </div>`;
}
function renderAll(){
  const total=aspirations.length, baru=aspirations.filter(a=>(a.status||"Baru")==="Baru").length, proses=aspirations.filter(a=>a.status==="Diproses").length, selesai=aspirations.filter(a=>a.status==="Selesai").length;
  $("statTotal").textContent=total; $("statBaru").textContent=baru; $("statProses").textContent=proses; $("statSelesai").textContent=selesai;
  $("recentList").innerHTML=aspirations.slice(0,5).map(itemHTML).join("") || '<div class="empty">Belum ada aspirasi.</div>';
  renderFiltered();
  document.querySelectorAll(".item").forEach(x=>x.addEventListener("click",()=>openDetail(x.dataset.id)));
}
function renderFiltered(){
  const term=$("searchInput").value.toLowerCase(), st=$("statusFilter").value;
  const data=aspirations.filter(a=>{
    const text=[a.judul,a.kategori,a.nama,a.kelas,a.isi].join(" ").toLowerCase();
    return text.includes(term) && (!st || (a.status||"Baru")===st);
  });
  $("aspirasiList").innerHTML=data.map(itemHTML).join("") || '<div class="empty">Tidak ada data yang cocok.</div>';
  document.querySelectorAll("#aspirasiList .item").forEach(x=>x.addEventListener("click",()=>openDetail(x.dataset.id)));
}
$("searchInput").addEventListener("input",renderFiltered);
$("statusFilter").addEventListener("change",renderFiltered);

$("aspirasiForm").addEventListener("submit",async e=>{
  e.preventDefault(); $("formMessage").textContent="";
  try{
    await addDoc(collection(db,"aspirasi"),{
      nama:$("nama").value.trim(), kelas:$("kelas").value.trim(), kategori:$("kategori").value,
      judul:$("judul").value.trim(), isi:$("isi").value.trim(), status:"Baru",
      createdAt:serverTimestamp(), updatedAt:serverTimestamp(), updatedBy:auth.currentUser?.email||""
    });
    e.target.reset(); $("formMessage").textContent="Aspirasi berhasil disimpan."; showSection("aspirasi");
  }catch(err){$("formMessage").textContent="Gagal menyimpan aspirasi. Periksa Firebase.";}
});

function openDetail(id){
  const a=aspirations.find(x=>x.id===id); if(!a)return; selectedId=id;
  $("detailTitle").textContent=a.judul||"Detail Aspirasi";
  $("detailStatus").value=a.status||"Baru";
  $("detailContent").innerHTML=`<div class="detail-row"><b>Pengirim</b>${escapeHTML(a.nama||"-")} (${escapeHTML(a.kelas||"-")})</div>
  <div class="detail-row"><b>Kategori</b>${escapeHTML(a.kategori||"-")}</div>
  <div class="detail-row"><b>Tanggal</b>${formatDate(a.createdAt)}</div>
  <div class="detail-row"><b>Isi</b>${escapeHTML(a.isi||"-")}</div>`;
  $("detailDialog").showModal();
}
$("closeDialog").onclick=()=>$("detailDialog").close();
$("saveStatusBtn").onclick=async()=>{
  if(!selectedId)return;
  await updateDoc(doc(db,"aspirasi",selectedId),{status:$("detailStatus").value,updatedAt:serverTimestamp(),updatedBy:auth.currentUser?.email||""});
  $("detailDialog").close();
};
$("deleteBtn").onclick=async()=>{
  if(!selectedId)return;
  if(confirm("Hapus aspirasi ini?")){await deleteDoc(doc(db,"aspirasi",selectedId));$("detailDialog").close();}
};
function escapeHTML(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));}
