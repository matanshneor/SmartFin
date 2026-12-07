/* Appearance follows the phone (Matan, 7.12): dark when the phone is dark, and
 * larger text when the phone's text is enlarged. There is no setting of our own
 * any more; the old stored choices (`sf_theme`, `sf_text_size`) are ignored.
 *
 * Loaded in <head> before the page is painted, so it doesn't flash white for a
 * moment. A file and not a line inside the template: the CSP blocks scripts
 * inside the page. */
(function () {
    const root = document.documentElement;

    // Dark: whatever the phone is in now, and again when it changes (the evening
    // switch) while the app is open
    try {
        const phone = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        const applyTheme = function () {
            if (phone && phone.matches) root.setAttribute('data-theme', 'dark');
            else root.removeAttribute('data-theme');
        };
        applyTheme();
        if (phone && phone.addEventListener) phone.addEventListener('change', applyTheme);
    } catch (e) { /* stay light */ }

    // Text size. A page cannot ask the phone for its text size directly, so two
    // hidden probes are measured:
    //  - iPhone: `font: -apple-system-body` is 17px at the regular size and
    //    grows with the phone's setting (checked in the simulator, 7.12).
    //  - Android: `env(preferred-text-scale)` in the browsers that have it; the
    //    others fall back to 1 and stay at the regular size.
    // The result lands on the two sizes every screen was checked at (112.5% and
    // 125% in style.css), not on the phone's full range: at double size the
    // screens break.
    const BASE = 17;
    const measure = function () {
        let px = BASE;
        try {
            const probe = document.createElement('div');
            probe.id = 'sfTextProbe';
            probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
            ['font:-apple-system-body', 'font-size:calc(' + BASE + 'px * env(preferred-text-scale, 1))']
                .forEach(function (rule) {
                    const part = document.createElement('span');
                    part.style.cssText = rule;
                    probe.appendChild(part);
                });
            root.appendChild(probe);
            for (let i = 0; i < probe.children.length; i++) {
                const size = parseFloat(getComputedStyle(probe.children[i]).fontSize);
                // Only an answer that can be a phone's text size: a browser that
                // doesn't know the keyword answers with the page's own size
                if (size > px && probe.children[i].style.cssText) px = size;
            }
            root.removeChild(probe);
        } catch (e) { /* the regular size */ }
        return px / BASE;
    };
    const applySize = function () {
        const scale = measure();
        // 19px and 21px are the iPhone's first two steps above regular; 21 and
        // everything above it (up to the accessibility sizes) is "xlarge"
        if (scale >= 21 / BASE) root.setAttribute('data-text-size', 'xlarge');
        else if (scale >= 19 / BASE) root.setAttribute('data-text-size', 'large');
        else root.removeAttribute('data-text-size');
    };
    applySize();
    // Back from the phone's settings with a new size: no refresh needed
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) applySize();
    });
    window.addEventListener('pageshow', applySize);
})();
