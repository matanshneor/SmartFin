"""The phone's own display settings, for the browser tests.

Since 7.12 the site has no display setting: js/theme.js follows the phone. Dark
is plain Playwright (`color_scheme="dark"` on the context). The text size has no
such switch, so the measurement theme.js takes is answered here instead.
"""

# The iPhone's body text in pixels at each of the site's sizes (regular is 17)
_PX = {"large": 19, "xlarge": 21}


def text_size_script(size):
    """An init script: the phone's text is at `size` ("large" / "xlarge")."""
    return """(() => {
        const real = window.getComputedStyle;
        window.getComputedStyle = function (el) {
            if (el && el.parentElement && el.parentElement.id === 'sfTextProbe') return { fontSize: '%dpx' };
            return real.apply(this, arguments);
        };
    })();""" % _PX[size]
