package jp.techgym.dodge;

import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Collections;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // プレイ中に画面が暗くならないようにする
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // 「よける」の左右のはじきが、端末の「戻る」のジェスチャーと取り違えられないようにする（遊んでいる間だけ）
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void set(boolean on) {
                runOnUiThread(() -> keepEdges(on));
            }
        }, "EdgeSwipe");
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void keepEdges(boolean on) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
        View v = getBridge().getWebView();
        v.setSystemGestureExclusionRects(on ? Collections.singletonList(new Rect(0, 0, v.getWidth(), v.getHeight())) : Collections.emptyList());
    }

    // ステータスバーとナビゲーションバーを隠して全画面にする（端からスワイプで一時表示）
    private void hideSystemBars() {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
}
