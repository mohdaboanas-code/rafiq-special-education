package org.rafiq.specialeducation;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RafiqPrint")
public class RafiqPrintPlugin extends Plugin {
    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html");
        String title = call.getString("title", "تقرير الطالب");
        if (html == null || html.isBlank()) {
            call.reject("محتوى التقرير فارغ.");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                WebView printView = new WebView(getContext());
                printView.getSettings().setJavaScriptEnabled(false);
                printView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        try {
                            PrintManager manager = (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter("rafiq-student-report");
                            PrintAttributes attributes = new PrintAttributes.Builder()
                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                .setMinMargins(new PrintAttributes.Margins(500, 500, 500, 500))
                                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                                .build();
                            manager.print(title, adapter, attributes);
                            JSObject result = new JSObject();
                            result.put("opened", true);
                            call.resolve(result);
                        } catch (Exception error) {
                            call.reject("تعذّر فتح نافذة الطباعة: " + error.getMessage(), error);
                        }
                    }
                });
                printView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            } catch (Exception error) {
                call.reject("تعذّر تجهيز تقرير PDF: " + error.getMessage(), error);
            }
        });
    }
}
