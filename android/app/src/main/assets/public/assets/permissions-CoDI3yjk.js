const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/index-SyxU01X-.js","assets/index-DiVKuQJF.js","assets/tracks-D8hPnThd.js","assets/index-BLwJI0_8.js","assets/index-D2sU6XNV.js","assets/index-CW8x8trP.js"])))=>i.map(i=>d[i]);
import{_ as E}from"./index-DiVKuQJF.js";const f=[{version:1,sql:`
      CREATE TABLE IF NOT EXISTS schema_meta (
        version INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv (
        key   TEXT PRIMARY KEY,
        value TEXT
      );
      CREATE TABLE IF NOT EXISTS settings (
        key        TEXT PRIMARY KEY,
        value      TEXT,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        name  TEXT PRIMARY KEY,
        value TEXT
      );
      CREATE TABLE IF NOT EXISTS flight_plans (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        aircraft_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        payload    TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS waypoints (
        id      TEXT PRIMARY KEY,
        plan_id TEXT NOT NULL,
        seq     INTEGER NOT NULL,
        ident   TEXT,
        name    TEXT,
        lat     REAL NOT NULL,
        lon     REAL NOT NULL,
        alt     REAL,
        FOREIGN KEY(plan_id) REFERENCES flight_plans(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_waypoints_plan_seq ON waypoints(plan_id, seq);

      CREATE TABLE IF NOT EXISTS attachments (
        id         TEXT PRIMARY KEY,
        owner_key  TEXT NOT NULL,
        name       TEXT NOT NULL,
        kind       TEXT NOT NULL,
        mime       TEXT NOT NULL,
        size       INTEGER NOT NULL,
        data_url   TEXT NOT NULL,
        note       TEXT,
        added_at   INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_key);

      CREATE TABLE IF NOT EXISTS flight_history (
        id         TEXT PRIMARY KEY,
        started_at INTEGER NOT NULL,
        ended_at   INTEGER,
        aircraft_id TEXT,
        summary    TEXT
      );
      CREATE TABLE IF NOT EXISTS flight_track (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        history_id TEXT NOT NULL,
        ts         INTEGER NOT NULL,
        lat        REAL NOT NULL,
        lon        REAL NOT NULL,
        alt        REAL,
        gs         REAL,
        hdg        REAL,
        FOREIGN KEY(history_id) REFERENCES flight_history(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_track_history_ts ON flight_track(history_id, ts);

      CREATE TABLE IF NOT EXISTS wx_cache (
        url        TEXT PRIMARY KEY,
        fetched_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        body       TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wx_expires ON wx_cache(expires_at);

      CREATE TABLE IF NOT EXISTS crash_log (
        id      INTEGER PRIMARY KEY AUTOINCREMENT,
        at      INTEGER NOT NULL,
        label   TEXT,
        message TEXT,
        stack   TEXT
      );
    `}],y=f[f.length-1].version,l="trilok",O=1;let L=null,R=Promise.resolve();function w(t){const n=R.then(t,t);return R=n.then(()=>{},()=>{}),n}function p(){return typeof window>"u"?Promise.resolve(null):(L||(L=m().catch(t=>(console.error("[db] bootstrap failed",t),L=null,null))),L)}async function m(){const[{CapacitorSQLite:t,SQLiteConnection:n},{Capacitor:a}]=await Promise.all([E(()=>import("./index-SyxU01X-.js"),__vite__mapDeps([0,1,2])),E(()=>import("./tracks-D8hPnThd.js").then(r=>r.Q),__vite__mapDeps([2,1]))]),e=a.isNativePlatform(),o=new n(t);if(!e){const{defineCustomElements:r}=await E(async()=>{const{defineCustomElements:i}=await import("./index-BLwJI0_8.js").then(d=>d.i);return{defineCustomElements:i}},__vite__mapDeps([3,1]));if(await r(window),!document.querySelector("jeep-sqlite")){const i=document.createElement("jeep-sqlite");document.body.appendChild(i)}await customElements.whenDefined("jeep-sqlite"),await o.initWebStore()}try{const r=await o.checkConnectionsConsistency(),i=(await o.isConnection(l,!1)).result;r.result&&i&&await o.closeConnection(l,!1)}catch{}const s=await o.createConnection(l,!1,"no-encryption",O,!1);if(await s.open(),await s.execute("PRAGMA foreign_keys = ON;"),e)try{await s.execute("PRAGMA journal_mode = WAL;"),await s.execute("PRAGMA synchronous = NORMAL;")}catch{}const u={async query(r,i=[]){return(await s.query(r,i)).values??[]},async run(r,i=[]){if(await w(()=>s.run(r,i)),!e)try{await o.saveToStore(l)}catch{}},async exec(r){if(await w(()=>s.execute(r)),!e)try{await o.saveToStore(l)}catch{}},async transaction(r){return w(async()=>{await s.execute("BEGIN");try{const i=await r(u);if(await s.execute("COMMIT"),!e)try{await o.saveToStore(l)}catch{}return i}catch(i){try{await s.execute("ROLLBACK")}catch{}throw i}})}};return await A(u),u}async function A(t){await t.exec("CREATE TABLE IF NOT EXISTS schema_meta (version INTEGER NOT NULL);");const a=(await t.query("SELECT version FROM schema_meta LIMIT 1;"))[0]?.version??0;if(!(a>=y))for(const e of f)e.version<=a||await t.transaction(async o=>{await o.exec(e.sql),a===0&&e.version===f[0].version?await o.run("INSERT INTO schema_meta(version) VALUES (?);",[e.version]):await o.run("UPDATE schema_meta SET version = ?;",[e.version])})}async function v(t,n){try{const a=await p();if(!a)return;const e=n instanceof Error?n.message:String(n),o=n instanceof Error?n.stack??null:null;await a.run("INSERT INTO crash_log(at,label,message,stack) VALUES (?,?,?,?);",[Date.now(),t,e,o])}catch{}}async function T(t,n){try{const a=await p();return a?{ok:!0,value:await n(a)}:{ok:!1,error:"db-unavailable"}}catch(a){const e=a instanceof Error?a.message:String(a);return console.error(`[db:${t}]`,a),v(`db:${t}`,a),{ok:!1,error:e}}}const g={async get(t){const n=await T("kv.get",async a=>(await a.query("SELECT value FROM kv WHERE key = ?;",[t]))[0]?.value??null);return n.ok?n.value:null},async set(t,n){await T("kv.set",a=>a.run("INSERT INTO kv(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;",[t,n]))},async remove(t){await T("kv.del",n=>n.run("DELETE FROM kv WHERE key = ?;",[t]))}},k={async list(t=50){const n=await T("crash.list",a=>a.query("SELECT * FROM crash_log ORDER BY at DESC LIMIT ?;",[t]));return n.ok?n.value:[]},async clear(){await T("crash.clear",t=>t.run("DELETE FROM crash_log;"))}},_=["kv","settings","api_keys","flight_plans","waypoints","attachments","flight_history","flight_track","wx_cache","crash_log"];async function C(){const t=await T("stats",async n=>{const a=[];for(const e of _)try{const o=await n.query(`SELECT COUNT(*) as c FROM ${e};`);a.push({name:e,rows:o[0]?.c??0})}catch{a.push({name:e,rows:-1})}return a});return{ready:t.ok,tables:t.ok?t.value:[]}}async function X(){return T("vacuum",t=>t.exec("VACUUM;"))}async function P(){return T("backup.export",async t=>{const n={exportedAt:Date.now(),version:1,tables:{}},a=n.tables;for(const e of _)try{a[e]=await t.query(`SELECT * FROM ${e};`)}catch{a[e]=[]}return JSON.stringify(n)})}async function U(t){return T("backup.import",async n=>{const a=JSON.parse(t);if(!a?.tables)throw new Error("Invalid backup file");await n.transaction(async e=>{for(const o of _){const s=a.tables?.[o];if(s){await e.run(`DELETE FROM ${o};`);for(const u of s){const r=Object.keys(u);if(!r.length)continue;const i=r.map(()=>"?").join(","),d=r.map(h=>u[h]);await e.run(`INSERT INTO ${o}(${r.join(",")}) VALUES (${i});`,d)}}}})})}async function I(){if(typeof window>"u")return!1;try{const{Capacitor:t}=await E(async()=>{const{Capacitor:n}=await import("./tracks-D8hPnThd.js").then(a=>a.Q);return{Capacitor:n}},__vite__mapDeps([2,1]));return t.isNativePlatform()}catch{return!1}}async function N(t,n){try{return{ok:!0,value:await n()}}catch(a){const e=a instanceof Error?a.message:String(a);return console.warn(`[native:${t}]`,e),{ok:!1,error:e}}}const c=(t,n=!0)=>({key:t,granted:n,denied:!n,prompt:!1,blocked:!1});async function M(t){if(!await I())return c(t,!0);switch(t){case"location":case"backgroundLocation":{const a=await N("geo.check",async()=>{const{Geolocation:o}=await E(async()=>{const{Geolocation:s}=await import("./index-D2sU6XNV.js");return{Geolocation:s}},__vite__mapDeps([4,1,2]));return o.checkPermissions()});if(!a.ok)return c(t,!1);const e=a.value.location;return{key:t,granted:e==="granted",denied:e==="denied",prompt:e==="prompt"||e==="prompt-with-rationale",blocked:e==="denied"}}case"notifications":{const a=await N("notif.check",async()=>{const{LocalNotifications:o}=await E(async()=>{const{LocalNotifications:s}=await import("./index-CW8x8trP.js");return{LocalNotifications:s}},__vite__mapDeps([5,1,2]));return o.checkPermissions()});if(!a.ok)return c(t,!1);const e=a.value.display;return{key:t,granted:e==="granted",denied:e==="denied",prompt:e==="prompt"||e==="prompt-with-rationale",blocked:e==="denied"}}case"storage":return c("storage",!0)}}async function b(t){if(!await I())return c(t,!0);switch(t){case"location":{const a=await N("geo.req",async()=>{const{Geolocation:o}=await E(async()=>{const{Geolocation:s}=await import("./index-D2sU6XNV.js");return{Geolocation:s}},__vite__mapDeps([4,1,2]));return o.requestPermissions({permissions:["location"]})});if(!a.ok)return c(t,!1);const e=a.value.location;return c(t,e==="granted")}case"backgroundLocation":{const a=await N("geo.req.bg",async()=>{const{Geolocation:e}=await E(async()=>{const{Geolocation:o}=await import("./index-D2sU6XNV.js");return{Geolocation:o}},__vite__mapDeps([4,1,2]));return e.requestPermissions({permissions:["coarseLocation","location"]})});return a.ok?c(t,a.value.location==="granted"):c(t,!1)}case"notifications":{const a=await N("notif.req",async()=>{const{LocalNotifications:e}=await E(async()=>{const{LocalNotifications:o}=await import("./index-CW8x8trP.js");return{LocalNotifications:o}},__vite__mapDeps([5,1,2]));return e.requestPermissions()});return a.ok?c(t,a.value.display==="granted"):c(t,!1)}case"storage":return c("storage",!0)}}const D={location:{title:"Location",purpose:"Show your aircraft on the chart and fetch winds at your position.",required:!0},backgroundLocation:{title:"Background location",purpose:"Keep tracking your flight when the screen is off. Optional.",required:!1},notifications:{title:"Notifications",purpose:"Alert you about nearby waypoints and adverse weather.",required:!1},storage:{title:"Files & media",purpose:"Save approach plates, photos, and flight backups on this device.",required:!1}};export{D as P,k as a,I as b,M as c,P as e,C as g,U as i,g as k,b as r,X as v};
