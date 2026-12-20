/* ==========================================================
   EDITORIAL MOTION ENGINE (Zero dependencies, GPU-composited)
   Respects prefers-reduced-motion automatically.
   ========================================================== */
(function () {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    document.documentElement.classList.add('motion-ready');

    // 1. Top Reading Progress Hairline inside navbar
    const nav = document.querySelector('.preview-nav');
    let progressBar = null;
    if (nav) {
        progressBar = document.createElement('div');
        progressBar.className = 'scroll-progress-bar';
        progressBar.setAttribute('aria-hidden', 'true');
        nav.appendChild(progressBar);
    }

    // 2. Scroll-Spy Active Nav Underline
    const navLinks = Array.from(document.querySelectorAll('.preview-nav-links a.nav-anchor'));
    const sections = navLinks
        .map(link => {
            const id = link.getAttribute('href');
            if (!id || !id.startsWith('#')) return null;
            const el = document.querySelector(id);
            return el ? { link, el } : null;
        })
        .filter(Boolean);

    function updateScrollUI() {
        const scrollTop = window.scrollY || window.pageYOffset;
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (progressBar && docHeight > 0) {
            const pct = Math.min(1, Math.max(0, scrollTop / docHeight));
            progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;
        }

        // Scroll-spy active link
        if (sections.length) {
            const marker = scrollTop + window.innerHeight * 0.34;
            let activeItem = null;
            for (const item of sections) {
                if (item.el.offsetTop <= marker) activeItem = item;
            }
            navLinks.forEach(l => l.classList.toggle('is-active', activeItem ? l === activeItem.link : false));
        }

        // Subtle Hero Scroll Parallax (conflict-free with mouse parallax!)
        const hero = document.getElementById('editorialHero');
        if (hero && scrollTop < hero.offsetHeight * 1.2) {
            const p = Math.min(1, Math.max(0, scrollTop / hero.offsetHeight));
            const glow = hero.querySelector('.hero-ambient-glow');
            const mantra = hero.querySelector('.hero-mantra');
            const cornerTR = hero.querySelector('.corner-top-right');
            if (glow) glow.style.transform = `translate(-50%, ${(p * -38).toFixed(1)}px) scale(${(1 + p * 0.08).toFixed(3)})`;
            if (mantra) {
                mantra.style.transform = `translateY(${(p * -26).toFixed(1)}px)`;
                mantra.style.opacity = String(Math.max(0, 1 - p * 1.55).toFixed(3));
            }
            if (cornerTR) {
                cornerTR.style.transform = `translateY(${(p * -20).toFixed(1)}px)`;
                cornerTR.style.opacity = String(Math.max(0, 1 - p * 1.65).toFixed(3));
            }
        }
    }

    let ticking = false;
    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                updateScrollUI();
                ticking = false;
            });
            ticking = true;
        }
    }, { passive: true });
    updateScrollUI();

    // 3. Staggered Scroll Reveals (Sections, Headings, Cards, Rows, Dividers)
    const revealGroups = [
        { selector: '.eu-topbar, .es-topbar, .ea-topbar', cls: 'm-reveal-head', stagger: 0 },
        { selector: '.ea-headline, .ea-bio', cls: 'm-reveal-up', stagger: 90 },
        { selector: '.ea-metric-item', cls: 'm-reveal-up', stagger: 100 },
        { selector: '.eu-feature', cls: 'm-reveal-up', stagger: 110 },
        { selector: '.eu-index-header', cls: 'm-reveal-head', stagger: 0 },
        { selector: '.eu-index-row', cls: 'm-reveal-row', stagger: 55 },
        { selector: '.es-row', cls: 'm-reveal-row', stagger: 60 },
        { selector: '.es-exploring', cls: 'm-reveal-up', stagger: 0 },
        { selector: '.ee-role', cls: 'm-reveal-up', stagger: 120 },
        { selector: '.ep-card', cls: 'm-reveal-card', stagger: 80 },
        { selector: '.ep-row', cls: 'm-reveal-row', stagger: 55 },
        { selector: '.ec-row', cls: 'm-reveal-row', stagger: 55 },
        { selector: '.ed-row', cls: 'm-reveal-row', stagger: 80 },
        { selector: '.ect-row', cls: 'm-reveal-row', stagger: 45 },
        { selector: '.ect-form-wrap', cls: 'm-reveal-card', stagger: 90 }
    ];

    const observedTargets = [];
    revealGroups.forEach(({ selector, cls, stagger }) => {
        document.querySelectorAll(selector).forEach((el, idx) => {
            el.classList.add('m-reveal', cls);
            if (stagger > 0) {
                el.style.setProperty('--m-delay', `${Math.min(idx * stagger, 420)}ms`);
            }
            observedTargets.push(el);
        });
    });

    // Helper: Animated Count-Up for numbers (supports decimals)
    function animateCount(el) {
        if (el.dataset.counted === 'true') return;
        const raw = (el.textContent || '').trim();
        const match = raw.match(/^(\d+(?:\.\d+)?)$/);
        if (!match) return;
        el.dataset.counted = 'true';
        const target = parseFloat(match[1]);
        const decimals = match[1].includes('.') ? match[1].split('.')[1].length : 0;
        const duration = 900;
        const start = performance.now();

        function step(now) {
            const t = Math.min(1, (now - start) / duration);
            // Smooth ease-out expo
            const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
            const value = target * eased;
            el.textContent = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
            if (t < 1) {
                requestAnimationFrame(step);
            } else {
                el.textContent = match[1];
            }
        }
        requestAnimationFrame(step);
    }

    const io = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            el.classList.add('is-visible');

            // Trigger count-up on metric numerals & GPA scores when revealed
            if (el.classList.contains('ea-metric-item')) {
                const num = el.querySelector('.ea-metric-value');
                if (num) animateCount(num);
            }
            if (el.classList.contains('ed-row')) {
                const gpa = el.querySelector('.ed-gpa');
                if (gpa) animateCount(gpa);
            }

            io.unobserve(el);
        });
    }, { threshold: 0.14, rootMargin: '0px 0px -36px 0px' });

    observedTargets.forEach(el => io.observe(el));

    // 4. Desktop-only 3D micro-tilt + cursor sheen on Flagship Project Cards
    const isFinePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (isFinePointer) {
        document.querySelectorAll('.ep-card').forEach(card => {
            card.classList.add('m-tilt-card');
            card.addEventListener('mousemove', (e) => {
                const rect = card.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width;
                const ny = (e.clientY - rect.top) / rect.height;
                const rx = ((0.5 - ny) * 4.5).toFixed(2);
                const ry = ((nx - 0.5) * 4.5).toFixed(2);
                card.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
                card.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
                card.style.transform = `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
            });
            card.addEventListener('mouseleave', () => {
                card.style.transform = '';
            });
        });

        // 5. Subtle magnetic pull on primary buttons & chat bubble
        document.querySelectorAll('.eh-btn-primary, .chat-toggle').forEach(btn => {
            btn.addEventListener('mousemove', (e) => {
                const rect = btn.getBoundingClientRect();
                const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
                const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
                btn.style.transform = `translate(${dx.toFixed(1)}px, ${(dy - 1.5).toFixed(1)}px)`;
            });
            btn.addEventListener('mouseleave', () => {
                btn.style.transform = '';
            });
        });
    }

    // 6. Smooth re-entry fade on project filter clicks
    document.querySelectorAll('[data-proj-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
            setTimeout(() => {
                document.querySelectorAll('#epFlagship .ep-card, #epArchive .ep-row').forEach((el, idx) => {
                    if (el.style.display === 'none') return;
                    el.classList.remove('m-filter-pop');
                    void el.offsetWidth;
                    el.style.setProperty('--m-pop-delay', `${Math.min(idx * 40, 240)}ms`);
                    el.classList.add('m-filter-pop');
                });
            }, 0);
        });
    });

    // 7. Gentle idle ring pulse on closed chat bubble
    const chatToggle = document.getElementById('chat-toggle');
    if (chatToggle) {
        chatToggle.classList.add('m-chat-pulse');
    }
})();
