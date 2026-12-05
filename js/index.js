        /**
         * =====================================================================
         * PROJECT CONFIGURATION
         * Add new projects by appending an object to this array.
         * Set `visible: false` to hide any link without deleting its config.
         *
         * Available colour themes: 'green', 'blue', 'orange', 'purple', 'teal'
         * =====================================================================
         */
        const PROJECTS = [
            {
                id: "rtinput",
                group: "live",
                title: "Electronic Judging Interface",
                description: "Real-time execution input",
                url: "rtinput.html",
                icon: "fas fa-tablet-screen-button",
                badge: "Live",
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
                description: "Straight, pike or tuck? Measure hip and knee angles on a photo or video frame, then quiz yourself",
                url: "position.html",
                icon: "fas fa-person-running",
                badge: "Analyser",
                theme: "teal",
                visible: true
            },
            {
                id: "dd",
                group: "practice",
                order: 5,
                title: "Difficulty Trainer",
                description: "Write FIG codes and DD for generated TRA routines and DMT passes in your chosen DD range",
                url: "dd.html",
                icon: "fas fa-calculator",
                badge: "Trainer",
                theme: "green",
                visible: false   // hidden while in testing; open dd.html directly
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
                visible: true
            },
            {
                id: "resources",
                group: "learn",
                title: "Resources",
                description: "CJP/DD rules, reference sheets & deduction video library",
                url: "judgle.html?view=resources",
                icon: "fas fa-book-open",
                badge: "Library",
                theme: "teal",
                visible: true
            }
        ];

        /* Groups shown on the page, in order. A project joins a group with group: "<id>". */
        const GROUPS = [
            { id: "learn",    title: "Learn",        icon: "fas fa-book-open",              description: "Reference sheets and video examples" },
            { id: "practice", title: "Practice",     icon: "fas fa-bullseye",               description: "Test your eye against official rulings" },
            { id: "live",     title: "Live judging", icon: "fas fa-tablet-screen-button",   description: "Record deductions in real time" },
            { id: "create",   title: "Create",       icon: "fas fa-wand-magic-sparkles",    description: "Build training material from your own judging" }
        ];

        const THEME_MAP = {
            green:  { color: "var(--fig-green)",   bg: "var(--fig-green-bg)" },
            blue:   { color: "var(--fig-blue)",    bg: "var(--fig-blue-bg)" },
            orange: { color: "var(--fig-orange)",  bg: "var(--fig-orange-bg)" },
            purple: { color: "var(--qira-purple)", bg: "var(--qira-purple-bg)" },
            teal:   { color: "var(--fig-teal)",    bg: "var(--fig-teal-bg)" },
            pink:   { color: "var(--fig-pink)",    bg: "var(--fig-pink-bg)" }
        };

        function renderProjects() {
            const root = document.getElementById("projectGroups");
            root.innerHTML = "";
            let n = 0;

            GROUPS.forEach(group => {
                const items = PROJECTS.filter(p => p.visible !== false && p.group === group.id)
                    .sort((x, y) => (x.order ?? 99) - (y.order ?? 99));
                if (!items.length) return;

                const section = document.createElement("section");
                section.className = "project-group";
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
                    const palette = THEME_MAP[project.theme] || THEME_MAP.blue;
                    const card = document.createElement("a");
                    card.className = "project-card";
                    card.href = project.url;
                    card.style.setProperty("--accent-color", palette.color);
                    card.style.setProperty("--accent-bg", palette.bg);
                    card.style.animationDelay = `${n++ * 35}ms`;
                    card.innerHTML = `
                        <div class="card-icon">
                            <i class="${project.icon}" aria-hidden="true"></i>
                        </div>
                        <div class="card-content">
                            <div class="card-title-row">
                                <h3>${project.title}</h3>
                                ${project.badge ? `<span class="card-badge">${project.badge}</span>` : ""}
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

        // Theme (shared theme.js: dark / light / mono)
        const themeIcon = document.getElementById("themeIcon");
        const THEME_ICONS = { dark: "fas fa-moon", light: "fas fa-sun", mono: "fas fa-circle-half-stroke" };
        function syncThemeIcon() { themeIcon.className = THEME_ICONS[JudgleTheme.get()]; }
        document.getElementById("themeToggle").addEventListener("click", () => JudgleTheme.cycle());
        document.addEventListener("judgle-themechange", syncThemeIcon);
        syncThemeIcon();

        renderProjects();
    
