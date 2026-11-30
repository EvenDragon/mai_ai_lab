package ru.doublel.bezfalshi;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private WebView trainer;

    @Override
    public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        trainer = new WebView(this);
        WebSettings settings = trainer.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        WebView.setWebContentsDebuggingEnabled(
                (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        trainer.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if ("https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost())
                        && path != null && path.startsWith("/") && !path.contains("..")) {
                    String ext = MimeTypeMap.getFileExtensionFromUrl(uri.toString());
                    String type = "js".equals(ext) ? "application/javascript"
                            : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                    try {
                        return new WebResourceResponse(type == null ? "application/octet-stream" : type,
                                "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException missing) {
                        // Report missing local assets to WebView as an HTTP error.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(trainer);
        trainer.loadUrl(ORIGIN + "/index.html");
    }

    @Override
    protected void onPause() {
        trainer.evaluateJavascript("window.BezFalshi && window.BezFalshi.stopAudio()", null);
        trainer.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        trainer.onResume();
    }

    @Override
    public void onBackPressed() {
        trainer.evaluateJavascript("Boolean(window.BezFalshi && window.BezFalshi.back())", handled -> {
            if (!"true".equals(handled) && !isFinishing()) super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        ((android.view.ViewGroup) trainer.getParent()).removeView(trainer);
        trainer.destroy();
        super.onDestroy();
    }
}
