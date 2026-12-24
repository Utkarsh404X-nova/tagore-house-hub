// Add only the Supabase Project URL and publishable/anon key here.
// NEVER place a service_role or secret key in browser code or a public repository.
const SUPABASE_URL = "https://diayywipunanyrwhppxu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Tr9NIk2TXIXoMqzr69OxOQ_P515pysI";
const backendReady = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
const db = backendReady ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const ROLES = ["Girls Vice Captain","Boys Vice Captain","Girls CLA Captain","Boys CLA Captain","Girls House Captain","Boys House Captain","Girls House Publisher","Boys House Publisher"];
const $ = id => document.getElementById(id);
let cache = {students:[], leadership:[], duties:[], events:[], announcements:[], proposals:[]};
let isAdmin = false;

function esc(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function points(s){return Number(s.participation||0)*2+Number(s.wins||0)*10+Number(s.achievement_points||0);}
function ranked(list){
  let last=null, rank=0;
  return [...list].sort((a,b)=>points(b)-points(a)||a.name.localeCompare(b.name)).map((s,i)=>{
    const p=points(s); if(p!==last)rank=i+1; last=p; return {...s,rank,points:p};
  });
}
function setStatus(id,msg){$(id).textContent=msg;}
function emptyCard(msg){return `<article class="info-card"><p>${esc(msg)}</p></article>`;}
function render(){
  $("leadershipGrid").innerHTML=ROLES.map(role=>{
    const x=cache.leadership.find(v=>v.role===role);
    const image=x?.photo_url?`<img class="avatar" src="${esc(x.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<div class="avatar">T</div>`;
    return `<article class="leader-card">${image}<h3>${esc(role)}</h3><p>${x?.student_name?esc(x.student_name):"To be announced"}</p><p>${x?.class_name?esc(x.class_name):""}</p></article>`;
  }).join("");
  const list=(items,kind)=>items.length?items.map(x=>`<article class="info-card"><span class="tag">${esc(kind==="duty"?"ASSEMBLY DUTY":x.status||kind.toUpperCase())}</span><h3>${esc(x.title)}</h3><p>${kind==="duty"?"Assigned to: "+esc(x.assigned_to):""}</p><p>${esc(x.event_date||x.duty_date||"Date to be announced")}</p><p>${esc(x.details||x.notes||"")}</p></article>`).join(""):emptyCard("Nothing has been published here yet.");
  $("dutiesGrid").innerHTML=list(cache.duties,"duty");
  $("eventsGrid").innerHTML=list(cache.events,"event");
  $("announcementsGrid").innerHTML=cache.announcements.length?cache.announcements.map(x=>`<article class="info-card"><span class="tag">ANNOUNCEMENT</span><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p><p>${new Date(x.created_at).toLocaleDateString()}</p></article>`).join(""):emptyCard("No announcements yet.");
  const ranks=ranked(cache.students);
  $("leaderboardBody").innerHTML=ranks.length?ranks.map(s=>`<tr><td>${s.rank}</td><td>${esc(s.name)}</td><td>${esc(s.class_name)}</td><td>${s.participation}</td><td>${s.wins}</td><td><b>${s.points}</b></td></tr>`).join(""):`<tr><td colspan="6">No public student profiles have been added.</td></tr>`;
  $("statStudents").textContent=cache.students.length;
  $("statEvents").textContent=cache.events.length;
  $("statDuties").textContent=cache.duties.filter(x=>x.duty_date).length;
  $("statPoints").textContent=cache.students.reduce((n,s)=>n+points(s),0);
  if(isAdmin)renderAdminLists();
}
async function fetchTable(table,select="*"){
  const {data,error}=await db.from(table).select(select);
  if(error)throw error; return data||[];
}
async function loadAll(){
  if(!db){render();return;}
  try{
    const [students,leadership,duties,events,announcements]=await Promise.all([
      fetchTable("students_public"),fetchTable("leadership"),fetchTable("assembly_duties"),fetchTable("events"),fetchTable("announcements")
    ]);
    cache={...cache,students,leadership,duties,events,announcements};
    render();
  }catch(e){console.error(e);setStatus("adminMessage","Could not load database: "+e.message);}
}
function fillRoles(){ $("leaderRole").innerHTML=ROLES.map(r=>`<option>${esc(r)}</option>`).join("");}
async function ensureAdmin(){
  const {data:{user}}=await db.auth.getUser();
  if(!user)return false;
  const {data,error}=await db.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
  if(error)throw error;
  return Boolean(data);
}
function formRow(form){
  const obj=Object.fromEntries(new FormData(form).entries());
  for(const k of ["participation","wins","achievement_points"]) if(k in obj)obj[k]=Number(obj[k]||0);
  if("display_public" in obj)obj.display_public=new FormData(form).has("display_public");
  for(const k of ["duty_date","event_date"]) if(obj[k]==="")obj[k]=null;
  return obj;
}
async function saveForm(formId,table,success){
  const form=$(formId); const row=formRow(form);
  const {error}=await db.from(table).insert(row);
  if(error)throw error; form.reset();setStatus("adminMessage",success);await loadAll();
}
async function deleteRecord(table,id){
  if(!confirm("Delete this record? This cannot be undone."))return;
  const {error}=await db.from(table).delete().eq("id",id);
  if(error){setStatus("adminMessage",error.message);return;}
  setStatus("adminMessage","Record deleted.");await loadAll();
}
function renderAdminLists(){
  const groups=[
    ["Students","students","name"],["Assembly duties","assembly_duties","title"],
    ["Events","events","title"],["Announcements","announcements","title"]
  ];
  $("manageLists").innerHTML=groups.map(([label,table,key])=>{
    const rows=cache[table==="assembly_duties"?"duties":table]||[];
    return `<div class="manage-box"><h4>${label}</h4>${rows.length?rows.map(x=>`<div class="manage-row"><span>${esc(x[key])}</span><button class="delete-btn" data-table="${table}" data-id="${x.id}">Delete</button></div>`).join(""):`<span class="muted">No records</span>`}</div>`;
  }).join("");
  $("manageLists").querySelectorAll("[data-table]").forEach(b=>b.addEventListener("click",()=>deleteRecord(b.dataset.table,b.dataset.id)));
  loadProposals();
}
async function loadProposals(){
  if(!db||!isAdmin)return;
  const {data,error}=await db.from("proposals").select("*").order("created_at",{ascending:false});
  if(error){$("proposalAdminList").textContent=error.message;return;}
  cache.proposals=data||[];
  $("proposalAdminList").innerHTML=cache.proposals.length?cache.proposals.map(p=>`<div class="manage-row"><span><b>${esc(p.title)}</b> — ${esc(p.display_name||"Anonymous")} <small>(${esc(p.status)})</small></span><span>${p.status==="pending"?`<button class="approve-btn" data-approve="${p.id}">Approve</button>`:""} <button class="delete-btn" data-proposal-delete="${p.id}">Delete</button></span></div><p class="muted">${esc(p.description)}</p>`).join(""):"No idea submissions yet.";
  $("proposalAdminList").querySelectorAll("[data-approve]").forEach(b=>b.addEventListener("click",async()=>{
    const {error}=await db.from("proposals").update({status:"approved"}).eq("id",b.dataset.approve);
    if(error)setStatus("adminMessage",error.message);else{setStatus("adminMessage","Idea approved.");await loadProposals();}
  }));
  $("proposalAdminList").querySelectorAll("[data-proposal-delete]").forEach(b=>b.addEventListener("click",async()=>{
    if(!confirm("Delete this suggestion?"))return;
    const {error}=await db.from("proposals").delete().eq("id",b.dataset.proposalDelete);
    if(error)setStatus("adminMessage",error.message);else await loadProposals();
  }));
}
$("adminOpen").addEventListener("click",()=>{if(!$("loginDialog").open)$("loginDialog").showModal();});
$("loginClose").addEventListener("click",()=>$("loginDialog").close());
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault(); if(!db){setStatus("loginMessage","Database is not connected yet. Follow SETUP.md.");return;}
  const f=new FormData(e.currentTarget);
  const {error}=await db.auth.signInWithPassword({email:f.get("email"),password:f.get("password")});
  if(error){setStatus("loginMessage",error.message);return;}
  try{
    isAdmin=await ensureAdmin();
    if(!isAdmin){await db.auth.signOut();setStatus("loginMessage","This account has not been approved as an administrator.");return;}
    $("loginDialog").close();$("adminPanel").hidden=false;$("adminOpen").textContent="Admin signed in";await loadAll();$("adminPanel").scrollIntoView({behavior:"smooth"});
  }catch(err){setStatus("loginMessage",err.message);}
});
$("logout").addEventListener("click",async()=>{await db.auth.signOut();isAdmin=false;$("adminPanel").hidden=true;$("adminOpen").textContent="Admin sign in";});
$("studentForm").addEventListener("submit",async e=>{e.preventDefault();try{await saveForm("studentForm","students","Student profile saved.");}catch(x){setStatus("adminMessage",x.message);}});
$("dutyForm").addEventListener("submit",async e=>{e.preventDefault();try{await saveForm("dutyForm","assembly_duties","Assembly duty added.");}catch(x){setStatus("adminMessage",x.message);}});
$("eventForm").addEventListener("submit",async e=>{e.preventDefault();try{await saveForm("eventForm","events","Event added.");}catch(x){setStatus("adminMessage",x.message);}});
$("announcementForm").addEventListener("submit",async e=>{e.preventDefault();try{await saveForm("announcementForm","announcements","Announcement published.");}catch(x){setStatus("adminMessage",x.message);}});
$("leaderForm").addEventListener("submit",async e=>{
  e.preventDefault();const row=Object.fromEntries(new FormData(e.currentTarget).entries());
  try{
    const {error}=await db.from("leadership").upsert(row,{onConflict:"role"});
    if(error)throw error;e.currentTarget.reset();setStatus("adminMessage","Leadership position updated.");await loadAll();
  }catch(x){setStatus("adminMessage",x.message);}
});
$("proposalForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!db){setStatus("proposalMessage","Ideas can be submitted after the site database is connected.");return;}
  const row=Object.fromEntries(new FormData(e.currentTarget).entries());
  try{const {error}=await db.from("proposals").insert(row);if(error)throw error;e.currentTarget.reset();setStatus("proposalMessage","Thanks! Your idea has been submitted for admin review.");}
  catch(x){setStatus("proposalMessage","Could not submit: "+x.message);}
});
fillRoles();loadAll();
