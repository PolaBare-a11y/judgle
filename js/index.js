        /**
         * =====================================================================
         * PROJECT CONFIGURATION
         * Add new projects by appending an object to this array.
         * Set `visible: false` to hide any link without deleting its config.
         *
         * Available colour themes: 'green', 'blue', 'orange', 'purple', 'teal'
         * =====================================================================
         */
        /* Position Analyser icon: a gymnast in a tight pike, right way up (a pike jump), arms along the legs (drawn here: Font Awesome has none). currentColor = card colour. */
        const PIKE_ICON = '<svg class="card-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(180 12 12)">' +
            '<path d="M7.4 14.2 L9.2 4.6" stroke-width="3.6"/>' +
            '<path d="M9.4 4.4 Q10 3.2 10.6 3.9 L16 15.6 L16.6 17" stroke-width="2.6"/>' +
            '<path d="M8.4 12.2 L14.4 15.8" stroke-width="1.8"/>' +
            '<circle cx="7" cy="18.4" r="2.5" fill="currentColor" stroke="none"/></g></svg>';

        const PROJECTS = [
            {
                id: "rtinput",
                group: "live",
                title: "Electronic Judging Interface",
                description: "Real-time execution and difficulty input",
                url: "rtinput.html",
                icon: "fas fa-tablet-screen-button",
                badge: "Prototype",
                theme: "green",
                visible: true
            },
            {
                id: "jed",
                group: "create",
                title: "Judge Education Designer",
                description: "Execution Overlay and Video Export",
                url: "jed.html",
                icon: "fas fa-graduation-cap",
                badge: "Education",
                theme: "blue",
                visible: true
            },
            {
                id: "position",
                group: "practice",
                order: 3,
                title: "Position Analyser",
                description: "Straight, pike or tuck? Measure hip and knee angles, then quiz yourself",
                url: "position.html",
                icon: "fas fa-person-running",   // fallback; the card shows svg (a pike jump)
                svg: PIKE_ICON,
                badge: "Analyser",
                theme: "teal",
                visible: true
            },
            {
                id: "dd",
                group: "practice",
                order: 5,
                title: "Difficulty Trainer",
                description: "Write DD codes and work out the DD for generated TRA routines and DMT passes in your chosen DD range",
                url: "dd.html",
                icon: "fas fa-calculator",
                badge: "Trainer",
                theme: "green",
                admin: true      // in testing: shown only under Admin tools (signed in)
            },
            {
                id: "qira",
                group: "practice",
                order: 4,
                title: "Qira HD Simulator",
                description: "Learn the Eurotramp HD software: start, review and recovery",
                url: "qira.html",
                icon: "fas fa-bullseye",
                badge: "Simulator",
                theme: "purple",
                visible: true
            },
			 {
                id: "landings",
                group: "practice",
                order: 2,
                title: "Landing Deductions Trainer",
                description: "Practise DMT, TUM & TRP landing zones, outbounces and stability",
                url: "landings.html",
                icon: "fas fa-running",
                badge: "Trainer",
                theme: "orange",
                visible: true
            },
            {
                id: "judgle",
                group: "practice",
                order: 1,
                title: "Judgle Video Quiz",
                description: "Judge real routines across TRP, DMT & TUM and compare with the panel",
                url: "judgle.html",
                icon: "fas fa-play-circle",
                badge: "Quiz",
                theme: "pink",
                admin: true      // until the quiz videos have explanations and resources: shown only under Admin tools (signed in)
            },
            {
                id: "resources",
                group: "learn",
                title: "Resources",
                description: "CJP/DD rules, reference sheets & deduction video library",
                url: "resources.html",
                icon: "fas fa-book-open",
                badge: "Library",
                theme: "teal",
                visible: true
            }
        ];

        /* Admin tools: shown only when signed in with the editor password (footer lock icon).
           This only tidies the links: anyone can still open these pages by address. The data behind them stays
           protected by the Worker passwords. ownSignin: the page has its own password, so its card shows a lock
           until that sign-in is on this device. */
        const ADMIN_TOOLS = [
            { id: "events",     title: "Events",               description: "Choose the events for the dashboard, AGC and squads",  url: "events.html",           icon: "fas fa-calendar-days" },
            { id: "qualify",    title: "AGC Qualification",    description: "AGC-qualified athletes, squads and teams",              url: "qualify.html",          icon: "fas fa-medal" },
            { id: "athlete",    title: "Athlete Dashboard",    description: "Scores and selection per athlete",                      url: "athlete.html",          icon: "fas fa-user" },
            { id: "analysis",   title: "Event Analysis",        description: "Medians and comparisons across events",                 url: "analysis.html",         icon: "fas fa-chart-line" },
            { id: "selectors",  title: "Selectors",            description: "How scores are tracking towards LA 2028",               url: "selectors.html",        icon: "fas fa-bullseye" },
            { id: "squad",      title: "Squad",                description: "Squad athletes against the semi-final and final",       url: "squad.html",            icon: "fas fa-people-group" },
            { id: "integrity",  title: "Results Integrity",    description: "Check Sporttech results for scoring problems",          url: "integrity.html",        icon: "fas fa-scale-balanced" },
            { id: "history",    title: "Judge History",        description: "Judges' panel roles over time",                         url: "judge-history.html",    icon: "fas fa-clock-rotate-left" },
            { id: "alloc",      title: "Judge Allocation",     description: "Plan judges for WGYM events",                           url: "judge-allocation.html", icon: "fas fa-users-gear",      ownSignin: "allocSignin" },
            { id: "assessAdm",  title: "Assessment Admin",     description: "Set up and mark GA judge assessments",                  url: "assess-admin.html",     icon: "fas fa-clipboard-check", ownSignin: "assessAdmin" },
            { id: "assess",     title: "Judge Assessment",     description: "The page judges sit an assessment on",                  url: "assess.html",           icon: "fas fa-pen-to-square" }
        ];
        ADMIN_TOOLS.forEach((t, i) => PROJECTS.push(Object.assign({ group: "admin", admin: true, adminOrder: i }, t)));   // works in progress (Difficulty Trainer, Video Quiz) list after these

        /* Groups shown on the page, in order (owner's choice: Live judging, Practice, Create, then Learn). A project joins a group with group: "<id>". */
        const GROUPS = [
            { id: "live",     title: "Live judging", icon: "fas fa-tablet-screen-button",   description: "Record deductions in real time" },
            { id: "practice", title: "Practice",     icon: "fas fa-bullseye",               description: "Test your eye against official rulings" },
            { id: "create",   title: "Create",       icon: "fas fa-wand-magic-sparkles",    description: "Build training material from your own judging" },
            { id: "learn",    title: "Learn",        icon: "fas fa-book-open",              description: "Reference sheets and video examples" },
            { id: "admin",    title: "Admin tools",  icon: "fas fa-lock",                   description: "Hidden pages, for editors", admin: true }
        ];

        const THEME_MAP = {
            green:  { color: "var(--wgym-green)",   bg: "var(--wgym-green-bg)" },
            blue:   { color: "var(--wgym-blue)",    bg: "var(--wgym-blue-bg)" },
            orange: { color: "var(--wgym-orange)",  bg: "var(--wgym-orange-bg)" },
            purple: { color: "var(--qira-purple)", bg: "var(--qira-purple-bg)" },
            teal:   { color: "var(--wgym-teal)",    bg: "var(--wgym-teal-bg)" },
            pink:   { color: "var(--wgym-pink)",    bg: "var(--wgym-pink-bg)" }
        };

        const SI = window.JudgleSignIn, KEYS = window.JudgleStorage.KEYS;
        function editor() { return SI ? SI.load(KEYS.editorSignin) : null; }

        function renderProjects() {
            const root = document.getElementById("projectGroups");
            root.innerHTML = "";
            let n = 0;
            const signedIn = !!editor();

            GROUPS.forEach(group => {
                const isAdmin = group.admin === true;
                if (isAdmin && !signedIn) return;
                // Admin tools lists every admin card (wherever it normally sits); other groups never show them.
                const items = PROJECTS.filter(p => p.visible !== false && (isAdmin ? p.admin : !p.admin && p.group === group.id))
                    .sort((x, y) => isAdmin ? (x.adminOrder ?? 99) - (y.adminOrder ?? 99) : (x.order ?? 99) - (y.order ?? 99));
                if (!items.length) return;

                const section = document.createElement("section");
                section.className = "project-group" + (isAdmin ? " admin-group" : "");
                section.setAttribute("aria-labelledby", `group-${group.id}`);
                section.innerHTML = `
                    <div class="group-head">
                        <i class="${group.icon}" aria-hidden="true"></i>
                        <h2 id="group-${group.id}">${group.title}</h2>
                        <span class="group-desc">${group.description}</span>
                    </div>`;
                const grid = document.createElement("div");
                grid.className = "project-grid";

                items.forEach(project => {
                    const palette = isAdmin ? { color: "var(--text-muted)", bg: "var(--surface-2)" } : (THEME_MAP[project.theme] || THEME_MAP.blue);
                    const card = document.createElement("a");
                    card.className = "project-card" + (isAdmin ? " admin-card" : "");
                    const locked = isAdmin && project.ownSignin && !(SI && SI.load(KEYS[project.ownSignin]));
                    const badge = isAdmin ? (locked ? '<i class="fas fa-lock admin-lock" title="Needs its own password" aria-label="Needs its own password"></i>' : "") : (project.badge ? `<span class="card-badge">${project.badge}</span>` : "");
                    card.href = project.url;
                    card.style.setProperty("--accent-color", palette.color);
                    card.style.setProperty("--accent-bg", palette.bg);
                    card.style.animationDelay = `${n++ * 35}ms`;
                    card.innerHTML = `
                        <div class="card-icon">
                            ${project.svg || `<i class="${project.icon}" aria-hidden="true"></i>`}
                        </div>
                        <div class="card-content">
                            <div class="card-title-row">
                                <h3>${project.title}</h3>
                                ${badge}
                            </div>
                            <p>${project.description}</p>
                        </div>
                        <i class="fas fa-chevron-right card-chevron" aria-hidden="true"></i>
                    `;
                    grid.appendChild(card);
                });

                section.appendChild(grid);
                root.appendChild(section);
            });
        }

        // Theme button: handled by the shared theme.js (data-theme-toggle)

        /* ---- Admin sign-in: a plain lock icon in the footer (added after theme.js builds the footer) ---- */
        function adminButton() {
            const links = document.querySelector(".jg-footer-links");
            if (!links || document.getElementById("adminBtn")) return;
            const b = document.createElement("button");
            b.type = "button"; b.id = "adminBtn"; b.className = "admin-btn";
            links.appendChild(b);
            b.addEventListener("click", openAdmin);
            syncAdminButton();
        }
        function syncAdminButton() {
            const b = document.getElementById("adminBtn"); if (!b) return;
            const on = !!editor();
            b.innerHTML = `<i class="fas ${on ? "fa-lock-open" : "fa-lock"}" aria-hidden="true"></i>`;
            b.setAttribute("aria-label", on ? "Admin: signed in" : "Admin sign-in");
            b.title = on ? "Signed in" : "";
            b.classList.toggle("on", on);
        }
        function refresh() { renderProjects(); syncAdminButton(); }

        function openAdmin() {
            const dlg = document.getElementById("adminDialog");
            const ed = editor();
            document.getElementById("adminSignInView").hidden = !!ed;
            document.getElementById("adminSignedInView").hidden = !ed;
            document.getElementById("adminError").textContent = "";
            if (ed) document.getElementById("adminWho").textContent = ed.name ? "Signed in as " + ed.name + "." : "Signed in.";
            else { document.getElementById("adminPassword").value = ""; document.getElementById("adminRemember").checked = false; }
            dlg.showModal();
            if (!ed) document.getElementById("adminPassword").focus();
        }
        function signIn(ev) {
            ev.preventDefault();
            const pw = document.getElementById("adminPassword").value;
            const remember = document.getElementById("adminRemember").checked;
            const err = document.getElementById("adminError");
            const name = window.JudgleStorage.getJSON(KEYS.editorSignin + "_name", "") || "";   // same name the other editor pages saved
            const btn = document.getElementById("adminSubmit");
            if (!pw) return;
            btn.disabled = true; err.textContent = "";
            fetch(window.JudgleSporttech.proxyBase() + "/qualify/editor", {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Editor-Password": pw },
                body: JSON.stringify({ name: name, remember: remember })
            }).then(r => r.json().catch(() => ({})).then(j => {
                if (!r.ok) { const e = new Error(j.error || "The server replied " + r.status); e.status = r.status; throw e; }
                return j;
            })).then(d => {
                SI.save(KEYS.editorSignin, { token: d.token, name: d.name, expires: d.expires }, remember);
                document.getElementById("adminPassword").value = "";
                document.getElementById("adminDialog").close();
                refresh();
                const sec = document.querySelector(".admin-group");
                if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
            }, e => {
                err.textContent = e.status === 401 ? "That password is not right." : e.status === 429 ? e.message : "Could not check the password: " + e.message;
            }).finally(() => { btn.disabled = false; });
        }
        function signOut() {
            SI.clear(KEYS.editorSignin);
            document.getElementById("adminDialog").close();
            refresh();
        }
        document.getElementById("adminForm").addEventListener("submit", signIn);
        document.getElementById("adminSignOut").addEventListener("click", signOut);
        document.querySelectorAll("[data-admin-close]").forEach(b => b.addEventListener("click", () => document.getElementById("adminDialog").close()));
        // Signed in or out on another tab (AGC, Events ...): keep this page in step.
        window.addEventListener("storage", e => { if (e.key === KEYS.editorSignin) refresh(); });
        window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });

        renderProjects();
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", adminButton); else adminButton();
    
