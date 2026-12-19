package de.tabletmanager.client;

/** Device-local, native WebView rendering options; no webpage script injection. */
final class WebDisplayPolicy {
    static final int DEFAULT_SCALE=0, DEFAULT_TEXT=100;
    static final int MIN_SCALE=10, MAX_SCALE=300, MIN_TEXT=50, MAX_TEXT=200;

    static boolean validScale(int value) {
        return value==0||(value>=MIN_SCALE&&value<=MAX_SCALE);
    }

    static boolean validText(int value) {
        return value>=MIN_TEXT&&value<=MAX_TEXT;
    }

    static final class Settings {
        final boolean zoom,overview,wide,desktop,reset;
        final int initialScale,textZoom;

        Settings(boolean zoom,boolean overview,boolean wide,int scale,int text,boolean desktop,boolean reset) {
            if(!validScale(scale)||!validText(text))throw new IllegalArgumentException("Invalid scale");
            this.zoom=zoom;this.overview=overview;this.wide=wide;this.initialScale=scale;
            this.textZoom=text;this.desktop=desktop;this.reset=reset;
        }
    }

    static Settings defaults() {
        return new Settings(false,false,false,DEFAULT_SCALE,DEFAULT_TEXT,false,false);
    }

    static boolean requiresReload(Settings previous,Settings next) {
        return previous.wide!=next.wide||previous.overview!=next.overview||
            previous.initialScale!=next.initialScale||previous.desktop!=next.desktop;
    }

    static boolean initialScaleChanged(Settings previous,Settings next) {
        return previous==null||previous.initialScale!=next.initialScale||
            previous.wide!=next.wide||previous.overview!=next.overview;
    }

    // Request desktop content, but keep the real Chromium/WebKit version.
    // The WebView remains Android and responsive layouts can still detect the viewport.
    static String userAgent(String original,boolean desktop) {
        if(!desktop||original==null)return original;
        return original.replaceFirst("\\([^)]*\\bAndroid\\b[^)]*\\)","(X11; Linux x86_64)")
            .replace(" Mobile "," ").replace(" Version/4.0 "," ").replace("; wv","");
    }
}
